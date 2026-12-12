import { Worker } from 'node:worker_threads';
import { z } from 'zod';

// Phase 7 — Genuine Isolated Statistical Execution Sandbox
// Executes statistical computations inside a dedicated Worker Thread with V8 heap resourceLimits
// + frozen null-prototype node:vm context (zero fs, net, process, require, or global env access)
// + strict wall-clock kill timeout + Zod output schema validation.

export const SandboxStatsOutputZodSchema = z.object({
  sampleSize: z.number().int().min(0),
  meanDifference: z.number().nullable(),
  stdDifference: z.number().nullable(),
  ciLow: z.number().nullable(),
  ciHigh: z.number().nullable(),
  nEff: z.number().nullable().optional(),
  betweenModelShare: z.number().nullable().optional(),
  fragilityRatio: z.number().nullable().optional(),
  sandboxMeta: z.object({
    isolatedWorker: z.literal(true),
    maxOldGenerationSizeMb: z.number(),
    timeoutMs: z.number(),
    durationMs: z.number()
  })
});

const WORKER_BOOTSTRAP_SOURCE = `
const { parentPort, workerData } = require('node:worker_threads');
const vm = require('node:vm');

try {
  const frozenInputs = Object.freeze(JSON.parse(JSON.stringify(workerData.inputs || {})));
  const safeMath = Object.freeze({
    abs: Math.abs,
    sqrt: Math.sqrt,
    min: Math.min,
    max: Math.max,
    floor: Math.floor,
    ceil: Math.ceil,
    round: Math.round,
    log: Math.log,
    cos: Math.cos,
    PI: Math.PI,
    imul: Math.imul,
    pow: Math.pow
  });

  // Null-prototype sandbox: no process, require, fs, net, fetch, Buffer, or timers
  const contextObj = Object.create(null);
  contextObj.inputs = frozenInputs;
  contextObj.Math = safeMath;
  contextObj.Number = Number;
  contextObj.Array = Array;
  contextObj.Object = Object;
  const vmContext = vm.createContext(contextObj, {
    codeGeneration: { strings: false, wasm: false }
  });

  const wrappedCode = '"use strict"; (function(inputs, Math) { ' + workerData.code + ' })(inputs, Math);';
  const result = vm.runInContext(wrappedCode, vmContext, {
    timeout: workerData.vmTimeoutMs,
    displayErrors: false
  });

  parentPort.postMessage({ ok: true, result });
} catch (err) {
  parentPort.postMessage({
    ok: false,
    errorName: err && err.name ? err.name : 'SandboxError',
    errorMessage: err && err.message ? err.message : String(err)
  });
}
`;

export async function runInStatisticalSandbox({
  code,
  inputs = {},
  timeoutMs = 1500,
  maxOldGenerationSizeMb = 48,
  outputSchema = null
}) {
  // Pre-scan obvious forbidden tokens for defense-in-depth before spawning isolate
  const forbiddenPattern = /\b(process|require|import|child_process|fs|net|http|https|globalThis|Function|eval)\b/;
  if (forbiddenPattern.test(String(code))) {
    const err = new Error(
      'Sandbox security violation: access to host process, modules, network, or dynamic code generation is prohibited.'
    );
    err.code = 'SANDBOX_PERMISSION_DENIED';
    throw err;
  }

  const start = performance.now();

  const rawResult = await new Promise((resolve, reject) => {
    const worker = new Worker(WORKER_BOOTSTRAP_SOURCE, {
      eval: true,
      workerData: {
        code: String(code),
        inputs,
        vmTimeoutMs: Math.max(50, timeoutMs - 50)
      },
      resourceLimits: {
        maxOldGenerationSizeMb,
        maxYoungGenerationSizeMb: 16,
        stackSizeMb: 4
      }
    });

    let settled = false;
    const timer = setTimeout(async () => {
      if (settled) return;
      settled = true;
      await worker.terminate();
      const tErr = new Error(`Statistical sandbox terminated after exceeding ${timeoutMs}ms limit.`);
      tErr.code = 'SANDBOX_TIMEOUT';
      reject(tErr);
    }, timeoutMs);

    worker.on('message', (msg) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      if (!msg?.ok) {
        const isTimeout = String(msg?.errorMessage || '').toLowerCase().includes('timed out');
        const sErr = new Error(msg?.errorMessage || 'Sandbox execution failed.');
        sErr.code = isTimeout ? 'SANDBOX_TIMEOUT' : 'SANDBOX_EXECUTION_ERROR';
        reject(sErr);
        return;
      }
      resolve(msg.result);
    });

    worker.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      const wErr = new Error(err?.message || 'Worker resource limit exceeded.');
      wErr.code =
        String(err?.code || '').includes('ERR_WORKER_OUT_OF_MEMORY')
          ? 'SANDBOX_MEMORY_LIMIT'
          : 'SANDBOX_WORKER_ERROR';
      reject(wErr);
    });

    worker.on('exit', (exitCode) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (exitCode !== 0) {
        const eErr = new Error(`Sandbox worker exited abnormally with code ${exitCode}.`);
        eErr.code = 'SANDBOX_MEMORY_LIMIT';
        reject(eErr);
      }
    });
  });

  const durationMs = Math.max(1, Math.round(performance.now() - start));
  const enriched =
    rawResult && typeof rawResult === 'object' && !Array.isArray(rawResult)
      ? {
          ...rawResult,
          sandboxMeta: {
            isolatedWorker: true,
            maxOldGenerationSizeMb,
            timeoutMs,
            durationMs
          }
        }
      : rawResult;

  if (outputSchema) {
    return outputSchema.parse(enriched);
  }
  return enriched;
}

export async function computeSandboxedBootstrapStats({
  baselineValues = [],
  policyValues = [],
  traderCount = 5,
  pairwiseCorrelation = 0,
  seedInt = 4242,
  timeoutMs = 1500
}) {
  const code = `
    const base = inputs.baselineValues || [];
    const pol = inputs.policyValues || [];
    const n = Math.min(base.length, pol.length);
    if (n === 0) {
      return {
        sampleSize: 0,
        meanDifference: null,
        stdDifference: null,
        ciLow: null,
        ciHigh: null,
        nEff: null
      };
    }
    const diffs = [];
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const d = pol[i] - base[i];
      diffs.push(d);
      sum += d;
    }
    const meanDiff = sum / n;
    let stdDiff = 0;
    if (n >= 2) {
      let sq = 0;
      for (let i = 0; i < n; i++) sq += (diffs[i] - meanDiff) * (diffs[i] - meanDiff);
      stdDiff = Math.sqrt(sq / (n - 1));
    }

    let ciLow = null;
    let ciHigh = null;
    if (n >= 2) {
      let a = (inputs.seedInt || 4242) >>> 0;
      const nextRand = function() {
        a = (a + 1831565813) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      const boots = [];
      for (let b = 0; b < 1000; b++) {
        let bSum = 0;
        for (let i = 0; i < n; i++) {
          const idx = Math.floor(nextRand() * n);
          bSum += diffs[idx];
        }
        boots.push(bSum / n);
      }
      boots.sort(function(x, y) { return x - y; });
      ciLow = Math.round(boots[25] * 10000) / 10000;
      ciHigh = Math.round(boots[975] * 10000) / 10000;
    }

    const N = inputs.traderCount || 1;
    const rho = inputs.pairwiseCorrelation || 0;
    const denom = 1 + (N - 1) * rho;
    const nEff = denom > 0.000001 ? Math.round(Math.max(1, Math.min(N, N / denom)) * 100) / 100 : null;

    return {
      sampleSize: n,
      meanDifference: Math.round(meanDiff * 10000) / 10000,
      stdDifference: Math.round(stdDiff * 10000) / 10000,
      ciLow: ciLow,
      ciHigh: ciHigh,
      nEff: nEff
    };
  `;

  return runInStatisticalSandbox({
    code,
    inputs: { baselineValues, policyValues, traderCount, pairwiseCorrelation, seedInt },
    timeoutMs,
    outputSchema: SandboxStatsOutputZodSchema
  });
}
