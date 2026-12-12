# Autonomous Agent Workflow & Sub-Agent Architecture — PolicyPrism

**Team:** AURA | **Hackathon:** Code Relay 5.0 — IIT Bhubaneswar  
**Primary Rubric Alignment:** Agent Design Depth (30 Marks) + Problem & Agent Fit (20 Marks)

---

## 1. End-to-End 13-Step Multi-Agent Execution Pipeline

```mermaid
flowchart TD
    S1["1. Receive Evaluation Objective & Bind TrueForge AgentSpec"] --> S2["2. Load Namespace-Scoped Cross-Session Memory & On-Demand SKILL.md"]
    S2 --> S3["3. Experiment Planning Sub-Agent: Build Adaptive Parameter Grid"]
    S3 --> S4["4. Select Policies, AI Model Cohorts & Matched Synthetic Shocks"]
    S4 --> S5["5. Simulation Sub-Agent: Execute 30-Trader Order Book & Offload Raw Tables"]
    S5 --> S6["6. Policy Compliance Sub-Agent: Verify Cash/Share Conservation & Zero Halt Trades"]
    S6 --> S7["7. Detect Failures, Pre-Halt Magnet Selling & Exclude Protective HOLD Fallbacks"]
    S7 --> S8{"8. Bounded Recovery & Adaptive Replanning (Rounds 1..3)"}
    S8 -- "Explore Cross-Model / Refined Grid" --> S3
    S8 -- "Ready for Out-of-Sample Confirmation" --> S9["9. Statistical Evaluation Sub-Agent: Isolated Worker+VM 1,000-Resample Bootstrap"]
    S9 --> S10{"10. Check 6 Stopping Guardrails & Evidence Sufficiency"}
    S10 --> S11["11. Reporting Sub-Agent: Compile 12-Field <2-Min Robustness Card"]
    S11 --> S12["12. PAUSE: Compulsory Human Tool Approval Checkpoint (SHA-256 Locked)"]
    S12 --> S13["13. Persist Scoped Discoveries to Cross-Session Memory"]
```

---

## 2. Five Specialised Sub-Agents (`server/src/agents/subAgents.js`)

| Sub-Agent | Responsibility | Validated Input | Validated Output | Scoped MCP Tools & `SKILL.md` | Handoff Target | Failure Behaviour |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Experiment Planning Agent** (`experiment-planning-agent`) | Reads diagnostic dislocation/pre-halt metrics & scoped memory; selects non-redundant tools and adapts parameter grids locally around prior discoveries. | `{ objective, initialPolicy, scopedMemory, diagnosticMetrics, round, maxRounds }` | `{ selectedTool, parameter, candidateValues, seedsPerCandidate, memoryAdapted, structuredRationale }` | `query_experiment_memory`, `generate_synthetic_scenario` + `regulatory-robustness-audit` | `simulation-agent` | Clamps out-of-range LLM parameters to Zod bounds `[0.04, 0.25]`; falls back transparently to data-driven planner with `DETERMINISTIC_FALLBACK_PLANNER` provenance tag. |
| **2. Simulation Agent** (`simulation-agent`) | Runs conserved integer-paise limit-order & single-price call-auction market evaluations across 25 scripted + 5 AI traders and offloads >1.8 KB raw tables. | `{ experimentId, candidatePolicy, seeds, shockIntensity, isLive }` | `{ comparison, offloadStats, compactedContextSummary }` | `execute_market_simulation` + `circuit-breaker-microstructure` | `policy-compliance-agent` | Emits transparent `HOLD` (`0` shares, `source=live_failure_safe_hold`) on live LLM timeout after 1 bounded retry; zero silent synthetic substitution. |
| **3. Policy Compliance Agent** (`policy-compliance-agent`) | Audits cash/share conservation, zero trades during active halts, resting order cancellations, rejected orders, call-auction gaps, and fallback exclusions. | `{ bundles, policy }` | `{ conservationVerified, zeroTradesDuringHaltVerified, orderComplianceRate, preHaltWarnings, excludedProtectiveFallbackHolds, anomaliesDetected }` | `validate_policy_compliance` + `circuit-breaker-microstructure` | `statistical-evaluation-agent` | Flags any conservation breach or halt trade leak as `CRITICAL_COMPLIANCE_FAILURE` and blocks `ROBUST` certification. |
| **4. Statistical Evaluation Agent** (`statistical-evaluation-agent`) | Executes 1,000-resample seeded paired bootstrap 95% CIs and $N_{\text{eff}}$ inside an isolated `worker_threads` (48 MB cap) + null-prototype `node:vm` sandbox. | `{ bundles, minRequiredSeeds, seedInt }` | `{ sampleSize, meanDifference, ciLow, ciHigh, nEff, evidenceSufficient, sandboxMeta }` | `evaluate_statistical_robustness` + `regulatory-robustness-audit` | `reporting-agent` | Kills runaway code >1500ms (`SANDBOX_TIMEOUT`); marks $n < 5$ or zero-crossing CIs honestly as `UNDERPOWERED`. |
| **5. Reporting Agent** (`reporting-agent`) | Compiles the 12-field <2-minute Robustness Card and creates a paused human Tool Approval checkpoint before shared registry publication. | `{ experimentId, policy, auditResult, complianceSummary, sandboxStats }` | `{ report, approvalCheckpoint }` | `request_report_publication` + `regulatory-robustness-audit` | `human-tool-approval-gate` | Never auto-publishes; pauses in `PENDING` state and uses deterministic evidence citations if live narrative verification fails. |

---

## 3. Six Enforced Stopping Conditions

1. **`experiment_budget`:** Stops before dispatching network calls once per-experiment LLM call usage reaches `maxExperimentLlmBudget` / `MAX_LLM_CALLS_PER_EXPERIMENT`.
2. **`max_iterations`:** Hard ceiling of `maxRounds` (1 to 3 autonomous rounds; `iterationLimit: 16` in TrueForge `AgentSpec`).
3. **`sufficient_evidence`:** Concludes immediately once out-of-sample confirmation seeds (`[201, 218, 235, 252, 269]`, $n=5$) complete and the Robustness Card + paused Tool Approval checkpoint are staged.
4. **`repeated_failures`:** Aborts safely (`status = 'repeated_failures_aborted'`) when step/planner faults reach `maxAllowedFailures` (default `2`), preserving all partial telemetry.
5. **`time_limit`:** Enforces wall-clock session deadline `maxDurationMs` (default `90,000 ms`), exiting cleanly with `status = 'time_limit_reached'`.
6. **`user_cancellation`:** Immediate cooperative cancellation via UI **Stop Agent** button (`POST /api/agents/stop` $\rightarrow$ `status = 'stopped_by_user'`).

---

## 4. Visible Cross-Session Memory Adaptation (Run 1 $\rightarrow$ Run 2 Proof)

Verified via `POST /api/memory/demo-adaptation` and the `"Verify Run 1→2 Memory"` button on `/autonomous`:

- **Before (Run 1 — Cold Namespace `ISOLATED_CLEAN_SLATE`):**
  - `ExperimentPlanningSubAgent` observes pre-halt magnet selling under default `triggerThreshold = 0.10` and sweeps the coarse exploratory grid: **`[0.07, 0.1, 0.13]`**.
  - Discovers best post-shock stabilization at `triggerThreshold = 0.13` and writes a scoped memory record under `PRISM-EQ::price_triggered_halt::shock_severe`.
- **After (Run 2 — Warm Namespace `PRISM-EQ::price_triggered_halt::shock_severe`):**
  - Loads Run 1's discovery (`priorBestValue = 0.13`, `previouslyTestedValues = [0.07, 0.1, 0.13]`).
  - Automatically shifts from the coarse sweep to a fine local refinement grid: **`[0.118, 0.13, 0.145]`** (`memoryAdapted: true`, `planVisiblyChanged: true`).
- **Contamination Guard (Control Check on `ISOLATED-CONTROL-EQ::herding_triggered_halt::shock_extreme`):**
  - Returns `matchedRecordsCount = 0` (`excludedUnrelatedCount >= 2`), proving discoveries from price-triggered circuit breakers never contaminate herding-halt or different shock-band experiments.
