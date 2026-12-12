# PolicyPrism System Architecture

## 1. High-Level Architecture

```mermaid
flowchart LR
  UI["React + Vite Enterprise UI\n(11 Interactive Pages)"]
  WS["Socket.IO Telemetry Hub"]
  API["Express REST API + Zod Middleware"]
  SIM["Virtual Market Engine\n(Limit-Order Book + Call Auction)"]
  AG["Agentic AI Layer\n(Compiler, Traders, Autonomous, Reporter)"]
  AN["Quantitative Robustness Engine\n(Fingerprints, Surrogates, Monoculture, Bootstrap Audit)"]
  TFY["TrueFoundry AI Gateway\n(OpenAI SDK + X-TFY-METADATA)"]
  DB["MongoDB (13 Mongoose Schemas)\n+ Labeled In-Memory Fallback"]

  UI <-->|"REST JSON"| API
  UI <-- "Live Ticks & Agent Steps" --> WS
  API --> SIM
  API --> AG
  API --> AN
  SIM --> WS
  AG --> SIM
  AG <-->|"Multi-Model JSON Inference"| TFY
  API <--> DB
  AN <--> DB
```

## 2. Quantitative Market Engine Invariants

1. **Integer-Paise Accounting:** Every trader's cash balance is maintained internally in integer paise (`1 ₹ = 100 paise`) alongside integer equity share counts. Every matched fill of quantity $q$ at execution price $p_{\text{paise}}$ transfers $q \times p_{\text{paise}}$ from buyer to seller, guaranteeing bit-exact conservation:
   $$\sum_{i=1}^{N} \text{Cash}_{i,t} = \sum_{i=1}^{N} \text{Cash}_{i,0}, \qquad \sum_{i=1}^{N} \text{Shares}_{i,t} = \sum_{i=1}^{N} \text{Shares}_{i,0}$$
2. **Order Reservation & Validation:** Open `BUY` orders reserve `remainingQty * limitPricePaise` against available cash; open `SELL` orders reserve `remainingQty` against available shares. Negative cash balances, unauthorized short positions, non-integer quantities, and invalid prices are rejected at submission and logged as `ORDER_REJECTED` events.
3. **Isolated Seeded Random Streams (`cyrb128` + `mulberry32`):**
   - `seed:<s >:exogenous_market`: Generates the fundamental value trajectory $F_t$ and macro shock schedule identically across Scenarios A, B, C, and D.
   - `seed:<s>:population_init`: Generates identical starting portfolios and trader archetypes across paired runs.
   - `seed:<s>:trader:<id>:tick:<t>`: Isolates per-trader stochasticity so swapping one AI agent model never perturbs another trader's random stream.
4. **Trading Halt & Single-Price Call Auction Reopening:**
   - Upon trigger, `haltActive = true` for `haltDurationTicks`. Zero trades execute on halted ticks while the simulation clock and exogenous fundamental value continue advancing.
   - Resting orders are cancelled (`cancelOutstandingOrders: true`).
   - On the final halt tick, reopening limit orders are collected and cleared at uniform price $p^*$ maximizing $\min(D(p), S(p))$, breaking ties by minimum $|D(p) - S(p)|$ and proximity to pre-halt reference price. Cooldown ticks prevent accidental immediate re-triggering.

## 3. Statistical & Monoculture Methodology

- **Effective Independent Traders ($N_{\text{eff}}$):**
  $$N_{\text{eff}} = \frac{N}{1 + (N - 1)\bar{\rho}}$$
  where $\bar{\rho}$ is the mean pairwise Pearson correlation of signed order-direction vectors $d_{i,t} \in \{-1, 0, +1\}$. Zero-variance histories and non-positive denominators are explicitly guarded.
- **Paired Bootstrap Confidence Intervals:** For matched seeds $s = 1 \dots n$, paired differences $\Delta_s = M_{\text{policy}}(s) - M_{\text{baseline}}(s)$ are resampled $B = 1000$ times using a seeded bootstrap PRNG to form reproducible 95% intervals.
- **Verdict Classification Rules:**
  - `UNDERPOWERED`: $n < \text{minRequiredSeeds}$ (default $5$) or 95% CIs span wide positive and negative regions beyond $\pm 1.5\tau$.
  - `MODEL-DEPENDENT`: $n \ge 5$ and cross-configuration mean effects exhibit directional sign reversal or spread $> 1.85\tau$.
  - `ROBUST`: $n \ge 5$ and all tested models, prompt framings, and structural panic perturbations agree within practical tolerance.

## 4. Mongoose Data Model (13 Collections)

Defined in `server/src/models/index.js`:
`Policy`, `Experiment`, `SimulationRun`, `Trader`, `Order`, `ExecutedTrade`, `MarketEvent`, `AgentDecision`, `ModelFingerprint`, `StatisticalResult`, `ExperimentTrace`, `RobustnessReport`, and `GatewayLog`.
