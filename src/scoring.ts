// Deterministic signal based scoring.
// The default grader looks for rubric evidence phrases plus structure
// signals (numbers, tradeoffs, specificity, sane length). It is fully
// offline and repeatable: same answer, same score, every run. A hosted
// model can replace it later through the Grader interface, but the
// practice loop never depends on one.
//
// Fairness rule, enforced by construction: scoring reads only the
// answer text and the rubric. It never reads or infers anything about
// the candidate.
import type { AnswerScore, Question } from "./models.ts";

export const WEAK_THRESHOLD = 2.5;
export const STRONG_THRESHOLD = 4.0;

const NUMBER = /\b\d[\d,.]*\s*(%|percent|ms|seconds?|minutes?|hours?|days?|weeks?|x|k|m|million|billion)?\b/g;
const TRADEOFF_WORDS = ["tradeoff", "trade-off", "however", "instead", "downside", "cost of", "on the other hand"];
const SPECIFIC_WORDS = [
  "redis", "kafka", "postgres", "dynamodb", "spark", "flink", "dbt", "sql",
  "cache", "queue", "index", "shard", "replica", "embedding",
  "prototype", "benchmark", "dashboard", "pipeline", "api",
];

// Adapter seam for a hosted model grader. Implementations return the
// same AnswerScore shape so follow up selection, sessions, and
// progress tracking stay unchanged.
export interface Grader {
  grade(question: Question, answer: string): AnswerScore;
}

function signalHit(signal: string, lowered: string): string | null {
  for (const alternative of signal.split("|")) {
    const phrase = alternative.trim();
    if (phrase && lowered.includes(phrase)) return phrase;
  }
  return null;
}

function evidenceSentences(answer: string, phrases: string[]): string[] {
  const sentences = (answer.match(/[^.!?]+[.!?]?/g) ?? [])
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const found: string[] = [];
  for (const sentence of sentences) {
    const lowered = sentence.toLowerCase();
    if (phrases.some((phrase) => lowered.includes(phrase))) {
      found.push(sentence.slice(0, 240));
    }
    if (found.length >= 3) break;
  }
  return found;
}

export function structureSignals(answer: string): Record<string, number> {
  const lowered = answer.toLowerCase();
  const words = lowered.split(/\s+/).filter(Boolean);
  const numbers = (lowered.match(NUMBER) ?? []).length;
  const tradeoffs = TRADEOFF_WORDS.filter((word) => lowered.includes(word)).length;
  const specific = SPECIFIC_WORDS.filter((word) => lowered.includes(word)).length;
  const count = words.length;
  let length: number;
  if (count === 0) length = 0;
  else if (count < 25) length = (count / 25) * 0.5;
  else if (count <= 450) length = 1;
  else length = Math.max(0.4, 1 - (count - 450) / 900);
  return {
    quantified: Math.min(1, numbers / 2),
    tradeoffs: Math.min(1, tradeoffs / 2),
    specificity: Math.min(1, specific / 4),
    length: Math.round(length * 1000) / 1000,
  };
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export class SignalGrader implements Grader {
  grade(question: Question, answer: string): AnswerScore {
    const text = (answer ?? "").trim();
    const lowered = text.toLowerCase();
    const words = lowered.split(/\s+/).filter(Boolean);
    const structure = structureSignals(text);
    const flags: string[] = [];

    const criterionScores: Record<string, number> = {};
    const evidence: Record<string, string[]> = {};
    let totalHits = 0;
    for (const criterion of question.criteria) {
      const hits: string[] = [];
      for (const signal of criterion.signals) {
        const phrase = signalHit(signal, lowered);
        if (phrase) hits.push(phrase);
      }
      totalHits += hits.length;
      const coverage = criterion.signals.length ? hits.length / criterion.signals.length : 0;
      // Coverage carries most of the score. Structure can lift a
      // covered criterion a little, never rescue an empty one.
      let score = coverage * 4.2;
      if (coverage > 0) {
        score += 0.8 * (0.4 * structure.quantified + 0.3 * structure.tradeoffs + 0.3 * structure.specificity);
      }
      criterionScores[criterion.name] = round3(Math.min(5, score));
      evidence[criterion.name] = evidenceSentences(text, hits);
    }

    const weightTotal = question.criteria.reduce((sum, c) => sum + c.weight, 0);
    let overall =
      question.criteria.reduce((sum, c) => sum + criterionScores[c.name] * c.weight, 0) / weightTotal;

    if (words.length < 5) {
      flags.push("empty_or_too_short");
      overall = Math.min(overall, 0.5);
    } else if (totalHits === 0) {
      flags.push("no_rubric_evidence");
      overall = Math.min(overall, 1.0);
    } else if (totalHits <= 2 && words.length >= 40) {
      flags.push("likely_off_topic");
      overall = Math.min(overall, 1.8);
    }
    if (structure.length < 0.5 && words.length >= 5) {
      flags.push("very_short_answer");
    }

    const weakCriteria = Object.entries(criterionScores)
      .sort((a, b) => a[1] - b[1])
      .filter(([, score]) => score < WEAK_THRESHOLD)
      .map(([name]) => name);

    return {
      questionId: question.id,
      overall: round3(Math.max(0, Math.min(5, overall))),
      criterionScores,
      evidence,
      weakCriteria,
      structure,
      flags,
      wordCount: words.length,
    };
  }
}

export function scoreAnswer(question: Question, answer: string, grader?: Grader): AnswerScore {
  return (grader ?? new SignalGrader()).grade(question, answer);
}
