import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Play,
  Compass,
  TrendingDown,
  ShieldAlert,
  GitBranch,
  Scale,
  Sliders,
  Fingerprint,
  Bot,
  FileCheck2,
  Cpu,
  CheckCircle2
} from 'lucide-react';
import { PrismLogo } from '../components/PrismLogo';
import { useApp } from '../context/AppContext';

const CORE_INNOVATIONS = [
  {
    id: 'audit',
    title: 'Regulatory Verdict Audit',
    tag: 'Core Innovation 01',
    icon: Scale,
    summary:
      'Tests the exact same circuit breaker across heterogeneous AI trading models, prompt framings, and panic-ratio perturbations using paired bootstrap confidence intervals.',
    metricLabel: 'Output Classification',
    metricValue: 'ROBUST | MODEL-DEPENDENT | UNDERPOWERED',
    route: '/verdict-audit'
  },
  {
    id: 'monoculture',
    title: 'Model Monoculture Dial',
    tag: 'Core Innovation 02',
    icon: Sliders,
    summary:
      'Continuously varies AI model diversity from 100% single-model monoculture to balanced multi-model populations, measuring pairwise order correlation and effective independent traders (N_eff).',
    metricLabel: 'Independence Formula',
    metricValue: 'N_eff = N / (1 + (N - 1) × ρ)',
    route: '/monoculture'
  },
  {
    id: 'fingerprint',
    title: 'Behavioural Fingerprinting & Surrogates',
    tag: 'Core Innovation 03',
    icon: Fingerprint,
    summary:
      'Runs a standardized 10-probe market snapshot battery to extract pre-halt magnet selling tendencies and build low-cost empirical behavioural surrogates.',
    metricLabel: 'Probe Dimensions',
    metricValue: '7 Behavioural Signatures × 10 Market Regimes',
    route: '/fingerprinting'
  },
  {
    id: 'autonomous',
    title: 'Autonomous Experimentation Agent',
    tag: 'Core Innovation 04',
    icon: Bot,
    summary:
      'Bounded 3-round research agent that detects drawdown vs. retail P&L trade-offs, sweeps candidate thresholds on exploratory seeds, and confirms on held-out seeds.',
    metricLabel: 'Safety Guardrails',
    metricValue: 'Max 3 Rounds • Exploratory / Confirmation Split',
    route: '/autonomous'
  },
  {
    id: 'robustness',
    title: 'Evidence-Grounded Robustness Card',
    tag: 'Core Innovation 05',
    icon: FileCheck2,
    summary:
      'Produces exportable regulatory dossiers (Printable PDF, CSV, JSON) where every numerical claim references an explicit Experiment ID and calculated metric.',
    metricLabel: 'Export Formats',
    metricValue: 'Printable PDF • CSV • Structured JSON',
    route: '/reports'
  }
];

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Natural-Language Policy Compilation',
    detail:
      'Regulators express safeguards in plain English. The Policy Compiler Agent converts them into Zod-validated mechanical execution rules with mandatory human approval.'
  },
  {
    num: '02',
    title: 'Limit-Order Virtual Market Execution',
    detail:
      '30 virtual traders (momentum, value, noise, panic-sensitive, and LLM/surrogate AI desks) trade in a conserved limit-order book with call-auction halt reopenings.'
  },
  {
    num: '03',
    title: 'Monoculture & Behavioural Probing',
    detail:
      'Measure how AI model homogeneity drives synchronized selling before circuit-breaker thresholds activate (the pre-halt magnet effect).'
  },
  {
    num: '04',
    title: 'Cross-Model Verdict Audit & Certification',
    detail:
      'Paired bootstrap resampling audits whether regulatory conclusions flip across models, certifying verdicts as ROBUST, MODEL-DEPENDENT, or UNDERPOWERED.'
  }
];

export function LandingPage() {
  const [selectedInnovation, setSelectedInnovation] = useState(CORE_INNOVATIONS[0]);
  const [activeWorkflowIdx, setActiveWorkflowIdx] = useState(0);
  const { triggerGlobalDemoRun, runningGlobalDemo, startGuidedDemo, dashboard } = useApp();
  const navigate = useNavigate();

  const handleRunDemo = async () => {
    await triggerGlobalDemoRun();
    navigate('/dashboard');
  };

  const handleGuidedTour = () => {
    startGuidedDemo();
    navigate('/dashboard');
  };

  return (
    <div className="min-h-screen bg-[#080F1E] text-[#F1F5F9]">
      {/* Top Header */}
      <header className="border-b border-[#223654]/80 bg-[#080F1E]/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <PrismLogo size={34} />
          <div className="hidden md:flex items-center gap-6 text-xs font-medium text-[#94A3B8]">
            <a href="#problems" className="hover:text-[#F1F5F9] transition-colors">
              Problem Thesis
            </a>
            <a href="#innovations" className="hover:text-[#F1F5F9] transition-colors">
              Five Innovations
            </a>
            <a href="#workflow" className="hover:text-[#F1F5F9] transition-colors">
              Audit Workflow
            </a>
            <a href="#truefoundry" className="hover:text-[#F1F5F9] transition-colors">
              TrueFoundry Gateway
            </a>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleGuidedTour}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#142238] border border-[#223654] hover:border-[#818CF8] text-xs font-semibold text-[#F1F5F9] transition-colors"
            >
              <Compass className="w-3.5 h-3.5 text-[#818CF8]" />
              Start Guided Demo
            </button>
            <Link
              to="/dashboard"
              className="px-4 py-1.5 rounded-lg bg-[#00D4AA] hover:bg-[#00e6b8] text-[#080F1E] font-semibold text-xs transition-colors"
            >
              Launch Dashboard
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-6 pt-14 pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#101B2D] border border-[#223654] text-xs font-mono text-[#00D4AA]">
              <span>ONE POLICY. MULTIPLE PERSPECTIVES.</span>
              <span className="text-[#94A3B8]">&bull; TEAM AURA</span>
            </div>

            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.12] text-[#F1F5F9]">
              Test the Policy.{' '}
              <span className="text-[#00D4AA] block mt-1">Challenge the Verdict.</span>
            </h1>

            <p className="text-base sm:text-lg text-[#94A3B8] leading-relaxed max-w-xl">
              An Agentic AI-powered regulatory sandbox that reveals how financial safeguards behave
              across different AI trading models, market conditions and behavioural patterns.
            </p>

            <div className="p-3.5 rounded-xl bg-[#101B2D] border-l-2 border-[#818CF8] text-xs text-[#94A3B8] leading-relaxed max-w-xl">
              <strong className="text-[#F1F5F9]">Central Research Question:</strong> &ldquo;If the
              same financial regulation produces different outcomes when tested using different AI
              models, how can regulators confidently trust the conclusion?&rdquo;
            </div>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                to="/dashboard"
                className="px-5 py-3 rounded-xl bg-[#00D4AA] hover:bg-[#00e6b8] text-[#080F1E] font-bold text-sm inline-flex items-center gap-2 transition-colors shadow-glow"
              >
                <span>Launch Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              <button
                type="button"
                disabled={runningGlobalDemo}
                onClick={handleRunDemo}
                className="px-5 py-3 rounded-xl bg-[#142238] hover:bg-[#1B2D48] border border-[#223654] hover:border-[#00D4AA] text-[#F1F5F9] font-semibold text-sm inline-flex items-center gap-2 transition-colors disabled:opacity-50"
              >
                <Play className="w-4 h-4 text-[#00D4AA] fill-current" />
                <span>{runningGlobalDemo ? 'Running Market Engine...' : 'Run Demo'}</span>
              </button>
            </div>

            {/* Live Sandbox Snapshot Bar */}
            <div className="pt-3 grid grid-cols-3 gap-4 max-w-lg border-t border-[#223654]/70">
              <div>
                <div className="text-[11px] text-[#94A3B8]">Completed Audits</div>
                <div className="font-mono-num text-lg font-bold text-[#F1F5F9]">
                  {dashboard?.stats?.experimentsCompleted ?? 3}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#94A3B8]">Virtual Agents</div>
                <div className="font-mono-num text-lg font-bold text-[#00D4AA]">
                  {dashboard?.stats?.virtualTraders ?? 30} Traders
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#94A3B8]">Latest Verdict</div>
                <div className="font-mono-num text-sm font-bold text-[#F59E0B] mt-0.5">
                  {dashboard?.stats?.latestRegulatoryVerdict ?? 'MODEL-DEPENDENT'}
                </div>
              </div>
            </div>
          </div>

          {/* Animated Optical Policy Prism + Financial Market Dispersion Visualization */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl bg-[#101B2D] border border-[#223654] p-5 shadow-prism relative overflow-hidden">
              <div className="flex items-center justify-between text-xs font-mono text-[#94A3B8] pb-3 border-b border-[#223654]">
                <span>PRISM DISPERSION TERMINAL // POL-HALT-010 (-10% BREAKER)</span>
                <span className="text-[#00D4AA]">LIVE SANDBOX</span>
              </div>

              <svg
                viewBox="0 0 560 310"
                className="w-full h-auto mt-3"
                role="img"
                aria-label="PolicyPrism Optical Dispersion Visualization"
              >
                {/* Background subtle grid */}
                {[60, 120, 180, 240].map((y) => (
                  <line
                    key={y}
                    x1="20"
                    y1={y}
                    x2="540"
                    y2={y}
                    stroke="#1B2D48"
                    strokeDasharray="3 5"
                  />
                ))}

                {/* Incoming Single Policy Beam */}
                <g>
                  <rect
                    x="16"
                    y="116"
                    width="116"
                    height="46"
                    rx="8"
                    fill="#142238"
                    stroke="#223654"
                  />
                  <text x="26" y="135" fill="#94A3B8" fontSize="9" fontFamily="JetBrains Mono">
                    INPUT SAFEGUARD
                  </text>
                  <text x="26" y="151" fill="#F1F5F9" fontSize="10.5" fontWeight="700">
                    -10% Circuit Halt
                  </text>
                  <motion.line
                    x1="132"
                    y1="140"
                    x2="215"
                    y2="148"
                    stroke="#F1F5F9"
                    strokeWidth="3"
                    initial={{ pathLength: 0.3, opacity: 0.6 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 1.8, repeat: Infinity, repeatType: 'reverse' }}
                  />
                </g>

                {/* Central Optical Prism */}
                <g>
                  <polygon
                    points="245,76 196,196 294,196"
                    fill="#142238"
                    stroke="#00D4AA"
                    strokeWidth="2.2"
                  />
                  <polygon points="245,76 245,196 294,196" fill="#00D4AA" fillOpacity="0.13" />
                  <text
                    x="245"
                    y="216"
                    textAnchor="middle"
                    fill="#00D4AA"
                    fontSize="10"
                    fontFamily="JetBrains Mono"
                  >
                    VERDICT AUDIT PRISM
                  </text>
                </g>

                {/* Three Refracted AI Model Market Trajectories */}
                {/* Beam 1: Equilibrium-Beta (Stabilizes after auction) */}
                <motion.path
                  d="M 272 132 C 325 115, 360 84, 415 78 L 525 70"
                  fill="none"
                  stroke="#00D4AA"
                  strokeWidth="2.6"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 1.4 }}
                />
                <rect x="395" y="42" width="145" height="38" rx="6" fill="#142238" stroke="#00D4AA" strokeOpacity="0.5" />
                <text x="403" y="57" fill="#00D4AA" fontSize="9.5" fontFamily="JetBrains Mono" fontWeight="700">
                  MODEL B (Value Stabilizer)
                </text>
                <text x="403" y="71" fill="#F1F5F9" fontSize="9.5">
                  Dislocation -38% (HELPS)
                </text>

                {/* Beam 2: Pulse-Gamma (Moderate cooling) */}
                <motion.path
                  d="M 279 149 C 335 148, 375 152, 430 148 L 525 146"
                  fill="none"
                  stroke="#818CF8"
                  strokeWidth="2.6"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 1.6 }}
                />
                <rect x="395" y="124" width="145" height="38" rx="6" fill="#142238" stroke="#818CF8" strokeOpacity="0.5" />
                <text x="403" y="139" fill="#818CF8" fontSize="9.5" fontFamily="JetBrains Mono" fontWeight="700">
                  MODEL C (Trend Follower)
                </text>
                <text x="403" y="153" fill="#F1F5F9" fontSize="9.5">
                  Mixed Trade-Off (NEUTRAL)
                </text>

                {/* Beam 3: Sentinel-Alpha (Pre-halt magnet cascade) */}
                <motion.path
                  d="M 285 166 C 335 188, 370 228, 425 238 L 525 246"
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="2.6"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 1.8 }}
                />
                <rect x="395" y="212" width="145" height="40" rx="6" fill="#142238" stroke="#F59E0B" strokeOpacity="0.5" />
                <text x="403" y="227" fill="#F59E0B" fontSize="9.5" fontFamily="JetBrains Mono" fontWeight="700">
                  MODEL A (Pre-Halt Hedger)
                </text>
                <text x="403" y="242" fill="#F1F5F9" fontSize="9.5">
                  Magnet Selloff (HURTS)
                </text>

                {/* Bottom synthesis label */}
                <text x="20" y="294" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono">
                  VERDICT CLASSIFICATION: MODEL-DEPENDENT (Cross-model sign reversal detected)
                </text>
              </svg>
            </div>
          </div>
        </div>
      </section>

      {/* Three Major Problem Areas */}
      <section id="problems" className="border-y border-[#223654] bg-[#101B2D]/60 py-14">
        <div className="max-w-7xl mx-auto px-6 space-y-8">
          <div className="max-w-2xl">
            <div className="text-xs font-mono text-[#00D4AA] uppercase tracking-wider">
              Systemic Vulnerability Thesis
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#F1F5F9] mt-1">
              Three Structural Risks in AI-Dominated Markets
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-xl bg-[#142238] border border-[#223654] p-6 space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/30 flex items-center justify-center text-[#EF4444]">
                <TrendingDown className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-[#F1F5F9]">1. AI-Driven Market Herding</h3>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                Multiple automated trading desks sharing foundation model weights or prompts emit
                correlated sell orders during macro shocks, collapsing the effective number of
                independent traders (<span className="font-mono text-[#F1F5F9]">N_eff</span>).
              </p>
            </div>

            <div className="rounded-xl bg-[#142238] border border-[#223654] p-6 space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B]">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-[#F1F5F9]">
                2. Unintended Regulatory Consequences
              </h3>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                Circuit breakers designed to calm volatility can trigger a pre-halt{' '}
                <em>magnet effect</em>: liquidity-sensitive AI agents rush to sell before suspension
                locks their positions.
              </p>
            </div>

            <div className="rounded-xl bg-[#142238] border border-[#223654] p-6 space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#818CF8]/15 border border-[#818CF8]/30 flex items-center justify-center text-[#818CF8]">
                <GitBranch className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-[#F1F5F9]">
                3. Model-Dependent Regulatory Verdicts
              </h3>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                A safeguard that stabilizes a market populated by Model B may worsen dislocations
                under Model A—making single-model regulatory backtests epistemically fragile.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Five Core Innovations Explorer */}
      <section id="innovations" className="max-w-7xl mx-auto px-6 py-16 space-y-8">
        <div>
          <div className="text-xs font-mono text-[#00D4AA] uppercase tracking-wider">
            Differentiating Capabilities
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#F1F5F9] mt-1">
            Five Core Quantitative &amp; Agentic Innovations
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-2.5">
            {CORE_INNOVATIONS.map((item) => {
              const Icon = item.icon;
              const active = selectedInnovation.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedInnovation(item)}
                  className={`w-full text-left p-4 rounded-xl border transition-all flex items-start gap-3.5 ${
                    active
                      ? 'bg-[#142238] border-[#00D4AA] shadow-glow'
                      : 'bg-[#101B2D] border-[#223654] hover:border-[#334F78]'
                  }`}
                >
                  <div
                    className={`p-2 rounded-lg shrink-0 ${
                      active
                        ? 'bg-[#00D4AA]/20 text-[#00D4AA]'
                        : 'bg-[#142238] text-[#94A3B8]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-[10px] font-mono text-[#00D4AA]">{item.tag}</div>
                    <div className="text-sm font-bold text-[#F1F5F9] mt-0.5">{item.title}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-[#142238] border border-[#223654] p-7 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#101B2D] border border-[#223654] text-xs font-mono text-[#00D4AA]">
                {selectedInnovation.tag}
              </div>
              <h3 className="text-2xl font-bold text-[#F1F5F9]">{selectedInnovation.title}</h3>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                {selectedInnovation.summary}
              </p>

              <div className="p-4 rounded-xl bg-[#101B2D] border border-[#223654] mt-4">
                <div className="text-[11px] uppercase tracking-wider text-[#94A3B8]">
                  {selectedInnovation.metricLabel}
                </div>
                <div className="font-mono text-base font-bold text-[#00D4AA] mt-1">
                  {selectedInnovation.metricValue}
                </div>
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-[#223654] flex items-center justify-between">
              <span className="text-xs text-[#94A3B8]">
                Integrated with live limit-order market simulation engine
              </span>
              <Link
                to={selectedInnovation.route}
                className="px-4 py-2 rounded-lg bg-[#00D4AA] hover:bg-[#00e6b8] text-[#080F1E] font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
              >
                <span>Open Module</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Audit Workflow */}
      <section id="workflow" className="border-t border-[#223654] bg-[#101B2D]/40 py-16">
        <div className="max-w-7xl mx-auto px-6 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="text-xs font-mono text-[#818CF8] uppercase tracking-wider">
                End-to-End Methodology
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#F1F5F9] mt-1">
                Interactive Regulatory Stress-Testing Pipeline
              </h2>
            </div>
            <span className="text-xs text-[#94A3B8]">Click any stage to inspect mechanics</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {WORKFLOW_STEPS.map((st, idx) => (
              <button
                key={st.num}
                type="button"
                onClick={() => setActiveWorkflowIdx(idx)}
                className={`text-left p-5 rounded-xl border transition-all ${
                  activeWorkflowIdx === idx
                    ? 'bg-[#142238] border-[#818CF8]'
                    : 'bg-[#101B2D] border-[#223654] hover:border-[#334F78]'
                }`}
              >
                <div className="font-mono text-xs font-bold text-[#818CF8]">STAGE {st.num}</div>
                <div className="text-sm font-bold text-[#F1F5F9] mt-1.5">{st.title}</div>
                <p className="text-xs text-[#94A3B8] mt-2 leading-relaxed">{st.detail}</p>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* TrueFoundry Integration Architecture Section */}
      <section id="truefoundry" className="max-w-7xl mx-auto px-6 py-16">
        <div className="rounded-2xl bg-[#101B2D] border border-[#223654] p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#142238] border border-[#223654] text-xs font-mono text-[#00D4AA]">
              <Cpu className="w-3.5 h-3.5" />
              AGENTIC AI × TRUEFOUNDRY GATEWAY
            </div>
            <h2 className="text-2xl font-bold text-[#F1F5F9]">
              Unified Multi-Model Governance via TrueFoundry AI Gateway
            </h2>
            <p className="text-sm text-[#94A3B8] leading-relaxed">
              PolicyPrism routes all live agentic workloads—Policy Compilation, Multi-Model Trading
              Agents, Behavioural Fingerprinting, and Autonomous Experimentation—through a unified
              OpenAI-compatible TrueFoundry Gateway adapter with{' '}
              <code className="text-[#00D4AA] font-mono">X-TFY-METADATA</code> telemetry, SHA-256
              decision caching, strict Zod schema enforcement, and per-experiment inference budgets.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 text-xs text-[#F1F5F9]">
              {[
                'Multi-model alias routing (MODEL_A, MODEL_B, MODEL_C)',
                'Latency, token & cost tracking per experiment',
                'SHA-256 deterministic response caching',
                'Zero silent substitution — transparent Demo Mode fallback'
              ].map((feat) => (
                <div key={feat} className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#00D4AA] shrink-0" />
                  <span>{feat}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl bg-[#080F1E] border border-[#223654] p-5 font-mono text-xs space-y-2.5">
            <div className="text-[#94A3B8] pb-2 border-b border-[#223654] flex justify-between">
              <span>truefoundryGateway.js</span>
              <span className="text-[#00D4AA]">OpenAI SDK Adapter</span>
            </div>
            <div className="text-[#818CF8]">baseURL: process.env.TRUEFOUNDRY_BASE_URL</div>
            <div className="text-[#F1F5F9]">
              headers: &#123; <span className="text-[#00D4AA]">&quot;X-TFY-METADATA&quot;</span>:
              experimentTag &#125;
            </div>
            <div className="text-[#94A3B8]">
              models: [MODEL_A, MODEL_B, MODEL_C] &rarr; Zod JSON Tools
            </div>
            <div className="pt-2">
              <Link
                to="/truefoundry"
                className="inline-flex items-center gap-1.5 text-[#00D4AA] hover:underline font-sans font-semibold"
              >
                <span>Open TrueFoundry Telemetry Monitor</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
