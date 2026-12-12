# TrueForge Capability Map — PolicyPrism (Team AURA)

**Hackathon:** Code Relay 5.0 — IIT Bhubaneswar (`Web2 – Agentic AI & Automation × TrueFoundry`)  
**Official Requirement:** Implement at least **4** of the **6** TrueForge capabilities (**Tool Approval** is compulsory).  
**PolicyPrism Implementation:** **6 of 6 capabilities implemented** via `@truefoundry/trueforge-sdk@0.189.0`, `@modelcontextprotocol/sdk@1.32.2` (`/mcp` Streamable HTTP & `stdio`), custom `SKILL.md` packs, and Node.js `worker_threads` + frozen `node:vm` isolation.

---

## 1. Interface Selection Rationale

PolicyPrism connects its existing React financial intelligence workspace to TrueForge using **two verified official interfaces**:

1. **`@truefoundry/trueforge-sdk@0.189.0` (`new TrueForge({ baseUrl, token })`)** in `server/src/trueforge/trueforgeBridge.js`:
   - Constructs a 100% `.d.mts`-verified `AgentSpec` enabling `requireApprovalForTools`, `dynamicSubAgents: { enabled: true }`, `memory: { enabled: true }`, `contextManagement: { compaction: { enabled: true }, largeToolResponse: { enabled: true } }`, `sandbox: { enabled: true }`, `mcpServers`, and `skills`.
   - Synchronizes human approval decisions back to active TrueForge sessions via `client.sessions.createTurnEvents(sessionId, turnId, { events: [{ type: 'user.tool_approval', threadId, toolCallId, approval }] })`.
   - Probes local TrueForge harness (`http://127.0.0.1:8790`) via `probeTrueForgeRuntime()` (`GET /api/trueforge/status`) and honestly reports whether the standalone `:8790` daemon is online or operating in embedded MCP + SDK spec mode.
2. **Genuine MCP Server (`@modelcontextprotocol/sdk@1.32.2`)** in `server/src/mcp/policyprismMcpServer.js` & `server/src/mcp/stdioServer.js`:
   - Exposes all 6 PolicyPrism domain tools over **Streamable HTTP (`POST/GET /mcp`)** and **Stdio (`npm run mcp:stdio`)**, allowing `npx @truefoundry/trueforge@latest` (or any MCP host) to mount PolicyPrism directly as an external MCP server without coupling to internal Express controllers.
3. **Strict Architectural Distinction:**
   - **TrueFoundry AI Gateway** (`server/src/gateway/truefoundryGateway.js`, OpenAI-compatible `/chat/completions` with `X-TFY-METADATA`) provides multi-LLM model routing (`MODEL_A`, `MODEL_B`, `MODEL_C`) and token/cost telemetry, and is **never** conflated with TrueForge agent runtime capabilities.

---

## 2. Capability-by-Capability Evidence Matrix

### Capability 1 (COMPULSORY): Tool Approval

- **Where it is used:**
  - `requireApprovalForTools: ['request_report_publication', 'commit_recommended_policy']` in TrueForge `AgentSpec` (`server/src/trueforge/trueforgeBridge.js`).
  - Step 12 of `runAutonomousExperimentSession` (`server/src/agents/autonomousExperimentAgent.js` & `ReportingSubAgent`) and `POST /api/approvals/request` / `POST /api/approvals/:id/resolve`.
  - Policy execution gate (`assertPolicyApprovedForExecution` / `POST /api/simulations/run`) blocking any compiled natural-language regulation with `approvedByHuman: false`.
  - React **Tool Approval Centre** on `/autonomous` and `"Request Approval to Publish"` on `/reports`.
- **Why it is required:**
  - Publishing a certified regulatory Robustness Card to the Shared Regulatory Advisory Registry or activating a compiled market circuit breaker is an externally consequential governance action that autonomous AI must never self-authorize.
- **What fails without it:**
  - An autonomous agent could publish an underpowered or fragile policy advisory directly to a shared compliance ledger, or execute a miscompiled natural-language halt threshold without human scrutiny.
- **Relevant implementation files:**
  - `server/src/trueforge/approvalService.js`
  - `server/src/trueforge/trueforgeBridge.js`
  - `client/src/pages/AutonomousAgentPage.jsx`
  - `client/src/pages/RobustnessReportsPage.jsx`
- **Runtime evidence:**
  - Execution pauses in status `PENDING` (`CHECKPOINT_CREATED_PAUSED`); SHA-256 `payloadHash` invalidates altered payloads (`409 APPROVAL_PAYLOAD_CHANGED`); TTL expiration prevents stale approvals (`408 APPROVAL_TIMEOUT_EXPIRED`); Rejection prevents registry writes (`HUMAN_REJECTED_ACTION_PREVENTED`); duplicate Approve retries deduplicate idempotently (`IDEMPOTENT_RETRY_DEDUPLICATED`).
- **Verification method:**
  - Automated Vitest suite (`server/tests/policyprism.test.js`) testing Approve, Reject, TTL timeout, payload tampering, and retry idempotency + Playwright E2E clicking Approve and Reject in the Approval Centre UI.

---

### Capability 2: Sub-Agents

- **Where it is used:**
  - `config.dynamicSubAgents: { enabled: true }` in `buildPolicyPrismTrueForgeAgentSpec()` and the 5-agent specialist pipeline in `server/src/agents/subAgents.js` orchestrated by `server/src/agents/autonomousExperimentAgent.js`.
- **Why it is required:**
  - Regulatory stress-testing spans distinct disciplines: adaptive experimental design, integer-paise order-book execution, microstructure compliance auditing, isolated bootstrap inference, and grounded regulatory reporting.
- **What fails without it:**
  - A monolithic agent mixes raw tick tables with statistical inference and reporting prompts, inflating context windows, blurring failure boundaries, and lacking explicit handoff contracts.
- **Relevant implementation files:**
  - `server/src/agents/subAgents.js` (`ExperimentPlanningSubAgent`, `SimulationSubAgent`, `PolicyComplianceSubAgent`, `StatisticalEvaluationSubAgent`, `ReportingSubAgent`)
  - `server/src/agents/autonomousExperimentAgent.js`
- **Runtime evidence:**
  - `trace.subAgentHandoffs` and `trace.executionTimeline` log every sub-agent invocation, loaded `SKILL.md` pack, scoped toolset, input/output contract, and recovery status.
- **Verification method:**
  - `GET /api/trueforge/status` (`subAgents` roster) and Vitest sub-agent handoff contract assertions.

---

### Capability 3: Persistent Scoped Memory

- **Where it is used:**
  - `config.memory: { enabled: true }` in `AgentSpec` and `server/src/trueforge/memoryEngine.js` (`server/data/scoped-agent-memory.json` + `ExperimentTrace` store).
- **Why it is required:**
  - Across iterative regulatory investigations, the planner must remember which `triggerThreshold` / `herdingThreshold` grids were already tested, what the prior best parameter was, and which shock scenarios triggered pre-halt magnet selling—without letting discoveries from a price-breaker study contaminate an unrelated herding-halt study.
- **What fails without it:**
  - Every session repeats the exact same coarse sweep grid `[0.07, 0.10, 0.13]` blindly, wasting compute/LLM budget, or cross-contaminates unrelated policy rules.
- **Relevant implementation files:**
  - `server/src/trueforge/memoryEngine.js`
  - `server/src/agents/subAgents.js` (`executePlanningSubAgent`)
  - `server/src/agents/autonomousExperimentAgent.js` (`runMemoryAdaptationDemo`)
- **Runtime evidence:**
  - `POST /api/memory/demo-adaptation` executes Run 1 (cold coarse grid `[0.07, 0.1, 0.13]`) $\rightarrow$ persists scoped discovery under `PRISM-EQ::price_triggered_halt::shock_severe` $\rightarrow$ executes Run 2 which visibly shifts to fine local refinement `[0.118, 0.13, 0.145]` (`planVisiblyChanged: true`) while `ISOLATED-CONTROL-EQ::herding_triggered_halt::shock_extreme` records `0` leaked entries (`zeroContaminationVerified: true`).
- **Verification method:**
  - Vitest memory adaptation & contamination isolation test + `"Verify Run 1→2 Memory"` interactive button on `/autonomous`.

---

### Capability 4: Context Engineering

- **Where it is used:**
  - `config.contextManagement: { compaction: { enabled: true }, largeToolResponse: { enabled: true } }` and `preload: false` on MCP tools/skills in `AgentSpec`, implemented in `server/src/trueforge/contextEngineer.js`.
- **Why it is required:**
  - A single 3-scenario × 3-seed × 45-tick × 30-trader market simulation bundle exceeds `80–150 KB` of raw JSON orders, trades, and tick series. Stuffing raw bundles into planner prompts wastes tokens and risks truncation.
- **What fails without it:**
  - Context overflow or naïve summarization that accidentally drops critical order rejections, conservation breaches, or `live_failure_safe_hold` degradation alerts.
- **Relevant implementation files:**
  - `server/src/trueforge/contextEngineer.js` (`offloadLargeToolResult`, `compactAgentHistory`, `loadDeferredToolsAndSkills`)
- **Runtime evidence:**
  - Raw simulation payloads above `1,800 bytes` are offloaded to an artifact map keyed by `ART-<experimentId>-<sha256>`, achieving **>85% context byte reduction** while pinning `criticalAlerts` verbatim and preserving `evidenceRef` retrieval pointers. Only phase-active tool schemas and the active `SKILL.md` pack are loaded per sub-agent phase.
- **Verification method:**
  - Vitest assertions verifying `offloaded === true`, `tokenSavingsPct > 50`, `getOffloadedArtifact(artifactRef)` retrieval, and critical-failure pinning invariant under `compactAgentHistory`.

---

### Capability 5: MCP Tools & Custom `SKILL.md` Packs

- **Where it is used:**
  - Official `@modelcontextprotocol/sdk@1.32.2` `McpServer` mounted at `/mcp` (`StreamableHTTPServerTransport`) and `server/src/mcp/stdioServer.js` (`StdioServerTransport`), paired with two domain skill packs:
    - `skills/regulatory-robustness-audit/SKILL.md`
    - `skills/circuit-breaker-microstructure/SKILL.md`
- **Why it is required:**
  - Standardizes tool schemas, read-only/destructive MCP annotations (`readOnlyHint`, `destructiveHint`, `idempotentHint`), and domain audit rules so TrueForge and external MCP clients interact with PolicyPrism through genuine JSON-RPC MCP transports rather than ad-hoc REST wrappers.
- **What fails without it:**
  - Tools lack MCP protocol discoverability (`tools/list`, `tools/call`) and TrueForge cannot apply declarative `requireApprovalForTools` policies or lazy `SKILL.md` injection.
- **Relevant implementation files:**
  - `server/src/mcp/policyprismMcpServer.js`
  - `server/src/mcp/stdioServer.js`
  - `skills/regulatory-robustness-audit/SKILL.md`
  - `skills/circuit-breaker-microstructure/SKILL.md`
- **Runtime evidence:**
  - Genuine `@modelcontextprotocol/sdk` client connects over `InMemoryTransport` and HTTP `/mcp`, lists all 6 annotated tools (`generate_synthetic_scenario`, `execute_market_simulation`, `validate_policy_compliance`, `evaluate_statistical_robustness`, `query_experiment_memory`, `request_report_publication`), and executes tool calls returning structured JSON + `offloadedArtifactRef`.
- **Verification method:**
  - Vitest MCP protocol handshake (`client.listTools()` + `client.callTool()`) and HTTP `POST /mcp` JSON-RPC integration test.

---

### Capability 6: Sandboxed Code Execution (Statistical Isolate)

- **Where it is used:**
  - `config.sandbox: { enabled: true }` in `AgentSpec` and `server/src/trueforge/statsSandbox.js` (`StatisticalEvaluationSubAgent`, `POST /api/sandbox/evaluate`, MCP `evaluate_statistical_robustness`, and Failure Drill #5).
- **Why it is required:**
  - Executing dynamic 1,000-resample paired bootstrap confidence interval scripts and effective independent trader ($N_{\text{eff}}$) formulas must be isolated from host memory, filesystem, environment secrets, and infinite loops.
- **What fails without it:**
  - Unbounded statistical code could read `process.env`, access `fs`/`net`, exhaust Node's main V8 heap, or block the Express event loop indefinitely.
- **Relevant implementation files:**
  - `server/src/trueforge/statsSandbox.js`
- **Runtime evidence:**
  - Spawns an isolated `node:worker_threads` `Worker` with `resourceLimits: { maxOldGenerationSizeMb: 48, maxYoungGenerationSizeMb: 16, stackSizeMb: 4 }` running a frozen null-prototype `node:vm` context (`codeGeneration: { strings: false, wasm: false }`) with a strict `1500ms` wall-clock `worker.terminate()` deadline and `SandboxStatsOutputZodSchema` output validation.
- **Verification method:**
  - Vitest sandbox security & resilience suite verifying: (a) accurate paired bootstrap CI & $N_{\text{eff}}$ output, (b) `while(true){}` infinite loop killed cleanly with `SANDBOX_TIMEOUT`, and (c) `process.env` / `require('fs')` probe blocked with `SANDBOX_PERMISSION_DENIED`.
