import { CommanderDef, CommanderId } from './types';
import { Unit } from './Unit';

export const COMMANDER_LIST: CommanderDef[] = [
  {
    id: 'aurelius',
    name: 'Raja Aurelius',
    title: 'Golden Lion Sovereign',
    skillName: 'Royal Aegis',
    skillDesc: '+20 Max HP (120 HP), +3 Starting Gold, & +150 Shield on Guardians.',
    primaryColor: '#d97706',
    accentColor: '#fde68a',
    startingHpBonus: 20,
    startingGoldBonus: 3,
  },
  {
    id: 'sylvara',
    name: 'Ratu Sylvara',
    title: 'Verdant Grove Empress',
    skillName: "Nature's Renewal",
    skillDesc: 'Free Shop Refresh every 2 rounds + all allies gain +12% Max HP & Regen.',
    primaryColor: '#059669',
    accentColor: '#6ee7b7',
    startingHpBonus: 5,
    startingGoldBonus: 1,
  },
  {
    id: 'ignis',
    name: 'Raja Ignis',
    title: 'Ashfang Warlord',
    skillName: "Warlord's Conquest",
    skillDesc: 'All allies deal +14% Attack Damage & earn +1 Bonus Gold per Victory.',
    primaryColor: '#dc2626',
    accentColor: '#fca5a5',
    startingHpBonus: 0,
    startingGoldBonus: 2,
  },
  {
    id: 'tharz',
    name: 'Raja Tharz',
    title: 'Astral Grand Tactician',
    skillName: 'Star-Forge Pact',
    skillDesc: '+2 Bonus XP every round & +15% Crit Chance for 2★ / 3★ champions.',
    primaryColor: '#6366f1',
    accentColor: '#c4b5fd',
    startingHpBonus: 0,
    startingGoldBonus: 2,
  },
];

export function getCommanderDef(id: CommanderId): CommanderDef {
  return COMMANDER_LIST.find((c) => c.id === id) ?? COMMANDER_LIST[0];
}

export function applyCommanderCombatPassives(commanderId: CommanderId, units: Unit[]): void {
  for (const u of units) {
    if (commanderId === 'aurelius') {
      if (u.def.role === 'Guardian') {
        u.shield += 150;
      }
    } else if (commanderId === 'sylvara') {
      u.maxHp = Math.round(u.maxHp * 1.12);
      u.hp = Math.round(u.hp * 1.12);
      u.hpRegenPerSec += 10;
    } else if (commanderId === 'ignis') {
      u.attackDamage = Math.round(u.attackDamage * 1.14);
    } else if (commanderId === 'tharz') {
      if (u.star >= 2) {
        u.critChance = Math.min(0.85, u.critChance + 0.15);
      }
    }
  }
}
