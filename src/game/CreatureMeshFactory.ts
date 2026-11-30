import * as THREE from 'three';
import { FACTION_COLORS } from './HeroData';
import { CommanderId, HeroDefinition, StarLevel, Team } from './types';

export interface CreatureAnimRig {
  bodyGroup: THREE.Group;
  head?: THREE.Object3D;
  wings?: THREE.Object3D[];
  tail?: THREE.Object3D;
  petals?: THREE.Object3D[];
  legs?: THREE.Object3D[];
  starHalo?: THREE.Object3D;
  teamRing: THREE.Mesh;
  flashMaterials: THREE.MeshStandardMaterial[];
  baseEmissiveColors: THREE.Color[];
  baseHeight: number;
}

export interface CreatureDetailMaps {
  organic: THREE.Texture;
  scale: THREE.Texture;
  metal: THREE.Texture;
}

export class CreatureMeshFactory {
  private organicBump: THREE.Texture;
  private scaleBump: THREE.Texture;
  private contactShadowTex: THREE.Texture;
  private detailMaps?: CreatureDetailMaps;
  private sharedGeoCache = new Map<string, THREE.BufferGeometry>();

  constructor(
    organicBump: THREE.Texture,
    contactShadowTex: THREE.Texture,
    scaleBump?: THREE.Texture,
    detailMaps?: CreatureDetailMaps
  ) {
    this.organicBump = organicBump;
    this.scaleBump = scaleBump ?? organicBump;
    this.contactShadowTex = contactShadowTex;
    this.detailMaps = detailMaps;
  }

  private geo<T extends THREE.BufferGeometry>(key: string, create: () => T): T {
    let g = this.sharedGeoCache.get(key) as T | undefined;
    if (!g) {
      g = create();
      this.sharedGeoCache.set(key, g);
    }
    return g;
  }

  /**
   * Smooth organic tube geometry from 3D spline points (necks, horns, tails, antlers, serpent coils)
   */
  private splineGeo(key: string, pts: [number, number, number][], radius: number, tubularSegs = 22, radialSegs = 12): THREE.TubeGeometry {
    return this.geo(key, () => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      return new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
    });
  }

  /**
   * Smooth sculpted tapered tube (tapers radius smoothly along spline from startRadius to endRadius)
   */
  private taperedSplineGeo(
    key: string,
    pts: [number, number, number][],
    rStart: number,
    rEnd: number,
    tubularSegs = 24,
    radialSegs = 14
  ): THREE.BufferGeometry {
    return this.geo(key, () => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      const frames = curve.computeFrenetFrames(tubularSegs, false);
      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];

      for (let i = 0; i <= tubularSegs; i++) {
        const t = i / tubularSegs;
        const p = curve.getPointAt(t);
        const N = frames.normals[i];
        const B = frames.binormals[i];
        const r = rStart + (rEnd - rStart) * t;
        for (let j = 0; j <= radialSegs; j++) {
          const v = (j / radialSegs) * Math.PI * 2;
          const sin = Math.sin(v);
          const cos = -Math.cos(v);
          const nx = cos * N.x + sin * B.x;
          const ny = cos * N.y + sin * B.y;
          const nz = cos * N.z + sin * B.z;
          positions.push(p.x + r * nx, p.y + r * ny, p.z + r * nz);
          uvs.push(t, j / radialSegs);
        }
      }

      for (let i = 0; i < tubularSegs; i++) {
        for (let j = 0; j < radialSegs; j++) {
          const a = i * (radialSegs + 1) + j;
          const b = (i + 1) * (radialSegs + 1) + j;
          const c = (i + 1) * (radialSegs + 1) + (j + 1);
          const d = i * (radialSegs + 1) + (j + 1);
          indices.push(a, b, d, b, c, d);
        }
      }

      // Close start and end caps cleanly so every spline mesh is watertight
      const pStart = curve.getPointAt(0);
      const startCenterIdx = positions.length / 3;
      positions.push(pStart.x, pStart.y, pStart.z);
      uvs.push(0, 0.5);
      for (let j = 0; j < radialSegs; j++) {
        indices.push(startCenterIdx, j + 1, j);
      }

      const pEnd = curve.getPointAt(1);
      const endCenterIdx = positions.length / 3;
      positions.push(pEnd.x, pEnd.y, pEnd.z);
      uvs.push(1, 0.5);
      const lastRingStart = tubularSegs * (radialSegs + 1);
      for (let j = 0; j < radialSegs; j++) {
        indices.push(endCenterIdx, lastRingStart + j, lastRingStart + j + 1);
      }

      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geom.setIndex(indices);
      geom.computeVertexNormals();
      return geom;
    });
  }

  /**
   * Anatomical sculpted quadruped/avian torso (broad chest, tapered waist, muscular haunches)
   */
  private addSculptedTorso(
    g: THREE.Group,
    key: string,
    mat: THREE.Material,
    opts: {
      y: number;
      length: number;
      chestRadius: number;
      waistRadius: number;
      rumpRadius: number;
      tiltX?: number;
    }
  ): void {
    const core = new THREE.Mesh(
      this.geo(`${key}_core`, () => new THREE.CapsuleGeometry(opts.waistRadius, opts.length * 0.72, 10, 18)),
      mat
    );
    core.rotation.x = Math.PI / 2 + (opts.tiltX ?? 0);
    core.position.set(0, opts.y, 0);

    const chest = new THREE.Mesh(
      this.geo(`${key}_chest`, () => new THREE.SphereGeometry(opts.chestRadius, 20, 16)),
      mat
    );
    chest.scale.set(0.98, 1.04, 1.12);
    chest.position.set(0, opts.y + Math.sin(opts.tiltX ?? 0) * opts.length * 0.25 + 0.02, opts.length * 0.26);

    const rump = new THREE.Mesh(
      this.geo(`${key}_rump`, () => new THREE.SphereGeometry(opts.rumpRadius, 20, 16)),
      mat
    );
    rump.scale.set(0.96, 1.0, 1.1);
    rump.position.set(0, opts.y - Math.sin(opts.tiltX ?? 0) * opts.length * 0.24, -opts.length * 0.26);

    g.add(core, chest, rump);
  }

  /**
   * Smooth ultra PBR material (high-precision sheen/clearcoat, gentle micro-bump, zero harsh noise)
   */
  private mat(
    color: number | string,
    opts: {
      roughness?: number;
      metalness?: number;
      emissive?: number | string;
      emissiveIntensity?: number;
      bump?: boolean;
      scales?: boolean;
      bumpScale?: number;
      sheen?: number;
      clearcoat?: number;
    } = {}
  ): THREE.MeshPhysicalMaterial {
    const r = opts.roughness ?? 0.56;
    const m = opts.metalness ?? 0.08;
    const autoSheen = opts.sheen ?? (r >= 0.62 && m < 0.25 ? 0.65 : 0);
    const autoCoat = opts.clearcoat ?? (m < 0.5 && r <= 0.45 ? 0.48 : 0.14);
    const isEmissive = (opts.emissiveIntensity ?? 0) > 0.75;

    let albedoDetail: THREE.Texture | null = null;
    if (!isEmissive && this.detailMaps) {
      if (opts.scales) albedoDetail = this.detailMaps.scale;
      else if (m >= 0.45) albedoDetail = this.detailMaps.metal;
      else albedoDetail = this.detailMaps.organic;
    }

    return new THREE.MeshPhysicalMaterial({
      color,
      map: albedoDetail,
      roughness: r,
      metalness: m,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 1.0,
      bumpMap: opts.scales ? this.scaleBump : opts.bump !== false ? this.organicBump : null,
      bumpScale: opts.bumpScale ?? (opts.scales ? 0.022 : 0.012),
      flatShading: false,
      sheen: autoSheen,
      sheenRoughness: 0.62,
      clearcoat: autoCoat,
      clearcoatRoughness: 0.18,
    });
  }

  public createCreature(
    def: HeroDefinition,
    star: StarLevel,
    team: Team
  ): { group: THREE.Group; rig: CreatureAnimRig } {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const flashMaterials: THREE.MeshStandardMaterial[] = [];
    const registerMat = (m: THREE.MeshStandardMaterial) => {
      flashMaterials.push(m);
      return m;
    };

    const factionHex = def.isCreep ? '#65a30d' : FACTION_COLORS[def.faction];
    const eyeMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      emissive: factionHex,
      emissiveIntensity: 0.72,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });

    const parts: {
      head?: THREE.Object3D;
      wings?: THREE.Object3D[];
      tail?: THREE.Object3D;
      petals?: THREE.Object3D[];
      legs?: THREE.Object3D[];
      baseHeight: number;
    } = { baseHeight: 1.4 };

    switch (def.id) {
      case 'aegis_01':
        this.buildTortoise(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'pyre_imp':
        this.buildEmberFox(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'lumina':
        this.buildMoonOwl(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'sylph':
        this.buildThornMantis(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'bramble':
        this.buildMossStag(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'volt_7':
        this.buildStormFalcon(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'ignis':
        this.buildSalamander(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'nyx':
        this.buildPanther(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'kaelen':
        this.buildLynx(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'titan_x':
        this.buildBrassRhino(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'searing_drake':
        this.buildPyreWyvern(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'nebula':
        this.buildLotusCrane(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'viper_k9':
        this.buildChronoViper(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'rowan':
        this.buildAlrauneBloom(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'cinderbow':
        this.buildAshPorcupine(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'aether_sovereign':
        this.buildCelestialKirin(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'hyperion':
        this.buildAetherGriffin(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'malakor':
        this.buildCerberus(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'seraphina':
        this.buildPhoenix(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'elder_treant':
        this.buildWorldtreeEnt(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'creep_wolf':
        this.buildDireWolf(bodyGroup, registerMat, eyeMat, parts);
        break;
      case 'creep_golem':
      default:
        this.buildBrambleGolem(bodyGroup, registerMat, eyeMat, parts);
        break;
    }

    // Grounded Contact Shadow Disc
    const shadowGeo = this.geo('contactShadow', () => new THREE.CircleGeometry(0.56, 28));
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.015;
    root.add(shadowMesh);

    // Team Indicator Ring at Feet
    const ringGeo = this.geo('teamRing', () => new THREE.RingGeometry(0.42, 0.49, 36));
    const teamColor = team === 'player' ? 0x10b981 : 0xf43f5e;
    const teamMat = new THREE.MeshBasicMaterial({
      color: teamColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const teamRing = new THREE.Mesh(ringGeo, teamMat);
    teamRing.rotation.x = -Math.PI / 2;
    teamRing.position.y = 0.022;
    root.add(teamRing);

    // Star-Level Pedestal Enhancements (2★ Silver Aura / 3★ Golden Halo)
    let starHalo: THREE.Object3D | undefined;
    if (star >= 2) {
      const auraGeo = this.geo('starAura', () => new THREE.TorusGeometry(0.48, 0.024, 12, 36));
      const auraMat = new THREE.MeshStandardMaterial({
        color: star === 3 ? 0xfbbf24 : 0xe2e8f0,
        emissive: star === 3 ? 0xd97706 : 0x64748b,
        emissiveIntensity: star === 3 ? 1.45 : 0.72,
        metalness: 0.92,
        roughness: 0.16,
      });
      const halo = new THREE.Mesh(auraGeo, auraMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.048;
      root.add(halo);
      starHalo = halo;
    }

    const starScale = star === 1 ? 1.0 : star === 2 ? 1.18 : 1.38;
    bodyGroup.scale.setScalar(starScale);

    bodyGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    const baseEmissiveColors = flashMaterials.map((m) => m.emissive.clone());

    return {
      group: root,
      rig: {
        bodyGroup,
        head: parts.head,
        wings: parts.wings,
        tail: parts.tail,
        petals: parts.petals,
        legs: parts.legs,
        starHalo,
        teamRing,
        flashMaterials,
        baseEmissiveColors,
        baseHeight: parts.baseHeight * starScale,
      },
    };
  }

  // Shared helper for smooth sculpted four-legged beast legs (thigh + shin + paw/hoof)
  private addQuadrupedLegs(
    g: THREE.Group,
    mat: THREE.Material,
    pawMat: THREE.Material,
    positions: [number, number][],
    height: number,
    radius: number
  ): THREE.Object3D[] {
    const legs: THREE.Object3D[] = [];
    const upperGeo = this.geo(`qUpper_${height}_${radius}`, () => new THREE.CapsuleGeometry(radius, height * 0.42, 8, 14));
    const lowerGeo = this.geo(`qLower_${height}_${radius}`, () => new THREE.CapsuleGeometry(radius * 0.72, height * 0.42, 8, 14));
    const pawGeo = this.geo(`qPaw_${radius}`, () => new THREE.SphereGeometry(radius * 1.15, 16, 12));

    for (const [lx, lz] of positions) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, height, lz);

      const upper = new THREE.Mesh(upperGeo, mat);
      upper.position.set(0, -height * 0.24, lz > 0 ? -0.02 : 0.02);
      upper.rotation.x = lz > 0 ? 0.16 : -0.18;

      const lower = new THREE.Mesh(lowerGeo, mat);
      lower.position.set(0, -height * 0.68, lz > 0 ? 0.03 : -0.02);
      lower.rotation.x = lz > 0 ? -0.08 : 0.12;

      const paw = new THREE.Mesh(pawGeo, pawMat);
      paw.scale.set(1.05, 0.58, 1.3);
      paw.position.set(0, -height + radius * 0.55, lz > 0 ? 0.06 : 0.02);

      pivot.add(upper, lower, paw);
      g.add(pivot);
      legs.push(pivot);
    }
    return legs;
  }

  // === 1. IRONBACK TORTOISE (Cyborg / Guardian) ===
  private buildTortoise(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; tail?: THREE.Object3D; legs?: THREE.Object3D[]; baseHeight: number }
  ) {
    const shellMat = reg(this.mat(0x28526e, { roughness: 0.32, metalness: 0.58, scales: true, clearcoat: 0.55 }));
    const bronzeMat = reg(this.mat(0xd49b42, { roughness: 0.24, metalness: 0.88 }));
    const skinMat = reg(this.mat(0x4b5d73, { roughness: 0.62, scales: true }));
    const runeMat = reg(this.mat(0x38bdf8, { emissive: 0x0284c7, emissiveIntensity: 1.5, roughness: 0.2 }));

    // Sculpted Lathe dome carapace (ordered bottom-to-top for outward-facing normals!)
    const shellGeo = this.geo('tortoiseDomeLatheFixed', () => {
      const pts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.43, 0.0),
        new THREE.Vector2(0.41, 0.12),
        new THREE.Vector2(0.32, 0.25),
        new THREE.Vector2(0.18, 0.33),
        new THREE.Vector2(0.0, 0.34),
      ];
      return new THREE.LatheGeometry(pts, 32);
    });
    const shell = new THREE.Mesh(shellGeo, shellMat);
    shell.scale.set(1.02, 1.04, 1.22);
    shell.position.set(0, 0.22, -0.05);
    g.add(shell);

    const rim = new THREE.Mesh(this.geo('tortoiseRim', () => new THREE.TorusGeometry(0.425, 0.046, 14, 32)), bronzeMat);
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(1.02, 1.22, 1);
    rim.position.set(0, 0.22, -0.05);
    g.add(rim);

    // Dorsal glowing rune medallions seated smoothly into the carapace ridge
    const medGeo = this.geo('tortoiseMedallion', () => new THREE.SphereGeometry(0.088, 18, 14));
    for (let i = -1; i <= 1; i++) {
      const scute = new THREE.Mesh(medGeo, i === 0 ? runeMat : bronzeMat);
      scute.scale.set(1.2, 0.42, 1.05);
      scute.position.set(0, 0.55 - Math.abs(i) * 0.06, -0.05 + i * 0.21);
      g.add(scute);
    }

    // Curved S-neck & sculpted horned head
    const neckMesh = new THREE.Mesh(
      this.taperedSplineGeo('tortNeck', [[0, 0.28, 0.26], [0, 0.31, 0.4], [0, 0.39, 0.52]], 0.105, 0.082),
      skinMat
    );
    g.add(neckMesh);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.41, 0.54);
    const skull = new THREE.Mesh(this.geo('tortoiseSkull', () => new THREE.SphereGeometry(0.135, 22, 16)), skinMat);
    skull.scale.set(1.02, 0.86, 1.28);
    headGroup.add(skull);

    const beak = new THREE.Mesh(
      this.taperedSplineGeo('tortBeak', [[0, -0.01, 0.1], [0, -0.04, 0.19]], 0.065, 0.012, 12, 12),
      bronzeMat
    );
    headGroup.add(beak);

    for (const side of [-1, 1]) {
      const crest = new THREE.Mesh(
        this.taperedSplineGeo(`tortCrest${side}`, [[side * 0.07, 0.07, 0], [side * 0.11, 0.15, -0.09]], 0.032, 0.008, 12, 10),
        bronzeMat
      );
      headGroup.add(crest);
    }
    this.addEyes(headGroup, eyeMat, 0.082, 0.035, 0.115);
    g.add(headGroup);
    parts.head = headGroup;

    parts.legs = this.addQuadrupedLegs(g, skinMat, bronzeMat, [[-0.29, 0.25], [0.29, 0.25], [-0.29, -0.32], [0.29, -0.32]], 0.26, 0.075);

    const tail = new THREE.Mesh(
      this.taperedSplineGeo('tortTail', [[0, 0.22, -0.45], [0, 0.16, -0.64]], 0.062, 0.012, 12, 10),
      skinMat
    );
    g.add(tail);
    parts.tail = tail;
    parts.baseHeight = 0.88;
  }

  // === 2. EMBER FOX (Infernal / Assassin) ===
  private buildEmberFox(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; tail?: THREE.Object3D; legs?: THREE.Object3D[]; baseHeight: number }
  ) {
    const furMat = reg(this.mat(0xd9480f, { roughness: 0.72, sheen: 0.75 }));
    const creamMat = reg(this.mat(0xffedd5, { roughness: 0.75, sheen: 0.8 }));
    const emberMat = reg(this.mat(0xfbbf24, { emissive: 0xf97316, emissiveIntensity: 1.55, roughness: 0.25 }));

    // Sculpted arched feline-vulpes body & cream fur ruff
    this.addSculptedTorso(g, 'foxBody', furMat, {
      y: 0.38,
      length: 0.48,
      chestRadius: 0.155,
      waistRadius: 0.125,
      rumpRadius: 0.135,
      tiltX: -0.14,
    });

    const ruff = new THREE.Mesh(this.geo('foxRuff', () => new THREE.SphereGeometry(0.185, 22, 16)), creamMat);
    ruff.scale.set(0.95, 1.05, 0.9);
    ruff.position.set(0, 0.43, 0.2);
    g.add(ruff);

    const head = new THREE.Group();
    head.position.set(0, 0.56, 0.31);
    const skull = new THREE.Mesh(this.geo('foxSkull', () => new THREE.SphereGeometry(0.145, 24, 18)), furMat);
    skull.scale.set(1.05, 0.92, 1.08);
    head.add(skull);

    const snout = new THREE.Mesh(
      this.taperedSplineGeo('foxSnout', [[0, -0.02, 0.08], [0, -0.04, 0.24]], 0.072, 0.022, 12, 12),
      furMat
    );
    head.add(snout);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(
        this.taperedSplineGeo(`foxEar${side}`, [[side * 0.08, 0.08, -0.01], [side * 0.13, 0.25, -0.03]], 0.052, 0.01, 10, 10),
        furMat
      );
      head.add(ear);
    }
    this.addEyes(head, eyeMat, 0.062, 0.025, 0.125);
    g.add(head);
    parts.head = head;

    // 5 gracefully curved kitsune flame tails
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.36, -0.26);
    for (let i = -2; i <= 2; i++) {
      const tPivot = new THREE.Group();
      tPivot.rotation.y = i * 0.3;
      const tailCurve = new THREE.Mesh(
        this.taperedSplineGeo(
          `foxTail_${i}`,
          [[0, 0, 0], [0, 0.18, -0.14], [0, 0.38, -0.06], [0, 0.46, -0.18]],
          0.045,
          0.075,
          18,
          12
        ),
        furMat
      );
      const tTip = new THREE.Mesh(this.geo('foxTailTip', () => new THREE.SphereGeometry(0.068, 16, 12)), emberMat);
      tTip.position.set(0, 0.47, -0.19);
      tPivot.add(tailCurve, tTip);
      tailGroup.add(tPivot);
    }
    g.add(tailGroup);
    parts.tail = tailGroup;

    parts.legs = this.addQuadrupedLegs(g, furMat, creamMat, [[-0.11, 0.19], [0.11, 0.19], [-0.11, -0.2], [0.11, -0.2]], 0.33, 0.038);
    parts.baseHeight = 0.94;
  }

  // === 3. MOONLIT OWL (Astral / Mage) ===
  private buildMoonOwl(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; wings?: THREE.Object3D[]; baseHeight: number }
  ) {
    const featherMat = reg(this.mat(0xe0e7ff, { roughness: 0.68, sheen: 0.8 }));
    const indigoMat = reg(this.mat(0x4338ca, { roughness: 0.55, sheen: 0.6 }));
    const goldMat = reg(this.mat(0xfbbf24, { metalness: 0.88, roughness: 0.22 }));
    const crystalMat = reg(this.mat(0x6366f1, { emissive: 0x4338ca, emissiveIntensity: 0.55, roughness: 0.25, clearcoat: 0.9 }));

    // Sculpted floating astral perch stone
    const rock = new THREE.Mesh(this.geo('owlPerch', () => new THREE.SphereGeometry(0.24, 22, 16)), crystalMat);
    rock.scale.set(1.25, 0.55, 1.05);
    rock.position.set(0, 0.13, 0);
    g.add(rock);

    const body = new THREE.Mesh(
      this.geo('owlBodyLathe', () => {
        const pts = [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.18, 0.06),
          new THREE.Vector2(0.24, 0.24),
          new THREE.Vector2(0.21, 0.44),
          new THREE.Vector2(0.12, 0.54),
          new THREE.Vector2(0.0, 0.56),
        ];
        return new THREE.LatheGeometry(pts, 28);
      }),
      featherMat
    );
    body.position.set(0, 0.22, 0);
    g.add(body);

    const head = new THREE.Group();
    head.position.set(0, 0.84, 0.04);
    const skull = new THREE.Mesh(this.geo('owlHead', () => new THREE.SphereGeometry(0.175, 24, 18)), featherMat);
    skull.scale.set(1.06, 0.96, 0.95);
    head.add(skull);

    const beak = new THREE.Mesh(
      this.taperedSplineGeo('owlBeak', [[0, 0, 0.15], [0, -0.05, 0.23]], 0.036, 0.008, 10, 10),
      goldMat
    );
    head.add(beak);

    for (const side of [-1, 1]) {
      const tuft = new THREE.Mesh(
        this.taperedSplineGeo(`owlTuft${side}`, [[side * 0.08, 0.12, 0.02], [side * 0.18, 0.23, -0.05]], 0.042, 0.008, 12, 10),
        indigoMat
      );
      head.add(tuft);
    }
    this.addEyes(head, eyeMat, 0.075, 0.025, 0.145);
    g.add(head);
    parts.head = head;

    const wingL = this.buildFeatheredWing(-1, indigoMat, featherMat, 0.52, 0.24);
    wingL.position.set(-0.21, 0.6, -0.02);
    const wingR = this.buildFeatheredWing(1, indigoMat, featherMat, 0.52, 0.24);
    wingR.position.set(0.21, 0.6, -0.02);
    g.add(wingL, wingR);
    parts.wings = [wingL, wingR];
    parts.baseHeight = 1.15;
  }

  // === 4. THORN MANTIS (Sylvan / Marksman) ===
  private buildThornMantis(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; wings?: THREE.Object3D[]; legs?: THREE.Object3D[]; baseHeight: number }
  ) {
    const chitinMat = reg(this.mat(0x10b981, { roughness: 0.28, metalness: 0.24, clearcoat: 0.72 }));
    const leafMat = reg(this.mat(0x047857, { roughness: 0.55, sheen: 0.5 }));

    const abdomen = new THREE.Mesh(
      this.taperedSplineGeo('mantAbd', [[0, 0.28, -0.34], [0, 0.36, -0.15], [0, 0.48, 0.0]], 0.06, 0.16, 18, 14),
      leafMat
    );
    const thorax = new THREE.Mesh(
      this.taperedSplineGeo('mantThorax', [[0, 0.46, 0.0], [0, 0.68, 0.08], [0, 0.85, 0.14]], 0.075, 0.055, 16, 14),
      chitinMat
    );
    g.add(abdomen, thorax);

    const head = new THREE.Group();
    head.position.set(0, 0.88, 0.16);
    const skull = new THREE.Mesh(this.geo('mantisHead', () => new THREE.SphereGeometry(0.11, 20, 16)), chitinMat);
    skull.scale.set(1.25, 0.88, 0.9);
    head.add(skull);
    this.addEyes(head, eyeMat, 0.095, 0.025, 0.06);
    g.add(head);
    parts.head = head;

    // Curved scythe forelimbs
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(
        this.taperedSplineGeo(
          `mantScythe_${side}`,
          [[side * 0.07, 0.78, 0.14], [side * 0.2, 0.64, 0.3], [side * 0.14, 0.44, 0.38]],
          0.038,
          0.012,
          16,
          10
        ),
        chitinMat
      );
      g.add(arm);
    }

    const legs: THREE.Object3D[] = [];
    for (const [lx, lz] of [[-0.22, 0.05], [0.22, 0.05], [-0.24, -0.2], [0.24, -0.2]]) {
      const side = lx < 0 ? -1 : 1;
      const leg = new THREE.Mesh(
        this.taperedSplineGeo(`mantLeg_${lx}_${lz}`, [[side * 0.06, 0.42, lz], [lx, 0.26, lz], [lx * 1.15, 0.02, lz]], 0.028, 0.014, 12, 8),
        leafMat
      );
      g.add(leg);
      legs.push(leg);
    }
    parts.legs = legs;

    const wL = this.buildFeatheredWing(-1, leafMat, chitinMat, 0.42, 0.18);
    wL.position.set(-0.08, 0.58, -0.08);
    wL.rotation.x = -0.35;
    const wR = this.buildFeatheredWing(1, leafMat, chitinMat, 0.42, 0.18);
    wR.position.set(0.08, 0.58, -0.08);
    wR.rotation.x = -0.35;
    g.add(wL, wR);
    parts.wings = [wL, wR];
    parts.baseHeight = 1.12;
  }

  // === 5. MOSS STAG (Sylvan / Guardian) ===
  private buildMossStag(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; legs?: THREE.Object3D[]; baseHeight: number }
  ) {
    const hideMat = reg(this.mat(0x8b5e3c, { roughness: 0.68, sheen: 0.7 }));
    const mossMat = reg(this.mat(0x15803d, { roughness: 0.78, sheen: 0.8 }));
    const antlerMat = reg(this.mat(0xf59e0b, { roughness: 0.28, metalness: 0.55, clearcoat: 0.4 }));

    this.addSculptedTorso(g, 'stagBody', hideMat, {
      y: 0.48,
      length: 0.48,
      chestRadius: 0.185,
      waistRadius: 0.15,
      rumpRadius: 0.165,
      tiltX: -0.08,
    });
    const mantle = new THREE.Mesh(this.geo('stagMantle', () => new THREE.SphereGeometry(0.21, 22, 16)), mossMat);
    mantle.scale.set(1.05, 0.85, 1.05);
    mantle.position.set(0, 0.56, 0.14);
    g.add(mantle);

    const head = new THREE.Group();
    head.position.set(0, 0.82, 0.3);
    const neck = new THREE.Mesh(
      this.taperedSplineGeo('stagNeck', [[0, -0.26, -0.08], [0, -0.1, -0.02], [0, 0.02, 0.02]], 0.12, 0.075, 14, 12),
      hideMat
    );
    const skull = new THREE.Mesh(this.geo('stagSkull', () => new THREE.SphereGeometry(0.115, 20, 16)), hideMat);
    skull.scale.set(0.88, 0.88, 1.45);
    skull.position.set(0, 0.03, 0.07);
    head.add(neck, skull);

    // Sweeping curved branching oak antlers
    for (const side of [-1, 1]) {
      const main = new THREE.Mesh(
        this.taperedSplineGeo(
          `stagAntler_${side}`,
          [[side * 0.05, 0.1, 0.02], [side * 0.16, 0.24, -0.04], [side * 0.24, 0.42, 0.02]],
          0.024,
          0.008,
          16,
          10
        ),
        antlerMat
      );
      const tine = new THREE.Mesh(
        this.taperedSplineGeo(
          `stagTine_${side}`,
          [[side * 0.14, 0.22, -0.02], [side * 0.2, 0.34, 0.12]],
          0.016,
          0.006,
          10,
          8
        ),
        antlerMat
      );
      head.add(main, tine);
    }
    this.addEyes(head, eyeMat, 0.072, 0.055, 0.14);
    g.add(head);
    parts.head = head;

    parts.legs = this.addQuadrupedLegs(g, hideMat, antlerMat, [[-0.12, 0.21], [0.12, 0.21], [-0.12, -0.21], [0.12, -0.21]], 0.42, 0.042);
    parts.baseHeight = 1.28;
  }

  // === 6. STORM FALCON (Cyborg / Marksman) ===
  private buildStormFalcon(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; wings?: THREE.Object3D[]; baseHeight: number }
  ) {
    const steelMat = reg(this.mat(0x38bdf8, { metalness: 0.74, roughness: 0.24 }));
    const slateMat = reg(this.mat(0x1e293b, { metalness: 0.65, roughness: 0.3 }));
    const goldMat = reg(this.mat(0xfbbf24, { metalness: 0.9, roughness: 0.18 }));

    const body = new THREE.Mesh(this.geo('falconBodySmooth', () => new THREE.CapsuleGeometry(0.14, 0.28, 10, 18)), slateMat);
    body.rotation.x = 0.48;
    body.position.set(0, 0.56, 0.0);
    const breast = new THREE.Mesh(this.geo('falconBreast', () => new THREE.SphereGeometry(0.165, 22, 16)), steelMat);
    breast.scale.set(0.95, 1.08, 1.0);
    breast.position.set(0, 0.62, 0.09);
    g.add(body, breast);

    const head = new THREE.Group();
    head.position.set(0, 0.84, 0.18);
    const skull = new THREE.Mesh(this.geo('falconHead', () => new THREE.SphereGeometry(0.115, 20, 16)), slateMat);
    skull.scale.set(0.95, 0.95, 1.12);
    const beak = new THREE.Mesh(
      this.taperedSplineGeo('falcBeak', [[0, 0.0, 0.1], [0, -0.04, 0.2]], 0.036, 0.006, 10, 10),
      goldMat
    );
    head.add(skull, beak);
    this.addEyes(head, eyeMat, 0.06, 0.02, 0.095);
    g.add(head);
    parts.head = head;

    const wingL = this.buildFeatheredWing(-1, steelMat, slateMat, 0.6, 0.25);
    wingL.position.set(-0.15, 0.66, 0.04);
    const wingR = this.buildFeatheredWing(1, steelMat, slateMat, 0.6, 0.25);
    wingR.position.set(0.15, 0.66, 0.04);
    g.add(wingL, wingR);
    parts.wings = [wingL, wingR];

    for (const lx of [-0.09, 0.09]) {
      const leg = new THREE.Mesh(
        this.taperedSplineGeo(`falcLeg_${lx}`, [[lx, 0.38, 0.0], [lx, 0.16, 0.04], [lx, 0.04, 0.08]], 0.028, 0.02, 10, 10),
        goldMat
      );
      g.add(leg);
    }
    parts.baseHeight = 1.1;
  }

  // === 7. CINDER SALAMANDER (Infernal / Mage) ===
  private buildSalamander(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; tail?: THREE.Object3D; legs?: THREE.Object3D[]; baseHeight: number }
  ) {
    const scaleMat = reg(this.mat(0x9a3412, { roughness: 0.42, scales: true, clearcoat: 0.45 }));
    const magmaMat = reg(this.mat(0xfb923c, { emissive: 0xea580c, emissiveIntensity: 1.5, roughness: 0.26 }));

    this.addSculptedTorso(g, 'salBody', scaleMat, {
      y: 0.25,
      length: 0.54,
      chestRadius: 0.16,
      waistRadius: 0.135,
      rumpRadius: 0.14,
      tiltX: -0.05,
    });

    // Sculpted curved dorsal magma crest
    for (let i = 0; i < 4; i++) {
      const z = 0.2 - i * 0.14;
      const fin = new THREE.Mesh(
        this.taperedSplineGeo(`salFin_${i}`, [[0, 0.36, z], [0, 0.49, z - 0.07]], 0.038, 0.008, 10, 8),
        magmaMat
      );
      g.add(fin);
    }

    const head = new THREE.Group();
    head.position.set(0, 0.3, 0.35);
    const snout = new THREE.Mesh(this.geo('salamanderHead', () => new THREE.SphereGeometry(0.145, 22, 16)), scaleMat);
    snout.scale.set(1.12, 0.72, 1.35);
    head.add(snout);
    this.addEyes(head, eyeMat, 0.08, 0.05, 0.1);
    g.add(head);
    parts.head = head;

    const tail = new THREE.Mesh(
      this.taperedSplineGeo('salTail', [[0, 0.22, -0.26], [0.06, 0.18, -0.48], [-0.04, 0.24, -0.68]], 0.11, 0.018, 18, 12),
      magmaMat
    );
    g.add(tail);
    parts.tail = tail;

    parts.legs = this.addQuadrupedLegs(g, scaleMat, magmaMat, [[-0.2, 0.17], [0.2, 0.17], [-0.2, -0.18], [0.2, -0.18]], 0.22, 0.046);
    parts.baseHeight = 0.74;
  }

  // === 8. SHADOW PANTHER (Astral / Assassin) ===
  private buildPanther(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; tail?: THREE.Object3D; legs?: THREE.Object3D[]; baseHeight: number }
  ) {
    const furMat = reg(this.mat(0x1e1b4b, { roughness: 0.48, metalness: 0.22, sheen: 0.65, clearcoat: 0.25 }));
    const starMat = reg(this.mat(0xa78bfa, { emissive: 0x7c3aed, emissiveIntensity: 1.55, roughness: 0.2 }));

    this.addSculptedTorso(g, 'pantBody', furMat, {
      y: 0.39,
      length: 0.52,
      chestRadius: 0.165,
      waistRadius: 0.125,
      rumpRadius: 0.145,
      tiltX: -0.1,
    });

    // Shoulder astral crystals
    for (const side of [-1, 1]) {
      const gem = new THREE.Mesh(this.geo('pantShoulderGem', () => new THREE.SphereGeometry(0.065, 16, 12)), starMat);
      gem.scale.set(0.8, 1.35, 0.8);
      gem.position.set(side * 0.16, 0.45, 0.16);
      g.add(gem);
    }

    const head = new THREE.Group();
    head.position.set(0, 0.51, 0.33);
    const skull = new THREE.Mesh(this.geo('catSkull', () => new THREE.SphereGeometry(0.14, 22, 16)), furMat);
    skull.scale.set(1.05, 0.94, 1.15);
    head.add(skull);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(
        this.taperedSplineGeo(`catEar_${side}`, [[side * 0.08, 0.09, 0], [side * 0.11, 0.2, -0.02]], 0.04, 0.008, 10, 10),
        furMat
      );
      head.add(ear);
    }
    this.addEyes(head, eyeMat, 0.062, 0.025, 0.125);
    g.add(head);
    parts.head = head;

    const tail = new THREE.Group();
    tail.position.set(0, 0.37, -0.26);
    const tCurve = new THREE.Mesh(
      this.taperedSplineGeo('pantTail', [[0, 0, 0], [0, 0.14, -0.18], [0, 0.34, -0.26]], 0.035, 0.018, 16, 10),
      furMat
    );
    const tOrb = new THREE.Mesh(this.geo('smallOrb', () => new THREE.SphereGeometry(0.055, 16, 12)), starMat);
    tOrb.position.set(0, 0.36, -0.27);
    tail.add(tCurve, tOrb);
    g.add(tail);
    parts.tail = tail;

    parts.legs = this.addQuadrupedLegs(g, furMat, starMat, [[-0.11, 0.19], [0.11, 0.19], [-0.11, -0.19], [0.11, -0.19]], 0.35, 0.04);
    parts.baseHeight = 0.92;
  }

  // === 9. BRAMBLE LYNX (Sylvan / Assassin) ===
  private buildLynx(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; legs?: THREE.Object3D[]; baseHeight: number }
  ) {
    const furMat = reg(this.mat(0xb45309, { roughness: 0.7, sheen: 0.78 }));
    const vineMat = reg(this.mat(0x10b981, { roughness: 0.5, emissive: 0x064e3b, emissiveIntensity: 0.55 }));

    this.addSculptedTorso(g, 'lynxBody', furMat, {
      y: 0.39,
      length: 0.48,
      chestRadius: 0.165,
      waistRadius: 0.125,
      rumpRadius: 0.145,
      tiltX: -0.1,
    });
    const ruff = new THREE.Mesh(this.geo('lynxRuff', () => new THREE.TorusGeometry(0.15, 0.042, 12, 24)), vineMat);
    ruff.position.set(0, 0.46, 0.22);
    g.add(ruff);

    const head = new THREE.Group();
    head.position.set(0, 0.53, 0.31);
    const skull = new THREE.Mesh(this.geo('catSkull', () => new THREE.SphereGeometry(0.14, 22, 16)), furMat);
    head.add(skull);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(
        this.taperedSplineGeo(`lynxEar_${side}`, [[side * 0.08, 0.09, 0], [side * 0.12, 0.25, -0.02]], 0.042, 0.008, 10, 10),
        vineMat
      );
      head.add(ear);
    }
    this.addEyes(head, eyeMat, 0.062, 0.025, 0.125);
    g.add(head);
    parts.head = head;

    parts.legs = this.addQuadrupedLegs(g, furMat, vineMat, [[-0.11, 0.19], [0.11, 0.19], [-0.11, -0.19], [0.11, -0.19]], 0.35, 0.04);
    parts.baseHeight = 0.94;
  }

  // === 10. BRASS RHINO (Cyborg / Guardian) ===
  private buildBrassRhino(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; legs?: THREE.Object3D[]; baseHeight: number }
  ) {
    const brassMat = reg(this.mat(0xd97706, { metalness: 0.86, roughness: 0.22 }));
    const ironMat = reg(this.mat(0x334155, { metalness: 0.65, roughness: 0.36 }));
    const cyanMat = reg(this.mat(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 1.5, roughness: 0.18 }));

    this.addSculptedTorso(g, 'rhinoBody', ironMat, {
      y: 0.47,
      length: 0.56,
      chestRadius: 0.265,
      waistRadius: 0.23,
      rumpRadius: 0.235,
      tiltX: -0.06,
    });
    const shoulderArmor = new THREE.Mesh(this.geo('rhinoArmor', () => new THREE.SphereGeometry(0.275, 22, 16)), brassMat);
    shoulderArmor.scale.set(1.06, 0.92, 0.88);
    shoulderArmor.position.set(0, 0.53, 0.14);
    g.add(shoulderArmor);

    const head = new THREE.Group();
    head.position.set(0, 0.48, 0.41);
    const skull = new THREE.Mesh(this.geo('rhinoHead', () => new THREE.SphereGeometry(0.18, 22, 16)), ironMat);
    skull.scale.set(0.95, 0.88, 1.35);
    const bigHorn = new THREE.Mesh(
      this.taperedSplineGeo('rhinoHorn', [[0, 0.04, 0.14], [0, 0.18, 0.22], [0, 0.32, 0.19]], 0.06, 0.012, 16, 12),
      cyanMat
    );
    head.add(skull, bigHorn);
    this.addEyes(head, eyeMat, 0.1, 0.04, 0.13);
    g.add(head);
    parts.head = head;

    parts.legs = this.addQuadrupedLegs(g, brassMat, ironMat, [[-0.18, 0.21], [0.18, 0.21], [-0.18, -0.22], [0.18, -0.22]], 0.3, 0.075);
    parts.baseHeight = 0.98;
  }

  // === 11. PYRE WYVERN (Infernal / Guardian) ===
  private buildPyreWyvern(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; wings?: THREE.Object3D[]; tail?: THREE.Object3D; baseHeight: number }
  ) {
    const scaleMat = reg(this.mat(0x991b1b, { roughness: 0.38, metalness: 0.28, scales: true, clearcoat: 0.45 }));
    const wingMat = reg(this.mat(0xf97316, { roughness: 0.48, emissive: 0x9a3412, emissiveIntensity: 0.55 }));
    const hornMat = reg(this.mat(0x1f2937, { roughness: 0.28, metalness: 0.4 }));

    const chest = new THREE.Mesh(this.geo('wyvChestSmooth', () => new THREE.CapsuleGeometry(0.2, 0.34, 10, 18)), scaleMat);
    chest.rotation.x = 0.58;
    chest.position.set(0, 0.5, -0.02);
    const chestPlate = new THREE.Mesh(this.geo('wyvPlateSmooth', () => new THREE.SphereGeometry(0.21, 20, 16)), scaleMat);
    chestPlate.scale.set(0.95, 1.1, 1.0);
    chestPlate.position.set(0, 0.62, 0.08);
    g.add(chest, chestPlate);

    const head = new THREE.Group();
    head.position.set(0, 0.9, 0.24);
    const neck = new THREE.Mesh(
      this.taperedSplineGeo('wyvNeck', [[0, -0.26, -0.12], [0, -0.1, -0.05], [0, 0, 0]], 0.12, 0.085, 16, 12),
      scaleMat
    );
    const snout = new THREE.Mesh(this.geo('wyvernHead', () => new THREE.SphereGeometry(0.135, 22, 16)), scaleMat);
    snout.scale.set(0.95, 0.82, 1.45);
    head.add(neck, snout);

    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(
        this.taperedSplineGeo(`wyvHorn_${side}`, [[side * 0.06, 0.06, -0.04], [side * 0.13, 0.18, -0.16]], 0.032, 0.008, 12, 10),
        hornMat
      );
      head.add(horn);
    }
    this.addEyes(head, eyeMat, 0.075, 0.035, 0.12);
    g.add(head);
    parts.head = head;

    const wingL = this.buildFeatheredWing(-1, scaleMat, wingMat, 0.68, 0.3);
    wingL.position.set(-0.2, 0.64, -0.02);
    const wingR = this.buildFeatheredWing(1, scaleMat, wingMat, 0.68, 0.3);
    wingR.position.set(0.2, 0.64, -0.02);
    g.add(wingL, wingR);
    parts.wings = [wingL, wingR];

    const tail = new THREE.Mesh(
      this.taperedSplineGeo('wyvTail', [[0, 0.28, -0.18], [0.06, 0.18, -0.45], [-0.04, 0.22, -0.68]], 0.11, 0.02, 18, 12),
      scaleMat
    );
    g.add(tail);
    parts.tail = tail;

    for (const lx of [-0.16, 0.16]) {
      const leg = new THREE.Mesh(
        this.taperedSplineGeo(`wyvLeg_${lx}`, [[lx, 0.34, 0.02], [lx, 0.14, 0.06], [lx, 0.04, 0.1]], 0.065, 0.045, 10, 10),
        scaleMat
      );
      g.add(leg);
    }
    parts.baseHeight = 1.26;
  }

  // === 12. LOTUS CRANE (Astral / Mage) ===
  private buildLotusCrane(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; wings?: THREE.Object3D[]; petals?: THREE.Object3D[]; baseHeight: number }
  ) {
    const petalMat = reg(this.mat(0xc084fc, { roughness: 0.42, emissive: 0x581c87, emissiveIntensity: 0.35, clearcoat: 0.5 }));
    const whiteMat = reg(this.mat(0xf8fafc, { roughness: 0.55, sheen: 0.85 }));
    const goldMat = reg(this.mat(0xfbbf24, { metalness: 0.9, roughness: 0.18 }));

    const petals: THREE.Object3D[] = [];
    const pGeo = this.geo('lotusPetal', () => new THREE.SphereGeometry(0.14, 16, 12));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const p = new THREE.Mesh(pGeo, petalMat);
      p.scale.set(0.75, 0.32, 1.6);
      p.position.set(Math.cos(a) * 0.26, 0.12, Math.sin(a) * 0.26);
      p.rotation.y = -a + Math.PI / 2;
      p.rotation.x = 0.35;
      g.add(p);
      petals.push(p);
    }
    parts.petals = petals;

    const body = new THREE.Mesh(this.geo('craneBody', () => new THREE.SphereGeometry(0.18, 22, 16)), whiteMat);
    body.scale.set(0.9, 1.0, 1.28);
    body.position.set(0, 0.56, 0);
    g.add(body);

    const leg = new THREE.Mesh(
      this.taperedSplineGeo('craneLeg', [[0, 0.48, 0], [0, 0.25, 0], [0, 0.08, 0.04]], 0.026, 0.02, 10, 10),
      goldMat
    );
    g.add(leg);

    const head = new THREE.Group();
    head.position.set(0, 0.98, 0.14);
    const neck = new THREE.Mesh(
      this.taperedSplineGeo('craneNeck', [[0, -0.38, -0.08], [0, -0.2, -0.14], [0, -0.06, -0.02], [0, 0, 0]], 0.055, 0.038, 18, 12),
      whiteMat
    );
    const skull = new THREE.Mesh(this.geo('craneHead', () => new THREE.SphereGeometry(0.085, 18, 14)), whiteMat);
    const beak = new THREE.Mesh(
      this.taperedSplineGeo('craneBeak', [[0, 0, 0.07], [0, -0.01, 0.26]], 0.024, 0.005, 10, 10),
      goldMat
    );
    head.add(neck, skull, beak);
    this.addEyes(head, eyeMat, 0.05, 0.02, 0.06);
    g.add(head);
    parts.head = head;

    const wingL = this.buildFeatheredWing(-1, whiteMat, petalMat, 0.56, 0.24);
    wingL.position.set(-0.14, 0.62, 0);
    const wingR = this.buildFeatheredWing(1, whiteMat, petalMat, 0.56, 0.24);
    wingR.position.set(0.14, 0.62, 0);
    g.add(wingL, wingR);
    parts.wings = [wingL, wingR];
    parts.baseHeight = 1.26;
  }

  // === 13. CHRONO VIPER (Cyborg / Assassin) ===
  private buildChronoViper(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; baseHeight: number }
  ) {
    const bronzeMat = reg(this.mat(0xd97706, { metalness: 0.88, roughness: 0.2 }));
    const tealMat = reg(this.mat(0x0f766e, { roughness: 0.34, metalness: 0.42, scales: true, clearcoat: 0.55 }));

    const coil1 = new THREE.Mesh(this.geo('viperCoil1', () => new THREE.TorusGeometry(0.26, 0.082, 16, 32)), tealMat);
    coil1.rotation.x = Math.PI / 2;
    coil1.position.y = 0.09;
    const coil2 = new THREE.Mesh(this.geo('viperCoil2', () => new THREE.TorusGeometry(0.18, 0.07, 16, 30)), tealMat);
    coil2.rotation.x = Math.PI / 2;
    coil2.position.y = 0.22;
    g.add(coil1, coil2);

    const spine = new THREE.Mesh(
      this.taperedSplineGeo('viperSpine', [[0, 0.22, -0.02], [0, 0.48, -0.05], [0, 0.72, 0.05], [0, 0.85, 0.14]], 0.105, 0.072, 20, 14),
      tealMat
    );
    g.add(spine);

    const head = new THREE.Group();
    head.position.set(0, 0.86, 0.16);
    const hood = new THREE.Mesh(this.geo('cobraHood', () => new THREE.SphereGeometry(0.22, 22, 16)), bronzeMat);
    hood.scale.set(1.22, 1.32, 0.26);
    hood.position.set(0, -0.06, -0.04);
    const snout = new THREE.Mesh(
      this.taperedSplineGeo('viperSnout', [[0, 0.01, 0], [0, 0.01, 0.2]], 0.088, 0.036, 12, 12),
      tealMat
    );
    head.add(hood, snout);
    this.addEyes(head, eyeMat, 0.06, 0.04, 0.12);
    g.add(head);
    parts.head = head;
    parts.baseHeight = 1.12;
  }

  // === 14. ALRAUNE BLOOM (Sylvan / Mage) ===
  private buildAlrauneBloom(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; petals?: THREE.Object3D[]; baseHeight: number }
  ) {
    const stemMat = reg(this.mat(0x166534, { roughness: 0.65, sheen: 0.6 }));
    const petalMat = reg(this.mat(0xf472b6, { roughness: 0.38, emissive: 0x9d174d, emissiveIntensity: 0.38, clearcoat: 0.45 }));
    const pollenMat = reg(this.mat(0xfde047, { emissive: 0xeab308, emissiveIntensity: 1.5, roughness: 0.25 }));

    const skirtGeo = this.geo('alrauneSkirtLathe', () => {
      const pts = [
        new THREE.Vector2(0.3, 0.0),
        new THREE.Vector2(0.25, 0.22),
        new THREE.Vector2(0.16, 0.46),
        new THREE.Vector2(0.09, 0.68),
      ];
      return new THREE.LatheGeometry(pts, 24);
    });
    const skirt = new THREE.Mesh(skirtGeo, stemMat);
    g.add(skirt);

    const head = new THREE.Group();
    head.position.set(0, 0.78, 0);
    const core = new THREE.Mesh(this.geo('alrauneCore', () => new THREE.SphereGeometry(0.14, 22, 16)), pollenMat);
    head.add(core);

    const petals: THREE.Object3D[] = [];
    const pGeo = this.geo('alraunePetal', () => new THREE.SphereGeometry(0.15, 16, 12));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const p = new THREE.Mesh(pGeo, petalMat);
      p.scale.set(0.72, 0.32, 1.52);
      p.position.set(Math.cos(a) * 0.22, 0.06, Math.sin(a) * 0.22);
      p.rotation.y = -a + Math.PI / 2;
      p.rotation.x = 0.5;
      head.add(p);
      petals.push(p);
    }
    this.addEyes(head, eyeMat, 0.055, 0.02, 0.12);
    g.add(head);
    parts.head = head;
    parts.petals = petals;
    parts.baseHeight = 1.1;
  }

  // === 15. ASH PORCUPINE (Infernal / Marksman) ===
  private buildAshPorcupine(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; legs?: THREE.Object3D[]; baseHeight: number }
  ) {
    const hideMat = reg(this.mat(0x57260b, { roughness: 0.75, sheen: 0.65 }));
    const quillMat = reg(this.mat(0xf97316, { emissive: 0xc2410c, emissiveIntensity: 1.15, roughness: 0.28 }));

    const body = new THREE.Mesh(this.geo('porcBody', () => new THREE.SphereGeometry(0.28, 22, 16)), hideMat);
    body.scale.set(1.0, 0.84, 1.25);
    body.position.set(0, 0.31, -0.02);
    g.add(body);

    for (let i = 0; i < 10; i++) {
      const row = Math.floor(i / 5);
      const col = (i % 5) - 2;
      const quill = new THREE.Mesh(
        this.taperedSplineGeo(`porcQ_${i}`, [[col * 0.08, 0.38 - row * 0.05, 0.0 - row * 0.14], [col * 0.17, 0.64 - row * 0.08, -0.22 - row * 0.2]], 0.028, 0.004, 10, 8),
        quillMat
      );
      g.add(quill);
    }

    const head = new THREE.Group();
    head.position.set(0, 0.34, 0.31);
    const snout = new THREE.Mesh(
      this.taperedSplineGeo('porcSnout', [[0, 0, -0.04], [0, -0.02, 0.18]], 0.11, 0.032, 12, 12),
      hideMat
    );
    head.add(snout);
    this.addEyes(head, eyeMat, 0.06, 0.03, 0.05);
    g.add(head);
    parts.head = head;

    parts.legs = this.addQuadrupedLegs(g, hideMat, quillMat, [[-0.16, 0.16], [0.16, 0.16], [-0.16, -0.18], [0.16, -0.18]], 0.2, 0.048);
    parts.baseHeight = 0.88;
  }

  // === 16. CELESTIAL KIRIN (Astral / Guardian) ===
  private buildCelestialKirin(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; tail?: THREE.Object3D; legs?: THREE.Object3D[]; baseHeight: number }
  ) {
    const scaleMat = reg(this.mat(0x4f46e5, { roughness: 0.32, metalness: 0.42, scales: true, clearcoat: 0.38 }));
    const bellyMat = reg(this.mat(0xc7d2fe, { roughness: 0.48, sheen: 0.65 }));
    const goldMat = reg(this.mat(0xfbbf24, { metalness: 0.84, roughness: 0.26 }));
    const maneMat = reg(this.mat(0x38bdf8, { emissive: 0x0284c7, emissiveIntensity: 1.25, roughness: 0.28 }));

    this.addSculptedTorso(g, 'kirinBody', scaleMat, {
      y: 0.49,
      length: 0.52,
      chestRadius: 0.205,
      waistRadius: 0.165,
      rumpRadius: 0.18,
      tiltX: -0.1,
    });
    const chest = new THREE.Mesh(this.geo('kirinChest', () => new THREE.SphereGeometry(0.21, 22, 16)), bellyMat);
    chest.scale.set(0.95, 1.08, 1.0);
    chest.position.set(0, 0.54, 0.22);
    g.add(chest);

    // Flowing celestial mane crest
    const mane = new THREE.Mesh(
      this.taperedSplineGeo('kirinMane', [[0, 0.58, 0.28], [0, 0.78, 0.24], [0, 0.95, 0.2]], 0.09, 0.032, 16, 12),
      maneMat
    );
    g.add(mane);

    const head = new THREE.Group();
    head.position.set(0, 0.92, 0.34);
    const neck = new THREE.Mesh(
      this.taperedSplineGeo('kirinNeck', [[0, -0.34, -0.1], [0, -0.14, -0.03], [0, 0.0, 0.0]], 0.12, 0.082, 16, 12),
      scaleMat
    );
    const snout = new THREE.Mesh(this.geo('kirinHead', () => new THREE.SphereGeometry(0.13, 22, 16)), scaleMat);
    snout.scale.set(0.86, 0.84, 1.42);
    const horn = new THREE.Mesh(
      this.taperedSplineGeo('kirinHorn', [[0, 0.08, 0.06], [0, 0.28, -0.02]], 0.032, 0.006, 14, 10),
      goldMat
    );
    head.add(neck, snout, horn);
    this.addEyes(head, eyeMat, 0.07, 0.04, 0.12);
    g.add(head);
    parts.head = head;

    const tail = new THREE.Mesh(
      this.taperedSplineGeo('kirinTail', [[0, 0.48, -0.26], [0, 0.56, -0.44], [0, 0.42, -0.58]], 0.045, 0.07, 16, 12),
      maneMat
    );
    g.add(tail);
    parts.tail = tail;

    parts.legs = this.addQuadrupedLegs(g, scaleMat, goldMat, [[-0.14, 0.22], [0.14, 0.22], [-0.14, -0.22], [0.14, -0.22]], 0.44, 0.046);
    parts.baseHeight = 1.35;
  }

  // === 17. AETHER GRIFFIN (Cyborg / Marksman) ===
  private buildAetherGriffin(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; wings?: THREE.Object3D[]; legs?: THREE.Object3D[]; baseHeight: number }
  ) {
    const bronzeMat = reg(this.mat(0xd99b26, { metalness: 0.78, roughness: 0.28 }));
    const bodyMat = reg(this.mat(0x334155, { roughness: 0.48, metalness: 0.34 }));

    this.addSculptedTorso(g, 'grifBody', bodyMat, {
      y: 0.48,
      length: 0.48,
      chestRadius: 0.205,
      waistRadius: 0.165,
      rumpRadius: 0.175,
      tiltX: -0.14,
    });
    const breast = new THREE.Mesh(this.geo('griffinBreast', () => new THREE.SphereGeometry(0.21, 22, 16)), bronzeMat);
    breast.scale.set(0.98, 1.06, 1.0);
    breast.position.set(0, 0.58, 0.18);
    g.add(breast);

    const head = new THREE.Group();
    head.position.set(0, 0.86, 0.31);
    const skull = new THREE.Mesh(this.geo('falconHead', () => new THREE.SphereGeometry(0.14, 20, 16)), bronzeMat);
    const beak = new THREE.Mesh(
      this.taperedSplineGeo('grifBeak', [[0, 0, 0.11], [0, -0.05, 0.24]], 0.045, 0.008, 12, 10),
      bronzeMat
    );
    head.add(skull, beak);
    this.addEyes(head, eyeMat, 0.068, 0.03, 0.115);
    g.add(head);
    parts.head = head;

    const wingL = this.buildFeatheredWing(-1, bronzeMat, bodyMat, 0.66, 0.28);
    wingL.position.set(-0.2, 0.66, 0.05);
    const wingR = this.buildFeatheredWing(1, bronzeMat, bodyMat, 0.66, 0.28);
    wingR.position.set(0.2, 0.66, 0.05);
    g.add(wingL, wingR);
    parts.wings = [wingL, wingR];

    parts.legs = this.addQuadrupedLegs(g, bodyMat, bronzeMat, [[-0.14, 0.2], [0.14, 0.2], [-0.14, -0.21], [0.14, -0.21]], 0.42, 0.046);
    parts.baseHeight = 1.26;
  }

  // === 18. HELLHOUND CERBERUS (Infernal / Assassin) ===
  private buildCerberus(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; tail?: THREE.Object3D; legs?: THREE.Object3D[]; baseHeight: number }
  ) {
    const obsidianMat = reg(this.mat(0x27272a, { roughness: 0.5, metalness: 0.28, sheen: 0.4 }));
    const ironCollarMat = reg(this.mat(0x18181b, { roughness: 0.34, metalness: 0.72 }));
    const lavaMat = reg(this.mat(0xef4444, { emissive: 0xdc2626, emissiveIntensity: 1.45, roughness: 0.28 }));

    this.addSculptedTorso(g, 'cerbBody', obsidianMat, {
      y: 0.44,
      length: 0.48,
      chestRadius: 0.195,
      waistRadius: 0.155,
      rumpRadius: 0.17,
      tiltX: -0.14,
    });

    // Fitted dark-iron neck collar with subtle glowing magma crest gems
    const collar = new THREE.Mesh(this.geo('cerbCollarFitted', () => new THREE.TorusGeometry(0.175, 0.026, 12, 28)), ironCollarMat);
    collar.position.set(0, 0.52, 0.22);
    collar.rotation.x = 0.52;
    const collarGem = new THREE.Mesh(this.geo('cerbGem', () => new THREE.SphereGeometry(0.045, 14, 12)), lavaMat);
    collarGem.position.set(0, 0.45, 0.36);
    g.add(collar, collarGem);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.61, 0.34);
    for (const [hx, hy, rotY] of [[0, 0.07, 0], [-0.19, -0.02, 0.36], [0.19, -0.02, -0.36]]) {
      const h = new THREE.Group();
      h.position.set(hx, hy, 0);
      h.rotation.y = rotY;
      const neckStub = new THREE.Mesh(
        this.taperedSplineGeo('cerbNeckStub', [[0, -0.08, -0.14], [0, 0, 0]], 0.072, 0.065, 10, 10),
        obsidianMat
      );
      const skull = new THREE.Mesh(this.geo('cerbSkull', () => new THREE.SphereGeometry(0.105, 18, 14)), obsidianMat);
      skull.scale.set(0.95, 0.9, 1.15);
      const snout = new THREE.Mesh(
        this.taperedSplineGeo('cerbSnout', [[0, -0.015, 0.06], [0, -0.03, 0.2]], 0.056, 0.024, 10, 10),
        obsidianMat
      );
      h.add(neckStub, skull, snout);
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(
          this.taperedSplineGeo(`cerbEar_${side}`, [[side * 0.055, 0.07, -0.02], [side * 0.085, 0.17, -0.04]], 0.032, 0.006, 8, 8),
          obsidianMat
        );
        h.add(ear);
      }
      this.addEyes(h, eyeMat, 0.044, 0.025, 0.095);
      headGroup.add(h);
    }
    g.add(headGroup);
    parts.head = headGroup;

    const tail = new THREE.Mesh(
      this.taperedSplineGeo('cerbTail', [[0, 0.42, -0.24], [0, 0.52, -0.45], [0, 0.64, -0.38]], 0.048, 0.012, 16, 10),
      lavaMat
    );
    g.add(tail);
    parts.tail = tail;

    parts.legs = this.addQuadrupedLegs(g, obsidianMat, lavaMat, [[-0.14, 0.2], [0.14, 0.2], [-0.14, -0.2], [0.14, -0.2]], 0.36, 0.048);
    parts.baseHeight = 1.08;
  }

  // === 19. STARLIGHT PHOENIX (Astral / Marksman) ===
  private buildPhoenix(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; wings?: THREE.Object3D[]; tail?: THREE.Object3D; baseHeight: number }
  ) {
    const plumageMat = reg(this.mat(0xa855f7, { roughness: 0.38, emissive: 0x6b21a8, emissiveIntensity: 0.55, clearcoat: 0.32 }));
    const goldMat = reg(this.mat(0xfbbf24, { emissive: 0xd97706, emissiveIntensity: 0.95, metalness: 0.78, roughness: 0.26 }));

    const body = new THREE.Mesh(this.geo('phxBodySmooth', () => new THREE.CapsuleGeometry(0.145, 0.3, 10, 18)), plumageMat);
    body.rotation.x = 0.52;
    body.position.set(0, 0.62, 0.0);
    const breast = new THREE.Mesh(this.geo('phxBreastSmooth', () => new THREE.SphereGeometry(0.16, 20, 16)), plumageMat);
    breast.scale.set(0.95, 1.06, 1.0);
    breast.position.set(0, 0.72, 0.08);
    g.add(body, breast);

    const head = new THREE.Group();
    head.position.set(0, 0.96, 0.16);
    const skull = new THREE.Mesh(this.geo('phxHead', () => new THREE.SphereGeometry(0.11, 20, 16)), goldMat);
    const crest = new THREE.Mesh(
      this.taperedSplineGeo('phxCrest', [[0, 0.06, -0.02], [0, 0.2, -0.16], [0, 0.26, -0.28]], 0.032, 0.005, 14, 10),
      goldMat
    );
    head.add(skull, crest);
    this.addEyes(head, eyeMat, 0.055, 0.02, 0.09);
    g.add(head);
    parts.head = head;

    const wingL = this.buildFeatheredWing(-1, goldMat, plumageMat, 0.68, 0.28);
    wingL.position.set(-0.14, 0.72, 0);
    const wingR = this.buildFeatheredWing(1, goldMat, plumageMat, 0.68, 0.28);
    wingR.position.set(0.14, 0.72, 0);
    g.add(wingL, wingR);
    parts.wings = [wingL, wingR];

    const tail = new THREE.Group();
    tail.position.set(0, 0.46, -0.2);
    for (let i = -1; i <= 1; i++) {
      const plume = new THREE.Mesh(
        this.taperedSplineGeo(`phxPlume_${i}`, [[0, 0, 0], [i * 0.1, -0.08, -0.26], [i * 0.18, -0.18, -0.52]], 0.036, 0.008, 16, 10),
        goldMat
      );
      tail.add(plume);
    }
    g.add(tail);
    parts.tail = tail;
    parts.baseHeight = 1.28;
  }

  // === 20. WORLDTREE ENT (Sylvan / Guardian) ===
  private buildWorldtreeEnt(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; petals?: THREE.Object3D[]; baseHeight: number }
  ) {
    const barkMat = reg(this.mat(0x5e402a, { roughness: 0.85, sheen: 0.45 }));
    const canopyMat = reg(this.mat(0x16a34a, { roughness: 0.72, sheen: 0.8 }));

    const trunkGeo = this.geo('entTrunkLathe', () => {
      const pts = [
        new THREE.Vector2(0.36, 0.0),
        new THREE.Vector2(0.26, 0.22),
        new THREE.Vector2(0.21, 0.56),
        new THREE.Vector2(0.24, 0.84),
      ];
      return new THREE.LatheGeometry(pts, 24);
    });
    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    g.add(trunk);

    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(
        this.taperedSplineGeo(`entArm_${side}`, [[side * 0.2, 0.72, 0], [side * 0.42, 0.58, 0.1], [side * 0.48, 0.34, 0.18]], 0.095, 0.055, 16, 12),
        barkMat
      );
      g.add(arm);
    }

    const head = new THREE.Group();
    head.position.set(0, 0.96, 0);
    const petals: THREE.Object3D[] = [];
    for (const [cx, cy, cz, r] of [[0, 0.14, 0, 0.34], [-0.24, 0.02, 0.06, 0.22], [0.24, 0.02, 0.06, 0.22], [0, 0.06, -0.2, 0.22]]) {
      const bush = new THREE.Mesh(this.geo('entCanopySmooth', () => new THREE.SphereGeometry(1, 20, 16)), canopyMat);
      bush.scale.set(r * 1.08, r * 0.88, r * 1.05);
      bush.position.set(cx, cy, cz);
      head.add(bush);
      petals.push(bush);
    }
    this.addEyes(head, eyeMat, 0.09, -0.14, 0.22);
    g.add(head);
    parts.head = head;
    parts.petals = petals;
    parts.baseHeight = 1.44;
  }

  // === CREEP 1: DIRE TIMBER WOLF ===
  private buildDireWolf(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; tail?: THREE.Object3D; legs?: THREE.Object3D[]; baseHeight: number }
  ) {
    const furMat = reg(this.mat(0x64748b, { roughness: 0.76, sheen: 0.7 }));
    const ruffMat = reg(this.mat(0x94a3b8, { roughness: 0.78, sheen: 0.75 }));
    this.addSculptedTorso(g, 'wolfBody', furMat, {
      y: 0.38,
      length: 0.48,
      chestRadius: 0.17,
      waistRadius: 0.135,
      rumpRadius: 0.15,
      tiltX: -0.08,
    });
    const chestRuff = new THREE.Mesh(this.geo('wolfRuff', () => new THREE.SphereGeometry(0.185, 20, 16)), ruffMat);
    chestRuff.position.set(0, 0.42, 0.18);
    g.add(chestRuff);

    const head = new THREE.Group();
    head.position.set(0, 0.52, 0.31);
    const skull = new THREE.Mesh(this.geo('foxSkull', () => new THREE.SphereGeometry(0.13, 20, 16)), furMat);
    const snout = new THREE.Mesh(
      this.taperedSplineGeo('wolfSnout', [[0, -0.01, 0.08], [0, -0.03, 0.24]], 0.068, 0.025, 10, 10),
      furMat
    );
    head.add(skull, snout);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(
        this.taperedSplineGeo(`wolfEar_${side}`, [[side * 0.07, 0.09, -0.02], [side * 0.1, 0.22, -0.04]], 0.04, 0.008, 10, 10),
        ruffMat
      );
      head.add(ear);
    }
    this.addEyes(head, eyeMat, 0.06, 0.03, 0.11);
    g.add(head);
    parts.head = head;

    const tail = new THREE.Mesh(
      this.taperedSplineGeo('wolfTail', [[0, 0.34, -0.24], [0, 0.38, -0.44], [0, 0.46, -0.54]], 0.065, 0.025, 14, 10),
      ruffMat
    );
    g.add(tail);
    parts.tail = tail;

    parts.legs = this.addQuadrupedLegs(g, furMat, ruffMat, [[-0.12, 0.18], [0.12, 0.18], [-0.12, -0.19], [0.12, -0.19]], 0.3, 0.042);
    parts.baseHeight = 0.9;
  }

  // === CREEP 2: BRAMBLE GOLEM ===
  private buildBrambleGolem(
    g: THREE.Group,
    reg: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial,
    eyeMat: THREE.Material,
    parts: { head?: THREE.Object3D; baseHeight: number }
  ) {
    const stoneMat = reg(this.mat(0x475569, { roughness: 0.82 }));
    const mossMat = reg(this.mat(0x3f6212, { roughness: 0.78, sheen: 0.7 }));

    const torso = new THREE.Mesh(this.geo('golemBodySmooth', () => new THREE.SphereGeometry(0.32, 22, 16)), stoneMat);
    torso.scale.set(1.1, 0.95, 0.9);
    torso.position.set(0, 0.54, 0);
    g.add(torso);

    for (const side of [-1, 1]) {
      const sh = new THREE.Mesh(this.geo('golemShoulderSmooth', () => new THREE.SphereGeometry(0.2, 20, 16)), mossMat);
      sh.position.set(side * 0.33, 0.62, 0);
      g.add(sh);
    }

    const head = new THREE.Group();
    head.position.set(0, 0.88, 0.06);
    const skull = new THREE.Mesh(this.geo('golemHeadSmooth', () => new THREE.SphereGeometry(0.16, 20, 16)), stoneMat);
    head.add(skull);
    this.addEyes(head, eyeMat, 0.06, 0.01, 0.14);
    g.add(head);
    parts.head = head;

    for (const lx of [-0.16, 0.16]) {
      const leg = new THREE.Mesh(this.geo('golemLegSmooth', () => new THREE.CapsuleGeometry(0.09, 0.18, 8, 14)), stoneMat);
      leg.position.set(lx, 0.16, 0);
      g.add(leg);
    }
    parts.baseHeight = 1.24;
  }

  private buildFeatheredWing(
    side: -1 | 1,
    primaryMat: THREE.Material,
    secondaryMat: THREE.Material,
    span: number,
    chord: number
  ): THREE.Group {
    const wing = new THREE.Group();
    const covert = new THREE.Mesh(
      this.taperedSplineGeo(`wCov_${side}`, [[0, 0, 0], [side * span * 0.45, 0.08, -0.04], [side * span * 0.9, 0.02, -0.1]], 0.045, 0.018, 16, 12),
      primaryMat
    );
    wing.add(covert);

    const featherGeo = this.geo('flightFeatherSmooth', () => new THREE.SphereGeometry(0.12, 16, 12));
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const f = new THREE.Mesh(featherGeo, i < 3 ? primaryMat : secondaryMat);
      const lenScale = (1.22 - t * 0.48) * (chord / 0.22);
      f.scale.set(0.3, 0.11, lenScale);
      f.position.set(
        side * (0.1 + (1 - t) * span * 0.72),
        0.03 - t * 0.025,
        -0.08 - (1 - t) * 0.06
      );
      f.rotation.y = side * (-0.36 + t * 0.46);
      f.rotation.z = side * (0.12 - t * 0.16);
      wing.add(f);
    }
    return wing;
  }

  private addEyes(parent: THREE.Group, eyeMat: THREE.Material, xOffset: number, yOffset: number, zOffset: number) {
    const geo = this.geo('eyeSphereSmooth', () => new THREE.SphereGeometry(0.033, 16, 14));
    const pupilGeo = this.geo('eyePupilSmooth', () => new THREE.SphereGeometry(0.019, 12, 10));
    const pupilMat = this.mat(0x09090b, { roughness: 0.04, clearcoat: 1.0 });

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(geo, eyeMat);
      eye.position.set(side * xOffset, yOffset, zOffset);
      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.set(side * xOffset, yOffset, zOffset + 0.018);
      parent.add(eye, pupil);
    }
  }

  /**
   * 3D Realistic Smooth Ultra Commander ("Raja") Sculpted Models
   */
  public createCommanderMesh(commanderId: CommanderId, team: Team): {
    group: THREE.Group;
    head: THREE.Object3D;
    staff: THREE.Object3D;
    cape: THREE.Object3D;
  } {
    const root = new THREE.Group();

    const palette: Record<CommanderId, { armor: number; robe: number; trim: number; glow: number }> = {
      aurelius: { armor: 0xc2781a, robe: 0x7f1d1d, trim: 0xfbbf24, glow: 0xfde047 },
      sylvara: { armor: 0x065f46, robe: 0x064e3b, trim: 0x6ee7b7, glow: 0x34d399 },
      ignis: { armor: 0x1f242d, robe: 0x6b141a, trim: 0xd97706, glow: 0xf97316 },
      tharz: { armor: 0x312e81, robe: 0x1e1b4b, trim: 0xc4b5fd, glow: 0xa78bfa },
    };
    const p = palette[commanderId];

    const armorMat = this.mat(p.armor, { metalness: 0.72, roughness: 0.34, clearcoat: 0.16 });
    const robeMat = this.mat(p.robe, { roughness: 0.8, sheen: 0.88 });
    robeMat.side = THREE.DoubleSide;
    const trimMat = this.mat(p.trim, { metalness: 0.8, roughness: 0.28, clearcoat: 0.14 });
    const skinMat = this.mat(0xd4a889, { roughness: 0.56, sheen: 0.32 });
    const glowMat = this.mat(p.glow, { emissive: p.glow, emissiveIntensity: 1.55, roughness: 0.2 });

    const shadow = new THREE.Mesh(
      this.geo('contactShadow', () => new THREE.CircleGeometry(0.74, 32)),
      new THREE.MeshBasicMaterial({ map: this.contactShadowTex, transparent: true, opacity: 0.68, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    root.add(shadow);

    const ring = new THREE.Mesh(
      this.geo('cmdRing', () => new THREE.RingGeometry(0.56, 0.65, 40)),
      new THREE.MeshBasicMaterial({
        color: team === 'player' ? 0xfbbf24 : 0xf43f5e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    root.add(ring);

    // Sculpted Greaves & Boots
    const bootGeo = this.geo('cmdBootSmooth', () => new THREE.CapsuleGeometry(0.088, 0.32, 8, 16));
    for (const side of [-1, 1]) {
      const boot = new THREE.Mesh(bootGeo, armorMat);
      boot.position.set(side * 0.14, 0.21, 0.02);
      const knee = new THREE.Mesh(this.geo('cmdKneeSmooth', () => new THREE.SphereGeometry(0.082, 16, 12)), trimMat);
      knee.position.set(side * 0.14, 0.42, 0.07);
      root.add(boot, knee);
    }

    // Smooth Lathe Flared Royal Coat
    const tunicGeo = this.geo('cmdTunicLatheSmooth', () => {
      const pts = [
        new THREE.Vector2(0.34, 0.12),
        new THREE.Vector2(0.3, 0.32),
        new THREE.Vector2(0.24, 0.56),
        new THREE.Vector2(0.21, 0.73),
      ];
      return new THREE.LatheGeometry(pts, 28);
    });
    const tunic = new THREE.Mesh(tunicGeo, robeMat);
    root.add(tunic);

    const belt = new THREE.Mesh(this.geo('cmdBeltSmooth', () => new THREE.TorusGeometry(0.22, 0.034, 14, 32)), trimMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.72;
    const buckle = new THREE.Mesh(this.geo('cmdBuckleSmooth', () => new THREE.SphereGeometry(0.056, 16, 12)), glowMat);
    buckle.scale.set(1, 1.2, 0.6);
    buckle.position.set(0, 0.72, 0.23);
    root.add(belt, buckle);

    // Smooth Lathe Armored Cuirass
    const chestGeo = this.geo('cmdCuirassLatheSmooth', () => {
      const pts = [
        new THREE.Vector2(0.2, 0.72),
        new THREE.Vector2(0.25, 0.9),
        new THREE.Vector2(0.29, 1.12),
        new THREE.Vector2(0.23, 1.25),
        new THREE.Vector2(0.11, 1.29),
      ];
      return new THREE.LatheGeometry(pts, 28);
    });
    const cuirass = new THREE.Mesh(chestGeo, armorMat);
    const chestSigil = new THREE.Mesh(this.geo('cmdSigilSmooth', () => new THREE.SphereGeometry(0.068, 18, 14)), glowMat);
    chestSigil.scale.set(1, 1.35, 0.42);
    chestSigil.position.set(0, 1.02, 0.26);
    root.add(cuirass, chestSigil);

    // Layered Anatomical Shoulder Pauldrons & Smooth Articulated Arms
    const pauldronGeo = this.geo('cmdPauldronLayered', () => new THREE.SphereGeometry(0.16, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56));
    const pauldronLowerGeo = this.geo('cmdPauldronRim', () => new THREE.SphereGeometry(0.14, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5));
    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(pauldronGeo, trimMat);
      pauldron.scale.set(1.12, 0.68, 1.12);
      pauldron.position.set(side * 0.27, 1.17, 0);
      pauldron.rotation.z = side * -0.42;

      const pauldronLower = new THREE.Mesh(pauldronLowerGeo, armorMat);
      pauldronLower.scale.set(1.12, 0.65, 1.1);
      pauldronLower.position.set(side * 0.3, 1.09, 0);
      pauldronLower.rotation.z = side * -0.56;
      root.add(pauldron, pauldronLower);

      const arm = new THREE.Mesh(
        this.taperedSplineGeo(`cmdArm_${side}`, [[side * 0.29, 1.1, 0], [side * 0.35, 0.91, 0.04], [side * 0.37, 0.76, 0.16]], 0.068, 0.054, 16, 12),
        armorMat
      );
      root.add(arm);
    }

    // Flowing Mantle Cape
    const cape = new THREE.Mesh(
      this.geo('cmdCapeSmooth', () => new THREE.CylinderGeometry(0.22, 0.48, 1.12, 24, 1, true, Math.PI * 0.58, Math.PI * 0.84)),
      robeMat
    );
    cape.position.set(0, 0.72, -0.09);
    root.add(cape);

    // Distinct Ultra-Smooth Royal Head / Crown / Helm
    const head = new THREE.Group();
    head.position.set(0, 1.44, 0.02);

    const neck = new THREE.Mesh(this.geo('cmdNeckSmooth', () => new THREE.CylinderGeometry(0.082, 0.105, 0.18, 18)), skinMat);
    neck.position.y = -0.12;
    head.add(neck);

    if (commanderId === 'ignis') {
      const helm = new THREE.Mesh(this.geo('ignisHelmSmooth', () => new THREE.SphereGeometry(0.155, 26, 20)), armorMat);
      helm.scale.set(0.92, 1.08, 1.08);
      const brow = new THREE.Mesh(this.geo('ignisBrow', () => new THREE.TorusGeometry(0.15, 0.022, 12, 24, Math.PI)), trimMat);
      brow.rotation.x = Math.PI * 0.46;
      brow.position.set(0, 0.06, 0.03);
      const crest = new THREE.Mesh(
        this.taperedSplineGeo('ignisCrest', [[0, 0.12, 0.08], [0, 0.26, 0.0], [0, 0.28, -0.14]], 0.024, 0.008, 12, 10),
        trimMat
      );
      head.add(helm, brow, crest);
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(
          this.taperedSplineGeo(`ignisHorn_${side}`, [[side * 0.11, 0.09, -0.02], [side * 0.24, 0.22, -0.08], [side * 0.2, 0.36, 0.02]], 0.038, 0.007, 18, 12),
          trimMat
        );
        head.add(horn);
      }
      this.addEyes(head, glowMat, 0.055, 0.02, 0.148);
    } else if (commanderId === 'aurelius') {
      // Sculpted Golden Lion Sovereign Mane Locks + Lion Snout + Jeweled Crown
      const face = new THREE.Mesh(this.geo('cmdFaceSmooth', () => new THREE.SphereGeometry(0.145, 24, 18)), armorMat);
      face.scale.set(0.95, 1.02, 1.12);
      const muzzle = new THREE.Mesh(this.geo('lionMuzzle', () => new THREE.SphereGeometry(0.072, 18, 14)), trimMat);
      muzzle.scale.set(1.08, 0.82, 1.12);
      muzzle.position.set(0, -0.045, 0.13);
      head.add(face, muzzle);

      // Radial sculpted mane tufts wrapping cleanly behind head instead of a giant round ball
      for (let m = 0; m < 7; m++) {
        const angle = ((m - 3) / 3) * 1.15;
        const tuft = new THREE.Mesh(
          this.taperedSplineGeo(
            `lionLock_${m}`,
            [[Math.sin(angle) * 0.12, 0.06, -0.02], [Math.sin(angle) * 0.19, 0.02 - Math.abs(angle) * 0.04, -0.14]],
            0.065,
            0.028,
            10,
            10
          ),
          trimMat
        );
        head.add(tuft);
      }

      const crownRing = new THREE.Mesh(this.geo('crownBaseSmooth', () => new THREE.TorusGeometry(0.135, 0.02, 14, 32)), trimMat);
      crownRing.rotation.x = Math.PI / 2;
      crownRing.position.y = 0.13;
      head.add(crownRing);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const spire = new THREE.Mesh(
          this.taperedSplineGeo(`cSpire_${i}`, [[Math.cos(a) * 0.125, 0.14, Math.sin(a) * 0.125], [Math.cos(a) * 0.135, 0.24, Math.sin(a) * 0.135]], 0.02, 0.004, 8, 8),
          i % 2 === 0 ? glowMat : trimMat
        );
        head.add(spire);
      }
      this.addEyes(head, glowMat, 0.056, 0.03, 0.135);
    } else if (commanderId === 'sylvara') {
      const face = new THREE.Mesh(this.geo('cmdFaceSmooth', () => new THREE.SphereGeometry(0.145, 24, 18)), skinMat);
      face.scale.set(0.92, 1.05, 1.0);
      const hair = new THREE.Mesh(this.geo('empHairSmooth', () => new THREE.SphereGeometry(0.162, 22, 16)), robeMat);
      hair.position.set(0, 0.02, -0.04);
      head.add(hair, face);
      for (const side of [-1, 1]) {
        const ant = new THREE.Mesh(
          this.taperedSplineGeo(`empAnt_${side}`, [[side * 0.08, 0.12, 0], [side * 0.22, 0.28, -0.04], [side * 0.28, 0.42, 0.02]], 0.02, 0.006, 16, 10),
          trimMat
        );
        head.add(ant);
      }
      this.addEyes(head, glowMat, 0.052, 0.02, 0.135);
    } else {
      const hood = new THREE.Mesh(
        this.geo('tharzHoodLathe', () => {
          const pts = [
            new THREE.Vector2(0.19, -0.1),
            new THREE.Vector2(0.195, 0.04),
            new THREE.Vector2(0.16, 0.16),
            new THREE.Vector2(0.04, 0.26),
            new THREE.Vector2(0.0, 0.28),
          ];
          return new THREE.LatheGeometry(pts, 24);
        }),
        robeMat
      );
      hood.position.set(0, 0.02, -0.03);
      const face = new THREE.Mesh(this.geo('cmdFaceSmooth', () => new THREE.SphereGeometry(0.14, 22, 16)), armorMat);
      const crescent = new THREE.Mesh(this.geo('crownArcSmooth', () => new THREE.TorusGeometry(0.17, 0.022, 14, 32, Math.PI)), trimMat);
      crescent.position.set(0, 0.18, 0.04);
      crescent.rotation.z = Math.PI;
      head.add(hood, face, crescent);
      this.addEyes(head, glowMat, 0.055, 0.01, 0.13);
    }
    root.add(head);

    // Sculpted Royal Scepter / Halberd / Astrolabe
    const staff = new THREE.Group();
    staff.position.set(0.42, 0.85, 0.16);
    const pole = new THREE.Mesh(this.geo('staffPoleSmooth', () => new THREE.CylinderGeometry(0.026, 0.032, 1.62, 16)), trimMat);
    staff.add(pole);

    if (commanderId === 'ignis') {
      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(0, -0.14);
      bladeShape.quadraticCurveTo(0.24, 0, 0.18, 0.24);
      bladeShape.lineTo(0, 0.14);
      bladeShape.closePath();
      const blade = new THREE.Mesh(
        this.geo('halberdExtrude', () => new THREE.ExtrudeGeometry(bladeShape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 3 })),
        trimMat
      );
      blade.rotation.y = Math.PI / 2;
      blade.position.set(-0.011, 0.65, 0.04);
      const core = new THREE.Mesh(this.geo('staffOrbSmooth', () => new THREE.SphereGeometry(0.075, 18, 14)), glowMat);
      core.position.y = 0.88;
      staff.add(blade, core);
    } else if (commanderId === 'tharz') {
      const astroRing = new THREE.Mesh(this.geo('astroRingSmooth', () => new THREE.TorusGeometry(0.16, 0.018, 12, 32)), trimMat);
      astroRing.position.y = 0.84;
      const astroRing2 = new THREE.Mesh(this.geo('astroRingSmooth', () => new THREE.TorusGeometry(0.16, 0.018, 12, 32)), trimMat);
      astroRing2.rotation.y = Math.PI / 2;
      astroRing2.position.y = 0.84;
      const orb = new THREE.Mesh(this.geo('staffOrbSmooth', () => new THREE.SphereGeometry(0.085, 18, 14)), glowMat);
      orb.position.y = 0.84;
      staff.add(astroRing, astroRing2, orb);
    } else {
      const orb = new THREE.Mesh(this.geo('staffOrbSmooth', () => new THREE.SphereGeometry(0.105, 20, 16)), glowMat);
      orb.position.y = 0.85;
      const halo = new THREE.Mesh(this.geo('staffHaloSmooth', () => new THREE.TorusGeometry(0.14, 0.016, 12, 28)), trimMat);
      halo.position.y = 0.85;
      staff.add(orb, halo);
    }
    root.add(staff);

    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    return { group: root, head, staff, cape };
  }

  public dispose(): void {
    for (const g of this.sharedGeoCache.values()) {
      g.dispose();
    }
    this.sharedGeoCache.clear();
  }
}
