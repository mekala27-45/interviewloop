# interviewloop

Interview practice with rubric scoring, adaptive follow up questions, and progress tracking across sessions. Weak answers trigger targeted follow ups. Progress is tracked with evidence, not vibes.

Live demo: https://mekala27-45.github.io/interviewloop/

## Problem and user

Candidates preparing for technical and behavioral interviews often practice by reading question lists and rating themselves by feel. Feel is a bad instrument. The same answer sounds strong on a confident day and weak on a tired one, and the specific gap (say, never discussing failure modes) stays invisible until a real interviewer probes it.

interviewloop is for a candidate who wants structured practice: answer a question, get a per criterion score with the exact sentences that earned it, get a follow up aimed at the weakest criterion, and watch category and criterion averages move across sessions.

## Quickstart

Requires Node 22 or newer. There are no dependencies and no build step. The TypeScript uses erasable syntax only, so Node type stripping runs it directly.

```bash
node src/cli.ts demo
node src/cli.ts practice --category system-design --answers examples/system-design-answers.txt --out sessions/session-1.json
node src/cli.ts practice --category behavioral --answers examples/behavioral-answers.json --out sessions/session-2.json
node src/cli.ts progress --sessions sessions
node src/cli.ts eval
node --test
```

The demo runs a scripted two question system design session. The first answer scores 4.84 of 5 and gets no follow up. The second scores 2.13 of 5, with distributed-state and tradeoffs at 0.00, and triggers a clarify follow up on distributed-state. Session average is 3.48 of 5, and the practice plan points at distributed-state and tradeoffs first.

Answers files for practice are either plain text with answers separated by a line containing only `---`, or JSON as a list of strings or an object with an `answers` list. See `examples/` for both forms and a saved sample session.

## How scoring works

Each question in the bank carries a rubric of four weighted criteria. Each criterion lists evidence signals, which are phrases a strong answer tends to contain, with alternatives separated by a pipe (for example `cache|redis|cdn`). The default grader is deterministic and offline:

- Criterion score is mostly signal coverage, scaled to 5.
- Structure signals (quantified results, tradeoff language, concrete specificity) can lift a covered criterion a little. They cannot rescue a criterion with no evidence.
- Empty answers are capped at 0.5. Answers with no rubric evidence are capped at 1.0. Long answers with almost no evidence are flagged as likely off topic and capped at 1.8.
- Every criterion score ships with evidence spans: the answer sentences that matched.

Categories: system-design, machine-learning, data-engineering, behavioral. Two questions each, eight total.

## Adaptive follow ups

Follow up selection follows fixed rules, in order:

1. Weakest criterion first, because that is where practice pays off.
2. Depth ladder per criterion: clarify, then probe, then challenge. A missing criterion starts at clarify. A partial one starts at probe.
3. No repeat of the same question, criterion, and depth within a session.
4. Stop when the answer is already strong with no weak criteria, or after three follow ups on one question.

Each follow up states its reason, for example `criterion distributed-state scored 0.00 of 5`, so the candidate knows exactly why they are being pushed.

## Sessions and progress

A session moves through created, in_progress, paused, and completed states. Illegal transitions throw instead of silently corrupting state. Sessions save to and load from local JSON, so a paused session can resume later and progress can read a directory of past sessions.

The progress report shows per category averages, per criterion averages weakest first, trends comparing the second half of practice against the first half, regression flags, and a practice plan built from the weakest areas. Trends and regression flags need at least four answers in a category. Small samples do not produce trend claims.

## Architecture

```text
answers file or demo script
        |
        v
  cli.ts --------> session.ts (state machine, save and load JSON)
                        |  answer(question, text)
                        v
                   scoring.ts (SignalGrader, Grader interface)
                        |  AnswerScore with evidence spans
                        v
                   followup.ts (weakest first, depth ladder, caps)
                        |
        saved session JSON files
                        |
                        v
                   progress.ts (averages, trends, regressions, plan)

  bank.ts       questions, rubrics, follow up templates
  models.ts     shared types
  evaluate.ts   synthetic labeled answers and quality gates
```

Module notes and design tradeoffs are in [docs/architecture.md](docs/architecture.md).

## Design decisions and tradeoffs

- Deterministic grader first. Signal coverage is crude compared with a hosted model, but it is free, offline, private, and repeatable. The same answer always gets the same score, which is what makes progress trends meaningful. The `Grader` interface in `scoring.ts` is the seam where a hosted model grader can plug in later and return the same score shape, leaving follow ups, sessions, and progress untouched.
- Evidence over a single number. A lone 3.2 teaches nothing. Per criterion scores plus matched sentences show what was credited and, by absence, what was missing.
- Scripted practice over an interactive prompt. Answers in a file are repeatable, diffable, and easy to revise and rescore. That fits deliberate practice better than a one shot terminal prompt, at the cost of not simulating spoken timing.
- Plain JSON session files over a database. Candidates can read, back up, or delete their own practice history with normal file tools. There is no account and no server.
- No dependencies, no build step. Node runs the TypeScript directly through type stripping, and tests use the built in Node test runner. Fewer moving parts, and CI is just node commands on Node 22 and 24.
- Weakest first follow ups over round robin coverage. Interviewers probe the gap. Practice should too, with a cap so one bad answer does not turn into an interrogation.

## Evaluation

`node src/cli.ts eval` scores 42 synthetic labeled answers: for each of the 8 bank questions, a strong answer covering every criterion, a partial answer missing one planted weak criterion, a weak generic answer, an off topic answer about cooking, and an evasive answer full of confident filler, plus two empty probes. Quality gates fail the command with a nonzero exit code.

Results from the current run:

| Metric | Result | Gate |
| --- | --- | --- |
| Score ordering accuracy (strong above partial above weak) | 1.000 | 0.90 |
| Follow up targeting accuracy (hits the planted weak criterion) | 1.000 | 0.85 |
| Refusal accuracy (weak, evasive, off topic, empty never score strong) | 1.000 | 0.90 |

Average score by label: strong 4.83, partial 3.64, weak 0.10, evasive 0.09, off-topic 0.00, empty 0.00, all of 5.

Read these numbers with the right scope. The synthetic strong and partial answers are composed from rubric signals, so the evaluation proves the ordering, targeting, and refusal logic works end to end. It does not prove that signal coverage equals real interview quality. A keyword stuffed answer can score well, and a correct answer in unusual words can score low. That is the main known limit of the default grader, and the reason the grader interface exists.

Tests: 46 unit tests across bank, scoring, followup, session, progress, and evaluation, run with `node --test`, all passing.

## Security, privacy, and fairness

- Everything runs locally. There are no network calls, no accounts, no keys, and no telemetry in this package.
- Candidate answers are stored only in session JSON files the user explicitly saves with `--out`, in a location the user controls. Delete the file and the history is gone.
- Scoring reads only the answer text and the question rubric. It does not use or infer protected attributes, and it has no input channel through which such attributes could enter. The same answer text gets the same score for every candidate.
- Fairness limit, stated plainly: signal lists reflect one view of what a strong answer mentions, and phrasing conventions vary by background and first language. Treat scores as practice feedback, never as a hiring signal or a comparison between people.

## Known limits

- Signal coverage rewards mentioning concepts, not using them correctly. Keyword stuffing is possible, which is why evidence spans are shown for human review.
- The bank is small: 8 questions. It is a practice loop, not a question library.
- Behavioral scoring looks for structure signals like ownership language and quantified results. It cannot judge whether a story is true or well told.
- Follow ups are templated per criterion. They target the right gap but do not react to the specific wording of an answer beyond its scores.
- Progress trends compare halves of the answer history. With few sessions the trend is reported as zero rather than guessed.

## Roadmap

- Larger question bank with per role tracks and difficulty levels.
- A hosted model grader behind the existing `Grader` interface, with the deterministic grader kept as the offline default and as a cross check.
- Answer revision flow: edit an answer, rescore, and see the criterion delta.
- Spaced repetition scheduling from criterion averages, so weak areas return on a cadence instead of only when chosen.
- Export a progress summary as Markdown for a study log.

## License

MIT. See [LICENSE](LICENSE).
