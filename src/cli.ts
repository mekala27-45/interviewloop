// Command line interface.
// Commands: demo, practice, progress, eval. Practice is scripted by
// design: answers come from a file so a session is repeatable and easy
// to review later. There is no network call anywhere in this package.
import { readFileSync } from "node:fs";
import { CATEGORIES, questionsFor } from "./bank.ts";
import { renderEvaluation, runEvaluation } from "./evaluate.ts";
import type { FollowUp, SessionEntry } from "./models.ts";
import { sessionAverage } from "./models.ts";
import { buildReport, loadSessions, renderReport } from "./progress.ts";
import { PracticeSession } from "./session.ts";

// Scripted demo answers. The second one is deliberately thin on
// distributed state and tradeoffs so the adaptive follow up fires
// where a reader can see it.
export const DEMO_ANSWERS: Record<string, string> = {
  "sd-url-shortener":
    "This is read heavy, so I would design for low latency redirects and high " +
    "availability at 100 million requests per day. Keys use base62 encoding of a " +
    "counter, stored in a key value store like dynamodb, with a collision check " +
    "and ttl expiry for temporary links. A load balancer fronts stateless " +
    "servers, redis cache absorbs hot links, and sharding by key spreads writes " +
    "while replica reads scale out. However the main tradeoff is cache staleness " +
    "against latency, and the bottleneck under failure is the counter, so I " +
    "would preallocate key ranges per server as failover.",
  "sd-rate-limiter":
    "Each api key gets a limit, with burst allowance so normal clients are not " +
    "punished. I would use a token bucket because the window behavior is smooth " +
    "and the counter refills steadily. That should handle most cases for a " +
    "public api with thousands of clients and keep things fair overall.",
};

function printEntry(entry: SessionEntry, followup: FollowUp | null): void {
  const score = entry.score;
  console.log(`Score: ${score.overall.toFixed(2)} of 5 (${score.wordCount} words)`);
  for (const [name, value] of Object.entries(score.criterionScores)) {
    const marker = score.weakCriteria.includes(name) ? "  <- weak" : "";
    console.log(`  ${name.padEnd(22)} ${value.toFixed(2)}${marker}`);
    const span = (score.evidence[name] ?? [])[0];
    if (span) console.log(`    evidence: ${span}`);
  }
  if (score.flags.length > 0) console.log(`  flags: ${score.flags.join(", ")}`);
  if (followup) {
    console.log(`Follow up (${followup.depth}, targets ${followup.criterion}): ${followup.prompt}`);
    console.log(`  reason: ${followup.reason}`);
  } else {
    console.log("Follow up: none, answer cleared the bar or the cap was hit.");
  }
}

export function cmdDemo(): number {
  console.log("interviewloop demo: scripted system design session");
  console.log("=".repeat(60));
  const practice = new PracticeSession("system-design");
  practice.start();
  for (const question of practice.questions) {
    console.log(`\nQuestion: ${question.prompt}`);
    const answer = DEMO_ANSWERS[question.id];
    console.log(`Answer: ${answer}`);
    const { entry, followup } = practice.answer(question, answer);
    printEntry(entry, followup);
  }
  practice.complete();
  console.log("\n" + "=".repeat(60));
  console.log(`Session average: ${sessionAverage(practice.session).toFixed(2)} of 5`);
  console.log(renderReport(buildReport([practice.session])));
  return 0;
}

export function readAnswers(path: string): string[] {
  const text = readFileSync(path, "utf8").trim();
  if (path.endsWith(".json")) {
    const data: unknown = JSON.parse(text);
    const list = Array.isArray(data) ? data : (data as { answers?: unknown[] }).answers ?? [];
    return list.map((item) => String(item));
  }
  if (text.includes("\n---")) {
    return text.split("\n---").map((part) => part.trim()).filter(Boolean);
  }
  return text.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
}

interface PracticeOptions {
  category: string;
  answersPath: string;
  outPath: string;
}

export function cmdPractice(options: PracticeOptions): number {
  const questions = questionsFor(options.category);
  const answers = options.answersPath ? readAnswers(options.answersPath) : [];
  if (answers.length === 0) {
    console.log("No answers supplied. Pass --answers FILE with one answer per question,");
    console.log("separated by a line with ---, or a JSON list of strings.");
    console.log(`Questions in category ${options.category}:`);
    for (const question of questions) console.log(`  ${question.id}: ${question.prompt}`);
    return 2;
  }
  const practice = new PracticeSession(options.category);
  practice.start();
  questions.forEach((question, index) => {
    if (index >= answers.length) return;
    console.log(`\nQuestion: ${question.prompt}`);
    const { entry, followup } = practice.answer(question, answers[index]);
    printEntry(entry, followup);
  });
  practice.complete();
  console.log(`\nSession average: ${sessionAverage(practice.session).toFixed(2)} of 5`);
  if (options.outPath) {
    console.log(`Saved session to ${practice.save(options.outPath)}`);
  }
  return 0;
}

export function cmdProgress(sessionsDir: string): number {
  const sessions = loadSessions(sessionsDir);
  if (sessions.length === 0) {
    console.log(`No session files found in ${sessionsDir}`);
    return 2;
  }
  console.log(renderReport(buildReport(sessions)));
  return 0;
}

export function cmdEval(): number {
  const metrics = runEvaluation();
  console.log(renderEvaluation(metrics));
  return metrics.passed ? 0 : 1;
}

function flagValue(args: string[], flag: string): string {
  const index = args.indexOf(flag);
  return index >= 0 && index + 1 < args.length ? args[index + 1] : "";
}

export function main(argv: string[]): number {
  const [command, ...rest] = argv;
  try {
    switch (command) {
      case "demo":
        return cmdDemo();
      case "practice": {
        const category = flagValue(rest, "--category") || "system-design";
        if (![...CATEGORIES, "all"].includes(category)) {
          console.error(`error: unknown category ${category}, choose from ${CATEGORIES.join(", ")} or all`);
          return 2;
        }
        return cmdPractice({
          category,
          answersPath: flagValue(rest, "--answers"),
          outPath: flagValue(rest, "--out"),
        });
      }
      case "progress": {
        const dir = flagValue(rest, "--sessions");
        if (!dir) {
          console.error("error: progress needs --sessions DIR");
          return 2;
        }
        return cmdProgress(dir);
      }
      case "eval":
        return cmdEval();
      default:
        console.log("Usage: node src/cli.ts <demo|practice|progress|eval>");
        console.log("  demo");
        console.log("  practice --category NAME --answers FILE --out FILE");
        console.log("  progress --sessions DIR");
        console.log("  eval");
        return command ? 2 : 0;
    }
  } catch (error) {
    console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
    return 2;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = main(process.argv.slice(2));
}
