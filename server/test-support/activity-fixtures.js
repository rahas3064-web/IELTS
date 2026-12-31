// Test fixtures for learner activity (completed practice / placement / mock sections)
// and learner profiles. Used by the streak, frame and study-reminder tests. Not a test file.
import { insert, newMock, newPlacementVersion, newUser } from "../../db/test-helpers.js";

let versionSeq = 1000;

/** A verified, active learner with a completed profile. */
export async function newLearner(db, { studyDays = [0, 1, 2, 3, 4, 5, 6], reminderTime = "19:00", reminderEnabled = true, ...user } = {}) {
  const row = await newUser(db, { phone_verified_at: new Date("2026-01-01T00:00:00Z"), ...user });
  await insert(db, "learner_profiles", {
    user_id: row.id,
    exam_type: "academic",
    exam_date_precision: "unknown",
    daily_minutes: 30,
    study_days: `{${studyDays.join(",")}}`,
    reminder_time: reminderTime,
    reminder_sms_enabled: reminderEnabled,
    onboarding_completed_at: new Date("2026-01-02T00:00:00Z"),
  });
  return row;
}

async function validItem(db, skill) {
  const type = "activity_fixture_" + skill;
  await db.query(`insert into question_types(key,skill,name_fa,name_en,official_description)
    values ($1,$2,'آزمایشی','Fixture','Synthetic response fixture') on conflict(key) do nothing`,[type,skill]);
  return insert(db,"content_items",{
    skill,exam_type:"academic",question_type:type,stem:JSON.stringify({prompt:"Synthetic prompt"}),
    answer_key:skill==="writing"?null:JSON.stringify({correct:"Synthetic answer"}),status:"published",reviewed_at:new Date(),
  });
}

/** A finished practice attempt with a saved response. */
export async function completedPractice(db, userId, at) {
  const attempt = await insert(db,"practice_attempts", {
    user_id:userId,kind:"mock_scoring",skill:"writing",status:"scored",started_at:at,completed_at:at,
  });
  const item = await validItem(db,"writing");
  await insert(db,"practice_answers",{attempt_id:attempt.id,item_id:item.id,answer:JSON.stringify({value:"Synthetic answer"})});
  return attempt;
}

export async function completedPlacementSkill(db, userId, at) {
  const version = await newPlacementVersion(db, { version_no: (versionSeq += 1) });
  const attempt = await insert(db, "placement_attempts", {
    user_id: userId, version_id: version.id, status: "completed", started_at: at, completed_at: at,
  });
  const section = await insert(db,"placement_sections",{version_id:version.id,skill:"reading",time_limit_sec:60});
  const item = await validItem(db,"reading");
  await insert(db,"placement_section_items",{section_id:section.id,item_id:item.id});
  const skillAttempt = await insert(db, "placement_skill_attempts", {
    attempt_id: attempt.id, skill: "reading", status: "completed", started_at: at, deadline_at: at, completed_at: at,
  });
  await insert(db,"placement_answers",{skill_attempt_id:skillAttempt.id,item_id:item.id,answer:JSON.stringify({value:"Synthetic answer"})});
  return skillAttempt;
}

export async function completedMockSection(db, userId, at) {
  const mock = await newMock(db);
  const attempt = await insert(db, "mock_attempts", { user_id: userId, mock_id: mock.id, mode: "full", started_at: at });
  const skillAttempt = await insert(db, "mock_section_attempts", {
    mock_attempt_id: attempt.id, skill: "listening", status: "completed", started_at: at, deadline_at: at, completed_at: at,
  });
  const item = await validItem(db,"listening");
  await insert(db,"mock_answers",{section_attempt_id:skillAttempt.id,item_id:item.id,answer:JSON.stringify({value:"Synthetic answer"})});
  return skillAttempt;
}
