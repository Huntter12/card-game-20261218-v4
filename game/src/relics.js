// Skyforge Bastion — 12 relics: permanent rule-benders won from elites,
// events and the boss. Each hook is checked by name in lanes-engine.js /
// campaign.js, so every relic below does exactly what its text says.

export const RELICS = [
  { id: "storm-capacitor", name: "Storm Capacitor", icon: "🔋", text: "+1 energy every turn.", hook: "energy" },
  { id: "spyglass",        name: "Admiral's Spyglass", icon: "🔭", text: "Draw +1 card each turn.", hook: "draw" },
  { id: "gilded-keel",     name: "Gilded Keel", icon: "🪙", text: "+35% gold from every victory.", hook: "gold" },
  { id: "aegis-core",      name: "Aegis Core", icon: "🛡️", text: "Your units deploy with +2 shield.", hook: "deployShield" },
  { id: "war-banner",      name: "War Banner", icon: "🚩", text: "Your units have +1 ATK.", hook: "unitAtk" },
  { id: "briar-hull",      name: "Briar Hull", icon: "🌵", text: "Enemies that strike the bastion take 3 back.", hook: "towerThorns" },
  { id: "phoenix-feather", name: "Phoenix Feather", icon: "🪶", text: "Once per campaign, survive lethal damage at 12 HP.", hook: "phoenix" },
  { id: "merchant-seal",   name: "Merchant's Seal", icon: "🧾", text: "Shop prices are 25% lower.", hook: "discount" },
  { id: "repair-drones",   name: "Repair Drones", icon: "🤖", text: "Repair 5 after every battle won.", hook: "postBattleHeal" },
  { id: "lucky-compass",   name: "Lucky Compass", icon: "🧭", text: "Drafts offer rarer cards.", hook: "luck" },
  { id: "thunder-heart",   name: "Thunder Heart", icon: "💛", text: "The storm gate takes 2 damage each turn.", hook: "gateChip" },
  { id: "captains-table",  name: "Captain's Table", icon: "🗺️", text: "+8 max bastion HP, repair 8 now.", hook: "maxHp" },
];

export const RELIC_BY_ID = Object.fromEntries(RELICS.map((r) => [r.id, r]));

export function relicById(id) {
  const relic = RELIC_BY_ID[id];
  if (!relic) throw new Error(`unknown relic id: ${id}`);
  return relic;
}

export function hasRelic(run, hook) {
  return run.relics.some((id) => RELIC_BY_ID[id] && RELIC_BY_ID[id].hook === hook);
}

export function unownedRelicIds(run) {
  return RELICS.filter((r) => !run.relics.includes(r.id)).map((r) => r.id);
}

export function randomRelicOffer(rng, run) {
  const pool = unownedRelicIds(run);
  return pool.length ? rng.pick(pool) : null;
}

export function shopDiscount(run) { return hasRelic(run, "discount") ? 0.25 : 0; }
export function draftLuck(run) { return hasRelic(run, "luck") ? 14 : 0; }
export function goldMultiplier(run) { return hasRelic(run, "gold") ? 1.35 : 1; }
