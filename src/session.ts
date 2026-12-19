// Session state machine and local JSON persistence.
// States: created -> in_progress -> paused -> in_progress -> completed.
// Answers live only in the session file the user chooses to save.
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { questionsFor } from "./bank.ts";
import { nextFollowup } from "./followup.ts";
import type { FollowUp, Question, Session, SessionEntry, SessionState } from "./models.ts";
import { parseSession } from "./models.ts";
import type { Grader } from "./scoring.ts";
import { scoreAnswer } from "./scoring.ts";

const ALLOWED: Record<SessionState, SessionState[]> = {
  created: ["in_progress"],
  in_progress: ["paused", "completed"],
  paused: ["in_progress", "completed"],
  completed: [],
};

export class SessionError extends Error {}

function now(): string {
  return new Date().toISOString();
}

export class PracticeSession {
  questions: Question[];
  session: Session;
  grader: Grader | undefined;

  constructor(category: string, session?: Session, grader?: Grader) {
    this.questions = questionsFor(category);
    this.grader = grader;
    this.session = session ?? {
      id: randomUUID().slice(0, 12),
      category,
      state: "created",
      startedAt: now(),
      completedAt: "",
      entries: [],
    };
    if (this.session.category !== category) {
      throw new SessionError("session category does not match requested category");
    }
  }

  get state(): SessionState {
    return this.session.state;
  }

  private move(target: SessionState): void {
    if (!ALLOWED[this.session.state].includes(target)) {
      throw new SessionError(`cannot move session from ${this.session.state} to ${target}`);
    }
    this.session.state = target;
  }

  start(): void {
    this.move("in_progress");
  }

  pause(): void {
    this.move("paused");
  }

  resume(): void {
    this.move("in_progress");
  }

  complete(): void {
    this.move("completed");
    this.session.completedAt = now();
  }

  nextQuestion(): Question | null {
    const answered = new Set(this.session.entries.map((entry) => entry.questionId));
    return this.questions.find((question) => !answered.has(question.id)) ?? null;
  }

  answer(question: Question, text: string): { entry: SessionEntry; followup: FollowUp | null } {
    if (this.session.state !== "in_progress") {
      throw new SessionError(`session is ${this.session.state}, answers need in_progress`);
    }
    const score = scoreAnswer(question, text, this.grader);
    const history = this.session.entries.flatMap((entry) => entry.followups);
    const followup = nextFollowup(question, score, history);
    const entry: SessionEntry = {
      questionId: question.id,
      category: question.category,
      answer: text,
      score,
      followups: followup ? [followup] : [],
    };
    this.session.entries.push(entry);
    return { entry, followup };
  }

  save(path: string): string {
    mkdirSync(dirname(path) || ".", { recursive: true });
    writeFileSync(path, JSON.stringify(this.session, null, 2) + "\n", "utf8");
    return path;
  }

  static load(path: string, grader?: Grader): PracticeSession {
    const session = parseSession(JSON.parse(readFileSync(path, "utf8")));
    return new PracticeSession(session.category, session, grader);
  }
}
