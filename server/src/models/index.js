import mongoose from 'mongoose';

const { Schema } = mongoose;

// 1. Policies
const PolicySchema = new Schema(
  {
    policyId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    naturalLanguageInput: { type: String, default: '' },
    ruleType: {
      type: String,
      enum: [
        'baseline',
        'price_triggered_halt',
        'herding_triggered_halt',
        'model_diversity_requirement'
      ],
      required: true
    },
    referencePrice: {
      type: String,
      enum: ['session_open', 'rolling_peak', 'previous_tick'],
      default: 'session_open'
    },
    triggerThreshold: { type: Number, default: 0.1 },
    herdingThreshold: { type: Number, default: 0.72 },
    maxSingleModelShare: { type: Number, default: 0.4 },
    haltDurationTicks: { type: Number, default: 5 },
    cooldownTicks: { type: Number, default: 4 },
    cancelOutstandingOrders: { type: Boolean, default: true },
    reopeningMethod: {
      type: String,
      enum: ['call_auction', 'continuous'],
      default: 'call_auction'
    },
    humanApprovalRequired: { type: Boolean, default: true },
    approvedByHuman: { type: Boolean, default: false },
    approvedAt: { type: String, default: null },
    compilationSource: {
      type: String,
      enum: ['truefoundry_llm', 'deterministic_fallback', 'preset'],
      default: 'preset'
    },
    promptVersion: { type: String, default: 'v1.0-policy-compiler' }
  },
  { timestamps: true }
);

// 2. Experiments
const ExperimentSchema = new Schema(
  {
    experimentId: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    experimentType: {
      type: String,
      enum: [
        'single_simulation',
        'scenario_comparison',
        'monoculture_sweep',
        'behavioural_fingerprint',
        'verdict_audit',
        'autonomous_investigation'
      ],
      required: true
    },
    mode: {
      type: String,
      enum: ['local_demo', 'live_agentic'],
      required: true
    },
    status: {
      type: String,
      enum: ['running', 'completed', 'failed', 'stopped'],
      default: 'completed'
    },
    marketConfig: { type: Schema.Types.Mixed, default: {} },
    policiesTested: { type: [Schema.Types.Mixed], default: [] },
    seeds: { type: [Number], default: [] },
    modelsTested: { type: [String], default: [] },
    promptVersion: { type: String, default: 'v1.0-neutral-mechanical' },
    summaryMetrics: { type: Schema.Types.Mixed, default: {} },
    scenarioResults: { type: Schema.Types.Mixed, default: {} },
    verdictClassification: {
      type: String,
      enum: ['ROBUST', 'MODEL-DEPENDENT', 'UNDERPOWERED', 'PENDING'],
      default: 'PENDING'
    },
    provenanceType: {
      type: String,
      enum: ['LIVE_AI', 'CACHED_LIVE_AI', 'SYNTHETIC', 'HISTORICAL_DEMO'],
      default: 'SYNTHETIC'
    },
    reportId: { type: String, default: null },
    isPrecomputedDemo: { type: Boolean, default: false }
  },
  { timestamps: true }
);

// 3. Simulation Runs
const SimulationRunSchema = new Schema(
  {
    simulationId: { type: String, required: true, unique: true, index: true },
    experimentId: { type: String, index: true, default: null },
    scenarioKey: { type: String, default: 'custom' },
    seed: { type: Number, required: true },
    mode: { type: String, enum: ['local_demo', 'live_agentic'], default: 'local_demo' },
    policy: { type: Schema.Types.Mixed, required: true },
    config: { type: Schema.Types.Mixed, required: true },
    metrics: { type: Schema.Types.Mixed, required: true },
    conservationAudit: { type: Schema.Types.Mixed, required: true },
    priceSeries: { type: [Schema.Types.Mixed], default: [] },
    haltEvents: { type: [Schema.Types.Mixed], default: [] },
    finalTraders: { type: [Schema.Types.Mixed], default: [] }
  },
  { timestamps: true }
);

// 4. Traders
const TraderSchema = new Schema(
  {
    simulationId: { type: String, required: true, index: true },
    traderId: { type: String, required: true },
    category: {
      type: String,
      enum: ['momentum', 'value', 'noise', 'panic_sensitive'],
      required: true
    },
    cohort: { type: String, enum: ['retail', 'institutional', 'ai_fund'], default: 'retail' },
    agentType: {
      type: String,
      enum: ['scripted', 'truefoundry_llm', 'surrogate', 'synthetic_profile'],
      required: true
    },
    assignedModel: { type: String, default: null },
    initialCash: { type: Number, required: true },
    initialShares: { type: Number, required: true },
    finalCash: { type: Number, required: true },
    finalShares: { type: Number, required: true },
    riskTolerance: { type: Number, required: true },
    objective: { type: String, required: true },
    initialPortfolioValue: { type: Number, required: true },
    finalPortfolioValue: { type: Number, required: true },
    pnl: { type: Number, required: true },
    pnlPct: { type: Number, required: true },
    latestAction: { type: String, default: 'HOLD' },
    latestDecisionSummary: { type: String, default: '' },
    tradingHistory: { type: [Schema.Types.Mixed], default: [] }
  },
  { timestamps: true }
);

// 5. Orders
const OrderSchema = new Schema(
  {
    orderId: { type: String, required: true, index: true },
    simulationId: { type: String, required: true, index: true },
    tick: { type: Number, required: true },
    traderId: { type: String, required: true },
    side: { type: String, enum: ['BUY', 'SELL'], required: true },
    quantity: { type: Number, required: true },
    remainingQty: { type: Number, required: true },
    limitPrice: { type: Number, required: true },
    status: {
      type: String,
      enum: ['OPEN', 'PARTIAL', 'FILLED', 'CANCELLED', 'REJECTED'],
      required: true
    },
    rejectionReason: { type: String, default: null },
    phase: { type: String, enum: ['continuous', 'reopening_call_auction'], default: 'continuous' }
  },
  { timestamps: true }
);

// 6. Executed Trades
const ExecutedTradeSchema = new Schema(
  {
    tradeId: { type: String, required: true, index: true },
    simulationId: { type: String, required: true, index: true },
    tick: { type: Number, required: true },
    price: { type: Number, required: true },
    quantity: { type: Number, required: true },
    buyOrderId: { type: String, required: true },
    sellOrderId: { type: String, required: true },
    buyerId: { type: String, required: true },
    sellerId: { type: String, required: true },
    mechanism: { type: String, enum: ['continuous_book', 'call_auction'], default: 'continuous_book' }
  },
  { timestamps: true }
);

// 7. Market Events
const MarketEventSchema = new Schema(
  {
    eventId: { type: String, required: true, index: true },
    simulationId: { type: String, required: true, index: true },
    tick: { type: Number, required: true },
    eventType: {
      type: String,
      enum: [
        'SESSION_OPEN',
        'ECONOMIC_SHOCK',
        'PRE_HALT_PRESSURE',
        'HALT_TRIGGERED',
        'HALT_ACTIVE',
        'ORDERS_CANCELLED',
        'CALL_AUCTION_REOPEN',
        'ORDER_REJECTED',
        'REGULATORY_RESTRICTION',
        'SESSION_CLOSE'
      ],
      required: true
    },
    severity: { type: String, enum: ['info', 'warning', 'critical'], default: 'info' },
    message: { type: String, required: true },
    details: { type: Schema.Types.Mixed, default: {} }
  },
  { timestamps: true }
);

// 8. Agent Decisions
const AgentDecisionSchema = new Schema(
  {
    decisionId: { type: String, required: true, index: true },
    simulationId: { type: String, required: true, index: true },
    experimentId: { type: String, index: true, default: null },
    tick: { type: Number, required: true },
    traderId: { type: String, required: true },
    traderCategory: { type: String, required: true },
    agentType: { type: String, required: true },
    assignedModel: { type: String, default: null },
    action: { type: String, enum: ['BUY', 'SELL', 'HOLD', 'CANCEL'], required: true },
    quantity: { type: Number, default: 0 },
    limitPrice: { type: Number, default: null },
    decisionSummary: { type: String, required: true },
    observationSnapshot: { type: Schema.Types.Mixed, default: {} },
    executionOutcome: { type: String, default: 'accepted' },
    source: { type: String, default: 'scripted_or_synthetic' },
    degradedError: { type: String, default: null },
    cacheHit: { type: Boolean, default: false },
    latencyMs: { type: Number, default: 0 }
  },
  { timestamps: true }
);

// 9. Model Fingerprints
const ModelFingerprintSchema = new Schema(
  {
    fingerprintId: { type: String, required: true, unique: true, index: true },
    modelId: { type: String, required: true, index: true },
    modelLabel: { type: String, required: true },
    sourceMode: {
      type: String,
      enum: ['truefoundry_live', 'synthetic_profile'],
      required: true
    },
    probeCount: { type: Number, required: true },
    samplesPerProbe: { type: Number, required: true },
    metrics: {
      buyProbability: Number,
      sellProbability: Number,
      holdProbability: Number,
      cancelTendency: Number,
      riskSensitivity: Number,
      preHaltSellingTendency: Number,
      regulatoryDisclosureResponse: Number
    },
    conditionalTable: { type: Schema.Types.Mixed, default: {} },
    probeResponses: { type: [Schema.Types.Mixed], default: [] },
    surrogateValidation: { type: Schema.Types.Mixed, default: null }
  },
  { timestamps: true }
);

// 10. Statistical Results
const StatisticalResultSchema = new Schema(
  {
    statId: { type: String, required: true, unique: true, index: true },
    experimentId: { type: String, required: true, index: true },
    analysisType: {
      type: String,
      enum: ['scenario_comparison', 'monoculture_analysis', 'verdict_audit'],
      required: true
    },
    sampleSize: { type: Number, required: true },
    practicalTolerance: { type: Number, default: 1.0 },
    meanEffects: { type: Schema.Types.Mixed, default: {} },
    pairedDifferences: { type: Schema.Types.Mixed, default: {} },
    bootstrapConfidenceIntervals: { type: Schema.Types.Mixed, default: {} },
    modelDisagreement: { type: Schema.Types.Mixed, default: {} },
    structuralSensitivity: { type: Schema.Types.Mixed, default: {} },
    fragilityMetrics: { type: Schema.Types.Mixed, default: {} },
    verdictMatrix: { type: [Schema.Types.Mixed], default: [] },
    phaseDiagram: { type: [Schema.Types.Mixed], default: [] },
    correlationMatrix: { type: Schema.Types.Mixed, default: null },
    classification: {
      type: String,
      enum: ['ROBUST', 'MODEL-DEPENDENT', 'UNDERPOWERED'],
      required: true
    },
    classificationRationale: { type: String, required: true }
  },
  { timestamps: true }
);

// 11. Experiment Traces (Autonomous Experimentation Agent)
const ExperimentTraceSchema = new Schema(
  {
    traceId: { type: String, required: true, unique: true, index: true },
    experimentId: { type: String, index: true, default: null },
    orchestratorMode: {
      type: String,
      enum: ['truefoundry_llm', 'rule_based_fallback'],
      required: true
    },
    status: {
      type: String,
      enum: [
        'running',
        'completed',
        'stopped_by_user',
        'budget_exhausted',
        'time_limit_reached',
        'repeated_failures_aborted',
        'sufficient_evidence_reached',
        'awaiting_tool_approval',
        'failed'
      ],
      default: 'completed'
    },
    maxRounds: { type: Number, default: 3 },
    roundsCompleted: { type: Number, default: 0 },
    exploratorySeeds: { type: [Number], default: [] },
    confirmationSeeds: { type: [Number], default: [] },
    steps: { type: [Schema.Types.Mixed], default: [] },
    executionTimeline: { type: [Schema.Types.Mixed], default: [] },
    subAgentHandoffs: { type: [Schema.Types.Mixed], default: [] },
    stoppingConditionTriggered: { type: String, default: 'sufficient_evidence' },
    approvalCheckpointId: { type: String, default: null },
    memoryScopeKey: { type: String, default: null },
    contextEngineeringStats: { type: Schema.Types.Mixed, default: {} },
    finalConclusion: { type: Schema.Types.Mixed, default: null },
    stoppingReason: { type: String, default: '' }
  },
  { timestamps: true }
);

// 12. Robustness Reports
const RobustnessReportSchema = new Schema(
  {
    reportId: { type: String, required: true, unique: true, index: true },
    experimentId: { type: String, required: true, index: true },
    policyDescription: { type: String, required: true },
    policy: { type: Schema.Types.Mixed, required: true },
    simulationConfiguration: { type: Schema.Types.Mixed, required: true },
    modelsTested: { type: [String], required: true },
    seedCount: { type: Number, required: true },
    seeds: { type: [Number], default: [] },
    primaryMetrics: { type: Schema.Types.Mixed, required: true },
    secondaryMetrics: { type: Schema.Types.Mixed, default: {} },
    scenarioComparison: { type: Schema.Types.Mixed, default: {} },
    confidenceIntervals: { type: Schema.Types.Mixed, default: {} },
    modelDisagreement: { type: Schema.Types.Mixed, default: {} },
    herdingIndicators: { type: Schema.Types.Mixed, default: {} },
    structuralSensitivity: { type: Schema.Types.Mixed, default: {} },
    surrogateValidationStatus: { type: Schema.Types.Mixed, default: {} },
    calibrationStatus: { type: String, required: true },
    experimentalLimitations: { type: [String], default: [] },
    classification: {
      type: String,
      enum: ['ROBUST', 'MODEL-DEPENDENT', 'UNDERPOWERED'],
      required: true
    },
    narrativeExplanation: { type: Schema.Types.Mixed, required: true },
    actionableSummary: { type: Schema.Types.Mixed, default: {} },
    compositeScoreMethodology: { type: Schema.Types.Mixed, default: {} },
    reporterMode: {
      type: String,
      enum: ['truefoundry_llm_verified', 'deterministic_evidence_reporter'],
      default: 'deterministic_evidence_reporter'
    }
  },
  { timestamps: true }
);

// 13. Gateway Logs
const GatewayLogSchema = new Schema(
  {
    requestId: { type: String, required: true, unique: true, index: true },
    experimentId: { type: String, index: true, default: null },
    agentRole: { type: String, required: true },
    modelAlias: { type: String, default: null },
    modelIdentifier: { type: String, required: true },
    status: { type: String, enum: ['success', 'error', 'cache_hit'], required: true },
    latencyMs: { type: Number, required: true },
    promptTokens: { type: Number, default: 0 },
    completionTokens: { type: Number, default: 0 },
    totalTokens: { type: Number, default: 0 },
    estimatedCostUsd: { type: Number, default: null },
    cacheHit: { type: Boolean, default: false },
    errorMessage: { type: String, default: null }
  },
  { timestamps: true }
);

export const PolicyModel = mongoose.models.Policy || mongoose.model('Policy', PolicySchema);
export const ExperimentModel = mongoose.models.Experiment || mongoose.model('Experiment', ExperimentSchema);
export const SimulationRunModel = mongoose.models.SimulationRun || mongoose.model('SimulationRun', SimulationRunSchema);
export const TraderModel = mongoose.models.Trader || mongoose.model('Trader', TraderSchema);
export const OrderModel = mongoose.models.Order || mongoose.model('Order', OrderSchema);
export const ExecutedTradeModel = mongoose.models.ExecutedTrade || mongoose.model('ExecutedTrade', ExecutedTradeSchema);
export const MarketEventModel = mongoose.models.MarketEvent || mongoose.model('MarketEvent', MarketEventSchema);
export const AgentDecisionModel = mongoose.models.AgentDecision || mongoose.model('AgentDecision', AgentDecisionSchema);
export const ModelFingerprintModel = mongoose.models.ModelFingerprint || mongoose.model('ModelFingerprint', ModelFingerprintSchema);
export const StatisticalResultModel = mongoose.models.StatisticalResult || mongoose.model('StatisticalResult', StatisticalResultSchema);
export const ExperimentTraceModel = mongoose.models.ExperimentTrace || mongoose.model('ExperimentTrace', ExperimentTraceSchema);
export const RobustnessReportModel = mongoose.models.RobustnessReport || mongoose.model('RobustnessReport', RobustnessReportSchema);
export const GatewayLogModel = mongoose.models.GatewayLog || mongoose.model('GatewayLog', GatewayLogSchema);
