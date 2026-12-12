import { PRESET_POLICIES, MarketConfigZodSchema } from '../policies/policySchema.js';
import { runMarketSimulation } from './marketEngine.js';
import { pairedBootstrapCI, roundNum, safeMean, safeStd } from '../utils/stats.js';

export async function runScenarioComparison({
  experimentId = `EXP-${Date.now()}`,
  baseConfig = {},
  customPolicyB = null,
  includeDiversityScenario = false,
  seeds = null,
  agentExecutionMode = 'synthetic_profile',
  aiDecisionProvider = null,
  onProgress = null
} = {}) {
  const validConfig = MarketConfigZodSchema.parse(baseConfig);
  const seedList =
    Array.isArray(seeds) && seeds.length > 0
      ? seeds.map((s) => Number(s))
      : Array.from({ length: validConfig.seedCount || 5 }, (_, i) => (validConfig.seed || 101) + i * 17);

  const scenarios = [
    {
      key: 'scenarioA',
      label: 'Scenario A — Baseline (No New Regulation)',
      policy: PRESET_POLICIES.baseline
    },
    {
      key: 'scenarioB',
      label: customPolicyB
        ? `Scenario B — ${customPolicyB.name || 'Custom Compiled Policy'}`
        : 'Scenario B — Price-Triggered Circuit Breaker',
      policy: customPolicyB || PRESET_POLICIES.price_triggered_halt
    },
    {
      key: 'scenarioC',
      label: 'Scenario C — Herding-Triggered Trading Halt',
      policy: PRESET_POLICIES.herding_triggered_halt
    }
  ];

  if (includeDiversityScenario) {
    scenarios.push({
      key: 'scenarioD',
      label: 'Scenario D — AI Model-Diversity Requirement',
      policy: PRESET_POLICIES.model_diversity_requirement
    });
  }

  const runsByScenario = {};
  const allBundles = [];
  const totalRuns = scenarios.length * seedList.length;
  let completedRuns = 0;

  for (const scenario of scenarios) {
    runsByScenario[scenario.key] = [];
    for (const seed of seedList) {
      const simulationId = `${experimentId}-${scenario.key.toUpperCase()}-S${seed}`;
      const bundle = await runMarketSimulation({
        simulationId,
        experimentId,
        scenarioKey: scenario.key,
        config: { ...validConfig, seed },
        policy: scenario.policy,
        agentExecutionMode,
        aiDecisionProvider
      });
      runsByScenario[scenario.key].push(bundle.simulation);
      allBundles.push(bundle);
      completedRuns += 1;
      if (onProgress) {
        onProgress({
          experimentId,
          completedRuns,
          totalRuns,
          scenarioKey: scenario.key,
          seed
        });
      }
    }
  }

  // Aggregate summary tables & paired statistical comparisons against Scenario A (Baseline)
  const scenarioSummaries = {};
  for (const scenario of scenarios) {
    const sims = runsByScenario[scenario.key];
    const devs = sims.map((s) => s.metrics.absPriceDeviationPostShock);
    const retailPnls = sims.map((s) => s.metrics.retailInvestorPnl);
    const drawdowns = sims.map((s) => s.metrics.maxDrawdownPct);
    const vols = sims.map((s) => s.metrics.realizedVolatilityPct);
    const volumes = sims.map((s) => s.metrics.totalTradingVolume);
    const fillRates = sims.map((s) => s.metrics.orderFillRate);
    const preHaltSells = sims.map((s) => s.metrics.preHaltSellingPressure);
    const haltRates = sims.map((s) => (s.metrics.haltTriggered ? 1 : 0));
    const recoveries = sims
      .map((s) => s.metrics.postReopeningRecoveryPct)
      .filter((v) => v !== null && v !== undefined);

    // Compute tick-by-tick mean price trajectory across seeds
    const tickCount = sims[0]?.priceSeries?.length || 0;
    const meanTrajectory = [];
    for (let tIdx = 0; tIdx < tickCount; tIdx += 1) {
      const tickNum = sims[0].priceSeries[tIdx].tick;
      const pricesAtTick = sims.map((s) => s.priceSeries[tIdx].price);
      const fundAtTick = sims[0].priceSeries[tIdx].fundamentalValue;
      meanTrajectory.push({
        tick: tickNum,
        meanPrice: roundNum(safeMean(pricesAtTick), 2),
        minPrice: roundNum(Math.min(...pricesAtTick), 2),
        maxPrice: roundNum(Math.max(...pricesAtTick), 2),
        fundamentalValue: fundAtTick
      });
    }

    scenarioSummaries[scenario.key] = {
      key: scenario.key,
      label: scenario.label,
      policy: scenario.policy,
      seedCount: seedList.length,
      primaryMetrics: {
        meanAbsPriceDeviation: roundNum(safeMean(devs), 4),
        stdAbsPriceDeviation: roundNum(safeStd(devs), 4),
        meanRetailInvestorPnl: roundNum(safeMean(retailPnls), 2),
        stdRetailInvestorPnl: roundNum(safeStd(retailPnls), 2),
        perSeedDeviation: devs,
        perSeedRetailPnl: retailPnls
      },
      secondaryMetrics: {
        meanMaxDrawdownPct: roundNum(safeMean(drawdowns), 3),
        meanVolatilityPct: roundNum(safeMean(vols), 4),
        meanTradingVolume: roundNum(safeMean(volumes), 1),
        meanOrderFillRate: roundNum(safeMean(fillRates), 4),
        meanPreHaltSellingPressure: roundNum(safeMean(preHaltSells), 4),
        haltTriggerRate: roundNum(safeMean(haltRates), 3),
        haltsActivatedRuns: haltRates.reduce((a, b) => a + b, 0),
        nonHaltRuns: seedList.length - haltRates.reduce((a, b) => a + b, 0),
        meanPostReopeningRecoveryPct:
          recoveries.length > 0 ? roundNum(safeMean(recoveries), 3) : null
      },
      meanTrajectory,
      representativeSimulationId: sims[0]?.simulationId
    };
  }

  // Paired bootstrap comparisons (Policy minus Baseline)
  // Note: Negative difference in absPriceDeviation = improvement (closer to fundamental value).
  // Positive difference in retailInvestorPnl = improvement (better retail protection).
  const baseDevs = runsByScenario.scenarioA.map((s) => s.metrics.absPriceDeviationPostShock);
  const baseRetail = runsByScenario.scenarioA.map((s) => s.metrics.retailInvestorPnl);
  const baseDrawdowns = runsByScenario.scenarioA.map((s) => s.metrics.maxDrawdownPct);

  const pairedComparisons = {};
  for (const scenario of scenarios) {
    if (scenario.key === 'scenarioA') continue;
    const polDevs = runsByScenario[scenario.key].map((s) => s.metrics.absPriceDeviationPostShock);
    const polRetail = runsByScenario[scenario.key].map((s) => s.metrics.retailInvestorPnl);
    const polDrawdowns = runsByScenario[scenario.key].map((s) => s.metrics.maxDrawdownPct);

    pairedComparisons[scenario.key] = {
      vsBaseline: 'scenarioA',
      absPriceDeviationEffect: pairedBootstrapCI(baseDevs, polDevs, {
        seed: `${experimentId}:${scenario.key}:dev`
      }),
      retailPnlEffect: pairedBootstrapCI(baseRetail, polRetail, {
        seed: `${experimentId}:${scenario.key}:retail`
      }),
      maxDrawdownEffect: pairedBootstrapCI(baseDrawdowns, polDrawdowns, {
        seed: `${experimentId}:${scenario.key}:dd`
      })
    };
  }

  // Build unified multi-scenario chart series
  const tickLength = scenarioSummaries.scenarioA?.meanTrajectory?.length || 0;
  const combinedChartSeries = [];
  for (let i = 0; i < tickLength; i += 1) {
    const pt = {
      tick: scenarioSummaries.scenarioA.meanTrajectory[i].tick,
      fundamentalValue: scenarioSummaries.scenarioA.meanTrajectory[i].fundamentalValue,
      scenarioA: scenarioSummaries.scenarioA.meanTrajectory[i].meanPrice,
      scenarioB: scenarioSummaries.scenarioB?.meanTrajectory[i]?.meanPrice,
      scenarioC: scenarioSummaries.scenarioC?.meanTrajectory[i]?.meanPrice
    };
    if (scenarioSummaries.scenarioD) {
      pt.scenarioD = scenarioSummaries.scenarioD.meanTrajectory[i]?.meanPrice;
    }
    combinedChartSeries.push(pt);
  }

  return {
    experimentId,
    seeds: seedList,
    config: validConfig,
    agentExecutionMode,
    scenarioSummaries,
    pairedComparisons,
    combinedChartSeries,
    bundles: allBundles
  };
}
