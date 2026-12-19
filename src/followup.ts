// Adaptive follow up selection.
// Rules, in order:
// 1. Weakest criterion first, because that is where practice pays off.
// 2. Depth ladder per criterion: clarify, then probe, then challenge.
// 3. No repeat of the same question, criterion, and depth in a session.
// 4. Stop when the answer is already strong, the per question cap is
//    hit, or every weak criterion has been challenged.
import type { AnswerScore, FollowUp, FollowUpDepth, Question } from "./models.ts";
import { STRONG_THRESHOLD } from "./scoring.ts";

export const DEPTHS: FollowUpDepth[] = ["clarify", "probe", "challenge"];
export const MAX_FOLLOWUPS_PER_QUESTION = 3;

const DEPTH_PREFIX: Record<FollowUpDepth, string> = {
  clarify: "Clarify this part: ",
  probe: "Go deeper: ",
  challenge: "Push on this: ",
};

function depthFor(score: number, priorCount: number): FollowUpDepth {
  if (priorCount >= 2) return "challenge";
  if (priorCount === 1) return "probe";
  if (score < 1.0) return "clarify";
  if (score < 2.0) return "probe";
  return "challenge";
}

export function nextFollowup(
  question: Question,
  score: AnswerScore,
  history: FollowUp[] = [],
): FollowUp | null {
  const mine = history.filter((item) => item.questionId === question.id);
  if (mine.length >= MAX_FOLLOWUPS_PER_QUESTION) return null;
  if (score.overall >= STRONG_THRESHOLD && score.weakCriteria.length === 0) return null;
  if (score.weakCriteria.length === 0) return null;

  const used = new Set(mine.map((item) => `${item.criterion}:${item.depth}`));
  for (const criterionName of score.weakCriteria) {
    const prior = mine.filter((item) => item.criterion === criterionName).length;
    let depth: FollowUpDepth | null = depthFor(score.criterionScores[criterionName], prior);
    while (depth && used.has(`${criterionName}:${depth}`)) {
      const index = DEPTHS.indexOf(depth);
      depth = index === DEPTHS.length - 1 ? null : DEPTHS[index + 1];
    }
    if (!depth) continue;
    const template =
      question.followups[criterionName] ??
      `Can you expand on ${criterionName} with a concrete example?`;
    return {
      questionId: question.id,
      criterion: criterionName,
      depth,
      prompt: DEPTH_PREFIX[depth] + template,
      reason: `criterion ${criterionName} scored ${score.criterionScores[criterionName].toFixed(2)} of 5`,
    };
  }
  return null;
}

export function followupChain(
  question: Question,
  score: AnswerScore,
  history: FollowUp[] = [],
  limit: number = MAX_FOLLOWUPS_PER_QUESTION,
): FollowUp[] {
  const planned = [...history];
  const result: FollowUp[] = [];
  for (let i = 0; i < limit; i += 1) {
    const item = nextFollowup(question, score, planned);
    if (!item) break;
    result.push(item);
    planned.push(item);
  }
  return result;
}
