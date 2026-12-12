import { runScenario } from "./scenarios.js";

function explain({ scenario, steps, latestReceipt }) {
  const lines = [`Carapace • ${scenario} scenario`, ""];
  for (const { method, path, status, action, score } of steps) {
    const route = `${method} ${path}`.padEnd(19);
    lines.push(`${route} HTTP ${status}   policy ${action.padEnd(10)} score ${score}`);
  }

  const { ruleHits, risk, policy } = latestReceipt;
  lines.push("", "Evidence for the final request");
  if (!ruleHits.length) {
    lines.push("  No starter rules matched.");
  } else {
    for (const hit of ruleHits) {
      lines.push(
        `  ${hit.eventType} → ${hit.ruleId}  (+${hit.scoreContribution}, suggests ${hit.suggestedAction})`,
      );
    }
    const total = ruleHits.reduce((sum, hit) => sum + hit.scoreContribution, 0);
    if (total > risk.score) {
      lines.push(`  ${total} points capped at ${risk.score}.`);
    }
  }
  lines.push(
    `  Policy recommended ${policy.action}. The client received HTTP ${steps.at(-1).status}.`,
    "  Receipts record local decisions. Downstream execution is unknown.",
  );
  return lines.join("\n");
}

export async function runCli(name) {
  try {
    const base = process.env.CARAPACE_BASE_URL || "http://127.0.0.1:4421";
    const result = await runScenario(name, base);
    if (process.argv.includes("--json")) {
      const { steps, receipts, ...legacy } = result;
      console.log(JSON.stringify(legacy, null, 2));
    } else {
      console.log(explain(result));
    }
  } catch (error) {
    console.error(`Could not run the ${name} scenario. ${error.message}`);
    console.error("Start the demo with npm run dev and check CARAPACE_BASE_URL.");
    process.exitCode = 1;
  }
}
