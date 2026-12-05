import * as THREE from 'three';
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

export interface RampZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  axis: 'x' | 'z';
  startVal: number;
  endVal: number;
  startY: number;
  endY: number;
}

export interface JumpPad {
  x: number;
  y: number;
  z: number;
  radius: number;
  boostY: number;
  ringMesh: THREE.Mesh;
}

export interface ArenaData {
  group: THREE.Group;
  colliders: BoxCollider[];
  ramps: RampZone[];
  jumpPads: JumpPad[];
  obstacleMeshes: THREE.Object3D[];
  spawnPoints: THREE.Vector3[];
  pickupSpots: THREE.Vector3[];
  arenaRadius: number;
  getFloorHeight: (x: number, z: number, currentFootY: number) => number;
  dispose: () => void;
}

export function buildArena(textures: ProceduralTextures): ArenaData {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const colliders: BoxCollider[] = [];
  const ramps: RampZone[] = [];
  const jumpPads: JumpPad[] = [];
  const obstacleMeshes: THREE.Object3D[] = [];

  const arenaRadius = 46;

  // Extended Outer Horizon Ground (no floating island in void)
  const outerGroundGeo = new THREE.PlaneGeometry(440, 440);
  const outerGroundMat = new THREE.MeshStandardMaterial({
    color: 0x111722,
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

  // Playable Arena Tactical Deck (offset +0.02+ to prevent Z-fighting)
  const deckGeo = new THREE.PlaneGeometry(arenaRadius * 2.1, arenaRadius * 2.1);
  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.arenaFloor,
    roughness: 0.72,
    metalness: 0.25,
  });
  geometries.push(deckGeo);
  materials.push(deckMat);
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.rotation.x = -Math.PI / 2;
  deck.position.y = 0;
  deck.receiveShadow = true;
  group.add(deck);
  obstacleMeshes.push(deck);

  // Materials for structures
  const crateMat = new THREE.MeshStandardMaterial({
    map: textures.metalCrate,
    roughness: 0.52,
    metalness: 0.45,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x293244,
    roughness: 0.78,
    metalness: 0.18,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.65,
    roughness: 0.3,
    metalness: 0.6,
  });
  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.rockCliff,
    roughness: 0.9,
    metalness: 0.08,
  });
  const distantMonolithMat = new THREE.MeshStandardMaterial({
    color: 0x161d2b,
    roughness: 0.65,
    metalness: 0.4,
  });
  materials.push(crateMat, concreteMat, trimMat, rockMat, distantMonolithMat);

  const addSolidBox = (
    x: number,
    yCenter: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    registerCollider = true,
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, yCenter, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    obstacleMeshes.push(mesh);
    if (registerCollider) {
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        minY: yCenter - h / 2,
        topY: yCenter + h / 2,
        mesh,
      });
    }
    return mesh;
  };

  // Central Elevated Tactical Platform (y = 2.6m)
  addSolidBox(0, 1.3, 0, 12, 2.6, 12, concreteMat);
  // Decorative glowing deck trim
  const trimGeo = new THREE.BoxGeometry(12.2, 0.14, 12.2);
  geometries.push(trimGeo);
  const trimMesh = new THREE.Mesh(trimGeo, trimMat);
  trimMesh.position.set(0, 2.55, 0);
  group.add(trimMesh);

  // Two opposing ramps leading up to the central platform (North & South)
  const buildRamp = (
    x: number,
    zCenter: number,
    width: number,
    length: number,
    height: number,
    dirSign: 1 | -1,
  ) => {
    const slopeLen = Math.hypot(length, height);
    const angle = Math.atan2(height, length) * dirSign;
    const rampGeo = new THREE.BoxGeometry(width, 0.35, slopeLen);
    geometries.push(rampGeo);
    const rampMesh = new THREE.Mesh(rampGeo, concreteMat);
    rampMesh.position.set(x, height / 2 - 0.12, zCenter);
    rampMesh.rotation.x = angle;
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    group.add(rampMesh);
    obstacleMeshes.push(rampMesh);

    const zMin = zCenter - length / 2;
    const zMax = zCenter + length / 2;
    ramps.push({
      minX: x - width / 2,
      maxX: x + width / 2,
      minZ: zMin,
      maxZ: zMax,
      axis: 'z',
      startVal: dirSign === 1 ? zMax : zMin,
      endVal: dirSign === 1 ? zMin : zMax,
      startY: 0,
      endY: height,
    });
  };

  buildRamp(0, 10, 4.4, 8, 2.6, 1);
  buildRamp(0, -10, 4.4, 8, 2.6, -1);

  // Four Sniper / Flank Elevated Towers in quadrants
  const towerPositions = [
    [-22, -22],
    [22, -22],
    [-22, 22],
    [22, 22],
  ];
  for (const [tx, tz] of towerPositions) {
    addSolidBox(tx, 2.0, tz, 7.5, 4.0, 7.5, concreteMat);
    // Low parapet cover on outer corners
    addSolidBox(tx, 4.55, tz + (tz > 0 ? -3.1 : 3.1), 5.4, 1.1, 0.7, crateMat);
    // Glowing tower beacon strip
    const bGeo = new THREE.BoxGeometry(7.7, 0.16, 7.7);
    geometries.push(bGeo);
    const bMesh = new THREE.Mesh(bGeo, trimMat);
    bMesh.position.set(tx, 3.95, tz);
    group.add(bMesh);
  }

  // Mid-Arena Tactical Cover Crates & Barricades
  const coverConfigs: [number, number, number, number, number][] = [
    [-11, 0, 2.6, 2.2, 5.5],
    [11, 0, 2.6, 2.2, 5.5],
    [0, 22, 6.2, 2.0, 2.4],
    [0, -22, 6.2, 2.0, 2.4],
    [-14, -14, 2.5, 2.5, 2.5],
    [14, -14, 2.5, 2.5, 2.5],
    [-14, 14, 2.5, 2.5, 2.5],
    [14, 14, 2.5, 2.5, 2.5],
    [-30, 0, 2.8, 2.8, 7.0],
    [30, 0, 2.8, 2.8, 7.0],
    [0, -33, 7.0, 2.4, 2.6],
    [0, 33, 7.0, 2.4, 2.6],
    [-28, -10, 2.4, 2.0, 2.4],
    [28, 10, 2.4, 2.0, 2.4],
    [-28, 10, 2.4, 2.0, 2.4],
    [28, -10, 2.4, 2.0, 2.4],
  ];
  for (const [cx, cz, w, h, d] of coverConfigs) {
    addSolidBox(cx, h / 2, cz, w, h, d, crateMat);
  }

  // 4 Jump Pads (near quadrant towers for vertical sniper/flank access)
  const padCoords: [number, number][] = [
    [-15.5, -22],
    [15.5, -22],
    [-15.5, 22],
    [15.5, 22],
  ];
  const padBaseGeo = new THREE.CylinderGeometry(1.55, 1.75, 0.24, 16);
  const padRingGeo = new THREE.TorusGeometry(1.2, 0.1, 8, 24);
  const padBaseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.4,
    metalness: 0.8,
  });
  const padGlowMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.6,
    roughness: 0.2,
    metalness: 0.3,
  });
  geometries.push(padBaseGeo, padRingGeo);
  materials.push(padBaseMat, padGlowMat);

  for (const [px, pz] of padCoords) {
    const base = new THREE.Mesh(padBaseGeo, padBaseMat);
    base.position.set(px, 0.12, pz);
    base.receiveShadow = true;
    const ring = new THREE.Mesh(padRingGeo, padGlowMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(px, 0.28, pz);
    group.add(base, ring);
    jumpPads.push({
      x: px,
      y: 0.24,
      z: pz,
      radius: 1.7,
      boostY: 16.5,
      ringMesh: ring,
    });
  }

  // Natural Perimeter Rock Cliffs & Tactical Bollards using InstancedMesh (>20 items)
  const rockCount = 44;
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  geometries.push(rockGeo);
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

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
    tint.setHSL(0.6, 0.14, 0.24 + (i % 5) * 0.03);
    rockInst.setColorAt(i, tint);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // Distant Skyscraper / Proving Ground Monoliths outside arena for scale & depth
  const towerCount = 24;
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  geometries.push(towerGeo);
  const towerInst = new THREE.InstancedMesh(towerGeo, distantMonolithMat, towerCount);
  for (let i = 0; i < towerCount; i++) {
    const angle = (i / towerCount) * Math.PI * 2 + 0.14;
    const dist = 92 + (i % 4) * 22;
    const h = 28 + ((i * 17) % 45);
    const w = 10 + (i % 3) * 5;
    dummy.position.set(Math.cos(angle) * dist, h * 0.5 - 1, Math.sin(angle) * dist);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.set(w, h, w);
    dummy.updateMatrix();
    towerInst.setMatrixAt(i, dummy.matrix);
  }
  towerInst.instanceMatrix.needsUpdate = true;
  towerInst.computeBoundingSphere();
  group.add(towerInst);

  // Low Perimeter Guard Rails (InstancedMesh) so player stays clearly inside arena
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

  const spawnPoints = [
    new THREE.Vector3(-34, 0, -34),
    new THREE.Vector3(34, 0, -34),
    new THREE.Vector3(-34, 0, 34),
    new THREE.Vector3(34, 0, 34),
    new THREE.Vector3(0, 0, -39),
    new THREE.Vector3(0, 0, 39),
    new THREE.Vector3(-39, 0, 0),
    new THREE.Vector3(39, 0, 0),
    new THREE.Vector3(-22, 4.0, -22),
    new THREE.Vector3(22, 4.0, 22),
  ];

  const pickupSpots = [
    new THREE.Vector3(0, 2.6, 0),
    new THREE.Vector3(-20, 0, 0),
    new THREE.Vector3(20, 0, 0),
    new THREE.Vector3(0, 0, -29),
    new THREE.Vector3(0, 0, 29),
  ];

  const getFloorHeight = (x: number, z: number, currentFootY: number): number => {
    let bestY = 0;

    // Check ramps
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
        const val = r.axis === 'z' ? z : x;
        const t = THREE.MathUtils.clamp(
          (val - r.startVal) / (r.endVal - r.startVal),
          0,
          1,
        );
        const ry = THREE.MathUtils.lerp(r.startY, r.endY, t);
        if (ry <= currentFootY + 1.15 && ry > bestY) {
          bestY = ry;
        }
      }
    }

    // Check collider tops (walkable roofs/platforms)
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (
        x >= c.minX - 0.35 &&
        x <= c.maxX + 0.35 &&
        z >= c.minZ - 0.35 &&
        z <= c.maxZ + 0.35
      ) {
        if (currentFootY >= c.topY - 0.55 && c.topY > bestY) {
          bestY = c.topY;
        }
      }
    }

    return bestY;
  };

  return {
    group,
    colliders,
    ramps,
    jumpPads,
    obstacleMeshes,
    spawnPoints,
    pickupSpots,
    arenaRadius,
    getFloorHeight,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
