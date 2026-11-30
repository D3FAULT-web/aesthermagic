import assert from 'node:assert/strict';
import test from 'node:test';
import { AIRivalsManager } from './AIRivalsManager';
import { BoardManager, PLAYER_ROW_MIN } from './BoardManager';
import { CombatEngine } from './CombatEngine';
import { applyCommanderCombatPassives, COMMANDER_LIST } from './CommanderData';
import { HERO_DATABASE, HeroData } from './HeroData';
import { ShopManager } from './ShopManager';
import { SynergyManager } from './SynergyManager';
import { Unit } from './Unit';

test('HeroData contains 20 distinct heroes across 4 cost tiers', () => {
  assert.equal(HERO_DATABASE.length, 20);
  const costs = new Set(HERO_DATABASE.map((h) => h.cost));
  assert.deepEqual([...costs].sort(), [1, 2, 3, 4]);
  const r1 = HeroData.getWaveForRound(1);
  assert.equal(r1.units.length, 2);
});

test('BoardManager Auto Star-Up merges 3x1★ -> 2★ and 3x2★ -> 3★ prioritizing board unit', () => {
  const bm = new BoardManager();
  const r1 = bm.addHeroFromShop('aegis_01', 3);
  assert.ok(r1.success && r1.unit);
  assert.equal(bm.getBoardUnits().length, 1);

  const r2 = bm.addHeroFromShop('aegis_01', 3);
  assert.ok(r2.success);
  assert.equal(bm.playerUnits.length, 2);

  const r3 = bm.addHeroFromShop('aegis_01', 3);
  assert.ok(r3.success);
  assert.equal(r3.starUps.length, 1);
  assert.equal(r3.starUps[0].newStar, 2);
  assert.equal(bm.playerUnits.length, 1);
  assert.equal(bm.playerUnits[0].star, 2);
  assert.equal(bm.getBoardUnits().length, 1);

  // Build up to 3★
  for (let i = 0; i < 6; i++) {
    const res = bm.addHeroFromShop('aegis_01', 3);
    assert.ok(res.success);
  }
  assert.equal(bm.playerUnits.length, 1);
  assert.equal(bm.playerUnits[0].star, 3);
});

test('BoardManager enforces board capacity and allows swaps and sell refunds', () => {
  const bm = new BoardManager();
  const u1 = new Unit('aegis_01', 1, 'player');
  u1.col = 0;
  u1.row = PLAYER_ROW_MIN;
  bm.playerUnits.push(u1);

  const res = bm.addHeroFromShop('pyre_imp', 1);
  assert.ok(res.success && res.unit);
  // Board cap is 1, so moving onto empty board tile should fail
  const failMove = bm.moveUnitToBoard(res.unit.uid, 1, PLAYER_ROW_MIN, 1);
  assert.equal(failMove, false);

  // Swapping onto occupied tile succeeds without exceeding cap
  const swapOk = bm.moveUnitToBoard(res.unit.uid, 0, PLAYER_ROW_MIN, 1);
  assert.equal(swapOk, true);
  assert.equal(bm.getUnitAtBoard(0, PLAYER_ROW_MIN)?.uid, res.unit.uid);

  const refund = bm.sellUnit(u1.uid);
  assert.equal(refund, 1);
});

test('SynergyManager counts unique hero IDs and activates thresholds cleanly', () => {
  const u1 = new Unit('aegis_01', 1, 'player'); // Cyborg + Guardian
  const u2 = new Unit('aegis_01', 2, 'player'); // Duplicate should NOT double count
  const u3 = new Unit('volt_7', 1, 'player');   // Cyborg + Marksman
  const synergies = SynergyManager.computeSynergies([u1, u2, u3]);

  const cyborg = synergies.find((s) => s.key === 'Cyborg');
  const guardian = synergies.find((s) => s.key === 'Guardian');
  assert.equal(cyborg?.count, 2);
  assert.equal(cyborg?.activeTier, 1);
  assert.equal(guardian?.count, 1);
  assert.equal(guardian?.activeTier, 0);
});

test('ShopManager calculates interest, streaks, and XP level progression', () => {
  assert.equal(ShopManager.calculateInterest(34, 5), 5);
  assert.equal(ShopManager.calculateInterest(65, 7), 6);

  const econ = ShopManager.calculateRoundEconomy({
    round: 3,
    won: true,
    winStreak: 2,
    gold: 25,
    maxInterest: 5,
    creepGold: 0,
    commanderDamage: 0,
    opponentName: 'Kaelen',
  });
  assert.equal(econ.baseGold, 5);
  assert.equal(econ.interestGold, 2);
  assert.equal(econ.streakGold, 2);
  assert.equal(econ.totalGold, 9);

  const xpRes = ShopManager.applyXpGain(3, 2, 4);
  assert.equal(xpRes.level, 4);
  assert.equal(xpRes.xp, 2);
  assert.equal(xpRes.leveledUp, true);
});

test('CombatEngine performs Assassin leap and resolves combat cleanly', () => {
  const engine = new CombatEngine();
  const assassin = new Unit('pyre_imp', 2, 'player');
  assassin.col = 1;
  assassin.row = 5;

  const archer = new Unit('sylph', 1, 'enemy');
  archer.col = 1;
  archer.row = 0;

  engine.startCombat([assassin], [archer]);
  // Assassin leaps to enemy backline row 0
  assert.equal(assassin.row, 0);

  for (let i = 0; i < 600 && !engine.finished; i++) {
    engine.update(0.05);
  }
  assert.equal(engine.finished, true);
  assert.equal(engine.winner, 'player');
});

test('CommanderData exposes 4 Rajas and applies combat passives', () => {
  assert.equal(COMMANDER_LIST.length, 4);
  const tank = new Unit('aegis_01', 1, 'player');
  applyCommanderCombatPassives('aurelius', [tank]);
  assert.equal(tank.shield, 150);

  const carry = new Unit('pyre_imp', 1, 'player');
  const baseAtk = carry.attackDamage;
  applyCommanderCombatPassives('ignis', [carry]);
  assert.ok(carry.attackDamage > baseAtk);
});

test('AIRivalsManager manages 8-player lobby, rival pairing, and eliminations', () => {
  const mgr = new AIRivalsManager();
  mgr.reset('aurelius');
  assert.equal(mgr.getLivingRivals().length, 7);

  const round1 = mgr.pickOpponentForRound(1);
  assert.equal(round1.isCreep, true);

  const round3 = mgr.pickOpponentForRound(3);
  assert.equal(round3.isCreep, false);
  assert.ok(round3.opponentId);

  mgr.resolveRoundBattles({
    round: 3,
    playerOpponentId: round3.opponentId,
    playerWon: true,
    playerDamageDealtToOpponent: 120,
  });

  assert.equal(mgr.getLivingRivals().length, 6);
  const standings = mgr.getStandingsSnapshot({
    name: 'Anda',
    commanderId: 'aurelius',
    hp: 100,
    maxHp: 120,
    level: 4,
    winStreak: 1,
    alive: true,
    synergyLabel: '2 Cyborg',
    boardUnitCount: 3,
    rosterPreview: [],
    currentOpponentId: null,
    playerPlacement: null,
  });
  assert.equal(standings.length, 8);
});
