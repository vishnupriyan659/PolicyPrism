import React, { useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell
} from 'recharts';
import { Scale, Play, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import {
  SectionHeader,
  VerdictBadge,
  MetricCard,
  ErrorBanner
} from '../components/SharedUI';

export function VerdictAuditPage() {
  const { activePolicy, preferLiveAi, notify, refreshDashboard } = useApp();

  const [auditData, setAuditData] = useState(null);
  const [isFreshRun, setIsFreshRun] = useState(false);
  const [crossModelResult, setCrossModelResult] = useState(null);
  const [runningCrossModel, setRunningCrossModel] = useState(false);
  const [seedCount, setSeedCount] = useState(5);
  const [practicalTolerance, setPracticalTolerance] = useState(0.65);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    api
      .getLatestAudit()
      .then((res) => {
        if (res.data) setAuditData(res.data);
      })
      .catch(() => {});
  }, []);

  const handleRunAudit = async () => {
    try {
      setError(null);
      setRunning(true);
      const res = await api.runAudit({
        policy: { ...activePolicy, approvedByHuman: true },
        includeSecondaryPolicies: true,
        seedCount,
        practicalTolerance,
        minRequiredSeeds: 5,
        useLiveLlm: preferLiveAi
      });
      setAuditData(res.data.audit);
      setIsFreshRun(true);
      await refreshDashboard();
      notify(`Verdict Audit completed: ${res.data.audit.classification}`, 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  };

  const handleRunCrossModel = async () => {
    try {
      setError(null);
      setRunningCrossModel(true);
      const res = await api.runCrossModel({
        seeds: [101, 118],
        durationTicks: 40,
        shockIntensity: 0.14,
        preferLive: preferLiveAi,
        customPolicy: { ...activePolicy, approvedByHuman: true }
      });
      setCrossModelResult(res.data);
      await refreshDashboard();
      notify(
        `Cross-Model Experiment (${res.data.experiment.experimentId}) completed — Verdict: ${res.data.verdict.classification}`,
        'success'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setRunningCrossModel(false);
    }
  };

  const primaryConfigs = auditData?.primaryConfigResults || [];
  const matrix = auditData?.verdictMatrix || [];
  const fragility = auditData?.fragilityMetrics || {};
  const disagreement = auditData?.modelDisagreement || {};
  const structural = auditData?.structuralSensitivity || {};

  const uniquePolicies = Array.from(new Set(matrix.map((m) => m.policyId))).map((pid) => {
    const found = matrix.find((m) => m.policyId === pid);
    return { id: pid, name: found?.policyName || pid };
  });

  const uniqueConfigs = Array.from(new Set(matrix.map((m) => m.configId))).map((cid) => {
    const found = matrix.find((m) => m.configId === cid);
    return { id: cid, label: found?.configLabel || cid };
  });

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Regulatory Verdict Audit"
        badge="Central Innovation"
        subtitle="Audit whether regulatory conclusions remain consistent across scripted traders, heterogeneous AI models, prompt perturbations, and panic-ratio structural shifts using paired bootstrap resampling."
        rightContent={
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="text-xs text-[#94A3B8] flex items-center gap-1.5">
              <span>Paired Seeds:</span>
              <select
                value={seedCount}
                onChange={(e) => setSeedCount(Number(e.target.value))}
                className="bg-[#142238] border border-[#223654] rounded px-2 py-1 text-[#F1F5F9] font-mono"
              >
                <option value={2}>n = 2 (Quick / Underpowered)</option>
                <option value={5}>n = 5 (Powered Audit)</option>
                <option value={8}>n = 8 (High Precision)</option>
              </select>
            </label>

            <label className="text-xs text-[#94A3B8] flex items-center gap-1.5">
              <span>Tolerance:</span>
              <select
                value={practicalTolerance}
                onChange={(e) => setPracticalTolerance(Number(e.target.value))}
                className="bg-[#142238] border border-[#223654] rounded px-2 py-1 text-[#F1F5F9] font-mono"
              >
                <option value={0.45}>±0.45 ₹ (Strict)</option>
                <option value={0.65}>±0.65 ₹ (Standard)</option>
                <option value={1.1}>±1.10 ₹ (Wide)</option>
              </select>
            </label>

            <button
              type="button"
              disabled={runningCrossModel}
              onClick={handleRunCrossModel}
              className="px-3.5 py-2 rounded-lg bg-[#818CF8] hover:bg-[#939DFB] text-[#080F1E] font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{runningCrossModel ? 'Comparing Models...' : 'Run Cross-Model (25+5 AI)'}</span>
            </button>

            <button
              type="button"
              disabled={running}
              onClick={handleRunAudit}
              className="px-4 py-2 rounded-lg bg-[#00D4AA] hover:bg-[#00e6b8] text-[#080F1E] font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{running ? 'Running Bootstrap Audit...' : 'Run Verdict Audit'}</span>
            </button>
          </div>
        }
      />

      <ErrorBanner message={error} />

      {crossModelResult && (
        <div className="rounded-xl bg-[#101B2D] border border-[#818CF8]/45 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-mono text-[#818CF8]">
                CROSS-MODEL EXPERIMENT // {crossModelResult.experiment?.experimentId} (25 Scripted + 5 Strategic AI Traders, ₹100 Open, Matched Seeds [{crossModelResult.seeds.join(', ')}])
              </div>
              <div className="text-sm font-bold text-[#F1F5F9] mt-0.5">
                {crossModelResult.isLiveTrueFoundry
                  ? 'Executed via Live TrueFoundry Multi-Model Inference'
                  : 'Executed via Labeled Synthetic Model Substitutes (Configure TrueFoundry in .env for Live LLM)'}
              </div>
            </div>
            <VerdictBadge verdict={crossModelResult.verdict?.classification} size="md" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs font-mono">
            {(crossModelResult.modelDisagreement?.testedModels || []).map((m) => (
              <div key={m.configId} className="p-3 rounded-lg bg-[#142238] border border-[#223654]">
                <div className="text-[#00D4AA] font-bold">{m.label}</div>
                <div className="text-[#F1F5F9] mt-1">
                  Scenario B (Price Halt) Δ: {m.scenarioBEffect} ₹
                </div>
                <div className="text-[#94A3B8]">
                  Scenario C (Herding Halt) Δ: {m.scenarioCEffect} ₹ | Retail P&amp;L Δ: ₹{m.retailPnlEffectB}
                </div>
              </div>
            ))}
            <div className="p-3 rounded-lg bg-[#142238] border border-[#223654]">
              <div className="text-[#F59E0B] font-bold">Cross-Model Disagreement</div>
              <div className="text-[#F1F5F9] mt-1">
                Effect Spread: {crossModelResult.modelDisagreement?.crossModelEffectRange} ₹
              </div>
              <div className="text-[#94A3B8]">
                Sign Reversal: {crossModelResult.modelDisagreement?.signFlipDetected ? 'YES' : 'NO'} | Report: {crossModelResult.report?.reportId}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Prominent Verdict Classification Banner */}
      {auditData && (
        <div className="rounded-2xl bg-[#142238] border border-[#223654] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-3xl">
            <div className="flex items-center gap-2.5 flex-wrap">
              <Scale className="w-4 h-4 text-[#00D4AA]" />
              <span className="text-xs font-mono text-[#00D4AA]">
                AUDIT ID: {auditData.experimentId} &bull; PRIMARY POLICY:{' '}
                {auditData.primaryPolicy?.name}
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#101B2D] border border-[#223654] text-[#818CF8]">
                {isFreshRun ? 'FRESHLY EXECUTED AUDIT' : 'SAVED VERIFIED ENGINE AUDIT'}
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#101B2D] border border-[#223654] text-[#94A3B8]">
                {auditData.mode === 'live_agentic' ? 'LIVE TRUEFOUNDRY AI' : 'SYNTHETIC DEMO PROFILES'}
              </span>
            </div>
            <p className="text-sm text-[#F1F5F9] leading-relaxed">
              {auditData.classificationRationale}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 shrink-0">
            <VerdictBadge verdict={auditData.classification} size="lg" />
            <Link
              to="/reports"
              className="px-3.5 py-2 rounded-lg bg-[#101B2D] border border-[#223654] hover:border-[#00D4AA] text-xs font-semibold text-[#00D4AA] inline-flex items-center gap-1.5"
            >
              <span>Robustness Card</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}

      {/* Quantitative Fragility & Disagreement Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <MetricCard
          label="Paired Sample Size"
          value={`n = ${auditData?.seedCount ?? 5}`}
          subtext={`Power req: n >= ${auditData?.minRequiredSeeds ?? 5}`}
          accent="teal"
        />
        <MetricCard
          label="Cross-Model Spread"
          value={`${disagreement.crossModelEffectRange ?? 0} ₹`}
          subtext={
            disagreement.signFlipDetected
              ? 'Sign reversal detected across models'
              : 'Consistent directional sign'
          }
          accent="warning"
        />
        <MetricCard
          label="Between-Model Variance"
          value={`${Math.round((fragility.betweenModelShare ?? 0) * 100)}%`}
          subtext={`Between: ${fragility.betweenModelVariance ?? 0} | Seed: ${fragility.withinModelVariance ?? 0}`}
          tooltip="Share of total policy-effect variance attributable to AI model choice rather than random market seed noise."
          accent="indigo"
        />
        <MetricCard
          label="Fragility Ratio"
          value={
            fragility.fragilityRatio !== undefined && fragility.fragilityRatio !== null
              ? fragility.fragilityRatio
              : 'Undefined'
          }
          subtext={
            fragility.denominatorStable === false
              ? 'Unstable denominator (|mean| < 0.15)'
              : `Relative Fragility: ${fragility.relativeFragility ?? 'Undefined'}`
          }
          tooltip="Cross-model std dev divided by grand mean absolute policy effect. Returned as Undefined when denominator is near zero."
        />
        <MetricCard
          label="Structural Panic Shift"
          value={`${structural.perturbationDelta ?? 0} ₹`}
          subtext={`Prompt shift: ${structural.promptFramingDelta ?? 0} ₹`}
          tooltip="Change in policy effectiveness when panic-sensitive trader share rises from 20% to 42%."
        />
      </div>

      {/* Visual Verdict Matrix + Cross-Configuration Effect Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-[#F1F5F9]">
              Visual Verdict Matrix (Policies &times; Agent &amp; Structural Configurations)
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Negative Δ (green) = policy reduced post-shock price dislocation from fundamental
              value; Positive Δ (amber/red) = policy worsened dislocation.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#223654] text-[#94A3B8]">
                  <th className="py-2 pr-3 text-left">Population / Perturbation</th>
                  {uniquePolicies.map((pol) => (
                    <th key={pol.id} className="py-2 px-2 text-center">
                      {pol.name.split('—')[1] || pol.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#223654]/60">
                {uniqueConfigs.map((cfg) => (
                  <tr key={cfg.id}>
                    <td className="py-2.5 pr-3 font-medium text-[#F1F5F9]">{cfg.label}</td>
                    {uniquePolicies.map((pol) => {
                      const cell = matrix.find(
                        (m) => m.configId === cfg.id && m.policyId === pol.id
                      );
                      if (!cell) return <td key={pol.id} />;
                      const eff = cell.meanDeviationEffect;
                      const cls =
                        eff <= -practicalTolerance * 0.5
                          ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40'
                          : eff >= practicalTolerance * 0.5
                            ? 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/40'
                            : 'bg-[#101B2D] text-[#94A3B8] border-[#223654]';
                      return (
                        <td key={pol.id} className="p-1.5">
                          <div className={`rounded-lg border p-2 text-center font-mono-num ${cls}`}>
                            <div className="font-bold text-xs">
                              {eff >= 0 ? '+' : ''}
                              {eff} ₹
                            </div>
                            <div className="text-[10px] opacity-85">
                              95% CI [{cell.ciLow ?? '-'}, {cell.ciHigh ?? '-'}]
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
        </div>

        {/* Paired Policy Effect Bar Chart */}
        <div className="lg:col-span-5 rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-[#F1F5F9]">
              Primary Policy Effect Across Model &amp; Structural Conditions
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Paired mean change in fixed-clock price dislocation (₹) vs. Baseline
            </p>
          </div>

          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={primaryConfigs} layout="vertical">
                <CartesianGrid stroke="#223654" strokeDasharray="3 3" />
                <XAxis type="number" stroke="#94A3B8" fontSize={11} />
                <YAxis
                  type="category"
                  dataKey="configLabel"
                  width={150}
                  stroke="#94A3B8"
                  fontSize={10}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#080F1E',
                    borderColor: '#223654',
                    fontSize: '11px'
                  }}
                />
                <ReferenceLine x={0} stroke="#F1F5F9" />
                <Bar dataKey="meanDeviationEffect" name="Paired Dislocation Δ (₹)">
                  {primaryConfigs.map((entry) => (
                    <Cell
                      key={entry.configId}
                      fill={
                        entry.meanDeviationEffect <= -0.3
                          ? '#22C55E'
                          : entry.meanDeviationEffect >= 0.3
                            ? '#EF4444'
                            : '#818CF8'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Multi-Policy Classification Summary */}
          <div className="space-y-2 pt-2 border-t border-[#223654]">
            {(auditData?.policyVerdicts || []).map((pv) => (
              <div
                key={pv.policyId}
                className="flex items-center justify-between text-xs p-2 rounded-lg bg-[#101B2D] border border-[#223654]"
              >
                <span className="font-medium text-[#F1F5F9] truncate pr-2">{pv.policyName}</span>
                <VerdictBadge verdict={pv.classification} size="sm" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
