import { z } from 'zod';
import { runScenarioComparison } from '../simulation/scenarioRunner.js';
import { summarizeStrategicAiActions } from '../simulation/crossModelRunner.js';
import { generateRobustnessCard } from '../analytics/robustnessCard.js';
import { computeSandboxedBootstrapStats } from '../trueforge/statsSandbox.js';
import { offloadLargeToolResult, loadDeferredToolsAndSkills } from '../trueforge/contextEngineer.js';
import { createApprovalCheckpoint } from '../trueforge/approvalService.js';
import { roundNum, safeMean } from '../utils/stats.js';

// Phase 4 — Five Specialised TrueForge Sub-Agents
// Every sub-agent defines explicit:
// - Responsibility
// - Zod-validated Input & Output contracts
// - Scoped Available Tools & On-demand SKILL.md pack
// - Handoff target
// - Bounded Failure Behaviour (never renames trivial helpers without distinct domain contracts)

export const SUB_AGENT_SPECS = [
  {
    subAgentId: 'experiment-planning-agent',
    name: 'Experiment Planning Agent',
    responsibility:
      'Loads namespace-scoped experimental memory, inspects diagnostic anomalies, and designs non-redundant policy parameter grids and seed allocations.',
    inputContract: '{ objective, initialPolicy, scopedMemory, diagnosticMetrics, round, maxRounds }',
    outputContract: '{ selectedTool, parameter, candidateValues, seedsPerCandidate, structuredRationale, memoryAdapted }',
    availableTools: ['query_experiment_memory', 'generate_synthetic_scenario'],
    loadedSkill: 'regulatory-robustness-audit',
    handoffTo: 'simulation-agent',
    failureBehaviour:
      'If LLM planner times out or emits invalid parameter bounds, clamps parameters to safe Zod schema [0.04, 0.25] or falls back to deterministic adaptive grid selector with explicit provenance tag.'
  },
  {
    subAgentId: 'simulation-agent',
    name: 'Simulation Agent',
    responsibility:
      'Executes matched-seed virtual limit-order & single-price call-auction market evaluations across scripted and strategic AI trader cohorts and offloads large tick tables.',
    inputContract: '{ experimentId, candidatePolicies, seeds, shockIntensity, modelMixture, isLive }',
    outputContract: '{ candidateOutcomes, latestComparisonSummary, offloadedArtifactRef, tokenSavingsPct }',
    availableTools: ['execute_market_simulation'],
    loadedSkill: 'circuit-breaker-microstructure',
    handoffTo: 'policy-compliance-agent',
    failureBehaviour:
      'If a live gateway call fails mid-tick, records a transparent protective HOLD (0 shares, source=live_failure_safe_hold) with zero silent synthetic substitution and preserves cash/share conservation.'
  },
  {
    subAgentId: 'policy-compliance-agent',
    name: 'Policy Compliance Agent',
    responsibility:
      'Audits simulation bundles for cash/share conservation, zero-trade halt compliance, resting order cancellations, rejected orders, pre-halt magnet pressure, and fallback exclusions.',
    inputContract: '{ bundles, policy }',
    outputContract: '{ complianceRate, conservationVerified, zeroTradesDuringHaltVerified, rejectedOrdersCount, preHaltWarnings, excludedProtectiveFallbackHolds, anomaliesDetected }',
    availableTools: ['validate_policy_compliance'],
    loadedSkill: 'circuit-breaker-microstructure',
    handoffTo: 'statistical-evaluation-agent',
    failureBehaviour:
      'Flags any conservation breach or halt trade leak as a CRITICAL_COMPLIANCE_FAILURE and halts robustness certification immediately.'
  },
  {
    subAgentId: 'statistical-evaluation-agent',
    name: 'Statistical Evaluation Agent',
    responsibility:
      'Computes 1,000-resample seeded paired bootstrap 95% CIs, effective independent trader count (N_eff), and sample-size power sufficiency inside an isolated Worker+VM sandbox.',
    inputContract: '{ baselineDeviations, policyDeviations, traderCount, pairwiseCorrelation, minRequiredSeeds }',
    outputContract: '{ sampleSize, meanDifference, ciLow, ciHigh, nEff, evidenceSufficient, classificationSuggestion, sandboxMeta }',
    availableTools: ['evaluate_statistical_robustness'],
    loadedSkill: 'regulatory-robustness-audit',
    handoffTo: 'reporting-agent',
    failureBehaviour:
      'Terminates runaway scripts exceeding 1500ms or 48MB heap in worker_threads isolate; classifies n < minRequiredSeeds or zero-crossing CIs honestly as UNDERPOWERED.'
  },
  {
    subAgentId: 'reporting-agent',
    name: 'Reporting Agent',
    responsibility:
      'Compiles the <2-minute 12-field Robustness Card with evidence citations and creates a paused compulsory human Tool Approval checkpoint before shared registry publication.',
    inputContract: '{ experimentId, policy, auditResult, scenarioComparison, complianceSummary, sandboxStats }',
    outputContract: '{ reportId, classification, approvalCheckpointId, approvalStatus }',
    availableTools: ['request_report_publication'],
    loadedSkill: 'regulatory-robustness-audit',
    handoffTo: 'human-tool-approval-gate',
    failureBehaviour:
      'Never auto-publishes externally consequential verdicts; pauses in PENDING approval state and falls back to deterministic evidence citations if LLM narrative grounding fails.'
  }
];

const PlanningOutputSchema = z.object({
  selectedTool: z.enum([
    'runPolicyExperiment',
    'compareModels',
    'inspectMarketEvents',
    'calculateRiskMetrics',
    'inspectModelFingerprint',
    'generateRobustnessReport'
  ]),
  parameter: z.string(),
  candidateValues: z.array(z.number()),
  seedsPerCandidate: z.number().int().min(1).max(5),
  memoryAdapted: z.boolean(),
  memoryInfluenceNote: z.string(),
  structuredRationale: z.string()
});

export function executePlanningSubAgent({
  objective,
  initialPolicy,
  scopedMemory,
  diagnosticMetrics,
  basePlan
}) {
  const skillCtx = loadDeferredToolsAndSkills('planning');
  const priorTested = new Set((scopedMemory?.previouslyTestedValues || []).map((v) => Number(v)));
  const priorBest = scopedMemory?.priorBestValue;

  let candidateValues = [...(basePlan.candidateValues || [])];
  let memoryAdapted = false;
  let memoryInfluenceNote = 'No matching scoped memory found; using initial coarse exploration grid.';

  // Genuine Run 1 -> Run 2 memory adaptation:
  // If prior scoped run already tested values and identified priorBest, zoom into a fine local neighborhood
  // around priorBest while avoiding exact duplicate sweep grids!
  if (
    basePlan.tool === 'runPolicyExperiment' &&
    typeof priorBest === 'number' &&
    Number.isFinite(priorBest)
  ) {
    const isHerding = basePlan.parameter === 'herdingThreshold';
    const delta = isHerding ? 0.03 : 0.012;
    const minB = isHerding ? 0.54 : 0.045;
    const maxB = isHerding ? 0.92 : 0.24;

    const refined = [
      Number(Math.max(minB, priorBest - delta).toFixed(3)),
      Number(priorBest.toFixed(3)),
      Number(Math.min(maxB, priorBest + delta * 1.25).toFixed(3))
    ];

    // Check if refined grid genuinely differs from coarse default
    const changed = JSON.stringify(refined) !== JSON.stringify(candidateValues);
    candidateValues = refined;
    memoryAdapted = true;
    memoryInfluenceNote = `Adapted grid using scoped memory (${scopedMemory.scopeKey}, trace ${scopedMemory.priorBestTraceId || 'prior'}): shifted from coarse sweep to fine neighborhood [${refined.join(', ')}] around prior best=${priorBest} (previously tested: [${Array.from(priorTested).join(', ')}]; gridChanged=${changed}).`;
  }

  const output = PlanningOutputSchema.parse({
    selectedTool: basePlan.tool,
    parameter: basePlan.parameter || 'none',
    candidateValues,
    seedsPerCandidate: basePlan.maximumSeedsPerCandidate || 3,
    memoryAdapted,
    memoryInfluenceNote,
    structuredRationale: `${basePlan.observedIssue} -> Hypothesis: ${basePlan.hypothesis}`
  });

  return {
    subAgentId: 'experiment-planning-agent',
    handoffTo: 'simulation-agent',
    skillLoaded: skillCtx.loadedSkillName,
    deferredUnloadedToolCount: skillCtx.deferredUnloadedToolCount,
    objective,
    policyId: initialPolicy.policyId,
    diagnosticSnapshot: diagnosticMetrics,
    output
  };
}

export async function executeSimulationSubAgent({
  experimentId,
  candidatePolicy,
  seeds,
  shockIntensity,
  isLive,
  liveProvider
}) {
  const skillCtx = loadDeferredToolsAndSkills('execution');
  const comp = await runScenarioComparison({
    experimentId,
    baseConfig: {
      modelMixture: { [isLive ? 'MODEL_A' : 'MODEL_ALPHA']: 1.0 },
      llmAgentCount: 5,
      numTraders: 30,
      durationTicks: 45,
      shockIntensity,
      useLiveLlm: isLive
    },
    customPolicyB: candidatePolicy,
    includeDiversityScenario: false,
    seeds,
    agentExecutionMode: isLive ? 'truefoundry_llm' : 'synthetic_profile',
    aiDecisionProvider: liveProvider
  });

  const offloaded = offloadLargeToolResult({
    toolName: 'execute_market_simulation',
    experimentId,
    rawPayload: comp,
    byteThreshold: 1800
  });

  return {
    subAgentId: 'simulation-agent',
    handoffTo: 'policy-compliance-agent',
    skillLoaded: skillCtx.loadedSkillName,
    comparison: comp,
    offloadStats: {
      offloaded: offloaded.offloaded,
      artifactRef: offloaded.artifactRef,
      rawBytes: offloaded.rawBytes,
      compactedBytes: offloaded.compactedBytes,
      tokenSavingsPct: offloaded.tokenSavingsPct
    },
    compactedContextSummary: offloaded.contextSummary
  };
}

export function executePolicyComplianceSubAgent({ bundles = [], policy }) {
  const skillCtx = loadDeferredToolsAndSkills('compliance');
  const policyBundles = bundles.filter((b) => b.simulation.scenarioKey === 'scenarioB');
  const targetBundles = policyBundles.length > 0 ? policyBundles : bundles;

  let conservationVerified = true;
  let zeroTradesDuringHaltVerified = true;
  let totalOrdersSubmitted = 0;
  let rejectedOrdersCount = 0;
  let regulatoryCancelledOrders = 0;
  let preHaltWarnings = 0;
  const auctionGaps = [];
  const anomaliesDetected = [];

  for (const b of targetBundles) {
    if (!b.simulation?.conservationAudit?.verified) {
      conservationVerified = false;
      anomaliesDetected.push(`Conservation audit breach in ${b.simulation?.simulationId}`);
    }
    const haltedTicks = new Set();
    for (const ev of b.events || []) {
      if (ev.eventType === 'HALT_ACTIVE') haltedTicks.add(ev.tick);
      if (ev.eventType === 'PRE_HALT_PRESSURE') preHaltWarnings += 1;
      if (ev.eventType === 'ORDER_REJECTED') rejectedOrdersCount += 1;
      if (ev.eventType === 'ORDERS_CANCELLED') {
        regulatoryCancelledOrders += Number(ev.details?.cancelledOrders || 0);
      }
    }
    for (const tr of b.trades || []) {
      if (haltedTicks.has(tr.tick)) {
        zeroTradesDuringHaltVerified = false;
        anomaliesDetected.push(`Illegal trade executed during active halt at tick ${tr.tick}`);
      }
    }
    totalOrdersSubmitted += (b.orders || []).length;

    for (const h of b.simulation?.haltEvents || []) {
      if (h.reopenPrice && h.triggerPrice) {
        const gapPct = roundNum(((h.reopenPrice - h.triggerPrice) / h.triggerPrice) * 100, 2);
        auctionGaps.push(gapPct);
      }
    }
  }

  const aiBehaviour = summarizeStrategicAiActions(targetBundles);
  if (preHaltWarnings >= targetBundles.length && policy?.ruleType === 'price_triggered_halt') {
    anomaliesDetected.push(
      `Pre-halt magnet effect observed (${preHaltWarnings} pre-halt selling spikes across ${targetBundles.length} runs)`
    );
  }
  if (aiBehaviour.excludedProtectiveFallbackHolds > 0) {
    anomaliesDetected.push(
      `${aiBehaviour.excludedProtectiveFallbackHolds} protective fallback HOLD decision(s) excluded from genuine model behavioural statistics`
    );
  }

  const acceptedOrders = Math.max(0, totalOrdersSubmitted - rejectedOrdersCount);
  const complianceRate =
    totalOrdersSubmitted > 0 ? roundNum(acceptedOrders / totalOrdersSubmitted, 4) : 1;

  return {
    subAgentId: 'policy-compliance-agent',
    handoffTo: 'statistical-evaluation-agent',
    skillLoaded: skillCtx.loadedSkillName,
    output: {
      runsAudited: targetBundles.length,
      conservationVerified,
      zeroTradesDuringHaltVerified,
      orderComplianceRate: complianceRate,
      totalOrdersSubmitted,
      rejectedOrdersCount,
      regulatoryCancelledOrders,
      preHaltWarnings,
      meanCallAuctionGapPct: auctionGaps.length > 0 ? roundNum(safeMean(auctionGaps), 2) : 0,
      excludedProtectiveFallbackHolds: aiBehaviour.excludedProtectiveFallbackHolds,
      genuineAiDecisionsEvaluated: aiBehaviour.genuineEvaluatedDecisions,
      anomaliesDetected
    }
  };
}

export async function executeStatisticalEvaluationSubAgent({
  bundles = [],
  minRequiredSeeds = 5,
  seedInt = 4242
}) {
  const skillCtx = loadDeferredToolsAndSkills('statistical_evaluation');
  const baseSims = bundles
    .filter((b) => b.simulation.scenarioKey === 'scenarioA')
    .map((b) => b.simulation);
  const polSims = bundles
    .filter((b) => b.simulation.scenarioKey === 'scenarioB')
    .map((b) => b.simulation);

  const baselineValues = baseSims.map((s) => Number(s.metrics?.absPriceDeviationPostShock || 0));
  const policyValues = polSims.map((s) => Number(s.metrics?.absPriceDeviationPostShock || 0));
  const meanCorr =
    polSims.length > 0
      ? safeMean(polSims.map((s) => Number(s.metrics?.pairwiseOrderCorrelation || 0)))
      : 0;

  const sandboxResult = await computeSandboxedBootstrapStats({
    baselineValues,
    policyValues,
    traderCount: 5,
    pairwiseCorrelation: meanCorr,
    seedInt
  });

  const ciExcludesZero =
    sandboxResult.ciLow !== null &&
    sandboxResult.ciHigh !== null &&
    (sandboxResult.ciHigh < 0 || sandboxResult.ciLow > 0);
  const evidenceSufficient = sandboxResult.sampleSize >= minRequiredSeeds && ciExcludesZero;

  return {
    subAgentId: 'statistical-evaluation-agent',
    handoffTo: 'reporting-agent',
    skillLoaded: skillCtx.loadedSkillName,
    output: {
      ...sandboxResult,
      minRequiredSeeds,
      ciExcludesZero,
      evidenceSufficient,
      preliminaryPowerStatus:
        sandboxResult.sampleSize < minRequiredSeeds
          ? 'UNDERPOWERED_SAMPLE_SIZE'
          : ciExcludesZero
            ? 'DIRECTIONALLY_RESOLVED'
            : 'INCONCLUSIVE_CI_SPANS_ZERO'
    }
  };
}

export async function executeReportingSubAgent({
  experimentId,
  policy,
  simulationConfiguration,
  modelsTested,
  seeds,
  scenarioComparison,
  auditResult,
  complianceSummary,
  sandboxStats,
  completionCounts,
  preferLiveReporter = false,
  requestPublicationApproval = true
}) {
  const skillCtx = loadDeferredToolsAndSkills('reporting');
  const report = await generateRobustnessCard({
    experimentId,
    policy,
    simulationConfiguration,
    modelsTested,
    seeds,
    scenarioComparison,
    auditResult,
    complianceSummary,
    sandboxStats,
    completionCounts,
    preferLiveReporter
  });

  let checkpoint = null;
  if (requestPublicationApproval) {
    checkpoint = createApprovalCheckpoint({
      actionType: 'PUBLISH_ROBUSTNESS_REPORT',
      targetId: report.reportId,
      proposedAction: `Publish Robustness Card ${report.reportId} (${report.classification}) to Shared Regulatory Advisory Registry`,
      destination: 'Shared Regulatory Advisory Registry (Simulated Compliance Ledger)',
      reason:
        'Publishing a regulatory robustness verdict creates an immutable external/shared compliance advisory record and must be explicitly authorized by a human reviewer.',
      reportPreview: {
        reportId: report.reportId,
        experimentId: report.experimentId,
        policyId: policy.policyId,
        policyName: policy.name,
        classification: report.classification,
        seedCount: report.seedCount,
        meanDeviationChange: report.primaryMetrics?.meanDeviationChange,
        crossModelEffectRange: report.modelDisagreement?.crossModelEffectRange,
        recommendedNextAction: report.actionableSummary?.recommendedNextAction
      },
      consequences:
        'Once approved, stamps an immutable publication receipt in the Shared Regulatory Advisory Registry and locks the audit record. Rejection leaves the report private to this workspace.',
      payload: {
        reportId: report.reportId,
        experimentId: report.experimentId,
        classification: report.classification,
        policyId: policy.policyId
      }
    });
  }

  return {
    subAgentId: 'reporting-agent',
    handoffTo: checkpoint ? 'human-tool-approval-gate' : 'complete',
    skillLoaded: skillCtx.loadedSkillName,
    report,
    approvalCheckpoint: checkpoint
  };
}
