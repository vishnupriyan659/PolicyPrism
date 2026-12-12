import React, { useState, useEffect } from 'react';
import {
  Printer,
  Download,
  FileJson,
  FileSpreadsheet,
  ShieldCheck,
  AlertTriangle,
  Lock,
  CheckCircle2
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';
import { SectionHeader, VerdictBadge, MetricCard, ErrorBanner } from '../components/SharedUI';

export function RobustnessReportsPage() {
  const { notify } = useApp();
  const [reports, setReports] = useState([]);
  const [selectedReport, setSelectedReport] = useState(null);
  const [stagedCheckpoint, setStagedCheckpoint] = useState(null);
  const [stagingApproval, setStagingApproval] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    api
      .listReports()
      .then((res) => {
        const list = res.data || [];
        setReports(list);
        if (list.length > 0) setSelectedReport(list[0]);
      })
      .catch((err) => setError(err.message));
  }, []);

  const handleOpenPrintablePdf = () => {
    if (!selectedReport) return;
    const url = api.getReportExportUrl(selectedReport.reportId, 'html');
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleDownloadFormat = (format) => {
    if (!selectedReport) return;
    const url = api.getReportExportUrl(selectedReport.reportId, format);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleRequestPublicationApproval = async () => {
    if (!selectedReport) return;
    try {
      setError(null);
      setStagingApproval(true);
      const res = await api.requestApproval({
        reportId: selectedReport.reportId,
        destination: 'Shared Regulatory Advisory Registry (Simulated Compliance Ledger)',
        reason: `Publish Robustness Card ${selectedReport.reportId} (${selectedReport.classification}) after human verification.`
      });
      setStagedCheckpoint(res.data);
      notify(
        `Paused for compulsory human Tool Approval (${res.data.approvalId}). Review in Approval Centre.`,
        'info'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setStagingApproval(false);
    }
  };

  const act = selectedReport?.actionableSummary || {};
  const compMethod = selectedReport?.compositeScoreMethodology || {};

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Regulatory Robustness Cards (<2-Min Actionable Brief)"
        badge={selectedReport?.reportId || 'Evidence Dossier'}
        subtitle="12-field regulatory decision dossier with cited empirical evidence, 95% paired bootstrap confidence intervals, policy compliance checks, vulnerable regime ranking, and compulsory human publication approval."
        rightContent={
          selectedReport && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedReport.reportId}
                onChange={(e) => {
                  const found = reports.find((r) => r.reportId === e.target.value);
                  if (found) {
                    setSelectedReport(found);
                    setStagedCheckpoint(null);
                  }
                }}
                className="bg-[#142238] border border-[#223654] rounded-lg px-2.5 py-1.5 text-xs font-mono text-[#F1F5F9]"
              >
                {reports.map((r) => (
                  <option key={r.reportId} value={r.reportId}>
                    {r.reportId} ({r.classification})
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={stagingApproval}
                onClick={handleRequestPublicationApproval}
                className="px-3 py-1.5 rounded-lg bg-[#142238] border border-[#818CF8]/50 hover:border-[#818CF8] text-[#818CF8] font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {stagingApproval ? 'Staging...' : 'Request Approval to Publish'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleOpenPrintablePdf}
                className="px-3 py-1.5 rounded-lg bg-[#00D4AA] hover:bg-[#00e6b8] text-[#080F1E] font-bold text-xs inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / PDF</span>
              </button>

              <button
                type="button"
                onClick={() => handleDownloadFormat('csv')}
                className="px-3 py-1.5 rounded-lg bg-[#142238] border border-[#223654] hover:border-[#00D4AA] text-xs font-semibold text-[#F1F5F9] inline-flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#00D4AA]" />
                <span>CSV</span>
              </button>

              <button
                type="button"
                onClick={() => handleDownloadFormat('json')}
                className="px-3 py-1.5 rounded-lg bg-[#142238] border border-[#223654] hover:border-[#818CF8] text-xs font-semibold text-[#F1F5F9] inline-flex items-center gap-1.5"
              >
                <FileJson className="w-3.5 h-3.5 text-[#818CF8]" />
                <span>JSON</span>
              </button>
            </div>
          )
        }
      />

      <ErrorBanner message={error} />

      {stagedCheckpoint && (
        <div className="rounded-xl bg-[#101B2D] border border-[#818CF8]/50 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[#F1F5F9]">
            <CheckCircle2 className="w-4 h-4 text-[#00D4AA]" />
            <span>
              Paused publication checkpoint{' '}
              <strong className="font-mono text-[#00D4AA]">{stagedCheckpoint.approvalId}</strong>{' '}
              created for destination{' '}
              <strong className="text-[#818CF8]">{stagedCheckpoint.destination}</strong>.
            </span>
          </div>
          <Link
            to="/autonomous"
            className="px-3 py-1.5 rounded-lg bg-[#00D4AA] text-[#080F1E] font-bold text-xs"
          >
            Open Tool Approval Centre
          </Link>
        </div>
      )}

      {selectedReport && (
        <div className="rounded-2xl bg-[#142238] border border-[#223654] p-6 md:p-8 space-y-6 shadow-prism">
          {/* Card Top Header */}
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-6 border-b border-[#223654]">
            <div className="space-y-1.5">
              <div className="text-xs font-mono text-[#00D4AA] tracking-wider">
                POLICYPRISM 2-MINUTE REGULATORY ROBUSTNESS ASSESSMENT
              </div>
              <h2 className="text-2xl font-bold text-[#F1F5F9]">
                {selectedReport.policy?.name || selectedReport.policy?.policyId}
              </h2>
              <p className="text-xs text-[#94A3B8] max-w-2xl">
                <strong className="text-[#F1F5F9]">Objective:</strong>{' '}
                {act.evaluationObjective || selectedReport.policyDescription}
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-1 font-mono text-xs text-[#94A3B8]">
                <span>
                  Experiment ID:{' '}
                  <strong className="text-[#F1F5F9]">{selectedReport.experimentId}</strong>
                </span>
                <span>
                  Policy ID:{' '}
                  <strong className="text-[#00D4AA]">{selectedReport.policy?.policyId}</strong>
                </span>
                <span>
                  Matched Seeds:{' '}
                  <strong className="text-[#F1F5F9]">n = {selectedReport.seedCount}</strong>
                </span>
                <span>
                  Completed Runs:{' '}
                  <strong className="text-[#22C55E]">
                    {act.completionAndFailureCounts?.completedRuns ?? selectedReport.seedCount}
                  </strong>{' '}
                  (Failures: {act.completionAndFailureCounts?.failedSteps ?? 0})
                </span>
              </div>
            </div>

            <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
              <div className="text-[10px] font-mono uppercase text-[#94A3B8]">
                Final Verdict Classification
              </div>
              <VerdictBadge verdict={selectedReport.classification} size="lg" />
              <div className="text-[11px] font-mono text-[#94A3B8]">
                Composite Index:{' '}
                <strong className="text-[#00D4AA]">
                  {compMethod.displayValue || selectedReport.classification}
                </strong>
              </div>
            </div>
          </div>

          {/* Recommended Next Action Banner (<2-min executive action) */}
          {act.recommendedNextAction && (
            <div className="rounded-xl bg-[#101B2D] border border-[#00D4AA]/45 p-4 space-y-1">
              <div className="text-[10px] font-mono uppercase text-[#00D4AA] font-bold">
                Recommended Regulator Next Action
              </div>
              <div className="text-sm font-semibold text-[#F1F5F9]">
                {act.recommendedNextAction}
              </div>
            </div>
          )}

          {/* Primary Metrics & Bootstrap Confidence Intervals */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label="Paired Price Dislocation Δ"
              value={`${selectedReport.primaryMetrics?.meanDeviationChange ?? 'N/A'} ₹`}
              subtext={`95% CI: [${selectedReport.confidenceIntervals?.absPriceDeviation95CI?.[0] ?? 'N/A'}, ${selectedReport.confidenceIntervals?.absPriceDeviation95CI?.[1] ?? 'N/A'}]`}
              accent="teal"
            />
            <MetricCard
              label="Paired Retail Investor P&L Δ"
              value={`${selectedReport.primaryMetrics?.meanRetailPnlChange ?? 'N/A'} ₹`}
              subtext={`95% CI: [${selectedReport.confidenceIntervals?.retailPnl95CI?.[0] ?? 'N/A'}, ${selectedReport.confidenceIntervals?.retailPnl95CI?.[1] ?? 'N/A'}]`}
              accent="indigo"
            />
            <MetricCard
              label="Cross-Model Disagreement"
              value={`${selectedReport.modelDisagreement?.crossModelEffectRange ?? 'N/A'} ₹`}
              subtext={`Sign reversal: ${selectedReport.modelDisagreement?.signFlipDetected ? 'Detected' : 'None'}`}
              accent="warning"
            />
            <MetricCard
              label="Policy & Halt Compliance"
              value={`${((act.policyCompliance?.orderComplianceRate ?? 1) * 100).toFixed(1)}%`}
              subtext={`Zero halt trades: ${act.policyCompliance?.zeroTradesDuringHaltVerified !== false ? 'Verified' : 'Failed'}`}
            />
          </div>

          {/* Most Vulnerable Scenario & Policies Tested */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
            <div className="lg:col-span-6 rounded-xl bg-[#101B2D] border border-[#F59E0B]/35 p-4 space-y-1.5">
              <div className="text-[10px] font-mono uppercase text-[#F59E0B] font-bold">
                Most Vulnerable Scenario Identified
              </div>
              <div className="font-bold text-sm text-[#F1F5F9]">
                {act.mostVulnerableScenario?.scenarioLabel || 'Evaluated Shock Baseline'}
              </div>
              {act.mostVulnerableScenario?.measuredImpact && (
                <div className="font-mono text-[#00D4AA]">
                  {act.mostVulnerableScenario.measuredImpact}
                </div>
              )}
              <div className="text-[#94A3B8]">
                {act.mostVulnerableScenario?.vulnerabilityReason}
              </div>
            </div>

            <div className="lg:col-span-6 rounded-xl bg-[#101B2D] border border-[#223654] p-4 space-y-1.5">
              <div className="text-[10px] font-mono uppercase text-[#818CF8] font-bold">
                Composite Score Formula &amp; Epistemic Suppression Rule
              </div>
              <div className="font-mono text-[11px] text-[#F1F5F9]">
                {compMethod.formula ||
                  'Suppressed to UNDERPOWERED whenever n < 5 or 95% CIs are inconclusive.'}
              </div>
              <div className="text-[#94A3B8]">
                {compMethod.limitations ||
                  'Heuristic relative decision index across identical synthetic shocks only.'}
              </div>
            </div>
          </div>

          {/* Risk Reporter Agent Grounded Narrative */}
          <div className="rounded-xl bg-[#101B2D] border border-[#223654] p-5 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#F1F5F9]">
                <ShieldCheck className="w-4 h-4 text-[#00D4AA]" />
                <span>Risk Reporter Agent — Cited Evidence Synthesis</span>
              </div>
              <span className="text-[11px] font-mono text-[#818CF8]">
                Reporter Engine: {selectedReport.reporterMode}
              </span>
            </div>

            <p className="text-sm text-[#F1F5F9] font-medium leading-relaxed">
              {selectedReport.narrativeExplanation?.executiveSummary}
            </p>

            <ul className="space-y-2 pt-2 border-t border-[#223654]/70 text-xs text-[#94A3B8]">
              {(selectedReport.narrativeExplanation?.evidenceBullets || []).map((bullet) => (
                <li key={bullet} className="font-mono text-[11px] leading-relaxed">
                  &bull; {bullet}
                </li>
              ))}
            </ul>
          </div>

          {/* Configuration, Models, Surrogate Status & Limitations */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
            <div className="lg:col-span-6 rounded-xl bg-[#101B2D] border border-[#223654] p-5 space-y-3">
              <h3 className="font-bold text-sm text-[#F1F5F9]">
                Models Tested, Policies &amp; Structural Sensitivity
              </h3>
              <div>
                <div className="text-[#94A3B8] mb-1">Evaluated Agent Models / Populations:</div>
                <div className="flex flex-wrap gap-1.5">
                  {(selectedReport.modelsTested || []).map((m) => (
                    <span
                      key={m}
                      className="px-2 py-0.5 rounded bg-[#142238] border border-[#223654] font-mono text-[11px] text-[#00D4AA]"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>

              {Array.isArray(act.policiesTested) && act.policiesTested.length > 0 && (
                <div>
                  <div className="text-[#94A3B8] mb-1">Policies Tested:</div>
                  <div className="font-mono text-[11px] text-[#F1F5F9]">
                    {act.policiesTested.join(' • ')}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="p-2.5 rounded bg-[#142238] border border-[#223654]">
                  <div className="text-[#94A3B8]">Structural Panic Shift</div>
                  <div className="font-mono font-bold text-[#F1F5F9] mt-0.5">
                    {selectedReport.structuralSensitivity?.perturbationDelta ?? 'N/A'} ₹
                  </div>
                </div>
                <div className="p-2.5 rounded bg-[#142238] border border-[#223654]">
                  <div className="text-[#94A3B8]">Surrogate Validation</div>
                  <div className="font-mono font-bold text-[#00D4AA] mt-0.5">
                    {selectedReport.surrogateValidationStatus?.validated
                      ? selectedReport.surrogateValidationStatus.agreement
                        ? 'Validated (Agreed)'
                        : 'Divergent'
                      : 'Not Attached'}
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-xl bg-[#101B2D] border border-[#223654] p-5 space-y-3">
              <div className="flex items-center gap-2 font-bold text-sm text-[#F1F5F9]">
                <AlertTriangle className="w-4 h-4 text-[#F59E0B]" />
                <h3>Calibration Status &amp; Experimental Limitations</h3>
              </div>
              <p className="text-[#F1F5F9] bg-[#142238] p-2.5 rounded border border-[#223654]">
                <strong>Calibration:</strong> {selectedReport.calibrationStatus}
              </p>
              <ul className="list-disc pl-4 space-y-1.5 text-[#94A3B8]">
                {(selectedReport.experimentalLimitations || []).map((lim) => (
                  <li key={lim}>{lim}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="pt-4 border-t border-[#223654] flex items-center justify-between text-xs text-[#94A3B8]">
            <span>
              Evidence Ref: {selectedReport.reportId} / {selectedReport.experimentId} • Every
              numerical claim is grounded in stored run metrics.
            </span>
            <button
              type="button"
              onClick={() => handleDownloadFormat('json')}
              className="text-[#00D4AA] hover:underline inline-flex items-center gap-1 font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Raw Audit Bundle</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
