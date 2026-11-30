import React, { useState } from 'react';
import { getCommanderDef } from '../game/CommanderData';
import { CommanderId } from '../game/types';

export const COMMANDER_PORTRAIT_URLS: Record<CommanderId, string> = {
  aurelius: '/src/assets/images/raja_aurelius_1796044247962.jpg',
  sylvara: '/src/assets/images/ratu_sylvara_1796044247780.jpg',
  ignis: '/src/assets/images/raja_ignis_1796044248349.jpg',
  tharz: '/src/assets/images/raja_tharz_1796044249188.jpg',
};

export const GAME_EMBLEM_URL = '/src/assets/images/aether_crown_emblem_1796044249414.jpg';

interface CommanderCrestProps {
  commanderId: CommanderId;
  size?: number;
  className?: string;
}

export const CommanderCrest: React.FC<CommanderCrestProps> = ({
  commanderId,
  size = 28,
  className = '',
}) => {
  const def = getCommanderDef(commanderId);
  const [imgErr, setImgErr] = useState(false);

  return (
    <div
      style={{
        width: size,
        height: size,
        borderColor: def.primaryColor,
        backgroundColor: '#0c1324',
      }}
      className={`shrink-0 rounded-full overflow-hidden border-2 shadow-sm flex items-center justify-center ${className}`}
    >
      {!imgErr ? (
        <img
          src={COMMANDER_PORTRAIT_URLS[commanderId]}
          alt={def.name}
          referrerPolicy="no-referrer"
          onError={() => setImgErr(true)}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <span
          className="font-display font-bold text-xs leading-none"
          style={{ color: def.accentColor }}
        >
          {def.name.charAt(0)}
        </span>
      )}
    </div>
  );
};
