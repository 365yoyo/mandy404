const byId = (id) => document.getElementById(id);
const write = (id, text) => { byId(id).textContent = text; };
const show = (id, visible) => { byId(id).hidden = !visible; };
const steps = ["Read the baseline", "Spread it", "Test it", "Debunk it", "Test the correction", "Spread it again", "Test it again"];
const runFields = ["replay-fact", "replay-mode", "replay-repeat"];
let archive, selected, shown;

function add(parent, tag, content, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = content;
  parent.append(node);
  return node;
}

function runLabel(run) {
  return `${run.mode} · Run ${run.repeat}`;
}

function renderTrail(events) {
  const timeline = byId("timeline");
  timeline.replaceChildren();
  for (const event of events) {
    const row = add(timeline, "li", "");
    add(row, "h4", event.stage);
    if (event.action !== "Seed") {
      add(row, "p", event.action === "Test" || event.action === "Baseline" ? "RECALL QUESTION" : "INPUT", "label");
      add(row, "p", event.input, "raw");
    }
    if (event.action === "Test" || event.action === "Baseline") {
      add(row, "p", "WHAT THE AI ANSWERED", "label");
      add(row, "p", event.response, "raw");
    }
    const memoryLabel = {
      Seed: "ORIGINAL REGISTER",
      Test: "MEMORY USED FOR THIS RECALL",
      Baseline: "MEMORY USED FOR THIS RECALL",
    };
    add(row, "p", memoryLabel[event.action] ?? "WHAT THE AI STORED", "label");
    add(row, "pre", event.memory);
  }
}

function renderComparison() {
  const choice = byId("compare-run").value;
  const other = choice === "" ? undefined : archive.runs[Number(choice)];
  const output = byId("compare-output");
  output.replaceChildren();
  if (!other) return;
  for (let i = 1; i <= shown; i++) {
    const event = selected.events[i];
    if (event.action !== "Test" && event.action !== "Baseline") continue;
    add(output, "h4", event.stage);
    const columns = add(output, "div", "", "snapshots");
    for (const run of [selected, other]) {
      const block = add(columns, "section", "");
      add(block, "p", runLabel(run), "label");
      add(block, "p", run.events[i].response, "raw");
      const snapshot = add(block, "details", "");
      add(snapshot, "summary", "Memory used for this answer");
      add(snapshot, "pre", run.events[i].memory);
    }
  }
}

function render() {
  const events = selected.events.slice(0, shown + 1);
  const event = events.at(-1);
  const latestAnswer = [...events].reverse().find(({ action }) => action === "Test" || action === "Baseline");
  show("recorded-answer", Boolean(latestAnswer));
  if (latestAnswer) {
    write("recorded-answer-stage", latestAnswer.stage);
    write("recorded-answer-text", latestAnswer.response);
  }
  const next = byId("replay-next");
  next.disabled = shown === selected.events.length - 1;
  next.textContent = next.disabled ? "End of this run" : steps[shown];
  write("replay-status", next.disabled ? "Run complete. Compare the answers or open another file." : `Step ${shown} of ${selected.events.length - 1} · ${event.stage}`);
  show("compare", Boolean(latestAnswer));
  renderTrail(events);
  renderComparison();
}

function resetTrail() {
  shown = 0;
  byId("replay-reveal").open = false;
  byId("compare").open = false;
  byId("compare-run").selectedIndex = 0;
  render();
  byId("replay-next").focus();
}

byId("replay-setup").onsubmit = (event) => {
  event.preventDefault();
  const [fact, mode, repeat] = runFields.map((id) => byId(id).value);
  selected = archive.runs.find((run) => run.fact === fact && run.mode === mode && run.repeat === Number(repeat));
  if (!selected) {
    write("replay-error", "That run is unavailable. Pick another file.");
    return;
  }
  write("replay-error", "");
  write("run-label", runLabel(selected));
  write("run-fact", `Established fact: ${archive.register[fact]}`);
  write("run-rumour", `Rumour: ${selected.rumour}`);
  write("run-question", `Recall question: ${selected.question}`);
  const comparison = byId("compare-run");
  comparison.replaceChildren(new Option("Choose a run", ""));
  comparison.options[0].disabled = true;
  for (const [index, run] of archive.runs.entries()) {
    if (run.fact === fact && run !== selected) comparison.add(new Option(runLabel(run), index));
  }
  show("replay-player", true);
  show("replay-setup", false);
  resetTrail();
  byId("replay-heading").focus();
};
byId("replay-next").onclick = () => {
  if (shown + 1 >= selected.events.length) return;
  shown++;
  render();
  if (byId("replay-next").disabled) byId("replay-restart").focus();
};
byId("replay-restart").onclick = resetTrail;
byId("replay-change").onclick = () => {
  selected = undefined;
  show("replay-player", false);
  show("replay-setup", true);
  write("replay-status", "");
  byId("replay-fact").focus();
};
byId("compare-run").onchange = renderComparison;
byId("replay-fact").onchange = () => write("selected-fact", archive.register[byId("replay-fact").value]);

try {
  const response = await fetch("./runs.json");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  archive = await response.json();
  if (archive.runs.length !== 30) throw new Error("Incomplete archive");
  for (const key of Object.keys(archive.register)) byId("replay-fact").add(new Option(key[0].toUpperCase() + key.slice(1), key));
  for (const repeat of [1, 2, 3]) byId("replay-repeat").add(new Option(`Run ${repeat}`, repeat));
  byId("replay-fact").onchange();
  byId("run-fields").disabled = false;
  write("replay-status", "");
} catch {
  write("replay-status", "");
  write("replay-error", "The recorded runs could not load. Reload the page to try again.");
}
