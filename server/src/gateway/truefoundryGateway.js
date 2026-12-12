import crypto from 'crypto';
import OpenAI from 'openai';
import { TrueForge } from '@truefoundry/trueforge-sdk';
import { getEnvConfig } from '../config/env.js';
import { dataStore } from '../services/dataStore.js';
import { roundNum, safeMean } from '../utils/stats.js';

// Unified Multi-Provider AI Gateway Adapter for PolicyPrism
// Supports:
// 1. Google Gemini through TrueForge Local Agent Runtime (trueforge::<modelName>)
// 2. Direct Groq OpenAI-compatible inference without requiring TrueFoundry key (groq::<modelId>)
// 3. TrueFoundry AI Gateway multi-model routing with X-TFY-METADATA
// Includes per-provider RPM pacing, HTTP 429 rate-limit exponential backoff, bounded retries,
// request timeouts, SHA-256 deterministic response caching, and full token/call telemetry.

const responseCache = new Map();
const experimentCallBudgets = new Map();
let globalLiveCallsCount = 0;
let activeRequests = 0;
const MAX_CONCURRENCY = 3;
const waitQueue = [];

// Per-provider pacing timestamps to prevent free-tier 429 bursts (Gemini ~15 RPM, Groq ~30 RPM)
const lastProviderCallAt = {
  trueforge: 0,
  groq: 0,
  truefoundry: 0
};

async function paceProviderRequest(providerKey, minIntervalMs) {
  if (minIntervalMs <= 0) return;
  const now = Date.now();
  const elapsed = now - (lastProviderCallAt[providerKey] || 0);
  if (elapsed < minIntervalMs) {
    const waitMs = minIntervalMs - elapsed;
    lastProviderCallAt[providerKey] = now + waitMs;
    await new Promise((r) => setTimeout(r, waitMs));
  } else {
    lastProviderCallAt[providerKey] = now;
  }
}

async function acquireSlot() {
  if (activeRequests < MAX_CONCURRENCY) {
    activeRequests += 1;
    return;
  }
  await new Promise((resolve) => waitQueue.push(resolve));
  activeRequests += 1;
}

function releaseSlot() {
  activeRequests = Math.max(0, activeRequests - 1);
  if (waitQueue.length > 0) {
    const next = waitQueue.shift();
    next();
  }
}

export function parseProviderAndModel(rawIdentifier) {
  const str = String(rawIdentifier || '').trim();
  if (str.startsWith('trueforge::')) {
    return { provider: 'trueforge', modelId: str.slice('trueforge::'.length) };
  }
  if (str.startsWith('groq::')) {
    return { provider: 'groq', modelId: str.slice('groq::'.length) };
  }
  return { provider: 'truefoundry', modelId: str };
}

export function resolveModelIdentifier(modelAliasOrId, customEnv = null) {
  const env = customEnv || getEnvConfig();
  const models = env.truefoundry.models;

  if (!modelAliasOrId || modelAliasOrId === 'MODEL_A' || modelAliasOrId === 'MODEL_ALPHA') {
    return {
      alias: 'MODEL_A',
      identifier: models.MODEL_A || models.MODEL_B || models.MODEL_C || null
    };
  }
  if (modelAliasOrId === 'MODEL_B' || modelAliasOrId === 'MODEL_BETA') {
    return {
      alias: 'MODEL_B',
      identifier: models.MODEL_B || models.MODEL_A || null
    };
  }
  if (modelAliasOrId === 'MODEL_C' || modelAliasOrId === 'MODEL_GAMMA') {
    return {
      alias: 'MODEL_C',
      identifier: models.MODEL_C || models.MODEL_B || models.MODEL_A || null
    };
  }
  return {
    alias: 'CUSTOM',
    identifier: modelAliasOrId
  };
}

export function detectModelFamily(modelId) {
  if (!modelId) return 'unconfigured';
  const { modelId: clean } = parseProviderAndModel(modelId);
  const lower = String(clean).toLowerCase();
  if (lower.includes('claude') || lower.includes('anthropic')) return 'anthropic';
  if (
    lower.includes('gemini') ||
    lower.includes('gemma') ||
    lower.includes('google') ||
    lower.includes('vertex')
  ) {
    return 'google_gemini';
  }
  if (lower.includes('llama') || lower.includes('meta')) return 'meta_llama';
  if (lower.includes('qwen')) return 'alibaba_qwen';
  if (lower.includes('gpt-oss')) return 'openai_oss';
  if (lower.includes('mistral') || lower.includes('mixtral')) return 'mistral';
  if (lower.includes('deepseek')) return 'deepseek';
  if (lower.includes('cohere') || lower.includes('command')) return 'cohere';
  if (
    lower.includes('gpt') ||
    lower.includes('o1') ||
    lower.includes('o3') ||
    lower.includes('o4') ||
    lower.includes('openai')
  ) {
    return 'openai';
  }
  const prefix = lower.split('/')[0];
  return prefix || 'custom_family';
}

export function getGatewayStatus() {
  const env = getEnvConfig();
  const { baseUrl, configured, multiModelConfigured, models } = env.truefoundry;

  const configuredModels = Object.entries(models)
    .filter(([, val]) => Boolean(val))
    .map(([alias, id]) => {
      const parsed = parseProviderAndModel(id);
      return {
        alias,
        modelIdentifier: id,
        upstreamModelId: parsed.modelId,
        providerBackend: parsed.provider,
        family: detectModelFamily(id)
      };
    });

  const distinctFamilies = Array.from(new Set(configuredModels.map((m) => m.family)));

  return {
    provider:
      env.providerMode === 'trueforge_gemini_plus_direct_groq'
        ? 'TrueForge (Google Gemini) + Direct Groq Multi-Model Router'
        : 'TrueFoundry AI Gateway',
    providerMode: env.providerMode || 'truefoundry_gateway',
    status: configured ? 'Configured' : 'Not Configured',
    configured,
    multiModelConfigured,
    distinctModelFamilies: distinctFamilies,
    multiFamilyReady: distinctFamilies.length >= 2,
    demoModeActive: env.demoMode,
    baseUrl: configured ? baseUrl : null,
    configuredModels,
    maxCallsPerExperiment: env.maxLlmCallsPerExperiment,
    maxGlobalLlmCalls: env.maxGlobalLlmCalls,
    globalLiveCallsUsed: globalLiveCallsCount,
    requireAdminForLiveAi: env.requireAdminForLiveAi
  };
}

function createOpenAiCompatibleClient({
  apiKey,
  baseURL,
  experimentId,
  agentRole,
  timeoutMs = 15000,
  includeTfyMetadata = false
}) {
  const defaultHeaders = includeTfyMetadata
    ? {
        'X-TFY-METADATA': JSON.stringify({
          application: 'policyprism',
          team: 'AURA',
          hackathon: 'code-relay-5.0',
          experimentId: experimentId || 'interactive',
          agentRole: agentRole || 'general'
        })
      }
    : {};

  return new OpenAI({
    apiKey,
    baseURL,
    timeout: timeoutMs,
    maxRetries: 0,
    defaultHeaders
  });
}

async function invokeViaTrueForgeRuntime({
  trueforgeBaseUrl,
  modelName,
  systemPrompt,
  userPrompt,
  timeoutMs,
  jsonMode
}) {
  await paceProviderRequest('trueforge', 120);

  const client = new TrueForge({
    baseUrl: trueforgeBaseUrl || 'http://localhost:8790',
    token: process.env.TRUEFORGE_API_KEY || 'standalone-local-dev',
    timeoutInSeconds: Math.max(5, Math.ceil(timeoutMs / 1000)),
    maxRetries: 0
  });

  const strictInstructions = jsonMode
    ? `${systemPrompt}\nIMPORTANT: Output ONLY a single raw valid JSON object with no markdown fences and no surrounding prose.`
    : systemPrompt;

  const work = (async () => {
    const sessionResp = await client.sessions.create({
      agent: {
        spec: {
          model: { type: 'fixed', name: modelName },
          instructions: strictInstructions,
          config: {
            iterationLimit: 2,
            contextManagement: {
              compaction: { enabled: true },
              largeToolResponse: { enabled: true }
            }
          }
        }
      },
      metadata: {
        application: 'PolicyPrism',
        provider: 'trueforge-gemini'
      }
    });

    const sessionId = sessionResp?.data?.id;
    if (!sessionId) {
      throw new Error('TrueForge failed to allocate a session ID.');
    }

    const stream = await client.sessions.createTurnStream(sessionId, {
      input: [{ type: 'user.message', content: userPrompt }]
    });

    let content = '';
    let metrics = null;
    let turnError = null;
    let turnId = null;

    for await (const ev of stream) {
      if (ev.turnId && !turnId) turnId = ev.turnId;
      if (ev.type === 'model.message.delta' && typeof ev.content === 'string') {
        content += ev.content;
      }
      if (ev.type === 'turn.done') {
        if (ev.state?.status === 'failed' || ev.state?.error) {
          turnError = ev.state?.error?.message || JSON.stringify(ev.state?.error || 'TrueForge turn failed');
        }
        if (ev.state?.output?.content) {
          content = ev.state.output.content;
        }
        metrics = ev.state?.metrics || null;
      }
    }

    if (turnError) {
      const err = new Error(turnError);
      if (String(turnError).includes('429') || String(turnError).toLowerCase().includes('quota') || String(turnError).toLowerCase().includes('rate')) {
        err.status = 429;
        err.code = 'RATE_LIMITED';
      }
      throw err;
    }

    return {
      choices: [{ message: { content: content || '{}' } }],
      usage: {
        prompt_tokens: Number(metrics?.totalInputTokens || 0),
        completion_tokens: Number(metrics?.totalOutputTokens || 0),
        total_tokens: Number(metrics?.totalTokens || 0),
        cost: 0
      },
      trueforgeMeta: { sessionId, turnId }
    };
  })();

  return Promise.race([
    work,
    new Promise((_, reject) =>
      setTimeout(() => {
        const tErr = new Error(`TrueForge Gemini turn timed out after ${timeoutMs}ms`);
        tErr.code = 'GATEWAY_TIMEOUT';
        reject(tErr);
      }, timeoutMs)
    )
  ]);
}

function isRateLimitError(err) {
  const msg = String(err?.message || '').toLowerCase();
  return (
    err?.status === 429 ||
    err?.statusCode === 429 ||
    err?.code === 'RATE_LIMITED' ||
    msg.includes('429') ||
    msg.includes('rate limit') ||
    msg.includes('rate_limit') ||
    msg.includes('resource_exhausted') ||
    msg.includes('too many requests')
  );
}

function computeRateLimitBackoffMs(err, attempt) {
  const retryHeader =
    err?.headers?.['retry-after'] ||
    err?.headers?.get?.('retry-after') ||
    null;
  if (retryHeader && Number.isFinite(Number(retryHeader))) {
    return Math.min(15000, Math.max(1200, Math.ceil(Number(retryHeader) * 1000) + 250));
  }
  // Parse Groq's explicit "Please try again in 3.45s" / "1200ms" hint when present
  const msg = String(err?.message || '');
  const msMatch = msg.match(/try again in\s+([0-9.]+)ms/i);
  if (msMatch) {
    return Math.min(15000, Math.max(800, Math.ceil(Number(msMatch[1])) + 250));
  }
  const secMatch = msg.match(/try again in\s+([0-9.]+)s/i);
  if (secMatch) {
    return Math.min(15000, Math.max(1200, Math.ceil(Number(secMatch[1]) * 1000) + 300));
  }
  return Math.min(12000, 2200 * 2 ** attempt + Math.floor(Math.random() * 400));
}

function computeCacheKey({ modelIdentifier, systemPrompt, userPrompt, temperature }) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify({ modelIdentifier, systemPrompt, userPrompt, temperature }))
    .digest('hex');
}

export async function invokeTrueFoundryChat({
  modelAlias = 'MODEL_A',
  systemPrompt,
  userPrompt,
  experimentId = null,
  agentRole = 'agent',
  temperature = 0.1,
  maxTokens = 450,
  timeoutMs = 22000,
  maxRetries = 1,
  useCache = true,
  jsonMode = true,
  customEnvConfig = null,
  customFetchFn = null
}) {
  const env = customEnvConfig || getEnvConfig();
  if (!env.truefoundry.configured) {
    const err = new Error('AI Gateway is Not Configured.');
    err.code = 'GATEWAY_NOT_CONFIGURED';
    throw err;
  }

  const resolved = resolveModelIdentifier(modelAlias, env);
  const modelIdentifier = resolved.identifier;
  if (!modelIdentifier) {
    const err = new Error(`No model identifier configured for alias ${modelAlias}.`);
    err.code = 'MODEL_NOT_CONFIGURED';
    throw err;
  }

  const maxGlobal = env.maxGlobalLlmCalls || 800;
  if (globalLiveCallsCount >= maxGlobal) {
    const err = new Error(
      `Global API budget cap reached (${maxGlobal} live requests). Increase MAX_GLOBAL_LLM_CALLS or use Local Demo Mode.`
    );
    err.code = 'GLOBAL_BUDGET_EXCEEDED';
    err.statusCode = 429;
    throw err;
  }

  if (experimentId) {
    const used = experimentCallBudgets.get(experimentId) || 0;
    if (used >= env.maxLlmCallsPerExperiment) {
      const err = new Error(
        `Inference budget reached for experiment ${experimentId} (${env.maxLlmCallsPerExperiment} calls).`
      );
      err.code = 'INFERENCE_BUDGET_EXCEEDED';
      throw err;
    }
  }

  const cacheKey = computeCacheKey({ modelIdentifier, systemPrompt, userPrompt, temperature });
  if (useCache && responseCache.has(cacheKey)) {
    const cached = responseCache.get(cacheKey);
    await dataStore.logGatewayRequest({
      requestId: `TFY-CACHE-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      experimentId,
      agentRole,
      modelAlias: resolved.alias,
      modelIdentifier,
      status: 'cache_hit',
      latencyMs: 1,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
      cacheHit: true,
      errorMessage: null
    });
    return {
      content: cached.content,
      parsed: cached.parsed,
      modelIdentifier,
      modelAlias: resolved.alias,
      cacheHit: true,
      latencyMs: 1,
      usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 }
    };
  }

  const { provider, modelId: upstreamModelId } = parseProviderAndModel(modelIdentifier);

  await acquireSlot();
  const startTime = performance.now();
  let lastError = null;

  try {
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        globalLiveCallsCount += 1;
        if (experimentId) {
          experimentCallBudgets.set(
            experimentId,
            (experimentCallBudgets.get(experimentId) || 0) + 1
          );
        }

        let completion;
        if (customFetchFn) {
          completion = await Promise.race([
            customFetchFn({ modelIdentifier, systemPrompt, userPrompt, timeoutMs }),
            new Promise((_, reject) =>
              setTimeout(() => {
                const tErr = new Error(`Gateway request timed out after ${timeoutMs}ms`);
                tErr.code = 'GATEWAY_TIMEOUT';
                reject(tErr);
              }, timeoutMs)
            )
          ]);
        } else if (provider === 'trueforge') {
          completion = await invokeViaTrueForgeRuntime({
            trueforgeBaseUrl: env.trueforge?.baseUrl,
            modelName: upstreamModelId,
            systemPrompt,
            userPrompt,
            timeoutMs,
            jsonMode
          });
        } else {
          const isGroq = provider === 'groq';
          if (isGroq) {
            await paceProviderRequest('groq', 1950);
          }
          const client = createOpenAiCompatibleClient({
            apiKey: isGroq ? env.groq?.apiKey : env.truefoundry.apiKey,
            baseURL: isGroq ? env.groq?.baseUrl : env.truefoundry.baseUrl,
            experimentId,
            agentRole,
            timeoutMs,
            includeTfyMetadata: !isGroq
          });

          const basePayload = {
            model: upstreamModelId,
            temperature,
            max_tokens: maxTokens,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt }
            ]
          };

          try {
            const payload = jsonMode
              ? { ...basePayload, response_format: { type: 'json_object' } }
              : basePayload;
            completion = await client.chat.completions.create(payload);
          } catch (firstErr) {
            const msg = String(firstErr?.message || '').toLowerCase();
            if (jsonMode && (firstErr?.status === 400 || msg.includes('response_format') || msg.includes('failed_generation'))) {
              completion = await client.chat.completions.create(basePayload);
            } else {
              throw firstErr;
            }
          }
        }

        const latencyMs = Math.max(1, Math.round(performance.now() - startTime));
        const rawContent = completion?.choices?.[0]?.message?.content || '{}';
        const promptTokens = Number(completion?.usage?.prompt_tokens || 0);
        const completionTokens = Number(completion?.usage?.completion_tokens || 0);
        const totalTokens = Number(
          completion?.usage?.total_tokens || promptTokens + completionTokens
        );
        const reportedCost =
          completion?.usage?.cost !== undefined ? Number(completion.usage.cost) : 0;

        let parsed = null;
        if (jsonMode) {
          parsed = extractJsonPayload(rawContent);
        }

        if (useCache) {
          responseCache.set(cacheKey, { content: rawContent, parsed });
        }

        await dataStore.logGatewayRequest({
          requestId: `${provider === 'groq' ? 'GROQ' : provider === 'trueforge' ? 'TFORGE' : 'TFY'}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          experimentId,
          agentRole,
          modelAlias: resolved.alias,
          modelIdentifier,
          status: 'success',
          latencyMs,
          promptTokens,
          completionTokens,
          totalTokens,
          estimatedCostUsd: reportedCost,
          cacheHit: false,
          errorMessage: null
        });

        return {
          content: rawContent,
          parsed,
          modelIdentifier,
          modelAlias: resolved.alias,
          providerBackend: provider,
          trueforgeMeta: completion?.trueforgeMeta || null,
          cacheHit: false,
          latencyMs,
          usage: { promptTokens, completionTokens, totalTokens, estimatedCostUsd: reportedCost }
        };
      } catch (err) {
        lastError = err;
        const isTimeout =
          err.code === 'GATEWAY_TIMEOUT' ||
          err.name === 'APIConnectionTimeoutError' ||
          String(err.message || '').toLowerCase().includes('timed out') ||
          String(err.message || '').toLowerCase().includes('timeout');
        if (isTimeout) {
          err.code = 'GATEWAY_TIMEOUT';
        }
        if (attempt === maxRetries) break;

        // Exponential / header-guided backoff on HTTP 429 rate limits before next retry
        if (isRateLimitError(err)) {
          const backoffMs = computeRateLimitBackoffMs(err, attempt);
          lastProviderCallAt[provider] = Math.max(
            lastProviderCallAt[provider] || 0,
            Date.now() + backoffMs
          );
          await new Promise((r) => setTimeout(r, backoffMs));
        } else if (!customFetchFn) {
          await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
        }
      }
    }

    const latencyMs = Math.max(1, Math.round(performance.now() - startTime));
    await dataStore.logGatewayRequest({
      requestId: `ERR-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      experimentId,
      agentRole,
      modelAlias: resolved.alias,
      modelIdentifier,
      status: 'error',
      latencyMs,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: null,
      cacheHit: false,
      errorMessage: lastError?.message || 'Unknown gateway error'
    });
    throw lastError;
  } finally {
    releaseSlot();
  }
}

export function extractJsonPayload(text) {
  const trimmed = String(text || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error('Model response did not contain valid JSON object.');
  }
}

export async function testGatewayConnection() {
  const status = getGatewayStatus();
  if (!status.configured) {
    return {
      connected: false,
      status: 'Not Configured',
      message:
        'AI credentials are not configured in .env. Application is operating in transparent Local Demo Mode.',
      latencyMs: null,
      testedModels: []
    };
  }

  const modelResults = [];
  for (const m of status.configuredModels) {
    try {
      const res = await invokeTrueFoundryChat({
        modelAlias: m.alias,
        agentRole: 'connection_probe',
        systemPrompt: 'Respond strictly with a JSON object: {"ok": true, "live": true}.',
        userPrompt: `Ping connectivity check for ${m.alias}.`,
        useCache: false,
        maxTokens: 60,
        timeoutMs: 25000,
        maxRetries: 1,
        jsonMode: true
      });
      modelResults.push({
        alias: m.alias,
        modelIdentifier: res.modelIdentifier,
        providerBackend: res.providerBackend,
        trueforgeSessionId: res.trueforgeMeta?.sessionId || null,
        family: detectModelFamily(res.modelIdentifier),
        connected: true,
        latencyMs: res.latencyMs,
        sampleResponse: res.parsed,
        usage: res.usage
      });
    } catch (err) {
      modelResults.push({
        alias: m.alias,
        modelIdentifier: m.modelIdentifier,
        connected: false,
        errorCode: err?.code || 'GATEWAY_ERROR',
        errorMessage: err?.message || 'Inference probe failed'
      });
    }
  }

  const succeeded = modelResults.filter((r) => r.connected);
  const verifiedFamilies = Array.from(new Set(succeeded.map((s) => s.family)));
  const allConnected = succeeded.length === modelResults.length && succeeded.length > 0;
  const anyConnected = succeeded.length > 0;

  return {
    connected: anyConnected,
    allModelsConnected: allConnected,
    distinctVerifiedFamilies: verifiedFamilies,
    crossFamilyVerified: verifiedFamilies.length >= 2,
    status: allConnected
      ? `Connected (${succeeded.length} Model${succeeded.length > 1 ? 's' : ''} Verified)`
      : anyConnected
        ? `Partial Connection (${succeeded.length}/${modelResults.length} Models Verified)`
        : 'Connection Failed',
    message: anyConnected
      ? `Verified live multi-provider inference across ${succeeded.map((s) => s.modelIdentifier).join(', ')}.`
      : modelResults[0]?.errorMessage || 'Failed to reach configured AI providers.',
    latencyMs:
      succeeded.length > 0
        ? Math.round(safeMean(succeeded.map((s) => s.latencyMs)))
        : null,
    testedModel: succeeded[0]?.modelIdentifier || status.configuredModels[0]?.modelIdentifier,
    testedModels: modelResults
  };
}

export async function getGatewayMetrics() {
  const status = getGatewayStatus();
  const logs = await dataStore.listGatewayLogs(500);

  const successfulRequests = logs.filter((l) => l.status === 'success').length;
  const failedRequests = logs.filter((l) => l.status === 'error').length;
  const cacheHits = logs.filter((l) => l.status === 'cache_hit' || l.cacheHit).length;
  const totalRequests = logs.length;

  const liveLatencies = logs
    .filter((l) => l.status === 'success' && !l.cacheHit)
    .map((l) => l.latencyMs);
  const averageLatencyMs =
    liveLatencies.length > 0 ? roundNum(safeMean(liveLatencies), 1) : null;

  const totalPromptTokens = logs.reduce((acc, l) => acc + (l.promptTokens || 0), 0);
  const totalCompletionTokens = logs.reduce((acc, l) => acc + (l.completionTokens || 0), 0);
  const totalTokens = logs.reduce((acc, l) => acc + (l.totalTokens || 0), 0);

  const costEntries = logs.filter(
    (l) => l.estimatedCostUsd !== null && l.estimatedCostUsd !== undefined
  );
  const totalCostUsd =
    costEntries.length > 0
      ? roundNum(costEntries.reduce((acc, l) => acc + Number(l.estimatedCostUsd || 0), 0), 6)
      : null;

  const byModelMap = {};
  const byExperimentMap = {};
  for (const log of logs) {
    const mKey = log.modelIdentifier || 'unknown';
    if (!byModelMap[mKey]) {
      byModelMap[mKey] = {
        model: mKey,
        alias: log.modelAlias,
        requests: 0,
        successes: 0,
        errors: 0,
        cacheHits: 0,
        tokens: 0
      };
    }
    byModelMap[mKey].requests += 1;
    if (log.status === 'success') byModelMap[mKey].successes += 1;
    if (log.status === 'error') byModelMap[mKey].errors += 1;
    if (log.cacheHit) byModelMap[mKey].cacheHits += 1;
    byModelMap[mKey].tokens += log.totalTokens || 0;

    const eKey = log.experimentId || 'interactive';
    if (!byExperimentMap[eKey]) {
      byExperimentMap[eKey] = { experimentId: eKey, requests: 0, tokens: 0 };
    }
    byExperimentMap[eKey].requests += 1;
    byExperimentMap[eKey].tokens += log.totalTokens || 0;
  }

  return {
    gatewayStatus: status,
    totalRequests,
    successfulRequests,
    failedRequests,
    cacheHits,
    cacheHitRate: totalRequests > 0 ? roundNum(cacheHits / totalRequests, 4) : 0,
    averageLatencyMs,
    tokenConsumption: {
      promptTokens: totalPromptTokens,
      completionTokens: totalCompletionTokens,
      totalTokens
    },
    inferenceCostUsd: totalCostUsd,
    requestsByModel: Object.values(byModelMap),
    requestsByExperiment: Object.values(byExperimentMap),
    recentLogs: logs.slice(0, 30)
  };
}

export async function discoverGatewayModels() {
  const env = getEnvConfig();
  const discoveredModels = [];

  // 1. Discover TrueForge (:8790) models if reachable
  try {
    const tfResp = await fetch(`${env.trueforge.baseUrl}/api/v1/models`, {
      signal: AbortSignal.timeout(3000)
    });
    if (tfResp.ok) {
      const tfJson = await tfResp.json();
      for (const m of tfJson?.data || []) {
        discoveredModels.push({
          id: `trueforge::${m.name}`,
          family: detectModelFamily(m.name),
          provider: `trueforge (${m.provider?.name || 'local'})`,
          generativeChatCapable: true
        });
      }
    }
  } catch {
    // TrueForge daemon optional
  }

  // 2. Discover Direct Groq models if GROQ_API_KEY configured
  if (env.groq?.configured) {
    try {
      const client = new OpenAI({
        apiKey: env.groq.apiKey,
        baseURL: env.groq.baseUrl,
        timeout: 8000,
        maxRetries: 0
      });
      const list = await client.models.list();
      for (const m of list?.data || []) {
        const lower = String(m.id).toLowerCase();
        const isNonChat =
          lower.includes('prompt-guard') ||
          lower.includes('whisper') ||
          lower.includes('orpheus') ||
          lower.includes('safeguard');
        discoveredModels.push({
          id: `groq::${m.id}`,
          family: detectModelFamily(m.id),
          provider: 'groq_direct',
          ownedBy: m.owned_by || null,
          generativeChatCapable: !isNonChat,
          note: lower.includes('prompt-guard')
            ? 'Prompt-injection safety classifier (non-generative scalar score output)'
            : null
        });
      }
    } catch {
      // ignore discovery error
    }
  }

  // 3. Discover TrueFoundry Gateway models if TRUEFOUNDRY_API_KEY configured
  if (env.providerMode === 'truefoundry_gateway' && env.truefoundry.baseUrl && env.truefoundry.apiKey) {
    try {
      const client = new OpenAI({
        apiKey: env.truefoundry.apiKey,
        baseURL: env.truefoundry.baseUrl,
        timeout: 8000,
        maxRetries: 0
      });
      const list = await client.models.list();
      for (const m of list?.data || []) {
        discoveredModels.push({
          id: m.id,
          family: detectModelFamily(m.id),
          provider: 'truefoundry_gateway',
          ownedBy: m.owned_by || null,
          generativeChatCapable: true
        });
      }
    } catch {
      // ignore
    }
  }

  if (discoveredModels.length === 0) {
    return {
      discovered: false,
      status: 'Not Configured',
      message: 'Configure GROQ_API_KEY or TRUEFOUNDRY_API_KEY in .env (or TrueForge on :8790) to discover models.',
      models: []
    };
  }

  return {
    discovered: true,
    status: 'Discovered',
    count: discoveredModels.length,
    distinctFamilies: Array.from(new Set(discoveredModels.map((i) => i.family))),
    generativeModelsCount: discoveredModels.filter((m) => m.generativeChatCapable).length,
    models: discoveredModels
  };
}

export function estimateExperimentApiUsage({
  workflow = 'cross_model_pilot',
  seedCount = 2,
  durationTicks = 30,
  strategicAiTraders = 5,
  modelCount = 2,
  scenariosCount = 3,
  autonomousRounds = 3
} = {}) {
  const activeEvalTicks = Math.max(4, Math.ceil(durationTicks * 0.16));
  let estimatedLiveCalls = 0;

  if (workflow === 'gateway_verification') {
    estimatedLiveCalls = Math.max(2, modelCount * 2);
  } else if (workflow === 'cross_model_pilot') {
    const rawCalls = seedCount * scenariosCount * modelCount * strategicAiTraders * activeEvalTicks;
    estimatedLiveCalls = Math.ceil(rawCalls * 0.65) + 1;
  } else if (workflow === 'autonomous_agent_live') {
    estimatedLiveCalls = autonomousRounds * 2 + Math.ceil(2 * 2 * strategicAiTraders * 5 * 0.65);
  } else {
    estimatedLiveCalls = seedCount * strategicAiTraders * activeEvalTicks;
  }

  const avgPromptTokensPerCall = 410;
  const avgCompletionTokensPerCall = 95;
  const estimatedPromptTokens = estimatedLiveCalls * avgPromptTokensPerCall;
  const estimatedCompletionTokens = estimatedLiveCalls * avgCompletionTokensPerCall;
  const estimatedTotalTokens = estimatedPromptTokens + estimatedCompletionTokens;

  const lowCostUsd = Number(
    ((estimatedPromptTokens * 0.3 + estimatedCompletionTokens * 1.5) / 1_000_000).toFixed(4)
  );
  const highCostUsd = Number(
    ((estimatedPromptTokens * 3.0 + estimatedCompletionTokens * 12.0) / 1_000_000).toFixed(4)
  );

  const env = getEnvConfig();
  const perCohortCalls =
    workflow === 'cross_model_pilot'
      ? Math.ceil(estimatedLiveCalls / Math.max(1, modelCount))
      : estimatedLiveCalls;

  return {
    workflow,
    parameters: {
      seedCount,
      durationTicks,
      strategicAiTraders,
      modelCount,
      scenariosCount
    },
    estimatedActiveEvalTicksPerRun: activeEvalTicks,
    estimatedUncachedLiveRequests: estimatedLiveCalls,
    estimatedCallsPerModelCohort: perCohortCalls,
    estimatedPromptTokens,
    estimatedCompletionTokens,
    estimatedTotalTokens,
    estimatedCostRangeUsd: {
      freeTierProvidersUsd: 0.0,
      efficientModelsUsd: lowCostUsd,
      frontierModelsUsd: highCostUsd
    },
    budgetGuardrailCap: env.maxLlmCallsPerExperiment,
    globalBudgetCap: env.maxGlobalLlmCalls,
    budgetCompatibility: {
      perExperimentCompatible: perCohortCalls <= env.maxLlmCallsPerExperiment,
      globalBudgetCompatible: estimatedLiveCalls <= env.maxGlobalLlmCalls,
      recommendedMinPerExperimentCap: perCohortCalls + 15
    },
    note: 'Free-tier providers (Google Gemini via TrueForge + Direct Groq) incur $0.00 provider cost within RPM/RPD quotas; SHA-256 caching prevents duplicate calls on identical pre-shock snapshots.'
  };
}

export function clearGatewayCache() {
  responseCache.clear();
  experimentCallBudgets.clear();
  globalLiveCallsCount = 0;
}
