import { getEnvConfig } from '../config/env.js';

// Sliding-window IP rate limiter + Live AI Admin Token Guard
// Protects public deployments from abusive compute or unauthorized paid LLM calls.

const buckets = new Map();

export function createRateLimiter({
  windowMs = 60_000,
  maxRequests = 120,
  scope = 'general'
} = {}) {
  return function rateLimitMiddleware(req, res, next) {
    const ip =
      req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
      req.socket?.remoteAddress ||
      'local';
    const key = `${scope}:${ip}`;
    const now = Date.now();

    let timestamps = buckets.get(key) || [];
    timestamps = timestamps.filter((ts) => now - ts < windowMs);

    if (timestamps.length >= maxRequests) {
      return res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: `Rate limit exceeded (${maxRequests} requests per ${Math.round(windowMs / 1000)}s for ${scope}). Please wait briefly or inspect saved experiments.`
        }
      });
    }

    timestamps.push(now);
    buckets.set(key, timestamps);
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - timestamps.length)));
    return next();
  };
}

export function enforceLiveAiGuard(req, res, next) {
  const env = getEnvConfig();
  if (!env.requireAdminForLiveAi) {
    return next();
  }

  const wantsLive =
    req.body?.useLiveLlm === true ||
    req.body?.preferLive === true ||
    req.body?.populationMode === 'truefoundry_llm' ||
    req.path === '/gateway/test';

  if (!wantsLive || !env.truefoundry.configured) {
    return next();
  }

  const headerToken = (req.headers['x-admin-token'] || '').toString().trim();
  if (!env.adminAccessToken || headerToken !== env.adminAccessToken) {
    return res.status(403).json({
      success: false,
      error: {
        code: 'LIVE_AI_PROTECTED',
        message:
          'Public deployment safety lock: Live paid TrueFoundry LLM calls require an authorized Admin Access Token. Switch to Local Demo Mode or inspect saved verified experiments.'
      }
    });
  }

  return next();
}

export function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
}

export function resetRateLimiterBuckets() {
  buckets.clear();
}
