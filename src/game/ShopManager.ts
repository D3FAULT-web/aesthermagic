import { BoardManager, StarUpEvent } from './BoardManager';
import { HeroData, SHOP_ODDS, XP_TABLE } from './HeroData';
import { CostTier, RoundEconomyReport, ShopCard } from './types';

export const REFRESH_COST = 2;
export const BUY_XP_COST = 4;
export const BUY_XP_AMOUNT = 4;
export const MAX_COMMANDER_LEVEL = 8;

export class ShopManager {
  public cards: ShopCard[] = [];
  public locked: boolean = false;

  public rollShop(level: number): void {
    const odds = SHOP_ODDS[Math.min(8, Math.max(3, level))];
    this.cards = [];

    for (let slot = 0; slot < 5; slot++) {
      const roll = Math.random() * 100;
      let tier: CostTier = 1;
      if (roll < odds[0]) tier = 1;
      else if (roll < odds[0] + odds[1]) tier = 2;
      else if (roll < odds[0] + odds[1] + odds[2]) tier = 3;
      else tier = 4;

      const pool = HeroData.getHeroesByCost(tier);
      const picked = pool[Math.floor(Math.random() * pool.length)] ?? HeroData.getAllHeroes()[0];

      this.cards.push({
        slotIndex: slot,
        heroId: picked.id,
        cost: picked.cost,
        sold: false,
      });
    }
  }

  public buyCard(
    slotIndex: number,
    gold: number,
    boardManager: BoardManager,
    boardCap: number
  ): { success: boolean; newGold: number; reason?: string; starUps: StarUpEvent[] } {
    const card = this.cards[slotIndex];
    if (!card || card.sold) {
      return { success: false, newGold: gold, reason: 'Already purchased', starUps: [] };
    }
    if (gold < card.cost) {
      return { success: false, newGold: gold, reason: 'Not enough Gold', starUps: [] };
    }

    const addRes = boardManager.addHeroFromShop(card.heroId, boardCap);
    if (!addRes.success) {
      return { success: false, newGold: gold, reason: addRes.reason, starUps: [] };
    }

    card.sold = true;
    return {
      success: true,
      newGold: gold - card.cost,
      starUps: addRes.starUps,
    };
  }

  public static applyXpGain(
    level: number,
    xp: number,
    amount: number
  ): { level: number; xp: number; leveledUp: boolean } {
    let curLevel = level;
    let curXp = xp + amount;
    let leveledUp = false;

    while (curLevel < MAX_COMMANDER_LEVEL) {
      const needed = XP_TABLE[curLevel] ?? 999;
      if (curXp >= needed) {
        curXp -= needed;
        curLevel += 1;
        leveledUp = true;
      } else {
        break;
      }
    }

    if (curLevel >= MAX_COMMANDER_LEVEL) {
      curXp = 0;
    }

    return { level: curLevel, xp: curXp, leveledUp };
  }

  public static calculateInterest(gold: number, maxInterest: number = 5): number {
    return Math.min(maxInterest, Math.floor(Math.max(0, gold) / 10));
  }

  public static calculateRoundEconomy(params: {
    round: number;
    won: boolean;
    winStreak: number;
    gold: number;
    maxInterest: number;
    creepGold: number;
    commanderDamage: number;
    opponentName: string;
  }): RoundEconomyReport {
    const baseGold = 5;
    const interestGold = ShopManager.calculateInterest(params.gold, params.maxInterest);
    const streakGold = params.won ? Math.min(3, params.winStreak) : 0;
    const totalGold = baseGold + interestGold + streakGold + params.creepGold;

    return {
      round: params.round,
      won: params.won,
      baseGold,
      interestGold,
      streakGold,
      creepGold: params.creepGold,
      totalGold,
      commanderDamage: params.commanderDamage,
      opponentName: params.opponentName,
    };
  }
}
