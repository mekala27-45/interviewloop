import assert from "node:assert/strict";
import { test } from "node:test";
import { getQuestion } from "../src/bank.ts";
import { DEMO_ANSWERS } from "../src/cli.ts";
import { followupChain, nextFollowup } from "../src/followup.ts";
import { scoreAnswer } from "../src/scoring.ts";

const limiter = getQuestion("sd-rate-limiter");
const weakScore = scoreAnswer(limiter, DEMO_ANSWERS["sd-rate-limiter"]);

test("follow up targets the weakest criterion", () => {
  const followup = nextFollowup(limiter, weakScore);
  assert.equal(followup?.criterion, weakScore.weakCriteria[0]);
  assert.equal(followup?.criterion, "distributed-state");
});

test("missing criterion starts at clarify depth", () => {
  assert.equal(nextFollowup(limiter, weakScore)?.depth, "clarify");
});

test("strong answer gets no follow up", () => {
  const shortener = getQuestion("sd-url-shortener");
  const score = scoreAnswer(shortener, DEMO_ANSWERS["sd-url-shortener"]);
  assert.equal(nextFollowup(shortener, score), null);
});

test("chain never repeats criterion and depth", () => {
  const chain = followupChain(limiter, weakScore);
  const keys = chain.map((item) => `${item.criterion}:${item.depth}`);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(chain.length >= 2);
});

test("chain respects the per question cap", () => {
  const empty = scoreAnswer(limiter, "");
  assert.ok(followupChain(limiter, empty, [], 10).length <= 3);
});

test("history blocks repeats and walks the depth ladder", () => {
  const first = nextFollowup(limiter, weakScore);
  assert.ok(first);
  const second = nextFollowup(limiter, weakScore, [first]);
  assert.ok(second);
  assert.notEqual(`${second.criterion}:${second.depth}`, `${first.criterion}:${first.depth}`);
});

test("follow up prompt carries the bank template and a reason", () => {
  const followup = nextFollowup(limiter, weakScore);
  assert.ok(followup?.prompt.includes("race conditions"));
  assert.ok(followup?.reason.includes("distributed-state"));
});
