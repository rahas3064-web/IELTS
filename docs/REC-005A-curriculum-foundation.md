# REC-005A curriculum foundation

The pilot catalogue is independent of the legacy chapter and station tables. The path version fixes the Speaking, Listening, Reading, Writing sequence. Lesson metadata has stable lesson, module and unit keys. Grammar and vocabulary can be primary lesson skills or integrated topics. The initial import contains one Speaking draft, two exam types and three entry variants per exam type. No fixture audio is part of the import.

## Reproduce in isolation

```powershell
node scripts/check-curriculum-draft.mjs
npm test -- server/curriculum/content.test.js server/routes/curriculum.test.js db/curriculum-upgrade.test.js db/schema-global.test.js
```

The draft check constructs `new PGlite()` without a directory, applies project SQL through the migration library, and imports the draft twice on that same in-memory handle. The HTTP tests use the in-memory HTTP harness and an ephemeral loopback port. The upgrade test runs 001–023 before inserting synthetic legacy records and applying 024. These commands do not call the production startup, migration or seed CLIs. No persistent database target is accepted by the draft check. The ordinary reference seed remains unchanged. `seedSpeakingDraft(db)` is an explicit importer for a caller-supplied database and does not publish content or release a path.

## Storage and release

- Migration `024_curriculum_foundation` adds RLS-enabled catalogue, mappings, prerequisite relations, approved asset bindings, trusted assessment evidence, executions and start receipts. It makes no writes to legacy tables.
- Mappings are unique by path version, station, exam type and entry variant. A path prerequisite must precede its dependent station by position, preventing cycles. Release permits one path version per curriculum. The API checks publication, content hash, matching approved audio, current entitlement and new-curriculum prerequisites before creating an execution.
- Published content and asset bindings cannot be updated or removed. Files must be ingested and approved with a verified checksum before release. At this stage the five audio files have scripts but no approved media. Publication through a product workflow is outside this stage. Synthetic approved rows are used only inside tests. No production writer exists for trusted Speaking evidence yet. A matching graded audio result must come from a trusted upstream workflow; legacy text-derived bands are never backfilled as trusted evidence.
- `SPEAKING_PILOT=false` by default. An explicit allowlist in `SPEAKING_PILOT_USER_IDS` is required even if the flag is true. Both settings are server-side. `SPEAKING_PILOT_EXTERNAL_FEEDBACK` is reserved and evaluates false in REC-005A. Turning the pilot off stops starts and leaves owned execution metadata readable. No pilot navigation or lesson screen is wired.

## HTTP surface

| Route | Contract |
|---|---|
| `GET /api/path/stations/:stationKey/eligibility` | Read-only eligibility, reason, entry status, recommendation, station assignment and resumable execution ID. Ordinary users outside the enabled cohort receive 404. |
| `POST /api/path/stations/:stationKey/start` | Authenticated learner and existing Origin guard. Requires `Idempotency-Key` and accepts `entryMode` as `placement_result` or `continue_unassessed`. Returns 201 for creation and 200 for resumption or replay. A conflicting key or ineligible state returns 409 with a reason; unmet subscription entitlement returns 403. `executionUrl` is live. `lessonUrl` is reserved for the later lesson-screen stage. |
| `GET /api/lesson-executions/:id` | Owner-only version and initial state, public lesson metadata, stage identifiers and fixed question. Answer keys, proof records, private storage keys and other users' data are excluded. |

The latest completed compatible attempt **with trusted, matching Speaking evidence** supplies the entry Band. In-range returns the recommended station without a write on GET; start persists the decision and the assessment reference. Above-range offers optional revision. Below-range returns `below_range` because no alternate approved lesson exists in this catalogue. A compatible completed assessment without valid Speaking evidence yields `unassessed_missing_speaking`. Without a completed compatible assessment, explicit continuation is required, and creates an execution with `unassessed_skipped` and no fabricated score. Start receipts and a database uniqueness constraint prevent concurrent duplicate executions.

## Later stages

Recording slots `r01_first` and `r02_repeat` reference the same fixed question. The execution pins a completion policy and content version. REC-005B can attach recording-specific consent and validation to those slots without changing the execution identity. A subsequent stage must add replacement/expiry recovery, a one-job analysis budget and evidence-based completion. The current schema contains no recording, consent, scoring, mastery or XP writer. It makes no claim that a one-second signal establishes speech.
