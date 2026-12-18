// Skyforge Bastion — the card catalog: 36 named cards in three rarities.
//
// Two families share one deck:
//   UNIT  — deployed into one of the three sky-lanes; it holds that lane,
//           attacks the front enemy each turn, and bombards the storm gate
//           (or the boss) when its lane is clear.
//   SPELL — cast instantly: lane strikes, shields, stuns, repairs, draws.
//
// Keywords (all implemented in lanes-engine.js):
//   shield   starts with a shield pool that absorbs damage first
//   pierce   attacks ignore enemy shield
//   splash   attacks also hit every other enemy in the lane for half
//   heal     repairs the bastion tower when it attacks
//   stun    its attack stuns the target (skips its next action)
//   swift    attacks the turn it is deployed
//   thorns   attackers take damage back
//   guard    enemies in its lane must attack it (they already do — guard
//            also pulls the boss's volley onto this unit)
//   rally    other allied units gain +1 ATK while it lives
//   volatile explodes for damage to its whole lane when destroyed

export const RARITIES = {
  common:    { label: "COMMON",    frame: "#9fb7c9", glow: "rgba(159,183,201,.55)", weight: 62 },
  rare:      { label: "RARE",      frame: "#b06ee8", glow: "rgba(176,110,232,.75)", weight: 28 },
  legendary: { label: "LEGENDARY", frame: "#ffc93c", glow: "rgba(255,201,60,.9)",   weight: 10 },
};

export const KEYWORD_TEXT = {
  shield: "🛡 Shield", pierce: "🗡 Pierce", splash: "💥 Splash", heal: "💚 Mend",
  stun: "💫 Stun", swift: "⚡ Swift", thorns: "🌵 Thorns", guard: "🧱 Guard",
  rally: "📯 Rally", volatile: "🧨 Volatile",
};

// [id, name, rarity, kind, cost, atk, hp, icon, keywords, text, hue]
const RAW_CARDS = [
  // ---- common units: the bastion's backbone ----
  ["sky-squire",    "Sky Squire",        "common", "unit", 1, 2, 3, "🛡️", [], "A brave kid with a borrowed lance.", 205],
  ["balloon-archer","Balloon Archer",    "common", "unit", 1, 3, 2, "🎈", ["swift"], "Looses arrows before the basket settles.", 18],
  ["kite-rider",    "Kite Rider",        "common", "unit", 2, 3, 4, "🪁", [], "Rides the updraft straight into trouble.", 150],
  ["cog-sentry",    "Cog Sentry",        "common", "unit", 2, 2, 6, "⚙️", ["shield"], "Wound up, bolted down, utterly loyal.", 220],
  ["ember-imp",     "Ember Imp",         "common", "unit", 2, 4, 3, "🔥", ["volatile"], "Mostly spark. Entirely attitude.", 24],
  ["cloud-shepherd","Cloud Shepherd",    "common", "unit", 2, 2, 5, "🐑", ["heal"], "Patches hulls and herds stray cumulus.", 190],
  ["gale-lancer",   "Gale Lancer",       "common", "unit", 3, 5, 4, "🌪️", ["pierce"], "The wind files her lance to a needle.", 175],
  ["harbor-golem",  "Harbor Golem",      "common", "unit", 3, 3, 8, "⚓", ["guard"], "Built from a sunken dock and stubbornness.", 210],
  ["storm-pup",     "Storm Pup",         "common", "unit", 1, 2, 2, "🐶", ["swift"], "Fetches lightning. Brings it back sparking.", 48],
  ["brass-bard",    "Brass Bard",        "common", "unit", 3, 2, 5, "🎺", ["rally"], "Every lane fights louder beside her.", 42],
  // ---- rare units ----
  ["dawn-paladin",  "Dawn Paladin",      "rare", "unit", 4, 5, 7, "☀️", ["shield", "heal"], "Sworn to the first light over the bastion.", 45],
  ["void-harpooner","Void Harpooner",    "rare", "unit", 4, 7, 5, "🔱", ["pierce"], "Hooks storm-whales out of the deep sky.", 265],
  ["thunder-roc",   "Thunder Roc",       "rare", "unit", 5, 6, 6, "🦅", ["splash", "swift"], "Its wingbeat is a weather event.", 230],
  ["briar-titan",   "Briar Titan",       "rare", "unit", 5, 4, 11, "🌳", ["thorns", "guard"], "A garden that decided to hold the line.", 130],
  ["mirror-duelist","Mirror Duelist",    "rare", "unit", 3, 5, 5, "🪞", ["stun"], "You lose to your own reflection first.", 285],
  ["frost-admiral", "Frost Admiral",     "rare", "unit", 5, 5, 8, "❄️", ["stun", "rally"], "Freezes fleets mid-volley, then salutes.", 195],
  ["magma-forge",   "Magma Forge-Beast", "rare", "unit", 6, 8, 8, "🌋", ["splash", "volatile"], "A foundry that walks. Do not hug.", 12],
  ["night-owl",     "Night Owl Sniper",  "rare", "unit", 4, 8, 4, "🦉", ["pierce", "swift"], "One silent shot per moonrise. Or per turn.", 250],
  // ---- legendary units ----
  ["aurelia",       "Aurelia, Sky Queen","legendary", "unit", 7, 9, 10, "👑", ["rally", "shield", "heal"], "The bastion flies because she wills it.", 46],
  ["colossus",      "The Anvil Colossus","legendary", "unit", 8, 7, 16, "🗿", ["guard", "thorns", "splash"], "Forged in the heart of a falling star.", 28],
  ["tempest-dragon","Tempest Dragon",    "legendary", "unit", 8, 11, 9, "🐉", ["splash", "pierce", "swift"], "The storm fleet's oldest nightmare.", 160],
  ["phoenix",       "Phoenix of Dawn",   "legendary", "unit", 6, 7, 7, "🦚", ["heal", "volatile", "swift"], "Burns bright, falls brighter, returns.", 32],
  // ---- spells & tactics ----
  ["spark-volley",  "Spark Volley",      "common", "spell", 1, 3, 0, "✨", [], "Deal 3 to the front enemy in a lane.", 50],
  ["patch-hull",    "Patch the Hull",    "common", "spell", 1, 0, 0, "🔧", [], "Repair the bastion for 6.", 200],
  ["tailwind",      "Tailwind",          "common", "spell", 1, 0, 0, "🍃", [], "Draw 2 cards.", 140],
  ["aegis-flare",   "Aegis Flare",       "common", "spell", 2, 0, 0, "🔆", [], "Give a lane's unit +4 shield.", 44],
  ["chain-lightning","Chain Lightning",  "rare", "spell", 3, 4, 0, "⚡", [], "Deal 4 to EVERY enemy in a lane.", 52],
  ["skyfall",       "Skyfall",           "rare", "spell", 4, 8, 0, "☄️", [], "Deal 8 to the front enemy in a lane.", 20],
  ["deep-freeze",   "Deep Freeze",       "rare", "spell", 3, 0, 0, "🧊", [], "Stun every enemy in a lane.", 192],
  ["war-drums",     "War Drums",         "rare", "spell", 2, 0, 0, "🥁", [], "All your units gain +2 ATK this battle.", 8],
  ["second-wind",   "Second Wind",       "rare", "spell", 3, 0, 0, "🌬️", [], "Repair 8. Draw 2 cards.", 168],
  ["overcharge",    "Overcharge",        "common", "spell", 2, 0, 0, "🔋", [], "Gain 2 energy this turn.", 96],
  ["meteor-choir",  "Meteor Choir",      "legendary", "spell", 6, 6, 0, "🌠", [], "Deal 6 to ALL enemies in ALL lanes.", 275],
  ["dawn-nova",     "Dawn Nova",         "legendary", "spell", 5, 10, 0, "💛", [], "Deal 10 to a lane's front enemy. Repair 5.", 46],
  ["time-bell",     "The Time Bell",     "legendary", "spell", 4, 0, 0, "🔔", [], "Stun ALL enemies. Draw 2 cards.", 40],
  ["salvage-crew",  "Salvage Crew",      "common", "spell", 2, 0, 0, "🧲", [], "Gain 14 gold. Draw 1 card.", 36],
];

export const CARDS = RAW_CARDS.map(([id, name, rarity, kind, cost, atk, hp, icon, keywords, text, hue]) =>
  ({ id, name, rarity, kind, cost, atk, hp, icon, keywords, text, hue }));

export const CARD_BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));

export function cardById(id) {
  const card = CARD_BY_ID[id];
  if (!card) throw new Error(`unknown card id: ${id}`);
  return card;
}

export const UNIT_CARDS = CARDS.filter((c) => c.kind === "unit");
export const SPELL_CARDS = CARDS.filter((c) => c.kind === "spell");
export const LEGENDARY_CARDS = CARDS.filter((c) => c.rarity === "legendary");

// The deck every bastion-captain starts the campaign with (12 cards).
export function starterDeckIds() {
  return [
    "sky-squire", "sky-squire", "balloon-archer", "balloon-archer",
    "kite-rider", "cog-sentry", "ember-imp", "cloud-shepherd",
    "gale-lancer", "spark-volley", "patch-hull", "tailwind",
  ];
}

// Draft offers: rarity-weighted, never the same card twice in one offer.
export function draftOffer(rng, count = 3, luckBonus = 0) {
  const offer = [];
  const guard = new Set();
  while (offer.length < count) {
    const rarity = rng.weighted([
      { value: "common", weight: RARITIES.common.weight },
      { value: "rare", weight: RARITIES.rare.weight + luckBonus },
      { value: "legendary", weight: RARITIES.legendary.weight + luckBonus },
    ]);
    const pool = CARDS.filter((c) => c.rarity === rarity && !guard.has(c.id));
    if (!pool.length) continue;
    const card = rng.pick(pool);
    guard.add(card.id);
    offer.push(card.id);
  }
  return offer;
}

export function shopPriceFor(card, discount = 0) {
  const base = { common: 45, rare: 85, legendary: 150 }[card.rarity];
  return Math.max(10, Math.round(base * (1 - discount)));
}

export function upgradedCardId(id) { return id.endsWith("+") ? id : `${id}+`; }
export function baseCardId(id) { return id.endsWith("+") ? id.slice(0, -1) : id; }
export function isUpgraded(id) { return id.endsWith("+"); }

// Resolve a deck entry (possibly upgraded with "+") to effective stats.
export function resolveCard(id) {
  const base = cardById(baseCardId(id));
  if (!isUpgraded(id)) return { ...base, deckId: id, upgraded: false };
  return {
    ...base, deckId: id, upgraded: true,
    name: `${base.name} ★`,
    atk: base.atk ? base.atk + 2 : base.atk,
    hp: base.hp ? base.hp + 3 : base.hp,
    cost: Math.max(0, base.cost - (base.cost >= 5 ? 1 : 0)),
  };
}

export function deckSummary(deckIds) {
  const counts = { common: 0, rare: 0, legendary: 0, unit: 0, spell: 0 };
  for (const id of deckIds) {
    const card = resolveCard(id);
    counts[card.rarity]++;
    counts[card.kind]++;
  }
  return counts;
}
