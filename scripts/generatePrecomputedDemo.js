import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { connectDatabase, disconnectDatabase } from '../server/src/config/db.js';
import {
  ensureInitialReproducibleExperiments,
  getLatestCachedAnalytics
} from '../server/src/services/demoBootstrapper.js';
import { dataStore } from '../server/src/services/dataStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runSeed() {
  await connectDatabase('memory');
  const summary = await ensureInitialReproducibleExperiments({ force: true });
  const experiments = await dataStore.listExperiments(10);
  const reports = await dataStore.listReports(5);
  const fingerprints = await dataStore.listFingerprints();
  const cached = getLatestCachedAnalytics();

  const outDir = path.resolve(__dirname, '../server/data');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'precomputed-demo-snapshot.json');

  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        generator: 'PolicyPrism Actual JavaScript Market Simulation Engine',
        summary,
        experimentsCount: experiments.length,
        latestReport: reports[0],
        fingerprintsCount: fingerprints.length,
        monocultureSummary: cached.monoculture?.selectedMetrics,
        verdictAuditSummary: {
          classification: cached.audit?.classification,
          crossModelEffectRange: cached.audit?.modelDisagreement?.crossModelEffectRange
        }
      },
      null,
      2
    ),
    'utf8'
  );

  // eslint-disable-next-line no-console
  console.log(`[PolicyPrism] Generated authentic precomputed demo snapshot -> ${outPath}`);
  await disconnectDatabase();
}

runSeed().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
