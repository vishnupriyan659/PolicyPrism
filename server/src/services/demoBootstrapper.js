import { PRESET_POLICIES } from '../policies/policySchema.js';
import { runScenarioComparison } from '../simulation/scenarioRunner.js';
import { runBehaviouralFingerprinting } from '../analytics/fingerprinting.js';
import { validateSurrogateAgainstReference } from '../analytics/surrogate.js';
import { runMonocultureExperiment } from '../analytics/monoculture.js';
import { runRegulatoryVerdictAudit } from '../analytics/verdictAudit.js';
import { generateRobustnessCard } from '../analytics/robustnessCard.js';
import { runAutonomousExperimentSession } from '../agents/autonomousExperimentAgent.js';
import { dataStore } from './dataStore.js';

let initialized = false;
let latestMonocultureCache = null;
let latestAuditCache = null;
let latestSurrogateValidationCache = null;

export function getLatestCachedAnalytics() {
  return {
    monoculture: latestMonocultureCache,
    audit: latestAuditCache,
    surrogateValidation: latestSurrogateValidationCache
  };
}

export function setLatestCachedAnalytics({ monoculture, audit, surrogateValidation }) {
  if (monoculture) latestMonocultureCache = monoculture;
  if (audit) latestAuditCache = audit;
  if (surrogateValidation) latestSurrogateValidationCache = surrogateValidation;
}

// Executes genuine simulations through the actual market engine on initial boot
// so precomputed hackathon demo data is 100% authentic and reproducible.
export async function ensureInitialReproducibleExperiments({ force = false } = {}) {
  if (initialized && !force) {
    const existing = await dataStore.listExperiments(5);
    if (existing.length > 0) return { alreadyInitialized: true };
  }

  // 1. Seed preset policies
  for (const pol of Object.values(PRESET_POLICIES)) {
    await dataStore.savePolicy(pol);
  }

  // 2. Run 5-seed Scenario Comparison (Scenarios A, B, C, D)
  const expId = 'EXP-SEED-001';
  const comparison = await runScenarioComparison({
    experimentId: expId,
    baseConfig: {
      initialPrice: 100,
      numTraders: 30,
      llmAgentCount: 6,
      durationTicks: 50,
      shockTick: 15,
      shockIntensity: 0.14,
      seed: 101,
      seedCount: 5,
      modelMixture: { MODEL_ALPHA: 0.67, MODEL_BETA: 0.33 }
    },
    includeDiversityScenario: true
  });

  // Save representative simulation bundles for Scenario A, B, C so Market Simulator & Agent Observatory have full traces
  for (const bundle of comparison.bundles.slice(0, 6)) {
    await dataStore.saveSimulationBundle(bundle);
  }

  // 3. Run Behavioural Fingerprinting + Surrogate Validation
  const fpRun = await runBehaviouralFingerprinting({
    models: ['MODEL_ALPHA', 'MODEL_BETA', 'MODEL_GAMMA'],
    samplesPerProbe: 2,
    useLiveLlm: false,
    seed: 505
  });

  const surValidation = await validateSurrogateAgainstReference({
    fingerprint: fpRun.fingerprints[0],
    policy: PRESET_POLICIES.price_triggered_halt,
    validationSeeds: [307, 324, 341]
  });
  fpRun.fingerprints[0].surrogateValidation = surValidation;
  await dataStore.saveFingerprint(fpRun.fingerprints[0]);
  latestSurrogateValidationCache = surValidation;

  // 4. Run Monoculture Lab sweep
  const monoResult = await runMonocultureExperiment({
    modelMixture: { MODEL_ALPHA: 1.0, MODEL_BETA: 0, MODEL_GAMMA: 0 },
    policy: PRESET_POLICIES.price_triggered_halt,
    llmAgentCount: 10,
    numTraders: 30,
    shockIntensity: 0.14,
    seeds: [101, 118, 135]
  });
  latestMonocultureCache = monoResult;

  // 5. Run 5-seed Regulatory Verdict Audit
  const auditResult = await runRegulatoryVerdictAudit({
    primaryPolicy: PRESET_POLICIES.price_triggered_halt,
    includeSecondaryPolicies: true,
    seedCount: 5,
    baseSeed: 101,
    practicalTolerance: 0.65,
    minRequiredSeeds: 5
  });
  latestAuditCache = auditResult;

  // 6. Generate primary Robustness Card
  const report = await generateRobustnessCard({
    experimentId: expId,
    policy: PRESET_POLICIES.price_triggered_halt,
    simulationConfiguration: comparison.config,
    modelsTested: auditResult.modelDisagreement.testedModels.map((m) => m.label),
    seeds: comparison.seeds,
    scenarioComparison: comparison,
    auditResult,
    monocultureResult: monoResult,
    surrogateValidation: surValidation
  });

  await dataStore.saveExperiment({
    experimentId: expId,
    title: 'Baseline vs Price Halt vs Herding Halt (5-Seed Matched Comparison)',
    experimentType: 'scenario_comparison',
    mode: 'local_demo',
    status: 'completed',
    marketConfig: comparison.config,
    policiesTested: [
      PRESET_POLICIES.baseline,
      PRESET_POLICIES.price_triggered_halt,
      PRESET_POLICIES.herding_triggered_halt,
      PRESET_POLICIES.model_diversity_requirement
    ],
    seeds: comparison.seeds,
    modelsTested: ['Sentinel-Alpha Profile', 'Equilibrium-Beta Profile', 'Pulse-Gamma Profile'],
    summaryMetrics: {
      baselineDeviation:
        comparison.scenarioSummaries.scenarioA.primaryMetrics.meanAbsPriceDeviation,
      priceHaltDeviation:
        comparison.scenarioSummaries.scenarioB.primaryMetrics.meanAbsPriceDeviation,
      herdingHaltDeviation:
        comparison.scenarioSummaries.scenarioC.primaryMetrics.meanAbsPriceDeviation,
      priceHaltEffect:
        comparison.pairedComparisons.scenarioB.absPriceDeviationEffect.meanDifference
    },
    scenarioResults: {
      scenarioSummaries: comparison.scenarioSummaries,
      pairedComparisons: comparison.pairedComparisons,
      combinedChartSeries: comparison.combinedChartSeries
    },
    verdictClassification: report.classification,
    provenanceType: 'HISTORICAL_DEMO',
    reportId: report.reportId,
    isPrecomputedDemo: true
  });

  // 7. Seed 1 completed Autonomous Agent investigation trace
  await runAutonomousExperimentSession({
    initialPolicy: PRESET_POLICIES.price_triggered_halt,
    maxRounds: 3,
    useLiveLlm: false,
    requestPublicationApproval: false,
    skipTrueForgeLiveTurn: true
  });

  initialized = true;
  return {
    initialized: true,
    experimentId: expId,
    reportId: report.reportId,
    verdict: report.classification
  };
}
