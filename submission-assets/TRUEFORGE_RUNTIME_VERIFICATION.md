# TrueForge Runtime Verification — PolicyPrism (Team AURA)

**Verification Date:** 2026-12-12  
**TrueForge Package & Version:** `@truefoundry/trueforge@0.189.0` & `@truefoundry/trueforge-sdk@0.189.0`  
**Local Runtime Command:** `npx @truefoundry/trueforge@0.189.0 --port 8790`  
**Verification Script:** `scripts/verifyTrueForgeRuntime.js`

---

## 1. Resolving the Previous Discrepancy

In the earlier report, the 6 capabilities were implemented inside PolicyPrism's application layer (`server/src/trueforge/*`, `server/src/mcp/*`, `server/src/agents/subAgents.js`) while the standalone TrueForge daemon (`:8790`) was offline.

We have now **installed, launched, and probed the real TrueForge v0.189.0 runtime (`http://localhost:8790`)** to separate **verified TrueForge runtime behavior** from **PolicyPrism custom implementation behavior** with complete honesty.

---

## 2. Live Runtime Startup & Connection Evidence

1. **Daemon Startup (`task-732`):**
   - Started `npx @truefoundry/trueforge@0.189.0 --port 8790` (`standalone` mode using SQLite at `C:\Users\vishn\AppData\Local\trueforge\Data\db\db.sqlite`).
   - TrueForge logged:
     - `Agent server listening on http://localhost:8790 (docs at /api/v1/docs)`
     - `warn Local sandbox fallback is unavailable {"reason":"LocalSandboxProvider supports macOS and Linux only (got win32)"}`
2. **PolicyPrism $\leftrightarrow$ TrueForge SDK Connectivity (`GET /api/trueforge/status`):**
   - PolicyPrism's [trueforgeBridge.js](file:///c:/Users/vishn/OneDrive/Desktop/CODE%20RELAY/server/src/trueforge/trueforgeBridge.js) calls `client.agents.list()` and `client.mcpServers.list()` via `@truefoundry/trueforge-sdk@0.189.0`.
   - Observed response:
     ```json
     "policyprismBridgeStatus": {
       "daemonReachable": true,
       "executionMode": "TRUEFORGE_DAEMON_CONNECTED",
       "registeredAgentsCount": 0
     }
     ```
3. **TrueForge Capabilities Endpoint (`GET http://localhost:8790/api/v1/capabilities`):**
   - `settings.model_providers.enabled`: `true`
   - `settings.mcp_servers.enabled`: `true`
   - `settings.memory_providers.enabled`: `true`
   - `sandbox.enabled`: `false` *(on Windows `win32`, `LocalSandboxProvider` is unsupported)*
   - `skill.enabled`: `false` *(`"Skills run in a sandbox, which is not configured."`)*
   - `auto_model_routing.status`: `"not_supported"`

---

## 3. Session Creation, Turn Execution & MCP Registration Results (Unvarnished)

| Step Tested | Result | Exact Observed Runtime Output | Why / Next Requirement |
| :--- | :---: | :--- | :--- |
| **Daemon Connectivity (`agents.list`, `mcpServers.list`)** | **PASS** | `200 OK` (`existingAgentsCount: 0`, `existingMcpServersCount: 0`) | Live TrueForge `:8790` reachable via `http://localhost:8790`. |
| **PolicyPrism Bridge Detection (`/api/trueforge/status`)** | **PASS** | `daemonReachable: true`, `executionMode: "TRUEFORGE_DAEMON_CONNECTED"` | Updated bridge uses `localhost:8790` + `client.agents.list()`. |
| **Register Remote MCP (`127.0.0.1:5000/mcp`) into TrueForge** | **BLOCKED (SSRF)** | `HTTP 400: Outbound URL blocked for host "127.0.0.1"` | TrueForge's SSRF guard blocks loopback IPs; requires public HTTPS URL (e.g. Render deployment) or Docker/non-loopback host. |
| **Create Agent & Session (`agents.create` / `sessions.create`)** | **BLOCKED (No Model Key)** | `HTTP 422: Unknown model "gemini-free/gemini-2.5-flash" — provider not configured` | `GET /api/v1/models` returned `{"data": []}`. Requires user to add a free-tier LLM provider key in TrueForge Settings (`/api/v1/settings/model-providers` or UI at `http://localhost:8790`). |
| **Execute Live TrueForge Agent Turn & Tool Call** | **NOT EXECUTED** | Blocked behind session creation (`422` above) | No session ID or turn output was fabricated; will execute as soon as a free-tier model provider is added in TrueForge UI. |
