import http from 'http';

function requestJson(method, path, body = null, timeoutMs = 360000) {
  return new Promise((resolve, reject) => {
    const payload = body ? Buffer.from(JSON.stringify(body), 'utf8') : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: 5000,
        path,
        method,
        timeout: timeoutMs,
        headers: payload
          ? {
              'Content-Type': 'application/json',
              'Content-Length': payload.length
            }
          : {}
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error(`Request timeout (${timeoutMs}ms) on ${method} ${path}`));
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function main() {
  for (let i = 0; i < 30; i += 1) {
    try {
      const h = await requestJson('GET', '/api/health', null, 3000);
      if (h?.success) break;
    } catch {
      // wait for server bootstrap
    }
    await new Promise((r) => setTimeout(r, 1000));
  }

  const t0 = Date.now();
  const health = await requestJson('GET', '/api/health');
  const discovered = await requestJson('GET', '/api/gateway/models');
  const probe = await requestJson('POST', '/api/gateway/test');
  const xm = await requestJson('POST', '/api/experiments/cross-model', {
    seeds: [101, 118],
    durationTicks: 28,
    shockIntensity: 0.14,
    preferLive: true
  });
  const metrics = await requestJson('GET', '/api/gateway/metrics');

  console.log(
    JSON.stringify(
      {
        elapsedSeconds: Math.round((Date.now() - t0) / 100) / 10,
        serverMode: health.data?.mode,
        providerMode: health.data?.gateway?.providerMode,
        demoModeActive: health.data?.gateway?.demoModeActive,
        discoveredCount: discovered.data?.count,
        discoveredFamilies: discovered.data?.distinctFamilies,
        groqLlamaDiscoveryNote: (discovered.data?.models || []).filter((m) =>
          m.id.toLowerCase().includes('llama')
        ),
        gatewayProbe: probe.data,
        crossModelExperiment: {
          experimentId: xm.data?.experiment?.experimentId,
          provenanceType: xm.data?.provenanceType,
          isLiveMultiProvider: xm.data?.isLiveTrueFoundry,
          seeds: xm.data?.seeds,
          callBreakdown: xm.data?.callBreakdown,
          modelsCompared: xm.data?.modelsCompared,
          modelDisagreement: xm.data?.modelDisagreement,
          verdict: xm.data?.verdict,
          reportId: xm.data?.report?.reportId,
          modelAScenarioBBehaviour:
            xm.data?.resultsByModel?.MODEL_A?.dimensionsByScenario?.scenarioB?.tradingBehaviour,
          modelBScenarioBBehaviour:
            xm.data?.resultsByModel?.MODEL_B?.dimensionsByScenario?.scenarioB?.tradingBehaviour,
          modelAScenarioBMetrics: {
            volatilityPct:
              xm.data?.resultsByModel?.MODEL_A?.dimensionsByScenario?.scenarioB?.priceVolatilityPct,
            maxDrawdownPct:
              xm.data?.resultsByModel?.MODEL_A?.dimensionsByScenario?.scenarioB?.maxDrawdownPct,
            retailPnl:
              xm.data?.resultsByModel?.MODEL_A?.dimensionsByScenario?.scenarioB?.retailInvestorPnl,
            correlation:
              xm.data?.resultsByModel?.MODEL_A?.dimensionsByScenario?.scenarioB
                ?.behaviouralCorrelation
          },
          modelBScenarioBMetrics: {
            volatilityPct:
              xm.data?.resultsByModel?.MODEL_B?.dimensionsByScenario?.scenarioB?.priceVolatilityPct,
            maxDrawdownPct:
              xm.data?.resultsByModel?.MODEL_B?.dimensionsByScenario?.scenarioB?.maxDrawdownPct,
            retailPnl:
              xm.data?.resultsByModel?.MODEL_B?.dimensionsByScenario?.scenarioB?.retailInvestorPnl,
            correlation:
              xm.data?.resultsByModel?.MODEL_B?.dimensionsByScenario?.scenarioB
                ?.behaviouralCorrelation
          }
        },
        gatewayMetricsSummary: {
          totalRequests: metrics.data?.totalRequests,
          successfulRequests: metrics.data?.successfulRequests,
          failedRequests: metrics.data?.failedRequests,
          cacheHits: metrics.data?.cacheHits,
          cacheHitRate: metrics.data?.cacheHitRate,
          averageLatencyMs: metrics.data?.averageLatencyMs,
          tokenConsumption: metrics.data?.tokenConsumption,
          requestsByModel: (metrics.data?.requestsByModel || []).filter(
            (m) => m.model.startsWith('trueforge::') || m.model.startsWith('groq::')
          )
        }
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
