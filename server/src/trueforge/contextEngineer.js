import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SKILLS_ROOT = path.resolve(__dirname, '../../../skills');

// Phase 6 — Context Engineering Module
// Implements:
// 1. Large-Result Offloading (stores heavy raw tick/order tables outside LLM context with evidenceRef pointers)
// 2. Context Compaction with Mandatory Critical-Failure Pinning (never hides failures/violations)
// 3. On-Demand Deferred SKILL.md & Scoped Tool Schema Loading

const offloadedArtifacts = new Map();

const ALL_TOOL_SCHEMAS = {
  generate_synthetic_scenario: {
    name: 'generate_synthetic_scenario',
    phase: ['planning', 'microstructure_diagnosis'],
    description: 'Generate matched seeded exogenous shock & trader portfolio scenario specifications.'
  },
  execute_market_simulation: {
    name: 'execute_market_simulation',
    phase: ['execution', 'microstructure_diagnosis'],
    description: 'Execute conserved integer-paise limit-order & call-auction simulation runs.'
  },
  validate_policy_compliance: {
    name: 'validate_policy_compliance',
    phase: ['compliance', 'execution'],
    description: 'Audit simulation orders, halt invariants, rejected actions, and policy compliance.'
  },
  evaluate_statistical_robustness: {
    name: 'evaluate_statistical_robustness',
    phase: ['statistical_evaluation'],
    description: 'Compute sandboxed paired bootstrap 95% CIs, N_eff, variance decomposition & verdict.'
  },
  query_experiment_memory: {
    name: 'query_experiment_memory',
    phase: ['planning'],
    description: 'Retrieve namespace-scoped cross-session experimental discoveries without contamination.'
  },
  request_report_publication: {
    name: 'request_report_publication',
    phase: ['reporting'],
    requiresToolApproval: true,
    description: 'Pause execution and request human Tool Approval before publishing Robustness Card.'
  }
};

export function offloadLargeToolResult({
  toolName,
  experimentId,
  rawPayload,
  byteThreshold = 1800
}) {
  const serialized = JSON.stringify(rawPayload ?? {});
  const rawBytes = Buffer.byteLength(serialized, 'utf8');
  const digest = crypto.createHash('sha256').update(serialized).digest('hex').slice(0, 12);
  const artifactRef = `ART-${experimentId || 'SESSION'}-${digest}`;

  if (rawBytes <= byteThreshold) {
    return {
      offloaded: false,
      artifactRef,
      rawBytes,
      compactedBytes: rawBytes,
      tokenSavingsPct: 0,
      contextSummary: rawPayload
    };
  }

  offloadedArtifacts.set(artifactRef, {
    artifactRef,
    toolName,
    experimentId,
    storedAt: new Date().toISOString(),
    rawBytes,
    rawPayload
  });

  // Build concise, evidence-preserving summary keeping critical failures & key metrics
  const summary = extractKeySummaryWithFailures(rawPayload, artifactRef);
  const compactedSerialized = JSON.stringify(summary);
  const compactedBytes = Buffer.byteLength(compactedSerialized, 'utf8');
  const savings = Math.max(0, Math.round(((rawBytes - compactedBytes) / rawBytes) * 1000) / 10);

  return {
    offloaded: true,
    artifactRef,
    rawBytes,
    compactedBytes,
    estimatedRawTokens: Math.ceil(rawBytes / 4),
    estimatedCompactedTokens: Math.ceil(compactedBytes / 4),
    tokenSavingsPct: savings,
    contextSummary: summary
  };
}

function extractKeySummaryWithFailures(raw, artifactRef) {
  if (!raw || typeof raw !== 'object') {
    return { evidenceRef: artifactRef, preview: String(raw).slice(0, 300) };
  }

  // Extract critical failures/warnings so offloading NEVER hides anomalies
  const criticalAlerts = [];
  if (Array.isArray(raw.events)) {
    for (const ev of raw.events) {
      if (
        ev.severity === 'critical' ||
        ev.eventType === 'ORDER_REJECTED' ||
        ev.eventType === 'HALT_TRIGGERED' ||
        ev.eventType === 'PRE_HALT_PRESSURE'
      ) {
        criticalAlerts.push({
          tick: ev.tick,
          eventType: ev.eventType,
          message: ev.message
        });
      }
    }
  }

  if (Array.isArray(raw.bundles)) {
    for (const b of raw.bundles) {
      const sim = b.simulation || {};
      if (sim.conservationAudit && !sim.conservationAudit.verified) {
        criticalAlerts.push({
          simulationId: sim.simulationId,
          eventType: 'CONSERVATION_BREACH',
          message: 'Cash or share conservation check failed'
        });
      }
      for (const d of b.decisions || []) {
        if (d.executionOutcome?.startsWith('rejected') || d.source === 'live_failure_safe_hold') {
          criticalAlerts.push({
            simulationId: sim.simulationId,
            tick: d.tick,
            traderId: d.traderId,
            eventType: d.source === 'live_failure_safe_hold' ? 'LIVE_FAILURE_HOLD' : 'ORDER_REJECTED',
            outcome: d.executionOutcome || d.decisionSummary
          });
        }
      }
    }
  }

  return {
    evidenceRef: artifactRef,
    offloadNotice: 'Full tick/order tables offloaded to artifact store; retrieve by evidenceRef.',
    simulationId: raw.simulation?.simulationId || raw.experimentId || null,
    metrics: raw.simulation?.metrics || raw.summaryMetrics || null,
    scenarioSummariesCompact: raw.scenarioSummaries
      ? Object.fromEntries(
          Object.entries(raw.scenarioSummaries).map(([k, v]) => [
            k,
            {
              primaryMetrics: v.primaryMetrics
                ? {
                    meanAbsPriceDeviation: v.primaryMetrics.meanAbsPriceDeviation,
                    meanRetailInvestorPnl: v.primaryMetrics.meanRetailInvestorPnl
                  }
                : null,
              secondaryMetrics: v.secondaryMetrics || null
            }
          ])
        )
      : undefined,
    pairedComparisons: raw.pairedComparisons || undefined,
    criticalFailuresAndAlertsCount: criticalAlerts.length,
    pinnedCriticalAlerts: criticalAlerts.slice(0, 25)
  };
}

export function getOffloadedArtifact(artifactRef) {
  return offloadedArtifacts.get(artifactRef) || null;
}

export function compactAgentHistory({
  historyEntries = [],
  keepRecentCount = 2
}) {
  const rawBytes = Buffer.byteLength(JSON.stringify(historyEntries), 'utf8');
  if (historyEntries.length <= keepRecentCount) {
    return {
      compacted: false,
      rawBytes,
      compactedBytes: rawBytes,
      pinnedFailuresCount: countFailuresInEntries(historyEntries),
      entries: historyEntries
    };
  }

  const older = historyEntries.slice(0, historyEntries.length - keepRecentCount);
  const recent = historyEntries.slice(-keepRecentCount);

  // Pin every failure, anomaly, timeout, or compliance violation verbatim from older turns
  const pinnedFailures = [];
  const olderDigestLines = [];

  for (const item of older) {
    olderDigestLines.push(
      `[Step ${item.stepNumber || item.round || '?'} | ${item.tool || item.subAgent || 'step'}] ${item.summary || item.resultAnalysis || item.actionOutcome || ''} (Ref: ${item.evidenceRef || 'inline'})`
    );
    if (item.isFailure || item.recoveryTriggered || (item.criticalAlerts && item.criticalAlerts.length > 0)) {
      pinnedFailures.push({
        stepNumber: item.stepNumber || item.round,
        failureCode: item.failureCode || 'CRITICAL_ALERT',
        detail: item.failureDetail || item.summary || JSON.stringify(item.criticalAlerts)
      });
    }
  }

  const compactedPacket = [
    {
      role: 'compacted_history_digest',
      compactedTurnCount: older.length,
      digest: olderDigestLines,
      pinnedCriticalFailures: pinnedFailures
    },
    ...recent
  ];

  const compactedBytes = Buffer.byteLength(JSON.stringify(compactedPacket), 'utf8');
  return {
    compacted: true,
    rawBytes,
    compactedBytes,
    compressionRatioPct:
      rawBytes > 0 ? Math.max(0, Math.round(((rawBytes - compactedBytes) / rawBytes) * 1000) / 10) : 0,
    pinnedFailuresCount: pinnedFailures.length + countFailuresInEntries(recent),
    entries: compactedPacket
  };
}

function countFailuresInEntries(entries) {
  let c = 0;
  for (const item of entries || []) {
    if (item.isFailure || item.recoveryTriggered || (item.criticalAlerts && item.criticalAlerts.length > 0)) {
      c += 1;
    }
  }
  return c;
}

export function loadDeferredToolsAndSkills(activePhase = 'planning') {
  const deferredTools = Object.values(ALL_TOOL_SCHEMAS).filter((t) =>
    t.phase.includes(activePhase)
  );
  const deferredToolCount = Object.keys(ALL_TOOL_SCHEMAS).length - deferredTools.length;

  let loadedSkillName = null;
  let skillExcerpt = null;

  if (activePhase === 'planning' || activePhase === 'statistical_evaluation' || activePhase === 'reporting') {
    loadedSkillName = 'regulatory-robustness-audit';
  } else if (activePhase === 'microstructure_diagnosis' || activePhase === 'execution' || activePhase === 'compliance') {
    loadedSkillName = 'circuit-breaker-microstructure';
  }

  if (loadedSkillName) {
    const skillPath = path.join(SKILLS_ROOT, loadedSkillName, 'SKILL.md');
    if (fs.existsSync(skillPath)) {
      const content = fs.readFileSync(skillPath, 'utf8');
      skillExcerpt = content.slice(0, 1200);
    }
  }

  return {
    activePhase,
    loadedSkillName,
    skillLoadedOnDemand: Boolean(skillExcerpt),
    skillInstructionPack: skillExcerpt,
    activeToolSchemas: deferredTools,
    deferredUnloadedToolCount: deferredToolCount
  };
}
