import { classifyMarketStateRegime } from './fingerprinting.js';
import { runScenarioComparison } from '../simulation/scenarioRunner.js';
import { PRESET_POLICIES } from '../policies/policySchema.js';

// Behavioural Surrogates (Section 19)
// Samples trading actions directly from measured model fingerprint conditional distributions.

export function createSurrogateDecisionProvider(fingerprintsByModelId) {
  return async function surrogateProvider({
    trader,
    marketState,
    availableCash,
    availableShares,
    rng
  }) {
    const modelKey = trader.assignedModel || 'MODEL_ALPHA';
    const fp =
      fingerprintsByModelId[modelKey] || Object.values(fingerprintsByModelId)[0];

    if (!fp || !fp.conditionalTable) {
      return {
        decision: {
          action: 'HOLD',
          quantity: 0,
          limitPrice: marketState.currentPrice,
          decisionSummary: '[Surrogate] No measured fingerprint table found; holding.'
        },
        cacheHit: false,
        latencyMs: 0
      };
    }

    const regime = classifyMarketStateRegime(marketState);
    const dist =
      fp.conditionalTable[regime] ||
      fp.conditionalTable.normal || {
        BUY: fp.metrics.buyProbability || 0.25,
        SELL: fp.metrics.sellProbability || 0.25,
        HOLD: fp.metrics.holdProbability || 0.4,
        CANCEL: fp.metrics.cancelTendency || 0.1,
        avgQuantity: 4
      };

    const actions = ['BUY', 'SELL', 'HOLD', 'CANCEL'];
    const weights = [dist.BUY || 0, dist.SELL || 0, dist.HOLD || 0, dist.CANCEL || 0];
    const sampledAction = rng.weightedPick(actions, weights);

    if (sampledAction === 'BUY') {
      const maxBuy = Math.floor(availableCash / (marketState.currentPrice * 1.02));
      const qty = Math.min(10, maxBuy, Math.max(1, Math.round((dist.avgQuantity || 4) * rng.range(0.7, 1.3))));
      if (qty <= 0) {
        return {
          decision: {
            action: 'HOLD',
            quantity: 0,
            limitPrice: marketState.currentPrice,
            decisionSummary: `[Surrogate:${modelKey}] Sampled BUY in ${regime} regime, constrained by cash.`
          },
          cacheHit: false,
          latencyMs: 0
        };
      }
      const limitPrice = Number((marketState.currentPrice * rng.range(1.002, 1.02)).toFixed(2));
      return {
        decision: {
          action: 'BUY',
          quantity: qty,
          limitPrice,
          decisionSummary: `[Surrogate:${modelKey}] Sampled BUY from measured ${regime} distribution (P=${dist.BUY}).`
        },
        cacheHit: false,
        latencyMs: 0
      };
    }

    if (sampledAction === 'SELL') {
      if (availableShares <= 0) {
        return {
          decision: {
            action: 'HOLD',
            quantity: 0,
            limitPrice: marketState.currentPrice,
            decisionSummary: `[Surrogate:${modelKey}] Sampled SELL in ${regime} regime, 0 shares available.`
          },
          cacheHit: false,
          latencyMs: 0
        };
      }
      const qty = Math.min(
        10,
        availableShares,
        Math.max(1, Math.round((dist.avgQuantity || 4) * rng.range(0.75, 1.35)))
      );
      const limitPrice = Number((marketState.currentPrice * rng.range(0.975, 0.996)).toFixed(2));
      return {
        decision: {
          action: 'SELL',
          quantity: qty,
          limitPrice,
          decisionSummary: `[Surrogate:${modelKey}] Sampled SELL from measured ${regime} distribution (P=${dist.SELL}).`
        },
        cacheHit: false,
        latencyMs: 0
      };
    }

    if (sampledAction === 'CANCEL') {
      return {
        decision: {
          action: 'CANCEL',
          quantity: 0,
          limitPrice: marketState.currentPrice,
          decisionSummary: `[Surrogate:${modelKey}] Sampled quote cancellation in ${regime} regime.`
        },
        cacheHit: false,
        latencyMs: 0
      };
    }

    return {
      decision: {
        action: 'HOLD',
        quantity: 0,
        limitPrice: marketState.currentPrice,
        decisionSummary: `[Surrogate:${modelKey}] Sampled HOLD in ${regime} regime.`
      },
      cacheHit: false,
      latencyMs: 0
    };
  };
}

function classifyDirectionalVerdict(pairedEffect) {
  const meanDiff = pairedEffect?.meanDifference;
  if (meanDiff === null || meanDiff === undefined) return 'INCONCLUSIVE';
  // Negative deviation diff means policy reduced price dislocation from fundamental value
  if (meanDiff <= -0.35) return 'HELPS (Reduces Dislocation)';
  if (meanDiff >= 0.35) return 'HURTS (Increases Dislocation)';
  return 'NEUTRAL / WITHIN TOLERANCE';
}

export async function validateSurrogateAgainstReference({
  fingerprint,
  policy = PRESET_POLICIES.price_triggered_halt,
  validationSeeds = [307, 324, 341],
  referenceDecisionProvider = null,
  referenceModeLabel = 'Synthetic Reference Profile'
}) {
  const modelKey = fingerprint.modelId;
  const baseConfig = {
    modelMixture: { [modelKey]: 1.0 },
    llmAgentCount: 5,
    numTraders: 30,
    durationTicks: 50,
    shockIntensity: 0.14
  };

  const refRun = await runScenarioComparison({
    experimentId: `VAL-REF-${modelKey}`,
    baseConfig,
    customPolicyB: policy,
    seeds: validationSeeds,
    agentExecutionMode: referenceDecisionProvider ? 'truefoundry_llm' : 'synthetic_profile',
    aiDecisionProvider: referenceDecisionProvider
  });

  const surrogateProvider = createSurrogateDecisionProvider({ [modelKey]: fingerprint });
  const surRun = await runScenarioComparison({
    experimentId: `VAL-SUR-${modelKey}`,
    baseConfig,
    customPolicyB: policy,
    seeds: validationSeeds,
    agentExecutionMode: 'surrogate',
    aiDecisionProvider: surrogateProvider
  });

  const refDevDiff = refRun.pairedComparisons.scenarioB.absPriceDeviationEffect;
  const surDevDiff = surRun.pairedComparisons.scenarioB.absPriceDeviationEffect;

  const refVerdict = classifyDirectionalVerdict(refDevDiff);
  const surrogateVerdict = classifyDirectionalVerdict(surDevDiff);
  const agreement = refVerdict === surrogateVerdict;

  // Estimate live LLM request savings (5 AI traders * ~14 event ticks * 3 scenarios * validationSeeds)
  const estimatedLiveRequests = referenceDecisionProvider
    ? validationSeeds.length * 3 * 5 * 14
    : 0;
  const probeRequestsUsed =
    fingerprint.sourceMode === 'truefoundry_live'
      ? fingerprint.probeCount * fingerprint.samplesPerProbe
      : 0;

  return {
    modelId: modelKey,
    referenceModeLabel,
    surrogateSourceMode: fingerprint.sourceMode,
    validationSeeds,
    validationExperimentsCount: validationSeeds.length * 2,
    referenceMeanEffect: refDevDiff.meanDifference,
    surrogateMeanEffect: surDevDiff.meanDifference,
    liveOrReferenceVerdict: refVerdict,
    surrogateVerdict,
    agreement,
    requestComparison: {
      fingerprintCalibrationCalls: probeRequestsUsed,
      surrogateRolloutLlmCalls: 0,
      equivalentFullLiveRolloutCalls:
        estimatedLiveRequests || validationSeeds.length * 3 * 5 * 14
    },
    limitations: [
      'Surrogate samples from coarse 5-regime empirical conditional distributions and ignores multi-tick path memory.',
      'Surrogates cannot extrapolate to unseen AI model families or unprobed regulatory rule types.',
      'Confirmation audits should verify critical policy thresholds against direct model inference.'
    ]
  };
}
