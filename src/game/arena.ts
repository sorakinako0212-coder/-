import * as THREE from 'three';
import {
  ArenaBoxSpec,
  ArenaRampSpec,
  getArenaFloorHeight,
  getArenaStage,
} from '../data/arenaLayout';
import type { ArenaStageId } from '../types/game';
import { ProceduralTextures } from './textures';

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
  minY: number;
  mesh?: THREE.Object3D;
}

export interface RampZone extends ArenaRampSpec {}

export interface JumpPad {
  x: number;
  y: number;
  z: number;
  radius: number;
  boostY: number;
  ringMesh: THREE.Mesh;
}

export interface ArenaData {
  stageId: ArenaStageId;
  group: THREE.Group;
  colliders: BoxCollider[];
  ramps: RampZone[];
  jumpPads: JumpPad[];
  obstacleMeshes: THREE.Object3D[];
  spawnPoints: THREE.Vector3[];
  pickupSpots: THREE.Vector3[];
  arenaRadius: number;
  ceilingY: number;
  hasSolidGround: boolean;
  voidFallY: number | null;
  skyBgHex: number;
  fogHex: number;
  fogDensity: number;
  rimLightHex: number;
  getFloorHeight: (x: number, z: number, currentFootY: number) => number;
  dispose: () => void;
}

export function buildArena(
  textures: ProceduralTextures,
  stageId: ArenaStageId = 'standard',
): ArenaData {
  const stage = getArenaStage(stageId);
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const colliders: BoxCollider[] = [];
  const ramps: RampZone[] = [...stage.ramps];
  const jumpPads: JumpPad[] = [];
  const obstacleMeshes: THREE.Object3D[] = [];

  const arenaRadius = stage.arenaRadius;
  const theme = stage.theme;

  const crateMat = new THREE.MeshStandardMaterial({
    map: textures.metalCrate,
    color: theme.crateTintHex,
    roughness: 0.52,
    metalness: 0.45,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: theme.concreteHex,
    roughness: 0.78,
    metalness: 0.18,
  });
  const platformDeckMat = new THREE.MeshStandardMaterial({
    map: textures.arenaFloor,
    color: theme.deckTintHex,
    roughness: 0.65,
    metalness: 0.3,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: theme.trimHex,
    emissive: theme.trimEmissiveHex,
    emissiveIntensity: 0.85,
    roughness: 0.28,
    metalness: 0.6,
  });
  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.rockCliff,
    roughness: 0.9,
    metalness: 0.08,
  });
  const distantMonolithMat = new THREE.MeshStandardMaterial({
    color: theme.monolithHex,
    roughness: 0.65,
    metalness: 0.4,
  });
  materials.push(crateMat, concreteMat, platformDeckMat, trimMat, rockMat, distantMonolithMat);

  const registerBoxSpec = (
    spec: ArenaBoxSpec,
    mat: THREE.Material,
    isPlatform = false,
  ) => {
    const w = spec.maxX - spec.minX;
    const h = spec.topY - spec.minY;
    const d = spec.maxZ - spec.minZ;
    const x = (spec.minX + spec.maxX) * 0.5;
    const yCenter = (spec.minY + spec.topY) * 0.5;
    const z = (spec.minZ + spec.maxZ) * 0.5;

    const geo = new THREE.BoxGeometry(w, h, d);
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, yCenter, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    obstacleMeshes.push(mesh);

    if (isPlatform) {
      // Glowing edge trim & top deck accent for floating island readability
      const trimGeo = new THREE.BoxGeometry(w + 0.18, 0.14, d + 0.18);
      geometries.push(trimGeo);
      const trimMesh = new THREE.Mesh(trimGeo, trimMat);
      trimMesh.position.set(x, spec.topY - 0.09, z);
      group.add(trimMesh);

      if (w >= 10 && d >= 10) {
        // Suspended anti-gravity core beneath main floating islands
        const coreGeo = new THREE.ConeGeometry(Math.min(w, d) * 0.28, 2.8, 6);
        geometries.push(coreGeo);
        const coreMesh = new THREE.Mesh(coreGeo, trimMat);
        coreMesh.rotation.x = Math.PI;
        coreMesh.position.set(x, spec.minY - 1.35, z);
        group.add(coreMesh);
      }
    } else if (h >= 3.0) {
      // Decorative neon rim near top of tall structures
      const rimGeo = new THREE.BoxGeometry(w + 0.14, 0.14, d + 0.14);
      geometries.push(rimGeo);
      const rimMesh = new THREE.Mesh(rimGeo, trimMat);
      rimMesh.position.set(x, spec.topY - 0.12, z);
      group.add(rimMesh);
    }

    colliders.push({
      minX: spec.minX,
      maxX: spec.maxX,
      minZ: spec.minZ,
      maxZ: spec.maxZ,
      minY: spec.minY,
      topY: spec.topY,
      mesh,
    });
  };

  if (stage.hasSolidGround) {
    // Extended Outer Horizon Ground (no floating box in void)
    const outerGroundGeo = new THREE.PlaneGeometry(440, 440);
    const outerGroundMat = new THREE.MeshStandardMaterial({
      color: theme.outerGroundHex,
      roughness: 0.92,
      metalness: 0.1,
    });
    geometries.push(outerGroundGeo);
    materials.push(outerGroundMat);
    const outerGround = new THREE.Mesh(outerGroundGeo, outerGroundMat);
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.04;
    outerGround.receiveShadow = true;
    group.add(outerGround);

    // Playable Arena Tactical Deck
    const deckGeo = new THREE.PlaneGeometry(arenaRadius * 2.15, arenaRadius * 2.15);
    geometries.push(deckGeo);
    const deck = new THREE.Mesh(deckGeo, platformDeckMat);
    deck.rotation.x = -Math.PI / 2;
    deck.position.y = 0;
    deck.receiveShadow = true;
    group.add(deck);
    obstacleMeshes.push(deck);
  } else {
    // Aerial Void Abyss Backdrop far beneath the floating platforms (non-collidable)
    const abyssGeo = new THREE.PlaneGeometry(520, 520);
    const abyssMat = new THREE.MeshStandardMaterial({
      color: theme.outerGroundHex,
      emissive: 0x09132e,
      emissiveIntensity: 0.7,
      roughness: 0.95,
      metalness: 0.1,
    });
    geometries.push(abyssGeo);
    materials.push(abyssMat);
    const abyssPlane = new THREE.Mesh(abyssGeo, abyssMat);
    abyssPlane.rotation.x = -Math.PI / 2;
    abyssPlane.position.y = -32;
    group.add(abyssPlane);

    // Luminous Abyss Horizon Rings indicating void drop-off below
    const ringGlowMat = new THREE.MeshBasicMaterial({
      color: theme.trimHex,
      transparent: true,
      opacity: 0.22,
    });
    materials.push(ringGlowMat);
    for (const [ry, rad] of [
      [-12, 46],
      [-18, 30],
      [-24, 62],
    ]) {
      const haloGeo = new THREE.TorusGeometry(rad, 0.25, 6, 48);
      geometries.push(haloGeo);
      const halo = new THREE.Mesh(haloGeo, ringGlowMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = ry;
      group.add(halo);
    }
  }

  // Render floating platforms (for sky_citadel)
  for (const p of stage.platforms) {
    registerBoxSpec(p, platformDeckMat, true);
  }

  // Render cover boxes / walls / towers
  for (const b of stage.boxes) {
    const h = b.topY - b.minY;
    const mat = h >= 2.8 ? concreteMat : crateMat;
    registerBoxSpec(b, mat, false);
  }

  // Render Ramps (supports both X and Z ramp orientations)
  for (const r of stage.ramps) {
    const w = r.maxX - r.minX;
    const d = r.maxZ - r.minZ;
    const cx = (r.minX + r.maxX) * 0.5;
    const cz = (r.minZ + r.maxZ) * 0.5;
    const runLen = r.axis === 'z' ? d : w;
    const dy = r.endY - r.startY;
    const slopeLen = Math.hypot(runLen, dy);
    const midY = (r.startY + r.endY) * 0.5 - 0.14;
    const sign = r.endVal > r.startVal ? -1 : 1;
    const pitchAngle = Math.atan2(dy, runLen) * sign;

    const rampGeo =
      r.axis === 'z'
        ? new THREE.BoxGeometry(w, 0.32, slopeLen)
        : new THREE.BoxGeometry(slopeLen, 0.32, d);
    geometries.push(rampGeo);
    const rampMesh = new THREE.Mesh(rampGeo, platformDeckMat);
    rampMesh.position.set(cx, midY, cz);
    if (r.axis === 'z') {
      rampMesh.rotation.x = pitchAngle;
    } else {
      rampMesh.rotation.z = -pitchAngle;
    }
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    group.add(rampMesh);
    obstacleMeshes.push(rampMesh);
  }

  // Jump Pads
  const padBaseGeo = new THREE.CylinderGeometry(1.55, 1.75, 0.24, 16);
  const padRingGeo = new THREE.TorusGeometry(1.2, 0.1, 8, 24);
  const padBaseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.4,
    metalness: 0.8,
  });
  const padGlowMat = new THREE.MeshStandardMaterial({
    color: theme.padGlowHex,
    emissive: theme.padEmissiveHex,
    emissiveIntensity: 1.6,
    roughness: 0.2,
    metalness: 0.3,
  });
  geometries.push(padBaseGeo, padRingGeo);
  materials.push(padBaseMat, padGlowMat);

  for (const jp of stage.jumpPads) {
    const floorBaseY = jp.y - 0.24;
    const base = new THREE.Mesh(padBaseGeo, padBaseMat);
    base.position.set(jp.x, floorBaseY + 0.12, jp.z);
    base.receiveShadow = true;
    const ring = new THREE.Mesh(padRingGeo, padGlowMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(jp.x, jp.y + 0.04, jp.z);
    group.add(base, ring);
    jumpPads.push({
      x: jp.x,
      y: jp.y,
      z: jp.z,
      radius: jp.radius,
      boostY: jp.boostY,
      ringMesh: ring,
    });
  }

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  if (stage.hasSolidGround) {
    // Natural Perimeter Rock Cliffs
    const rockCount = 44;
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    geometries.push(rockGeo);
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;

    for (let i = 0; i < rockCount; i++) {
      const angle = (i / rockCount) * Math.PI * 2;
      const dist = arenaRadius + 6 + (i % 3) * 4.5;
      const rx = Math.cos(angle) * dist;
      const rz = Math.sin(angle) * dist;
      const sx = 5.5 + ((i * 7) % 5) * 1.4;
      const sy = 5.0 + ((i * 11) % 7) * 2.2;
      const sz = 5.5 + ((i * 13) % 5) * 1.3;
      dummy.position.set(rx, sy * 0.36, rz);
      dummy.rotation.set((i % 3) * 0.2, angle + i * 0.5, 0);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      rockInst.setMatrixAt(i, dummy.matrix);
      tint.setHSL(theme.rockHue, 0.16, 0.24 + (i % 5) * 0.03);
      rockInst.setColorAt(i, tint);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
    rockInst.computeBoundingSphere();
    group.add(rockInst);

    // Low Perimeter Guard Rails
    const railCount = 32;
    const railGeo = new THREE.BoxGeometry(8.5, 1.4, 1.1);
    geometries.push(railGeo);
    const railInst = new THREE.InstancedMesh(railGeo, concreteMat, railCount);
    railInst.receiveShadow = true;
    railInst.castShadow = true;
    for (let i = 0; i < railCount; i++) {
      const angle = (i / railCount) * Math.PI * 2;
      const r = arenaRadius + 0.8;
      dummy.position.set(Math.cos(angle) * r, 0.7, Math.sin(angle) * r);
      dummy.rotation.set(0, -angle + Math.PI / 2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      railInst.setMatrixAt(i, dummy.matrix);
    }
    railInst.instanceMatrix.needsUpdate = true;
    railInst.computeBoundingSphere();
    group.add(railInst);
  }

  // Distant Skyscraper / Floating Sky Monoliths outside arena for scale & depth
  const towerCount = 24;
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  geometries.push(towerGeo);
  const towerInst = new THREE.InstancedMesh(towerGeo, distantMonolithMat, towerCount);
  for (let i = 0; i < towerCount; i++) {
    const angle = (i / towerCount) * Math.PI * 2 + 0.14;
    const dist = (stage.hasSolidGround ? 92 : 76) + (i % 4) * 20;
    const h = stage.hasSolidGround ? 28 + ((i * 17) % 45) : 16 + ((i * 13) % 28);
    const w = 10 + (i % 3) * 5;
    const yPos = stage.hasSolidGround ? h * 0.5 - 1 : -10 + (i % 5) * 6;
    dummy.position.set(Math.cos(angle) * dist, yPos, Math.sin(angle) * dist);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.set(w, h, w);
    dummy.updateMatrix();
    towerInst.setMatrixAt(i, dummy.matrix);
  }
  towerInst.instanceMatrix.needsUpdate = true;
  towerInst.computeBoundingSphere();
  group.add(towerInst);

  // Overhead Tactical Canopy Ceiling (within ground firing & grapple range on all stages)
  const roofRadius = arenaRadius + 6;
  const ceilingY = stage.ceilingY;
  const ceilingMat = new THREE.MeshStandardMaterial({
    map: textures.arenaFloor,
    color: theme.deckTintHex,
    emissive: theme.concreteHex,
    emissiveIntensity: 0.44,
    roughness: 0.54,
    metalness: 0.46,
  });
  const ceilingRibMat = new THREE.MeshStandardMaterial({
    color: theme.trimHex,
    emissive: theme.trimEmissiveHex,
    emissiveIntensity: 1.15,
    roughness: 0.25,
    metalness: 0.65,
  });
  const ceilingGeo = new THREE.CylinderGeometry(roofRadius, roofRadius, 0.7, 48);
  const ceilingBeamGeo = new THREE.BoxGeometry(roofRadius * 1.94, 0.08, 0.52);
  geometries.push(ceilingGeo, ceilingBeamGeo);
  materials.push(ceilingMat, ceilingRibMat);

  const ceilingMesh = new THREE.Mesh(ceilingGeo, ceilingMat);
  ceilingMesh.position.y = ceilingY + 0.35;
  ceilingMesh.castShadow = false;
  ceilingMesh.receiveShadow = true;
  group.add(ceilingMesh);
  obstacleMeshes.push(ceilingMesh);

  for (const frac of [0.22, 0.52, 0.9]) {
    const ringGeo = new THREE.TorusGeometry(roofRadius * frac, 0.14, 6, 48);
    geometries.push(ringGeo);
    const ringMesh = new THREE.Mesh(ringGeo, ceilingRibMat);
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.y = ceilingY - 0.04;
    ringMesh.castShadow = false;
    group.add(ringMesh);
  }

  for (let i = 0; i < 4; i++) {
    const beamMesh = new THREE.Mesh(ceilingBeamGeo, ceilingRibMat);
    beamMesh.position.y = ceilingY - 0.02;
    beamMesh.rotation.y = (i * Math.PI) / 4;
    beamMesh.castShadow = false;
    group.add(beamMesh);
  }

  const spawnPoints = stage.spawns.map((s) => new THREE.Vector3(s.x, s.y, s.z));
  const pickupSpots = stage.pickups.map((p) => new THREE.Vector3(p.x, p.y, p.z));

  const getFloorHeight = (x: number, z: number, currentFootY: number): number =>
    getArenaFloorHeight(x, z, currentFootY, stage.id);

  return {
    stageId: stage.id,
    group,
    colliders,
    ramps,
    jumpPads,
    obstacleMeshes,
    spawnPoints,
    pickupSpots,
    arenaRadius,
    ceilingY,
    hasSolidGround: stage.hasSolidGround,
    voidFallY: stage.voidFallY,
    skyBgHex: stage.skyBgHex,
    fogHex: stage.fogHex,
    fogDensity: stage.fogDensity,
    rimLightHex: theme.rimLightHex,
    getFloorHeight,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
