import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { QUESTIONS } from "../src/bank.ts";
import { scoreAnswer } from "../src/scoring.ts";
import { followupChain } from "../src/followup.ts";
import { buildCases } from "../src/evaluate.ts";
import * as engine from "../docs/engine.js";
import { practice, examples } from "../docs/practice.js";

test("the browser bank, scores, evidence and follow-ups agree with the CLI", () => {
  assert.deepEqual(engine.QUESTIONS, QUESTIONS);
  for (const { question, answer } of buildCases()) {
    const expected = scoreAnswer(question, answer);
    const item = engine.getQuestion(question.id);
    assert.deepEqual(engine.scoreAnswer(item, answer), expected);
    assert.deepEqual(engine.followupChain(item, expected), followupChain(question, expected));
  }
});

test("each prompt has a short and full example, separate from personal work", () => {
  const session = practice();
  assert.deepEqual(Object.keys(examples), QUESTIONS.map(q => q.id));
  for (const q of QUESTIONS) {
    assert.equal(session.draft(q.id, "personal").text, "");
    for (const mode of ["short", "detailed"]) {
      const { text, score, follow } = session.review(q.id, mode);
      assert.deepEqual(score, scoreAnswer(q, text));
      if (mode === "short") assert.equal(follow.criterion, score.weakCriteria[0]);
      else {
        assert.ok(score.overall >= 4);
        assert.equal(follow, null);
      }
      for (const c of q.criteria) {
        for (const line of score.evidence[c.name]) {
          assert.ok(text.includes(line));
          assert.ok(c.signals.some(s => engine.signalHit(s, line.toLowerCase())));
        }
      }
    }
  }
  assert.deepEqual(session.log, []);
});

test("empty and repeated submissions cannot pad history or advance the prompt", () => {
  const id = QUESTIONS[0].id;
  const session = practice();
  const draft = session.draft(id, "personal");
  draft.text = "  ";
  assert.equal(session.review(id, "personal"), null);
  draft.text = examples[id].short;
  const first = session.review(id, "personal");
  draft.text += "  ";
  assert.equal(session.review(id, "personal"), first);
  assert.equal(draft.history.length, 1);
  assert.equal(session.log.length, 1);
  draft.text = examples[id].detailed;
  const revised = session.review(id, "personal");
  assert.deepEqual(revised.previous, first.score);
  assert.ok(revised.score.overall > first.score.overall);
  assert.equal(revised.follow, null);
  assert.equal(session.log.length, 2);
  assert.deepEqual(Object.keys(session.log[0]), ["id", "overall"]);
});

test("the three follow-ups are scoped to one question and one draft", () => {
  const session = practice();
  const [q, next] = QUESTIONS;
  const draft = session.draft(q.id, "personal");
  for (const depth of ["clarify", "probe", "challenge"]) {
    draft.text += "I would build a simple service. ";
    assert.equal(session.review(q.id, "personal").follow.depth, depth);
  }
  draft.text += "I would test it.";
  assert.equal(session.review(q.id, "personal").follow, null);
  assert.equal(session.review(q.id, "short").follow.depth, "clarify");
  assert.equal(session.draft(next.id, "personal").text, "");
  assert.equal(session.draft(q.id, "personal").text, draft.text);
  assert.deepEqual(practice().log, []);
});

test("the studio links its assets and controls", () => {
  const read = file => readFileSync(new URL("../docs/" + file, import.meta.url), "utf8");
  const html = read("index.html");
  const js = read("studio.js");
  for (const file of ["studio.css", "studio.js"]) {
    assert.ok(html.includes('="./' + file + '"'));
    assert.ok(read(file).length);
  }
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(ids.length, new Set(ids).size);
  for (const [, id] of js.matchAll(/byId\("([^"]+)"\)/g)) assert.ok(ids.includes(id), id);
  assert.doesNotMatch(js, /innerHTML|localStorage|sessionStorage|fetch\(/);
});
