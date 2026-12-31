import { afterAll, beforeAll, expect, it } from "vitest";
import { createTestApp, freshPhone } from "../test-support/http-app.js";

let t;
beforeAll(async () => { t = await createTestApp(); });
afterAll(() => t.close());

async function learner() {
  const device = t.client();
  const response = await t.signUp(device, freshPhone());
  const id = response.json.user.id;
  await t.db.query("insert into learner_profiles(user_id,exam_type,exam_date_precision) values($1,'academic','unknown')",[id]);
  return { device,id };
}

it("protects the report and returns a truthful fresh state", async () => {
  expect((await t.client().request("GET","/api/progress")).status).toBe(401);
  const { device } = await learner();
  expect((await device.request("GET","/api/progress?skill=bogus")).status).toBe(400);
  const { status, json } = await device.request("GET","/api/progress");
  expect(status).toBe(200);
  expect(json).toMatchObject({ target:null,examDate:null,studyDays:0,completedWork:0,hasAssessment:false,plan:{assigned:0,done:0},action:{type:"placement"} });
  expect(json.skills.every(skill=>skill.assessment===null&&skill.practice===null)).toBe(true);
});

it("uses comparable scored item sets in range and gives review only to the owner", async () => {
  const owner=await learner(), other=await learner();
  const {db}=t;
  await db.query("insert into question_types (key,skill,name_fa,name_en,official_description) values ('test_progress','reading','خواندن','Reading','Synthetic')");
  const { rows:[item] }=await db.query("insert into content_items(skill,exam_type,question_type,stem,answer_key,status,reviewed_at) values ('reading','academic','test_progress','{\"prompt\":\"Synthetic question\"}','{\"correct\":\"yes\"}','published',now()) returning id");
  const { rows:[set] }=await db.query("insert into practice_sets(kind,skill,exam_type,question_type,title_fa,title_en,est_minutes,status,reviewed_at,is_free) values ('skill_set','reading','academic','test_progress','تمرین آزمایشی','Synthetic practice',10,'published',now(),true) returning id");
  await db.query("insert into practice_set_items(set_id,item_id) values ($1,$2)",[set.id,item.id]);
  t.clock.advance(15);
  for(const [raw,answer] of [[1,"yes"],[0,"private-answer"]]) {
    const { rows:[attempt] }=await db.query("insert into practice_attempts(user_id,set_id,kind,skill,status,completed_at,raw_score,max_score) values ($1,$2,'skill_set','reading','scored',$3,$4,1) returning id",[owner.id,set.id,t.clock.now(),raw]);
    await db.query("insert into practice_answers(attempt_id,item_id,answer,is_correct) values($1,$2,$3,$4)",[attempt.id,item.id,JSON.stringify({value:answer}),Boolean(raw)]);
    t.clock.advance(2);
  }
  const route="/api/progress?skill=reading";
  const { json, status }=await owner.device.request("GET",route);
  expect(status).toBe(200);
  expect(json.detail.comparison).toMatchObject({before:{raw:1,total:1},after:{raw:0,total:1}});
  expect(json.detail.mistake).toMatchObject({answer:"private-answer",correct:"yes"});
  expect(json.skills.find(row=>row.skill==="reading")).toMatchObject({count:2,assessment:null});
  const stranger=(await other.device.request("GET",route)).json;
  expect(stranger.detail).toMatchObject({comparison:null,mistake:null,history:[]});
  expect(JSON.stringify(stranger)).not.toContain("private-answer");
  t.clock.advance(8*86400);
  expect((await owner.device.request("GET",route)).json.detail.history).toEqual([]);
  expect((await owner.device.request("GET",route+"&period=30")).json.detail.history).toHaveLength(2);
  await db.query("update content_items set updated_at=now(), answer_key='{\"correct\":\"changed\"}' where id=$1",[item.id]);
  // Explicitly mark the item's edited timestamp newer than both stored submissions.
  await db.query("update practice_attempts set completed_at=now()-interval '5 minutes' where user_id=$1",[owner.id]);
  const changed=(await owner.device.request("GET",route+"&period=all")).json;
  expect(changed.detail.comparison).toBeNull();
  expect(changed.detail.mistake).toBeNull();
});


it("reports only the latest compatible placement evidence, without turning raw counts into bands", async () => {
  const { device,id }=await learner();
  const {db}=t;
  await db.query("insert into question_types(key,skill,name_fa,name_en,official_description) values('progress_evidence','reading','خواندن','Reading','Synthetic')");
  const {rows:[item]}=await db.query("insert into content_items(skill,exam_type,question_type,stem,answer_key,status,reviewed_at) values('reading','both','progress_evidence','{}','{\"correct\":\"yes\"}','published',now()) returning id");
  const at=t.clock.now().getTime();
  for(const [type,order,raw,band] of [["academic",1,2,7],["academic",2,1,6],["general",3,3,8]]){
    const {rows:[version]}=await db.query("insert into placement_versions(exam_type,version_no,status,reviewed_at) values ($1,$2,'published',now()) returning id",[type,order+300]);
    const date=new Date(at-(4-order)*1000);
    const {rows:[attempt]}=await db.query("insert into placement_attempts(user_id,version_id,status,completed_at) values ($1,$2,'completed',$3) returning id",[id,version.id,date]);
    const {rows:[section]}=await db.query("insert into placement_sections(version_id,skill,time_limit_sec) values($1,'reading',60) returning id",[version.id]);
    await db.query("insert into placement_section_items(section_id,item_id) values($1,$2)",[section.id,item.id]);
    const {rows:[skill]}=await db.query("insert into placement_skill_attempts(attempt_id,skill,status,started_at,deadline_at,completed_at,raw_score,max_score,band) values ($1,'reading','completed',$2,$2,$2,$3,3,$4) returning id",[attempt.id,date,raw,band]);
    await db.query("insert into placement_answers(skill_attempt_id,item_id,answer) values($1,$2,$3)",[skill.id,item.id,JSON.stringify({value:"yes"})]);
    if(order===1)await db.query("insert into placement_skill_attempts(attempt_id,skill,status,started_at,deadline_at,completed_at,band) values ($1,'speaking','completed',$2,$2,$2,7)",[attempt.id,date]);
  }
  const {json}=await device.request("GET","/api/progress");
  expect(json.hasAssessment).toBe(true);
  expect(json.skills.find(row=>row.skill==="reading")).toMatchObject({assessment:{raw:1,total:3,band:null},practice:null});
  expect(json.skills.find(row=>row.skill==="speaking").assessment).toBeNull();
});
