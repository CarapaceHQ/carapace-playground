const MAX_JSON_BYTES = 64 * 1024;

export class BodyTooLargeError extends Error {}

export async function readJsonBody(req) {
  const chunks = [];
  let bytes = 0;

  // Returning from the default iterator destroys the socket before a 413 can be sent.
  const stream = req.iterator?.({ destroyOnReturn: false }) ?? req;
  for await (const chunk of stream) {
    bytes += chunk.length;
    if (bytes > MAX_JSON_BYTES) {
      req.resume?.();
      throw new BodyTooLargeError();
    }
    chunks.push(chunk);
  }

  if (req.aborted) throw new Error("Request interrupted.");
  if (!bytes) return {};
  const raw = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
  return JSON.parse(raw);
}

export function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader("cache-control", "no-store");
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload, null, 2));
}
