import * as THREE from 'three';
import { ArmorLoadoutMap, EnemyArchetype } from '../types/game';
import { ARMOR_BY_ID } from '../data/armors';

export interface EnemyRig {
  root: THREE.Group;
  bodyMesh: THREE.Mesh;
  headMesh: THREE.Mesh;
  visorMat: THREE.MeshStandardMaterial;
  armorMat: THREE.MeshStandardMaterial;
  gunMat: THREE.MeshStandardMaterial;
  telegraphLine?: THREE.Line;
  guardShield: THREE.Mesh;
  hitRadius: number;
  height: number;
  setStealthOpacity: (opacity: number) => void;
  setWeaponVisual: (archetype: string) => void;
  dispose: () => void;
}

/**
 * Builds composite 5-12 part procedural enemy combat rigs grounded at bottom-center (y = 0),
 * optionally displaying equipped 4-piece head/chest/arms/legs armor.
 */
export function buildEnemyRig(
  archetype: EnemyArchetype,
  contactShadowTex: THREE.CanvasTexture,
  armorLoadout?: ArmorLoadoutMap,
): EnemyRig {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const isScout = archetype === 'scout';
  const isJugg = archetype === 'juggernaut';
  const isSniper = archetype === 'sniper';

  const primaryHex = isScout
    ? 0x0ea5e9
    : isJugg
    ? 0xea580c
    : isSniper
    ? 0xa855f7
    : 0xef4444;

  const hullHex = isJugg ? 0x27272a : isSniper ? 0x1e1b4b : 0x1e293b;

  const headArmor = armorLoadout?.head ? ARMOR_BY_ID[armorLoadout.head] : undefined;
  const chestArmor = armorLoadout?.chest ? ARMOR_BY_ID[armorLoadout.chest] : undefined;
  const armsArmor = armorLoadout?.arms ? ARMOR_BY_ID[armorLoadout.arms] : undefined;
  const legsArmor = armorLoadout?.legs ? ARMOR_BY_ID[armorLoadout.legs] : undefined;

  const armorMat = new THREE.MeshStandardMaterial({
    color: hullHex,
    roughness: 0.48,
    metalness: 0.68,
  });
  const limbMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.28,
    metalness: 0.85,
  });
  const gunMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    emissive: primaryHex,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.8,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    emissive: primaryHex,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.3,
  });
  materials.push(armorMat, limbMat, gunMat, visorMat);

  const makeSlotMats = (def: typeof headArmor, fallbackPrim: number, fallbackAcc: number) => {
    const prim = new THREE.MeshStandardMaterial({
      color: def ? def.primaryColor : fallbackPrim,
      roughness: 0.34,
      metalness: 0.78,
    });
    const acc = new THREE.MeshStandardMaterial({
      color: def ? def.accentColor : fallbackAcc,
      emissive: def ? def.accentColor : fallbackAcc,
      emissiveIntensity: def?.rank === 5 ? 1.55 : 1.05,
      roughness: 0.22,
      metalness: 0.55,
    });
    materials.push(prim, acc);
    return { prim, acc };
  };

  const headMats = makeSlotMats(headArmor, hullHex, primaryHex);
  const chestMats = makeSlotMats(chestArmor, hullHex, primaryHex);
  const armsMats = makeSlotMats(armsArmor, 0x475569, primaryHex);
  const legsMats = makeSlotMats(legsArmor, 0x475569, primaryHex);

  const scale = isJugg ? 1.45 : isScout ? 0.86 : 1.0;

  // Ground contact shadow plane
  const shadowGeo = new THREE.PlaneGeometry(2.1 * scale, 2.1 * scale);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  geometries.push(shadowGeo);
  materials.push(shadowMat);
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  // Legs / hover thrusters (bottom-center grounded at y = 0) + LEGS armor
  if (isScout) {
    // Sleek hover-thruster skirt + twin pods
    const podGeo = new THREE.CylinderGeometry(0.16, 0.24, 0.42, 8);
    geometries.push(podGeo);
    const podL = new THREE.Mesh(podGeo, legsArmor ? legsMats.prim : limbMat);
    podL.position.set(-0.26, 0.34, 0);
    const podR = new THREE.Mesh(podGeo, legsArmor ? legsMats.prim : limbMat);
    podR.position.set(0.26, 0.34, 0);
    root.add(podL, podR);

    if (legsArmor) {
      const ventGeo = new THREE.BoxGeometry(0.18, 0.12, 0.28);
      geometries.push(ventGeo);
      const vL = new THREE.Mesh(ventGeo, legsMats.acc);
      vL.position.set(-0.26, 0.26, -0.08);
      const vR = new THREE.Mesh(ventGeo, legsMats.acc);
      vR.position.set(0.26, 0.26, -0.08);
      root.add(vL, vR);
    }
  } else {
    const legGeo = new THREE.BoxGeometry(0.24 * scale, 0.82 * scale, 0.28 * scale);
    geometries.push(legGeo);
    const legL = new THREE.Mesh(legGeo, legsArmor ? legsMats.prim : limbMat);
    legL.position.set(-0.24 * scale, 0.41 * scale, 0);
    legL.castShadow = true;
    const legR = new THREE.Mesh(legGeo, legsArmor ? legsMats.prim : limbMat);
    legR.position.set(0.24 * scale, 0.41 * scale, 0);
    legR.castShadow = true;
    root.add(legL, legR);

    if (legsArmor) {
      // Greave shin armor + glowing booster fins
      const greaveGeo = new THREE.BoxGeometry(0.28 * scale, 0.42 * scale, 0.14 * scale);
      const boostGeo = new THREE.BoxGeometry(0.12 * scale, 0.24 * scale, 0.16 * scale);
      geometries.push(greaveGeo, boostGeo);
      const gL = new THREE.Mesh(greaveGeo, legsMats.prim);
      gL.position.set(-0.24 * scale, 0.32 * scale, 0.14 * scale);
      const gR = new THREE.Mesh(greaveGeo, legsMats.prim);
      gR.position.set(0.24 * scale, 0.32 * scale, 0.14 * scale);
      const bL = new THREE.Mesh(boostGeo, legsMats.acc);
      bL.position.set(-0.34 * scale, 0.36 * scale, -0.1 * scale);
      const bR = new THREE.Mesh(boostGeo, legsMats.acc);
      bR.position.set(0.34 * scale, 0.36 * scale, -0.1 * scale);
      root.add(gL, gR, bL, bR);
    }
  }

  // Torso (hit target)
  const torsoW = (isScout ? 0.65 : isJugg ? 1.05 : 0.78) * scale;
  const torsoH = (isScout ? 0.68 : isJugg ? 0.92 : 0.84) * scale;
  const torsoD = (isJugg ? 0.65 : 0.48) * scale;
  const torsoGeo = new THREE.BoxGeometry(torsoW, torsoH, torsoD);
  geometries.push(torsoGeo);
  const bodyMesh = new THREE.Mesh(torsoGeo, armorMat);
  const torsoY = isScout ? 0.92 : (0.82 + torsoH * 0.5) * scale * 0.85;
  bodyMesh.position.set(0, torsoY, 0);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyMesh.userData.hitPart = 'body';
  root.add(bodyMesh);

  // CHEST armor plate & rear reactor pack
  if (chestArmor) {
    const chestPlateGeo = new THREE.BoxGeometry(torsoW * 1.06, torsoH * 0.78, torsoD * 1.12);
    geometries.push(chestPlateGeo);
    const chestPlate = new THREE.Mesh(chestPlateGeo, chestMats.prim);
    chestPlate.position.set(0, 0.03 * scale, 0);
    bodyMesh.add(chestPlate);

    const trimGeo = new THREE.BoxGeometry(torsoW * 0.86, torsoH * 0.14, torsoD * 1.18);
    geometries.push(trimGeo);
    const chestTrim = new THREE.Mesh(trimGeo, chestMats.acc);
    chestTrim.position.set(0, torsoH * 0.24, 0);
    bodyMesh.add(chestTrim);

    if (chestArmor.rank === 5) {
      const packGeo = new THREE.BoxGeometry(torsoW * 0.56, torsoH * 0.56, 0.22 * scale);
      geometries.push(packGeo);
      const pack = new THREE.Mesh(packGeo, chestMats.acc);
      pack.position.set(0, 0.05 * scale, -torsoD * 0.6);
      bodyMesh.add(pack);
    }
  }

  // Shoulder pauldrons & weapon arm + ARMS armor
  const pauldronGeo = new THREE.BoxGeometry(0.28 * scale, 0.34 * scale, 0.38 * scale);
  geometries.push(pauldronGeo);
  const pL = new THREE.Mesh(pauldronGeo, armsArmor ? armsMats.prim : limbMat);
  pL.position.set(-torsoW * 0.62, torsoY + torsoH * 0.22, 0);
  const pR = new THREE.Mesh(pauldronGeo, armsArmor ? armsMats.prim : limbMat);
  pR.position.set(torsoW * 0.62, torsoY + torsoH * 0.22, 0);
  root.add(pL, pR);

  if (armsArmor) {
    const armBandGeo = new THREE.BoxGeometry(0.32 * scale, 0.1 * scale, 0.42 * scale);
    geometries.push(armBandGeo);
    const abL = new THREE.Mesh(armBandGeo, armsMats.acc);
    abL.position.set(-torsoW * 0.62, torsoY + torsoH * 0.32, 0);
    const abR = new THREE.Mesh(armBandGeo, armsMats.acc);
    abR.position.set(torsoW * 0.62, torsoY + torsoH * 0.32, 0);
    root.add(abL, abR);

    if (armsArmor.rank === 5) {
      const finGeo = new THREE.BoxGeometry(0.1 * scale, 0.24 * scale, 0.22 * scale);
      geometries.push(finGeo);
      const fL = new THREE.Mesh(finGeo, armsMats.acc);
      fL.position.set(-torsoW * 0.78, torsoY + torsoH * 0.36, 0);
      const fR = new THREE.Mesh(finGeo, armsMats.acc);
      fR.position.set(torsoW * 0.78, torsoY + torsoH * 0.36, 0);
      root.add(fL, fR);
    }
  }

  // Mounted Arm Cannon (default)
  const gunGeo = new THREE.CylinderGeometry(0.085 * scale, 0.11 * scale, (isSniper ? 0.95 : 0.65) * scale, 8);
  geometries.push(gunGeo);
  const gun = new THREE.Mesh(gunGeo, gunMat);
  gun.rotation.x = Math.PI / 2;
  gun.position.set(torsoW * 0.62, torsoY, 0.34 * scale);
  root.add(gun);

  // Dual Arm-Mounted Bladed Gauntlets (for Prototype Spring)
  const protoSpringGroup = new THREE.Group();
  protoSpringGroup.visible = false;
  const protoWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.34,
    metalness: 0.78,
  });
  const protoGoldMat = new THREE.MeshStandardMaterial({
    color: 0xd6b87c,
    roughness: 0.24,
    metalness: 0.88,
  });
  const protoBladeMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.18,
    metalness: 0.94,
  });
  const protoVioletMat = new THREE.MeshStandardMaterial({
    color: 0x7b68ee,
    emissive: 0x7b68ee,
    emissiveIntensity: 1.55,
    roughness: 0.2,
    metalness: 0.5,
  });
  materials.push(protoWhiteMat, protoGoldMat, protoBladeMat, protoVioletMat);

  const cuffGeo = new THREE.BoxGeometry(0.24 * scale, 0.2 * scale, 0.44 * scale);
  const clampGeo = new THREE.BoxGeometry(0.26 * scale, 0.22 * scale, 0.08 * scale);
  const bladeJawGeo = new THREE.BoxGeometry(0.05 * scale, 0.09 * scale, 0.54 * scale);
  const bladeEdgeGeo = new THREE.BoxGeometry(0.036 * scale, 0.032 * scale, 0.58 * scale);
  const finGeo = new THREE.BoxGeometry(0.04 * scale, 0.2 * scale, 0.24 * scale);
  geometries.push(cuffGeo, clampGeo, bladeJawGeo, bladeEdgeGeo, finGeo);

  for (const side of [-1, 1] as const) {
    const armX = side * torsoW * 0.64;
    const armRig = new THREE.Group();
    armRig.position.set(armX, torsoY - 0.02 * scale, 0.22 * scale);

    const cuff = new THREE.Mesh(cuffGeo, protoWhiteMat);
    armRig.add(cuff);
    const clamp = new THREE.Mesh(clampGeo, protoGoldMat);
    clamp.position.set(0, 0, -0.08 * scale);
    armRig.add(clamp);

    const upperBlade = new THREE.Mesh(bladeJawGeo, protoBladeMat);
    upperBlade.position.set(0, 0.08 * scale, 0.44 * scale);
    upperBlade.rotation.x = 0.08;
    armRig.add(upperBlade);

    const lowerBlade = new THREE.Mesh(bladeJawGeo, protoBladeMat);
    lowerBlade.position.set(0, -0.07 * scale, 0.42 * scale);
    lowerBlade.rotation.x = -0.08;
    armRig.add(lowerBlade);

    const violetCore = new THREE.Mesh(bladeEdgeGeo, protoVioletMat);
    violetCore.position.set(0, 0.005 * scale, 0.46 * scale);
    armRig.add(violetCore);

    const wingFin = new THREE.Mesh(finGeo, protoVioletMat);
    wingFin.position.set(side * 0.14 * scale, 0.06 * scale, 0.02 * scale);
    wingFin.rotation.z = side * -0.4;
    armRig.add(wingFin);

    protoSpringGroup.add(armRig);
  }
  root.add(protoSpringGroup);

  // Silver & #7b68ee Prototype Sniper Rifle (for Prototype DLXXXVI)
  const protoDlxxxviGroup = new THREE.Group();
  protoDlxxxviGroup.visible = false;
  const protoPinkMat = new THREE.MeshStandardMaterial({
    color: 0x7b68ee,
    emissive: 0x7b68ee,
    emissiveIntensity: 1.55,
    roughness: 0.2,
    metalness: 0.5,
  });
  materials.push(protoPinkMat);

  const dlBodyGeo = new THREE.BoxGeometry(0.18 * scale, 0.22 * scale, 0.72 * scale);
  const dlRailGeo = new THREE.BoxGeometry(0.06 * scale, 0.08 * scale, 0.92 * scale);
  const dlCoreGeo = new THREE.BoxGeometry(0.05 * scale, 0.06 * scale, 0.88 * scale);
  const dlScopeGeo = new THREE.CylinderGeometry(0.055 * scale, 0.055 * scale, 0.36 * scale, 8);
  const dlFinGeo = new THREE.BoxGeometry(0.04 * scale, 0.16 * scale, 0.28 * scale);
  geometries.push(dlBodyGeo, dlRailGeo, dlCoreGeo, dlScopeGeo, dlFinGeo);

  const dlAnchor = new THREE.Group();
  dlAnchor.position.set(torsoW * 0.62, torsoY, 0.38 * scale);
  const dlBody = new THREE.Mesh(dlBodyGeo, protoWhiteMat);
  dlAnchor.add(dlBody);
  const dlRailL = new THREE.Mesh(dlRailGeo, protoBladeMat);
  dlRailL.position.set(-0.05 * scale, 0.04 * scale, 0.48 * scale);
  const dlRailR = new THREE.Mesh(dlRailGeo, protoBladeMat);
  dlRailR.position.set(0.05 * scale, 0.04 * scale, 0.48 * scale);
  const dlCore = new THREE.Mesh(dlCoreGeo, protoPinkMat);
  dlCore.position.set(0, 0.04 * scale, 0.5 * scale);
  const dlScope = new THREE.Mesh(dlScopeGeo, protoWhiteMat);
  dlScope.rotation.x = Math.PI / 2;
  dlScope.position.set(0, 0.16 * scale, 0.06 * scale);
  const dlFin = new THREE.Mesh(dlFinGeo, protoPinkMat);
  dlFin.position.set(0.1 * scale, 0.06 * scale, 0.02 * scale);
  dlFin.rotation.z = -0.35;
  dlAnchor.add(dlRailL, dlRailR, dlCore, dlScope, dlFin);
  protoDlxxxviGroup.add(dlAnchor);
  root.add(protoDlxxxviGroup);

  // Silver & Pink Prototype Katana (for Prototype KQ:H4R_U)
  const protoKqGroup = new THREE.Group();
  protoKqGroup.visible = false;
  const kqHiltGeo = new THREE.CylinderGeometry(0.04 * scale, 0.045 * scale, 0.34 * scale, 8);
  const kqGuardGeo = new THREE.CylinderGeometry(0.11 * scale, 0.11 * scale, 0.03 * scale, 10);
  const kqBladeGeo = new THREE.BoxGeometry(0.035 * scale, 0.095 * scale, 1.02 * scale);
  const kqEdgeGeo = new THREE.BoxGeometry(0.044 * scale, 0.035 * scale, 0.96 * scale);
  const kqTipGeo = new THREE.ConeGeometry(0.055 * scale, 0.14 * scale, 6);
  geometries.push(kqHiltGeo, kqGuardGeo, kqBladeGeo, kqEdgeGeo, kqTipGeo);

  const kqAnchor = new THREE.Group();
  kqAnchor.position.set(torsoW * 0.62, torsoY - 0.02 * scale, 0.34 * scale);
  kqAnchor.rotation.x = -0.35;
  const kqHilt = new THREE.Mesh(kqHiltGeo, protoGoldMat);
  kqHilt.rotation.x = Math.PI / 2;
  kqHilt.position.set(0, 0, -0.05 * scale);
  const kqGuard = new THREE.Mesh(kqGuardGeo, protoPinkMat);
  kqGuard.rotation.x = Math.PI / 2;
  kqGuard.position.set(0, 0, 0.12 * scale);
  const kqBlade = new THREE.Mesh(kqBladeGeo, protoBladeMat);
  kqBlade.position.set(0, 0.02 * scale, 0.64 * scale);
  const kqEdge = new THREE.Mesh(kqEdgeGeo, protoPinkMat);
  kqEdge.position.set(0, 0.02 * scale, 0.64 * scale);
  const kqTip = new THREE.Mesh(kqTipGeo, protoPinkMat);
  kqTip.rotation.x = Math.PI / 2;
  kqTip.position.set(0, 0.02 * scale, 1.2 * scale);
  kqAnchor.add(kqHilt, kqGuard, kqBlade, kqEdge, kqTip);
  protoKqGroup.add(kqAnchor);
  root.add(protoKqGroup);

  // Cyan Spirits Weapon Group (for cyan_carbine, cyan_revolver, cyan_lance)
  const cyanSpiritGroup = new THREE.Group();
  cyanSpiritGroup.visible = false;
  const cyanHullMat = new THREE.MeshStandardMaterial({
    color: 0x0c2233,
    roughness: 0.3,
    metalness: 0.82,
  });
  const cyanCoreMat = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.55,
    roughness: 0.16,
    metalness: 0.45,
  });
  materials.push(cyanHullMat, cyanCoreMat);
  const cyBodyGeo = new THREE.BoxGeometry(0.16 * scale, 0.18 * scale, 0.68 * scale);
  const cyCoreGeo = new THREE.BoxGeometry(0.06 * scale, 0.08 * scale, 0.72 * scale);
  const cyWingGeo = new THREE.BoxGeometry(0.04 * scale, 0.18 * scale, 0.34 * scale);
  geometries.push(cyBodyGeo, cyCoreGeo, cyWingGeo);

  const cyAnchor = new THREE.Group();
  cyAnchor.position.set(torsoW * 0.62, torsoY, 0.38 * scale);
  const cyBody = new THREE.Mesh(cyBodyGeo, cyanHullMat);
  const cyCore = new THREE.Mesh(cyCoreGeo, cyanCoreMat);
  cyCore.position.set(0, 0.04 * scale, 0.12 * scale);
  const cyWingL = new THREE.Mesh(cyWingGeo, cyanCoreMat);
  cyWingL.position.set(-0.11 * scale, 0.05 * scale, 0.04 * scale);
  cyWingL.rotation.z = 0.42;
  const cyWingR = new THREE.Mesh(cyWingGeo, cyanCoreMat);
  cyWingR.position.set(0.11 * scale, 0.05 * scale, 0.04 * scale);
  cyWingR.rotation.z = -0.42;
  cyAnchor.add(cyBody, cyCore, cyWingL, cyWingR);
  cyanSpiritGroup.add(cyAnchor);
  root.add(cyanSpiritGroup);

  // Fatal Error Deep-Blue Cyber Weapon Group (for deadly_access, lethal_drone_system, fatal_disaster)
  const fatalErrorGroup = new THREE.Group();
  fatalErrorGroup.visible = false;
  const fatalHullMat = new THREE.MeshStandardMaterial({
    color: 0x0a1936,
    roughness: 0.28,
    metalness: 0.88,
  });
  const fatalCobaltMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    roughness: 0.24,
    metalness: 0.86,
  });
  const fatalBlueGlowMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    emissive: 0x1d4ed8,
    emissiveIntensity: 1.7,
    roughness: 0.16,
    metalness: 0.45,
  });
  materials.push(fatalHullMat, fatalCobaltMat, fatalBlueGlowMat);
  const feBodyGeo = new THREE.BoxGeometry(0.18 * scale, 0.18 * scale, 0.74 * scale);
  const feShroudGeo = new THREE.BoxGeometry(0.14 * scale, 0.08 * scale, 0.66 * scale);
  const feRailGeo = new THREE.BoxGeometry(0.055 * scale, 0.065 * scale, 0.88 * scale);
  const feWingGeo = new THREE.BoxGeometry(0.04 * scale, 0.17 * scale, 0.34 * scale);
  geometries.push(feBodyGeo, feShroudGeo, feRailGeo, feWingGeo);

  const feAnchor = new THREE.Group();
  feAnchor.position.set(torsoW * 0.62, torsoY, 0.38 * scale);
  const feBody = new THREE.Mesh(feBodyGeo, fatalHullMat);
  const feShroud = new THREE.Mesh(feShroudGeo, fatalCobaltMat);
  feShroud.position.set(0, 0.06 * scale, 0.06 * scale);
  const feRail = new THREE.Mesh(feRailGeo, fatalBlueGlowMat);
  feRail.position.set(0, 0.05 * scale, 0.24 * scale);
  const feWingL = new THREE.Mesh(feWingGeo, fatalBlueGlowMat);
  feWingL.position.set(-0.12 * scale, 0.04 * scale, 0.06 * scale);
  feWingL.rotation.z = 0.4;
  const feWingR = new THREE.Mesh(feWingGeo, fatalBlueGlowMat);
  feWingR.position.set(0.12 * scale, 0.04 * scale, 0.06 * scale);
  feWingR.rotation.z = -0.4;
  feAnchor.add(feBody, feShroud, feRail, feWingL, feWingR);
  fatalErrorGroup.add(feAnchor);
  root.add(fatalErrorGroup);

  // Glowing chest core accent
  const coreGeo = new THREE.BoxGeometry(torsoW * 0.42, torsoH * 0.28, 0.08);
  geometries.push(coreGeo);
  const core = new THREE.Mesh(coreGeo, visorMat);
  core.position.set(0, torsoY + 0.04, torsoD * 0.56 + 0.02);
  root.add(core);

  // Juggernaut frontal riot shield plate
  if (isJugg) {
    const shieldGeo = new THREE.BoxGeometry(0.7, 1.35, 0.1);
    geometries.push(shieldGeo);
    const riotShield = new THREE.Mesh(shieldGeo, limbMat);
    riotShield.position.set(-0.62, 1.15, 0.48);
    riotShield.castShadow = true;
    root.add(riotShield);
  }

  // Head / Critical Weakpoint + HEAD armor
  const headR = (isScout ? 0.24 : isJugg ? 0.28 : 0.23) * scale;
  const headGeo = new THREE.BoxGeometry(headR * 1.9, headR * 1.65, headR * 1.9);
  geometries.push(headGeo);
  const headMesh = new THREE.Mesh(headGeo, armorMat);
  const headY = torsoY + torsoH * 0.5 + headR * 0.95;
  headMesh.position.set(0, headY, 0.02);
  headMesh.castShadow = true;
  headMesh.userData.hitPart = 'head';
  root.add(headMesh);

  if (headArmor) {
    // Armored helmet shell + glowing crest/horns
    const helmShellGeo = new THREE.BoxGeometry(headR * 2.08, headR * 0.72, headR * 2.1);
    geometries.push(helmShellGeo);
    const helmShell = new THREE.Mesh(helmShellGeo, headMats.prim);
    helmShell.position.set(0, headR * 0.65, -0.01);
    headMesh.add(helmShell);

    const hornGeo = new THREE.BoxGeometry(headR * 0.28, headR * 0.85, headR * 0.55);
    geometries.push(hornGeo);
    const hL = new THREE.Mesh(hornGeo, headMats.acc);
    hL.position.set(-headR * 0.98, headR * 0.75, 0.04);
    hL.rotation.z = 0.28;
    const hR = new THREE.Mesh(hornGeo, headMats.acc);
    hR.position.set(headR * 0.98, headR * 0.75, 0.04);
    hR.rotation.z = -0.28;
    headMesh.add(hL, hR);

    if (headArmor.rank === 5) {
      const crownGeo = new THREE.BoxGeometry(headR * 0.36, headR * 0.65, headR * 1.2);
      geometries.push(crownGeo);
      const crown = new THREE.Mesh(crownGeo, headMats.acc);
      crown.position.set(0, headR * 1.12, 0.06);
      headMesh.add(crown);
    }
  }

  // Visor slit on head
  const visorGeo = new THREE.BoxGeometry(headR * 1.65, headR * 0.52, 0.07);
  geometries.push(visorGeo);
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, 0.02, headR * 0.95 + 0.01);
  headMesh.add(visor);

  // Targeting laser telegraph line (shown during sniper / naginata / prototype_spring windup)
  const lineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, headY, 0.4),
    new THREE.Vector3(0, headY, 44),
  ]);
  geometries.push(lineGeo);
  const lineMat = new THREE.LineBasicMaterial({
    color: isSniper ? 0xd946ef : 0xa855f7,
    transparent: true,
    opacity: 0.8,
  });
  materials.push(lineMat);
  const telegraphLine = new THREE.Line(lineGeo, lineMat);
  telegraphLine.visible = false;
  root.add(telegraphLine);

  // Frontal Guard Shield arc (shown on guarding remote players in MP)
  const guardArcGeo = new THREE.CylinderGeometry(
    0.92 * scale,
    0.92 * scale,
    1.55 * scale,
    14,
    1,
    true,
    -Math.PI * 0.34,
    Math.PI * 0.68,
  );
  const guardArcMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  geometries.push(guardArcGeo);
  materials.push(guardArcMat);
  const guardShield = new THREE.Mesh(guardArcGeo, guardArcMat);
  guardShield.position.set(0, 1.05 * scale, 0);
  guardShield.visible = false;
  root.add(guardShield);

  const stealthMats = materials.filter((m) => m !== shadowMat && m !== guardArcMat);
  const setStealthOpacity = (opacity: number) => {
    const isTrans = opacity < 0.99;
    for (const m of stealthMats) {
      if (m.transparent !== isTrans) {
        m.transparent = isTrans;
        m.needsUpdate = true;
      }
      m.depthWrite = !isTrans;
      m.opacity = opacity;
    }
  };

  const setWeaponVisual = (archetype: string) => {
    const isProtoSpring = archetype === 'prototype_spring';
    const isProtoDlxxxvi = archetype === 'prototype_dlxxxvi';
    const isProtoKq = archetype === 'prototype_kq_h4ru';
    const isCyanSpirit = archetype.startsWith('cyan_');
    const isFatalError =
      archetype === 'deadly_access' ||
      archetype === 'lethal_drone_system' ||
      archetype === 'fatal_disaster';
    gun.visible =
      !isProtoSpring && !isProtoDlxxxvi && !isProtoKq && !isCyanSpirit && !isFatalError;
    protoSpringGroup.visible = isProtoSpring;
    protoDlxxxviGroup.visible = isProtoDlxxxvi;
    protoKqGroup.visible = isProtoKq;
    cyanSpiritGroup.visible = isCyanSpirit;
    fatalErrorGroup.visible = isFatalError;
  };

  return {
    root,
    bodyMesh,
    headMesh,
    visorMat,
    armorMat,
    gunMat,
    telegraphLine,
    guardShield,
    hitRadius: 0.72 * scale,
    height: headY + headR,
    setStealthOpacity,
    setWeaponVisual,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export interface ActorNameplate {
  sprite: THREE.Sprite;
  update: (label: string, hpRatio: number, accentHex: string, isBot: boolean) => void;
  dispose: () => void;
}

export function createActorNameplate(
  initialLabel: string,
  accentHex: string,
  isBot: boolean,
): ActorNameplate {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.2, 0.55, 1);

  let lastKey = '';

  const update = (label: string, hpRatio: number, hex: string, botFlag: boolean) => {
    const pct = Math.max(0, Math.min(1, hpRatio));
    const bucket = Math.round(pct * 40);
    const key = `${label}|${bucket}|${hex}|${botFlag ? 1 : 0}`;
    if (key === lastKey) return;
    lastKey = key;

    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = 'rgba(9, 13, 20, 0.78)';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(14, 6, 228, 48, 10);
    } else {
      const rx = 14;
      const ry = 6;
      const rw = 228;
      const rh = 48;
      const rr = 10;
      ctx.moveTo(rx + rr, ry);
      ctx.lineTo(rx + rw - rr, ry);
      ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rr);
      ctx.lineTo(rx + rw, ry + rh - rr);
      ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rr, ry + rh);
      ctx.lineTo(rx + rr, ry + rh);
      ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rr);
      ctx.lineTo(rx, ry + rr);
      ctx.quadraticCurveTo(rx, ry, rx + rr, ry);
      ctx.closePath();
    }
    ctx.fill();

    ctx.strokeStyle = hex;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = 'bold 20px "Plus Jakarta Sans", "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = botFlag ? '#cbd5e1' : '#ffffff';
    ctx.fillText(label.slice(0, 14), 128, 24);

    // HP bar
    ctx.fillStyle = 'rgba(30, 41, 59, 0.95)';
    ctx.fillRect(28, 41, 200, 7);
    ctx.fillStyle = hex;
    ctx.fillRect(28, 41, Math.round(200 * pct), 7);

    tex.needsUpdate = true;
  };

  update(initialLabel, 1, accentHex, isBot);

  return {
    sprite,
    update,
    dispose: () => {
      tex.dispose();
      mat.dispose();
    },
  };
}
