# System Architecture — PolicyPrism

**Team:** AURA | **Track:** Web2 — Agentic AI & Automation × TrueFoundry  
**Stack:** 100% MERN (MongoDB/Mongoose, Express.js, React.js/Vite/Tailwind, Node.js) + TrueForge SDK + MCP + TrueFoundry AI Gateway

---

## 1. High-Level Architecture Diagram

```mermaid
flowchart LR
    subgraph Client["React 18 + Vite Financial Workspace (:5173)"]
        UI["11 Interactive Views\n(Policy Lab, Simulator, Monoculture,\nVerdict Audit, Autonomous Agent, Reports)"]
        AC["Compulsory Human\nTool Approval Centre"]
        WS["Socket.IO Live Stream"]
    end

    subgraph Server["Node.js + Express Backend (:5000)"]
        API["REST API + Rate Limiter\n+ Live AI Budget Guard"]
        MCP["Genuine MCP Server (/mcp & stdio)\n@modelcontextprotocol/sdk@1.32.2"]
        TFB["TrueForge SDK Bridge\n@truefoundry/trueforge-sdk@0.189.0"]
        ORCH["13-Step Autonomous Orchestrator\n+ 5 Specialised Sub-Agents"]
        CTX["Context Engineer\n(Artifact Offload + Failure-Pinned Compaction)"]
        MEM["Scoped Memory Engine\n(Namespace Contamination Guard)"]
        APR["Approval Service\n(SHA-256 Lock + TTL + Idempotency)"]
        SIM["Conserved Market Engine\n(Integer-Paise Order Book + Call Auction)"]
        SBX["Isolated Statistical Sandbox\n(worker_threads 48MB + Null-Proto node:vm)"]
    end

    subgraph External["AI Infrastructure & Persistence"]
        TFD["TrueForge Harness (:8790)\n& Custom SKILL.md Packs"]
        TFG["TrueFoundry AI Gateway\n(OpenAI SDK + X-TFY-METADATA)"]
        DB[("MongoDB / Mongoose\n(13 Schemas + Atomic Disk Fallback)")]
    end

    UI <--> API
    AC <--> APR
    WS <--> ORCH
    API --> ORCH
    TFD <--> MCP
    TFB <--> TFD
    APR --> TFB
    ORCH --> CTX
    ORCH --> MEM
    ORCH --> SIM
    ORCH --> SBX
    ORCH --> APR
    ORCH --> TFG
    SIM --> TFG
    ORCH --> DB
    SIM --> DB
```

---

## 2. Core Architectural Pillars

1. **Strict Separation of TrueForge vs. TrueFoundry AI Gateway:**
   - **TrueForge Layer (`server/src/trueforge/`, `server/src/mcp/`, `skills/`):** Handles agent specification (`AgentSpec`), 5-sub-agent delegation, `/mcp` Streamable HTTP & `stdio` MCP tool serving, `SKILL.md` domain instruction packs, SHA-256-locked human Tool Approval (`user.tool_approval` turn events), namespace-scoped memory, context offloading/compaction, and `worker_threads`+`vm` sandboxed statistical execution.
   - **TrueFoundry AI Gateway Layer (`server/src/gateway/truefoundryGateway.js`):** Handles authenticated multi-LLM inference (`MODEL_A`, `MODEL_B`, `MODEL_C`), `X-TFY-METADATA` tracing, `response_format` compatibility fallback, SHA-256 deterministic response caching, per-experiment/global call caps, and live token/latency telemetry.
2. **Conserved Integer-Paise Market Microstructure (`server/src/simulation/`):**
   - Stock prices emerge exclusively from matched limit orders and single-price call-auction reopenings across 30 virtual traders (25 scripted across Momentum, Value, Noise, and Panic-Sensitive cohorts + 5 strategic AI agents).
   - Orthogonal `cyrb128` + `mulberry32` PRNG streams (`exogenous_market`, `population_init`, `trader:<id>:tick:<t>`) guarantee identical exogenous shocks across paired policy scenarios.
3. **13-Collection Mongoose Persistence with Restart-Safe Fallback (`server/src/models/index.js`, `server/src/services/dataStore.js`):**
   - Validates all 13 entity types through Mongoose schemas and persists either to MongoDB Atlas / local `mongod` or, when `mongod` is absent in local Round 1 evaluation, to an atomic Mongoose-validated JSON disk store (`server/data/local-fallback-db.json`) surviving server restarts.
4. **Production Security & Cost Protection (`server/src/middleware/securityMiddleware.js`):**
   - Enforces security headers, CORS allowlisting, scoped IP rate limiters (`/api`, `/mcp`, and heavy compute endpoints), optional `x-admin-token` gating for live LLM calls, and strict server-only `.env` secret isolation.
