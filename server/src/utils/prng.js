// Deterministic seeded PRNG utilities (cyrb128 hash + mulberry32 generator)
// Separates exogenous market randomness from individual trader randomness
// so paired multi-scenario comparisons remain strictly matched.

export function hashSeedString(str) {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0, k; i < str.length; i += 1) {
    k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  return (h1 ^ h2 ^ h3 ^ h4) >>> 0;
}

export function mulberry32(seedInt) {
  let a = seedInt >>> 0;
  return function nextFloat() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRng(seedKey) {
  const seedInt = hashSeedString(String(seedKey));
  const next = mulberry32(seedInt);

  return {
    next,
    range(min, max) {
      return min + next() * (max - min);
    },
    int(min, maxInclusive) {
      return Math.floor(min + next() * (maxInclusive - min + 1));
    },
    normal(mean = 0, std = 1) {
      // Box-Muller transform
      const u1 = Math.max(1e-12, next());
      const u2 = next();
      const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
      return mean + z0 * std;
    },
    pick(arr) {
      if (!arr || arr.length === 0) return undefined;
      return arr[Math.floor(next() * arr.length)];
    },
    weightedPick(items, weights) {
      const total = weights.reduce((acc, w) => acc + Math.max(0, w), 0);
      if (total <= 0) return items[0];
      let r = next() * total;
      for (let i = 0; i < items.length; i += 1) {
        r -= Math.max(0, weights[i]);
        if (r <= 0) return items[i];
      }
      return items[items.length - 1];
    }
  };
}

export function createPairedStreams(seed) {
  return {
    exogenous: createRng(`seed:${seed}:exogenous_market`),
    populationInit: createRng(`seed:${seed}:population_init`),
    forTraderTick(traderId, tick) {
      return createRng(`seed:${seed}:trader:${traderId}:tick:${tick}`);
    }
  };
}
