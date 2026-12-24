import express from "express";
import { enforceLimit } from "../auth/limits.js";
import { ApiError } from "../core/errors.js";
import { parseBody, v } from "../core/validate.js";
import { fieldFailure, wrap } from "./util.js";

const SUBJECT = v.string({ min: 3, max: 120 });
const MESSAGE = v.string({ min: 3, max: 3000 });
const createSchema = v.object({
  subject: SUBJECT,
  category: v.oneOf(["account", "learning", "subscription", "other"]),
  message: MESSAGE,
});
const replySchema = v.object({ message: MESSAGE });
const statusSchema = v.object({ status: v.oneOf(["waiting", "closed"]) });
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const PAGE_SIZE = 25;
const LIMIT = 80;
const columns = 'id, subject, category, status, created_at as "createdAt"';

function ticketId(req) {
  if (!UUID.test(req.params.id)) throw new ApiError(404, "not_found");
  return req.params.id;
}

async function getTicket(db, req, admin, lock = false) {
  const { rows } = await db.query(
    `select ${columns} from support_tickets where id = $1 and
      ($2::uuid is null or user_id = $2) ${lock ? "for update" : ""}`,
    [ticketId(req), admin ? null : req.user.id],
  );
  if (!rows[0]) throw new ApiError(404, "not_found");
  return rows[0];
}

export function supportTicketRoutes(ctx, { admin = false } = {}) {
  const router = express.Router();
  const { db } = ctx;
  const auth = admin ? ctx.requirePermission("support.manage") : ctx.requireUser();

  router.use("/support/tickets", auth, (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  router.get("/support/tickets", wrap(async (req, res) => {
    const { cursor, status } = req.query;
    if (cursor !== undefined && (typeof cursor !== "string" || !UUID.test(cursor))) {
      throw fieldFailure("cursor", "invalid_value");
    }
    if (status !== undefined && (!admin || !["waiting", "answered", "closed"].includes(status))) {
      throw fieldFailure("status", "invalid_value");
    }
    const owner = admin ? null : req.user.id;
    const { rows } = await db.query(
      `select ${columns} from support_tickets t
        where ($1::uuid is null or user_id = $1)
          and ($2::text is null or status = $2)
          and ($3::uuid is null or (created_at, id) < (
             select c.created_at, c.id from support_tickets c
             where c.id = $3 and ($1::uuid is null or c.user_id = $1)
          ))
        order by created_at desc, id desc limit $4`,
      [owner, status ?? null, cursor ?? null, PAGE_SIZE + 1],
    );
    const items = rows.slice(0, PAGE_SIZE);
    res.json({ items, nextCursor: rows.length > PAGE_SIZE ? items.at(-1).id : null });
  }));

  router.get("/support/tickets/:id", wrap(async (req, res) => {
    const ticket = await getTicket(db, req, admin);
    const { rows: messages } = await db.query(
      `select id::text, author, message, created_at as "createdAt"
       from support_ticket_messages where ticket_id = $1 order by id`,
      [ticket.id],
    );
    res.json({ ...ticket, messages });
  }));

  if (!admin) {
    router.post("/support/tickets", ctx.originGuard, wrap(async (req, res) => {
      const { subject, category, message } = parseBody(createSchema, req.body);
      await enforceLimit(db, `support:create:${req.user.id}`, 5, 3600);
      const ticket = await db.transaction(async (tx) => {
        const { rows } = await tx.query(
          `insert into support_tickets (user_id, subject, category) values ($1,$2,$3) returning ${columns}`,
          [req.user.id, subject, category],
        );
        await tx.query(
          "insert into support_ticket_messages (ticket_id, author, message) values ($1,'learner',$2)",
          [rows[0].id, message],
        );
        return rows[0];
      });
      res.status(201).json(ticket);
    }));
  }

  router.post("/support/tickets/:id/replies", ctx.originGuard, wrap(async (req, res) => {
    const { message } = parseBody(replySchema, req.body);
    await enforceLimit(db, `support:reply:${admin ? "staff" : "learner"}:${req.user.id}`, admin ? 40 : 12, 3600);
    const payload = await db.transaction(async (tx) => {
      const ticket = await getTicket(tx, req, admin, true);
      if (ticket.status === "closed") throw new ApiError(409, "conflict", {
        fa: "این درخواست بسته شده است.",
        en: "This ticket is closed.",
      });
      const { rows } = await tx.query("select count(*)::int as count from support_ticket_messages where ticket_id = $1", [ticket.id]);
      if (rows[0].count >= LIMIT) throw new ApiError(409, "conflict", {
        fa: "این گفتگو به سقف پیام رسیده است. برای پیگیری، درخواست تازه‌ای ثبت کنید.",
        en: "This conversation has reached its message limit. Open a new ticket to follow up.",
      });
      await tx.query(
        "insert into support_ticket_messages (ticket_id, author, message) values ($1,$2,$3)",
        [ticket.id, admin ? "support" : "learner", message],
      );
      const status = admin ? "answered" : "waiting";
      await tx.query("update support_tickets set status = $2 where id = $1", [ticket.id, status]);
      return { status };
    });
    res.status(201).json(payload);
  }));

  if (admin) {
    router.put("/support/tickets/:id/status", ctx.originGuard, wrap(async (req, res) => {
      const id = ticketId(req);
      const { status } = parseBody(statusSchema, req.body);
      await enforceLimit(db, `support:status:${req.user.id}`, 40, 3600);
      const { rows } = await db.query("update support_tickets set status = $2 where id = $1 returning status", [id, status]);
      if (!rows[0]) throw new ApiError(404, "not_found");
      res.json(rows[0]);
    }));
  }
  return router;
}
