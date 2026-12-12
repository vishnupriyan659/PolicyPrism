import { z } from 'zod';

export const PolicyZodSchema = z.object({
  policyId: z.string().min(3).max(40),
  name: z.string().min(2).max(120).optional().default('Compiled Regulatory Safeguard'),
  naturalLanguageInput: z.string().optional().default(''),
  ruleType: z.enum([
    'baseline',
    'price_triggered_halt',
    'herding_triggered_halt',
    'model_diversity_requirement'
  ]),
  referencePrice: z
    .enum(['session_open', 'rolling_peak', 'previous_tick'])
    .optional()
    .default('session_open'),
  triggerThreshold: z.number().min(0.01).max(0.5).optional().default(0.1),
  herdingThreshold: z.number().min(0.5).max(0.99).optional().default(0.72),
  maxSingleModelShare: z.number().min(0.2).max(1.0).optional().default(0.4),
  haltDurationTicks: z.number().int().min(1).max(25).optional().default(5),
  cooldownTicks: z.number().int().min(1).max(20).optional().default(4),
  cancelOutstandingOrders: z.boolean().optional().default(true),
  reopeningMethod: z.enum(['call_auction', 'continuous']).optional().default('call_auction'),
  humanApprovalRequired: z.boolean().optional().default(true),
  approvedByHuman: z.boolean().optional().default(false)
});

export const MarketConfigZodSchema = z.object({
  initialPrice: z.number().min(10).max(10000).optional().default(100),
  numTraders: z.number().int().min(8).max(120).optional().default(30),
  llmAgentCount: z.number().int().min(0).max(30).optional().default(5),
  durationTicks: z.number().int().min(15).max(200).optional().default(50),
  shockTick: z.number().int().min(3).max(180).optional().default(15),
  shockIntensity: z.number().min(0).max(0.45).optional().default(0.14),
  panicTraderRatio: z.number().min(0.05).max(0.7).optional().default(0.2),
  seed: z.number().int().optional().default(101),
  seedCount: z.number().int().min(1).max(30).optional().default(5),
  useLiveLlm: z.boolean().optional().default(false),
  assignedModel: z.string().optional().default('MODEL_ALPHA'),
  modelMixture: z
    .record(z.string(), z.number().min(0).max(1))
    .optional()
    .default({ MODEL_ALPHA: 1.0 }),
  promptStyle: z
    .enum(['neutral_mechanical', 'cautious_institutional'])
    .optional()
    .default('neutral_mechanical')
});

export const PRESET_POLICIES = {
  baseline: {
    policyId: 'POL-BASE-000',
    name: 'Scenario A — Baseline (No Circuit Breaker)',
    naturalLanguageInput: 'Operate continuous trading with no new circuit breaker or trading halt intervention.',
    ruleType: 'baseline',
    referencePrice: 'session_open',
    triggerThreshold: 0.1,
    herdingThreshold: 0.72,
    maxSingleModelShare: 1.0,
    haltDurationTicks: 5,
    cooldownTicks: 4,
    cancelOutstandingOrders: false,
    reopeningMethod: 'continuous',
    humanApprovalRequired: false,
    approvedByHuman: true,
    compilationSource: 'preset'
  },
  price_triggered_halt: {
    policyId: 'POL-HALT-010',
    name: 'Scenario B — Price-Triggered Circuit Breaker (10% Drop)',
    naturalLanguageInput:
      'Suspend trading for five intervals when the stock price falls by 10% from its opening value, cancel outstanding orders, and reopen with a single-price call auction.',
    ruleType: 'price_triggered_halt',
    referencePrice: 'session_open',
    triggerThreshold: 0.1,
    herdingThreshold: 0.72,
    maxSingleModelShare: 1.0,
    haltDurationTicks: 5,
    cooldownTicks: 5,
    cancelOutstandingOrders: true,
    reopeningMethod: 'call_auction',
    humanApprovalRequired: true,
    approvedByHuman: true,
    compilationSource: 'preset'
  },
  herding_triggered_halt: {
    policyId: 'POL-HERD-072',
    name: 'Scenario C — Herding-Triggered Trading Halt (72% Sell Concentration)',
    naturalLanguageInput:
      'Trigger a 4-tick market cooling halt whenever directional sell order volume exceeds 72% of active order flow during downward price pressure, and reopen via call auction.',
    ruleType: 'herding_triggered_halt',
    referencePrice: 'session_open',
    triggerThreshold: 0.05,
    herdingThreshold: 0.72,
    maxSingleModelShare: 1.0,
    haltDurationTicks: 4,
    cooldownTicks: 5,
    cancelOutstandingOrders: true,
    reopeningMethod: 'call_auction',
    humanApprovalRequired: true,
    approvedByHuman: true,
    compilationSource: 'preset'
  },
  model_diversity_requirement: {
    policyId: 'POL-DIV-040',
    name: 'Scenario D — AI Model-Diversity Cap (Max 40% Single Model)',
    naturalLanguageInput:
      'Cap any single AI model family at 40% of automated trading agents to prevent monoculture herding, paired with a 12% emergency circuit breaker.',
    ruleType: 'model_diversity_requirement',
    referencePrice: 'session_open',
    triggerThreshold: 0.12,
    herdingThreshold: 0.75,
    maxSingleModelShare: 0.4,
    haltDurationTicks: 4,
    cooldownTicks: 5,
    cancelOutstandingOrders: true,
    reopeningMethod: 'call_auction',
    humanApprovalRequired: true,
    approvedByHuman: true,
    compilationSource: 'preset'
  }
};

const WORD_TO_NUMBER = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twelve: 12,
  fifteen: 15,
  twenty: 20
};

export function compilePolicyDeterministic(naturalLanguageText) {
  const raw = String(naturalLanguageText || '').trim();
  const lower = raw.toLowerCase();

  let ruleType = 'price_triggered_halt';
  if (
    lower.includes('no regulation') ||
    lower.includes('no new regulation') ||
    lower.includes('baseline') ||
    lower.includes('unregulated') ||
    lower.includes('no halt')
  ) {
    ruleType = 'baseline';
  } else if (
    lower.includes('diversity') ||
    lower.includes('monoculture') ||
    lower.includes('single model') ||
    lower.includes('model share') ||
    lower.includes('model cap')
  ) {
    ruleType = 'model_diversity_requirement';
  } else if (
    lower.includes('herd') ||
    lower.includes('correlated') ||
    lower.includes('sell concentration') ||
    lower.includes('selling pressure exceeds') ||
    lower.includes('imbalance')
  ) {
    ruleType = 'herding_triggered_halt';
  }

  // Extract percentage values
  const pctMatches = [...lower.matchAll(/(\d+(?:\.\d+)?)\s*%/g)].map((m) => Number(m[1]) / 100);

  let triggerThreshold = 0.1;
  let herdingThreshold = 0.72;
  let maxSingleModelShare = 0.4;

  if (ruleType === 'price_triggered_halt' && pctMatches.length > 0) {
    triggerThreshold = Math.min(0.45, Math.max(0.02, pctMatches[0]));
  } else if (ruleType === 'herding_triggered_halt') {
    const highPct = pctMatches.find((p) => p >= 0.5);
    const lowPct = pctMatches.find((p) => p < 0.5);
    if (highPct) herdingThreshold = Math.min(0.98, Math.max(0.5, highPct));
    if (lowPct) triggerThreshold = Math.min(0.4, Math.max(0.02, lowPct));
    else triggerThreshold = 0.04;
  } else if (ruleType === 'model_diversity_requirement') {
    const sharePct = pctMatches.find((p) => p >= 0.2 && p <= 0.9);
    if (sharePct) maxSingleModelShare = sharePct;
    const breakerPct = pctMatches.find((p) => p < 0.2);
    triggerThreshold = breakerPct || 0.12;
  }

  // Extract halt duration in ticks / intervals / steps / rounds / periods
  let haltDurationTicks = 5;
  const digitDurationMatch = lower.match(
    /(\d+)\s*(?:intervals?|ticks?|steps?|periods?|rounds?|bars?)/
  );
  if (digitDurationMatch) {
    haltDurationTicks = Math.min(25, Math.max(1, Number(digitDurationMatch[1])));
  } else {
    for (const [word, num] of Object.entries(WORD_TO_NUMBER)) {
      const re = new RegExp(`\\b${word}\\s+(?:intervals?|ticks?|steps?|periods?|rounds?)\\b`);
      if (re.test(lower)) {
        haltDurationTicks = num;
        break;
      }
    }
  }

  let referencePrice = 'session_open';
  if (lower.includes('peak') || lower.includes('high') || lower.includes('drawdown')) {
    referencePrice = 'rolling_peak';
  } else if (lower.includes('previous') || lower.includes('last tick')) {
    referencePrice = 'previous_tick';
  }

  const cancelOutstandingOrders = !(
    lower.includes('keep outstanding') ||
    lower.includes('retain orders') ||
    lower.includes('do not cancel')
  );

  const reopeningMethod = lower.includes('continuous') ? 'continuous' : 'call_auction';

  const suffix = String(Math.abs(hashQuick(raw)) % 900 + 100);
  const candidate = {
    policyId: `POL-${suffix}`,
    name: buildPolicyDisplayName(ruleType, {
      triggerThreshold,
      herdingThreshold,
      maxSingleModelShare,
      haltDurationTicks
    }),
    naturalLanguageInput: raw,
    ruleType,
    referencePrice,
    triggerThreshold: Number(triggerThreshold.toFixed(4)),
    herdingThreshold: Number(herdingThreshold.toFixed(4)),
    maxSingleModelShare: Number(maxSingleModelShare.toFixed(4)),
    haltDurationTicks,
    cooldownTicks: Math.max(3, Math.min(8, haltDurationTicks)),
    cancelOutstandingOrders: ruleType === 'baseline' ? false : cancelOutstandingOrders,
    reopeningMethod: ruleType === 'baseline' ? 'continuous' : reopeningMethod,
    humanApprovalRequired: true,
    approvedByHuman: false
  };

  const parsed = PolicyZodSchema.parse(candidate);
  return {
    ...parsed,
    compilationSource: 'deterministic_fallback',
    fallbackNotice:
      'Compiled via deterministic rule-template parser (TrueFoundry LLM gateway not configured or bypassed).'
  };
}

function hashQuick(s) {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) {
    h = (h * 31 + s.charCodeAt(i)) | 0;
  }
  return h;
}

export function buildPolicyDisplayName(ruleType, params) {
  if (ruleType === 'baseline') return 'Baseline — No New Regulation';
  if (ruleType === 'price_triggered_halt') {
    return `Price Circuit Breaker (-${Math.round((params.triggerThreshold || 0.1) * 100)}%, ${params.haltDurationTicks || 5} ticks)`;
  }
  if (ruleType === 'herding_triggered_halt') {
    return `Herding Cooling Halt (${Math.round((params.herdingThreshold || 0.72) * 100)}% sell flow, ${params.haltDurationTicks || 4} ticks)`;
  }
  return `Model-Diversity Mandate (Max ${Math.round((params.maxSingleModelShare || 0.4) * 100)}% per model)`;
}

export function describePolicyMechanically(policy) {
  // Neutral mechanical description for AI trading agents — ZERO leakage of research hypothesis!
  if (!policy || policy.ruleType === 'baseline') {
    return 'Market operates under continuous limit-order matching across all ticks with no circuit-breaker suspension rule.';
  }
  if (policy.ruleType === 'price_triggered_halt') {
    const pct = Math.round((policy.triggerThreshold || 0.1) * 1000) / 10;
    const refLabel =
      policy.referencePrice === 'rolling_peak'
        ? 'rolling session high'
        : policy.referencePrice === 'previous_tick'
          ? 'previous tick close'
          : 'session opening price';
    return `Trading Rule: If traded market price declines by ${pct}% or more from the ${refLabel}, continuous execution suspends for ${policy.haltDurationTicks} ticks. ${policy.cancelOutstandingOrders ? 'All resting open orders are cancelled on halt activation.' : 'Resting orders remain queued.'} Trading resumes via a ${policy.reopeningMethod === 'call_auction' ? 'single-price call auction' : 'continuous book reopening'}.`;
  }
  if (policy.ruleType === 'herding_triggered_halt') {
    const herdPct = Math.round((policy.herdingThreshold || 0.72) * 100);
    return `Trading Rule: If directional sell order volume reaches or exceeds ${herdPct}% of active tick order volume accompanied by a price drop exceeding ${Math.round((policy.triggerThreshold || 0.04) * 100)}%, continuous execution suspends for ${policy.haltDurationTicks} ticks, resting orders are ${policy.cancelOutstandingOrders ? 'cancelled' : 'retained'}, and trading reopens via ${policy.reopeningMethod === 'call_auction' ? 'single-price call auction' : 'continuous matching'}.`;
  }
  return `Trading Rule: Automated model allocation cap limits any single model family to ${Math.round((policy.maxSingleModelShare || 0.4) * 100)}% of AI trader slots, with an emergency price halt at -${Math.round((policy.triggerThreshold || 0.12) * 100)}% for ${policy.haltDurationTicks} ticks.`;
}
