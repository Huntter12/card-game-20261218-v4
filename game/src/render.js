// Skyforge Bastion — rendering: card faces with giant cost orbs and
// ATK/HP badges, the three-lane battlefield, the island campaign map,
// and every screen's HTML. Pure string builders; main.js owns state and
// event delegation, so a re-render is always a faithful picture of state.

import { resolveCard, RARITIES, KEYWORD_TEXT } from "./cards-catalog.js";
import { relicById } from "./relics.js";
import { LANE_NAMES, LANE_ICONS, intentLabel, bossIntentFor } from "./waves.js";
import { NODE_TYPES, reachableNodes } from "./campaign.js";
import { frontEnemy, unitAtk } from "./lanes-engine.js";

export function esc(text) {
  return String(text).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function hpBar(hp, max, cls = "") {
  const pct = Math.max(0, Math.min(100, Math.round((hp / Math.max(1, max)) * 100)));
  const tone = pct > 55 ? "good" : pct > 28 ? "warn" : "bad";
  return `<div class="hpbar ${cls}"><div class="hpfill ${tone}" style="width:${pct}%"></div></div>`;
}

// One card face, used in hand, draft, shop, title fan and loot screens.
export function cardHTML(deckId, options = {}) {
  const card = resolveCard(deckId);
  const rarity = RARITIES[card.rarity];
  const keywords = card.keywords.map((k) => KEYWORD_TEXT[k]).join(" · ");
  const stats = card.kind === "unit"
    ? `<span class="stat atk">⚔ ${card.atk}</span><span class="stat hp">❤ ${card.hp}</span>`
    : `<span class="stat spellstat">${card.atk ? `💥 ${card.atk}` : "✨ SPELL"}</span>`;
  const classes = ["card", card.rarity, options.big ? "big" : "", options.selected ? "selected" : "",
    options.disabled ? "disabled" : "", options.fan ? `fan fan${options.fan}` : ""].join(" ");
  const attrs = options.action
    ? `data-action="${options.action}" data-index="${options.index ?? ""}" role="button" tabindex="0"`
    : "";
  return `<div class="${classes}" ${attrs} style="--frame:${rarity.frame};--glow:${rarity.glow};--hue:${card.hue}"
      title="${esc(card.name)} — ${esc(card.text)}">
    <div class="cost-orb">${card.cost}</div>
    <div class="card-rarity">${rarity.label}${card.upgraded ? " ★" : ""}</div>
    <div class="card-art"><span class="card-icon">${card.icon}</span></div>
    <div class="card-name">${esc(card.name)}</div>
    <div class="card-kind">${card.kind === "unit" ? "UNIT — deploy to a lane" : "SPELL — cast on a lane"}</div>
    ${keywords ? `<div class="card-keywords">${keywords}</div>` : `<div class="card-text">${esc(card.text)}</div>`}
    <div class="card-stats">${stats}</div>
    ${options.price != null ? `<div class="card-price">🪙 ${options.price}</div>` : ""}
    ${options.keyHint ? `<div class="key-hint">${options.keyHint}</div>` : ""}
  </div>`;
}

export function relicChipHTML(relicId, big = false) {
  const relic = relicById(relicId);
  return `<div class="relic-chip ${big ? "big" : ""}" title="${esc(relic.name)} — ${esc(relic.text)}">
    <span class="relic-icon">${relic.icon}</span>
    ${big ? `<span class="relic-name">${esc(relic.name)}</span><span class="relic-text">${esc(relic.text)}</span>` : ""}
  </div>`;
}

export function allyUnitHTML(battle, laneIndex) {
  const unit = battle.lanes[laneIndex].ally;
  if (!unit) {
    return `<div class="lane-slot empty" data-action="lane" data-index="${laneIndex}">
      <span class="slot-plus">＋</span><span class="slot-label">DEPLOY<br>UNIT</span></div>`;
  }
  const rarity = RARITIES[unit.rarity];
  return `<div class="lane-slot ally ${unit.rarity}" data-action="lane" data-index="${laneIndex}"
      style="--frame:${rarity.frame};--glow:${rarity.glow};--hue:${unit.hue}" title="${esc(unit.name)}">
    <span class="unit-icon">${unit.icon}</span>
    <div class="unit-main">
      <div class="unit-name">${esc(unit.name)}</div>
      <div class="unit-keywords">${unit.keywords.map((k) => KEYWORD_TEXT[k]).join(" ") || rarity.label}</div>
      ${hpBar(unit.hp, unit.maxHp, "unit-hpbar")}
    </div>
    <div class="unit-badges">
      <span class="badge atk">⚔${unitAtk(battle, unit)}</span>
      <span class="badge hp">❤${unit.hp}</span>
      ${unit.shield > 0 ? `<span class="badge shield">🛡${unit.shield}</span>` : ""}
    </div>
  </div>`;
}

export function enemyUnitHTML(enemy, isFront) {
  return `<div class="enemy ${isFront ? "front" : ""} ${enemy.stunned > 0 ? "stunned" : ""}"
      style="--hue:${enemy.hue};left:${8 + enemy.step * 30}%" title="${esc(enemy.name)}">
    <span class="enemy-icon">${enemy.icon}</span>
    <div class="enemy-main">
      <div class="enemy-name">${esc(enemy.name)}</div>
      <div class="enemy-intent">${intentLabel(enemy)}</div>
      ${hpBar(enemy.hp, enemy.maxHp, "enemy-hpbar")}
    </div>
    <div class="unit-badges">
      <span class="badge atk">⚔${enemy.atk}</span>
      <span class="badge hp">❤${enemy.hp}</span>
      ${enemy.shield > 0 ? `<span class="badge shield">🛡${enemy.shield}</span>` : ""}
    </div>
  </div>`;
}

export function laneHTML(battle, laneIndex, selectedCard) {
  const lane = battle.lanes[laneIndex];
  const front = frontEnemy(lane);
  const enemies = lane.enemies.slice().sort((a, b) => b.step - a.step)
    .map((e) => enemyUnitHTML(e, front && e.uid === front.uid)).join("");
  const floaters = battle.floaters.filter((f) => f.lane === laneIndex && (f.side === "ally" || f.side === "enemy"))
    .map((f) => `<span class="floater ${f.kind} ${f.side}">${esc(f.text)}</span>`).join("");
  return `<div class="lane ${selectedCard != null ? "targetable" : ""}" data-action="lane" data-index="${laneIndex}">
    <div class="lane-label">${LANE_ICONS[laneIndex]}<br>${LANE_NAMES[laneIndex].replace(" Lane", "")}</div>
    ${allyUnitHTML(battle, laneIndex)}
    <div class="lane-track">
      <div class="track-line"></div>
      <div class="step-dots"><i></i><i></i><i></i></div>
      ${enemies || `<div class="lane-clear">— lane clear: your unit bombards the gate —</div>`}
      ${floaters}
    </div>
  </div>`;
}

export function towerHTML(run, battle) {
  const floaters = battle ? battle.floaters.filter((f) => f.side === "tower")
    .map((f) => `<span class="floater ${f.kind} tower-f">${esc(f.text)}</span>`).join("") : "";
  return `<div class="tower" title="Your bastion. At 0 HP the campaign ends.">
    <div class="tower-art">🏰</div>
    <div class="tower-name">SKYFORGE<br>BASTION</div>
    <div class="tower-hp">❤ ${run.towerHp}<span>/${run.towerMax}</span></div>
    ${hpBar(run.towerHp, run.towerMax, "tower-hpbar")}
    ${floaters}
  </div>`;
}

export function gateHTML(battle) {
  const intent = battle.isBoss ? bossIntentFor(battle.turn) : null;
  const floaters = battle.floaters.filter((f) => f.side === "gate")
    .map((f) => `<span class="floater ${f.kind} gate-f">${esc(f.text)}</span>`).join("");
  return `<div class="gate ${battle.isBoss ? "boss" : ""}">
    <div class="gate-art">${battle.isBoss ? battle.bossIcon : "🌀"}</div>
    <div class="gate-name">${battle.isBoss ? esc(battle.bossName) : "STORM GATE"}</div>
    <div class="gate-hp">❤ ${Math.max(0, battle.gateHp)}<span>/${battle.gateMax}</span></div>
    ${hpBar(battle.gateHp, battle.gateMax, "gate-hpbar")}
    ${intent ? `<div class="boss-intent">⚠ ${intent.label}</div>` : `<div class="boss-intent calm">waves remaining: ${battle.spawnQueue.length}</div>`}
    ${floaters}
  </div>`;
}

export function topBarHTML(run, battle, screenLabel) {
  return `<header class="topbar">
    <div class="top-brand">🏰 SKYFORGE BASTION</div>
    <div class="top-stat">❤ <b>${run.towerHp}/${run.towerMax}</b></div>
    <div class="top-stat">🪙 <b>${run.gold}</b></div>
    <div class="top-stat">🂠 <b>${run.deck.length}</b> cards</div>
    <div class="top-relics">${run.relics.map((id) => relicChipHTML(id)).join("") || `<span class="top-dim">no relics yet</span>`}</div>
    <div class="top-screen">${esc(screenLabel)}</div>
    <div class="top-buttons">
      <button data-action="help" title="Help (H)">❓</button>
      <button data-action="pause" title="Pause (P)">⏸</button>
      <button data-action="mute" title="Mute (M)">${run.muted ? "🔇" : "🔊"}</button>
    </div>
  </header>`;
}

export function mapHTML(run, interactive) {
  const reachable = interactive ? reachableNodes(run.map, run.currentNode).map((n) => n.id) : [];
  const columns = run.map.map((column, depth) => {
    const nodes = column.map((node) => {
      const meta = NODE_TYPES[node.type];
      const isCurrent = run.currentNode && run.currentNode.id === node.id;
      const canGo = reachable.includes(node.id);
      return `<button class="map-node ${node.type} ${node.done ? "done" : ""} ${isCurrent ? "current" : ""} ${canGo ? "reachable" : ""}"
          ${canGo ? `data-action="node" data-index="${node.id}"` : "disabled"}
          title="${meta.label} — ${meta.blurb}">
        <span class="node-icon">${node.done ? "✓" : meta.icon}</span>
        <span class="node-label">${node.type === "boss" ? "BOSS" : meta.label}</span>
      </button>`;
    }).join("");
    return `<div class="map-column"><div class="map-depth">${depth === 7 ? "👑" : `ISLE ${depth + 1}`}</div>${nodes}</div>`;
  }).join(`<div class="map-arrow">➜</div>`);
  return `<div class="campaign-map">${columns}</div>`;
}

export function statBoxHTML(icon, label, value) {
  return `<div class="stat-box"><div class="stat-icon">${icon}</div>
    <div class="stat-value">${esc(value)}</div><div class="stat-label">${esc(label)}</div></div>`;
}

export function helpHTML() {
  return `<div class="overlay"><div class="panel help-panel">
    <h2>🏰 How to hold the sky</h2>
    <div class="help-grid">
      <div><b>⚔ The lanes.</b> Deploy ONE unit card into each of the 3 lanes.
        It attacks the front enemy every turn — or bombards the storm gate
        when its lane is clear. Enemies fly from the gate toward your bastion;
        an empty lane lets them through to strike the tower.</div>
      <div><b>⚡ Energy &amp; cards.</b> You refill energy and draw back up to a
        full hand each turn. Spells strike a chosen lane. Keywords: 🛡 Shield
        absorbs damage · 🗡 Pierce ignores shield · 💥 Splash hits the lane ·
        💚 Mend repairs · 💫 Stun skips an enemy turn · ⚡ Swift attacks at once ·
        🌵 Thorns · 🧱 Guard draws the boss volley · 📯 Rally +1 ATK to allies ·
        🧨 Volatile explodes.</div>
      <div><b>🗺 The campaign.</b> Sail island to island: battles draft new cards,
        elites drop relics, markets sell power, rest islands repair or forge ★
        upgrades. Break <b>THE TEMPEST THRONE</b> on the last isle to win.
        If the bastion reaches 0 HP, the campaign ends.</div>
      <div><b>⌨ Controls.</b> Click a card, then click a lane. Keys:
        <b>1–6</b> select card · <b>A/S/D</b> play into Dawn/Zenith/Dusk lane ·
        <b>Space</b> end turn · <b>P</b> pause · <b>H</b> help · <b>M</b> mute ·
        <b>R</b> restart run.</div>
    </div>
    <button class="btn primary" data-action="close-overlay">Back to the sky</button>
  </div></div>`;
}

export function pauseHTML() {
  return `<div class="overlay"><div class="panel pause-panel">
    <h2>⏸ Paused</h2>
    <p>The storm waits. It is good at that.</p>
    <button class="btn primary" data-action="close-overlay">Resume</button>
    <button class="btn" data-action="restart">Restart campaign (R)</button>
    <button class="btn" data-action="to-title">Abandon to title</button>
  </div></div>`;
}
