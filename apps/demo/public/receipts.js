import { runScenario } from "./scenarios.js";

const byId = (id) => document.getElementById(id);
const actions = { allow: "Allow", log: "Log", rate_limit: "Rate limit", block: "Block" };
const messages = {
  allow: "The policy allowed this request. An empty match list does not establish safety.",
  log: "The policy recommended logging. The application still decides how to respond.",
  rate_limit: "The policy recommended a rate limit. This demo does not delay requests.",
  block: "The policy recommended a block. In this demo the middleware rejects the chat before it reaches the handler.",
};
const runs = document.querySelectorAll("[data-run]");
const list = byId("requests");
const search = byId("search");
let receipts = [];
let steps = [];
let selected;
let copyTimeout;

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function stamp(ts) {
  const time = element("time", ts.slice(11, 23));
  time.dateTime = ts;
  time.title = ts + " (UTC)";
  return time;
}

function renderList() {
  const query = search.value.toLowerCase().trim();
  const matches = receipts.toReversed().filter(({ action, risk, policy, ruleHits }) => {
    const terms = [action.summary, policy.action, actions[policy.action], ...risk.flags,
      ...risk.reasons, ...ruleHits.map((hit) => hit.title)];
    return terms.join(" ").toLowerCase().includes(query);
  });
  if (!matches.includes(selected)) show(matches[0]);
  const items = matches.map((receipt) => {
    const { action, risk, policy } = receipt;
    const button = element("button", "", "request");
    button.setAttribute("aria-pressed", String(receipt === selected));
    const status = element("span", actions[policy.action], "status");
    status.dataset.action = policy.action;
    button.append(element("code", action.summary), status, stamp(receipt.ts),
      element("span", "Score " + risk.score));
    button.onclick = () => {
      list.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-pressed", "true");
      show(receipt);
    };
    return button;
  });
  list.replaceChildren(...items);
  list.scrollTo(0, 0);
  byId("none").hidden = !receipts.length || items.length > 0;
}

function ruleRow(hit) {
  const row = element("details", "", "rule");
  const summary = element("summary");
  const label = element("span", hit.title || hit.ruleId);
  label.append(element("code", hit.ruleId));
  const points = element("b", "+" + hit.scoreContribution);
  const bar = document.createElement("meter");
  bar.min = 0;
  bar.max = 100;
  bar.value = hit.scoreContribution;
  bar.setAttribute("aria-label", "Score contribution");
  summary.append(label, bar, points);
  row.append(summary, element("p", [
    "Event " + hit.eventType,
    "Severity " + hit.severity,
    "Suggested action " + actions[hit.suggestedAction],
  ].join(" · ")), element("code", hit.flags.join(", ")));
  return row;
}

function show(receipt) {
  selected = receipt;
  byId("detail").hidden = !receipt;
  byId("empty").hidden = receipts.length > 0;
  if (!receipt) {
    byId("raw").querySelector("pre").textContent = "";
    byId("notice").textContent = receipts.length ? "No matching requests." : "No requests yet.";
    return;
  }
  const { policy, risk, ruleHits, observedEvents } = receipt;
  const step = steps[receipts.indexOf(receipt)];
  byId("route").textContent = receipt.action.summary;
  byId("action").textContent = actions[policy.action];
  byId("action").dataset.action = policy.action;
  byId("http").textContent = step ? "HTTP " + step.status : "Unknown";
  byId("score").replaceChildren(String(risk.score), element("small", " / 100"));
  byId("explain").textContent = step
    ? messages[policy.action]
    : "This receipt records the policy decision. It has no HTTP status or execution outcome.";
  byId("rules").replaceChildren(...ruleHits.map(ruleRow));
  const points = ruleHits.reduce((total, hit) => total + hit.scoreContribution, 0);
  byId("cap").textContent = !ruleHits.length
    ? "No rules matched the observed events."
    : points > risk.score
      ? points + " points across all matches. The score is capped at 100."
      : "The score is the sum of the matched rules, up to 100.";
  byId("event-count").textContent = observedEvents.length;
  byId("events").replaceChildren(...observedEvents.map((event) => {
    const item = element("li");
    item.append(stamp(event.ts), element("code", event.type));
    return item;
  }));
  byId("raw").open = false;
  byId("trace").open = false;
  byId("raw").querySelector("pre").textContent = JSON.stringify(receipt, null, 2);
  byId("notice").textContent = [receipt.action.summary, actions[policy.action],
    "Score " + risk.score, byId("http").textContent].join(". ");
  clearTimeout(copyTimeout);
  byId("copy").lastChild.textContent = "Copy JSON";
}

async function load(scenario) {
  const connection = byId("connection");
  const error = byId("error");
  const refresh = byId("refresh");
  const controls = [refresh, ...runs];
  for (const button of controls) button.disabled = true;
  error.hidden = true;
  connection.textContent = scenario ? "Running…" : "Refreshing…";
  connection.classList.remove("online");
  try {
    if (scenario) {
      const result = await runScenario(scenario);
      receipts = result.receipts;
      steps = result.steps;
    } else {
      const response = await fetch("/inspect/receipts", { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error();
      const data = await response.json();
      // HTTP status is known only for requests made by this page.
      if (JSON.stringify(data.receipts) !== JSON.stringify(receipts)) steps = [];
      receipts = data.receipts;
    }
    search.hidden = receipts.length < 2;
    search.value = "";
    byId("count").textContent = receipts.length;
    connection.textContent = "Local server";
    connection.classList.add("online");
    show(receipts.at(-1));
    renderList();
  } catch {
    connection.textContent = "Out of sync";
    error.textContent = "Could not verify the current receipts. Displayed data may be stale. Check the server, refresh and run one scenario at a time.";
    error.hidden = false;
  } finally {
    for (const button of controls) button.disabled = false;
  }
}

byId("copy").onclick = async () => {
  const current = selected;
  try {
    await navigator.clipboard.writeText(JSON.stringify(current, null, 2));
    if (current !== selected) return;
    byId("notice").textContent = "Receipt JSON copied.";
    byId("copy").lastChild.textContent = "Copied";
    clearTimeout(copyTimeout);
    copyTimeout = setTimeout(() => { byId("copy").lastChild.textContent = "Copy JSON"; }, 1800);
  } catch {
    byId("raw").open = true;
    const code = byId("raw").querySelector("pre");
    code.focus();
    window.getSelection().selectAllChildren(code);
    byId("notice").textContent = "Copy unavailable. Copy the selected JSON manually.";
  }
};
search.oninput = renderList;
byId("refresh").onclick = () => load();
for (const button of runs) button.onclick = () => load(button.dataset.run);
load();
