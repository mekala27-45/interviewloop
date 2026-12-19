// Core data models for interviewloop.
// Plain interfaces plus small conversion helpers. No scoring logic
// lives here, which keeps serialization boring and testable.

export interface RubricCriterion {
  name: string;
  description: string;
  weight: number;
  // Evidence phrases. A signal may list alternatives separated by a
  // pipe, for example "cache|redis".
  signals: string[];
}

export interface Question {
  id: string;
  category: string;
  prompt: string;
  criteria: RubricCriterion[];
  followups: Record<string, string>;
}

export interface AnswerScore {
  questionId: string;
  overall: number; // 0 to 5
  criterionScores: Record<string, number>;
  evidence: Record<string, string[]>;
  weakCriteria: string[];
  structure: Record<string, number>;
  flags: string[];
  wordCount: number;
}

export type FollowUpDepth = "clarify" | "probe" | "challenge";

export interface FollowUp {
  questionId: string;
  criterion: string;
  depth: FollowUpDepth;
  prompt: string;
  reason: string;
}

export interface SessionEntry {
  questionId: string;
  category: string;
  answer: string;
  score: AnswerScore;
  followups: FollowUp[];
}

export type SessionState = "created" | "in_progress" | "paused" | "completed";

export interface Session {
  id: string;
  category: string;
  state: SessionState;
  startedAt: string;
  completedAt: string;
  entries: SessionEntry[];
}

export interface ProgressReport {
  sessionCount: number;
  answerCount: number;
  overallAverage: number;
  categoryAverages: Record<string, number>;
  criterionAverages: Record<string, number>;
  categoryTrends: Record<string, number>;
  regressions: string[];
  practicePlan: string[];
}

export function sessionAverage(session: Session): number {
  if (session.entries.length === 0) return 0;
  const total = session.entries.reduce((sum, entry) => sum + entry.score.overall, 0);
  return Math.round((total / session.entries.length) * 1000) / 1000;
}

export function parseSession(data: unknown): Session {
  const raw = data as Session;
  if (!raw || typeof raw.id !== "string" || typeof raw.category !== "string") {
    throw new Error("not a session file");
  }
  if (!Array.isArray(raw.entries)) {
    throw new Error("session entries missing");
  }
  return {
    id: raw.id,
    category: raw.category,
    state: raw.state ?? "created",
    startedAt: raw.startedAt ?? "",
    completedAt: raw.completedAt ?? "",
    entries: raw.entries,
  };
}
