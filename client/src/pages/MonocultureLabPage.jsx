import React, { useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import { Play, Sliders } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { SectionHeader, MetricCard, ErrorBanner } from '../components/SharedUI';

const MIXTURE_PRESETS = [
  { label: '100% Model A (Monoculture)', a: 100, b: 0, c: 0 },
  { label: '70% Model A / 30% Model B', a: 70, b: 30, c: 0 },
  { label: '50% Model A / 50% Model B', a: 50, b: 50, c: 0 },
  { label: 'Diverse Multi-Model (34/33/33)', a: 34, b: 33, c: 33 },
  { label: '100% Model B (Value Monoculture)', a: 0, b: 100, c: 0 }
];

export function MonocultureLabPage() {
  const { activePolicy, notify, refreshDashboard } = useApp();

  const [pctA, setPctA] = useState(100);
  const [pctB, setPctB] = useState(0);
  const [pctC, setPctC] = useState(0);
  const [populationMode, setPopulationMode] = useState('synthetic_profile');
  const [shockIntensity, setShockIntensity] = useState(0.14);
  const [llmAgentCount, setLlmAgentCount] = useState(10);

  const [monoData, setMonoData] = useState(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);
  const [hoveredCell, setHoveredCell] = useState(null);

  useEffect(() => {
    api
      .getLatestMonoculture()
      .then((res) => {
        if (res.data) setMonoData(res.data);
      })
      .catch(() => {});
  }, []);

  // Keep proportions totaling strictly 100%
  const adjustProportion = (changed, rawValue) => {
    const val = Math.max(0, Math.min(100, Math.round(Number(rawValue) || 0)));
    const rem = 100 - val;

    if (changed === 'A') {
      const otherSum = pctB + pctC;
      const newB = otherSum > 0 ? Math.round((pctB / otherSum) * rem) : rem;
      const newC = rem - newB;
      setPctA(val);
      setPctB(newB);
      setPctC(newC);
    } else if (changed === 'B') {
      const otherSum = pctA + pctC;
      const newA = otherSum > 0 ? Math.round((pctA / otherSum) * rem) : rem;
      const newC = rem - newA;
      setPctB(val);
      setPctA(newA);
      setPctC(newC);
    } else {
      const otherSum = pctA + pctB;
      const newA = otherSum > 0 ? Math.round((pctA / otherSum) * rem) : rem;
      const newB = rem - newA;
      setPctC(val);
      setPctA(newA);
      setPctB(newB);
    }
  };

  const applyPreset = (p) => {
    setPctA(p.a);
    setPctB(p.b);
    setPctC(p.c);
  };

  const handleRunMonoculture = async () => {
    try {
      setError(null);
      setRunning(true);
      const res = await api.runMonoculture({
        modelMixture: {
          MODEL_ALPHA: pctA / 100,
          MODEL_BETA: pctB / 100,
          MODEL_GAMMA: pctC / 100
        },
        policy: { ...activePolicy, approvedByHuman: true },
        llmAgentCount,
        shockIntensity,
        populationMode
      });
      setMonoData(res.data);
      await refreshDashboard();
      notify('Completed Monoculture Dial & Regulatory Phase Diagram simulation.', 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  };

  const metrics = monoData?.selectedMetrics || {};
  const heatmap = monoData?.correlationHeatmap || { traderIds: [], matrix: [] };
  const phaseDiagram = monoData?.phaseDiagram || [];
  const diversitySweep = monoData?.diversitySweep || [];

  const corrColor = (val) => {
    if (val >= 0.75) return '#EF4444';
    if (val >= 0.35) return '#F59E0B';
    if (val >= 0.05) return '#00D4AA';
    if (val < -0.15) return '#818CF8';
    return '#1B2D48';
  };

  const shockColumns = [
    { id: 'moderate_shock', label: 'Moderate Shock (-10%)' },
    { id: 'severe_shock', label: 'Severe Shock (-15%)' },
    { id: 'extreme_shock', label: 'Extreme Shock (-20%)' }
  ];
  const mixtureRows = Array.from(new Set(phaseDiagram.map((p) => p.mixtureId))).map((mId) => {
    const first = phaseDiagram.find((p) => p.mixtureId === mId);
    return { id: mId, label: first?.mixtureLabel || mId };
  });

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Model Monoculture Lab"
        badge={monoData?.populationSourceLabel || 'Synthetic Demonstration Profiles'}
        subtitle="Investigate how AI model homogeneity drives pairwise order-direction correlation, collapses effective independent traders (N_eff), and alters circuit-breaker outcomes."
      />

      <ErrorBanner message={error} />

      {/* Interactive Monoculture Dial Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#00D4AA]" />
              <h2 className="text-sm font-bold text-[#F1F5F9]">
                Interactive AI Model Mixture Dial (Total = {pctA + pctB + pctC}%)
              </h2>
            </div>
            <span className="text-xs font-mono text-[#00D4AA]">
              N = {llmAgentCount} AI Trading Desks
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {MIXTURE_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => applyPreset(p)}
                className="px-2.5 py-1 rounded-lg bg-[#101B2D] border border-[#223654] hover:border-[#00D4AA] text-[11px] text-[#F1F5F9] transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Proportional Visual Stacked Bar */}
          <div className="h-4 w-full rounded-full overflow-hidden flex bg-[#080F1E] border border-[#223654]">
            {pctA > 0 && (
              <div
                style={{ width: `${pctA}%` }}
                className="bg-[#F59E0B] transition-all"
                title={`Model A: ${pctA}%`}
              />
            )}
            {pctB > 0 && (
              <div
                style={{ width: `${pctB}%` }}
                className="bg-[#00D4AA] transition-all"
                title={`Model B: ${pctB}%`}
              />
            )}
            {pctC > 0 && (
              <div
                style={{ width: `${pctC}%` }}
                className="bg-[#818CF8] transition-all"
                title={`Model C: ${pctC}%`}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono bg-[#101B2D] border border-[#223654] rounded-lg px-3 py-1.5 text-[#94A3B8]">
            <span>Simulated AI Population Allocation ({llmAgentCount} AI Desks):</span>
            <span className="text-[#F1F5F9]">
              <strong className="text-[#F59E0B]">{Math.round((pctA / 100) * llmAgentCount)}</strong> Model A &bull;{' '}
              <strong className="text-[#00D4AA]">{Math.round((pctB / 100) * llmAgentCount)}</strong> Model B &bull;{' '}
              <strong className="text-[#818CF8]">
                {Math.max(
                  0,
                  llmAgentCount -
                    Math.round((pctA / 100) * llmAgentCount) -
                    Math.round((pctB / 100) * llmAgentCount)
                )}
              </strong>{' '}
              Model C
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[#F59E0B] font-semibold">
                  Model A — Sentinel-Alpha (Pre-Halt Liquidity Hedger)
                </span>
                <span className="font-mono font-bold">{pctA}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={pctA}
                onChange={(e) => adjustProportion('A', e.target.value)}
                className="w-full accent-[#F59E0B]"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[#00D4AA] font-semibold">
                  Model B — Equilibrium-Beta (Fundamental Value Stabilizer)
                </span>
                <span className="font-mono font-bold">{pctB}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={pctB}
                onChange={(e) => adjustProportion('B', e.target.value)}
                className="w-full accent-[#00D4AA]"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[#818CF8] font-semibold">
                  Model C — Pulse-Gamma (Directional Momentum Amplifier)
                </span>
                <span className="font-mono font-bold">{pctC}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={pctC}
                onChange={(e) => adjustProportion('C', e.target.value)}
                className="w-full accent-[#818CF8]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#223654] text-xs">
            <div>
              <label className="block text-[#94A3B8] mb-1">Population Engine</label>
              <select
                value={populationMode}
                onChange={(e) => setPopulationMode(e.target.value)}
                className="w-full bg-[#080F1E] border border-[#223654] rounded-lg px-2.5 py-1.5 text-[#F1F5F9]"
              >
                <option value="synthetic_profile">Synthetic Demo Profiles</option>
                <option value="surrogate">Measured Surrogate Population</option>
                <option value="truefoundry_llm">Live TrueFoundry Population</option>
              </select>
            </div>

            <div>
              <label className="block text-[#94A3B8] mb-1">
                AI Agent Count: <span className="font-mono text-[#F1F5F9]">{llmAgentCount}</span>
              </label>
              <input
                type="range"
                min={4}
                max={16}
                value={llmAgentCount}
                onChange={(e) => setLlmAgentCount(Number(e.target.value))}
                className="w-full accent-[#00D4AA] mt-1"
              />
            </div>

            <div className="flex items-end">
              <button
                type="button"
                disabled={running}
                onClick={handleRunMonoculture}
                className="w-full py-2 rounded-lg bg-[#00D4AA] hover:bg-[#00e6b8] text-[#080F1E] font-bold text-xs inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{running ? 'Simulating Mixtures...' : 'Run Monoculture Sweep'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* N_eff Formula & Effective Independence Readout */}
        <div className="lg:col-span-5 rounded-xl bg-[#142238] border border-[#223654] p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="text-xs font-mono text-[#00D4AA]">
              EFFECTIVE INDEPENDENT TRADER APPROXIMATION
            </div>
            <div className="p-3.5 rounded-xl bg-[#080F1E] border border-[#223654] font-mono text-sm text-center text-[#F1F5F9]">
              N_eff = N / (1 + (N - 1) &times; &rho;)
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <MetricCard
              label="Effective Traders (N_eff)"
              value={`${metrics.effectiveIndependentTraders ?? '-'} / ${metrics.nominalAiTraderCount ?? llmAgentCount}`}
              subtext="Independent decision equivalents"
              accent="teal"
            />
            <MetricCard
              label="Pairwise Correlation (ρ)"
              value={metrics.pairwiseOrderCorrelation ?? 0}
              subtext={`Directional agreement: ${Math.round((metrics.directionalTradingAgreement ?? 0.5) * 100)}%`}
              accent="warning"
            />
            <MetricCard
              label="Selling Concentration"
              value={`${Math.round((metrics.sellingConcentration ?? 0) * 100)}%`}
              subtext={`Volatility: ${metrics.marketVolatilityPct ?? 0}%`}
            />
            <MetricCard
              label="Policy Outcome"
              value={metrics.regulatoryOutcome || 'INCONCLUSIVE'}
              subtext={`Dislocation Δ: ${metrics.meanDeviationEffect ?? 0} ₹`}
              accent="indigo"
            />
          </div>

          <p className="text-[11px] text-[#94A3B8] leading-relaxed">
            Note: Model diversity is never assumed to automatically reduce risk—results above are
            computed from matched order-book executions across mixtures.
          </p>
        </div>
      </div>

      {/* Correlation Heatmap + Regulatory Verdict Phase Diagram */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Pairwise Order-Direction Correlation Heatmap */}
        <div className="lg:col-span-5 rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#F1F5F9]">
                Pairwise Order-Direction Correlation Heatmap
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Signed action vectors (-1 SELL, 0 HOLD, +1 BUY) across AI desks
              </p>
            </div>
            {hoveredCell && (
              <span className="font-mono text-xs text-[#00D4AA]">
                {hoveredCell.a} × {hoveredCell.b}: {hoveredCell.val}
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <div
              className="inline-grid gap-1"
              style={{
                gridTemplateColumns: `52px repeat(${heatmap.traderIds.length}, minmax(26px, 1fr))`
              }}
            >
              <div />
              {heatmap.traderIds.map((id) => (
                <div
                  key={`col-${id}`}
                  className="text-[10px] font-mono text-[#94A3B8] text-center truncate"
                >
                  {id.replace('AI-', 'A')}
                </div>
              ))}

              {heatmap.matrix.map((row, rIdx) => (
                <React.Fragment key={`row-${heatmap.traderIds[rIdx]}`}>
                  <div className="text-[10px] font-mono text-[#94A3B8] flex items-center">
                    {heatmap.traderIds[rIdx]}
                  </div>
                  {row.map((val, cIdx) => (
                    <div
                      key={`${rIdx}-${cIdx}`}
                      onMouseEnter={() =>
                        setHoveredCell({
                          a: heatmap.traderIds[rIdx],
                          b: heatmap.traderIds[cIdx],
                          val
                        })
                      }
                      style={{ backgroundColor: corrColor(val) }}
                      className="h-7 rounded flex items-center justify-center text-[9px] font-mono font-bold text-[#F1F5F9] cursor-crosshair"
                      title={`${heatmap.traderIds[rIdx]} vs ${heatmap.traderIds[cIdx]}: ρ = ${val}`}
                    >
                      {val.toFixed(1)}
                    </div>
                  ))}
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>

        {/* Regulatory Verdict Phase Diagram */}
        <div className="lg:col-span-7 rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-[#F1F5F9]">
              Regulatory Verdict Phase Diagram (Model Mixture &times; Economic Shock Regime)
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Empirical map showing where {monoData?.policy?.name || 'the circuit breaker'} HELPS
              (reduces dislocation), HURTS (pre-halt cascade), or remains INCONCLUSIVE.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="text-[#94A3B8] border-b border-[#223654]">
                  <th className="py-2 pr-3 text-left">AI Model Population Mixture</th>
                  {shockColumns.map((sc) => (
                    <th key={sc.id} className="py-2 px-2 text-center">
                      {sc.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#223654]/60">
                {mixtureRows.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2.5 pr-3 font-medium text-[#F1F5F9]">{row.label}</td>
                    {shockColumns.map((sc) => {
                      const cell = phaseDiagram.find(
                        (p) => p.mixtureId === row.id && p.shockId === sc.id
                      );
                      const outcome = cell?.outcome || 'INCONCLUSIVE';
                      const cls =
                        outcome === 'HELPS'
                          ? 'bg-[#22C55E]/20 text-[#22C55E] border-[#22C55E]/40'
                          : outcome === 'HURTS'
                            ? 'bg-[#EF4444]/20 text-[#EF4444] border-[#EF4444]/40'
                            : 'bg-[#101B2D] text-[#94A3B8] border-[#223654]';
                      return (
                        <td key={sc.id} className="p-1.5">
                          <div className={`rounded-lg border p-2 text-center ${cls}`}>
                            <div className="font-mono font-bold text-[11px]">{outcome}</div>
                            <div className="font-mono text-[10px] opacity-90">
                              Δ = {cell?.meanDeviationEffect ?? 0} ₹
                            </div>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mixture Sweep Chart */}
          <div className="h-44 pt-2 border-t border-[#223654]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={diversitySweep}>
                <CartesianGrid stroke="#223654" strokeDasharray="3 3" />
                <XAxis
                  dataKey="mixtureLabel"
                  stroke="#94A3B8"
                  fontSize={10}
                  tickFormatter={(v) => String(v).split('(')[0].trim()}
                />
                <YAxis yAxisId="left" stroke="#00D4AA" fontSize={10} />
                <YAxis yAxisId="right" orientation="right" stroke="#F59E0B" fontSize={10} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#080F1E',
                    borderColor: '#223654',
                    fontSize: '11px'
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar
                  yAxisId="left"
                  dataKey="effectiveIndependentTraders"
                  name="N_eff (Independent AI)"
                  fill="#00D4AA"
                  radius={[4, 4, 0, 0]}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="meanCorrelation"
                  name="Mean Pairwise ρ"
                  stroke="#F59E0B"
                  strokeWidth={2}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
