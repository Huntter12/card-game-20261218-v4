// Skyforge Bastion — the three-lane battle engine.
//
// The battlefield: your bastion tower on the left, the storm gate (or the
// boss) on the right, three sky-lanes between them. You deploy ONE unit
// card per lane; it holds the lane, attacks the front enemy every turn,
// and bombards the gate when its lane is clear. Enemies spawn at the gate
// (step 2) and fly toward the bastion (step 0); a held lane stops them,
// an empty lane lets them through to strike the tower itself.
//
// Turn order when you press END TURN:
//   1. your units attack (swift units also attack the turn they deploy)
//   2. the gate/boss acts on its telegraphed intent
//   3. enemies act on their intents (advance / strike / volley / summon…)
//   4. the next wave spawns, energy refills, you draw back up
// Win by breaking the gate or clearing every wave; lose at 0 tower HP.

import { resolveCard } from "./cards-catalog.js";
import { ENEMY_BY_ID, BOSS, LANE_STEPS, makeWavePlan, gateHpFor, bossIntentFor } from "./waves.js";
import { hasRelic } from "./relics.js";

let uidCounter = 1;
function nextUid() { return uidCounter++; }

export function makeUnitFromCard(deckId, run) {
  const card = resolveCard(deckId);
  const rallyBonus = 0; // computed live in unitAtk()
  return {
    uid: nextUid(), deckId, cardId: card.id, name: card.name, icon: card.icon,
    rarity: card.rarity, hue: card.hue, keywords: card.keywords.slice(),
    atk: card.atk + (hasRelic(run, "unitAtk") ? 1 : 0) + rallyBonus,
    hp: card.hp, maxHp: card.hp,
    shield: (card.keywords.includes("shield") ? 4 : 0) + (hasRelic(run, "deployShield") ? 2 : 0),
    stunned: 0, deployedTurn: -1, bonusAtk: 0,
  };
}

export function makeEnemy(enemyId, statScale) {
  const base = ENEMY_BY_ID[enemyId];
  const hp = Math.max(1, Math.round(base.hp * statScale));
  return {
    uid: nextUid(), enemyId, name: base.name, icon: base.icon, ai: base.ai, hue: base.hue,
    atk: Math.max(1, Math.round(base.atk * (0.9 + statScale * 0.1))),
    hp, maxHp: hp, shield: base.shield || 0,
    step: LANE_STEPS - 1, stunned: 0, blocked: false,
  };
}

export function createBattle(run, node, rng) {
  const plan = makeWavePlan(rng, node.type, node.depth, run.difficulty);
  const gateMax = gateHpFor(node.type, node.depth, run.difficulty);
  const battle = {
    nodeType: node.type, depth: node.depth,
    lanes: [0, 1, 2].map(() => ({ ally: null, enemies: [] })),
    gateHp: gateMax, gateMax,
    isBoss: node.type === "boss",
    bossName: BOSS.name, bossIcon: BOSS.icon,
    turn: 1, wavesTotal: plan.waves, statScale: plan.statScale,
    spawnQueue: plan.spawns.slice(),
    energy: 0, energyMax: 3 + (hasRelic(run, "energy") ? 1 : 0),
    hand: [], drawPile: rng.shuffle(run.deck.slice()), discardPile: [],
    floaters: [], log: [], over: null, // null | "win" | "loss"
    kills: 0, deployed: 0, spellsCast: 0, damageDealt: 0,
  };
  spawnDueEnemies(battle, run);
  startPlayerTurn(battle, run, true);
  battle.log.push(node.type === "boss"
    ? `${BOSS.name} blocks the sky! Break it!`
    : "The storm fleet approaches — hold the lanes!");
  return battle;
}

export function handSizeFor(run) { return 5 + (hasRelic(run, "draw") ? 1 : 0); }

export function drawCards(battle, run, count) {
  for (let i = 0; i < count; i++) {
    if (!battle.drawPile.length) {
      if (!battle.discardPile.length) return;
      battle.drawPile = battle.discardPile.slice().reverse();
      battle.discardPile = [];
      battle.log.push("Discard reshuffled into the deck.");
    }
    battle.hand.push(battle.drawPile.pop());
  }
}

export function startPlayerTurn(battle, run, first = false) {
  battle.energy = battle.energyMax + (battle.turn >= 5 ? 1 : 0); // late-game surge
  const want = handSizeFor(run);
  drawCards(battle, run, Math.max(0, want - battle.hand.length) + (first ? 0 : 0));
  if (first && battle.hand.length < want) drawCards(battle, run, want - battle.hand.length);
}

export function spawnDueEnemies(battle, run) {
  const due = battle.spawnQueue.filter((s) => s.turn <= battle.turn);
  battle.spawnQueue = battle.spawnQueue.filter((s) => s.turn > battle.turn);
  for (const spawn of due) {
    const enemy = makeEnemy(spawn.enemyId, battle.statScale);
    battle.lanes[spawn.lane].enemies.push(enemy);
    addFloater(battle, spawn.lane, "enemy", "⚠ INCOMING", "warn");
  }
  if (due.length) battle.log.push(`Wave inbound: ${due.length} storm craft!`);
  return due.length;
}

export function addFloater(battle, lane, side, text, kind = "dmg") {
  battle.floaters.push({ id: nextUid(), lane, side, text, kind });
  if (battle.floaters.length > 14) battle.floaters.splice(0, battle.floaters.length - 14);
}

export function frontEnemy(lane) {
  if (!lane.enemies.length) return null;
  return lane.enemies.slice().sort((a, b) => a.step - b.step)[0];
}

export function unitAtk(battle, unit) {
  let atk = unit.atk + unit.bonusAtk;
  for (const lane of battle.lanes) {
    if (lane.ally && lane.ally.uid !== unit.uid && lane.ally.keywords.includes("rally")) atk += 1;
  }
  return atk;
}

function damageEnemy(battle, laneIndex, enemy, amount, pierce = false) {
  let remaining = amount;
  if (!pierce && enemy.shield > 0) {
    const absorbed = Math.min(enemy.shield, remaining);
    enemy.shield -= absorbed;
    remaining -= absorbed;
  }
  enemy.hp -= remaining;
  battle.damageDealt += amount;
  addFloater(battle, laneIndex, "enemy", `-${amount}`, "dmg");
  if (enemy.hp <= 0) {
    const lane = battle.lanes[laneIndex];
    lane.enemies = lane.enemies.filter((e) => e.uid !== enemy.uid);
    battle.kills++;
    addFloater(battle, laneIndex, "enemy", "💥 DOWN!", "kill");
    battle.log.push(`${enemy.name} shot down!`);
  }
}

function damageUnit(battle, laneIndex, unit, amount) {
  let remaining = amount;
  if (unit.shield > 0) {
    const absorbed = Math.min(unit.shield, remaining);
    unit.shield -= absorbed;
    remaining -= absorbed;
  }
  unit.hp -= remaining;
  addFloater(battle, laneIndex, "ally", `-${amount}`, "hurt");
  if (unit.hp <= 0) destroyUnit(battle, laneIndex, unit);
}

function destroyUnit(battle, laneIndex, unit) {
  const lane = battle.lanes[laneIndex];
  if (lane.ally && lane.ally.uid === unit.uid) lane.ally = null;
  addFloater(battle, laneIndex, "ally", "💥 LOST!", "kill");
  battle.log.push(`${unit.name} is destroyed!`);
  if (unit.keywords.includes("volatile")) {
    for (const enemy of lane.enemies.slice()) damageEnemy(battle, laneIndex, enemy, 4);
    battle.log.push(`${unit.name} explodes across the lane!`);
  }
}

export function damageGate(battle, run, amount, laneIndex = 1) {
  battle.gateHp -= amount;
  battle.damageDealt += amount;
  addFloater(battle, laneIndex, "gate", `-${amount}`, "gate");
  if (battle.gateHp <= 0) battle.over = "win";
}

export function damageTower(battle, run, amount, laneIndex = 1) {
  run.towerHp -= amount;
  addFloater(battle, laneIndex, "tower", `-${amount}`, "hurt");
  if (run.towerHp <= 0) {
    if (hasRelic(run, "phoenix") && !run.phoenixUsed) {
      run.phoenixUsed = true;
      run.towerHp = 12;
      battle.log.push("🪶 The Phoenix Feather refuses death — bastion at 12 HP!");
      addFloater(battle, 1, "tower", "🪶 REBORN 12", "heal");
    } else {
      run.towerHp = 0;
      battle.over = "loss";
    }
  }
}

export function repairTower(battle, run, amount) {
  const healed = Math.min(amount, run.towerMax - run.towerHp);
  run.towerHp += healed;
  if (healed > 0) addFloater(battle, 1, "tower", `+${healed} 🔧`, "heal");
  return healed;
}

// ---- player actions -------------------------------------------------------

export function canPlayCard(battle, handIndex) {
  const deckId = battle.hand[handIndex];
  if (!deckId || battle.over) return false;
  return resolveCard(deckId).cost <= battle.energy;
}

export function deployUnit(battle, run, handIndex, laneIndex) {
  const deckId = battle.hand[handIndex];
  const card = resolveCard(deckId);
  const lane = battle.lanes[laneIndex];
  if (card.kind !== "unit" || lane.ally || card.cost > battle.energy || battle.over) return false;
  battle.energy -= card.cost;
  battle.hand.splice(handIndex, 1);
  battle.discardPile.push(deckId);
  const unit = makeUnitFromCard(deckId, run);
  unit.deployedTurn = battle.turn;
  lane.ally = unit;
  battle.deployed++;
  addFloater(battle, laneIndex, "ally", `${card.icon} DEPLOYED!`, "deploy");
  battle.log.push(`${card.name} takes the ${["Dawn", "Zenith", "Dusk"][laneIndex]} Lane.`);
  if (card.keywords.includes("swift")) unitAttacks(battle, run, laneIndex);
  checkBattleEnd(battle, run);
  return true;
}

export function castSpell(battle, run, handIndex, laneIndex) {
  const deckId = battle.hand[handIndex];
  const card = resolveCard(deckId);
  if (card.kind !== "spell" || card.cost > battle.energy || battle.over) return false;
  const lane = battle.lanes[laneIndex];
  battle.energy -= card.cost;
  battle.hand.splice(handIndex, 1);
  battle.discardPile.push(deckId);
  battle.spellsCast++;
  switch (card.id) {
    case "spark-volley": case "skyfall": {
      const target = frontEnemy(lane);
      if (target) damageEnemy(battle, laneIndex, target, card.atk);
      else damageGate(battle, run, card.atk, laneIndex);
      break;
    }
    case "dawn-nova": {
      const target = frontEnemy(lane);
      if (target) damageEnemy(battle, laneIndex, target, card.atk, true);
      else damageGate(battle, run, card.atk, laneIndex);
      repairTower(battle, run, 5);
      break;
    }
    case "chain-lightning":
      for (const enemy of lane.enemies.slice()) damageEnemy(battle, laneIndex, enemy, card.atk);
      if (!lane.enemies.length) damageGate(battle, run, card.atk, laneIndex);
      break;
    case "meteor-choir":
      battle.lanes.forEach((l, i) => {
        for (const enemy of l.enemies.slice()) damageEnemy(battle, i, enemy, card.atk);
      });
      damageGate(battle, run, 4, 1);
      break;
    case "deep-freeze":
      for (const enemy of lane.enemies) { enemy.stunned = 1; addFloater(battle, laneIndex, "enemy", "💫 FROZEN", "stun"); }
      break;
    case "time-bell":
      battle.lanes.forEach((l, i) => l.enemies.forEach((e) => { e.stunned = 1; addFloater(battle, i, "enemy", "💫 STUNNED", "stun"); }));
      drawCards(battle, run, 2);
      break;
    case "patch-hull": repairTower(battle, run, 6); break;
    case "second-wind": repairTower(battle, run, 8); drawCards(battle, run, 2); break;
    case "tailwind": drawCards(battle, run, 2); break;
    case "overcharge": battle.energy += 2; addFloater(battle, 1, "tower", "+2 ⚡", "heal"); break;
    case "aegis-flare":
      if (lane.ally) { lane.ally.shield += 4; addFloater(battle, laneIndex, "ally", "+4 🛡", "heal"); }
      else repairTower(battle, run, 4);
      break;
    case "war-drums":
      battle.lanes.forEach((l, i) => { if (l.ally) { l.ally.bonusAtk += 2; addFloater(battle, i, "ally", "+2 ⚔", "heal"); } });
      break;
    case "salvage-crew": run.gold += 14; drawCards(battle, run, 1); addFloater(battle, 1, "tower", "+14 🪙", "heal"); break;
    default: break;
  }
  battle.log.push(`Cast ${card.name}.`);
  checkBattleEnd(battle, run);
  return true;
}

// ---- combat resolution ----------------------------------------------------

export function unitAttacks(battle, run, laneIndex) {
  const lane = battle.lanes[laneIndex];
  const unit = lane.ally;
  if (!unit || battle.over) return;
  const atk = unitAtk(battle, unit);
  const target = frontEnemy(lane);
  if (target) {
    damageEnemy(battle, laneIndex, target, atk, unit.keywords.includes("pierce"));
    if (unit.keywords.includes("splash")) {
      for (const other of lane.enemies.slice()) {
        if (other.uid !== target.uid) damageEnemy(battle, laneIndex, other, Math.ceil(atk / 2));
      }
    }
    if (target.hp > 0 && unit.keywords.includes("stun")) {
      target.stunned = 1;
      addFloater(battle, laneIndex, "enemy", "💫 STUNNED", "stun");
    }
  } else {
    damageGate(battle, run, atk, laneIndex);
    battle.log.push(`${unit.name} bombards the ${battle.isBoss ? "Tempest Throne" : "storm gate"} for ${atk}!`);
  }
  if (unit.keywords.includes("heal")) repairTower(battle, run, 2);
}

function enemyActs(battle, run, laneIndex, enemy) {
  const lane = battle.lanes[laneIndex];
  if (enemy.stunned > 0) { enemy.stunned--; return; }
  enemy.blocked = Boolean(lane.ally);
  switch (enemy.ai) {
    case "volley":
      if (lane.ally) damageUnit(battle, laneIndex, lane.ally, enemy.atk);
      else { damageTower(battle, run, enemy.atk, laneIndex); towerThorns(battle, run, laneIndex, enemy); }
      break;
    case "summon": {
      if (lane.enemies.length < 4) {
        const drone = makeEnemy("rust-drone", battle.statScale);
        drone.step = Math.min(LANE_STEPS - 1, enemy.step + 1);
        lane.enemies.push(drone);
        addFloater(battle, laneIndex, "enemy", "🛸 +DRONE", "warn");
      }
      break;
    }
    case "mend":
      for (const ally of lane.enemies) {
        if (ally.uid !== enemy.uid && ally.hp < ally.maxHp) {
          ally.hp = Math.min(ally.maxHp, ally.hp + 4);
          addFloater(battle, laneIndex, "enemy", "+4 💚", "heal");
        }
      }
      break;
    case "shield":
      for (const ally of lane.enemies) ally.shield += 2;
      addFloater(battle, laneIndex, "enemy", "+2 🛡", "warn");
      break;
    default: // advance / strike
      if (lane.ally) {
        damageUnit(battle, laneIndex, lane.ally, enemy.atk);
        if (lane.ally && lane.ally.keywords.includes("thorns")) {
          damageEnemy(battle, laneIndex, enemy, 2);
        }
      } else if (enemy.step > 0) {
        enemy.step--;
        addFloater(battle, laneIndex, "enemy", "➡ ADVANCES", "warn");
      } else {
        damageTower(battle, run, enemy.atk, laneIndex);
        towerThorns(battle, run, laneIndex, enemy);
      }
  }
}

function towerThorns(battle, run, laneIndex, enemy) {
  if (hasRelic(run, "towerThorns") && enemy.hp > 0) damageEnemy(battle, laneIndex, enemy, 3);
}

function gateActs(battle, run) {
  if (battle.over) return;
  if (!battle.isBoss) return; // plain gates only spawn waves
  const intent = bossIntentFor(battle.turn);
  battle.log.push(`${BOSS.name}: ${intent.label}`);
  if (intent.kind === "volley") {
    const guardLane = battle.lanes.findIndex((l) => l.ally && l.ally.keywords.includes("guard"));
    const laneIndex = guardLane >= 0 ? guardLane : battle.turn % 3;
    const lane = battle.lanes[laneIndex];
    if (lane.ally) damageUnit(battle, laneIndex, lane.ally, BOSS.volley);
    else damageTower(battle, run, BOSS.volley, laneIndex);
  } else if (intent.kind === "summon") {
    const laneIndex = battle.turn % 3;
    const knight = makeEnemy("storm-knight", battle.statScale);
    battle.lanes[laneIndex].enemies.push(knight);
    addFloater(battle, laneIndex, "enemy", "♞ LAUNCHED", "warn");
  } else { // tempest: every lane takes 4 (unit if present, else tower)
    battle.lanes.forEach((lane, i) => {
      if (lane.ally) damageUnit(battle, i, lane.ally, 4);
      else damageTower(battle, run, 4, i);
    });
  }
}

export function endTurn(battle, run) {
  if (battle.over) return battle.over;
  battle.floaters = [];
  // 1. allied units attack
  for (let i = 0; i < 3; i++) unitAttacks(battle, run, i);
  if (checkBattleEnd(battle, run)) return battle.over;
  // thunder heart chips the gate every turn
  if (hasRelic(run, "gateChip")) damageGate(battle, run, 2, 1);
  if (checkBattleEnd(battle, run)) return battle.over;
  // 2. boss intent
  gateActs(battle, run);
  if (checkBattleEnd(battle, run)) return battle.over;
  // 3. enemies act, front-to-back per lane
  for (let i = 0; i < 3; i++) {
    const ordered = battle.lanes[i].enemies.slice().sort((a, b) => a.step - b.step);
    for (const enemy of ordered) {
      if (enemy.hp > 0 && battle.lanes[i].enemies.includes(enemy)) enemyActs(battle, run, i, enemy);
      if (battle.over) return battle.over;
    }
  }
  // 4. next turn: spawn, refill, draw
  battle.turn++;
  spawnDueEnemies(battle, run);
  startPlayerTurn(battle, run);
  checkBattleEnd(battle, run);
  return battle.over;
}

export function enemiesRemaining(battle) {
  return battle.lanes.reduce((sum, l) => sum + l.enemies.length, 0) + battle.spawnQueue.length;
}

export function checkBattleEnd(battle, run) {
  if (battle.over) return battle.over;
  if (run.towerHp <= 0) battle.over = "loss";
  else if (battle.gateHp <= 0) battle.over = "win";
  else if (!battle.isBoss && enemiesRemaining(battle) === 0) battle.over = "win";
  if (battle.over === "win") battle.log.push("The lane is ours — victory!");
  if (battle.over === "loss") battle.log.push("The bastion falls from the sky…");
  return battle.over;
}

export function battleScore(battle, run) {
  return battle.kills * 120 + battle.damageDealt * 6 + battle.deployed * 25
    + (battle.over === "win" ? 500 + run.towerHp * 4 : 0) - battle.turn * 10;
}
