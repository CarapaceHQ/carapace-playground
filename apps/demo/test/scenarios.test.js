import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { once } from "node:events";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { runScenario } from "../../../scripts/scenarios.js";
import { createDemoApp } from "../src/app.js";

async function startDemo(t) {
  const { server } = createDemoApp();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server[Symbol.asyncDispose]());
  return `http://127.0.0.1:${server.address().port}`;
}

async function cli(baseUrl, name, ...args) {
  const script = new URL(`../../../scripts/run-${name}-traffic.js`, import.meta.url);
  const { stdout } = await promisify(execFile)(process.execPath, [fileURLToPath(script), ...args], {
    env: { ...process.env, CARAPACE_BASE_URL: baseUrl },
  });
  return stdout;
}

test("live scenarios pair each receipt with the observed HTTP response in order", async (t) => {
  const baseUrl = await startDemo(t);
  const pending = runScenario("suspicious", baseUrl);
  await assert.rejects(runScenario("normal", baseUrl), /already running/);
  const { steps, receipts, summary } = await pending;
  assert.deepEqual(
    steps.map(({ path, status, action, score }) => [path, status, action, score]),
    [
      ["/v1/search", 200, "log", 20],
      ["/v1/admin", 401, "log", 20],
      ["/v1/internal", 200, "log", 20],
      ["/v1/config", 200, "log", 40],
      ["/v1/chat", 429, "block", 100],
    ],
  );
  assert.deepEqual(receipts.map((r) => r.actor.path), steps.map((step) => step.path));
  assert.deepEqual(summary.latestReceipt, receipts.at(-1));
  assert.equal(summary.latestDecision.action, "block");

  const normal = await runScenario("normal", baseUrl + "/");
  assert.deepEqual(normal.steps, [
    { method: "POST", path: "/v1/chat", status: 200, action: "allow", score: 0 },
  ]);
  assert.equal(normal.receipts.length, 1);
  assert.deepEqual(normal.latestReceipt.ruleHits, []);
  await assert.rejects(runScenario("unknown", baseUrl), /Choose/);
  const response = await fetch(baseUrl + "/inspect/receipts");
  assert.deepEqual((await response.json()).receipts, normal.receipts);
});

test("human output explains the cap and keeps bodies and headers out of the report", async (t) => {
  const baseUrl = await startDemo(t);
  const normal = await cli(baseUrl, "normal");
  assert.match(normal, /HTTP 200.*allow.*score 0/);
  assert.match(normal, /No starter rules matched/);
  const suspicious = await cli(baseUrl, "suspicious");
  assert.match(suspicious, /HTTP 401.*log/);
  assert.match(suspicious, /HTTP 429.*block.*score 100/);
  assert.match(suspicious, /prompt_injection_signal.*carapace\.prompt-injection-hit.*\+80/);
  assert.match(suspicious, /120 points capped at 100/);
  assert.doesNotMatch(normal + suspicious, /sermon|ignore previous|10\.0\.0\.5|x-carapace/i);
});

test("invalid and oversized JSON stop before dispatch, with a usable server afterward", async (t) => {
  const base = await startDemo(t);
  const send = (body) => fetch(base + "/v1/chat", {
    method: "POST", headers: { "content-type": "application/json" }, body,
  });
  const valid = (bytes) => JSON.stringify("private" + "a".repeat(bytes - 9));
  const invalidUtf8 = Buffer.from([0x22, 0xff, 0x22]);
  for (const [body, status] of [['{"private":', 400], [invalidUtf8, 400], [valid(65_537), 413]]) {
    const response = await send(body);
    assert.equal(response.status, status);
    assert.equal(response.headers.get("x-carapace-action"), null);
    assert.doesNotMatch(await response.text(), /private/);
  }
  const summary = await (await fetch(base + "/inspect/summary")).json();
  assert.equal(summary.totalEvents, 0);
  assert.equal(summary.receiptCount, 0);
  const accepted = await send(valid(65_536));
  assert.equal(accepted.status, 200);
  await accepted.text();
  const invalidReset = await fetch(base + "/inspect/reset", { method: "POST", body: "{" });
  assert.equal(invalidReset.status, 400);
  const current = await fetch(base + "/inspect/summary");
  assert.equal(current.headers.get("x-carapace-run"), accepted.headers.get("x-carapace-run"));
  assert.equal((await current.json()).receiptCount, 1);
});

test("another client's reset invalidates same-shape evidence and stale writes", async (t) => {
  const base = await startDemo(t);
  const fetchDirect = globalThis.fetch;
  let initialRun;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const response = await fetchDirect(url, options);
    if (url === base + "/inspect/reset") initialRun = response.headers.get("x-carapace-run");
    if (url === base + "/v1/chat") {
      await fetchDirect(base + "/inspect/reset", { method: "POST" });
      await fetchDirect(url, { method: "POST", body: '{"message":"other request"}' });
    }
    return response;
  });
  await assert.rejects(runScenario("normal", base), /reset/i);
  assert.ok(initialRun);
  const stale = await fetchDirect(base + "/v1/chat", {
    method: "POST", headers: { "x-carapace-run": initialRun }, body: "{}",
  });
  assert.equal(stale.status, 409);
  const summary = await (await fetchDirect(base + "/inspect/summary")).json();
  assert.equal(summary.receiptCount, 1);
  assert.equal(summary.latestDecision.action, "allow");
});

test("an unavailable demo reports its HTTP status without claiming a reset", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  await assert.rejects(runScenario("normal"), /POST \/inspect\/reset returned HTTP 503/);
});

test("--json retains the original scenario fields for script consumers", async (t) => {
  const baseUrl = await startDemo(t);
  const normal = JSON.parse(await cli(baseUrl, "normal", "--json"));
  assert.deepEqual(Object.keys(normal).sort(), ["chat", "latestReceipt", "scenario", "summary"]);
  assert.equal(normal.chat.status, 200);
  assert.equal(normal.chat.payload.ok, true);
  assert.equal(normal.chat.headers["x-carapace-action"], "allow");
  const suspicious = JSON.parse(await cli(baseUrl, "suspicious", "--json"));
  assert.deepEqual(Object.keys(suspicious).sort(), [
    "blocked", "eventTypes", "latestReceipt", "scenario", "summary",
  ]);
  assert.equal(suspicious.blocked.status, 429);
  assert.ok(suspicious.eventTypes.includes("prompt_injection_signal"));
  assert.equal(suspicious.summary.receiptCount, 5);
});
