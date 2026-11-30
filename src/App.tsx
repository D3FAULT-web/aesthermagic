import { useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { Modals } from './components/Modals';
import { TitleOverlay } from './components/TitleOverlay';
import { Game } from './game/Game';
import { generateAllHeroPortraits } from './game/PortraitRenderer';
import { GameHUDState } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Game | null>(null);
  const [hud, setHud] = useState<GameHUDState | null>(null);
  const [heroPortraits, setHeroPortraits] = useState<Record<string, string>>({});

  useEffect(() => {
    // Generate crisp studio-lit 3D bust portraits once for all 20 heroes
    const portraits = generateAllHeroPortraits();
    setHeroPortraits({ ...portraits });

    const game = new Game((nextHud) => {
      setHud(nextHud);
    });
    gameRef.current = game;

    const mount = mountRef.current;
    if (mount) {
      game.attachContainer(mount);
    }

    const webglCanvas = game.view?.webglCanvas;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    const handleContextRestored = () => {
      if (mountRef.current && gameRef.current) {
        gameRef.current.attachContainer(mountRef.current);
      }
    };
    webglCanvas?.addEventListener('webglcontextlost', handleContextLost);
    webglCanvas?.addEventListener('webglcontextrestored', handleContextRestored);

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      game.startNewMatch();
    } else {
      document.body.dataset.state = 'title';
      setHud(game.getHUDState());
    }

    const handleResize = () => {
      if (mountRef.current && gameRef.current) {
        gameRef.current.resize(window.innerWidth, window.innerHeight);
      }
    };
    window.addEventListener('resize', handleResize);

    const handleKeyDown = (e: KeyboardEvent) => {
      const g = gameRef.current;
      if (!g) return;

      if (g.screenState === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          g.startNewMatch();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        g.togglePause();
        return;
      }

      if (e.code === 'KeyM') {
        e.preventDefault();
        g.toggleMute();
        return;
      }

      if (g.screenState !== 'playing') return;

      if (e.code === 'KeyR') {
        e.preventDefault();
        g.refreshShop();
      } else if (e.code === 'KeyF') {
        e.preventDefault();
        g.buyXp();
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (g.phase === 'PREP_PHASE') g.startCombatPhase();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
      webglCanvas?.removeEventListener('webglcontextlost', handleContextLost);
      webglCanvas?.removeEventListener('webglcontextrestored', handleContextRestored);
      game.detachContainer();
    };
  }, []);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const mount = mountRef.current;
    if (!mount) return { x: clientX, y: clientY };
    const rect = mount.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#090f1d]">
      {/* Isolated 3D WebGL + Overlay Mount */}
      <div
        ref={mountRef}
        onPointerDown={(e) => {
          const { x, y } = toCanvasCoords(e.clientX, e.clientY);
          gameRef.current?.handlePointerDown(x, y);
        }}
        onPointerMove={(e) => {
          const { x, y } = toCanvasCoords(e.clientX, e.clientY);
          gameRef.current?.handlePointerMove(x, y);
        }}
        onPointerUp={(e) => {
          const { x, y } = toCanvasCoords(e.clientX, e.clientY);
          gameRef.current?.handlePointerUp(x, y);
        }}
        onPointerCancel={() => {
          if (gameRef.current) gameRef.current.dragState = null;
        }}
        className="relative w-full h-full touch-none"
      />

      {hud?.screenState === 'title' && (
        <TitleOverlay
          selectedCommanderId={hud.selectedCommanderId}
          onSelectCommander={(id) => gameRef.current?.selectCommander(id)}
          onStart={() => gameRef.current?.startNewMatch()}
        />
      )}

      {hud && hud.screenState !== 'title' && (
        <>
          <GameHUD
            hud={hud}
            heroPortraits={heroPortraits}
            onBuyCard={(idx) => gameRef.current?.buyShopCard(idx)}
            onRefreshShop={() => gameRef.current?.refreshShop()}
            onBuyXp={() => gameRef.current?.buyXp()}
            onToggleLock={() => gameRef.current?.toggleShopLock()}
            onStartCombat={() => gameRef.current?.startCombatPhase()}
            onToggleSpeed={() => gameRef.current?.toggleCombatSpeed()}
            onToggleMute={() => gameRef.current?.toggleMute()}
            onTogglePause={() => gameRef.current?.togglePause()}
            onSellSelected={() => gameRef.current?.sellSelectedUnit()}
            onInspectRival={(id) => gameRef.current?.inspectRival(id)}
          />
          <Modals
            hud={hud}
            onPickBlessing={(id) => gameRef.current?.pickBlessing(id)}
            onResume={() => gameRef.current?.togglePause()}
            onRestart={() => gameRef.current?.startNewMatch()}
            onReturnTitle={() => gameRef.current?.returnToTitle()}
          />
        </>
      )}
    </main>
  );
}
