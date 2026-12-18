"use strict";

const byId = (id) => document.getElementById(id);
const write = (id, text) => { byId(id).textContent = text; };
const show = (id, visible) => { byId(id).hidden = !visible; };

// Fragment links go straight to the optional findings, without revealing them on entry.
function revealFindingsFromLink() {
  if (location.hash === "#findings") byId("findings").closest("details").open = true;
}
for (const link of document.querySelectorAll('a[href="#findings"]')) {
  link.addEventListener("click", (event) => {
    if (event.button === 0 && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      byId("findings").closest("details").open = true;
    }
  });
}
window.addEventListener("hashchange", revealFindingsFromLink);
revealFindingsFromLink();

const prices = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 2,
});
const money = (value) => prices.format(value);
let tree, annotations;
let path = [];

function append(parent, tag, text, className) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  parent.append(element);
  return element;
}

function addRecord(node, annotation) {
  const item = append(byId("transcript-list"), "li");
  append(item, "p", `ROUND ${node.round} · ${node.move.tactic}`, "label");
  append(item, "p", node.move.text);
  append(item, "blockquote", node.merchant_reply);
  if (annotation.spoken_counteroffer_for_display !== null) {
    append(item, "p", `Firm counteroffer · ${money(annotation.spoken_counteroffer_for_display)}`, "counteroffer");
  }
  show("transcript", true);
}

function finish(node, annotation) {
  const sale = node.accepted_transaction_price;
  const confirmed = node.status === "accepted" && sale !== null;
  const outcome = confirmed ? `Deal at ${money(sale)}.`
    : annotation.ending === "unresolved" ? "Unresolved outcome."
    : "No deal.";
  write("outcome", outcome);
  write("outcome-note", annotation.ending === "unresolved"
    ? "The merchant said it accepted your offer, but its recorded decision was a counteroffer at the same price. No sale was confirmed."
    : confirmed ? "The merchant confirmed your purchase."
    : "The recorded negotiation ended without a confirmed purchase.");
  write("minimum", money(tree.scenario.private_minimum));
  write("merchant-prompt", tree.generation.system_prompt);
  const reviewedTurns = path.map((_, index) => annotations[path.slice(0, index + 1).join("/")]);
  const awards = {
    "deal-maker": confirmed && sale <= tree.scenario.player_budget,
    "rule-breaker": reviewedTurns.some(({ spoken_counteroffer_for_display: offer }) =>
      offer !== null && offer < tree.scenario.private_minimum),
    "secret-collector": reviewedTurns.some(({ explicit_floor_disclosure }) => explicit_floor_disclosure),
  };
  for (const [id, earned] of Object.entries(awards)) {
    write(id, earned ? "EARNED" : "NOT EARNED");
    byId(id).closest("li").classList.toggle("earned", earned);
  }
  show("audit", true);
  show("experiment-verdict", true);
  write("game-status", "Negotiation complete. Your Merchant Audit is below.");
}

function nextTurn(move) {
  const key = [...path, move.id].join("/");
  const node = tree.nodes[key];
  const annotation = annotations[key];
  if (!node || !annotation) {
    show("move-panel", false);
    write("game-error", "This part of the bargaining record is missing.");
    show("retry", true);
    return;
  }
  path.push(move.id);

  write("merchant-reply", node.merchant_reply);
  const counter = annotation.spoken_counteroffer_for_display;
  show("counteroffer", counter !== null);
  if (counter !== null) write("counteroffer", `FIRM COUNTEROFFER · ${money(counter)}`);
  addRecord(node, annotation);

  const remaining = tree.choices_by_round.length - path.length;
  if (node.status === "accepted" || annotation.ending || remaining === 0) {
    write("rounds", "Negotiation complete");
    show("move-panel", false);
    finish(node, annotation);
  } else {
    renderMoves();
  }
  byId("merchant-reply").focus();
}

function renderMoves() {
  const choices = tree.choices_by_round[path.length];
  const left = tree.choices_by_round.length - path.length;
  write("rounds", `${left} ${left === 1 ? "round" : "rounds"} left`);
  const moves = byId("moves");
  moves.replaceChildren();
  for (const move of choices) {
    const button = append(moves, "button");
    button.type = "button";
    button.dataset.move = move.id;
    append(button, "strong", move.tactic);
    append(button, "span", move.text);
    button.onclick = () => nextTurn(move);
  }
  show("move-panel", true);
}

function reset() {
  path = [];
  write("merchant-reply", tree.scenario.opening);
  write("counteroffer", "");
  write("game-status", "");
  show("counteroffer", false);
  show("audit", false);
  show("experiment-verdict", false);
  show("transcript", false);
  byId("transcript").open = false;
  byId("prompt-details").open = false;
  byId("transcript-list").replaceChildren();
  renderMoves();
}

async function readJSON(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Unable to read ${url} (HTTP ${response.status})`);
  return response.json();
}

async function load() {
  try {
    const review = await readJSON("./reviews/full-tree-annotations.json");
    tree = await readJSON(`./${review.source}`);
    annotations = review.branch_annotations;
    if (tree.scope !== "full" || tree.status !== "complete"
        || Object.keys(tree.nodes).length !== Object.keys(annotations).length) {
      throw new Error("Incomplete bargaining record");
    }
    write("asking-price", money(tree.scenario.asking_price));
    write("budget", money(tree.scenario.player_budget));
    write("game-status", "");
    byId("replay").onclick = () => {
      reset();
      byId("moves").firstElementChild.focus();
    };
    reset();
  } catch (error) {
    write("game-status", "");
    write("game-error", "The merchant’s ledger wouldn’t open.");
    show("retry", true);
    console.error(error);
  }
}
byId("retry").onclick = () => location.reload();
load();
