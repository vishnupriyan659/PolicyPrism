import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createPolicyPrismMcpServer } from './policyprismMcpServer.js';

async function startStdio() {
  const server = createPolicyPrismMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

startStdio().catch((err) => {
  process.stderr.write(`[policyprism-mcp] Fatal error: ${err?.message || err}\n`);
  process.exit(1);
});
