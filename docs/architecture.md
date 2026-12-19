# Architecture

interviewloop is a small TypeScript package with no dependencies. Node 22 or newer runs the source directly through type stripping, so there is no build step. The code sticks to erasable TypeScript syntax only: interfaces, type annotations, and type aliases. No enums, no namespaces, no parameter properties. Imports use explicit `.ts` extensions, which Node requires for direct execution.

## Modules

- `src/models.ts` holds shared types: `Question`, `RubricCriterion`, `AnswerScore`, `FollowUp`, `Session`, `SessionEntry`, and `ProgressReport`, plus session average and parsing helpers. No scoring logic lives here.
- `src/bank.ts` is the built in question bank. Eight questions across system-design, machine-learning, data-engineering, and behavioral. Each question carries four weighted rubric criteria with evidence signals and a follow up template per criterion, keyed to the weak signal it addresses.
- `src/scoring.ts` is the grader. `SignalGrader` is the deterministic default. The `Grader` interface is the adapter seam for a hosted model grader later.
- `src/followup.ts` selects adaptive follow ups from an `AnswerScore` and session history.
- `src/session.ts` is the session state machine with JSON save and load.
- `src/progress.ts` aggregates saved sessions into averages, trends, regression flags, and a practice plan.
- `src/evaluate.ts` builds synthetic labeled answers and checks quality gates.
- `src/cli.ts` wires the demo, practice, progress, and eval commands.

## Scoring model

For each rubric criterion, the grader checks which evidence signals appear in the answer. A signal can list alternatives with a pipe, so `cache|redis|cdn` credits any of the three. Criterion score is coverage scaled to 4.2, plus up to 0.8 from structure signals when coverage is nonzero:

- quantified: numbers with units or percents, capped at two hits
- tradeoffs: tradeoff language such as however, instead, downside
- specificity: concrete tool and concept names

The overall score is the weight averaged criterion score, then caps apply: empty or near empty answers cap at 0.5, answers with no rubric evidence cap at 1.0, and long answers with at most two signal hits are flagged likely off topic and capped at 1.8. Criteria under 2.5 are weak, sorted weakest first. Evidence spans are the first three answer sentences matching credited signals, so a candidate can see exactly what earned points.

Why structure cannot rescue an empty criterion: an answer full of numbers and tradeoff words that never mentions scaling should not get scaling credit. Coverage gates the bonus.

## Follow up selection

`nextFollowup` takes the question, its score, and the follow ups already asked in the session. Rules:

1. Weakest weak criterion first.
2. Depth from score and history: a criterion under 1.0 with no prior follow up starts at clarify, under 2.0 at probe, otherwise challenge. Repeat visits climb the ladder.
3. A criterion and depth pair never repeats within a session. If the natural rung was used, selection climbs to the next rung, then moves to the next weak criterion.
4. Stop conditions: strong overall score with no weak criteria, no weak criteria at all, or three follow ups already asked on the question.

The result carries a human readable reason with the criterion score, which the CLI prints.

## Session state

States: created, in_progress, paused, completed. Allowed moves are created to in_progress, in_progress to paused or completed, and paused to in_progress or completed. Anything else throws a `SessionError`. Answers are accepted only in in_progress. Each answer records the score and at most one follow up, selected against the full session follow up history so repeats are avoided across questions too.

Sessions serialize as plain JSON. `PracticeSession.load` rebuilds a session from disk, including paused state, so practice can resume. Answer text lives only in these user controlled files.

## Progress aggregation

`buildReport` walks every session entry in order and collects overall scores by category and by criterion. Trends split a category history into first and second halves and subtract. Fewer than four answers means trend zero, by design: the report should not invent a direction from two data points. A regression flag needs a drop of at least 0.5 with at least four samples. The practice plan names the two weakest categories and up to three criteria averaging under 3.5.

`loadSessions` reads a directory of JSON files and skips anything that does not parse as a session, so stray files do not break reporting.

## Evaluation design

`buildCases` creates 42 labeled answers. Strong and partial answers are composed from rubric signal phrases in sentences, with the partial answer omitting one planted criterion, rotating which one. Weak, off topic, and evasive answers are fixed texts. Two empty probes round out the set.

Metrics:

- Ordering accuracy: for each question, strong above partial, partial above weak, strong above weak.
- Targeting accuracy: the follow up for a partial answer names the planted weak criterion.
- Refusal accuracy: weak, evasive, off topic, and empty answers never reach the strong threshold of 4.0.

Gates sit at 0.90, 0.85, and 0.90. Current results are 1.000 on all three, with label averages of strong 4.83, partial 3.64, weak 0.10, evasive 0.09, off-topic 0.00, and empty 0.00.

Scope honesty: because strong and partial answers are built from the rubric signals, this suite verifies pipeline logic, ordering, targeting, and refusal. It does not validate grading quality against real candidate answers. That validation needs human labeled answers, which is future work, and the README says so next to the numbers.

## Extension points

- New grader: implement `Grader` and pass it to `PracticeSession` or `scoreAnswer`. Follow ups, sessions, progress, and evaluation consume `AnswerScore` unchanged.
- New questions: add entries to `QUESTIONS` in `bank.ts` with criteria, signals, and follow up templates. Evaluation cases are generated from the bank, so coverage grows automatically. Keep signal phrases specific enough that generic filler does not match, and watch for phrases that leak across criteria, such as a word in one criterion template matching another criterion signal.
- New categories: the CLI category list derives from the bank, so a new category appears without CLI changes.
