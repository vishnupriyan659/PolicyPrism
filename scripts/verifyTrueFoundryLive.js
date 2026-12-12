import {
  getGatewayStatus,
  discoverGatewayModels,
  testGatewayConnection,
  invokeTrueFoundryChat,
  estimateExperimentApiUsage,
  getGatewayMetrics
} from '../server/src/gateway/truefoundryGateway.js';
import { TradingDecisionZodSchema } from '../server/src/agents/tradingAgent.js';

async function verifyLiveTrueFoundry() {
  const status = getGatewayStatus();
  // eslint-disable-next-line no-console
  console.log('\n=== PHASE 1: TRUEFOUNDRY GATEWAY DIAGNOSTIC ===');
  // eslint-disable-next-line no-console
  console.log(JSON.stringify(status, null, 2));

  if (!status.configured) {
    // eslint-disable-next-line no-console
    console.log(
      '\n[ACTION REQUIRED] TrueFoundry credentials are not yet populated in .env.\nConfigure TRUEFOUNDRY_BASE_URL, TRUEFOUNDRY_API_KEY, TRUEFOUNDRY_MODEL_A, and TRUEFOUNDRY_MODEL_B, then re-run: npm.cmd run tfy:verify'
    );
    const discovery = await discoverGatewayModels();
    if (discovery.discovered) {
      // eslint-disable-next-line no-console
      console.log('Discovered accessible models:', discovery.models.slice(0, 15));
    }
    return;
  }

  // 1. Discover available models on the gateway if supported
  const discovery = await discoverGatewayModels();
  // eslint-disable-next-line no-console
  console.log('\n1. Model Catalog Discovery:', {
    discovered: discovery.discovered,
    count: discovery.count || 0,
    distinctFamilies: discovery.distinctFamilies || []
  });

  // 2. Multi-model connectivity & distinct family verification
  const conn = await testGatewayConnection();
  // eslint-disable-next-line no-console
  console.log('\n2. Multi-Model Connectivity Probe:', JSON.stringify(conn, null, 2));

  // 3. Structured Zod output + SHA-256 caching verification (Call 1 live -> Call 2 cached)
  const sys =
    'Respond strictly with JSON matching {"action":"HOLD","quantity":0,"limitPrice":100,"decisionSummary":"Structured probe verified."}';
  const usr = 'Verify structured trading decision schema and deterministic SHA-256 caching.';

  const call1 = await invokeTrueFoundryChat({
    modelAlias: 'MODEL_A',
    experimentId: 'EXP-TFY-VERIFY',
    agentRole: 'schema_verify',
    systemPrompt: sys,
    userPrompt: usr,
    useCache: true,
    jsonMode: true
  });
  const validated = TradingDecisionZodSchema.parse(call1.parsed);

  const call2 = await invokeTrueFoundryChat({
    modelAlias: 'MODEL_A',
    experimentId: 'EXP-TFY-VERIFY',
    agentRole: 'schema_verify',
    systemPrompt: sys,
    userPrompt: usr,
    useCache: true,
    jsonMode: true
  });

  // eslint-disable-next-line no-console
  console.log('\n3. Structured Output & Cache Verification:', {
    zodValidatedAction: validated.action,
    firstCallCacheHit: call1.cacheHit,
    firstCallLatencyMs: call1.latencyMs,
    secondCallCacheHit: call2.cacheHit,
    secondCallLatencyMs: call2.latencyMs
  });

  // 4. Pre-flight API cost estimates for Phase 2 & Phase 3
  // eslint-disable-next-line no-console
  console.log('\n4. Pre-Flight API Usage & Cost Estimates:');
  // eslint-disable-next-line no-console
  console.log(
    'Phase 2 Cross-Model Pilot (2 seeds × 2 models × 3 scenarios):',
    estimateExperimentApiUsage({ workflow: 'cross_model_pilot', seedCount: 2, modelCount: 2 })
  );
  // eslint-disable-next-line no-console
  console.log(
    'Phase 3 Live Autonomous Agent (3 rounds):',
    estimateExperimentApiUsage({ workflow: 'autonomous_agent_live', autonomousRounds: 3 })
  );

  const metrics = await getGatewayMetrics();
  // eslint-disable-next-line no-console
  console.log('\n5. Cumulative Gateway Telemetry:', {
    totalRequests: metrics.totalRequests,
    successfulRequests: metrics.successfulRequests,
    cacheHits: metrics.cacheHits,
    averageLatencyMs: metrics.averageLatencyMs,
    tokenConsumption: metrics.tokenConsumption,
    inferenceCostUsd: metrics.inferenceCostUsd
  });
}

verifyLiveTrueFoundry().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[tfy:verify] Failed:', err);
  process.exit(1);
});
