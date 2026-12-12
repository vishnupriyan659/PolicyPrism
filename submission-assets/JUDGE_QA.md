# Judge Q&A Preparation Guide

### Q1: "Are the stock market charts pre-scripted animations, or is there a real order book underneath?"
**Answer:** Every single price tick emerges from an actual continuous limit-order book and single-price call auction engine (`server/src/simulation/orderBook.js` and `marketEngine.js`). Cash is tracked in integer paise and shares in integers. At the end of every tick, the engine asserts exact cash and share conservation ($\sum \text{cash}_t \equiv \sum \text{cash}_0$, $\sum \text{shares}_t \equiv \sum \text{shares}_0$), rejects unfunded orders or naked shorting, and verifies zero trades execute during active halts.

---

### Q2: "How do you prevent the AI trading agents from gaming the experiment because they know your research hypothesis?"
**Answer:** Our Trading Agent system prompt (`tradingAgent.js` + `describePolicyMechanically` in `policySchema.js`) provides strictly neutral mechanical exchange rules (e.g., *"If traded market price declines by 10% from session opening price, continuous execution suspends for 5 ticks..."*). It never mentions herding, the magnet effect, or our regulatory hypothesis, and AI agents can only emit Zod-validated `{ action, quantity, limitPrice, decisionSummary }` orders—they cannot touch prices or balances directly.

---

### Q3: "How do you make Scenario A (Baseline) and Scenario B (Circuit Breaker) a fair comparison in a stochastic market?"
**Answer:** We separate randomness into orthogonal seeded PRNG streams (`prng.js` using `cyrb128` + `mulberry32`): `exogenous_market`, `population_init`, and `trader:<id>:tick:<t>`. Across Scenarios A, B, and C for seed $s$, starting portfolios and the exogenous fundamental value trajectory $F_t$ are bit-for-bit identical, allowing valid **paired bootstrap confidence intervals** on seed-level differences.

---

### Q4: "Is your Autonomous Experimentation Agent just running a hardcoded 3-step script?"
**Answer:** No. Before Round 1, it executes a real baseline diagnostic simulation and inspects quantitative signals (halt trigger rate, pre-halt selling concentration, price dislocation $\Delta$, and retail P&L $\Delta$). Depending on what actually went wrong—for example, `0%` halt activation vs. pre-halt magnet selling vs. retail P&L degradation—it dynamically selects among 6 validated tools (`runPolicyExperiment`, `compareModels`, `inspectMarketEvents`, `calculateRiskMetrics`, `inspectModelFingerprint`, `generateRobustnessReport`), and strictly separates exploratory seeds (`[101, 118, 135]`) from held-out confirmation seeds (`[201..269]`).

---

### Q5: "Why is TrueFoundry AI Gateway essential here instead of calling one LLM API directly?"
**Answer:** PolicyPrism's core scientific premise is **multi-model regulatory auditing**—testing the same policy across Model A, Model B, and Model C. TrueFoundry AI Gateway gives us a single OpenAI-compatible interface (`X-TFY-METADATA` tagging) to route across heterogeneous model providers (OpenAI, Anthropic, Gemini, Llama) without rewriting agent code, while centralizing latency tracking, token/cost observability, and budget governance.

---

### Q6: "Does a Behavioral Surrogate replace live LLM testing?"
**Answer:** No—and we explicitly test and report where surrogates disagree! On `/fingerprinting`, we validate surrogates on held-out seeds (`[307, 324, 341]`) and display both agreements and divergences alongside explicit limitations (e.g., 5-regime conditional tables omit multi-tick path memory and cannot extrapolate to unseen foundation models). Surrogates are fast exploratory screeners, while final Robustness Cards rely on confirmation audits.
