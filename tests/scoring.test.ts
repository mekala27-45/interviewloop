import assert from "node:assert/strict";
import { test } from "node:test";
import { getQuestion } from "../src/bank.ts";
import { DEMO_ANSWERS } from "../src/cli.ts";
import { scoreAnswer, structureSignals, STRONG_THRESHOLD } from "../src/scoring.ts";

const question = getQuestion("sd-url-shortener");

test("strong scripted answer scores strong with no weak criteria", () => {
  const score = scoreAnswer(question, DEMO_ANSWERS["sd-url-shortener"]);
  assert.ok(score.overall >= STRONG_THRESHOLD, `got ${score.overall}`);
  assert.deepEqual(score.weakCriteria, []);
});

test("empty answer is refused, not scored strong", () => {
  const score = scoreAnswer(question, "");
  assert.ok(score.overall <= 0.5);
  assert.ok(score.flags.includes("empty_or_too_short"));
});

test("off topic answer gets no rubric evidence credit", () => {
  const score = scoreAnswer(
    question,
    "Season the vegetables with olive oil and cook in a hot pan for twenty minutes until golden and crisp for dinner.",
  );
  assert.ok(score.overall <= 1.0);
  assert.ok(score.flags.includes("no_rubric_evidence"));
});

test("partial answer scores between weak and strong", () => {
  const partial = scoreAnswer(
    question,
    "It is read heavy with low latency needs. I would use base62 keys in dynamodb with a redis cache in front.",
  );
  const weak = scoreAnswer(question, "Use a database and some code, it will be fine.");
  const strong = scoreAnswer(question, DEMO_ANSWERS["sd-url-shortener"]);
  assert.ok(partial.overall > weak.overall);
  assert.ok(partial.overall < strong.overall);
});

test("weak criteria are sorted weakest first", () => {
  const score = scoreAnswer(question, "Read heavy, latency matters, availability matters, 100 million requests.");
  assert.ok(score.weakCriteria.length >= 2);
  const values = score.weakCriteria.map((name) => score.criterionScores[name]);
  assert.deepEqual(values, [...values].sort((a, b) => a - b));
});

test("evidence spans come from the answer text", () => {
  const score = scoreAnswer(question, DEMO_ANSWERS["sd-url-shortener"]);
  assert.ok(score.evidence["scaling"].some((span) => span.toLowerCase().includes("cache")));
});

test("scoring is deterministic", () => {
  const a = scoreAnswer(question, DEMO_ANSWERS["sd-rate-limiter"]);
  const b = scoreAnswer(getQuestion("sd-rate-limiter"), DEMO_ANSWERS["sd-rate-limiter"]);
  assert.equal(scoreAnswer(question, DEMO_ANSWERS["sd-url-shortener"]).overall,
    scoreAnswer(question, DEMO_ANSWERS["sd-url-shortener"]).overall);
  assert.ok(a.overall >= 0 && b.overall >= 0);
});

test("structure signals reward numbers and tradeoffs", () => {
  const rich = structureSignals("Latency fell 40 percent to 120 ms. However cost rose instead of falling.");
  const plain = structureSignals("It works well and users like it a lot overall today.");
  assert.ok(rich.quantified > plain.quantified);
  assert.ok(rich.tradeoffs > plain.tradeoffs);
});

test("very long answers lose length credit but are not zeroed", () => {
  const long = structureSignals("word ".repeat(900));
  assert.ok(long.length < 1);
  assert.ok(long.length >= 0.4);
});

test("signal alternatives match either phrase", () => {
  const score = scoreAnswer(question, "A cdn in front, a load balancer, partition the data, replication for reads, plus more words here to pass length.");
  assert.ok(score.criterionScores["scaling"] > 2.5);
});
