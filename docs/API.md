# PolicyPrism Backend REST API & Socket.IO Reference

Base URL: `http://localhost:5000/api`

All JSON endpoints return a consistent envelope:
```json
{
  "success": true,
  "data": { ... }
}
```
Validation or domain errors return HTTP `400` / `404` / `500`:
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request or policy payload failed Zod schema validation.",
    "issues": []
  }
}
```

---

## Core Endpoints

### 1. Health & Overview
- **`GET /api/health`** — Returns server status, MongoDB vs. In-Memory storage state, TrueFoundry Gateway status, and active runtime mode.
- **`GET /api/dashboard`** — Returns authentic aggregated experiment counts, virtual trader counts, connected model counts, latest simulation series, 3-scenario comparison trajectories, latest Robustness Card, and recent AI agent decisions.
- **`POST /api/demo/run`** — Re-runs the full reproducible engine demonstration suite without requiring paid API credentials.

### 2. Policy Lab
- **`GET /api/policies`** — Lists preset policies (Scenarios A, B, C, D) and saved compiled policies.
- **`POST /api/policies/compile`**
  - Body: `{ "naturalLanguageInput": "Suspend trading for five intervals when the stock price falls by 10% from its opening value.", "preferLive": true }`
  - Compiles via TrueFoundry AI Gateway (or labeled deterministic parser fallback) and validates via `PolicyZodSchema`.
- **`POST /api/policies/validate`**
  - Body: `{ "policy": { ... }, "approve": true }`
  - Validates policy JSON with Zod and records human regulatory approval (`approvedByHuman: true`).

### 3. Virtual Market Simulator
- **`POST /api/simulations/run`**
  - Body: `{ "policy": { ... }, "config": { "initialPrice": 100, "numTraders": 30, "durationTicks": 50, "shockIntensity": 0.14, "seed": 101 }, "useLiveLlm": false, "useSurrogate": false, "streamDelayMs": 10 }`
  - Enforces human approval check (`HUMAN_APPROVAL_REQUIRED` if unapproved), runs the conserved limit-order market engine, emits live ticks over Socket.IO, and stores full trader/order/trade/event bundles.
- **`GET /api/simulations/:id`** — Fetches a completed simulation run (`:id` or `latest`) including trader portfolios and conservation audit.
- **`GET /api/simulations/:id/events`** — Fetches exchange market events, observable agent decision summaries, and matched trade fills.

### 4. Matched-Seed Scenario Experiments
- **`POST /api/experiments/compare`** — Runs Scenarios A (Baseline), B (Price/Custom Policy), C (Herding Halt), and D (Model Diversity) across matched exogenous random streams and computes paired bootstrap CIs.
- **`GET /api/experiments`** — Lists completed experiments.
- **`GET /api/experiments/:id`** — Reopens a specific experiment and its linked Robustness Report.

### 5. Core Quantitative Innovations
- **`GET /api/fingerprints`** & **`POST /api/fingerprints/run`** — Executes the 10-snapshot Behavioural Probe Battery across models and validates empirical Behavioural Surrogates against reference rollouts.
- **`GET /api/monoculture/latest`** & **`POST /api/monoculture/run`** — Runs AI model mixture sweeps, computes pairwise direction correlation matrix, $N_{\text{eff}}$, and the Regulatory Verdict Phase Diagram.
- **`GET /api/audit/latest`** & **`POST /api/audit/run`** — Executes the cross-model, prompt-sensitivity, and structural-panic Regulatory Verdict Audit, classifying outcomes as `ROBUST`, `MODEL-DEPENDENT`, or `UNDERPOWERED`.
- **`GET /api/agents/traces`**, **`POST /api/agents/experiment`**, & **`POST /api/agents/stop`** — Controls the bounded 3-round Autonomous Experimentation Agent and user Stop guardrail.

### 6. Robustness Reports & Exports
- **`GET /api/reports`** & **`GET /api/reports/:id`** — Retrieves generated Robustness Cards (`:id` or `latest`).
- **`GET /api/reports/:id/export?format=json|csv|html|pdf`** — Exports the Robustness Card as downloadable JSON, CSV spreadsheet, or print-ready HTML/PDF report.

### 7. TrueFoundry AI Gateway Monitor
- **`GET /api/gateway/status`** — Returns `Configured` or `Not Configured` and model alias mappings.
- **`POST /api/gateway/test`** — Executes a live connectivity ping through TrueFoundry AI Gateway.
- **`GET /api/gateway/metrics`** — Aggregates real request counts, error rates, latency, token consumption, reported cost, and SHA-256 cache hit rate.

---

## Socket.IO Events

- `system:connected` — Emitted on client websocket connection.
- `simulation:started` — Emitted when a virtual market run begins.
- `simulation:tick` — Streams each tick's price, fundamental value, volume, herding index, and halt state.
- `simulation:completed` — Emitted with final run metrics upon session close.
- `experiment:progress` — Streams progress during multi-seed scenario comparisons.
- `autonomous:step` — Streams each completed round of the Autonomous Experimentation Agent.
