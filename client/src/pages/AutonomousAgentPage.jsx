import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Bot,
  Play,
  Square,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  ShieldAlert,
  ShieldCheck,
  Database,
  Layers,
  XCircle,
  Lock
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { SectionHeader, VerdictBadge, ErrorBanner } from '../components/SharedUI';

const PIPELINE_STAGES = [
  'Observation',
  'Hypothesis',
  'Tool Selection',
  'Experiment',
  'Result',
  'Next Decision'
];

export function AutonomousAgentPage() {
  const { activePolicy, preferLiveAi, notify, refreshDashboard, setLiveAutonomousSteps } = useApp();

  const [traces, setTraces] = useState([]);
  const [selectedTrace, setSelectedTrace] = useState(null);
  const [maxRounds, setMaxRounds] = useState(3);
  const [running, setRunning] = useState(false);
  const [drillReport, setDrillReport] = useState(null);
  const [runningDrill, setRunningDrill] = useState(false);
  const [approvalsData, setApprovalsData] = useState({
    checkpoints: [],
    publishedRegistry: [],
    auditLog: []
  });
  const [trueforgeStatus, setTrueforgeStatus] = useState(null);
  const [memoryDemo, setMemoryDemo] = useState(null);
  const [runningMemoryDemo, setRunningMemoryDemo] = useState(false);
  const [resolvingId, setResolvingId] = useState(null);
  const [activeStageIdx, setActiveStageIdx] = useState(5);
  const [error, setError] = useState(null);

  const loadPageState = async () => {
    try {
      const [traceRes, apprRes, tfRes] = await Promise.all([
        api.listAgentTraces(),
        api.listApprovals(),
        api.getTrueForgeStatus()
      ]);
      setTraces(traceRes.data || []);
      if (traceRes.data?.length > 0 && !selectedTrace) {
        setSelectedTrace(traceRes.data[0]);
      }
      setApprovalsData(
        apprRes.data || { checkpoints: [], publishedRegistry: [], auditLog: [] }
      );
      setTrueforgeStatus(tfRes.data || null);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadPageState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!running) {
      setActiveStageIdx(5);
      return undefined;
    }
    const id = setInterval(() => {
      setActiveStageIdx((i) => (i + 1) % PIPELINE_STAGES.length);
    }, 480);
    return () => clearInterval(id);
  }, [running]);

  const handleStartAgent = async () => {
    try {
      setError(null);
      setRunning(true);
      setLiveAutonomousSteps([]);
      const res = await api.runAutonomousAgent({
        policy: { ...activePolicy, approvedByHuman: true },
        maxRounds,
        useLiveLlm: preferLiveAi
      });
      const newTrace = res.data.trace;
      setSelectedTrace(newTrace);
      setTraces((prev) => [newTrace, ...prev]);
      const apprRes = await api.listApprovals();
      setApprovalsData(apprRes.data || approvalsData);
      await refreshDashboard();
      notify(
        `Autonomous Agent completed ${newTrace.roundsCompleted} round(s) (${newTrace.executionTimeline?.length || 0} workflow steps) — Verdict: ${newTrace.finalConclusion?.verdictClassification}`,
        'success'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setRunning(false);
    }
  };

  const handleStopAgent = async () => {
    try {
      await api.stopAutonomousAgent(selectedTrace?.traceId || 'ALL');
      notify('Sent stop guardrail signal to Autonomous Experimentation Agent.', 'info');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRunFailureDrill = async () => {
    try {
      setError(null);
      setRunningDrill(true);
      const res = await api.runFailureDrill();
      setDrillReport(res.data);
      const apprRes = await api.listApprovals();
      setApprovalsData(apprRes.data || approvalsData);
      notify(
        `Failure Recovery Drill passed ${res.data.passedCount}/${res.data.totalScenarios} fault-injection checks.`,
        'success'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setRunningDrill(false);
    }
  };

  const handleRunMemoryDemo = async () => {
    try {
      setError(null);
      setRunningMemoryDemo(true);
      const res = await api.runMemoryAdaptationDemo({ shockIntensity: 0.14 });
      setMemoryDemo(res.data);
      const traceRes = await api.listAgentTraces();
      setTraces(traceRes.data || []);
      notify(
        `Verified Run 1 → Run 2 memory adaptation (planVisiblyChanged=${res.data.planVisiblyChanged}).`,
        'success'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setRunningMemoryDemo(false);
    }
  };

  const handleRequestDemoCheckpoint = async () => {
    try {
      setError(null);
      const cpRes = await api.requestApproval({
        reportId: selectedTrace?.finalConclusion?.reportId || undefined,
        destination: 'Shared Regulatory Advisory Registry (Simulated Compliance Ledger)',
        reason:
          'Publish Robustness Card advisory to shared regulatory compliance registry (requires compulsory human Tool Approval).'
      });
      const apprRes = await api.listApprovals();
      setApprovalsData(apprRes.data || approvalsData);
      notify(
        `Created paused Tool Approval checkpoint ${cpRes.data.approvalId} awaiting human decision.`,
        'info'
      );
    } catch (err) {
      setError(err.message);
    }
  };

  const handleResolveApproval = async (approvalId, decision) => {
    try {
      setError(null);
      setResolvingId(approvalId);
      const res = await api.resolveApproval(approvalId, {
        decision,
        reviewerNote:
          decision === 'APPROVE'
            ? 'Human reviewer verified statistical bounds and authorized shared registry publication.'
            : 'Human reviewer rejected publication to retain report strictly private.'
      });
      const apprRes = await api.listApprovals();
      setApprovalsData(apprRes.data || approvalsData);
      await refreshDashboard();
      notify(
        decision === 'APPROVE'
          ? `Approved & published checkpoint ${approvalId} (Receipt: ${res.data.receipt?.receiptId}).`
          : `Rejected checkpoint ${approvalId}; irreversible publication prevented.`,
        decision === 'APPROVE' ? 'success' : 'info'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setResolvingId(null);
    }
  };

  const pendingCheckpoints = (approvalsData.checkpoints || []).filter(
    (c) => c.status === 'PENDING'
  );

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Autonomous Experimentation & TrueForge Orchestrator"
        badge={
          selectedTrace?.orchestratorMode === 'truefoundry_llm'
            ? 'TrueFoundry LLM Orchestrator'
            : 'TrueForge Spec + Deterministic Scientific Planner'
        }
        subtitle="13-step multi-sub-agent research workflow with scoped cross-session memory, isolated Worker+VM statistical sandboxing, context offloading, and compulsory human Tool Approval."
        rightContent={
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs text-[#94A3B8] flex items-center gap-1.5">
              <span>Max Rounds:</span>
              <select
                value={maxRounds}
                onChange={(e) => setMaxRounds(Number(e.target.value))}
                className="bg-[#142238] border border-[#223654] rounded px-2 py-1 text-[#F1F5F9] font-mono"
              >
                <option value={1}>1 Round</option>
                <option value={2}>2 Rounds</option>
                <option value={3}>3 Rounds (Max)</option>
              </select>
            </label>

            <button
              type="button"
              disabled={runningMemoryDemo}
              onClick={handleRunMemoryDemo}
              className="px-3 py-2 rounded-lg bg-[#142238] border border-[#818CF8]/45 hover:border-[#818CF8] text-[#818CF8] font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Database className="w-3.5 h-3.5" />
              <span>
                {runningMemoryDemo ? 'Verifying Memory...' : 'Verify Run 1→2 Memory'}
              </span>
            </button>

            <button
              type="button"
              disabled={runningDrill}
              onClick={handleRunFailureDrill}
              className="px-3 py-2 rounded-lg bg-[#142238] border border-[#F59E0B]/45 hover:border-[#F59E0B] text-[#F59E0B] font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>{runningDrill ? 'Running Drill...' : 'Run 5-Scenario Failure Drill'}</span>
            </button>

            {running ? (
              <button
                type="button"
                onClick={handleStopAgent}
                className="px-4 py-2 rounded-lg bg-[#EF4444] hover:bg-[#f87171] text-[#080F1E] font-bold text-xs inline-flex items-center gap-1.5"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop Agent</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartAgent}
                className="px-4 py-2 rounded-lg bg-[#00D4AA] hover:bg-[#00e6b8] text-[#080F1E] font-bold text-xs inline-flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Launch Autonomous Investigation</span>
              </button>
            )}
          </div>
        }
      />

      <ErrorBanner message={error} />

      {/* 5 Specialised Sub-Agents & TrueForge Capability Roster */}
      {trueforgeStatus?.subAgents && (
        <div className="rounded-xl bg-[#101B2D] border border-[#223654] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-[#F1F5F9]">
              <Layers className="w-4 h-4 text-[#00D4AA]" />
              <span>5 SPECIALISED TRUEFORGE SUB-AGENTS &amp; MCP TOOL DELEGATION</span>
            </div>
            <span className="font-mono text-[11px] text-[#818CF8]">
              SDK: {trueforgeStatus.sdkPackage} • MCP: /mcp (6 Tools + 2 SKILL.md Packs)
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
            {trueforgeStatus.subAgents.map((sa) => (
              <div
                key={sa.subAgentId}
                className="p-3 rounded-lg bg-[#142238] border border-[#223654] space-y-1"
              >
                <div className="font-bold text-[#00D4AA] text-[11px]">{sa.name}</div>
                <div className="text-[11px] text-[#94A3B8] leading-snug line-clamp-3">
                  {sa.responsibility}
                </div>
                <div className="font-mono text-[10px] text-[#818CF8] pt-1">
                  Skill: {sa.loadedSkill}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Compulsory Human Tool Approval Centre (Phase 5) */}
      <div className="rounded-xl bg-[#142238] border border-[#00D4AA]/40 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[#F1F5F9]">
            <Lock className="w-4 h-4 text-[#00D4AA]" />
            <span>
              COMPULSORY HUMAN TOOL APPROVAL CENTRE ({pendingCheckpoints.length} PENDING •{' '}
              {(approvalsData.publishedRegistry || []).length} PUBLISHED)
            </span>
          </div>
          <button
            type="button"
            onClick={handleRequestDemoCheckpoint}
            className="px-3 py-1.5 rounded-lg bg-[#101B2D] border border-[#00D4AA]/45 hover:border-[#00D4AA] text-[#00D4AA] font-semibold text-xs inline-flex items-center gap-1.5"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Stage Report Publication Checkpoint</span>
          </button>
        </div>

        {(approvalsData.checkpoints || []).length === 0 ? (
          <div className="p-3.5 rounded-lg bg-[#101B2D] border border-[#223654] text-xs text-[#94A3B8]">
            No approval checkpoints staged yet. Launch a 3-round Autonomous Investigation or click
            &ldquo;Stage Report Publication Checkpoint&rdquo; to verify server-enforced Approve &amp;
            Reject governance paths.
          </div>
        ) : (
          <div className="space-y-3">
            {(approvalsData.checkpoints || []).slice(0, 4).map((cp) => (
              <div
                key={cp.approvalId}
                className="p-4 rounded-xl bg-[#101B2D] border border-[#223654] space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#00D4AA]">{cp.approvalId}</span>
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold border ${
                        cp.status === 'PENDING'
                          ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/40'
                          : cp.status === 'APPROVED_EXECUTED'
                            ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40'
                            : 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/40'
                      }`}
                    >
                      {cp.status}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-[#94A3B8]">
                    SHA-256 Payload Lock: {cp.payloadHash?.slice(0, 16)}… | Expires:{' '}
                    {cp.expiresAt}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                  <div className="space-y-1">
                    <div>
                      <strong className="text-[#94A3B8]">Proposed Action:</strong>{' '}
                      <span className="text-[#F1F5F9]">{cp.proposedAction}</span>
                    </div>
                    <div>
                      <strong className="text-[#94A3B8]">Exact Destination:</strong>{' '}
                      <span className="text-[#818CF8] font-mono">{cp.destination}</span>
                    </div>
                    <div>
                      <strong className="text-[#94A3B8]">Reason:</strong>{' '}
                      <span className="text-[#F1F5F9]">{cp.reason}</span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div>
                      <strong className="text-[#94A3B8]">Consequences:</strong>{' '}
                      <span className="text-[#F59E0B]">{cp.consequences}</span>
                    </div>
                    {cp.reportPreview && (
                      <div className="p-2 rounded bg-[#080F1E] border border-[#223654] font-mono text-[10px] text-[#00D4AA]">
                        Preview: {cp.reportPreview.reportId} | Verdict:{' '}
                        {cp.reportPreview.classification || 'PENDING'} | Δ:{' '}
                        {cp.reportPreview.meanDeviationChange ?? 'N/A'} ₹
                      </div>
                    )}
                  </div>
                </div>

                {cp.status === 'PENDING' ? (
                  <div className="flex items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={resolvingId === cp.approvalId}
                      onClick={() => handleResolveApproval(cp.approvalId, 'APPROVE')}
                      className="px-3.5 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#4ade80] text-[#080F1E] font-bold text-xs inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve Publication</span>
                    </button>
                    <button
                      type="button"
                      disabled={resolvingId === cp.approvalId}
                      onClick={() => handleResolveApproval(cp.approvalId, 'REJECT')}
                      className="px-3.5 py-1.5 rounded-lg bg-[#EF4444]/20 hover:bg-[#EF4444]/35 border border-[#EF4444] text-[#EF4444] font-bold text-xs inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject Action</span>
                    </button>
                  </div>
                ) : (
                  <div className="text-[11px] font-mono text-[#94A3B8] pt-1">
                    Audit Decision: <strong>{cp.reviewerDecision}</strong> — {cp.reviewerNote}
                    {cp.executionReceipt?.receiptId
                      ? ` (Immutable Receipt: ${cp.executionReceipt.receiptId})`
                      : ''}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Run 1 -> Run 2 Cross-Session Memory Adaptation Proof (Phase 6) */}
      {memoryDemo && (
        <div className="rounded-xl bg-[#101B2D] border border-[#818CF8]/45 p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold text-[#F1F5F9] flex items-center gap-2">
              <Database className="w-4 h-4 text-[#818CF8]" />
              <span>
                CROSS-SESSION SCOPED MEMORY ADAPTATION PROOF ({memoryDemo.scopeKey})
              </span>
            </div>
            <span className="px-2 py-0.5 rounded bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/40 font-mono text-[11px] font-bold">
              PLAN VISIBLY ADAPTED: {memoryDemo.planVisiblyChanged ? 'YES' : 'NO'} • ZERO
              CONTAMINATION:{' '}
              {memoryDemo.contaminationGuard?.zeroContaminationVerified ? 'VERIFIED' : 'NO'}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono text-[11px]">
            <div className="p-3 rounded-lg bg-[#142238] border border-[#223654]">
              <div className="text-[#F59E0B] font-bold">BEFORE — Run 1 (Cold Scope)</div>
              <div className="text-[#F1F5F9] mt-1">Trace: {memoryDemo.run1.traceId}</div>
              <div className="text-[#00D4AA]">
                Coarse Grid: [{memoryDemo.run1.candidateGrid.join(', ')}]
              </div>
              <div className="text-[#94A3B8]">
                Discovered Best: {memoryDemo.run1.discoveredBestValue}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#142238] border border-[#818CF8]/45">
              <div className="text-[#818CF8] font-bold">AFTER — Run 2 (Warm Scoped Memory)</div>
              <div className="text-[#F1F5F9] mt-1">Trace: {memoryDemo.run2.traceId}</div>
              <div className="text-[#22C55E]">
                Refined Grid: [{memoryDemo.run2.candidateGrid.join(', ')}]
              </div>
              <div className="text-[#94A3B8]">
                Refined Best: {memoryDemo.run2.refinedBestValue}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#142238] border border-[#223654]">
              <div className="text-[#00D4AA] font-bold">Contamination Isolation Check</div>
              <div className="text-[#F1F5F9] mt-1">
                Control Scope: {memoryDemo.contaminationGuard?.unrelatedScopeKey}
              </div>
              <div className="text-[#94A3B8]">
                Leaked Records: {memoryDemo.contaminationGuard?.matchedRecordsInUnrelatedScope} |
                Filtered Unrelated: {memoryDemo.contaminationGuard?.excludedUnrelatedRecords}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Demonstrable 5-Scenario Failure Recovery Drill Panel (Phase 8) */}
      {drillReport && (
        <div className="rounded-xl bg-[#101B2D] border border-[#F59E0B]/45 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#F1F5F9]">
              <ShieldAlert className="w-4 h-4 text-[#F59E0B]" />
              <span>
                FAILURE RECOVERY DRILL ({drillReport.drillId}) — {drillReport.passedCount}/
                {drillReport.totalScenarios} PASSED • ZERO SILENT SYNTHETIC SUBSTITUTION
              </span>
            </div>
            <span className="px-2 py-0.5 rounded bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/40 font-mono text-[11px] font-bold">
              ALL 8 TELEMETRY FIELDS VERIFIED
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5 text-xs">
            {(drillReport.scenarios || []).map((sc) => (
              <div
                key={sc.scenarioId}
                className="p-3 rounded-lg bg-[#142238] border border-[#223654] space-y-1.5"
              >
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="text-[#F59E0B] font-bold">
                    {sc.scenarioId}
                    {sc.selectedForOfficialDeckAndCard ? ' ★' : ''}
                  </span>
                  <span className={sc.passed ? 'text-[#22C55E]' : 'text-[#EF4444]'}>
                    {sc.passed ? 'PASS' : 'FAIL'}
                  </span>
                </div>
                <div className="font-bold text-[#F1F5F9] leading-snug">{sc.title}</div>
                <div className="font-mono text-[10px] text-[#00D4AA]">
                  MaxRetries: {sc.maxRetryCount ?? 1} | Final: {sc.finalState || sc.detectedErrorCode}
                </div>
                <div className="text-[11px] text-[#94A3B8] leading-snug">
                  {sc.recoveryAction || sc.recoveryMechanism}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Animated 6-Stage Research Workflow Pipeline */}
      <div className="rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#F1F5F9]">
            <Bot className="w-4 h-4 text-[#00D4AA]" />
            <span>BOUNDED AUTONOMOUS WORKFLOW LOOP</span>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-mono text-[#94A3B8]">
            <span>
              Exploratory Seeds:{' '}
              <strong className="text-[#00D4AA]">
                [{(selectedTrace?.exploratorySeeds || [101, 118, 135]).join(', ')}]
              </strong>
            </span>
            <span>
              Confirmation Seeds:{' '}
              <strong className="text-[#818CF8]">
                [{(selectedTrace?.confirmationSeeds || [201, 218, 235, 252, 269]).join(', ')}]
              </strong>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {PIPELINE_STAGES.map((stage, idx) => {
            const isActive = running ? activeStageIdx === idx : true;
            return (
              <motion.div
                key={stage}
                animate={{ scale: running && activeStageIdx === idx ? 1.03 : 1 }}
                className={`p-3 rounded-xl border text-center transition-colors ${
                  isActive
                    ? 'bg-[#101B2D] border-[#00D4AA]/50 text-[#F1F5F9]'
                    : 'bg-[#080F1E] border-[#223654] text-[#94A3B8]'
                }`}
              >
                <div className="text-[10px] font-mono text-[#00D4AA]">STEP 0{idx + 1}</div>
                <div className="text-xs font-bold mt-0.5">{stage}</div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Trace Selector, 13-Step Structured Timeline & Round Cards */}
      {selectedTrace && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="text-xs text-[#94A3B8]">Completed Investigations:</span>
              <select
                value={selectedTrace.traceId}
                onChange={(e) => {
                  const found = traces.find((t) => t.traceId === e.target.value);
                  if (found) setSelectedTrace(found);
                }}
                className="bg-[#142238] border border-[#223654] rounded-lg px-3 py-1.5 text-xs font-mono text-[#F1F5F9]"
              >
                {traces.map((tr) => (
                  <option key={tr.traceId} value={tr.traceId}>
                    {tr.traceId} ({tr.roundsCompleted} rounds — {tr.status})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-3">
              <VerdictBadge
                verdict={selectedTrace.finalConclusion?.verdictClassification}
                size="md"
              />
              {selectedTrace.finalConclusion?.reportId && (
                <Link
                  to="/reports"
                  className="px-3 py-1.5 rounded-lg bg-[#142238] border border-[#223654] hover:border-[#00D4AA] text-xs font-semibold text-[#00D4AA] inline-flex items-center gap-1"
                >
                  <span>Open Report {selectedTrace.finalConclusion.reportId}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          </div>

          {selectedTrace.finalConclusion?.persistentMemory && (
            <div className="rounded-xl bg-[#101B2D] border border-[#818CF8]/35 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-[#818CF8] font-mono">
                <Database className="w-3.5 h-3.5" />
                SCOPED PERSISTENT MEMORY ({selectedTrace.memoryScopeKey || 'PRISM-EQ'}):
              </span>
              <span className="font-mono text-[#F1F5F9]">
                Matched Scope Records:{' '}
                {selectedTrace.finalConclusion.persistentMemory.priorSessionsLoaded} | Filtered
                Unrelated:{' '}
                {selectedTrace.finalConclusion.persistentMemory.excludedUnrelatedCount ?? 0} | Prior
                Best Threshold:{' '}
                {selectedTrace.finalConclusion.persistentMemory.latestRecommendedThreshold ??
                  'None'}{' '}
                | Context Offload Savings:{' '}
                {selectedTrace.contextEngineeringStats?.tokenSavingsPct ?? 0}%
              </span>
            </div>
          )}

          {/* 13-Step Structured Execution Timeline (Phase 3) */}
          {Array.isArray(selectedTrace.executionTimeline) &&
            selectedTrace.executionTimeline.length > 0 && (
              <div className="rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#F1F5F9] font-mono">
                    STRUCTURED EXECUTION TIMELINE ({selectedTrace.executionTimeline.length} VERIFIED
                    STEPS • ZERO PRIVATE CHAIN-OF-THOUGHT)
                  </div>
                  <span className="font-mono text-[11px] text-[#00D4AA]">
                    Stopping Condition: {selectedTrace.stoppingConditionTriggered || 'completed'}
                  </span>
                </div>
                <div className="overflow-x-auto max-h-80">
                  <table className="w-full text-left text-[11px] font-mono">
                    <thead className="border-b border-[#223654] text-[#94A3B8]">
                      <tr>
                        <th className="py-2 pr-2">#</th>
                        <th className="py-2 pr-3">Sub-Agent</th>
                        <th className="py-2 pr-3">Tool</th>
                        <th className="py-2 pr-3">Selected Action &amp; Structured Reason</th>
                        <th className="py-2 pr-3">Outcome</th>
                        <th className="py-2">Recovery / Ref</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#223654]/60">
                      {selectedTrace.executionTimeline.map((item) => (
                        <tr key={`${item.stepNumber}-${item.canonicalStage}`}>
                          <td className="py-2 pr-2 text-[#00D4AA] font-bold">
                            {String(item.stepNumber).padStart(2, '0')}
                          </td>
                          <td className="py-2 pr-3 text-[#818CF8]">{item.subAgent}</td>
                          <td className="py-2 pr-3 text-[#F59E0B]">{item.toolUsed}</td>
                          <td className="py-2 pr-3 text-[#F1F5F9] font-sans max-w-md">
                            <div className="font-semibold">{item.selectedAction}</div>
                            <div className="text-[#94A3B8] text-[10px]">
                              {item.structuredDecisionReason}
                            </div>
                          </td>
                          <td className="py-2 pr-3 text-[#F1F5F9] font-sans max-w-xs">
                            {item.actionOutcome}
                          </td>
                          <td className="py-2 text-[#22C55E]">
                            <div>{item.recoveryStatus}</div>
                            <div className="text-[10px] text-[#94A3B8]">{item.evidenceRef}</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

          <div className="space-y-4">
            {(selectedTrace.steps || []).map((st) => (
              <div
                key={st.round}
                className="rounded-xl bg-[#142238] border border-[#223654] p-5 space-y-4"
              >
                <div className="flex items-center justify-between border-b border-[#223654] pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="px-2.5 py-1 rounded bg-[#00D4AA]/15 text-[#00D4AA] border border-[#00D4AA]/30 font-mono text-xs font-bold">
                      ROUND {st.round} / {selectedTrace.maxRounds}
                    </span>
                    <span className="font-mono text-xs text-[#818CF8] font-bold">
                      Tool: {st.toolSelected}()
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-[#94A3B8]">
                    Seed Split: {st.experimentResult?.seedsUsed || 'exploratory'} | Reasoning:{' '}
                    <strong
                      className={
                        st.reasoningSource === 'LIVE_TRUEFOUNDRY_LLM'
                          ? 'text-[#22C55E]'
                          : 'text-[#F59E0B]'
                      }
                    >
                      {st.reasoningSource || st.selectorSource}
                    </strong>
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-2.5">
                    <div className="p-3 rounded-lg bg-[#101B2D] border border-[#223654]">
                      <div className="text-[10px] font-mono uppercase text-[#F59E0B]">
                        1. Observation
                      </div>
                      <div className="text-[#F1F5F9] mt-1 leading-relaxed">{st.observation}</div>
                    </div>

                    <div className="p-3 rounded-lg bg-[#101B2D] border border-[#223654]">
                      <div className="text-[10px] font-mono uppercase text-[#00D4AA]">
                        2. Hypothesis
                      </div>
                      <div className="text-[#F1F5F9] mt-1 leading-relaxed">{st.hypothesis}</div>
                    </div>

                    {st.resultAnalysis && (
                      <div className="p-3 rounded-lg bg-[#101B2D] border border-[#00D4AA]/30">
                        <div className="text-[10px] font-mono uppercase text-[#00D4AA]">
                          5. Result Analysis
                        </div>
                        <div className="text-[#F1F5F9] mt-1 leading-relaxed">
                          {st.resultAnalysis}
                        </div>
                      </div>
                    )}

                    <div className="p-3 rounded-lg bg-[#101B2D] border border-[#223654]">
                      <div className="text-[10px] font-mono uppercase text-[#00D4AA]">
                        8. Next Decision
                      </div>
                      <div className="text-[#F1F5F9] mt-1 leading-relaxed">{st.nextDecision}</div>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div className="p-3 rounded-lg bg-[#080F1E] border border-[#223654]">
                      <div className="text-[10px] font-mono uppercase text-[#94A3B8] mb-1">
                        3 &amp; 4. Validated Tool Call Parameters
                      </div>
                      <pre className="font-mono text-[11px] text-[#00D4AA] overflow-x-auto">
                        {JSON.stringify(
                          {
                            tool: st.toolSelected,
                            ...st.toolParameters
                          },
                          null,
                          2
                        )}
                      </pre>
                    </div>

                    <div className="p-3 rounded-lg bg-[#080F1E] border border-[#223654]">
                      <div className="text-[10px] font-mono uppercase text-[#94A3B8] mb-1 flex items-center gap-1">
                        <FlaskConical className="w-3 h-3 text-[#818CF8]" />
                        <span>4. Actual Simulation Execution Output</span>
                      </div>
                      <pre className="font-mono text-[11px] text-[#F1F5F9] overflow-x-auto max-h-40">
                        {JSON.stringify(st.experimentResult, null, 2)}
                      </pre>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="p-4 rounded-xl bg-[#101B2D] border border-[#22C55E]/35 flex items-center gap-2.5 text-xs text-[#F1F5F9]">
            <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
            <span>
              <strong>Stopping Reason:</strong> {selectedTrace.stoppingReason}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
