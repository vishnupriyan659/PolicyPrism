import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import {
  PolicyZodSchema,
  compilePolicyDeterministic,
  buildPolicyDisplayName
} from '../policies/policySchema.js';
import { getGatewayStatus, invokeTrueFoundryChat } from '../gateway/truefoundryGateway.js';

const COMPILER_SYSTEM_PROMPT = `You are the PolicyPrism Regulatory Compiler Agent.
Convert a natural-language financial market safeguard into a JSON object matching this exact schema:
{
  "policyId": "POL-XXX",
  "name": "Concise descriptive title",
  "ruleType": "baseline" | "price_triggered_halt" | "herding_triggered_halt" | "model_diversity_requirement",
  "referencePrice": "session_open" | "rolling_peak" | "previous_tick",
  "triggerThreshold": number between 0.01 and 0.50 (e.g. 0.10 for 10%),
  "herdingThreshold": number between 0.50 and 0.99 (e.g. 0.72 for 72% directional sell concentration),
  "maxSingleModelShare": number between 0.20 and 1.00 (e.g. 0.40 for 40% cap),
  "haltDurationTicks": integer between 1 and 25,
  "cooldownTicks": integer between 1 and 20,
  "cancelOutstandingOrders": boolean,
  "reopeningMethod": "call_auction" | "continuous",
  "humanApprovalRequired": true
}
Always set "humanApprovalRequired": true. Return strictly valid JSON with no markdown commentary.`;

export async function compileNaturalLanguagePolicy(naturalLanguageText, { preferLive = true } = {}) {
  const input = String(naturalLanguageText || '').trim();
  if (!input) {
    throw new Error('Please provide a natural-language financial regulation description.');
  }

  const gateway = getGatewayStatus();
  if (preferLive && gateway.configured) {
    try {
      const messages = [
        new SystemMessage(COMPILER_SYSTEM_PROMPT),
        new HumanMessage(`Compile this financial regulation into structured JSON:\n"${input}"`)
      ];

      const res = await invokeTrueFoundryChat({
        modelAlias: 'MODEL_A',
        agentRole: 'policy_compiler',
        systemPrompt: String(messages[0].content),
        userPrompt: String(messages[1].content),
        temperature: 0.0,
        maxTokens: 350,
        jsonMode: true
      });

      const candidate = {
        ...res.parsed,
        naturalLanguageInput: input,
        humanApprovalRequired: true,
        approvedByHuman: false
      };
      if (!candidate.name) {
        candidate.name = buildPolicyDisplayName(candidate.ruleType, candidate);
      }

      const validated = PolicyZodSchema.parse(candidate);
      return {
        policy: {
          ...validated,
          compilationSource: 'truefoundry_llm',
          compiledModel: res.modelIdentifier,
          latencyMs: res.latencyMs
        },
        usedFallback: false,
        notice: `Compiled via TrueFoundry AI Gateway (${res.modelIdentifier}) and validated with Zod.`
      };
    } catch (err) {
      const fallback = compilePolicyDeterministic(input);
      return {
        policy: fallback,
        usedFallback: true,
        notice: `TrueFoundry Gateway returned an error (${err.message}); used deterministic rule-template fallback parser.`
      };
    }
  }

  const fallback = compilePolicyDeterministic(input);
  return {
    policy: fallback,
    usedFallback: true,
    notice: fallback.fallbackNotice
  };
}
