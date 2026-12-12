---
name: circuit-breaker-microstructure
description: Microstructure analysis procedures for diagnosing pre-halt magnet selling, single-price call auction reopening gaps, cash/share conservation invariants, and AI monoculture effective independence (N_eff).
version: 1.0.0
tools:
  - generate_synthetic_scenario
  - execute_market_simulation
  - validate_policy_compliance
---

# Circuit-Breaker & Herding Microstructure Skill

## When to Load This Skill
Load on-demand when diagnosing `0%` halt activation, elevated pre-halt selling concentration ($\ge 16\%$), call-auction reopening slippage, or AI monoculture correlation collapse.

## Diagnostic & Adaptive Planning Rules

1. **Inactive Safeguard (`haltTriggerRate === 0`):** If observed `maxDrawdownPct` was smaller than `triggerThreshold * 100`, calibrate candidate thresholds to `[0.55, 0.75, 0.95] * (maxDrawdownPct / 100)` bounded within `[0.04, 0.25]`.
2. **Pre-Halt Magnet Selling (`preHaltSellingPressure >= 0.16`):** Liquidity-averse agents front-run impending trading suspensions when price drops within `45%–100%` of the trigger distance. Test wider threshold buffers or switch to a `herding_triggered_halt` / `model_diversity_requirement` rule.
3. **Effective Independent Traders ($N_{\text{eff}}$):**
   $$N_{\text{eff}} = \frac{N}{1 + (N - 1)\bar{\rho}}$$
   Guard zero-variance action vectors ($\text{Var}(d_i) = 0$) and non-positive denominators ($1 + (N-1)\bar{\rho} \le 10^{-6}$).
4. **Conservation Invariants:** Reject any simulation run where $\sum \text{cashPaise}_t \neq \sum \text{cashPaise}_0$, $\sum \text{shares}_t \neq \sum \text{shares}_0$, or trades executed during active halt ticks $> 0$.
