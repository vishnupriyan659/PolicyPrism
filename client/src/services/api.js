import axios from 'axios';

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').trim().replace(/\/+$/, '');

let runtimeAdminToken = '';
export function setRuntimeAdminToken(token) {
  runtimeAdminToken = String(token || '').trim();
}

const http = axios.create({
  baseURL: RAW_API_BASE,
  timeout: 420000
});

http.interceptors.request.use((cfg) => {
  if (runtimeAdminToken) {
    cfg.headers['x-admin-token'] = runtimeAdminToken;
  }
  return cfg;
});

http.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const apiError = error?.response?.data?.error;
    const message =
      apiError?.message ||
      error?.message ||
      'Unable to reach PolicyPrism backend service.';
    const wrapped = new Error(message);
    wrapped.code = apiError?.code || 'NETWORK_ERROR';
    wrapped.issues = apiError?.issues || [];
    throw wrapped;
  }
);

export const api = {
  getApiBaseUrl: () => RAW_API_BASE,
  getHealth: () => http.get('/health'),
  getDashboard: () => http.get('/dashboard'),
  runDemoExperiment: () => http.post('/demo/run'),

  listPolicies: () => http.get('/policies'),
  compilePolicy: (naturalLanguageInput, preferLive = true) =>
    http.post('/policies/compile', { naturalLanguageInput, preferLive }),
  validatePolicy: (policy, approve = false) =>
    http.post('/policies/validate', { policy, approve }),

  runSimulation: (payload) => http.post('/simulations/run', payload),
  getSimulation: (id = 'latest') => http.get(`/simulations/${id}`),
  getSimulationEvents: (id = 'latest') => http.get(`/simulations/${id}/events`),

  compareScenarios: (payload) => http.post('/experiments/compare', payload),
  runCrossModel: (payload) => http.post('/experiments/cross-model', payload),
  listExperiments: () => http.get('/experiments'),
  getExperiment: (id) => http.get(`/experiments/${id}`),

  listFingerprints: () => http.get('/fingerprints'),
  runFingerprints: (payload) => http.post('/fingerprints/run', payload),

  getLatestMonoculture: () => http.get('/monoculture/latest'),
  runMonoculture: (payload) => http.post('/monoculture/run', payload),

  getLatestAudit: () => http.get('/audit/latest'),
  runAudit: (payload) => http.post('/audit/run', payload),

  listAgentTraces: () => http.get('/agents/traces'),
  runAutonomousAgent: (payload) => http.post('/agents/experiment', payload),
  stopAutonomousAgent: (traceId = 'ALL') => http.post('/agents/stop', { traceId }),
  getFailureDrill: () => http.get('/agents/failure-drill'),
  runFailureDrill: () => http.post('/agents/failure-drill'),

  listReports: () => http.get('/reports'),
  getReport: (id = 'latest') => http.get(`/reports/${id}`),
  getReportExportUrl: (id, format = 'json') => `${RAW_API_BASE}/reports/${id}/export?format=${format}`,

  getGatewayStatus: () => http.get('/gateway/status'),
  discoverGatewayModels: () => http.get('/gateway/models'),
  estimateGatewayUsage: (payload) => http.post('/gateway/estimate', payload),
  testGateway: () => http.post('/gateway/test'),
  getGatewayMetrics: () => http.get('/gateway/metrics'),

  getTrueForgeStatus: () => http.get('/trueforge/status'),
  listApprovals: () => http.get('/approvals'),
  requestApproval: (payload) => http.post('/approvals/request', payload),
  resolveApproval: (id, payload) => http.post(`/approvals/${id}/resolve`, payload),
  queryMemory: (ruleType = 'price_triggered_halt', shockIntensity = 0.14) =>
    http.get(`/memory?ruleType=${encodeURIComponent(ruleType)}&shockIntensity=${shockIntensity}`),
  runMemoryAdaptationDemo: (payload = {}) => http.post('/memory/demo-adaptation', payload),
  evaluateSandboxStats: (payload) => http.post('/sandbox/evaluate', payload)
};
