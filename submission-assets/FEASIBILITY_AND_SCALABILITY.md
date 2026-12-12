# Feasibility, Deployment Strategy & Scalability

## 1. Operational & Cost Feasibility

A key risk in LLM-driven financial simulations is runaway token latency and cloud cost (e.g., 30 traders × 50 ticks = 1,500 LLM calls per seed). PolicyPrism solves this directly through four architectural efficiencies:

1. **Hybrid Scripted + Strategic AI Population:** Mirrors real markets by combining 25 fast deterministic microstructure agents (`momentum`, `value`, `noise`, `panic_sensitive`) with 5 strategic AI desks (`MODEL_A`, `MODEL_B`, `MODEL_C`).
2. **Event-Triggered Cadence & SHA-256 Caching:** Live LLM agents are queried at session open, periodic checkpoints, macro shock onset, large price dislocations ($\ge 1.8\%$), and call-auction reopenings—backed by SHA-256 prompt+model caching.
3. **Empirical Behavioural Surrogates (`0` Rollout API Calls):** A 10-probe calibration battery (`10–20` calls per model) constructs a 5-regime empirical conditional action distribution that executes multi-seed Monte Carlo sweeps at zero additional inference cost (~630 calls saved per 3-seed validation suite).
4. **Hard Budget Ceilings:** Enforces `MAX_LLM_CALLS_PER_EXPERIMENT`, `MAX_GLOBAL_LLM_CALLS`, sliding-window IP rate limiting, and `REQUIRE_ADMIN_TOKEN_FOR_LIVE_AI` for safe public hosting.

---

## 2. Production Deployment Architecture

| Component | Recommended Cloud Target | Configuration Artifact |
| :--- | :--- | :--- |
| **React Frontend** | **Vercel** | `client/vercel.json` + `VITE_API_BASE_URL` & `VITE_SOCKET_URL` |
| **Node/Express/Socket.IO Backend** | **Render** (or **TrueFoundry Service**) | `render.yaml` & `Dockerfile` (`/api/health` readiness check) |
| **Persistent Database** | **MongoDB Atlas** (M0/M10) | `MONGODB_URI` across 13 indexed Mongoose collections |
| **AI Model Routing & Telemetry** | **TrueFoundry AI Gateway** | `TRUEFOUNDRY_BASE_URL`, `TRUEFOUNDRY_API_KEY`, `TRUEFOUNDRY_MODEL_A/B/C` |

---

## 3. Scalability Roadmap

- **Horizontal Monte Carlo Parallelism:** Seeded simulation runs are pure functions of `(seed, config, policy)`, allowing large bootstrap audits ($n \ge 50$ seeds) to shard cleanly across Node.js `worker_threads` or TrueFoundry batch jobs.
- **Multi-Asset Contagion Books:** Extending `OrderBook` from single-equity (`PRISM-EQ`) to linked sector equities and index ETFs to test cross-asset circuit-breaker spillovers.
- **Prediction-Powered Inference (PPI):** Combining a large sample of zero-cost Behavioural Surrogate runs with a small paired calibration sample of live TrueFoundry LLM runs to obtain narrow, bias-corrected confidence intervals.
