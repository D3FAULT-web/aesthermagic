import { FACTION_COLORS, ROLE_COLORS } from './HeroData';
import { Faction, Role, SynergyInfo } from './types';
import { Unit } from './Unit';

interface SynergyRule {
  key: Faction | Role;
  kind: 'Faction' | 'Role';
  thresholds: [number, number];
  description: string;
  color: string;
}

const SYNERGY_RULES: SynergyRule[] = [
  {
    key: 'Cyborg',
    kind: 'Faction',
    thresholds: [2, 4],
    description: 'Start battle with 240 / 540 Shield on Cyborgs.',
    color: FACTION_COLORS.Cyborg,
  },
  {
    key: 'Infernal',
    kind: 'Faction',
    thresholds: [2, 4],
    description: 'Allies gain +15% / +35% Attack Damage.',
    color: FACTION_COLORS.Infernal,
  },
  {
    key: 'Astral',
    kind: 'Faction',
    thresholds: [2, 4],
    description: 'Start battle with +25 / +55 Mana on Astral units.',
    color: FACTION_COLORS.Astral,
  },
  {
    key: 'Sylvan',
    kind: 'Faction',
    thresholds: [2, 4],
    description: 'Sylvan allies regenerate 18 / 42 HP per second.',
    color: FACTION_COLORS.Sylvan,
  },
  {
    key: 'Guardian',
    kind: 'Role',
    thresholds: [2, 4],
    description: 'Allies take 12% / 26% less damage from hits.',
    color: ROLE_COLORS.Guardian,
  },
  {
    key: 'Assassin',
    kind: 'Role',
    thresholds: [2, 4],
    description: 'Assassins leap behind enemies & gain +25% / +45% Crit.',
    color: ROLE_COLORS.Assassin,
  },
  {
    key: 'Mage',
    kind: 'Role',
    thresholds: [2, 4],
    description: 'Team gains +25% / +55% Ultimate Skill Power.',
    color: ROLE_COLORS.Mage,
  },
  {
    key: 'Marksman',
    kind: 'Role',
    thresholds: [2, 4],
    description: 'Marksmen gain +22% / +50% Attack Speed.',
    color: ROLE_COLORS.Marksman,
  },
];

export class SynergyManager {
  public static computeSynergies(units: Unit[]): SynergyInfo[] {
    // Only unique hero IDs count toward synergy totals (TFT / Magic Chess rule)
    const uniqueHeroes = new Map<string, Unit>();
    for (const u of units) {
      if (!u.def.isCreep && !uniqueHeroes.has(u.def.id)) {
        uniqueHeroes.set(u.def.id, u);
      }
    }

    const counts = new Map<string, number>();
    for (const u of uniqueHeroes.values()) {
      counts.set(u.def.faction, (counts.get(u.def.faction) ?? 0) + 1);
      counts.set(u.def.role, (counts.get(u.def.role) ?? 0) + 1);
    }

    const list: SynergyInfo[] = SYNERGY_RULES.map((rule) => {
      const count = counts.get(rule.key) ?? 0;
      const activeTier =
        count >= rule.thresholds[1] ? 2 : count >= rule.thresholds[0] ? 1 : 0;
      return {
        key: rule.key,
        kind: rule.kind,
        count,
        maxThreshold: rule.thresholds[1],
        thresholds: rule.thresholds,
        activeTier,
        description: rule.description,
        color: rule.color,
      };
    });

    list.sort((a, b) => {
      if (b.activeTier !== a.activeTier) return b.activeTier - a.activeTier;
      if (b.count !== a.count) return b.count - a.count;
      return a.key.localeCompare(b.key);
    });

    return list;
  }

  public static applyCombatBonuses(
    units: Unit[],
    synergies: SynergyInfo[],
    blessingIds: Set<string>
  ): void {
    const tierOf = (key: Faction | Role): number =>
      synergies.find((s) => s.key === key)?.activeTier ?? 0;

    const cyborgTier = tierOf('Cyborg');
    const infernalTier = tierOf('Infernal');
    const astralTier = tierOf('Astral');
    const sylvanTier = tierOf('Sylvan');
    const guardianTier = tierOf('Guardian');
    const assassinTier = tierOf('Assassin');
    const mageTier = tierOf('Mage');
    const marksmanTier = tierOf('Marksman');

    for (const u of units) {
      u.recomputeStats();

      // Faction synergies
      if (cyborgTier > 0 && u.def.faction === 'Cyborg') {
        u.shield += cyborgTier === 2 ? 540 : 240;
      }
      if (infernalTier > 0) {
        u.attackDamage = Math.round(u.attackDamage * (infernalTier === 2 ? 1.35 : 1.15));
      }
      if (astralTier > 0 && u.def.faction === 'Astral') {
        u.mana = Math.min(u.manaMax, u.mana + (astralTier === 2 ? 55 : 25));
      }
      if (sylvanTier > 0 && u.def.faction === 'Sylvan') {
        u.hpRegenPerSec += sylvanTier === 2 ? 42 : 18;
      }

      // Role synergies
      if (guardianTier > 0) {
        u.damageReduction += guardianTier === 2 ? 0.26 : 0.12;
      }
      if (assassinTier > 0 && u.def.role === 'Assassin') {
        u.critChance += assassinTier === 2 ? 0.45 : 0.25;
      }
      if (mageTier > 0) {
        u.skillPowerBonus += mageTier === 2 ? 0.55 : 0.25;
      }
      if (marksmanTier > 0 && u.def.role === 'Marksman') {
        u.attackSpeed *= marksmanTier === 2 ? 1.5 : 1.22;
      }

      // Go-Go Blessings combat bonuses
      if (blessingIds.has('hyper_acceleration')) {
        u.attackSpeed *= 1.25;
      }
      if (blessingIds.has('vanguard_fortification')) {
        u.shield += 250;
      }
      if (blessingIds.has('arcane_surge')) {
        u.mana = Math.min(u.manaMax, u.mana + 40);
      }
      if (blessingIds.has('vampiric_touch')) {
        u.lifesteal += 0.2;
      }
      if (blessingIds.has('titans_might')) {
        u.maxHp = Math.round(u.maxHp * 1.22);
        u.hp = u.maxHp;
        u.attackDamage = Math.round(u.attackDamage * 1.15);
      }
    }
  }
}
