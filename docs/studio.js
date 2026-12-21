import { QUESTIONS, signalHit, MAX_FOLLOWUPS_PER_QUESTION } from "./engine.js";
import { examples, practice } from "./practice.js";

const byId = id => document.getElementById(id);
const modes = document.querySelectorAll("[data-mode]");
const picker = byId("picker");
const answer = byId("answer");
const session = practice();
let question = QUESTIONS[0];
let mode = "personal";

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function label(key) {
  return key[0].toUpperCase() + key.slice(1).replaceAll("-", " ");
}

const groups = new Map();
for (const item of QUESTIONS) {
  if (!groups.has(item.category)) {
    const group = document.createElement("optgroup");
    group.label = label(item.category);
    groups.set(item.category, group);
    picker.append(group);
  }
  groups.get(item.category).append(new Option(examples[item.id].title, item.id));
  byId("steps").append(document.createElement("i"));
}

function updateDraft() {
  session.draft(question.id, mode).text = answer.value;
  const count = answer.value.trim().split(/\s+/).filter(Boolean).length;
  byId("words").textContent = count + (count === 1 ? " word" : " words");
  byId("score").disabled = count === 0;
}

function edit() {
  byId("review").hidden = true;
  byId("editor").hidden = false;
  byId("label").textContent = mode === "personal" ? "Your draft" : "Edit this example";
  answer.value = session.draft(question.id, mode).text;
  updateDraft();
}

function openDraft(nextMode) {
  mode = nextMode;
  for (const button of modes) {
    button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
  }
  byId("sample").hidden = mode === "personal";
  const current = session.draft(question.id, mode);
  showFollow(current.last);
  // New examples open with feedback. Switching back must preserve
  // any unsubmitted edits without counting them as an attempt.
  if (!current.last && mode !== "personal" && current.text.trim()) {
    showReview(session.review(question.id, mode));
  } else if (current.last?.text === current.text.trim()) {
    showReview(current.last);
  } else {
    edit();
  }
}

function openQuestion(index, moveFocus = true) {
  question = QUESTIONS[index];
  picker.value = question.id;
  byId("category").textContent = label(question.category);
  byId("position").textContent = (index + 1) + " / " + QUESTIONS.length;
  byId("question").textContent = question.prompt;
  Array.from(byId("steps").children).forEach((item, i) => {
    item.classList.toggle("active", index === i);
  });
  openDraft("personal");
  if (moveFocus) byId("question").focus();
}

function showFollow(result) {
  byId("coach").hidden = !result;
  if (!result) return;
  const { follow, score } = result;
  const count = session.draft(question.id, mode).history.length;
  if (follow) {
    byId("depth").textContent = "Follow-up " + count + " · " + label(follow.depth);
    byId("follow").textContent = question.followups[follow.criterion] || follow.prompt;
    byId("reason").textContent = label(follow.criterion) + " scored " +
      score.criterionScores[follow.criterion].toFixed(2) + " out of 5.";
  } else {
    byId("depth").textContent = "Review complete";
    byId("follow").textContent = score.weakCriteria.length
      ? "Keep refining your answer or try another question."
      : "Every criterion reached the practice threshold.";
    byId("reason").textContent = !score.weakCriteria.length
      ? "All four areas scored at least 2.5 out of 5."
      : count >= MAX_FOLLOWUPS_PER_QUESTION
        ? "You’ve reached the three follow-ups for this draft."
        : "You’ve tried all the prompts for the remaining gaps.";
  }
}

function excerpt(sentence, hits) {
  // Only matching phrases from this criterion are highlighted.
  // Never interpret an answer as markup.
  const quote = document.createElement("blockquote");
  const alternatives = hits.map(hit => hit.replace(/[.*+?^{}$()|[\]\\]/g, "\\$&"));
  let offset = 0;
  if (alternatives.length) {
    for (const match of sentence.matchAll(new RegExp(alternatives.join("|"), "gi"))) {
      quote.append(sentence.slice(offset, match.index), element("mark", match[0]));
      offset = match.index + match[0].length;
    }
  }
  quote.append(sentence.slice(offset));
  return quote;
}

function delta(value, previous) {
  const change = Math.round((value - previous) * 100) / 100;
  return change === 0 ? "unchanged" : (change > 0 ? "+" : "") + change.toFixed(2);
}

function showReview(result) {
  const { score, previous, text } = result;
  byId("editor").hidden = true;
  byId("review").hidden = false;
  byId("summary").textContent = score.overall.toFixed(2) + " / 5";
  byId("change").textContent = previous
    ? "Overall score " + delta(score.overall, previous.overall) + " since the last revision."
    : "";
  const hints = {
    empty_or_too_short: "Fewer than five words. The score is capped at 0.5.",
    very_short_answer: "Try adding a concrete detail to this short answer.",
    no_rubric_evidence: "No rubric phrases matched. The score is capped at 1.",
    likely_off_topic: "Few phrases matched for this length. The score is capped at 1.8."
  };
  byId("flags").textContent = score.flags.map(flag => hints[flag]).join(" ");
  showFollow(result);
  const rows = byId("criteria");
  rows.replaceChildren();
  const first = question.criteria.find(c => score.evidence[c.name].length);
  for (const criterion of question.criteria) {
    const { name, weight, description, signals } = criterion;
    const value = score.criterionScores[name];
    const row = document.createElement("details");
    row.open = criterion === first;
    const summary = element("summary", label(name));
    summary.prepend(element("strong", value.toFixed(2) + " / 5"));
    const note = element("p", description + " · Weight " + weight.toFixed(1) +
      (previous ? " · " + delta(value, previous.criterionScores[name]) : ""));
    note.className = "small";
    row.append(summary, note);
    const hits = signals.map(signal => signalHit(signal, text.toLowerCase())).filter(Boolean);
    if (!hits.length) row.append(element("p", "No matching phrases yet."));
    for (const line of score.evidence[name]) row.append(excerpt(line, hits));
    rows.append(row);
  }
  byId("count").textContent = session.log.length;
}

function openLog() {
  const entries = byId("entries");
  entries.replaceChildren();
  byId("log-note").textContent = session.log.length
    ? "Your reviewed drafts, newest first. Examples stay out of this list. Reloading clears the log."
    : "Review your own answer to start the log. Trying an example keeps it empty.";
  for (const item of [...session.log].reverse()) {
    const row = element("li", examples[item.id].title);
    const meter = document.createElement("meter");
    meter.setAttribute("aria-label", examples[item.id].title);
    meter.max = 5;
    meter.value = item.overall;
    row.prepend(element("strong", item.overall.toFixed(2) + " / 5"));
    row.append(meter);
    entries.append(row);
  }
  byId("history").showModal();
}

byId("log").addEventListener("click", openLog);
byId("help").addEventListener("click", () => byId("guide").showModal());
picker.addEventListener("change", () => openQuestion(QUESTIONS.findIndex(q => q.id === picker.value)));
byId("next").addEventListener("click", () => openQuestion((QUESTIONS.indexOf(question) + 1) % QUESTIONS.length));
byId("prev").addEventListener("click", () => openQuestion((QUESTIONS.indexOf(question) + QUESTIONS.length - 1) % QUESTIONS.length));
for (const button of modes) {
  button.addEventListener("click", () => openDraft(button.dataset.mode));
}
answer.addEventListener("input", updateDraft);
answer.addEventListener("keydown", event => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.isComposing) {
    event.preventDefault();
    byId("editor").requestSubmit();
  }
});
byId("editor").addEventListener("submit", event => {
  event.preventDefault();
  updateDraft();
  const result = session.review(question.id, mode);
  if (!result) return;
  showReview(result);
  byId("summary").focus({ preventScroll: true });
  byId("coach").scrollIntoView({ block: "nearest" });
});
byId("revise").addEventListener("click", () => {
  edit();
  answer.focus();
  answer.setSelectionRange(answer.value.length, answer.value.length);
});
openQuestion(0, false);
