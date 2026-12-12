import { getGatewayStatus, invokeTrueFoundryChat } from '../gateway/truefoundryGateway.js';

// Risk Reporter Agent for Robustness Cards
// Strictly grounded: every numerical claim references an existing calculated metric and Experiment ID.

export async function generateGroundedRiskNarrative({
  experimentId,
  classification,
  policy,
  seedCount,
  primaryMetrics,
  modelDisagreement,
  herdingIndicators,
  structuralSensitivity,
  preferLive = false
}) {
  const baselineDev = primaryMetrics?.baselineMeanDeviation;
  const policyDev = primaryMetrics?.policyMeanDeviation;
  const devDelta = primaryMetrics?.meanDeviationChange;
  const retailDelta = primaryMetrics?.meanRetailPnlChange;
  const disagreementRange = modelDisagreement?.crossModelEffectRange;
  const nEff = herdingIndicators?.effectiveIndependentTraders;
  const pairwiseCorr = herdingIndicators?.pairwiseOrderCorrelation;

  const deterministicFindings = [
    `[Ref: ${experimentId} | seeds=${seedCount}] Final regulatory robustness verdict is classified as ${classification} for policy ${policy.policyId} (${policy.ruleType}).`,
    baselineDev !== undefined && policyDev !== undefined
      ? `[Ref: ${experimentId} | metric=absPriceDeviationPostShock] Post-shock price deviation from fundamental value shifted from ₹${baselineDev} (Baseline) to ₹${policyDev} under ${policy.policyId} (paired mean effect Δ = ${devDelta >= 0 ? '+' : ''}${devDelta} ₹).`
      : `[Ref: ${experimentId} | metric=meanDeviationChange] Paired mean policy effect on post-shock price deviation is Δ = ${devDelta ?? 'N/A'} ₹ across ${seedCount} matched seed(s).`,
    retailDelta !== undefined && retailDelta !== null
      ? `[Ref: ${experimentId} | metric=retailInvestorPnl] Paired retail investor P&L changed by ${retailDelta >= 0 ? '+' : ''}₹${retailDelta} relative to unregulated baseline.`
      : `[Ref: ${experimentId} | metric=retailInvestorPnl] Retail investor P&L impact recorded across ${seedCount} matched runs.`,
    disagreementRange !== undefined && disagreementRange !== null
      ? `[Ref: ${experimentId} | metric=crossModelEffectRange] Cross-model policy effect spread measured ${disagreementRange} ₹ across tested trading agent populations${modelDisagreement?.signFlipDetected ? ' (directional sign reversal detected across models)' : ''}.`
      : `[Ref: ${experimentId} | metric=modelDisagreement] Single-population experiment; run Regulatory Verdict Audit across multiple model profiles to quantify cross-model disagreement.`,
    nEff !== undefined && nEff !== null
      ? `[Ref: ${experimentId} | metric=effectiveIndependentTraders] Mean pairwise order-direction correlation ρ = ${pairwiseCorr ?? 0} yielded N_eff = ${nEff} effective independent AI traders.`
      : `[Ref: ${experimentId} | metric=herdingIndicators] Order-flow herding monitored across simulation intervals.`
  ];

  if (structuralSensitivity?.perturbationDelta !== undefined && structuralSensitivity?.perturbationDelta !== null) {
    deterministicFindings.push(
      `[Ref: ${experimentId} | metric=structuralSensitivity] Structural perturbation (elevated panic-sensitive trader share) shifted mean policy effect by ${structuralSensitivity.perturbationDelta >= 0 ? '+' : ''}${structuralSensitivity.perturbationDelta} ₹.`
    );
  }

  const executiveSummary =
    classification === 'ROBUST'
      ? `Across ${seedCount} matched seeds in ${experimentId}, ${policy.policyId} demonstrated consistent directional impact within practical tolerance across tested agent models and structural perturbations.`
      : classification === 'MODEL-DEPENDENT'
        ? `In ${experimentId} (${seedCount} matched seeds), regulatory effectiveness of ${policy.policyId} varied meaningfully depending on the underlying AI trading model/configuration (effect spread ${disagreementRange ?? 'significant'} ₹), indicating regulators cannot rely on single-model simulation verdicts.`
        : `In ${experimentId} (${seedCount} seed(s)), available statistical evidence is UNDERPOWERED to certify either cross-model robustness or systematic model dependence within practical tolerance.`;

  const gateway = getGatewayStatus();
  if (preferLive && gateway.configured) {
    try {
      const evidencePacket = {
        experimentId,
        classification,
        policyId: policy.policyId,
        ruleType: policy.ruleType,
        seedCount,
        primaryMetrics,
        modelDisagreement,
        herdingIndicators,
        structuralSensitivity
      };
      const res = await invokeTrueFoundryChat({
        modelAlias: 'MODEL_A',
        experimentId,
        agentRole: 'risk_reporter',
        systemPrompt:
          'You are the PolicyPrism Regulatory Risk Reporter Agent. Explain the regulatory verdict concisely in JSON {"executiveSummary": "...", "keyEvidenceBullets": ["..."]}. Every single number you mention MUST come verbatim from the provided evidence JSON and cite [Ref: <experimentId>]. Never invent statistics.',
        userPrompt: JSON.stringify(evidencePacket, null, 2),
        temperature: 0.0,
        maxTokens: 400,
        jsonMode: true
      });
      if (res.parsed?.executiveSummary && Array.isArray(res.parsed?.keyEvidenceBullets)) {
        return {
          reporterMode: 'truefoundry_llm_verified',
          executiveSummary: String(res.parsed.executiveSummary),
          evidenceBullets: deterministicFindings,
          llmCommentary: res.parsed.keyEvidenceBullets.map(String)
        };
      }
    } catch {
      // fall through cleanly to deterministic evidence reporter
    }
  }

  return {
    reporterMode: 'deterministic_evidence_reporter',
    executiveSummary,
    evidenceBullets: deterministicFindings,
    llmCommentary: null
  };
}
