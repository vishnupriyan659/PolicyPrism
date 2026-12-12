import http from 'http';
import { createApp } from './app.js';
import { getEnvConfig } from './config/env.js';
import { connectDatabase } from './config/db.js';
import { initSocketHub } from './sockets/socketHub.js';
import { ensureInitialReproducibleExperiments } from './services/demoBootstrapper.js';
import { getGatewayStatus } from './gateway/truefoundryGateway.js';

async function bootstrap() {
  const env = getEnvConfig();
  const dbState = await connectDatabase();
  const gatewayState = getGatewayStatus();

  await ensureInitialReproducibleExperiments();

  const app = createApp();
  const server = http.createServer(app);
  initSocketHub(server, env.clientUrl);

  server.listen(env.port, () => {
    // eslint-disable-next-line no-console
    console.log(
      `[PolicyPrism] Server listening on http://localhost:${env.port} | DB: ${dbState.label} | TrueFoundry: ${gatewayState.status}`
    );
  });
}

bootstrap().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[PolicyPrism] Fatal startup error:', err);
  process.exit(1);
});
