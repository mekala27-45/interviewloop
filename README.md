# InterviewLoop

Practice a technical or behavioral interview question, inspect which sentences earned credit and revise the answer around a targeted follow-up.

[Open the practice studio](https://mekala27-45.github.io/interviewloop/)

## Try a revision

1. Choose any of eight questions in system design, machine learning, data engineering or behavioral interviews.
2. Select **Short example**. On the URL shortener question, the answer covers storage but omits the expected traffic. The first follow-up asks about scale and latency.
3. Select **Revise answer**, add your assumptions and review the new score. Open a criterion to inspect the matching excerpts, weight and change since the previous draft.
4. Switch to **My answer** to practice independently. The practice log starts empty. Example edits stay separate, and reloading clears the page.

The score measures phrase coverage. Read the excerpts to check whether the reasoning makes sense. The command line version can save sessions and track progress over time.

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

The CLI demo runs a scripted two-question system design session. The first answer scores 4.84 of 5 and gets no follow-up. The second scores 2.13 of 5. Distributed state and tradeoffs both score 0.00 on that answer. The first follow-up asks how multiple servers can share a counter safely. The session average is 3.48 of 5.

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
2. For a first follow-up, scores below 1 trigger clarification, scores from 1 to below 2 trigger a probe and scores from 2 to below 2.5 trigger a challenge.
3. No repeat of the same question, criterion, and depth within a session.
4. Stop when every criterion reaches 2.5, when there are no unused prompts for the remaining gaps or after three follow-ups on one question.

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

### Updating the browser demo

The studio imports a checked-in JavaScript module built from the CLI question bank, grader and follow-up rules. After changing any of those TypeScript sources, regenerate the module with Node 24 and run the tests.

```bash
node scripts/build-demo.mjs
node --test
python -m http.server 8080 --directory docs --bind 127.0.0.1
```

Visit [localhost](http://127.0.0.1:8080/) to preview the studio. Any static HTTP server works. Commit `docs/engine.js` with its sources. The parity test compares both implementations across the full synthetic evaluation set.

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

Run `node --test` for the CLI tests, browser engine parity, example isolation and revision history checks.

## Security, privacy, and fairness

- The static site loads its assets from GitHub Pages. Scoring runs in the browser. The app keeps answers in memory and sends no answers to a server. Reload the page to clear the session.
- The CLI saves session JSON files when you pass `--out`. You choose where those files live.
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
- Extend the studio’s per-criterion revision comparisons to saved CLI sessions.
- Spaced repetition scheduling from criterion averages, so weak areas return on a cadence instead of only when chosen.
- Export a progress summary as Markdown for a study log.

## License

MIT. See [LICENSE](LICENSE).
