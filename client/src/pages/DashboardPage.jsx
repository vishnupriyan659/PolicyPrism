import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  BarChart,
  Bar,
  Legend
} from 'recharts';
import {
  FlaskConical,
  Users,
  Cpu,
  Activity,
  TrendingDown,
  Play,
  ArrowRight,
  FileCheck2
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  MetricCard,
  SectionHeader,
  VerdictBadge,
  ProvenanceBadge,
  SkeletonGrid,
  ErrorBanner
} from '../components/SharedUI';

export function DashboardPage() {
  const {
    dashboard,
    loadingDashboard,
    dashboardError,
    refreshDashboard,
    triggerGlobalDemoRun,
    runningGlobalDemo
  } = useApp();
  const navigate = useNavigate();

  if (loadingDashboard && !dashboard) {
    return (
      <div className="space-y-6">
        <SectionHeader
          title="Overview Dashboard"
          subtitle="Loading real-time market sandbox and regulatory robustness telemetry..."
        />
        <SkeletonGrid count={6} />
      </div>
    );
  }

  const stats = dashboard?.stats || {};
  const latestSim = dashboard?.latestSimulation;
  const scenarioComp = dashboard?.latestScenarioComparison;
  const latestReport = dashboard?.latestReport;
  const mono = dashboard?.monocultureSummary;
  const recentExps = dashboard?.recentExperiments || [];
  const recentDecisions = dashboard?.recentAgentActivity || [];

  const priceSeries = latestSim?.priceSeries || [];
  const combinedSeries = scenarioComp?.combinedChartSeries || [];
  const diversitySweep = mono?.diversitySweep || [];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Overview Dashboard"
        badge={dashboard?.modeLabel}
        subtitle="Live quantitative telemetry across completed regulatory experiments, virtual trader cohorts, and cross-model verdict audits."
        rightContent={
          <>
            <button
              type="button"
              disabled={runningGlobalDemo}
              onClick={triggerGlobalDemoRun}
              className="px-3.5 py-2 rounded-lg bg-[#142238] border border-[#223654] hover:border-[#00D4AA] text-xs font-semibold text-[#F1F5F9] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 text-[#00D4AA]" />
              <span>{runningGlobalDemo ? 'Executing Suite...' : 'Run Demo Experiment'}</span>
            </button>
            <Link
              to="/policy-lab"
              className="px-4 py-2 rounded-lg bg-[#00D4AA] hover:bg-[#00e6b8] text-[#080F1E] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Launch Regulatory Experiment</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </>
        }
      />

      <ErrorBanner message={dashboardError} onRetry={refreshDashboard} />

      {/* Top Authentic KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <MetricCard
          label="Experiments Completed"
          value={stats.experimentsCompleted ?? 0}
          subtext="Stored in active repository"
          icon={FlaskConical}
          accent="teal"
        />
        <MetricCard
          label="Virtual Traders"
          value={stats.virtualTraders ?? 30}
          subtext="Conserved cash & equity book"
          icon={Users}
        />
        <MetricCard
          label="AI Models / Profiles"
          value={stats.connectedAiModels ?? 3}
          subtext={stats.connectedModelsSource || 'Synthetic Profiles'}
          icon={Cpu}
          accent="indigo"
        />
        <div className="rounded-xl bg-[#142238] border border-[#F59E0B]/35 p-4 flex flex-col justify-between">
          <div className="text-xs font-medium text-[#94A3B8]">Latest Regulatory Verdict</div>
          <div className="mt-2">
            <VerdictBadge verdict={stats.latestRegulatoryVerdict} size="md" />
          </div>
          <div className="mt-1 text-[11px] text-[#94A3B8]">Evidence-classified audit</div>
        </div>
        <MetricCard
          label="Realized Volatility"
          value={`${stats.marketVolatilityPct ?? 0}%`}
          subtext="Per-tick return std dev"
          tooltip="Calculated directly from matched limit-order trade price returns across active simulation ticks."
          icon={Activity}
        />
        <MetricCard
          label="Herding Peak / N_eff"
          value={`${Math.round((stats.herdingPeakIndex ?? 0) * 100)}%`}
          subtext={`N_eff: ${stats.effectiveIndependentTraders ?? 'N/A'} independent AI`}
          tooltip="Peak sell-side directional order concentration and effective independent AI traders."
          icon={TrendingDown}
          accent="warning"
        />
      </div>

      {/* Main Charts Row: Market Price vs Fundamental & 3-Scenario Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#F1F5F9]">
                Latest Market Price vs. Exogenous Fundamental Value
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Run <span className="font-mono text-[#00D4AA]">{latestSim?.simulationId}</span>{' '}
                &bull; Policy: {latestSim?.policy?.name}
              </p>
            </div>
            <Link
              to="/simulator"
              className="text-xs font-semibold text-[#00D4AA] hover:underline"
            >
              Open Simulator &rarr;
            </Link>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={priceSeries}>
                <CartesianGrid stroke="#223654" strokeDasharray="3 3" />
                <XAxis dataKey="tick" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} domain={['auto', 'auto']} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#080F1E',
                    borderColor: '#223654',
                    fontSize: '12px'
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                {latestSim?.config?.shockTick && (
                  <ReferenceLine
                    x={latestSim.config.shockTick}
                    stroke="#EF4444"
                    strokeDasharray="4 4"
                    label={{ value: 'Shock', fill: '#EF4444', fontSize: 10 }}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="fundamentalValue"
                  name="Fundamental Value (₹)"
                  stroke="#818CF8"
                  fill="#818CF8"
                  fillOpacity={0.08}
                  strokeDasharray="4 4"
                />
                <Line
                  type="monotone"
                  dataKey="price"
                  name="Market Price (₹)"
                  stroke="#00D4AA"
                  strokeWidth={2.2}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#F1F5F9]">
                Matched-Seed Regulatory Scenario Comparison
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Baseline (A) vs. Price Halt (B) vs. Herding Halt (C) across matched exogenous shocks
              </p>
            </div>
            <Link
              to="/verdict-audit"
              className="text-xs font-semibold text-[#818CF8] hover:underline"
            >
              Audit Verdicts &rarr;
            </Link>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={combinedSeries}>
                <CartesianGrid stroke="#223654" strokeDasharray="3 3" />
                <XAxis dataKey="tick" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} domain={['auto', 'auto']} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#080F1E',
                    borderColor: '#223654',
                    fontSize: '12px'
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line
                  type="monotone"
                  dataKey="fundamentalValue"
                  name="Fundamental (₹)"
                  stroke="#94A3B8"
                  strokeDasharray="3 3"
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="scenarioA"
                  name="A: Baseline"
                  stroke="#EF4444"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="scenarioB"
                  name="B: Price Halt"
                  stroke="#00D4AA"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="scenarioC"
                  name="C: Herding Halt"
                  stroke="#818CF8"
                  strokeWidth={2}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Second Row: Model Diversity N_eff Chart + Latest Robustness Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#F1F5F9]">
                AI Model Diversity vs. Effective Independent Traders (N_eff)
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Higher model homogeneity increases pairwise correlation and compresses N_eff
              </p>
            </div>
            <Link
              to="/monoculture"
              className="text-xs font-semibold text-[#00D4AA] hover:underline"
            >
              Monoculture Dial &rarr;
            </Link>
          </div>

          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={diversitySweep}>
                <CartesianGrid stroke="#223654" strokeDasharray="3 3" />
                <XAxis
                  dataKey="mixtureLabel"
                  stroke="#94A3B8"
                  fontSize={10}
                  tickFormatter={(v) => String(v).split(' ')[0]}
                />
                <YAxis stroke="#94A3B8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#080F1E',
                    borderColor: '#223654',
                    fontSize: '12px'
                  }}
                />
                <Bar
                  dataKey="effectiveIndependentTraders"
                  name="Effective Independent Traders (N_eff)"
                  fill="#00D4AA"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl bg-[#142238] border border-[#223654] p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono text-[#00D4AA]">
                <FileCheck2 className="w-4 h-4" />
                <span>LATEST ROBUSTNESS CARD // {latestReport?.reportId || 'N/A'}</span>
              </div>
              <h2 className="text-base font-bold text-[#F1F5F9]">
                {latestReport?.policy?.name || 'Price-Triggered Circuit Breaker Audit'}
              </h2>
            </div>
            <VerdictBadge verdict={latestReport?.classification} size="lg" />
          </div>

          <p className="text-xs text-[#94A3B8] leading-relaxed bg-[#101B2D] p-3.5 rounded-lg border border-[#223654]">
            {latestReport?.narrativeExplanation?.executiveSummary ||
              'Execute an audit to generate a cited regulatory assessment.'}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-2.5 rounded-lg bg-[#101B2D] border border-[#223654]">
              <div className="text-[#94A3B8]">Matched Seeds</div>
              <div className="font-mono-num font-bold text-[#F1F5F9] mt-0.5">
                n = {latestReport?.seedCount ?? 5}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#101B2D] border border-[#223654]">
              <div className="text-[#94A3B8]">Dislocation Δ</div>
              <div className="font-mono-num font-bold text-[#00D4AA] mt-0.5">
                {latestReport?.primaryMetrics?.meanDeviationChange ?? '0.00'} ₹
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#101B2D] border border-[#223654]">
              <div className="text-[#94A3B8]">Retail P&amp;L Δ</div>
              <div className="font-mono-num font-bold text-[#F1F5F9] mt-0.5">
                {latestReport?.primaryMetrics?.meanRetailPnlChange ?? '0.00'} ₹
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#101B2D] border border-[#223654]">
              <div className="text-[#94A3B8]">Model Spread</div>
              <div className="font-mono-num font-bold text-[#F59E0B] mt-0.5">
                {latestReport?.modelDisagreement?.crossModelEffectRange ?? 'N/A'} ₹
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[#223654]">
            <span className="text-[11px] text-[#94A3B8]">
              Simulation Status: <strong className="text-[#F1F5F9]">{stats.simulationStatus}</strong>
            </span>
            <Link
              to="/reports"
              className="px-3.5 py-1.5 rounded-lg bg-[#101B2D] border border-[#223654] hover:border-[#00D4AA] text-xs font-semibold text-[#00D4AA] transition-colors"
            >
              View Full Robustness Card &amp; Export &rarr;
            </Link>
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Experiments & Recent AI Agent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#F1F5F9]">Recent Sandbox Experiments</h2>
            <span className="text-xs font-mono text-[#94A3B8]">{recentExps.length} logged</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#223654] text-[#94A3B8]">
                  <th className="py-2 pr-3">Experiment ID</th>
                  <th className="py-2 pr-3">Title</th>
                  <th className="py-2 pr-3">Provenance</th>
                  <th className="py-2 pr-3">Seeds</th>
                  <th className="py-2">Verdict</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#223654]/60">
                {recentExps.map((exp) => (
                  <tr
                    key={exp.experimentId}
                    onClick={() =>
                      navigate(
                        exp.experimentType === 'verdict_audit'
                          ? '/verdict-audit'
                          : exp.experimentType === 'autonomous_investigation'
                            ? '/autonomous'
                            : '/reports'
                      )
                    }
                    className="hover:bg-[#101B2D]/80 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 pr-3 font-mono text-[#00D4AA]">{exp.experimentId}</td>
                    <td className="py-2.5 pr-3 text-[#F1F5F9] font-medium max-w-[240px] truncate">
                      {exp.title}
                    </td>
                    <td className="py-2.5 pr-3">
                      <ProvenanceBadge
                        provenance={
                          exp.provenanceType ||
                          (exp.isPrecomputedDemo ? 'HISTORICAL_DEMO' : undefined)
                        }
                        mode={exp.mode}
                      />
                    </td>
                    <td className="py-2.5 pr-3 font-mono-num">{exp.seeds?.length || 1}</td>
                    <td className="py-2.5">
                      <VerdictBadge verdict={exp.verdictClassification} size="sm" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#F1F5F9]">Recent AI &amp; Trader Activity</h2>
            <Link
              to="/observatory"
              className="text-xs font-semibold text-[#00D4AA] hover:underline"
            >
              Observatory &rarr;
            </Link>
          </div>

          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {recentDecisions.slice(0, 8).map((dec) => (
              <div
                key={dec.decisionId}
                className="p-2.5 rounded-lg bg-[#101B2D] border border-[#223654] text-xs space-y-1"
              >
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-[#F1F5F9] font-semibold">
                    {dec.traderId}{' '}
                    <span className="text-[#94A3B8]">({dec.assignedModel || dec.traderCategory})</span>
                  </span>
                  <span
                    className={
                      dec.action === 'BUY'
                        ? 'text-[#22C55E]'
                        : dec.action === 'SELL'
                          ? 'text-[#EF4444]'
                          : 'text-[#94A3B8]'
                    }
                  >
                    {dec.action} {dec.quantity > 0 ? `${dec.quantity} @ ₹${dec.limitPrice}` : ''} • T{dec.tick}
                  </span>
                </div>
                <div className="text-[11px] text-[#94A3B8] line-clamp-2">{dec.decisionSummary}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
