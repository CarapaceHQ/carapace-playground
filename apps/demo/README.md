# Demo App

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../assets/carapace-logo-v2-reverse.png">
    <img src="../../assets/carapace-logo-v2.png" alt="Carapace" width="300">
  </picture>
</p>

Small API used by the local Carapace playground.

Use the [repository quick start](../../README.md) for Git, Node.js 24.x, npm 11.x, and the required sibling checkouts. After installing from the repository root, start the API in one terminal:

```bash
npm install
npm run dev
```

Open [Action receipts](http://127.0.0.1:4421/inspect/receipts) and choose **Run normal** or **Run suspicious**. Each run clears demo evidence and velocity history. You can also run the same scenarios from a second terminal in the repository root:

```bash
npm run scenario:normal
npm run scenario:suspicious
```

Inspection endpoints:

- `GET /inspect/events`
- `GET /inspect/summary`
- `GET /inspect/receipts` (JSON by default, interactive for HTML requests, `?format=json` for raw JSON in a browser)
- `POST /inspect/reset` (resets the demo stores and default tracker)

The normal chat returns HTTP 200 with score `0` and action `allow`; the suspicious chat returns HTTP 429 with score `100` and action `block`. Receipts are legacy in-memory evidence, not execution-outcome records. See the repository README for enforcement and retention limits. Stop the server with Ctrl+C.
