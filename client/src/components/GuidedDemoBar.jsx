import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, X, Compass, Lightbulb } from 'lucide-react';
import { useApp } from '../context/AppContext';

// Exact 11-step sequence matching Section 10 ("GUIDED HACKATHON DEMONSTRATION")
export const GUIDED_DEMO_STEPS = [
  {
    step: 1,
    title: 'Step 1: Introduce AI-Driven Market Herding',
    route: '/dashboard',
    summary:
      'Review live sandbox KPIs: when automated trading desks share similar AI models, correlated sell orders amplify market drops.',
    plainEnglish:
      'Plain-English Note: "Herding" means many AI trading bots react the same way at the exact same moment, turning a normal dip into a sudden mini-crash.'
  },
  {
    step: 2,
    title: 'Step 2: Enter a Financial Regulation in Natural Language',
    route: '/policy-lab',
    summary:
      'Type or select a plain-English safeguard (e.g., "Suspend trading for five intervals when the stock price falls by 10% from its opening value").',
    plainEnglish:
      'Plain-English Note: A "circuit breaker" pauses trading briefly during a steep drop so traders can calm down and reassess fair value.'
  },
  {
    step: 3,
    title: 'Step 3: Compile and Approve the Regulation',
    route: '/policy-lab',
    summary:
      'Click "Compile Regulation to JSON" (Zod-validated) and grant mandatory Human Regulatory Approval before any market execution.',
    plainEnglish:
      'Plain-English Note: AI translates English into strict rules, but a human regulator must explicitly approve the rule before it can touch the market.'
  },
  {
    step: 4,
    title: 'Step 4: Launch the Virtual Financial Market',
    route: '/simulator',
    summary:
      'Run the 50-tick limit-order market (₹100 stock, 30 traders, tick-15 shock), observing trading halt suspension and single-price call auction reopening.',
    plainEnglish:
      'Plain-English Note: Every price point comes from real matched buy/sell orders with conserved virtual ₹ cash—never random chart numbers.'
  },
  {
    step: 5,
    title: 'Step 5: Compare Regulatory Scenarios (A vs B vs C)',
    route: '/simulator?tab=comparison',
    summary:
      'Compare Scenario A (No New Regulation), Scenario B (Price-Triggered Halt), and Scenario C (Herding-Triggered Halt) under identical shocks.',
    plainEnglish:
      'Plain-English Note: Using matched random seeds lets us replay the exact same economic shock under three different rulebooks for a fair apples-to-apples test.'
  },
  {
    step: 6,
    title: 'Step 6: Compare Different AI Trading Models',
    route: '/verdict-audit',
    summary:
      'Inspect the Visual Verdict Matrix and Cross-Model Experiment: a circuit breaker that stabilizes Model B can trigger pre-halt panic under Model A.',
    plainEnglish:
      'Plain-English Note: If a safety rule works with one AI model but backfires with another AI model, regulators cannot trust a single-model test.'
  },
  {
    step: 7,
    title: 'Step 7: Adjust the Monoculture Dial',
    route: '/monoculture',
    summary:
      'Slide AI model proportions from 100% single-model monoculture to diverse mixtures and inspect N_eff, the Correlation Heatmap, and Phase Diagram.',
    plainEnglish:
      'Plain-English Note: Ten identical AI bots acting in lockstep behave like just 1 or 2 independent traders (low N_eff), increasing fragility.'
  },
  {
    step: 8,
    title: 'Step 8: Show Behavioural Fingerprints & Surrogates',
    route: '/fingerprinting',
    summary:
      'Review the 10-snapshot Behavioural Radar (measuring pre-halt selling tendency) and held-out validation of zero-cost Behavioural Surrogates.',
    plainEnglish:
      'Plain-English Note: Just like a stress test for drivers, we show each AI 10 mini market situations to measure whether it rushes to sell before a halt.'
  },
  {
    step: 9,
    title: 'Step 9: Demonstrate Autonomous Follow-Up Experimentation',
    route: '/autonomous',
    summary:
      'Inspect the bounded 3-round Autonomous Agent observing baseline anomalies, testing hypotheses on exploratory seeds, and confirming on held-out seeds.',
    plainEnglish:
      'Plain-English Note: Instead of following a fixed script, the research agent diagnoses trade-offs in actual results and runs bounded follow-up tests.'
  },
  {
    step: 10,
    title: 'Step 10: Generate & Export the Robustness Card',
    route: '/reports',
    summary:
      'Review the final ROBUST / MODEL-DEPENDENT / UNDERPOWERED verdict with cited [Ref: EXP-...] metrics and export Printable PDF, CSV, or JSON.',
    plainEnglish:
      'Plain-English Note: The Robustness Card is a regulator-ready nutrition label where every single number cites the exact experiment that produced it.'
  },
  {
    step: 11,
    title: 'Step 11: Show Actual TrueFoundry Inference Monitoring',
    route: '/truefoundry',
    summary:
      'Check live TrueFoundry AI Gateway status, multi-model probe verification, request counts, latency, token consumption, and SHA-256 cache hit rates.',
    plainEnglish:
      'Plain-English Note: TrueFoundry acts as our central AI control tower—routing across models, tracking latency/cost, and enforcing strict call budgets.'
  }
];

export function GuidedDemoBar() {
  const { guidedDemoOpen, setGuidedDemoOpen, guidedStepIndex, setGuidedStepIndex } = useApp();
  const navigate = useNavigate();

  if (!guidedDemoOpen) return null;

  const current = GUIDED_DEMO_STEPS[guidedStepIndex] || GUIDED_DEMO_STEPS[0];

  const goToIndex = (nextIdx) => {
    const clamped = Math.max(0, Math.min(GUIDED_DEMO_STEPS.length - 1, nextIdx));
    setGuidedStepIndex(clamped);
    navigate(GUIDED_DEMO_STEPS[clamped].route);
  };

  return (
    <div className="bg-[#101B2D] border-b border-[#00D4AA]/45 px-4 md:px-6 py-3 space-y-2 z-30 shadow-lg">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#00D4AA]/15 border border-[#00D4AA]/35 text-[#00D4AA] text-xs font-mono font-bold shrink-0">
            <Compass className="w-3.5 h-3.5" />
            STEP {current.step}/{GUIDED_DEMO_STEPS.length}
          </div>
          <div>
            <div className="text-xs sm:text-sm font-bold text-[#F1F5F9]">{current.title}</div>
            <div className="text-xs text-[#94A3B8]">{current.summary}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={guidedStepIndex === 0}
            onClick={() => goToIndex(guidedStepIndex - 1)}
            className="px-2.5 py-1.5 rounded-lg bg-[#142238] border border-[#223654] text-xs text-[#F1F5F9] disabled:opacity-40 hover:border-[#00D4AA] flex items-center gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </button>
          <button
            type="button"
            disabled={guidedStepIndex === GUIDED_DEMO_STEPS.length - 1}
            onClick={() => goToIndex(guidedStepIndex + 1)}
            className="px-3.5 py-1.5 rounded-lg bg-[#00D4AA] text-[#080F1E] font-bold text-xs disabled:opacity-40 hover:bg-[#00e6b8] flex items-center gap-1"
          >
            Next Step
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setGuidedDemoOpen(false)}
            aria-label="Close guided demo"
            className="p-1.5 text-[#94A3B8] hover:text-[#F1F5F9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Plain-English Explainer for Judges Unfamiliar with Financial Microstructure */}
      <div className="flex items-center gap-2 text-[11px] text-[#00D4AA] bg-[#142238]/90 border border-[#223654] rounded-lg px-3 py-1.5">
        <Lightbulb className="w-3.5 h-3.5 shrink-0 text-[#F59E0B]" />
        <span className="text-[#F1F5F9]">{current.plainEnglish}</span>
      </div>
    </div>
  );
}
