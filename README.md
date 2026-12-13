# carapace-playground

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/carapace-logo-v2-reverse.png">
    <img src="assets/carapace-logo-v2.png" alt="Carapace" width="380">
  </picture>
</p>

Local demo environment for watching Carapace telemetry, detections, and policy outcomes in a small reference app.

Support Carapace on Patreon: <https://www.patreon.com/carapacehq>

## Purpose

This repo exists to make the first Carapace promise visible:

1. an API receives traffic
2. middleware emits telemetry
3. local rules score behavior
4. operators can inspect what happened and why

## Source Material

The initial demo docs in `docs/` came from the earlier `ai-trust-layer` concept work:

- `docs/DEMO.md`
- `docs/Killer-Demo.md`

## Current Demo Loop

The first local loop is implemented:

1. a tiny API receives normal or suspicious traffic
2. `@carapacehq/express` emits telemetry and policy actions
3. `@carapacehq/detection-rules` scores the event sequence
4. inspection endpoints explain score, flags, reasons, action, and receipt evidence

## Development

Use Git, Node.js 24.x, npm 11.x and an available local port 4421. Check versions with `git --version`, `node --version` and `npm --version`.

The current pre-publication playground uses public source checkouts. Registry installation is not the verified distribution route for this candidate. From an empty working directory:

```bash
git clone https://github.com/CarapaceHQ/carapace-js.git
git clone https://github.com/CarapaceHQ/carapace-detection-rules.git
git clone https://github.com/CarapaceHQ/carapace-playground.git
cd carapace-playground
npm install
```

Keep the package repos as siblings:

```text
workspace/
  carapace-js/
  carapace-detection-rules/
  carapace-playground/
```

Start the demo API:

```bash
npm run dev
```

Leave the server running and open [Action receipts](http://127.0.0.1:4421/inspect/receipts). The demo binds to `127.0.0.1`. It runs locally with synthetic data and needs no account, credentials or model.

1. Choose **Run normal**. The chat returns HTTP 200 with policy `allow`, score 0 and no rule matches.
2. Choose **Run suspicious**. Select the admin request to see the application return HTTP 401 while Carapace recommends `log`. Select the last chat to see the middleware return HTTP 429 with policy `block`.
3. Expand a rule to see its triggering event, flags and suggested action. Source and endpoint rules contribute 20 points each. The prompt pattern contributes 80 and recommends a block. The total of 120 is capped at 100.
4. Expand **Observed events** or **Receipt JSON** for the underlying evidence. **Copy JSON** includes the route, IP and user agent. Review these fields before sharing.

Each run resets the shared demo history and velocity counters. Copy any evidence you need first. Run one scenario at a time. If another client resets the demo mid-run, the scenario stops. Retry once the other client finishes. Refresh the request list to inspect traffic from another client. Only the page that ran a scenario can display its actual HTTP responses. After a reload, those responses are unknown.

### Terminal alternative

In a second terminal in the same `carapace-playground` directory, run:

```bash
npm run scenario:normal
npm run scenario:suspicious
```

The commands print one line per request plus the final rule evidence. For the original structured output, run `npm run --silent scenario:normal -- --json` or `npm run --silent scenario:suspicious -- --json`. JSON includes the demo response payload and headers.

### JSON endpoints

- [`GET /inspect/events`](http://127.0.0.1:4421/inspect/events) for emitted telemetry
- [`GET /inspect/summary`](http://127.0.0.1:4421/inspect/summary) for score, flags, reasons, event counts, and the latest receipt
- [`GET /inspect/receipts?format=json`](http://127.0.0.1:4421/inspect/receipts?format=json) for agent action receipts. `GET /inspect/receipts` still returns JSON to API clients by default. Browsers requesting HTML get the interactive view.

Reading these endpoints leaves the evidence and counters unchanged. Stop the server with Ctrl+C.

The demo accepts JSON bodies up to 64 KiB. Invalid JSON returns HTTP 400 and larger bodies return HTTP 413. A reset changes the `X-Carapace-Run` header. The bundled scenarios send it back on subsequent requests, and stale requests return HTTP 409. This check detects interrupted runs. All clients still share one local history.

## Current Receipt Limits

This legacy demo enforces a pre-dispatch `block` with HTTP 429; it has no shadow-mode option. `rate_limit` is a policy label and does not itself delay or throttle requests. The legacy receipt always sets `policy.applied` to `true`; that field is not independent host confirmation. Receipts do not record the actual execution outcome or implement the revised `carapace.receipt.v0.1` profile.

Events and receipts are held in separate in-memory stores of up to 200 records each. Restarting the demo or calling `POST /inspect/reset` clears both stores and the demo velocity tracker. Request-supplied network attributes do not establish identity. Rule hits and scores do not prove malicious intent or comprehensive protection.

## Local Package Links

The playground consumes the first Carapace packages through local `file:` dependencies:

- `@carapacehq/express`
- `@carapacehq/detection-rules`

That keeps the demo close to the real install path while avoiding a publish requirement during release-candidate work.

Maintainer release checks separately exercise packed tarballs in a fresh application. That package check is distinct from this public sibling-checkout quick start and is not a prerequisite for running the demo.

## License

The original demo application, scripts and documentation in this repository are licensed under the [Apache License, Version 2.0](LICENSE) (`Apache-2.0`).

**Brand assets.** Carapace reserves all rights in its original shield, logos, wordmarks and other brand artwork. The Apache grant excludes these assets. Use your own branding for a fork. Section 6 of the license explains how you may identify the origin of the software.

Third-party materials retain their own terms. See [contribution guidance](CONTRIBUTING.md) before submitting changes.
