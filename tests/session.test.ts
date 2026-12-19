import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { DEMO_ANSWERS } from "../src/cli.ts";
import { sessionAverage } from "../src/models.ts";
import { PracticeSession, SessionError } from "../src/session.ts";

test("session walks created to in_progress to completed", () => {
  const practice = new PracticeSession("system-design");
  assert.equal(practice.state, "created");
  practice.start();
  assert.equal(practice.state, "in_progress");
  practice.complete();
  assert.equal(practice.state, "completed");
  assert.ok(practice.session.completedAt.length > 0);
});

test("illegal transitions throw", () => {
  const practice = new PracticeSession("behavioral");
  assert.throws(() => practice.complete(), SessionError);
  assert.throws(() => practice.pause(), SessionError);
  practice.start();
  assert.throws(() => practice.start(), SessionError);
});

test("pause and resume round trip", () => {
  const practice = new PracticeSession("behavioral");
  practice.start();
  practice.pause();
  assert.throws(() => practice.answer(practice.questions[0], "text"), SessionError);
  practice.resume();
  const { entry } = practice.answer(practice.questions[0], "A short answer about a project.");
  assert.equal(entry.questionId, practice.questions[0].id);
});

test("answering records score and adaptive follow up", () => {
  const practice = new PracticeSession("system-design");
  practice.start();
  const limiter = practice.questions[1];
  const { entry, followup } = practice.answer(limiter, DEMO_ANSWERS["sd-rate-limiter"]);
  assert.equal(followup?.criterion, "distributed-state");
  assert.equal(entry.followups.length, 1);
  assert.ok(entry.score.overall < 3);
});

test("next question skips answered ones", () => {
  const practice = new PracticeSession("system-design");
  practice.start();
  assert.equal(practice.nextQuestion()?.id, "sd-url-shortener");
  practice.answer(practice.questions[0], DEMO_ANSWERS["sd-url-shortener"]);
  assert.equal(practice.nextQuestion()?.id, "sd-rate-limiter");
  practice.answer(practice.questions[1], DEMO_ANSWERS["sd-rate-limiter"]);
  assert.equal(practice.nextQuestion(), null);
});

test("save and load preserves entries and state for resume", () => {
  const dir = mkdtempSync(join(tmpdir(), "interviewloop-"));
  const path = join(dir, "session.json");
  const practice = new PracticeSession("machine-learning");
  practice.start();
  practice.answer(practice.questions[0], "Label churn over 30 days for a retention intervention.");
  practice.pause();
  practice.save(path);

  const loaded = PracticeSession.load(path);
  assert.equal(loaded.state, "paused");
  assert.equal(loaded.session.entries.length, 1);
  assert.equal(loaded.session.id, practice.session.id);
  loaded.resume();
  assert.equal(loaded.nextQuestion()?.id, "ml-recommendation");
});

test("session average is zero with no entries", () => {
  const practice = new PracticeSession("behavioral");
  assert.equal(sessionAverage(practice.session), 0);
});
