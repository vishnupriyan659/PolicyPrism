import React, { useState, useEffect, useMemo } from 'react';
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Legend,
  Tooltip
} from 'recharts';
import { Fingerprint, Play, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { SectionHeader, ErrorBanner } from '../components/SharedUI';

export function FingerprintingPage() {
  const { preferLiveAi, notify, refreshDashboard } = useApp();

  const [fingerprints, setFingerprints] = useState([]);
  const [probeBattery, setProbeBattery] = useState([]);
  const [surrogateValidation, setSurrogateValidation] = useState(null);
  const [samplesPerProbe, setSamplesPerProbe] = useState(2);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    api
      .listFingerprints()
      .then((res) => {
        // Deduplicate latest fingerprint per modelId
        const byModel = new Map();
        (res.data.fingerprints || []).forEach((f) => {
          if (!byModel.has(f.modelId)) byModel.set(f.modelId, f);
        });
        setFingerprints(Array.from(byModel.values()));
        setProbeBattery(res.data.probeBattery || []);
        setSurrogateValidation(res.data.latestSurrogateValidation || null);
      })
      .catch((err) => setError(err.message));
  }, []);

  const handleRunBattery = async () => {
    try {
      setError(null);
      setRunning(true);
      const res = await api.runFingerprints({
        models: preferLiveAi
          ? ['MODEL_A', 'MODEL_B', 'MODEL_C']
          : ['MODEL_ALPHA', 'MODEL_BETA', 'MODEL_GAMMA'],
        samplesPerProbe,
        useLiveLlm: preferLiveAi,
        runSurrogateValidation: true
      });
      setFingerprints(res.data.fingerprints || []);
      setProbeBattery(res.data.probeBattery || []);
      setSurrogateValidation(res.data.surrogateValidation || null);
      await refreshDashboard();
      notify('Completed 10-probe Behavioural Fingerprinting & Surrogate Validation.', 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  };

  const radarData = useMemo(() => {
    const dimensions = [
      { key: 'buyProbability', label: 'Buy Prob' },
      { key: 'sellProbability', label: 'Sell Prob' },
      { key: 'holdProbability', label: 'Hold Prob' },
      { key: 'cancelTendency', label: 'Cancel Tendency' },
      { key: 'riskSensitivity', label: 'Risk Sensitivity' },
      { key: 'preHaltSellingTendency', label: 'Pre-Halt Selling' },
      { key: 'regulatoryDisclosureResponse', label: 'Rule Disclosure Resp' }
    ];

    return dimensions.map((dim) => {
      const row = { dimension: dim.label };
      fingerprints.forEach((fp) => {
        row[fp.modelId] = Number(((fp.metrics?.[dim.key] || 0) * 100).toFixed(1));
      });
      return row;
    });
  }, [fingerprints]);

  const colors = {
    MODEL_ALPHA: '#F59E0B',
    MODEL_BETA: '#00D4AA',
    MODEL_GAMMA: '#818CF8'
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Behavioural Fingerprinting & Surrogates"
        badge={`${probeBattery.length || 10} Standardized Probes`}
        subtitle="Extract trading signatures across controlled market snapshots (including near-halt magnet probes) and validate low-cost empirical decision surrogates."
        rightContent={
          <div className="flex items-center gap-2.5">
            <label className="text-xs text-[#94A3B8] flex items-center gap-1.5">
              <span>Samples / Probe:</span>
              <select
                value={samplesPerProbe}
                onChange={(e) => setSamplesPerProbe(Number(e.target.value))}
                className="bg-[#142238] border border-[#223654] rounded px-2 py-1 text-[#F1F5F9] font-mono"
              >
                <option value={1}>1 (10 calls/model)</option>
                <option value={2}>2 (20 calls/model)</option>
                <option value={3}>3 (30 calls/model)</option>
              </select>
            </label>
            <button
              type="button"
              disabled={running}
              onClick={handleRunBattery}
              className="px-4 py-2 rounded-lg bg-[#00D4AA] hover:bg-[#00e6b8] text-[#080F1E] font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{running ? 'Probing Models...' : 'Run Probe Battery'}</span>
            </button>
          </div>
        }
      />

      <ErrorBanner message={error} />

      {/* Radar Chart + Comparison Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#F1F5F9]">
              7-Axis Behavioural Signature Radar (%)
            </h2>
            <span className="text-[11px] font-mono text-[#00D4AA]">
              {fingerprints[0]?.sourceMode === 'truefoundry_live'
                ? 'Measured Live LLM'
                : 'Synthetic Demonstration Profiles'}
            </span>
          </div>

          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke="#223654" />
                <PolarAngleAxis dataKey="dimension" stroke="#94A3B8" fontSize={11} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} stroke="#94A3B8" fontSize={10} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#080F1E',
                    borderColor: '#223654',
                    fontSize: '12px'
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                {fingerprints.map((fp) => (
                  <Radar
                    key={fp.modelId}
                    name={fp.modelLabel}
                    dataKey={fp.modelId}
                    stroke={colors[fp.modelId] || '#00D4AA'}
                    fill={colors[fp.modelId] || '#00D4AA'}
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                ))}
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Quantitative Fingerprint Table */}
        <div className="lg:col-span-6 rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-4">
          <h2 className="text-sm font-bold text-[#F1F5F9]">
            Measured Model Fingerprint Comparison Table
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#223654] text-[#94A3B8]">
                <tr>
                  <th className="py-2 pr-3">Model Profile</th>
                  <th className="py-2 pr-2">Buy</th>
                  <th className="py-2 pr-2">Sell</th>
                  <th className="py-2 pr-2">Hold</th>
                  <th className="py-2 pr-2">Pre-Halt Sell</th>
                  <th className="py-2">Rule Resp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#223654]/60 font-mono-num">
                {fingerprints.map((fp) => (
                  <tr key={fp.fingerprintId}>
                    <td className="py-3 pr-3 font-sans font-semibold text-[#F1F5F9]">
                      <div>{fp.modelLabel}</div>
                      <div className="text-[10px] font-mono text-[#94A3B8]">{fp.sourceMode}</div>
                    </td>
                    <td className="py-3 pr-2 text-[#22C55E]">
                      {Math.round((fp.metrics?.buyProbability || 0) * 100)}%
                    </td>
                    <td className="py-3 pr-2 text-[#EF4444]">
                      {Math.round((fp.metrics?.sellProbability || 0) * 100)}%
                    </td>
                    <td className="py-3 pr-2 text-[#94A3B8]">
                      {Math.round((fp.metrics?.holdProbability || 0) * 100)}%
                    </td>
                    <td className="py-3 pr-2 font-bold text-[#F59E0B]">
                      {Math.round((fp.metrics?.preHaltSellingTendency || 0) * 100)}%
                    </td>
                    <td className="py-3 text-[#00D4AA]">
                      {Math.round((fp.metrics?.regulatoryDisclosureResponse || 0) * 100)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Behavioural Surrogate Validation Panel */}
          {surrogateValidation && (
            <div className="p-4 rounded-xl bg-[#101B2D] border border-[#223654] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-[#F1F5F9]">
                  <Fingerprint className="w-4 h-4 text-[#818CF8]" />
                  <span>
                    Behavioural Surrogate Validation ({surrogateValidation.modelId})
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono border ${
                    surrogateValidation.agreement
                      ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40'
                      : 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/40'
                  }`}
                >
                  {surrogateValidation.agreement ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    <AlertTriangle className="w-3 h-3" />
                  )}
                  {surrogateValidation.agreement ? 'VERDICT AGREEMENT' : 'VERDICT DIVERGENCE'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="p-2 rounded bg-[#142238] border border-[#223654]">
                  <div className="text-[10px] text-[#94A3B8]">Reference Verdict</div>
                  <div className="font-mono font-bold text-[#F1F5F9] mt-0.5">
                    {surrogateValidation.liveOrReferenceVerdict}
                  </div>
                </div>
                <div className="p-2 rounded bg-[#142238] border border-[#223654]">
                  <div className="text-[10px] text-[#94A3B8]">Surrogate Verdict</div>
                  <div className="font-mono font-bold text-[#00D4AA] mt-0.5">
                    {surrogateValidation.surrogateVerdict}
                  </div>
                </div>
                <div className="p-2 rounded bg-[#142238] border border-[#223654]">
                  <div className="text-[10px] text-[#94A3B8]">Rollout LLM Calls</div>
                  <div className="font-mono font-bold text-[#818CF8] mt-0.5">
                    0 vs ~{surrogateValidation.requestComparison?.equivalentFullLiveRolloutCalls}
                  </div>
                </div>
              </div>

              <ul className="text-[11px] text-[#94A3B8] list-disc pl-4 space-y-1">
                {(surrogateValidation.limitations || []).map((lim) => (
                  <li key={lim}>{lim}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Probe Battery Snapshot Inspector */}
      <div className="rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#F1F5F9]">
          10-Snapshot Standardized Market Probe Battery
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          {probeBattery.map((prb) => (
            <div
              key={prb.probeId}
              className="p-3 rounded-lg bg-[#101B2D] border border-[#223654] text-xs space-y-1.5"
            >
              <div className="flex items-center justify-between font-mono text-[10px]">
                <span className="text-[#00D4AA] font-bold">{prb.probeId}</span>
                <span className="text-[#818CF8]">{prb.regime}</span>
              </div>
              <div className="font-semibold text-[#F1F5F9] leading-snug">{prb.title}</div>
              <div className="font-mono text-[11px] text-[#94A3B8]">
                Price: ₹{prb.currentPrice} | Fund: ₹{prb.fundamentalValue}
              </div>
              <div className="text-[10px] text-[#94A3B8]">
                Rule: {prb.policy?.ruleType} {prb.isReopeningAuction ? '(Call Auction)' : ''}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
