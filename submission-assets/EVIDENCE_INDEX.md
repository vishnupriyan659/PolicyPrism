# Rubric & TrueForge Evidence Index — PolicyPrism (Team AURA)

**Hackathon:** Code Relay 5.0 — IIT Bhubaneswar (`Max 110 Marks`: 100 Base + 10 Prototype Bonus)

---

## 1. Official Judging Rubric Mapping

| Judging Category | Weight | Exact Implementation Files | Verification Endpoint / UI Route | Automated Test Evidence |
| :--- | :---: | :--- | :--- | :--- |
| **1. Agent Design Depth** | **30** | `server/src/agents/autonomousExperimentAgent.js`<br>`server/src/agents/subAgents.js`<br>`server/src/trueforge/memoryEngine.js`<br>`server/src/trueforge/contextEngineer.js` | UI: `/autonomous` (13-Step Timeline, 5 Sub-Agents, `"Verify Run 1→2 Memory"`)<br>API: `POST /api/agents/experiment`, `POST /api/memory/demo-adaptation` | `server/tests/policyprism.test.js` (13-step trace, 6 stopping conditions, Run 1 $\rightarrow$ Run 2 grid shift, context offload & failure pinning) |
| **2. Problem & Agent Fit** | **20** | `server/src/simulation/marketEngine.js`<br>`server/src/simulation/orderBook.js`<br>`server/src/analytics/monoculture.js`<br>`server/src/analytics/fingerprinting.js`<br>`server/src/analytics/verdictAudit.js` | UI: `/simulator`, `/monoculture`, `/fingerprinting`, `/verdict-audit`<br>API: `POST /api/audit/run`, `POST /api/monoculture/run` | `server/tests/policyprism.test.js` (Seeded PRNG reproducibility, integer-paise conservation, 0 halt trades, auction reopen, $N_{\text{eff}}$, bootstrap CIs) |
| **3. Safety & Failure Design** | **20** | `server/src/trueforge/approvalService.js`<br>`server/src/services/failureDrillService.js`<br>`server/src/agents/tradingAgent.js`<br>`server/src/simulation/crossModelRunner.js` | UI: `/autonomous` (Tool Approval Centre + 5-Scenario Failure Drill), `/policy-lab`<br>API: `POST /api/approvals/:id/resolve`, `POST /api/agents/failure-drill` | `server/tests/policyprism.test.js` (Approve, Reject, TTL timeout, SHA-256 tamper invalidation, retry idempotency, 5 fault-injection drills, fallback HOLD exclusion) |
| **4. Architecture & Feasibility** | **15** | `server/src/trueforge/trueforgeBridge.js`<br>`server/src/mcp/policyprismMcpServer.js`<br>`server/src/trueforge/statsSandbox.js`<br>`server/src/gateway/truefoundryGateway.js`<br>`submission-assets/FEASIBILITY_AND_COST.md` | UI: `/truefoundry`<br>API: `GET /api/trueforge/status`, `POST /mcp`, `POST /api/gateway/estimate` | `server/tests/policyprism.test.js` (TrueForge SDK `AgentSpec`, MCP `Client` `listTools`/`callTool`, Worker+VM sandbox timeout & `process` block) |
| **5. Report & UX** | **10** | `server/src/analytics/robustnessCard.js`<br>`client/src/pages/RobustnessReportsPage.jsx`<br>`client/src/pages/AutonomousAgentPage.jsx`<br>`client/src/components/GuidedDemoBar.jsx` | UI: `/reports`, `/dashboard`, Guided 11-Step Demo<br>API: `GET /api/reports/:id/export?format=html|csv|json` | `server/tests/policyprism.test.js` (12-field Robustness Card + `UNDERPOWERED` score suppression) & `scripts/verifyFrontendPlaywright.js` |
| **6. Clarity** | **5** | `AgentCard_AURA.pdf`<br>`submission-assets/PRESENTATION_CONTENT.md`<br>`submission-assets/DEMO_SCRIPT.md`<br>`README.md` | Root & `submission-assets/` documentation + 1-page PDF Agent Card | `scripts/generateAgentCardPdf.js` (`1 page`, `5.4 KB < 10 MB`) |
| **7. Working Prototype Bonus** | **10** | Complete runnable MERN monorepo (`client/` + `server/` + `skills/`) | `http://localhost:5173` & `http://localhost:5000/api/health` & `http://localhost:5000/mcp` | `npm.cmd run test`, `npm.cmd run build`, `npm.cmd run test:e2e` + 11 genuine screenshots in `submission-assets/screenshots/` |

---

## 2. TrueForge 6-Capability Verification Index

| TrueForge Capability | Source File(s) | Key Function / Export | Status |
| :--- | :--- | :--- | :---: |
| **1. Tool Approval (Compulsory)** | `server/src/trueforge/approvalService.js`, `trueforgeBridge.js` | `createApprovalCheckpoint`, `resolveApprovalCheckpoint`, `requireApprovalForTools` | **VERIFIED** |
| **2. Sub-Agents** | `server/src/agents/subAgents.js` | `SUB_AGENT_SPECS` + 5 `execute*SubAgent` modules | **VERIFIED** |
| **3. Persistent Scoped Memory** | `server/src/trueforge/memoryEngine.js` | `recordCrossSessionMemory`, `queryScopedMemory`, `runMemoryAdaptationDemo` | **VERIFIED** |
| **4. Context Engineering** | `server/src/trueforge/contextEngineer.js` | `offloadLargeToolResult`, `compactAgentHistory`, `loadDeferredToolsAndSkills` | **VERIFIED** |
| **5. MCP Tools & `SKILL.md` Packs** | `server/src/mcp/policyprismMcpServer.js`, `stdioServer.js`, `skills/*/SKILL.md` | `createPolicyPrismMcpServer`, `handleMcpHttpRequest` (`/mcp`) | **VERIFIED** |
| **6. Sandboxed Code Execution** | `server/src/trueforge/statsSandbox.js` | `runInStatisticalSandbox`, `computeSandboxedBootstrapStats` (`worker_threads` + `node:vm`) | **VERIFIED** |
