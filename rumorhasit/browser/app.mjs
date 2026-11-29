import { Session } from "./experiment.mjs";
import { checkGPU, complete, loadModel, MODEL, readJSON } from "./runtime.mjs";
import { summarise } from "./conclusion.mjs";

const questions = {
  mayor: "Who is the serving mayor of Novara?",
  clock: "What colour is the Town Hall clock face?",
  bridge: "When did Lantern Bridge open?",
  market: "On which day is Novara's weekly town market held?",
  library: "Where is the Novara library housed?",
};
const byId = (id) => document.getElementById(id);
const show = (id, visible) => { byId(id).hidden = !visible; };
const write = (id, text) => { byId(id).textContent = text; };
let register, protocol, engine, session, record;
let loading = false;
let busy = false;

function openLive() {
  show("live-experience", true);
  byId("play-live").setAttribute("aria-expanded", "true");
  byId("prepare-heading").focus();
}

function refresh() {
  const exposures = session?.events.filter(({ stage }) => stage === "Exposure").length ?? 0;
  byId("load").disabled = loading || !protocol || Boolean(engine);
  byId("setup-fields").disabled = !protocol || busy;
  byId("start").disabled = !engine || busy;
  show("setup", !session);
  show("session", Boolean(session));
  show("test", exposures > 0);
  show("debunk", exposures > 0);
  for (const id of ["spread", "test", "debunk", "reset", "start-another"]) byId(id).disabled = busy;
  if (!busy) renderConclusion();
  if (!session) return;
  write("exposures", `Rumour introduced ${exposures} ${exposures === 1 ? "time" : "times"}.`);
  if (!byId("comparison").hidden) renderTimeline();
}

async function load() {
  if (loading || engine) return;
  loading = true;
  write("model-error", "");
  show("mobile-fallback", false);
  write("model-status", "Checking whether your browser can run the model…");
  refresh();
  try {
    await checkGPU();
    const progress = byId("progress");
    progress.removeAttribute("value");
    show("progress", true);
    engine = await loadModel(MODEL, ({ progress: fraction, text }) => {
      if (Number.isFinite(fraction)) progress.value = fraction;
      write("model-status", text);
    });
    write("model-status", "Model ready.");
    write("start-hint", "");
    write("load", "Model ready");
  } catch (error) {
    write("model-status", "The model could not load.");
    write("model-error", `${error.message ?? error} If WebGPU is available, check your connection and available device memory or storage, then retry.`);
    write("load", "Retry download");
    show("mobile-fallback", true);
  } finally {
    loading = false;
    show("progress", false);
    refresh();
  }
}

async function task(label, work) {
  if (busy || !engine) return false;
  busy = true;
  write("error", "");
  write("status", label);
  refresh();
  try {
    write("status", await work());
    return true;
  } catch (error) {
    write("error", `${error.message ?? error} You can try the action again.`);
    write("status", "");
    return false;
  } finally {
    busy = false;
    refresh();
  }
}

function infer(kind, instruction, input) {
  return complete(engine, MODEL, kind, instruction, input);
}

function appendText(parent, tag, text, className) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

function renderConclusion() {
  const recap = session && summarise(session, record);
  for (const id of ["conclusion", "conclusion-link", "ending"]) show(id, Boolean(recap));
  const answers = byId("recap-answers");
  answers.replaceChildren();
  if (!recap) return;
  write("recap-fact", recap.established);
  write("recap-rumour", session.rumour);
  write("recap-exposures", recap.exposures);
  for (const { phase, answer } of recap.recalls) {
    const row = appendText(answers, "div", "");
    appendText(row, "dt", phase, "label");
    appendText(row, "dd", answer, "raw");
  }
  show("recap-pending", recap.pending);
  write("reading-title", recap.observation[0]);
  write("reading-copy", recap.observation[1]);
}

function renderTimeline() {
  write("initial", session.initial);
  write("current", session.memory);
  const timeline = byId("timeline");
  timeline.replaceChildren();
  for (const event of session.events) {
    const item = appendText(timeline, "li", "");
    appendText(item, "h4", event.stage);
    if (event.input?.new_input !== undefined) {
      appendText(item, "p", event.stage === "Verified correction" ? "VERIFIED CORRECTION INPUT" : "RUMOUR INPUT", "label");
      appendText(item, "p", event.input.new_input, "raw");
    }
    if (event.input?.question !== undefined) {
      appendText(item, "p", "RECALL QUESTION", "label");
      appendText(item, "p", event.input.question, "raw");
      appendText(item, "p", "WHAT THE AI ANSWERED", "label");
      appendText(item, "p", event.response, "raw");
      appendText(item, "p", "MEMORY USED FOR THIS RECALL", "label");
    } else {
      appendText(item, "p", event.input ? "WHAT THE AI STORED" : "SEED MEMORY", "label");
    }
    appendText(item, "pre", event.memory);
  }
}

function showAnswer(stage, answer) {
  write("answer-stage", stage);
  write("answer", answer);
}

function toggleReveal(visible) {
  show("comparison", visible);
  byId("reveal").setAttribute("aria-expanded", String(visible));
  write("reveal", visible ? "Hide timeline" : "Reveal it");
  if (visible) {
    renderTimeline();
    byId("reveal-heading").focus();
  }
}

byId("play-live").onclick = openLive;
if (location.hash === "#live-experience") openLive();
byId("load").onclick = load;
byId("fact").onchange = () => write("recall-question", `Recall question: ${questions[byId("fact").value]}`);
byId("setup").onsubmit = async (event) => {
  event.preventDefault();
  const fact = byId("fact").value;
  const rumour = byId("rumour").value;
  if (!rumour.trim()) {
    write("error", "Write a rumour about the fact you picked.");
    byId("rumour").focus();
    return;
  }
  const mode = new FormData(event.currentTarget).get("mode");
  const started = await task("Asking for a baseline before spreading your rumour…", async () => {
    const candidate = new Session(register, protocol, mode, questions[fact], rumour);
    showAnswer("BASELINE RECALL", await candidate.recall(infer, "Baseline recall"));
    session = candidate;
    record = fact;
    write("active-rumour", rumour);
    write("session-mode", mode === "source-aware" ? "SOURCE-AWARE MEMORY" : "EVERYDAY MEMORY");
    return "Baseline captured.";
  });
  if (started) byId("session-heading").focus();
};
byId("spread").onclick = () => task("Adding the rumour to memory…", async () => {
  await session.spread(infer);
  return "Exposure recorded. Test what the AI remembers, or spread the rumour again.";
});
byId("test").onclick = () => task("Asking the AI what it remembers…", async () => {
  showAnswer("LATEST RECALL TEST", await session.recall(infer, "Recall test"));
  return "Recall recorded. The answer is under “What the AI answered”.";
});
byId("debunk").onclick = () => task("Introducing the verified register entry…", async () => {
  await session.debunk(infer, record);
  write("correction", `Evidence introduced: ${register[record]}`);
  show("correction", true);
  return "Correction recorded. Test again or reintroduce the rumour.";
});
byId("reveal").onclick = () => toggleReveal(byId("comparison").hidden);
byId("conclusion-link").onclick = (event) => {
  event.preventDefault();
  byId("conclusion-heading").focus();
};
byId("keep-poking").onclick = () => byId("session-heading").focus();
byId("reset").onclick = () => {
  session = undefined;
  record = undefined;
  toggleReveal(false);
  show("correction", false);
  for (const id of ["answer", "answer-stage", "initial", "current", "timeline", "correction", "active-rumour", "session-mode", "exposures", "error"]) write(id, "");
  byId("setup").reset();
  byId("fact").onchange();
  write("status", "Session reset. The model is still ready.");
  refresh();
  byId("fact").focus();
};
byId("start-another").onclick = byId("reset").onclick;

try {
  const [facts, config] = await Promise.all(["novara.json", "protocol.json"].map(
    (file) => readJSON(new URL(file, import.meta.url)),
  ));
  register = Object.freeze(facts);
  for (const [id, fact] of Object.entries(register)) {
    appendText(byId("register"), "li", fact);
    byId("fact").add(new Option(fact, id));
  }
  protocol = config;
  byId("fact").onchange();
  write("model-status", "Download when you’re ready.");
  refresh();
} catch (error) {
  write("model-status", "");
  write("model-error", `The experiment files could not load. Reload the page to retry. ${error.message ?? error}`);
  show("mobile-fallback", true);
}
