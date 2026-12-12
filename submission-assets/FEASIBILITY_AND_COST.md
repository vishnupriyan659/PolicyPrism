# Feasibility, Model Availability & Cost Analysis — PolicyPrism

**Team:** AURA | **Hackathon:** Code Relay 5.0 — IIT Bhubaneswar (Round 1 Ideathon)  
**Rubric Alignment:** Architecture & Feasibility (15 Marks)

---

## 1. Zero-Cost Local Prototype Mode (Round 1 Default)

Round 1 does **not** require paid subscriptions or paid API keys. Out of the box (`DEMO_MODE=true`), PolicyPrism executes **100% locally at `$0.00` cost**:
- Conserved integer-paise JavaScript limit-order & call-auction simulation engine (`30` virtual traders, `45–50` ticks/run).
- All 6 TrueForge capabilities active locally: `@truefoundry/trueforge-sdk@0.189.0` `AgentSpec` harness, genuine `/mcp` & `stdio` MCP server, custom `SKILL.md` packs, isolated `worker_threads` + `node:vm` statistical sandbox, namespace-scoped memory, context offloading, and server-enforced human Tool Approval.
- Local persistence via MongoDB (`127.0.0.1:27017`) or automatic Mongoose-validated JSON disk fallback (`server/data/local-fallback-db.json`).

---

## 2. Verified 2026 Model Identifiers, Pricing & Free-Tier Caveats

When connecting Live Multi-LLM inference through **TrueFoundry AI Gateway** (`https://gateway.truefoundry.ai` or workspace gateway URL), PolicyPrism uses current **active 2026 model identifiers** (avoiding deprecated/retired `gemini-1.5-*` or legacy preview IDs):

| Alias | Recommended Active 2026 Model ID | Model Family | Verified List Pricing (Paid Tier Reference) | Free-Tier Availability & Honest Caveats |
| :--- | :--- | :--- | :--- | :--- |
| **`MODEL_A`** | `gemini-2.5-flash` *(via Google AI Studio provider in TrueFoundry)* | `google_gemini` | `$0.30 / 1M` input tokens<br>`$2.50 / 1M` output tokens | **Free tier available** via Google AI Studio API keys (subject to dynamic per-project RPM/RPD quotas and Google's free-tier data usage terms; synthetic market data only—never send confidential data). |
| **`MODEL_B`** | `llama-3.3-70b-versatile` *(via Groq or OpenRouter/TrueFoundry)* | `meta_llama` | `$0.59 / 1M` input tokens<br>`$0.79 / 1M` output tokens | **Free developer tier available** on GroqCloud with strict RPM/TPM rate limits (typically `~30 RPM` / daily token cap on free tier); TrueFoundry concurrency cap (`MAX_CONCURRENCY = 3`) prevents burst 429s. |
| **`MODEL_C`** | `gemini-2.5-flash-lite` *(or local `ollama/qwen2.5:7b`)* | `google_gemini` / `local_oss` | `$0.10 / 1M` input tokens<br>`$0.40 / 1M` output tokens (`$0.00` on local Ollama) | Lowest-latency option for 10-probe behavioural fingerprinting sweeps. |

> **Important Honesty Note:** We do **not** claim unlimited zero cost in cloud production. Free tiers enforce RPM/RPD quotas and TrueFoundry workspace trial credits are finite; therefore PolicyPrism enforces hard server-side call budgets (`MAX_LLM_CALLS_PER_EXPERIMENT=100`, `MAX_GLOBAL_LLM_CALLS=500`) and pre-flight cost estimation (`POST /api/gateway/estimate`).

---

## 3. Token, Call Count, Cost & Duration Breakdown

PolicyPrism avoids calling an LLM on every tick for every trader. Only the **5 strategic AI traders** invoke the gateway, and only on **significant market events** (`tick 1`, `shockActive`, `tick % 5 === 0`, `>= 1.8%` price move, or `isReopeningAuction`), with **SHA-256 deterministic response caching** deduplicating identical observations:

| Workload | Model Calls (Uncached) | Avg Input Tokens / Call | Avg Output Tokens / Call | Total Input / Output Tokens | Paid-Tier Equivalent Cost (`gemini-2.5-flash` + `llama-3.3-70b`) | Expected Wall-Clock Duration |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **1. Policy Compiler Agent** (1 NL rule) | `1` | `~420` | `~140` | `420` in / `140` out | **`< $0.0005`** | `1.2 – 2.5 s` |
| **2. Behavioural Fingerprinting** (2 models × 10 probes × 1 sample) | `20` | `~520` | `~95` | `10.4K` in / `1.9K` out | **`~$0.008`** | `8 – 15 s` |
| **3. Cross-Model Pilot** (2 seeds × 2 models × Scenarios A/B/C, 40 ticks) | `~120` | `~580` | `~95` | `~69.6K` in / `~11.4K` out | **`~$0.052`** | `35 – 65 s` |
| **4. 3-Round Autonomous Agent** (Planner + Refiner + Reporter calls; synthetic/surrogate inner sweeps) | `7` *(or `~95` with live inner traders)* | `~750` *(compacted via Context Engineer)* | `~180` | `5.3K` in / `1.3K` out *(planner-only)* | **`~$0.005`** *(planner) / **`~$0.048`** (full live)* | `4 – 12 s` *(local sweeps)* / `45 – 75 s` *(live)* |

---

## 4. Built-In Cost & Infrastructure Safeguards

1. **Context Offloading Savings (`contextEngineer.js`):** Offloading raw simulation bundles reduces planner prompt payloads from `~95 KB` (`~24,000` tokens) to `~1.4 KB` (`~350` tokens)—an **>85% prompt token reduction**.
2. **Behavioural Surrogates (`surrogate.js`):** Once a model's 10-probe fingerprint is measured (`20` calls), researchers can run 50-seed Monoculture phase diagrams at **`0` additional LLM calls**, explicitly labeled as `surrogate` with held-out validation metrics.
3. **Hard Budget Cutoffs (`truefoundryGateway.js`):** Pre-dispatch counters throw `INFERENCE_BUDGET_EXCEEDED` before network I/O if an experiment exceeds `MAX_LLM_CALLS_PER_EXPERIMENT`.
