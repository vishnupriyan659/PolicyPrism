# Problem Statement

## 1. What Problem We Solve

Financial markets increasingly rely on automated and AI-assisted decision systems, while financial regulators rely on market simulations to evaluate protective safeguards (such as circuit breakers, trading halts, and order-flow restrictions). Today's regulatory sandboxes suffer from three compounding blind spots:

### Blind Spot A — AI-Driven Market Herding (Model Monoculture)
When multiple trading desks adopt the same underlying foundation models, risk prompts, or execution signals, their order directions become heavily correlated during economic shocks. Ten nominally separate trading desks can collapse to fewer than two effective independent market participants ($N_{\text{eff}}$), amplifying volatility and liquidity dry-ups.

### Blind Spot B — Unintended Regulatory Consequences (The Pre-Halt Magnet Effect)
Safeguards intended to pause panic can inadvertently *accelerate* selling. When risk-averse AI agents know trading will suspend at a `-10%` drop—locking their capital in an illiquid halt—they rush to liquidate shares at `-7%` to `-9.5%` to front-run the suspension.

### Blind Spot C — Model-Dependent Regulatory Verdicts
A simulation study conducted with one AI agent model (or fixed scripted assumptions) may conclude that a circuit breaker reduces post-shock price dislocation, whereas testing the **identical policy under a different AI model** produces the opposite conclusion. Regulators currently lack an auditing framework to measure cross-model verdict fragility.

---

## 2. Who Faces This Problem

- **Financial Market Regulators & Policy Sandboxes** designing circuit breakers, algorithmic trading guardrails, and AI governance mandates.
- **Exchange Risk & Market Microstructure Teams** stress-testing call-auction reopening rules and order-cancellation mechanics.
- **Quantitative Systemic-Risk Researchers** studying correlated foundation-model behaviour in multi-agent economic environments.

---

## 3. Limitations of Existing Solutions

| Existing Approach | Key Limitation |
| :--- | :--- |
| **Classical Agent-Based Market Simulators** | Rely on static hand-coded trader equations; cannot evaluate heterogeneous LLM trading behaviours or natural-language rule disclosure effects. |
| **Single-Model LLM Trading Demos** | Test a single LLM without matched exogenous random streams, paired bootstrap intervals, or cross-model disagreement checks. |
| **Static Historical Backtests** | Replay fixed historical order tapes that cannot adapt endogenously when a new regulatory rule changes trader incentives before a halt triggers. |
