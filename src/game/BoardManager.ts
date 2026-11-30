import { SavedFormationEntry, StarLevel } from './types';
import { Unit } from './Unit';

export const BOARD_COLS = 8;
export const BOARD_ROWS = 6;
export const PLAYER_ROW_MIN = 3;
export const PLAYER_ROW_MAX = 5;
export const BENCH_SIZE = 8;

export interface StarUpEvent {
  heroId: string;
  upgradedUnit: Unit;
  newStar: 2 | 3;
}

export class BoardManager {
  public playerUnits: Unit[] = [];
  public enemyUnits: Unit[] = [];
  public savedFormation: SavedFormationEntry[] = [];

  public reset(): void {
    this.playerUnits = [];
    this.enemyUnits = [];
    this.savedFormation = [];
  }

  public getBoardUnits(): Unit[] {
    return this.playerUnits.filter((u) => u.benchIdx < 0 && u.col >= 0 && u.row >= 0);
  }

  public getBenchUnits(): Unit[] {
    return this.playerUnits.filter((u) => u.benchIdx >= 0);
  }

  public getUnitByUid(uid: string): Unit | undefined {
    return this.playerUnits.find((u) => u.uid === uid);
  }

  public getUnitAtBoard(col: number, row: number): Unit | undefined {
    return this.playerUnits.find((u) => u.benchIdx < 0 && u.col === col && u.row === row);
  }

  public getUnitAtBench(benchIdx: number): Unit | undefined {
    return this.playerUnits.find((u) => u.benchIdx === benchIdx);
  }

  public findEmptyBenchSlot(): number {
    for (let i = 0; i < BENCH_SIZE; i++) {
      if (!this.getUnitAtBench(i)) return i;
    }
    return -1;
  }

  public findEmptyBoardTile(): { col: number; row: number } | null {
    for (let row = PLAYER_ROW_MAX; row >= PLAYER_ROW_MIN; row--) {
      for (let col = 0; col < BOARD_COLS; col++) {
        if (!this.getUnitAtBoard(col, row)) {
          return { col, row };
        }
      }
    }
    return null;
  }

  public addHeroFromShop(
    heroId: string,
    boardCap: number
  ): { success: boolean; reason?: string; unit?: Unit; starUps: StarUpEvent[] } {
    const emptyBench = this.findEmptyBenchSlot();
    const canCombineWithoutSpace =
      this.playerUnits.filter((u) => u.def.id === heroId && u.star === 1).length >= 2;

    if (emptyBench === -1 && !canCombineWithoutSpace) {
      return { success: false, reason: 'Bench is full!', starUps: [] };
    }

    const unit = new Unit(heroId, 1, 'player');
    if (emptyBench !== -1) {
      unit.benchIdx = emptyBench;
      unit.col = -1;
      unit.row = -1;
    } else {
      // Temporary holding slot while immediate 3-of-a-kind star-up resolves
      unit.benchIdx = BENCH_SIZE;
    }

    this.playerUnits.push(unit);
    const starUps = this.checkAndPerformStarUp(heroId);

    // Ensure at least one hero deploys if board is empty and capacity permits
    if (this.getBoardUnits().length === 0 && boardCap >= 1) {
      this.autoFillFromBenchIfBoardEmpty(boardCap);
    }

    return { success: true, unit, starUps };
  }

  public checkAndPerformStarUp(heroId: string): StarUpEvent[] {
    const events: StarUpEvent[] = [];

    for (const starCheck of [1, 2] as const) {
      while (true) {
        const matches = this.playerUnits.filter(
          (u) => u.def.id === heroId && u.star === starCheck
        );
        if (matches.length < 3) break;

        // Keep unit already placed on board (highest priority) or lowest bench index
        matches.sort((a, b) => {
          const aOnBoard = a.benchIdx < 0 ? 0 : 1;
          const bOnBoard = b.benchIdx < 0 ? 0 : 1;
          if (aOnBoard !== bOnBoard) return aOnBoard - bOnBoard;
          return a.benchIdx - b.benchIdx;
        });

        const survivor = matches[0];
        const sacrificed1 = matches[1];
        const sacrificed2 = matches[2];

        this.playerUnits = this.playerUnits.filter(
          (u) => u.uid !== sacrificed1.uid && u.uid !== sacrificed2.uid
        );

        const nextStar: StarLevel = starCheck === 1 ? 2 : 3;
        survivor.upgradeStar(nextStar);
        if (survivor.benchIdx >= BENCH_SIZE) {
          const freeBench = this.findEmptyBenchSlot();
          survivor.benchIdx = freeBench >= 0 ? freeBench : 0;
        }

        events.push({
          heroId,
          upgradedUnit: survivor,
          newStar: nextStar,
        });
      }
    }

    return events;
  }

  public moveUnitToBoard(uid: string, col: number, row: number, boardCap: number): boolean {
    if (col < 0 || col >= BOARD_COLS || row < PLAYER_ROW_MIN || row > PLAYER_ROW_MAX) {
      return false;
    }

    const unit = this.getUnitByUid(uid);
    if (!unit) return false;

    const targetUnit = this.getUnitAtBoard(col, row);
    if (targetUnit && targetUnit.uid === unit.uid) return true;

    const isFromBench = unit.benchIdx >= 0;

    if (!targetUnit) {
      // Moving onto an empty tile from bench increments board count
      if (isFromBench && this.getBoardUnits().length >= boardCap) {
        return false;
      }
      unit.benchIdx = -1;
      unit.col = col;
      unit.row = row;
      unit.visualX = col;
      unit.visualY = row;
      return true;
    }

    // Swapping with existing unit on target tile keeps board count identical
    if (isFromBench) {
      const oldBench = unit.benchIdx;
      unit.benchIdx = -1;
      unit.col = col;
      unit.row = row;
      unit.visualX = col;
      unit.visualY = row;

      targetUnit.benchIdx = oldBench;
      targetUnit.col = -1;
      targetUnit.row = -1;
    } else {
      const oldCol = unit.col;
      const oldRow = unit.row;
      unit.col = col;
      unit.row = row;
      unit.visualX = col;
      unit.visualY = row;

      targetUnit.col = oldCol;
      targetUnit.row = oldRow;
      targetUnit.visualX = oldCol;
      targetUnit.visualY = oldRow;
    }
    return true;
  }

  public moveUnitToBench(uid: string, benchIdx: number): void {
    if (benchIdx < 0 || benchIdx >= BENCH_SIZE) return;
    const unit = this.getUnitByUid(uid);
    if (!unit) return;

    const existing = this.getUnitAtBench(benchIdx);
    if (existing && existing.uid === unit.uid) return;

    if (!existing) {
      unit.col = -1;
      unit.row = -1;
      unit.benchIdx = benchIdx;
      return;
    }

    if (unit.benchIdx >= 0) {
      const oldIdx = unit.benchIdx;
      unit.benchIdx = benchIdx;
      existing.benchIdx = oldIdx;
    } else {
      const oldCol = unit.col;
      const oldRow = unit.row;
      unit.col = -1;
      unit.row = -1;
      unit.benchIdx = benchIdx;

      existing.benchIdx = -1;
      existing.col = oldCol;
      existing.row = oldRow;
      existing.visualX = oldCol;
      existing.visualY = oldRow;
    }
  }

  public sellUnit(uid: string): number {
    const unit = this.getUnitByUid(uid);
    if (!unit) return 0;
    const val = unit.getSellValue();
    this.playerUnits = this.playerUnits.filter((u) => u.uid !== uid);
    return val;
  }

  public autoFillFromBenchIfBoardEmpty(boardCap: number): void {
    if (this.getBoardUnits().length >= boardCap) return;
    const bench = this.getBenchUnits().sort((a, b) => b.star - a.star || b.def.cost - a.def.cost);
    while (this.getBoardUnits().length < boardCap && bench.length > 0) {
      const unit = bench.shift()!;
      const tile = this.findEmptyBoardTile();
      if (!tile) break;
      unit.benchIdx = -1;
      unit.col = tile.col;
      unit.row = tile.row;
      unit.visualX = tile.col;
      unit.visualY = tile.row;
    }
  }

  public savePlayerFormation(): void {
    this.savedFormation = this.getBoardUnits().map((u) => ({
      unitId: u.uid,
      col: u.col,
      row: u.row,
    }));
  }

  public restorePlayerFormation(): void {
    const map = new Map(this.savedFormation.map((f) => [f.unitId, f]));
    for (const u of this.playerUnits) {
      const saved = map.get(u.uid);
      if (saved) {
        u.benchIdx = -1;
        u.col = saved.col;
        u.row = saved.row;
      }
      u.restoreForPrep();
    }
  }

  public getOwnedHeroCounts(): Record<string, { star1: number; star2: number; star3: number }> {
    const counts: Record<string, { star1: number; star2: number; star3: number }> = {};
    for (const u of this.playerUnits) {
      const id = u.def.id;
      if (!counts[id]) {
        counts[id] = { star1: 0, star2: 0, star3: 0 };
      }
      if (u.star === 1) counts[id].star1++;
      else if (u.star === 2) counts[id].star2++;
      else counts[id].star3++;
    }
    return counts;
  }
}
