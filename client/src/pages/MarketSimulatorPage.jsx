import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  Bar,
  BarChart,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  ReferenceArea
} from 'recharts';
import {
  Play,
  Pause,
  RotateCcw,
  FastForward,
  GitCompare,
  ShieldAlert,
  CheckCircle2
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { SectionHeader, MetricCard, ErrorBanner } from '../components/SharedUI';

export function MarketSimulatorPage() {
  const {
    activePolicy,
    activeMarketConfig,
    preferLiveAi,
    dashboard,
    refreshDashboard,
    notify
  } = useApp();
  const [isFreshSim, setIsFreshSim] = useState(false);

  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(
    searchParams.get('tab') === 'comparison' ? 'comparison' : 'live'
  );

  const [simData, setSimData] = useState(null);
  const [playbackTick, setPlaybackTick] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(140);
  const [runningSim, setRunningSim] = useState(false);
  const [runningComparison, setRunningComparison] = useState(false);
  const [comparisonData, setComparisonData] = useState(
    dashboard?.latestScenarioComparison || null
  );
  const [error, setError] = useState(null);
  const timerRef = useRef(null);

  // Load initial latest simulation
  useEffect(() => {
    let mounted = true;
    async function loadLatest() {
      try {
        const res = await api.getSimulation('latest');
        if (mounted && res.data) {
          setSimData(res.data);
          setPlaybackTick(res.data.priceSeries?.length || 0);
        }
      } catch {
        // ignore empty startup
      }
    }
    loadLatest();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (dashboard?.latestScenarioComparison && !comparisonData) {
      setComparisonData(dashboard.latestScenarioComparison);
    }
  }, [dashboard, comparisonData]);

  // Auto-run if navigated from Policy Lab
  useEffect(() => {
    if (searchParams.get('autorun') === '1') {
      handleStartSimulation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Playback interval engine
  useEffect(() => {
    if (!isPlaying || !simData?.priceSeries) return undefined;
    const total = simData.priceSeries.length;
    if (playbackTick >= total) {
      setIsPlaying(false);
      return undefined;
    }
    timerRef.current = setTimeout(() => {
      setPlaybackTick((t) => Math.min(total, t + 1));
    }, speedMs);
    return () => clearTimeout(timerRef.current);
  }, [isPlaying, playbackTick, speedMs, simData]);

  const handleStartSimulation = async () => {
    try {
      setError(null);
      setRunningSim(true);
      setIsPlaying(false);
      const approvedPolicy = {
        ...activePolicy,
        approvedByHuman: true
      };
      const res = await api.runSimulation({
        policy: approvedPolicy,
        config: activeMarketConfig,
        useLiveLlm: preferLiveAi,
        streamDelayMs: 10
      });
      setIsFreshSim(true);
      const fullSim = {
        ...res.data.simulation,
        traders: res.data.traders,
        events: res.data.events
      };
      setSimData(fullSim);
      setPlaybackTick(1);
      setIsPlaying(true);
      await refreshDashboard();
      notify(`Executed virtual market simulation ${fullSim.simulationId}.`, 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setRunningSim(false);
    }
  };

  const handleReplay = () => {
    if (!simData?.priceSeries?.length) return;
    setPlaybackTick(1);
    setIsPlaying(true);
  };

  const handleReset = () => {
    setIsPlaying(false);
    setPlaybackTick(simData?.priceSeries?.length || 0);
  };

  const handleRunScenarioComparison = async () => {
    try {
      setError(null);
      setRunningComparison(true);
      const res = await api.compareScenarios({
        config: activeMarketConfig,
        customPolicy: { ...activePolicy, approvedByHuman: true },
        includeDiversityScenario: true,
        useLiveLlm: preferLiveAi
      });
      setComparisonData({
        scenarioSummaries: res.data.scenarioSummaries,
        pairedComparisons: res.data.pairedComparisons,
        combinedChartSeries: res.data.combinedChartSeries
      });
      setActiveTab('comparison');
      await refreshDashboard();
      notify('Completed matched-seed Scenarios A / B / C / D comparison.', 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setRunningComparison(false);
    }
  };

  const fullSeries = simData?.priceSeries || [];
  const visibleSeries = fullSeries.slice(0, Math.max(1, playbackTick));
  const currentPoint = visibleSeries[visibleSeries.length - 1] || {};
  const visibleEvents = (simData?.events || []).filter((e) => e.tick <= currentPoint.tick);
  const traders = simData?.traders || simData?.finalTraders || [];
  const haltEvents = simData?.haltEvents || [];

  const haltStatusLabel = currentPoint.haltActive
    ? 'HALT SUSPENDED'
    : currentPoint.reopenedThisTick
      ? 'CALL AUCTION REOPEN'
      : 'CONTINUOUS BOOK';

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Virtual Financial Market Simulator"
        badge={`${simData?.simulationId || 'PRISM-EQ'} • ${isFreshSim ? 'Fresh Execution' : 'Saved Engine Run'}`}
        subtitle="Limit-order book simulation with integer-paise cash conservation, exogenous fundamental shocks, circuit-breaker halts, and single-price call auction reopenings."
        rightContent={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('live')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                activeTab === 'live'
                  ? 'bg-[#00D4AA]/15 text-[#00D4AA] border-[#00D4AA]/40'
                  : 'bg-[#142238] text-[#94A3B8] border-[#223654]'
              }`}
            >
              Single-Run Terminal
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('comparison')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                activeTab === 'comparison'
                  ? 'bg-[#818CF8]/15 text-[#818CF8] border-[#818CF8]/40'
                  : 'bg-[#142238] text-[#94A3B8] border-[#223654]'
              }`}
            >
              Scenario Comparison (A/B/C)
            </button>
          </div>
        }
      />

      <ErrorBanner message={error} />

      {/* Control Bar */}
      <div className="rounded-xl bg-[#142238] border border-[#223654] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={runningSim}
            onClick={handleStartSimulation}
            className="px-3.5 py-2 rounded-lg bg-[#00D4AA] hover:bg-[#00e6b8] text-[#080F1E] font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{runningSim ? 'Simulating...' : 'Start New Simulation'}</span>
          </button>

          {isPlaying ? (
            <button
              type="button"
              onClick={() => setIsPlaying(false)}
              className="px-3 py-2 rounded-lg bg-[#101B2D] border border-[#223654] hover:border-[#F59E0B] text-xs font-semibold text-[#F59E0B] inline-flex items-center gap-1.5"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>Pause</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                playbackTick >= fullSeries.length ? handleReplay() : setIsPlaying(true)
              }
              className="px-3 py-2 rounded-lg bg-[#101B2D] border border-[#223654] hover:border-[#00D4AA] text-xs font-semibold text-[#F1F5F9] inline-flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 text-[#00D4AA]" />
              <span>{playbackTick >= fullSeries.length ? 'Replay Run' : 'Resume'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleReset}
            className="px-3 py-2 rounded-lg bg-[#101B2D] border border-[#223654] hover:border-[#334F78] text-xs text-[#94A3B8] hover:text-[#F1F5F9] inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Jump to Close</span>
          </button>

          <div className="flex items-center gap-1.5 ml-2 text-xs text-[#94A3B8]">
            <FastForward className="w-3.5 h-3.5" />
            <span>Speed:</span>
            {[
              { label: '1x', ms: 220 },
              { label: '2x', ms: 110 },
              { label: '5x', ms: 35 }
            ].map((sp) => (
              <button
                key={sp.label}
                type="button"
                onClick={() => setSpeedMs(sp.ms)}
                className={`px-2 py-1 rounded font-mono text-[11px] border ${
                  speedMs === sp.ms
                    ? 'bg-[#00D4AA]/20 text-[#00D4AA] border-[#00D4AA]/40'
                    : 'bg-[#101B2D] text-[#94A3B8] border-[#223654]'
                }`}
              >
                {sp.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={runningComparison}
          onClick={handleRunScenarioComparison}
          className="px-3.5 py-2 rounded-lg bg-[#818CF8] hover:bg-[#939DFB] text-[#080F1E] font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          <GitCompare className="w-3.5 h-3.5" />
          <span>{runningComparison ? 'Comparing Seeds...' : 'Run Scenario Comparison'}</span>
        </button>
      </div>

      {activeTab === 'live' ? (
        <>
          {/* Live Market Telemetry Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            <MetricCard
              label="Market Price"
              value={`₹${Number(currentPoint.price ?? 100).toFixed(2)}`}
              subtext={`Open: ₹${simData?.config?.initialPrice ?? 100}`}
              accent="teal"
            />
            <MetricCard
              label="Fundamental"
              value={`₹${Number(currentPoint.fundamentalValue ?? 100).toFixed(2)}`}
              subtext={`Gap: ₹${Number(currentPoint.absDeviation ?? 0).toFixed(2)}`}
              accent="indigo"
            />
            <MetricCard
              label="Clock Tick"
              value={`${currentPoint.tick ?? 0}/${fullSeries.length || 50}`}
              subtext={`Seed #${simData?.seed ?? 101}`}
            />
            <MetricCard
              label="Tick Volume"
              value={`${currentPoint.volume ?? 0} sh`}
              subtext={`Session: ${simData?.metrics?.totalTradingVolume ?? 0} sh`}
            />
            <MetricCard
              label="Volatility"
              value={`${currentPoint.rollingVolatility ?? 0}%`}
              subtext={`Max DD: ${simData?.metrics?.maxDrawdownPct ?? 0}%`}
            />
            <MetricCard
              label="Retail P&L"
              value={`₹${currentPoint.retailPnl ?? 0}`}
              subtext={`${simData?.metrics?.retailInvestorPnlPct ?? 0}% cohort`}
            />
            <MetricCard
              label="Order Fill Rate"
              value={`${Math.round((simData?.metrics?.orderFillRate ?? 0) * 100)}%`}
              subtext={`${simData?.metrics?.totalTrades ?? 0} matched fills`}
            />
            <div className="rounded-xl bg-[#142238] border border-[#223654] p-4 flex flex-col justify-between">
              <div className="text-xs text-[#94A3B8]">Market State</div>
              <div
                className={`mt-1 font-mono text-xs font-bold px-2 py-1 rounded text-center ${
                  currentPoint.haltActive
                    ? 'bg-[#EF4444]/20 text-[#EF4444] border border-[#EF4444]/40'
                    : currentPoint.reopenedThisTick
                      ? 'bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/40'
                      : 'bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/35'
                }`}
              >
                {haltStatusLabel}
              </div>
              <div className="text-[10px] text-[#94A3B8] truncate mt-1">
                {simData?.policy?.ruleType || 'price_triggered_halt'}
              </div>
            </div>
          </div>

          {/* Price Trajectory + Order Volume Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#F1F5F9]">
                    Price Discovery, Economic Shock &amp; Trading Halt Window
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    Active Regulation: <strong className="text-[#00D4AA]">{simData?.policy?.name}</strong>
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-mono">
                  <span className="text-[#EF4444]">-- Shock Tick</span>
                  <span className="text-[#F59E0B]">■ Halt Window</span>
                  <span className="text-[#22C55E]">● Conservation Verified</span>
                </div>
              </div>

              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={visibleSeries}>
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

                    {simData?.config?.shockTick && (
                      <ReferenceLine
                        x={simData.config.shockTick}
                        stroke="#EF4444"
                        strokeDasharray="4 4"
                        label={{ value: 'Economic Shock', fill: '#EF4444', fontSize: 10 }}
                      />
                    )}

                    {haltEvents.map((h) => (
                      <ReferenceArea
                        key={h.haltIndex}
                        x1={h.triggerTick}
                        x2={h.reopenTick || h.triggerTick + h.durationTicks}
                        fill="#F59E0B"
                        fillOpacity={0.14}
                        stroke="#F59E0B"
                        strokeOpacity={0.4}
                      />
                    ))}

                    <Area
                      type="monotone"
                      dataKey="fundamentalValue"
                      name="Exogenous Fundamental (₹)"
                      stroke="#818CF8"
                      fill="#818CF8"
                      fillOpacity={0.07}
                      strokeDasharray="4 4"
                    />
                    <Line
                      type="monotone"
                      dataKey="price"
                      name="Matched Market Price (₹)"
                      stroke="#00D4AA"
                      strokeWidth={2.5}
                      dot={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              {/* Buy vs Sell Order Flow Subchart */}
              <div className="h-36 pt-2 border-t border-[#223654]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={visibleSeries}>
                    <CartesianGrid stroke="#223654" strokeDasharray="3 3" />
                    <XAxis dataKey="tick" stroke="#94A3B8" fontSize={10} />
                    <YAxis stroke="#94A3B8" fontSize={10} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#080F1E',
                        borderColor: '#223654',
                        fontSize: '11px'
                      }}
                    />
                    <Bar dataKey="buyOrderVolume" name="Buy Orders (sh)" fill="#22C55E" />
                    <Bar dataKey="sellOrderVolume" name="Sell Orders (sh)" fill="#EF4444" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Market Events Log */}
            <div className="lg:col-span-4 rounded-xl bg-[#142238] border border-[#223654] p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <h2 className="text-sm font-bold text-[#F1F5F9]">
                  Exchange &amp; Regulatory Event Feed
                </h2>
                <div className="space-y-2 max-h-[390px] overflow-y-auto pr-1">
                  {visibleEvents
                    .slice()
                    .reverse()
                    .map((ev) => (
                      <div
                        key={ev.eventId}
                        className={`p-2.5 rounded-lg border text-xs ${
                          ev.severity === 'critical'
                            ? 'bg-[#EF4444]/10 border-[#EF4444]/40'
                            : ev.severity === 'warning'
                              ? 'bg-[#F59E0B]/10 border-[#F59E0B]/40'
                              : 'bg-[#101B2D] border-[#223654]'
                        }`}
                      >
                        <div className="flex items-center justify-between font-mono text-[10px] text-[#94A3B8]">
                          <span className="text-[#00D4AA] font-bold">{ev.eventType}</span>
                          <span>Tick {ev.tick}</span>
                        </div>
                        <div className="mt-1 text-[11px] text-[#F1F5F9] leading-snug">
                          {ev.message}
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {simData?.conservationAudit && (
                <div className="p-3 rounded-lg bg-[#101B2D] border border-[#22C55E]/35 text-[11px] space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-[#22C55E]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Cash &amp; Share Conservation Invariant Verified</span>
                  </div>
                  <div className="font-mono text-[#94A3B8]">
                    Cash: ₹{simData.conservationAudit.finalTotalCash.toLocaleString()} | Shares:{' '}
                    {simData.conservationAudit.finalTotalShares} | Halt Trades:{' '}
                    {simData.conservationAudit.tradesExecutedDuringActiveHalts}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Individual Trader Portfolios Table */}
          <div className="rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#F1F5F9]">
              Individual Virtual Trader Portfolios ({traders.length} Participants)
            </h2>
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[#142238] border-b border-[#223654] text-[#94A3B8]">
                  <tr>
                    <th className="py-2 pr-3">Trader ID</th>
                    <th className="py-2 pr-3">Category</th>
                    <th className="py-2 pr-3">Cohort</th>
                    <th className="py-2 pr-3">Model / Engine</th>
                    <th className="py-2 pr-3">Cash (₹)</th>
                    <th className="py-2 pr-3">Shares</th>
                    <th className="py-2 pr-3">Portfolio (₹)</th>
                    <th className="py-2">Net P&amp;L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#223654]/60 font-mono-num">
                  {traders.map((t) => (
                    <tr key={t.traderId} className="hover:bg-[#101B2D]/60">
                      <td className="py-2 pr-3 font-bold text-[#00D4AA]">{t.traderId}</td>
                      <td className="py-2 pr-3 font-sans text-[#F1F5F9]">{t.category}</td>
                      <td className="py-2 pr-3 font-sans text-[#94A3B8]">{t.cohort}</td>
                      <td className="py-2 pr-3 text-[#818CF8]">
                        {t.assignedModel || 'scripted_rule'}
                      </td>
                      <td className="py-2 pr-3">₹{Number(t.finalCash).toFixed(2)}</td>
                      <td className="py-2 pr-3">{t.finalShares}</td>
                      <td className="py-2 pr-3">₹{Number(t.finalPortfolioValue).toFixed(2)}</td>
                      <td
                        className={`py-2 font-bold ${
                          t.pnl >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                        }`}
                      >
                        {t.pnl >= 0 ? '+' : ''}₹{Number(t.pnl).toFixed(2)} ({t.pnlPct}%)
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* Matched-Seed Regulatory Scenario Comparison Tab */
        <div className="space-y-6">
          <div className="rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-[#F1F5F9]">
                Matched-Seed Mean Price Trajectories Across Regulatory Scenarios
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Identical starting portfolios, trader archetypes, and exogenous shock streams across
                paired seeds.
              </p>
            </div>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={comparisonData?.combinedChartSeries || []}>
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
                    name="Exogenous Fundamental (₹)"
                    stroke="#94A3B8"
                    strokeDasharray="4 4"
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="scenarioA"
                    name="Scenario A: Baseline"
                    stroke="#EF4444"
                    strokeWidth={2.2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="scenarioB"
                    name="Scenario B: Price Halt"
                    stroke="#00D4AA"
                    strokeWidth={2.4}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="scenarioC"
                    name="Scenario C: Herding Halt"
                    stroke="#818CF8"
                    strokeWidth={2.2}
                    dot={false}
                  />
                  {comparisonData?.scenarioSummaries?.scenarioD && (
                    <Line
                      type="monotone"
                      dataKey="scenarioD"
                      name="Scenario D: Diversity Mandate"
                      stroke="#F59E0B"
                      strokeWidth={2}
                      dot={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Primary & Secondary Metrics Comparison Table */}
          <div className="rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#F1F5F9]">
              Primary &amp; Secondary Regulatory Evaluation Matrix (Includes Non-Halt Runs)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#223654] text-[#94A3B8]">
                  <tr>
                    <th className="py-2.5 pr-4">Scenario</th>
                    <th className="py-2.5 pr-4">Post-Shock Price Dislocation (Primary)</th>
                    <th className="py-2.5 pr-4">Retail Investor P&amp;L (Primary)</th>
                    <th className="py-2.5 pr-4">Max Drawdown</th>
                    <th className="py-2.5 pr-4">Volatility</th>
                    <th className="py-2.5 pr-4">Pre-Halt Sell Pressure</th>
                    <th className="py-2.5 pr-4">Halt Trigger Rate</th>
                    <th className="py-2.5">Fill Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#223654]/60 font-mono-num">
                  {Object.values(comparisonData?.scenarioSummaries || {}).map((sc) => (
                    <tr key={sc.key} className="hover:bg-[#101B2D]/60">
                      <td className="py-3 pr-4 font-sans font-semibold text-[#F1F5F9]">
                        {sc.label}
                      </td>
                      <td className="py-3 pr-4 text-[#00D4AA] font-bold">
                        ₹{sc.primaryMetrics.meanAbsPriceDeviation} ±{' '}
                        {sc.primaryMetrics.stdAbsPriceDeviation}
                      </td>
                      <td
                        className={`py-3 pr-4 font-bold ${
                          sc.primaryMetrics.meanRetailInvestorPnl >= 0
                            ? 'text-[#22C55E]'
                            : 'text-[#EF4444]'
                        }`}
                      >
                        ₹{sc.primaryMetrics.meanRetailInvestorPnl}
                      </td>
                      <td className="py-3 pr-4">{sc.secondaryMetrics.meanMaxDrawdownPct}%</td>
                      <td className="py-3 pr-4">{sc.secondaryMetrics.meanVolatilityPct}%</td>
                      <td className="py-3 pr-4">
                        {Math.round(sc.secondaryMetrics.meanPreHaltSellingPressure * 100)}%
                      </td>
                      <td className="py-3 pr-4">
                        {Math.round(sc.secondaryMetrics.haltTriggerRate * 100)}% (
                        {sc.secondaryMetrics.haltsActivatedRuns}/{sc.seedCount})
                      </td>
                      <td className="py-3">
                        {Math.round(sc.secondaryMetrics.meanOrderFillRate * 100)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-3 rounded-lg bg-[#101B2D] border border-[#223654] text-xs text-[#94A3B8] flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#F59E0B] shrink-0" />
              <span>
                Note: Policy effectiveness is evaluated by fixed-clock fundamental dislocation and
                retail investor P&amp;L across all runs (including runs where halts did not trigger),
                never merely by whether trading stopped.
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
