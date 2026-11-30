import { AIRivalsManager } from './AIRivalsManager';
import { Arena3DView } from './Arena3DView';
import { BLESSING_POOL, rollBlessingChoices } from './BlessingData';
import { BOARD_COLS, BoardManager, PLAYER_ROW_MIN, PLAYER_ROW_MAX } from './BoardManager';
import { CombatEngine } from './CombatEngine';
import { applyCommanderCombatPassives, getCommanderDef } from './CommanderData';
import { SHOP_ODDS, XP_TABLE } from './HeroData';
import { BUY_XP_AMOUNT, BUY_XP_COST, MAX_COMMANDER_LEVEL, REFRESH_COST, ShopManager } from './ShopManager';
import { SoundFX } from './SoundFX';
import { SynergyManager } from './SynergyManager';
import {
  BlessingDef,
  CommanderId,
  DragState,
  GameHUDState,
  GameScreenState,
  RoundEconomyReport,
  RoundPhase,
  SynergyInfo,
} from './types';
import { Unit } from './Unit';

export const PREP_DURATION = 25;
export const MAX_ROUNDS = 10;

export class Game {
  public boardManager = new BoardManager();
  public shopManager = new ShopManager();
  public combatEngine = new CombatEngine();
  public lobbyManager = new AIRivalsManager();
  public soundFX = new SoundFX();
  public view: Arena3DView | null = null;

  public screenState: GameScreenState = 'title';
  public round: number = 1;
  public phase: RoundPhase = 'PREP_PHASE';
  public phaseTimer: number = PREP_DURATION;
  public phaseMaxTimer: number = PREP_DURATION;
  public combatSpeed: 1 | 2 = 1;

  public selectedCommanderId: CommanderId = 'aurelius';
  public enemyCommanderId: CommanderId | null = null;
  public currentOpponentId: string | null = null;
  public enemyOpponentName: string = 'Wild Creeps';
  public enemyIsCreep: boolean = false;
  public inspectedRivalId: string | null = null;

  public commanderHp: number = 100;
  public commanderMaxHp: number = 100;
  public gold: number = 10;
  public maxInterest: number = 5;
  public winStreak: number = 0;
  public level: number = 3;
  public xp: number = 0;
  public bonusBoardCap: number = 0;

  public blessings: BlessingDef[] = [];
  public blessingChoices: BlessingDef[] = [];
  public totalKills: number = 0;
  public star3Count: number = 0;
  public lastEconomyReport: RoundEconomyReport | null = null;
  public statusBanner: string | null = null;
  private statusBannerTimer: number = 0;

  public dragState: DragState | null = null;
  public selectedUnitUid: string | null = null;
  private matchOutcome: GameHUDState['matchOutcome'] = null;
  private titleShowcaseUnits: Unit[] = [];

  private container: HTMLElement | null = null;
  private rafId: number = 0;
  private loopToken: number = 0;
  private lastTimestamp: number = 0;
  private totalTime: number = 0;
  private hudSyncTimer: number = 0;
  private lastHudSecond: number = -1;
  private onHudChange: (state: GameHUDState) => void;

  constructor(onHudChange: (state: GameHUDState) => void) {
    this.onHudChange = onHudChange;
    this.lobbyManager.reset(this.selectedCommanderId);
    this.initTitleShowcase();
  }

  private initTitleShowcase(): void {
    const showcaseSpecs: { id: string; col: number; row: number; star: 1 | 2 | 3; team: 'player' | 'enemy' }[] = [
      { id: 'aether_sovereign', col: 3, row: 3, star: 3, team: 'player' },
      { id: 'hyperion', col: 1, row: 5, star: 2, team: 'player' },
      { id: 'seraphina', col: 6, row: 5, star: 2, team: 'player' },
      { id: 'searing_drake', col: 4, row: 2, star: 2, team: 'enemy' },
      { id: 'nebula', col: 2, row: 0, star: 2, team: 'enemy' },
      { id: 'malakor', col: 5, row: 0, star: 3, team: 'enemy' },
    ];
    this.titleShowcaseUnits = showcaseSpecs.map((s) => {
      const u = new Unit(s.id, s.star, s.team);
      u.col = s.col;
      u.row = s.row;
      u.visualX = s.col;
      u.visualY = s.row;
      return u;
    });
  }

  public attachContainer(container: HTMLElement): void {
    this.detachContainer();
    this.container = container;
    this.view = new Arena3DView(container);
    this.resize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.startLoop();
  }

  public detachContainer(): void {
    this.loopToken++;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.view) {
      this.view.dispose();
      this.view = null;
    }
    this.container = null;
  }

  public resize(width: number, height: number): void {
    if (!this.view) return;
    this.view.resize(width, height);
  }

  private startLoop(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    const token = ++this.loopToken;
    this.lastTimestamp = performance.now();

    const tick = () => {
      if (token !== this.loopToken || !this.view) return;
      const now = performance.now();
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      let remDt = Math.min(Math.max(rawDt, 0), this.view.isSoftwareGl ? 0.14 : 0.05);
      while (remDt > 0.05) {
        this.update(0.05);
        remDt -= 0.05;
      }
      if (remDt > 0) {
        this.update(remDt);
      }
      this.renderFrame();

      if (this.view.isSoftwareGl) {
        this.view.afterDraw(tick);
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public selectCommander(id: CommanderId): void {
    this.selectedCommanderId = id;
    this.soundFX.playClick();
    this.renderFrame();
    this.emitHud();
  }

  public inspectRival(id: string | null): void {
    this.inspectedRivalId = this.inspectedRivalId === id ? null : id;
    this.soundFX.playClick();
    this.emitHud();
  }

  public getBoardCap(): number {
    return this.level + this.bonusBoardCap;
  }

  public startNewMatch(): void {
    this.boardManager.reset();
    const cmdDef = getCommanderDef(this.selectedCommanderId);

    this.round = 1;
    this.commanderMaxHp = 100 + cmdDef.startingHpBonus;
    this.commanderHp = this.commanderMaxHp;
    this.gold = 10 + cmdDef.startingGoldBonus;
    this.maxInterest = 5;
    this.winStreak = 0;
    this.level = 3;
    this.xp = 0;
    this.bonusBoardCap = 0;
    this.blessings = [];
    this.blessingChoices = [];
    this.totalKills = 0;
    this.star3Count = 0;
    this.lastEconomyReport = null;
    this.selectedUnitUid = null;
    this.inspectedRivalId = null;
    this.dragState = null;
    this.matchOutcome = null;
    this.combatSpeed = 1;

    this.lobbyManager.reset(this.selectedCommanderId);

    // Give player 1 starter hero on the board so the match starts lively and survives even without input
    const starter = new Unit('aegis_01', 1, 'player');
    starter.col = 3;
    starter.row = 4;
    starter.visualX = 3;
    starter.visualY = 4;
    this.boardManager.playerUnits.push(starter);

    this.shopManager.rollShop(this.level);
    this.spawnEnemyWaveForRound(this.round);

    this.screenState = 'playing';
    this.syncBodyState();
    this.beginRoundPhase();
    this.soundFX.playRoundStart();
    this.emitHud();
  }

  private beginRoundPhase(): void {
    // Go-Go Blessings trigger at Round 1, Round 4, Round 7
    if (this.round === 1 || this.round === 4 || this.round === 7) {
      this.phase = 'BLESSING_PICK';
      const ownedIds = new Set(this.blessings.map((b) => b.id));
      this.blessingChoices = rollBlessingChoices(ownedIds, 3);
      this.phaseTimer = PREP_DURATION;
      this.phaseMaxTimer = PREP_DURATION;
    } else {
      this.phase = 'PREP_PHASE';
      this.phaseTimer = PREP_DURATION;
      this.phaseMaxTimer = PREP_DURATION;
    }
  }

  public pickBlessing(blessingId: string): void {
    if (this.phase !== 'BLESSING_PICK') return;
    const picked =
      this.blessingChoices.find((b) => b.id === blessingId) ??
      BLESSING_POOL.find((b) => b.id === blessingId);
    if (!picked) return;

    this.blessings.push(picked);
    this.blessingChoices = [];

    if (picked.id === 'golden_cache') {
      this.gold += 15;
    } else if (picked.id === 'tactical_expansion') {
      this.bonusBoardCap += 1;
    } else if (picked.id === 'aether_interest') {
      this.maxInterest = 7;
      this.gold += 6;
    }

    this.soundFX.playStarUp(2);
    this.showStatusBanner(`Blessing Active: ${picked.name}`);
    this.phase = 'PREP_PHASE';
    this.phaseTimer = PREP_DURATION;
    this.phaseMaxTimer = PREP_DURATION;
    this.emitHud();
  }

  private spawnEnemyWaveForRound(round: number): void {
    const match = this.lobbyManager.pickOpponentForRound(round);
    this.currentOpponentId = match.opponentId;
    this.enemyOpponentName = match.opponentName;
    this.enemyIsCreep = match.isCreep;
    this.enemyCommanderId = match.enemyCommanderId;

    this.boardManager.enemyUnits = match.units.map((spec) => {
      const u = new Unit(spec.heroId, spec.star, 'enemy');
      u.col = spec.col;
      u.row = spec.row;
      u.visualX = spec.col;
      u.visualY = spec.row;
      u.facing = -1;
      return u;
    });
  }

  public buyShopCard(slotIndex: number): void {
    if (this.screenState !== 'playing') return;
    if (this.phase === 'BLESSING_PICK') return;

    const result = this.shopManager.buyCard(
      slotIndex,
      this.gold,
      this.boardManager,
      this.getBoardCap()
    );
    if (!result.success) {
      if (result.reason) this.showStatusBanner(result.reason);
      return;
    }

    this.gold = result.newGold;
    this.soundFX.playBuy();

    if (result.starUps.length > 0) {
      this.handleStarUps(result.starUps);
    }
    this.emitHud();
  }

  private handleStarUps(starUps: ReturnType<BoardManager['checkAndPerformStarUp']>): void {
    const hasDividends = this.blessings.some((b) => b.id === 'starlight_dividends');
    for (const ev of starUps) {
      this.soundFX.playStarUp(ev.newStar);
      if (ev.newStar === 3) this.star3Count++;
      const pos =
        ev.upgradedUnit.row >= 0
          ? { x: ev.upgradedUnit.col, y: ev.upgradedUnit.row }
          : { x: ev.upgradedUnit.benchIdx, y: 5.8 };
      this.combatEngine.spawnParticles(
        pos.x,
        pos.y,
        ev.newStar === 3 ? 28 : 18,
        ev.newStar === 3 ? '#fbbf24' : '#e2e8f0',
        3.2,
        4.5
      );
      this.combatEngine.addFloatingText(
        pos.x,
        pos.y,
        `${'★'.repeat(ev.newStar)} ${ev.upgradedUnit.def.name}!`,
        ev.newStar === 3 ? '#fbbf24' : '#e2e8f0',
        1.25
      );
      if (hasDividends) {
        this.gold += 3;
        this.showStatusBanner(`Starlight Dividends: +3G`);
      }
    }
  }

  public refreshShop(): void {
    if (this.screenState !== 'playing' || this.phase === 'BLESSING_PICK') return;
    if (this.gold < REFRESH_COST) {
      this.showStatusBanner('Not enough Gold to refresh');
      return;
    }
    this.gold -= REFRESH_COST;
    this.shopManager.rollShop(this.level);
    this.soundFX.playClick();
    this.emitHud();
  }

  public buyXp(): void {
    if (this.screenState !== 'playing' || this.phase === 'BLESSING_PICK') return;
    if (this.level >= MAX_COMMANDER_LEVEL) {
      this.showStatusBanner('Commander at Max Level');
      return;
    }
    if (this.gold < BUY_XP_COST) {
      this.showStatusBanner('Need 4 Gold to Buy XP');
      return;
    }
    this.gold -= BUY_XP_COST;
    const res = ShopManager.applyXpGain(this.level, this.xp, BUY_XP_AMOUNT);
    this.level = res.level;
    this.xp = res.xp;
    this.soundFX.playBuy();
    if (res.leveledUp) {
      this.soundFX.playStarUp(2);
      this.showStatusBanner(`Commander Level ${this.level}! Board Cap: ${this.getBoardCap()}`);
    }
    this.emitHud();
  }

  public toggleShopLock(): void {
    this.shopManager.locked = !this.shopManager.locked;
    this.soundFX.playClick();
    this.emitHud();
  }

  public startCombatPhase(): void {
    if (this.screenState !== 'playing' || this.phase !== 'PREP_PHASE') return;

    this.dragState = null;
    this.selectedUnitUid = null;
    this.inspectedRivalId = null;

    // Auto-deploy from bench if player forgot to place any unit on board
    this.boardManager.autoFillFromBenchIfBoardEmpty(this.getBoardCap());
    this.boardManager.savePlayerFormation();

    const playerBoard = this.boardManager.getBoardUnits();
    const enemyBoard = this.boardManager.enemyUnits;

    const playerSynergies = SynergyManager.computeSynergies(playerBoard);
    const enemySynergies = SynergyManager.computeSynergies(enemyBoard);
    const playerBlessingIds = new Set(this.blessings.map((b) => b.id));

    SynergyManager.applyCombatBonuses(playerBoard, playerSynergies, playerBlessingIds);
    SynergyManager.applyCombatBonuses(enemyBoard, enemySynergies, new Set());

    // Apply Mythic Raja Commander Passives
    applyCommanderCombatPassives(this.selectedCommanderId, playerBoard);
    if (this.enemyCommanderId) {
      applyCommanderCombatPassives(this.enemyCommanderId, enemyBoard);
    }

    this.phase = 'COMBAT_PHASE';
    this.phaseTimer = this.combatEngine.maxCombatDuration;
    this.phaseMaxTimer = this.combatEngine.maxCombatDuration;

    this.combatEngine.startCombat(playerBoard, enemyBoard, {
      onSlash: () => this.soundFX.playSlash(),
      onShot: () => this.soundFX.playShot(),
      onUltimate: () => this.soundFX.playUltimate(),
      onKill: (killer) => {
        if (killer.team === 'player') this.totalKills++;
      },
    });

    this.soundFX.playRoundStart();
    this.emitHud();
  }

  public toggleCombatSpeed(): void {
    this.combatSpeed = this.combatSpeed === 1 ? 2 : 1;
    this.soundFX.playClick();
    this.emitHud();
  }

  public toggleMute(): void {
    this.soundFX.setMuted(!this.soundFX.isMuted());
    this.emitHud();
  }

  public togglePause(): void {
    if (this.screenState === 'playing') {
      this.screenState = 'paused';
      this.syncBodyState();
      this.emitHud();
    } else if (this.screenState === 'paused') {
      this.screenState = 'playing';
      this.syncBodyState();
      this.emitHud();
    }
  }

  public returnToTitle(): void {
    this.screenState = 'title';
    this.dragState = null;
    this.selectedUnitUid = null;
    this.inspectedRivalId = null;
    this.syncBodyState();
    this.emitHud();
  }

  private syncBodyState(): void {
    if (typeof document !== 'undefined') {
      document.body.dataset.state = this.screenState;
    }
  }

  private showStatusBanner(msg: string): void {
    this.statusBanner = msg;
    this.statusBannerTimer = 2.4;
  }

  public update(dt: number): void {
    this.totalTime += dt;

    if (this.statusBannerTimer > 0) {
      this.statusBannerTimer -= dt;
      if (this.statusBannerTimer <= 0) {
        this.statusBanner = null;
        this.emitHud();
      }
    }

    if (this.screenState !== 'playing') {
      return;
    }

    if (this.phase === 'PREP_PHASE') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.phaseTimer = 0;
        this.startCombatPhase();
      }
    } else if (this.phase === 'COMBAT_PHASE') {
      const simDt = dt * this.combatSpeed;
      this.combatEngine.update(simDt);
      this.phaseTimer = Math.max(0, this.combatEngine.maxCombatDuration - this.combatEngine.elapsed);

      if (this.combatEngine.finished) {
        this.resolveCombatEnd();
      }
    } else if (this.phase === 'ROUND_END') {
      this.combatEngine.update(dt);
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.advanceToNextRound();
      }
    }

    // Emit HUD updates only when the visible second changes (1Hz) or 2Hz when inspecting a unit in combat
    const curSecond = Math.ceil(this.phaseTimer);
    this.hudSyncTimer += dt;
    if (curSecond !== this.lastHudSecond || (this.selectedUnitUid && this.phase === 'COMBAT_PHASE' && this.hudSyncTimer >= 0.5)) {
      this.lastHudSecond = curSecond;
      this.hudSyncTimer = 0;
      this.emitHud();
    }
  }

  private resolveCombatEnd(): void {
    const won = this.combatEngine.winner === 'player';
    let commanderDamage = 0;
    let creepGold = 0;
    let playerDamageDealtToOpponent = 0;

    if (won) {
      this.winStreak += 1;
      if (this.enemyIsCreep) {
        creepGold = this.round === 1 ? 2 : 3;
      }
      if (this.selectedCommanderId === 'ignis') {
        creepGold += 1;
      }
      const alivePlayers = this.combatEngine.getLivingUnits('player').length;
      playerDamageDealtToOpponent = Math.max(4, alivePlayers * 2 + this.round);
      this.soundFX.playVictory();
    } else {
      this.winStreak = 0;
      const aliveEnemies = this.combatEngine.getLivingUnits('enemy').length;
      commanderDamage = Math.max(2, aliveEnemies * 2 + this.round);
      this.commanderHp = Math.max(0, this.commanderHp - commanderDamage);
      this.soundFX.playDefeat();
    }

    const report = ShopManager.calculateRoundEconomy({
      round: this.round,
      won,
      winStreak: this.winStreak,
      gold: this.gold,
      maxInterest: this.maxInterest,
      creepGold,
      commanderDamage,
      opponentName: this.enemyOpponentName,
    });

    this.gold += report.totalGold;
    this.lastEconomyReport = report;

    // Resolve all 8-player lobby matches simultaneously
    const battleRes = this.lobbyManager.resolveRoundBattles({
      round: this.round,
      playerOpponentId: this.currentOpponentId,
      playerWon: won,
      playerDamageDealtToOpponent,
    });
    if (battleRes.eliminatedNames.length > 0) {
      this.showStatusBanner(`${battleRes.eliminatedNames.join(', ')} eliminated!`);
    }

    // Passive +2 XP every round
    const xpRes = ShopManager.applyXpGain(this.level, this.xp, 2);
    this.level = xpRes.level;
    this.xp = xpRes.xp;

    if (this.commanderHp <= 0) {
      this.finalizeMatch(false);
      return;
    }

    if (this.lobbyManager.getLivingRivals().length === 0 || (won && this.round >= MAX_ROUNDS)) {
      this.finalizeMatch(true);
      return;
    }

    this.phase = 'ROUND_END';
    this.phaseTimer = 1.9;
    this.phaseMaxTimer = 1.9;
    this.emitHud();
  }

  private finalizeMatch(victory: boolean): void {
    const boardUnits = this.boardManager.getBoardUnits();
    const synergies = SynergyManager.computeSynergies(boardUnits);
    const activeSynergies = synergies.filter((s) => s.activeTier > 0);
    const placement = victory ? 1 : this.lobbyManager.getRemainingRankForPlayer();

    const standings = this.lobbyManager.getStandingsSnapshot({
      name: 'Anda',
      commanderId: this.selectedCommanderId,
      hp: this.commanderHp,
      maxHp: this.commanderMaxHp,
      level: this.level,
      winStreak: this.winStreak,
      alive: victory || this.commanderHp > 0,
      synergyLabel:
        activeSynergies
          .slice(0, 2)
          .map((s) => `${s.count} ${s.key}`)
          .join(' · ') || 'No Synergy',
      boardUnitCount: boardUnits.length,
      rosterPreview: boardUnits.map((u) => ({ heroId: u.def.id, star: u.star })),
      currentOpponentId: this.currentOpponentId,
      playerPlacement: placement,
    });

    this.matchOutcome = {
      victory,
      placement,
      totalPlayers: 8,
      roundsCleared: victory ? this.round : Math.max(0, this.round - 1),
      commanderHpLeft: this.commanderHp,
      totalKills: this.totalKills,
      star3Count: this.star3Count,
      synergiesActive: activeSynergies.length,
      standings,
    };
    this.screenState = 'gameover';
    this.syncBodyState();
    this.emitHud();
  }

  private advanceToNextRound(): void {
    this.boardManager.restorePlayerFormation();
    this.round += 1;
    this.spawnEnemyWaveForRound(this.round);

    // Raja Tharz bonus +2 XP per round
    if (this.selectedCommanderId === 'tharz') {
      const xpRes = ShopManager.applyXpGain(this.level, this.xp, 2);
      this.level = xpRes.level;
      this.xp = xpRes.xp;
    }

    // Ratu Sylvara free refresh bonus every 2 rounds (+2G rebate)
    if (this.selectedCommanderId === 'sylvara' && this.round % 2 === 1) {
      this.gold += 2;
      this.showStatusBanner("Nature's Renewal: +2G Free Reroll");
    }

    if (!this.shopManager.locked) {
      this.shopManager.rollShop(this.level);
    } else {
      this.shopManager.locked = false;
    }

    this.beginRoundPhase();
    this.emitHud();
  }

  // === POINTER DRAG-AND-DROP & CLICK INTERACTION ===
  public handlePointerDown(canvasX: number, canvasY: number): void {
    if (this.screenState !== 'playing' || !this.view) return;

    const boardTile = this.view.screenToBoardTile(canvasX, canvasY);
    const benchIdx = this.view.screenToBenchSlot(canvasX, canvasY);

    const candidateUnits =
      this.phase === 'COMBAT_PHASE' || this.phase === 'ROUND_END'
        ? [...this.combatEngine.activeUnits, ...this.boardManager.getBenchUnits()]
        : [...this.boardManager.playerUnits, ...this.boardManager.enemyUnits];

    const rayHitUnit = this.view.pickUnitAtScreen(canvasX, canvasY, candidateUnits);

    const clickedEnemy =
      rayHitUnit?.team === 'enemy'
        ? rayHitUnit
        : boardTile
        ? this.boardManager.enemyUnits.find(
            (u) => u.col === boardTile.col && u.row === boardTile.row && u.alive
          )
        : undefined;

    if (clickedEnemy) {
      this.selectedUnitUid = clickedEnemy.uid;
      this.emitHud();
      return;
    }

    let pickedUnit: Unit | undefined;
    if (this.phase === 'PREP_PHASE') {
      if (rayHitUnit && rayHitUnit.team === 'player') {
        pickedUnit = rayHitUnit;
      } else if (boardTile && boardTile.row >= PLAYER_ROW_MIN) {
        pickedUnit = this.boardManager.getUnitAtBoard(boardTile.col, boardTile.row);
      } else if (benchIdx !== null) {
        pickedUnit = this.boardManager.getUnitAtBench(benchIdx);
      }
    } else if (rayHitUnit && rayHitUnit.team === 'player') {
      this.selectedUnitUid = rayHitUnit.uid;
      this.emitHud();
      return;
    }

    if (pickedUnit) {
      this.selectedUnitUid = pickedUnit.uid;
      this.soundFX.playPickup();
      this.dragState = {
        unitId: pickedUnit.uid,
        originType: pickedUnit.benchIdx >= 0 ? 'bench' : 'board',
        originCol: pickedUnit.col,
        originRow: pickedUnit.row,
        originBenchIdx: pickedUnit.benchIdx,
        pointerX: canvasX,
        pointerY: canvasY,
        hoverBoardTile: boardTile,
        hoverBenchIdx: benchIdx,
        hoverSellZone: false,
      };
      this.emitHud();
      return;
    }

    if (this.selectedUnitUid && this.phase === 'PREP_PHASE') {
      const sel = this.boardManager.getUnitByUid(this.selectedUnitUid);
      if (sel) {
        if (boardTile && boardTile.row >= PLAYER_ROW_MIN && boardTile.row <= PLAYER_ROW_MAX) {
          const moved = this.boardManager.moveUnitToBoard(
            sel.uid,
            boardTile.col,
            boardTile.row,
            this.getBoardCap()
          );
          if (moved) this.soundFX.playDrop();
          else this.showStatusBanner(`Board Full (${this.boardManager.getBoardUnits().length}/${this.getBoardCap()})`);
          this.selectedUnitUid = null;
          this.emitHud();
          return;
        }
        if (benchIdx !== null) {
          this.boardManager.moveUnitToBench(sel.uid, benchIdx);
          this.soundFX.playDrop();
          this.selectedUnitUid = null;
          this.emitHud();
          return;
        }
      }
    }

    this.selectedUnitUid = null;
    this.emitHud();
  }

  public handlePointerMove(canvasX: number, canvasY: number): void {
    if (!this.dragState || !this.view) return;
    this.dragState.pointerX = canvasX;
    this.dragState.pointerY = canvasY;
    this.dragState.hoverBoardTile = this.view.screenToBoardTile(canvasX, canvasY);
    this.dragState.hoverBenchIdx = this.view.screenToBenchSlot(canvasX, canvasY);
    this.dragState.hoverSellZone = this.view.isInsideSellZone(canvasX, canvasY);
  }

  public handlePointerUp(canvasX: number, canvasY: number): void {
    if (!this.dragState) return;
    const drag = this.dragState;
    this.dragState = null;

    if (this.phase !== 'PREP_PHASE' || !this.view) {
      this.emitHud();
      return;
    }

    if (this.view.isInsideSellZone(canvasX, canvasY)) {
      const gained = this.boardManager.sellUnit(drag.unitId);
      if (gained > 0) {
        this.gold += gained;
        this.soundFX.playSell();
        this.selectedUnitUid = null;
        this.showStatusBanner(`Sold unit for +${gained} Gold`);
      }
      this.emitHud();
      return;
    }

    const tile = this.view.screenToBoardTile(canvasX, canvasY);
    if (tile && tile.row >= PLAYER_ROW_MIN && tile.row <= PLAYER_ROW_MAX && tile.col >= 0 && tile.col < BOARD_COLS) {
      const ok = this.boardManager.moveUnitToBoard(drag.unitId, tile.col, tile.row, this.getBoardCap());
      if (ok) {
        this.soundFX.playDrop();
      } else {
        this.showStatusBanner(`Board Full! Level up to deploy more than ${this.getBoardCap()} units.`);
      }
      this.emitHud();
      return;
    }

    const benchIdx = this.view.screenToBenchSlot(canvasX, canvasY);
    if (benchIdx !== null) {
      this.boardManager.moveUnitToBench(drag.unitId, benchIdx);
      this.soundFX.playDrop();
      this.emitHud();
      return;
    }

    this.emitHud();
  }

  public sellSelectedUnit(): void {
    if (!this.selectedUnitUid || this.phase !== 'PREP_PHASE') return;
    const gained = this.boardManager.sellUnit(this.selectedUnitUid);
    if (gained > 0) {
      this.gold += gained;
      this.soundFX.playSell();
      this.selectedUnitUid = null;
      this.showStatusBanner(`Sold unit for +${gained} Gold`);
      this.emitHud();
    }
  }

  private renderFrame(): void {
    if (!this.view) return;
    this.view.render(
      this.totalTime,
      this.screenState,
      this.phase,
      this.boardManager.playerUnits,
      this.boardManager.enemyUnits,
      this.combatEngine,
      this.dragState,
      this.selectedUnitUid,
      this.titleShowcaseUnits,
      this.selectedCommanderId,
      this.enemyCommanderId
    );
  }

  public getHUDState(): GameHUDState {
    const boardUnits = this.boardManager.getBoardUnits();
    const synergies: SynergyInfo[] = SynergyManager.computeSynergies(boardUnits);
    const activeSynergyLabel =
      synergies
        .filter((s) => s.activeTier > 0)
        .slice(0, 2)
        .map((s) => `${s.count} ${s.key}`)
        .join(' · ') || 'No Synergy';

    const lobbyPlayers = this.lobbyManager.getStandingsSnapshot({
      name: 'Anda',
      commanderId: this.selectedCommanderId,
      hp: this.commanderHp,
      maxHp: this.commanderMaxHp,
      level: this.level,
      winStreak: this.winStreak,
      alive: this.commanderHp > 0,
      synergyLabel: activeSynergyLabel,
      boardUnitCount: boardUnits.length,
      rosterPreview: boardUnits.map((u) => ({ heroId: u.def.id, star: u.star })),
      currentOpponentId: this.currentOpponentId,
      playerPlacement: this.matchOutcome?.placement ?? null,
    });

    const inspectedRival = this.inspectedRivalId
      ? lobbyPlayers.find((p) => p.id === this.inspectedRivalId) ?? null
      : null;

    let selectedUnit: Unit | undefined = this.selectedUnitUid
      ? this.boardManager.getUnitByUid(this.selectedUnitUid) ??
        this.boardManager.enemyUnits.find((u) => u.uid === this.selectedUnitUid)
      : undefined;

    if (selectedUnit && this.phase === 'COMBAT_PHASE') {
      selectedUnit =
        this.combatEngine.activeUnits.find((u) => u.uid === selectedUnit!.uid) ?? selectedUnit;
    }

    return {
      screenState: this.screenState,
      round: this.round,
      maxRounds: MAX_ROUNDS,
      phase: this.phase,
      phaseTimer: this.phaseTimer,
      phaseMaxTimer: this.phaseMaxTimer,
      combatSpeed: this.combatSpeed,
      commanderHp: this.commanderHp,
      commanderMaxHp: this.commanderMaxHp,
      gold: this.gold,
      interest: ShopManager.calculateInterest(this.gold, this.maxInterest),
      maxInterest: this.maxInterest,
      winStreak: this.winStreak,
      level: this.level,
      xp: this.xp,
      xpToNext: XP_TABLE[this.level] ?? 0,
      boardCount: boardUnits.length,
      boardCap: this.getBoardCap(),
      shop: this.shopManager.cards.map((c) => ({ ...c })),
      shopLocked: this.shopManager.locked,
      shopOdds: SHOP_ODDS[Math.min(8, Math.max(3, this.level))],
      synergies,
      blessings: [...this.blessings],
      blessingChoices: [...this.blessingChoices],
      ownedHeroCounts: this.boardManager.getOwnedHeroCounts(),
      enemyName: this.enemyOpponentName,
      isCreepRound: this.enemyIsCreep,
      lastEconomyReport: this.lastEconomyReport,
      selectedUnitSnapshot: selectedUnit
        ? {
            heroId: selectedUnit.def.id,
            name: selectedUnit.def.name,
            cost: selectedUnit.def.cost,
            star: selectedUnit.star,
            faction: selectedUnit.def.faction,
            role: selectedUnit.def.role,
            hp: Math.round(selectedUnit.hp),
            maxHp: Math.round(selectedUnit.maxHp),
            attackDamage: Math.round(selectedUnit.attackDamage),
            attackSpeed: Number(selectedUnit.attackSpeed.toFixed(2)),
            attackRange: selectedUnit.attackRange,
            mana: Math.round(selectedUnit.mana),
            manaMax: selectedUnit.manaMax,
            skillName: selectedUnit.def.skillName,
            skillDesc: selectedUnit.def.skillDesc,
            sellValue: selectedUnit.getSellValue(),
            team: selectedUnit.team,
          }
        : null,
      matchOutcome: this.matchOutcome,
      selectedCommanderId: this.selectedCommanderId,
      enemyCommanderId: this.enemyCommanderId,
      lobbyPlayers,
      currentOpponentId: this.currentOpponentId,
      inspectedRival,
      muted: this.soundFX.isMuted(),
      statusBanner: this.statusBanner,
    };
  }

  private emitHud(): void {
    this.onHudChange(this.getHUDState());
  }
}
