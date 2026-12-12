import React, { useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import {
  Cpu,
  Wifi,
  CheckCircle2,
  XCircle,
  Clock,
  Zap,
  Database,
  RefreshCw
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { SectionHeader, MetricCard, ErrorBanner } from '../components/SharedUI';

export function TrueFoundryMonitorPage() {
  const { notify } = useApp();

  const [metrics, setMetrics] = useState(null);
  const [trueforgeStatus, setTrueforgeStatus] = useState(null);
  const [probeResult, setProbeResult] = useState(null);
  const [costEstimate, setCostEstimate] = useState(null);
  const [testing, setTesting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadMetrics = async () => {
    try {
      setError(null);
      setLoading(true);
      const [res, est, tf] = await Promise.all([
        api.getGatewayMetrics(),
        api.estimateGatewayUsage({ workflow: 'cross_model_pilot', seedCount: 2, modelCount: 2 }),
        api.getTrueForgeStatus()
      ]);
      setMetrics(res.data);
      setCostEstimate(est.data);
      setTrueforgeStatus(tf.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMetrics();
  }, []);

  const handleTestConnection = async () => {
    try {
      setTesting(true);
      const res = await api.testGateway();
      setProbeResult(res.data);
      await loadMetrics();
      notify(
        `Gateway Probe: ${res.data.status}`,
        res.data.connected ? 'success' : 'info'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setTesting(false);
    }
  };

  const gwStatus = metrics?.gatewayStatus || {};
  const isConfigured = Boolean(gwStatus.configured);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="TrueFoundry AI Gateway Monitor"
        badge={gwStatus.status || 'Not Configured'}
        subtitle="Real-time inference observability across configured model aliases, request latency, token usage, cost telemetry, and deterministic decision caching."
        rightContent={
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={loadMetrics}
              className="px-3 py-2 rounded-lg bg-[#142238] border border-[#223654] hover:border-[#00D4AA] text-xs font-semibold text-[#F1F5F9] inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              disabled={testing}
              onClick={handleTestConnection}
              className="px-4 py-2 rounded-lg bg-[#00D4AA] hover:bg-[#00e6b8] text-[#080F1E] font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Wifi className="w-3.5 h-3.5" />
              <span>{testing ? 'Probing Gateway...' : 'Test Gateway Connection'}</span>
            </button>
          </div>
        }
      />

      <ErrorBanner message={error} onRetry={loadMetrics} />

      {/* TrueForge Agent Runtime vs TrueFoundry AI Gateway Separation Banner */}
      {trueforgeStatus && (
        <div className="rounded-xl p-5 bg-[#101B2D] border border-[#818CF8]/45 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-sm text-[#F1F5F9]">
              TrueForge Agent Harness &amp; MCP Server Status ({trueforgeStatus.sdkPackage})
            </div>
            <span className="px-2.5 py-1 rounded bg-[#818CF8]/15 border border-[#818CF8]/40 font-mono text-[11px] text-[#818CF8]">
              {trueforgeStatus.executionMode}
            </span>
          </div>
          <p className="text-[#94A3B8]">
            MCP Endpoint: <code className="font-mono text-[#00D4AA]">{trueforgeStatus.mcpServerEndpoint}</code> | Local TrueForge Daemon (:8790):{' '}
            <strong className={trueforgeStatus.daemonReachable ? 'text-[#22C55E]' : 'text-[#F59E0B]'}>
              {trueforgeStatus.daemonReachable ? 'Connected' : 'Offline (Embedded MCP + SDK Spec Active)'}
            </strong>{' '}
            — PolicyPrism strictly separates TrueForge agent capabilities from TrueFoundry AI Gateway model inference below.
          </p>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {(trueforgeStatus.capabilitiesImplemented || []).map((cap) => (
              <span
                key={cap}
                className="px-2 py-0.5 rounded bg-[#142238] border border-[#223654] font-mono text-[10px] text-[#00D4AA]"
              >
                {cap}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Gateway Connection Status Banner */}
      <div
        className={`rounded-xl p-5 border flex flex-col md:flex-row md:items-center justify-between gap-4 ${
          isConfigured
            ? 'bg-[#22C55E]/10 border-[#22C55E]/40'
            : 'bg-[#142238] border-[#223654]'
        }`}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-bold text-[#F1F5F9]">
            <Cpu className={`w-4 h-4 ${isConfigured ? 'text-[#22C55E]' : 'text-[#F59E0B]'}`} />
            <span>
              Gateway Status:{' '}
              <span className={isConfigured ? 'text-[#22C55E]' : 'text-[#F59E0B]'}>
                {gwStatus.status || 'Not Configured'}
              </span>
            </span>
          </div>
          <p className="text-xs text-[#94A3B8]">
            {isConfigured
              ? `Connected endpoint: ${gwStatus.baseUrl} | Max budget: ${gwStatus.maxCallsPerExperiment} calls/experiment.`
              : 'TrueFoundry API credentials are not present in .env. PolicyPrism is transparently running genuine market simulations with labeled Synthetic Profiles and never fabricates gateway metrics.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {isConfigured ? (
            (gwStatus.configuredModels || []).map((m) => (
              <span
                key={m.alias}
                className="px-2.5 py-1 rounded bg-[#080F1E] border border-[#22C55E]/40 font-mono text-xs text-[#00D4AA]"
              >
                {m.alias}: {m.modelIdentifier}
              </span>
            ))
          ) : (
            <span className="px-3 py-1 rounded bg-[#101B2D] border border-[#223654] font-mono text-xs text-[#94A3B8]">
              0 Live Models Configured
            </span>
          )}
        </div>
      </div>

      {/* Live Connection Probe Result */}
      {probeResult && (
        <div
          className={`rounded-xl p-4 border text-xs space-y-2.5 ${
            probeResult.connected
              ? 'bg-[#22C55E]/10 border-[#22C55E]/40 text-[#F1F5F9]'
              : 'bg-[#F59E0B]/10 border-[#F59E0B]/40 text-[#F1F5F9]'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <strong>Probe Result ({probeResult.status}):</strong> {probeResult.message}
            </div>
            {probeResult.latencyMs && (
              <span className="font-mono text-[#00D4AA] shrink-0">
                Avg {probeResult.latencyMs} ms
              </span>
            )}
          </div>

          {Array.isArray(probeResult.testedModels) && probeResult.testedModels.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              {probeResult.testedModels.map((tm) => (
                <div
                  key={tm.alias}
                  className="p-2 rounded bg-[#080F1E]/80 border border-[#223654] font-mono text-[11px] flex items-center justify-between"
                >
                  <span>
                    <strong className="text-[#00D4AA]">{tm.alias}</strong>: {tm.modelIdentifier}
                  </span>
                  <span className={tm.connected ? 'text-[#22C55E]' : 'text-[#EF4444]'}>
                    {tm.connected ? `${tm.latencyMs}ms OK` : tm.errorCode || 'ERR'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Authentic Request Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <MetricCard
          label="Successful Requests"
          value={metrics?.successfulRequests ?? 0}
          subtext={`Total logged: ${metrics?.totalRequests ?? 0}`}
          icon={CheckCircle2}
          accent="teal"
        />
        <MetricCard
          label="Failed Requests"
          value={metrics?.failedRequests ?? 0}
          subtext="Timeouts & API errors"
          icon={XCircle}
        />
        <MetricCard
          label="Average Latency"
          value={
            metrics?.averageLatencyMs !== null && metrics?.averageLatencyMs !== undefined
              ? `${metrics.averageLatencyMs} ms`
              : '—'
          }
          subtext="Live gateway calls only"
          icon={Clock}
        />
        <MetricCard
          label="Token Consumption"
          value={metrics?.tokenConsumption?.totalTokens ?? 0}
          subtext={`Prompt: ${metrics?.tokenConsumption?.promptTokens ?? 0} | Comp: ${metrics?.tokenConsumption?.completionTokens ?? 0}`}
          icon={Zap}
          accent="indigo"
        />
        <MetricCard
          label="Inference Cost"
          value={
            metrics?.inferenceCostUsd !== null && metrics?.inferenceCostUsd !== undefined
              ? `$${metrics.inferenceCostUsd}`
              : 'N/A'
          }
          subtext="Reported gateway usage cost"
        />
        <MetricCard
          label="Cache Hit Rate"
          value={`${Math.round((metrics?.cacheHitRate ?? 0) * 100)}%`}
          subtext={`${metrics?.cacheHits ?? 0} SHA-256 hits`}
          icon={Database}
        />
      </div>

      {/* Requests by Model & Requests by Experiment */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#F1F5F9]">Requests by TrueFoundry Model</h2>
          {(metrics?.requestsByModel || []).length > 0 ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.requestsByModel}>
                  <CartesianGrid stroke="#223654" strokeDasharray="3 3" />
                  <XAxis dataKey="model" stroke="#94A3B8" fontSize={11} />
                  <YAxis stroke="#94A3B8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#080F1E',
                      borderColor: '#223654',
                      fontSize: '12px'
                    }}
                  />
                  <Bar dataKey="requests" name="Gateway Requests" fill="#00D4AA" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-44 rounded-lg bg-[#101B2D] border border-[#223654] flex items-center justify-center text-xs text-[#94A3B8] p-4 text-center">
              No live TrueFoundry requests recorded yet. Add credentials in .env and click
              &ldquo;Test Gateway Connection&rdquo; to log live multi-model inference.
            </div>
          )}
        </div>

        <div className="lg:col-span-6 rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#F1F5F9]">
            TrueFoundry Gateway Configuration Guide (.env)
          </h2>
          <pre className="rounded-xl bg-[#080F1E] border border-[#223654] p-4 font-mono text-xs text-[#00D4AA] overflow-x-auto leading-relaxed">
{`TRUEFOUNDRY_BASE_URL=https://gateway.truefoundry.ai
TRUEFOUNDRY_API_KEY=tfy-pat-your-secure-token
TRUEFOUNDRY_MODEL_A=gemini-free/gemini-2.5-flash
TRUEFOUNDRY_MODEL_B=groq/llama-3.3-70b-versatile
TRUEFOUNDRY_MODEL_C=gemini-free/gemini-2.5-flash-lite
MAX_LLM_CALLS_PER_EXPERIMENT=100
DEMO_MODE=false`}
          </pre>
          <p className="text-xs text-[#94A3B8]">
            API keys remain strictly server-side inside <code className="font-mono">server/src/gateway/truefoundryGateway.js</code> and are never serialized to the React client.
          </p>

          {costEstimate && (
            <div className="p-3.5 rounded-xl bg-[#101B2D] border border-[#818CF8]/35 text-xs space-y-1">
              <div className="font-mono font-bold text-[#818CF8]">
                PRE-FLIGHT PILOT COST ESTIMATE (2 Seeds × 2 Models × Scenarios A/B/C)
              </div>
              <div className="font-mono text-[#F1F5F9]">
                Est. Live Calls: ~{costEstimate.estimatedUncachedLiveRequests} | Est. Tokens: ~
                {costEstimate.estimatedTotalTokens?.toLocaleString()} | Est. Cost: $
                {costEstimate.estimatedCostRangeUsd?.efficientModelsUsd} – $
                {costEstimate.estimatedCostRangeUsd?.frontierModelsUsd} USD
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recent Gateway Request Logs */}
      {(metrics?.recentLogs || []).length > 0 && (
        <div className="rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#F1F5F9]">Recent Gateway Request Audit Log</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono-num">
              <thead className="border-b border-[#223654] text-[#94A3B8]">
                <tr>
                  <th className="py-2 pr-3">Request ID</th>
                  <th className="py-2 pr-3">Role</th>
                  <th className="py-2 pr-3">Model</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Latency</th>
                  <th className="py-2">Tokens</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#223654]/60">
                {metrics.recentLogs.map((l) => (
                  <tr key={l.requestId}>
                    <td className="py-2 pr-3 text-[#00D4AA]">{l.requestId}</td>
                    <td className="py-2 pr-3 text-[#F1F5F9]">{l.agentRole}</td>
                    <td className="py-2 pr-3 text-[#818CF8]">{l.modelIdentifier}</td>
                    <td
                      className={`py-2 pr-3 font-bold ${
                        l.status === 'error' ? 'text-[#EF4444]' : 'text-[#22C55E]'
                      }`}
                    >
                      {l.status}
                    </td>
                    <td className="py-2 pr-3">{l.latencyMs} ms</td>
                    <td className="py-2">{l.totalTokens}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
