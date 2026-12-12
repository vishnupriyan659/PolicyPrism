# PolicyPrism

### Agentic AI-Powered Financial Regulatory Stress Testing & Robustness Analysis Platform

> **Tagline:** *One Policy. Multiple Perspectives.*  
> **Team:** AURA | **Hackathon:** Code Relay 5.0 — IIT Bhubaneswar  
> **Domain:** Agentic AI × TrueFoundry | **Track:** Web2 (100% MERN Stack)

---

## 1. Project Overview

**PolicyPrism** is an Agentic AI financial regulatory sandbox where regulators and quantitative researchers test market safeguards (circuit breakers, herding halts, and AI model-diversity mandates) against AI-driven market herding in a conserved virtual limit-order stock market.

Rather than trusting a single simulation backtest, PolicyPrism audits **whether the regulatory verdict itself survives across heterogeneous AI trading models, prompt framings, monoculture mixtures, and structural market perturbations**:

> *"If the same financial regulation produces different outcomes when tested using different AI models, how can regulators confidently trust the conclusion?"*

> **Controlled Research Sandbox Notice:** PolicyPrism operates on virtual ₹ capital, synthetic exogenous shocks, and experimental AI/scripted traders in a single-equity research environment. It does not predict real financial markets.

---

## 2. Core Features & Application Pages (11 Modules)

1. **Landing Page (`/`)** — Optical Policy Prism dispersion terminal, systemic risk thesis, interactive workflow explorer, and one-click Guided Demo launch.
2. **Overview Dashboard (`/dashboard`)** — Live experiment counts, virtual trader telemetry, matched-seed Scenario A/B/C comparisons, $N_{\text{eff}}$ diversity bar chart, latest Robustness Card, and recent AI decision feed.
3. **Policy Lab (`/policy-lab`)** — Natural-language regulation compiler (TrueFoundry LLM + labeled deterministic fallback), Zod validation, mandatory Human Approval gate, and 10 simulation controls.
4. **Market Simulator (`/simulator`)** — 50-tick continuous limit-order book (`₹100` stock, `30` traders), integer-paise cash/share conservation verification, trading-halt windows (`0` halt trades), single-price call-auction reopenings, Socket.IO streaming, replay speed controls, and matched Scenario A/B/C/D comparison tab.
5. **AI Agent Observatory (`/observatory`)** — Portfolio cards and filters (by Model, Archetype, Action) across all 30 participants plus an observable Activity & Tool Execution Trace Timeline.
6. **Monoculture Lab (`/monoculture`)** — 100%-normalized 3-model Monoculture Dial, live AI population allocation readout, $N \times N$ Pairwise Order-Direction Correlation Heatmap, $N_{\text{eff}} = \frac{N}{1 + (N-1)\bar{\rho}}$, and empirical Regulatory Verdict Phase Diagram.
7. **Model Fingerprinting & Surrogates (`/fingerprinting`)** — 10-snapshot standardized probe battery, 7-axis Behavioural Radar, and held-out validation of zero-cost empirical Behavioural Surrogates.
8. **Regulatory Verdict Audit (`/verdict-audit`)** — Central innovation comparing policy effects across Scripted, Models A/B/C, Cautious Prompt Framing, and 42% Panic Structural Perturbation with 1,000-iteration paired bootstrap 95% CIs, Variance Decomposition, Fragility Ratio, and Cross-Model Experiment runner (`25 Scripted + 5 Strategic AI`).
9. **Autonomous Experimentation & TrueForge Orchestrator (`/autonomous`)** — 13-step multi-sub-agent research workflow (`Experiment Planning`, `Simulation`, `Policy Compliance`, `Statistical Evaluation`, `Reporting`) with `@truefoundry/trueforge-sdk@0.189.0` `AgentSpec`, genuine `/mcp` & `stdio` MCP tools, `SKILL.md` packs, isolated `worker_threads`+`vm` statistical sandbox, Run 1→2 scoped memory adaptation, 5-Scenario Failure Drill, and the **Compulsory Human Tool Approval Centre**.
10. **Robustness Cards (`/reports`)** — <2-minute 12-field regulatory decision dossier classifying conclusions strictly as **`ROBUST`**, **`MODEL-DEPENDENT`**, or **`UNDERPOWERED`** (suppressing composite scores when $n < 5$), with human publication approval staging and Printable PDF/HTML, CSV, and JSON exports.
11. **TrueFoundry Monitor (`/truefoundry`)** — Live gateway connectivity status, multi-model probe testing, request counts, latency, token usage, cost, SHA-256 cache hit rate, and call-budget telemetry.

---

## 3. Quick Start (Local Development — Windows, macOS, Linux)

### Prerequisites
- **Node.js** `>= 18.0.0`
- **MongoDB** *(optional for instant boot)* — MongoDB Atlas URI or local MongoDB Community Server (`mongodb://127.0.0.1:27017/policyprism`). When offline, PolicyPrism automatically activates its Mongoose-validated **Persistent Local Fallback Store** (`server/data/local-fallback-db.json`) so saved runs survive server restarts.

> **Windows PowerShell Note:** If PowerShell blocks `.ps1` shims (`npm.ps1 cannot be loaded`), run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` or use `npm.cmd` (e.g., `npm.cmd run dev`).

```powershell
# 1. Copy environment template
Copy-Item .env.example .env

# 2. Install all workspace dependencies
npm.cmd install

# 3. Run automated verification suite & production build
npm.cmd run test
npm.cmd run build

# 4. Launch backend (port 5000) and frontend (port 5173)
npm.cmd run dev
```

- **Frontend:** http://localhost:5173
- **Backend Health:** http://localhost:5000/api/health
- **MCP Server (Streamable HTTP):** http://localhost:5000/mcp
- **MCP Server (Stdio for TrueForge CLI):** `npm.cmd run mcp:stdio`
- **Generate Official 1-Page Agent Card PDF:** `npm.cmd run pdf:agent-card` (`AgentCard_AURA.pdf`)

---

## 4. Configuring TrueFoundry AI Gateway (Live Agentic AI Mode)

1. Log in to **TrueFoundry** and open **AI Gateway → Playground**.
2. Copy your **Gateway Base URL** (e.g., `https://gateway.truefoundry.ai` or your workspace gateway URL) and generate a **Personal Access Token (PAT)**.
3. Choose at least **two** models from your TrueFoundry catalog in `provider_account/model_name` format (e.g., `openai-main/gpt-4o-mini` and `anthropic-main/claude-3-5-haiku`).
4. Update `.env` in the project root (excluded from Git via `.gitignore`):
   ```env
   TRUEFOUNDRY_BASE_URL=https://gateway.truefoundry.ai
   TRUEFOUNDRY_API_KEY=your_truefoundry_pat_here
   TRUEFOUNDRY_MODEL_A=gemini-free/gemini-2.5-flash
   TRUEFOUNDRY_MODEL_B=groq/llama-3.3-70b-versatile
   TRUEFOUNDRY_MODEL_C=gemini-free/gemini-2.5-flash-lite
   TRUEFORGE_BASE_URL=http://127.0.0.1:8790
   MAX_LLM_CALLS_PER_EXPERIMENT=100
   MAX_GLOBAL_LLM_CALLS=500
   DEMO_MODE=false
   ```
5. Restart `npm.cmd run dev`, open `http://localhost:5173/truefoundry`, click **Test Gateway Connection**, and execute a live cross-model experiment via UI (**Verdict Audit → Run Cross-Model (25+5 AI)**) or CLI (`npm.cmd run experiment:cross-model`).

---

## 5. Configuring MongoDB Atlas or Local MongoDB

### Option A — MongoDB Atlas (Recommended Cloud Persistence)
1. Create a free **M0 Cluster** at https://www.mongodb.com/cloud/atlas.
2. Create a database user under *Database Access* and allow your IP (or `0.0.0.0/0` for cloud hosting) under *Network Access*.
3. Click *Connect → Drivers (Node.js)*, copy the connection string, and set `MONGODB_URI` in `.env`:
   ```env
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/policyprism?retryWrites=true&w=majority
   ```

### Option B — Local MongoDB Community Server
1. Install MongoDB Community Server (`mongod`) on port `27017`.
2. Keep `MONGODB_URI=mongodb://127.0.0.1:27017/policyprism` in `.env`.
3. Verify `/api/health` reports `"mode": "mongodb"` and `"label": "MongoDB Connected (Mongoose ODM)"`.

---

## 6. Public Cloud Deployment Guide (Vercel + Render + MongoDB Atlas + TrueFoundry)

### Backend on Render (`render.yaml` included)
1. Push your repository to GitHub (confirm `.env` is **not** committed via `git status`).
2. In Render, create a **New Web Service** pointing to the repository root:
   - **Build Command:** `npm install`
   - **Start Command:** `npm run start --workspace=server`
   - **Health Check Path:** `/api/health`
3. Set Environment Variables in Render:
   - `NODE_ENV=production`
   - `MONGODB_URI=<your_mongodb_atlas_uri>`
   - `CLIENT_URL=https://<your-vercel-domain>.vercel.app`
   - `TRUEFOUNDRY_BASE_URL`, `TRUEFOUNDRY_API_KEY`, `TRUEFOUNDRY_MODEL_A`, `TRUEFOUNDRY_MODEL_B`
   - `DEMO_MODE=false`
   - **Cost Protection Lock:** Set `REQUIRE_ADMIN_TOKEN_FOR_LIVE_AI=true` and `ADMIN_ACCESS_TOKEN=<strong_secret>` so anonymous public visitors can explore Demo Mode and saved runs freely without consuming paid TrueFoundry credits.

*(Optional: A production `Dockerfile` is also included at the repo root if deploying the backend directly onto TrueFoundry Service Hosting.)*

### Frontend on Vercel (`client/vercel.json` included)
1. Import the repository in Vercel with **Root Directory** set to `client`.
2. Build Command: `npm run build` | Output Directory: `dist`.
3. Set Vercel Environment Variables:
   - `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api`
   - `VITE_SOCKET_URL=https://<your-render-service>.onrender.com`

---

## 7. Documentation & Submission Assets

- **Official One-Page Agent Card PDF:** [`AgentCard_AURA.pdf`](AgentCard_AURA.pdf) & [`submission-assets/AgentCard_AURA.pdf`](submission-assets/AgentCard_AURA.pdf)
- **Technical Docs:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | [docs/API.md](docs/API.md) | [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md)
- **Code Relay 5.0 Submission Package (`submission-assets/`):**
  - `CODE_RELAY_COMPLIANCE_AUDIT.md`, `TRUEFORGE_CAPABILITY_MAP.md`, `AUTONOMOUS_AGENT_WORKFLOW.md`, `SYSTEM_ARCHITECTURE.md`
  - `FAILURE_DRILL.md`, `AGENT_CARD.md`, `SAMPLE_ROBUSTNESS_CARD.md`, `PRESENTATION_CONTENT.md`
  - `DEMO_SCRIPT.md`, `FEASIBILITY_AND_COST.md`, `JUDGES_QA.md`, `FINAL_VERIFICATION_REPORT.md`, `EVIDENCE_INDEX.md`
  - `screenshots/` (`01-landing-page.png` through `11-truefoundry-monitor.png`)
