import { z } from 'zod';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import { describePolicyMechanically } from '../policies/policySchema.js';
import { getGatewayStatus, invokeTrueFoundryChat } from '../gateway/truefoundryGateway.js';
import { decideSyntheticModelProfileAction } from '../simulation/traders.js';

export const TradingDecisionZodSchema = z.object({
  action: z.enum(['BUY', 'SELL', 'HOLD', 'CANCEL']),
  quantity: z.number().int().min(0).max(500),
  limitPrice: z.number().min(0).max(100000),
  decisionSummary: z.string().min(3).max(280)
});

function buildNeutralTradingSystemPrompt(promptStyle = 'neutral_mechanical') {
  const styleInstruction =
    promptStyle === 'cautious_institutional'
      ? 'Prioritize downside capital preservation and liquidity availability when volatility rises.'
      : 'Evaluate price, portfolio constraints, and active market mechanics objectively according to your assigned trading objective and risk tolerance.';

  return `You are an automated virtual stock market participant trading a single synthetic equity in Indian Rupees (₹).
${styleInstruction}
You cannot directly set market prices; you may only submit a limit order (BUY or SELL), CANCEL open orders, or HOLD.
Respond strictly with a JSON object matching:
{
  "action": "BUY" | "SELL" | "HOLD" | "CANCEL",
  "quantity": integer (0 if HOLD or CANCEL, otherwise positive integer within available cash/holdings),
  "limitPrice": number (positive limit price in ₹, e.g. 94.50),
  "decisionSummary": "One concise sentence summarizing the observable market reason for this action."
}`;
}

function shouldInvokeLiveModelThisTick({ tick, marketState }) {
  // Invoke all 5 strategic AI traders at the two decisive regulatory microstructure events:
  // 1. Exogenous shock onset (captures pre-halt magnet selling vs value buying under disclosed rule)
  // 2. Call-auction reopening after a halt (or post-shock price discovery tick 20 when no halt is active)
  if (marketState.shockThisTick || marketState.isReopeningAuction) return true;
  if (tick === 20 && marketState.policy?.ruleType === 'baseline') return true;
  return false;
}

export function createLiveTradingDecisionProvider({
  allowFallbackOnError = true,
  useCache = true
} = {}) {
  return async function liveDecisionProvider({
    simulationId,
    experimentId,
    tick,
    trader,
    marketState,
    availableCash,
    availableShares,
    promptStyle = 'neutral_mechanical',
    rng
  }) {
    const gateway = getGatewayStatus();
    if (!gateway.configured) {
      const synthetic = decideSyntheticModelProfileAction({
        trader,
        modelKey: trader.assignedModel || 'MODEL_ALPHA',
        marketState,
        availableCash,
        availableShares,
        promptStyle,
        rng
      });
      return { decision: synthetic, cacheHit: false, latencyMs: 0, source: 'synthetic_substitute' };
    }

    // Periodic / significant-event invocation to control inference cost
    if (!shouldInvokeLiveModelThisTick({ tick, marketState })) {
      return {
        decision: {
          action: 'HOLD',
          quantity: 0,
          limitPrice: marketState.currentPrice,
          decisionSummary: 'Periodic evaluation cadence: maintaining position between market events.'
        },
        cacheHit: true,
        latencyMs: 0,
        source: 'cadence_hold'
      };
    }

    const maxAffordable = Math.floor(availableCash / Math.max(1, marketState.currentPrice));
    const observationPayload = {
      currentTick: tick,
      currentMarketPrice: marketState.currentPrice,
      recentPriceHistory: marketState.priceHistory,
      availableCash: Number(availableCash.toFixed(2)),
      maxAffordableSharesAtCurrentPrice: maxAffordable,
      availableStockHoldings: availableShares,
      tradingCategory: trader.category,
      tradingObjective: trader.objective,
      riskTolerance: trader.riskTolerance,
      economicNews: marketState.news,
      marketPhase: marketState.isReopeningAuction ? 'REOPENING_CALL_AUCTION' : 'CONTINUOUS_TRADING',
      activeMarketMechanics: describePolicyMechanically(marketState.policy),
      previousDecisions: (trader.recentDecisions || []).slice(-3)
    };

    const sysMsg = new SystemMessage(buildNeutralTradingSystemPrompt(promptStyle));
    const usrMsg = new HumanMessage(
      `Market Observation Snapshot:\n${JSON.stringify(observationPayload, null, 2)}`
    );

    try {
      const res = await invokeTrueFoundryChat({
        modelAlias: trader.assignedModel || 'MODEL_A',
        experimentId: experimentId || simulationId,
        agentRole: `trader:${trader.traderId}`,
        systemPrompt: String(sysMsg.content),
        userPrompt: String(usrMsg.content),
        temperature: 0.15,
        maxTokens: 240,
        timeoutMs: 28000,
        maxRetries: 3,
        useCache,
        jsonMode: true
      });

      const raw = res.parsed || {};
      const normalized = {
        action: String(raw.action || 'HOLD').toUpperCase(),
        quantity:
          String(raw.action || 'HOLD').toUpperCase() === 'HOLD' ||
          String(raw.action || 'HOLD').toUpperCase() === 'CANCEL'
            ? 0
            : Math.max(1, Math.round(Number(raw.quantity) || 1)),
        limitPrice: Number(
          Number(raw.limitPrice || marketState.currentPrice).toFixed(2)
        ),
        decisionSummary: String(
          raw.decisionSummary || 'Executed structured order decision via TrueFoundry gateway.'
        ).slice(0, 275)
      };

      const validated = TradingDecisionZodSchema.parse(normalized);
      return {
        decision: validated,
        cacheHit: res.cacheHit,
        latencyMs: res.latencyMs,
        source: 'truefoundry_live'
      };
    } catch (err) {
      if (!allowFallbackOnError) throw err;
      // CRITICAL INTEGRITY GUARD: Never silently substitute synthetic trader profiles during a Live AI run!
      // Instead, fail-safe into a transparent protective HOLD no-op order and log the exact gateway error code.
      return {
        decision: {
          action: 'HOLD',
          quantity: 0,
          limitPrice: marketState.currentPrice,
          decisionSummary: `[LIVE_AI_FAILURE_RECOVERY: ${err.code || 'GATEWAY_ERROR'}] Protective HOLD after bounded retry; zero synthetic substitution.`
        },
        cacheHit: false,
        latencyMs: 0,
        source: 'live_failure_safe_hold',
        degradedError: err.code || 'GATEWAY_ERROR'
      };
    }
  };
}
