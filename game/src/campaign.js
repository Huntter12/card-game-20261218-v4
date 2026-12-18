// Skyforge Bastion — the sky-campaign: a branching map of floating
// islands (battle / elite / shop / rest / event / boss), the sky-market,
// rest-site choices, and five story events with real trade-offs.

import { draftOffer, shopPriceFor, resolveCard, upgradedCardId, isUpgraded } from "./cards-catalog.js";
import { randomRelicOffer, shopDiscount, draftLuck } from "./relics.js";

export const NODE_TYPES = {
  battle: { icon: "⚔️", label: "Battle", blurb: "Storm craft ahead. Draft a card after." },
  elite:  { icon: "💀", label: "Elite", blurb: "A dread squadron. Win a relic." },
  shop:   { icon: "🪙", label: "Sky-Market", blurb: "Cards, a relic, repairs, card removal." },
  rest:   { icon: "🔥", label: "Rest Island", blurb: "Repair 30% or forge an upgrade ★." },
  event:  { icon: "❓", label: "Strange Signal", blurb: "Something glitters in the clouds…" },
  boss:   { icon: "🌩️", label: "THE TEMPEST THRONE", blurb: "Break the flagship. Win the sky." },
  start:  { icon: "🏰", label: "Skyforge Bastion", blurb: "Home. The lanes begin here." },
};

export const CAMPAIGN_COLUMNS = 8;

// Columns 0..6 are islands; column 7 is the boss. Each node links to
// nodes in the next column within one row, so routes genuinely branch.
export function generateCampaignMap(rng) {
  const columns = [];
  for (let depth = 0; depth < CAMPAIGN_COLUMNS - 1; depth++) {
    const rows = depth === 0 ? 2 : rng.range(2, 3);
    const column = [];
    for (let row = 0; row < rows; row++) {
      let type;
      if (depth === 0) type = "battle";
      else if (depth === 3 && row === 0) type = "shop";
      else if (depth === 5 && row === rows - 1) type = "rest";
      else type = rng.weighted([
        { value: "battle", weight: 46 }, { value: "elite", weight: 16 },
        { value: "shop", weight: 12 }, { value: "rest", weight: 12 },
        { value: "event", weight: 14 },
      ]);
      column.push({ id: `n${depth}-${row}`, depth, row, type, done: false });
    }
    columns.push(column);
  }
  columns.push([{ id: "n7-0", depth: 7, row: 1, type: "boss", done: false }]);
  return columns;
}

export function reachableNodes(map, current) {
  if (!current) return map[0].slice();
  const next = map[current.depth + 1] || [];
  return next.filter((node) => Math.abs(node.row - current.row) <= 1 || node.type === "boss");
}

export function nodeById(map, id) {
  for (const column of map) for (const node of column) if (node.id === id) return node;
  return null;
}

// ---- sky-market -----------------------------------------------------------

export function makeShopStock(rng, run) {
  const discount = shopDiscount(run);
  const cards = draftOffer(rng, 3, draftLuck(run)).map((id) => ({
    kind: "card", id, price: shopPriceFor(resolveCard(id), discount), sold: false,
  }));
  const relicId = randomRelicOffer(rng, run);
  return {
    cards,
    relic: relicId ? { kind: "relic", id: relicId, price: Math.round(140 * (1 - discount)), sold: false } : null,
    repair: { kind: "repair", price: Math.round(50 * (1 - discount)), sold: false },
    remove: { kind: "remove", price: Math.round(60 * (1 - discount)), sold: false },
  };
}

export function buyShopItem(run, item) {
  if (!item || item.sold || run.gold < item.price) return false;
  run.gold -= item.price;
  item.sold = true;
  if (item.kind === "card") run.deck.push(item.id);
  if (item.kind === "relic") grantRelic(run, item.id);
  if (item.kind === "repair") run.towerHp = Math.min(run.towerMax, run.towerHp + 18);
  return true;
}

export function grantRelic(run, relicId) {
  if (run.relics.includes(relicId)) return false;
  run.relics.push(relicId);
  if (relicId === "captains-table") {
    run.towerMax += 8;
    run.towerHp = Math.min(run.towerMax, run.towerHp + 8);
  }
  return true;
}

// ---- rest island ----------------------------------------------------------

export function restRepairAmount(run) { return Math.round(run.towerMax * 0.3); }

export function applyRestRepair(run) {
  const healed = Math.min(restRepairAmount(run), run.towerMax - run.towerHp);
  run.towerHp += healed;
  return healed;
}

export function upgradeableDeckIndexes(run) {
  return run.deck.map((id, i) => ({ id, i })).filter(({ id }) => !isUpgraded(id));
}

export function applyUpgrade(run, deckIndex) {
  if (deckIndex < 0 || deckIndex >= run.deck.length || isUpgraded(run.deck[deckIndex])) return false;
  run.deck[deckIndex] = upgradedCardId(run.deck[deckIndex]);
  return true;
}

export function removeCardFromDeck(run, deckIndex) {
  if (run.deck.length <= 8 || deckIndex < 0 || deckIndex >= run.deck.length) return null;
  return run.deck.splice(deckIndex, 1)[0];
}

// ---- story events ---------------------------------------------------------
// Each choice returns a result line; effects are applied immediately.

export const EVENTS = [
  {
    id: "wrecked-galleon", icon: "🚢", title: "The Wrecked Sky-Galleon",
    text: "A storm-fleet galleon hangs broken in the clouds, cargo nets still full. Boarding her is easy. Leaving might not be.",
    choices: [
      { label: "Loot the cargo (+70 gold, bastion -6 HP)", apply(run) { run.gold += 70; hurt(run, 6); return "You haul away 70 gold of salvage — and a parting broadside dents the hull."; } },
      { label: "Strip her for parts (repair 14)", apply(run) { heal(run, 14); return "Her timbers patch your hull beautifully. +14 HP."; } },
      { label: "Sail on", apply() { return "Some wrecks are best left to the clouds."; } },
    ],
  },
  {
    id: "cloud-oracle", icon: "🔮", title: "The Cloud Oracle",
    text: "An old woman sits cross-legged on nothing at all. \"A card for your future, captain? The price is only a memory.\"",
    choices: [
      { label: "Trade a memory (draft a rare+ card, lose 30 gold)", apply(run, rng) {
          if (run.gold < 30) return "You have no gold to sweeten the memory. She waves you off.";
          run.gold -= 30;
          const id = draftOffer(rng, 1, 40)[0];
          run.deck.push(id);
          return `She whispers a name you will never forget: ${resolveCard(id).name} joins your deck.`;
        } },
      { label: "Ask about the Throne (repair 8, +1 max HP)", apply(run) { run.towerMax += 1; heal(run, 8); return "\"Aim for the heart of the storm.\" The crew stands taller."; } },
      { label: "Decline politely", apply() { return "She shrugs and dissolves into mist."; } },
    ],
  },
  {
    id: "stowaway-imp", icon: "👺", title: "The Stowaway Imp",
    text: "Something small and sparking has been living in the powder magazine. It grins. It is holding a match.",
    choices: [
      { label: "Recruit it (gain Ember Imp ★)", apply(run) { run.deck.push("ember-imp+"); return "The imp salutes with the match. Ember Imp ★ joins the crew!"; } },
      { label: "Bribe it away (-40 gold, repair 10)", apply(run) { run.gold = Math.max(0, run.gold - 40); heal(run, 10); return "It leaves with your gold and, oddly, fixes the rigging on its way out."; } },
      { label: "Chase it off (bastion -4 HP)", apply(run) { hurt(run, 4); return "It goes — but not before one last firework."; } },
    ],
  },
  {
    id: "anvil-shrine", icon: "⚒️", title: "Shrine of the First Anvil",
    text: "A forge-shrine floats above the clouds, hammer still warm. The Skyforge was born in a place like this.",
    choices: [
      { label: "Forge an offering (-50 gold, upgrade a random card)", apply(run, rng) {
          if (run.gold < 50) return "The forge stays cold without an offering of gold.";
          const options = upgradeableDeckIndexes(run);
          if (!options.length) return "Every card already shines. The shrine approves.";
          run.gold -= 50;
          const pick = rng.pick(options);
          applyUpgrade(run, pick.i);
          return `The hammer falls: ${resolveCard(run.deck[pick.i]).name} is forged anew!`;
        } },
      { label: "Rest by the forge (repair 16)", apply(run) { heal(run, 16); return "Warm stone, hot tea, mended hull. +16 HP."; } },
    ],
  },
  {
    id: "tempest-parley", icon: "🏴", title: "A Parley Flag",
    text: "A storm-fleet frigate flies a white flag. Their captain offers tribute — or a duel of champions for double.",
    choices: [
      { label: "Accept tribute (+55 gold)", apply(run) { run.gold += 55; return "Gold changes hands. Nobody dies today."; } },
      { label: "Duel of champions (coin flip: +120 gold or -10 HP)", apply(run, rng) {
          if (rng.chance(0.55)) { run.gold += 120; return "Your champion wins! The frigate pays double and limps away."; }
          hurt(run, 10); return "Their champion was faster. The bastion limps away instead.";
        } },
      { label: "Refuse and sail on", apply() { return "The white flag dips in salute as you pass."; } },
    ],
  },
];

function heal(run, amount) { run.towerHp = Math.min(run.towerMax, run.towerHp + amount); }
function hurt(run, amount) { run.towerHp = Math.max(1, run.towerHp - amount); }

export function randomEvent(rng) { return rng.pick(EVENTS); }

export const DIFFICULTIES = [
  { id: 0, name: "Story", icon: "🌤️", blurb: "A gentle sky. Tower 70 HP.", towerMax: 70 },
  { id: 1, name: "Captain", icon: "⛅", blurb: "The intended storm. Tower 60 HP.", towerMax: 60 },
  { id: 2, name: "Tempest", icon: "🌩️", blurb: "Ascension: fiercer fleet. Tower 52 HP.", towerMax: 52 },
];

export function campaignScore(run) {
  return run.score + run.gold * 2 + run.relics.length * 250 + run.deck.length * 15
    + (run.won ? 2000 + run.towerHp * 10 : 0);
}
