import { afterAll, beforeAll, expect, it } from "vitest";
import { createTestApp, freshPhone } from "../test-support/http-app.js";
import { publishApprovedReading, withdrawApprovedReading } from "../services/publish-approved-reading.js";
import { legacyAcademicWriting } from "../services/learning-evidence.js";
import { readingSet, readingQuestions } from "../services/approved-reading.js";

let t;
beforeAll(async () => { t = await createTestApp(); });
afterAll(() => t.close());

async function learner() {
  const device = t.client();
  const signed = await t.signUp(device, freshPhone());
  await t.markReady(signed.json.user.id);
  return { device, id: signed.json.user.id };
}

it("keeps blank and partial historical familiarization from raising a level or tracking study", async () => {
  for (const partial of [false,true]) {
    const {device,id}=await learner();
    const started = await device.request("POST","/api/placement/attempts");
    expect(started.status).toBe(201);
    const path="/api/placement/attempts/"+started.json.attemptId;
    await t.db.query("update content_items set stem=stem || jsonb_build_object('prompt',$1::text,'promptEn',$1::text) where question_type='placement_write' and exam_type='academic'", [legacyAcademicWriting]);
    expect((await device.request("GET",path)).json.familiarization).toBe(true);
    for(const skill of ["listening","reading","writing","speaking"]){
      const section=path+"/skills/"+skill;
      expect((await device.request("POST",section+"/start")).status).toBe(200);
      const {json}=await device.request("GET",section);
      if(skill==="writing")expect(json.items[0].stem).toMatchObject({libraryTable:true,prompt:"The table shows how many books two library desks lent on Monday and Friday. Summarise the main differences."});
      if(skill==="reading"){
        const response=await device.request("PUT",section+"/answers",{body:{itemId:json.items[0].id,value:partial?"False":" \t "}});
        expect(response.status).toBe(200);
      }
      expect((await device.request("POST",section+"/complete")).status).toBe(200);
    }
    await t.db.query("update placement_skill_attempts set band=8 where attempt_id=$1",[started.json.attemptId]);
    await t.db.query("update placement_attempts set overall_band=8 where id=$1",[started.json.attemptId]);
    await t.db.query("insert into user_streaks (user_id,current,best,last_active_day) values ($1,1,1,current_date)",[id]);
    const report=(await device.request("GET","/api/placement/result?view=report")).json;
    expect(report).toMatchObject({familiarization:true,overall:null});
    expect(report.skills.every((item)=>item.band===null&&item.maxScore===null)).toBe(true);
    const frame=(await device.request("GET","/api/frame")).json;
    expect(frame).toMatchObject({streak:{current:0,best:0},path:{mode:"start"}});
    expect(frame.week.days.flatMap((day)=>day.activities)).toEqual([]);
    expect((await device.request("GET","/api/progress")).json).toMatchObject({studyDays:0,completedWork:0,hasAssessment:false});
    expect((await device.request("GET","/api/me")).json.placementCompleted).toBe(false);
  }
});

it("publishes one exact set, idempotently; takes a rollback without leaving content",async()=>{
  const rollback=new Error("requested rollback");
  await expect(t.db.transaction(async tx=>{
    await publishApprovedReading({transaction:work=>work(tx)});
    throw rollback;
  })).rejects.toBe(rollback);
  expect((await t.db.query("select id from practice_sets where id=$1",[readingSet.id])).rows).toEqual([]);
  expect(await publishApprovedReading(t.db)).toEqual({inserted:true,publishedSets:1,linkedQuestions:8});
  expect(await publishApprovedReading(t.db)).toEqual({inserted:false,publishedSets:1,linkedQuestions:8});
});

it("serves free reading in the dashboard and plan, protects review, and scores once without a band or fake time",async()=>{
  await publishApprovedReading(t.db);
  const {device,id}=await learner();
  const other=(await learner()).device;
  expect((await device.request("GET","/api/frame")).json.starterPractice).toMatchObject({id:readingSet.id,minutes:10});
  const preview=(await device.request("GET","/api/placement/plan/preview?minutes=25&days=0,1,2,3,4,5,6")).json;
  expect(preview.scheduledMinutes).toBe(10);
  expect((await device.request("POST","/api/placement/plan",{body:{dailyMinutes:25,studyDays:[0,1,2,3,4,5,6],version:preview.version}})).status).toBe(201);
  const opened=await device.request("POST",`/api/practice/sets/${readingSet.id}/attempts`);
  expect(opened.status).toBe(201);
  expect(opened.json.items).toHaveLength(8);
  expect(opened.json.items.every(item=>!Object.hasOwn(item,'correct')&&!Object.hasOwn(item,'evidence'))).toBe(true);
  const path="/api/practice/attempts/"+opened.json.attemptId;
  expect((await other.request("GET",path+"/reading")).status).toBe(404);
  expect((await t.client().request("GET",path+"/reading")).status).toBe(401);
  const first=readingQuestions[0];
  expect((await device.request("POST",path+"/submit",{body:{answers:[{itemId:first.id,value:""}]}})).status).toBe(400);
  expect((await device.request("PUT",path+"/reading",{body:{itemId:first.id,value:"wrong option"}})).status).toBe(400);
  expect((await device.request("PUT",path+"/reading",{body:{itemId:first.id,value:first.correct}})).status).toBe(200);
  expect((await device.request("GET",path+"/reading")).json.items[0].savedValue).toBe(first.correct);
  const body={answers:readingQuestions.map((item,index)=>({itemId:item.id,value:index===7?"":item.correct}))};
  const done=await device.request("POST",path+"/submit",{body});
  expect(done.status).toBe(200);
  expect(done.json).toMatchObject({raw:7,max:8,unanswered:1,band:null});
  expect(done.json.items[5]).toMatchObject({correct:"False",evidence:"Only qualified volunteers may work on electrical devices."});
  expect((await device.request("POST",path+"/submit",{body})).json).toEqual(done.json);
  expect((await other.request("POST",path+"/submit",{body})).status).toBe(404);
  expect((await t.db.query("select band,minutes_studied,counts_for_band from practice_attempts where id=$1",[opened.json.attemptId])).rows[0]).toMatchObject({band:null,minutes_studied:0,counts_for_band:false});
  expect((await t.db.query("select id from plan_tasks where done_attempt_id=$1",[opened.json.attemptId])).rows).toHaveLength(1);
  const progress=(await device.request("GET","/api/progress")).json;
  expect(progress).toMatchObject({completedWork:1,studyDays:1});
  expect((await device.request("GET","/api/frame")).json.streak).toMatchObject({current:1,activeToday:true});
  expect((await t.db.query("select count(*)::int n from practice_attempts where user_id=$1",[id])).rows[0].n).toBe(1);
  expect(await withdrawApprovedReading(t.db)).toEqual({withdrawn:true});
  expect((await device.request("GET","/api/practice/sets")).json.sets).toEqual([]);
  expect((await device.request("GET",path+"/reading")).json.raw).toBe(7);
});
