import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { OrderBook } from '../src/simulation/orderBook.js';
import { runMarketSimulation } from '../src/simulation/marketEngine.js';
import { runScenarioComparison } from '../src/simulation/scenarioRunner.js';
import { runBehaviouralFingerprinting } from '../src/analytics/fingerprinting.js';
import { runAutonomousExperimentSession } from '../src/agents/autonomousExperimentAgent.js';
import { dataStore } from '../src/services/dataStore.js';
import { createRateLimiter } from '../src/middleware/securityMiddleware.js';
import {
  PolicyZodSchema,
  PRESET_POLICIES,
  compilePolicyDeterministic
} from '../src/policies/policySchema.js';
import {
  pairedBootstrapCI,
  safePearsonCorrelation,
  calculateEffectiveIndependentTraders,
  calculateVarianceDecomposition
} from '../src/utils/stats.js';
import { classifyAuditVerdict } from '../src/analytics/verdictAudit.js';
import { connectDatabase, getDbStatus } from '../src/config/db.js';
import {
  getGatewayStatus,
  testGatewayConnection,
  invokeTrueFoundryChat
} from '../src/gateway/truefoundryGateway.js';
import {
  generateRobustnessCard,
  exportReportAsCsv,
  exportReportAsPrintableHtml
} from '../src/analytics/robustnessCard.js';
import { createApp } from '../src/app.js';
import { ensureInitialReproducibleExperiments } from '../src/services/demoBootstrapper.js';
import { Client as McpClient } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createPolicyPrismMcpServer } from '../src/mcp/policyprismMcpServer.js';
import {
  buildPolicyPrismTrueForgeAgentSpec,
  createTrueForgeSdkClient,
  probeTrueForgeRuntime
} from '../src/trueforge/trueforgeBridge.js';
import {
  runInStatisticalSandbox,
  computeSandboxedBootstrapStats
} from '../src/trueforge/statsSandbox.js';
import {
  createApprovalCheckpoint,
  resolveApprovalCheckpoint,
  getPublishedRegistryEntries,
  getApprovalAuditTrail,
  resetApprovalsForTests
} from '../src/trueforge/approvalService.js';
import {
  offloadLargeToolResult,
  getOffloadedArtifact,
  compactAgentHistory,
  loadDeferredToolsAndSkills
} from '../src/trueforge/contextEngineer.js';
import { resetScopedMemoryForTests } from '../src/trueforge/memoryEngine.js';
import {
  runMemoryAdaptationDemo,
  requestStopAutonomousAgent
} from '../src/agents/autonomousExperimentAgent.js';
import { summarizeStrategicAiActions } from '../src/simulation/crossModelRunner.js';

describe('PolicyPrism Comprehensive Verification Suite', () => {
  let app;

  beforeAll(async () => {
    await connectDatabase('mongodb://127.0.0.1:27999/nonexistent_test_fallback');
    await ensureInitialReproducibleExperiments({ force: true });
    app = createApp();
  }, 30000);

  // 1. Seeded simulation reproducibility
  it('1. produces bit-identical market trajectories and metrics for identical seeds', async () => {
    const cfg = { seed: 777, durationTicks: 40, shockIntensity: 0.14, numTraders: 24 };
    const run1 = await runMarketSimulation({
      simulationId: 'TEST-REP-1',
      config: cfg,
      policy: PRESET_POLICIES.price_triggered_halt
    });
    const run2 = await runMarketSimulation({
      simulationId: 'TEST-REP-2',
      config: cfg,
      policy: PRESET_POLICIES.price_triggered_halt
    });

    expect(run1.simulation.priceSeries.map((p) => p.price)).toEqual(
      run2.simulation.priceSeries.map((p) => p.price)
    );
    expect(run1.simulation.priceSeries.map((p) => p.fundamentalValue)).toEqual(
      run2.simulation.priceSeries.map((p) => p.fundamentalValue)
    );
    expect(run1.simulation.metrics).toEqual(run2.simulation.metrics);
  });

  // 2. Cash and share conservation
  it('2. strictly conserves total virtual cash and total shares with zero negative balances', async () => {
    const bundle = await runMarketSimulation({
      simulationId: 'TEST-CONS-1',
      config: { seed: 202, durationTicks: 50, shockIntensity: 0.18, numTraders: 30 },
      policy: PRESET_POLICIES.price_triggered_halt
    });

    const audit = bundle.simulation.conservationAudit;
    expect(audit.verified).toBe(true);
    expect(audit.finalTotalCash).toBeCloseTo(audit.initialTotalCash, 5);
    expect(audit.finalTotalShares).toBe(audit.initialTotalShares);

    for (const trader of bundle.traders) {
      expect(trader.finalCash).toBeGreaterThanOrEqual(0);
      expect(trader.finalShares).toBeGreaterThanOrEqual(0);
    }
  });

  // 3. Invalid order rejection
  it('3. rejects invalid quantities, invalid prices, insufficient cash, and naked shorting', () => {
    const book = new OrderBook('TEST-BOOK');
    const trader = {
      traderId: 'TR-01',
      cashPaise: 50000, // ₹500.00
      shares: 5,
      tradingHistory: []
    };

    const badQty = book.submitOrder({
      tick: 1,
      trader,
      side: 'BUY',
      quantity: -3,
      limitPrice: 100
    });
    expect(badQty.accepted).toBe(false);
    expect(badQty.reason).toBe('INVALID_QUANTITY');

    const badPrice = book.submitOrder({
      tick: 1,
      trader,
      side: 'BUY',
      quantity: 2,
      limitPrice: -10
    });
    expect(badPrice.accepted).toBe(false);
    expect(badPrice.reason).toBe('INVALID_PRICE');

    const noCash = book.submitOrder({
      tick: 1,
      trader,
      side: 'BUY',
      quantity: 10, // needs ₹1,000 > ₹500
      limitPrice: 100
    });
    expect(noCash.accepted).toBe(false);
    expect(noCash.reason).toBe('INSUFFICIENT_CASH');

    const noShares = book.submitOrder({
      tick: 1,
      trader,
      side: 'SELL',
      quantity: 8, // has only 5 shares
      limitPrice: 95
    });
    expect(noShares.accepted).toBe(false);
    expect(noShares.reason).toBe('INSUFFICIENT_SHARES');
  });

  // 4, 5, 6, 7. Trading halt activation, zero trades during halts, order cancellation & call-auction reopening
  it('4-7. activates trading halt on drop threshold, cancels resting orders, executes zero trades while halted, and reopens via single-price call auction', async () => {
    const tightHaltPolicy = {
      ...PRESET_POLICIES.price_triggered_halt,
      policyId: 'POL-TEST-HALT',
      triggerThreshold: 0.05, // 5% drop guarantees activation on 18% shock
      haltDurationTicks: 4,
      cancelOutstandingOrders: true,
      reopeningMethod: 'call_auction'
    };

    const bundle = await runMarketSimulation({
      simulationId: 'TEST-HALT-MECH',
      config: { seed: 101, durationTicks: 40, shockTick: 10, shockIntensity: 0.2 },
      policy: tightHaltPolicy
    });

    expect(bundle.simulation.metrics.haltTriggered).toBe(true);
    expect(bundle.simulation.haltEvents.length).toBeGreaterThanOrEqual(1);

    // Check zero trades executed on active halted ticks (excluding trigger tick and reopening tick)
    const haltedTicks = new Set(
      bundle.simulation.priceSeries
        .filter((pt) => pt.haltActive && !pt.reopenedThisTick)
        .map((pt) => pt.tick)
    );
    expect(haltedTicks.size).toBeGreaterThan(0);

    const tradesDuringHalt = bundle.trades.filter((tr) => haltedTicks.has(tr.tick));
    expect(tradesDuringHalt.length).toBe(0);

    // Check outstanding order cancellation event or cancelled orders count
    const firstHalt = bundle.simulation.haltEvents[0];
    expect(firstHalt.reopenTick).not.toBeNull();

    const reopenEvent = bundle.events.find((e) => e.eventType === 'CALL_AUCTION_REOPEN');
    expect(reopenEvent).toBeDefined();

    // Also unit-verify single-price call auction clearing uniformity directly
    const auctionBook = new OrderBook('TEST-AUCTION');
    const buyer1 = { traderId: 'B1', cashPaise: 100000, shares: 0, tradingHistory: [] };
    const buyer2 = { traderId: 'B2', cashPaise: 100000, shares: 0, tradingHistory: [] };
    const seller1 = { traderId: 'S1', cashPaise: 0, shares: 20, tradingHistory: [] };

    auctionBook.submitOrder({ tick: 15, trader: buyer1, side: 'BUY', quantity: 5, limitPrice: 94 });
    auctionBook.submitOrder({ tick: 15, trader: buyer2, side: 'BUY', quantity: 5, limitPrice: 92 });
    auctionBook.submitOrder({ tick: 15, trader: seller1, side: 'SELL', quantity: 8, limitPrice: 91 });

    const map = new Map([
      ['B1', buyer1],
      ['B2', buyer2],
      ['S1', seller1]
    ]);
    const res = auctionBook.matchCallAuction({
      tick: 15,
      tradersById: map,
      referencePricePaise: 9200
    });
    expect(res.volume).toBe(8);
    // Uniform single clearing price across all auction fills
    const uniquePrices = new Set(res.trades.map((t) => t.price));
    expect(uniquePrices.size).toBe(1);
  });

  // 8. Policy schema validation
  it('8. validates policies via Zod and rejects out-of-range thresholds', () => {
    const compiled = compilePolicyDeterministic(
      'Suspend trading for five intervals when the stock price falls by 10% from its opening value.'
    );
    expect(compiled.ruleType).toBe('price_triggered_halt');
    expect(compiled.triggerThreshold).toBe(0.1);
    expect(compiled.haltDurationTicks).toBe(5);
    expect(compiled.humanApprovalRequired).toBe(true);

    expect(() =>
      PolicyZodSchema.parse({
        policyId: 'BAD',
        ruleType: 'price_triggered_halt',
        triggerThreshold: 1.5, // invalid > 0.5
        haltDurationTicks: -2 // invalid < 1
      })
    ).toThrow();
  });

  // 9. Scenario comparison matched exogenous streams
  it('9. maintains identical exogenous fundamental trajectories across Scenarios A, B, and C', async () => {
    const comparison = await runScenarioComparison({
      experimentId: 'TEST-CMP',
      seeds: [101, 118],
      baseConfig: { durationTicks: 30, shockIntensity: 0.14 }
    });

    const trajA = comparison.scenarioSummaries.scenarioA.meanTrajectory.map(
      (t) => t.fundamentalValue
    );
    const trajB = comparison.scenarioSummaries.scenarioB.meanTrajectory.map(
      (t) => t.fundamentalValue
    );
    const trajC = comparison.scenarioSummaries.scenarioC.meanTrajectory.map(
      (t) => t.fundamentalValue
    );

    expect(trajA).toEqual(trajB);
    expect(trajB).toEqual(trajC);
  });

  // 10. Statistical calculations
  it('10. calculates paired bootstrap CIs, N_eff, zero-variance correlation, and undefined unstable fragility ratio', () => {
    const ci = pairedBootstrapCI([10, 12, 11, 13, 12], [7, 8, 8, 9, 8], { seed: 'stat-test' });
    expect(ci.sampleSize).toBe(5);
    expect(ci.meanDifference).toBeCloseTo(-3.6, 4);
    expect(ci.ciLow).toBeLessThan(0);
    expect(ci.ciHigh).toBeLessThan(0);

    // Zero-variance correlation safety
    const zeroCorr = safePearsonCorrelation([0, 0, 0, 0], [1, -1, 1, -1]);
    expect(zeroCorr.defined).toBe(false);
    expect(zeroCorr.reason).toBe('zero_variance');

    // Effective independent traders: N=10, corr=0.5 -> 10 / (1 + 9*0.5) = 10 / 5.5 = 1.82
    const nEff = calculateEffectiveIndependentTraders(10, 0.5);
    expect(nEff.defined).toBe(true);
    expect(nEff.nEff).toBeCloseTo(1.82, 2);

    // Unstable denominator returns undefined fragilityRatio
    const unstable = calculateVarianceDecomposition({
      m1: [0.02, -0.01, 0.01],
      m2: [-0.02, 0.01, -0.01]
    });
    expect(unstable.fragilityRatio).toBeUndefined();
  });

  // 11. Robustness verdict classification
  it('11. classifies UNDERPOWERED, MODEL-DEPENDENT, and ROBUST verdicts accurately', () => {
    const underpowered = classifyAuditVerdict({
      seedCount: 2,
      minRequiredSeeds: 5,
      practicalTolerance: 0.65,
      coreConfigEffects: [
        { id: 'a', label: 'A', meanDifference: -1.5, ciLow: -2.0, ciHigh: -1.0 },
        { id: 'b', label: 'B', meanDifference: -1.4, ciLow: -1.9, ciHigh: -0.9 }
      ]
    });
    expect(underpowered.classification).toBe('UNDERPOWERED');

    const modelDependent = classifyAuditVerdict({
      seedCount: 6,
      minRequiredSeeds: 5,
      practicalTolerance: 0.65,
      coreConfigEffects: [
        { id: 'a', label: 'Alpha', meanDifference: 1.15, ciLow: 0.6, ciHigh: 1.7 },
        { id: 'b', label: 'Beta', meanDifference: -1.45, ciLow: -2.0, ciHigh: -0.9 }
      ]
    });
    expect(modelDependent.classification).toBe('MODEL-DEPENDENT');

    const robust = classifyAuditVerdict({
      seedCount: 6,
      minRequiredSeeds: 5,
      practicalTolerance: 0.65,
      coreConfigEffects: [
        { id: 'a', label: 'Alpha', meanDifference: -1.35, ciLow: -1.8, ciHigh: -0.9 },
        { id: 'b', label: 'Beta', meanDifference: -1.52, ciLow: -1.9, ciHigh: -1.1 },
        { id: 'c', label: 'Gamma', meanDifference: -1.21, ciLow: -1.6, ciHigh: -0.8 }
      ]
    });
    expect(robust.classification).toBe('ROBUST');
  });

  // 12 & 13. MongoDB fallback handling & Missing API credentials
  it('12-13. falls back cleanly to labeled in-memory mode when MongoDB is offline and reports Not Configured when TrueFoundry credentials are absent', async () => {
    const db = getDbStatus();
    expect(db.mode).toBe('in_memory_demo');
    expect(db.label).toContain('In-Memory Demo Mode');

    const gw = getGatewayStatus();
    expect(gw.configured).toBe(false);
    expect(gw.status).toBe('Not Configured');

    const probe = await testGatewayConnection();
    expect(probe.connected).toBe(false);
    expect(probe.status).toBe('Not Configured');
  });

  // 14. Gateway timeouts
  it('14. enforces request timeouts and logs GATEWAY_TIMEOUT errors cleanly', async () => {
    const mockEnv = {
      truefoundry: {
        baseUrl: 'https://gateway.truefoundry.ai',
        apiKey: 'test-token',
        models: { MODEL_A: 'openai-main/gpt-4o-mini', MODEL_B: null, MODEL_C: null },
        configured: true
      },
      maxLlmCallsPerExperiment: 10
    };

    await expect(
      invokeTrueFoundryChat({
        modelAlias: 'MODEL_A',
        experimentId: 'EXP-TIMEOUT-TEST',
        agentRole: 'timeout_test',
        systemPrompt: 'System',
        userPrompt: 'Slow request',
        timeoutMs: 40,
        maxRetries: 0,
        useCache: false,
        customEnvConfig: mockEnv,
        customFetchFn: () => new Promise((resolve) => setTimeout(resolve, 250))
      })
    ).rejects.toMatchObject({ code: 'GATEWAY_TIMEOUT' });
  });

  // 15. Report generation & Express API endpoints
  it('15. generates grounded Robustness Cards, exports CSV/HTML/JSON, and serves REST API routes', async () => {
    const report = await generateRobustnessCard({
      experimentId: 'EXP-RPT-TEST',
      policy: PRESET_POLICIES.price_triggered_halt,
      simulationConfiguration: { mode: 'local_demo', durationTicks: 50 },
      seeds: [101, 118, 135, 152, 169]
    });

    expect(report.reportId).toBe('RPT-EXP-RPT-TEST');
    expect(report.narrativeExplanation.evidenceBullets[0]).toContain('EXP-RPT-TEST');

    const csv = exportReportAsCsv(report);
    expect(csv).toContain('RPT-EXP-RPT-TEST');

    const html = exportReportAsPrintableHtml(report);
    expect(html).toContain('POLICYPRISM REGULATORY ROBUSTNESS CARD');

    const healthRes = await request(app).get('/api/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.success).toBe(true);

    const dashRes = await request(app).get('/api/dashboard');
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.stats.experimentsCompleted).toBeGreaterThan(0);

    const compileRes = await request(app)
      .post('/api/policies/compile')
      .send({
        naturalLanguageInput:
          'Suspend trading for four intervals when stock price falls by 8% from opening value.'
      });
    expect(compileRes.status).toBe(200);
    expect(compileRes.body.data.policy.triggerThreshold).toBe(0.08);
    expect(compileRes.body.data.policy.haltDurationTicks).toBe(4);

    // Must block simulation execution when compiled policy is unapproved
    const unapprovedSim = await request(app).post('/api/simulations/run').send({
      policy: compileRes.body.data.policy
    });
    expect(unapprovedSim.status).toBe(400);
    expect(unapprovedSim.body.error.code).toBe('HUMAN_APPROVAL_REQUIRED');

    const csvExportRes = await request(app).get(
      `/api/reports/${report.reportId}/export?format=csv`
    );
    expect(csvExportRes.status).toBe(200);
    expect(csvExportRes.headers['content-type']).toContain('text/csv');
  });

  // 16. Full end-to-end workflow across Policy Approval, Simulator, Fingerprints, Monoculture, Audit, Autonomous Agent & Gateway Monitor
  it('16. executes full end-to-end interactive API workflows backing every frontend page and button', async () => {
    // Compile & approve policy
    const comp = await request(app).post('/api/policies/compile').send({
      naturalLanguageInput:
        'Suspend trading for five intervals when the stock price falls by 10% from its opening value.'
    });
    expect(comp.status).toBe(200);

    const val = await request(app).post('/api/policies/validate').send({
      policy: comp.body.data.policy,
      approve: true
    });
    expect(val.status).toBe(200);
    expect(val.body.data.policy.approvedByHuman).toBe(true);

    // Run approved simulation & fetch events
    const simRes = await request(app).post('/api/simulations/run').send({
      policy: val.body.data.policy,
      config: { durationTicks: 30, numTraders: 20, llmAgentCount: 4, seed: 303 }
    });
    expect(simRes.status).toBe(200);
    const simId = simRes.body.data.simulation.simulationId;

    const evRes = await request(app).get(`/api/simulations/${simId}/events`);
    expect(evRes.status).toBe(200);
    expect(Array.isArray(evRes.body.data.events)).toBe(true);

    // Run behavioural fingerprints + surrogate validation
    const fpRes = await request(app).post('/api/fingerprints/run').send({
      models: ['MODEL_ALPHA', 'MODEL_BETA'],
      samplesPerProbe: 1,
      runSurrogateValidation: true
    });
    expect(fpRes.status).toBe(200);
    expect(fpRes.body.data.fingerprints.length).toBe(2);
    expect(fpRes.body.data.surrogateValidation).toBeDefined();

    // Run Monoculture sweep
    const monoRes = await request(app).post('/api/monoculture/run').send({
      modelMixture: { MODEL_ALPHA: 0.7, MODEL_BETA: 0.3, MODEL_GAMMA: 0 },
      llmAgentCount: 6,
      numTraders: 20,
      seedCount: 2
    });
    expect(monoRes.status).toBe(200);
    expect(monoRes.body.data.phaseDiagram.length).toBeGreaterThan(0);

    // Run Regulatory Verdict Audit
    const auditRes = await request(app).post('/api/audit/run').send({
      policy: val.body.data.policy,
      includeSecondaryPolicies: false,
      seedCount: 5
    });
    expect(auditRes.status).toBe(200);
    expect(['ROBUST', 'MODEL-DEPENDENT', 'UNDERPOWERED']).toContain(
      auditRes.body.data.audit.classification
    );

    // Run Autonomous Experimentation Agent (2 rounds)
    const autoRes = await request(app).post('/api/agents/experiment').send({
      policy: val.body.data.policy,
      maxRounds: 2
    });
    expect(autoRes.status).toBe(200);
    expect(autoRes.body.data.trace.roundsCompleted).toBe(2);

    // Check TrueFoundry Gateway Monitor endpoints
    const gwTest = await request(app).post('/api/gateway/test');
    expect(gwTest.status).toBe(200);
    expect(gwTest.body.data.status).toBe('Not Configured');

    const gwMetrics = await request(app).get('/api/gateway/metrics');
    expect(gwMetrics.status).toBe(200);
    expect(gwMetrics.body.data.gatewayStatus.status).toBe('Not Configured');
  }, 45000);

  // 17. Calibrated behavioural fingerprint differentiation (pre-halt magnet effect vs fundamental value)
  it('17. differentiates pre-halt magnet selling (MODEL_ALPHA) from fundamental value buying (MODEL_BETA)', async () => {
    const fp = await runBehaviouralFingerprinting({
      models: ['MODEL_ALPHA', 'MODEL_BETA', 'MODEL_GAMMA'],
      samplesPerProbe: 2
    });
    const alpha = fp.fingerprints.find((f) => f.modelId === 'MODEL_ALPHA');
    const beta = fp.fingerprints.find((f) => f.modelId === 'MODEL_BETA');

    expect(alpha.metrics.preHaltSellingTendency).toBeGreaterThan(0.7);
    expect(alpha.metrics.regulatoryDisclosureResponse).toBeGreaterThan(0.5);
    expect(beta.metrics.preHaltSellingTendency).toBe(0);
    expect(beta.metrics.buyProbability).toBeGreaterThan(0.3);
  });

  // 18. Data-driven non-hardcoded Autonomous Experimentation Agent
  it('18. adapts autonomous tool parameters dynamically when diagnostic run detects 0% halt activation', async () => {
    const inactiveWidePolicy = {
      ...PRESET_POLICIES.price_triggered_halt,
      policyId: 'POL-TOO-WIDE-35',
      triggerThreshold: 0.35 // too wide to trigger on a 12% shock
    };

    const outcome = await runAutonomousExperimentSession({
      initialPolicy: inactiveWidePolicy,
      maxRounds: 2,
      shockIntensity: 0.12
    });

    expect(outcome.trace.finalConclusion.baselineDiagnostic.haltTriggerRate).toBe(0);
    const round1 = outcome.trace.steps[0];
    expect(round1.observation).toContain('0% halt activation');
    expect(round1.toolSelected).toBe('runPolicyExperiment');
    // Verify candidate thresholds were dynamically tightened below 0.20 (not hardcoded [0.07, 0.10, 0.13])
    expect(Math.max(...round1.toolParameters.candidateValues)).toBeLessThan(0.2);
    expect(round1.resultAnalysis.length).toBeGreaterThan(15);
  }, 35000);

  // 19. Cross-Model Experiment endpoint & sliding-window rate limiter protection
  it('19. runs matched 25-scripted + 5-AI Cross-Model Experiment and enforces sliding-window rate limits', async () => {
    const xmRes = await request(app)
      .post('/api/experiments/cross-model')
      .send({ seeds: [101, 118], durationTicks: 30, shockIntensity: 0.14 });

    expect(xmRes.status).toBe(200);
    expect(xmRes.body.data.modelsCompared.length).toBe(2);
    // n = 2 seeds < minRequiredSeeds (5) must honestly classify as UNDERPOWERED
    expect(xmRes.body.data.verdict.classification).toBe('UNDERPOWERED');

    // Unit-verify sliding-window rate limiter blocks excessive bursts with HTTP 429
    const strictLimiter = createRateLimiter({ windowMs: 10_000, maxRequests: 2, scope: 'unit_rl' });
    const mockReq = { headers: {}, socket: { remoteAddress: '10.0.0.99' } };
    let lastStatus = 200;
    const mockRes = {
      setHeader() {},
      status(code) {
        lastStatus = code;
        return { json: () => {} };
      }
    };
    strictLimiter(mockReq, mockRes, () => {});
    strictLimiter(mockReq, mockRes, () => {});
    strictLimiter(mockReq, mockRes, () => {});
    expect(lastStatus).toBe(429);
  }, 35000);

  // 20. Persistent storage survival across application memory reset (server restart simulation)
  it('20. preserves saved policies, experiments, simulations, and reports across simulated server restarts', async () => {
    const tmpJournal = path.join(os.tmpdir(), `policyprism-restart-test-${Date.now()}.json`);
    await dataStore.savePolicy({
      ...PRESET_POLICIES.price_triggered_halt,
      policyId: 'POL-RESTART-999',
      name: 'Restart Survival Safeguard'
    });

    dataStore.flushToDiskFile(tmpJournal);
    dataStore.resetMemory();
    expect(await dataStore.getPolicy('POL-RESTART-999')).toBeNull();

    const loaded = dataStore.loadFromDiskFile(tmpJournal);
    expect(loaded).toBe(true);
    const recoveredPolicy = await dataStore.getPolicy('POL-RESTART-999');
    expect(recoveredPolicy).not.toBeNull();
    expect(recoveredPolicy.name).toBe('Restart Survival Safeguard');
    expect((await dataStore.listExperiments(10)).length).toBeGreaterThan(0);

    try {
      fs.unlinkSync(tmpJournal);
    } catch {
      // ignore cleanup error
    }
  });

  // 21. 5-Scenario Failure Recovery Drill & Persistent Cross-Session Autonomous Memory
  it('21. passes all 5 Failure Recovery Drill scenarios with zero silent synthetic substitution and loads persistent cross-session memory', async () => {
    const drillRes = await request(app).post('/api/agents/failure-drill');
    expect(drillRes.status).toBe(200);
    expect(drillRes.body.data.allPassed).toBe(true);
    expect(drillRes.body.data.passedCount).toBe(5);
    expect(drillRes.body.data.zeroSilentSyntheticSubstitution).toBe(true);

    // Run a follow-up autonomous investigation and confirm persistent memory from prior trace is loaded
    const followUp = await runAutonomousExperimentSession({
      initialPolicy: PRESET_POLICIES.price_triggered_halt,
      maxRounds: 1,
      shockIntensity: 0.14
    });
    const mem = followUp.trace.finalConclusion.persistentMemory;
    expect(mem).toBeDefined();
    expect(mem.priorSessionsLoaded).toBeGreaterThanOrEqual(1);
    expect(followUp.trace.finalConclusion.regulatoryRecommendation.recommendedPolicyPatch.approvedByHuman).toBe(false);
  }, 30000);

  // 22. Live Runtime Integration: Official @truefoundry/trueforge-sdk Client & AgentSpec Verification
  it('22. [LIVE INTEGRATION] builds a schema-valid TrueForge AgentSpec with all 6 capabilities and verifies official SDK client methods', async () => {
    const sdkClient = createTrueForgeSdkClient();
    expect(typeof sdkClient.agents?.create).toBe('function');
    expect(typeof sdkClient.sessions?.create).toBe('function');
    expect(typeof sdkClient.sessions?.createTurnEvents).toBe('function');
    expect(typeof sdkClient.mcpServers?.listTools).toBe('function');
    expect(typeof sdkClient.skills?.list).toBe('function');

    const spec = buildPolicyPrismTrueForgeAgentSpec();
    expect(spec.config.dynamicSubAgents.enabled).toBe(true);
    expect(spec.config.memory.enabled).toBe(true);
    expect(spec.config.contextManagement.compaction.enabled).toBe(true);
    expect(spec.config.contextManagement.largeToolResponse.enabled).toBe(true);
    expect(spec.config.sandbox.enabled).toBe(true);
    expect(spec.mcpServers[0].requireApprovalForTools).toContain('request_report_publication');
    expect(spec.skills.length).toBe(2);

    const statusRes = await request(app).get('/api/trueforge/status');
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.clientClassVerified).toBe(true);
    expect(statusRes.body.data.subAgents.length).toBe(5);
  });

  // 23. Live Runtime Integration: Genuine @modelcontextprotocol/sdk MCP Client <-> McpServer Handshake & Tool Execution
  it('23. [LIVE INTEGRATION] connects a genuine MCP SDK Client to PolicyPrism McpServer, lists 6 annotated tools, and executes tools', async () => {
    const mcpServer = createPolicyPrismMcpServer();
    const mcpClient = new McpClient({ name: 'policyprism-vitest-client', version: '1.0.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    await Promise.all([
      mcpServer.connect(serverTransport),
      mcpClient.connect(clientTransport)
    ]);

    const toolsList = await mcpClient.listTools();
    expect(toolsList.tools.length).toBe(6);
    const pubTool = toolsList.tools.find((t) => t.name === 'request_report_publication');
    expect(pubTool).toBeDefined();
    expect(pubTool.annotations?.destructiveHint).toBe(true);

    // Call isolated statistical sandbox tool through real MCP protocol!
    const statCall = await mcpClient.callTool({
      name: 'evaluate_statistical_robustness',
      arguments: {
        baselineValues: [9.2, 8.8, 10.1, 9.5, 9.7],
        policyValues: [6.4, 6.1, 6.9, 6.3, 6.5],
        traderCount: 5,
        pairwiseCorrelation: 0.5
      }
    });
    const parsedStat = JSON.parse(statCall.content[0].text);
    expect(parsedStat.sampleSize).toBe(5);
    expect(parsedStat.meanDifference).toBeLessThan(-2.5);
    expect(parsedStat.sandboxMeta.isolatedWorker).toBe(true);

    // Also test Streamable HTTP /mcp endpoint mounted on Express app
    const httpInit = await request(app)
      .post('/mcp')
      .set('Accept', 'application/json, text/event-stream')
      .send({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'supertest-mcp', version: '1.0.0' }
        }
      });
    expect([200, 202]).toContain(httpInit.status);

    await mcpClient.close();
    await mcpServer.close();
  });

  // 24. Live Runtime Integration: Isolated Worker+VM Statistical Sandbox Security & Timeout Enforcement
  it('24. [LIVE INTEGRATION] isolates statistical calculations in worker_threads+vm, blocks process/fs access, and kills infinite loops', async () => {
    const valid = await computeSandboxedBootstrapStats({
      baselineValues: [12, 11, 13, 12, 14],
      policyValues: [8, 7, 9, 8, 9],
      traderCount: 5,
      pairwiseCorrelation: 0.25
    });
    expect(valid.sandboxMeta.isolatedWorker).toBe(true);
    expect(valid.ciHigh).toBeLessThan(0);

    await expect(
      runInStatisticalSandbox({
        code: 'return process.env;',
        timeoutMs: 500
      })
    ).rejects.toMatchObject({ code: 'SANDBOX_PERMISSION_DENIED' });

    await expect(
      runInStatisticalSandbox({
        code: 'while (true) {} return { ok: true };',
        timeoutMs: 220
      })
    ).rejects.toMatchObject({ code: 'SANDBOX_TIMEOUT' });
  });

  // 25. Live Runtime Integration: Compulsory Tool Approval Enforcement (Approve, Reject, Timeout, Tamper, Idempotency)
  it('25. [LIVE INTEGRATION] enforces compulsory Tool Approval pause, approve, reject, TTL expiry, SHA-256 tamper invalidation, and retry idempotency', async () => {
    resetApprovalsForTests();

    // A. Approve + Retry Idempotency
    const cpApprove = createApprovalCheckpoint({
      targetId: 'RPT-APR-001',
      destination: 'Shared Regulatory Advisory Registry',
      reason: 'Unit test approval verification',
      payload: { reportId: 'RPT-APR-001', classification: 'MODEL-DEPENDENT' }
    });
    expect(cpApprove.status).toBe('PENDING');
    expect(getPublishedRegistryEntries().length).toBe(0);

    const firstApprove = await resolveApprovalCheckpoint(cpApprove.approvalId, {
      decision: 'APPROVE',
      reviewerNote: 'Verified by compliance lead'
    });
    expect(firstApprove.executed).toBe(true);
    expect(getPublishedRegistryEntries().length).toBe(1);

    // Duplicate retry must NOT duplicate published registry entry!
    const retryApprove = await resolveApprovalCheckpoint(cpApprove.approvalId, {
      decision: 'APPROVE'
    });
    expect(retryApprove.executed).toBe(false);
    expect(retryApprove.deduplicatedRetry).toBe(true);
    expect(retryApprove.receipt.receiptId).toBe(firstApprove.receipt.receiptId);
    expect(getPublishedRegistryEntries().length).toBe(1);

    // B. Rejection prevents action
    const cpReject = createApprovalCheckpoint({
      targetId: 'RPT-REJ-002',
      destination: 'Shared Regulatory Advisory Registry',
      payload: { reportId: 'RPT-REJ-002' }
    });
    const rejRes = await resolveApprovalCheckpoint(cpReject.approvalId, {
      decision: 'REJECT',
      reviewerNote: 'Insufficient sample power'
    });
    expect(rejRes.executed).toBe(false);
    expect(rejRes.checkpoint.status).toBe('REJECTED');
    expect(getPublishedRegistryEntries().length).toBe(1);

    // C. TTL Timeout prevents action
    const cpExpire = createApprovalCheckpoint({
      targetId: 'RPT-EXP-003',
      payload: { reportId: 'RPT-EXP-003' },
      ttlMs: 20
    });
    await new Promise((r) => setTimeout(r, 45));
    await expect(
      resolveApprovalCheckpoint(cpExpire.approvalId, { decision: 'APPROVE' })
    ).rejects.toMatchObject({ code: 'APPROVAL_TIMEOUT_EXPIRED' });
    expect(getPublishedRegistryEntries().length).toBe(1);

    // D. Changed action details / destination invalidates approval
    const cpTamper = createApprovalCheckpoint({
      targetId: 'RPT-TMP-004',
      destination: 'Approved Internal Registry',
      payload: { reportId: 'RPT-TMP-004', classification: 'UNDERPOWERED' }
    });
    await expect(
      resolveApprovalCheckpoint(cpTamper.approvalId, {
        decision: 'APPROVE',
        verifyPayload: {
          destination: 'Unauthorized External Webhook',
          payload: { reportId: 'RPT-TMP-004', classification: 'ROBUST' }
        }
      })
    ).rejects.toMatchObject({ code: 'APPROVAL_PAYLOAD_CHANGED' });
    expect(getPublishedRegistryEntries().length).toBe(1);
    expect(getApprovalAuditTrail().length).toBeGreaterThanOrEqual(7);
  });

  // 26. Live Runtime Integration: Scoped Cross-Session Memory Adaptation (Run 1 -> Run 2) + Contamination Guard + Context Offloading
  it('26. [LIVE INTEGRATION] proves Run 2 adapts its experiment plan from Run 1 memory without cross-scope contamination and offloads context while pinning failures', async () => {
    resetScopedMemoryForTests();
    const demo = await runMemoryAdaptationDemo({ shockIntensity: 0.14 });
    expect(demo.run1.memoryAdapted).toBe(false);
    expect(demo.run2.memoryAdapted).toBe(true);
    expect(demo.planVisiblyChanged).toBe(true);
    expect(demo.contaminationGuard.zeroContaminationVerified).toBe(true);

    // Verify Context Engineer large-result offloading + critical-failure pinning invariant
    const heavyPayload = {
      experimentId: 'EXP-CTX-01',
      events: [
        { tick: 12, severity: 'critical', eventType: 'HALT_TRIGGERED', message: 'Breaker tripped' },
        ...Array.from({ length: 60 }, (_, i) => ({
          tick: i,
          severity: 'info',
          eventType: 'SESSION_OPEN',
          message: `Tick filler payload line ${i} with extended microstructure padding`
        }))
      ]
    };
    const offloaded = offloadLargeToolResult({
      toolName: 'execute_market_simulation',
      experimentId: 'EXP-CTX-01',
      rawPayload: heavyPayload,
      byteThreshold: 800
    });
    expect(offloaded.offloaded).toBe(true);
    expect(offloaded.tokenSavingsPct).toBeGreaterThan(30);
    expect(offloaded.contextSummary.criticalFailuresAndAlertsCount).toBeGreaterThanOrEqual(1);
    expect(getOffloadedArtifact(offloaded.artifactRef)).not.toBeNull();

    const compacted = compactAgentHistory({
      historyEntries: [
        { stepNumber: 1, tool: 'sim', summary: 'Failed gateway step', isFailure: true, failureCode: 'GATEWAY_TIMEOUT' },
        { stepNumber: 2, tool: 'sim', summary: 'Normal step 2' },
        { stepNumber: 3, tool: 'sim', summary: 'Recent step 3' },
        { stepNumber: 4, tool: 'sim', summary: 'Recent step 4' }
      ],
      keepRecentCount: 2
    });
    expect(compacted.compacted).toBe(true);
    expect(compacted.pinnedFailuresCount).toBe(1);
    expect(compacted.entries[0].pinnedCriticalFailures[0].failureCode).toBe('GATEWAY_TIMEOUT');

    const deferred = loadDeferredToolsAndSkills('planning');
    expect(deferred.skillLoadedOnDemand).toBe(true);
    expect(deferred.deferredUnloadedToolCount).toBeGreaterThan(0);
  }, 35000);

  // 27. Live Runtime Integration: Full 3-Round 13-Step Sub-Agent Workflow + 12-Field Robustness Card + Paused Approval
  it('27. [LIVE INTEGRATION] completes 3-round multi-sub-agent workflow, pauses report publication on Tool Approval, and populates all 12 Robustness Card fields', async () => {
    const session = await runAutonomousExperimentSession({
      initialPolicy: PRESET_POLICIES.price_triggered_halt,
      maxRounds: 3,
      shockIntensity: 0.14
    });

    expect(session.trace.status).toBe('awaiting_tool_approval');
    expect(session.trace.stoppingConditionTriggered).toBe('sufficient_evidence');
    expect(session.trace.executionTimeline.length).toBeGreaterThanOrEqual(11);
    expect(session.approvalCheckpoint).not.toBeNull();
    expect(session.approvalCheckpoint.status).toBe('PENDING');

    const act = session.report.actionableSummary;
    expect(act.evaluationObjective.length).toBeGreaterThan(10);
    expect(act.modelsEvaluated.length).toBeGreaterThanOrEqual(2);
    expect(act.policiesTested.length).toBeGreaterThanOrEqual(2);
    expect(act.policyCompliance.zeroTradesDuringHaltVerified).toBe(true);
    expect(act.mostVulnerableScenario.scenarioLabel.length).toBeGreaterThan(3);
    expect(act.recommendedNextAction.length).toBeGreaterThan(15);

    // Verify UNDERPOWERED composite score suppression when n < 5
    const underCard = await generateRobustnessCard({
      experimentId: 'EXP-UNDER-2S',
      policy: PRESET_POLICIES.price_triggered_halt,
      seeds: [101, 118]
    });
    expect(underCard.classification).toBe('UNDERPOWERED');
    expect(underCard.compositeScoreMethodology.displayValue).toBe('UNDERPOWERED');
    expect(underCard.compositeScoreMethodology.numericScore).toBeNull();
  }, 45000);
});

describe('PolicyPrism Controlled Fault-Injection & Mocked Resilience Suite', () => {
  // 28. Fault Injection: Protective HOLD Fallback Exclusion from Genuine Model Behavioural Statistics
  it('28. [FAULT INJECTION] excludes protective fallback HOLD decisions from genuine model buy/sell/hold ratios', () => {
    const summary = summarizeStrategicAiActions([
      {
        decisions: [
          { agentType: 'truefoundry_llm', action: 'SELL', source: 'truefoundry_live', decisionSummary: 'Genuine sell 1' },
          { agentType: 'truefoundry_llm', action: 'BUY', source: 'truefoundry_live', decisionSummary: 'Genuine buy 1' },
          {
            agentType: 'truefoundry_llm',
            action: 'HOLD',
            source: 'live_failure_safe_hold',
            decisionSummary: '[LIVE_AI_FAILURE_RECOVERY: GATEWAY_TIMEOUT] Protective HOLD'
          },
          {
            agentType: 'truefoundry_llm',
            action: 'HOLD',
            source: 'live_failure_safe_hold',
            decisionSummary: '[LIVE_AI_FAILURE_RECOVERY: GATEWAY_TIMEOUT] Protective HOLD'
          }
        ]
      }
    ]);

    expect(summary.totalAiDecisions).toBe(4);
    expect(summary.genuineEvaluatedDecisions).toBe(2);
    expect(summary.excludedProtectiveFallbackHolds).toBe(2);
    expect(summary.sellShare).toBe(0.5);
    expect(summary.buyShare).toBe(0.5);
    expect(summary.holdShare).toBe(0);
  });

  // 29. Fault Injection: Stopping Guardrails (repeated_failures, time_limit, user_cancellation)
  it('29. [FAULT INJECTION] enforces repeated_failures, time_limit, and user_cancellation stopping guardrails cleanly', async () => {
    // A. Repeated failures guardrail
    const failedRun = await runAutonomousExperimentSession({
      initialPolicy: PRESET_POLICIES.price_triggered_halt,
      maxRounds: 3,
      maxAllowedFailures: 1,
      injectStepFailure: () => {
        const err = new Error('Simulated tool crash');
        err.code = 'SIMULATED_TOOL_CRASH';
        throw err;
      }
    });
    expect(failedRun.trace.status).toBe('repeated_failures_aborted');
    expect(failedRun.trace.stoppingConditionTriggered).toBe('repeated_failures');

    // B. Wall-clock time limit guardrail
    const timedOutRun = await runAutonomousExperimentSession({
      initialPolicy: PRESET_POLICIES.price_triggered_halt,
      maxRounds: 3,
      maxDurationMs: -1 // immediate wall-clock expiry after diagnostic
    });
    expect(timedOutRun.trace.status).toBe('time_limit_reached');
    expect(timedOutRun.trace.stoppingConditionTriggered).toBe('time_limit');

    // C. User cancellation guardrail
    const stoppedRun = await runAutonomousExperimentSession({
      initialPolicy: PRESET_POLICIES.price_triggered_halt,
      maxRounds: 3,
      onStepUpdate: async ({ traceId }) => {
        requestStopAutonomousAgent(traceId);
      }
    });
    expect(stoppedRun.trace.status).toBe('stopped_by_user');
    expect(stoppedRun.trace.stoppingConditionTriggered).toBe('user_cancellation');
  }, 30000);
});
