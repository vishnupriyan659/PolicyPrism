import { createPairedStreams } from '../utils/prng.js';
import {
  roundNum,
  safeMean,
  safeStd,
  computePairwiseDirectionCorrelation,
  calculateEffectiveIndependentTraders
} from '../utils/stats.js';
import { MarketConfigZodSchema, PolicyZodSchema, PRESET_POLICIES } from '../policies/policySchema.js';
import { OrderBook } from './orderBook.js';
import {
  initializeTraders,
  decideScriptedTraderAction,
  decideSyntheticModelProfileAction
} from './traders.js';

function precomputeExogenousTrajectory({
  durationTicks,
  initialPrice,
  shockTick,
  shockIntensity,
  exogenousRng
}) {
  const trajectory = [];
  let f = initialPrice;

  for (let t = 1; t <= durationTicks; t += 1) {
    let shockStepDrop = 0;
    let news = 'Normal market conditions. Order flow balanced across liquidity tiers.';
    let shockActive = false;

    if (shockIntensity > 0) {
      if (t === shockTick) {
        shockStepDrop = shockIntensity * 0.58;
        shockActive = true;
        news = `Macro stress bulletin: sector earnings outlook revised downward (-${Math.round(shockIntensity * 100)}% fundamental adjustment).`;
      } else if (t === shockTick + 1) {
        shockStepDrop = shockIntensity * 0.27;
        shockActive = true;
        news = 'Follow-on liquidity tightening across institutional credit desks.';
      } else if (t === shockTick + 2) {
        shockStepDrop = shockIntensity * 0.15;
        shockActive = true;
        news = 'Post-shock repricing continues as desks digest updated fundamental guidance.';
      } else if (t > shockTick + 2 && t <= shockTick + 7) {
        shockActive = t <= shockTick + 4;
        news = 'Fundamental revision absorbed; value desks assessing dislocation from intrinsic value.';
      }
    }

    const noisePct = exogenousRng.normal(0, 0.0032);
    f = Math.max(10, f * (1 - shockStepDrop + noisePct));

    trajectory.push({
      tick: t,
      fundamentalValue: Number(f.toFixed(2)),
      news,
      shockThisTick: t === shockTick && shockIntensity > 0,
      shockActive
    });
  }
  return trajectory;
}

export async function runMarketSimulation({
  simulationId = `SIM-${Date.now()}`,
  experimentId = null,
  scenarioKey = 'custom',
  config = {},
  policy = PRESET_POLICIES.baseline,
  agentExecutionMode = 'synthetic_profile', // 'scripted' | 'synthetic_profile' | 'truefoundry_llm' | 'surrogate'
  aiDecisionProvider = null,
  onTick = null
} = {}) {
  const validConfig = MarketConfigZodSchema.parse(config);
  const validPolicy = PolicyZodSchema.parse({
    ...PRESET_POLICIES.baseline,
    ...policy
  });

  const streams = createPairedStreams(validConfig.seed);
  const exogenousPath = precomputeExogenousTrajectory({
    durationTicks: validConfig.durationTicks,
    initialPrice: validConfig.initialPrice,
    shockTick: validConfig.shockTick,
    shockIntensity: validConfig.shockIntensity,
    exogenousRng: streams.exogenous
  });

  const traders = initializeTraders({
    numTraders: validConfig.numTraders,
    llmAgentCount: validConfig.llmAgentCount,
    initialPrice: validConfig.initialPrice,
    panicTraderRatio: validConfig.panicTraderRatio,
    agentExecutionMode,
    modelMixture: validConfig.modelMixture,
    policy: validPolicy,
    initRng: streams.populationInit
  });

  const tradersById = new Map(traders.map((tr) => [tr.traderId, tr]));
  const orderBook = new OrderBook(simulationId);

  const initialTotalCashPaise = traders.reduce((acc, tr) => acc + tr.cashPaise, 0);
  const initialTotalShares = traders.reduce((acc, tr) => acc + tr.shares, 0);
  const initialRetailEquity = traders
    .filter((tr) => tr.cohort === 'retail')
    .reduce((acc, tr) => acc + tr.initialPortfolioValue, 0);

  let currentPricePaise = Math.round(validConfig.initialPrice * 100);
  const openPricePaise = currentPricePaise;
  let rollingPeakPricePaise = currentPricePaise;
  let prevTickPricePaise = currentPricePaise;

  let haltActive = false;
  let haltRemainingTicks = 0;
  let cooldownRemainingTicks = 0;
  let haltsTriggered = 0;
  let totalHaltedTicks = 0;

  const priceHistory = [validConfig.initialPrice];
  const priceSeries = [];
  const events = [];
  const decisions = [];
  const haltEvents = [];

  // Track signed direction vectors (-1 SELL, 0 HOLD/CANCEL, +1 BUY) for AI/monoculture correlation
  const aiDirectionVectors = {};
  const allDirectionVectors = {};
  for (const tr of traders) {
    allDirectionVectors[tr.traderId] = [];
    if (tr.cohort === 'ai_fund' || tr.assignedModel) {
      aiDirectionVectors[tr.traderId] = [];
    }
  }

  let eventSeq = 0;
  let decisionSeq = 0;
  let lastSellImbalance = 0.5;
  let preHaltWindowSellVolume = 0;
  let postShockTotalSubmittedVolume = 0;

  const pushEvent = (tick, eventType, severity, message, details = {}) => {
    eventSeq += 1;
    const ev = {
      eventId: `${simulationId}-EVT-${String(eventSeq).padStart(4, '0')}`,
      simulationId,
      tick,
      eventType,
      severity,
      message,
      details
    };
    events.push(ev);
    return ev;
  };

  pushEvent(
    0,
    'SESSION_OPEN',
    'info',
    `Virtual market opened at ₹${validConfig.initialPrice.toFixed(2)} with ${validConfig.numTraders} traders under policy ${validPolicy.policyId} (${validPolicy.ruleType}).`,
    { policyId: validPolicy.policyId, ruleType: validPolicy.ruleType, seed: validConfig.seed }
  );

  for (let idx = 0; idx < exogenousPath.length; idx += 1) {
    const exo = exogenousPath[idx];
    const tick = exo.tick;
    prevTickPricePaise = currentPricePaise;

    if (exo.shockThisTick) {
      pushEvent(
        tick,
        'ECONOMIC_SHOCK',
        'critical',
        `Exogenous economic shock (-${Math.round(validConfig.shockIntensity * 100)}% fundamental adjustment): ${exo.news}`,
        { fundamentalValue: exo.fundamentalValue, shockIntensity: validConfig.shockIntensity }
      );
    }

    let tickTrades = [];
    let tickVolume = 0;
    let tickBuyOrderVol = 0;
    let tickSellOrderVol = 0;
    let reopenedThisTick = false;
    let haltStartedThisTick = false;
    let auctionClearingPrice = null;
    const wasHaltedAtTickStart = haltActive;

    if (haltActive && haltRemainingTicks > 1) {
      // Active halt suspension tick: NO trade execution allowed, simulation clock advances!
      haltRemainingTicks -= 1;
      totalHaltedTicks += 1;
      for (const tr of traders) {
        allDirectionVectors[tr.traderId].push(0);
        if (tr.traderId in aiDirectionVectors) aiDirectionVectors[tr.traderId].push(0);
      }
      pushEvent(
        tick,
        'HALT_ACTIVE',
        'warning',
        `Trading suspended under regulatory halt (${haltRemainingTicks} tick(s) remaining before reopening).`,
        { haltRemainingTicks, frozenPrice: currentPricePaise / 100 }
      );
    } else {
      const isReopeningAuction = haltActive && haltRemainingTicks === 1;
      if (isReopeningAuction) {
        totalHaltedTicks += 1;
      }

      const marketState = {
        tick,
        currentPrice: currentPricePaise / 100,
        fundamentalValue: exo.fundamentalValue,
        openPrice: openPricePaise / 100,
        rollingPeakPrice: rollingPeakPricePaise / 100,
        priceHistory: priceHistory.slice(-10),
        sellImbalance: lastSellImbalance,
        news: exo.news,
        policy: validPolicy,
        isReopeningAuction,
        shockActive: exo.shockActive,
        shockThisTick: Boolean(exo.shockThisTick)
      };

      // Pre-fetch AI trader decisions concurrently (throttled by gateway MAX_CONCURRENCY)
      // while preserving 100% deterministic order-book submission sequence below.
      const prefetchedAiDecisions = new Map();
      if (aiDecisionProvider) {
        const aiTraders = traders.filter((tr) => tr.agentType !== 'scripted');
        const resolvedList = await Promise.all(
          aiTraders.map(async (tr) => {
            const trRng = streams.forTraderTick(tr.traderId, tick);
            const avCash = orderBook.getAvailableCashPaise(tr) / 100;
            const avShares = orderBook.getAvailableShares(tr);
            const res = await aiDecisionProvider({
              simulationId,
              experimentId,
              tick,
              trader: tr,
              marketState,
              availableCash: avCash,
              availableShares: avShares,
              promptStyle: validConfig.promptStyle,
              rng: trRng
            });
            return [tr.traderId, res];
          })
        );
        for (const [tid, res] of resolvedList) {
          prefetchedAiDecisions.set(tid, res);
        }
      }

      // Collect actions from all traders in strict deterministic order
      for (const trader of traders) {
        const traderRng = streams.forTraderTick(trader.traderId, tick);
        const availableCash = orderBook.getAvailableCashPaise(trader) / 100;
        const availableShares = orderBook.getAvailableShares(trader);

        let decision = null;
        let cacheHit = false;
        let latencyMs = 0;
        let decisionSource = trader.agentType === 'scripted' ? 'scripted_rule' : 'synthetic_profile';
        let degradedError = null;

        const isAiTrader = trader.agentType !== 'scripted';
        if (isAiTrader && aiDecisionProvider) {
          const res = prefetchedAiDecisions.get(trader.traderId);
          decision = res.decision;
          cacheHit = Boolean(res.cacheHit);
          latencyMs = Number(res.latencyMs || 0);
          decisionSource = res.source || 'truefoundry_live';
          degradedError = res.degradedError || null;
        } else if (isAiTrader) {
          decision = decideSyntheticModelProfileAction({
            trader,
            modelKey: trader.assignedModel || 'MODEL_ALPHA',
            marketState,
            availableCash,
            availableShares,
            promptStyle: validConfig.promptStyle,
            rng: traderRng
          });
        } else {
          decision = decideScriptedTraderAction({
            trader,
            marketState,
            availableCash,
            availableShares,
            rng: traderRng
          });
        }

        const dirVal = decision.action === 'BUY' ? 1 : decision.action === 'SELL' ? -1 : 0;
        allDirectionVectors[trader.traderId].push(dirVal);
        if (trader.traderId in aiDirectionVectors) {
          aiDirectionVectors[trader.traderId].push(dirVal);
        }

        let executionOutcome = 'no_order';
        if (decision.action === 'CANCEL') {
          const cancelled = orderBook.cancelTraderOrders(trader.traderId, 'agent_cancel');
          executionOutcome = cancelled > 0 ? `cancelled_${cancelled}` : 'nothing_to_cancel';
        } else if (decision.action === 'BUY' || decision.action === 'SELL') {
          const sub = orderBook.submitOrder({
            tick,
            trader,
            side: decision.action,
            quantity: Math.round(Number(decision.quantity) || 0),
            limitPrice: Number(decision.limitPrice) || marketState.currentPrice,
            phase: isReopeningAuction ? 'reopening_call_auction' : 'continuous'
          });

          if (sub.accepted) {
            executionOutcome = 'accepted';
            if (decision.action === 'BUY') tickBuyOrderVol += sub.order.quantity;
            if (decision.action === 'SELL') tickSellOrderVol += sub.order.quantity;
          } else {
            executionOutcome = `rejected:${sub.reason}`;
            pushEvent(
              tick,
              'ORDER_REJECTED',
              'info',
              `Order from ${trader.traderId} (${decision.action} ${decision.quantity} @ ₹${Number(decision.limitPrice).toFixed(2)}) rejected: ${sub.reason}.`,
              { traderId: trader.traderId, reason: sub.reason }
            );
          }
        }

        trader.latestAction = decision.action;
        trader.latestDecisionSummary = decision.decisionSummary;
        trader.recentDecisions.push({
          tick,
          action: decision.action,
          quantity: decision.quantity,
          limitPrice: decision.limitPrice
        });
        if (trader.recentDecisions.length > 6) trader.recentDecisions.shift();

        // Persist AI agent decisions + notable scripted decisions for Observatory
        if (isAiTrader || decision.action !== 'HOLD' || tick === validConfig.shockTick) {
          decisionSeq += 1;
          decisions.push({
            decisionId: `${simulationId}-DEC-${String(decisionSeq).padStart(4, '0')}`,
            simulationId,
            experimentId,
            tick,
            traderId: trader.traderId,
            traderCategory: trader.category,
            agentType: trader.agentType,
            assignedModel: trader.assignedModel,
            action: decision.action,
            quantity: decision.quantity || 0,
            limitPrice: decision.limitPrice || marketState.currentPrice,
            decisionSummary: decision.decisionSummary,
            observationSnapshot: {
              price: marketState.currentPrice,
              fundamental: marketState.fundamentalValue,
              availableCash: Number(availableCash.toFixed(2)),
              availableShares,
              isReopeningAuction
            },
            executionOutcome,
            source: decisionSource,
            degradedError,
            cacheHit,
            latencyMs
          });
        }
      }

      const totalSubmittedVol = tickBuyOrderVol + tickSellOrderVol;
      lastSellImbalance =
        totalSubmittedVol > 0 ? tickSellOrderVol / totalSubmittedVol : 0.5;

      if (tick >= validConfig.shockTick) {
        postShockTotalSubmittedVolume += totalSubmittedVol;
      }

      // Track pre-halt selling pressure when price is between 50% and 100% of halt drop threshold
      if (!isReopeningAuction && validPolicy.ruleType !== 'baseline') {
        const refPaise =
          validPolicy.referencePrice === 'rolling_peak'
            ? rollingPeakPricePaise
            : openPricePaise;
        const dropNow = Math.max(0, (refPaise - currentPricePaise) / Math.max(1, refPaise));
        const thresh = validPolicy.triggerThreshold || 0.1;
        if (dropNow >= thresh * 0.45 && dropNow < thresh) {
          preHaltWindowSellVolume += tickSellOrderVol;
          if (lastSellImbalance >= 0.68 && tickSellOrderVol >= 8) {
            pushEvent(
              tick,
              'PRE_HALT_PRESSURE',
              'warning',
              `Elevated pre-halt selling concentration (${Math.round(lastSellImbalance * 100)}% sell flow) near circuit-breaker threshold.`,
              { sellShare: roundNum(lastSellImbalance, 3), sellVolume: tickSellOrderVol }
            );
          }
        }
      }

      if (isReopeningAuction) {
        if (validPolicy.reopeningMethod === 'call_auction') {
          const auctionRes = orderBook.matchCallAuction({
            tick,
            tradersById,
            referencePricePaise: currentPricePaise
          });
          tickTrades = auctionRes.trades;
          tickVolume = auctionRes.volume;
          if (auctionRes.clearingPricePaise) {
            currentPricePaise = auctionRes.clearingPricePaise;
            auctionClearingPrice = currentPricePaise / 100;
          }
        } else {
          const contRes = orderBook.matchContinuous({
            tick,
            tradersById,
            haltActive: false
          });
          tickTrades = contRes.trades;
          tickVolume = contRes.volume;
          if (contRes.lastTradePricePaise) {
            currentPricePaise = contRes.lastTradePricePaise;
            auctionClearingPrice = currentPricePaise / 100;
          }
        }

        haltActive = false;
        haltRemainingTicks = 0;
        cooldownRemainingTicks = validPolicy.cooldownTicks || 4;
        reopenedThisTick = true;

        pushEvent(
          tick,
          'CALL_AUCTION_REOPEN',
          'info',
          `Market reopened via ${validPolicy.reopeningMethod === 'call_auction' ? 'single-price call auction' : 'continuous book'} at ₹${(currentPricePaise / 100).toFixed(2)} (matched ${tickVolume} shares).`,
          {
            reopenPrice: currentPricePaise / 100,
            volume: tickVolume,
            method: validPolicy.reopeningMethod
          }
        );

        const lastHalt = haltEvents[haltEvents.length - 1];
        if (lastHalt) {
          lastHalt.reopenTick = tick;
          lastHalt.reopenPrice = currentPricePaise / 100;
          lastHalt.reopenVolume = tickVolume;
        }
      } else {
        // Normal continuous limit-order matching
        const matchRes = orderBook.matchContinuous({
          tick,
          tradersById,
          haltActive: false
        });
        tickTrades = matchRes.trades;
        tickVolume = matchRes.volume;
        if (matchRes.lastTradePricePaise) {
          currentPricePaise = matchRes.lastTradePricePaise;
        }

        if (currentPricePaise > rollingPeakPricePaise) {
          rollingPeakPricePaise = currentPricePaise;
        }

        if (cooldownRemainingTicks > 0) {
          cooldownRemainingTicks -= 1;
        }

        // Evaluate regulatory halt triggers (prevent immediate re-halt via cooldownRemainingTicks === 0)
        if (
          validPolicy.ruleType !== 'baseline' &&
          cooldownRemainingTicks === 0 &&
          tick < validConfig.durationTicks - 1
        ) {
          const refPaise =
            validPolicy.referencePrice === 'rolling_peak'
              ? rollingPeakPricePaise
              : validPolicy.referencePrice === 'previous_tick'
                ? prevTickPricePaise
                : openPricePaise;

          const dropPct = (refPaise - currentPricePaise) / Math.max(1, refPaise);
          let shouldTriggerHalt = false;
          let triggerReason = '';

          if (
            validPolicy.ruleType === 'price_triggered_halt' ||
            validPolicy.ruleType === 'model_diversity_requirement'
          ) {
            if (dropPct >= (validPolicy.triggerThreshold || 0.1)) {
              shouldTriggerHalt = true;
              triggerReason = `Price dropped ${(dropPct * 100).toFixed(2)}% below ${validPolicy.referencePrice} (threshold ${((validPolicy.triggerThreshold || 0.1) * 100).toFixed(1)}%).`;
            }
          } else if (validPolicy.ruleType === 'herding_triggered_halt') {
            const activeVol = tickBuyOrderVol + tickSellOrderVol;
            const sellRatio = activeVol >= 6 ? tickSellOrderVol / activeVol : 0;
            const dropFromOpen = (openPricePaise - currentPricePaise) / Math.max(1, openPricePaise);
            if (
              sellRatio >= (validPolicy.herdingThreshold || 0.72) &&
              dropFromOpen >= (validPolicy.triggerThreshold || 0.04)
            ) {
              shouldTriggerHalt = true;
              triggerReason = `Sell-side herding reached ${(sellRatio * 100).toFixed(1)}% of active volume during -${(dropFromOpen * 100).toFixed(1)}% drawdown.`;
            }
          }

          if (shouldTriggerHalt) {
            haltActive = true;
            haltRemainingTicks = validPolicy.haltDurationTicks || 5;
            haltsTriggered += 1;
            haltStartedThisTick = true;

            let cancelledOrders = 0;
            if (validPolicy.cancelOutstandingOrders !== false) {
              cancelledOrders = orderBook.cancelAllOpenOrders('regulatory_halt');
              if (cancelledOrders > 0) {
                pushEvent(
                  tick,
                  'ORDERS_CANCELLED',
                  'warning',
                  `Cancelled ${cancelledOrders} outstanding resting orders upon halt activation.`,
                  { cancelledOrders }
                );
              }
            }

            haltEvents.push({
              haltIndex: haltsTriggered,
              triggerTick: tick,
              triggerPrice: currentPricePaise / 100,
              durationTicks: haltRemainingTicks,
              reason: triggerReason,
              cancelledOrders,
              reopenTick: null,
              reopenPrice: null,
              reopenVolume: 0
            });

            pushEvent(
              tick,
              'HALT_TRIGGERED',
              'critical',
              `Regulatory trading halt activated for ${haltRemainingTicks} ticks: ${triggerReason}`,
              {
                triggerPrice: currentPricePaise / 100,
                haltDurationTicks: haltRemainingTicks,
                cancelledOrders
              }
            );
          }
        }
      }
    }

    // Strict Cash & Share Conservation Audit every tick
    let tickCashPaise = 0;
    let tickShares = 0;
    for (const tr of traders) {
      if (tr.cashPaise < 0) {
        throw new Error(`Negative cash balance detected on ${tr.traderId} at tick ${tick}`);
      }
      if (tr.shares < 0) {
        throw new Error(`Negative share holdings detected on ${tr.traderId} at tick ${tick}`);
      }
      tickCashPaise += tr.cashPaise;
      tickShares += tr.shares;
    }
    if (tickCashPaise !== initialTotalCashPaise) {
      throw new Error(
        `Cash conservation violated at tick ${tick}: expected ${initialTotalCashPaise}, got ${tickCashPaise}`
      );
    }
    if (tickShares !== initialTotalShares) {
      throw new Error(
        `Share conservation violated at tick ${tick}: expected ${initialTotalShares}, got ${tickShares}`
      );
    }

    const currentPrice = currentPricePaise / 100;
    priceHistory.push(currentPrice);

    // Rolling volatility over recent 6 ticks
    const recentPrices = priceHistory.slice(-7);
    const recentReturns = [];
    for (let k = 1; k < recentPrices.length; k += 1) {
      recentReturns.push((recentPrices[k] - recentPrices[k - 1]) / recentPrices[k - 1]);
    }
    const rollingVolatility = roundNum(safeStd(recentReturns) * 100, 3);

    const retailEquityNow = traders
      .filter((tr) => tr.cohort === 'retail')
      .reduce((acc, tr) => acc + (tr.cashPaise + tr.shares * currentPricePaise) / 100, 0);

    const bookSnap = orderBook.getBookSnapshot();
    const tickPoint = {
      tick,
      price: currentPrice,
      fundamentalValue: exo.fundamentalValue,
      absDeviation: roundNum(Math.abs(currentPrice - exo.fundamentalValue), 3),
      volume: tickVolume,
      buyOrderVolume: tickBuyOrderVol,
      sellOrderVolume: tickSellOrderVol,
      sellHerdingIndex: roundNum(lastSellImbalance, 3),
      haltActive: wasHaltedAtTickStart && !reopenedThisTick,
      haltTriggeredThisTick: haltStartedThisTick,
      reopenedThisTick,
      auctionClearingPrice,
      shockThisTick: exo.shockThisTick,
      rollingVolatility,
      retailPnl: roundNum(retailEquityNow - initialRetailEquity, 2),
      bestBid: bookSnap.bestBid,
      bestAsk: bookSnap.bestAsk,
      tradeCount: tickTrades.length
    };

    priceSeries.push(tickPoint);
    if (onTick) {
      await onTick(tickPoint);
    }
  }

  const finalPrice = currentPricePaise / 100;
  pushEvent(
    validConfig.durationTicks,
    'SESSION_CLOSE',
    'info',
    `Session closed at ₹${finalPrice.toFixed(2)} (fundamental ₹${priceSeries[priceSeries.length - 1]?.fundamentalValue.toFixed(2)}).`,
    { finalPrice, totalTrades: orderBook.allTrades.length }
  );

  // Finalize trader summaries
  const finalTraders = traders.map((tr) => {
    const finalCash = tr.cashPaise / 100;
    const finalPortfolioValue = Number(
      ((tr.cashPaise + tr.shares * currentPricePaise) / 100).toFixed(2)
    );
    const pnl = Number((finalPortfolioValue - tr.initialPortfolioValue).toFixed(2));
    const pnlPct = Number(((pnl / Math.max(1, tr.initialPortfolioValue)) * 100).toFixed(2));
    return {
      traderId: tr.traderId,
      category: tr.category,
      cohort: tr.cohort,
      agentType: tr.agentType,
      assignedModel: tr.assignedModel,
      initialCash: tr.initialCash,
      initialShares: tr.initialShares,
      finalCash,
      finalShares: tr.shares,
      riskTolerance: tr.riskTolerance,
      objective: tr.objective,
      initialPortfolioValue: tr.initialPortfolioValue,
      finalPortfolioValue,
      pnl,
      pnlPct,
      latestAction: tr.latestAction,
      latestDecisionSummary: tr.latestDecisionSummary,
      tradingHistory: tr.tradingHistory.slice(-20)
    };
  });

  // Compute primary & secondary evaluation metrics
  const fixedPostShockTick = Math.min(validConfig.durationTicks, validConfig.shockTick + 10);
  const evalPoint =
    priceSeries.find((p) => p.tick === fixedPostShockTick) || priceSeries[priceSeries.length - 1];
  const absPriceDeviationFixedClock = roundNum(
    Math.abs(evalPoint.price - evalPoint.fundamentalValue),
    4
  );

  const postShockSeries = priceSeries.filter((p) => p.tick >= validConfig.shockTick);
  const meanPostShockAbsDeviation = roundNum(
    safeMean(postShockSeries.map((p) => Math.abs(p.price - p.fundamentalValue))),
    4
  );

  const retailTraders = finalTraders.filter((t) => t.cohort === 'retail');
  const retailInvestorPnl = roundNum(
    retailTraders.reduce((acc, t) => acc + t.pnl, 0),
    2
  );
  const retailInitialTotal = retailTraders.reduce((acc, t) => acc + t.initialPortfolioValue, 0);
  const retailInvestorPnlPct = roundNum(
    (retailInvestorPnl / Math.max(1, retailInitialTotal)) * 100,
    3
  );

  // Max drawdown %
  let peak = validConfig.initialPrice;
  let maxDrawdown = 0;
  for (const p of priceSeries) {
    if (p.price > peak) peak = p.price;
    const dd = (peak - p.price) / Math.max(1, peak);
    if (dd > maxDrawdown) maxDrawdown = dd;
  }

  // Realized tick return volatility (%)
  const tickReturns = [];
  for (let i = 1; i < priceHistory.length; i += 1) {
    tickReturns.push((priceHistory[i] - priceHistory[i - 1]) / priceHistory[i - 1]);
  }
  const realizedVolatilityPct = roundNum(safeStd(tickReturns) * 100, 4);

  const totalTradingVolume = orderBook.allTrades.reduce((acc, t) => acc + t.quantity, 0);
  const validSubmittedShares = orderBook.allOrders
    .filter((o) => o.status !== 'REJECTED')
    .reduce((acc, o) => acc + o.quantity, 0);
  const filledOrderShares = totalTradingVolume * 2; // each matched share fills 1 buy + 1 sell share
  const orderFillRate =
    validSubmittedShares > 0 ? roundNum(Math.min(1, filledOrderShares / validSubmittedShares), 4) : 0;

  const preHaltSellingPressure =
    postShockTotalSubmittedVolume > 0
      ? roundNum(preHaltWindowSellVolume / postShockTotalSubmittedVolume, 4)
      : 0;

  // Recovery 5 ticks after first reopening
  let postReopeningRecoveryPct = null;
  const firstReopen = haltEvents.find((h) => h.reopenTick !== null);
  if (firstReopen) {
    const targetRecoveryTick = Math.min(validConfig.durationTicks, firstReopen.reopenTick + 5);
    const ptAfter = priceSeries.find((p) => p.tick === targetRecoveryTick);
    if (ptAfter && firstReopen.triggerPrice > 0) {
      postReopeningRecoveryPct = roundNum(
        ((ptAfter.price - firstReopen.triggerPrice) / firstReopen.triggerPrice) * 100,
        3
      );
    }
  }

  // AI Agent Correlation & Effective Independent Traders
  const aiIds = Object.keys(aiDirectionVectors);
  const corrResult =
    aiIds.length >= 2
      ? computePairwiseDirectionCorrelation(aiDirectionVectors)
      : computePairwiseDirectionCorrelation(allDirectionVectors);
  const nEffResult = calculateEffectiveIndependentTraders(
    corrResult.traderIds.length,
    corrResult.meanCorrelation
  );

  const herdingPeak = roundNum(
    Math.max(...priceSeries.map((p) => p.sellHerdingIndex || 0)),
    4
  );
  const meanSellHerding = roundNum(
    safeMean(postShockSeries.map((p) => p.sellHerdingIndex || 0.5)),
    4
  );

  const metrics = {
    initialPrice: validConfig.initialPrice,
    finalPrice,
    finalFundamentalValue: priceSeries[priceSeries.length - 1]?.fundamentalValue,
    fixedEvaluationTick: fixedPostShockTick,
    absPriceDeviationPostShock: absPriceDeviationFixedClock,
    meanPostShockAbsDeviation,
    retailInvestorPnl,
    retailInvestorPnlPct,
    maxDrawdownPct: roundNum(maxDrawdown * 100, 3),
    realizedVolatilityPct,
    totalTradingVolume,
    totalTrades: orderBook.allTrades.length,
    orderFillRate,
    preHaltSellingPressure,
    haltTriggered: haltsTriggered > 0,
    haltCount: haltsTriggered,
    totalHaltedTicks,
    postReopeningRecoveryPct,
    herdingIndexPeak: herdingPeak,
    meanSellHerdingIndex: meanSellHerding,
    pairwiseOrderCorrelation: corrResult.meanCorrelation,
    activeOnlyOrderCorrelation: corrResult.activeOnlyCorrelation,
    effectiveIndependentTraders: nEffResult.nEff,
    traderPopulationCount: corrResult.traderIds.length
  };

  const conservationAudit = {
    verified: true,
    initialTotalCash: initialTotalCashPaise / 100,
    finalTotalCash: traders.reduce((acc, t) => acc + t.cashPaise, 0) / 100,
    initialTotalShares,
    finalTotalShares: traders.reduce((acc, t) => acc + t.shares, 0),
    tradesExecutedDuringActiveHalts: 0,
    rejectedOrdersCount: orderBook.allOrders.filter((o) => o.status === 'REJECTED').length
  };

  const simulation = {
    simulationId,
    experimentId,
    scenarioKey,
    seed: validConfig.seed,
    mode: agentExecutionMode === 'truefoundry_llm' ? 'live_agentic' : 'local_demo',
    agentExecutionMode,
    policy: validPolicy,
    config: validConfig,
    metrics,
    conservationAudit,
    correlationDetails: corrResult,
    nEffDetails: nEffResult,
    priceSeries,
    haltEvents,
    finalTraders
  };

  return {
    simulation,
    traders: finalTraders,
    orders: orderBook.allOrders,
    trades: orderBook.allTrades,
    events,
    decisions
  };
}
