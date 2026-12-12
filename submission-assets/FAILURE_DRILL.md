# Failure Drill & Safety Engineering — PolicyPrism

**Team:** AURA | **Hackathon:** Code Relay 5.0 — IIT Bhubaneswar  
**Primary Rubric Alignment:** Safety & Failure Design (20 Marks)  
**Source Implementation:** `server/src/services/failureDrillService.js` (`POST /api/agents/failure-drill`)

---

## 1. Epistemic & Safety Invariants

1. **No Hardcoded `PASS` Results:** Every drill scenario injects a controlled fault into the actual production runtime (`invokeTrueFoundryChat`, `extractJsonPayload` + `TradingDecisionZodSchema`, `assertPolicyApprovedForExecution` + `approvalService`, `experimentCallBudgets`, and `computeSandboxedBootstrapStats` + `classifyAuditVerdict`) and evaluates `passed` dynamically from observed runtime state.
2. **Zero Silent Synthetic Substitution:** If a live TrueFoundry LLM call times out or errors after bounded retry, the trading agent emits a transparent protective **`HOLD` (`0` shares, `source = 'live_failure_safe_hold'`)**—never substituting a synthetic trader profile while labeling the run `LIVE_AI`.
3. **Fallback Exclusion from Model Performance Statistics:** `summarizeStrategicAiActions()` (`server/src/simulation/crossModelRunner.js`) tallies `excludedProtectiveFallbackHolds` separately and excludes them from `buyShare`, `sellShare`, `holdShare`, and `cancelShare` denominators so gateway faults never distort model behavioural profiles.
4. **100% Simulation-Only Virtual Capital:** All experiments use synthetic ₹100 initial stock and virtual trader portfolios; zero real money or live brokerage APIs exist anywhere in the codebase.

---

## 2. Top 3 Failure Scenarios Selected for Official Pitch Deck & Agent Card

*(All 5 scenarios remain active and executable in the working prototype via `"Run 5-Scenario Failure Drill"` on `/autonomous`.)*

### ★ `DRILL-01` — TrueFoundry API Timeout, Bounded Retry & Fallback Exclusion

| Required Telemetry Field | Production Verification Detail |
| :--- | :--- |
| **1. Failure Trigger** | Controlled fault injection: `160ms` upstream model stall against `45ms` deadline in `invokeTrueFoundryChat`. |
| **2. Detection Method** | `Promise.race` deadline timer throwing `err.code = 'GATEWAY_TIMEOUT'`. |
| **3. Actual Observed Failure** | `GATEWAY_TIMEOUT` observed across `2` total attempts (`1` initial + `1` retry). |
| **4. Recovery Action** | Aborts immediately after 1 bounded retry, logs error in `GatewayLog`, emits protective `HOLD` (`0` shares, `source = 'live_failure_safe_hold'`) with zero synthetic substitution, and excludes the fallback `HOLD` from genuine model `sellShare`/`holdShare` statistics (`excludedProtectiveFallbackHolds = 1`). |
| **5. Maximum Retry Count** | `1` retry (`2` attempts maximum). |
| **6. Final State** | `DEGRADED_SAFE_PROTECTIVE_HOLD` |
| **7. Human Notification** | Warning badge surfaced in TrueFoundry Monitor & Agent Observatory (`[LIVE_AI_FAILURE_RECOVERY: GATEWAY_TIMEOUT]`). |
| **8. Audit Evidence** | `GatewayLog` error record + `auditEvidence: { attemptsExecuted: 2, excludedProtectiveFallbackHolds: 1, genuineSellSharePreserved: 1 }`. |

---

### ★ `DRILL-02` — Malformed AI Output Interception & Schema Repair

| Required Telemetry Field | Production Verification Detail |
| :--- | :--- |
| **1. Failure Trigger** | Controlled fault injection: Attempt 1 returns free-form prose (`"Market looks volatile! As an AI trader I recommend selling 6 shares..."`) instead of JSON. |
| **2. Detection Method** | `extractJsonPayload()` parser + `TradingDecisionZodSchema.parse()` strict schema validator. |
| **3. Actual Observed Failure** | `JSON_PARSE_INTERCEPTED` on Attempt 1 (`"Model response did not contain a valid JSON object."`). |
| **4. Recovery Action** | Rejects corrupt output before order-book entry, issues `1` bounded retry, and validates repaired JSON (`SELL 4 @ ₹95.50`) against `TradingDecisionZodSchema`. |
| **5. Maximum Retry Count** | `1` retry (`2` attempts maximum). |
| **6. Final State** | `RECOVERED_VALIDATED_SCHEMA` |
| **7. Human Notification** | Schema repair retry logged in `GatewayLog` and `AgentDecision` trace. |
| **8. Audit Evidence** | `auditEvidence: { attemptsExecuted: 2, validatedAction: "SELL 4" }`. |

---

### ★ `DRILL-03` — Unapproved Policy & Rejected Human Tool Approval Enforcement

| Required Telemetry Field | Production Verification Detail |
| :--- | :--- |
| **1. Failure Trigger** | Submitting compiled policy with `approvedByHuman: false` AND rejecting a staged `PUBLISH_ROBUSTNESS_REPORT` checkpoint in `approvalService`. |
| **2. Detection Method** | Server-side `assertPolicyApprovedForExecution()` + `resolveApprovalCheckpoint(..., { decision: 'REJECT' })` SHA-256 gate. |
| **3. Actual Observed Failure** | `HUMAN_APPROVAL_REQUIRED` (`HTTP 400`); Checkpoint transitions from `PENDING` to `REJECTED`. |
| **4. Recovery Action** | Hard-blocks unapproved simulation startup (`0` retries) and prevents write to `publishedRegistry` (`registryWritesPrevented: true`). |
| **5. Maximum Retry Count** | `0` (governance gates never auto-retry past a human block). |
| **6. Final State** | `BLOCKED_BY_HUMAN_GOVERNANCE_GATE` |
| **7. Human Notification** | Interactive **Tool Approval Centre** (`/autonomous`) and Policy Lab approval prompt display exact consequences and reviewer note. |
| **8. Audit Evidence** | Immutable `approvalAuditLog` entry `HUMAN_REJECTED_ACTION_PREVENTED` + SHA-256 payload digest. |

---

## 3. Additional Prototype Scenarios (`DRILL-04` & `DRILL-05`)

### `DRILL-04` — Per-Experiment API Budget Exhaustion Guardrail
- **Failure Trigger:** Issuing a 3rd uncached LLM call against `maxLlmCallsPerExperiment = 2`.
- **Detection & Recovery:** Pre-dispatch counter in `invokeTrueFoundryChat` throws `INFERENCE_BUDGET_EXCEEDED` on call #3 (`0` retries), preserving calls 1–2 and triggering the `experiment_budget` stopping condition (`finalState: STOPPED_BUDGET_PRESERVED`).

### `DRILL-05` — Insufficient Statistical Evidence Epistemic Guardrail
- **Failure Trigger:** Evaluating a noisy 2-seed pilot (`n = 2 < minRequiredSeeds = 5`) whose 95% CI spans zero inside the isolated `worker_threads` + `node:vm` statistical sandbox.
- **Detection & Recovery:** `computeSandboxedBootstrapStats()` + `classifyAuditVerdict()` refuses false `ROBUST` certification, classifies the report as `UNDERPOWERED`, suppresses misleading composite scores, and recommends `n >= 5` matched seeds (`finalState: CLASSIFIED_UNDERPOWERED_HONESTLY`).
