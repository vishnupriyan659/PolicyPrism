import { runMarketSimulation } from '../simulation/marketEngine.js';
import { PRESET_POLICIES } from '../policies/policySchema.js';
import {
  pairedBootstrapCI,
  calculateVarianceDecomposition,
  roundNum,
  safeMean
} from '../utils/stats.js';
import { getGatewayStatus } from '../gateway/truefoundryGateway.js';
import { createLiveTradingDecisionProvider } from '../agents/tradingAgent.js';
import { dataStore } from '../services/dataStore.js';

// Regulatory Verdict Audit (Section 20 — Central Innovation)
// Audits whether a regulatory conclusion remains ROBUST across models, prompts,
// scripted vs AI populations, and structural perturbations, or breaks down as
// MODEL-DEPENDENT or UNDERPOWERED.

export function classifyAuditVerdict({
  seedCount,
  minRequiredSeeds = 5,
  practicalTolerance = 0.65,
  coreConfigEffects // array of { id, label, meanDifference, ciLow, ciHigh }
}) {
  if (!Array.isArray(coreConfigEffects) || coreConfigEffects.length === 0) {
    return {
      classification: 'UNDERPOWERED',
      rationale: 'No completed configuration comparisons available.'
    };
  }

  // Small demonstration runs (< minRequiredSeeds) are classified honestly as UNDERPOWERED
  if (seedCount < minRequiredSeeds) {
    return {
      classification: 'UNDERPOWERED',
      rationale: `Sample size (n = ${seedCount} paired seeds) is below the configured statistical power threshold (minRequiredSeeds = ${minRequiredSeeds}). Increase seed count to >= ${minRequiredSeeds} to establish ROBUST or MODEL-DEPENDENT status.`
    };
  }

  const means = coreConfigEffects.map((c) => c.meanDifference);
  const minEffect = Math.min(...means);
  const maxEffect = Math.max(...means);
  const effectSpread = maxEffect - minEffect;

  // Detect directional sign flip beyond practical noise band (one helps <= -tol*0.6, another hurts >= +tol*0.6)
  const hasSignReversal =
    minEffect <= -practicalTolerance * 0.6 && maxEffect >= practicalTolerance * 0.6;

  if (hasSignReversal || effectSpread > practicalTolerance * 1.85) {
    return {
      classification: 'MODEL-DEPENDENT',
      rationale: `Across n = ${seedCount} matched seeds, mean policy effect ranged from ${roundNum(minEffect, 3)} ₹ to ${roundNum(maxEffect, 3)} ₹ (spread = ${roundNum(effectSpread, 3)} ₹ > tolerance threshold ${roundNum(practicalTolerance * 1.85, 3)} ₹)${hasSignReversal ? ' with a directional sign reversal between tested AI model configurations' : ''}. Regulatory effectiveness depends materially on underlying agent model assumptions.`
    };
  }

  // Check if confidence intervals are excessively wide relative to practical tolerance
  const overlyWideCi = coreConfigEffects.every(
    (c) =>
      c.ciLow !== null &&
      c.ciHigh !== null &&
      c.ciLow < -practicalTolerance * 1.5 &&
      c.ciHigh > practicalTolerance * 1.5
  );
  if (overlyWideCi) {
    return {
      classification: 'UNDERPOWERED',
      rationale: `Bootstrap 95% confidence intervals span across both practical benefit and practical harm (±${roundNum(practicalTolerance * 1.5, 2)} ₹); additional paired seeds are needed.`
    };
  }

  return {
    classification: 'ROBUST',
    rationale: `Across n = ${seedCount} matched seeds, all tested agent models, prompt framings, and structural perturbations produced consistent policy outcomes within practical tolerance (cross-configuration spread = ${roundNum(effectSpread, 3)} ₹ <= ${roundNum(practicalTolerance * 1.85, 3)} ₹).`
  };
}

export async function runRegulatoryVerdictAudit({
  primaryPolicy = PRESET_POLICIES.price_triggered_halt,
  includeSecondaryPolicies = true,
  seedCount = 5,
  baseSeed = 101,
  practicalTolerance = 0.65,
  minRequiredSeeds = 5,
  useLiveLlm = false,
  shockIntensity = 0.14
} = {}) {
  const experimentId = `AUDIT-${Date.now()}`;
  const seeds = Array.from({ length: Math.max(1, Math.min(20, seedCount)) }, (_, i) => baseSeed + i * 19);

  const gateway = getGatewayStatus();
  const isLive = Boolean(useLiveLlm && gateway.configured);
  const liveProvider = isLive ? createLiveTradingDecisionProvider() : null;

  const policiesToAudit = [primaryPolicy];
  if (includeSecondaryPolicies) {
    if (primaryPolicy.ruleType !== 'herding_triggered_halt') {
      policiesToAudit.push(PRESET_POLICIES.herding_triggered_halt);
    }
    if (primaryPolicy.ruleType !== 'model_diversity_requirement') {
      policiesToAudit.push(PRESET_POLICIES.model_diversity_requirement);
    }
  }

  const auditConfigurations = [
    {
      configId: 'scripted_baseline_pop',
      label: 'Scripted Traders Only (0 AI)',
      category: 'scripted',
      llmAgentCount: 0,
      modelMixture: { MODEL_ALPHA: 1.0 },
      panicTraderRatio: 0.2,
      promptStyle: 'neutral_mechanical',
      executionMode: 'scripted'
    },
    {
      configId: 'ai_model_alpha',
      label: isLive ? 'TrueFoundry MODEL_A' : 'Sentinel-Alpha Profile',
      category: 'model_family',
      llmAgentCount: 8,
      modelMixture: { MODEL_ALPHA: 1.0 },
      panicTraderRatio: 0.2,
      promptStyle: 'neutral_mechanical',
      executionMode: isLive ? 'truefoundry_llm' : 'synthetic_profile'
    },
    {
      configId: 'ai_model_beta',
      label: isLive ? 'TrueFoundry MODEL_B' : 'Equilibrium-Beta Profile',
      category: 'model_family',
      llmAgentCount: 8,
      modelMixture: { MODEL_BETA: 1.0 },
      panicTraderRatio: 0.2,
      promptStyle: 'neutral_mechanical',
      executionMode: isLive ? 'truefoundry_llm' : 'synthetic_profile'
    },
    {
      configId: 'ai_model_gamma',
      label: isLive ? 'TrueFoundry MODEL_C' : 'Pulse-Gamma Profile',
      category: 'model_family',
      llmAgentCount: 8,
      modelMixture: { MODEL_GAMMA: 1.0 },
      panicTraderRatio: 0.2,
      promptStyle: 'neutral_mechanical',
      executionMode: isLive ? 'truefoundry_llm' : 'synthetic_profile'
    },
    {
      configId: 'prompt_cautious_framing',
      label: 'Prompt Perturbation (Cautious Framing)',
      category: 'prompt_sensitivity',
      llmAgentCount: 8,
      modelMixture: { MODEL_ALPHA: 1.0 },
      panicTraderRatio: 0.2,
      promptStyle: 'cautious_institutional',
      executionMode: isLive ? 'truefoundry_llm' : 'synthetic_profile'
    },
    {
      configId: 'structural_high_panic',
      label: 'Structural Perturbation (42% Panic Traders)',
      category: 'structural_perturbation',
      llmAgentCount: 8,
      modelMixture: { MODEL_BETA: 0.5, MODEL_ALPHA: 0.5 },
      panicTraderRatio: 0.42,
      promptStyle: 'neutral_mechanical',
      executionMode: isLive ? 'truefoundry_llm' : 'synthetic_profile'
    }
  ];

  const verdictMatrix = [];
  const primaryConfigResults = [];
  const primaryEffectsByModelGroup = {};

  for (const cfg of auditConfigurations) {
    // Baseline run across matched seeds for this configuration
    const baseDevs = [];
    const baseRetail = [];

    for (const seed of seeds) {
      const bSim = (
        await runMarketSimulation({
          simulationId: `${experimentId}-${cfg.configId}-BASE-S${seed}`,
          experimentId,
          scenarioKey: `${cfg.configId}_baseline`,
          config: {
            numTraders: 30,
            llmAgentCount: cfg.llmAgentCount,
            modelMixture: cfg.modelMixture,
            panicTraderRatio: cfg.panicTraderRatio,
            promptStyle: cfg.promptStyle,
            shockIntensity,
            seed
          },
          policy: PRESET_POLICIES.baseline,
          agentExecutionMode: cfg.executionMode,
          aiDecisionProvider: cfg.executionMode === 'truefoundry_llm' ? liveProvider : null
        })
      ).simulation;
      baseDevs.push(bSim.metrics.absPriceDeviationPostShock);
      baseRetail.push(bSim.metrics.retailInvestorPnl);
    }

    for (let pIdx = 0; pIdx < policiesToAudit.length; pIdx += 1) {
      const pol = policiesToAudit[pIdx];
      const polDevs = [];
      const polRetail = [];
      const polHalts = [];
      const polPreHalt = [];

      for (const seed of seeds) {
        const pSim = (
          await runMarketSimulation({
            simulationId: `${experimentId}-${cfg.configId}-${pol.policyId}-S${seed}`,
            experimentId,
            scenarioKey: `${cfg.configId}_${pol.policyId}`,
            config: {
              numTraders: 30,
              llmAgentCount: cfg.llmAgentCount,
              modelMixture: cfg.modelMixture,
              panicTraderRatio: cfg.panicTraderRatio,
              promptStyle: cfg.promptStyle,
              shockIntensity,
              seed
            },
            policy: pol,
            agentExecutionMode: cfg.executionMode,
            aiDecisionProvider: cfg.executionMode === 'truefoundry_llm' ? liveProvider : null
          })
        ).simulation;

        polDevs.push(pSim.metrics.absPriceDeviationPostShock);
        polRetail.push(pSim.metrics.retailInvestorPnl);
        polHalts.push(pSim.metrics.haltTriggered ? 1 : 0);
        polPreHalt.push(pSim.metrics.preHaltSellingPressure);
      }

      const devCi = pairedBootstrapCI(baseDevs, polDevs, {
        seed: `${experimentId}:${cfg.configId}:${pol.policyId}:dev`
      });
      const retailCi = pairedBootstrapCI(baseRetail, polRetail, {
        seed: `${experimentId}:${cfg.configId}:${pol.policyId}:ret`
      });

      const cellEffect = devCi.meanDifference;
      const cellDirection =
        cellEffect <= -practicalTolerance * 0.5
          ? 'EFFECTIVE (Reduces Dislocation)'
          : cellEffect >= practicalTolerance * 0.5
            ? 'COUNTERPRODUCTIVE (Worsens Dislocation)'
            : 'NEUTRAL / WITHIN TOLERANCE';

      const matrixCell = {
        policyId: pol.policyId,
        policyName: pol.name,
        ruleType: pol.ruleType,
        configId: cfg.configId,
        configLabel: cfg.label,
        category: cfg.category,
        sampleSize: seeds.length,
        baselineMeanDeviation: roundNum(safeMean(baseDevs), 4),
        policyMeanDeviation: roundNum(safeMean(polDevs), 4),
        meanDeviationEffect: devCi.meanDifference,
        stdDeviationEffect: devCi.stdDifference,
        ciLow: devCi.ciLow,
        ciHigh: devCi.ciHigh,
        pairedDifferences: devCi.pairedDifferences,
        meanRetailPnlEffect: retailCi.meanDifference,
        retailCiLow: retailCi.ciLow,
        retailCiHigh: retailCi.ciHigh,
        haltActivationRate: roundNum(safeMean(polHalts), 3),
        meanPreHaltSelling: roundNum(safeMean(polPreHalt), 4),
        cellConclusion: cellDirection
      };

      verdictMatrix.push(matrixCell);

      if (pIdx === 0) {
        primaryConfigResults.push(matrixCell);
        if (cfg.category === 'model_family' || cfg.category === 'scripted') {
          primaryEffectsByModelGroup[cfg.configId] = devCi.pairedDifferences;
        }
      }
    }
  }

  // Variance decomposition & Fragility metrics across model groups for Primary Policy
  const fragilityMetrics = calculateVarianceDecomposition(primaryEffectsByModelGroup);

  const modelCells = primaryConfigResults.filter((c) => c.category === 'model_family');
  const modelMeans = modelCells.map((c) => c.meanDeviationEffect);
  const signFlipDetected =
    Math.min(...modelMeans) < -0.25 && Math.max(...modelMeans) > 0.25;

  const modelDisagreement = {
    testedModels: modelCells.map((c) => ({
      configId: c.configId,
      label: c.configLabel,
      meanEffect: c.meanDeviationEffect,
      ciLow: c.ciLow,
      ciHigh: c.ciHigh,
      conclusion: c.cellConclusion
    })),
    crossModelEffectRange:
      modelMeans.length >= 2
        ? roundNum(Math.max(...modelMeans) - Math.min(...modelMeans), 4)
        : 0,
    signFlipDetected
  };

  const alphaNormal = primaryConfigResults.find((c) => c.configId === 'ai_model_alpha');
  const promptCell = primaryConfigResults.find((c) => c.configId === 'prompt_cautious_framing');
  const structCell = primaryConfigResults.find((c) => c.configId === 'structural_high_panic');
  const betaNormal = primaryConfigResults.find((c) => c.configId === 'ai_model_beta');

  const refForStruct =
    alphaNormal && betaNormal
      ? (alphaNormal.meanDeviationEffect + betaNormal.meanDeviationEffect) / 2
      : alphaNormal?.meanDeviationEffect || 0;

  const structuralSensitivity = {
    baselinePanicRatio: 0.2,
    perturbedPanicRatio: 0.42,
    perturbedMeanEffect: structCell?.meanDeviationEffect ?? null,
    perturbationDelta:
      structCell !== undefined
        ? roundNum(structCell.meanDeviationEffect - refForStruct, 4)
        : null,
    promptFramingDelta:
      alphaNormal && promptCell
        ? roundNum(promptCell.meanDeviationEffect - alphaNormal.meanDeviationEffect, 4)
        : null
  };

  // Per-policy classification + primary verdict classification
  const policyVerdicts = policiesToAudit.map((pol) => {
    const cellsForPol = verdictMatrix.filter((c) => c.policyId === pol.policyId);
    const verdict = classifyAuditVerdict({
      seedCount: seeds.length,
      minRequiredSeeds,
      practicalTolerance,
      coreConfigEffects: cellsForPol.map((c) => ({
        id: c.configId,
        label: c.configLabel,
        meanDifference: c.meanDeviationEffect,
        ciLow: c.ciLow,
        ciHigh: c.ciHigh
      }))
    });
    return {
      policyId: pol.policyId,
      policyName: pol.name,
      ruleType: pol.ruleType,
      ...verdict
    };
  });

  const primaryVerdict = policyVerdicts[0];

  const statDoc = {
    statId: `STAT-${experimentId}`,
    experimentId,
    analysisType: 'verdict_audit',
    sampleSize: seeds.length,
    practicalTolerance,
    meanEffects: Object.fromEntries(
      primaryConfigResults.map((c) => [c.configId, c.meanDeviationEffect])
    ),
    pairedDifferences: Object.fromEntries(
      primaryConfigResults.map((c) => [c.configId, c.pairedDifferences])
    ),
    bootstrapConfidenceIntervals: Object.fromEntries(
      primaryConfigResults.map((c) => [
        c.configId,
        { ciLow: c.ciLow, ciHigh: c.ciHigh, mean: c.meanDeviationEffect }
      ])
    ),
    modelDisagreement,
    structuralSensitivity,
    fragilityMetrics,
    verdictMatrix,
    phaseDiagram: [],
    correlationMatrix: null,
    classification: primaryVerdict.classification,
    classificationRationale: primaryVerdict.rationale
  };

  await dataStore.saveStatisticalResult(statDoc);

  await dataStore.saveExperiment({
    experimentId,
    title: `Regulatory Verdict Audit — ${primaryPolicy.name}`,
    experimentType: 'verdict_audit',
    mode: isLive ? 'live_agentic' : 'local_demo',
    status: 'completed',
    marketConfig: { shockIntensity, practicalTolerance, minRequiredSeeds },
    policiesTested: policiesToAudit,
    seeds,
    modelsTested: auditConfigurations.map((c) => c.label),
    summaryMetrics: {
      classification: primaryVerdict.classification,
      crossModelEffectRange: modelDisagreement.crossModelEffectRange,
      fragilityRatio: fragilityMetrics.fragilityRatio ?? null
    },
    verdictClassification: primaryVerdict.classification
  });

  return {
    experimentId,
    mode: isLive ? 'live_agentic' : 'local_demo',
    seeds,
    seedCount: seeds.length,
    minRequiredSeeds,
    practicalTolerance,
    primaryPolicy,
    classification: primaryVerdict.classification,
    classificationRationale: primaryVerdict.rationale,
    policyVerdicts,
    primaryConfigResults,
    verdictMatrix,
    modelDisagreement,
    structuralSensitivity,
    fragilityMetrics
  };
}
