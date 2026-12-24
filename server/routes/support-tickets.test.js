import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, freshPhone } from "../test-support/http-app.js";

const route = "/api/support/tickets";
const inbox = "/api/admin/support/tickets";
const body = { subject: "Study plan question", category: "learning", message: "Can you help me find my plan?" };

let app;
let owner;
let stranger;
let support;
let reviewer;

async function admin(role) {
  const phone = freshPhone();
  const signed = await app.signUp(app.client(), phone);
  await app.db.query("update users set role = $2 where id = $1", [signed.json.user.id, role]);
  const client = app.client();
  app.clock.advance(61);
  const started = await client.request("POST", "/api/admin/auth/otp/request", { body: { phone } });
  expect(started.status).toBe(200);
  const checked = await client.request("POST", "/api/admin/auth/otp/verify", {
    body: { phone, code: app.lastCodeFor(phone) },
  });
  const granted = await client.request("POST", "/api/admin/auth/password/setup", {
    body: { gate: checked.json.gate, password: "synthetic-support-test" },
  });
  expect(granted.status).toBe(201);
  return client;
}

beforeAll(async () => {
  app = await createTestApp();
  owner = app.client();
  stranger = app.client();
  expect((await app.signUp(owner, freshPhone())).status).toBe(201);
  expect((await app.signUp(stranger, freshPhone())).status).toBe(201);
  support = await admin("support_agent");
  reviewer = await admin("reviewer");
}, 20_000);

afterAll(() => app?.close());
beforeEach(() => app.resetLimits());

async function createTicket() {
  const opened = await owner.request("POST", route, { body });
  expect(opened.status).toBe(201);
  expect(opened.json.status).toBe("waiting");
  return opened.json.id;
}

describe("support ticket API", () => {
  it("authenticates, scopes ownership, and returns no other account data", async () => {
    const id = await createTicket();
    expect((await app.client().request("GET", route)).status).toBe(401);
    expect((await owner.request("GET", route)).json.items.some((ticket) => ticket.id === id)).toBe(true);
    expect((await stranger.request("GET", route)).json.items).toEqual([]);
    expect((await stranger.request("GET", route + "/" + id)).status).toBe(404);
    expect((await stranger.request("POST", route + "/" + id + "/replies", { body })).status).toBe(404);
    expect((await owner.request("GET", inbox)).status).toBe(401);
    expect((await reviewer.request("GET", inbox)).status).toBe(403);
    const record = await owner.request("GET", route + "/" + id);
    expect(record.headers.get("cache-control")).toBe("no-store");
    expect(Object.keys(record.json).sort()).toEqual(["category", "createdAt", "id", "messages", "status", "subject"]);
    expect(record.json.messages[0]).toMatchObject({ author: "learner", message: body.message });
  });

  it("persists support replies, learner follow-ups, close and reopen", async () => {
    const id = await createTicket();
    const userThread = route + "/" + id;
    const staffThread = inbox + "/" + id;
    expect((await support.request("GET", inbox + "?status=waiting")).json.items.some((ticket) => ticket.id === id)).toBe(true);
    const answer = await support.request("POST", staffThread + "/replies", { body: { message: "Open your Study Plan tab." } });
    expect(answer.status).toBe(201);
    const answered = await owner.request("GET", userThread);
    expect(answered.json.status).toBe("answered");
    expect(answered.json.messages.map((entry) => entry.author)).toEqual(["learner", "support"]);
    expect((await owner.request("POST", userThread + "/replies", { body: { message: "Thank you." } })).json.status).toBe("waiting");
    expect((await support.request("PUT", staffThread + "/status", { body: { status: "closed" } })).json.status).toBe("closed");
    expect((await owner.request("POST", userThread + "/replies", { body: { message: "Can I still reply?" } })).status).toBe(409);
    expect((await support.request("POST", staffThread + "/replies", { body: { message: "Can staff reply?" } })).status).toBe(409);
    expect((await support.request("PUT", staffThread + "/status", { body: { status: "waiting" } })).json.status).toBe("waiting");
    const reopened = await owner.request("GET", userThread);
    expect(reopened.json.status).toBe("waiting");
    expect(reopened.json.messages).toHaveLength(3);
  });

  it("validates category, message lengths, IDs and CSRF on mutations", async () => {
    expect((await owner.request("POST", route, { body: { ...body, category: "unknown" } })).status).toBe(400);
    expect((await owner.request("POST", route, { body: { ...body, message: "x".repeat(3001) } })).status).toBe(400);
    expect((await owner.request("POST", route, { body, origin: "https://example.invalid" })).status).toBe(403);
    expect((await owner.request("GET", route + "/invalid")).status).toBe(404);
    expect((await owner.request("GET", route + "?cursor=invalid")).status).toBe(400);
    const id = await createTicket();
    expect((await support.request("PUT", inbox + "/" + id + "/status", { body: { status: "answered" } })).status).toBe(400);
    expect((await support.request("POST", inbox + "/" + id + "/replies", { body, origin: "https://example.invalid" })).status).toBe(403);
    expect((await owner.request("PUT", inbox + "/" + id + "/status", { body: { status: "closed" } })).status).toBe(401);
  });

  it("removes a learner’s tickets and messages when their account is deleted", async () => {
    const learner = app.client();
    const signed = await app.signUp(learner, freshPhone());
    expect(signed.status).toBe(201);
    const created = await learner.request("POST", route, { body });
    expect(created.status).toBe(201);
    const removed = await learner.request("POST", "/api/account/delete", { body: { confirmation: "حذف" } });
    expect(removed.status).toBe(200);
    expect((await support.request("GET", inbox + "/" + created.json.id)).status).toBe(404);
    const result = await app.db.query("select id from support_ticket_messages where ticket_id = $1", [created.json.id]);
    expect(result.rows).toEqual([]);
  });

  it("rate-limits ticket creation per learner", async () => {
    for (let count = 0; count < 5; count++) await createTicket();
    expect((await owner.request("POST", route, { body })).status).toBe(429);
    expect((await stranger.request("POST", route, { body })).status).toBe(201);
  });
});
