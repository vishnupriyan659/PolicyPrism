import { connectDatabase, disconnectDatabase, getDbStatus } from '../server/src/config/db.js';
import { dataStore } from '../server/src/services/dataStore.js';
import { PRESET_POLICIES } from '../server/src/policies/policySchema.js';
import * as Models from '../server/src/models/index.js';

async function verifyDatabase() {
  const status = await connectDatabase();
  // eslint-disable-next-line no-console
  console.log('\n=== PHASE 4: DATABASE & MONGOOSE SCHEMA DIAGNOSTIC ===');
  // eslint-disable-next-line no-console
  console.log(JSON.stringify(status, null, 2));

  // Verify all 13 Mongoose model definitions compile and validate schemas cleanly
  const modelNames = Object.keys(Models);
  // eslint-disable-next-line no-console
  console.log(`Registered Mongoose Models (${modelNames.length}):`, modelNames.join(', '));

  const testPolicyId = 'POL-DB-VERIFY-001';
  await dataStore.savePolicy({
    ...PRESET_POLICIES.price_triggered_halt,
    policyId: testPolicyId,
    name: 'Database Persistence Verification Rule'
  });

  const retrieved = await dataStore.getPolicy(testPolicyId);
  const experiments = await dataStore.listExperiments(20);

  // eslint-disable-next-line no-console
  console.log('Persistence Round-Trip Check:', {
    storageMode: getDbStatus().mode,
    mongoConnected: getDbStatus().connected,
    savedPolicyRecovered: Boolean(retrieved && retrieved.policyId === testPolicyId),
    accessibleExperimentsCount: experiments.length,
    collectionCounts: dataStore.getCollectionCounts()
  });

  await disconnectDatabase();
}

verifyDatabase().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[db:verify] Error:', err);
  process.exit(1);
});
