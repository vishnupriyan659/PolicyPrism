import { connectDatabase, disconnectDatabase } from '../server/src/config/db.js';
import { runCrossModelExperiment } from '../server/src/simulation/crossModelRunner.js';
import { getGatewayMetrics } from '../server/src/gateway/truefoundryGateway.js';

async function main() {
  const db = await connectDatabase();
  // eslint-disable-next-line no-console
  console.log(`[CrossModelRunner] Storage: ${db.label}`);

  const res = await runCrossModelExperiment({
    seeds: [101, 118],
    durationTicks: 40,
    shockIntensity: 0.14,
    preferLive: true
  });

  const gwMetrics = await getGatewayMetrics();

  // eslint-disable-next-line no-console
  console.log(
    JSON.stringify(
      {
        experimentId: res.experiment.experimentId,
        mode: res.isLiveTrueFoundry ? 'LIVE_TRUEFOUNDRY_AI' : 'LOCAL_DEMO_SUBSTITUTE',
        modelsCompared: res.modelsCompared,
        seeds: res.seeds,
        modelDisagreement: res.modelDisagreement,
        verdict: res.verdict,
        reportId: res.report.reportId,
        gatewayRequestsLogged: gwMetrics.totalRequests
      },
      null,
      2
    )
  );

  await disconnectDatabase();
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[CrossModelRunner] Error:', err);
  process.exit(1);
});
