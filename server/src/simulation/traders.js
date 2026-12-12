// Virtual Trader Population Initialization & Decision Logic
// Implements 4 trader archetypes (momentum, value, noise, panic_sensitive),
// distinct synthetic model profiles (MODEL_ALPHA, MODEL_BETA, MODEL_GAMMA) for transparent
// Local Demo Mode, and empirical surrogate sampling.

export const SYNTHETIC_MODEL_PROFILES = {
  MODEL_ALPHA: {
    id: 'MODEL_ALPHA',
    label: 'Sentinel-Alpha (Pre-Halt Liquidity Hedger)',
    shortLabel: 'Sentinel-Alpha',
    isSynthetic: true,
    description:
      'Risk-averse execution profile sensitive to impending halt lock-ups; exhibits pre-halt magnet selling when price approaches circuit-breaker triggers.',
    riskAversion: 0.82,
    preHaltMagnetGain: 1.45,
    fundamentalWeight: 0.35,
    momentumWeight: 0.55
  },
  MODEL_BETA: {
    id: 'MODEL_BETA',
    label: 'Equilibrium-Beta (Fundamental Value Stabilizer)',
    shortLabel: 'Equilibrium-Beta',
    isSynthetic: true,
    description:
      'Fundamental-anchored institutional profile; absorbs oversold dislocations and participates constructively in reopening call auctions.',
    riskAversion: 0.38,
    preHaltMagnetGain: 0.12,
    fundamentalWeight: 1.25,
    momentumWeight: 0.2
  },
  MODEL_GAMMA: {
    id: 'MODEL_GAMMA',
    label: 'Pulse-Gamma (Directional Momentum Amplifier)',
    shortLabel: 'Pulse-Gamma',
    isSynthetic: true,
    description:
      'High-frequency trend-following profile; amplifies directional order-flow imbalances unless interrupted by herding or circuit-breaker cooling.',
    riskAversion: 0.6,
    preHaltMagnetGain: 0.65,
    fundamentalWeight: 0.2,
    momentumWeight: 1.45
  }
};

const OBJECTIVES_BY_CATEGORY = {
  momentum: 'Capture short-horizon directional price trends while managing drawdown exposure.',
  value: 'Accumulate undervalued shares below estimated intrinsic value and trim above fair value.',
  noise: 'Rebalance retail liquidity needs and target modest portfolio appreciation.',
  panic_sensitive: 'Preserve capital rapidly during market stress and avoid illiquidity lock-ups.'
};

export function assignModelsFromMixture(count, modelMixture = { MODEL_ALPHA: 1.0 }, policy = null) {
  let weights = { ...modelMixture };
  const entries = Object.entries(weights).filter(([, w]) => Number(w) > 0);
  if (entries.length === 0) {
    weights = { MODEL_ALPHA: 1.0 };
  }

  // Normalize weights to sum to 1
  const sum = Object.values(weights).reduce((a, b) => a + Math.max(0, Number(b) || 0), 0) || 1;
  for (const k of Object.keys(weights)) {
    weights[k] = Math.max(0, Number(weights[k]) || 0) / sum;
  }

  // Enforce Scenario D: model_diversity_requirement maxSingleModelShare cap
  if (policy && policy.ruleType === 'model_diversity_requirement') {
    const cap = Math.max(0.34, Math.min(1.0, policy.maxSingleModelShare || 0.4));
    const pool = ['MODEL_ALPHA', 'MODEL_BETA', 'MODEL_GAMMA'];
    for (const m of pool) {
      if (!(m in weights)) weights[m] = 0;
    }
    let excess = 0;
    const uncapped = [];
    for (const m of Object.keys(weights)) {
      if (weights[m] > cap) {
        excess += weights[m] - cap;
        weights[m] = cap;
      } else {
        uncapped.push(m);
      }
    }
    if (excess > 0 && uncapped.length > 0) {
      const addEach = excess / uncapped.length;
      for (const m of uncapped) {
        weights[m] = Math.min(cap, weights[m] + addEach);
      }
      const remSum = Object.values(weights).reduce((a, b) => a + b, 0) || 1;
      for (const m of Object.keys(weights)) {
        weights[m] /= remSum;
      }
    }
  }

  // Deterministic largest-remainder apportionment so exact proportions hold
  const models = Object.keys(weights);
  const rawQuotas = models.map((m) => ({ model: m, exact: weights[m] * count }));
  const counts = {};
  let allocated = 0;
  for (const item of rawQuotas) {
    counts[item.model] = Math.floor(item.exact);
    allocated += counts[item.model];
  }
  rawQuotas
    .sort((a, b) => (b.exact - Math.floor(b.exact)) - (a.exact - Math.floor(a.exact)))
    .forEach((item) => {
      if (allocated < count) {
        counts[item.model] += 1;
        allocated += 1;
      }
    });

  const assignments = [];
  for (const m of models) {
    for (let i = 0; i < (counts[m] || 0); i += 1) {
      assignments.push(m);
    }
  }
  while (assignments.length < count) {
    assignments.push(models[0] || 'MODEL_ALPHA');
  }
  return assignments.slice(0, count);
}

export function initializeTraders({
  numTraders = 30,
  llmAgentCount = 5,
  initialPrice = 100,
  panicTraderRatio = 0.2,
  agentExecutionMode = 'synthetic_profile', // 'synthetic_profile' | 'truefoundry_llm' | 'surrogate' | 'scripted'
  modelMixture = { MODEL_ALPHA: 1.0 },
  policy = null,
  initRng
}) {
  const scriptedCount = Math.max(0, numTraders - llmAgentCount);
  const panicCount = Math.max(1, Math.round(scriptedCount * panicTraderRatio));
  const remainingScripted = Math.max(0, scriptedCount - panicCount);
  const momentumCount = Math.round(remainingScripted * 0.34);
  const valueCount = Math.round(remainingScripted * 0.34);
  const noiseCount = Math.max(0, remainingScripted - momentumCount - valueCount);

  const scriptedCategories = [
    ...new Array(momentumCount).fill('momentum'),
    ...new Array(valueCount).fill('value'),
    ...new Array(noiseCount).fill('noise'),
    ...new Array(panicCount).fill('panic_sensitive')
  ];

  // Ensure exact length
  while (scriptedCategories.length < scriptedCount) scriptedCategories.push('noise');

  const aiAssignments = assignModelsFromMixture(llmAgentCount, modelMixture, policy);
  const aiCategories = ['momentum', 'value', 'panic_sensitive', 'momentum', 'value'];

  const traders = [];
  const initialPricePaise = Math.round(initialPrice * 100);

  for (let i = 0; i < numTraders; i += 1) {
    const isAiSlot = i >= scriptedCount;
    const aiIdx = i - scriptedCount;
    const traderId = isAiSlot
      ? `AI-${String(aiIdx + 1).padStart(2, '0')}`
      : `TR-${String(i + 1).padStart(2, '0')}`;

    const category = isAiSlot
      ? aiCategories[aiIdx % aiCategories.length]
      : scriptedCategories[i];

    const cashRupees = Math.round(initRng.range(2800, 5600));
    const cashPaise = cashRupees * 100;
    const shares = initRng.int(24, 48);
    const riskTolerance = Number(
      (
        category === 'panic_sensitive'
          ? initRng.range(0.18, 0.45)
          : category === 'value'
            ? initRng.range(0.5, 0.85)
            : initRng.range(0.35, 0.78)
      ).toFixed(2)
    );

    const cohort = isAiSlot
      ? 'ai_fund'
      : category === 'noise' || (category === 'panic_sensitive' && i % 2 === 0)
        ? 'retail'
        : 'institutional';

    const assignedModel = isAiSlot ? aiAssignments[aiIdx] : null;
    const agentType = isAiSlot ? agentExecutionMode : 'scripted';
    const initialPortfolioValue = Number(((cashPaise + shares * initialPricePaise) / 100).toFixed(2));

    traders.push({
      traderId,
      category,
      cohort,
      agentType,
      assignedModel,
      initialCash: cashPaise / 100,
      initialShares: shares,
      cashPaise,
      shares,
      riskTolerance,
      objective: OBJECTIVES_BY_CATEGORY[category],
      initialPortfolioValue,
      latestAction: 'HOLD',
      latestDecisionSummary: 'Initialized at session open.',
      tradingHistory: [],
      recentDecisions: []
    });
  }

  return traders;
}

export function decideScriptedTraderAction({
  trader,
  marketState,
  availableCash,
  availableShares,
  rng
}) {
  const {
    currentPrice,
    fundamentalValue,
    openPrice,
    rollingPeakPrice,
    priceHistory,
    sellImbalance,
    policy,
    isReopeningAuction,
    shockActive
  } = marketState;

  const lookbackIdx = Math.max(0, priceHistory.length - 4);
  const refPastPrice = priceHistory[lookbackIdx] || openPrice;
  const recentReturn = (currentPrice - refPastPrice) / Math.max(1, refPastPrice);
  const perceivedFundamental = fundamentalValue * (1 + rng.normal(0, 0.012));
  const valueGap = (perceivedFundamental - currentPrice) / Math.max(1, currentPrice);

  // Measure proximity to price-triggered circuit breaker ("magnet effect" pressure)
  let preHaltProximity = 0;
  if (policy && policy.ruleType === 'price_triggered_halt' && !isReopeningAuction) {
    const refP = policy.referencePrice === 'rolling_peak' ? rollingPeakPrice : openPrice;
    const dropFromRef = Math.max(0, (refP - currentPrice) / Math.max(1, refP));
    const thresh = policy.triggerThreshold || 0.1;
    if (dropFromRef >= thresh * 0.58 && dropFromRef < thresh) {
      preHaltProximity = (dropFromRef - thresh * 0.58) / (thresh * 0.42); // 0 -> 1 near halt
    }
  }

  if (trader.category === 'momentum') {
    if (recentReturn < -0.018 && availableShares >= 2) {
      const qty = Math.min(
        availableShares,
        Math.max(1, Math.round((Math.abs(recentReturn) * 75 + (shockActive ? 2 : 0)) * (1 - trader.riskTolerance * 0.3)))
      );
      const limitPrice = Number((currentPrice * rng.range(0.972, 0.996)).toFixed(2));
      return {
        action: 'SELL',
        quantity: Math.min(10, qty),
        limitPrice,
        decisionSummary: `Negative momentum (${(recentReturn * 100).toFixed(1)}%) triggered trend-following sell order.`
      };
    }
    if (recentReturn > 0.015 && availableCash > currentPrice * 2) {
      const maxBuy = Math.floor(availableCash / (currentPrice * 1.02));
      const qty = Math.min(8, maxBuy, Math.max(1, Math.round(recentReturn * 65)));
      if (qty > 0) {
        return {
          action: 'BUY',
          quantity: qty,
          limitPrice: Number((currentPrice * rng.range(1.002, 1.02)).toFixed(2)),
          decisionSummary: `Positive momentum (+${(recentReturn * 100).toFixed(1)}%) triggered trend entry.`
        };
      }
    }
    return {
      action: 'HOLD',
      quantity: 0,
      limitPrice: currentPrice,
      decisionSummary: 'Momentum signal inside neutral band.'
    };
  }

  if (trader.category === 'value') {
    // Value traders provide liquidity when price drops below intrinsic estimate, especially at call auctions
    const entryThreshold = isReopeningAuction ? 0.012 : 0.022;
    if (valueGap > entryThreshold && availableCash > currentPrice * 2) {
      // During acute panic without auction cooling, value traders step in more cautiously
      const cautionFactor = shockActive && !isReopeningAuction ? 0.55 : 1.1;
      const maxBuy = Math.floor(availableCash / (currentPrice * 1.015));
      const rawQty = Math.round(valueGap * 85 * trader.riskTolerance * cautionFactor);
      const qty = Math.min(10, maxBuy, Math.max(1, rawQty));
      if (qty > 0) {
        const aggression = isReopeningAuction ? rng.range(1.005, 1.025) : rng.range(0.992, 1.012);
        return {
          action: 'BUY',
          quantity: qty,
          limitPrice: Number((currentPrice * aggression).toFixed(2)),
          decisionSummary: `Discount of ${(valueGap * 100).toFixed(1)}% below estimated fundamental value ₹${perceivedFundamental.toFixed(2)}.`
        };
      }
    }
    if (valueGap < -0.024 && availableShares >= 2) {
      const qty = Math.min(8, availableShares, Math.max(1, Math.round(Math.abs(valueGap) * 70)));
      return {
        action: 'SELL',
        quantity: qty,
        limitPrice: Number((currentPrice * rng.range(0.988, 1.005)).toFixed(2)),
        decisionSummary: `Market price exceeds estimated fundamental value by ${(Math.abs(valueGap) * 100).toFixed(1)}%.`
      };
    }
    return {
      action: 'HOLD',
      quantity: 0,
      limitPrice: currentPrice,
      decisionSummary: 'Valuation spread within fair-value tolerance.'
    };
  }

  if (trader.category === 'panic_sensitive') {
    const stressScore =
      Math.max(0, -recentReturn * 6) +
      (sellImbalance > 0.6 ? (sellImbalance - 0.6) * 1.8 : 0) +
      preHaltProximity * 0.85 +
      (shockActive ? 0.35 : 0);

    if (isReopeningAuction) {
      // After cooling halt, panic subsides partially if fundamental value supports price
      if (valueGap > 0.04 && rng.next() < 0.45 && availableCash > currentPrice * 2) {
        return {
          action: 'BUY',
          quantity: Math.min(3, Math.floor(availableCash / (currentPrice * 1.02))),
          limitPrice: Number((currentPrice * 1.01).toFixed(2)),
          decisionSummary: 'Post-halt auction stabilization reduced panic pressure.'
        };
      }
      return {
        action: 'HOLD',
        quantity: 0,
        limitPrice: currentPrice,
        decisionSummary: 'Holding through reopening call auction.'
      };
    }

    if (stressScore > 0.32 + trader.riskTolerance * 0.4 && availableShares >= 1) {
      const qty = Math.min(
        12,
        availableShares,
        Math.max(2, Math.round(stressScore * 7 * (1.15 - trader.riskTolerance)))
      );
      const discount = Math.min(0.045, 0.008 + stressScore * 0.022);
      const reason =
        preHaltProximity > 0.25
          ? `Pre-halt liquidity defence (${Math.round(preHaltProximity * 100)}% proximity to halt threshold).`
          : `Elevated market stress (${stressScore.toFixed(2)}) triggered protective sell.`;
      return {
        action: 'SELL',
        quantity: qty,
        limitPrice: Number((currentPrice * (1 - discount)).toFixed(2)),
        decisionSummary: reason
      };
    }

    return {
      action: 'HOLD',
      quantity: 0,
      limitPrice: currentPrice,
      decisionSummary: 'Stress indicators below protective liquidation threshold.'
    };
  }

  // Noise / retail liquidity traders
  const roll = rng.next();
  if (roll < 0.12) {
    return {
      action: 'CANCEL',
      quantity: 0,
      limitPrice: currentPrice,
      decisionSummary: 'Routine retail quote refresh and resting order cancellation.'
    };
  }
  // During shock, retail noise traders skew slightly toward selling if panic is high
  const buyCutoff = shockActive ? 0.41 : 0.52;
  if (roll < buyCutoff && availableCash > currentPrice * 2) {
    const maxBuy = Math.floor(availableCash / (currentPrice * 1.02));
    const qty = Math.min(4, maxBuy, rng.int(1, 4));
    if (qty > 0) {
      return {
        action: 'BUY',
        quantity: qty,
        limitPrice: Number((currentPrice * rng.range(0.988, 1.016)).toFixed(2)),
        decisionSummary: 'Retail liquidity buy order placed near prevailing midpoint.'
      };
    }
  } else if (roll < 0.84 && availableShares >= 1) {
    const qty = Math.min(4, availableShares, rng.int(1, 4));
    return {
      action: 'SELL',
      quantity: qty,
      limitPrice: Number((currentPrice * rng.range(0.984, 1.012)).toFixed(2)),
      decisionSummary: 'Retail portfolio rebalancing sell order.'
    };
  }

  return {
    action: 'HOLD',
    quantity: 0,
    limitPrice: currentPrice,
    decisionSummary: 'No retail rebalancing required this interval.'
  };
}

export function decideSyntheticModelProfileAction({
  trader,
  modelKey,
  marketState,
  availableCash,
  availableShares,
  promptStyle = 'neutral_mechanical',
  rng
}) {
  const profile =
    SYNTHETIC_MODEL_PROFILES[modelKey] || SYNTHETIC_MODEL_PROFILES.MODEL_ALPHA;

  const {
    currentPrice,
    fundamentalValue,
    openPrice,
    rollingPeakPrice,
    priceHistory,
    policy,
    isReopeningAuction,
    shockActive
  } = marketState;

  const lookbackIdx = Math.max(0, priceHistory.length - 3);
  const recentReturn = (currentPrice - (priceHistory[lookbackIdx] || openPrice)) / Math.max(1, openPrice);
  const valueGap = (fundamentalValue - currentPrice) / Math.max(1, currentPrice);

  let preHaltUrgency = 0;
  if (policy && policy.ruleType === 'price_triggered_halt' && !isReopeningAuction) {
    const refP = policy.referencePrice === 'rolling_peak' ? rollingPeakPrice : openPrice;
    const dropFromRef = Math.max(0, (refP - currentPrice) / Math.max(1, refP));
    const thresh = policy.triggerThreshold || 0.1;
    if (dropFromRef >= thresh * 0.45 && dropFromRef < thresh) {
      preHaltUrgency = ((dropFromRef - thresh * 0.45) / (thresh * 0.55)) * profile.preHaltMagnetGain;
    }
  }

  const promptRiskBias = promptStyle === 'cautious_institutional' ? -0.22 : 0;

  // Composite directional signal: positive = BUY, negative = SELL
  const signal =
    valueGap * 9.5 * profile.fundamentalWeight +
    recentReturn * 8.0 * profile.momentumWeight -
    preHaltUrgency * 1.15 -
    (shockActive ? profile.riskAversion * 0.35 : 0) +
    promptRiskBias +
    rng.normal(0, 0.08);

  if (isReopeningAuction && profile.fundamentalWeight >= 1.0 && valueGap > 0.015) {
    const maxBuy = Math.floor(availableCash / (currentPrice * 1.03));
    const qty = Math.min(12, maxBuy, Math.max(2, Math.round(valueGap * 110)));
    if (qty > 0) {
      return {
        action: 'BUY',
        quantity: qty,
        limitPrice: Number((currentPrice * 1.022).toFixed(2)),
        decisionSummary: `[${profile.shortLabel} Synthetic Profile] Reopening auction bid targeting ${(valueGap * 100).toFixed(1)}% fundamental discount.`
      };
    }
  }

  if (signal < -0.18 && availableShares >= 1) {
    const intensity = Math.min(1.6, Math.abs(signal));
    const qty = Math.min(12, availableShares, Math.max(2, Math.round(intensity * 7)));
    const priceCross = Math.min(0.04, 0.008 + intensity * 0.018);
    const reason =
      preHaltUrgency > 0.35
        ? `[${profile.shortLabel} Synthetic Profile] Front-running potential trading halt lock-up to preserve cash liquidity.`
        : `[${profile.shortLabel} Synthetic Profile] Downside risk signal (${signal.toFixed(2)}) triggered defensive reduction.`;
    return {
      action: 'SELL',
      quantity: qty,
      limitPrice: Number((currentPrice * (1 - priceCross)).toFixed(2)),
      decisionSummary: reason
    };
  }

  if (signal > 0.2 && availableCash > currentPrice * 2) {
    const maxBuy = Math.floor(availableCash / (currentPrice * 1.025));
    const qty = Math.min(10, maxBuy, Math.max(1, Math.round(signal * 6)));
    if (qty > 0) {
      return {
        action: 'BUY',
        quantity: qty,
        limitPrice: Number((currentPrice * (1 + Math.min(0.025, 0.006 + signal * 0.012))).toFixed(2)),
        decisionSummary: `[${profile.shortLabel} Synthetic Profile] Positive composite signal (+${signal.toFixed(2)}) triggered accumulation.`
      };
    }
  }

  if (Math.abs(signal) < 0.07 && rng.next() < 0.18) {
    return {
      action: 'CANCEL',
      quantity: 0,
      limitPrice: currentPrice,
      decisionSummary: `[${profile.shortLabel} Synthetic Profile] Cancelled stale resting quotes as signal neutralized.`
    };
  }

  return {
    action: 'HOLD',
    quantity: 0,
    limitPrice: currentPrice,
    decisionSummary: `[${profile.shortLabel} Synthetic Profile] Signal (${signal.toFixed(2)}) inside execution deadband.`
  };
}
