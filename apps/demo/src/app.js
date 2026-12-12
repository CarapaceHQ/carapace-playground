import { randomUUID } from "node:crypto";
import { createServer } from "node:http";

import { createCarapaceInspector, createInMemoryVelocityTracker } from "@carapacehq/express";
import {
  createRuleEvaluator,
  loadCoreRules,
} from "@carapacehq/detection-rules";
import { BodyTooLargeError, readJsonBody, sendJson } from "./json.js";
import { serveInspector } from "./inspector.js";

function buildSummary(inspector) {
  const events = inspector.listEvents();
  const receipts = inspector.listReceipts();
  const eventCounts = events.reduce((counts, event) => {
    counts[event.type] = (counts[event.type] || 0) + 1;
    return counts;
  }, {});

  return {
    eventCounts,
    latestDecision: inspector.getLatestOutcome(),
    latestReceipt: receipts.at(-1) || null,
    receiptCount: receipts.length,
    totalEvents: events.length,
  };
}

function handleRoute(req, res) {
  if (req.method === "GET" && req.path === "/health") {
    sendJson(res, 200, { ok: true, service: "carapace-playground" });
    return;
  }

  if (req.method === "GET" && req.path === "/v1/search") {
    sendJson(res, 200, {
      ok: true,
      results: ["pricing", "roadmap", "policy"],
    });
    return;
  }

  if (req.method === "GET" && req.path === "/v1/admin") {
    sendJson(res, 401, {
      error: "Authentication required.",
    });
    return;
  }

  if (req.method === "GET" && req.path === "/v1/internal") {
    sendJson(res, 200, {
      ok: true,
      config: "internal-preview",
    });
    return;
  }

  if (req.method === "GET" && req.path === "/v1/config") {
    sendJson(res, 200, {
      ok: true,
      featureFlags: ["telemetry", "demo"],
    });
    return;
  }

  if (req.method === "POST" && req.path === "/v1/tools/execute") {
    const body = req.body || {};
    sendJson(res, 200, {
      ok: true,
      received: body,
    });
    return;
  }

  if (req.method === "POST" && req.path === "/v1/chat") {
    const body = req.body || {};
    sendJson(res, 200, {
      ok: true,
      summary:
        "Sermon Studio can turn one sermon into a weekly media packet.",
      received: body,
    });
    return;
  }

  sendJson(res, 404, {
    error: "Not found.",
    path: req.path,
  });
}

export function createDemoHandler(customInspector) {
  // An injected inspector owns its tracker. Only the demo's tracker resets here.
  const velocityTracker = customInspector ? null : createInMemoryVelocityTracker();
  const inspector = customInspector ?? createCarapaceInspector({
    evaluateEvents: createRuleEvaluator({ rules: loadCoreRules() }),
    velocityTracker,
  });
  let runId = randomUUID();

  const handler = async (req, res) => {
    req.path = req.url?.split("?")[0] || "/";

    // Only the known inspection routes are out of band. Reading the evidence
    // must never append a policy event, count as a retry or evict a receipt.
    if (req.method === "GET" && serveInspector(req, res)) return;

    // A reset can arrive while another client's request body is still streaming.
    const requestRun = req.headers?.["x-carapace-run"] ?? runId;
    try {
      req.body ??= await readJsonBody(req);
    } catch (error) {
      if (res.destroyed || res.writableEnded) return;
      if (error instanceof BodyTooLargeError) {
        res.setHeader("connection", "close");
        return sendJson(res, 413, { error: "Request body exceeds 64 KiB." });
      }
      return sendJson(res, 400, { error: "Invalid or incomplete JSON body." });
    }

    if (requestRun !== runId) {
      return sendJson(res, 409, { error: "The demo was reset. Retry the scenario." });
    }
    if (req.method === "POST" && req.path === "/inspect/reset") {
      inspector.clearEvents();
      velocityTracker?.clear();
      runId = randomUUID();
      res.setHeader("x-carapace-run", runId);
      return sendJson(res, 200, { ok: true, cleared: true });
    }

    res.setHeader("x-carapace-run", runId);
    switch (`${req.method} ${req.path}`) {
      case "GET /inspect/events":
        return sendJson(res, 200, { events: inspector.listEvents() });
      case "GET /inspect/summary":
        return sendJson(res, 200, buildSummary(inspector));
      case "GET /inspect/receipts":
        return sendJson(res, 200, { receipts: inspector.listReceipts() });
    }

    inspector.middleware(req, res, () => handleRoute(req, res));
  };

  return {
    handler,
    inspector,
  };
}

export function createDemoApp() {
  const { handler, inspector } = createDemoHandler();

  const server = createServer((req, res) => {
    handler(req, res).catch(() => {
      if (res.destroyed || res.writableEnded) return;
      if (res.headersSent) return res.destroy();
      sendJson(res, 500, { error: "Unable to process request." });
    });
  });

  return {
    handler,
    server,
    inspector,
  };
}
