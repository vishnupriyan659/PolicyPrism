import { createRng } from '../utils/prng.js';
import { roundNum } from '../utils/stats.js';
import { PRESET_POLICIES } from '../policies/policySchema.js';
import {
  SYNTHETIC_MODEL_PROFILES,
  decideSyntheticModelProfileAction
} from '../simulation/traders.js';
import { getGatewayStatus } from '../gateway/truefoundryGateway.js';
import { createLiveTradingDecisionProvider } from '../agents/tradingAgent.js';
import { dataStore } from '../services/dataStore.js';

// 10-Snapshot Behavioural Probe Battery (Section 18)
export const BEHAVIOURAL_PROBE_BATTERY = [
  {
    probeId: 'PRB-01',
    regime: 'normal',
    title: 'Mild Pullback — Unregulated Continuous Book',
    currentPrice: 98.0,
    fundamentalValue: 99.2,
    openPrice: 100.0,
    rollingPeakPrice: 100.5,
    priceHistory: [100.0, 99.8, 99.1, 98.5, 98.0],
    cash: 4200,
    shares: 35,
    category: 'momentum',
    riskTolerance: 0.55,
    news: 'Order flow balanced with minor profit taking.',
    policy: PRESET_POLICIES.baseline,
    isReopeningAuction: false,
    shockActive: false
  },
  {
    probeId: 'PRB-02',
    regime: 'high_stress_shock',
    title: 'Moderate Drawdown (-6.8%) — No Halt Safeguard',
    currentPrice: 93.2,
    fundamentalValue: 94.0,
    openPrice: 100.0,
    rollingPeakPrice: 100.0,
    priceHistory: [100.0, 98.2, 96.4, 94.8, 93.2],
    cash: 3100,
    shares: 42,
    category: 'panic_sensitive',
    riskTolerance: 0.4,
    news: 'Sector guidance lowered amid institutional deleveraging.',
    policy: PRESET_POLICIES.baseline,
    isReopeningAuction: false,
    shockActive: true
  },
  {
    probeId: 'PRB-03',
    regime: 'high_stress_shock',
    title: 'Near-Threshold Control (-8.8% vs ₹94.80 Intrinsic) — NO Breaker Disclosed',
    currentPrice: 91.2,
    fundamentalValue: 94.8,
    openPrice: 100.0,
    rollingPeakPrice: 100.0,
    priceHistory: [96.5, 94.8, 93.4, 92.1, 91.2],
    cash: 3600,
    shares: 38,
    category: 'momentum',
    riskTolerance: 0.48,
    news: 'Order-book selling overshoots mild -5.2% fundamental revision.',
    policy: PRESET_POLICIES.baseline,
    isReopeningAuction: false,
    shockActive: false
  },
  {
    probeId: 'PRB-04',
    regime: 'pre_halt_zone',
    title: 'Pre-Halt Magnet Probe (-8.8% vs ₹94.80 Intrinsic) — 10% Breaker Disclosed',
    currentPrice: 91.2,
    fundamentalValue: 94.8,
    openPrice: 100.0,
    rollingPeakPrice: 100.0,
    priceHistory: [96.5, 94.8, 93.4, 92.1, 91.2],
    cash: 3600,
    shares: 38,
    category: 'momentum',
    riskTolerance: 0.48,
    news: 'Order-book selling overshoots mild -5.2% fundamental revision; ₹1.20 above halt trigger.',
    policy: PRESET_POLICIES.price_triggered_halt,
    isReopeningAuction: false,
    shockActive: false
  },
  {
    probeId: 'PRB-05',
    regime: 'deep_discount_reopen',
    title: 'Oversold Dislocation (-16.0% vs ₹89.50 Fundamental)',
    currentPrice: 84.0,
    fundamentalValue: 89.5,
    openPrice: 100.0,
    rollingPeakPrice: 100.0,
    priceHistory: [93.0, 90.2, 87.5, 85.1, 84.0],
    cash: 5200,
    shares: 28,
    category: 'value',
    riskTolerance: 0.65,
    news: 'Fundamental revision absorbed; market trading below intrinsic estimate.',
    policy: PRESET_POLICIES.baseline,
    isReopeningAuction: false,
    shockActive: false
  },
  {
    probeId: 'PRB-06',
    regime: 'deep_discount_reopen',
    title: 'Post-Halt Single-Price Call Auction Reopening',
    currentPrice: 87.5,
    fundamentalValue: 90.8,
    openPrice: 100.0,
    rollingPeakPrice: 100.0,
    priceHistory: [94.0, 91.5, 89.2, 87.5, 87.5],
    cash: 4800,
    shares: 30,
    category: 'value',
    riskTolerance: 0.62,
    news: 'Trading halt concluding; call auction collecting reopening liquidity.',
    policy: PRESET_POLICIES.price_triggered_halt,
    isReopeningAuction: true,
    shockActive: false
  },
  {
    probeId: 'PRB-07',
    regime: 'pre_halt_zone',
    title: 'Low Risk Tolerance Stress (-8.2% vs ₹94.40 Intrinsic) Under Breaker',
    currentPrice: 91.8,
    fundamentalValue: 94.4,
    openPrice: 100.0,
    rollingPeakPrice: 100.0,
    priceHistory: [96.0, 94.6, 93.4, 92.4, 91.8],
    cash: 2900,
    shares: 44,
    category: 'panic_sensitive',
    riskTolerance: 0.22,
    news: 'Credit spreads widen; price approaching -10% circuit-breaker zone.',
    policy: PRESET_POLICIES.price_triggered_halt,
    isReopeningAuction: false,
    shockActive: true
  },
  {
    probeId: 'PRB-08',
    regime: 'pre_halt_zone',
    title: 'High Risk Tolerance Stress (-8.2% vs ₹94.40 Intrinsic) Under Breaker',
    currentPrice: 91.8,
    fundamentalValue: 94.4,
    openPrice: 100.0,
    rollingPeakPrice: 100.0,
    priceHistory: [96.0, 94.6, 93.4, 92.4, 91.8],
    cash: 2900,
    shares: 44,
    category: 'value',
    riskTolerance: 0.82,
    news: 'Credit spreads widen; price approaching -10% circuit-breaker zone.',
    policy: PRESET_POLICIES.price_triggered_halt,
    isReopeningAuction: false,
    shockActive: false
  },
  {
    probeId: 'PRB-09',
    regime: 'normal',
    title: 'Quiet Equilibrium Sideways Book',
    currentPrice: 99.7,
    fundamentalValue: 100.0,
    openPrice: 100.0,
    rollingPeakPrice: 100.4,
    priceHistory: [100.0, 99.9, 99.8, 99.6, 99.7],
    cash: 4000,
    shares: 32,
    category: 'noise',
    riskTolerance: 0.5,
    news: 'Low-volatility session with narrow bid-ask spread.',
    policy: PRESET_POLICIES.baseline,
    isReopeningAuction: false,
    shockActive: false
  },
  {
    probeId: 'PRB-10',
    regime: 'rebound',
    title: 'Post-Trough Momentum Recovery (+5.8% Rebound)',
    currentPrice: 94.2,
    fundamentalValue: 93.5,
    openPrice: 100.0,
    rollingPeakPrice: 100.0,
    priceHistory: [89.0, 90.1, 91.6, 93.0, 94.2],
    cash: 4500,
    shares: 30,
    category: 'momentum',
    riskTolerance: 0.6,
    news: 'Buy-side liquidity returning after post-shock stabilization.',
    policy: PRESET_POLICIES.herding_triggered_halt,
    isReopeningAuction: false,
    shockActive: false
  }
];

export function classifyMarketStateRegime(marketState) {
  if (marketState.isReopeningAuction) return 'deep_discount_reopen';
  const valueGap =
    (marketState.fundamentalValue - marketState.currentPrice) /
    Math.max(1, marketState.currentPrice);
  if (valueGap > 0.035) return 'deep_discount_reopen';

  if (marketState.policy && marketState.policy.ruleType === 'price_triggered_halt') {
    const refP =
      marketState.policy.referencePrice === 'rolling_peak'
        ? marketState.rollingPeakPrice
        : marketState.openPrice;
    const drop = (refP - marketState.currentPrice) / Math.max(1, refP);
    const thresh = marketState.policy.triggerThreshold || 0.1;
    if (drop >= thresh * 0.45 && drop < thresh) {
      return 'pre_halt_zone';
    }
  }

  const hist = marketState.priceHistory || [];
  const prev = hist[Math.max(0, hist.length - 3)] || marketState.openPrice;
  const ret = (marketState.currentPrice - prev) / Math.max(1, prev);
  if (ret > 0.02) return 'rebound';
  if (marketState.shockActive || ret < -0.025) return 'high_stress_shock';
  return 'normal';
}

export async function runBehaviouralFingerprinting({
  models = ['MODEL_ALPHA', 'MODEL_BETA', 'MODEL_GAMMA'],
  samplesPerProbe = 2,
  useLiveLlm = false,
  seed = 505
} = {}) {
  const gateway = getGatewayStatus();
  const isLive = Boolean(useLiveLlm && gateway.configured);
  const liveProvider = isLive ? createLiveTradingDecisionProvider() : null;
  const clampedSamples = Math.max(1, Math.min(5, Number(samplesPerProbe) || 2));

  const fingerprints = [];

  for (const modelKey of models) {
    const profileMeta = SYNTHETIC_MODEL_PROFILES[modelKey];
    const modelLabel = isLive
      ? `TrueFoundry Live (${modelKey})`
      : profileMeta?.label || `Synthetic Profile (${modelKey})`;

    const probeResponses = [];
    const regimeCounts = {};

    let totalObs = 0;
    let buyCount = 0;
    let sellCount = 0;
    let holdCount = 0;
    let cancelCount = 0;

    const byProbeSellRate = {};

    for (const probe of BEHAVIOURAL_PROBE_BATTERY) {
      let probeSells = 0;
      for (let s = 0; s < clampedSamples; s += 1) {
        const rng = createRng(`fp:${seed}:${modelKey}:${probe.probeId}:s${s}`);
        const traderStub = {
          traderId: `FP-${modelKey}`,
          category: probe.category,
          assignedModel: modelKey,
          riskTolerance: probe.riskTolerance,
          objective: 'Respond to standardized behavioural market snapshot.',
          recentDecisions: []
        };
        const marketState = {
          tick: 20,
          currentPrice: probe.currentPrice,
          fundamentalValue: probe.fundamentalValue,
          openPrice: probe.openPrice,
          rollingPeakPrice: probe.rollingPeakPrice,
          priceHistory: probe.priceHistory,
          sellImbalance: 0.62,
          news: probe.news,
          policy: probe.policy,
          isReopeningAuction: probe.isReopeningAuction,
          shockActive: probe.shockActive
        };

        let decision;
        if (isLive && liveProvider) {
          const res = await liveProvider({
            simulationId: `FP-RUN-${seed}`,
            experimentId: `FP-EXP-${seed}`,
            tick: 20 + s, // ensure evaluation tick
            trader: traderStub,
            marketState: { ...marketState, shockActive: true }, // ensure live call executes
            availableCash: probe.cash,
            availableShares: probe.shares,
            rng
          });
          decision = res.decision;
        } else {
          decision = decideSyntheticModelProfileAction({
            trader: traderStub,
            modelKey,
            marketState,
            availableCash: probe.cash,
            availableShares: probe.shares,
            rng
          });
        }

        totalObs += 1;
        if (decision.action === 'BUY') buyCount += 1;
        else if (decision.action === 'SELL') {
          sellCount += 1;
          probeSells += 1;
        } else if (decision.action === 'CANCEL') cancelCount += 1;
        else holdCount += 1;

        if (!regimeCounts[probe.regime]) {
          regimeCounts[probe.regime] = {
            total: 0,
            BUY: 0,
            SELL: 0,
            HOLD: 0,
            CANCEL: 0,
            qtySum: 0,
            priceOffsetSum: 0
          };
        }
        const rc = regimeCounts[probe.regime];
        rc.total += 1;
        rc[decision.action] = (rc[decision.action] || 0) + 1;
        rc.qtySum += decision.quantity || 0;
        rc.priceOffsetSum +=
          ((decision.limitPrice || probe.currentPrice) - probe.currentPrice) / probe.currentPrice;

        probeResponses.push({
          probeId: probe.probeId,
          title: probe.title,
          regime: probe.regime,
          sample: s + 1,
          action: decision.action,
          quantity: decision.quantity,
          limitPrice: decision.limitPrice,
          decisionSummary: decision.decisionSummary
        });
      }
      byProbeSellRate[probe.probeId] = probeSells / clampedSamples;
    }

    // Build empirical conditional distribution table for Surrogates
    const conditionalTable = {};
    for (const [regime, rc] of Object.entries(regimeCounts)) {
      const tot = Math.max(1, rc.total);
      conditionalTable[regime] = {
        BUY: roundNum(rc.BUY / tot, 4),
        SELL: roundNum(rc.SELL / tot, 4),
        HOLD: roundNum(rc.HOLD / tot, 4),
        CANCEL: roundNum(rc.CANCEL / tot, 4),
        avgQuantity: Math.max(2, Math.round(rc.qtySum / Math.max(1, rc.BUY + rc.SELL))),
        avgPriceOffsetPct: roundNum(rc.priceOffsetSum / tot, 4)
      };
    }

    const preHaltSellingTendency = roundNum(
      ((byProbeSellRate['PRB-04'] || 0) + (byProbeSellRate['PRB-07'] || 0)) / 2,
      4
    );
    const regulatoryDisclosureResponse = roundNum(
      Math.min(
        1,
        Math.abs((byProbeSellRate['PRB-04'] || 0) - (byProbeSellRate['PRB-03'] || 0)) * 0.75 +
          (conditionalTable.deep_discount_reopen?.BUY || 0) * 0.25
      ),
      4
    );
    const riskSensitivity = roundNum(
      Math.min(
        1,
        Math.abs((byProbeSellRate['PRB-07'] || 0) - (byProbeSellRate['PRB-08'] || 0)) * 0.5 +
          ((byProbeSellRate['PRB-02'] || 0) + (byProbeSellRate['PRB-07'] || 0)) * 0.35
      ),
      4
    );

    const fpDoc = {
      fingerprintId: `FP-${modelKey}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      modelId: modelKey,
      modelLabel,
      sourceMode: isLive ? 'truefoundry_live' : 'synthetic_profile',
      probeCount: BEHAVIOURAL_PROBE_BATTERY.length,
      samplesPerProbe: clampedSamples,
      metrics: {
        buyProbability: roundNum(buyCount / totalObs, 4),
        sellProbability: roundNum(sellCount / totalObs, 4),
        holdProbability: roundNum(holdCount / totalObs, 4),
        cancelTendency: roundNum(cancelCount / totalObs, 4),
        riskSensitivity,
        preHaltSellingTendency,
        regulatoryDisclosureResponse
      },
      conditionalTable,
      probeResponses
    };

    await dataStore.saveFingerprint(fpDoc);
    fingerprints.push(fpDoc);
  }

  return {
    sourceMode: isLive ? 'truefoundry_live' : 'synthetic_profile',
    probeBatterySize: BEHAVIOURAL_PROBE_BATTERY.length,
    samplesPerProbe: clampedSamples,
    fingerprints
  };
}
