import assert from "node:assert/strict";
import { test } from "node:test";
import { CATEGORIES, QUESTIONS, getQuestion, questionsFor } from "../src/bank.ts";

test("bank covers four categories", () => {
  assert.deepEqual(CATEGORIES, ["behavioral", "data-engineering", "machine-learning", "system-design"]);
});

test("each category has two questions", () => {
  for (const category of CATEGORIES) assert.equal(questionsFor(category).length, 2);
});

test("all returns every question", () => {
  assert.equal(questionsFor("all").length, QUESTIONS.length);
  assert.equal(QUESTIONS.length, 8);
});

test("unknown category throws with choices listed", () => {
  assert.throws(() => questionsFor("cooking"), /unknown category/);
});

test("every question has four weighted criteria with signals", () => {
  for (const question of QUESTIONS) {
    assert.equal(question.criteria.length, 4);
    for (const criterion of question.criteria) {
      assert.ok(criterion.weight > 0);
      assert.ok(criterion.signals.length >= 3);
    }
  }
});

test("every criterion has a follow up template", () => {
  for (const question of QUESTIONS) {
    for (const criterion of question.criteria) {
      assert.ok(question.followups[criterion.name]?.length > 10);
    }
  }
});

test("question ids are unique and lookup works", () => {
  assert.equal(new Set(QUESTIONS.map((q) => q.id)).size, QUESTIONS.length);
  assert.equal(getQuestion("sd-url-shortener").category, "system-design");
  assert.throws(() => getQuestion("nope"), /unknown question/);
});
