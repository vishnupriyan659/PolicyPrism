# PolicyPrism — Three-Minute Hackathon Demo Script

**Team:** AURA | **Event:** Code Relay 5.0 — IIT Bhubaneswar  
**Tip:** Click **"3-Min Guided Demo"** in the top navigation bar at any time to display the interactive 11-step presenter bar inside the live application.

---

### 0:00 – 0:20 | Beat 1: Introduce AI-Driven Market Herding (`/` & `/dashboard`)
- **Action:** Start on the **Landing Page** (`/`), highlight the optical Policy Prism dispersion visual (*"Test the Policy. Challenge the Verdict."*), and click **Launch Dashboard**.
- **Talking Point:** *"Regulators test circuit breakers using market simulations—but what happens when real trading desks use correlated AI models? Even worse: what if a circuit breaker works under Model B, yet triggers a pre-halt panic selloff under Model A? PolicyPrism audits the reliability of the regulatory verdict itself."*

### 0:20 – 0:50 | Beats 2 & 3: Natural-Language Policy Compilation & Human Approval (`/policy-lab`)
- **Action:** Navigate to **Policy Lab**. Enter or click Template B:  
  `"Suspend trading for five intervals when the stock price falls by 10% from its opening value, cancel outstanding orders, and reopen via single-price call auction."`  
  Click **Compile Regulation to JSON**, then click **Approve Policy for Execution**.
- **Talking Point:** *"Regulators write rules in plain English. Our Policy Compiler Agent converts the rule into Zod-validated mechanical parameters and enforces a mandatory Human Approval gate before execution."*

### 0:50 – 1:25 | Beats 4 & 5: Run Virtual Market & Compare Scenarios A, B, C (`/simulator` & `/observatory`)
- **Action:** Click **Run in Market Simulator**. Watch the 50-tick limit-order book play out with the tick-15 economic shock, yellow trading halt suspension window (zero trades during halts!), and call-auction reopening. Switch to the **Scenario Comparison (A/B/C)** tab, then briefly open **AI Agent Observatory** (`/observatory`).
- **Talking Point:** *"Prices aren't random curves—they emerge from 30 virtual traders in an integer-paise conserved limit-order book. Across matched exogenous seeds, we compare unregulated Baseline (A), Price Halt (B), and Herding Halt (C), and inspect every agent's neutral mechanical decision trace."*

### 1:25 – 1:55 | Beat 6: Adjust the Monoculture Dial (`/monoculture`)
- **Action:** Open **Monoculture Lab**. Move the sliders from **100% Model A (Monoculture)** to **50/50** or **Diverse Multi-Model (34/33/33)** and click **Run Monoculture Sweep**. Point to the Pairwise Correlation Heatmap, $N_{\text{eff}}$, and the **Regulatory Verdict Phase Diagram**.
- **Talking Point:** *"Under 100% Sentinel-Alpha monoculture, pairwise order correlation surges and collapses 10 AI desks down to fewer effective independent traders ($N_{\text{eff}}$), causing pre-halt magnet selling where the circuit breaker actually HURTS. Diversifying the population flips the phase diagram to HELPS."*

### 1:55 – 2:15 | Beat 7: Behavioural Fingerprinting & Surrogates (`/fingerprinting`)
- **Action:** Open **Model Fingerprinting**. Point to the **7-Axis Behavioural Radar** and the **Surrogate Validation Card**.
- **Talking Point:** *"Why did Model A break the policy? Our 10-probe battery isolates pre-halt selling tendency when circuit-breaker rules are disclosed, and builds zero-API-cost empirical surrogates validated on held-out seeds."*

### 2:15 – 2:40 | Beats 8 & 9: Regulatory Verdict Audit & Autonomous Agent (`/verdict-audit` & `/autonomous`)
- **Action:** Open **Verdict Audit** to show the **Visual Verdict Matrix** and **`MODEL-DEPENDENT`** paired bootstrap verdict (also show switching to `n=2` seeds honestly yields **`UNDERPOWERED`**). Then open **Autonomous Agent** (`/autonomous`) and show the 3-round loop (`Observation → Hypothesis → Tool Selection → Experiment → Result → Next Decision`).
- **Talking Point:** *"Our Verdict Audit proves the 10% breaker is MODEL-DEPENDENT due to cross-model sign reversal. Our bounded 3-round Autonomous Agent automatically sweeps candidate thresholds on exploratory seeds [101, 118, 135] and confirms the optimal buffer on held-out confirmation seeds [201..269]."*

### 2:40 – 3:00 | Beats 10 & 11: Robustness Card Export & TrueFoundry Monitor (`/reports` & `/truefoundry`)
- **Action:** Open **Robustness Cards** (`/reports`), show the `[Ref: EXP-...]` cited Risk Reporter evidence, click **Print / PDF** or **CSV**, and finish on **TrueFoundry Monitor** (`/truefoundry`).
- **Talking Point:** *"Every finding compiles into an exportable Robustness Card where zero numbers can be hallucinated, powered end-to-end by our TrueFoundry AI Gateway observability adapter. PolicyPrism: One Policy. Multiple Perspectives."*
