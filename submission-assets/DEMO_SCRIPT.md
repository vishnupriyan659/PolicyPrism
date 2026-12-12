# 180-Second Hackathon Demonstration Script — PolicyPrism (Team AURA)

**Strict Duration:** **180 Seconds (3 Minutes Maximum)**  
**Mandatory Checkpoints Covered:** Real Problem • Autonomous Planning • Genuine TrueForge/MCP Execution • Tool Usage • Failure & Recovery • Live Human Tool Approval • Final <2-Minute Actionable Report

---

## 0:00 – 0:25 | 1. The Real Regulatory Problem (Landing & Policy Lab)
- **On Screen:** Open `http://localhost:5173` $\rightarrow$ click **Launch Dashboard** $\rightarrow$ open **Policy Lab (`/policy-lab`)**.
- **Narration (25s):**
  > "Financial regulators rely on market simulations to test circuit breakers before deployment. When AI trading funds share correlated LLMs, a 10% circuit breaker can backfire—triggering *pre-halt magnet selling* under one AI model while stabilizing under another. PolicyPrism audits whether a regulatory verdict itself can be trusted. Here we enter a natural-language 10% price-triggered halt, compile it to Zod-validated JSON, and pass our first human governance gate."

---

## 0:25 – 1:05 | 2. Autonomous Planning, TrueForge Sub-Agents & Scoped Memory (`/autonomous`)
- **On Screen:** Navigate to **Autonomous Agent (`/autonomous`)**. Point to the **5 Specialised TrueForge Sub-Agents** bar (`@truefoundry/trueforge-sdk@0.189.0` + `/mcp` 6-tool server). Click **"Verify Run 1→2 Memory"**, then click **"Launch Autonomous Investigation"** (3 Rounds).
- **Narration (40s):**
  > "Our orchestrator binds a schema-valid TrueForge AgentSpec across five specialist sub-agents and six genuine MCP tools on `/mcp`. Watch cross-session memory first: Run 1 sweeps a coarse grid `[0.07, 0.10, 0.13]` and saves its discovery; Run 2 loads that scoped namespace and automatically zooms into `[0.118, 0.13, 0.145]` with zero cross-policy contamination. Launching the full 13-step investigation, the Simulation and Policy Compliance sub-agents run conserved 30-trader order books, offload raw tick tables by over 85% while pinning critical alerts, and run 1,000-resample paired bootstrap CIs inside an isolated 48-megabyte Worker+VM sandbox."

---

## 1:05 – 1:35 | 3. Live Failure Injection & Recovery Drill (`/autonomous`)
- **On Screen:** Click **"Run 5-Scenario Failure Drill"** on `/autonomous`. Point to `DRILL-01`, `DRILL-02`, and `DRILL-03`.
- **Narration (30s):**
  > "Next, live fault injection against production code—no hardcoded passes. In Drill 1, an upstream API stall triggers exactly one bounded retry, then emits a transparent protective `HOLD` of zero shares—never silently substituting synthetic data, and excluding fallback holds from model behavioural statistics. In Drill 2, malformed prose is intercepted and repaired via Zod schema validation. In Drill 3, unapproved policies and rejected publication checkpoints are hard-blocked server-side."

---

## 1:35 – 2:15 | 4. Compulsory Live Human Tool Approval (`/autonomous`)
- **On Screen:** Scroll to **Compulsory Human Tool Approval Centre** showing the `PENDING` checkpoint created by Step 12 of the autonomous agent (or click **"Stage Report Publication Checkpoint"**). Show Proposed Action, Destination, SHA-256 Payload Lock, Report Preview, and Consequences. Click **"Approve Publication"** on one checkpoint (and optionally **"Reject Action"** on a second).
- **Narration (40s):**
  > "Notice the agent paused at Step 12! Publishing a certified verdict to the Shared Regulatory Advisory Registry is irreversible, so TrueForge Tool Approval holds execution in `PENDING` state with a cryptographic SHA-256 payload lock and TTL expiry. We inspect the destination, preview, and consequences, and click **Approve Publication**—recording an idempotent publication receipt and immutable audit log entry."

---

## 2:15 – 3:00 | 5. Final <2-Minute Actionable Robustness Card (`/reports` & `/truefoundry`)
- **On Screen:** Click **"Open Report"** to view **Robustness Cards (`/reports`)**. Highlight the **Recommended Regulator Next Action** banner, **`MODEL-DEPENDENT` / `UNDERPOWERED`** badge, **Most Vulnerable Scenario**, **Policy Compliance (`100%` conservation, `0` halt trades)**, and **Print / PDF** export. Briefly flash **TrueFoundry Monitor (`/truefoundry`)**.
- **Narration (45s):**
  > "Finally, the Reporting Sub-Agent delivers a 12-field Robustness Card readable in under two minutes. It flags the exact most vulnerable monoculture regime, suppresses composite scores whenever sample size is underpowered, and gives a one-sentence regulator recommendation: pair price breakers with an AI model-diversity cap. All backed by Exportable PDF, CSV, JSON, and honest TrueForge plus TrueFoundry telemetry. Thank you!"
