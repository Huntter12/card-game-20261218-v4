// Skyforge Bastion — screens, flow and input.
//
//   title ──► campaign map ──► lane battle ──► draft 1-of-3 ──► map …
//                  │               │
//                  ├─ sky-market   └─ elite/boss also grant a relic
//                  ├─ rest island (repair / forge ★)
//                  └─ story event ──► boss battle ──► victory / defeat
//
// State lives in one `app` object; every mutation re-renders from state.
// `?shot=cover|title|win|loss&seed=N` stages the four dossier screenshots
// as real game states (the same states a player reaches), and
// `window.SKYFORGE` exposes state for the scripted playtest driver.

import { SeededRng, dailySeed } from "./rng.js";
import { starterDeckIds, draftOffer, resolveCard, LEGENDARY_CARDS } from "./cards-catalog.js";
import { randomRelicOffer, goldMultiplier, draftLuck, hasRelic } from "./relics.js";
import { goldRewardFor } from "./waves.js";
import {
  createBattle, deployUnit, castSpell, endTurn, canPlayCard, battleScore, enemiesRemaining,
} from "./lanes-engine.js";
import {
  generateCampaignMap, nodeById, makeShopStock, buyShopItem, grantRelic,
  applyRestRepair, restRepairAmount, applyUpgrade, upgradeableDeckIndexes,
  removeCardFromDeck, randomEvent, DIFFICULTIES, campaignScore, NODE_TYPES,
} from "./campaign.js";
import {
  cardHTML, relicChipHTML, laneHTML, towerHTML, gateHTML, topBarHTML,
  mapHTML, statBoxHTML, helpHTML, pauseHTML, esc,
} from "./render.js";
import { sfx, setMuted } from "./audio.js";
import { saveRun, loadRun, clearRun, loadMeta, saveMeta, recordFinishedRun } from "./save.js";

const params = new URLSearchParams(location.search);
const SHOT = params.get("shot");
const SEED_PARAM = params.get("seed");

const app = {
  screen: "title", // title | map | battle | draft | shop | rest | event | win | loss
  run: null,
  rng: new SeededRng(SEED_PARAM || dailySeed()),
  battle: null,
  selectedCard: null,
  overlay: null, // null | "help" | "pause"
  difficulty: 1,
  draftOffer: [],
  draftRelic: null,
  shop: null,
  shopMode: null, // null | "remove"
  event: null,
  eventResult: null,
  restMode: null, // null | "upgrade"
  lastReward: null,
  meta: loadMeta(),
  shake: false,
};

setMuted(app.meta.muted);

function newRun(difficulty, seed) {
  const rng = new SeededRng(seed);
  const diff = DIFFICULTIES[difficulty];
  const run = {
    seed: String(seed), difficulty,
    towerMax: diff.towerMax, towerHp: diff.towerMax,
    gold: 60, deck: starterDeckIds(), relics: [],
    map: generateCampaignMap(rng), currentNode: null,
    score: 0, battlesWon: 0, kills: 0, phoenixUsed: false,
    won: false, muted: app.meta.muted,
  };
  app.rng = rng;
  return run;
}

function persist() {
  if (app.run && !SHOT) saveRun(app.run);
}

function startCampaign(difficulty = app.difficulty, seed = SEED_PARAM || dailySeed()) {
  app.run = newRun(difficulty, seed);
  app.battle = null;
  app.screen = "map";
  app.overlay = null;
  persist();
  sfx.draft();
  render();
}

function continueCampaign() {
  const saved = loadRun();
  if (!saved) return;
  app.run = saved;
  app.rng = new SeededRng(saved.seed + "-continue-" + saved.battlesWon);
  app.screen = "map";
  sfx.click();
  render();
}

// ---- campaign flow --------------------------------------------------------

function enterNode(nodeId) {
  const node = nodeById(app.run.map, nodeId);
  if (!node) return;
  app.run.currentNode = { id: node.id, depth: node.depth, row: node.row, type: node.type };
  app.selectedCard = null;
  if (node.type === "battle" || node.type === "elite" || node.type === "boss") {
    app.battle = createBattle(app.run, node, app.rng);
    app.screen = "battle";
    if (node.type === "boss") sfx.boss(); else sfx.turn();
  } else if (node.type === "shop") {
    app.shop = makeShopStock(app.rng, app.run);
    app.shopMode = null;
    app.screen = "shop";
    sfx.coin();
  } else if (node.type === "rest") {
    app.restMode = null;
    app.screen = "rest";
    sfx.heal();
  } else if (node.type === "event") {
    app.event = randomEvent(app.rng);
    app.eventResult = null;
    app.screen = "event";
    sfx.cast();
  }
  persist();
  render();
}

function finishNode() {
  const node = nodeById(app.run.map, app.run.currentNode.id);
  if (node) node.done = true;
  app.battle = null;
  app.screen = "map";
  persist();
  render();
}

function onBattleOver() {
  const battle = app.battle;
  const run = app.run;
  run.kills += battle.kills;
  run.score += Math.max(0, battleScore(battle, run));
  if (battle.over === "loss") {
    run.won = false;
    app.screen = "loss";
    sfx.loss();
    if (!SHOT) { recordFinishedRun(app.meta, campaignScore(run), false); clearRun(); }
    render();
    return;
  }
  run.battlesWon++;
  const gold = Math.round(goldRewardFor(battle.nodeType, battle.depth, app.rng) * goldMultiplier(run));
  run.gold += gold;
  if (hasRelic(run, "postBattleHeal")) {
    run.towerHp = Math.min(run.towerMax, run.towerHp + 5);
  }
  app.lastReward = { gold, kills: battle.kills, turns: battle.turn };
  if (battle.nodeType === "boss") {
    run.won = true;
    app.draftOffer = draftOffer(app.rng, 3, 60);
    app.draftRelic = randomRelicOffer(app.rng, run);
    if (app.draftRelic) grantRelic(run, app.draftRelic);
    app.screen = "win";
    sfx.win();
    if (!SHOT) { recordFinishedRun(app.meta, campaignScore(run), true); clearRun(); }
    render();
    return;
  }
  app.draftOffer = draftOffer(app.rng, 3, draftLuck(run));
  app.draftRelic = battle.nodeType === "elite" ? randomRelicOffer(app.rng, run) : null;
  if (app.draftRelic) { grantRelic(run, app.draftRelic); sfx.relic(); }
  app.screen = "draft";
  sfx.draft();
  persist();
  render();
}

// ---- battle input ---------------------------------------------------------

function playSelectedIntoLane(laneIndex) {
  const battle = app.battle;
  if (!battle || app.selectedCard == null) return;
  const deckId = battle.hand[app.selectedCard];
  if (!deckId) return;
  const card = resolveCard(deckId);
  const ok = card.kind === "unit"
    ? deployUnit(battle, app.run, app.selectedCard, laneIndex)
    : castSpell(battle, app.run, app.selectedCard, laneIndex);
  if (ok) {
    if (card.kind === "unit") sfx.deploy(); else sfx.cast();
    app.selectedCard = null;
    afterBattleAction();
  } else {
    sfx.hurt();
    render();
  }
}

function afterBattleAction() {
  if (app.battle && app.battle.over) { onBattleOver(); return; }
  persist();
  render();
}

function doEndTurn() {
  if (!app.battle || app.battle.over) return;
  const hpBefore = app.run.towerHp;
  endTurn(app.battle, app.run);
  app.selectedCard = null;
  if (app.run.towerHp < hpBefore) { sfx.hurt(); app.shake = true; }
  else sfx.hit();
  afterBattleAction();
  if (app.shake) setTimeout(() => { app.shake = false; render(); }, 450);
}

// ---- screens --------------------------------------------------------------

function titleScreen() {
  const saved = SHOT ? null : loadRun();
  const fan = ["aurelia", "tempest-dragon", "colossus"];
  const previewRun = app.run || newRun(app.difficulty, SEED_PARAM || dailySeed());
  const difficulties = DIFFICULTIES.map((d) => `
    <button class="diff-btn ${app.difficulty === d.id ? "active" : ""}" data-action="difficulty" data-index="${d.id}"
      title="${esc(d.blurb)}">${d.icon} ${d.name}</button>`).join("");
  return `<div class="screen title-screen">
    <div class="title-left">
      <div class="title-kicker">⚔ A LANE CARD BATTLER · 36 CARDS · 12 RELICS · 3 LANES ⚔</div>
      <h1 class="game-title">SKYFORGE<br><span>BASTION</span></h1>
      <p class="title-sub">Deploy legendary units into three sky-lanes, draft a deck
        island by island, and break <b>THE TEMPEST THRONE</b> before the storm
        fleet sinks your flying fortress.</p>
      <div class="diff-row">${difficulties}</div>
      <div class="title-buttons">
        <button class="btn primary huge" data-action="start">🏰 BEGIN THE CAMPAIGN</button>
        ${saved ? `<button class="btn huge" data-action="continue">↩ Continue (isle ${(saved.currentNode?.depth ?? 0) + 1}, ❤ ${saved.towerHp})</button>` : ""}
        <button class="btn huge" data-action="help">❓ How to play</button>
      </div>
      <div class="title-meta">seed <b>${esc(SEED_PARAM || dailySeed())}</b>
        · best score <b>${app.meta.bestScore.toLocaleString()}</b>
        · campaigns won <b>${app.meta.wins}</b>
        · keys 1–6 / A S D / Space</div>
    </div>
    <div class="title-fan">${fan.map((id, i) => cardHTML(id, { big: true, fan: i + 1 })).join("")}</div>
    <div class="title-map">${mapHTML(previewRun, false)}</div>
  </div>`;
}

function mapScreen() {
  const run = app.run;
  const node = run.currentNode;
  return `<div class="screen map-screen">
    ${topBarHTML(run, null, node ? `Sailed from isle ${node.depth + 1} — choose the next island` : "Choose your first island")}
    <div class="map-head">
      <h2>🗺 The Sky-Campaign</h2>
      <p>Glowing islands are in reach. ⚔ battle drafts a card · 💀 elite drops a relic ·
         🪙 market · 🔥 rest &amp; forge · ❓ strange signal · 🌩 the Tempest Throne waits last.</p>
    </div>
    ${mapHTML(run, true)}
    <div class="map-foot">
      <span>Deck: <b>${run.deck.length} cards</b> (${run.deck.filter((id) => resolveCard(id).rarity === "legendary").length} legendary)</span>
      <span>Relics: <b>${run.relics.length}</b></span>
      <span>Battles won: <b>${run.battlesWon}</b></span>
      <span>Score: <b>${campaignScore(run).toLocaleString()}</b></span>
    </div>
  </div>`;
}

function battleScreen() {
  const run = app.run;
  const battle = app.battle;
  const label = battle.isBoss ? "🌩 FINAL BATTLE — break the Tempest Throne!"
    : `${battle.nodeType === "elite" ? "💀 Elite battle" : "⚔ Battle"} · isle ${battle.depth + 1}`;
  const hand = battle.hand.map((deckId, i) => cardHTML(deckId, {
    action: "card", index: i, selected: app.selectedCard === i,
    disabled: !canPlayCard(battle, i), keyHint: String(i + 1),
  })).join("");
  const selected = app.selectedCard != null ? resolveCard(battle.hand[app.selectedCard]) : null;
  return `<div class="screen battle-screen ${app.shake ? "shake" : ""}">
    ${topBarHTML(run, battle, `${label} · TURN ${battle.turn} · ${enemiesRemaining(battle)} storm craft remain`)}
    <div class="battlefield">
      ${towerHTML(run, battle)}
      <div class="lanes">${[0, 1, 2].map((i) => laneHTML(battle, i, app.selectedCard)).join("")}</div>
      ${gateHTML(battle)}
    </div>
    <div class="hand-row">
      <div class="energy-orb" title="Energy refills each turn">⚡<b>${battle.energy}</b></div>
      <div class="pile-counts" title="Draw pile / discard pile">🂠 ${battle.drawPile.length}<br>♻ ${battle.discardPile.length}</div>
      <div class="hand">${hand || `<div class="hand-empty">Hand empty — end the turn to draw.</div>`}</div>
      <div class="battle-side">
        <div class="battle-log">${esc(battle.log[battle.log.length - 1] || "")}</div>
        <div class="battle-hint">${selected
          ? `${selected.icon} <b>${esc(selected.name)}</b> — click a lane (A/S/D)`
          : "Click a card, then a lane. Units hold lanes; clear lanes bombard the gate."}</div>
        <button class="btn primary end-turn" data-action="end-turn">END TURN ⏭<span>Space</span></button>
      </div>
    </div>
  </div>`;
}

function draftScreen() {
  const run = app.run;
  return `<div class="screen draft-screen">
    ${topBarHTML(run, null, "Victory — draft a card")}
    <h2 class="screen-title">🏆 LANE HELD! <span>+${app.lastReward?.gold ?? 0} 🪙 · ${app.lastReward?.kills ?? 0} craft down</span></h2>
    ${app.draftRelic ? `<div class="relic-banner">✨ ELITE RELIC WON ${relicChipHTML(app.draftRelic, true)}</div>` : ""}
    <p class="screen-sub">Choose <b>1 of 3</b> cards to add to your deck (${run.deck.length} cards):</p>
    <div class="draft-row">${app.draftOffer.map((id, i) =>
      cardHTML(id, { big: true, action: "draft", index: i })).join("")}</div>
    <button class="btn" data-action="skip-draft">Skip — keep the deck lean</button>
  </div>`;
}

function shopScreen() {
  const run = app.run;
  const shop = app.shop;
  if (app.shopMode === "remove") {
    return `<div class="screen shop-screen">
      ${topBarHTML(run, null, "Sky-Market — remove a card")}
      <h2 class="screen-title">🧹 Trim the deck</h2>
      <p class="screen-sub">Click a card to remove it forever (${run.deck.length} cards, minimum 8):</p>
      <div class="deck-grid">${run.deck.map((id, i) =>
        cardHTML(id, { action: "remove-card", index: i })).join("")}</div>
      <button class="btn" data-action="shop-back">← Back to the market</button>
    </div>`;
  }
  const itemBtn = (item, inner) => item ? `<div class="shop-item ${item.sold ? "sold" : ""}">${inner}
    <button class="btn ${run.gold >= item.price && !item.sold ? "primary" : ""}" data-action="buy"
      data-index="${item.kind}:${item.id || ""}" ${item.sold || run.gold < item.price ? "disabled" : ""}>
      ${item.sold ? "SOLD" : `Buy · 🪙 ${item.price}`}</button></div>` : "";
  return `<div class="screen shop-screen">
    ${topBarHTML(run, null, "Sky-Market")}
    <h2 class="screen-title">🪙 THE SKY-MARKET <span>you carry ${run.gold} gold</span></h2>
    <div class="shop-row">
      ${shop.cards.map((item) => itemBtn(item, cardHTML(item.id, { big: true }))).join("")}
      ${itemBtn(shop.relic, shop.relic ? `<div class="shop-relic">${relicChipHTML(shop.relic.id, true)}</div>` : "")}
      ${itemBtn(shop.repair, `<div class="shop-service">🔧<b>Full Repair Crew</b><span>Restore 18 bastion HP</span></div>`)}
      ${itemBtn(shop.remove, `<div class="shop-service">🧹<b>Card Removal</b><span>Thin the deck, sharpen draws</span></div>`)}
    </div>
    <button class="btn primary huge" data-action="leave-node">Sail on ➜</button>
  </div>`;
}

function restScreen() {
  const run = app.run;
  if (app.restMode === "upgrade") {
    const options = upgradeableDeckIndexes(run);
    return `<div class="screen rest-screen">
      ${topBarHTML(run, null, "Rest Island — the forge")}
      <h2 class="screen-title">⚒ Forge an upgrade ★</h2>
      <p class="screen-sub">+2 ATK / +3 HP (big cards also cost 1 less). Choose one:</p>
      <div class="deck-grid">${options.map(({ id, i }) =>
        cardHTML(id, { action: "upgrade-card", index: i })).join("") || "<p>Every card already shines ★</p>"}</div>
      <button class="btn" data-action="rest-back">← Back</button>
    </div>`;
  }
  return `<div class="screen rest-screen">
    ${topBarHTML(run, null, "Rest Island")}
    <h2 class="screen-title">🔥 REST ISLAND</h2>
    <p class="screen-sub">Warm stone, hot tea, a forge that never cools. Bastion at
      <b>❤ ${run.towerHp}/${run.towerMax}</b>. Choose one:</p>
    <div class="choice-row">
      <button class="choice-card" data-action="rest-repair">
        <span class="choice-icon">🔧</span><b>Repair the bastion</b>
        <span>Restore ${restRepairAmount(run)} HP (30%)</span></button>
      <button class="choice-card" data-action="rest-upgrade">
        <span class="choice-icon">⚒️</span><b>Forge an upgrade ★</b>
        <span>One card grows permanently stronger</span></button>
    </div>
  </div>`;
}

function eventScreen() {
  const run = app.run;
  const event = app.event;
  return `<div class="screen event-screen">
    ${topBarHTML(run, null, "Strange Signal")}
    <div class="event-card">
      <div class="event-icon">${event.icon}</div>
      <h2>${esc(event.title)}</h2>
      <p>${esc(event.text)}</p>
      ${app.eventResult
        ? `<div class="event-result">${esc(app.eventResult)}</div>
           <button class="btn primary huge" data-action="leave-node">Sail on ➜</button>`
        : `<div class="event-choices">${event.choices.map((choice, i) =>
            `<button class="btn choice-btn" data-action="event-choice" data-index="${i}">${esc(choice.label)}</button>`).join("")}</div>`}
    </div>
  </div>`;
}

function endScreen(won) {
  const run = app.run;
  const score = campaignScore(run);
  const stats = [
    statBoxHTML("🏆", "FINAL SCORE", score.toLocaleString()),
    statBoxHTML("⚔", "BATTLES WON", run.battlesWon),
    statBoxHTML("💥", "CRAFT DOWNED", run.kills),
    statBoxHTML("🂠", "DECK SIZE", run.deck.length),
    statBoxHTML("✨", "RELICS", run.relics.length),
    statBoxHTML("❤", "BASTION HP", `${run.towerHp}/${run.towerMax}`),
  ].join("");
  if (won) {
    return `<div class="screen end-screen win-screen">
      <div class="end-banner">👑 THE SKY IS OURS!</div>
      <p class="end-sub">THE TEMPEST THRONE breaks apart over a dawn it tried to steal.
        The Skyforge Bastion sails home through clear air.</p>
      ${app.draftRelic ? `<div class="relic-banner">✨ FINAL RELIC ${relicChipHTML(app.draftRelic, true)}</div>` : ""}
      <div class="loot-row">${app.draftOffer.map((id) => cardHTML(id, { big: true })).join("")}</div>
      <div class="stats-row">${stats}</div>
      <button class="btn primary huge" data-action="start">🏰 New campaign</button>
      <button class="btn huge" data-action="to-title">Title</button>
    </div>`;
  }
  return `<div class="screen end-screen loss-screen">
    <div class="end-banner">💀 THE BASTION FALLS</div>
    <p class="end-sub">The storm fleet circles the wreckage on isle
      ${(run.currentNode?.depth ?? 0) + 1}. Somewhere below the clouds, a keel
      is already being re-forged…</p>
    <div class="loot-row">${run.deck.slice(-3).map((id) => cardHTML(id, { big: true })).join("")}</div>
    <div class="stats-row">${stats}</div>
    <button class="btn primary huge" data-action="start">🏰 Try again</button>
    <button class="btn huge" data-action="to-title">Title</button>
  </div>`;
}

function render() {
  const root = document.getElementById("app");
  let html;
  switch (app.screen) {
    case "map": html = mapScreen(); break;
    case "battle": html = battleScreen(); break;
    case "draft": html = draftScreen(); break;
    case "shop": html = shopScreen(); break;
    case "rest": html = restScreen(); break;
    case "event": html = eventScreen(); break;
    case "win": html = endScreen(true); break;
    case "loss": html = endScreen(false); break;
    default: html = titleScreen();
  }
  if (app.overlay === "help") html += helpHTML();
  if (app.overlay === "pause") html += pauseHTML();
  root.innerHTML = html;
  fitStage();
}

function fitStage() {
  const stage = document.getElementById("stage");
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 480, 1.6);
  stage.style.transform = `scale(${scale})`;
}
window.addEventListener("resize", fitStage);

// ---- input ----------------------------------------------------------------

document.addEventListener("click", (event) => {
  const el = event.target.closest("[data-action]");
  if (!el || el.disabled) return;
  const action = el.dataset.action;
  const index = el.dataset.index;
  switch (action) {
    case "start": startCampaign(); break;
    case "continue": continueCampaign(); break;
    case "difficulty": app.difficulty = Number(index); sfx.click(); render(); break;
    case "help": app.overlay = "help"; sfx.click(); render(); break;
    case "pause": app.overlay = "pause"; sfx.click(); render(); break;
    case "close-overlay": app.overlay = null; sfx.click(); render(); break;
    case "mute":
      app.meta.muted = !app.meta.muted;
      setMuted(app.meta.muted);
      if (app.run) app.run.muted = app.meta.muted;
      saveMeta(app.meta);
      render();
      break;
    case "restart": app.overlay = null; startCampaign(app.run?.difficulty ?? app.difficulty); break;
    case "to-title": app.overlay = null; app.screen = "title"; app.battle = null; render(); break;
    case "node": enterNode(index); break;
    case "card": {
      const i = Number(index);
      if (canPlayCard(app.battle, i)) {
        app.selectedCard = app.selectedCard === i ? null : i;
        sfx.click();
      } else sfx.hurt();
      render();
      break;
    }
    case "lane": playSelectedIntoLane(Number(index)); break;
    case "end-turn": doEndTurn(); break;
    case "draft":
      app.run.deck.push(app.draftOffer[Number(index)]);
      sfx.draft();
      finishNode();
      break;
    case "skip-draft": sfx.click(); finishNode(); break;
    case "buy": {
      const [kind, id] = String(index).split(":");
      const shop = app.shop;
      const item = kind === "card" ? shop.cards.find((c) => c.id === id)
        : kind === "relic" ? shop.relic : kind === "repair" ? shop.repair : shop.remove;
      if (item && kind === "remove" && app.run.gold >= item.price && !item.sold) {
        app.shopMode = "remove";
        render();
      } else if (buyShopItem(app.run, item)) {
        sfx.coin();
        persist();
        render();
      }
      break;
    }
    case "remove-card": {
      const removed = removeCardFromDeck(app.run, Number(index));
      if (removed) {
        app.run.gold -= app.shop.remove.price;
        app.shop.remove.sold = true;
        app.shopMode = null;
        sfx.coin();
        persist();
      }
      render();
      break;
    }
    case "shop-back": app.shopMode = null; render(); break;
    case "leave-node": sfx.click(); finishNode(); break;
    case "rest-repair": applyRestRepair(app.run); sfx.heal(); finishNode(); break;
    case "rest-upgrade": app.restMode = "upgrade"; sfx.click(); render(); break;
    case "rest-back": app.restMode = null; render(); break;
    case "upgrade-card":
      if (applyUpgrade(app.run, Number(index))) { sfx.relic(); finishNode(); }
      break;
    case "event-choice": {
      const choice = app.event.choices[Number(index)];
      app.eventResult = choice.apply(app.run, app.rng);
      sfx.draft();
      persist();
      render();
      break;
    }
    default: break;
  }
});

document.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (key === "h") { app.overlay = app.overlay === "help" ? null : "help"; render(); return; }
  if (key === "p" || key === "escape") { app.overlay = app.overlay ? null : "pause"; render(); return; }
  if (key === "m") { document.querySelector('[data-action="mute"]')?.click(); return; }
  if (app.overlay) return;
  if (key === "r" && app.run) { startCampaign(app.run.difficulty); return; }
  if (app.screen !== "battle") {
    if (key === "enter" && app.screen === "title") startCampaign();
    return;
  }
  if (key >= "1" && key <= "6") {
    const i = Number(key) - 1;
    if (app.battle.hand[i] && canPlayCard(app.battle, i)) {
      app.selectedCard = i;
      sfx.click();
      render();
    }
  } else if (key === "a") playSelectedIntoLane(0);
  else if (key === "s") playSelectedIntoLane(1);
  else if (key === "d") playSelectedIntoLane(2);
  else if (key === " " || key === "enter") { event.preventDefault(); doEndTurn(); }
});

// ---- screenshot staging (real states, arranged at peak drama) -------------

function stageShot(shot) {
  const seed = SEED_PARAM || "20261218";
  if (shot === "title") {
    app.run = newRun(1, seed);
    app.screen = "title";
    return;
  }
  const run = newRun(1, seed);
  run.deck = [
    "aurelia", "tempest-dragon", "colossus", "dawn-paladin", "thunder-roc",
    "meteor-choir", "frost-admiral", "phoenix", "night-owl", "dawn-nova",
    "briar-titan", "time-bell", "void-harpooner", "magma-forge",
  ];
  run.relics = ["storm-capacitor", "war-banner", "aegis-core", "spyglass"];
  run.gold = 214;
  run.battlesWon = 6;
  run.kills = 41;
  run.score = 5200;
  run.map.forEach((column, depth) => column.forEach((node) => { node.done = depth < 6; }));
  run.currentNode = { id: "n7-0", depth: 7, row: 1, type: "boss" };
  app.run = run;
  app.rng = new SeededRng(seed + "-shot");

  if (shot === "cover") {
    run.towerHp = 38;
    const battle = createBattle(run, { type: "boss", depth: 7 }, app.rng);
    battle.turn = 6;
    battle.gateHp = 34;
    battle.energy = 5;
    battle.energyMax = 4;
    // Three legendary/rare units holding the lanes.
    const heroes = ["tempest-dragon", "aurelia", "colossus"];
    heroes.forEach((deckId, laneIndex) => {
      battle.hand = [deckId];
      battle.energy = 99;
      deployUnit(battle, run, 0, laneIndex);
    });
    battle.lanes[0].ally.hp = 6;
    battle.lanes[1].ally.hp = 8;
    battle.lanes[1].ally.shield = 4;
    battle.lanes[2].ally.hp = 12;
    // A storm fleet pressing every lane.
    const { makeEnemy } = window.__engineRef || {};
    battle.lanes.forEach((lane) => { lane.enemies = []; });
    const staged = [
      [0, "storm-knight", 1, 5], [0, "glass-wasp", 2, 4],
      [1, "dread-zeppelin", 1, 9], [1, "cannon-kite", 2, 5],
      [2, "aegis-frigate", 0, 8], [2, "hex-balloon", 2, 6],
    ];
    for (const [laneIndex, enemyId, step, hp] of staged) {
      const enemy = makeEnemy ? makeEnemy(enemyId, 1.3) : null;
      if (!enemy) continue;
      enemy.step = step;
      enemy.hp = hp;
      battle.lanes[laneIndex].enemies.push(enemy);
    }
    battle.hand = ["meteor-choir", "phoenix", "dawn-nova", "thunder-roc", "time-bell"];
    battle.drawPile = run.deck.slice(0, 6);
    battle.discardPile = run.deck.slice(6, 10);
    battle.energy = 5;
    battle.floaters = [
      { id: 901, lane: 0, side: "enemy", text: "-11 💥", kind: "dmg" },
      { id: 902, lane: 1, side: "gate", text: "-9", kind: "gate" },
      { id: 903, lane: 2, side: "ally", text: "-3 🛡", kind: "hurt" },
      { id: 904, lane: 1, side: "tower", text: "+2 🔧", kind: "heal" },
    ];
    battle.log = ["Aurelia bombards the Tempest Throne for 9 — one more push, captain!"];
    app.battle = battle;
    app.screen = "battle";
    return;
  }
  if (shot === "win") {
    run.towerHp = 41;
    run.won = true;
    run.battlesWon = 7;
    run.kills = 58;
    run.score = 9800;
    app.draftOffer = ["aurelia", "tempest-dragon", "meteor-choir"];
    app.draftRelic = "phoenix-feather";
    if (!run.relics.includes("phoenix-feather")) run.relics.push("phoenix-feather");
    app.screen = "win";
    return;
  }
  if (shot === "loss") {
    run.towerHp = 0;
    run.battlesWon = 5;
    run.kills = 37;
    run.score = 6100;
    run.currentNode = { id: "n5-1", depth: 5, row: 1, type: "elite" };
    app.screen = "loss";
  }
}

// The cover staging needs makeEnemy without a circular import dance.
import { makeEnemy as engineMakeEnemy } from "./lanes-engine.js";
window.__engineRef = { makeEnemy: engineMakeEnemy };

if (SHOT) stageShot(SHOT);
render();

// Playtest / debugging handle (also handy for curious captains).
window.SKYFORGE = {
  app, startCampaign, enterNode, doEndTurn, playSelectedIntoLane,
  legendaryCount: LEGENDARY_CARDS.length, nodeTypes: NODE_TYPES,
};
