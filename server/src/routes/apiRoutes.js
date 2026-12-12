import { Router } from 'express';
import { apiController } from '../controllers/apiController.js';
import {
  createRateLimiter,
  enforceLiveAiGuard
} from '../middleware/securityMiddleware.js';

const router = Router();
const heavyComputeLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 35,
  scope: 'compute_and_ai'
});

router.get('/health', apiController.getHealth);
router.get('/dashboard', apiController.getDashboard);

router.get('/policies', apiController.listPolicies);
router.post(
  '/policies/compile',
  heavyComputeLimiter,
  enforceLiveAiGuard,
  apiController.compilePolicy
);
router.post('/policies/validate', apiController.validatePolicy);

router.post(
  '/simulations/run',
  heavyComputeLimiter,
  enforceLiveAiGuard,
  apiController.runSimulation
);
router.get('/simulations/:id', apiController.getSimulation);
router.get('/simulations/:id/events', apiController.getSimulationEvents);

router.post(
  '/experiments/compare',
  heavyComputeLimiter,
  enforceLiveAiGuard,
  apiController.compareScenarios
);
router.post(
  '/experiments/cross-model',
  heavyComputeLimiter,
  enforceLiveAiGuard,
  apiController.runCrossModel
);
router.get('/experiments', apiController.listExperiments);
router.get('/experiments/:id', apiController.getExperiment);

router.get('/fingerprints', apiController.listFingerprints);
router.post(
  '/fingerprints/run',
  heavyComputeLimiter,
  enforceLiveAiGuard,
  apiController.runFingerprints
);

router.get('/monoculture/latest', apiController.getLatestMonoculture);
router.post(
  '/monoculture/run',
  heavyComputeLimiter,
  enforceLiveAiGuard,
  apiController.runMonoculture
);

router.get('/audit/latest', apiController.getLatestAudit);
router.post('/audit/run', heavyComputeLimiter, enforceLiveAiGuard, apiController.runAudit);

router.get('/agents/traces', apiController.listAgentTraces);
router.post(
  '/agents/experiment',
  heavyComputeLimiter,
  enforceLiveAiGuard,
  apiController.runAutonomousAgent
);
router.post('/agents/stop', apiController.stopAutonomousAgent);
router.get('/agents/failure-drill', apiController.getFailureDrill);
router.post('/agents/failure-drill', apiController.executeFailureDrill);

router.get('/reports', apiController.listReports);
router.get('/reports/:id', apiController.getReport);
router.get('/reports/:id/export', apiController.exportReport);

router.get('/gateway/status', apiController.getGatewayStatusEndpoint);
router.get('/gateway/models', apiController.discoverModelsEndpoint);
router.post('/gateway/estimate', apiController.estimateGatewayUsageEndpoint);
router.post(
  '/gateway/test',
  heavyComputeLimiter,
  enforceLiveAiGuard,
  apiController.testGatewayEndpoint
);
router.get('/gateway/metrics', apiController.getGatewayMetricsEndpoint);

router.post('/demo/run', heavyComputeLimiter, apiController.runGuidedDemoExperiment);

// TrueForge Runtime, Sub-Agents, Tool Approval Centre, Scoped Memory & Statistical Sandbox
router.get('/trueforge/status', apiController.getTrueForgeStatusEndpoint);
router.get('/approvals', apiController.listApprovalsEndpoint);
router.get('/approvals/audit', apiController.getApprovalAuditEndpoint);
router.get('/approvals/published', apiController.getPublishedRegistryEndpoint);
router.post('/approvals/request', apiController.requestApprovalEndpoint);
router.post('/approvals/:id/resolve', apiController.resolveApprovalEndpoint);
router.get('/memory', apiController.queryScopedMemoryEndpoint);
router.post('/memory/demo-adaptation', heavyComputeLimiter, apiController.runMemoryAdaptationEndpoint);
router.post('/sandbox/evaluate', heavyComputeLimiter, apiController.evaluateSandboxStatsEndpoint);

export default router;
