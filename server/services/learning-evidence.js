export const legacyAcademicWriting = "The table below is invented for this placement. Desk A lent 12 books on Monday and 30 on Friday. Desk B lent 8 books on Monday and 8 on Friday. Describe the main numbers in the table.";
export const academicWriting = "The table shows how many books two library desks lent on Monday and Friday. Summarise the main differences.";

// Match the original catalogue by its item identities, not by test length or version number.
export function familiarizationSql(version) {
  return `coalesce((
    select count(*)=5 and count(distinct i.skill || ':' || (i.stem->>'prompt'))=5
      and count(*) filter(where i.skill='listening')=1 and count(*) filter(where i.skill='reading')=2
      and count(*) filter(where i.skill='writing')=1 and count(*) filter(where i.skill='speaking')=1
      and bool_and(i.audio_id is null and i.passage_id is null and
        case i.question_type
          when 'placement_note' then i.skill='listening' and i.stem->>'prompt'='When does the quiet room close?'
          when 'placement_tfng' then i.skill='reading' and i.stem->>'prompt' in
            ('Ball games are allowed in the garden.','The garden has a pond.')
          when 'placement_write' then i.skill='writing' and i.stem->>'prompt' in
            ('${legacyAcademicWriting}', '${academicWriting}',
             'Write a letter to your building manager about a stair light that has been out since Monday. Say what you need them to do.')
          when 'placement_cue' then i.skill='speaking' and i.stem->>'prompt'=
            'Describe a quiet place in your neighbourhood where you study.'
          else false end)
    from placement_sections section join placement_section_items link on link.section_id=section.id
    join content_items i on i.id=link.item_id where section.version_id=${version}
  ),false)`;
}

export function answeredSql(answer, item) {
  return `coalesce(${answer}.answer->>'value','') ~ '[^[:space:]]'
    and (case when jsonb_typeof(${item}.stem->'options')='array' then exists (
      select 1 from jsonb_array_elements_text(${item}.stem->'options') option_value
      where lower(btrim(option_value)) = lower(btrim(${answer}.answer->>'value'))
    ) else true end)`;
}

export function placementAnswerCountSql(skill, attempt) {
  return `(select count(*)::int from placement_answers answer
    join placement_section_items link on link.item_id=answer.item_id
    join placement_sections section on section.id=link.section_id
        and section.version_id=${attempt}.version_id and section.skill=${skill}.skill
    join content_items item on item.id=answer.item_id
    where answer.skill_attempt_id=${skill}.id and not item.is_dev_fixture
      and (${skill}.skill<>'listening' or (item.audio_id is not null and ${skill}.audio_started_at is not null))
      and ${answeredSql("answer","item")})`;
}

export function scoredSpeakingSql(skill, attempt) {
  return `exists (select 1 from speaking_recordings recording
    join placement_section_items link on link.item_id=recording.question_item_id
    join placement_sections section on section.id=link.section_id
        and section.version_id=${attempt}.version_id and section.skill=${skill}.skill
    where recording.context_type='placement' and recording.context_id=${skill}.id
      and recording.user_id=${attempt}.user_id and recording.score_state='scored'
      and recording.band=${skill}.band and recording.criteria ? 'PR' and not recording.injection)`;
}

export function placementSkillEvidenceSql(skill, attempt) {
  return `(case when ${skill}.skill='speaking' then ${scoredSpeakingSql(skill,attempt)}
    else ${placementAnswerCountSql(skill,attempt)}>0 end)`;
}

export function validPlacementSql(attempt) {
  return `${attempt}.status='completed' and ${attempt}.overall_band is not null
    and not (${familiarizationSql(attempt + ".version_id")})
    and (select count(*)=4 and count(distinct skill_attempt.skill)=4 from placement_skill_attempts skill_attempt
      where skill_attempt.attempt_id=${attempt}.id and skill_attempt.status='completed'
      and skill_attempt.band is not null and ${placementSkillEvidenceSql("skill_attempt",attempt)})`;
}

export function practiceEvidenceSql(attempt) {
  return `exists (select 1 from practice_answers answer join content_items item on item.id=answer.item_id
    where answer.attempt_id=${attempt}.id and not item.is_dev_fixture and ${answeredSql("answer","item")}
      and (${attempt}.set_id is null or exists(select 1 from practice_set_items link
        where link.set_id=${attempt}.set_id and link.item_id=item.id)))`;
}

export function mockEvidenceSql(section) {
  return `exists (select 1 from mock_answers answer join content_items item on item.id=answer.item_id
    where answer.section_attempt_id=${section}.id and not item.is_dev_fixture and ${answeredSql("answer","item")})`;
}
