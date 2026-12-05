export interface ArenaBoxSpec {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  topY: number;
}

export interface ArenaRampSpec {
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

export interface ArenaVec3 {
  x: number;
  y: number;
  z: number;
}

export const ARENA_RADIUS = 46;

function makeBox(x: number, yCenter: number, z: number, w: number, h: number, d: number): ArenaBoxSpec {
  return {
    minX: x - w / 2,
    maxX: x + w / 2,
    minZ: z - d / 2,
    maxZ: z + d / 2,
    minY: yCenter - h / 2,
    topY: yCenter + h / 2,
  };
}

export const ARENA_BOX_SPECS: ArenaBoxSpec[] = [
  // Central Elevated Tactical Platform
  makeBox(0, 1.3, 0, 12, 2.6, 12),
  // Four Sniper / Flank Elevated Towers + parapets
  ...[
    [-22, -22],
    [22, -22],
    [-22, 22],
    [22, 22],
  ].flatMap(([tx, tz]) => [
    makeBox(tx, 2.0, tz, 7.5, 4.0, 7.5),
    makeBox(tx, 4.55, tz + (tz > 0 ? -3.1 : 3.1), 5.4, 1.1, 0.7),
  ]),
  // Mid-Arena Tactical Cover Crates & Barricades
  ...[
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
  ].map(([cx, cz, w, h, d]) => makeBox(cx, h / 2, cz, w, h, d)),
];

export const ARENA_RAMP_SPECS: ArenaRampSpec[] = [
  {
    minX: -2.2,
    maxX: 2.2,
    minZ: 6,
    maxZ: 14,
    axis: 'z',
    startVal: 14,
    endVal: 6,
    startY: 0,
    endY: 2.6,
  },
  {
    minX: -2.2,
    maxX: 2.2,
    minZ: -14,
    maxZ: -6,
    axis: 'z',
    startVal: -14,
    endVal: -6,
    startY: 0,
    endY: 2.6,
  },
];

export const ARENA_SPAWN_SPECS: ArenaVec3[] = [
  { x: -34, y: 0, z: -34 },
  { x: 34, y: 0, z: -34 },
  { x: -34, y: 0, z: 34 },
  { x: 34, y: 0, z: 34 },
  { x: 0, y: 0, z: -39 },
  { x: 0, y: 0, z: 39 },
  { x: -39, y: 0, z: 0 },
  { x: 39, y: 0, z: 0 },
  { x: -22, y: 4.0, z: -22 },
  { x: 22, y: 4.0, z: 22 },
];

export function getArenaFloorHeight(x: number, z: number, currentFootY: number): number {
  let bestY = 0;

  for (let i = 0; i < ARENA_RAMP_SPECS.length; i++) {
    const r = ARENA_RAMP_SPECS[i];
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      const val = r.axis === 'z' ? z : x;
      const rawT = (val - r.startVal) / (r.endVal - r.startVal);
      const t = Math.max(0, Math.min(1, rawT));
      const ry = r.startY + (r.endY - r.startY) * t;
      if (ry <= currentFootY + 1.15 && ry > bestY) {
        bestY = ry;
      }
    }
  }

  for (let i = 0; i < ARENA_BOX_SPECS.length; i++) {
    const c = ARENA_BOX_SPECS[i];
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
}

export function hitsArenaWall(x: number, z: number, footY: number, radius: number): boolean {
  for (let i = 0; i < ARENA_BOX_SPECS.length; i++) {
    const c = ARENA_BOX_SPECS[i];
    if (footY >= c.topY - 0.45) continue;
    if (footY + 1.7 <= c.minY) continue;
    if (
      x + radius > c.minX &&
      x - radius < c.maxX &&
      z + radius > c.minZ &&
      z - radius < c.maxZ
    ) {
      return true;
    }
  }
  return false;
}

export function segmentHitsArenaObstacle(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;

  for (let i = 0; i < ARENA_BOX_SPECS.length; i++) {
    const b = ARENA_BOX_SPECS[i];
    let tMin = 0;
    let tMax = 1;

    // X slab
    if (Math.abs(dx) < 1e-6) {
      if (ax < b.minX || ax > b.maxX) continue;
    } else {
      let t1 = (b.minX - ax) / dx;
      let t2 = (b.maxX - ax) / dx;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    // Y slab
    if (Math.abs(dy) < 1e-6) {
      if (ay < b.minY || ay > b.topY) continue;
    } else {
      let t1 = (b.minY - ay) / dy;
      let t2 = (b.topY - ay) / dy;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    // Z slab
    if (Math.abs(dz) < 1e-6) {
      if (az < b.minZ || az > b.maxZ) continue;
    } else {
      let t1 = (b.minZ - az) / dz;
      let t2 = (b.maxZ - az) / dz;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) continue;
    }

    if (tMin >= 0 && tMin <= 1) {
      return true;
    }
  }
  return false;
}
