import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load root .env first, then local server .env if present
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export function normalizeGatewayBaseUrl(rawUrl) {
  return String(rawUrl || '').trim().replace(/\/+$/, '');
}

export function getEnvConfig() {
  // Keep unit tests deterministic & offline unless ALLOW_LIVE_PROVIDERS_IN_TEST=true or customEnvConfig is injected
  const isUnitTestEnv =
    Boolean(process.env.VITEST || process.env.NODE_ENV === 'test') &&
    process.env.ALLOW_LIVE_PROVIDERS_IN_TEST !== 'true';

  const tfyBaseUrl = normalizeGatewayBaseUrl(process.env.TRUEFOUNDRY_BASE_URL || '');
  const tfyApiKey = isUnitTestEnv ? '' : (process.env.TRUEFOUNDRY_API_KEY || '').trim();
  const tfyModelA = isUnitTestEnv ? '' : (process.env.TRUEFOUNDRY_MODEL_A || '').trim();
  const tfyModelB = isUnitTestEnv ? '' : (process.env.TRUEFOUNDRY_MODEL_B || '').trim();
  const tfyModelC = isUnitTestEnv ? '' : (process.env.TRUEFOUNDRY_MODEL_C || '').trim();

  const groqBaseUrl = normalizeGatewayBaseUrl(
    process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1'
  );
  const groqApiKey = isUnitTestEnv ? '' : (process.env.GROQ_API_KEY || '').trim();
  const groqPrimaryModel = (process.env.GROQ_MODEL || 'qwen/qwen3.8-27b').trim();
  const groqSecondaryModel = (process.env.GROQ_MODEL_SECONDARY || 'openai/gpt-oss-120b').trim();

  const trueforgeBaseUrl = normalizeGatewayBaseUrl(
    process.env.TRUEFORGE_BASE_URL || 'http://localhost:8790'
  );
  const trueforgeGeminiModel = (
    process.env.TRUEFORGE_GEMINI_MODEL || 'google-gemini/gemini-3-1-flash-lite'
  ).trim();

  const hasTfyGateway = Boolean(
    tfyBaseUrl && tfyApiKey && [tfyModelA, tfyModelB, tfyModelC].filter(Boolean).length >= 1
  );
  const hasDirectGroq = Boolean(groqBaseUrl && groqApiKey);

  // Build unified MODEL_A, MODEL_B, MODEL_C routing table:
  // - When TrueFoundry Gateway key is set, honor TRUEFOUNDRY_MODEL_A/B/C (supplementing with Groq if MODEL_B absent).
  // - When GROQ_API_KEY is set without TRUEFOUNDRY_API_KEY, configure dual-provider live AI:
  //   MODEL_A -> Google Gemini via TrueForge (:8790)
  //   MODEL_B -> Direct Groq primary generative model
  //   MODEL_C -> Direct Groq secondary generative model
  let modelA = tfyModelA || null;
  let modelB = tfyModelB || null;
  let modelC = tfyModelC || null;

  if (!hasTfyGateway && hasDirectGroq) {
    modelA = `trueforge::${trueforgeGeminiModel}`;
    modelB = `groq::${groqPrimaryModel}`;
    modelC = `groq::${groqSecondaryModel}`;
  } else if (hasTfyGateway && hasDirectGroq && !modelB) {
    modelB = `groq::${groqPrimaryModel}`;
  }

  const configuredModelsList = [modelA, modelB, modelC].filter(Boolean);
  const gatewayConfigured = Boolean((hasTfyGateway || hasDirectGroq) && configuredModelsList.length >= 1);
  const multiModelReady = Boolean(gatewayConfigured && configuredModelsList.length >= 2);

  const rawDemoEnv = process.env.DEMO_MODE;
  const demoModeEnv =
    rawDemoEnv === undefined || rawDemoEnv === ''
      ? !gatewayConfigured
      : String(rawDemoEnv).toLowerCase() === 'true';

  const clientUrlRaw = (process.env.CLIENT_URL || 'http://localhost:5173').trim();
  const allowedOrigins = clientUrlRaw
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);

  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: Number(process.env.PORT || 5000),
    mongodbUri: (process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/policyprism').trim(),
    clientUrl: allowedOrigins[0] || 'http://localhost:5173',
    allowedOrigins,
    providerMode: hasTfyGateway
      ? 'truefoundry_gateway'
      : hasDirectGroq
        ? 'trueforge_gemini_plus_direct_groq'
        : 'not_configured',
    truefoundry: {
      baseUrl: hasTfyGateway ? tfyBaseUrl : hasDirectGroq ? `${trueforgeBaseUrl} + ${groqBaseUrl}` : tfyBaseUrl,
      apiKey: hasTfyGateway ? tfyApiKey : hasDirectGroq ? groqApiKey : '',
      models: {
        MODEL_A: modelA,
        MODEL_B: modelB,
        MODEL_C: modelC
      },
      configuredModelCount: configuredModelsList.length,
      configured: gatewayConfigured,
      multiModelConfigured: multiModelReady
    },
    groq: {
      baseUrl: groqBaseUrl,
      apiKey: groqApiKey,
      configured: hasDirectGroq,
      primaryModel: groqPrimaryModel,
      secondaryModel: groqSecondaryModel
    },
    trueforge: {
      baseUrl: trueforgeBaseUrl,
      geminiModel: trueforgeGeminiModel
    },
    maxLlmCallsPerExperiment: Math.max(1, Number(process.env.MAX_LLM_CALLS_PER_EXPERIMENT || 180)),
    maxGlobalLlmCalls: Math.max(10, Number(process.env.MAX_GLOBAL_LLM_CALLS || 800)),
    requireAdminForLiveAi:
      String(process.env.REQUIRE_ADMIN_TOKEN_FOR_LIVE_AI || 'false').toLowerCase() === 'true',
    adminAccessToken: (process.env.ADMIN_ACCESS_TOKEN || '').trim(),
    demoMode: demoModeEnv || !gatewayConfigured
  };
}
