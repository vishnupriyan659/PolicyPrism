# Five Core Differentiating Innovations

## 1. Regulatory Verdict Audit (`/verdict-audit`)
- **What It Does:** Audits policy effectiveness across six distinct experimental conditions: (1) 100% Scripted Traders, (2) Model A, (3) Model B, (4) Model C, (5) Prompt-Framing Perturbation (Neutral Mechanical vs. Cautious Institutional), and (6) Structural Perturbation (`42%` vs. `20%` panic-sensitive trader share).
- **Technical Depth:** Computes paired seed differences $\Delta_s = M_{\text{policy}}(s) - M_{\text{baseline}}(s)$, 95% paired bootstrap confidence intervals (`B = 1000`), between-model vs. within-seed variance decomposition, and Fragility Ratios (returning `Undefined` when denominators are near zero rather than dividing by noise).

## 2. Model Monoculture Dial (`/monoculture`)
- **What It Does:** Interactive 3-model slider system maintaining a strict `100%` population sum across simulated AI trading desks.
- **Technical Depth:** Measures signed order-direction vectors $d_{i,t} \in \{-1, 0, +1\}$ from actual simulation ticks, computes the $N \times N$ pairwise Pearson correlation matrix (explicitly guarding zero-variance histories), calculates Effective Independent Traders:
  $$N_{\text{eff}} = \frac{N}{1 + (N - 1)\bar{\rho}}$$
  and constructs an empirical **Regulatory Verdict Phase Diagram** (`Mixture Diversity × Shock Intensity`).

## 3. Behavioural Fingerprinting & Empirical Surrogates (`/fingerprinting`)
- **What It Does:** Evaluates AI models across a standardized **10-snapshot market probe battery** (including matched near-threshold probes `PRB-03` *without* halt disclosure vs. `PRB-04` *with* 10% halt disclosure) to isolate pre-halt magnet selling and regulatory disclosure sensitivity.
- **Technical Depth:** Compiles measured 5-regime empirical conditional action distributions into zero-API-cost **Behavioural Surrogates**, and validates surrogate verdicts against reference rollouts on held-out seeds (`[307, 324, 341]`).

## 4. Data-Driven Bounded Autonomous Experimentation Agent (`/autonomous`)
- **What It Does:** Executes an explicit 6-stage scientific loop (`Observation → Hypothesis → Tool Selection → Experiment Execution → Result Analysis → Next Decision`).
- **Technical Depth:** Starts with a ground-truth baseline diagnostic run, selects dynamically among 6 Zod-validated tools (`runPolicyExperiment`, `compareModels`, `inspectMarketEvents`, `calculateRiskMetrics`, `inspectModelFingerprint`, `generateRobustnessReport`) based on measured anomalies (such as `0%` halt activation, pre-halt selling surges, or drawdown-vs-retail-loss trade-offs), enforces a strict 3-round ceiling + user Stop button, and separates **exploratory seeds** (`[101, 118, 135]`) from **held-out confirmation seeds** (`[201..269]`).

## 5. Evidence-Grounded Robustness Card (`/reports`)
- **What It Does:** Generates regulator-ready assessment dossiers classifying verdicts as **`ROBUST`**, **`MODEL-DEPENDENT`**, or **`UNDERPOWERED`** (honestly classifying low-sample runs $n < 5$ as `UNDERPOWERED`).
- **Technical Depth:** Powered by a grounded Risk Reporter Agent where every numerical claim cites an explicit `[Ref: EXP-... | metric=...]` record, with working **Printable HTML/PDF**, **CSV**, and **JSON** exports.
