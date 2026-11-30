import React from 'react';
import { Crown, Users } from 'lucide-react';
import { COMMANDER_LIST, getCommanderDef } from '../game/CommanderData';
import { CommanderId } from '../game/types';
import { COMMANDER_PORTRAIT_URLS, GAME_EMBLEM_URL } from './CommanderCrest';

interface TitleOverlayProps {
  selectedCommanderId: CommanderId;
  onSelectCommander: (id: CommanderId) => void;
  onStart: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  selectedCommanderId,
  onSelectCommander,
  onStart,
}) => {
  const activeCmd = getCommanderDef(selectedCommanderId);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-5 md:p-8 pointer-events-none">
      {/* Left Magic Chess: Go Go "Pilih Raja" Launcher keeping live 3D Raja & 2.5D Arena clear on the right */}
      <div className="w-full max-w-[420px] pointer-events-auto bg-[#081020]/94 border border-amber-500/35 rounded-2xl p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-800/90">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl overflow-hidden border border-amber-500/60 bg-slate-950 shrink-0 shadow-md">
              <img
                src={GAME_EMBLEM_URL}
                alt="Aether Chess Crest"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-50 leading-none">
                AETHER CHESS
              </h1>
              <p className="font-display text-xs font-bold tracking-widest text-amber-400 mt-1">
                GO GO · 8-PLAYER ARENA
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 border border-slate-700 text-[11px] font-semibold text-slate-200 shrink-0">
            <Users className="w-3.5 h-3.5 text-amber-400" />
            <span>8 Raja</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-display font-bold text-amber-300 mb-2.5">
          <Crown className="w-3.5 h-3.5" />
          <span>Pilih Raja</span>
        </div>

        {/* 2x2 Visual Raja Portrait Cards (clean, Magic Chess: Go Go style) */}
        <div className="grid grid-cols-2 gap-2.5 mb-3">
          {COMMANDER_LIST.map((cmd) => {
            const active = cmd.id === selectedCommanderId;
            return (
              <button
                key={cmd.id}
                type="button"
                data-commander={cmd.id}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectCommander(cmd.id);
                }}
                style={{
                  borderColor: active ? cmd.primaryColor : undefined,
                }}
                className={`group relative rounded-xl border overflow-hidden text-left transition-transform duration-150 active:scale-[0.98] cursor-pointer h-32 bg-slate-950 ${
                  active
                    ? 'ring-2 ring-amber-400/50 shadow-lg'
                    : 'border-slate-800 hover:border-slate-600'
                }`}
              >
                <img
                  src={COMMANDER_PORTRAIT_URLS[cmd.id]}
                  alt={cmd.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#060a14] via-[#060a14]/35 to-transparent" />

                <div className="absolute bottom-2 left-2.5 right-2.5">
                  <div className="font-display text-sm font-bold text-slate-50 leading-tight truncate">
                    {cmd.name}
                  </div>
                  <div
                    className="text-[10px] font-semibold truncate mt-0.5"
                    style={{ color: cmd.accentColor }}
                  >
                    {cmd.skillName}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Single Clean Passive Summary Strip for Selected Raja */}
        <div className="rounded-xl bg-[#0d172c] border border-slate-800 px-3.5 py-2.5 mb-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-display font-bold text-slate-100">{activeCmd.title}</span>
            <span className="font-semibold text-[11px]" style={{ color: activeCmd.accentColor }}>
              {activeCmd.skillName}
            </span>
          </div>
          <p className="text-[11px] text-slate-300 leading-snug mt-1">{activeCmd.skillDesc}</p>
        </div>

        <button
          type="button"
          data-start="true"
          onClick={(e) => {
            e.currentTarget.blur();
            onStart();
          }}
          className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-display font-bold text-base tracking-wide transition-transform duration-150 active:scale-[0.98] cursor-pointer shadow-lg shadow-amber-500/20"
        >
          Start 8-Player Match
        </button>
      </div>

      {/* Single flat borderless control-hint line */}
      <div className="text-xs text-slate-200/90 font-medium tracking-wide drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
        Drag &amp; Drop Units · Click Rival to Scout · R Refresh Shop · F Buy XP · Space Start Battle · Esc Pause
      </div>
    </div>
  );
};
