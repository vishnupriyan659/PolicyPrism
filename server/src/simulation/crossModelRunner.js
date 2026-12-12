import { PRESET_POLICIES } from '../policies/policySchema.js';
import { runScenarioComparison } from './scenarioRunner.js';
import {
  getGatewayStatus,
  resolveModelIdentifier,
  detectModelFamily,
  parseProviderAndModel
} from '../gateway/truefoundryGateway.js';
import { createLiveTradingDecisionProvider } from '../agents/tradingAgent.js';
import { classifyAuditVerdict } from '../analytics/verdictAudit.js';
import { generateRobustnessCard } from '../analytics/robustnessCard.js';
import { dataStore } from '../services/dataStore.js';
import { roundNum, safeMean } from '../utils/stats.js';

// Phase 2 — Genuine Cross-Model Experimentation Runner
// Controlled setup:
// - Initial stock price: ₹100
// - 30 virtual traders (25 scripted + 5 strategic AI traders)
// - At least two genuine LLMs (from distinct model families when configured)
// - Scenarios A (Baseline), B (Price Halt), and C (Herding Halt) with identical seeds & starting conditions
// - Tracks all 9 required microstructure & policy dimensions + 4-tier provenance separation

export function summarizeStrategicAiActions(bundles) {
  let buy = 0;
  let sell = 0;
  let hold = 0;
  let cancel = 0;
  let protectiveFallbackHolds = 0;
  let liveCalls = 0;
  let cachedCalls = 0;

  for (const b of bundles) {
    for (const d of b.decisions || []) {
      if (d.agentType === 'scripted') continue;

      const isProtectiveFallback =
        d.source === 'live_failure_safe_hold' ||
        String(d.decisionSummary || '').startsWith('[LIVE_AI_FAILURE_RECOVERY');

      // Phase 8 Integrity Rule: Exclude protective fallback HOLD decisions from genuine
      // model-performance behavioural statistics so gateway faults never distort buy/sell/hold ratios!
      if (isProtectiveFallback) {
        protectiveFallbackHolds += 1;
        continue;
      }

      if (d.action === 'BUY') buy += 1;
      else if (d.action === 'SELL') sell += 1;
      else if (d.action === 'CANCEL') cancel += 1;
      else hold += 1;

      if (d.agentType === 'truefoundry_llm') {
        if (d.cacheHit) cachedCalls += 1;
        else liveCalls += 1;
      }
    }
  }
  const genuineTotal = buy + sell + hold + cancel;
  const denom = Math.max(1, genuineTotal);
  return {
    totalAiDecisions: genuineTotal + protectiveFallbackHolds,
    genuineEvaluatedDecisions: genuineTotal,
    excludedProtectiveFallbackHolds: protectiveFallbackHolds,
    fallbackExcludedFromStats: true,
    buyShare: genuineTotal > 0 ? roundNum(buy / denom, 3) : null,
    sellShare: genuineTotal > 0 ? roundNum(sell / denom, 3) : null,
    holdShare: genuineTotal > 0 ? roundNum(hold / denom, 3) : null,
    cancelShare: genuineTotal > 0 ? roundNum(cancel / denom, 3) : null,
    uncachedLiveCalls: liveCalls,
    cachedCalls
  };
}

function summarizeFullDimensions(bundles, scenarioSummaries, pairedComparisons) {
  const byScenario = {};
  for (const scKey of ['scenarioA', 'scenarioB', 'scenarioC']) {
    const scBundles = bundles.filter((b) => b.simulation.scenarioKey === scKey);
    const sims = scBundles.map((b) => b.simulation);
    const scSum = scenarioSummaries[scKey];
    const behaviour = summarizeStrategicAiActions(scBundles);

    const meanCorr = roundNum(
      safeMean(sims.map((s) => s.metrics.pairwiseOrderCorrelation || 0)),
      4
    );
    const meanNEff = roundNum(
      safeMean(sims.map((s) => s.metrics.effectiveIndependentTraders || 5)),
      2
    );

    byScenario[scKey] = {
      label: scSum.label,
      priceVolatilityPct: scSum.secondaryMetrics.meanVolatilityPct,
      maxDrawdownPct: scSum.secondaryMetrics.meanMaxDrawdownPct,
      retailInvestorPnl: scSum.primaryMetrics.meanRetailInvestorPnl,
      tradingBehaviour: behaviour,
      preHaltSellingPressure: scSum.secondaryMetrics.meanPreHaltSellingPressure,
      circuitBreakerActivationRate: scSum.secondaryMetrics.haltTriggerRate,
      marketRecoveryPct: scSum.secondaryMetrics.meanPostReopeningRecoveryPct,
      behaviouralCorrelation: {
        pairwiseOrderCorrelation: meanCorr,
        effectiveIndependentAiTraders: meanNEff
      },
      policyEffectiveness:
        scKey === 'scenarioA'
          ? { vsBaselineDeviationDelta: 0, vsBaselineRetailPnlDelta: 0 }
          : {
              vsBaselineDeviationDelta:
                pairedComparisons[scKey]?.absPriceDeviationEffect?.meanDifference ?? null,
              deviation95CI: [
                pairedComparisons[scKey]?.absPriceDeviationEffect?.ciLow ?? null,
                pairedComparisons[scKey]?.absPriceDeviationEffect?.ciHigh ?? null
              ],
              vsBaselineRetailPnlDelta:
                pairedComparisons[scKey]?.retailPnlEffect?.meanDifference ?? null
            }
    };
  }
  return byScenario;
}

export async function runCrossModelExperiment({
  seeds = [101, 118],
  durationTicks = 40,
  shockTick = 14,
  shockIntensity = 0.14,
  preferLive = true,
  useCache = true,
  customPolicyB = null,
  minRequiredSeeds = 5
} = {}) {
  const experimentId = `EXP-XMODEL-${Date.now()}`;
  const gateway = getGatewayStatus();
  const isLive = Boolean(preferLive && gateway.configured);
  const liveProvider = isLive ? createLiveTradingDecisionProvider({ useCache }) : null;

  const modelAResolved = resolveModelIdentifier('MODEL_A');
  const modelBResolved = resolveModelIdentifier('MODEL_B');

  const formatLiveLabel = (rawId) => {
    const parsed = parseProviderAndModel(rawId);
    if (parsed.provider === 'trueforge') return `TrueForge (${parsed.modelId})`;
    if (parsed.provider === 'groq') return `Groq Direct (${parsed.modelId})`;
    return `TrueFoundry (${parsed.modelId})`;
  };

  const modelCohorts = [
    {
      cohortKey: 'MODEL_A',
      modelAlias: isLive ? 'MODEL_A' : 'MODEL_ALPHA',
      modelIdentifier: isLive ? modelAResolved.identifier : 'MODEL_ALPHA',
      modelFamily: isLive ? detectModelFamily(modelAResolved.identifier) : 'synthetic_alpha',
      displayLabel: isLive
        ? formatLiveLabel(modelAResolved.identifier)
        : 'Sentinel-Alpha (Synthetic Substitute)'
    },
    {
      cohortKey: 'MODEL_B',
      modelAlias: isLive ? 'MODEL_B' : 'MODEL_BETA',
      modelIdentifier: isLive
        ? modelBResolved.identifier || modelAResolved.identifier
        : 'MODEL_BETA',
      modelFamily: isLive
        ? detectModelFamily(modelBResolved.identifier || modelAResolved.identifier)
        : 'synthetic_beta',
      displayLabel: isLive
        ? formatLiveLabel(modelBResolved.identifier || modelAResolved.identifier)
        : 'Equilibrium-Beta (Synthetic Substitute)'
    }
  ];

  const resultsByModel = {};
  const savedSimulationIds = [];
  let totalUncachedLiveCalls = 0;
  let totalCachedLiveCalls = 0;

  for (const cohort of modelCohorts) {
    const comp = await runScenarioComparison({
      experimentId: `${experimentId}-${cohort.cohortKey}`,
      baseConfig: {
        initialPrice: 100,
        numTraders: 30,
        llmAgentCount: 5, // 25 scripted + 5 strategic AI traders
        durationTicks,
        shockTick,
        shockIntensity,
        modelMixture: { [cohort.modelAlias]: 1.0 },
        useLiveLlm: isLive
      },
      customPolicyB: customPolicyB || PRESET_POLICIES.price_triggered_halt,
      includeDiversityScenario: false,
      seeds,
      agentExecutionMode: isLive ? 'truefoundry_llm' : 'synthetic_profile',
      aiDecisionProvider: liveProvider
    });

    for (const bundle of comp.bundles.slice(0, 3)) {
      await dataStore.saveSimulationBundle(bundle);
      savedSimulationIds.push(bundle.simulation.simulationId);
    }

    const detailedDimensions = summarizeFullDimensions(
      comp.bundles,
      comp.scenarioSummaries,
      comp.pairedComparisons
    );

    for (const sc of Object.values(detailedDimensions)) {
      totalUncachedLiveCalls += sc.tradingBehaviour.uncachedLiveCalls;
      totalCachedLiveCalls += sc.tradingBehaviour.cachedCalls;
    }

    resultsByModel[cohort.cohortKey] = {
      cohortKey: cohort.cohortKey,
      modelIdentifier: cohort.modelIdentifier,
      modelFamily: cohort.modelFamily,
      displayLabel: cohort.displayLabel,
      executionMode: isLive ? 'truefoundry_llm' : 'synthetic_profile',
      dimensionsByScenario: detailedDimensions,
      scenarioSummaries: comp.scenarioSummaries,
      pairedComparisons: comp.pairedComparisons,
      combinedChartSeries: comp.combinedChartSeries
    };
  }

  let provenanceType = 'SYNTHETIC';
  if (isLive) {
    provenanceType =
      totalUncachedLiveCalls > 0 && totalCachedLiveCalls === 0
        ? 'LIVE_AI'
        : totalUncachedLiveCalls > 0
          ? 'LIVE_AI'
          : 'CACHED_LIVE_AI';
  }

  const effBModelA =
    resultsByModel.MODEL_A.pairedComparisons.scenarioB.absPriceDeviationEffect;
  const effBModelB =
    resultsByModel.MODEL_B.pairedComparisons.scenarioB.absPriceDeviationEffect;

  const effCModelA =
    resultsByModel.MODEL_A.pairedComparisons.scenarioC.absPriceDeviationEffect;
  const effCModelB =
    resultsByModel.MODEL_B.pairedComparisons.scenarioC.absPriceDeviationEffect;

  const spreadScenarioB = roundNum(
    Math.abs((effBModelA.meanDifference || 0) - (effBModelB.meanDifference || 0)),
    4
  );
  const signFlipScenarioB =
    (effBModelA.meanDifference < -0.25 && effBModelB.meanDifference > 0.25) ||
    (effBModelA.meanDifference > 0.25 && effBModelB.meanDifference < -0.25);

  const verdictObj = classifyAuditVerdict({
    seedCount: seeds.length,
    minRequiredSeeds,
    practicalTolerance: 0.65,
    coreConfigEffects: [
      {
        id: 'MODEL_A',
        label: modelCohorts[0].displayLabel,
        meanDifference: effBModelA.meanDifference,
        ciLow: effBModelA.ciLow,
        ciHigh: effBModelA.ciHigh
      },
      {
        id: 'MODEL_B',
        label: modelCohorts[1].displayLabel,
        meanDifference: effBModelB.meanDifference,
        ciLow: effBModelB.ciLow,
        ciHigh: effBModelB.ciHigh
      }
    ]
  });

  // Pilot power assessment: estimate whether additional seeds are needed
  const pooledStd = Math.max(
    0.5,
    ((effBModelA.stdDifference || 1.0) + (effBModelB.stdDifference || 1.0)) / 2
  );
  const targetHalfWidth = 0.65;
  const estimatedSeedsForPrecision = Math.max(
    minRequiredSeeds,
    Math.min(25, Math.ceil(((1.96 * pooledStd) / targetHalfWidth) ** 2))
  );

  const powerAnalysis = {
    currentSeedCount: seeds.length,
    minRequiredSeeds,
    pooledPairedStd: roundNum(pooledStd, 3),
    additionalSeedsNeeded: Math.max(0, estimatedSeedsForPrecision - seeds.length),
    recommendedTotalSeeds: estimatedSeedsForPrecision,
    pilotConclusion:
      seeds.length < minRequiredSeeds
        ? `Pilot run (n=${seeds.length} seeds) is intentionally small-budget and statistically UNDERPOWERED. Estimated n≈${estimatedSeedsForPrecision} matched seeds needed for ±${targetHalfWidth} ₹ 95% CI half-width.`
        : `Sample size (n=${seeds.length}) meets minimum power threshold (n>=${minRequiredSeeds}).`
  };

  const modelDisagreement = {
    distinctFamiliesTested: Array.from(new Set(modelCohorts.map((c) => c.modelFamily))),
    crossFamilyComparison: modelCohorts[0].modelFamily !== modelCohorts[1].modelFamily,
    testedModels: [
      {
        configId: 'MODEL_A',
        modelFamily: modelCohorts[0].modelFamily,
        label: modelCohorts[0].displayLabel,
        scenarioBEffect: effBModelA.meanDifference,
        scenarioCEffect: effCModelA.meanDifference,
        retailPnlEffectB:
          resultsByModel.MODEL_A.pairedComparisons.scenarioB.retailPnlEffect.meanDifference
      },
      {
        configId: 'MODEL_B',
        modelFamily: modelCohorts[1].modelFamily,
        label: modelCohorts[1].displayLabel,
        scenarioBEffect: effBModelB.meanDifference,
        scenarioCEffect: effCModelB.meanDifference,
        retailPnlEffectB:
          resultsByModel.MODEL_B.pairedComparisons.scenarioB.retailPnlEffect.meanDifference
      }
    ],
    crossModelEffectRange: spreadScenarioB,
    signFlipDetected: signFlipScenarioB
  };

  const testedPolicy = customPolicyB || PRESET_POLICIES.price_triggered_halt;
  const report = await generateRobustnessCard({
    experimentId,
    policy: testedPolicy,
    simulationConfiguration: {
      mode: isLive ? 'live_agentic' : 'local_demo',
      provenanceType,
      initialPrice: 100,
      numTraders: 30,
      scriptedTraders: 25,
      strategicAiTraders: 5,
      durationTicks,
      shockIntensity
    },
    modelsTested: modelCohorts.map((c) => c.displayLabel),
    seeds,
    scenarioComparison: resultsByModel.MODEL_A,
    auditResult: {
      classification: verdictObj.classification,
      classificationRationale: verdictObj.rationale,
      modelDisagreement,
      primaryConfigResults: [
        {
          baselineMeanDeviation:
            resultsByModel.MODEL_A.scenarioSummaries.scenarioA.primaryMetrics
              .meanAbsPriceDeviation,
          policyMeanDeviation:
            resultsByModel.MODEL_A.scenarioSummaries.scenarioB.primaryMetrics
              .meanAbsPriceDeviation,
          meanDeviationEffect: effBModelA.meanDifference,
          ciLow: effBModelA.ciLow,
          ciHigh: effBModelA.ciHigh
        },
        {
          meanDeviationEffect: effBModelA.meanDifference,
          meanRetailPnlEffect:
            resultsByModel.MODEL_A.pairedComparisons.scenarioB.retailPnlEffect.meanDifference,
          ciLow: effBModelA.ciLow,
          ciHigh: effBModelA.ciHigh,
          retailCiLow:
            resultsByModel.MODEL_A.pairedComparisons.scenarioB.retailPnlEffect.ciLow,
          retailCiHigh:
            resultsByModel.MODEL_A.pairedComparisons.scenarioB.retailPnlEffect.ciHigh
        }
      ]
    },
    preferLiveReporter: isLive
  });

  const expDoc = await dataStore.saveExperiment({
    experimentId,
    title: `Cross-Model Comparison (${modelCohorts[0].cohortKey} vs ${modelCohorts[1].cohortKey} × Scenarios A/B/C)`,
    experimentType: 'scenario_comparison',
    mode: isLive ? 'live_agentic' : 'local_demo',
    provenanceType,
    status: 'completed',
    marketConfig: {
      initialPrice: 100,
      numTraders: 30,
      scriptedTraders: 25,
      strategicAiTraders: 5,
      durationTicks,
      shockIntensity
    },
    policiesTested: [
      PRESET_POLICIES.baseline,
      testedPolicy,
      PRESET_POLICIES.herding_triggered_halt
    ],
    seeds,
    modelsTested: modelCohorts.map((c) => c.displayLabel),
    summaryMetrics: {
      provenanceType,
      uncachedLiveCalls: totalUncachedLiveCalls,
      cachedLiveCalls: totalCachedLiveCalls,
      modelAScenarioBEffect: effBModelA.meanDifference,
      modelBScenarioBEffect: effBModelB.meanDifference,
      crossModelSpread: spreadScenarioB,
      signFlipDetected: signFlipScenarioB,
      recommendedTotalSeeds: powerAnalysis.recommendedTotalSeeds
    },
    scenarioResults: {
      crossModelResults: resultsByModel,
      powerAnalysis,
      scenarioSummaries: resultsByModel.MODEL_A.scenarioSummaries,
      pairedComparisons: resultsByModel.MODEL_A.pairedComparisons,
      combinedChartSeries: resultsByModel.MODEL_A.combinedChartSeries
    },
    verdictClassification: verdictObj.classification,
    reportId: report.reportId
  });

  return {
    experiment: expDoc,
    provenanceType,
    callBreakdown: {
      uncachedLiveCalls: totalUncachedLiveCalls,
      cachedLiveCalls: totalCachedLiveCalls
    },
    isLiveTrueFoundry: isLive,
    seeds,
    modelsCompared: modelCohorts,
    resultsByModel,
    modelDisagreement,
    powerAnalysis,
    verdict: verdictObj,
    report,
    savedSimulationIds
  };
}
