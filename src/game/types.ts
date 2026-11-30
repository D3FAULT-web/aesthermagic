export type Faction = 'Cyborg' | 'Infernal' | 'Astral' | 'Sylvan';
export type Role = 'Guardian' | 'Assassin' | 'Mage' | 'Marksman';
export type CostTier = 1 | 2 | 3 | 4;
export type StarLevel = 1 | 2 | 3;
export type Team = 'player' | 'enemy';

export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';
export type RoundPhase = 'PREP_PHASE' | 'BLESSING_PICK' | 'COMBAT_PHASE' | 'ROUND_END';

export type SkillBehavior =
  | 'SHIELD_PULSE'
  | 'CRIT_BLINK'
  | 'ARC_BOLT'
  | 'MULTI_ARROW'
  | 'HEAL_LINK'
  | 'RAILGUN_PIERCE'
  | 'MAGMA_STUN'
  | 'VOID_AMBUSH'
  | 'RAZOR_WHIRL'
  | 'SHOCKWAVE_SLAM'
  | 'INFERNO_BREATH'
  | 'ASTRAL_METEOR'
  | 'PLASMA_EXECUTE'
  | 'SANCTUARY_WAVE'
  | 'HELLFIRE_SPLASH'
  | 'CELESTIAL_AEGIS'
  | 'ORBITAL_CANNON'
  | 'DOOMSDAY_DIVE'
  | 'SUPERNOVA_VOLLEY'
  | 'WORLDTREE_RENEWAL'
  | 'CREEP_STRIKE';

export interface HeroDefinition {
  id: string;
  name: string;
  cost: CostTier;
  faction: Faction;
  role: Role;
  maxHp: number;
  attackDamage: number;
  attackSpeed: number; // attacks per second
  attackRange: number; // in grid tiles (1 = melee, 3-4 = ranged)
  manaMax: number;
  skillName: string;
  skillDesc: string;
  skillBehavior: SkillBehavior;
  skillPower: number;
  isCreep?: boolean;
}

export interface BlessingDef {
  id: string;
  name: string;
  desc: string;
  category: 'economy' | 'combat' | 'capacity' | 'tactical';
  accentColor: string;
}

export interface SynergyThreshold {
  count: number;
  label: string;
}

export interface SynergyInfo {
  key: Faction | Role;
  kind: 'Faction' | 'Role';
  count: number;
  maxThreshold: number;
  thresholds: number[];
  activeTier: number; // 0 = inactive, 1 = tier1, 2 = tier2
  description: string;
  color: string;
}

export interface ShopCard {
  slotIndex: number;
  heroId: string;
  cost: CostTier;
  sold: boolean;
}

export interface SavedFormationEntry {
  unitId: string;
  col: number;
  row: number;
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface Projectile {
  id: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetId: string;
  targetX: number;
  targetY: number;
  progress: number;
  speed: number;
  color: string;
  radius: number;
  damage: number;
  damageType: 'physical' | 'magic' | 'true';
  sourceId: string;
  sourceTeam: Team;
  isSkill: boolean;
  splashRadius?: number;
  stunDuration?: number;
  crit?: boolean;
}

export interface VfxRing {
  id: number;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
  fillAlpha: number;
}

export interface SlashEffect {
  id: number;
  x: number;
  y: number;
  angle: number;
  color: string;
  life: number;
  maxLife: number;
  length: number;
}

export interface RoundEconomyReport {
  round: number;
  won: boolean;
  baseGold: number;
  interestGold: number;
  streakGold: number;
  creepGold: number;
  totalGold: number;
  commanderDamage: number;
  opponentName: string;
}

export interface DragState {
  unitId: string;
  originType: 'board' | 'bench';
  originCol: number;
  originRow: number;
  originBenchIdx: number;
  pointerX: number;
  pointerY: number;
  hoverBoardTile: { col: number; row: number } | null;
  hoverBenchIdx: number | null;
  hoverSellZone: boolean;
}

export interface GameHUDState {
  screenState: GameScreenState;
  round: number;
  maxRounds: number;
  phase: RoundPhase;
  phaseTimer: number;
  phaseMaxTimer: number;
  combatSpeed: 1 | 2;
  commanderHp: number;
  commanderMaxHp: number;
  gold: number;
  interest: number;
  maxInterest: number;
  winStreak: number;
  level: number;
  xp: number;
  xpToNext: number;
  boardCount: number;
  boardCap: number;
  shop: ShopCard[];
  shopLocked: boolean;
  shopOdds: [number, number, number, number];
  synergies: SynergyInfo[];
  blessings: BlessingDef[];
  blessingChoices: BlessingDef[];
  ownedHeroCounts: Record<string, { star1: number; star2: number; star3: number }>;
  enemyName: string;
  isCreepRound: boolean;
  lastEconomyReport: RoundEconomyReport | null;
  selectedUnitSnapshot: {
    heroId: string;
    name: string;
    cost: CostTier;
    star: StarLevel;
    faction: Faction;
    role: Role;
    hp: number;
    maxHp: number;
    attackDamage: number;
    attackSpeed: number;
    attackRange: number;
    mana: number;
    manaMax: number;
    skillName: string;
    skillDesc: string;
    sellValue: number;
    team: Team;
  } | null;
  matchOutcome: {
    victory: boolean;
    placement: number;
    totalPlayers: number;
    roundsCleared: number;
    commanderHpLeft: number;
    totalKills: number;
    star3Count: number;
    synergiesActive: number;
    standings: LobbyPlayerSnapshot[];
  } | null;
  selectedCommanderId: CommanderId;
  enemyCommanderId: CommanderId | null;
  lobbyPlayers: LobbyPlayerSnapshot[];
  currentOpponentId: string | null;
  inspectedRival: LobbyPlayerSnapshot | null;
  muted: boolean;
  statusBanner: string | null;
}

export type CommanderId = 'aurelius' | 'sylvara' | 'ignis' | 'tharz';

export interface CommanderDef {
  id: CommanderId;
  name: string;
  title: string;
  skillName: string;
  skillDesc: string;
  primaryColor: string;
  accentColor: string;
  startingHpBonus: number;
  startingGoldBonus: number;
}

export interface LobbyPlayerSnapshot {
  id: string;
  name: string;
  isHuman: boolean;
  commanderId: CommanderId;
  hp: number;
  maxHp: number;
  level: number;
  winStreak: number;
  alive: boolean;
  placement: number | null;
  isCurrentOpponent: boolean;
  synergyLabel: string;
  boardUnitCount: number;
  rosterPreview: { heroId: string; star: StarLevel }[];
}

