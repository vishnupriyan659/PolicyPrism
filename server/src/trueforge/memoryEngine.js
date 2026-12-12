import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MEMORY_FILE = path.resolve(__dirname, '../../data/scoped-agent-memory.json');

// Phase 6 — Cross-Session Scoped Memory Engine with Contamination Guard
// Stores previous configs, weak scenarios, policy violations, model failure patterns,
// historical evaluation summaries, and previously tested parameter combinations.
// Isolates independent namespaces so unrelated experiments never contaminate one another.

let memoryEntries = [];
let loaded = false;

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  try {
    if (fs.existsSync(MEMORY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(MEMORY_FILE, 'utf8'));
      if (Array.isArray(parsed)) memoryEntries = parsed;
    }
  } catch {
    memoryEntries = [];
  }
}

function persistMemory() {
  if (process.env.NODE_ENV === 'test') return;
  try {
    fs.mkdirSync(path.dirname(MEMORY_FILE), { recursive: true });
    fs.writeFileSync(MEMORY_FILE, JSON.stringify(memoryEntries.slice(-100), null, 2), 'utf8');
  } catch {
    // non-fatal
  }
}

export function buildMemoryScopeKey({
  ruleType = 'price_triggered_halt',
  shockIntensity = 0.14,
  marketSymbol = 'PRISM-EQ'
} = {}) {
  const shockBand =
    shockIntensity < 0.11 ? 'mild' : shockIntensity <= 0.17 ? 'severe' : 'extreme';
  return `${marketSymbol}::${ruleType}::shock_${shockBand}`;
}

export function recordCrossSessionMemory({
  traceId,
  experimentId,
  ruleType,
  shockIntensity = 0.14,
  marketSymbol = 'PRISM-EQ',
  testedParameter,
  testedValues = [],
  bestValue = null,
  bestEffect = null,
  weakScenarios = [],
  policyViolations = [],
  modelFailurePatterns = [],
  verdictClassification = 'UNDERPOWERED',
  summary = ''
}) {
  ensureLoaded();
  const scopeKey = buildMemoryScopeKey({ ruleType, shockIntensity, marketSymbol });
  const record = {
    memoryId: `MEM-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    scopeKey,
    traceId,
    experimentId,
    ruleType,
    shockIntensity,
    testedParameter,
    testedValues,
    bestValue,
    bestEffect,
    weakScenarios,
    policyViolations,
    modelFailurePatterns,
    verdictClassification,
    summary
  };
  memoryEntries.push(record);
  persistMemory();
  return record;
}

export function queryScopedMemory({
  ruleType = 'price_triggered_halt',
  shockIntensity = 0.14,
  marketSymbol = 'PRISM-EQ',
  maxAgeHours = 168,
  isolatedExperiment = false
} = {}) {
  ensureLoaded();
  if (isolatedExperiment) {
    return {
      scopeKey: 'ISOLATED_CLEAN_SLATE',
      matchedRecordsCount: 0,
      excludedUnrelatedCount: memoryEntries.length,
      excludedStaleCount: 0,
      previouslyTestedValues: [],
      priorBestValue: null,
      weakScenarios: [],
      policyViolations: [],
      modelFailurePatterns: [],
      records: []
    };
  }

  const targetScope = buildMemoryScopeKey({ ruleType, shockIntensity, marketSymbol });
  const now = Date.now();
  const maxAgeMs = maxAgeHours * 3600 * 1000;

  let excludedUnrelatedCount = 0;
  let excludedStaleCount = 0;
  const matched = [];

  for (const entry of memoryEntries) {
    const ageMs = now - new Date(entry.createdAt).getTime();
    if (Number.isFinite(ageMs) && ageMs > maxAgeMs) {
      excludedStaleCount += 1;
      continue;
    }
    if (entry.scopeKey !== targetScope) {
      excludedUnrelatedCount += 1;
      continue;
    }
    matched.push(entry);
  }

  const testedSet = new Set();
  const weakScenarios = [];
  const policyViolations = [];
  const modelFailurePatterns = [];

  for (const m of matched) {
    for (const v of m.testedValues || []) testedSet.add(Number(v));
    for (const w of m.weakScenarios || []) {
      if (!weakScenarios.includes(w)) weakScenarios.push(w);
    }
    for (const pv of m.policyViolations || []) {
      if (!policyViolations.includes(pv)) policyViolations.push(pv);
    }
    for (const mf of m.modelFailurePatterns || []) {
      if (!modelFailurePatterns.includes(mf)) modelFailurePatterns.push(mf);
    }
  }

  const latestWithBest = [...matched]
    .reverse()
    .find((m) => typeof m.bestValue === 'number' && Number.isFinite(m.bestValue));

  return {
    scopeKey: targetScope,
    matchedRecordsCount: matched.length,
    excludedUnrelatedCount,
    excludedStaleCount,
    previouslyTestedValues: Array.from(testedSet).sort((a, b) => a - b),
    priorBestValue: latestWithBest?.bestValue ?? null,
    priorBestTraceId: latestWithBest?.traceId ?? null,
    weakScenarios: weakScenarios.slice(0, 6),
    policyViolations: policyViolations.slice(0, 6),
    modelFailurePatterns: modelFailurePatterns.slice(0, 6),
    records: matched.slice(-5)
  };
}

export function resetScopedMemoryForTests() {
  memoryEntries = [];
  loaded = true;
}
