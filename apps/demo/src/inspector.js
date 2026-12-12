import { readFileSync } from "node:fs";

// Only serve these files. No request path is used for filesystem access.
const assets = new Map([
  ["/inspect/receipts", ["text/html; charset=utf-8", "../public/receipts.html"]],
  ["/inspect/receipts.css", ["text/css", "../public/receipts.css"]],
  ["/inspect/receipts.js", ["text/javascript", "../public/receipts.js"]],
  ["/inspect/scenarios.js", ["text/javascript", "../../../scripts/scenarios.js"]],
  ["/inspect/shield.png", ["image/png", "../public/shield.png"]],
]);

export function serveInspector(req, res) {
  // Leave JSON as the default for fetch, curl and mixed API requests.
  const accept = req.headers?.accept || "";
  const html = !/application\/json/i.test(accept) && accept.split(",").some((entry) =>
    /^\s*text\/html\s*(?:;|$)/i.test(entry) && !/;\s*q=0(?:\.0*)?\s*(?:;|$)/i.test(entry));
  if (req.path === "/" && html) {
    res.statusCode = 302;
    res.setHeader("location", "/inspect/receipts");
    res.end();
    return true;
  }
  // Browsers can fetch this automatically after navigating to raw JSON.
  const asset = assets.get(req.path === "/favicon.ico" ? "/inspect/shield.png" : req.path);
  if (!asset) return false;
  if (req.path === "/inspect/receipts") {
    res.setHeader("vary", "Accept");
    const params = new URLSearchParams(req.url.slice(req.path.length));
    if (!html || params.get("format") === "json") return false;
    res.setHeader("content-security-policy",
      "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'none'");
    res.setHeader("referrer-policy", "no-referrer");
  }
  const [type, file] = asset;
  res.setHeader("content-type", type);
  res.setHeader("x-content-type-options", "nosniff");
  res.setHeader("cache-control", "no-store");
  res.end(readFileSync(new URL(file, import.meta.url)));
  return true;
}
