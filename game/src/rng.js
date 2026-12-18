// Skyforge Bastion — seeded random number generation.
// Every run is fully reproducible from its seed: the campaign map, the
// draft offers, shop stock, event outcomes and enemy wave plans all draw
// from one mulberry32 stream, so a seed printed on the title screen is a
// complete recipe for replaying (or sharing) that exact sky-campaign.

export function hashSeedString(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class SeededRng {
  constructor(seed) {
    this.seed = typeof seed === "string" ? hashSeedString(seed) : (seed >>> 0) || 1;
    this.next = mulberry32(this.seed);
    this.draws = 0;
  }
  float() { this.draws++; return this.next(); }
  range(min, max) { return min + Math.floor(this.float() * (max - min + 1)); }
  chance(probability) { return this.float() < probability; }
  pick(list) { return list[Math.floor(this.float() * list.length)]; }
  shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(this.float() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
  sample(list, count) { return this.shuffle(list).slice(0, Math.min(count, list.length)); }
  weighted(entries) {
    // entries: [{ value, weight }] — returns one value.
    const total = entries.reduce((sum, e) => sum + e.weight, 0);
    let roll = this.float() * total;
    for (const entry of entries) {
      roll -= entry.weight;
      if (roll <= 0) return entry.value;
    }
    return entries[entries.length - 1].value;
  }
}

export function dailySeed(date = new Date()) {
  return `skyforge-${date.getUTCFullYear()}-${date.getUTCMonth() + 1}-${date.getUTCDate()}`;
}

export function randomSeedLabel(rng) {
  const words = ["EMBER", "GALE", "ANVIL", "COMET", "HARBOR", "TEMPEST", "AURORA", "BASTION"];
  return `${rng.pick(words)}-${rng.range(100, 999)}`;
}
