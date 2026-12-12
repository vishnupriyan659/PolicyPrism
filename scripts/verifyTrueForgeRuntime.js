import { TrueForge } from '@truefoundry/trueforge-sdk';
import { buildPolicyPrismTrueForgeAgentSpec } from '../server/src/trueforge/trueforgeBridge.js';

const TRUEFORGE_URL = process.env.TRUEFORGE_BASE_URL || 'http://localhost:8790';
const POLICYPRISM_URL = process.env.POLICYPRISM_URL || 'http://127.0.0.1:5000';

async function main() {
  const client = new TrueForge({
    baseUrl: TRUEFORGE_URL,
    token: process.env.TRUEFORGE_API_KEY || 'standalone-local-dev',
    timeoutInSeconds: 10,
    maxRetries: 0
  });

  const evidence = {
    verifiedAt: new Date().toISOString(),
    trueforgeBaseUrl: TRUEFORGE_URL,
    sdkPackage: '@truefoundry/trueforge-sdk@0.189.0',
    steps: {}
  };

  // 1. Check server connectivity, capabilities & model catalog
  try {
    const [agentsPage, mcpPage, capResp, modelsResp] = await Promise.all([
      client.agents.list(),
      client.mcpServers.list(),
      client.fetch('/api/v1/capabilities', { method: 'GET' }),
      client.fetch('/api/v1/models', { method: 'GET' })
    ]);
    evidence.steps.daemonConnectivity = {
      ok: true,
      existingAgentsCount: agentsPage?.data?.length ?? 0,
      existingMcpServersCount: mcpPage?.data?.length ?? 0,
      capabilities: await capResp.json(),
      configuredModelsInTrueForge: await modelsResp.json()
    };
  } catch (err) {
    evidence.steps.daemonConnectivity = { ok: false, error: err?.message || String(err) };
    console.log(JSON.stringify(evidence, null, 2));
    process.exit(1);
  }

  // 2. Register Remote MCP Server (`policyprism-mcp` -> `http://127.0.0.1:5000/mcp`) in TrueForge
  try {
    const mcpRegResp = await client.fetch('/api/v1/settings/mcp-servers', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        manifest: {
          type: 'remote',
          name: 'policyprism-mcp',
          url: `${POLICYPRISM_URL}/mcp`,
          description:
            'PolicyPrism financial regulatory stress-testing & robustness audit MCP server (6 tools).'
        }
      })
    });
    const mcpBody = await mcpRegResp.text();
    evidence.steps.mcpRegistration = {
      status: mcpRegResp.status,
      ok: mcpRegResp.ok,
      responsePreview: mcpBody.slice(0, 350)
    };
  } catch (err) {
    evidence.steps.mcpRegistration = { ok: false, error: err?.message };
  }

  // 3. Verify TrueForge Daemon live-fetches tools from PolicyPrism `/mcp` endpoint!
  try {
    const tools = await client.mcpServers.listTools('policyprism-mcp');
    const toolList = tools?.tools || tools?.data || [];
    evidence.steps.trueforgeMcpToolsDiscovery = {
      ok: true,
      toolsCount: toolList.length,
      toolNames: toolList.map((t) => t.name)
    };
  } catch (err) {
    evidence.steps.trueforgeMcpToolsDiscovery = {
      ok: false,
      status: err?.statusCode || null,
      error: err?.message || String(err)
    };
  }

  // 4. Create or reuse a named Agent in TrueForge Registry
  const spec = buildPolicyPrismTrueForgeAgentSpec();
  const safeSpecForStandalone = {
    model: spec.model,
    instructions: spec.instructions,
    mcpServers: evidence.steps.trueforgeMcpToolsDiscovery?.ok ? spec.mcpServers : [],
    skills: [], // Standalone Windows disables Skills because LocalSandboxProvider requires macOS/Linux
    config: {
      iterationLimit: spec.config.iterationLimit,
      dynamicSubAgents: spec.config.dynamicSubAgents,
      memory: { enabled: false }, // Test TrueForge session & turn without external memory provider first
      contextManagement: spec.config.contextManagement,
      sandbox: { enabled: false, fileDownloads: false }
    }
  };

  try {
    const agentName = 'policyprism-regulatory-auditor';
    const existing = await client.agents.list({ agent_name: agentName });
    const found = (existing?.data || []).find((a) => a.name === agentName);
    if (found) {
      evidence.steps.agentRegistry = {
        ok: true,
        action: 'reused_existing',
        agentId: found.id,
        name: found.name
      };
    } else {
      const created = await client.agents.create({
        name: agentName,
        description: 'PolicyPrism Autonomous Regulatory Robustness Orchestrator',
        manifest: safeSpecForStandalone
      });
      evidence.steps.agentRegistry = {
        ok: true,
        action: 'created',
        agentId: created?.agent?.id || created?.data?.id || created?.id,
        name: agentName
      };
    }
  } catch (err) {
    evidence.steps.agentRegistry = {
      ok: false,
      status: err?.statusCode || null,
      error: err?.message || String(err)
    };
  }

  // 5. Create a genuine TrueForge Session (with real sessionId!)
  let createdSessionId = null;
  try {
    const sessionResp = await client.sessions.create({
      agent: {
        spec: safeSpecForStandalone
      },
      metadata: {
        project: 'PolicyPrism',
        team: 'AURA',
        hackathon: 'code-relay-5.0'
      }
    });
    createdSessionId = sessionResp?.session?.id || sessionResp?.data?.id || sessionResp?.id || null;
    evidence.steps.createSession = {
      ok: Boolean(createdSessionId),
      sessionId: createdSessionId,
      rawKeys: Object.keys(sessionResp || {})
    };
  } catch (err) {
    evidence.steps.createSession = {
      ok: false,
      status: err?.statusCode || null,
      error: err?.message || String(err)
    };
  }

  // 6. Attempt a genuine Turn Execution inside the TrueForge Session
  if (createdSessionId) {
    try {
      const turnResp = await client.fetch(`/api/v1/sessions/${createdSessionId}/turns`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stream: false,
          input: [
            {
              type: 'user.message',
              content: 'Use generate_synthetic_scenario with shockIntensity=0.14 and return the result.'
            }
          ]
        })
      });
      const turnText = await turnResp.text();
      evidence.steps.executeTurn = {
        httpStatus: turnResp.status,
        ok: turnResp.ok,
        responsePreview: turnText.slice(0, 600)
      };

      if (turnResp.ok) {
        await new Promise((r) => setTimeout(r, 3000));
        const turnsPage = await client.sessions.listTurns(createdSessionId);
        const eventsPage = await client.sessions.listEvents(createdSessionId);
        evidence.steps.sessionTurnsAndEvents = {
          turnsCount: turnsPage?.data?.length ?? 0,
          latestTurnState: turnsPage?.data?.[0]?.state || null,
          eventsCount: eventsPage?.data?.length ?? 0,
          events: (eventsPage?.data || []).slice(0, 10)
        };
      }
    } catch (err) {
      evidence.steps.executeTurn = {
        ok: false,
        error: err?.message || String(err)
      };
    }
  }

  // 7. Verify PolicyPrism backend `/api/trueforge/status` sees the live daemon
  try {
    const ppResp = await fetch(`${POLICYPRISM_URL}/api/trueforge/status`);
    const ppJson = await ppResp.json();
    evidence.steps.policyprismBridgeStatus = {
      daemonReachable: ppJson?.data?.daemonReachable,
      executionMode: ppJson?.data?.executionMode,
      registeredAgentsCount: ppJson?.data?.registeredAgentsCount
    };
  } catch (err) {
    evidence.steps.policyprismBridgeStatus = { ok: false, error: err?.message };
  }

  console.log(JSON.stringify(evidence, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
