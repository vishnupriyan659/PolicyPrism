# Live Experiment Readiness & AI Model Setup Guide — PolicyPrism

**Team:** AURA | **Hackathon:** Code Relay 5.0 — IIT Bhubaneswar  
**Research Objective:** Test whether financial circuit-breaker effectiveness changes across distinct AI model families using matched seeds and virtual ₹ capital.

---

## 1. Current Verified Free / Hackathon Model Families (2026)

Do **not** use deprecated/retired model IDs (e.g., `gemini-1.5-*` or retired Groq legacy IDs). Based on current official provider documentation:

1. **Family 1 — Google Gemini (`google_gemini`):**
   - **Recommended Model ID:** `gemini-2.5-flash` (or `gemini-2.5-flash-lite` for high-volume probes).
   - **Free Tier Availability:** Available in Google AI Studio with **no credit card required** (~10–15 RPM, shared ~1.5M tokens/day free pool; data on free tier may be reviewed for product improvement—PolicyPrism sends 100% synthetic virtual market snapshots only).
   - **Paid Reference Pricing:** `$0.30 / 1M` input tokens, `$2.50 / 1M` output tokens (`gemini-2.5-flash`).
2. **Family 2 — Groq / Open-Weights (`openai_oss` / `meta_llama`):**
   - **Recommended Active Free-Tier Model IDs:** Check your active Groq Console / TrueFoundry AI Gateway catalog for currently enabled free-tier open-weights models (e.g., `openai/gpt-oss-120b` / `gpt-oss-20b` or `llama-3.3-70b-versatile` if provisioned in your workspace/hackathon credits).
   - **Free Tier Bounds:** ~30 RPM and ~1,000 RPD on standard Groq developer tier.
3. **Zero-Cost Local Option (Optional):**
   - Local **Ollama** OpenAI-compatible endpoint (`http://localhost:11434/v1`) running open-weights models at `$0.00` external API cost.

---

## 2. Beginner-Friendly Setup Guide (TrueFoundry AI Gateway + TrueForge)

1. **Where to Create Accounts:**
   - **TrueFoundry:** Log in at `https://app.truefoundry.com` (or your hackathon-provided TrueFoundry workspace URL).
   - **Free Upstream Keys (if linking BYOK):** Google AI Studio (`https://aistudio.google.com/apikey`) and Groq Console (`https://console.groq.com/keys`).
2. **Where to Obtain Required Credentials:**
   - In TrueFoundry: navigate to **Settings → Personal Access Tokens (PAT)** and generate a token (`tfy-pat-...`). Never paste tokens into chat or commit `.env` to Git.
3. **Where to Find the Gateway URL:**
   - In TrueFoundry: open **AI Gateway → Playground / Integration** and copy your workspace Base URL (default: `https://gateway.truefoundry.ai`).
4. **How to Discover Accessible Models:**
   - Start PolicyPrism (`npm.cmd run dev`), open `http://localhost:5173/truefoundry`, or call `GET /api/gateway/models` (or inspect `AI Gateway → Models` in TrueFoundry) to list exact `provider_account/model_name` identifiers available to your token.
5. **How to Configure `.env` Safely:**
   - Update only these fields in `.env` (preserving all other keys):
     ```env
     TRUEFOUNDRY_BASE_URL=https://gateway.truefoundry.ai
     TRUEFOUNDRY_API_KEY=<your-pat-here>
     TRUEFOUNDRY_MODEL_A=<your-google-gemini-2.5-flash-id>
     TRUEFOUNDRY_MODEL_B=<your-second-family-model-id>
     MAX_LLM_CALLS_PER_EXPERIMENT=100
     MAX_GLOBAL_LLM_CALLS=500
     DEMO_MODE=false
     ```
   - *(To also enable TrueForge `:8790` live turns, add the same model provider inside TrueForge UI at `http://localhost:8790` → Settings → Model Providers.)*
6. **How to Verify Authentication:**
   - Open `http://localhost:5173/truefoundry` and click **Test Gateway Connection** (or run `npm.cmd run tfy:verify`). Confirm `status: "Configured"`, `multiFamilyReady: true`, and non-zero latency on both models.
7. **Expected API Cost & Usage Limits:**
   - **Cross-Model Pilot (2 seeds × 2 models × Scenarios A/B/C, 40 ticks):** `~110–145` uncached calls (`~70K` input + `~12K` output tokens). On free tiers: **`$0.00`** within RPM/RPD caps; on paid list rates: **`~$0.05 – $0.09 USD`** total. Hard-capped by `MAX_LLM_CALLS_PER_EXPERIMENT=100`.

---

## 3. Scientific Pilot Experiment Readiness (Phase 5)

- **Experimental Design (`POST /api/experiments/cross-model`):**
  - Compares **Scenario A (No Policy Baseline)**, **Scenario B (10% Price-Triggered Halt)**, and **Scenario C (72% Herding-Triggered Halt)** across **25 Scripted + 5 Strategic AI Traders** (`₹100` initial stock) with matched exogenous PRNG seeds.
- **Measured Metrics Verified in `crossModelRunner.js`:**
  - `maxDrawdownPct`, `marketRecoveryPct`, `priceVolatilityPct`, `behaviouralCorrelation` ($N_{\text{eff}}$), `policyEffectiveness` (paired 95% bootstrap CIs), `failedDecisions`, and `excludedProtectiveFallbackHolds`.
- **Provenance Separation & Epistemic Honesty:**
  - Every run tags `LIVE_AI`, `CACHED_LIVE_AI`, `SYNTHETIC`, or `HISTORICAL_DEMO`, excludes protective `HOLD` fallbacks from genuine model behavioural ratios, and classifies any small 2-seed pilot (`n = 2 < 5`) strictly as **`UNDERPOWERED`**.
  - **Current Status:** Ready to execute immediately upon user adding free-tier API credentials; **0** live external LLM calls have been run without credentials.
