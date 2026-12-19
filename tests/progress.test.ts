import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { Session } from "../src/models.ts";
import { buildReport, loadSessions, renderReport } from "../src/progress.ts";
import { PracticeSession } from "../src/session.ts";

function fakeSession(id: string, scores: number[]): Session {
  return {
    id,
    category: "system-design",
    state: "completed",
    startedAt: `2026-01-${id.padStart(2, "0")}T00:00:00Z`,
    completedAt: "",
    entries: scores.map((overall, index) => ({
      questionId: `q${index}`,
      category: "system-design",
      answer: "answer",
      followups: [],
      score: {
        questionId: `q${index}`,
        overall,
        criterionScores: { scaling: overall, tradeoffs: overall - 0.5 },
        evidence: {},
        weakCriteria: [],
        structure: {},
        flags: [],
        wordCount: 50,
      },
    })),
  };
}

test("empty history still renders a plan", () => {
  const report = buildReport([]);
  assert.equal(report.answerCount, 0);
  assert.ok(report.practicePlan[0].includes("No sessions yet"));
});

test("category and criterion averages are computed", () => {
  const report = buildReport([fakeSession("1", [4, 2])]);
  assert.equal(report.overallAverage, 3);
  assert.equal(report.categoryAverages["system-design"], 3);
  assert.equal(report.criterionAverages["tradeoffs"], 2.5);
});

test("improving trend is positive with enough samples", () => {
  const report = buildReport([fakeSession("1", [2, 2, 4, 4])]);
  assert.equal(report.categoryTrends["system-design"], 2);
  assert.deepEqual(report.regressions, []);
});

test("regression flag fires on a real drop", () => {
  const report = buildReport([fakeSession("1", [4.5, 4.5, 3, 3])]);
  assert.equal(report.regressions.length, 1);
  assert.ok(report.regressions[0].includes("system-design"));
});

test("small samples do not produce trend claims", () => {
  const report = buildReport([fakeSession("1", [5, 1])]);
  assert.equal(report.categoryTrends["system-design"], 0);
  assert.deepEqual(report.regressions, []);
});

test("practice plan names weakest category and criteria", () => {
  const report = buildReport([fakeSession("1", [2, 2, 2, 2])]);
  assert.ok(report.practicePlan.some((line) => line.includes("system-design")));
  assert.ok(report.practicePlan.some((line) => line.includes("tradeoffs")));
});

test("loadSessions reads session files and skips junk", () => {
  const dir = mkdtempSync(join(tmpdir(), "interviewloop-progress-"));
  const practice = new PracticeSession("behavioral");
  practice.start();
  practice.answer(practice.questions[0], "A project story with a team decision.");
  practice.complete();
  practice.save(join(dir, "one.json"));
  writeFileSync(join(dir, "junk.json"), JSON.stringify({ hello: "world" }));
  writeFileSync(join(dir, "notes.txt"), "ignore me");
  const sessions = loadSessions(dir);
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].category, "behavioral");
});

test("loadSessions rejects a missing directory", () => {
  assert.throws(() => loadSessions("/no/such/dir/interviewloop"), /not found/);
});

test("rendered report includes plan and averages", () => {
  const text = renderReport(buildReport([fakeSession("1", [3, 3, 3, 3])]));
  assert.ok(text.includes("Practice plan:"));
  assert.ok(text.includes("system-design"));
});
