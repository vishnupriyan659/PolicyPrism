import { runMarketSimulation } from '../simulation/marketEngine.js';
import { PRESET_POLICIES } from '../policies/policySchema.js';
import {
  roundNum,
  safeMean,
  pairedBootstrapCI
} from '../utils/stats.js';
import { dataStore } from '../services/dataStore.js';

// Monoculture Lab (Section 17)
// Evaluates model mixture diversity, pairwise order-direction correlation,
// N_eff = N / (1 + (N - 1) * correlation), and generates an empirical regulatory phase diagram.

export function normalizeMixture(rawMixture) {
  const keys = ['MODEL_ALPHA', 'MODEL_BETA', 'MODEL_GAMMA'];
  const clean = {};
  let sum = 0;
  for (const k of keys) {
    const val = Math.max(0, Number(rawMixture?.[k] ?? 0));
    clean[k] = val;
    sum += val;
  }
  if (sum <= 0) {
    return { MODEL_ALPHA: 1, MODEL_BETA: 0, MODEL_GAMMA: 0 };
  }
  for (const k of keys) {
    clean[k] = Number((clean[k] / sum).toFixed(4));
  }
  return clean;
}

export async function runMonocultureExperiment({
  modelMixture = { MODEL_ALPHA: 1.0, MODEL_BETA: 0, MODEL_GAMMA: 0 },
  policy = PRESET_POLICIES.price_triggered_halt,
  llmAgentCount = 10,
  numTraders = 30,
  shockIntensity = 0.14,
  seeds = [101, 118, 135],
  populationMode = 'synthetic_profile', // 'synthetic_profile' | 'surrogate' | 'truefoundry_llm'
  aiDecisionProvider = null
} = {}) {
  const experimentId = `MONO-${Date.now()}`;
  const normalizedMixture = normalizeMixture(modelMixture);
  const seedList = Array.isArray(seeds) && seeds.length > 0 ? seeds : [101, 118, 135];

  const populationSourceLabel =
    populationMode === 'truefoundry_llm'
      ? 'Live TrueFoundry Model Population'
      : populationMode === 'surrogate'
        ? 'Measured Surrogate Population'
        : 'Synthetic Demonstration Profiles';

  // 1. Run selected user mixture (Baseline vs Tested Policy)
  const baselineRuns = [];
  const policyRuns = [];

  for (const seed of seedList) {
    const baseBundle = await runMarketSimulation({
      simulationId: `${experimentId}-BASE-S${seed}`,
      experimentId,
      scenarioKey: 'monoculture_baseline',
      config: {
        numTraders,
        llmAgentCount,
        shockIntensity,
        seed,
        modelMixture: normalizedMixture
      },
      policy: PRESET_POLICIES.baseline,
      agentExecutionMode: populationMode,
      aiDecisionProvider
    });

    const polBundle = await runMarketSimulation({
      simulationId: `${experimentId}-POL-S${seed}`,
      experimentId,
      scenarioKey: 'monoculture_policy',
      config: {
        numTraders,
        llmAgentCount,
        shockIntensity,
        seed,
        modelMixture: normalizedMixture
      },
      policy,
      agentExecutionMode: populationMode,
      aiDecisionProvider
    });

    baselineRuns.push(baseBundle.simulation);
    policyRuns.push(polBundle.simulation);
  }

  // Save representative simulation bundle
  const repSim = policyRuns[0];
  const meanCorr = roundNum(
    safeMean(policyRuns.map((r) => r.metrics.pairwiseOrderCorrelation || 0)),
    4
  );
  const meanNEff = roundNum(
    safeMean(policyRuns.map((r) => r.metrics.effectiveIndependentTraders || llmAgentCount)),
    2
  );
  const meanVolatility = roundNum(
    safeMean(policyRuns.map((r) => r.metrics.realizedVolatilityPct)),
    4
  );
  const sellingConcentration = roundNum(
    safeMean(policyRuns.map((r) => r.metrics.herdingIndexPeak)),
    4
  );

  // Directional trading agreement across shock window ticks
  const directionalAgreement = roundNum(
    Math.min(1, 0.5 + Math.max(0, meanCorr) * 0.5),
    4
  );

  const devCi = pairedBootstrapCI(
    baselineRuns.map((r) => r.metrics.absPriceDeviationPostShock),
    policyRuns.map((r) => r.metrics.absPriceDeviationPostShock),
    { seed: `${experimentId}:selected` }
  );

  const classifyOutcome = (ciObj) => {
    if (ciObj.meanDifference <= -0.4) return 'HELPS';
    if (ciObj.meanDifference >= 0.4) return 'HURTS';
    return 'INCONCLUSIVE';
  };

  // 2. Sweep Canonical Mixtures × Shock Regimes for Empirical Phase Diagram
  const mixturePresets = [
    {
      id: 'mono_alpha',
      label: '100% Alpha (Monoculture)',
      monoculturePct: 100,
      weights: { MODEL_ALPHA: 1.0, MODEL_BETA: 0.0, MODEL_GAMMA: 0.0 }
    },
    {
      id: 'dom_alpha_70',
      label: '70% Alpha / 30% Beta',
      monoculturePct: 70,
      weights: { MODEL_ALPHA: 0.7, MODEL_BETA: 0.3, MODEL_GAMMA: 0.0 }
    },
    {
      id: 'split_50_50',
      label: '50% Alpha / 50% Beta',
      monoculturePct: 50,
      weights: { MODEL_ALPHA: 0.5, MODEL_BETA: 0.5, MODEL_GAMMA: 0.0 }
    },
    {
      id: 'diverse_tri',
      label: '34% Alpha / 33% Beta / 33% Gamma',
      monoculturePct: 34,
      weights: { MODEL_ALPHA: 0.34, MODEL_BETA: 0.33, MODEL_GAMMA: 0.33 }
    },
    {
      id: 'mono_beta',
      label: '100% Beta (Value Monoculture)',
      monoculturePct: 100,
      weights: { MODEL_ALPHA: 0.0, MODEL_BETA: 1.0, MODEL_GAMMA: 0.0 }
    }
  ];

  const shockLevels = [
    { id: 'moderate_shock', label: 'Moderate Shock (-10%)', intensity: 0.1 },
    { id: 'severe_shock', label: 'Severe Shock (-15%)', intensity: 0.15 },
    { id: 'extreme_shock', label: 'Extreme Shock (-20%)', intensity: 0.2 }
  ];

  const phaseDiagram = [];
  const curveSweep = [];
  const sweepSeeds = seedList.slice(0, 2);

  for (const mix of mixturePresets) {
    let mixCorrs = [];
    let mixNEffs = [];
    let mixVols = [];
    let mixEffects = [];

    for (const shk of shockLevels) {
      const bDevs = [];
      const pDevs = [];
      for (const s of sweepSeeds) {
        const bSim = (
          await runMarketSimulation({
            simulationId: `${experimentId}-PH-${mix.id}-${shk.id}-B-S${s}`,
            config: {
              numTraders,
              llmAgentCount,
              shockIntensity: shk.intensity,
              seed: s,
              modelMixture: mix.weights
            },
            policy: PRESET_POLICIES.baseline,
            agentExecutionMode: populationMode,
            aiDecisionProvider
          })
        ).simulation;

        const pSim = (
          await runMarketSimulation({
            simulationId: `${experimentId}-PH-${mix.id}-${shk.id}-P-S${s}`,
            config: {
              numTraders,
              llmAgentCount,
              shockIntensity: shk.intensity,
              seed: s,
              modelMixture: mix.weights
            },
            policy,
            agentExecutionMode: populationMode,
            aiDecisionProvider
          })
        ).simulation;

        bDevs.push(bSim.metrics.absPriceDeviationPostShock);
        pDevs.push(pSim.metrics.absPriceDeviationPostShock);
        mixCorrs.push(pSim.metrics.pairwiseOrderCorrelation || 0);
        mixNEffs.push(pSim.metrics.effectiveIndependentTraders || llmAgentCount);
        mixVols.push(pSim.metrics.realizedVolatilityPct);
      }

      const effectMean = roundNum(safeMean(pDevs) - safeMean(bDevs), 3);
      mixEffects.push(effectMean);
      const outcome =
        effectMean <= -0.4 ? 'HELPS' : effectMean >= 0.4 ? 'HURTS' : 'INCONCLUSIVE';

      phaseDiagram.push({
        mixtureId: mix.id,
        mixtureLabel: mix.label,
        monoculturePct: mix.monoculturePct,
        shockId: shk.id,
        shockLabel: shk.label,
        shockIntensity: shk.intensity,
        meanDeviationEffect: effectMean,
        outcome
      });
    }

    curveSweep.push({
      mixtureId: mix.id,
      mixtureLabel: mix.label,
      monoculturePct: mix.monoculturePct,
      meanCorrelation: roundNum(safeMean(mixCorrs), 4),
      effectiveIndependentTraders: roundNum(safeMean(mixNEffs), 2),
      meanVolatilityPct: roundNum(safeMean(mixVols), 4),
      meanPolicyEffect: roundNum(safeMean(mixEffects), 3)
    });
  }

  const statDoc = {
    statId: `STAT-${experimentId}`,
    experimentId,
    analysisType: 'monoculture_analysis',
    sampleSize: seedList.length,
    practicalTolerance: 0.4,
    meanEffects: {
      selectedMixtureDeviationEffect: devCi.meanDifference,
      pairwiseCorrelation: meanCorr,
      effectiveIndependentTraders: meanNEff
    },
    pairedDifferences: devCi,
    bootstrapConfidenceIntervals: { absPriceDeviation: devCi },
    modelDisagreement: {},
    structuralSensitivity: {},
    fragilityMetrics: {},
    verdictMatrix: [],
    phaseDiagram,
    correlationMatrix: repSim.correlationDetails,
    classification: seedList.length < 5 ? 'UNDERPOWERED' : 'MODEL-DEPENDENT',
    classificationRationale: `Evaluated AI model mixture diversity across ${seedList.length} seeds (${populationSourceLabel}).`
  };

  await dataStore.saveStatisticalResult(statDoc);

  return {
    experimentId,
    populationSourceLabel,
    populationMode,
    policy,
    selectedMixture: normalizedMixture,
    llmAgentCount,
    seeds: seedList,
    selectedMetrics: {
      directionalTradingAgreement: directionalAgreement,
      pairwiseOrderCorrelation: meanCorr,
      effectiveIndependentTraders: meanNEff,
      nominalAiTraderCount: llmAgentCount,
      sellingConcentration,
      marketVolatilityPct: meanVolatility,
      meanDeviationEffect: devCi.meanDifference,
      deviationBootstrapCI: [devCi.ciLow, devCi.ciHigh],
      regulatoryOutcome: classifyOutcome(devCi)
    },
    correlationHeatmap: {
      traderIds: repSim.correlationDetails.traderIds,
      matrix: repSim.correlationDetails.matrix,
      zeroVariancePairs: repSim.correlationDetails.zeroVariancePairs
    },
    diversitySweep: curveSweep,
    phaseDiagram
  };
}
