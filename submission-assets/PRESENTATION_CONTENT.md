# Official Pitch Deck Content (10-Slide Cap) — PolicyPrism (Team AURA)

> **Template Compliance Notice:** No official Code Relay 5.0 `.pptx` / `.key` template file was uploaded into the workspace (`c:\Users\vishn\OneDrive\Desktop\CODE RELAY`). Below is concise, template-ready content formatted for **strictly 10 slides** (maximum 10 slides, export as `< 10 MB` PDF). Transfer directly into the official Code Relay 5.0 template without adding extra slides.

---

## Slide 1 — Title & Problem-Agent Fit
- **Project:** **PolicyPrism** — *One Policy. Multiple Perspectives.*
- **Team:** `AURA` | **Track:** `Web2 — Agentic AI & Automation × TrueFoundry (TrueForge)`
- **The Problem:** Financial regulators test circuit breakers assuming static trader models—yet AI trading funds using correlated LLMs herd together and front-run halt thresholds (*pre-halt magnet selling*). Worse, a circuit breaker that stabilizes the market under Model A can amplify retail losses under Model B.
- **Why an Autonomous Multi-Agent System is Required:** Static single-run scripts cannot adaptively discover threshold trade-offs, cross-check behavioural sensitivity across distinct LLM families, isolate statistical power, and pause for human regulatory sign-off.

---

## Slide 2 — Mandatory Area 1: 13-Step Autonomous Agent Workflow
- **End-to-End Autonomous Loop (`server/src/agents/autonomousExperimentAgent.js`):**
  1. Bind evaluation objective & TrueForge `AgentSpec`
  2. Query namespace-scoped memory (`PRISM-EQ::<ruleType>::shock_<band>`) & load `SKILL.md`
  3. **Experiment Planning Agent** designs adaptive parameter sweep (Run 2 refines locally around Run 1 discoveries)
  4. Generate matched exogenous shock scenarios (`[101, 118, 135]` exploratory vs `[201..269]` confirmation seeds)
  5. **Simulation Agent** runs 30-trader integer-paise order book & single-price call auction; offloads >1.8 KB tick tables
  6–7. **Policy Compliance Agent** verifies cash/share conservation, 0 halt trades, and pre-halt magnet anomalies
  8. Bounded recovery & replanning across cross-model cohorts
  9–10. **Statistical Evaluation Agent** runs 1,000-resample paired bootstrap inside isolated `worker_threads`+`vm` sandbox & checks **6 stopping guardrails**
  11–13. **Reporting Agent** compiles <2-min Robustness Card $\rightarrow$ **PAUSES on Human Tool Approval** $\rightarrow$ stores scoped memory.

---

## Slide 3 — Sub-Agent Delegation & Scoped Memory Proof
- **5 Specialised Sub-Agents (`server/src/agents/subAgents.js`):**
  - `Experiment Planning` $\rightarrow$ `Simulation` $\rightarrow$ `Policy Compliance` $\rightarrow$ `Statistical Evaluation` $\rightarrow$ `Reporting`
  - Every handoff enforces Zod input/output contracts, phase-scoped tools, and independent failure recovery.
- **Verified Cross-Session Memory Adaptation (`POST /api/memory/demo-adaptation`):**
  - **Run 1 (Cold Start):** Sweeps coarse grid `[0.07, 0.10, 0.13]` $\rightarrow$ identifies `0.13` as optimal buffer against pre-halt selling.
  - **Run 2 (Warm Memory):** Automatically shifts to fine neighborhood `[0.118, 0.13, 0.145]` (`planVisiblyChanged = true`).
  - **Contamination Guard:** Unrelated `herding_triggered_halt` control namespace receives `0` leaked entries.

---

## Slide 4 — Mandatory Area 2: MERN + TrueForge System Architecture
- **Frontend (`client/`):** React 18, Vite, Tailwind CSS, Recharts, Socket.IO — 11 interactive views + **Tool Approval Centre**.
- **Backend (`server/`):** Node.js, Express, `@truefoundry/trueforge-sdk@0.189.0`, `@modelcontextprotocol/sdk@1.32.2` (`/mcp` Streamable HTTP & `stdio`), isolated `worker_threads` (`48 MB` heap cap) + null-prototype `node:vm` statistical sandbox.
- **AI Gateway (`truefoundryGateway.js`):** OpenAI-compatible TrueFoundry AI Gateway (`X-TFY-METADATA`, SHA-256 response cache, per-experiment & global call caps) strictly separated from TrueForge agent runtime capabilities.
- **Persistence (`models/index.js`):** 13 Mongoose schemas (MongoDB Atlas / local `mongod` + atomic restart-safe disk fallback).

---

## Slide 5 — Mandatory Area 3: TrueForge Capability Map (6 / 6 Implemented)
1. **Tool Approval (Compulsory):** `requireApprovalForTools` + `approvalService.js` pauses report publication & policy activation; enforces SHA-256 payload hash invalidation, TTL expiry, Approve/Reject UI, retry idempotency, and `user.tool_approval` turn sync.
2. **Sub-Agents:** `dynamicSubAgents: { enabled: true }` + 5 domain sub-agents with explicit handoff envelopes.
3. **Persistent Memory:** `memory: { enabled: true }` + namespace-scoped cross-session discovery store.
4. **Context Engineering:** `contextManagement` offloading raw tick bundles (`>85%` byte reduction) + history compaction that **pins critical alerts verbatim**.
5. **MCP Tools & Skills:** Genuine `@modelcontextprotocol/sdk` server exposing 6 annotated tools on `/mcp` & `stdio` + 2 custom `SKILL.md` packs (`regulatory-robustness-audit`, `circuit-breaker-microstructure`).
6. **Sandboxed Execution:** Isolated `worker_threads` + frozen null-prototype `node:vm` for bootstrap CIs & $N_{\text{eff}}$.

---

## Slide 6 — Mandatory Area 4: Failure Drill (Top 3 Production Fault Scenarios)
*(Verified via live controlled fault injection — zero hardcoded `PASS` results; zero silent synthetic substitution.)*
1. **`DRILL-01` TrueFoundry API Timeout:** `160ms` stall > `45ms` deadline $\rightarrow$ **1 bounded retry (2 attempts)** $\rightarrow$ emits transparent protective `HOLD` (`0` shares, `source=live_failure_safe_hold`) and **excludes fallback `HOLD`s from genuine model behavioural ratios**.
2. **`DRILL-02` Malformed Non-JSON LLM Output:** Attempt 1 returns conversational prose $\rightarrow$ intercepted by `extractJsonPayload` + `TradingDecisionZodSchema` $\rightarrow$ **1 bounded repair retry** prevents corrupt order-book entry.
3. **`DRILL-03` Unapproved Policy / Rejected Tool Approval:** Server blocks `approvedByHuman=false` (`HTTP 400`) and human `REJECT` in Approval Centre transitions checkpoint to `REJECTED` (`0` registry writes + immutable audit log).
*(Prototype also executes `DRILL-04` API Budget Cap Cutoff and `DRILL-05` Underpowered Sample Epistemic Refusal.)*

---

## Slide 7 — Compulsory Human Tool Approval & Safety Boundary
- **What Requires Approval:** Publishing a Robustness Card to the Shared Regulatory Advisory Registry & running newly compiled natural-language safeguards.
- **Approval Centre UX (`/autonomous` & `/reports`):** Shows Proposed Action, Exact Destination, Reason, Report Preview, Consequences, SHA-256 Payload Lock, TTL countdown, **Approve Publication**, and **Reject Action**.
- **Strict Safety Scope:** 100% virtual ₹ capital (`PRISM-EQ`, ₹100 synthetic stock). Zero real-money trading, zero brokerage integrations, zero unauthorized external network publishing.

---

## Slide 8 — Actionable <2-Minute Regulatory Robustness Card
- **12 Mandatory Regulator Fields:** Objective, Models Evaluated, Policies Tested, Experiment Counts, Completion/Failure Counts, Policy Compliance (`100%` cash/share conservation, `0` halt trades), Behavioural Consistency,Paired 95% Bootstrap CIs, Most Vulnerable Scenario, Limitations, Evidence Refs, and **1-Sentence Recommended Next Action**.
- **Epistemic Honesty:** Classifies as **`ROBUST`**, **`MODEL-DEPENDENT`**, or **`UNDERPOWERED`**—automatically suppressing numeric composite scores whenever $n < 5$ matched seeds.
- **Exports:** One-click Printable PDF/HTML, CSV, and raw JSON audit dossier (embed screenshot `10-robustness-reports.png`).

---

## Slide 9 — Mandatory Area 5: Feasibility, Token Economics & Cost Model
- **Round 1 Zero-Purchase Operation:** Complete Local Synthetic Mode + MCP/Sandbox/Memory/Approval stack runs locally at **$0.00** without paid keys.
- **Verified 2026 Free/Low-Cost Model Pair via TrueFoundry Gateway:**
  - `MODEL_A`: Google AI Studio **`gemini-2.5-flash`** (Free prototype tier available; paid list `$0.30/1M` input, `$2.50/1M` output).
  - `MODEL_B`: Groq **`llama-3.3-70b-versatile`** (Free developer tier available; paid list `$0.59/1M` input, `$0.79/1M` output).
- **Measured Pilot Usage (2 Seeds × 2 Models × Scenarios A/B/C with Event-Driven Cadence & SHA-256 Cache):**
  - `~110–145` uncached calls | `~78K` input tokens + `~14K` output tokens | Duration: `~35–65s` | Paid-tier equivalent cost: **`~$0.06 – $0.09 USD`** per cross-model pilot (capped by `MAX_LLM_CALLS_PER_EXPERIMENT=100`).

---

## Slide 10 — Prototype Verification Evidence & Roadmap
- **Verified Working Prototype Today:**
  - All **11 React views** live and responsive (`390×844` mobile & `1440×900` desktop).
  - Comprehensive **Vitest + Supertest** backend/MCP/Sandbox/Approval suite, **Vite production build** (`0` errors), and **Playwright Chromium E2E** verification with genuine PNG screenshots.
- **Round 2 Roadmap:**
  - Multi-asset order-book contagion across linked virtual equities.
  - Persistent TrueForge container deployment on TrueFoundry cloud workspace with multi-reviewer RBAC sign-off.
