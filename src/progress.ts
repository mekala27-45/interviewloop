// Progress tracking across saved sessions.
// Trends compare the first half of answers against the second half, in
// session order. Small samples produce small claims: a trend or a
// regression flag needs at least four answers in the category.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { ProgressReport, Session } from "./models.ts";
import { parseSession } from "./models.ts";

export const REGRESSION_DROP = 0.5;
export const MIN_TREND_SAMPLES = 4;

export function loadSessions(directory: string): Session[] {
  let names: string[];
  try {
    if (!statSync(directory).isDirectory()) throw new Error("not a directory");
    names = readdirSync(directory);
  } catch {
    throw new Error(`sessions directory not found: ${directory}`);
  }
  const sessions: Session[] = [];
  for (const name of names.filter((n) => n.endsWith(".json")).sort()) {
    try {
      sessions.push(parseSession(JSON.parse(readFileSync(join(directory, name), "utf8"))));
    } catch {
      continue; // skip files that are not sessions, keep going
    }
  }
  sessions.sort((a, b) => (a.startedAt + a.id).localeCompare(b.startedAt + b.id));
  return sessions;
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 1000) / 1000;
}

function trend(values: number[]): number {
  if (values.length < MIN_TREND_SAMPLES) return 0;
  const half = Math.floor(values.length / 2);
  return Math.round((mean(values.slice(half)) - mean(values.slice(0, half))) * 1000) / 1000;
}

function sortedRecord(map: Map<string, number[]>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const key of [...map.keys()].sort()) out[key] = mean(map.get(key) ?? []);
  return out;
}

export function buildReport(sessions: Session[]): ProgressReport {
  const categoryScores = new Map<string, number[]>();
  const criterionScores = new Map<string, number[]>();
  const allScores: number[] = [];
  const push = (map: Map<string, number[]>, key: string, value: number) => {
    const list = map.get(key) ?? [];
    list.push(value);
    map.set(key, list);
  };
  for (const session of sessions) {
    for (const entry of session.entries) {
      allScores.push(entry.score.overall);
      push(categoryScores, entry.category, entry.score.overall);
      for (const [name, value] of Object.entries(entry.score.criterionScores)) {
        push(criterionScores, name, value);
      }
    }
  }

  const categoryAverages = sortedRecord(categoryScores);
  const criterionAverages = sortedRecord(criterionScores);
  const categoryTrends: Record<string, number> = {};
  for (const key of [...categoryScores.keys()].sort()) {
    categoryTrends[key] = trend(categoryScores.get(key) ?? []);
  }

  const regressions = Object.entries(categoryTrends)
    .filter(([name, value]) => value <= -REGRESSION_DROP && (categoryScores.get(name)?.length ?? 0) >= MIN_TREND_SAMPLES)
    .map(([name, value]) => `${name} dropped ${(-value).toFixed(2)} between the first and second half of practice`);

  const plan: string[] = [];
  for (const [name, average] of Object.entries(categoryAverages).sort((a, b) => a[1] - b[1]).slice(0, 2)) {
    plan.push(`Practice ${name} next, current average ${average.toFixed(2)} of 5.`);
  }
  const weakCriteria = Object.entries(criterionAverages)
    .sort((a, b) => a[1] - b[1])
    .filter(([, average]) => average < 3.5)
    .slice(0, 3);
  for (const [name, average] of weakCriteria) {
    plan.push(`Drill the ${name} criterion, current average ${average.toFixed(2)} of 5.`);
  }
  if (plan.length === 0) {
    plan.push("No sessions yet. Run a practice session to start the trend line.");
  }

  return {
    sessionCount: sessions.length,
    answerCount: allScores.length,
    overallAverage: mean(allScores),
    categoryAverages,
    criterionAverages,
    categoryTrends,
    regressions,
    practicePlan: plan,
  };
}

export function renderReport(report: ProgressReport): string {
  const lines: string[] = [
    `Sessions: ${report.sessionCount}  Answers: ${report.answerCount}  Overall average: ${report.overallAverage.toFixed(2)} of 5`,
    "",
    "Category averages and trends (second half minus first half):",
  ];
  const categories = Object.entries(report.categoryAverages);
  if (categories.length === 0) lines.push("  none yet");
  for (const [name, average] of categories) {
    const value = report.categoryTrends[name] ?? 0;
    lines.push(`  ${name.padEnd(18)} ${average.toFixed(2)}  trend ${value >= 0 ? "+" : ""}${value.toFixed(2)}`);
  }
  lines.push("", "Criterion averages, weakest first:");
  for (const [name, average] of Object.entries(report.criterionAverages).sort((a, b) => a[1] - b[1])) {
    lines.push(`  ${name.padEnd(22)} ${average.toFixed(2)}`);
  }
  if (report.regressions.length > 0) {
    lines.push("", "Regression flags:");
    for (const item of report.regressions) lines.push(`  ${item}`);
  }
  lines.push("", "Practice plan:");
  for (const item of report.practicePlan) lines.push(`  ${item}`);
  return lines.join("\n");
}
