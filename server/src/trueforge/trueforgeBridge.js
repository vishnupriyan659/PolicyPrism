import { TrueForge } from '@truefoundry/trueforge-sdk';
import { registerTrueForgeApprovalNotifier } from './approvalService.js';

// Phase 2 — Official @truefoundry/trueforge-sdk (v0.189.0) Integration Bridge
// Uses exact verified SDK classes, AgentSpec, RuntimeConfig, McpServer, Skill,
// and UserToolApprovalInputEvent types inspected from @truefoundry/trueforge-sdk/dist/esm.

export function getTrueForgeConfig() {
  const baseUrl = (process.env.TRUEFORGE_BASE_URL || 'http://localhost:8790')
    .trim()
    .replace(/\/+$/, '');
  const token = (process.env.TRUEFORGE_API_KEY || '').trim();
  const mcpEndpoint = (
    process.env.POLICYPRISM_MCP_URL || `http://127.0.0.1:${process.env.PORT || 5000}/mcp`
  ).trim();

  return {
    sdkPackage: '@truefoundry/trueforge-sdk@0.189.0',
    baseUrl,
    hasToken: Boolean(token),
    token,
    mcpEndpoint
  };
}

export function createTrueForgeSdkClient(customBaseUrl = null) {
  const cfg = getTrueForgeConfig();
  return new TrueForge({
    baseUrl: customBaseUrl || cfg.baseUrl,
    token: cfg.token || 'local-dev-token',
    timeoutInSeconds: 8,
    maxRetries: 1
  });
}

// Builds a 100% schema-valid TrueForge AgentSpec enabling all 6 TrueForge capabilities:
// 1. Tool Approval (requireApprovalForTools on policyprism-mcp)
// 2. Sub-Agents (config.dynamicSubAgents.enabled = true)
// 3. Memory (config.memory.enabled = true)
// 4. Context Engineering (config.contextManagement.compaction + largeToolResponse + preload:false)
// 5. MCP Tools & Skills (mcpServers + skills packs)
// 6. Sandboxed Execution (config.sandbox.enabled = true)
export function buildPolicyPrismTrueForgeAgentSpec({
  modelName = process.env.TRUEFORGE_MODEL_NAME || 'google-gemini/gemini-3-5-flash'
} = {}) {
  return {
    model: {
      type: 'fixed',
      name: modelName
    },
    instructions:
      'You are the PolicyPrism Autonomous Regulatory Robustness Orchestrator. Evaluate financial safeguards across heterogeneous AI trading models in a simulation-only virtual market. Delegate specialized subtasks (planning, simulation, compliance auditing, statistical sandbox evaluation, reporting), preserve evidence references, and pause for mandatory human Tool Approval before publishing any Robustness Report.',
    mcpServers: [
      {
        name: 'policyprism-mcp',
        preload: false, // Deferred tool schema discovery (Context Engineering)
        enableTools: ['@all'],
        preloadTools: ['query_experiment_memory', 'generate_synthetic_scenario'],
        requireApprovalForTools: [
          'request_report_publication',
          'commit_recommended_policy'
        ] // Compulsory Tool Approval checkpoint
      }
    ],
    skills: [
      { name: 'regulatory-robustness-audit', preload: false },
      { name: 'circuit-breaker-microstructure', preload: false }
    ],
    config: {
      iterationLimit: 16,
      dynamicSubAgents: { enabled: true },
      memory: { enabled: true },
      contextManagement: {
        compaction: { enabled: true },
        largeToolResponse: { enabled: true }
      },
      sandbox: {
        enabled: true,
        fileDownloads: true
      }
    }
  };
}

export async function probeTrueForgeRuntime() {
  const cfg = getTrueForgeConfig();
  const client = createTrueForgeSdkClient();
  const spec = buildPolicyPrismTrueForgeAgentSpec();

  try {
    // Use official SDK agents.list() against TrueForge /api/v1/agents
    const page = await client.agents.list({}, { timeoutInSeconds: 2, maxRetries: 0 });
    const registeredAgents = page?.data?.length ?? 0;

    let mcpServersCount = null;
    try {
      const mcpList = await client.mcpServers.list({ timeoutInSeconds: 2, maxRetries: 0 });
      mcpServersCount = mcpList?.data?.length ?? null;
    } catch {
      mcpServersCount = null;
    }

    let configuredModels = [];
    try {
      const modelsResp = await client.fetch('/api/v1/models', { method: 'GET' }, { timeoutInSeconds: 2, maxRetries: 0 });
      if (modelsResp.ok) {
        const modelsJson = await modelsResp.json();
        configuredModels = (modelsJson?.data || []).map((m) => m.name).filter(Boolean);
      }
    } catch {
      configuredModels = [];
    }

    const activeSpec = buildPolicyPrismTrueForgeAgentSpec({
      modelName: configuredModels.includes('google-gemini/gemini-3-5-flash')
        ? 'google-gemini/gemini-3-5-flash'
        : configuredModels[0] || spec.model.name
    });

    return {
      sdkInstalled: true,
      sdkPackage: cfg.sdkPackage,
      clientClassVerified:
        typeof client.sessions?.create === 'function' &&
        typeof client.sessions?.createTurnEvents === 'function' &&
        typeof client.agents?.create === 'function' &&
        typeof client.mcpServers?.listTools === 'function' &&
        typeof client.skills?.list === 'function',
      baseUrl: cfg.baseUrl,
      daemonReachable: true,
      liveTurnReady: configuredModels.length > 0,
      configuredModelsCount: configuredModels.length,
      configuredModelsPreview: configuredModels.slice(0, 6),
      executionMode: 'TRUEFORGE_DAEMON_CONNECTED',
      registeredAgentsCount: registeredAgents,
      registeredMcpServersCount: mcpServersCount,
      mcpServerEndpoint: cfg.mcpEndpoint,
      agentSpecPreview: activeSpec
    };
  } catch (err) {
    return {
      sdkInstalled: true,
      sdkPackage: cfg.sdkPackage,
      clientClassVerified:
        typeof client.sessions?.create === 'function' &&
        typeof client.sessions?.createTurnEvents === 'function' &&
        typeof client.agents?.create === 'function' &&
        typeof client.mcpServers?.listTools === 'function' &&
        typeof client.skills?.list === 'function',
      baseUrl: cfg.baseUrl,
      daemonReachable: false,
      executionMode: 'EMBEDDED_MCP_AND_TRUEFORGE_SDK_SPEC',
      daemonNotice: `TrueForge daemon (${cfg.baseUrl}) unreachable (${err?.message || 'offline'}); running via embedded MCP server + TrueForge SDK spec-compliant harness.`,
      mcpServerEndpoint: cfg.mcpEndpoint,
      agentSpecPreview: spec
    };
  }
}

// Forward human approval decisions to a live paused TrueForge session turn when bound
registerTrueForgeApprovalNotifier(async (tfx, approvalDecision) => {
  if (!tfx?.sessionId || !tfx?.turnId || !tfx?.toolCallId) return;
  try {
    const client = createTrueForgeSdkClient();
    await client.sessions.createTurnEvents(tfx.sessionId, tfx.turnId, {
      events: [
        {
          type: 'user.tool_approval',
          threadId: tfx.threadId || tfx.turnId,
          toolCallId: tfx.toolCallId,
          approval: approvalDecision // { status: "allow" } | { status: "deny", reason: "..." }
        }
      ]
    });
  } catch {
    // Non-fatal if TrueForge session already closed
  }
});

// Executes a genuine live TrueForge session + turn against the connected model provider (e.g. google-gemini/gemini-3-5-flash)
// with dynamicSubAgents and contextManagement enabled. Returns real sessionId, turnId, subAgentThreads, and token metrics.
export async function executeTrueForgeLiveTurn({
  instructions = 'You are the PolicyPrism Autonomous Regulatory Analyst. Cite only provided simulation metrics and never invent numbers.',
  prompt,
  modelName = null,
  enableSubAgents = true,
  enableContextManagement = true,
  timeoutInSeconds = 40
}) {
  const client = createTrueForgeSdkClient();
  const status = await probeTrueForgeRuntime();
  if (!status.daemonReachable || !status.liveTurnReady) {
    return {
      executed: false,
      reason: status.daemonReachable
        ? 'NO_MODEL_PROVIDER_CONFIGURED_IN_TRUEFORGE'
        : 'TRUEFORGE_DAEMON_OFFLINE'
    };
  }

  const chosenModel =
    modelName ||
    (status.configuredModelsPreview?.includes('google-gemini/gemini-3-5-flash')
      ? 'google-gemini/gemini-3-5-flash'
      : status.configuredModelsPreview?.[0]) ||
    'google-gemini/gemini-3-5-flash';

  const sessionResp = await client.sessions.create(
    {
      agent: {
        spec: {
          model: { type: 'fixed', name: chosenModel },
          instructions,
          config: {
            iterationLimit: 6,
            dynamicSubAgents: { enabled: enableSubAgents },
            contextManagement: enableContextManagement
              ? { compaction: { enabled: true }, largeToolResponse: { enabled: true } }
              : undefined
          }
        }
      },
      metadata: {
        application: 'PolicyPrism',
        team: 'AURA'
      }
    },
    { timeoutInSeconds }
  );

  const sessionId = sessionResp?.data?.id;
  if (!sessionId) {
    return { executed: false, reason: 'TRUEFORGE_SESSION_CREATE_FAILED' };
  }

  const stream = await client.sessions.createTurnStream(
    sessionId,
    {
      input: [{ type: 'user.message', content: prompt }]
    },
    { timeoutInSeconds }
  );

  let turnId = null;
  let outputText = '';
  let usageMetrics = null;
  const subAgentThreads = new Set();

  for await (const ev of stream) {
    if (ev.turnId && !turnId) turnId = ev.turnId;
    if (ev.type === 'thread.created' && ev.id) {
      subAgentThreads.add(ev.id);
    }
    if (ev.type === 'turn.done') {
      outputText = ev.state?.output?.content || outputText;
      usageMetrics = ev.state?.metrics || null;
    }
  }

  return {
    executed: true,
    sessionId,
    turnId,
    modelName: chosenModel,
    subAgentThreadsSpawned: Array.from(subAgentThreads),
    outputText,
    metrics: usageMetrics
  };
}
