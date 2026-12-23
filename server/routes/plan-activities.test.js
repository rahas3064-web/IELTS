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
  await t.markReady(userId);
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

it("starts a newly created plan today, carries a scheduled task over the week boundary and reads persisted tasks", async () => {
  const offset = (6 - weekdayIndex(tehranDay(t.clock.now())) + 7) % 7;
  t.clock.advance(offset * 86400);
  const { device, userId } = await learner();
  const {rows:[version]} = await t.db.query("insert into placement_versions(exam_type,version_no,status,reviewed_at) values('academic',999,'published',now()) returning id");
  await t.db.query("insert into placement_attempts(user_id,version_id,status,completed_at) values($1,$2,'completed',now())", [userId,version.id]);
  expect((await device.request("POST","/api/placement/plan")).status).toBe(201);
  const today = tehranDay(t.clock.now());
  const view = await device.request("GET","/api/plan");
  expect(view.json.plan.today).toBe(today);
  expect(view.json.plan.tasks.map(task=>task.day)).toEqual([today,addDays(today,1),addDays(today,2)]);
  expect((await device.request("GET","/api/frame")).json.planToday).toMatchObject({total:1,done:0,hasPlan:true});
  t.clock.advance(86400);
  const next = await device.request("GET","/api/frame");
  expect(tehranWeekStart(t.clock.now())).not.toBe(tehranWeekStart(new Date(new Date(t.clock.now()).getTime()-86400000)));
  expect(next.json.planToday).toMatchObject({total:1,done:0,hasPlan:true});
  expect(next.json.planToday.tasks[0].skill).toBe("reading");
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
