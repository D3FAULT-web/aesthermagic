import { BlessingDef } from './types';

export const BLESSING_POOL: BlessingDef[] = [
  {
    id: 'golden_cache',
    name: 'Golden Cache',
    desc: 'Gain +15 Gold immediately to accelerate your economy.',
    category: 'economy',
    accentColor: '#fbbf24',
  },
  {
    id: 'hyper_acceleration',
    name: 'Hyper Acceleration',
    desc: 'All allied heroes gain +25% Attack Speed in combat.',
    category: 'combat',
    accentColor: '#38bdf8',
  },
  {
    id: 'tactical_expansion',
    name: 'Tactical Expansion',
    desc: 'Maximum board unit capacity permanently increases by +1.',
    category: 'capacity',
    accentColor: '#a78bfa',
  },
  {
    id: 'starlight_dividends',
    name: 'Starlight Dividends',
    desc: 'Gain +3 Gold every time one of your heroes upgrades to 2★ or 3★.',
    category: 'economy',
    accentColor: '#f59e0b',
  },
  {
    id: 'vanguard_fortification',
    name: 'Vanguard Fortification',
    desc: 'All allied heroes start every combat with a 250 HP Shield.',
    category: 'combat',
    accentColor: '#94a3b8',
  },
  {
    id: 'arcane_surge',
    name: 'Arcane Surge',
    desc: 'All allied heroes start every combat with +40 Mana.',
    category: 'tactical',
    accentColor: '#818cf8',
  },
  {
    id: 'vampiric_touch',
    name: 'Vampiric Touch',
    desc: 'Allied heroes heal for 20% of all damage they deal.',
    category: 'combat',
    accentColor: '#f43f5e',
  },
  {
    id: 'titans_might',
    name: "Titan's Might",
    desc: 'All allied heroes gain +22% Max HP and +15% Attack Damage.',
    category: 'combat',
    accentColor: '#10b981',
  },
  {
    id: 'aether_interest',
    name: 'Aether Interest',
    desc: 'Max Interest cap rises from +5 to +7 Gold, and gain +6 Gold now.',
    category: 'economy',
    accentColor: '#fb923c',
  },
];

export function rollBlessingChoices(ownedIds: Set<string>, count: number = 3): BlessingDef[] {
  const available = BLESSING_POOL.filter((b) => !ownedIds.has(b.id));
  const pool = available.length >= count ? [...available] : [...BLESSING_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}
