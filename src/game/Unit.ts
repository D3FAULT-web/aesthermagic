import { HeroData } from './HeroData';
import { HeroDefinition, StarLevel, Team } from './types';

export const STAR_HP_MULT: Record<StarLevel, number> = {
  1: 1.0,
  2: 1.8,
  3: 3.0,
};

export const STAR_ATK_MULT: Record<StarLevel, number> = {
  1: 1.0,
  2: 1.8,
  3: 3.0,
};

let nextUnitUid = 1;

export class Unit {
  public readonly uid: string;
  public readonly def: HeroDefinition;
  public star: StarLevel;
  public team: Team;

  // Grid placement (-1 if on bench)
  public col: number = -1;
  public row: number = -1;
  public benchIdx: number = -1;

  // Continuous interpolation coordinates in grid space
  public visualX: number = 0;
  public visualY: number = 0;
  public facing: number = 1; // +1 right/up, -1 left/down

  // Live combat stats
  public maxHp: number = 500;
  public hp: number = 500;
  public shield: number = 0;
  public attackDamage: number = 50;
  public attackSpeed: number = 0.8;
  public attackRange: number = 1;
  public mana: number = 0;
  public manaMax: number = 100;
  public critChance: number = 0.1;
  public critMult: number = 1.6;
  public skillPowerBonus: number = 0;
  public lifesteal: number = 0;
  public hpRegenPerSec: number = 0;
  public damageReduction: number = 0;

  // Combat transient state
  public attackCooldown: number = 0;
  public moveCooldown: number = 0;
  public stunTimer: number = 0;
  public hitFlashTimer: number = 0;
  public castFlashTimer: number = 0;
  public attackAnimTimer: number = 0;
  public leapTimer: number = 0;
  public deathTimer: number = 0;
  public alive: boolean = true;

  public damageDealt: number = 0;
  public kills: number = 0;

  constructor(heroId: string, star: StarLevel = 1, team: Team = 'player') {
    this.uid = `u_${nextUnitUid++}`;
    this.def = HeroData.get(heroId);
    this.star = star;
    this.team = team;
    this.facing = team === 'player' ? 1 : -1;
    this.recomputeStats();
  }

  public recomputeStats(): void {
    const hpMult = STAR_HP_MULT[this.star];
    const atkMult = STAR_ATK_MULT[this.star];
    this.maxHp = Math.round(this.def.maxHp * hpMult);
    this.hp = this.maxHp;
    this.shield = 0;
    this.attackDamage = Math.round(this.def.attackDamage * atkMult);
    this.attackSpeed = this.def.attackSpeed * (this.star === 3 ? 1.12 : this.star === 2 ? 1.05 : 1.0);
    this.attackRange = this.def.attackRange;
    this.mana = 0;
    this.manaMax = this.def.manaMax;
    this.critChance = 0.1;
    this.critMult = 1.65;
    this.skillPowerBonus = 0;
    this.lifesteal = 0;
    this.hpRegenPerSec = 0;
    this.damageReduction = 0;
  }

  public getScaleFactor(): number {
    if (this.star === 3) return 1.3;
    if (this.star === 2) return 1.15;
    return 1.0;
  }

  public getSellValue(): number {
    if (this.star === 1) return this.def.cost;
    if (this.star === 2) return Math.max(2, this.def.cost * 3 - 1);
    return Math.max(4, this.def.cost * 9 - 2);
  }

  public restoreForPrep(): void {
    this.alive = true;
    this.recomputeStats();
    this.attackCooldown = 0;
    this.moveCooldown = 0;
    this.stunTimer = 0;
    this.hitFlashTimer = 0;
    this.castFlashTimer = 0;
    this.attackAnimTimer = 0;
    this.leapTimer = 0;
    this.deathTimer = 0;
    this.damageDealt = 0;
    this.kills = 0;
    if (this.benchIdx < 0 && this.col >= 0 && this.row >= 0) {
      this.visualX = this.col;
      this.visualY = this.row;
    }
  }

  public upgradeStar(newStar: StarLevel): void {
    this.star = newStar;
    this.recomputeStats();
  }
}
