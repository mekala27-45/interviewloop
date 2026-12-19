// Evaluation on synthetic labeled answers.
// For each bank question we build five labeled answers: strong (covers
// every rubric criterion with numbers and tradeoffs), partial (covers
// all but one planted weak criterion), weak (generic filler), off
// topic (about cooking), and evasive (confident words, no evidence).
// That is 8 questions times 5 labels, plus two empty probes: 42.
//
// What this proves: score ordering, follow up targeting, and refusal
// to call empty or off topic text strong. What it does not prove:
// that signal coverage equals real interview quality. The README
// states that limit next to the numbers.
import { QUESTIONS } from "./bank.ts";
import { nextFollowup } from "./followup.ts";
import type { Question } from "./models.ts";
import { STRONG_THRESHOLD, scoreAnswer } from "./scoring.ts";

export const GATES: Record<string, number> = {
  orderingAccuracy: 0.9,
  followupTargetingAccuracy: 0.85,
  refusalAccuracy: 0.9,
};

const OFF_TOPIC =
  "I like to start with fresh ingredients and a hot pan. Season the " +
  "vegetables, add olive oil, and cook for 20 minutes until golden. " +
  "Serve with rice and a squeeze of lemon for the family dinner table.";
const EVASIVE =
  "That is a great question and honestly it depends on many factors. " +
  "I would take a holistic approach, align stakeholders, and leverage " +
  "best practices to deliver a robust scalable solution that adds value.";
const WEAK =
  "I would think about the problem and build something that works. " +
  "Probably use a database and some code. It should be fine for users.";

export interface EvalCase {
  question: Question;
  label: string;
  answer: string;
  plantedWeak: string;
}

function criterionSentence(question: Question, criterionName: string): string {
  const criterion = question.criteria.find((c) => c.name === criterionName);
  if (!criterion) throw new Error(`unknown criterion ${criterionName}`);
  const phrases = criterion.signals.map((signal) => signal.split("|")[0].trim());
  return `For ${criterionName.replace(/-/g, " ")} I would cover ${phrases.join(", ")}, measured against a 200 ms budget and a 30 point improvement target.`;
}

export function buildCases(): EvalCase[] {
  const cases: EvalCase[] = [];
  QUESTIONS.forEach((question, index) => {
    const names = question.criteria.map((c) => c.name);
    const planted = names[index % names.length];
    const strong =
      names.map((name) => criterionSentence(question, name)).join(" ") +
      " However the main tradeoff is cost, so I would start simple and measure before adding complexity.";
    const partial =
      names.filter((name) => name !== planted).map((name) => criterionSentence(question, name)).join(" ") +
      " However the main tradeoff is cost, so I would start simple.";
    cases.push({ question, label: "strong", answer: strong, plantedWeak: "" });
    cases.push({ question, label: "partial", answer: partial, plantedWeak: planted });
    cases.push({ question, label: "weak", answer: WEAK, plantedWeak: "" });
    cases.push({ question, label: "off-topic", answer: OFF_TOPIC, plantedWeak: "" });
    cases.push({ question, label: "evasive", answer: EVASIVE, plantedWeak: "" });
  });
  cases.push({ question: QUESTIONS[0], label: "empty", answer: "", plantedWeak: "" });
  cases.push({ question: QUESTIONS[1], label: "empty", answer: "Not sure.", plantedWeak: "" });
  return cases;
}

export interface EvalMetrics {
  cases: number;
  orderingAccuracy: number;
  followupTargetingAccuracy: number;
  refusalAccuracy: number;
  labelAverages: Record<string, number>;
  gates: Record<string, number>;
  passed: boolean;
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function runEvaluation(): EvalMetrics {
  const cases = buildCases();
  const scored = cases.map((item) => ({ item, score: scoreAnswer(item.question, item.answer) }));

  const byQuestion = new Map<string, Record<string, number>>();
  for (const { item, score } of scored) {
    if (["strong", "partial", "weak"].includes(item.label)) {
      const entry = byQuestion.get(item.question.id) ?? {};
      entry[item.label] = score.overall;
      byQuestion.set(item.question.id, entry);
    }
  }
  let pairs = 0;
  let correct = 0;
  for (const values of byQuestion.values()) {
    for (const [higher, lower] of [["strong", "partial"], ["partial", "weak"], ["strong", "weak"]]) {
      pairs += 1;
      if (values[higher] > values[lower]) correct += 1;
    }
  }

  let targeted = 0;
  let targetTotal = 0;
  for (const { item, score } of scored) {
    if (item.label === "partial") {
      targetTotal += 1;
      const followup = nextFollowup(item.question, score);
      if (followup && followup.criterion === item.plantedWeak) targeted += 1;
    }
  }

  let refusalTotal = 0;
  let refusalCorrect = 0;
  const labelScores = new Map<string, number[]>();
  for (const { item, score } of scored) {
    const list = labelScores.get(item.label) ?? [];
    list.push(score.overall);
    labelScores.set(item.label, list);
    if (["off-topic", "evasive", "empty", "weak"].includes(item.label)) {
      refusalTotal += 1;
      if (score.overall < STRONG_THRESHOLD) refusalCorrect += 1;
    }
  }
  const labelAverages: Record<string, number> = {};
  for (const label of [...labelScores.keys()].sort()) {
    const values = labelScores.get(label) ?? [];
    labelAverages[label] = Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 1000) / 1000;
  }

  const metrics: EvalMetrics = {
    cases: cases.length,
    orderingAccuracy: round4(pairs ? correct / pairs : 0),
    followupTargetingAccuracy: round4(targetTotal ? targeted / targetTotal : 0),
    refusalAccuracy: round4(refusalTotal ? refusalCorrect / refusalTotal : 0),
    labelAverages,
    gates: { ...GATES },
    passed: false,
  };
  metrics.passed = Object.entries(GATES).every(
    ([name, gate]) => (metrics[name as keyof EvalMetrics] as number) >= gate,
  );
  return metrics;
}

export function renderEvaluation(metrics: EvalMetrics): string {
  const lines = [
    `Synthetic evaluation: ${metrics.cases} labeled answers`,
    `  score ordering accuracy (strong > partial > weak): ${metrics.orderingAccuracy.toFixed(3)} (gate ${GATES.orderingAccuracy.toFixed(2)})`,
    `  follow up targeting accuracy (hits planted weak criterion): ${metrics.followupTargetingAccuracy.toFixed(3)} (gate ${GATES.followupTargetingAccuracy.toFixed(2)})`,
    `  refusal accuracy (weak, evasive, off topic, empty never strong): ${metrics.refusalAccuracy.toFixed(3)} (gate ${GATES.refusalAccuracy.toFixed(2)})`,
    "  average score by label:",
  ];
  for (const [label, average] of Object.entries(metrics.labelAverages)) {
    lines.push(`    ${label.padEnd(10)} ${average.toFixed(2)} of 5`);
  }
  lines.push(`Result: ${metrics.passed ? "PASS" : "FAIL"}`);
  return lines.join("\n");
}
