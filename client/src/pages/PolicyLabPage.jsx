import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  ShieldCheck,
  Play,
  GitCompare,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { SectionHeader, ErrorBanner } from '../components/SharedUI';

const POLICY_TEMPLATES = [
  {
    key: 'baseline',
    label: 'A. Baseline (No New Regulation)',
    prompt:
      'Operate continuous limit-order trading with no new circuit breaker or trading halt intervention.'
  },
  {
    key: 'price_triggered_halt',
    label: 'B. Price-Triggered Circuit Breaker (-10%)',
    prompt:
      'Suspend trading for five intervals when the stock price falls by 10% from its opening value, cancel outstanding orders, and reopen via single-price call auction.'
  },
  {
    key: 'herding_triggered_halt',
    label: 'C. Herding-Triggered Cooling Halt (72% Sell Flow)',
    prompt:
      'Trigger a 4-interval market cooling halt when correlated selling pressure exceeds 72% of active order flow during a 5% price decline, and reopen with a call auction.'
  },
  {
    key: 'model_diversity_requirement',
    label: 'D. AI Model-Diversity Mandate (Max 40% Single Model)',
    prompt:
      'Enforce a model diversity cap limiting any single AI model to 40% of automated traders, backed by a 12% emergency circuit breaker for 4 intervals.'
  }
];

export function PolicyLabPage() {
  const {
    activePolicy,
    setActivePolicy,
    activeMarketConfig,
    setActiveMarketConfig,
    preferLiveAi,
    notify,
    refreshDashboard
  } = useApp();

  const [nlInput, setNlInput] = useState(
    activePolicy.naturalLanguageInput || POLICY_TEMPLATES[1].prompt
  );
  const [compiledPolicy, setCompiledPolicy] = useState(activePolicy);
  const [compileNotice, setCompileNotice] = useState(
    'Preset policy loaded and validated with Zod.'
  );
  const [compiling, setCompiling] = useState(false);
  const [approving, setApproving] = useState(false);
  const [runningAction, setRunningAction] = useState(false);
  const [error, setError] = useState(null);

  const navigate = useNavigate();

  const handleCompile = async () => {
    try {
      setError(null);
      setCompiling(true);
      const res = await api.compilePolicy(nlInput, preferLiveAi);
      setCompiledPolicy(res.data.policy);
      setCompileNotice(res.data.notice);
      notify('Compiled natural-language regulation into Zod-validated JSON.', 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setCompiling(false);
    }
  };

  const handleApprovePolicy = async () => {
    try {
      setError(null);
      setApproving(true);
      const res = await api.validatePolicy(compiledPolicy, true);
      setCompiledPolicy(res.data.policy);
      setActivePolicy(res.data.policy);
      notify(`Policy ${res.data.policy.policyId} approved for sandbox execution.`, 'success');
    } catch (err) {
      setError(err.message);
    } finally {
      setApproving(false);
    }
  };

  const updatePolicyField = (field, value) => {
    setCompiledPolicy((prev) => ({
      ...prev,
      [field]: value,
      approvedByHuman: false // require explicit re-approval after manual parameter edits
    }));
  };

  const updateMarketField = (field, value) => {
    setActiveMarketConfig((prev) => ({
      ...prev,
      [field]: value
    }));
  };

  const handleExecuteInSimulator = async () => {
    if (compiledPolicy.humanApprovalRequired && !compiledPolicy.approvedByHuman) {
      setError('Human regulatory approval is required before executing this policy.');
      return;
    }
    setActivePolicy(compiledPolicy);
    navigate('/simulator?autorun=1');
  };

  const handleRunComparison = async () => {
    if (compiledPolicy.humanApprovalRequired && !compiledPolicy.approvedByHuman) {
      setError('Please approve the compiled policy before launching a multi-scenario comparison.');
      return;
    }
    try {
      setError(null);
      setRunningAction(true);
      setActivePolicy(compiledPolicy);
      await api.compareScenarios({
        config: activeMarketConfig,
        customPolicy: compiledPolicy,
        includeDiversityScenario: true,
        useLiveLlm: preferLiveAi
      });
      await refreshDashboard();
      notify('Completed 3-scenario matched-seed regulatory comparison.', 'success');
      navigate('/simulator?tab=comparison');
    } catch (err) {
      setError(err.message);
    } finally {
      setRunningAction(false);
    }
  };

  const isApproved = !compiledPolicy.humanApprovalRequired || compiledPolicy.approvedByHuman;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Policy Lab & Regulatory Compiler"
        badge="Zod Schema Validated"
        subtitle="Draft financial market safeguards in natural language, compile via TrueFoundry AI Gateway (or labeled deterministic fallback), enforce human approval, and configure virtual market parameters."
      />

      <ErrorBanner message={error} />

      {/* Natural Language Compiler Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#F1F5F9]">
              1. Natural-Language Regulation Specification
            </h2>
            <span className="text-[11px] font-mono text-[#00D4AA]">4 Rule Archetypes Supported</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {POLICY_TEMPLATES.map((tpl) => (
              <button
                key={tpl.key}
                type="button"
                onClick={() => setNlInput(tpl.prompt)}
                className="text-left p-2.5 rounded-lg bg-[#101B2D] border border-[#223654] hover:border-[#00D4AA] text-xs font-medium text-[#F1F5F9] transition-colors"
              >
                {tpl.label}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">
              Regulatory Rule Statement
            </label>
            <textarea
              rows={4}
              value={nlInput}
              onChange={(e) => setNlInput(e.target.value)}
              placeholder="e.g., Suspend trading for five intervals when the stock price falls by 10% from its opening value."
              className="w-full rounded-xl bg-[#080F1E] border border-[#223654] focus:border-[#00D4AA] focus:outline-none p-3.5 text-sm text-[#F1F5F9] leading-relaxed"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={compiling}
              onClick={handleCompile}
              className="px-4 py-2.5 rounded-lg bg-[#00D4AA] hover:bg-[#00e6b8] text-[#080F1E] font-bold text-xs inline-flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              <span>{compiling ? 'Compiling Policy...' : 'Compile Regulation to JSON'}</span>
            </button>

            <span className="text-[11px] text-[#94A3B8] font-mono">
              Source:{' '}
              <strong className="text-[#818CF8]">
                {compiledPolicy.compilationSource === 'truefoundry_llm'
                  ? 'TrueFoundry LLM'
                  : compiledPolicy.compilationSource === 'deterministic_fallback'
                    ? 'Deterministic Fallback Parser'
                    : 'Validated Preset'}
              </strong>
            </span>
          </div>

          {compileNotice && (
            <div className="p-3 rounded-lg bg-[#101B2D] border border-[#223654] text-xs text-[#94A3B8]">
              {compileNotice}
            </div>
          )}
        </div>

        {/* Compiled JSON & Human Approval Gate */}
        <div className="lg:col-span-6 rounded-xl bg-[#142238] border border-[#223654] p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#F1F5F9]">
                2. Compiled Structured Policy &amp; Human Approval Gate
              </h2>
              {isApproved ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/40 text-[11px] font-mono">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  APPROVED
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/40 text-[11px] font-mono">
                  <AlertCircle className="w-3.5 h-3.5" />
                  APPROVAL REQUIRED
                </span>
              )}
            </div>

            <pre className="rounded-xl bg-[#080F1E] border border-[#223654] p-3.5 font-mono text-xs text-[#00D4AA] overflow-x-auto max-h-56">
              {JSON.stringify(
                {
                  policyId: compiledPolicy.policyId,
                  ruleType: compiledPolicy.ruleType,
                  referencePrice: compiledPolicy.referencePrice,
                  triggerThreshold: compiledPolicy.triggerThreshold,
                  herdingThreshold: compiledPolicy.herdingThreshold,
                  maxSingleModelShare: compiledPolicy.maxSingleModelShare,
                  haltDurationTicks: compiledPolicy.haltDurationTicks,
                  cancelOutstandingOrders: compiledPolicy.cancelOutstandingOrders,
                  reopeningMethod: compiledPolicy.reopeningMethod,
                  humanApprovalRequired: compiledPolicy.humanApprovalRequired,
                  approvedByHuman: Boolean(compiledPolicy.approvedByHuman)
                },
                null,
                2
              )}
            </pre>
          </div>

          <div className="pt-3 border-t border-[#223654] flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={approving || isApproved}
              onClick={handleApprovePolicy}
              className={`px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                isApproved
                  ? 'bg-[#22C55E]/20 text-[#22C55E] border border-[#22C55E]/40 cursor-default'
                  : 'bg-[#F59E0B] hover:bg-[#fbbf24] text-[#080F1E]'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {isApproved
                  ? 'Human Regulatory Approval Granted'
                  : approving
                    ? 'Validating...'
                    : 'Approve Policy for Execution'}
              </span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!isApproved}
                onClick={handleExecuteInSimulator}
                className="px-3.5 py-2 rounded-lg bg-[#00D4AA] hover:bg-[#00e6b8] text-[#080F1E] font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-40 transition-colors"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Run in Market Simulator</span>
              </button>

              <button
                type="button"
                disabled={!isApproved || runningAction}
                onClick={handleRunComparison}
                className="px-3.5 py-2 rounded-lg bg-[#818CF8] hover:bg-[#939DFB] text-[#080F1E] font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-40 transition-colors"
              >
                <GitCompare className="w-3.5 h-3.5" />
                <span>{runningAction ? 'Running...' : 'Compare A/B/C'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Configurable Market & Regulatory Parameter Controls */}
      <div className="rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#F1F5F9]">
            3. Fine-Grained Regulatory &amp; Market Simulation Controls
          </h2>
          <span className="text-xs text-[#94A3B8]">
            Editing policy thresholds requires re-clicking regulatory approval
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
          {/* Initial Price */}
          <div className="p-3 rounded-lg bg-[#101B2D] border border-[#223654] space-y-1.5">
            <div className="flex justify-between text-[#94A3B8]">
              <span>Initial Stock Price</span>
              <span className="font-mono text-[#F1F5F9]">₹{activeMarketConfig.initialPrice}</span>
            </div>
            <input
              type="range"
              min={50}
              max={500}
              step={10}
              value={activeMarketConfig.initialPrice}
              onChange={(e) => updateMarketField('initialPrice', Number(e.target.value))}
              className="w-full accent-[#00D4AA]"
            />
          </div>

          {/* Number of Traders */}
          <div className="p-3 rounded-lg bg-[#101B2D] border border-[#223654] space-y-1.5">
            <div className="flex justify-between text-[#94A3B8]">
              <span>Virtual Traders</span>
              <span className="font-mono text-[#F1F5F9]">{activeMarketConfig.numTraders}</span>
            </div>
            <input
              type="range"
              min={15}
              max={60}
              step={5}
              value={activeMarketConfig.numTraders}
              onChange={(e) => updateMarketField('numTraders', Number(e.target.value))}
              className="w-full accent-[#00D4AA]"
            />
          </div>

          {/* Simulation Duration */}
          <div className="p-3 rounded-lg bg-[#101B2D] border border-[#223654] space-y-1.5">
            <div className="flex justify-between text-[#94A3B8]">
              <span>Simulation Duration</span>
              <span className="font-mono text-[#F1F5F9]">{activeMarketConfig.durationTicks} ticks</span>
            </div>
            <input
              type="range"
              min={25}
              max={100}
              step={5}
              value={activeMarketConfig.durationTicks}
              onChange={(e) => updateMarketField('durationTicks', Number(e.target.value))}
              className="w-full accent-[#00D4AA]"
            />
          </div>

          {/* Economic Shock Intensity */}
          <div className="p-3 rounded-lg bg-[#101B2D] border border-[#223654] space-y-1.5">
            <div className="flex justify-between text-[#94A3B8]">
              <span>Economic Shock</span>
              <span className="font-mono text-[#EF4444]">
                -{Math.round(activeMarketConfig.shockIntensity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.04}
              max={0.28}
              step={0.02}
              value={activeMarketConfig.shockIntensity}
              onChange={(e) => updateMarketField('shockIntensity', Number(e.target.value))}
              className="w-full accent-[#EF4444]"
            />
          </div>

          {/* Experimental Seed Count */}
          <div className="p-3 rounded-lg bg-[#101B2D] border border-[#223654] space-y-1.5">
            <div className="flex justify-between text-[#94A3B8]">
              <span>Paired Seed Count</span>
              <span className="font-mono text-[#F1F5F9]">{activeMarketConfig.seedCount} seeds</span>
            </div>
            <input
              type="range"
              min={1}
              max={12}
              step={1}
              value={activeMarketConfig.seedCount}
              onChange={(e) => updateMarketField('seedCount', Number(e.target.value))}
              className="w-full accent-[#818CF8]"
            />
          </div>

          {/* Halt Threshold */}
          <div className="p-3 rounded-lg bg-[#101B2D] border border-[#223654] space-y-1.5">
            <div className="flex justify-between text-[#94A3B8]">
              <span>Price Halt Threshold</span>
              <span className="font-mono text-[#00D4AA]">
                {Math.round((compiledPolicy.triggerThreshold || 0.1) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.04}
              max={0.25}
              step={0.01}
              value={compiledPolicy.triggerThreshold || 0.1}
              onChange={(e) => updatePolicyField('triggerThreshold', Number(e.target.value))}
              className="w-full accent-[#00D4AA]"
            />
          </div>

          {/* Halt Duration */}
          <div className="p-3 rounded-lg bg-[#101B2D] border border-[#223654] space-y-1.5">
            <div className="flex justify-between text-[#94A3B8]">
              <span>Halt Duration</span>
              <span className="font-mono text-[#00D4AA]">
                {compiledPolicy.haltDurationTicks || 5} ticks
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={12}
              step={1}
              value={compiledPolicy.haltDurationTicks || 5}
              onChange={(e) => updatePolicyField('haltDurationTicks', Number(e.target.value))}
              className="w-full accent-[#00D4AA]"
            />
          </div>

          {/* Herding Threshold */}
          <div className="p-3 rounded-lg bg-[#101B2D] border border-[#223654] space-y-1.5">
            <div className="flex justify-between text-[#94A3B8]">
              <span>Herding Trigger</span>
              <span className="font-mono text-[#818CF8]">
                {Math.round((compiledPolicy.herdingThreshold || 0.72) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.55}
              max={0.92}
              step={0.02}
              value={compiledPolicy.herdingThreshold || 0.72}
              onChange={(e) => updatePolicyField('herdingThreshold', Number(e.target.value))}
              className="w-full accent-[#818CF8]"
            />
          </div>

          {/* Rule Type Selector */}
          <div className="p-3 rounded-lg bg-[#101B2D] border border-[#223654] space-y-1.5">
            <label className="block text-[#94A3B8]">Rule Archetype</label>
            <select
              value={compiledPolicy.ruleType}
              onChange={(e) => updatePolicyField('ruleType', e.target.value)}
              className="w-full bg-[#080F1E] border border-[#223654] rounded px-2 py-1 text-xs text-[#F1F5F9]"
            >
              <option value="baseline">A. Baseline (No Halt)</option>
              <option value="price_triggered_halt">B. Price Circuit Breaker</option>
              <option value="herding_triggered_halt">C. Herding Cooling Halt</option>
              <option value="model_diversity_requirement">D. Model Diversity Cap</option>
            </select>
          </div>

          {/* Assigned Primary AI Model */}
          <div className="p-3 rounded-lg bg-[#101B2D] border border-[#223654] space-y-1.5">
            <label className="block text-[#94A3B8]">AI Agent Model Profile</label>
            <select
              value={Object.keys(activeMarketConfig.modelMixture || { MODEL_ALPHA: 1 })[0]}
              onChange={(e) =>
                updateMarketField('modelMixture', { [e.target.value]: 1.0 })
              }
              className="w-full bg-[#080F1E] border border-[#223654] rounded px-2 py-1 text-xs text-[#F1F5F9]"
            >
              <option value="MODEL_ALPHA">Sentinel-Alpha / MODEL_A</option>
              <option value="MODEL_BETA">Equilibrium-Beta / MODEL_B</option>
              <option value="MODEL_GAMMA">Pulse-Gamma / MODEL_C</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
