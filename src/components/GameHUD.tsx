import React from 'react';
import {
  Volume2,
  VolumeX,
  Pause,
  RefreshCw,
  ArrowUpCircle,
  Swords,
  Lock,
  Unlock,
  Coins,
  Shield,
  Sparkles,
  Users,
  Skull,
  X,
} from 'lucide-react';
import { getCommanderDef } from '../game/CommanderData';
import { COST_COLORS, FACTION_COLORS, HeroData, ROLE_COLORS } from '../game/HeroData';
import { Faction, GameHUDState, Role } from '../game/types';
import { CommanderCrest } from './CommanderCrest';

interface GameHUDProps {
  hud: GameHUDState;
  heroPortraits: Record<string, string>;
  onBuyCard: (slotIdx: number) => void;
  onRefreshShop: () => void;
  onBuyXp: () => void;
  onToggleLock: () => void;
  onStartCombat: () => void;
  onToggleSpeed: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onSellSelected: () => void;
  onInspectRival: (id: string | null) => void;
}

const FactionGlyph: React.FC<{ faction: Faction; sizeClass?: string }> = ({ faction, sizeClass = 'w-4 h-4' }) => {
  const color = FACTION_COLORS[faction];
  switch (faction) {
    case 'Cyborg':
      return (
        <svg viewBox="0 0 24 24" className={`${sizeClass} shrink-0`} aria-hidden="true">
          <polygon points="12,2 21,7 21,17 12,22 3,17 3,7" fill="none" stroke={color} strokeWidth="2.1" />
          <circle cx="12" cy="12" r="3.2" fill={color} />
        </svg>
      );
    case 'Infernal':
      return (
        <svg viewBox="0 0 24 24" className={`${sizeClass} shrink-0`} aria-hidden="true">
          <path d="M12 2 L19 12 L15 21 L9 21 L5 12 Z" fill="none" stroke={color} strokeWidth="2.1" />
          <polygon points="12,7 15,14 9,14" fill={color} />
        </svg>
      );
    case 'Astral':
      return (
        <svg viewBox="0 0 24 24" className={`${sizeClass} shrink-0`} aria-hidden="true">
          <path d="M12 2 L14.5 9.5 L22 12 L14.5 14.5 L12 22 L9.5 14.5 L2 12 L9.5 9.5 Z" fill={color} />
        </svg>
      );
    case 'Sylvan':
      return (
        <svg viewBox="0 0 24 24" className={`${sizeClass} shrink-0`} aria-hidden="true">
          <path d="M12 3 C18 6 20 13 12 21 C4 13 6 6 12 3 Z" fill="none" stroke={color} strokeWidth="2.1" />
          <line x1="12" y1="7" x2="12" y2="18" stroke={color} strokeWidth="1.8" />
        </svg>
      );
  }
};

const RoleGlyph: React.FC<{ role: Role; sizeClass?: string }> = ({ role, sizeClass = 'w-4 h-4' }) => {
  const color = ROLE_COLORS[role];
  switch (role) {
    case 'Guardian':
      return (
        <svg viewBox="0 0 24 24" className={`${sizeClass} shrink-0`} aria-hidden="true">
          <path d="M5 4 L19 4 L19 13 C19 17.5 12 21 12 21 C12 21 5 17.5 5 13 Z" fill="none" stroke={color} strokeWidth="2.1" />
        </svg>
      );
    case 'Assassin':
      return (
        <svg viewBox="0 0 24 24" className={`${sizeClass} shrink-0`} aria-hidden="true">
          <polygon points="12,2 20,12 12,22 4,12" fill="none" stroke={color} strokeWidth="2.1" />
          <circle cx="12" cy="12" r="2.5" fill={color} />
        </svg>
      );
    case 'Mage':
      return (
        <svg viewBox="0 0 24 24" className={`${sizeClass} shrink-0`} aria-hidden="true">
          <circle cx="12" cy="12" r="7" fill="none" stroke={color} strokeWidth="2.1" />
          <circle cx="12" cy="12" r="2.5" fill={color} />
        </svg>
      );
    case 'Marksman':
      return (
        <svg viewBox="0 0 24 24" className={`${sizeClass} shrink-0`} aria-hidden="true">
          <polygon points="12,3 20,19 12,15 4,19" fill="none" stroke={color} strokeWidth="2.1" />
        </svg>
      );
  }
};

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  heroPortraits,
  onBuyCard,
  onRefreshShop,
  onBuyXp,
  onToggleLock,
  onStartCombat,
  onToggleSpeed,
  onToggleMute,
  onTogglePause,
  onSellSelected,
  onInspectRival,
}) => {
  const hpPct = Math.max(0, Math.min(100, (hud.commanderHp / hud.commanderMaxHp) * 100));
  const timerPct = hud.phaseMaxTimer > 0 ? Math.max(0, Math.min(100, (hud.phaseTimer / hud.phaseMaxTimer) * 100)) : 0;
  const playerCmd = getCommanderDef(hud.selectedCommanderId);
  const livingCount = hud.lobbyPlayers.filter((p) => p.alive).length;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3">
      {/* === TOP PERIMETER STATUS BAR === */}
      <div className="flex items-center justify-between gap-3">
        {/* Left: Round & Matchup */}
        <div className="pointer-events-auto flex items-center gap-4 bg-[#091224]/94 border border-amber-500/25 rounded-lg px-4 py-2 shadow-lg">
          <div>
            <div className="text-[11px] text-slate-400 font-medium leading-none">
              Round {hud.round} / {hud.maxRounds} · {livingCount}/8 Alive
            </div>
            <div className="text-sm font-display font-bold text-slate-100 mt-1 whitespace-nowrap">
              {hud.enemyName}
            </div>
          </div>

          <div className="h-7 w-px bg-slate-800" />

          <div className="min-w-[84px]">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className={hud.phase === 'COMBAT_PHASE' ? 'text-rose-400' : 'text-amber-400'}>
                {hud.phase === 'COMBAT_PHASE'
                  ? 'COMBAT'
                  : hud.phase === 'BLESSING_PICK'
                  ? 'BLESSING'
                  : hud.phase === 'ROUND_END'
                  ? 'RESULT'
                  : 'PREP'}
              </span>
              <span className="font-mono-num text-slate-200">{Math.ceil(hud.phaseTimer)}s</span>
            </div>
            <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden mt-1.5">
              <div
                className={`h-full ${
                  hud.phase === 'COMBAT_PHASE' ? 'bg-rose-500' : 'bg-amber-400'
                }`}
                style={{ width: `${timerPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Center: Player Raja, Vitality, Level, Board Cap, Gold & Interest */}
        <div className="pointer-events-auto flex items-center gap-4 bg-[#091224]/94 border border-amber-500/25 rounded-lg px-4 py-2 shadow-lg">
          <div className="flex items-center gap-2.5" title={`${playerCmd.name} (${playerCmd.skillName}): ${playerCmd.skillDesc}`}>
            <CommanderCrest commanderId={hud.selectedCommanderId} size={32} />
            <div className="hidden xl:block">
              <div className="text-xs font-display font-bold text-slate-100 leading-none">
                {playerCmd.name}
              </div>
              <div className="text-[10px] font-semibold mt-0.5" style={{ color: playerCmd.accentColor }}>
                {playerCmd.skillName}
              </div>
            </div>
          </div>

          <div className="h-7 w-px bg-slate-800" />

          <div className="min-w-[138px]">
            <div className="flex items-center justify-between gap-2 text-xs mb-1">
              <span className="text-slate-400 font-medium whitespace-nowrap">HP</span>
              <span className="font-mono-num font-bold text-emerald-400 whitespace-nowrap">
                {hud.commanderHp}/{hud.commanderMaxHp}
              </span>
            </div>
            <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full ${
                  hpPct > 50 ? 'bg-emerald-500' : hpPct > 25 ? 'bg-amber-500' : 'bg-rose-500'
                }`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>

          <div className="h-7 w-px bg-slate-800" />

          <div className="flex items-center gap-3">
            <div>
              <div className="text-[11px] text-slate-400 leading-none">Level</div>
              <div className="font-mono-num text-base font-bold text-sky-400 mt-0.5">
                Lv.{hud.level}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400 leading-none">Units</div>
              <div
                className={`font-mono-num text-base font-bold mt-0.5 ${
                  hud.boardCount >= hud.boardCap ? 'text-amber-400' : 'text-slate-100'
                }`}
              >
                {hud.boardCount}/{hud.boardCap}
              </div>
            </div>
          </div>

          <div className="h-7 w-px bg-slate-800" />

          <div className="flex items-center gap-2.5">
            <Coins className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <div className="font-mono-num text-base font-bold text-amber-400 leading-none">
                {hud.gold}G
              </div>
              <div className="text-[11px] text-slate-400 font-mono-num mt-1 whitespace-nowrap">
                +{hud.interest} Int · {hud.winStreak} Streak
              </div>
            </div>
          </div>

          {hud.blessings.length > 0 && (
            <>
              <div className="h-7 w-px bg-slate-800" />
              <div className="flex items-center gap-1.5" title={hud.blessings.map((b) => `${b.name}: ${b.desc}`).join('\n')}>
                <Sparkles className="w-4 h-4 text-purple-400 shrink-0" />
                <span className="text-xs font-medium text-slate-200 whitespace-nowrap">
                  {hud.blessings.length} Blessing{hud.blessings.length > 1 ? 's' : ''}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Right: Utility Controls */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleSpeed();
            }}
            aria-label={`Combat Speed ${hud.combatSpeed}x`}
            className="h-10 px-3 rounded-lg bg-[#091224]/94 border border-slate-700 hover:border-amber-500/60 text-xs font-mono-num font-bold text-slate-200 cursor-pointer"
          >
            {hud.combatSpeed}x
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={hud.muted ? 'Unmute Audio' : 'Mute Audio'}
            className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#091224]/94 border border-slate-700 hover:border-amber-500/60 text-slate-200 cursor-pointer"
          >
            {hud.muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            aria-label="Pause Game"
            className="w-10 h-10 flex items-center justify-center rounded-lg bg-[#091224]/94 border border-slate-700 hover:border-amber-500/60 text-slate-200 cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* === CENTER NOTIFICATIONS === */}
      {hud.statusBanner && (
        <div className="fixed top-[70px] left-1/2 -translate-x-1/2 z-30 pointer-events-none bg-[#101c35]/95 border border-amber-500/50 text-amber-200 px-4 py-1 rounded-lg text-xs font-semibold shadow-lg">
          {hud.statusBanner}
        </div>
      )}

      {hud.phase === 'ROUND_END' && hud.lastEconomyReport && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-30 pointer-events-none bg-[#091224]/95 border border-slate-700 rounded-xl px-6 py-3 shadow-2xl text-center">
          <div className={`font-display text-lg font-bold ${hud.lastEconomyReport.won ? 'text-emerald-400' : 'text-rose-400'}`}>
            {hud.lastEconomyReport.won ? 'Round Victory' : `Round Defeat (-${hud.lastEconomyReport.commanderDamage} HP)`}
          </div>
          <div className="text-xs text-slate-300 font-mono-num mt-1">
            +{hud.lastEconomyReport.baseGold}G Base · +{hud.lastEconomyReport.interestGold}G Interest · +{hud.lastEconomyReport.streakGold}G Streak
            {hud.lastEconomyReport.creepGold > 0 ? ` · +${hud.lastEconomyReport.creepGold}G Bonus` : ''}
          </div>
        </div>
      )}

      {/* === MIDDLE ROW: LEFT SYNERGY STRIP & RIGHT 8-PLAYER LOBBY STANDINGS === */}
      <div className="flex items-start justify-between mt-2 mb-auto pointer-events-none">
        <aside
          aria-label="Synergies"
          className="pointer-events-auto w-40 bg-[#091224]/92 border border-amber-500/20 rounded-xl p-2 shadow-xl hidden lg:block"
        >
          <div className="flex items-center justify-between mb-1.5 pb-1 border-b border-slate-800 px-1">
            <span className="text-[11px] font-display font-bold text-slate-200">Synergies</span>
            <span className="text-[10px] text-amber-400 font-mono-num font-bold">
              {hud.synergies.filter((s) => s.activeTier > 0).length} Active
            </span>
          </div>

          <div className="space-y-1">
            {hud.synergies.map((syn) => {
              const isActive = syn.activeTier > 0;
              return (
                <div
                  key={syn.key}
                  title={syn.description}
                  className={`flex items-center justify-between px-1.5 py-1 rounded-md border ${
                    syn.activeTier === 2
                      ? 'bg-amber-500/15 border-amber-500/50 text-amber-100'
                      : isActive
                      ? 'bg-slate-800/80 border-sky-500/40 text-slate-100'
                      : 'bg-transparent border-transparent text-slate-400 opacity-70'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {syn.kind === 'Faction' ? (
                      <FactionGlyph faction={syn.key as Faction} />
                    ) : (
                      <RoleGlyph role={syn.key as Role} />
                    )}
                    <span className="text-[11px] font-semibold leading-tight truncate">{syn.key}</span>
                  </div>
                  <div className="font-mono-num text-[11px] font-bold shrink-0 ml-1">
                    <span style={{ color: isActive ? syn.color : undefined }}>{syn.count}</span>
                    <span className="text-slate-500">/{syn.thresholds.join('/')}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Right Side: Inspector + 8-Player Match Lobby Standings */}
        <div className="flex items-start gap-2.5 ml-auto">
          {hud.selectedUnitSnapshot && (
            <aside
              aria-label="Selected Unit"
              className="pointer-events-auto w-56 bg-[#091224]/95 border border-amber-500/40 rounded-xl p-3 shadow-xl"
            >
              <div className="flex items-center gap-2.5 mb-2">
                {heroPortraits[hud.selectedUnitSnapshot.heroId] && (
                  <div className="w-11 h-11 rounded-lg overflow-hidden border border-slate-700 bg-slate-950 shrink-0">
                    <img
                      src={heroPortraits[hud.selectedUnitSnapshot.heroId]}
                      alt={hud.selectedUnitSnapshot.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <div className="text-xs font-display font-bold text-slate-100 truncate">
                      {hud.selectedUnitSnapshot.name}
                    </div>
                    <span className="font-mono-num text-[11px] font-bold text-amber-400 shrink-0">
                      {'★'.repeat(hud.selectedUnitSnapshot.star)}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {hud.selectedUnitSnapshot.faction} · {hud.selectedUnitSnapshot.role}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] font-mono-num text-slate-300 py-1.5 border-y border-slate-800">
                <div>HP: {hud.selectedUnitSnapshot.hp}/{hud.selectedUnitSnapshot.maxHp}</div>
                <div>ATK: {hud.selectedUnitSnapshot.attackDamage}</div>
                <div>AS: {hud.selectedUnitSnapshot.attackSpeed}</div>
                <div>RNG: {hud.selectedUnitSnapshot.attackRange}</div>
              </div>

              <div className="mt-1.5">
                <div className="text-xs font-semibold text-amber-300">
                  {hud.selectedUnitSnapshot.skillName}
                </div>
                <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
                  {hud.selectedUnitSnapshot.skillDesc}
                </p>
              </div>

              {hud.selectedUnitSnapshot.team === 'player' && hud.phase === 'PREP_PHASE' && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSellSelected();
                  }}
                  className="mt-2.5 w-full py-1.5 rounded-md bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/50 text-rose-200 text-xs font-semibold cursor-pointer"
                >
                  Sell Unit (+{hud.selectedUnitSnapshot.sellValue}G)
                </button>
              )}
            </aside>
          )}

          {hud.inspectedRival && !hud.selectedUnitSnapshot && (
            <aside
              aria-label="Rival Scout"
              className="pointer-events-auto w-56 bg-[#091224]/95 border border-sky-500/50 rounded-xl p-3 shadow-xl"
            >
              <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <CommanderCrest commanderId={hud.inspectedRival.commanderId} size={28} />
                  <div>
                    <div className="text-xs font-display font-bold text-slate-100">
                      {hud.inspectedRival.name}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {getCommanderDef(hud.inspectedRival.commanderId).name}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onInspectRival(null)}
                  className="text-slate-400 hover:text-slate-100 cursor-pointer"
                  aria-label="Close Rival Scout"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="text-[11px] text-sky-300 font-semibold mt-2">
                {hud.inspectedRival.synergyLabel}
              </div>
              <div className="text-[10px] text-slate-400 mb-2">
                Lv.{hud.inspectedRival.level} · {hud.inspectedRival.boardUnitCount} Units · {hud.inspectedRival.hp} HP
              </div>

              <div className="space-y-1 max-h-36 overflow-y-auto">
                {hud.inspectedRival.rosterPreview.map((r, i) => {
                  const h = HeroData.get(r.heroId);
                  return (
                    <div
                      key={`${r.heroId}-${i}`}
                      className="flex items-center justify-between text-[11px] bg-slate-900/80 rounded px-2 py-0.5"
                    >
                      <span className="text-slate-200 truncate">{h.name}</span>
                      <span className="text-amber-400 font-mono-num shrink-0 ml-1">
                        {'★'.repeat(r.star)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </aside>
          )}

          {/* Right-Side 8-Player Match Lobby Standings */}
          <aside
            aria-label="8-Player Lobby"
            className="pointer-events-auto w-44 bg-[#091224]/92 border border-amber-500/20 rounded-xl p-2 shadow-xl hidden md:block"
          >
            <div className="flex items-center justify-between mb-1.5 pb-1 border-b border-slate-800 px-1">
              <span className="flex items-center gap-1 text-[11px] font-display font-bold text-slate-200">
                <Users className="w-3 h-3 text-amber-400" />
                Lobby (8)
              </span>
              <span className="text-[10px] text-slate-400 font-mono-num">
                {livingCount} Left
              </span>
            </div>

            <div className="space-y-1">
              {hud.lobbyPlayers.map((p, idx) => {
                const pHpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
                const isInspected = hud.inspectedRival?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (!p.isHuman) onInspectRival(p.id);
                    }}
                    className={`w-full text-left px-1.5 py-1 rounded-md border flex items-center gap-1.5 transition-colors ${
                      !p.alive
                        ? 'opacity-45 bg-slate-950/50 border-transparent'
                        : p.isHuman
                        ? 'bg-amber-500/15 border-amber-500/60'
                        : p.isCurrentOpponent
                        ? 'bg-rose-500/15 border-rose-500/60 cursor-pointer'
                        : isInspected
                        ? 'bg-sky-500/15 border-sky-400/60 cursor-pointer'
                        : 'bg-slate-900/50 border-slate-800/70 hover:border-slate-600 cursor-pointer'
                    }`}
                  >
                    <CommanderCrest commanderId={p.commanderId} size={22} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1 text-[11px] leading-none">
                        <span
                          className={`font-semibold truncate ${
                            p.isHuman ? 'text-amber-300' : 'text-slate-100'
                          }`}
                        >
                          {p.isHuman ? 'Anda' : p.name}
                        </span>
                        {!p.alive ? (
                          <span className="flex items-center gap-0.5 text-[10px] font-mono-num text-slate-400 shrink-0">
                            <Skull className="w-2.5 h-2.5" />#{p.placement ?? idx + 1}
                          </span>
                        ) : p.isCurrentOpponent ? (
                          <span className="text-[9px] font-bold px-1 rounded bg-rose-600 text-white shrink-0">
                            VS
                          </span>
                        ) : (
                          <span className="text-[10px] font-mono-num text-emerald-400 shrink-0">
                            {p.hp}
                          </span>
                        )}
                      </div>
                      <div className="h-1 bg-slate-800 rounded-full overflow-hidden mt-1">
                        <div
                          className={`h-full ${
                            !p.alive
                              ? 'bg-slate-600'
                              : p.isHuman
                              ? 'bg-amber-400'
                              : p.isCurrentOpponent
                              ? 'bg-rose-500'
                              : 'bg-emerald-500'
                          }`}
                          style={{ width: `${pHpPct}%` }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      </div>

      {/* === BOTTOM UNIFIED MAGIC CHESS: GO GO SHOP DOCK === */}
      <div className="pointer-events-auto bg-[#091224]/95 border border-amber-500/30 rounded-xl p-2 shadow-2xl flex items-stretch gap-2.5 max-w-5xl w-full mx-auto">
        {/* Left Economy & XP Controls */}
        <div className="flex flex-col justify-between gap-1.5 w-40 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onBuyXp();
            }}
            disabled={hud.level >= 8 || hud.gold < 4 || hud.phase === 'BLESSING_PICK'}
            className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 disabled:opacity-40 border border-sky-500/40 text-xs font-semibold text-sky-100 cursor-pointer disabled:cursor-not-allowed"
          >
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              <ArrowUpCircle className="w-3.5 h-3.5 text-sky-400" />
              Buy XP [F]
            </span>
            <span className="font-mono-num text-amber-400">4G</span>
          </button>

          <div className="text-[10px] font-mono-num text-slate-400 px-1 flex justify-between">
            <span>XP {hud.level >= 8 ? 'MAX' : `${hud.xp}/${hud.xpToNext}`}</span>
            <span>
              {hud.shopOdds[0]}/{hud.shopOdds[1]}/{hud.shopOdds[2]}/{hud.shopOdds[3]}%
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onRefreshShop();
              }}
              disabled={hud.gold < 2 || hud.phase === 'BLESSING_PICK'}
              className="flex-1 flex items-center justify-between px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-xs font-semibold text-slate-100 cursor-pointer disabled:cursor-not-allowed"
            >
              <span className="flex items-center gap-1 whitespace-nowrap">
                <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
                Roll [R]
              </span>
              <span className="font-mono-num text-amber-400">2G</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleLock();
              }}
              aria-label={hud.shopLocked ? 'Unlock Shop' : 'Lock Shop'}
              title={hud.shopLocked ? 'Shop Locked' : 'Lock Shop'}
              className={`w-9 h-9 flex items-center justify-center rounded-lg border cursor-pointer ${
                hud.shopLocked
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200'
              }`}
            >
              {hud.shopLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* 5 Minimalist Portrait Hero Cards (Magic Chess: Go Go style: Portrait + Name + Cost + Tiny Icons only) */}
        <div className="flex-1 grid grid-cols-5 gap-2">
          {hud.shop.map((card) => {
            if (card.sold) {
              return (
                <div
                  key={card.slotIndex}
                  className="h-[104px] rounded-lg border border-slate-800/70 bg-slate-950/40 flex items-center justify-center text-[11px] text-slate-600 font-medium"
                >
                  Recruited
                </div>
              );
            }

            const def = HeroData.get(card.heroId);
            const owned = hud.ownedHeroCounts[def.id];
            const star1Owned = owned?.star1 ?? 0;
            const star2Owned = owned?.star2 ?? 0;
            const willStarUp = star1Owned >= 2;
            const isPair = star1Owned === 1 || star2Owned >= 1;
            const canAfford = hud.gold >= card.cost;
            const borderColor = willStarUp
              ? '#fbbf24'
              : isPair
              ? '#94a3b8'
              : COST_COLORS[def.cost];
            const portraitUrl = heroPortraits[def.id];

            return (
              <button
                key={card.slotIndex}
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onBuyCard(card.slotIndex);
                }}
                disabled={!canAfford || hud.phase === 'BLESSING_PICK'}
                style={{ borderColor }}
                className={`group relative h-[104px] rounded-lg border overflow-hidden text-left bg-[#0c162b] disabled:opacity-45 transition-transform duration-150 active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed ${
                  willStarUp ? 'ring-1 ring-amber-400/70' : ''
                }`}
              >
                {/* 3D Studio Creature Portrait */}
                {portraitUrl ? (
                  <img
                    src={portraitUrl}
                    alt={def.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center transition-transform duration-200 group-hover:scale-105"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-[#0f1d36]">
                    <FactionGlyph faction={def.faction} sizeClass="w-8 h-8" />
                  </div>
                )}

                {/* Crisp Bottom Readability Scrim */}
                <div className="absolute inset-0 bg-gradient-to-t from-[#050914] via-[#050914]/25 to-transparent" />

                {/* Top-Left Tiny Trait Icons Only (Zero Clutter) */}
                <div className="absolute top-1.5 left-1.5 flex items-center gap-1 bg-[#060c18]/85 rounded px-1 py-0.5">
                  <FactionGlyph faction={def.faction} sizeClass="w-3.5 h-3.5" />
                  <RoleGlyph role={def.role} sizeClass="w-3.5 h-3.5" />
                </div>

                {/* Top-Right Cost Badge + Optional Pair/StarUp Tag */}
                <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                  {willStarUp ? (
                    <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-amber-500 text-slate-950 leading-none">
                      ★UP
                    </span>
                  ) : isPair ? (
                    <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-sky-500/90 text-slate-950 leading-none">
                      PAIR
                    </span>
                  ) : null}
                  <span
                    className="font-mono-num text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#060c18]/90 leading-none"
                    style={{ color: COST_COLORS[def.cost] }}
                  >
                    {def.cost}G
                  </span>
                </div>

                {/* Bottom Clean Hero Name */}
                <div className="absolute bottom-1.5 left-2 right-2">
                  <div className="text-[11px] font-display font-bold text-slate-50 leading-tight truncate drop-shadow">
                    {def.name}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Primary Battle Action */}
        <div className="w-36 shrink-0 flex flex-col justify-center">
          {hud.phase === 'PREP_PHASE' ? (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onStartCombat();
              }}
              className="h-full rounded-lg bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-display font-bold text-sm flex flex-col items-center justify-center gap-1 shadow-lg shadow-amber-500/15 cursor-pointer transition-transform duration-150 active:scale-95"
            >
              <Swords className="w-5 h-5" />
              <span>Start Battle</span>
              <span className="text-[10px] font-sans font-semibold opacity-75">[Space]</span>
            </button>
          ) : (
            <div className="h-full rounded-lg border border-slate-800 bg-slate-900/80 flex flex-col items-center justify-center text-center px-2">
              <Shield className="w-5 h-5 text-sky-400 mb-1" />
              <span className="text-xs font-semibold text-slate-200">
                {hud.phase === 'COMBAT_PHASE' ? 'Battle Active' : 'Preparing...'}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
