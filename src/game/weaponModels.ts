import * as THREE from 'three';
import { WeaponDef } from '../types/game';
import { RANK_STYLES } from '../data/weapons';

export interface WeaponViewModel {
  root: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  muzzlePointLeft?: THREE.Object3D;
  muzzleFlashLeft?: THREE.Mesh;
  spinner?: THREE.Object3D;
  leftBlade?: THREE.Group;
  rightBlade?: THREE.Group;
  leftGun?: THREE.Group;
  rightGun?: THREE.Group;
  setStealthOpacity?: (opacity: number) => void;
  dispose: () => void;
}

/**
 * Builds a crisp, voxel-machined 6-10 part composite 3D weapon viewmodel.
 * Varied roughness/metalness across adjacent parts + rank-colored emissive core.
 */
export function buildWeaponViewModel(
  weapon: WeaponDef,
  voxelPattern: THREE.CanvasTexture,
): WeaponViewModel {
  const root = new THREE.Group();
  const rankColor = new THREE.Color(RANK_STYLES[weapon.rank].hex);

  const isDarkObsidian =
    weapon.archetype === 'bird_strike' ||
    weapon.archetype === 'dual_blades' ||
    weapon.archetype === 'checkmate_sniper' ||
    weapon.archetype === 'crow_nightmare' ||
    weapon.archetype === 'kurozakura_saisei' ||
    weapon.archetype === 'kakuzakura_hakai';

  const isEmeraldInori =
    weapon.archetype === 'inori_seimu' ||
    weapon.archetype === 'inori_senga' ||
    weapon.archetype === 'inori_kouka';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(weapon.primaryColor),
    map: voxelPattern,
    roughness: isDarkObsidian ? 0.34 : 0.42,
    metalness: isDarkObsidian ? 0.86 : 0.78,
  });

  const gripMat = new THREE.MeshStandardMaterial({
    color: isDarkObsidian ? 0x09090b : 0x111827,
    roughness: isDarkObsidian ? 0.68 : 0.85,
    metalness: isDarkObsidian ? 0.28 : 0.12,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: isDarkObsidian ? 0x27272a : 0x94a3b8,
    roughness: isDarkObsidian ? 0.18 : 0.22,
    metalness: 0.94,
  });

  const edgeSilverMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.16,
    metalness: 0.96,
  });

  const usesAccentEmissive =
    isDarkObsidian ||
    isEmeraldInori ||
    weapon.archetype === 'yumeyo_naginata' ||
    weapon.archetype === 'sloth_creature' ||
    weapon.archetype === 'anima_ghostwriter' ||
    weapon.archetype === 'prototype_spring';

  const isProtoSpring = weapon.archetype === 'prototype_spring';
  const accentColorObj = new THREE.Color(weapon.accentColor);
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColorObj,
    emissive: usesAccentEmissive ? accentColorObj : rankColor,
    emissiveIntensity: isDarkObsidian
      ? 1.15
      : weapon.archetype === 'yumeyo_naginata' || isProtoSpring
      ? 1.55
      : isEmeraldInori
      ? 1.35
      : 0.85 + weapon.rank * 0.18,
    roughness: 0.22,
    metalness: 0.55,
  });

  const champagneGoldMat = new THREE.MeshStandardMaterial({
    color: 0xd6b87c,
    roughness: 0.24,
    metalness: 0.88,
  });

  const crystalVioletMat = new THREE.MeshStandardMaterial({
    color: 0xc4b5fd,
    emissive: 0x9333ea,
    emissiveIntensity: 1.25,
    transparent: true,
    opacity: 0.78,
    roughness: 0.14,
    metalness: 0.25,
  });

  const lanternGlassMat = new THREE.MeshStandardMaterial({
    color: 0x6ee7b7,
    emissive: 0x10b981,
    emissiveIntensity: 1.05,
    transparent: true,
    opacity: 0.52,
    roughness: 0.12,
    metalness: 0.15,
  });

  const muzzlePoint = new THREE.Object3D();
  let muzzlePointLeft: THREE.Object3D | undefined;
  let spinner: THREE.Object3D | undefined;
  let leftBlade: THREE.Group | undefined;
  let rightBlade: THREE.Group | undefined;
  let leftGun: THREE.Group | undefined;
  let rightGun: THREE.Group | undefined;
  const geometries: THREE.BufferGeometry[] = [];

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    parent: THREE.Object3D = root,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    const g = new THREE.BoxGeometry(w, h, d);
    geometries.push(g);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  };

  const addCyl = (
    rt: number,
    rb: number,
    len: number,
    segs: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    parent: THREE.Object3D = root,
    rx = Math.PI / 2,
  ) => {
    const g = new THREE.CylinderGeometry(rt, rb, len, segs);
    geometries.push(g);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    parent.add(m);
    return m;
  };

  // Build silhouette by archetype (6-10 distinct voxel/machined parts)
  switch (weapon.archetype) {
    case 'smg':
    case 'assault':
    case 'lmg': {
      const isLmg = weapon.archetype === 'lmg';
      const isSmg = weapon.archetype === 'smg';
      const len = isLmg ? 0.56 : isSmg ? 0.36 : 0.48;
      // Primary receiver
      addBox(0.085, 0.11, len, 0, 0, -0.1, bodyMat);
      // Top rail + pixel sight
      addBox(0.05, 0.025, len * 0.72, 0, 0.068, -0.09, steelMat);
      addBox(0.042, 0.045, 0.065, 0, 0.098, -0.02, gripMat);
      addBox(0.014, 0.014, 0.012, 0, 0.1, -0.02, accentMat);
      // Grip & magazine
      addBox(0.052, 0.13, 0.06, 0, -0.1, 0.06, gripMat, root, 0.25);
      if (isLmg) {
        addCyl(0.075, 0.075, 0.11, 10, 0, -0.11, -0.11, gripMat, root, Math.PI / 2);
        addBox(0.092, 0.02, 0.09, 0, -0.11, -0.11, accentMat);
      } else {
        addBox(0.044, 0.15, 0.058, 0, -0.12, -0.11, steelMat, root, -0.18);
      }
      // Barrel & shroud
      addBox(0.06, 0.065, len * 0.45, 0, 0.01, -0.1 - len * 0.62, gripMat);
      addCyl(0.016, 0.018, 0.22, 8, 0, 0.01, -0.1 - len * 0.78, steelMat);
      // Rank emissive side strip
      addBox(0.09, 0.02, len * 0.5, 0, 0.01, -0.11, accentMat);
      muzzlePoint.position.set(0, 0.01, -0.1 - len * 0.96);
      break;
    }

    case 'gatling': {
      // Heavy rotary housing
      addBox(0.14, 0.14, 0.34, 0, -0.02, -0.04, bodyMat);
      addBox(0.12, 0.04, 0.14, 0, 0.08, 0.04, steelMat); // top handle
      addBox(0.06, 0.14, 0.07, 0, -0.13, 0.05, gripMat, root, 0.2);
      addCyl(0.085, 0.085, 0.13, 12, 0, -0.11, -0.08, gripMat, root, Math.PI / 2);
      addBox(0.146, 0.025, 0.24, 0, -0.02, -0.05, accentMat);

      const spinGroup = new THREE.Group();
      spinGroup.position.set(0, -0.02, -0.44);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const bx = Math.cos(ang) * 0.038;
        const by = Math.sin(ang) * 0.038;
        addCyl(0.011, 0.011, 0.48, 6, bx, by, 0, steelMat, spinGroup);
      }
      addCyl(0.058, 0.058, 0.03, 10, 0, 0, -0.18, accentMat, spinGroup);
      addCyl(0.058, 0.058, 0.03, 10, 0, 0, 0.14, bodyMat, spinGroup);
      root.add(spinGroup);
      spinner = spinGroup;
      muzzlePoint.position.set(0, -0.02, -0.7);
      break;
    }

    case 'mini_railgun': {
      // Compact high-speed electromagnetic railgun
      addBox(0.082, 0.105, 0.42, 0, 0, -0.08, bodyMat);
      addBox(0.05, 0.13, 0.058, 0, -0.1, 0.07, gripMat, root, 0.25);
      addBox(0.054, 0.14, 0.072, 0, -0.11, -0.1, steelMat, root, -0.14);
      // Twin compact accelerator rails + glowing plasma coil core
      addBox(0.022, 0.028, 0.44, -0.028, 0.02, -0.42, steelMat);
      addBox(0.022, 0.028, 0.44, 0.028, 0.02, -0.42, steelMat);
      addBox(0.02, 0.022, 0.4, 0, 0.02, -0.4, accentMat);
      // Holographic sight & cooling fins
      addBox(0.044, 0.04, 0.06, 0, 0.085, -0.04, gripMat);
      addBox(0.016, 0.014, 0.014, 0, 0.088, -0.04, accentMat);
      addBox(0.09, 0.022, 0.26, 0, 0.01, -0.12, accentMat);
      muzzlePoint.position.set(0, 0.02, -0.66);
      break;
    }

    case 'pistol':
    case 'revolver':
    case 'railpistol': {
      const isRev = weapon.archetype === 'revolver';
      const isRail = weapon.archetype === 'railpistol';
      addBox(0.052, 0.065, isRail ? 0.34 : 0.27, 0, 0.02, -0.08, bodyMat);
      addBox(0.044, 0.13, 0.055, 0, -0.07, 0.03, gripMat, root, 0.28);
      if (isRev) {
        addCyl(0.036, 0.036, 0.08, 8, 0, 0.01, -0.06, steelMat);
        addCyl(0.014, 0.014, 0.22, 8, 0, 0.03, -0.21, steelMat);
      } else {
        addBox(0.056, 0.038, 0.26, 0, 0.04, -0.08, steelMat);
      }
      if (isRail) {
        addBox(0.062, 0.02, 0.32, 0, 0.03, -0.14, accentMat);
        addBox(0.022, 0.018, 0.36, 0, 0.06, -0.14, steelMat);
      } else {
        addBox(0.058, 0.014, 0.16, 0, 0.02, -0.1, accentMat);
      }
      addBox(0.012, 0.018, 0.014, 0, 0.07, -0.19, accentMat); // front sight
      muzzlePoint.position.set(0, 0.03, isRail ? -0.34 : -0.28);
      break;
    }

    case 'crow_nightmare': {
      // 《クロウ・ナイトメア》 漆黒と銀の鋸歯双刃をモチーフにした二丁拳銃
      // Main sculpted obsidian pistol slide profile (dark matte obsidian chassis)
      const slideShape = new THREE.Shape();
      slideShape.moveTo(-0.105, 0.012);
      slideShape.lineTo(-0.118, 0.056); // Swept raven beavertail rear
      slideShape.lineTo(-0.088, 0.068); // Angled rear sight shroud
      slideShape.lineTo(-0.066, 0.054);
      slideShape.lineTo(0.185, 0.051);
      slideShape.lineTo(0.212, 0.03); // Aggressive chamfered nose
      slideShape.lineTo(0.195, 0.012);
      slideShape.closePath();

      const slideGeo = new THREE.ExtrudeGeometry(slideShape, {
        steps: 1,
        depth: 0.028,
        bevelEnabled: true,
        bevelThickness: 0.0028,
        bevelSize: 0.0022,
        bevelSegments: 2,
      });
      slideGeo.translate(0, 0, -0.014);
      geometries.push(slideGeo);

      // Brushed-silver sculpted side bevel wings flanking the dark obsidian slide
      const sidePlateShape = new THREE.Shape();
      sidePlateShape.moveTo(-0.082, 0.017);
      sidePlateShape.lineTo(-0.095, 0.043);
      sidePlateShape.lineTo(0.165, 0.041);
      sidePlateShape.lineTo(0.192, 0.024);
      sidePlateShape.lineTo(0.18, 0.017);
      sidePlateShape.closePath();

      const sidePlateGeo = new THREE.ExtrudeGeometry(sidePlateShape, {
        steps: 1,
        depth: 0.034,
        bevelEnabled: true,
        bevelThickness: 0.0018,
        bevelSize: 0.0014,
        bevelSegments: 1,
      });
      sidePlateGeo.translate(0, 0, -0.017);
      geometries.push(sidePlateGeo);

      // Sleek dark obsidian lower dust-cover & beveled frame
      const frameShape = new THREE.Shape();
      frameShape.moveTo(-0.095, -0.014);
      frameShape.lineTo(-0.105, 0.014);
      frameShape.lineTo(0.195, 0.014);
      frameShape.lineTo(0.215, -0.008);
      frameShape.lineTo(0.16, -0.018);
      frameShape.lineTo(-0.02, -0.018);
      frameShape.closePath();

      const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
        steps: 1,
        depth: 0.027,
        bevelEnabled: true,
        bevelThickness: 0.0024,
        bevelSize: 0.0018,
        bevelSegments: 1,
      });
      frameGeo.translate(0, 0, -0.0135);
      geometries.push(frameGeo);

      // Scalloped C-notched silver bayonet blade projecting proudly beneath & past barrel (+X forward)
      const bayonetShape = new THREE.Shape();
      bayonetShape.moveTo(0.06, -0.014);
      bayonetShape.lineTo(0.395, 0.002); // Razor tip projecting forward
      bayonetShape.lineTo(0.382, -0.014);
      bayonetShape.lineTo(0.328, -0.036);
      // 3 rhythmic scalloped semicircular C-notches along bottom edge
      bayonetShape.bezierCurveTo(0.317, -0.018, 0.292, -0.018, 0.281, -0.036);
      bayonetShape.lineTo(0.26, -0.035);
      bayonetShape.bezierCurveTo(0.249, -0.017, 0.224, -0.017, 0.213, -0.035);
      bayonetShape.lineTo(0.192, -0.034);
      bayonetShape.bezierCurveTo(0.181, -0.016, 0.156, -0.016, 0.145, -0.032);
      bayonetShape.lineTo(0.075, -0.03);
      bayonetShape.closePath();

      const bayonetGeo = new THREE.ExtrudeGeometry(bayonetShape, {
        steps: 1,
        depth: 0.003,
        bevelEnabled: true,
        bevelThickness: 0.0016,
        bevelSize: 0.0012,
        bevelSegments: 2,
      });
      bayonetGeo.translate(0, 0, -0.0015);
      geometries.push(bayonetGeo);

      // Sculpted ribbed grip + flared circular collar guard matching the reference dagger hilt
      const pistolGripPts = [
        new THREE.Vector2(0.006, -0.064),
        new THREE.Vector2(0.0175, -0.06),
        new THREE.Vector2(0.0215, -0.052), // Flared pommel collar
        new THREE.Vector2(0.014, -0.046),
        new THREE.Vector2(0.0165, -0.036),
        new THREE.Vector2(0.013, -0.026),
        new THREE.Vector2(0.0165, -0.016),
        new THREE.Vector2(0.013, -0.006),
        new THREE.Vector2(0.0165, 0.005),
        new THREE.Vector2(0.0132, 0.016),
        new THREE.Vector2(0.0162, 0.028),
        new THREE.Vector2(0.0235, 0.044), // Flared circular upper guard collar
        new THREE.Vector2(0.024, 0.052),
        new THREE.Vector2(0.014, 0.056),
      ];
      const pistolGripGeo = new THREE.LatheGeometry(pistolGripPts, 16);
      geometries.push(pistolGripGeo);

      const collarRingGeo = new THREE.TorusGeometry(0.0205, 0.0022, 8, 20);
      geometries.push(collarRingGeo);

      // Notched reverse-stiletto pommel spur under the grip bottom
      const spurShape = new THREE.Shape();
      spurShape.moveTo(-0.007, 0);
      spurShape.quadraticCurveTo(-0.007, -0.044, 0.001, -0.092);
      spurShape.lineTo(0.0095, -0.054);
      spurShape.bezierCurveTo(0.003, -0.049, 0.003, -0.036, 0.0095, -0.031);
      spurShape.lineTo(0.0095, -0.022);
      spurShape.lineTo(0.003, -0.022);
      spurShape.lineTo(0.003, -0.014);
      spurShape.lineTo(0.0095, -0.014);
      spurShape.lineTo(0.008, 0);
      spurShape.closePath();

      const spurGeo = new THREE.ExtrudeGeometry(spurShape, {
        steps: 1,
        depth: 0.0024,
        bevelEnabled: true,
        bevelThickness: 0.0012,
        bevelSize: 0.0009,
        bevelSegments: 1,
      });
      spurGeo.translate(0, 0, -0.0012);
      geometries.push(spurGeo);

      muzzlePointLeft = new THREE.Object3D();

      const buildNightmarePistol = (side: 1 | -1) => {
        const gun = new THREE.Group();
        gun.position.set(side === 1 ? 0 : -0.54, 0.075, -0.03);

        const bodyPivot = new THREE.Group();
        bodyPivot.rotation.set(0, side * 0.05, side * -0.055);
        gun.add(bodyPivot);

        // Dark obsidian frame + dark obsidian upper slide + brushed-silver sculpted side bevel plates
        const frameMesh = new THREE.Mesh(frameGeo, gripMat);
        frameMesh.rotation.y = Math.PI / 2;
        bodyPivot.add(frameMesh);

        const slideMesh = new THREE.Mesh(slideGeo, bodyMat);
        slideMesh.rotation.y = Math.PI / 2;
        bodyPivot.add(slideMesh);

        const sidePlatesMesh = new THREE.Mesh(sidePlateGeo, edgeSilverMat);
        sidePlatesMesh.rotation.y = Math.PI / 2;
        bodyPivot.add(sidePlatesMesh);

        // Crisp silver top-spine inlay + razor-thin violet sight veins & micro tritium sights
        addBox(0.01, 0.005, 0.25, 0, 0.054, -0.045, steelMat, bodyPivot);
        addBox(0.039, 0.0035, 0.22, 0, 0.022, -0.06, accentMat, bodyPivot);
        addBox(0.004, 0.006, 0.007, 0, 0.057, -0.185, accentMat, bodyPivot);
        addBox(0.005, 0.008, 0.008, -0.0085, 0.064, 0.088, steelMat, bodyPivot);
        addBox(0.005, 0.008, 0.008, 0.0085, 0.064, 0.088, steelMat, bodyPivot);
        addBox(0.0032, 0.0042, 0.0042, -0.0085, 0.066, 0.092, accentMat, bodyPivot);
        addBox(0.0032, 0.0042, 0.0042, 0.0085, 0.066, 0.092, accentMat, bodyPivot);

        // Precision dual-layered extended barrel + silver muzzle brake collar
        addCyl(0.0105, 0.0115, 0.24, 12, 0, 0.032, -0.175, steelMat, bodyPivot);
        addCyl(0.0132, 0.0132, 0.04, 12, 0, 0.032, -0.27, edgeSilverMat, bodyPivot);

        // Underbarrel scalloped C-notched silver bayonet + obsidian fuller vein
        const bayonet = new THREE.Mesh(bayonetGeo, edgeSilverMat);
        bayonet.rotation.y = Math.PI / 2;
        bodyPivot.add(bayonet);
        addBox(0.0048, 0.0085, 0.24, 0, -0.017, -0.2, bodyMat, bodyPivot);
        addBox(0.0056, 0.0038, 0.2, 0, -0.016, -0.2, accentMat, bodyPivot);

        // Trigger guard loop + silver trigger
        addBox(0.011, 0.007, 0.055, 0, -0.044, -0.012, gripMat, bodyPivot);
        addBox(0.011, 0.03, 0.008, 0, -0.03, -0.038, gripMat, bodyPivot);
        addBox(0.005, 0.019, 0.006, 0, -0.025, -0.01, edgeSilverMat, bodyPivot, -0.32);

        // Sculpted ribbed grip + flared collar + notched reverse stiletto pommel spur
        const gripPivot = new THREE.Group();
        gripPivot.position.set(0, -0.056, 0.062);
        gripPivot.rotation.x = 0.34;
        bodyPivot.add(gripPivot);

        gripPivot.add(new THREE.Mesh(pistolGripGeo, gripMat));
        const gripCollar = new THREE.Mesh(collarRingGeo, accentMat);
        gripCollar.rotation.x = Math.PI / 2;
        gripCollar.position.set(0, 0.042, 0);
        gripPivot.add(gripCollar);

        const pommelBand = new THREE.Mesh(collarRingGeo, steelMat);
        pommelBand.rotation.x = Math.PI / 2;
        pommelBand.position.set(0, -0.052, 0);
        gripPivot.add(pommelBand);

        addCyl(0.0055, 0.0062, 0.022, 10, 0, -0.071, 0, steelMat, gripPivot, 0);
        const spurMesh = new THREE.Mesh(spurGeo, edgeSilverMat);
        spurMesh.position.set(0, -0.079, 0);
        spurMesh.rotation.y = Math.PI / 2;
        gripPivot.add(spurMesh);
        addBox(0.0036, 0.046, 0.0045, 0, -0.104, 0, bodyMat, gripPivot);

        const mp = side === 1 ? muzzlePoint : muzzlePointLeft!;
        mp.position.set(0, 0.032, -0.305);
        bodyPivot.add(mp);

        root.add(gun);
        return gun;
      };

      rightGun = buildNightmarePistol(1);
      leftGun = buildNightmarePistol(-1);
      break;
    }

    case 'exterminate_laser': {
      // High-output convergence laser cannon
      addBox(0.068, 0.088, 0.36, 0, 0.01, -0.08, bodyMat);
      addBox(0.046, 0.135, 0.058, 0, -0.085, 0.05, gripMat, root, 0.26);
      addBox(0.076, 0.034, 0.34, 0, 0.048, -0.16, steelMat);
      // Laser emitter prongs & crimson core
      addBox(0.018, 0.024, 0.26, -0.03, 0.025, -0.34, steelMat);
      addBox(0.018, 0.024, 0.26, 0.03, 0.025, -0.34, steelMat);
      addCyl(0.018, 0.022, 0.3, 10, 0, 0.025, -0.32, accentMat);
      addBox(0.076, 0.018, 0.24, 0, 0.01, -0.1, accentMat);
      muzzlePoint.position.set(0, 0.025, -0.49);
      break;
    }

    case 'shotgun':
    case 'heavy_shotgun': {
      const isHeavy = weapon.archetype === 'heavy_shotgun';
      addBox(isHeavy ? 0.095 : 0.075, isHeavy ? 0.11 : 0.095, isHeavy ? 0.5 : 0.44, 0, 0, -0.08, bodyMat);
      addBox(0.052, 0.13, 0.065, 0, -0.09, 0.08, gripMat, root, 0.28);
      if (isHeavy) {
        // Twin dragon-choke barrels
        addCyl(0.02, 0.022, 0.56, 8, -0.022, 0.036, -0.44, steelMat);
        addCyl(0.02, 0.022, 0.56, 8, 0.022, 0.036, -0.44, steelMat);
        addBox(0.078, 0.048, 0.14, 0, 0.036, -0.66, gripMat); // long choke shroud
      } else {
        addCyl(0.019, 0.019, 0.44, 8, 0, 0.035, -0.38, steelMat); // upper barrel
      }
      addCyl(0.016, 0.016, 0.38, 8, 0, -0.005, -0.35, gripMat); // mag tube
      addBox(0.072, 0.052, 0.18, 0, -0.015, -0.28, bodyMat); // pump
      addBox(isHeavy ? 0.1 : 0.08, 0.02, 0.24, 0, 0.025, -0.12, accentMat);
      addBox(0.016, 0.018, 0.02, 0, 0.068, isHeavy ? -0.71 : -0.56, accentMat);
      muzzlePoint.position.set(0, 0.035, isHeavy ? -0.75 : -0.62);
      break;
    }

    case 'inori_senga': {
      // 《祈・閃牙》 刀型重装ショットガン (Heavy gunblade shotgun with katana spine & emerald wind fuller)
      addBox(0.082, 0.095, 0.44, 0, -0.01, -0.08, bodyMat);
      addBox(0.05, 0.135, 0.062, 0, -0.095, 0.08, gripMat, root, 0.28);
      // Twin tight-choke heavy barrels under the katana spine
      addCyl(0.017, 0.019, 0.54, 10, -0.019, 0.012, -0.42, steelMat);
      addCyl(0.017, 0.019, 0.54, 10, 0.019, 0.012, -0.42, steelMat);
      addBox(0.068, 0.044, 0.2, 0, -0.024, -0.3, gripMat); // pump grip
      // Circular katana tsuba guard around receiver front
      addCyl(0.062, 0.062, 0.014, 14, 0, 0.028, -0.16, steelMat);
      addCyl(0.066, 0.066, 0.008, 14, 0, 0.028, -0.16, accentMat);
      // Long katana blade integrated along upper chassis extending past muzzle
      addBox(0.012, 0.044, 0.72, 0, 0.062, -0.46, edgeSilverMat);
      addBox(0.006, 0.012, 0.72, 0, 0.086, -0.46, bodyMat);
      addBox(0.015, 0.01, 0.64, 0, 0.072, -0.46, accentMat);
      // Angled kissaki blade tip
      addBox(0.011, 0.036, 0.14, 0, 0.054, -0.84, edgeSilverMat, root, -0.18);
      muzzlePoint.position.set(0, 0.016, -0.72);
      break;
    }

    case 'bird_strike': {
      // Sleek matte-black stealth tactical shotgun with twin dark-titanium vented barrels & feather fins
      addBox(0.084, 0.098, 0.46, 0, 0, -0.09, bodyMat);
      addBox(0.05, 0.132, 0.06, 0, -0.095, 0.08, gripMat, root, 0.28);
      // Side obsidian wing-shroud panels (tight predatory silhouette)
      addBox(0.014, 0.056, 0.34, -0.048, 0.012, -0.18, steelMat, root, 0, 0, -0.18);
      addBox(0.014, 0.056, 0.34, 0.048, 0.012, -0.18, steelMat, root, 0, 0, 0.18);
      // Over/under wide-bore matte dark barrels
      addCyl(0.022, 0.022, 0.48, 10, -0.018, 0.034, -0.4, steelMat);
      addCyl(0.022, 0.022, 0.48, 10, 0.018, 0.034, -0.4, steelMat);
      addCyl(0.017, 0.017, 0.42, 8, 0, -0.008, -0.36, gripMat);
      // Angled predator muzzle compensator
      addBox(0.072, 0.046, 0.1, 0, 0.034, -0.64, bodyMat);
      addBox(0.068, 0.018, 0.2, 0, -0.018, -0.3, gripMat); // textured pump
      // Razor-thin crimson stealth lines + holographic sight
      addBox(0.092, 0.01, 0.3, 0, 0.026, -0.12, accentMat);
      addBox(0.04, 0.036, 0.068, 0, 0.072, -0.05, gripMat);
      addBox(0.012, 0.012, 0.014, 0, 0.076, -0.05, accentMat);
      muzzlePoint.position.set(0, 0.034, -0.71);
      break;
    }

    case 'dual_blades': {
      // 《宵闇の黒鴉》 Refined double-ended serrated raven combat daggers (left + right symmetric)
      const mainBladeShape = new THREE.Shape();
      mainBladeShape.moveTo(-0.016, 0);
      mainBladeShape.quadraticCurveTo(-0.019, 0.17, -0.002, 0.325);
      mainBladeShape.lineTo(0.003, 0.328);
      mainBladeShape.lineTo(0.018, 0.252);
      mainBladeShape.lineTo(0.023, 0.245);
      // 3 rhythmic scalloped semicircular serration notches + hooked teeth along back edge
      mainBladeShape.lineTo(0.023, 0.224);
      mainBladeShape.bezierCurveTo(0.0075, 0.216, 0.0075, 0.192, 0.023, 0.184);
      mainBladeShape.lineTo(0.022, 0.16);
      mainBladeShape.bezierCurveTo(0.0065, 0.152, 0.0065, 0.128, 0.022, 0.12);
      mainBladeShape.lineTo(0.021, 0.096);
      mainBladeShape.bezierCurveTo(0.006, 0.088, 0.006, 0.064, 0.021, 0.056);
      mainBladeShape.lineTo(0.019, 0.028);
      mainBladeShape.quadraticCurveTo(0.01, 0.016, 0.016, 0);
      mainBladeShape.closePath();

      const mainBladeGeo = new THREE.ExtrudeGeometry(mainBladeShape, {
        steps: 1,
        depth: 0.0026,
        bevelEnabled: true,
        bevelThickness: 0.0016,
        bevelSize: 0.0013,
        bevelSegments: 2,
      });
      mainBladeGeo.translate(0, 0, -0.0013);
      geometries.push(mainBladeGeo);

      // Dark obsidian fuller core running up the main blade
      const fullerCoreShape = new THREE.Shape();
      fullerCoreShape.moveTo(-0.0045, 0.006);
      fullerCoreShape.quadraticCurveTo(-0.0055, 0.145, 0.001, 0.265);
      fullerCoreShape.lineTo(0.0055, 0.238);
      fullerCoreShape.quadraticCurveTo(0.0035, 0.125, 0.0055, 0.006);
      fullerCoreShape.closePath();

      const fullerCoreGeo = new THREE.ExtrudeGeometry(fullerCoreShape, {
        steps: 1,
        depth: 0.0044,
        bevelEnabled: true,
        bevelThickness: 0.001,
        bevelSize: 0.0008,
        bevelSegments: 1,
      });
      fullerCoreGeo.translate(0, 0, -0.0022);
      geometries.push(fullerCoreGeo);

      // Reverse-pommel compact stiletto blade with crisp asymmetric stepped notches
      const tailBladeShape = new THREE.Shape();
      tailBladeShape.moveTo(-0.0085, 0);
      tailBladeShape.quadraticCurveTo(-0.009, -0.068, -0.001, -0.132);
      tailBladeShape.lineTo(0.002, -0.132);
      tailBladeShape.lineTo(0.0115, -0.082);
      // Curved bay notch + rectangular tooth cutout
      tailBladeShape.bezierCurveTo(0.0035, -0.076, 0.0035, -0.058, 0.0115, -0.052);
      tailBladeShape.lineTo(0.0115, -0.042);
      tailBladeShape.lineTo(0.0045, -0.042);
      tailBladeShape.lineTo(0.0045, -0.03);
      tailBladeShape.lineTo(0.0115, -0.03);
      tailBladeShape.lineTo(0.0105, 0);
      tailBladeShape.closePath();

      const tailBladeGeo = new THREE.ExtrudeGeometry(tailBladeShape, {
        steps: 1,
        depth: 0.0024,
        bevelEnabled: true,
        bevelThickness: 0.0014,
        bevelSize: 0.0011,
        bevelSegments: 2,
      });
      tailBladeGeo.translate(0, 0, -0.0012);
      geometries.push(tailBladeGeo);

      // Sculpted Lathe handle with ribbed rings & flared circular bell-guard collar
      const hiltPoints = [
        new THREE.Vector2(0.0055, -0.078),
        new THREE.Vector2(0.0135, -0.075),
        new THREE.Vector2(0.014, -0.068),
        new THREE.Vector2(0.0115, -0.064),
        new THREE.Vector2(0.0152, -0.054),
        new THREE.Vector2(0.0118, -0.044),
        new THREE.Vector2(0.0152, -0.034),
        new THREE.Vector2(0.0118, -0.024),
        new THREE.Vector2(0.0154, -0.013),
        new THREE.Vector2(0.0124, -0.002),
        new THREE.Vector2(0.0148, 0.014),
        new THREE.Vector2(0.0132, 0.032),
        new THREE.Vector2(0.019, 0.047),
        new THREE.Vector2(0.0295, 0.058),
        new THREE.Vector2(0.0305, 0.068),
        new THREE.Vector2(0.0215, 0.074),
        new THREE.Vector2(0.0065, 0.074),
      ];
      const hiltGeo = new THREE.LatheGeometry(hiltPoints, 18);
      geometries.push(hiltGeo);

      const trimRingGeo = new THREE.TorusGeometry(0.021, 0.002, 8, 20);
      geometries.push(trimRingGeo);

      const collarCapGeo = new THREE.TorusGeometry(0.0145, 0.0022, 8, 18);
      geometries.push(collarCapGeo);

      const buildRavenBlade = (side: 1 | -1) => {
        const g = new THREE.Group();
        // Right blade sits at x = 0; Left blade sits at x = -0.54 (matches FPSEngine idle lX/rX)
        g.position.set(side === 1 ? 0 : -0.54, 0.13, -0.05);

        const pivot = new THREE.Group();
        pivot.rotation.set(-0.92, side * 0.16, side * 0.24);
        g.add(pivot);

        // Sculpted dark obsidian grip + bell-guard collar
        const hiltMesh = new THREE.Mesh(hiltGeo, gripMat);
        pivot.add(hiltMesh);

        // Metallic bolster collar at rear of grip & subtle midnight-violet ring under bell-guard
        const collarRing = new THREE.Mesh(collarCapGeo, steelMat);
        collarRing.rotation.x = Math.PI / 2;
        collarRing.position.set(0, -0.072, 0);
        pivot.add(collarRing);

        const guardAccent = new THREE.Mesh(trimRingGeo, accentMat);
        guardAccent.rotation.x = Math.PI / 2;
        guardAccent.position.set(0, 0.051, 0);
        pivot.add(guardAccent);

        // Blade face angle turns inward ~22 deg toward the player camera while showcasing serrated edge silhouette
        const bladeYaw = side === 1 ? -0.38 : Math.PI + 0.38;

        // Primary long scalloped-serration steel blade + dark obsidian fuller + violet rune strip
        const mainBlade = new THREE.Mesh(mainBladeGeo, edgeSilverMat);
        mainBlade.position.set(0, 0.07, 0);
        mainBlade.rotation.y = bladeYaw;
        pivot.add(mainBlade);

        const fullerMesh = new THREE.Mesh(fullerCoreGeo, bodyMat);
        fullerMesh.position.set(0, 0.07, 0);
        fullerMesh.rotation.y = bladeYaw;
        pivot.add(fullerMesh);

        addBox(0.0018, 0.2, 0.0072, 0, 0.18, 0, accentMat, pivot, 0, bladeYaw, 0);

        // Narrow cylindrical steel neck + notched reverse-stiletto tail blade
        addCyl(0.0068, 0.0076, 0.032, 12, 0, -0.094, 0, steelMat, pivot, 0);

        const tailBlade = new THREE.Mesh(tailBladeGeo, edgeSilverMat);
        tailBlade.position.set(0, -0.106, 0);
        tailBlade.rotation.y = bladeYaw;
        pivot.add(tailBlade);

        addBox(0.0032, 0.082, 0.0046, 0, -0.156, 0, bodyMat, pivot, 0, bladeYaw, 0);

        root.add(g);
        return g;
      };

      rightBlade = buildRavenBlade(1);
      leftBlade = buildRavenBlade(-1);
      muzzlePoint.position.set(-0.27, 0.16, -0.42);
      break;
    }

    case 'knife':
    case 'baton':
    case 'katana':
    case 'claymore':
    case 'lightning_katana': {
      const isKnife = weapon.archetype === 'knife';
      const isBaton = weapon.archetype === 'baton';
      const isClaymore = weapon.archetype === 'claymore';
      const isLightningKatana = weapon.archetype === 'lightning_katana';
      // Hilt
      addCyl(0.022, 0.024, isKnife ? 0.14 : 0.22, 8, 0, -0.08, -0.05, gripMat, root, 0.35);
      // Guard
      addBox(isClaymore ? 0.18 : isLightningKatana ? 0.13 : 0.1, 0.028, 0.04, 0, 0.02, -0.1, isLightningKatana ? accentMat : steelMat, root, -0.45);
      if (isBaton) {
        addCyl(0.024, 0.022, 0.46, 8, 0, 0.24, -0.24, bodyMat, root, -0.55);
        addCyl(0.028, 0.028, 0.14, 8, 0, 0.38, -0.34, accentMat, root, -0.55);
      } else {
        const bladeLen = isKnife ? 0.28 : isClaymore ? 0.72 : isLightningKatana ? 0.7 : 0.64;
        const bladeW = isKnife ? 0.012 : isClaymore ? 0.022 : 0.011;
        const bladeH = isKnife ? 0.045 : isClaymore ? 0.095 : isLightningKatana ? 0.048 : 0.042;
        addBox(bladeW, bladeH, bladeLen, 0, 0.18, -0.1 - bladeLen * 0.45, isLightningKatana ? bodyMat : steelMat, root, -0.55);
        addBox(bladeW + 0.005, bladeH * 0.38, bladeLen * 0.94, 0, 0.19, -0.11 - bladeLen * 0.45, accentMat, root, -0.55);
      }
      muzzlePoint.position.set(0, 0.22, -0.45);
      break;
    }

    case 'inori_seimu': {
      // 《祈・晴霧》 シンプルな刀 (Minimalist traditional katana with subtle jade wind edge)
      addCyl(0.019, 0.021, 0.22, 10, 0, -0.085, -0.04, gripMat, root, 0.36);
      // Clean round tsuba (simple guard)
      addCyl(0.052, 0.052, 0.012, 16, 0, 0.02, -0.1, steelMat, root, 0.98);
      // Slender single-edged silver blade + clean dark spine + thin jade wind line
      addBox(0.009, 0.038, 0.72, 0, 0.2, -0.42, edgeSilverMat, root, -0.56);
      addBox(0.005, 0.011, 0.72, 0, 0.214, -0.415, bodyMat, root, -0.56);
      addBox(0.011, 0.007, 0.68, 0, 0.207, -0.42, accentMat, root, -0.56);
      // Crisp katana tip (kissaki)
      addBox(0.008, 0.028, 0.12, 0, 0.41, -0.73, edgeSilverMat, root, -0.72);
      muzzlePoint.position.set(0, 0.24, -0.48);
      break;
    }

    case 'yumeyo_naginata': {
      // 《夢よと変わる世の中に》 紫色のオーラを纏った妖の薙刀 (Refined Spirit Naginata)
      const tiltGroup = new THREE.Group();
      tiltGroup.position.set(0.02, -0.02, -0.1);
      tiltGroup.rotation.set(0, 0.14, 0.22);
      root.add(tiltGroup);

      const poleGroup = new THREE.Group();
      poleGroup.rotation.x = -0.74;
      tiltGroup.add(poleGroup);

      // 1. Slender obsidian-lacquered polearm shaft (E) along +Y axis
      addCyl(0.0115, 0.0135, 0.56, 16, 0, -0.14, 0, gripMat, poleGroup, 0);
      // Ishizuki tapered metal butt cap + glowing amethyst pommel jewel
      addCyl(0.014, 0.0085, 0.055, 14, 0, -0.435, 0, edgeSilverMat, poleGroup, 0);
      addCyl(0.008, 0.002, 0.024, 10, 0, -0.47, 0, accentMat, poleGroup, 0);

      // Precision metallic hirumaki ferrule bands + braided purple rings along shaft
      for (const bandY of [-0.32, -0.2, -0.08, 0.04, 0.115]) {
        addCyl(0.0136, 0.0136, 0.016, 14, 0, bandY, 0, steelMat, poleGroup, 0);
        const trimGeo = new THREE.TorusGeometry(0.0138, 0.0018, 6, 20);
        geometries.push(trimGeo);
        const trimRing = new THREE.Mesh(trimGeo, accentMat);
        trimRing.rotation.x = Math.PI / 2;
        trimRing.position.set(0, bandY, 0);
        poleGroup.add(trimRing);
      }

      // 2. Sculpted oval filigree tsuba (guard) & stepped habaki collar (strictly perpendicular to pole)
      const tsubaPlateGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.006, 12);
      geometries.push(tsubaPlateGeo);
      const tsubaPlate = new THREE.Mesh(tsubaPlateGeo, bodyMat);
      tsubaPlate.scale.set(0.76, 1, 1.18);
      tsubaPlate.position.set(0, 0.148, 0);
      poleGroup.add(tsubaPlate);

      const tsubaRimGeo = new THREE.TorusGeometry(0.036, 0.0032, 8, 24);
      geometries.push(tsubaRimGeo);
      const tsubaRim = new THREE.Mesh(tsubaRimGeo, accentMat);
      tsubaRim.rotation.x = Math.PI / 2;
      tsubaRim.scale.set(0.78, 1.2, 1);
      tsubaRim.position.set(0, 0.148, 0);
      poleGroup.add(tsubaRim);

      // Stepped blade collar (habaki)
      addBox(0.011, 0.038, 0.03, 0, 0.172, 0, edgeSilverMat, poleGroup);
      addBox(0.013, 0.012, 0.034, 0, 0.156, 0, accentMat, poleGroup);

      // 3. Two-tone curved Japanese Sori Naginata blade (ExtrudeGeometry)
      // Shape in (u = back/edge width mapped to +Z via ry = -PI/2, v = height along +Y from collar)
      const bladeBaseY = 0.165;
      const edgeShape = new THREE.Shape();
      edgeShape.moveTo(0.012, 0);
      edgeShape.quadraticCurveTo(0.004, 0.27, 0.056, 0.56); // Graceful sweeping spine (sori)
      edgeShape.bezierCurveTo(0.004, 0.51, -0.044, 0.38, -0.024, 0.19); // Iconic flared naginata fukura cutting belly
      edgeShape.quadraticCurveTo(-0.015, 0.08, -0.012, 0);
      edgeShape.closePath();

      const edgeGeo = new THREE.ExtrudeGeometry(edgeShape, {
        steps: 1,
        depth: 0.0024,
        bevelEnabled: true,
        bevelThickness: 0.0018,
        bevelSize: 0.0016,
        bevelSegments: 2,
      });
      edgeGeo.translate(0, 0, -0.0012);
      geometries.push(edgeGeo);
      const edgeBladeMesh = new THREE.Mesh(edgeGeo, edgeSilverMat);
      edgeBladeMesh.position.set(0, bladeBaseY, 0);
      edgeBladeMesh.rotation.y = -Math.PI / 2;
      poleGroup.add(edgeBladeMesh);

      // Inner dark obsidian folded-steel spine body (creates authentic hamon contrast line)
      const spineShape = new THREE.Shape();
      spineShape.moveTo(0.0125, 0.005);
      spineShape.quadraticCurveTo(0.005, 0.27, 0.049, 0.525);
      spineShape.quadraticCurveTo(0.018, 0.34, -0.003, 0.16);
      spineShape.quadraticCurveTo(-0.006, 0.06, -0.005, 0.005);
      spineShape.closePath();

      const spineGeo = new THREE.ExtrudeGeometry(spineShape, {
        steps: 1,
        depth: 0.0048,
        bevelEnabled: true,
        bevelThickness: 0.0016,
        bevelSize: 0.0012,
        bevelSegments: 1,
      });
      spineGeo.translate(0, 0, -0.0024);
      geometries.push(spineGeo);
      const spineBladeMesh = new THREE.Mesh(spineGeo, bodyMat);
      spineBladeMesh.position.set(0, bladeBaseY, 0);
      spineBladeMesh.rotation.y = -Math.PI / 2;
      poleGroup.add(spineBladeMesh);

      // Glowing amethyst spirit fuller groove inlaid along the curved blade (TubeGeometry)
      const fullerCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, bladeBaseY + 0.03, 0.004),
        new THREE.Vector3(0, bladeBaseY + 0.17, 0.0),
        new THREE.Vector3(0, bladeBaseY + 0.33, 0.005),
        new THREE.Vector3(0, bladeBaseY + 0.48, 0.031),
      ]);
      const fullerGeo = new THREE.TubeGeometry(fullerCurve, 18, 0.0028, 6, false);
      geometries.push(fullerGeo);
      const fullerMesh = new THREE.Mesh(fullerGeo, accentMat);
      fullerMesh.scale.set(1.85, 1, 1);
      poleGroup.add(fullerMesh);

      // 4. Coaxial rotating mystical spirit halo & sleek tucked violet tassels at neck collar
      const haloWrap = new THREE.Group();
      haloWrap.position.set(0, 0.17, 0);
      haloWrap.rotation.x = Math.PI / 2;
      poleGroup.add(haloWrap);

      const haloGroup = new THREE.Group();
      haloWrap.add(haloGroup);
      const haloRingGeo = new THREE.TorusGeometry(0.044, 0.0018, 6, 28);
      geometries.push(haloRingGeo);
      haloGroup.add(new THREE.Mesh(haloRingGeo, accentMat));
      const pipGeo = new THREE.OctahedronGeometry(0.005, 0);
      geometries.push(pipGeo);
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2;
        const pip = new THREE.Mesh(pipGeo, edgeSilverMat);
        pip.position.set(Math.cos(ang) * 0.044, Math.sin(ang) * 0.044, 0);
        haloGroup.add(pip);
      }
      spinner = haloGroup;

      // Sleek trailing violet spirit ribbons tucked gracefully alongside the shaft
      addBox(0.0025, 0.085, 0.009, -0.015, 0.095, 0.009, accentMat, poleGroup, 0.08, 0, -0.1);
      addBox(0.0025, 0.068, 0.008, 0.015, 0.105, 0.01, bodyMat, poleGroup, 0.1, 0, 0.12);

      muzzlePoint.position.set(0, 0.24, -0.58);
      break;
    }

    case 'grenade_launcher':
    case 'flamethrower':
    case 'rpg':
    case 'mortar':
    case 'cataclysm_bomber': {
      const isRpg = weapon.archetype === 'rpg';
      const isFlamer = weapon.archetype === 'flamethrower';
      const isCataclysm = weapon.archetype === 'cataclysm_bomber';
      if (isRpg) {
        addCyl(0.065, 0.065, 0.85, 10, 0, 0.02, -0.25, bodyMat);
        addCyl(0.08, 0.068, 0.14, 10, 0, 0.02, -0.68, steelMat);
        addBox(0.055, 0.13, 0.06, 0, -0.09, -0.05, gripMat, root, 0.2);
        addBox(0.055, 0.11, 0.055, 0, -0.08, -0.32, gripMat);
        addBox(0.14, 0.024, 0.36, 0, 0.02, -0.25, accentMat);
        addCyl(0.05, 0.012, 0.16, 8, 0, 0.02, -0.76, accentMat); // warhead nose
        muzzlePoint.position.set(0, 0.02, -0.78);
      } else if (isFlamer) {
        addBox(0.11, 0.12, 0.46, 0, -0.02, -0.14, bodyMat);
        addCyl(0.055, 0.055, 0.28, 10, 0.075, -0.08, -0.12, accentMat); // fuel tank
        addCyl(0.028, 0.032, 0.34, 8, 0, 0.01, -0.46, steelMat);
        addBox(0.05, 0.12, 0.06, 0, -0.12, 0.04, gripMat, root, 0.22);
        addBox(0.02, 0.03, 0.06, 0, -0.03, -0.64, accentMat); // pilot igniter
        muzzlePoint.position.set(0, 0.01, -0.66);
      } else if (isCataclysm) {
        addBox(0.14, 0.13, 0.52, 0, 0.01, -0.14, bodyMat);
        addCyl(0.085, 0.085, 0.32, 10, 0, 0.06, -0.22, steelMat);
        addBox(0.15, 0.032, 0.44, 0, 0.02, -0.2, accentMat);
        addBox(0.06, 0.14, 0.065, 0, -0.11, 0.04, gripMat, root, 0.22);
        addCyl(0.07, 0.07, 0.18, 10, 0, 0.06, -0.64, accentMat);
        muzzlePoint.position.set(0, 0.06, -0.74);
      } else {
        // GL / Nova Mortar
        addBox(0.12, 0.12, 0.38, 0, 0, -0.12, bodyMat);
        addCyl(0.075, 0.075, 0.14, 8, 0, -0.02, -0.14, steelMat); // drum
        addCyl(0.052, 0.058, 0.34, 10, 0, 0.02, -0.42, steelMat);
        addBox(0.13, 0.025, 0.28, 0, 0.04, -0.22, accentMat);
        addBox(0.054, 0.13, 0.06, 0, -0.11, 0.05, gripMat, root, 0.25);
        muzzlePoint.position.set(0, 0.02, -0.62);
      }
      break;
    }

    case 'disc_launcher':
    case 'tesla':
    case 'cryo_cannon':
    case 'vortex_cannon':
    case 'star_hunter': {
      addBox(0.1, 0.11, 0.42, 0, 0, -0.12, bodyMat);
      addBox(0.05, 0.13, 0.06, 0, -0.1, 0.06, gripMat, root, 0.25);
      // Forked energy rails
      addBox(0.028, 0.032, 0.36, -0.048, 0.02, -0.38, steelMat);
      addBox(0.028, 0.032, 0.36, 0.048, 0.02, -0.38, steelMat);
      // Glowing energy core
      const core = addBox(0.045, 0.045, 0.28, 0, 0.02, -0.34, accentMat);
      if (
        weapon.archetype === 'vortex_cannon' ||
        weapon.archetype === 'disc_launcher' ||
        weapon.archetype === 'star_hunter'
      ) {
        spinner = core;
      }
      addBox(0.11, 0.022, 0.22, 0, 0.065, -0.12, accentMat);
      muzzlePoint.position.set(0, 0.02, -0.58);
      break;
    }

    case 'inori_kouka': {
      // 《祈・煌華》 ランタン型の緑色の風のランタン (Handheld glowing jade-green wind lantern)
      // Rear handle grip & forward suspension arm
      addBox(0.046, 0.13, 0.056, 0, -0.09, 0.08, gripMat, root, 0.24);
      addBox(0.044, 0.036, 0.34, 0, 0.11, -0.08, bodyMat);
      addBox(0.028, 0.045, 0.035, 0, 0.095, -0.26, steelMat);
      // Lantern top cap & base pedestal suspended in front
      addCyl(0.025, 0.092, 0.055, 6, 0, 0.065, -0.26, bodyMat, root, 0);
      addCyl(0.088, 0.072, 0.042, 6, 0, -0.12, -0.26, bodyMat, root, 0);
      // 4 vertical lantern cage struts
      for (const sx of [-0.066, 0.066]) {
        for (const sz of [-0.194, -0.326]) {
          addBox(0.013, 0.155, 0.013, sx, -0.028, sz, steelMat);
        }
      }
      // Translucent emerald glass chamber
      addCyl(0.072, 0.072, 0.145, 6, 0, -0.028, -0.26, lanternGlassMat, root, 0);
      // Inner spinning emerald wind-crystal emitter
      const windCore = new THREE.Group();
      windCore.position.set(0, -0.028, -0.26);
      const crystalGeo = new THREE.OctahedronGeometry(0.044, 0);
      geometries.push(crystalGeo);
      const crystal = new THREE.Mesh(crystalGeo, accentMat);
      windCore.add(crystal);
      addBox(0.082, 0.012, 0.012, 0, 0, 0, edgeSilverMat, windCore);
      addBox(0.012, 0.082, 0.012, 0, 0, 0, edgeSilverMat, windCore);
      root.add(windCore);
      spinner = windCore;
      // Front focusing lens ring
      addCyl(0.038, 0.038, 0.018, 12, 0, -0.028, -0.355, accentMat);
      muzzlePoint.position.set(0, -0.028, -0.38);
      break;
    }

    case 'sloth_creature': {
      // 《怠惰》 奇妙な生物のような見た目の銃 (Weird biomorphic creature gun)
      // Organic segmented carapace torso + curved chitin spine
      addCyl(0.072, 0.056, 0.38, 9, 0, 0.01, -0.14, bodyMat, root, Math.PI / 2);
      addCyl(0.058, 0.044, 0.24, 9, 0, -0.01, -0.36, bodyMat, root, Math.PI / 2);
      // Fleshy tentacle grip & curled rear tail
      addBox(0.044, 0.14, 0.058, 0, -0.1, 0.06, gripMat, root, 0.28);
      addCyl(0.022, 0.008, 0.16, 8, 0, 0.02, 0.11, gripMat, root, -0.55);
      // Asymmetric dorsal rib fins / carapace spikes
      for (let i = 0; i < 4; i++) {
        const zOff = -0.05 - i * 0.09;
        addBox(0.018, 0.048 - i * 0.006, 0.042, -0.045, 0.068, zOff, steelMat, root, 0.25, 0, 0.32);
        addBox(0.018, 0.048 - i * 0.006, 0.042, 0.045, 0.068, zOff, steelMat, root, 0.25, 0, -0.32);
      }
      // Three eerie glowing creature eyes peering out along upper head
      addBox(0.022, 0.018, 0.028, -0.042, 0.046, -0.22, accentMat);
      addBox(0.022, 0.018, 0.028, 0.042, 0.046, -0.22, accentMat);
      addBox(0.02, 0.024, 0.026, 0, 0.066, -0.16, accentMat);
      // Pulsating/spinning bio-sac gland core inside ribcage
      const bioSac = new THREE.Group();
      bioSac.position.set(0, -0.055, -0.2);
      const sacGeo = new THREE.DodecahedronGeometry(0.048, 0);
      geometries.push(sacGeo);
      bioSac.add(new THREE.Mesh(sacGeo, accentMat));
      addBox(0.088, 0.016, 0.016, 0, 0, 0, bodyMat, bioSac);
      root.add(bioSac);
      spinner = bioSac;
      // Organic snout maw & protruding fang tendrils at muzzle
      addCyl(0.042, 0.054, 0.14, 8, 0, -0.01, -0.49, gripMat);
      addBox(0.018, 0.018, 0.12, -0.036, 0.015, -0.56, accentMat, root, 0.08, -0.12, 0);
      addBox(0.018, 0.018, 0.12, 0.036, 0.015, -0.56, accentMat, root, 0.08, 0.12, 0);
      addBox(0.02, 0.018, 0.11, 0, -0.048, -0.55, edgeSilverMat, root, -0.16, 0, 0);
      muzzlePoint.position.set(0, -0.01, -0.6);
      break;
    }

    case 'checkmate_sniper': {
      // 《チェックメイト》 Sleek matte-black tactical bullpup precision AMR with angular shroud & silver-crown sight
      addBox(0.072, 0.094, 0.56, 0, -0.005, -0.12, bodyMat);
      // Angular upper receiver chassis + skeletonized cheek rest
      addBox(0.062, 0.03, 0.5, 0, 0.05, -0.14, steelMat);
      addBox(0.048, 0.128, 0.056, 0, -0.095, 0.08, gripMat, root, 0.24);
      addBox(0.042, 0.125, 0.082, 0, -0.09, -0.13, gripMat); // compact rear mag
      // Fluted matte-black barrel + angular suppressor-brake
      addCyl(0.016, 0.019, 0.64, 10, 0, 0.022, -0.6, steelMat);
      addBox(0.048, 0.042, 0.42, 0, 0.022, -0.48, bodyMat);
      addBox(0.054, 0.044, 0.14, 0, 0.022, -0.88, gripMat);
      // Crisp silver & crimson checkmate accent inlays
      addBox(0.078, 0.01, 0.44, 0, 0.014, -0.2, edgeSilverMat);
      addBox(0.054, 0.012, 0.1, 0, 0.048, -0.88, accentMat);
      // Precision prism scope with glowing reticle ring
      addBox(0.044, 0.048, 0.22, 0, 0.095, -0.12, gripMat);
      addCyl(0.028, 0.024, 0.08, 10, 0, 0.095, -0.25, steelMat);
      addCyl(0.026, 0.026, 0.018, 10, 0, 0.095, -0.29, accentMat);
      muzzlePoint.position.set(0, 0.022, -0.96);
      break;
    }

    case 'anima_ghostwriter': {
      // 《アニマ・ゴーストライター》 Sleek spectral cyan-violet precision sniper with floating energy fins
      addBox(0.074, 0.092, 0.56, 0, 0, -0.12, bodyMat);
      addBox(0.05, 0.13, 0.058, 0, -0.1, 0.08, gripMat, root, 0.24);
      addBox(0.042, 0.122, 0.08, 0, -0.09, -0.11, steelMat);
      // Twin spectral rail shroud + central glowing cyan spine
      addBox(0.022, 0.026, 0.68, -0.026, 0.022, -0.56, edgeSilverMat);
      addBox(0.022, 0.026, 0.68, 0.026, 0.022, -0.56, edgeSilverMat);
      addBox(0.014, 0.016, 0.66, 0, 0.022, -0.55, accentMat);
      addBox(0.052, 0.042, 0.11, 0, 0.022, -0.9, gripMat);
      // Spectral side quill fins & ghost-prism scope
      addBox(0.012, 0.028, 0.34, -0.05, 0.025, -0.22, accentMat, root, 0, 0, -0.22);
      addBox(0.012, 0.028, 0.34, 0.05, 0.025, -0.22, accentMat, root, 0, 0, 0.22);
      addCyl(0.026, 0.024, 0.24, 10, 0, 0.094, -0.12, gripMat);
      addBox(0.046, 0.046, 0.05, 0, 0.094, -0.25, steelMat);
      addCyl(0.028, 0.028, 0.018, 10, 0, 0.094, -0.28, accentMat);
      muzzlePoint.position.set(0, 0.022, -0.96);
      break;
    }

    case 'dmr':
    case 'bolt_sniper':
    case 'heavy_sniper':
    case 'railgun':
    case 'soul_sniper':
    case 'meteor_sniper': {
      const isRail = weapon.archetype === 'railgun' || weapon.archetype === 'meteor_sniper';
      const isSoul = weapon.archetype === 'soul_sniper';
      addBox(0.075, 0.095, 0.54, 0, 0, -0.12, bodyMat);
      addBox(0.05, 0.13, 0.06, 0, -0.1, 0.08, gripMat, root, 0.24);
      addBox(0.044, 0.12, 0.08, 0, -0.09, -0.1, steelMat);
      // Long sniper barrel
      if (isRail || isSoul) {
        addBox(0.028, 0.03, 0.65, -0.024, 0.02, -0.55, isSoul ? gripMat : steelMat);
        addBox(0.028, 0.03, 0.65, 0.024, 0.02, -0.55, isSoul ? gripMat : steelMat);
        addBox(0.018, 0.018, 0.6, 0, 0.02, -0.53, accentMat);
      } else {
        addCyl(0.016, 0.02, 0.62, 8, 0, 0.02, -0.58, steelMat);
        addBox(0.044, 0.038, 0.08, 0, 0.02, -0.88, gripMat); // muzzle brake
      }
      // Large scope assembly
      addCyl(0.028, 0.026, 0.26, 10, 0, 0.095, -0.12, gripMat);
      addCyl(0.034, 0.028, 0.06, 10, 0, 0.095, -0.25, steelMat);
      addCyl(0.032, 0.032, 0.02, 10, 0, 0.095, -0.28, accentMat);
      addBox(0.082, 0.016, 0.34, 0, 0.01, -0.14, accentMat);
      muzzlePoint.position.set(0, 0.02, -0.92);
      break;
    }

    case 'prototype_spring': {
      // 《プロトタイプ・スプリング》 肩から腕にかけて装着される白銀＆シャンパンゴールド＆紫晶の重装兵装
      // Upper shoulder-mounted twin heavy rail-cannon assembly
      addBox(0.068, 0.056, 0.58, 0.055, 0.145, -0.22, bodyMat, root, 0.04, 0, -0.06);
      addBox(0.054, 0.036, 0.54, 0.115, 0.175, -0.24, bodyMat, root, 0.05, -0.04, -0.1);
      // Glowing violet plasma conduits nestled inside the twin white shoulder rails
      addCyl(0.016, 0.018, 0.48, 10, 0.055, 0.145, -0.26, accentMat, root, Math.PI / 2);
      addCyl(0.013, 0.015, 0.44, 10, 0.115, 0.175, -0.28, crystalVioletMat, root, Math.PI / 2);
      // Warm champagne-gold mechanical shoulder linkage & joint struts
      addBox(0.048, 0.16, 0.075, 0.068, 0.055, 0.02, champagneGoldMat, root, 0.16, 0, -0.08);
      addBox(0.095, 0.036, 0.12, 0.052, 0.085, -0.06, champagneGoldMat, root, 0, 0, -0.14);
      addCyl(0.024, 0.028, 0.12, 10, 0.055, 0.145, -0.54, champagneGoldMat, root, Math.PI / 2);

      // Heavy vertical forearm gauntlet shield chassis hugging the right arm
      addBox(0.066, 0.22, 0.46, 0.018, -0.035, -0.2, bodyMat);
      addBox(0.042, 0.18, 0.52, -0.018, -0.045, -0.25, gripMat);
      // Pearl-white beveled front shield plates flanking central glowing amethyst core slit
      addBox(0.022, 0.24, 0.48, 0.054, -0.03, -0.25, bodyMat, root, 0.08, 0, 0.06);
      addBox(0.018, 0.23, 0.46, -0.042, -0.03, -0.24, edgeSilverMat, root, 0.08, 0, -0.06);
      // Glowing violet core slit & spinning prism focus core
      addBox(0.024, 0.042, 0.56, 0.008, 0.025, -0.32, accentMat);
      addBox(0.016, 0.16, 0.09, 0.048, -0.055, -0.44, champagneGoldMat, root, 0.22, 0, 0);

      // Forward three-pronged crystal-rail emitter crown at muzzle
      addBox(0.022, 0.026, 0.24, -0.038, 0.028, -0.58, bodyMat);
      addBox(0.022, 0.026, 0.24, 0.046, 0.028, -0.58, bodyMat);
      addBox(0.018, 0.032, 0.22, 0.006, 0.062, -0.56, edgeSilverMat);
      addBox(0.014, 0.016, 0.2, -0.038, 0.028, -0.6, accentMat);
      addBox(0.014, 0.016, 0.2, 0.046, 0.028, -0.6, accentMat);

      // Crystalline amethyst butterfly-wing prism fins flared along the outer armor
      addBox(0.009, 0.11, 0.19, 0.108, 0.045, -0.18, crystalVioletMat, root, 0.28, 0.34, -0.42);
      addBox(0.009, 0.085, 0.15, 0.125, -0.04, -0.14, crystalVioletMat, root, -0.18, 0.28, -0.55);

      // Spinning arcane ring around emitter core
      const springRing = new THREE.Group();
      springRing.position.set(0.006, 0.028, -0.52);
      addBox(0.082, 0.011, 0.014, 0, 0.036, 0, champagneGoldMat, springRing);
      addBox(0.082, 0.011, 0.014, 0, -0.036, 0, champagneGoldMat, springRing);
      addBox(0.011, 0.082, 0.014, 0.036, 0, 0, accentMat, springRing);
      addBox(0.011, 0.082, 0.014, -0.036, 0, 0, accentMat, springRing);
      root.add(springRing);
      spinner = springRing;

      // Exposed inner-left violet plasma core channels & gold chevron accent visible in 1P view
      addBox(0.012, 0.022, 0.48, 0.018, 0.145, -0.24, accentMat, root, 0.04, 0, -0.06);
      addBox(0.012, 0.018, 0.44, 0.082, 0.175, -0.25, crystalVioletMat, root, 0.05, -0.04, -0.1);
      addBox(0.014, 0.14, 0.04, 0.058, 0.015, -0.28, champagneGoldMat, root, 0.08, 0, 0.06);
      addBox(0.012, 0.12, 0.36, -0.048, -0.01, -0.26, accentMat, root, 0.08, 0, -0.06);

      // Ergonomic grip tucked neatly beneath forearm chassis
      addBox(0.046, 0.11, 0.056, 0, -0.135, 0.03, gripMat, root, 0.24);
      muzzlePoint.position.set(0.006, 0.028, -0.74);
      break;
    }

    case 'kurozakura_saisei': {
      // Black katana-barrel tactical laser rifle with crimson plasma core
      addBox(0.062, 0.085, 0.42, 0, 0.01, -0.08, bodyMat);
      addBox(0.044, 0.052, 0.22, 0, 0.008, -0.26, accentMat); // glowing reactor core
      // Katana blade barrel & crimson laser spine
      addBox(0.012, 0.044, 0.46, 0, 0.018, -0.5, steelMat);
      addBox(0.015, 0.014, 0.48, 0, 0.012, -0.5, accentMat);
      addBox(0.012, 0.028, 0.09, 0, 0.016, -0.73, edgeSilverMat, root, -0.26);
      // Top reflex scope + red lens
      addBox(0.038, 0.036, 0.14, 0, 0.072, -0.05, bodyMat);
      addCyl(0.013, 0.013, 0.15, 8, 0, 0.074, -0.05, accentMat);
      // Red-accented grip & skeletal frame stock
      addBox(0.04, 0.12, 0.048, 0, -0.078, 0.04, gripMat, root, 0.28);
      addBox(0.044, 0.024, 0.05, 0, -0.065, 0.04, accentMat, root, 0.28);
      addBox(0.034, 0.055, 0.2, 0, 0.0, 0.21, bodyMat);
      addBox(0.026, 0.02, 0.18, 0, -0.085, 0.16, gripMat, root, -0.38);
      muzzlePoint.position.set(0, 0.018, -0.76);
      break;
    }

    case 'kakuzakura_hakai': {
      // Black break-action katana shotgun with crimson lower edge & rear katana hilt
      addBox(0.064, 0.082, 0.34, 0, 0.005, -0.04, bodyMat);
      addCyl(0.015, 0.015, 0.16, 8, 0, 0.024, -0.22, accentMat); // crimson break chamber cylinder
      // Long katana barrel with crimson glowing lower edge
      addBox(0.018, 0.056, 0.46, 0, 0.014, -0.42, bodyMat);
      addBox(0.012, 0.014, 0.48, 0, -0.016, -0.43, accentMat);
      addBox(0.014, 0.032, 0.09, 0, 0.006, -0.66, accentMat, root, 0.25);
      // Pistol grip + sakura guard accent
      addBox(0.044, 0.115, 0.052, 0, -0.075, 0.05, gripMat, root, 0.3);
      addBox(0.052, 0.065, 0.06, 0, -0.025, 0.11, accentMat, root, 0, 0, 0.4);
      addBox(0.042, 0.06, 0.2, 0, -0.025, 0.22, bodyMat);
      // Signature angled up-back katana tsuba & tsuka hilt at rear
      addBox(0.075, 0.075, 0.018, 0, 0.075, 0.12, bodyMat, root, -0.45);
      addBox(0.082, 0.082, 0.008, 0, 0.075, 0.12, accentMat, root, -0.45);
      addCyl(0.019, 0.021, 0.24, 8, 0, 0.145, 0.22, gripMat, root, 1.12);
      addCyl(0.02, 0.02, 0.14, 8, 0, 0.145, 0.22, accentMat, root, 1.12);
      muzzlePoint.position.set(0, 0.015, -0.69);
      break;
    }
  }

  // Muzzle flash sprite-cone at muzzlePoint
  const flashGeo = new THREE.OctahedronGeometry(0.085, 0);
  geometries.push(flashGeo);
  const flashMat = new THREE.MeshBasicMaterial({
    color: usesAccentEmissive ? accentColorObj : rankColor,
    transparent: true,
    opacity: 0.9,
  });
  const muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
  muzzleFlash.scale.set(0.7, 0.7, 1.9);
  muzzleFlash.visible = false;
  muzzlePoint.add(muzzleFlash);
  if (!muzzlePoint.parent) {
    root.add(muzzlePoint);
  }

  let muzzleFlashLeft: THREE.Mesh | undefined;
  if (muzzlePointLeft) {
    muzzleFlashLeft = new THREE.Mesh(flashGeo, flashMat);
    muzzleFlashLeft.scale.set(0.7, 0.7, 1.9);
    muzzleFlashLeft.visible = false;
    muzzlePointLeft.add(muzzleFlashLeft);
    if (!muzzlePointLeft.parent) {
      root.add(muzzlePointLeft);
    }
  }

  const allMats = [
    bodyMat,
    gripMat,
    steelMat,
    edgeSilverMat,
    accentMat,
    champagneGoldMat,
    crystalVioletMat,
    lanternGlassMat,
  ];
  const baseOpacityMap = new Map<THREE.Material, number>([
    [lanternGlassMat, 0.52],
    [crystalVioletMat, 0.78],
  ]);
  const setStealthOpacity = (opacity: number) => {
    const isTrans = opacity < 0.99;
    for (const m of allMats) {
      const baseOp = baseOpacityMap.get(m) ?? 1.0;
      const nextTrans = isTrans || baseOp < 1.0;
      if (m.transparent !== nextTrans) {
        m.transparent = nextTrans;
        m.needsUpdate = true;
      }
      m.depthWrite = !isTrans && baseOp >= 1.0;
      m.opacity = opacity * baseOp;
    }
  };

  return {
    root,
    muzzlePoint,
    muzzleFlash,
    muzzlePointLeft,
    muzzleFlashLeft,
    spinner,
    leftBlade,
    rightBlade,
    leftGun,
    rightGun,
    setStealthOpacity,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      bodyMat.dispose();
      gripMat.dispose();
      steelMat.dispose();
      edgeSilverMat.dispose();
      accentMat.dispose();
      champagneGoldMat.dispose();
      crystalVioletMat.dispose();
      lanternGlassMat.dispose();
      flashMat.dispose();
    },
  };
}
