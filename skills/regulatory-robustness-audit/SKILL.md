---
name: regulatory-robustness-audit
description: Standard operating methodology for multi-model financial regulatory stress testing, paired bootstrap confidence intervals, cross-model disagreement detection, and ROBUST / MODEL-DEPENDENT / UNDERPOWERED classification.
version: 1.0.0
tools:
  - evaluate_statistical_robustness
  - query_experiment_memory
  - request_report_publication
---

# Regulatory Robustness Audit Skill

## When to Load This Skill
Load on-demand only during **Experiment Planning**, **Statistical Evaluation**, and **Report Synthesis** phases. Unload during tick-level market order matching to keep active token context compact.

## Statistical Certification Protocol

1. **Matched-Seed Pairing:** Always compute seed-level paired policy effects $\Delta_s = M_{\text{policy}}(s) - M_{\text{baseline}}(s)$ where exogenous shock trajectories $F_t(s)$ and initial trader portfolios are identical across Baseline and Policy scenarios.
2. **Minimum Power Gate:** Never certify a policy as `ROBUST` or `MODEL-DEPENDENT` when sample size $n < \text{minRequiredSeeds}$ (default $n < 5$). Classify small-sample pilots strictly as `UNDERPOWERED` and compute recommended total seeds:
   $$n_{\text{rec}} = \max\left(5, \left\lceil \left(\frac{1.96 \cdot \hat{\sigma}_{\Delta}}{\tau}\right)^2 \right\rceil\right)$$
3. **Cross-Model Disagreement & Sign Reversal:** Flag `MODEL-DEPENDENT` when $n \ge 5$ and either:
   - Cross-configuration mean effect spread exceeds $1.85\tau$, or
   - One model family improves price dislocation ($\bar{\Delta}_m \le -0.6\tau$) while another worsens dislocation ($\bar{\Delta}_{m'} \ge +0.6\tau$).
4. **Fallback Exclusion Rule:** Protective `HOLD` decisions emitted during API timeout/error recovery (`source: live_failure_safe_hold`) must be tallied separately and excluded from genuine model behavioural ratios (`buyShare`, `sellShare`, `holdShare`).
5. **Mandatory Publication Checkpoint:** Never publish or commit a Robustness Card externally without triggering the `request_report_publication` Tool Approval checkpoint and receiving explicit human sign-off.
