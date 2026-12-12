import { getDbStatus } from '../config/db.js';
import { getEnvConfig } from '../config/env.js';
import {
  PolicyZodSchema,
  MarketConfigZodSchema,
  PRESET_POLICIES
} from '../policies/policySchema.js';
import { compileNaturalLanguagePolicy } from '../agents/policyCompilerAgent.js';
import { createLiveTradingDecisionProvider } from '../agents/tradingAgent.js';
import {
  runAutonomousExperimentSession,
  requestStopAutonomousAgent,
  runMemoryAdaptationDemo
} from '../agents/autonomousExperimentAgent.js';
import { SUB_AGENT_SPECS } from '../agents/subAgents.js';
import { probeTrueForgeRuntime } from '../trueforge/trueforgeBridge.js';
import {
  createApprovalCheckpoint,
  resolveApprovalCheckpoint,
  listApprovalCheckpoints,
  getApprovalAuditTrail,
  getPublishedRegistryEntries
} from '../trueforge/approvalService.js';
import { queryScopedMemory } from '../trueforge/memoryEngine.js';
import { computeSandboxedBootstrapStats } from '../trueforge/statsSandbox.js';
import {
  runFailureRecoveryDrill,
  getLatestFailureDrillReport
} from '../services/failureDrillService.js';
import { runMarketSimulation } from '../simulation/marketEngine.js';
import { runScenarioComparison } from '../simulation/scenarioRunner.js';
import { runCrossModelExperiment } from '../simulation/crossModelRunner.js';
import {
  runBehaviouralFingerprinting,
  BEHAVIOURAL_PROBE_BATTERY
} from '../analytics/fingerprinting.js';
import {
  createSurrogateDecisionProvider,
  validateSurrogateAgainstReference
} from '../analytics/surrogate.js';
import { runMonocultureExperiment } from '../analytics/monoculture.js';
import { runRegulatoryVerdictAudit } from '../analytics/verdictAudit.js';
import {
  generateRobustnessCard,
  exportReportAsCsv,
  exportReportAsPrintableHtml
} from '../analytics/robustnessCard.js';
import {
  getGatewayStatus,
  testGatewayConnection,
  getGatewayMetrics,
  discoverGatewayModels,
  estimateExperimentApiUsage
} from '../gateway/truefoundryGateway.js';
import { dataStore } from '../services/dataStore.js';
import {
  getLatestCachedAnalytics,
  setLatestCachedAnalytics,
  ensureInitialReproducibleExperiments
} from '../services/demoBootstrapper.js';
import { emitSocketEvent } from '../sockets/socketHub.js';
import { SYNTHETIC_MODEL_PROFILES } from '../simulation/traders.js';

function resolveUseLiveLlm(explicitFlag) {
  const gw = getGatewayStatus();
  if (!gw.configured) return false;
  if (typeof explicitFlag === 'boolean') return explicitFlag;
  return !getEnvConfig().demoMode;
}

export const apiController = {
  // GET /api/health
  async getHealth(req, res) {
    const db = getDbStatus();
    const gateway = getGatewayStatus();
    const env = getEnvConfig();
    res.json({
      success: true,
      data: {
        service: 'PolicyPrism Backend API',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
        database: db,
        collectionCounts: dataStore.getCollectionCounts(),
        gateway,
        trueforgeSdk: '@truefoundry/trueforge-sdk@0.189.0',
        mcpEndpoint: '/mcp',
        mode: gateway.configured && !env.demoMode ? 'live_agentic' : 'local_demo'
      }
    });
  },

  // GET /api/dashboard
  async getDashboard(req, res) {
    const [experiments, latestSim, reports, recentDecisions, gatewayMetrics, policies] =
      await Promise.all([
        dataStore.listExperiments(20),
        dataStore.getLatestSimulation(),
        dataStore.listReports(10),
        dataStore.listRecentAgentDecisions(18),
        getGatewayMetrics(),
        dataStore.listPolicies()
      ]);

    const cached = getLatestCachedAnalytics();
    const latestReport = reports[0] || null;
    const latestScenarioExp =
      experiments.find((e) => e.experimentType === 'scenario_comparison') || experiments[0] || null;

    const gateway = gatewayMetrics.gatewayStatus;
    const connectedModelsCount = gateway.configured
      ? gateway.configuredModels.length
      : Object.keys(SYNTHETIC_MODEL_PROFILES).length;

    res.json({
      success: true,
      data: {
        database: getDbStatus(),
        gateway,
        modeLabel: gateway.configured
          ? 'Live Agentic AI Mode (TrueFoundry Connected)'
          : 'Local Demo Mode (Real Market Engine + Labeled Synthetic Profiles)',
        stats: {
          experimentsCompleted: experiments.length,
          virtualTraders: latestSim?.config?.numTraders || 30,
          connectedAiModels: connectedModelsCount,
          connectedModelsSource: gateway.configured
            ? 'TrueFoundry Gateway'
            : 'Synthetic Behavioural Profiles',
          latestRegulatoryVerdict:
            latestReport?.classification || latestScenarioExp?.verdictClassification || 'PENDING',
          marketVolatilityPct: latestSim?.metrics?.realizedVolatilityPct ?? 0,
          herdingPeakIndex: latestSim?.metrics?.herdingIndexPeak ?? 0,
          effectiveIndependentTraders:
            cached.monoculture?.selectedMetrics?.effectiveIndependentTraders ??
            latestSim?.metrics?.effectiveIndependentTraders ??
            null,
          simulationStatus: latestSim ? 'Ready / Completed Run Available' : 'Idle'
        },
        latestSimulation: latestSim,
        latestScenarioComparison: latestScenarioExp?.scenarioResults || null,
        latestReport,
        monocultureSummary: cached.monoculture || null,
        auditSummary: cached.audit || null,
        recentExperiments: experiments.slice(0, 8),
        recentAgentActivity: recentDecisions,
        pendingApprovalsCount: listApprovalCheckpoints().filter((c) => c.status === 'PENDING').length,
        publishedReportsCount: getPublishedRegistryEntries().length,
        subAgentRosterCount: SUB_AGENT_SPECS.length,
        presetPolicies: PRESET_POLICIES,
        savedPolicies: policies.slice(0, 10)
      }
    });
  },

  // GET /api/policies
  async listPolicies(req, res) {
    const saved = await dataStore.listPolicies();
    res.json({
      success: true,
      data: {
        presets: PRESET_POLICIES,
        policies: saved
      }
    });
  },

  // POST /api/policies/compile
  async compilePolicy(req, res, next) {
    try {
      const { naturalLanguageInput, preferLive = true } = req.body || {};
      const compiled = await compileNaturalLanguagePolicy(naturalLanguageInput, { preferLive });
      await dataStore.savePolicy(compiled.policy);
      res.json({
        success: true,
        data: compiled
      });
    } catch (err) {
      next(err);
    }
  },

  // POST /api/policies/validate
  async validatePolicy(req, res, next) {
    try {
      const candidate = req.body?.policy || req.body || {};
      const parsed = PolicyZodSchema.parse(candidate);
      if (req.body?.approve === true) {
        parsed.approvedByHuman = true;
        parsed.approvedAt = new Date().toISOString();
      }
      const saved = await dataStore.savePolicy(parsed);
      res.json({
        success: true,
        data: {
          valid: true,
          policy: saved
        }
      });
    } catch (err) {
      next(err);
    }
  },

  // POST /api/simulations/run
  async runSimulation(req, res, next) {
    try {
      const {
        policy = PRESET_POLICIES.price_triggered_halt,
        config = {},
        useSurrogate = false,
        streamDelayMs = 0
      } = req.body || {};
      const useLiveLlm = resolveUseLiveLlm(req.body?.useLiveLlm);

      const validPolicy = PolicyZodSchema.parse({
        ...PRESET_POLICIES.baseline,
        ...policy
      });

      if (validPolicy.humanApprovalRequired && validPolicy.approvedByHuman === false) {
        const err = new Error(
          'Human regulatory approval is required before executing this compiled policy in the sandbox.'
        );
        err.statusCode = 400;
        err.code = 'HUMAN_APPROVAL_REQUIRED';
        throw err;
      }

      const validConfig = MarketConfigZodSchema.parse({ ...config, useLiveLlm });
      const gateway = getGatewayStatus();
      const simulationId = `SIM-${Date.now()}`;

      let agentExecutionMode = 'synthetic_profile';
      let aiDecisionProvider = null;

      if (useSurrogate) {
        const fps = await dataStore.listFingerprints();
        const fpMap = Object.fromEntries(fps.map((f) => [f.modelId, f]));
        agentExecutionMode = 'surrogate';
        aiDecisionProvider = createSurrogateDecisionProvider(fpMap);
      } else if (useLiveLlm && gateway.configured) {
        agentExecutionMode = 'truefoundry_llm';
        aiDecisionProvider = createLiveTradingDecisionProvider();
      } else if (validConfig.llmAgentCount === 0) {
        agentExecutionMode = 'scripted';
      }

      emitSocketEvent('simulation:started', {
        simulationId,
        policy: validPolicy,
        config: validConfig,
        agentExecutionMode
      });

      const delay = Math.max(0, Math.min(250, Number(streamDelayMs) || 0));
      const bundle = await runMarketSimulation({
        simulationId,
        scenarioKey: validPolicy.ruleType,
        config: validConfig,
        policy: validPolicy,
        agentExecutionMode,
        aiDecisionProvider,
        onTick: async (tickPoint) => {
          emitSocketEvent('simulation:tick', {
            simulationId,
            tickPoint
          });
          if (delay > 0) {
            await new Promise((r) => setTimeout(r, delay));
          }
        }
      });

      await dataStore.saveSimulationBundle(bundle);
      await dataStore.saveExperiment({
        experimentId: `EXP-${simulationId}`,
        title: `Market Simulation — ${validPolicy.name}`,
        experimentType: 'single_simulation',
        mode: agentExecutionMode === 'truefoundry_llm' ? 'live_agentic' : 'local_demo',
        status: 'completed',
        marketConfig: validConfig,
        policiesTested: [validPolicy],
        seeds: [validConfig.seed],
        modelsTested: Object.keys(validConfig.modelMixture || { MODEL_ALPHA: 1 }),
        summaryMetrics: bundle.simulation.metrics,
        verdictClassification: 'UNDERPOWERED'
      });

      emitSocketEvent('simulation:completed', {
        simulationId,
        metrics: bundle.simulation.metrics
      });

      res.json({
        success: true,
        data: {
          simulation: bundle.simulation,
          traders: bundle.traders,
          events: bundle.events,
          decisions: bundle.decisions.slice(-60),
          trades: bundle.trades.slice(-80)
        }
      });
    } catch (err) {
      next(err);
    }
  },

  // GET /api/simulations/:id
  async getSimulation(req, res, next) {
    try {
      const sim =
        req.params.id === 'latest'
          ? await dataStore.getLatestSimulation()
          : await dataStore.getSimulation(req.params.id);
      if (!sim) {
        const err = new Error(`Simulation ${req.params.id} not found.`);
        err.code = 'NOT_FOUND';
        throw err;
      }
      res.json({ success: true, data: sim });
    } catch (err) {
      next(err);
    }
  },

  // GET /api/simulations/:id/events
  async getSimulationEvents(req, res, next) {
    try {
      const targetId =
        req.params.id === 'latest'
          ? (await dataStore.getLatestSimulation())?.simulationId
          : req.params.id;
      if (!targetId) {
        return res.json({ success: true, data: { events: [], decisions: [], trades: [] } });
      }
      const evData = await dataStore.getSimulationEvents(targetId);
      res.json({ success: true, data: { simulationId: targetId, ...evData } });
    } catch (err) {
      next(err);
    }
  },

  // POST /api/experiments/compare
  async compareScenarios(req, res, next) {
    try {
      const {
        config = {},
        customPolicy = null,
        includeDiversityScenario = true,
        seeds = null
      } = req.body || {};
      const useLiveLlm = resolveUseLiveLlm(req.body?.useLiveLlm);

      const gateway = getGatewayStatus();
      const isLive = Boolean(useLiveLlm && gateway.configured);
      const experimentId = `EXP-CMP-${Date.now()}`;

      let parsedCustomPolicy = null;
      if (customPolicy) {
        parsedCustomPolicy = PolicyZodSchema.parse({
          ...PRESET_POLICIES.price_triggered_halt,
          ...customPolicy
        });
      }

      const comparison = await runScenarioComparison({
        experimentId,
        baseConfig: config,
        customPolicyB: parsedCustomPolicy,
        includeDiversityScenario,
        seeds,
        agentExecutionMode: isLive ? 'truefoundry_llm' : 'synthetic_profile',
        aiDecisionProvider: isLive ? createLiveTradingDecisionProvider() : null,
        onProgress: (prog) => emitSocketEvent('experiment:progress', prog)
      });

      // Persist first seed bundle of each scenario for replay & inspection
      for (const bundle of comparison.bundles.slice(0, 4)) {
        await dataStore.saveSimulationBundle(bundle);
      }

      const testedPolicy = parsedCustomPolicy || PRESET_POLICIES.price_triggered_halt;
      const report = await generateRobustnessCard({
        experimentId,
        policy: testedPolicy,
        simulationConfiguration: comparison.config,
        modelsTested: Object.keys(comparison.config.modelMixture || { MODEL_ALPHA: 1 }),
        seeds: comparison.seeds,
        scenarioComparison: comparison,
        preferLiveReporter: isLive
      });

      const expDoc = await dataStore.saveExperiment({
        experimentId,
        title: `Scenario Comparison — ${testedPolicy.name}`,
        experimentType: 'scenario_comparison',
        mode: isLive ? 'live_agentic' : 'local_demo',
        status: 'completed',
        marketConfig: comparison.config,
        policiesTested: [
          PRESET_POLICIES.baseline,
          testedPolicy,
          PRESET_POLICIES.herding_triggered_halt
        ],
        seeds: comparison.seeds,
        modelsTested: Object.keys(comparison.config.modelMixture || { MODEL_ALPHA: 1 }),
        summaryMetrics: {
          baselineDeviation:
            comparison.scenarioSummaries.scenarioA.primaryMetrics.meanAbsPriceDeviation,
          policyDeviation:
            comparison.scenarioSummaries.scenarioB.primaryMetrics.meanAbsPriceDeviation,
          herdingHaltDeviation:
            comparison.scenarioSummaries.scenarioC.primaryMetrics.meanAbsPriceDeviation,
          pairedEffect:
            comparison.pairedComparisons.scenarioB.absPriceDeviationEffect.meanDifference
        },
        scenarioResults: {
          scenarioSummaries: comparison.scenarioSummaries,
          pairedComparisons: comparison.pairedComparisons,
          combinedChartSeries: comparison.combinedChartSeries
        },
        verdictClassification: report.classification,
        reportId: report.reportId
      });

      res.json({
        success: true,
        data: {
          experiment: expDoc,
          scenarioSummaries: comparison.scenarioSummaries,
          pairedComparisons: comparison.pairedComparisons,
          combinedChartSeries: comparison.combinedChartSeries,
          report
        }
      });
    } catch (err) {
      next(err);
    }
  },

  // POST /api/experiments/cross-model
  async runCrossModel(req, res, next) {
    try {
      const env = getEnvConfig();
      const gateway = getGatewayStatus();
      const defaultLive = gateway.configured && !env.demoMode;
      const {
        seeds = [101, 118],
        durationTicks = 40,
        shockIntensity = 0.14,
        preferLive = defaultLive,
        customPolicy = null
      } = req.body || {};

      let parsedCustomPolicy = null;
      if (customPolicy) {
        parsedCustomPolicy = PolicyZodSchema.parse({
          ...PRESET_POLICIES.price_triggered_halt,
          ...customPolicy
        });
      }

      const result = await runCrossModelExperiment({
        seeds,
        durationTicks,
        shockIntensity,
        preferLive,
        customPolicyB: parsedCustomPolicy
      });

      res.json({
        success: true,
        data: result
      });
    } catch (err) {
      next(err);
    }
  },

  // GET /api/experiments
  async listExperiments(req, res) {
    const experiments = await dataStore.listExperiments(50);
    res.json({ success: true, data: experiments });
  },

  // GET /api/experiments/:id
  async getExperiment(req, res, next) {
    try {
      const exp = await dataStore.getExperiment(req.params.id);
      if (!exp) {
        const err = new Error(`Experiment ${req.params.id} not found.`);
        err.code = 'NOT_FOUND';
        throw err;
      }
      const report = exp.reportId ? await dataStore.getReport(exp.reportId) : null;
      res.json({ success: true, data: { experiment: exp, report } });
    } catch (err) {
      next(err);
    }
  },

  // GET /api/fingerprints
  async listFingerprints(req, res) {
    const fps = await dataStore.listFingerprints();
    const cached = getLatestCachedAnalytics();
    res.json({
      success: true,
      data: {
        probeBattery: BEHAVIOURAL_PROBE_BATTERY,
        fingerprints: fps,
        latestSurrogateValidation: cached.surrogateValidation
      }
    });
  },

  // POST /api/fingerprints/run
  async runFingerprints(req, res, next) {
    try {
      const useLiveLlm = resolveUseLiveLlm(req.body?.useLiveLlm);
      const {
        models = useLiveLlm
          ? ['MODEL_A', 'MODEL_B', 'MODEL_C']
          : ['MODEL_ALPHA', 'MODEL_BETA', 'MODEL_GAMMA'],
        samplesPerProbe = 2,
        runSurrogateValidation = true
      } = req.body || {};

      const result = await runBehaviouralFingerprinting({
        models,
        samplesPerProbe,
        useLiveLlm
      });

      let surrogateValidation = null;
      if (runSurrogateValidation && result.fingerprints.length > 0) {
        const gateway = getGatewayStatus();
        const isLive = Boolean(useLiveLlm && gateway.configured);
        surrogateValidation = await validateSurrogateAgainstReference({
          fingerprint: result.fingerprints[0],
          referenceDecisionProvider: isLive ? createLiveTradingDecisionProvider() : null,
          referenceModeLabel: isLive
            ? `TrueFoundry Live (${result.fingerprints[0].modelId})`
            : `Synthetic Reference (${result.fingerprints[0].modelId})`
        });
        result.fingerprints[0].surrogateValidation = surrogateValidation;
        await dataStore.saveFingerprint(result.fingerprints[0]);
        setLatestCachedAnalytics({ surrogateValidation });
      }

      await dataStore.saveExperiment({
        experimentId: `EXP-FP-${Date.now()}`,
        title: `Behavioural Fingerprinting (${models.length} models × ${BEHAVIOURAL_PROBE_BATTERY.length} probes)`,
        experimentType: 'behavioural_fingerprint',
        mode: result.sourceMode === 'truefoundry_live' ? 'live_agentic' : 'local_demo',
        status: 'completed',
        seeds: [505],
        modelsTested: models,
        summaryMetrics: {
          probeCount: result.probeBatterySize,
          samplesPerProbe: result.samplesPerProbe,
          surrogateAgreement: surrogateValidation?.agreement ?? null
        },
        verdictClassification: 'PENDING'
      });

      res.json({
        success: true,
        data: {
          ...result,
          probeBattery: BEHAVIOURAL_PROBE_BATTERY,
          surrogateValidation
        }
      });
    } catch (err) {
      next(err);
    }
  },

  // GET /api/monoculture/latest
  async getLatestMonoculture(req, res) {
    const cached = getLatestCachedAnalytics();
    res.json({ success: true, data: cached.monoculture });
  },

  // POST /api/monoculture/run
  async runMonoculture(req, res, next) {
    try {
      const {
        modelMixture = { MODEL_ALPHA: 1.0, MODEL_BETA: 0, MODEL_GAMMA: 0 },
        policy = PRESET_POLICIES.price_triggered_halt,
        llmAgentCount = 10,
        numTraders = 30,
        shockIntensity = 0.14,
        seedCount = 3,
        populationMode = 'synthetic_profile'
      } = req.body || {};

      const validPolicy = PolicyZodSchema.parse({
        ...PRESET_POLICIES.price_triggered_halt,
        ...policy
      });

      const seeds = Array.from({ length: Math.max(2, Math.min(10, Number(seedCount) || 3)) }, (_, i) => 101 + i * 17);
      const gateway = getGatewayStatus();

      let actualMode = populationMode;
      let provider = null;
      if (populationMode === 'truefoundry_llm') {
        if (gateway.configured) {
          provider = createLiveTradingDecisionProvider();
        } else {
          actualMode = 'synthetic_profile';
        }
      } else if (populationMode === 'surrogate') {
        const fps = await dataStore.listFingerprints();
        const fpMap = Object.fromEntries(fps.map((f) => [f.modelId, f]));
        provider = createSurrogateDecisionProvider(fpMap);
      }

      const result = await runMonocultureExperiment({
        modelMixture,
        policy: validPolicy,
        llmAgentCount: Math.max(3, Math.min(20, Number(llmAgentCount) || 10)),
        numTraders: Math.max(12, Math.min(80, Number(numTraders) || 30)),
        shockIntensity: Number(shockIntensity) || 0.14,
        seeds,
        populationMode: actualMode,
        aiDecisionProvider: provider
      });

      setLatestCachedAnalytics({ monoculture: result });

      await dataStore.saveExperiment({
        experimentId: result.experimentId,
        title: `Monoculture Dial Sweep — ${validPolicy.name}`,
        experimentType: 'monoculture_sweep',
        mode: actualMode === 'truefoundry_llm' ? 'live_agentic' : 'local_demo',
        status: 'completed',
        marketConfig: { modelMixture: result.selectedMixture, llmAgentCount, shockIntensity },
        policiesTested: [validPolicy],
        seeds,
        modelsTested: Object.keys(result.selectedMixture),
        summaryMetrics: result.selectedMetrics,
        verdictClassification: seeds.length < 5 ? 'UNDERPOWERED' : 'MODEL-DEPENDENT'
      });

      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },

  // GET /api/audit/latest
  async getLatestAudit(req, res) {
    const cached = getLatestCachedAnalytics();
    res.json({ success: true, data: cached.audit });
  },

  // POST /api/audit/run
  async runAudit(req, res, next) {
    try {
      const {
        policy = PRESET_POLICIES.price_triggered_halt,
        includeSecondaryPolicies = true,
        seedCount = 5,
        practicalTolerance = 0.65,
        minRequiredSeeds = 5,
        shockIntensity = 0.14
      } = req.body || {};
      const useLiveLlm = resolveUseLiveLlm(req.body?.useLiveLlm);

      const validPolicy = PolicyZodSchema.parse({
        ...PRESET_POLICIES.price_triggered_halt,
        ...policy
      });

      const audit = await runRegulatoryVerdictAudit({
        primaryPolicy: validPolicy,
        includeSecondaryPolicies,
        seedCount: Number(seedCount) || 5,
        practicalTolerance: Number(practicalTolerance) || 0.65,
        minRequiredSeeds: Number(minRequiredSeeds) || 5,
        shockIntensity: Number(shockIntensity) || 0.14,
        useLiveLlm
      });

      setLatestCachedAnalytics({ audit });

      const report = await generateRobustnessCard({
        experimentId: audit.experimentId,
        policy: validPolicy,
        simulationConfiguration: {
          mode: audit.mode,
          shockIntensity,
          practicalTolerance,
          minRequiredSeeds
        },
        modelsTested: audit.modelDisagreement.testedModels.map((m) => m.label),
        seeds: audit.seeds,
        auditResult: audit,
        monocultureResult: getLatestCachedAnalytics().monoculture,
        surrogateValidation: getLatestCachedAnalytics().surrogateValidation,
        preferLiveReporter: useLiveLlm
      });

      res.json({
        success: true,
        data: {
          audit,
          report
        }
      });
    } catch (err) {
      next(err);
    }
  },

  // GET /api/agents/traces
  async listAgentTraces(req, res) {
    const traces = await dataStore.listTraces(15);
    res.json({ success: true, data: traces });
  },

  // POST /api/agents/experiment
  async runAutonomousAgent(req, res, next) {
    try {
      const {
        policy = PRESET_POLICIES.price_triggered_halt,
        maxRounds = 3
      } = req.body || {};
      const useLiveLlm = resolveUseLiveLlm(req.body?.useLiveLlm);

      const validPolicy = PolicyZodSchema.parse({
        ...PRESET_POLICIES.price_triggered_halt,
        ...policy
      });

      const outcome = await runAutonomousExperimentSession({
        initialPolicy: validPolicy,
        maxRounds,
        useLiveLlm,
        onStepUpdate: async (payload) => {
          emitSocketEvent('autonomous:step', payload);
        }
      });

      if (outcome.audit) {
        setLatestCachedAnalytics({ audit: outcome.audit });
      }

      res.json({ success: true, data: outcome });
    } catch (err) {
      next(err);
    }
  },

  // POST /api/agents/stop
  async stopAutonomousAgent(req, res) {
    const traceId = req.body?.traceId || 'ALL';
    requestStopAutonomousAgent(traceId);
    res.json({
      success: true,
      data: { stopped: true, traceId }
    });
  },

  // GET /api/agents/failure-drill
  async getFailureDrill(req, res) {
    const existing = getLatestFailureDrillReport() || (await runFailureRecoveryDrill());
    res.json({ success: true, data: existing });
  },

  // POST /api/agents/failure-drill
  async executeFailureDrill(req, res, next) {
    try {
      const report = await runFailureRecoveryDrill();
      res.json({ success: true, data: report });
    } catch (err) {
      next(err);
    }
  },

  // GET /api/reports
  async listReports(req, res) {
    const reports = await dataStore.listReports(30);
    res.json({ success: true, data: reports });
  },

  // GET /api/reports/:id
  async getReport(req, res, next) {
    try {
      let report = null;
      if (req.params.id === 'latest') {
        const list = await dataStore.listReports(1);
        report = list[0] || null;
      } else {
        report = await dataStore.getReport(req.params.id);
      }
      if (!report) {
        const err = new Error(`Robustness report ${req.params.id} not found.`);
        err.code = 'NOT_FOUND';
        throw err;
      }
      res.json({ success: true, data: report });
    } catch (err) {
      next(err);
    }
  },

  // GET /api/reports/:id/export
  async exportReport(req, res, next) {
    try {
      const format = String(req.query.format || 'json').toLowerCase();
      let report = null;
      if (req.params.id === 'latest') {
        const list = await dataStore.listReports(1);
        report = list[0] || null;
      } else {
        report = await dataStore.getReport(req.params.id);
      }
      if (!report) {
        const err = new Error(`Robustness report ${req.params.id} not found.`);
        err.code = 'NOT_FOUND';
        throw err;
      }

      if (format === 'csv') {
        const csv = exportReportAsCsv(report);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${report.reportId}.csv"`
        );
        return res.send(csv);
      }

      if (format === 'html' || format === 'pdf') {
        const html = exportReportAsPrintableHtml(report);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.send(html);
      }

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${report.reportId}.json"`
      );
      return res.send(JSON.stringify(report, null, 2));
    } catch (err) {
      next(err);
    }
  },

  // GET /api/gateway/status
  async getGatewayStatusEndpoint(req, res) {
    res.json({ success: true, data: getGatewayStatus() });
  },

  // POST /api/gateway/test
  async testGatewayEndpoint(req, res) {
    const testResult = await testGatewayConnection();
    res.json({ success: true, data: testResult });
  },

  // GET /api/gateway/metrics
  async getGatewayMetricsEndpoint(req, res) {
    const metrics = await getGatewayMetrics();
    res.json({ success: true, data: metrics });
  },

  // GET /api/gateway/models
  async discoverModelsEndpoint(req, res) {
    const discovery = await discoverGatewayModels();
    res.json({ success: true, data: discovery });
  },

  // POST /api/gateway/estimate
  async estimateGatewayUsageEndpoint(req, res) {
    const estimate = estimateExperimentApiUsage(req.body || {});
    res.json({ success: true, data: estimate });
  },

  // POST /api/demo/run
  async runGuidedDemoExperiment(req, res, next) {
    try {
      const summary = await ensureInitialReproducibleExperiments({ force: true });
      res.json({
        success: true,
        data: summary
      });
    } catch (err) {
      next(err);
    }
  },

  // GET /api/trueforge/status
  async getTrueForgeStatusEndpoint(req, res, next) {
    try {
      const status = await probeTrueForgeRuntime();
      res.json({
        success: true,
        data: {
          ...status,
          subAgents: SUB_AGENT_SPECS,
          capabilitiesImplemented: [
            'Tool Approval (Compulsory)',
            'Sub-Agents (5 Specialised Agents)',
            'Scoped Cross-Session Memory',
            'Context Engineering (Offloading, Failure-Pinned Compaction, Deferred Skills)',
            'MCP Tools (/mcp Streamable HTTP + stdio) & SKILL.md Packs',
            'Isolated Worker+VM Statistical Sandbox'
          ]
        }
      });
    } catch (err) {
      next(err);
    }
  },

  // GET /api/approvals
  async listApprovalsEndpoint(req, res) {
    res.json({
      success: true,
      data: {
        checkpoints: listApprovalCheckpoints(),
        publishedRegistry: getPublishedRegistryEntries(),
        auditLog: getApprovalAuditTrail()
      }
    });
  },

  // GET /api/approvals/audit
  async getApprovalAuditEndpoint(req, res) {
    res.json({ success: true, data: getApprovalAuditTrail() });
  },

  // GET /api/approvals/published
  async getPublishedRegistryEndpoint(req, res) {
    res.json({ success: true, data: getPublishedRegistryEntries() });
  },

  // POST /api/approvals/request
  async requestApprovalEndpoint(req, res, next) {
    try {
      const {
        reportId,
        destination = 'Shared Regulatory Advisory Registry (Simulated Compliance Ledger)',
        reason = 'Human regulatory review required before publishing certified Robustness Card.',
        ttlMs = 300000
      } = req.body || {};

      let report = null;
      if (reportId) {
        report = await dataStore.getReport(reportId);
      } else {
        const list = await dataStore.listReports(1);
        report = list[0] || null;
      }

      const targetId = report?.reportId || reportId || `RPT-MANUAL-${Date.now()}`;
      const checkpoint = createApprovalCheckpoint({
        actionType: 'PUBLISH_ROBUSTNESS_REPORT',
        targetId,
        proposedAction: `Publish Robustness Card ${targetId} (${report?.classification || 'UNCLASSIFIED'}) to ${destination}`,
        destination,
        reason,
        reportPreview: report
          ? {
              reportId: report.reportId,
              experimentId: report.experimentId,
              policyId: report.policy?.policyId,
              policyName: report.policy?.name,
              classification: report.classification,
              seedCount: report.seedCount,
              meanDeviationChange: report.primaryMetrics?.meanDeviationChange,
              crossModelEffectRange: report.modelDisagreement?.crossModelEffectRange,
              recommendedNextAction: report.actionableSummary?.recommendedNextAction
            }
          : { reportId: targetId },
        consequences:
          'Publishes certified regulatory verdict to the Shared Regulatory Advisory Registry and locks an immutable audit receipt.',
        payload: {
          reportId: targetId,
          destination,
          classification: report?.classification || 'UNDERPOWERED'
        },
        ttlMs
      });

      emitSocketEvent('approval:requested', checkpoint);
      res.json({ success: true, data: checkpoint });
    } catch (err) {
      next(err);
    }
  },

  // POST /api/approvals/:id/resolve
  async resolveApprovalEndpoint(req, res, next) {
    try {
      const { decision, reviewerNote = '', verifyPayload = null } = req.body || {};
      const result = await resolveApprovalCheckpoint(req.params.id, {
        decision,
        reviewerNote,
        verifyPayload
      });
      emitSocketEvent('approval:resolved', result);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },

  // GET /api/memory
  async queryScopedMemoryEndpoint(req, res) {
    const ruleType = String(req.query.ruleType || 'price_triggered_halt');
    const shockIntensity = Number(req.query.shockIntensity || 0.14);
    res.json({
      success: true,
      data: queryScopedMemory({ ruleType, shockIntensity })
    });
  },

  // POST /api/memory/demo-adaptation
  async runMemoryAdaptationEndpoint(req, res, next) {
    try {
      const shockIntensity = Number(req.body?.shockIntensity || 0.14);
      const demo = await runMemoryAdaptationDemo({ shockIntensity });
      res.json({ success: true, data: demo });
    } catch (err) {
      next(err);
    }
  },

  // POST /api/sandbox/evaluate
  async evaluateSandboxStatsEndpoint(req, res, next) {
    try {
      const stats = await computeSandboxedBootstrapStats(req.body || {});
      res.json({ success: true, data: stats });
    } catch (err) {
      next(err);
    }
  }
};
