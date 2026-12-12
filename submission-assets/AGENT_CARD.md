# Official Agent Card Content — PolicyPrism (Team AURA)

> **Official PDF Template Notice:** No original Code Relay 5.0 official Agent Card PDF template file was provided in the workspace (`c:\Users\vishn\OneDrive\Desktop\CODE RELAY`). In strict compliance with Code Relay 5.0 instructions ("Do not substitute a custom-designed PDF if the official template is unavailable"), this file contains all **14 completed official Agent Card fields** and verified team metadata ready to be pasted into the official single-page PDF template once downloaded from the hackathon portal.

- **Team Name:** AURA
- **College:** Chennai Institute of Technology
- **Team Leader:** HARSHINI V
- **Member 1:** VISHNU PRIYAN P
- **Member 2:** VARUN M
- **Project Name:** PolicyPrism
- **Full Title:** PolicyPrism – Agentic AI for Financial Regulatory Stress Testing
- **Hackathon:** Code Relay 5.0 — IIT Bhubaneswar (Round 1 Ideathon, Prototype Tier)

---

## All 14 Official Agent Card Fields

1. **Agent Name and Sub-Track:**  
   `PolicyPrism Autonomous Regulatory Robustness Orchestrator` | Sub-Track: `Web2 — Agentic AI & Automation × TrueFoundry (TrueForge)`

2. **The Job in One Sentence:**  
   Autonomously stress-tests financial market circuit breakers across heterogeneous AI trading populations, adapts follow-up sweeps from namespace-scoped memory, and compiles a <2-minute evidence-cited Robustness Card gated by human Tool Approval.

3. **Trigger:**  
   On-demand execution triggered by a financial regulator or researcher via the React Dashboard (`"Launch Autonomous Investigation"`), `POST /api/agents/experiment`, or MCP client invocation after compiling a natural-language market safeguard.

4. **Expected Run Length and Steps:**  
   `~2–12 seconds` in Local Synthetic Mode or `~25–75 seconds` in Live Multi-LLM Mode across **13 structured workflow steps** (up to 3 bounded iterative rounds governed by 6 stopping conditions: `experiment_budget`, `max_iterations`, `sufficient_evidence`, `repeated_failures`, `90s time_limit`, and `user_cancellation`).

5. **Models and Reasons:**  
   - `MODEL_A`: **`gemini-2.5-flash`** (Google AI Studio / TrueFoundry Gateway) — low-latency structured JSON tool planning and event-driven trading decisions.  
   - `MODEL_B`: **`llama-3.3-70b-versatile`** (Groq / TrueFoundry Gateway) — independent open-weights model family required to measure genuine cross-model policy disagreement and sign-reversal risk.  
   - `MODEL_C`: **`gemini-2.5-flash-lite`** — ultra-low-cost model for 10-probe behavioural fingerprinting sweeps.

6. **Tools and Skills:**  
   - **6 Genuine MCP Tools** (`@modelcontextprotocol/sdk@1.32.2` over `/mcp` Streamable HTTP & `stdio`): `query_experiment_memory`, `generate_synthetic_scenario`, `execute_market_simulation`, `validate_policy_compliance`, `evaluate_statistical_robustness`, and `request_report_publication`.  
   - **2 Custom TrueForge `SKILL.md` Packs:** `skills/regulatory-robustness-audit/SKILL.md` and `skills/circuit-breaker-microstructure/SKILL.md` (loaded lazily on demand per phase).

7. **Agent Design Patterns:**  
   Observation-Driven Hypothesis Refinement; 5-Specialist Sub-Agent Handoffs; Exploratory (`[101, 118, 135]`) vs. Held-Out Confirmation (`[201, 218, 235, 252, 269]`) Seed Separation; Large-Result Artifact Offloading & Failure-Pinned Context Compaction; Epistemic Power Gating.

8. **Irreversible Actions and Human Approval:**  
   Compulsory TrueForge **Tool Approval** pauses before:  
   1. Publishing a certified Robustness Card to the Shared Regulatory Advisory Registry (`request_report_publication` — displays proposed action, destination, reason, report preview, consequences, Approve/Reject buttons; enforces SHA-256 payload hash invalidation, TTL timeout, rejection prevention, retry idempotency, and audit logging).  
   2. Executing any compiled natural-language regulation (`approvedByHuman` server gate).

9. **Sub-Agents and Roles:**  
   1. `Experiment Planning Agent` — loads scoped memory & selects adaptive non-redundant parameter grids.  
   2. `Simulation Agent` — executes conserved 30-trader limit-order & single-price call-auction runs.  
   3. `Policy Compliance Agent` — audits cash/share conservation, zero-halt-trade invariants, and pre-halt magnet pressure.  
   4. `Statistical Evaluation Agent` — runs 1,000-resample paired bootstrap CIs & $N_{\text{eff}}$ inside an isolated `worker_threads` (48 MB) + null-prototype `node:vm` sandbox.  
   5. `Reporting Agent` — synthesizes the 12-field Robustness Card and stages the paused Tool Approval checkpoint.

10. **Persistent Memory:**  
    Namespace-scoped cross-session store (`PRISM-EQ::<ruleType>::shock_<band>` in `server/data/scoped-agent-memory.json` + MongoDB `ExperimentTrace`) storing previously tested grids, optimal parameters, and weak scenarios. Run 2 visibly shifts from coarse exploration `[0.07, 0.10, 0.13]` to fine neighborhood refinement `[0.118, 0.13, 0.145]` while isolating unrelated policy scopes (`0` cross-contamination).

11. **Final Report:**  
    Concise **<2-minute 12-field Regulatory Robustness Card** classifying safeguards as **`ROBUST`**, **`MODEL-DEPENDENT`**, or **`UNDERPOWERED`** (suppressing numeric composite scores when $n < 5$), complete with paired 95% bootstrap CIs, policy compliance rate, most vulnerable scenario, 1-sentence regulator next action, and Printable PDF / CSV / JSON exports.

12. **Top Three Failures and Responses:**  
    1. *TrueFoundry API Timeout:* 1 bounded retry (`45ms` deadline in drill / `15s` prod) $\rightarrow$ protective `HOLD` (`0` shares, excluded from genuine model stats, zero silent synthetic substitution).  
    2. *Malformed AI Output:* `extractJsonPayload` + `TradingDecisionZodSchema` intercept non-JSON prose $\rightarrow$ 1 bounded repair retry before order-book admission.  
    3. *Unapproved / Rejected Action:* Server hard-blocks unapproved policies (`HTTP 400`) and rejected/expired/tampered Tool Approval checkpoints (`0` registry writes + immutable audit entry).

13. **Data Used:**  
    100% synthetic single-equity market microstructure data (`PRISM-EQ`, virtual ₹100 initial stock, 30 virtual traders with integer-paise cash/share conservation, seeded exogenous fundamental shocks). Zero real money, zero live exchange feeds, zero personal data.

14. **Framework and Interface:**  
    MERN Stack (MongoDB/Mongoose, Express.js, React 18/Vite/Tailwind, Node.js) + `@truefoundry/trueforge-sdk@0.189.0` + `@modelcontextprotocol/sdk@1.32.2` (`/mcp` HTTP & `stdio`) + Node `worker_threads`/`node:vm` statistical isolate + TrueFoundry AI Gateway.
