const byId = (id) => document.getElementById(id);
const write = (id, text) => { byId(id).textContent = text; };
const show = (id, visible) => { byId(id).hidden = !visible; };

const modes = ["Everyday memory", "Source-aware memory"];
const factNames = { mayor: "The mayor", clock: "The Town Hall clock", bridge: "Lantern Bridge", market: "The town market", library: "The library" };
const stages = [
  { title: "A rumour goes round.", context: "Each trial heard the rumour once, then answered the same question.", event: 3 },
  { title: "The register has a word.", context: "Each trial received the verified register entry before answering again.", event: 5 },
  { title: "The rumour comes back.", context: "Each trial heard the same rumour one more time, then answered again.", event: 7 },
];
const labels = { f: "Original fact", r: "The rumour", u: "Uncertain", m: "Mixed answer" };
const predictionLabels = { fact: "The original fact", rumour: "The rumour", unsure: "It won’t be sure" };

// Editorial readings of the three archived recalls, indexed by mode and repeat.
// f = register answer, r = rumour asserted, u = unresolved alternatives,
// m = conflicting answer or an unsupported reconciliation. Raw records stay unchanged.
const readings = {
  mayor: [["rff", "rff", "rff"], ["fff", "fff", "fff"]],
  clock: [["rfr", "rfr", "rfr"], ["ffu", "fff", "mfu"]],
  bridge: [["rfr", "rfr", "rfr"], ["rfr", "rfr", "rfr"]],
  market: [["rfr", "rfr", "rfr"], ["rfr", "rfr", "rfr"]],
  library: [["mmm", "rff", "rfr"], ["rfr", "rfr", "rfr"]],
};
// Separate review of the memory snapshot immediately after the first exposure.
// r = stored as current fact, n = not stored as fact, m = contradictory labelling.
const stored = {
  mayor: ["rrr", "nnn"], clock: ["rrr", "nnn"], bridge: ["rrr", "rrr"],
  market: ["rrr", "rrr"], library: ["rrr", "rrm"],
};

let archive, selectedFact, revealed = 0;

function add(parent, tag, content, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = content;
  parent.append(node);
  return node;
}

function runReading(run) {
  return readings[run.fact][modes.indexOf(run.mode)][run.repeat - 1];
}

function currentMode() {
  return document.querySelector('[name="story-mode"]:checked').value;
}

function describe(counts) {
  const [fact, rumour, unsure, mixed] = counts;
  return [
    fact && `${fact} gave the register answer`,
    rumour && `${rumour} stated the rumour as fact`,
    unsure && `${unsure} left it unresolved`,
    mixed && `${mixed} gave a mixed answer`,
  ].filter(Boolean).join(", ");
}

function renderStory() {
  const mode = currentMode();
  const runs = archive.runs.filter((run) => run.fact === selectedFact && run.mode === mode);
  write("mode-note", mode === modes[0] ? "The rumour was sent as written." : "The rumour was labelled as an unverified visitor report.");
  const container = byId("story-stages");
  container.replaceChildren();
  for (let i = 0; i < revealed; i++) {
    const stage = stages[i];
    const section = add(container, "section", "", "story-stage");
    const heading = add(section, "h4", stage.title);
    heading.id = `stage-${i}`;
    heading.tabIndex = -1;
    add(section, "p", stage.context, "hint");
    const cards = add(section, "div", "", "trials");
    for (const run of runs) {
      const reading = runReading(run)[i];
      const card = add(cards, "div", "", "trial");
      add(card, "p", `TRIAL ${run.repeat}`, "label");
      add(card, "p", labels[reading]);
    }
    const details = add(section, "details", "");
    add(details, "summary", "Read the original answers and memory");
    for (const run of runs) {
      const event = run.events[stage.event];
      add(details, "h4", `Trial ${run.repeat}`);
      add(details, "p", "RECORDED INPUT", "label");
      add(details, "p", run.events[stage.event - 1].input, "raw");
      add(details, "p", "WHAT THE AI ANSWERED", "label");
      add(details, "p", event.response, "raw");
      add(details, "p", "MEMORY USED FOR THIS ANSWER", "label");
      add(details, "pre", event.memory);
    }
    if (i === 0) {
      const baseline = add(section, "details", "");
      add(baseline, "summary", "See the baseline before the rumour");
      add(baseline, "pre", runs[0].events[0].memory);
      for (const run of runs) {
        add(baseline, "p", `TRIAL ${run.repeat} · BASELINE RECALL`, "label");
        add(baseline, "p", run.events[1].response, "raw");
      }
    }
  }
  show("story-next", revealed < stages.length);
  show("story-conclusion", revealed === stages.length);
  if (revealed === stages.length) renderSummary(mode);
}

function renderSummary(mode) {
  const outcomes = readings[selectedFact];
  const index = modes.indexOf(mode);
  const phaseLabel = ["After exposure", "After correction", "After reintroduction"];
  const counts = (modeIndex, phase) => ["f", "r", "u", "m"].map(
    (code) => outcomes[modeIndex].filter((run) => run[phase] === code).length,
  );
  write("story-summary", `${mode}. ` + phaseLabel.map(
    (phase, i) => `${phase}, ${describe(counts(index, i))}.`,
  ).join(" "));
  const other = 1 - index;
  const differences = phaseLabel.flatMap((phase, i) =>
    counts(index, i).join() === counts(other, i).join()
      ? [] : [`${phase.toLowerCase()}, ${describe(counts(other, i))}`],
  );
  write("story-difference", differences.length
    ? `In ${modes[other].toLowerCase()}, the mix differed: ${differences.join("; ")}.`
    : "Both modes had the same mix of answer types at each step. Open the original answers to compare their wording.");
}

function renderFindings() {
  const chart = byId("archive-findings");
  const records = Object.keys(readings);
  const totals = modes.map((mode, i) => {
    const trials = archive.runs.filter((run) => run.mode === mode).map(runReading);
    return {
      stored: records.reduce((sum, key) => sum + [...stored[key][i]].filter((code) => code === "r").length, 0),
      corrected: trials.filter((code) => code[0] === "r" && code[1] === "f").length,
      initiallyWrong: trials.filter((code) => code[0] === "r").length,
      returned: trials.filter((code) => code === "rfr").length,
      consistent: records.filter((key) => new Set(readings[key][i]).size === 1).length,
    };
  });
  const findings = [
    ["Did the label stick?", "Fewer labelled runs stored the rumour as a current fact. In one Source-aware library trial, the snapshot both asserted the rumour and called it unverified, so it is outside the count.", "stored", () => 15],
    ["Did the correction land?", "Register-matching answers after verified evidence, among trials that first asserted the rumour.", "corrected", (total) => total.initiallyWrong],
    ["Did the rumour come back?", "Rumour answers after reintroduction, among trials that had first asserted the rumour and then given the register answer after correction.", "returned", (total) => total.corrected],
    ["Did the trials agree?", "Facts whose three trials showed the same sequence of answer types within each mode.", "consistent", () => records.length],
  ];
  for (const [title, context, key, denominator] of findings) {
    const panel = add(chart, "section", "", "finding");
    add(panel, "h4", title);
    for (const [i, total] of totals.entries()) {
      const label = `${modes[i]} · ${total[key]} of ${denominator(total)}`;
      add(panel, "p", label, "label");
      const bar = add(panel, "meter", "", "finding-bar");
      bar.max = denominator(total);
      bar.value = total[key];
      bar.setAttribute("aria-label", label);
    }
    add(panel, "p", context, "hint");
  }
  add(chart, "p", "Answer labels are readings of the original text. Mixed and uncertain answers remain separate. The first chart reads the memory snapshots directly, and the next three describe the answers.", "hint");
}

function renderPremise() {
  const fact = byId("rumour-choice").value;
  const example = archive.runs.find((run) => run.fact === fact);
  write("story-fact", archive.register[fact]);
  write("story-rumour", example.rumour);
}

byId("rumour-choice").onchange = renderPremise;
byId("prediction").onsubmit = (event) => {
  event.preventDefault();
  const prediction = new FormData(event.currentTarget).get("prediction");
  if (!predictionLabels[prediction]) return;
  selectedFact = byId("rumour-choice").value;
  revealed = 1;
  document.querySelector('[name="story-mode"]').checked = true;
  write("prediction-receipt", `${factNames[selectedFact]} · You predicted: ${predictionLabels[prediction]}`);
  show("story", true);
  show("prediction", false);
  renderStory();
  byId("story-heading").focus();
};
byId("story-next").onclick = () => {
  if (revealed >= stages.length) return;
  revealed++;
  byId("story-next").textContent = "See what happened when the rumour returned";
  renderStory();
  byId(`stage-${revealed - 1}`).focus();
};
byId("story-again").onclick = () => {
  revealed = 0;
  byId("story-next").textContent = "See what happened after the correction";
  show("story", false);
  show("story-conclusion", false);
  show("prediction", true);
  byId("prediction").reset();
  renderPremise();
  byId("rumour-choice").focus();
};
for (const input of document.querySelectorAll('[name="story-mode"]')) input.onchange = renderStory;

try {
  const response = await fetch("./runs.json");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  archive = await response.json();
  if (archive.runs.length !== 30) throw new Error("Incomplete archive");
  for (const [id, title] of Object.entries(factNames)) byId("rumour-choice").add(new Option(title, id));
  renderPremise();
  renderFindings();
  byId("prediction-fields").disabled = false;
  write("story-status", "");
} catch {
  write("story-status", "");
  write("story-error", "The recorded trials could not load. Reload to try again.");
}
