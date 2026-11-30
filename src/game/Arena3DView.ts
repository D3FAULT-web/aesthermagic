import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BENCH_SIZE, BOARD_COLS, BOARD_ROWS, PLAYER_ROW_MIN, PLAYER_ROW_MAX } from './BoardManager';
import { CombatEngine } from './CombatEngine';
import { CreatureAnimRig, CreatureMeshFactory } from './CreatureMeshFactory';
import { FACTION_COLORS } from './HeroData';
import {
  createCarvedStoneSlabPBR,
  createContactShadowTexture,
  createNeutralDetailMap,
  createOrganicFurBarkTexture,
  createScaleBumpTexture,
  createStoneBumpTexture,
  createStoneMarbleTilePBR,
  createWaterCausticsTexture,
  PBRTextureSet,
} from './ProceduralTextures';
import { CommanderId, DragState, GameScreenState, RoundPhase } from './types';
import { Unit } from './Unit';

export const TILE_SIZE = 1.38;
export const TILE_HALF = TILE_SIZE * 0.5;
const BENCH_SPACING = 1.12;
const BENCH_Z = (BOARD_ROWS * 0.5 + 0.72) * TILE_SIZE;
const SELL_ALTAR_POS = new THREE.Vector3(5.38, 0, BENCH_Z - 0.08);

interface VisualUnitEntry {
  uid: string;
  heroId: string;
  star: number;
  team: string;
  group: THREE.Group;
  rig: CreatureAnimRig;
  rotY: number;
}

export class Arena3DView {
  public readonly isSoftwareGl: boolean;
  public readonly webglCanvas: HTMLCanvasElement;
  public readonly overlayCanvas: HTMLCanvasElement;

  private container: HTMLElement;
  private overlayCtx: CanvasRenderingContext2D;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget;

  private stoneBumpTex: THREE.CanvasTexture;
  private organicBumpTex: THREE.CanvasTexture;
  private scaleBumpTex: THREE.CanvasTexture;
  private waterCausticsTex: THREE.CanvasTexture;
  private glowSpriteTex: THREE.CanvasTexture;
  private skyTex: THREE.CanvasTexture;
  private detailMaps: { organic: THREE.CanvasTexture; scale: THREE.CanvasTexture; metal: THREE.CanvasTexture };
  private pbrSets: PBRTextureSet[] = [];
  private contactShadowTex: THREE.CanvasTexture;
  private creatureFactory: CreatureMeshFactory;

  private unitVisuals = new Map<string, VisualUnitEntry>();
  private playerCmdRig: { id: CommanderId; group: THREE.Group; head: THREE.Object3D; staff: THREE.Object3D; cape: THREE.Object3D } | null = null;
  private enemyCmdRig: { id: CommanderId; group: THREE.Group; head: THREE.Object3D; staff: THREE.Object3D; cape: THREE.Object3D } | null = null;
  private brazierFlames: THREE.Object3D[] = [];
  private projectileMeshes = new Map<number, THREE.Mesh>();
  private ringMeshes = new Map<number, THREE.Mesh>();
  private slashMeshes = new Map<number, THREE.Mesh>();

  private particleInstanced: THREE.InstancedMesh;
  private particleCountMax = 280;

  private hoverTileMesh: THREE.Mesh;
  private selectedRingMesh: THREE.Mesh;
  private playerZoneHighlightGroup: THREE.Group;
  private sellAltarMesh: THREE.Mesh;
  private sellAltarRing: THREE.Mesh;

  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private _hitPoint = new THREE.Vector3();
  private _projVec = new THREE.Vector3();
  private _dummy = new THREE.Object3D();
  private _tmpColor = new THREE.Color();
  private _ndc = new THREE.Vector2();

  private width = 1280;
  private height = 800;
  private disposed = false;

  // Shared VFX geometries
  private projGeo = new THREE.SphereGeometry(0.14, 14, 12);
  private ringGeo = new THREE.RingGeometry(0.74, 1.0, 36);
  private slashGeo = new THREE.RingGeometry(0.45, 0.9, 22, 1, -0.8, 1.6);

  // Authentic Magic Chess: Go Go 2.5D Isometric-Tilt Camera Framing
  private camBasePos = new THREE.Vector3(0, 11.4, 13.7);
  private camBaseTarget = new THREE.Vector3(0, -0.22, 1.68);

  constructor(container: HTMLElement) {
    this.container = container;
    this.width = Math.max(1, container.clientWidth || window.innerWidth);
    this.height = Math.max(1, container.clientHeight || window.innerHeight);

    let isSoftware = false;
    try {
      const probe = document.createElement('canvas');
      const gl = (probe.getContext('webgl2') || probe.getContext('webgl')) as WebGLRenderingContext | null;
      if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
        isSoftware = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
      }
    } catch {
      isSoftware = false;
    }
    this.isSoftwareGl = isSoftware;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.webglCanvas = this.renderer.domElement;
    this.webglCanvas.dataset.testid = 'arena-canvas';
    this.webglCanvas.className = 'block w-full h-full touch-none';
    this.webglCanvas.style.position = 'absolute';
    this.webglCanvas.style.inset = '0';
    this.webglCanvas.style.width = '100%';
    this.webglCanvas.style.height = '100%';

    this.overlayCanvas = document.createElement('canvas');
    this.overlayCanvas.className = 'block w-full h-full pointer-events-none';
    this.overlayCanvas.style.position = 'absolute';
    this.overlayCanvas.style.inset = '0';
    this.overlayCanvas.style.width = '100%';
    this.overlayCanvas.style.height = '100%';
    this.overlayCtx = this.overlayCanvas.getContext('2d')!;

    this.container.appendChild(this.webglCanvas);
    this.container.appendChild(this.overlayCanvas);

    // Rich Atmospheric Twilight Sanctuary Sky & Soft Distance Mist
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a1628);
    this.scene.fog = new THREE.FogExp2(0x0d1b2f, 0.014);

    this.camera = new THREE.PerspectiveCamera(36, this.width / this.height, 0.5, 110);
    this.updateCameraFraming('playing');

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.95;

    const maxAniso = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    this.stoneBumpTex = createStoneBumpTexture(maxAniso);
    this.organicBumpTex = createOrganicFurBarkTexture(maxAniso);
    this.scaleBumpTex = createScaleBumpTexture(maxAniso);
    this.waterCausticsTex = createWaterCausticsTexture(maxAniso);
    this.glowSpriteTex = this.createGlowHaloTexture();
    this.contactShadowTex = createContactShadowTexture();
    this.skyTex = this.createTwilightSkyTexture();
    this.detailMaps = {
      organic: createNeutralDetailMap('organic', maxAniso),
      scale: createNeutralDetailMap('scale', maxAniso),
      metal: createNeutralDetailMap('metal', maxAniso),
    };
    this.creatureFactory = new CreatureMeshFactory(
      this.organicBumpTex,
      this.contactShadowTex,
      this.scaleBumpTex,
      this.detailMaps
    );

    // Panoramic Twilight Sanctuary Sky Dome
    const skyGeo = new THREE.SphereGeometry(68, 32, 20);
    const skyMat = new THREE.MeshBasicMaterial({ map: this.skyTex, side: THREE.BackSide, fog: false });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    this.setupLighting();

    const {
      hoverTile,
      selectedRing,
      playerZoneGroup,
      sellAltar,
      sellRing,
    } = this.buildSanctuaryArena();
    this.hoverTileMesh = hoverTile;
    this.selectedRingMesh = selectedRing;
    this.playerZoneHighlightGroup = playerZoneGroup;
    this.sellAltarMesh = sellAltar;
    this.sellAltarRing = sellRing;

    const pGeo = new THREE.SphereGeometry(0.085, 10, 8);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleInstanced = new THREE.InstancedMesh(pGeo, pMat, this.particleCountMax);
    this.particleInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleInstanced.count = 0;
    this.particleInstanced.frustumCulled = false;
    this.scene.add(this.particleInstanced);

    this.resize(this.width, this.height);
  }

  private createTwilightSkyTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, '#050c1a');
    grad.addColorStop(0.42, '#0f203d');
    grad.addColorStop(0.68, '#1a3554');
    grad.addColorStop(0.84, '#363b52');
    grad.addColorStop(1.0, '#0b1929');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createGlowHaloTexture(): THREE.CanvasTexture {
    const size = 128;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    g.addColorStop(0.0, 'rgba(255, 244, 214, 1.0)');
    g.addColorStop(0.28, 'rgba(251, 169, 60, 0.72)');
    g.addColorStop(0.65, 'rgba(234, 88, 12, 0.22)');
    g.addColorStop(1.0, 'rgba(234, 88, 12, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xb8d8ff, 0x1b2e44, 0.92);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff0d4, 2.35);
    key.position.set(10, 18, 9.5);
    key.castShadow = !this.isSoftwareGl;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 40;
    const frustum = 12;
    key.shadow.camera.left = -frustum;
    key.shadow.camera.right = frustum;
    key.shadow.camera.top = frustum;
    key.shadow.camera.bottom = -frustum;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.028;
    this.scene.add(key);

    // Cool sky-cyan rim light separating sculpted 3D silhouettes cleanly
    const rim = new THREE.DirectionalLight(0x67c8ff, 1.35);
    rim.position.set(-11, 9, -10.5);
    this.scene.add(rim);

    // Warm sanctuary lantern accent light over Player Raja & Front Bench
    const warmFill = new THREE.PointLight(0xfbbf24, 1.85, 24, 1.4);
    warmFill.position.set(-5.8, 3.6, 4.8);
    this.scene.add(warmFill);

    // Soft jade-azure accent bounce over Enemy Raja side
    const coolFill = new THREE.PointLight(0x38bdf8, 1.35, 22, 1.4);
    coolFill.position.set(6.2, 3.4, -3.2);
    this.scene.add(coolFill);
  }

  private buildSanctuaryArena() {
    const arenaGroup = new THREE.Group();
    this.scene.add(arenaGroup);
    const maxAniso = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());

    // 1. Shimmering Twilight Sanctuary Water Lagoon surrounding the elevated 2.5D arena
    const waterGeo = new THREE.CircleGeometry(48, 56);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhysicalMaterial({
      map: this.waterCausticsTex,
      roughness: 0.14,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      reflectivity: 0.9,
    });
    const waterPlane = new THREE.Mesh(waterGeo, waterMat);
    waterPlane.position.y = -0.58;
    waterPlane.receiveShadow = true;
    arenaGroup.add(waterPlane);

    // Outer submerged stone terrace & lower water steps
    const terracePbr = createCarvedStoneSlabPBR('#233245', maxAniso, 6, 5);
    this.pbrSets.push(terracePbr);
    const terraceGeo = new THREE.BoxGeometry(BOARD_COLS * TILE_SIZE + 3.8, 0.26, BOARD_ROWS * TILE_SIZE + 4.3);
    const terraceMat = new THREE.MeshStandardMaterial({
      map: terracePbr.map,
      bumpMap: terracePbr.bumpMap,
      bumpScale: 0.025,
      roughnessMap: terracePbr.roughnessMap,
      roughness: 0.68,
      metalness: 0.16,
    });
    const terrace = new THREE.Mesh(terraceGeo, terraceMat);
    terrace.position.set(0, -0.44, 0.75);
    terrace.receiveShadow = true;
    arenaGroup.add(terrace);

    // Main Elevated 2.5D Carved Stone Dais (frames chessboard & bench cleanly above water moat)
    const daisPbr = createCarvedStoneSlabPBR('#2b3b4e', maxAniso, 5, 4);
    this.pbrSets.push(daisPbr);
    const daisGeo = new THREE.BoxGeometry(BOARD_COLS * TILE_SIZE + 2.8, 0.36, BOARD_ROWS * TILE_SIZE + 3.4);
    const daisMat = new THREE.MeshStandardMaterial({
      map: daisPbr.map,
      bumpMap: daisPbr.bumpMap,
      bumpScale: 0.022,
      roughnessMap: daisPbr.roughnessMap,
      roughness: 0.62,
      metalness: 0.18,
    });
    const dais = new THREE.Mesh(daisGeo, daisMat);
    dais.position.set(0, -0.2, 0.72);
    dais.receiveShadow = true;
    arenaGroup.add(dais);

    // Stone Bridge Alcoves supporting Player & Enemy Raja Pedestals above the moat
    const alcoveGeo = new THREE.CylinderGeometry(1.18, 1.38, 0.36, 24);
    for (const [ax, az] of [[-6.45, 3.95], [6.45, -2.85]]) {
      const alcove = new THREE.Mesh(alcoveGeo, daisMat);
      alcove.position.set(ax, -0.2, az);
      alcove.receiveShadow = true;
      arenaGroup.add(alcove);
    }

    // Antique Brushed Gold Outer Moulding Framing the 2.5D Chessboard
    const goldTrimMat = new THREE.MeshPhysicalMaterial({
      color: 0xd49b38,
      roughness: 0.26,
      metalness: 0.88,
      clearcoat: 0.35,
    });
    const rimGeo = new THREE.BoxGeometry(BOARD_COLS * TILE_SIZE + 0.48, 0.15, BOARD_ROWS * TILE_SIZE + 0.48);
    const rim = new THREE.Mesh(rimGeo, goldTrimMat);
    rim.position.set(0, -0.055, 0);
    rim.receiveShadow = true;
    arenaGroup.add(rim);

    // Recessed Dark Obsidian Board Bed
    const bedGeo = new THREE.BoxGeometry(BOARD_COLS * TILE_SIZE + 0.22, 0.16, BOARD_ROWS * TILE_SIZE + 0.22);
    const bedMat = new THREE.MeshStandardMaterial({
      color: 0x0f1826,
      roughness: 0.45,
      metalness: 0.35,
    });
    const bed = new THREE.Mesh(bedGeo, bedMat);
    bed.position.set(0, -0.045, 0);
    bed.receiveShadow = true;
    arenaGroup.add(bed);

    // 2. Crisp 2.5D Magic Chess: Go Go 8x6 Beveled Jade & Amethyst Marble Tiles
    const tileGeo = new THREE.BoxGeometry(TILE_SIZE * 0.94, 0.11, TILE_SIZE * 0.94);
    const pLightPbr = createStoneMarbleTilePBR('#386673', '#234552', 'rgba(167, 243, 208, 0.18)', 0.45, maxAniso);
    const pDarkPbr = createStoneMarbleTilePBR('#21404f', '#152a36', 'rgba(110, 231, 183, 0.12)', 0.22, maxAniso);
    const eLightPbr = createStoneMarbleTilePBR('#4c416b', '#31294a', 'rgba(216, 180, 254, 0.16)', 0.35, maxAniso);
    const eDarkPbr = createStoneMarbleTilePBR('#2f2747', '#1d182e', 'rgba(167, 139, 250, 0.11)', 0.18, maxAniso);
    this.pbrSets.push(pLightPbr, pDarkPbr, eLightPbr, eDarkPbr);

    const makeTileMat = (pbr: PBRTextureSet) =>
      new THREE.MeshPhysicalMaterial({
        map: pbr.map,
        bumpMap: pbr.bumpMap,
        bumpScale: 0.015,
        roughnessMap: pbr.roughnessMap,
        roughness: 0.48,
        metalness: 0.1,
        clearcoat: 0.32,
        clearcoatRoughness: 0.24,
      });

    const playerLightMat = makeTileMat(pLightPbr);
    const playerDarkMat = makeTileMat(pDarkPbr);
    const enemyLightMat = makeTileMat(eLightPbr);
    const enemyDarkMat = makeTileMat(eDarkPbr);

    for (let r = 0; r < BOARD_ROWS; r++) {
      for (let c = 0; c < BOARD_COLS; c++) {
        const isLight = (r + c) % 2 === 0;
        const isEnemy = r < PLAYER_ROW_MIN;
        const mat = isEnemy
          ? isLight
            ? enemyLightMat
            : enemyDarkMat
          : isLight
          ? playerLightMat
          : playerDarkMat;
        const tile = new THREE.Mesh(tileGeo, mat);
        const pos = this.gridToWorld(c, r);
        tile.position.set(pos.x, -0.015, pos.z);
        tile.receiveShadow = true;
        arenaGroup.add(tile);
      }
    }

    // Center Luminous Golden Aether Divider separating Player & Rival halves
    const divGeo = new THREE.BoxGeometry(BOARD_COLS * TILE_SIZE + 0.18, 0.032, 0.052);
    const divMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.9,
      roughness: 0.22,
      metalness: 0.75,
    });
    const divider = new THREE.Mesh(divGeo, divMat);
    divider.position.set(0, 0.042, 0);
    arenaGroup.add(divider);

    // 3. Player Zone Deployment Highlights (when dragging)
    const playerZoneGroup = new THREE.Group();
    const zoneTileGeo = new THREE.PlaneGeometry(TILE_SIZE * 0.86, TILE_SIZE * 0.86);
    zoneTileGeo.rotateX(-Math.PI / 2);
    const zoneTileMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });
    for (let r = PLAYER_ROW_MIN; r <= PLAYER_ROW_MAX; r++) {
      for (let c = 0; c < BOARD_COLS; c++) {
        const m = new THREE.Mesh(zoneTileGeo, zoneTileMat);
        const p = this.gridToWorld(c, r);
        m.position.set(p.x, 0.046, p.z);
        playerZoneGroup.add(m);
      }
    }
    playerZoneGroup.visible = false;
    arenaGroup.add(playerZoneGroup);

    const hoverGeo = new THREE.RingGeometry(TILE_SIZE * 0.36, TILE_SIZE * 0.45, 4);
    hoverGeo.rotateX(-Math.PI / 2);
    hoverGeo.rotateY(Math.PI / 4);
    const hoverMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const hoverTile = new THREE.Mesh(hoverGeo, hoverMat);
    hoverTile.position.y = 0.056;
    hoverTile.visible = false;
    arenaGroup.add(hoverTile);

    const selGeo = new THREE.RingGeometry(0.46, 0.56, 36);
    selGeo.rotateX(-Math.PI / 2);
    const selMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const selectedRing = new THREE.Mesh(selGeo, selMat);
    selectedRing.position.y = 0.056;
    selectedRing.visible = false;
    arenaGroup.add(selectedRing);

    // 4. Eight Sculpted Jade & Gold Front Bench Pedestals
    const pedGeo = new THREE.CylinderGeometry(0.47, 0.53, 0.12, 24);
    const pedMat = new THREE.MeshPhysicalMaterial({
      color: 0x1b3347,
      roughness: 0.42,
      metalness: 0.32,
      clearcoat: 0.4,
    });
    const pedGoldGeo = new THREE.TorusGeometry(0.47, 0.022, 10, 28);
    pedGoldGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < BENCH_SIZE; i++) {
      const pos = this.benchSlotToWorld(i);
      const ped = new THREE.Mesh(pedGeo, pedMat);
      ped.position.set(pos.x, 0.01, pos.z);
      ped.receiveShadow = true;
      arenaGroup.add(ped);

      const trim = new THREE.Mesh(pedGoldGeo, goldTrimMat);
      trim.position.set(pos.x, 0.072, pos.z);
      arenaGroup.add(trim);
    }

    // 5. Right-Side Crimson/Gold Sell Altar
    const altarGeo = new THREE.CylinderGeometry(0.66, 0.76, 0.16, 24);
    const altarMat = new THREE.MeshStandardMaterial({
      color: 0x451a2b,
      roughness: 0.42,
      metalness: 0.42,
      emissive: 0x881337,
      emissiveIntensity: 0.3,
    });
    const sellAltar = new THREE.Mesh(altarGeo, altarMat);
    sellAltar.position.copy(SELL_ALTAR_POS);
    sellAltar.position.y = 0.03;
    sellAltar.receiveShadow = true;
    arenaGroup.add(sellAltar);

    const sellRingGeo = new THREE.RingGeometry(0.55, 0.64, 32);
    sellRingGeo.rotateX(-Math.PI / 2);
    const sellRingMat = new THREE.MeshBasicMaterial({
      color: 0xfb7185,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const sellRing = new THREE.Mesh(sellRingGeo, sellRingMat);
    sellRing.position.set(SELL_ALTAR_POS.x, 0.115, SELL_ALTAR_POS.z);
    arenaGroup.add(sellRing);

    // 5.5 Carved Royal Raja Pedestals with Gold Rim Trim
    const cmdPedGeo = new THREE.CylinderGeometry(0.76, 0.9, 0.24, 28);
    const cmdPedMat = new THREE.MeshPhysicalMaterial({
      map: daisPbr.map,
      roughness: 0.5,
      metalness: 0.28,
      clearcoat: 0.3,
    });
    const cmdTrimGeo = new THREE.TorusGeometry(0.77, 0.03, 12, 36);
    cmdTrimGeo.rotateX(Math.PI / 2);

    for (const [px, pz] of [[-6.45, 3.95], [6.45, -2.85]]) {
      const ped = new THREE.Mesh(cmdPedGeo, cmdPedMat);
      ped.position.set(px, 0.02, pz);
      ped.receiveShadow = true;
      const trim = new THREE.Mesh(cmdTrimGeo, goldTrimMat);
      trim.position.set(px, 0.145, pz);
      arenaGroup.add(ped, trim);
    }

    // 6. Carved Sanctuary Pillars & Luminous Lantern Braziers (smooth radial glow sprites)
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x2d3a4b,
      roughness: 0.65,
      metalness: 0.14,
      bumpMap: this.stoneBumpTex,
      bumpScale: 0.025,
    });

    const pillarSpots = [
      { x: -6.95, z: -4.95, h: 2.75, brazier: true },
      { x: 6.95, z: -4.95, h: 2.75, brazier: true },
      { x: -7.15, z: -0.2, h: 1.95, brazier: false },
      { x: 7.15, z: 0.9, h: 1.95, brazier: false },
      { x: -7.65, z: 5.35, h: 2.35, brazier: true },
      { x: 7.25, z: 5.25, h: 2.35, brazier: true },
    ];

    const colGeo = new THREE.CylinderGeometry(0.4, 0.48, 1, 24);
    const capGeo = new THREE.CylinderGeometry(0.56, 0.5, 0.22, 24);
    const bowlGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.22, 0.02),
        new THREE.Vector2(0.42, 0.16),
        new THREE.Vector2(0.48, 0.28),
        new THREE.Vector2(0.41, 0.28),
        new THREE.Vector2(0.24, 0.1),
        new THREE.Vector2(0.0, 0.08),
      ],
      24
    );
    const emberCoreGeo = new THREE.SphereGeometry(0.18, 16, 12);
    const emberCoreMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });

    for (const p of pillarSpots) {
      const base = new THREE.Mesh(capGeo, pillarMat);
      base.position.set(p.x, -0.26, p.z);
      arenaGroup.add(base);

      const shaft = new THREE.Mesh(colGeo, pillarMat);
      shaft.scale.y = p.h;
      shaft.position.set(p.x, p.h * 0.5 - 0.3, p.z);
      shaft.castShadow = !this.isSoftwareGl;
      shaft.receiveShadow = true;
      arenaGroup.add(shaft);

      const capital = new THREE.Mesh(capGeo, pillarMat);
      capital.scale.set(0.95, 0.85, 0.95);
      capital.position.set(p.x, p.h - 0.2, p.z);
      arenaGroup.add(capital);

      if (p.brazier) {
        const bowl = new THREE.Mesh(bowlGeo, goldTrimMat);
        bowl.position.set(p.x, p.h - 0.09, p.z);
        arenaGroup.add(bowl);

        const core = new THREE.Mesh(emberCoreGeo, emberCoreMat);
        core.position.set(p.x, p.h + 0.16, p.z);
        arenaGroup.add(core);

        const haloSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.glowSpriteTex,
            color: 0xfb923c,
            transparent: true,
            opacity: 0.92,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        haloSprite.position.set(p.x, p.h + 0.34, p.z);
        haloSprite.scale.set(1.25, 1.45, 1.25);
        haloSprite.userData.baseY = p.h + 0.34;
        arenaGroup.add(haloSprite);
        this.brazierFlames.push(haloSprite);
      }
    }

    // 7. Smooth Lush Sanctuary Canopy Trees & Sculpted River Boulders (zero low-poly facets)
    const barkMat = new THREE.MeshStandardMaterial({
      color: 0x453123,
      roughness: 0.84,
    });
    const foliageMat = new THREE.MeshPhysicalMaterial({
      color: 0x1d4d3a,
      roughness: 0.72,
      sheen: 0.75,
    });
    const foliageMossMat = new THREE.MeshPhysicalMaterial({
      color: 0x2a664b,
      roughness: 0.68,
      sheen: 0.8,
    });
    const treeSpots = [
      [-9.4, -4.6, 1.15],
      [9.5, -4.1, 1.25],
      [-9.8, 1.4, 1.05],
      [9.6, 2.2, 1.1],
      [-4.9, -7.5, 1.2],
      [5.1, -7.4, 1.25],
    ];
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 2.1, 16);
    const branchGeo = new THREE.CylinderGeometry(0.08, 0.14, 1.25, 12);
    const boughGeo = new THREE.SphereGeometry(0.76, 22, 16);
    const isletGeo = new THREE.CylinderGeometry(1.15, 1.4, 0.3, 18);

    for (const [tx, tz, ts] of treeSpots) {
      const islet = new THREE.Mesh(isletGeo, daisMat);
      islet.position.set(tx, -0.45, tz);
      islet.receiveShadow = true;
      arenaGroup.add(islet);

      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(trunkGeo, barkMat);
      trunk.position.y = 0.85;
      tree.add(trunk);

      const branchOffsets = [
        [-0.45, 1.75, 0.15, 0.52, 0.92],
        [0.48, 1.85, -0.1, -0.48, 0.88],
        [0.05, 2.15, 0.35, 0.12, 1.05],
        [-0.22, 2.35, -0.28, 0.25, 0.85],
      ];
      for (let b = 0; b < branchOffsets.length; b++) {
        const [bx, by, bz, rz, bs] = branchOffsets[b];
        const branch = new THREE.Mesh(branchGeo, barkMat);
        branch.position.set(bx * 0.5, by - 0.35, bz * 0.5);
        branch.rotation.z = rz;
        branch.rotation.x = bz * 0.8;
        tree.add(branch);

        const crown = new THREE.Mesh(boughGeo, b % 2 === 0 ? foliageMat : foliageMossMat);
        crown.scale.set(bs * 1.18, bs * 0.72, bs * 1.08);
        crown.position.set(bx, by + 0.18, bz);
        crown.castShadow = !this.isSoftwareGl;
        tree.add(crown);
      }

      const topCrown = new THREE.Mesh(boughGeo, foliageMossMat);
      topCrown.scale.set(1.12, 0.78, 1.12);
      topCrown.position.set(0, 2.65, 0);
      tree.add(topCrown);

      tree.position.set(tx, -0.34, tz);
      tree.scale.setScalar(ts);
      arenaGroup.add(tree);
    }

    const rockGeo = new THREE.SphereGeometry(0.55, 20, 14);
    const rockMat = new THREE.MeshStandardMaterial({
      map: daisPbr.map,
      bumpMap: this.stoneBumpTex,
      bumpScale: 0.03,
      roughness: 0.78,
    });
    for (const [rx, rz, rs] of [[-8.5, -2.2, 0.9], [8.6, -1.6, 1.0], [-7.2, -6.5, 1.1], [7.4, -6.4, 0.95]]) {
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.scale.set(rs * 1.35, rs * 0.62, rs * 1.1);
      rock.position.set(rx, -0.4, rz);
      rock.rotation.y = rx;
      arenaGroup.add(rock);
    }

    return {
      hoverTile,
      selectedRing,
      playerZoneGroup,
      sellAltar,
      sellRing,
    };
  }

  public gridToWorld(colNorm: number, rowNorm: number): THREE.Vector3 {
    const x = (colNorm - (BOARD_COLS - 1) * 0.5) * TILE_SIZE;
    const z = (rowNorm - (BOARD_ROWS - 1) * 0.5) * TILE_SIZE;
    return new THREE.Vector3(x, 0, z);
  }

  public benchSlotToWorld(benchIdx: number): THREE.Vector3 {
    const x = (benchIdx - (BENCH_SIZE - 1) * 0.5) * BENCH_SPACING - 0.12;
    return new THREE.Vector3(x, 0.07, BENCH_Z);
  }

  private raycastGround(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.webglCanvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this._ndc.set(x, y);
    this.raycaster.setFromCamera(this._ndc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this._hitPoint);
    return hit;
  }

  public screenToBoardTile(px: number, py: number): { col: number; row: number } | null {
    const rect = this.webglCanvas.getBoundingClientRect();
    const hit = this.raycastGround(rect.left + px, rect.top + py);
    if (!hit) return null;

    const colF = hit.x / TILE_SIZE + BOARD_COLS * 0.5;
    const rowF = hit.z / TILE_SIZE + BOARD_ROWS * 0.5;
    if (colF < 0 || colF >= BOARD_COLS || rowF < 0 || rowF >= BOARD_ROWS) return null;
    return {
      col: Math.floor(colF),
      row: Math.floor(rowF),
    };
  }

  public screenToBenchSlot(px: number, py: number): number | null {
    const rect = this.webglCanvas.getBoundingClientRect();
    const hit = this.raycastGround(rect.left + px, rect.top + py);
    if (!hit) return null;

    for (let i = 0; i < BENCH_SIZE; i++) {
      const p = this.benchSlotToWorld(i);
      if (Math.hypot(hit.x - p.x, hit.z - p.z) <= 0.62) {
        return i;
      }
    }
    return null;
  }

  public isInsideSellZone(px: number, py: number): boolean {
    const rect = this.webglCanvas.getBoundingClientRect();
    const hit = this.raycastGround(rect.left + px, rect.top + py);
    if (!hit) return false;
    return Math.hypot(hit.x - SELL_ALTAR_POS.x, hit.z - SELL_ALTAR_POS.z) <= 1.05;
  }

  public pickUnitAtScreen(px: number, py: number, units: Unit[]): Unit | null {
    const rect = this.webglCanvas.getBoundingClientRect();
    const x = (px / Math.max(1, rect.width)) * 2 - 1;
    const y = -(py / Math.max(1, rect.height)) * 2 + 1;
    this._ndc.set(x, y);
    this.raycaster.setFromCamera(this._ndc, this.camera);

    const targets: THREE.Object3D[] = [];
    const objToUnit = new Map<THREE.Object3D, Unit>();
    for (const u of units) {
      if (!u.alive) continue;
      const entry = this.unitVisuals.get(u.uid);
      if (entry) {
        targets.push(entry.group);
        objToUnit.set(entry.group, u);
      }
    }
    if (targets.length === 0) return null;

    const hits = this.raycaster.intersectObjects(targets, true);
    if (hits.length > 0) {
      let cur: THREE.Object3D | null = hits[0].object;
      while (cur) {
        const found = objToUnit.get(cur);
        if (found) return found;
        cur = cur.parent;
      }
    }
    return null;
  }

  private updateCameraFraming(screenState: GameScreenState, shakeTrauma: number = 0): void {
    const aspect = Math.max(0.6, this.width / Math.max(1, this.height));
    const pullBack = Math.max(1.0, 1.5 / aspect);
    const xShift = screenState === 'title' && this.width >= 1024 ? -2.7 : 0;

    this.camera.position.set(
      this.camBasePos.x + xShift,
      this.camBasePos.y * pullBack,
      this.camBasePos.z * pullBack
    );
    this.camera.lookAt(
      this.camBaseTarget.x + xShift * 0.72,
      this.camBaseTarget.y,
      this.camBaseTarget.z - (screenState === 'title' ? 0.55 : 0)
    );

    if (shakeTrauma > 0.005) {
      const mag = shakeTrauma * shakeTrauma * 0.35;
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag * 0.6;
    }
  }

  public resize(width: number, height: number): void {
    if (this.disposed) return;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);

    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.width, this.height, false);

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.overlayCanvas.width = Math.max(1, Math.floor(this.width * dpr));
    this.overlayCanvas.height = Math.max(1, Math.floor(this.height * dpr));
    this.overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public afterDraw(callback: () => void): void {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (sync) {
        gl.flush();
        const poll = () => {
          if (this.disposed) {
            gl.deleteSync(sync);
            return;
          }
          const status = gl.clientWaitSync(sync, 0, 0);
          if (status === gl.CONDITION_SATISFIED || status === gl.ALREADY_SIGNALED || status === gl.WAIT_FAILED) {
            gl.deleteSync(sync);
            setTimeout(() => {
              if (!this.disposed) callback();
            }, 80);
          } else {
            setTimeout(poll, 5);
          }
        };
        setTimeout(poll, 5);
        return;
      }
    }
    setTimeout(() => {
      if (!this.disposed) callback();
    }, 80);
  }

  private syncCommanders(
    time: number,
    screenState: GameScreenState,
    selectedCommanderId: CommanderId,
    enemyCommanderId: CommanderId | null
  ): void {
    if (!this.playerCmdRig || this.playerCmdRig.id !== selectedCommanderId) {
      if (this.playerCmdRig) {
        this.scene.remove(this.playerCmdRig.group);
        this.disposeGroupMaterials(this.playerCmdRig.group);
      }
      const built = this.creatureFactory.createCommanderMesh(selectedCommanderId, 'player');
      this.playerCmdRig = { id: selectedCommanderId, ...built };
      this.scene.add(this.playerCmdRig.group);
    }

    if (screenState === 'title') {
      this.playerCmdRig.group.position.set(1.35, 0.08, 4.65);
      this.playerCmdRig.group.scale.setScalar(1.42);
      this.playerCmdRig.group.rotation.y = -0.28;
    } else {
      this.playerCmdRig.group.position.set(-6.45, 0.14, 3.95);
      this.playerCmdRig.group.scale.setScalar(1.12);
      this.playerCmdRig.group.rotation.y = Math.PI * 0.78;
    }
    this.playerCmdRig.head.rotation.y = Math.sin(time * 1.4) * 0.14;
    this.playerCmdRig.staff.position.y = 0.85 + Math.sin(time * 2.6) * 0.06;

    if (screenState !== 'title' && enemyCommanderId) {
      if (!this.enemyCmdRig || this.enemyCmdRig.id !== enemyCommanderId) {
        if (this.enemyCmdRig) {
          this.scene.remove(this.enemyCmdRig.group);
          this.disposeGroupMaterials(this.enemyCmdRig.group);
        }
        const built = this.creatureFactory.createCommanderMesh(enemyCommanderId, 'enemy');
        this.enemyCmdRig = { id: enemyCommanderId, ...built };
        this.scene.add(this.enemyCmdRig.group);
      }
      this.enemyCmdRig.group.visible = true;
      this.enemyCmdRig.group.position.set(6.45, 0.14, -2.85);
      this.enemyCmdRig.group.scale.setScalar(1.1);
      this.enemyCmdRig.group.rotation.y = -Math.PI * 0.28;
      this.enemyCmdRig.head.rotation.y = Math.sin(time * 1.6 + 1.2) * 0.14;
      this.enemyCmdRig.staff.position.y = 0.85 + Math.sin(time * 2.6 + 1.0) * 0.06;
    } else if (this.enemyCmdRig) {
      this.enemyCmdRig.group.visible = false;
    }
  }

  public render(
    time: number,
    screenState: GameScreenState,
    phase: RoundPhase,
    playerUnits: Unit[],
    enemyUnits: Unit[],
    combatEngine: CombatEngine,
    dragState: DragState | null,
    selectedUid: string | null,
    titleShowcaseUnits: Unit[],
    selectedCommanderId: CommanderId = 'aurelius',
    enemyCommanderId: CommanderId | null = null
  ): void {
    if (this.disposed) return;

    this.updateCameraFraming(screenState, combatEngine.shakeTrauma);
    this.syncCommanders(time, screenState, selectedCommanderId, enemyCommanderId);

    // Subtle water caustic drift + brazier lantern shimmer
    this.waterCausticsTex.offset.x = (time * 0.008) % 1;
    this.waterCausticsTex.offset.y = (time * 0.005) % 1;

    for (let i = 0; i < this.brazierFlames.length; i++) {
      const f = this.brazierFlames[i];
      const baseY = (f.userData.baseY as number) ?? f.position.y;
      const pulse = 1.22 + Math.sin(time * 7.5 + i * 2.1) * 0.14;
      f.scale.set(pulse, pulse * 1.15, pulse);
      f.position.y = baseY + Math.sin(time * 6 + i) * 0.025;
    }

    const unitsToRender: Unit[] = [];
    if (screenState === 'title') {
      for (const u of titleShowcaseUnits) unitsToRender.push(u);
    } else if (phase === 'COMBAT_PHASE' || phase === 'ROUND_END') {
      for (const u of combatEngine.activeUnits) {
        if (u.alive || u.deathTimer > 0) unitsToRender.push(u);
      }
      for (const u of playerUnits) {
        if (u.benchIdx >= 0) unitsToRender.push(u);
      }
    } else {
      for (const u of playerUnits) unitsToRender.push(u);
      for (const u of enemyUnits) unitsToRender.push(u);
    }

    const activeUids = new Set<string>();
    for (const u of unitsToRender) {
      activeUids.add(u.uid);
      this.syncUnitVisual(u, time, dragState, unitsToRender);
    }

    for (const [uid, entry] of this.unitVisuals.entries()) {
      if (!activeUids.has(uid)) {
        this.scene.remove(entry.group);
        this.disposeGroupMaterials(entry.group);
        this.unitVisuals.delete(uid);
      }
    }

    const isDragging = !!dragState && screenState !== 'title';
    this.playerZoneHighlightGroup.visible = isDragging;

    if (isDragging && dragState.hoverBoardTile && dragState.hoverBoardTile.row >= PLAYER_ROW_MIN) {
      const p = this.gridToWorld(dragState.hoverBoardTile.col, dragState.hoverBoardTile.row);
      this.hoverTileMesh.position.set(p.x, 0.056, p.z);
      this.hoverTileMesh.visible = true;
    } else {
      this.hoverTileMesh.visible = false;
    }

    const selUnit = selectedUid ? unitsToRender.find((u) => u.uid === selectedUid && u.alive) : undefined;
    if (selUnit && (!dragState || dragState.unitId !== selUnit.uid)) {
      const wp =
        selUnit.benchIdx >= 0
          ? this.benchSlotToWorld(selUnit.benchIdx)
          : this.gridToWorld(selUnit.visualX, selUnit.visualY);
      this.selectedRingMesh.position.set(wp.x, 0.06, wp.z);
      this.selectedRingMesh.visible = true;
      this.selectedRingMesh.rotation.z = time * 1.6;
    } else {
      this.selectedRingMesh.visible = false;
    }

    const altarMat = this.sellAltarMesh.material as THREE.MeshStandardMaterial;
    const sellRingMat = this.sellAltarRing.material as THREE.MeshBasicMaterial;
    if (isDragging && dragState.hoverSellZone) {
      altarMat.emissive.setHex(0x10b981);
      altarMat.emissiveIntensity = 1.4;
      sellRingMat.color.setHex(0x34d399);
      sellRingMat.opacity = 0.95;
    } else if (isDragging) {
      altarMat.emissive.setHex(0xf43f5e);
      altarMat.emissiveIntensity = 0.75 + Math.sin(time * 5) * 0.25;
      sellRingMat.color.setHex(0xfb7185);
      sellRingMat.opacity = 0.85;
    } else {
      altarMat.emissive.setHex(0x881337);
      altarMat.emissiveIntensity = 0.3;
      sellRingMat.color.setHex(0xfb7185);
      sellRingMat.opacity = 0.42;
    }

    this.syncVfx(combatEngine);
    this.renderer.render(this.scene, this.camera);
    this.renderOverlay(screenState, unitsToRender, combatEngine, dragState, playerUnits);
  }

  private syncUnitVisual(
    u: Unit,
    time: number,
    dragState: DragState | null,
    allUnits: Unit[]
  ): void {
    let entry = this.unitVisuals.get(u.uid);
    if (!entry || entry.star !== u.star || entry.heroId !== u.def.id || entry.team !== u.team) {
      if (entry) {
        this.scene.remove(entry.group);
        this.disposeGroupMaterials(entry.group);
      }
      const created = this.creatureFactory.createCreature(u.def, u.star, u.team);
      entry = {
        uid: u.uid,
        heroId: u.def.id,
        star: u.star,
        team: u.team,
        group: created.group,
        rig: created.rig,
        rotY: u.team === 'player' ? Math.PI : 0,
      };
      this.scene.add(entry.group);
      this.unitVisuals.set(u.uid, entry);
    }

    const { group, rig } = entry;
    const isDragged = dragState?.unitId === u.uid;

    let worldPos: THREE.Vector3;
    if (isDragged && dragState) {
      const rect = this.webglCanvas.getBoundingClientRect();
      const hit = this.raycastGround(rect.left + dragState.pointerX, rect.top + dragState.pointerY);
      worldPos = hit ? hit.clone() : this.gridToWorld(u.visualX, u.visualY);
      worldPos.y = 0.65;
    } else if (u.benchIdx >= 0) {
      worldPos = this.benchSlotToWorld(u.benchIdx);
    } else {
      worldPos = this.gridToWorld(u.visualX, u.visualY);
      worldPos.y = 0.04;
    }

    if (u.leapTimer > 0) {
      const t = 1 - u.leapTimer / 0.36;
      worldPos.y += Math.sin(t * Math.PI) * 2.2;
    }

    group.position.copy(worldPos);

    let desiredRotY = u.team === 'player' ? Math.PI : 0;
    if (u.alive && u.benchIdx < 0) {
      let nearest: Unit | undefined;
      let bestD = Infinity;
      for (const other of allUnits) {
        if (!other.alive || other.team === u.team || other.benchIdx >= 0) continue;
        const d = Math.hypot(other.visualX - u.visualX, other.visualY - u.visualY);
        if (d < bestD) {
          bestD = d;
          nearest = other;
        }
      }
      if (nearest) {
        const targetPos = this.gridToWorld(nearest.visualX, nearest.visualY);
        desiredRotY = Math.atan2(targetPos.x - worldPos.x, targetPos.z - worldPos.z);
      }
    }

    let diff = desiredRotY - entry.rotY;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    entry.rotY += diff * 0.22;
    rig.bodyGroup.rotation.y = entry.rotY;

    const baseScale = u.getScaleFactor();
    if (!u.alive) {
      const deathRatio = Math.max(0, u.deathTimer / 0.35);
      group.scale.setScalar(baseScale * deathRatio);
      rig.bodyGroup.rotation.x = -(1 - deathRatio) * 1.4;
      return;
    }
    group.scale.setScalar(isDragged ? baseScale * 1.12 : baseScale);
    rig.bodyGroup.rotation.x = 0;

    const seed = u.uid.charCodeAt(2) || 1;
    const isMoving = u.benchIdx < 0 && (Math.abs(u.col - u.visualX) > 0.05 || Math.abs(u.row - u.visualY) > 0.05);
    const breath = Math.sin(time * 3.1 + seed) * 0.03;
    const stride = isMoving ? Math.sin(time * 14 + seed) : 0;

    let lungeZ = 0;
    if (u.attackAnimTimer > 0) {
      const ap = 1 - u.attackAnimTimer / 0.22;
      lungeZ = Math.sin(ap * Math.PI) * 0.32;
    }

    rig.bodyGroup.position.set(
      Math.sin(entry.rotY) * lungeZ,
      breath + Math.abs(stride) * 0.06,
      Math.cos(entry.rotY) * lungeZ
    );

    if (rig.head) {
      rig.head.rotation.y = Math.sin(time * 1.8 + seed) * 0.14;
      rig.head.rotation.x = u.stunTimer > 0 ? Math.sin(time * 18) * 0.28 : Math.sin(time * 2.5 + seed) * 0.06;
    }
    if (rig.wings) {
      const flapSpeed = u.leapTimer > 0 || u.attackAnimTimer > 0 ? 18 : 5.5;
      const flap = Math.sin(time * flapSpeed + seed) * 0.38;
      if (rig.wings[0]) rig.wings[0].rotation.z = 0.2 + flap;
      if (rig.wings[1]) rig.wings[1].rotation.z = -0.2 - flap;
    }
    if (rig.tail) {
      rig.tail.rotation.y = Math.sin(time * 4.5 + seed) * 0.28;
    }
    if (rig.petals) {
      for (let i = 0; i < rig.petals.length; i++) {
        rig.petals[i].rotation.z = Math.sin(time * 2.6 + i + seed) * 0.12;
      }
    }
    if (rig.legs) {
      for (let i = 0; i < rig.legs.length; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        rig.legs[i].rotation.x = stride * 0.45 * dir;
      }
    }
    if (rig.starHalo) {
      rig.starHalo.rotation.z = time * 1.4;
    }

    if (u.hitFlashTimer > 0) {
      for (const m of rig.flashMaterials) {
        m.emissive.setHex(0xffffff);
        m.emissiveIntensity = 1.1;
      }
    } else if (u.castFlashTimer > 0) {
      for (const m of rig.flashMaterials) {
        m.emissive.set(FACTION_COLORS[u.def.faction]);
        m.emissiveIntensity = 0.9;
      }
    } else {
      for (let i = 0; i < rig.flashMaterials.length; i++) {
        rig.flashMaterials[i].emissive.copy(rig.baseEmissiveColors[i]);
        rig.flashMaterials[i].emissiveIntensity = 1.0;
      }
    }
  }

  private syncVfx(combatEngine: CombatEngine): void {
    const activeProjIds = new Set<number>();
    for (const p of combatEngine.projectiles) {
      if (p.progress < 0) continue;
      activeProjIds.add(p.id);
      let mesh = this.projectileMeshes.get(p.id);
      if (!mesh) {
        const mat = new THREE.MeshBasicMaterial({ color: p.color });
        mesh = new THREE.Mesh(this.projGeo, mat);
        const s = (p.radius / 5.0) * (p.isSkill ? 1.45 : 1.0);
        mesh.scale.setScalar(s);
        this.scene.add(mesh);
        this.projectileMeshes.set(p.id, mesh);
      }
      const wp = this.gridToWorld(p.x, p.y);
      mesh.position.set(wp.x, 0.78 + Math.sin(p.progress * Math.PI) * 0.42, wp.z);
    }
    for (const [id, mesh] of this.projectileMeshes.entries()) {
      if (!activeProjIds.has(id)) {
        this.scene.remove(mesh);
        (mesh.material as THREE.Material).dispose();
        this.projectileMeshes.delete(id);
      }
    }

    const activeRingIds = new Set<number>();
    for (const r of combatEngine.vfxRings) {
      activeRingIds.add(r.id);
      let mesh = this.ringMeshes.get(r.id);
      if (!mesh) {
        const mat = new THREE.MeshBasicMaterial({
          color: r.color,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        mesh = new THREE.Mesh(this.ringGeo, mat);
        mesh.rotation.x = -Math.PI / 2;
        this.scene.add(mesh);
        this.ringMeshes.set(r.id, mesh);
      }
      const wp = this.gridToWorld(r.x, r.y);
      mesh.position.set(wp.x, 0.08, wp.z);
      const radWorld = r.radius * TILE_SIZE;
      mesh.scale.setScalar(Math.max(0.05, radWorld));
      (mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, r.life / r.maxLife) * 0.85;
    }
    for (const [id, mesh] of this.ringMeshes.entries()) {
      if (!activeRingIds.has(id)) {
        this.scene.remove(mesh);
        (mesh.material as THREE.Material).dispose();
        this.ringMeshes.delete(id);
      }
    }

    const activeSlashIds = new Set<number>();
    for (const s of combatEngine.slashes) {
      activeSlashIds.add(s.id);
      let mesh = this.slashMeshes.get(s.id);
      if (!mesh) {
        const mat = new THREE.MeshBasicMaterial({
          color: s.color,
          transparent: true,
          opacity: 0.95,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        mesh = new THREE.Mesh(this.slashGeo, mat);
        mesh.rotation.x = -Math.PI / 2;
        this.scene.add(mesh);
        this.slashMeshes.set(s.id, mesh);
      }
      const wp = this.gridToWorld(s.x, s.y);
      mesh.position.set(wp.x, 0.72, wp.z);
      mesh.rotation.z = -s.angle;
      mesh.scale.setScalar(s.length);
      (mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, s.life / s.maxLife);
    }
    for (const [id, mesh] of this.slashMeshes.entries()) {
      if (!activeSlashIds.has(id)) {
        this.scene.remove(mesh);
        (mesh.material as THREE.Material).dispose();
        this.slashMeshes.delete(id);
      }
    }

    let count = 0;
    for (const p of combatEngine.particles) {
      if (!p.active || count >= this.particleCountMax) continue;
      const wp = this.gridToWorld(p.x, p.y);
      const t = Math.max(0, p.life / p.maxLife);
      this._dummy.position.set(wp.x, 0.45 + Math.sin(t * Math.PI) * 0.75, wp.z);
      this._dummy.scale.setScalar(Math.max(0.05, (p.size / 3.5) * t));
      this._dummy.updateMatrix();
      this.particleInstanced.setMatrixAt(count, this._dummy.matrix);
      this._tmpColor.set(p.color);
      this.particleInstanced.setColorAt(count, this._tmpColor);
      count++;
    }
    this.particleInstanced.count = count;
    if (count > 0) {
      this.particleInstanced.instanceMatrix.needsUpdate = true;
      if (this.particleInstanced.instanceColor) {
        this.particleInstanced.instanceColor.needsUpdate = true;
      }
    }
  }

  private renderOverlay(
    screenState: GameScreenState,
    unitsToRender: Unit[],
    combatEngine: CombatEngine,
    dragState: DragState | null,
    playerUnits: Unit[]
  ): void {
    const ctx = this.overlayCtx;
    ctx.clearRect(0, 0, this.width, this.height);

    if (screenState === 'title') {
      for (const u of unitsToRender) {
        const entry = this.unitVisuals.get(u.uid);
        if (!entry) continue;
        const scr = this.projectToScreen(
          entry.group.position.x,
          entry.group.position.y + (entry.rig.baseHeight * u.getScaleFactor() + 0.25),
          entry.group.position.z
        );
        if (!scr) continue;
        this.drawUnitOverheadBar(ctx, u, scr.x, scr.y, false);
      }
      return;
    }

    if (dragState) {
      const draggedUnit = playerUnits.find((u) => u.uid === dragState.unitId);
      if (draggedUnit) {
        const scr = this.projectToScreen(SELL_ALTAR_POS.x, 0.85, SELL_ALTAR_POS.z);
        if (scr) {
          ctx.save();
          ctx.fillStyle = dragState.hoverSellZone ? '#052e16' : '#1f0b14';
          ctx.strokeStyle = dragState.hoverSellZone ? '#34d399' : '#fb7185';
          ctx.lineWidth = 2;
          const bw = 112;
          const bh = 38;
          this.roundRect(ctx, scr.x - bw / 2, scr.y - bh / 2, bw, bh, 8);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 12px "Outfit", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`SELL +${draggedUnit.getSellValue()}G`, scr.x, scr.y);
          ctx.restore();
        }
      }
    }

    for (const u of unitsToRender) {
      if (!u.alive) continue;
      const entry = this.unitVisuals.get(u.uid);
      if (!entry) continue;
      const headHeight = entry.rig.baseHeight * u.getScaleFactor() + 0.24;
      const scr = this.projectToScreen(
        entry.group.position.x,
        entry.group.position.y + headHeight,
        entry.group.position.z
      );
      if (!scr) continue;
      this.drawUnitOverheadBar(ctx, u, scr.x, scr.y, true);
    }

    for (const ft of combatEngine.floatingTexts) {
      const wp = this.gridToWorld(ft.x, ft.y);
      const lifeRatio = Math.max(0, ft.life / ft.maxLife);
      const lift = (1 - lifeRatio) * 1.15;
      const scr = this.projectToScreen(wp.x, 1.35 + lift, wp.z);
      if (!scr) continue;

      ctx.save();
      ctx.globalAlpha = Math.min(1, lifeRatio * 1.5);
      const px = Math.round(14 * ft.scale);
      ctx.font = `bold ${px}px "Outfit", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(7, 10, 18, 0.92)';
      ctx.strokeText(ft.text, scr.x, scr.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, scr.x, scr.y);
      ctx.restore();
    }
  }

  private drawUnitOverheadBar(
    ctx: CanvasRenderingContext2D,
    u: Unit,
    sx: number,
    sy: number,
    showMana: boolean
  ): void {
    const barW = 54 + (u.star - 1) * 7;
    const hpH = 6;
    const manaH = showMana ? 3 : 0;
    const bx = Math.round(sx - barW / 2);
    const by = Math.round(sy);

    const starText = '★'.repeat(u.star);
    ctx.save();
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(5, 8, 16, 0.9)';
    ctx.strokeText(starText, sx, by - 2);
    ctx.fillStyle = u.star === 3 ? '#fbbf24' : u.star === 2 ? '#e2e8f0' : '#cbd5e1';
    ctx.fillText(starText, sx, by - 2);

    ctx.fillStyle = 'rgba(8, 12, 22, 0.88)';
    ctx.fillRect(bx - 1, by - 1, barW + 2, hpH + manaH + 3);

    const totalPool = Math.max(u.maxHp, u.hp + u.shield);
    const hpFill = Math.max(0, Math.min(1, u.hp / totalPool));
    const shieldFill = Math.max(0, Math.min(1 - hpFill, u.shield / totalPool));

    ctx.fillStyle =
      u.team === 'player' ? '#10b981' : u.def.isCreep ? '#84cc16' : '#f43f5e';
    ctx.fillRect(bx, by, barW * hpFill, hpH);

    if (shieldFill > 0) {
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(bx + barW * hpFill, by, barW * shieldFill, hpH);
    }

    if (showMana) {
      const manaFill = Math.max(0, Math.min(1, u.mana / Math.max(1, u.manaMax)));
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(bx, by + hpH + 1, barW * manaFill, manaH);
    }

    if (u.stunTimer > 0) {
      ctx.font = 'bold 9px sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.textBaseline = 'bottom';
      ctx.fillText('STUN', sx, by - 14);
    }

    ctx.restore();
  }

  private projectToScreen(wx: number, wy: number, wz: number): { x: number; y: number } | null {
    this._projVec.set(wx, wy, wz).project(this.camera);
    if (this._projVec.z < -1 || this._projVec.z > 1) return null;
    return {
      x: (this._projVec.x * 0.5 + 0.5) * this.width,
      y: (-this._projVec.y * 0.5 + 0.5) * this.height,
    };
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  private disposeGroupMaterials(group: THREE.Object3D): void {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (Array.isArray(obj.material)) {
          for (const m of obj.material) m.dispose();
        } else if (obj.material) {
          obj.material.dispose();
        }
      }
    });
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    for (const entry of this.unitVisuals.values()) {
      this.scene.remove(entry.group);
      this.disposeGroupMaterials(entry.group);
    }
    this.unitVisuals.clear();

    for (const m of this.projectileMeshes.values()) {
      this.scene.remove(m);
      (m.material as THREE.Material).dispose();
    }
    this.projectileMeshes.clear();

    for (const m of this.ringMeshes.values()) {
      this.scene.remove(m);
      (m.material as THREE.Material).dispose();
    }
    this.ringMeshes.clear();

    for (const m of this.slashMeshes.values()) {
      this.scene.remove(m);
      (m.material as THREE.Material).dispose();
    }
    this.slashMeshes.clear();

    if (this.playerCmdRig) {
      this.scene.remove(this.playerCmdRig.group);
      this.disposeGroupMaterials(this.playerCmdRig.group);
      this.playerCmdRig = null;
    }
    if (this.enemyCmdRig) {
      this.scene.remove(this.enemyCmdRig.group);
      this.disposeGroupMaterials(this.enemyCmdRig.group);
      this.enemyCmdRig = null;
    }

    this.projGeo.dispose();
    this.ringGeo.dispose();
    this.slashGeo.dispose();

    this.creatureFactory.dispose();
    this.stoneBumpTex.dispose();
    this.organicBumpTex.dispose();
    this.scaleBumpTex.dispose();
    this.waterCausticsTex.dispose();
    this.glowSpriteTex.dispose();
    this.skyTex.dispose();
    this.detailMaps.organic.dispose();
    this.detailMaps.scale.dispose();
    this.detailMaps.metal.dispose();
    for (const pbr of this.pbrSets) {
      pbr.map.dispose();
      pbr.bumpMap.dispose();
      pbr.roughnessMap.dispose();
    }
    this.pbrSets = [];
    this.contactShadowTex.dispose();
    this.envRenderTarget.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();

    this.webglCanvas.remove();
    this.overlayCanvas.remove();
  }
}
