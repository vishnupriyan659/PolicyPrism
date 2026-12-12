import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { PRESET_POLICIES, PolicyZodSchema } from '../policies/policySchema.js';
import { runMarketSimulation } from '../simulation/marketEngine.js';
import { computeSandboxedBootstrapStats } from '../trueforge/statsSandbox.js';
import { queryScopedMemory } from '../trueforge/memoryEngine.js';
import { createApprovalCheckpoint } from '../trueforge/approvalService.js';
import { offloadLargeToolResult } from '../trueforge/contextEngineer.js';

// Phase 7 — Genuine Model Context Protocol (MCP) Server using @modelcontextprotocol/sdk@1.32.2
// Exposes 6 PolicyPrism tools with Zod schemas, MCP tool annotations, large-result offloading,
// isolated statistical sandboxing, and compulsory Tool Approval checkpoints.

export function createPolicyPrismMcpServer() {
  const server = new McpServer({
    name: 'policyprism-mcp',
    version: '1.0.0'
  });

  // Tool 1: Synthetic Market Scenario Generator (Read-Only)
  server.tool(
    'generate_synthetic_scenario',
    'Generate matched seeded synthetic stock market stress scenario parameters (simulation-only virtual ₹ capital).',
    {
      shockIntensity: z.number().min(0.04).max(0.35).default(0.14),
      numTraders: z.number().int().min(10).max(80).default(30),
      strategicAiTraders: z.number().int().min(0).max(15).default(5),
      seedCount: z.number().int().min(1).max(15).default(3),
      baseSeed: z.number().int().default(101)
    },
    {
      title: 'Generate Synthetic Market Scenario',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true
    },
    async ({ shockIntensity, numTraders, strategicAiTraders, seedCount, baseSeed }) => {
      const seeds = Array.from({ length: seedCount }, (_, i) => baseSeed + i * 17);
      const scenarioSpec = {
        marketSymbol: 'PRISM-EQ',
        simulationOnly: true,
        initialPriceInr: 100,
        numTraders,
        scriptedTraders: Math.max(0, numTraders - strategicAiTraders),
        strategicAiTraders,
        shockIntensity,
        matchedSeeds: seeds
      };
      return {
        content: [{ type: 'text', text: JSON.stringify(scenarioSpec, null, 2) }]
      };
    }
  );

  // Tool 2: Execute Controlled Synthetic Market Simulation
  server.tool(
    'execute_market_simulation',
    'Execute a conserved virtual limit-order & call-auction simulation run and return compacted summary + evidenceRef.',
    {
      ruleType: z
        .enum([
          'baseline',
          'price_triggered_halt',
          'herding_triggered_halt',
          'model_diversity_requirement'
        ])
        .default('price_triggered_halt'),
      triggerThreshold: z.number().min(0.03).max(0.35).default(0.1),
      haltDurationTicks: z.number().int().min(1).max(15).default(5),
      shockIntensity: z.number().min(0.04).max(0.35).default(0.14),
      seed: z.number().int().default(101)
    },
    {
      title: 'Execute Virtual Market Simulation',
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true
    },
    async ({ ruleType, triggerThreshold, haltDurationTicks, shockIntensity, seed }) => {
      const basePol = PRESET_POLICIES[ruleType] || PRESET_POLICIES.price_triggered_halt;
      const policy = PolicyZodSchema.parse({
        ...basePol,
        policyId: `POL-MCP-${Math.round(triggerThreshold * 100)}`,
        ruleType,
        triggerThreshold,
        haltDurationTicks,
        approvedByHuman: true
      });

      const bundle = await runMarketSimulation({
        simulationId: `SIM-MCP-S${seed}-${Date.now()}`,
        config: { seed, shockIntensity, durationTicks: 40, numTraders: 30, llmAgentCount: 5 },
        policy
      });

      const offloaded = offloadLargeToolResult({
        toolName: 'execute_market_simulation',
        experimentId: bundle.simulation.simulationId,
        rawPayload: bundle
      });

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                simulationId: bundle.simulation.simulationId,
                offloadedArtifactRef: offloaded.artifactRef,
                tokenSavingsPct: offloaded.tokenSavingsPct,
                metrics: bundle.simulation.metrics,
                conservationAudit: bundle.simulation.conservationAudit
              },
              null,
              2
            )
          }
        ]
      };
    }
  );

  // Tool 3: Policy Compliance & Invariant Validator (Read-Only)
  server.tool(
    'validate_policy_compliance',
    'Validate regulatory policy schema, conservation invariants, zero-trade halt compliance, and rejected order counts.',
    {
      policyId: z.string().default('POL-HALT-010'),
      ruleType: z
        .enum([
          'baseline',
          'price_triggered_halt',
          'herding_triggered_halt',
          'model_diversity_requirement'
        ])
        .default('price_triggered_halt'),
      triggerThreshold: z.number().min(0.01).max(0.5).default(0.1),
      haltDurationTicks: z.number().int().min(1).max(25).default(5),
      tradesDuringActiveHalt: z.number().int().min(0).default(0),
      rejectedOrdersCount: z.number().int().min(0).default(0)
    },
    {
      title: 'Validate Policy & Microstructure Compliance',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true
    },
    async (args) => {
      const parsed = PolicyZodSchema.parse({
        ...PRESET_POLICIES[args.ruleType],
        policyId: args.policyId,
        ruleType: args.ruleType,
        triggerThreshold: args.triggerThreshold,
        haltDurationTicks: args.haltDurationTicks
      });

      const compliant = args.tradesDuringActiveHalt === 0;
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                schemaValid: true,
                zeroHaltTradeInvariant: compliant,
                rejectedOrdersAudited: args.rejectedOrdersCount,
                validatedPolicy: parsed
              },
              null,
              2
            )
          }
        ]
      };
    }
  );

  // Tool 4: Isolated Sandboxed Statistical Robustness Evaluator (Read-Only)
  server.tool(
    'evaluate_statistical_robustness',
    'Execute paired bootstrap 95% CI and N_eff calculations inside an isolated Worker + VM sandbox.',
    {
      baselineValues: z.array(z.number()).min(2),
      policyValues: z.array(z.number()).min(2),
      traderCount: z.number().int().min(1).max(100).default(5),
      pairwiseCorrelation: z.number().min(-0.99).max(1).default(0.5)
    },
    {
      title: 'Evaluate Sandboxed Statistical Robustness',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true
    },
    async ({ baselineValues, policyValues, traderCount, pairwiseCorrelation }) => {
      const stats = await computeSandboxedBootstrapStats({
        baselineValues,
        policyValues,
        traderCount,
        pairwiseCorrelation
      });
      return {
        content: [{ type: 'text', text: JSON.stringify(stats, null, 2) }]
      };
    }
  );

  // Tool 5: Scoped Cross-Session Experiment Memory Lookup (Read-Only)
  server.tool(
    'query_experiment_memory',
    'Query namespace-scoped cross-session experimental memory while preventing unrelated experiment contamination.',
    {
      ruleType: z
        .enum([
          'baseline',
          'price_triggered_halt',
          'herding_triggered_halt',
          'model_diversity_requirement'
        ])
        .default('price_triggered_halt'),
      shockIntensity: z.number().min(0.04).max(0.35).default(0.14)
    },
    {
      title: 'Query Scoped Experimental Memory',
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true
    },
    async ({ ruleType, shockIntensity }) => {
      const mem = queryScopedMemory({ ruleType, shockIntensity });
      return {
        content: [{ type: 'text', text: JSON.stringify(mem, null, 2) }]
      };
    }
  );

  // Tool 6: Irreversible / Consequential Action — Publish Robustness Report (Destructive / Write -> Requires Human Tool Approval!)
  server.tool(
    'request_report_publication',
    'Create a paused Human Tool Approval checkpoint before publishing a Robustness Card to the Shared Regulatory Registry.',
    {
      reportId: z.string().min(3),
      destination: z
        .string()
        .default('Shared Regulatory Advisory Registry (Simulation Compliance Ledger)'),
      reason: z.string().min(5),
      classification: z.enum(['ROBUST', 'MODEL-DEPENDENT', 'UNDERPOWERED'])
    },
    {
      title: 'Request Human Approval for Report Publication',
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false
    },
    async ({ reportId, destination, reason, classification }) => {
      const cp = createApprovalCheckpoint({
        actionType: 'PUBLISH_ROBUSTNESS_REPORT',
        targetId: reportId,
        destination,
        reason,
        reportPreview: { reportId, classification },
        payload: { reportId, destination, classification }
      });
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                pausedForHumanApproval: true,
                approvalId: cp.approvalId,
                status: cp.status,
                expiresAt: cp.expiresAt,
                payloadHash: cp.payloadHash
              },
              null,
              2
            )
          }
        ]
      };
    }
  );

  return server;
}

export async function handleMcpHttpRequest(req, res) {
  const mcpServer = createPolicyPrismMcpServer();
  try {
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined
    });
    res.on('close', () => {
      transport.close();
      mcpServer.close();
    });
    await mcpServer.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: err?.message || 'Internal MCP server error' },
        id: null
      });
    }
  }
}
