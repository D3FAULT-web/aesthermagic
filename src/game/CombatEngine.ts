import { BOARD_COLS, BOARD_ROWS } from './BoardManager';
import { FACTION_COLORS } from './HeroData';
import { FloatingText, Particle, Projectile, SlashEffect, Team, VfxRing } from './types';
import { Unit } from './Unit';

export interface CombatCallbacks {
  onSlash?: () => void;
  onShot?: () => void;
  onUltimate?: () => void;
  onKill?: (killer: Unit, victim: Unit) => void;
}

export class CombatEngine {
  public activeUnits: Unit[] = [];
  public projectiles: Projectile[] = [];
  public particles: Particle[] = [];
  public vfxRings: VfxRing[] = [];
  public slashes: SlashEffect[] = [];
  public floatingTexts: FloatingText[] = [];

  public maxCombatDuration: number = 45;
  public elapsed: number = 0;
  public finished: boolean = false;
  public winner: Team | 'draw' | null = null;
  public shakeTrauma: number = 0;

  private nextVfxId: number = 1;
  private callbacks: CombatCallbacks = {};
  private assassinsLeapt: boolean = false;

  constructor() {
    for (let i = 0; i < 240; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        color: '#ffffff',
        life: 0,
        maxLife: 1,
        gravity: 0,
      });
    }
  }

  public startCombat(playerBoard: Unit[], enemyBoard: Unit[], callbacks: CombatCallbacks = {}): void {
    this.callbacks = callbacks;
    this.activeUnits = [...playerBoard, ...enemyBoard];
    this.projectiles = [];
    this.vfxRings = [];
    this.slashes = [];
    this.floatingTexts = [];
    this.elapsed = 0;
    this.finished = false;
    this.winner = null;
    this.shakeTrauma = 0;
    this.assassinsLeapt = false;

    for (const p of this.particles) p.active = false;

    for (const u of this.activeUnits) {
      u.alive = true;
      u.deathTimer = 0;
      u.attackCooldown = 0.25 + Math.random() * 0.22;
      u.moveCooldown = 0.1;
      u.stunTimer = 0;
      u.hitFlashTimer = 0;
      u.castFlashTimer = 0;
      u.attackAnimTimer = 0;
      u.leapTimer = 0;
      u.visualX = u.col;
      u.visualY = u.row;
    }

    this.triggerAssassinLeaps();
  }

  private triggerAssassinLeaps(): void {
    if (this.assassinsLeapt) return;
    this.assassinsLeapt = true;

    for (const u of this.activeUnits) {
      if (!u.alive || u.def.role !== 'Assassin') continue;
      const targetRow = u.team === 'player' ? 0 : BOARD_ROWS - 1;
      const dest = this.findNearestFreeTile(u.col, targetRow, u.uid);
      if (dest) {
        u.col = dest.col;
        u.row = dest.row;
        u.leapTimer = 0.36;
        this.spawnRing(dest.col, dest.row, 0.9, '#f43f5e', 0.35);
      }
    }
  }

  public getLivingUnits(team: Team): Unit[] {
    return this.activeUnits.filter((u) => u.alive && u.team === team);
  }

  private isTileOccupied(col: number, row: number, ignoreUid?: string): boolean {
    if (col < 0 || col >= BOARD_COLS || row < 0 || row >= BOARD_ROWS) return true;
    return this.activeUnits.some(
      (u) => u.alive && u.uid !== ignoreUid && u.col === col && u.row === row
    );
  }

  private findNearestFreeTile(prefCol: number, prefRow: number, ignoreUid: string): { col: number; row: number } | null {
    if (!this.isTileOccupied(prefCol, prefRow, ignoreUid)) {
      return { col: prefCol, row: prefRow };
    }
    for (let rad = 1; rad < 8; rad++) {
      for (let dc = -rad; dc <= rad; dc++) {
        for (let dr = -rad; dr <= rad; dr++) {
          const c = prefCol + dc;
          const r = prefRow + dr;
          if (!this.isTileOccupied(c, r, ignoreUid)) {
            return { col: c, row: r };
          }
        }
      }
    }
    return null;
  }

  private findTarget(u: Unit): Unit | null {
    const enemies = this.activeUnits.filter((e) => e.alive && e.team !== u.team);
    if (enemies.length === 0) return null;

    let best = enemies[0];
    let bestDist = Infinity;
    for (const e of enemies) {
      const dist = Math.max(Math.abs(e.col - u.col), Math.abs(e.row - u.row));
      if (dist < bestDist || (dist === bestDist && e.hp < best.hp)) {
        bestDist = dist;
        best = e;
      }
    }
    return best;
  }

  public update(dt: number): void {
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.8);
    this.updateVfx(dt);

    if (this.finished) return;
    this.elapsed += dt;

    for (const u of this.activeUnits) {
      if (!u.alive) {
        u.deathTimer = Math.max(0, u.deathTimer - dt);
        continue;
      }

      // Smooth visual movement toward authoritative grid tile
      const lerpSpeed = u.leapTimer > 0 ? 13 : 9;
      const alpha = Math.min(1, dt * lerpSpeed);
      u.visualX += (u.col - u.visualX) * alpha;
      u.visualY += (u.row - u.visualY) * alpha;

      u.hitFlashTimer = Math.max(0, u.hitFlashTimer - dt);
      u.castFlashTimer = Math.max(0, u.castFlashTimer - dt);
      u.attackAnimTimer = Math.max(0, u.attackAnimTimer - dt);
      u.leapTimer = Math.max(0, u.leapTimer - dt);

      if (u.hpRegenPerSec > 0 && u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + u.hpRegenPerSec * dt);
      }

      if (u.stunTimer > 0) {
        u.stunTimer = Math.max(0, u.stunTimer - dt);
        continue;
      }

      u.attackCooldown = Math.max(0, u.attackCooldown - dt);
      u.moveCooldown = Math.max(0, u.moveCooldown - dt);

      const target = this.findTarget(u);
      if (!target) continue;

      u.facing = target.col >= u.col ? 1 : -1;
      const dist = Math.max(Math.abs(target.col - u.col), Math.abs(target.row - u.row));

      if (dist <= u.attackRange) {
        if (u.mana >= u.manaMax) {
          this.castUltimate(u, target);
          u.mana = 0;
          u.attackCooldown = 0.35;
        } else if (u.attackCooldown <= 0) {
          this.performBasicAttack(u, target);
          u.attackCooldown = 1 / Math.max(0.3, u.attackSpeed);
        }
      } else if (u.moveCooldown <= 0 && u.leapTimer <= 0) {
        this.stepToward(u, target);
        u.moveCooldown = 0.42;
      }
    }

    this.updateProjectiles(dt);

    const alivePlayers = this.getLivingUnits('player').length;
    const aliveEnemies = this.getLivingUnits('enemy').length;

    if (alivePlayers === 0 || aliveEnemies === 0 || this.elapsed >= this.maxCombatDuration) {
      this.finished = true;
      if (aliveEnemies === 0 && alivePlayers > 0) {
        this.winner = 'player';
      } else if (alivePlayers === 0 && aliveEnemies > 0) {
        this.winner = 'enemy';
      } else if (alivePlayers >= aliveEnemies) {
        const pHp = this.getLivingUnits('player').reduce((s, u) => s + u.hp, 0);
        const eHp = this.getLivingUnits('enemy').reduce((s, u) => s + u.hp, 0);
        this.winner = pHp >= eHp ? 'player' : 'enemy';
      } else {
        this.winner = 'enemy';
      }
    }
  }

  private stepToward(u: Unit, target: Unit): void {
    const dc = Math.sign(target.col - u.col);
    const dr = Math.sign(target.row - u.row);

    const candidates: [number, number][] = [
      [u.col + dc, u.row + dr],
      [u.col + dc, u.row],
      [u.col, u.row + dr],
      [u.col + dc, u.row - dr],
      [u.col - dc, u.row + dr],
    ];

    for (const [nc, nr] of candidates) {
      if (nc === u.col && nr === u.row) continue;
      if (!this.isTileOccupied(nc, nr, u.uid)) {
        u.col = nc;
        u.row = nr;
        return;
      }
    }
  }

  private performBasicAttack(attacker: Unit, target: Unit): void {
    attacker.attackAnimTimer = 0.22;
    const isCrit = Math.random() < attacker.critChance;
    const dmg = Math.round(attacker.attackDamage * (isCrit ? attacker.critMult : 1));
    attacker.mana = Math.min(attacker.manaMax, attacker.mana + 14);

    if (attacker.attackRange <= 1) {
      this.callbacks.onSlash?.();
      this.spawnSlash(
        (attacker.col + target.col) * 0.5,
        (attacker.row + target.row) * 0.5,
        Math.atan2(target.row - attacker.row, target.col - attacker.col),
        FACTION_COLORS[attacker.def.faction],
        0.95
      );
      this.applyDamage(attacker, target, dmg, isCrit, 'physical');
    } else {
      this.callbacks.onShot?.();
      this.projectiles.push({
        id: this.nextVfxId++,
        x: attacker.col,
        y: attacker.row,
        startX: attacker.col,
        startY: attacker.row,
        targetId: target.uid,
        targetX: target.col,
        targetY: target.row,
        progress: 0,
        speed: 4.5,
        color: FACTION_COLORS[attacker.def.faction],
        radius: 4.2,
        damage: dmg,
        damageType: 'physical',
        sourceId: attacker.uid,
        sourceTeam: attacker.team,
        isSkill: false,
        crit: isCrit,
      });
    }
  }

  private castUltimate(caster: Unit, primaryTarget: Unit): void {
    this.callbacks.onUltimate?.();
    caster.castFlashTimer = 0.35;
    caster.attackAnimTimer = 0.28;
    const skillMult = 1 + caster.skillPowerBonus;
    const power = caster.def.skillPower * skillMult;
    const color = FACTION_COLORS[caster.def.faction];

    this.addFloatingText(caster.col, caster.row, caster.def.skillName, '#fde047', 1.15);
    this.spawnRing(caster.col, caster.row, 1.35, color, 0.42);
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.25);

    const enemies = this.activeUnits.filter((e) => e.alive && e.team !== caster.team);
    const allies = this.activeUnits.filter((a) => a.alive && a.team === caster.team);

    switch (caster.def.skillBehavior) {
      case 'SHIELD_PULSE': {
        caster.shield += Math.round(power);
        for (const e of enemies) {
          if (Math.hypot(e.col - caster.col, e.row - caster.row) <= 1.8) {
            this.applyDamage(caster, e, Math.round(caster.attackDamage * 1.4), false, 'magic');
          }
        }
        break;
      }
      case 'CELESTIAL_AEGIS': {
        for (const a of allies) {
          if (Math.hypot(a.col - caster.col, a.row - caster.row) <= 2.4) {
            a.shield += Math.round(power);
          }
        }
        this.spawnRing(caster.col, caster.row, 2.2, '#a78bfa', 0.45);
        for (const e of enemies) {
          if (Math.hypot(e.col - caster.col, e.row - caster.row) <= 2.1) {
            this.applyDamage(caster, e, Math.round(power * 0.75), false, 'magic');
          }
        }
        break;
      }
      case 'HEAL_LINK':
      case 'SANCTUARY_WAVE':
      case 'WORLDTREE_RENEWAL': {
        const targets =
          caster.def.skillBehavior === 'HEAL_LINK'
            ? allies.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, 2)
            : allies;
        for (const a of targets) {
          a.hp = Math.min(a.maxHp, a.hp + Math.round(power));
          this.addFloatingText(a.col, a.row, `+${Math.round(power)}`, '#34d399', 1.0);
        }
        for (const e of enemies) {
          if (Math.hypot(e.col - caster.col, e.row - caster.row) <= 2.1) {
            this.applyDamage(caster, e, Math.round(power * 0.6), false, 'magic');
            if (caster.def.skillBehavior === 'WORLDTREE_RENEWAL') {
              e.stunTimer = Math.max(e.stunTimer, 1.5);
            }
          }
        }
        break;
      }
      case 'MAGMA_STUN':
      case 'SHOCKWAVE_SLAM':
      case 'DOOMSDAY_DIVE': {
        const center = caster.def.skillBehavior === 'SHOCKWAVE_SLAM' ? caster : primaryTarget;
        this.spawnRing(center.col, center.row, 2.1, color, 0.48);
        for (const e of enemies) {
          if (Math.hypot(e.col - center.col, e.row - center.row) <= 2.0) {
            this.applyDamage(caster, e, Math.round(power), true, 'magic');
            e.stunTimer = Math.max(e.stunTimer, 1.4);
          }
        }
        break;
      }
      case 'CRIT_BLINK':
      case 'VOID_AMBUSH':
      case 'PLASMA_EXECUTE': {
        const dmg = Math.round(
          caster.def.skillBehavior === 'CRIT_BLINK'
            ? caster.attackDamage * power
            : power
        );
        caster.shield += 110;
        this.spawnSlash(primaryTarget.col, primaryTarget.row, 0.5, color, 1.4);
        this.applyDamage(caster, primaryTarget, dmg, true, 'true');
        break;
      }
      case 'ARC_BOLT':
      case 'MULTI_ARROW':
      case 'SUPERNOVA_VOLLEY': {
        const count = caster.def.skillBehavior === 'ARC_BOLT' ? 2 : 3;
        const targets = enemies
          .sort(
            (a, b) =>
              Math.hypot(a.col - caster.col, a.row - caster.row) -
              Math.hypot(b.col - caster.col, b.row - caster.row)
          )
          .slice(0, count);
        for (const t of targets) {
          this.projectiles.push({
            id: this.nextVfxId++,
            x: caster.col,
            y: caster.row,
            startX: caster.col,
            startY: caster.row,
            targetId: t.uid,
            targetX: t.col,
            targetY: t.row,
            progress: 0,
            speed: 5.2,
            color,
            radius: 6.2,
            damage: Math.round(power),
            damageType: 'magic',
            sourceId: caster.uid,
            sourceTeam: caster.team,
            isSkill: true,
          });
        }
        break;
      }
      default: {
        // ASTRAL_METEOR, INFERNO_BREATH, RAZOR_WHIRL, RAILGUN_PIERCE, HELLFIRE_SPLASH, ORBITAL_CANNON, CREEP_STRIKE
        const isSelfAoE =
          caster.def.skillBehavior === 'RAZOR_WHIRL' ||
          caster.def.skillBehavior === 'INFERNO_BREATH';
        const center = isSelfAoE ? caster : primaryTarget;
        const rad = caster.def.skillBehavior === 'CREEP_STRIKE' ? 1.1 : 2.1;
        this.spawnRing(center.col, center.row, rad, color, 0.45);
        this.spawnParticles(center.col, center.row, 16, color, 3.2, 4.0);
        for (const e of enemies) {
          if (Math.hypot(e.col - center.col, e.row - center.row) <= rad) {
            this.applyDamage(caster, e, Math.round(power), false, 'magic');
          }
        }
        break;
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const remaining: Projectile[] = [];
    for (const p of this.projectiles) {
      const target = this.activeUnits.find((u) => u.uid === p.targetId && u.alive);
      if (target) {
        p.targetX = target.visualX;
        p.targetY = target.visualY;
      }
      const dist = Math.max(0.5, Math.hypot(p.targetX - p.startX, p.targetY - p.startY));
      p.progress += (p.speed * dt) / dist;
      p.x = p.startX + (p.targetX - p.startX) * Math.min(1, p.progress);
      p.y = p.startY + (p.targetY - p.startY) * Math.min(1, p.progress);

      if (p.progress >= 1) {
        const attacker = this.activeUnits.find((u) => u.uid === p.sourceId);
        if (target && attacker) {
          this.applyDamage(attacker, target, p.damage, Boolean(p.crit), p.damageType);
          if (p.stunDuration && target.alive) {
            target.stunTimer = Math.max(target.stunTimer, p.stunDuration);
          }
        }
      } else {
        remaining.push(p);
      }
    }
    this.projectiles = remaining;
  }

  private applyDamage(
    attacker: Unit,
    target: Unit,
    rawDmg: number,
    isCrit: boolean,
    damageType: 'physical' | 'magic' | 'true'
  ): void {
    if (!target.alive) return;
    const reduced =
      damageType === 'true'
        ? rawDmg
        : Math.max(4, Math.round(rawDmg * (1 - Math.min(0.65, target.damageReduction))));

    let dmgLeft = reduced;
    if (target.shield > 0) {
      const absorbed = Math.min(target.shield, dmgLeft);
      target.shield -= absorbed;
      dmgLeft -= absorbed;
    }

    target.hp = Math.max(0, target.hp - dmgLeft);
    target.hitFlashTimer = 0.14;
    target.mana = Math.min(target.manaMax, target.mana + 8);
    attacker.damageDealt += reduced;

    if (attacker.lifesteal > 0 && attacker.alive) {
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.round(reduced * attacker.lifesteal));
    }

    this.spawnParticles(target.col, target.row, isCrit ? 9 : 5, isCrit ? '#fbbf24' : '#f8fafc', 2.4, 3.2);
    this.addFloatingText(
      target.col,
      target.row,
      isCrit ? `${reduced}!` : `${reduced}`,
      isCrit ? '#fbbf24' : damageType === 'magic' ? '#93c5fd' : '#f8fafc',
      isCrit ? 1.15 : 0.92
    );

    if (target.hp <= 0) {
      target.alive = false;
      target.deathTimer = 0.35;
      attacker.kills += 1;
      this.spawnParticles(target.col, target.row, 16, FACTION_COLORS[target.def.faction], 3.0, 4.0);
      this.callbacks.onKill?.(attacker, target);
    }
  }

  public spawnParticles(
    x: number,
    y: number,
    count: number,
    color: string,
    speed: number,
    size: number
  ): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd;
      p.size = size;
      p.color = color;
      p.maxLife = 0.35 + Math.random() * 0.25;
      p.life = p.maxLife;
      p.gravity = 0.5;
      spawned++;
      if (spawned >= count) break;
    }
  }

  public spawnRing(x: number, y: number, maxRadius: number, color: string, maxLife: number): void {
    this.vfxRings.push({
      id: this.nextVfxId++,
      x,
      y,
      radius: 0.2,
      maxRadius,
      color,
      life: maxLife,
      maxLife,
      fillAlpha: 0.25,
    });
  }

  public spawnSlash(x: number, y: number, angle: number, color: string, length: number): void {
    this.slashes.push({
      id: this.nextVfxId++,
      x,
      y,
      angle,
      color,
      life: 0.2,
      maxLife: 0.2,
      length,
    });
  }

  public addFloatingText(x: number, y: number, text: string, color: string, scale = 1.0): void {
    this.floatingTexts.push({
      id: this.nextVfxId++,
      x: x + (Math.random() - 0.5) * 0.25,
      y,
      vy: -0.9,
      text,
      color,
      scale,
      life: 0.85,
      maxLife: 0.85,
    });
  }

  private updateVfx(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    this.vfxRings = this.vfxRings.filter((r) => {
      r.life -= dt;
      const t = 1 - Math.max(0, r.life / r.maxLife);
      r.radius = r.maxRadius * (0.2 + 0.8 * t);
      return r.life > 0;
    });

    this.slashes = this.slashes.filter((s) => {
      s.life -= dt;
      return s.life > 0;
    });

    this.floatingTexts = this.floatingTexts.filter((f) => {
      f.life -= dt;
      f.y += f.vy * dt * 0.3;
      return f.life > 0;
    });
  }
}
