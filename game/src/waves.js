// Skyforge Bastion — the storm fleet: 10 enemy types with named AI,
// wave plans per campaign node, and the boss that ends the campaign.
//
// Enemy behaviour is a readable intent, shown on the unit before it acts:
//   advance — flies one step closer to the bastion (3 steps per lane)
//   strike  — attacks the unit holding its lane, or the bastion itself
//   volley  — ranged: strikes from any step, never advances
//   summon  — calls a smaller craft into its lane instead of attacking
//   mend    — repairs its allies; kill it first
//   shield  — raises shield on itself and its lane-mates

export const ENEMIES = [
  { id: "rust-drone",   name: "Rust Drone",      icon: "🛸", atk: 2, hp: 4,  ai: "advance", hue: 20,  text: "Scrap with a propeller and a grudge." },
  { id: "squall-bat",   name: "Squall Bat",      icon: "🦇", atk: 3, hp: 3,  ai: "advance", hue: 265, text: "Screams in Morse. It spells trouble." },
  { id: "cannon-kite",  name: "Cannon Kite",     icon: "🪁", atk: 3, hp: 5,  ai: "volley",  hue: 350, text: "A kite. With a cannon. Obviously." },
  { id: "ironclad",     name: "Ironclad Ram",    icon: "🚢", atk: 4, hp: 10, ai: "advance", hue: 215, shield: 3, text: "Armour first, questions never." },
  { id: "hex-balloon",  name: "Hex Balloon",     icon: "🎃", atk: 2, hp: 6,  ai: "summon",  hue: 285, text: "Pops out drones like party favours." },
  { id: "mending-barge",name: "Mending Barge",   icon: "⛵", atk: 1, hp: 8,  ai: "mend",    hue: 150, text: "The fleet's floating hospital. Sink it." },
  { id: "storm-knight", name: "Storm Knight",    icon: "♞",  atk: 6, hp: 9,  ai: "advance", hue: 240, shield: 2, text: "Sworn to the Tempest Throne." },
  { id: "glass-wasp",   name: "Glass Wasp",      icon: "🐝", atk: 5, hp: 4,  ai: "advance", hue: 48,  text: "Beautiful, fragile, extremely rude." },
  { id: "aegis-frigate",name: "Aegis Frigate",   icon: "🛡️", atk: 3, hp: 12, ai: "shield",  hue: 190, shield: 4, text: "A wall that learned to sail." },
  { id: "dread-zeppelin",name: "Dread Zeppelin", icon: "🎈", atk: 7, hp: 14, ai: "volley",  hue: 0,   text: "Its shadow arrives before its bombs." },
];

export const ENEMY_BY_ID = Object.fromEntries(ENEMIES.map((e) => [e.id, e]));

export const BOSS = {
  id: "tempest-throne",
  name: "THE TEMPEST THRONE",
  icon: "🌩️",
  hp: 90,
  volley: 7,
  text: "The storm fleet's flagship-fortress. Break it, and the sky is yours.",
  intents: ["volley", "summon", "volley", "tempest", "summon"],
};

export const LANE_NAMES = ["Dawn Lane", "Zenith Lane", "Dusk Lane"];
export const LANE_ICONS = ["🌅", "☀️", "🌇"];
export const LANE_STEPS = 3; // step 2 = at the gate, step 0 = at the bastion

const WAVE_TABLES = {
  battle: [
    ["rust-drone", "rust-drone", "squall-bat"],
    ["squall-bat", "cannon-kite", "rust-drone", "glass-wasp"],
    ["ironclad", "squall-bat", "cannon-kite", "hex-balloon", "rust-drone"],
  ],
  elite: [
    ["storm-knight", "glass-wasp", "mending-barge", "squall-bat"],
    ["aegis-frigate", "cannon-kite", "storm-knight", "hex-balloon"],
    ["dread-zeppelin", "storm-knight", "glass-wasp", "mending-barge", "ironclad"],
  ],
  boss: [
    ["storm-knight", "cannon-kite", "squall-bat"],
    ["hex-balloon", "glass-wasp", "aegis-frigate"],
    ["dread-zeppelin", "storm-knight", "mending-barge"],
  ],
};

// A wave plan is a list of spawns: [{ turn, lane, enemyId }]. Depth (the
// campaign column) and difficulty scale enemy stats, not just counts.
export function makeWavePlan(rng, nodeType, depth, difficulty) {
  const table = WAVE_TABLES[nodeType] || WAVE_TABLES.battle;
  const roster = table[Math.min(table.length - 1, Math.floor(depth / 3))];
  const spawns = [];
  const waves = nodeType === "boss" ? 3 : nodeType === "elite" ? 3 : 2 + (depth >= 4 ? 1 : 0);
  for (let wave = 0; wave < waves; wave++) {
    const size = nodeType === "battle" ? 2 + wave : 3;
    for (let i = 0; i < size; i++) {
      spawns.push({
        turn: 1 + wave * 2,
        lane: rng.range(0, 2),
        enemyId: roster[(wave * 2 + i + rng.range(0, 1)) % roster.length],
      });
    }
  }
  // Guarantee early pressure in every lane on turn 1.
  if (!spawns.some((s) => s.turn === 1 && s.lane === 1)) {
    spawns.push({ turn: 1, lane: 1, enemyId: roster[0] });
  }
  return { spawns, waves, statScale: 1 + depth * 0.08 + (difficulty - 1) * 0.25 };
}

export function gateHpFor(nodeType, depth, difficulty) {
  const base = { battle: 26, elite: 40, boss: BOSS.hp }[nodeType] || 26;
  return Math.round(base * (1 + depth * 0.06 + (difficulty - 1) * 0.2));
}

export function goldRewardFor(nodeType, depth, rng) {
  const base = { battle: 32, elite: 65, boss: 160 }[nodeType] || 32;
  return base + depth * 4 + rng.range(0, 10);
}

export function intentLabel(enemy) {
  if (enemy.stunned > 0) return "💫 STUNNED";
  switch (enemy.ai) {
    case "volley": return `🎯 VOLLEY ${enemy.atk}`;
    case "summon": return "🛸 SUMMONS";
    case "mend": return "💚 MENDS 4";
    case "shield": return "🛡 SHIELDS";
    default: return enemy.step > 0 && !enemy.blocked ? "➡ ADVANCES" : `⚔ STRIKES ${enemy.atk}`;
  }
}

export function bossIntentFor(turn) {
  const intent = BOSS.intents[(turn - 1) % BOSS.intents.length];
  return {
    kind: intent,
    label: intent === "volley" ? `🎯 VOLLEY ${BOSS.volley}`
      : intent === "summon" ? "🛸 LAUNCHES CRAFT"
      : "🌩 TEMPEST: ALL LANES 4",
  };
}
