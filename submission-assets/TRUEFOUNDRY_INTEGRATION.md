# TrueFoundry AI Gateway Integration

## 1. Role in PolicyPrism (`Agentic AI × TrueFoundry`)

TrueFoundry AI Gateway serves as the **single centralized inference, routing, and observability backbone** for all four agentic workflows in PolicyPrism (`server/src/gateway/truefoundryGateway.js`):

1. **Policy Compiler Agent (`policy_compiler`):** Compiles plain-English regulatory proposals into Zod-validated JSON rules (`PolicyZodSchema`).
2. **Autonomous AI Trading Agents (`trader:AI-01..AI-05`):** Evaluates neutral mechanical market snapshots across heterogeneous models (`MODEL_A`, `MODEL_B`, `MODEL_C`) to test cross-model herding and circuit-breaker reactions.
3. **Autonomous Experimentation Agent (`autonomous_researcher`):** Inspects diagnostic simulation anomalies and selects validated follow-up simulation tools across up to 3 bounded rounds.
4. **Risk Reporter Agent (`risk_reporter`):** Synthesizes cited regulatory narratives grounded strictly in computed experiment metrics.

---

## 2. Technical Adapter Features (`truefoundryGateway.js`)

- **OpenAI-Compatible Node.js SDK:** Configured exclusively with `baseURL: process.env.TRUEFOUNDRY_BASE_URL` and `apiKey: process.env.TRUEFOUNDRY_API_KEY`.
- **Observability Metadata Tagging:** Injects `X-TFY-METADATA` headers tagging `application: "policyprism"`, `team: "AURA"`, `experimentId`, and `agentRole` on every request.
- **Cross-Provider Compatibility:** Automatically retries without `response_format: { type: "json_object" }` if a non-OpenAI upstream model (e.g., Anthropic Claude, Llama, Mistral) returns HTTP 400 on `response_format`, extracting structured JSON cleanly before Zod validation.
- **Cost & Reliability Controls:**
  - Concurrency semaphore (`MAX_CONCURRENCY = 3`)
  - Configurable request timeouts (`15,000 ms`, logged as `GATEWAY_TIMEOUT`) and bounded retries
  - Per-experiment call cap (`MAX_LLM_CALLS_PER_EXPERIMENT`) and global process cap (`MAX_GLOBAL_LLM_CALLS`)
  - SHA-256 deterministic prompt+model response cache (`cacheHit` tracking)
- **Strict Honesty Policy:** Never exposes API keys to the frontend and never silently substitutes another AI provider. When `.env` lacks credentials, `/truefoundry` clearly displays **`Not Configured`** with `0` live requests while running transparent, labeled Local Demo substitutes.

---

## 3. Beginner-Friendly Setup Guide for TrueFoundry Credentials

1. Sign in to your TrueFoundry workspace (or hackathon-provided TrueFoundry portal) and open **AI Gateway / Playground**.
2. Copy your **Gateway Base URL** (for TrueFoundry SaaS: `https://gateway.truefoundry.ai`, or the workspace URL shown under *Code Snippets* in Playground).
3. Generate a **Personal Access Token (PAT)** or **Virtual Account Token (VAT)** under *Settings → Access Tokens*.
4. Copy at least **two** model identifiers from the TrueFoundry Model Catalog in `provider_account/model_name` format (for example `openai-main/gpt-4o-mini` and `anthropic-main/claude-3-5-haiku`).
5. Populate `.env` in the project root (`c:\Users\vishn\OneDrive\Desktop\CODE RELAY\.env`) without committing it to Git:
   ```env
   TRUEFOUNDRY_BASE_URL=https://gateway.truefoundry.ai
   TRUEFOUNDRY_API_KEY=your_truefoundry_pat_here
   TRUEFOUNDRY_MODEL_A=provider-account/model-one
   TRUEFOUNDRY_MODEL_B=provider-account/model-two
   TRUEFOUNDRY_MODEL_C=provider-account/model-three
   DEMO_MODE=false
   ```
6. Open `/truefoundry` in PolicyPrism and click **Test Gateway Connection** to verify live multi-model latency and token telemetry, then run `npm.cmd run experiment:cross-model` or click **Run Cross-Model (25+5 AI)** on `/verdict-audit`.
