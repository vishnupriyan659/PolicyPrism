# Proposed Solution — PolicyPrism

## How PolicyPrism Solves the Problem

**PolicyPrism** turns regulatory evaluation from a single-curve simulation into a **multi-perspective statistical audit**:

1. **Natural-Language Policy Lab with Mandatory Human Approval:** Regulators express proposed safeguards in plain English (e.g., *"Suspend trading for five intervals when the stock price falls by 10% from its opening value"*). The **Policy Compiler Agent** compiles the statement into Zod-validated mechanical parameters (`price_triggered_halt`, `herding_triggered_halt`, `model_diversity_requirement`, or `baseline`) and enforces a human-in-the-loop approval gate before execution.
2. **Conserved Limit-Order & Call-Auction Market Engine:** Runs a genuine JavaScript continuous double auction (`₹100` virtual equity, `30` virtual traders across `momentum`, `value`, `noise`, and `panic_sensitive` cohorts + strategic AI desks) enforcing integer-paise cash conservation, share reservation, zero trades during active halts, resting order cancellation, and uniform single-price call-auction reopenings.
3. **Matched Exogenous Random Streams:** Isolates exogenous fundamental shocks from per-trader randomness so Baseline (Scenario A), Price Halt (Scenario B), and Herding Halt (Scenario C) experience the **exact same macro shock tick-for-tick** across paired seeds.
4. **Multi-Model & Monoculture Stress Testing via TrueFoundry:** Evaluates policies across multiple AI models routed through **TrueFoundry AI Gateway** (with transparent, explicitly labeled Synthetic Behavioural Profiles available offline for zero-cost reproducibility).
5. **Statistical Verdict Certification:** Uses 1,000-iteration seeded paired bootstrap confidence intervals to classify conclusions strictly as **`ROBUST`**, **`MODEL-DEPENDENT`**, or **`UNDERPOWERED`**, compiled into an exportable **Robustness Card** (Printable PDF/HTML, CSV, JSON).

---

## End-to-End User Workflow (PPT Slide Diagram)

1. **Draft & Compile (`/policy-lab`):** Enter natural-language safeguard $\rightarrow$ Zod JSON compilation $\rightarrow$ Human Regulatory Approval.
2. **Simulate & Compare (`/simulator` & `/observatory`):** Execute 50-tick limit-order market $\rightarrow$ Compare Scenarios A, B, C $\rightarrow$ Audit individual trader decision traces.
3. **Stress-Test Diversity & Behaviour (`/monoculture` & `/fingerprinting`):** Sweep AI model mixtures (`100% Model A` $\rightarrow$ `Diverse Tri-Model`) and inspect 10-probe Behavioural Radar & Surrogates.
4. **Audit & Investigate (`/verdict-audit` & `/autonomous`):** Run cross-model paired bootstrap Verdict Audit + 3-round data-driven Autonomous Experimentation Agent.
5. **Certify & Export (`/reports` & `/truefoundry`):** Export cited Robustness Card and inspect TrueFoundry Gateway telemetry.
