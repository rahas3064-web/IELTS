import { afterAll, beforeAll, expect, it } from "vitest";
import { createTestApp, freshPhone } from "../test-support/http-app.js";
import { addDays, tehranDay, tehranWeekStart, weekdayIndex } from "../core/tehran-time.js";

let t;
beforeAll(async () => { t = await createTestApp(); });
afterAll(() => t.close());

async function learner() {
  const device = t.client();
  const signed = await t.signUp(device, freshPhone());
  const userId = signed.json.user.id;
  await t.db.query("insert into learner_profiles (user_id, exam_type, exam_date_precision, daily_minutes, study_days, onboarding_completed_at) values ($1,'academic','unknown',30,'{0,1,2,3,4}',now())", [userId]);
  return { device, userId };
}

async function practiceSet(skill, userId) {
  const type = "plan_" + skill;
  await t.db.query("insert into question_types (key,skill,name_fa,name_en,official_description) values ($1,$2,'تمرین','Practice','Test item') on conflict (key) do nothing", [type, skill]);
  const { rows: [item] } = await t.db.query("insert into content_items (skill,exam_type,question_type,stem,answer_key,status,is_free,reviewed_at,created_by) values ($1,'academic',$2,'{\"prompt\":\"Test?\",\"options\":[\"yes\",\"no\"]}'::jsonb,'{\"correct\":\"yes\"}'::jsonb,'published',true,now(),$3) returning id", [skill,type,userId]);
  const { rows: [set] } = await t.db.query("insert into practice_sets (kind,skill,exam_type,question_type,title_fa,title_en,est_minutes,is_free,status,reviewed_at) values ('skill_set',$1,'academic',$2,'تمرین نمونه','Sample practice',10,true,'published',now()) returning id",[skill,type]);
  await t.db.query("insert into practice_set_items(set_id,item_id) values($1,$2)",[set.id,item.id]);
  return { itemId:item.id,setId:set.id };
}

it("previews without writes, confirms once under concurrent retries and preserves completed work during revision", async () => {
  const offset = (6 - weekdayIndex(tehranDay(t.clock.now())) + 7) % 7;
  t.clock.advance(offset * 86400);
  const { device, userId } = await learner();
  const other = await learner();
  const today = tehranDay(t.clock.now());
  const { setId, itemId } = await practiceSet("reading", userId);
  const previewPath = "/api/placement/plan/preview?minutes=15&days=0,6";
  const first = await device.request("GET", previewPath);
  expect(first.status).toBe(200);
  expect(first.json).toMatchObject({ sourceId: null, targetBand: null, scheduledMinutes: 10 });
  expect(first.json.days).toHaveLength(7);
  expect(first.json.days[0]).toMatchObject({ day: today, tasks: [{ setId }] });
  expect(first.json.days[1].day).toBe(addDays(today,1));
  expect(first.json.days[2].state).toBe("rest");
  expect((await device.request("GET", "/api/plan")).json.plan).toBeNull();
  const payload = { dailyMinutes: 15, studyDays: [0,6], version: first.json.version };
  const path = "/api/placement/plan";
  expect((await other.device.request("POST", path, { body:payload })).status).toBe(409);
  expect((await other.device.request("GET", "/api/plan")).json.plan).toBeNull();
  const saved = await Promise.all([device.request("POST", path, {body:payload}), device.request("POST", path, {body:payload})]);
  expect(saved.map((response) => response.status).sort()).toEqual([200,201]);
  const planId = saved[0].json.id;
  expect(saved[1].json.id).toBe(planId);
  expect((await device.request("GET","/api/frame")).json.planDetails.tasks[0]).toMatchObject({setId, minutes:10});
  const started = await device.request("POST", "/api/practice/sets/" + setId + "/attempts", {body:{}});
  expect(started.status).toBe(201);
  const submitted = await device.request("POST", "/api/practice/attempts/" + started.json.attemptId + "/submit", {body:{answers:[{itemId,value:"yes"}]}});
  expect(submitted.status).toBe(200);
  const before = (await device.request("GET", "/api/plan")).json.plan.tasks[0];
  expect(before).toMatchObject({status:"done", setId, practiceResult:{rawScore:1,maxScore:1}});
  expect((await device.request("GET", previewPath)).json.scheduledMinutes).toBe(0);
  await t.db.query("insert into practice_sets (kind,skill,exam_type,question_type,title_fa,title_en,est_minutes,is_free,status,reviewed_at) values ('skill_set','reading','both','plan_reading','مرور خواندن','Reading review',10,true,'published',now())");
  await t.db.query("insert into practice_set_items(set_id,item_id) select id,$1 from practice_sets where exam_type='both' and question_type='plan_reading'", [itemId]);
  t.clock.advance(86400);
  const revised = await device.request("GET", previewPath);
  expect(revised.json.days[0].day).toBe(addDays(today,1));
  expect(revised.json.days[0].tasks).toHaveLength(1);
  expect((await device.request("POST",path,{body:{...payload,version:"0".repeat(64)}})).status).toBe(409);
  expect((await device.request("GET", "/api/plan")).json.plan.tasks).toHaveLength(1);
  expect((await device.request("POST",path,{body:{...payload,version:revised.json.version}})).status).toBe(201);
  const view = (await device.request("GET", "/api/plan")).json.plan;
  expect(view.id).toBe(planId);
  expect(view.tasks).toHaveLength(2);
  expect(view.tasks[0]).toEqual(before);
  expect(view.tasks[1]).toMatchObject({day:addDays(today,1),status:"pending"});
  expect((await device.request("GET","/api/frame")).json.planToday).toMatchObject({total:1,done:0});
  await t.db.query("update learner_profiles set exam_date_precision='exact', exam_date=$2 where user_id=$1", [userId,addDays(today,2)]);
  const limited = await device.request("GET", previewPath);
  expect(limited.json.days.slice(1).every((day) => day.state === "exam" && day.tasks.length === 0)).toBe(true);
});

it("marks exactly one matching due activity after a real completed practice, not a future or other learner task", async () => {
  const { device, userId } = await learner();
  const other = await learner();
  const today = tehranDay(t.clock.now());
  const week = tehranWeekStart(t.clock.now());
  const { rows: [plan] } = await t.db.query("insert into study_plans(user_id,week_start,path,phase,inputs) values($1,$2,'auto',1,'{}') returning id",[userId,week]);
  const { rows: [otherPlan] } = await t.db.query("insert into study_plans(user_id,week_start,path,phase,inputs) values($1,$2,'auto',1,'{}') returning id",[other.userId,week]);
  async function task(planId, day, sort) {
    return (await t.db.query("insert into plan_tasks(plan_id,day,original_day,sort,skill,kind,title_fa,title_en,minutes,match_rule) values($1,$2,$2,$3,'listening','review','تمرین','Practice',10,'skill') returning id",[planId,day,sort])).rows[0].id;
  }
  const first = await task(plan.id,today,1);
  await task(plan.id,today,2);
  await task(plan.id,addDays(today,1),3);
  await task(otherPlan.id,today,1);
  const {setId,itemId} = await practiceSet("listening",userId);
  const started = await device.request("POST","/api/practice/sets/"+setId+"/attempts");
  expect(started.status).toBe(201);
  const url = "/api/practice/attempts/"+started.json.attemptId+"/submit";
  const result = await device.request("POST",url,{body:{answers:[{itemId,value:"no"}]}});
  expect(result.status).toBe(200);
  expect((await device.request("GET","/api/frame")).json.planToday).toMatchObject({total:2,done:1});
  const rows = await t.db.query("select id,done_attempt_id from plan_tasks where status='done' and plan_id in ($1,$2)",[plan.id,otherPlan.id]);
  expect(rows.rows).toEqual([{id:first,done_attempt_id:started.json.attemptId}]);
  const review = await device.request("GET","/api/plan");
  expect(review.json.plan.tasks.find(task=>task.id===first)).toMatchObject({
    status:"done", whyFa:null, whyEn:null, completedAt:expect.any(String),
    practiceResult:{ status:"scored", rawScore:0, maxScore:1 }
  });
  const foreign = await t.db.query("select id from plan_tasks where plan_id=$1", [otherPlan.id]);
  await t.db.query("update plan_tasks set status='done', done_at=now(), done_attempt_id=$2 where id=$1",[foreign.rows[0].id,started.json.attemptId]);
  expect((await other.device.request("GET","/api/plan")).json.plan.tasks[0].practiceResult).toBeNull();

  expect((await device.request("POST",url,{body:{answers:[{itemId,value:"yes"}]}})).status).not.toBe(200);
  expect((await device.request("GET","/api/frame")).json.planToday.done).toBe(1);
  const blank = await device.request("POST","/api/practice/sets/"+setId+"/attempts");
  expect(blank.status).toBe(201);
  expect((await device.request("POST","/api/practice/attempts/"+blank.json.attemptId+"/submit",{body:{answers:[{itemId,value:""}]}})).status).toBe(200);
  expect((await device.request("GET","/api/frame")).json.planToday.done).toBe(1);

});
