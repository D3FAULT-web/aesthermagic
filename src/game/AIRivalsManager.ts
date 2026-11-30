import { getCommanderDef } from './CommanderData';
import { HeroData } from './HeroData';
import { SynergyManager } from './SynergyManager';
import { CommanderId, LobbyPlayerSnapshot, StarLevel } from './types';
import { Unit } from './Unit';

export interface WaveUnitSpec {
  heroId: string;
  col: number;
  row: number;
  star: StarLevel;
}

export interface RivalState {
  id: string;
  name: string;
  commanderId: CommanderId;
  hp: number;
  maxHp: number;
  level: number;
  winStreak: number;
  alive: boolean;
  placement: number | null;
  roster: WaveUnitSpec[];
  synergyLabel: string;
  powerRating: number;
}

const RIVAL_TEMPLATES: {
  id: string;
  name: string;
  commanderId: CommanderId;
  preferredHeroes: string[];
  synergy: string;
}[] = [
  {
    id: 'ai_kaelen',
    name: 'Kaelen',
    commanderId: 'ignis',
    preferredHeroes: ['pyre_imp', 'ignis', 'searing_drake', 'cinderbow', 'malakor', 'aegis_01', 'nyx', 'titan_x'],
    synergy: 'Infernal · Assassin',
  },
  {
    id: 'ai_lyra',
    name: 'Lyra',
    commanderId: 'sylvara',
    preferredHeroes: ['bramble', 'sylph', 'rowan', 'elder_treant', 'kaelen', 'aegis_01', 'lumina', 'searing_drake'],
    synergy: 'Sylvan · Guardian',
  },
  {
    id: 'ai_vorn',
    name: 'Vorn',
    commanderId: 'aurelius',
    preferredHeroes: ['aegis_01', 'titan_x', 'volt_7', 'viper_k9', 'hyperion', 'bramble', 'searing_drake', 'aether_sovereign'],
    synergy: 'Cyborg · Guardian',
  },
  {
    id: 'ai_sera',
    name: 'Sera',
    commanderId: 'tharz',
    preferredHeroes: ['lumina', 'nebula', 'seraphina', 'aether_sovereign', 'nyx', 'rowan', 'ignis', 'sylph'],
    synergy: 'Astral · Mage',
  },
  {
    id: 'ai_drak',
    name: 'Drak',
    commanderId: 'ignis',
    preferredHeroes: ['ignis', 'searing_drake', 'cinderbow', 'malakor', 'pyre_imp', 'volt_7', 'titan_x', 'hyperion'],
    synergy: 'Infernal · Marksman',
  },
  {
    id: 'ai_nori',
    name: 'Nori',
    commanderId: 'sylvara',
    preferredHeroes: ['sylph', 'kaelen', 'rowan', 'elder_treant', 'bramble', 'seraphina', 'cinderbow', 'viper_k9'],
    synergy: 'Sylvan · Marksman',
  },
  {
    id: 'ai_orin',
    name: 'Orin',
    commanderId: 'tharz',
    preferredHeroes: ['nyx', 'viper_k9', 'nebula', 'aether_sovereign', 'lumina', 'volt_7', 'malakor', 'seraphina'],
    synergy: 'Astral · Assassin',
  },
];

export class AIRivalsManager {
  public rivals: RivalState[] = [];
  private lastOpponentId: string | null = null;
  private nextPlacementRank: number = 8;

  public reset(playerCommanderId: CommanderId = 'aurelius'): void {
    this.nextPlacementRank = 8;
    this.lastOpponentId = null;

    this.rivals = RIVAL_TEMPLATES.map((tpl, idx) => {
      const def = getCommanderDef(tpl.commanderId);
      const maxHp = 100 + def.startingHpBonus;
      const rival: RivalState = {
        id: tpl.id,
        name: tpl.name,
        commanderId: tpl.commanderId === playerCommanderId && idx === 0 ? 'ignis' : tpl.commanderId,
        hp: maxHp,
        maxHp,
        level: 3,
        winStreak: 0,
        alive: true,
        placement: null,
        roster: [],
        synergyLabel: tpl.synergy,
        powerRating: 10,
      };
      this.buildRosterForRound(rival, 1, tpl.preferredHeroes);
      return rival;
    });
  }

  private buildRosterForRound(rival: RivalState, round: number, preferred: string[]): void {
    const cap = Math.min(8, 2 + Math.floor((round + 1) / 2) + (round >= 5 ? 1 : 0));
    rival.level = Math.min(8, Math.max(3, cap));

    const roster: WaveUnitSpec[] = [];
    const frontCols = [2, 4, 3, 5, 1, 6, 0, 7];
    const backCols = [1, 6, 2, 5, 0, 7, 3, 4];

    for (let i = 0; i < cap; i++) {
      const heroId = preferred[i % preferred.length];
      const def = HeroData.get(heroId);
      const isMelee = def.attackRange <= 1;
      const row = isMelee ? 2 - Math.floor(i / 4) : 0 + Math.floor(i / 5);
      const colPool = isMelee ? frontCols : backCols;
      const col = colPool[i % colPool.length];

      let finalCol = col;
      let finalRow = Math.max(0, Math.min(2, row));
      while (roster.some((r) => r.col === finalCol && r.row === finalRow)) {
        finalCol = (finalCol + 1) % 8;
        if (finalCol === col) finalRow = (finalRow + 1) % 3;
      }

      let star: StarLevel = 1;
      if (round >= 4 && i === 0) star = 2;
      if (round >= 6 && i <= 1) star = 2;
      if (round >= 8 && i <= 2) star = 2;
      if (round >= 9 && i === 0) star = 3;

      roster.push({ heroId, star, col: finalCol, row: finalRow });
    }

    rival.roster = roster;

    const units = roster.map((s) => new Unit(s.heroId, s.star, 'enemy'));
    const syns = SynergyManager.computeSynergies(units).filter((s) => s.activeTier > 0);
    if (syns.length > 0) {
      rival.synergyLabel = syns
        .slice(0, 2)
        .map((s) => `${s.count} ${s.key}`)
        .join(' · ');
    }
    rival.powerRating = units.reduce(
      (sum, u) => sum + u.maxHp * 0.04 + u.attackDamage * u.attackSpeed * 1.8 + u.star * 25,
      0
    );
  }

  public getLivingRivals(): RivalState[] {
    return this.rivals.filter((r) => r.alive);
  }

  public pickOpponentForRound(round: number): {
    isCreep: boolean;
    opponentId: string | null;
    opponentName: string;
    enemyCommanderId: CommanderId | null;
    units: WaveUnitSpec[];
  } {
    for (let i = 0; i < this.rivals.length; i++) {
      const r = this.rivals[i];
      if (!r.alive) continue;
      this.buildRosterForRound(r, round, RIVAL_TEMPLATES[i].preferredHeroes);
    }

    if (round <= 2) {
      const creepWave = HeroData.getWaveForRound(round);
      return {
        isCreep: true,
        opponentId: null,
        opponentName: creepWave.name,
        enemyCommanderId: null,
        units: creepWave.units,
      };
    }

    const living = this.getLivingRivals();
    if (living.length === 0) {
      const fallback = HeroData.getWaveForRound(round);
      return {
        isCreep: false,
        opponentId: null,
        opponentName: fallback.name,
        enemyCommanderId: null,
        units: fallback.units,
      };
    }

    const candidates = living.length > 1 ? living.filter((r) => r.id !== this.lastOpponentId) : living;
    const picked = candidates[(round + Math.floor(Math.random() * candidates.length)) % candidates.length];
    this.lastOpponentId = picked.id;

    return {
      isCreep: false,
      opponentId: picked.id,
      opponentName: `${getCommanderDef(picked.commanderId).name} (${picked.name})`,
      enemyCommanderId: picked.commanderId,
      units: picked.roster,
    };
  }

  public resolveRoundBattles(params: {
    round: number;
    playerOpponentId: string | null;
    playerWon: boolean;
    playerDamageDealtToOpponent: number;
  }): { eliminatedNames: string[] } {
    const eliminatedNames: string[] = [];

    if (params.playerOpponentId) {
      const opp = this.rivals.find((r) => r.id === params.playerOpponentId && r.alive);
      if (opp) {
        if (params.playerWon) {
          opp.winStreak = 0;
          const dmg = Math.max(4, params.playerDamageDealtToOpponent);
          opp.hp = Math.max(0, opp.hp - dmg);
          if (opp.hp === 0) {
            opp.alive = false;
            opp.placement = this.nextPlacementRank--;
            eliminatedNames.push(opp.name);
          }
        } else {
          opp.winStreak += 1;
        }
      }
    }

    const others = this.rivals.filter((r) => r.alive && r.id !== params.playerOpponentId);
    for (let i = 0; i + 1 < others.length; i += 2) {
      const a = others[i];
      const b = others[i + 1];
      const aScore = a.powerRating * (0.85 + Math.random() * 0.35);
      const bScore = b.powerRating * (0.85 + Math.random() * 0.35);
      const winner = aScore >= bScore ? a : b;
      const loser = aScore >= bScore ? b : a;

      winner.winStreak += 1;
      loser.winStreak = 0;
      const dmg = params.round <= 2 ? 0 : Math.min(18, 3 + params.round * 1.4 + Math.floor(Math.random() * 4));
      loser.hp = Math.max(0, loser.hp - Math.round(dmg));
      if (loser.hp === 0) {
        loser.alive = false;
        loser.placement = this.nextPlacementRank--;
        eliminatedNames.push(loser.name);
      }
    }

    return { eliminatedNames };
  }

  public getStandingsSnapshot(player: {
    name: string;
    commanderId: CommanderId;
    hp: number;
    maxHp: number;
    level: number;
    winStreak: number;
    alive: boolean;
    synergyLabel: string;
    boardUnitCount: number;
    rosterPreview: { heroId: string; star: StarLevel }[];
    currentOpponentId: string | null;
    playerPlacement: number | null;
  }): LobbyPlayerSnapshot[] {
    const list: LobbyPlayerSnapshot[] = [
      {
        id: 'human_player',
        name: player.name,
        isHuman: true,
        commanderId: player.commanderId,
        hp: player.hp,
        maxHp: player.maxHp,
        level: player.level,
        winStreak: player.winStreak,
        alive: player.alive,
        placement: player.playerPlacement,
        isCurrentOpponent: false,
        synergyLabel: player.synergyLabel,
        boardUnitCount: player.boardUnitCount,
        rosterPreview: player.rosterPreview,
      },
      ...this.rivals.map((r) => ({
        id: r.id,
        name: r.name,
        isHuman: false,
        commanderId: r.commanderId,
        hp: r.hp,
        maxHp: r.maxHp,
        level: r.level,
        winStreak: r.winStreak,
        alive: r.alive,
        placement: r.placement,
        isCurrentOpponent: r.id === player.currentOpponentId,
        synergyLabel: r.synergyLabel,
        boardUnitCount: r.roster.length,
        rosterPreview: r.roster.map((u) => ({ heroId: u.heroId, star: u.star })),
      })),
    ];

    list.sort((a, b) => {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      if (!a.alive && !b.alive) {
        return (a.placement ?? 9) - (b.placement ?? 9);
      }
      if (b.hp !== a.hp) return b.hp - a.hp;
      return b.level - a.level;
    });

    return list;
  }

  public getRemainingRankForPlayer(): number {
    return this.getLivingRivals().length + 1;
  }
}
