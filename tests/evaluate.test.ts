import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { readAnswers } from "../src/cli.ts";
import { buildCases, GATES, runEvaluation } from "../src/evaluate.ts";

test("evaluation covers at least 30 labeled answers", () => {
  const cases = buildCases();
  assert.ok(cases.length >= 30);
  const labels = new Set(cases.map((item) => item.label));
  for (const label of ["strong", "partial", "weak", "off-topic", "evasive", "empty"]) {
    assert.ok(labels.has(label), label);
  }
});

test("partial cases plant exactly one weak criterion", () => {
  for (const item of buildCases().filter((c) => c.label === "partial")) {
    assert.ok(item.plantedWeak.length > 0);
    assert.ok(item.question.criteria.some((c) => c.name === item.plantedWeak));
  }
});

test("all quality gates pass with margin above trivial levels", () => {
  const metrics = runEvaluation();
  assert.equal(metrics.passed, true);
  assert.ok(metrics.orderingAccuracy >= GATES.orderingAccuracy);
  assert.ok(metrics.followupTargetingAccuracy >= GATES.followupTargetingAccuracy);
  assert.ok(metrics.refusalAccuracy >= GATES.refusalAccuracy);
  assert.ok(GATES.orderingAccuracy >= 0.85);
});

test("label averages order strong above partial above weak", () => {
  const { labelAverages } = runEvaluation();
  assert.ok(labelAverages.strong > labelAverages.partial);
  assert.ok(labelAverages.partial > labelAverages.weak);
  assert.ok(labelAverages["off-topic"] < 1);
  assert.ok(labelAverages.empty < 0.5);
});

test("readAnswers parses separator text files", () => {
  const dir = mkdtempSync(join(tmpdir(), "interviewloop-answers-"));
  const path = join(dir, "answers.txt");
  writeFileSync(path, "First answer here.\n---\nSecond answer here.\n");
  assert.deepEqual(readAnswers(path), ["First answer here.", "Second answer here."]);
});

test("readAnswers parses JSON list and object forms", () => {
  const dir = mkdtempSync(join(tmpdir(), "interviewloop-answers-"));
  const list = join(dir, "list.json");
  const object = join(dir, "object.json");
  writeFileSync(list, JSON.stringify(["one", "two"]));
  writeFileSync(object, JSON.stringify({ answers: ["three"] }));
  assert.deepEqual(readAnswers(list), ["one", "two"]);
  assert.deepEqual(readAnswers(object), ["three"]);
});
