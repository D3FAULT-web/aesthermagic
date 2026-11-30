import React from 'react';
import { Crown, Pause, RotateCcw, Sparkles, Trophy, Skull } from 'lucide-react';
import { getCommanderDef } from '../game/CommanderData';
import { GameHUDState } from '../game/types';
import { CommanderCrest } from './CommanderCrest';

interface ModalsProps {
  hud: GameHUDState;
  onPickBlessing: (id: string) => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export const Modals: React.FC<ModalsProps> = ({
  hud,
  onPickBlessing,
  onResume,
  onRestart,
  onReturnTitle,
}) => {
  // === GO-GO BLESSINGS SELECTION ===
  if (hud.screenState === 'playing' && hud.phase === 'BLESSING_PICK' && hud.blessingChoices.length > 0) {
    return (
      <div className="fixed inset-0 z-40 bg-[#050914]/82 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="max-w-3xl w-full bg-[#0a1326] border border-amber-500/40 rounded-2xl p-6 shadow-2xl">
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-2 text-amber-400">
              <Sparkles className="w-5 h-5" />
              <span className="font-display font-bold text-lg tracking-wide">
                GO-GO BLESSINGS · ROUND {hud.round}
              </span>
            </div>
            <span className="text-xs text-slate-400 font-medium">
              Choose 1 Sanctuary Blessing
            </span>
          </div>
          <p className="text-xs text-slate-300 mb-5">
            Select an arcane blessing to empower your Commander and squad for the rest of the 8-player match.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {hud.blessingChoices.map((b) => (
              <button
                key={b.id}
                type="button"
                data-blessing={b.id}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onPickBlessing(b.id);
                }}
                style={{ borderColor: `${b.accentColor}66` }}
                className="group text-left bg-[#101c35] hover:bg-[#152546] border rounded-xl p-4 flex flex-col justify-between transition-all duration-150 hover:-translate-y-0.5 cursor-pointer shadow-lg"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span
                      className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-950/80"
                      style={{ color: b.accentColor }}
                    >
                      {b.category}
                    </span>
                  </div>
                  <h3 className="font-display font-bold text-base text-slate-50 mb-1.5">
                    {b.name}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">{b.desc}</p>
                </div>

                <div
                  className="mt-4 py-1.5 rounded-lg text-center text-xs font-bold text-slate-950 transition-opacity group-hover:opacity-95"
                  style={{ backgroundColor: b.accentColor }}
                >
                  Select Blessing
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // === PAUSE MODAL ===
  if (hud.screenState === 'paused') {
    return (
      <div className="fixed inset-0 z-50 bg-[#050914]/80 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-[#0a1326] border border-amber-500/35 rounded-2xl p-6 shadow-2xl text-center">
          <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center mx-auto mb-3">
            <Pause className="w-6 h-6 text-amber-400" />
          </div>
          <h2 className="font-display font-bold text-xl text-slate-50 mb-1">Match Paused</h2>
          <p className="text-xs text-slate-400 mb-5">
            Round {hud.round} / {hud.maxRounds} · {getCommanderDef(hud.selectedCommanderId).name}
          </p>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onResume}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
            >
              Resume Match
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Restart Match
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 font-semibold text-sm cursor-pointer"
            >
              Choose Raja
            </button>
          </div>
        </div>
      </div>
    );
  }

  // === GAME OVER / 8-PLAYER STANDINGS MODAL ===
  if (hud.screenState === 'gameover' && hud.matchOutcome) {
    const out = hud.matchOutcome;
    return (
      <div className="fixed inset-0 z-50 bg-[#050914]/85 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="w-full max-w-xl bg-[#0a1326] border border-amber-500/40 rounded-2xl p-6 shadow-2xl">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <div
                className={`w-12 h-12 rounded-xl flex items-center justify-center border ${
                  out.victory
                    ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                    : 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                }`}
              >
                {out.victory ? <Trophy className="w-6 h-6" /> : <Crown className="w-6 h-6" />}
              </div>
              <div>
                <h2 className="font-display font-extrabold text-2xl text-slate-50 leading-none">
                  {out.victory ? 'Sanctuary Champion!' : `Eliminated #${out.placement}`}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Placement #{out.placement} of {out.totalPlayers} Commanders · {out.roundsCleared} Rounds Cleared
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 my-4">
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5 text-center">
              <div className="text-[10px] text-slate-400">Rank</div>
              <div className="font-mono-num text-base font-bold text-amber-400">#{out.placement}</div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5 text-center">
              <div className="text-[10px] text-slate-400">Total Kills</div>
              <div className="font-mono-num text-base font-bold text-slate-100">{out.totalKills}</div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5 text-center">
              <div className="text-[10px] text-slate-400">3★ Heroes</div>
              <div className="font-mono-num text-base font-bold text-sky-400">{out.star3Count}</div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5 text-center">
              <div className="text-[10px] text-slate-400">Synergies</div>
              <div className="font-mono-num text-base font-bold text-emerald-400">{out.synergiesActive}</div>
            </div>
          </div>

          <div className="max-h-52 overflow-y-auto space-y-1.5 mb-5 pr-1">
            {out.standings.map((p, idx) => (
              <div
                key={p.id}
                className={`flex items-center justify-between px-3 py-1.5 rounded-lg border text-xs ${
                  p.isHuman
                    ? 'bg-amber-500/15 border-amber-500/60 text-amber-100'
                    : 'bg-slate-900/70 border-slate-800 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono-num font-bold w-5 text-slate-400">#{p.placement ?? idx + 1}</span>
                  <CommanderCrest commanderId={p.commanderId} size={24} />
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{p.isHuman ? 'Anda' : p.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">{p.synergyLabel}</div>
                  </div>
                </div>
                <div className="font-mono-num text-xs shrink-0">
                  {p.alive ? (
                    <span className="text-emerald-400">{p.hp} HP</span>
                  ) : (
                    <span className="flex items-center gap-1 text-slate-500">
                      <Skull className="w-3 h-3" /> KO
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onReturnTitle}
              className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm cursor-pointer"
            >
              Pilih Raja
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
            >
              Play Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
