import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getDbStatus } from '../config/db.js';
import {
  PolicyModel,
  ExperimentModel,
  SimulationRunModel,
  TraderModel,
  OrderModel,
  ExecutedTradeModel,
  MarketEventModel,
  AgentDecisionModel,
  ModelFingerprintModel,
  StatisticalResultModel,
  ExperimentTraceModel,
  RobustnessReportModel,
  GatewayLogModel
} from '../models/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FALLBACK_DIR = path.resolve(__dirname, '../../data');
const FALLBACK_FILE = path.join(FALLBACK_DIR, 'local-fallback-db.json');

const memoryCollections = {
  policies: new Map(),
  experiments: new Map(),
  simulations: new Map(),
  tradersBySim: new Map(),
  ordersBySim: new Map(),
  tradesBySim: new Map(),
  eventsBySim: new Map(),
  decisionsBySim: new Map(),
  fingerprints: new Map(),
  stats: new Map(),
  traces: new Map(),
  reports: new Map(),
  gatewayLogs: []
};

let persistenceEnabled = process.env.NODE_ENV !== 'test';
let diskLoaded = false;

function withTimestamps(doc) {
  const now = new Date().toISOString();
  return {
    createdAt: doc.createdAt || now,
    updatedAt: now,
    ...doc
  };
}

function isMongoActive() {
  return getDbStatus().connected === true;
}

function validateAgainstMongoose(ModelClass, doc) {
  const instance = new ModelClass(doc);
  const err = instance.validateSync();
  if (err) {
    throw err;
  }
}

function ensureDiskLoaded() {
  if (diskLoaded || !persistenceEnabled) return;
  diskLoaded = true;
  try {
    if (!fs.existsSync(FALLBACK_FILE)) return;
    const raw = fs.readFileSync(FALLBACK_FILE, 'utf8');
    const parsed = JSON.parse(raw);

    for (const [k, v] of parsed.policies || []) memoryCollections.policies.set(k, v);
    for (const [k, v] of parsed.experiments || []) memoryCollections.experiments.set(k, v);
    for (const [k, v] of parsed.simulations || []) memoryCollections.simulations.set(k, v);
    for (const [k, v] of parsed.tradersBySim || []) memoryCollections.tradersBySim.set(k, v);
    for (const [k, v] of parsed.ordersBySim || []) memoryCollections.ordersBySim.set(k, v);
    for (const [k, v] of parsed.tradesBySim || []) memoryCollections.tradesBySim.set(k, v);
    for (const [k, v] of parsed.eventsBySim || []) memoryCollections.eventsBySim.set(k, v);
    for (const [k, v] of parsed.decisionsBySim || []) memoryCollections.decisionsBySim.set(k, v);
    for (const [k, v] of parsed.fingerprints || []) memoryCollections.fingerprints.set(k, v);
    for (const [k, v] of parsed.stats || []) memoryCollections.stats.set(k, v);
    for (const [k, v] of parsed.traces || []) memoryCollections.traces.set(k, v);
    for (const [k, v] of parsed.reports || []) memoryCollections.reports.set(k, v);
    memoryCollections.gatewayLogs = Array.isArray(parsed.gatewayLogs) ? parsed.gatewayLogs : [];
  } catch {
    // Ignore corrupted local cache and start clean
  }
}

function flushToDiskSync(customPath = FALLBACK_FILE) {
  if (!persistenceEnabled && customPath === FALLBACK_FILE) return;
  try {
    const dir = path.dirname(customPath);
    fs.mkdirSync(dir, { recursive: true });

    // Cap stored sub-arrays to keep local fallback journal fast and compact
    const payload = {
      savedAt: new Date().toISOString(),
      policies: Array.from(memoryCollections.policies.entries()),
      experiments: Array.from(memoryCollections.experiments.entries()).slice(-80),
      simulations: Array.from(memoryCollections.simulations.entries()).slice(-40),
      tradersBySim: Array.from(memoryCollections.tradersBySim.entries()).slice(-40),
      ordersBySim: Array.from(memoryCollections.ordersBySim.entries()).slice(-25),
      tradesBySim: Array.from(memoryCollections.tradesBySim.entries()).slice(-25),
      eventsBySim: Array.from(memoryCollections.eventsBySim.entries()).slice(-40),
      decisionsBySim: Array.from(memoryCollections.decisionsBySim.entries()).slice(-40),
      fingerprints: Array.from(memoryCollections.fingerprints.entries()).slice(-30),
      stats: Array.from(memoryCollections.stats.entries()).slice(-40),
      traces: Array.from(memoryCollections.traces.entries()).slice(-30),
      reports: Array.from(memoryCollections.reports.entries()).slice(-40),
      gatewayLogs: memoryCollections.gatewayLogs.slice(-300)
    };
    const tmpFile = `${customPath}.tmp.json`;
    fs.writeFileSync(tmpFile, JSON.stringify(payload), 'utf8');
    fs.renameSync(tmpFile, customPath);
  } catch {
    // Non-fatal in read-only sandboxes
  }
}

export const dataStore = {
  setDiskPersistence(enabled) {
    persistenceEnabled = Boolean(enabled);
  },

  loadFromDiskFile(customPath = FALLBACK_FILE) {
    if (!fs.existsSync(customPath)) return false;
    const raw = fs.readFileSync(customPath, 'utf8');
    const parsed = JSON.parse(raw);
    this.resetMemory();
    for (const [k, v] of parsed.policies || []) memoryCollections.policies.set(k, v);
    for (const [k, v] of parsed.experiments || []) memoryCollections.experiments.set(k, v);
    for (const [k, v] of parsed.simulations || []) memoryCollections.simulations.set(k, v);
    for (const [k, v] of parsed.tradersBySim || []) memoryCollections.tradersBySim.set(k, v);
    for (const [k, v] of parsed.ordersBySim || []) memoryCollections.ordersBySim.set(k, v);
    for (const [k, v] of parsed.tradesBySim || []) memoryCollections.tradesBySim.set(k, v);
    for (const [k, v] of parsed.eventsBySim || []) memoryCollections.eventsBySim.set(k, v);
    for (const [k, v] of parsed.decisionsBySim || []) memoryCollections.decisionsBySim.set(k, v);
    for (const [k, v] of parsed.fingerprints || []) memoryCollections.fingerprints.set(k, v);
    for (const [k, v] of parsed.stats || []) memoryCollections.stats.set(k, v);
    for (const [k, v] of parsed.traces || []) memoryCollections.traces.set(k, v);
    for (const [k, v] of parsed.reports || []) memoryCollections.reports.set(k, v);
    memoryCollections.gatewayLogs = Array.isArray(parsed.gatewayLogs) ? parsed.gatewayLogs : [];
    diskLoaded = true;
    return true;
  },

  flushToDiskFile(customPath = FALLBACK_FILE) {
    flushToDiskSync(customPath);
  },

  resetMemory() {
    memoryCollections.policies.clear();
    memoryCollections.experiments.clear();
    memoryCollections.simulations.clear();
    memoryCollections.tradersBySim.clear();
    memoryCollections.ordersBySim.clear();
    memoryCollections.tradesBySim.clear();
    memoryCollections.eventsBySim.clear();
    memoryCollections.decisionsBySim.clear();
    memoryCollections.fingerprints.clear();
    memoryCollections.stats.clear();
    memoryCollections.traces.clear();
    memoryCollections.reports.clear();
    memoryCollections.gatewayLogs = [];
  },

  getCollectionCounts() {
    ensureDiskLoaded();
    return {
      policies: memoryCollections.policies.size,
      experiments: memoryCollections.experiments.size,
      simulations: memoryCollections.simulations.size,
      fingerprints: memoryCollections.fingerprints.size,
      statisticalResults: memoryCollections.stats.size,
      autonomousTraces: memoryCollections.traces.size,
      robustnessReports: memoryCollections.reports.size,
      gatewayLogs: memoryCollections.gatewayLogs.length
    };
  },

  // Policies
  async savePolicy(policy) {
    ensureDiskLoaded();
    const doc = withTimestamps(policy);
    validateAgainstMongoose(PolicyModel, doc);
    memoryCollections.policies.set(doc.policyId, doc);
    if (isMongoActive()) {
      await PolicyModel.findOneAndUpdate({ policyId: doc.policyId }, doc, {
        upsert: true,
        new: true
      }).lean();
    } else {
      flushToDiskSync();
    }
    return doc;
  },

  async getPolicy(policyId) {
    ensureDiskLoaded();
    if (isMongoActive()) {
      const found = await PolicyModel.findOne({ policyId }).lean();
      if (found) return found;
    }
    return memoryCollections.policies.get(policyId) || null;
  },

  async listPolicies() {
    ensureDiskLoaded();
    if (isMongoActive()) {
      return PolicyModel.find().sort({ createdAt: -1 }).lean();
    }
    return Array.from(memoryCollections.policies.values()).sort((a, b) =>
      String(b.createdAt).localeCompare(String(a.createdAt))
    );
  },

  // Simulation Runs + Child Collections
  async saveSimulationBundle(bundle) {
    ensureDiskLoaded();
    const {
      simulation,
      traders = [],
      orders = [],
      trades = [],
      events = [],
      decisions = []
    } = bundle;

    const simDoc = withTimestamps(simulation);
    validateAgainstMongoose(SimulationRunModel, simDoc);

    memoryCollections.simulations.set(simDoc.simulationId, simDoc);
    memoryCollections.tradersBySim.set(simDoc.simulationId, traders);
    memoryCollections.ordersBySim.set(simDoc.simulationId, orders);
    memoryCollections.tradesBySim.set(simDoc.simulationId, trades);
    memoryCollections.eventsBySim.set(simDoc.simulationId, events);
    memoryCollections.decisionsBySim.set(simDoc.simulationId, decisions);

    if (isMongoActive()) {
      await SimulationRunModel.findOneAndUpdate(
        { simulationId: simDoc.simulationId },
        simDoc,
        { upsert: true, new: true }
      );
      if (traders.length > 0) {
        await TraderModel.deleteMany({ simulationId: simDoc.simulationId });
        await TraderModel.insertMany(
          traders.map((t) => ({ ...t, simulationId: simDoc.simulationId }))
        );
      }
      if (orders.length > 0) {
        await OrderModel.deleteMany({ simulationId: simDoc.simulationId });
        await OrderModel.insertMany(
          orders.map((o) => ({ ...o, simulationId: simDoc.simulationId }))
        );
      }
      if (trades.length > 0) {
        await ExecutedTradeModel.deleteMany({ simulationId: simDoc.simulationId });
        await ExecutedTradeModel.insertMany(
          trades.map((tr) => ({ ...tr, simulationId: simDoc.simulationId }))
        );
      }
      if (events.length > 0) {
        await MarketEventModel.deleteMany({ simulationId: simDoc.simulationId });
        await MarketEventModel.insertMany(
          events.map((ev) => ({ ...ev, simulationId: simDoc.simulationId }))
        );
      }
      if (decisions.length > 0) {
        await AgentDecisionModel.deleteMany({ simulationId: simDoc.simulationId });
        await AgentDecisionModel.insertMany(
          decisions.map((d) => ({ ...d, simulationId: simDoc.simulationId }))
        );
      }
    } else {
      flushToDiskSync();
    }
    return simDoc;
  },

  async getSimulation(simulationId) {
    ensureDiskLoaded();
    if (isMongoActive()) {
      const sim = await SimulationRunModel.findOne({ simulationId }).lean();
      if (sim) {
        const [traders, orders, trades, events, decisions] = await Promise.all([
          TraderModel.find({ simulationId }).lean(),
          OrderModel.find({ simulationId }).sort({ tick: 1 }).lean(),
          ExecutedTradeModel.find({ simulationId }).sort({ tick: 1 }).lean(),
          MarketEventModel.find({ simulationId }).sort({ tick: 1 }).lean(),
          AgentDecisionModel.find({ simulationId }).sort({ tick: 1 }).lean()
        ]);
        return { ...sim, traders, orders, trades, events, decisions };
      }
    }
    const sim = memoryCollections.simulations.get(simulationId);
    if (!sim) return null;
    return {
      ...sim,
      traders: memoryCollections.tradersBySim.get(simulationId) || sim.finalTraders || [],
      orders: memoryCollections.ordersBySim.get(simulationId) || [],
      trades: memoryCollections.tradesBySim.get(simulationId) || [],
      events: memoryCollections.eventsBySim.get(simulationId) || [],
      decisions: memoryCollections.decisionsBySim.get(simulationId) || []
    };
  },

  async getLatestSimulation() {
    ensureDiskLoaded();
    if (isMongoActive()) {
      const latest = await SimulationRunModel.findOne().sort({ createdAt: -1 }).lean();
      if (latest) return this.getSimulation(latest.simulationId);
    }
    const all = Array.from(memoryCollections.simulations.values()).sort((a, b) =>
      String(b.createdAt).localeCompare(String(a.createdAt))
    );
    if (all.length === 0) return null;
    return this.getSimulation(all[0].simulationId);
  },

  async listSimulations(limit = 25) {
    ensureDiskLoaded();
    if (isMongoActive()) {
      return SimulationRunModel.find().sort({ createdAt: -1 }).limit(limit).lean();
    }
    return Array.from(memoryCollections.simulations.values())
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, limit);
  },

  async getSimulationEvents(simulationId) {
    ensureDiskLoaded();
    if (isMongoActive()) {
      const [events, decisions, trades] = await Promise.all([
        MarketEventModel.find({ simulationId }).sort({ tick: 1 }).lean(),
        AgentDecisionModel.find({ simulationId }).sort({ tick: 1 }).lean(),
        ExecutedTradeModel.find({ simulationId }).sort({ tick: 1 }).lean()
      ]);
      if (events.length || decisions.length || trades.length) {
        return { events, decisions, trades };
      }
    }
    return {
      events: memoryCollections.eventsBySim.get(simulationId) || [],
      decisions: memoryCollections.decisionsBySim.get(simulationId) || [],
      trades: memoryCollections.tradesBySim.get(simulationId) || []
    };
  },

  async listRecentAgentDecisions(limit = 30) {
    ensureDiskLoaded();
    if (isMongoActive()) {
      return AgentDecisionModel.find().sort({ createdAt: -1 }).limit(limit).lean();
    }
    const combined = [];
    for (const arr of memoryCollections.decisionsBySim.values()) {
      for (const item of arr) {
        combined.push(item);
      }
    }
    return combined.slice(-limit).reverse();
  },

  // Experiments
  async saveExperiment(experiment) {
    ensureDiskLoaded();
    const doc = withTimestamps(experiment);
    validateAgainstMongoose(ExperimentModel, doc);
    memoryCollections.experiments.set(doc.experimentId, doc);
    if (isMongoActive()) {
      await ExperimentModel.findOneAndUpdate(
        { experimentId: doc.experimentId },
        doc,
        { upsert: true, new: true }
      ).lean();
    } else {
      flushToDiskSync();
    }
    return doc;
  },

  async getExperiment(experimentId) {
    ensureDiskLoaded();
    if (isMongoActive()) {
      const found = await ExperimentModel.findOne({ experimentId }).lean();
      if (found) return found;
    }
    return memoryCollections.experiments.get(experimentId) || null;
  },

  async listExperiments(limit = 50) {
    ensureDiskLoaded();
    if (isMongoActive()) {
      return ExperimentModel.find().sort({ createdAt: -1 }).limit(limit).lean();
    }
    return Array.from(memoryCollections.experiments.values())
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, limit);
  },

  // Fingerprints
  async saveFingerprint(fp) {
    ensureDiskLoaded();
    const doc = withTimestamps(fp);
    validateAgainstMongoose(ModelFingerprintModel, doc);
    memoryCollections.fingerprints.set(doc.fingerprintId, doc);
    if (isMongoActive()) {
      await ModelFingerprintModel.findOneAndUpdate(
        { fingerprintId: doc.fingerprintId },
        doc,
        { upsert: true, new: true }
      ).lean();
    } else {
      flushToDiskSync();
    }
    return doc;
  },

  async listFingerprints() {
    ensureDiskLoaded();
    if (isMongoActive()) {
      return ModelFingerprintModel.find().sort({ createdAt: -1 }).lean();
    }
    return Array.from(memoryCollections.fingerprints.values()).sort((a, b) =>
      String(b.createdAt).localeCompare(String(a.createdAt))
    );
  },

  // Statistical Results
  async saveStatisticalResult(stat) {
    ensureDiskLoaded();
    const doc = withTimestamps(stat);
    validateAgainstMongoose(StatisticalResultModel, doc);
    memoryCollections.stats.set(doc.statId, doc);
    if (isMongoActive()) {
      await StatisticalResultModel.findOneAndUpdate({ statId: doc.statId }, doc, {
        upsert: true,
        new: true
      }).lean();
    } else {
      flushToDiskSync();
    }
    return doc;
  },

  async getLatestStatisticalResult(analysisType) {
    ensureDiskLoaded();
    if (isMongoActive()) {
      const query = analysisType ? { analysisType } : {};
      const found = await StatisticalResultModel.findOne(query).sort({ createdAt: -1 }).lean();
      if (found) return found;
    }
    const list = Array.from(memoryCollections.stats.values())
      .filter((s) => (!analysisType ? true : s.analysisType === analysisType))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return list[0] || null;
  },

  // Autonomous Experiment Traces
  async saveTrace(trace) {
    ensureDiskLoaded();
    const doc = withTimestamps(trace);
    validateAgainstMongoose(ExperimentTraceModel, doc);
    memoryCollections.traces.set(doc.traceId, doc);
    if (isMongoActive()) {
      await ExperimentTraceModel.findOneAndUpdate({ traceId: doc.traceId }, doc, {
        upsert: true,
        new: true
      }).lean();
    } else {
      flushToDiskSync();
    }
    return doc;
  },

  async listTraces(limit = 20) {
    ensureDiskLoaded();
    if (isMongoActive()) {
      return ExperimentTraceModel.find().sort({ createdAt: -1 }).limit(limit).lean();
    }
    return Array.from(memoryCollections.traces.values())
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, limit);
  },

  // Robustness Reports
  async saveReport(report) {
    ensureDiskLoaded();
    const doc = withTimestamps(report);
    validateAgainstMongoose(RobustnessReportModel, doc);
    memoryCollections.reports.set(doc.reportId, doc);
    if (isMongoActive()) {
      await RobustnessReportModel.findOneAndUpdate({ reportId: doc.reportId }, doc, {
        upsert: true,
        new: true
      }).lean();
    } else {
      flushToDiskSync();
    }
    return doc;
  },

  async getReport(reportId) {
    ensureDiskLoaded();
    if (isMongoActive()) {
      const found = await RobustnessReportModel.findOne({ reportId }).lean();
      if (found) return found;
    }
    return memoryCollections.reports.get(reportId) || null;
  },

  async listReports(limit = 30) {
    ensureDiskLoaded();
    if (isMongoActive()) {
      return RobustnessReportModel.find().sort({ createdAt: -1 }).limit(limit).lean();
    }
    return Array.from(memoryCollections.reports.values())
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, limit);
  },

  // Gateway Logs
  async logGatewayRequest(entry) {
    ensureDiskLoaded();
    const doc = withTimestamps(entry);
    validateAgainstMongoose(GatewayLogModel, doc);
    memoryCollections.gatewayLogs.push(doc);
    if (isMongoActive()) {
      await GatewayLogModel.create(doc);
    } else {
      flushToDiskSync();
    }
    return doc;
  },

  async listGatewayLogs(limit = 200) {
    ensureDiskLoaded();
    if (isMongoActive()) {
      return GatewayLogModel.find().sort({ createdAt: -1 }).limit(limit).lean();
    }
    return [...memoryCollections.gatewayLogs].reverse().slice(0, limit);
  }
};
