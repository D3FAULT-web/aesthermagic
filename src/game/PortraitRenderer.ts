import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CreatureMeshFactory } from './CreatureMeshFactory';
import { FACTION_COLORS, HERO_DATABASE } from './HeroData';
import {
  createContactShadowTexture,
  createNeutralDetailMap,
  createOrganicFurBarkTexture,
  createScaleBumpTexture,
} from './ProceduralTextures';
import { Faction } from './types';

const portraitCache: Record<string, string> = {};
let portraitsReady = false;

const FACTION_BACKDROP: Record<Faction, [string, string]> = {
  Cyborg: ['#123854', '#081322'],
  Infernal: ['#571c0f', '#180908'],
  Astral: ['#321e66', '#0c0b20'],
  Sylvan: ['#0f4732', '#071712'],
};

function drawBackdrop(ctx: CanvasRenderingContext2D, size: number, faction: Faction): void {
  const [inner, outer] = FACTION_BACKDROP[faction];
  const g = ctx.createRadialGradient(size * 0.5, size * 0.36, 8, size * 0.5, size * 0.52, size * 0.72);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Subtle rim halo behind creature bust
  const halo = ctx.createRadialGradient(size * 0.5, size * 0.42, 4, size * 0.5, size * 0.42, size * 0.46);
  halo.addColorStop(0, `${FACTION_COLORS[faction]}44`);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);
}

/**
 * Generates crisp studio-lit 3D portraits for all 20 Heroes once and caches them as PNG data URLs.
 * Immediately disposes temporary WebGL resources so only 1 persistent WebGL context runs during gameplay.
 */
export function generateAllHeroPortraits(): Record<string, string> {
  if (portraitsReady) {
    return portraitCache;
  }
  portraitsReady = true;

  const size = 168;
  let renderer: THREE.WebGLRenderer | null = null;
  let pmrem: THREE.PMREMGenerator | null = null;
  let envRT: THREE.WebGLRenderTarget | null = null;

  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(size, size, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.shadowMap.enabled = false;

    const scene = new THREE.Scene();
    pmrem = new THREE.PMREMGenerator(renderer);
    envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 1.05;

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.95);
    const key = new THREE.DirectionalLight(0xfff1d6, 2.5);
    key.position.set(2.4, 3.6, 3.2);
    const rim = new THREE.DirectionalLight(0x67e8f9, 1.85);
    rim.position.set(-2.6, 2.2, -2.5);
    scene.add(hemi, key, rim);

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 30);

    const organicBump = createOrganicFurBarkTexture(1);
    const scaleBump = createScaleBumpTexture(1);
    const contactShadow = createContactShadowTexture();
    const detailMaps = {
      organic: createNeutralDetailMap('organic', 1),
      scale: createNeutralDetailMap('scale', 1),
      metal: createNeutralDetailMap('metal', 1),
    };
    const factory = new CreatureMeshFactory(organicBump, contactShadow, scaleBump, detailMaps);

    const compCanvas = document.createElement('canvas');
    compCanvas.width = size;
    compCanvas.height = size;
    const compCtx = compCanvas.getContext('2d')!;

    const box = new THREE.Box3();
    const center = new THREE.Vector3();
    const boxSize = new THREE.Vector3();

    for (const def of HERO_DATABASE) {
      const { group, rig } = factory.createCreature(def, 1, 'player');
      // Hide floor ring/shadow disc inside close-up bust portraits
      rig.teamRing.visible = false;
      rig.bodyGroup.rotation.y = 0.42; // Flattering 3/4 portrait pose

      scene.add(group);
      group.updateMatrixWorld(true);

      box.setFromObject(rig.bodyGroup);
      box.getCenter(center);
      box.getSize(boxSize);

      const focusY = center.y + boxSize.y * 0.12;
      const radius = Math.max(boxSize.x, boxSize.y, boxSize.z) * 0.54;
      const dist = Math.max(1.25, radius / Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * 1.16);

      camera.position.set(center.x + dist * 0.14, focusY + dist * 0.18, center.z + dist);
      camera.lookAt(center.x, focusY, center.z);

      renderer.clear();
      renderer.render(scene, camera);

      drawBackdrop(compCtx, size, def.faction);
      compCtx.drawImage(renderer.domElement, 0, 0, size, size);
      portraitCache[def.id] = compCanvas.toDataURL('image/png');

      scene.remove(group);
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
    }

    factory.dispose();
    organicBump.dispose();
    scaleBump.dispose();
    contactShadow.dispose();
    detailMaps.organic.dispose();
    detailMaps.scale.dispose();
    detailMaps.metal.dispose();
  } catch {
    // Graceful fallback: cards fall back to stylized faction backdrop + SVG icon
  } finally {
    envRT?.dispose();
    pmrem?.dispose();
    if (renderer) {
      renderer.dispose();
      try {
        renderer.forceContextLoss();
      } catch {
        // ignore if unsupported
      }
    }
  }

  return portraitCache;
}

export function getHeroPortrait(heroId: string): string | undefined {
  return portraitCache[heroId];
}
