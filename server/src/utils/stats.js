import { mean, standardDeviation, median, quantileSorted } from 'simple-statistics';
import { round as mathRound } from 'mathjs';
import { createRng } from './prng.js';

export function roundNum(val, decimals = 4) {
  if (val === null || val === undefined || !Number.isFinite(val)) return null;
  return Number(mathRound(val, decimals));
}

export function safeMean(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return 0;
  return mean(arr);
}

export function safeStd(arr) {
  if (!Array.isArray(arr) || arr.length < 2) return 0;
  // Sample standard deviation (Bessel corrected)
  const m = mean(arr);
  const sumSq = arr.reduce((acc, x) => acc + (x - m) ** 2, 0);
  return Math.sqrt(sumSq / (arr.length - 1));
}

export function pairedBootstrapCI(
  baselineValues,
  policyValues,
  { iterations = 1000, confidence = 0.95, seed = 'bootstrap-default' } = {}
) {
  const n = Math.min(baselineValues?.length || 0, policyValues?.length || 0);
  if (n === 0) {
    return {
      sampleSize: 0,
      meanDifference: null,
      stdDifference: null,
      medianDifference: null,
      ciLow: null,
      ciHigh: null,
      confidence,
      pairedDifferences: []
    };
  }

  const diffs = [];
  for (let i = 0; i < n; i += 1) {
    diffs.push(policyValues[i] - baselineValues[i]);
  }

  const meanDiff = safeMean(diffs);
  const stdDiff = safeStd(diffs);
  const medDiff = median(diffs);

  if (n < 2) {
    return {
      sampleSize: n,
      meanDifference: roundNum(meanDiff, 4),
      stdDifference: 0,
      medianDifference: roundNum(medDiff, 4),
      ciLow: null,
      ciHigh: null,
      confidence,
      pairedDifferences: diffs.map((d) => roundNum(d, 4))
    };
  }

  const rng = createRng(`bootstrap:${seed}:n=${n}`);
  const bootMeans = [];
  for (let b = 0; b < iterations; b += 1) {
    let sum = 0;
    for (let i = 0; i < n; i += 1) {
      const idx = rng.int(0, n - 1);
      sum += diffs[idx];
    }
    bootMeans.push(sum / n);
  }
  bootMeans.sort((a, b) => a - b);

  const alpha = 1 - confidence;
  const ciLow = quantileSorted(bootMeans, alpha / 2);
  const ciHigh = quantileSorted(bootMeans, 1 - alpha / 2);

  return {
    sampleSize: n,
    meanDifference: roundNum(meanDiff, 4),
    stdDifference: roundNum(stdDiff, 4),
    medianDifference: roundNum(medDiff, 4),
    ciLow: roundNum(ciLow, 4),
    ciHigh: roundNum(ciHigh, 4),
    confidence,
    pairedDifferences: diffs.map((d) => roundNum(d, 4))
  };
}

export function safePearsonCorrelation(xs, ys) {
  const n = Math.min(xs?.length || 0, ys?.length || 0);
  if (n < 2) {
    return { correlation: null, defined: false, reason: 'insufficient_length' };
  }
  const mx = safeMean(xs.slice(0, n));
  const my = safeMean(ys.slice(0, n));
  let num = 0;
  let dxSq = 0;
  let dySq = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    num += dx * dy;
    dxSq += dx * dx;
    dySq += dy * dy;
  }
  if (dxSq < 1e-12 || dySq < 1e-12) {
    return { correlation: null, defined: false, reason: 'zero_variance' };
  }
  const r = Math.max(-1, Math.min(1, num / Math.sqrt(dxSq * dySq)));
  return { correlation: roundNum(r, 4), defined: true, reason: null };
}

export function computePairwiseDirectionCorrelation(directionVectorsByTrader) {
  const ids = Object.keys(directionVectorsByTrader || {});
  const n = ids.length;
  const matrix = ids.map(() => new Array(n).fill(0));
  const validCorrelations = [];
  let zeroVariancePairs = 0;

  for (let i = 0; i < n; i += 1) {
    matrix[i][i] = 1;
    for (let j = i + 1; j < n; j += 1) {
      const res = safePearsonCorrelation(
        directionVectorsByTrader[ids[i]],
        directionVectorsByTrader[ids[j]]
      );
      if (res.defined && res.correlation !== null) {
        matrix[i][j] = res.correlation;
        matrix[j][i] = res.correlation;
        validCorrelations.push(res.correlation);
      } else {
        // Zero-variance histories contribute 0 linear covariation in display matrix
        // while tracked explicitly in metadata
        matrix[i][j] = 0;
        matrix[j][i] = 0;
        zeroVariancePairs += 1;
      }
    }
  }

  const totalOffDiagPairs = (n * (n - 1)) / 2;
  // Mean pairwise correlation treats zero-variance inactive pairs as 0 directional correlation
  // so dead/holding books are not artificially inflated, while also reporting active-only correlation.
  const allPairSum = validCorrelations.reduce((acc, r) => acc + r, 0);
  const meanCorrelation =
    totalOffDiagPairs > 0 ? roundNum(allPairSum / totalOffDiagPairs, 4) : 0;
  const activeOnlyCorrelation =
    validCorrelations.length > 0 ? roundNum(safeMean(validCorrelations), 4) : null;

  return {
    traderIds: ids,
    matrix,
    meanCorrelation,
    activeOnlyCorrelation,
    validPairCount: validCorrelations.length,
    zeroVariancePairs,
    totalPairs: totalOffDiagPairs
  };
}

export function calculateEffectiveIndependentTraders(n, correlation) {
  if (!Number.isFinite(n) || n <= 0) {
    return { nEff: null, defined: false, reason: 'invalid_trader_count' };
  }
  if (n === 1) {
    return { nEff: 1, defined: true, reason: null };
  }
  if (correlation === null || correlation === undefined || !Number.isFinite(correlation)) {
    return { nEff: n, defined: false, reason: 'undefined_correlation_defaulted_uncorrelated' };
  }
  const denom = 1 + (n - 1) * correlation;
  if (denom <= 1e-6) {
    return { nEff: null, defined: false, reason: 'non_positive_denominator' };
  }
  const raw = n / denom;
  // Cap at [1, n] for interpretability when mild negative sample correlation occurs,
  // while returning rawUnclamped for transparency.
  const clamped = Math.max(1, Math.min(n, raw));
  return {
    nEff: roundNum(clamped, 2),
    rawNEff: roundNum(raw, 2),
    denominator: roundNum(denom, 4),
    defined: true,
    reason: null
  };
}

export function calculateVarianceDecomposition(effectsByGroup) {
  // effectsByGroup: { modelKey: [d_seed1, d_seed2, ...] }
  const groups = Object.entries(effectsByGroup || {}).filter(
    ([, vals]) => Array.isArray(vals) && vals.length > 0
  );
  if (groups.length < 2) {
    return {
      betweenModelVariance: null,
      withinModelVariance: null,
      betweenModelShare: null,
      fragilityRatio: undefined,
      relativeFragility: undefined
    };
  }

  const allValues = [];
  const groupMeans = [];
  const withinVars = [];

  for (const [, vals] of groups) {
    allValues.push(...vals);
    groupMeans.push(safeMean(vals));
    if (vals.length >= 2) {
      withinVars.push(standardDeviation(vals) ** 2);
    }
  }

  const grandMean = safeMean(allValues);
  const betweenVar =
    groupMeans.reduce((acc, gm) => acc + (gm - grandMean) ** 2, 0) / (groupMeans.length - 1);
  const withinVar = withinVars.length > 0 ? safeMean(withinVars) : 0;
  const totalVar = betweenVar + withinVar;

  const betweenStd = Math.sqrt(betweenVar);
  const effectRange = Math.max(...groupMeans) - Math.min(...groupMeans);

  // Return undefined when ratios have unstable denominators
  const unstableDenom = Math.abs(grandMean) < 0.15;
  const fragilityRatio = unstableDenom ? undefined : roundNum(betweenStd / Math.abs(grandMean), 4);
  const relativeFragility = unstableDenom
    ? undefined
    : roundNum(effectRange / Math.abs(grandMean), 4);

  return {
    grandMeanEffect: roundNum(grandMean, 4),
    betweenModelVariance: roundNum(betweenVar, 4),
    withinModelVariance: roundNum(withinVar, 4),
    betweenModelShare: totalVar > 1e-9 ? roundNum(betweenVar / totalVar, 4) : 0,
    crossModelEffectRange: roundNum(effectRange, 4),
    fragilityRatio,
    relativeFragility,
    denominatorStable: !unstableDenom
  };
}
