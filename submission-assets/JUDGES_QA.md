# Technical Judges Q&A — PolicyPrism (Team AURA)

**Hackathon:** Code Relay 5.0 — IIT Bhubaneswar (`Web2 – Agentic AI & Automation × TrueFoundry`)

---

### Q1: How do you distinguish TrueForge agent integration from simply calling an LLM through TrueFoundry AI Gateway?
**Answer:**  
TrueFoundry AI Gateway (`server/src/gateway/truefoundryGateway.js`) is strictly our multi-LLM inference router (`OpenAI` SDK + `X-TFY-METADATA`). Our **TrueForge agent architecture** lives in `server/src/trueforge/`, `server/src/mcp/`, `server/src/agents/subAgents.js`, and `skills/`:
1. Uses the official `@truefoundry/trueforge-sdk@0.189.0` (`new TrueForge(...)`) to build a `.d.mts`-verified `AgentSpec` and synchronize `user.tool_approval` turn events (`client.sessions.createTurnEvents`).
2. Runs a genuine `@modelcontextprotocol/sdk@1.32.2` `McpServer` over Streamable HTTP (`/mcp`) and `stdio` (`npm run mcp:stdio`) with 6 annotated tools and 2 custom `SKILL.md` packs.
3. Enforces compulsory SHA-256-locked Tool Approval, 5 specialist sub-agents, namespace-scoped memory, failure-pinned context offloading, and isolated `worker_threads`+`vm` statistical sandboxing.

---

### Q2: Did you just rename REST endpoints as MCP tools, or is there an actual MCP protocol server?
**Answer:**  
It is a genuine Model Context Protocol server built with `@modelcontextprotocol/sdk@1.32.2` (`server/src/mcp/policyprismMcpServer.js` and `server/src/mcp/stdioServer.js`). Automated tests connect an official `@modelcontextprotocol/sdk/client` `Client` over `InMemoryTransport` and HTTP `POST /mcp`, perform the JSON-RPC MCP initialization handshake, call `client.listTools()` to verify tool schemas and `readOnlyHint`/`destructiveHint` annotations, and execute `client.callTool()` live.

---

### Q3: Why does this problem need an autonomous multi-step agent rather than a fixed single-pass script?
**Answer:**  
Regulatory stress testing is inherently sequential and adaptive:
- If a 10% circuit breaker never triggers during a `-8.5%` shock (`haltTriggerRate === 0`), sweeping cross-model disagreement at `0.10` is useless—the agent must first observe the diagnostic drawdown and recalibrate candidate thresholds.
- Conversely, if the breaker triggers *pre-halt magnet selling* (`meanPreHaltSellingPressure >= 0.16`) or reduces price dislocation while hurting retail investor P&L, the agent branches into microstructure event audits (`inspectMarketEvents`) and cross-model comparison (`compareModels`) before testing out-of-sample confirmation seeds (`[201..269]`).
- Furthermore, Run 2 uses scoped memory from Run 1 to refine around the discovered neighborhood `[0.118, 0.13, 0.145]` rather than repeating `[0.07, 0.10, 0.13]`.

---

### Q4: How do you prevent cross-session memory from contaminating unrelated experiments?
**Answer:**  
`memoryEngine.js` partitions memory by a composite namespace key `buildMemoryScopeKey()` = `<marketSymbol>::<ruleType>::shock_<band>` (e.g., `PRISM-EQ::price_triggered_halt::shock_severe`) plus a `maxAgeHours` TTL filter and an `isolatedExperiment` clean-slate flag. Discoveries from a price-triggered circuit breaker are automatically excluded (`excludedUnrelatedCount`) when planning a herding-triggered halt or an extreme-shock study, verified by `POST /api/memory/demo-adaptation`.

---

### Q5: How is your statistical code sandbox isolated, and what happens if sandboxed code hangs or tries to read `.env` secrets?
**Answer:**  
`server/src/trueforge/statsSandbox.js` executes bootstrap and $N_{\text{eff}}$ scripts inside a dedicated Node.js `worker_threads` `Worker` configured with V8 heap `resourceLimits` (`maxOldGenerationSizeMb: 48`, `maxYoungGenerationSizeMb: 16`, `stackSizeMb: 4`) and a frozen `Object.create(null)` `node:vm` context with `codeGeneration: { strings: false, wasm: false }`. Neither `process`, `require`, `fs`, `net`, nor `fetch` exists in the global scope, pre-execution token scanning blocks host identifiers (`SANDBOX_PERMISSION_DENIED`), infinite loops are killed by `worker.terminate()` (`SANDBOX_TIMEOUT`), and outputs must pass `SandboxStatsOutputZodSchema`.

---

### Q6: What happens if a live LLM times out mid-simulation? Does it silently fall back to synthetic traders?
**Answer:**  
**Never.** During a live LLM run (`tradingAgent.js`), if an API call fails after 1 bounded retry, the agent emits a transparent protective **`HOLD` (`0` shares, `source: 'live_failure_safe_hold'`)** tagged `[LIVE_AI_FAILURE_RECOVERY: <CODE>]`. Moreover, `summarizeStrategicAiActions()` in `crossModelRunner.js` excludes `protectiveFallbackHolds` from `buyShare`/`sellShare`/`holdShare` denominators so API outages never masquerade as genuine model conservatism.

---

### Q7: What prevents your compulsory Tool Approval from being bypassed by retries, stale tabs, or modified payloads?
**Answer:**  
`server/src/trueforge/approvalService.js` enforces four server-side invariants:
1. **Cryptographic Payload Binding:** Computes a SHA-256 hash over `{ actionType, targetId, destination, payload }`; if details change, `resolveApprovalCheckpoint` throws `409 APPROVAL_PAYLOAD_CHANGED` and marks the checkpoint `INVALIDATED`.
2. **TTL Expiration:** Expired checkpoints throw `408 APPROVAL_TIMEOUT_EXPIRED` (`EXPIRED`).
3. **Rejection Enforcement:** `REJECT` permanently transitions the checkpoint to `REJECTED` with zero writes to `publishedRegistry`.
4. **Retry Idempotency:** Duplicate `APPROVE` retries return `deduplicatedRetry: true` with the original receipt without duplicating registry entries.

---

### Q8: Does PolicyPrism claim to predict real stock markets like NSE or BSE?
**Answer:**  
**No.** Every UI view, Robustness Card, and export explicitly states that PolicyPrism is a **controlled single-equity synthetic research sandbox using virtual ₹ money** designed to audit model-dependence and pre-halt herding mechanics—never to forecast real market prices or execute real trades.
