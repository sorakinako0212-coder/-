import type { ArenaStageId } from '../types/game.ts';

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

export interface ArenaJumpPadSpec {
  x: number;
  y: number;
  z: number;
  radius: number;
  boostY: number;
}

export interface ArenaVec3 {
  x: number;
  y: number;
  z: number;
}

export interface ArenaStageDef {
  id: ArenaStageId;
  name: string;
  jpName: string;
  badge: string;
  description: string;
  accentColor: string;
  skyBgHex: number;
  fogHex: number;
  fogDensity: number;
  arenaRadius: number;
  ceilingY: number;
  hasSolidGround: boolean;
  voidFallY: number | null;
  platforms: ArenaBoxSpec[];
  boxes: ArenaBoxSpec[];
  ramps: ArenaRampSpec[];
  jumpPads: ArenaJumpPadSpec[];
  spawns: ArenaVec3[];
  pickups: ArenaVec3[];
  theme: {
    outerGroundHex: number;
    deckTintHex: number;
    crateTintHex: number;
    concreteHex: number;
    trimHex: number;
    trimEmissiveHex: number;
    padGlowHex: number;
    padEmissiveHex: number;
    rockHue: number;
    monolithHex: number;
    rimLightHex: number;
  };
}

function makeBox(
  x: number,
  yCenter: number,
  z: number,
  w: number,
  h: number,
  d: number,
): ArenaBoxSpec {
  return {
    minX: x - w / 2,
    maxX: x + w / 2,
    minZ: z - d / 2,
    maxZ: z + d / 2,
    minY: yCenter - h / 2,
    topY: yCenter + h / 2,
  };
}

export const ARENA_RADIUS = 46;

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

const STANDARD_STAGE: ArenaStageDef = {
  id: 'standard',
  name: 'Tactical Proving Ground',
  jpName: 'タクティカル基地',
  badge: 'バランス型',
  description: '中央高台・4隅タワー・程よい遮蔽が均衡する標準アリーナ。あらゆる武器種が活躍します。',
  accentColor: '#38bdf8',
  skyBgHex: 0x0c1322,
  fogHex: 0x0c1322,
  fogDensity: 0.0082,
  arenaRadius: ARENA_RADIUS,
  ceilingY: 20,
  hasSolidGround: true,
  voidFallY: null,
  platforms: [],
  boxes: ARENA_BOX_SPECS,
  ramps: ARENA_RAMP_SPECS,
  jumpPads: [
    { x: -15.5, y: 0.24, z: -22, radius: 1.7, boostY: 16.5 },
    { x: 15.5, y: 0.24, z: -22, radius: 1.7, boostY: 16.5 },
    { x: -15.5, y: 0.24, z: 22, radius: 1.7, boostY: 16.5 },
    { x: 15.5, y: 0.24, z: 22, radius: 1.7, boostY: 16.5 },
  ],
  spawns: ARENA_SPAWN_SPECS,
  pickups: [
    { x: 0, y: 2.6, z: 0 },
    { x: -20, y: 0, z: 0 },
    { x: 20, y: 0, z: 0 },
    { x: 0, y: 0, z: -29 },
    { x: 0, y: 0, z: 29 },
  ],
  theme: {
    outerGroundHex: 0x111722,
    deckTintHex: 0xffffff,
    crateTintHex: 0xffffff,
    concreteHex: 0x293244,
    trimHex: 0x38bdf8,
    trimEmissiveHex: 0x0284c7,
    padGlowHex: 0x22d3ee,
    padEmissiveHex: 0x06b6d4,
    rockHue: 0.6,
    monolithHex: 0x161d2b,
    rimLightHex: 0x38bdf8,
  },
};

const FORTRESS_BOX_SPECS: ArenaBoxSpec[] = [
  // Central Bastion Citadel (y = 3.6m) + upper roof parapets
  makeBox(0, 1.8, 0, 10, 3.6, 10),
  makeBox(0, 4.15, -4.3, 5.2, 1.1, 0.8),
  makeBox(0, 4.15, 4.3, 5.2, 1.1, 0.8),
  // Inner Ring of 8 Tall Pillars (break long sightlines)
  ...[
    [-13, 0, 3.0, 5.4, 3.0],
    [13, 0, 3.0, 5.4, 3.0],
    [0, -13, 3.0, 5.4, 3.0],
    [0, 13, 3.0, 5.4, 3.0],
    [-11, -11, 2.8, 5.0, 2.8],
    [11, -11, 2.8, 5.0, 2.8],
    [-11, 11, 2.8, 5.0, 2.8],
    [11, 11, 2.8, 5.0, 2.8],
  ].map(([cx, cz, w, h, d]) => makeBox(cx, h / 2, cz, w, h, d)),
  // 4 Corner Elevated Bastions (height 3.4m) + cover
  ...[
    [-24, -24],
    [24, -24],
    [-24, 24],
    [24, 24],
  ].flatMap(([tx, tz]) => [
    makeBox(tx, 1.7, tz, 8.0, 3.4, 8.0),
    makeBox(tx + (tx > 0 ? -3.2 : 3.2), 3.95, tz, 0.8, 1.1, 5.2),
  ]),
  // Dense Staggered Labyrinth Walls, Shipping Containers & Cover Crates
  ...[
    [-20, -6, 2.4, 3.2, 6.8],
    [-20, 6, 2.4, 3.2, 6.8],
    [20, -6, 2.4, 3.2, 6.8],
    [20, 6, 2.4, 3.2, 6.8],
    [-6, -20, 6.8, 3.2, 2.4],
    [6, -20, 6.8, 3.2, 2.4],
    [-6, 20, 6.8, 3.2, 2.4],
    [6, 20, 6.8, 3.2, 2.4],
    // Outer defensive bulkheads
    [-31, -11, 3.0, 3.4, 5.5],
    [-31, 11, 3.0, 3.4, 5.5],
    [31, -11, 3.0, 3.4, 5.5],
    [31, 11, 3.0, 3.4, 5.5],
    [-11, -31, 5.5, 3.4, 3.0],
    [11, -31, 5.5, 3.4, 3.0],
    [-11, 31, 5.5, 3.4, 3.0],
    [11, 31, 5.5, 3.4, 3.0],
    // Secondary chest-high & head-high crates in lanes
    [-28, 0, 2.6, 2.2, 3.4],
    [28, 0, 2.6, 2.2, 3.4],
    [0, -28, 3.4, 2.2, 2.6],
    [0, 28, 3.4, 2.2, 2.6],
    [-16, -29, 2.6, 2.4, 2.6],
    [16, -29, 2.6, 2.4, 2.6],
    [-16, 29, 2.6, 2.4, 2.6],
    [16, 29, 2.6, 2.4, 2.6],
    [-37, -18, 2.6, 2.6, 3.2],
    [37, 18, 2.6, 2.6, 3.2],
    [-37, 18, 2.6, 2.6, 3.2],
    [37, -18, 2.6, 2.6, 3.2],
  ].map(([cx, cz, w, h, d]) => makeBox(cx, h / 2, cz, w, h, d)),
];

const FORTRESS_STAGE: ArenaStageDef = {
  id: 'fortress',
  name: 'Iron Maze Bastion',
  jpName: '過密迷宮要塞',
  badge: '障害物：多',
  description: '高密度の遮蔽壁・巨柱・多重コンテナが射線を遮る近接＆遊撃特化ステージ。死角を突く立ち回りが鍵。',
  accentColor: '#f59e0b',
  skyBgHex: 0x131118,
  fogHex: 0x131118,
  fogDensity: 0.0115,
  arenaRadius: 46,
  ceilingY: 20,
  hasSolidGround: true,
  voidFallY: null,
  platforms: [],
  boxes: FORTRESS_BOX_SPECS,
  ramps: [
    {
      minX: 5,
      maxX: 13,
      minZ: -2.2,
      maxZ: 2.2,
      axis: 'x',
      startVal: 13,
      endVal: 5,
      startY: 0,
      endY: 3.6,
    },
    {
      minX: -13,
      maxX: -5,
      minZ: -2.2,
      maxZ: 2.2,
      axis: 'x',
      startVal: -13,
      endVal: -5,
      startY: 0,
      endY: 3.6,
    },
  ],
  jumpPads: [
    { x: -18, y: 0.24, z: -24, radius: 1.7, boostY: 16.5 },
    { x: 18, y: 0.24, z: -24, radius: 1.7, boostY: 16.5 },
    { x: -18, y: 0.24, z: 24, radius: 1.7, boostY: 16.5 },
    { x: 18, y: 0.24, z: 24, radius: 1.7, boostY: 16.5 },
  ],
  spawns: [
    { x: -35, y: 0, z: -35 },
    { x: 35, y: 0, z: -35 },
    { x: -35, y: 0, z: 35 },
    { x: 35, y: 0, z: 35 },
    { x: 0, y: 0, z: -39 },
    { x: 0, y: 0, z: 39 },
    { x: -39, y: 0, z: 0 },
    { x: 39, y: 0, z: 0 },
    { x: -24, y: 3.4, z: -24 },
    { x: 24, y: 3.4, z: 24 },
  ],
  pickups: [
    { x: 0, y: 3.6, z: 0 },
    { x: -24, y: 0, z: 0 },
    { x: 24, y: 0, z: 0 },
    { x: 0, y: 0, z: -24 },
    { x: 0, y: 0, z: 24 },
  ],
  theme: {
    outerGroundHex: 0x17141c,
    deckTintHex: 0xd9cbb8,
    crateTintHex: 0xf0c99a,
    concreteHex: 0x382f35,
    trimHex: 0xf59e0b,
    trimEmissiveHex: 0xd97706,
    padGlowHex: 0xfbbf24,
    padEmissiveHex: 0xf59e0b,
    rockHue: 0.08,
    monolithHex: 0x221b24,
    rimLightHex: 0xf59e0b,
  },
};

const OPEN_PLAINS_STAGE: ArenaStageDef = {
  id: 'open_plains',
  name: 'Horizon Flats',
  jpName: '極限開闊フィールド',
  badge: '障害物：少',
  description: '最小限の低遮蔽物のみを配置した広大な見通し戦場。スナイパーや精密エイム、機動戦が真価を発揮。',
  accentColor: '#34d399',
  skyBgHex: 0x101c2b,
  fogHex: 0x101c2b,
  fogDensity: 0.0046,
  arenaRadius: 50,
  ceilingY: 20,
  hasSolidGround: true,
  voidFallY: null,
  platforms: [],
  boxes: [
    makeBox(-20, 0.65, -20, 2.4, 1.3, 2.4),
    makeBox(20, 0.65, -20, 2.4, 1.3, 2.4),
    makeBox(-20, 0.65, 20, 2.4, 1.3, 2.4),
    makeBox(20, 0.65, 20, 2.4, 1.3, 2.4),
  ],
  ramps: [],
  jumpPads: [
    { x: 0, y: 0.24, z: -28, radius: 1.8, boostY: 18.0 },
    { x: 0, y: 0.24, z: 28, radius: 1.8, boostY: 18.0 },
  ],
  spawns: [
    { x: -37, y: 0, z: -37 },
    { x: 37, y: 0, z: -37 },
    { x: -37, y: 0, z: 37 },
    { x: 37, y: 0, z: 37 },
    { x: 0, y: 0, z: -41 },
    { x: 0, y: 0, z: 41 },
    { x: -41, y: 0, z: 0 },
    { x: 41, y: 0, z: 0 },
  ],
  pickups: [
    { x: 0, y: 0, z: 0 },
    { x: -24, y: 0, z: 0 },
    { x: 24, y: 0, z: 0 },
    { x: 0, y: 0, z: -20 },
    { x: 0, y: 0, z: 20 },
  ],
  theme: {
    outerGroundHex: 0x122230,
    deckTintHex: 0xcfe8f7,
    crateTintHex: 0xbae6fd,
    concreteHex: 0x264152,
    trimHex: 0x34d399,
    trimEmissiveHex: 0x059669,
    padGlowHex: 0x34d399,
    padEmissiveHex: 0x10b981,
    rockHue: 0.48,
    monolithHex: 0x182c3a,
    rimLightHex: 0x34d399,
  },
};

const SKY_PLATFORMS: ArenaBoxSpec[] = [
  // Central Sky Hub (18x18 at topY = 0)
  makeBox(0, -1.2, 0, 18, 2.4, 18),
  // Four Cardinal Islands (14x14 at topY = 0)
  makeBox(0, -1.1, -28, 14, 2.2, 14),
  makeBox(0, -1.1, 28, 14, 2.2, 14),
  makeBox(-28, -1.1, 0, 14, 2.2, 14),
  makeBox(28, -1.1, 0, 14, 2.2, 14),
  // Four Sky-Bridges connecting Central Hub (±9) to Cardinal Islands (±21)
  makeBox(0, -0.35, -15, 4.4, 0.7, 12.4),
  makeBox(0, -0.35, 15, 4.4, 0.7, 12.4),
  makeBox(-15, -0.35, 0, 12.4, 0.7, 4.4),
  makeBox(15, -0.35, 0, 12.4, 0.7, 4.4),
  // Four Elevated Corner Islands (12x12 at topY = 2.4)
  makeBox(24, 1.4, -24, 12, 2.0, 12),
  makeBox(-24, 1.4, -24, 12, 2.0, 12),
  makeBox(-24, 1.4, 24, 12, 2.0, 12),
  makeBox(24, 1.4, 24, 12, 2.0, 12),
];

const SKY_BOXES: ArenaBoxSpec[] = [
  // Central low tactical pedestal + 4 corner crates
  makeBox(0, 0.75, 0, 5.2, 1.5, 5.2),
  makeBox(-6.2, 0.75, -6.2, 2.0, 1.5, 2.0),
  makeBox(6.2, 0.75, -6.2, 2.0, 1.5, 2.0),
  makeBox(-6.2, 0.75, 6.2, 2.0, 1.5, 2.0),
  makeBox(6.2, 0.75, 6.2, 2.0, 1.5, 2.0),
  // Cardinal island barricades
  makeBox(0, 0.75, -31.8, 5.6, 1.5, 1.8),
  makeBox(0, 0.75, 31.8, 5.6, 1.5, 1.8),
  makeBox(-31.8, 0.75, 0, 1.8, 1.5, 5.6),
  makeBox(31.8, 0.75, 0, 1.8, 1.5, 5.6),
  // Upper corner island parapets (standing on topY = 2.4)
  makeBox(20.6, 3.05, -20.6, 2.4, 1.3, 2.4),
  makeBox(-20.6, 3.05, -20.6, 2.4, 1.3, 2.4),
  makeBox(-20.6, 3.05, 20.6, 2.4, 1.3, 2.4),
  makeBox(20.6, 3.05, 20.6, 2.4, 1.3, 2.4),
];

const SKY_RAMPS: ArenaRampSpec[] = [
  // Cardinal North (x=7, topY=0) -> Upper NE (x=18, topY=2.4)
  {
    minX: 7,
    maxX: 18,
    minZ: -27.2,
    maxZ: -23.2,
    axis: 'x',
    startVal: 7,
    endVal: 18,
    startY: 0,
    endY: 2.4,
  },
  // Cardinal South (x=-7, topY=0) -> Upper SW (x=-18, topY=2.4)
  {
    minX: -18,
    maxX: -7,
    minZ: 23.2,
    maxZ: 27.2,
    axis: 'x',
    startVal: -7,
    endVal: -18,
    startY: 0,
    endY: 2.4,
  },
  // Cardinal West (z=-7, topY=0) -> Upper NW (z=-18, topY=2.4)
  {
    minX: -27.2,
    maxX: -23.2,
    minZ: -18,
    maxZ: -7,
    axis: 'z',
    startVal: -7,
    endVal: -18,
    startY: 0,
    endY: 2.4,
  },
  // Cardinal East (z=7, topY=0) -> Upper SE (z=18, topY=2.4)
  {
    minX: 23.2,
    maxX: 27.2,
    minZ: 7,
    maxZ: 18,
    axis: 'z',
    startVal: 7,
    endVal: 18,
    startY: 0,
    endY: 2.4,
  },
];

const SKY_CITADEL_STAGE: ArenaStageDef = {
  id: 'sky_citadel',
  name: 'Aether Sky Citadel',
  jpName: '天空浮遊島・奈落',
  badge: '空中・落下あり',
  description: '浮遊する9つの空島と細い空中橋で構成された立体アリーナ。足場を外れると奈落へ落下し撃破判定となります。',
  accentColor: '#a855f7',
  skyBgHex: 0x0b152c,
  fogHex: 0x0b152c,
  fogDensity: 0.0068,
  arenaRadius: 48,
  ceilingY: 20,
  hasSolidGround: false,
  voidFallY: -12,
  platforms: SKY_PLATFORMS,
  boxes: SKY_BOXES,
  ramps: SKY_RAMPS,
  jumpPads: [
    // Launch pads on Central Hub corners
    { x: -7.0, y: 0.24, z: -7.0, radius: 1.65, boostY: 17.2 },
    { x: 7.0, y: 0.24, z: -7.0, radius: 1.65, boostY: 17.2 },
    { x: -7.0, y: 0.24, z: 7.0, radius: 1.65, boostY: 17.2 },
    { x: 7.0, y: 0.24, z: 7.0, radius: 1.65, boostY: 17.2 },
    // Launch pads on Cardinal Islands
    { x: -5.2, y: 0.24, z: -26, radius: 1.65, boostY: 17.5 },
    { x: 5.2, y: 0.24, z: 26, radius: 1.65, boostY: 17.5 },
    { x: -26, y: 0.24, z: 5.2, radius: 1.65, boostY: 17.5 },
    { x: 26, y: 0.24, z: -5.2, radius: 1.65, boostY: 17.5 },
  ],
  spawns: [
    { x: 0, y: 0, z: -27 },
    { x: 0, y: 0, z: 27 },
    { x: -27, y: 0, z: 0 },
    { x: 27, y: 0, z: 0 },
    { x: -4.2, y: 0, z: 4.2 },
    { x: 4.2, y: 0, z: -4.2 },
    { x: 24.5, y: 2.4, z: -24.5 },
    { x: -24.5, y: 2.4, z: -24.5 },
    { x: -24.5, y: 2.4, z: 24.5 },
    { x: 24.5, y: 2.4, z: 24.5 },
  ],
  pickups: [
    { x: 0, y: 1.5, z: 0 },
    { x: 0, y: 0, z: -28 },
    { x: 0, y: 0, z: 28 },
    { x: -28, y: 0, z: 0 },
    { x: 28, y: 0, z: 0 },
  ],
  theme: {
    outerGroundHex: 0x070d1d,
    deckTintHex: 0xdbeafe,
    crateTintHex: 0xe9d5ff,
    concreteHex: 0x252b48,
    trimHex: 0xa855f7,
    trimEmissiveHex: 0x7e22ce,
    padGlowHex: 0x38bdf8,
    padEmissiveHex: 0x0ea5e9,
    rockHue: 0.72,
    monolithHex: 0x161d3a,
    rimLightHex: 0xc084fc,
  },
};

export const ARENA_STAGES: ArenaStageDef[] = [
  STANDARD_STAGE,
  FORTRESS_STAGE,
  OPEN_PLAINS_STAGE,
  SKY_CITADEL_STAGE,
];

export const ARENA_STAGE_BY_ID: Record<ArenaStageId, ArenaStageDef> = {
  standard: STANDARD_STAGE,
  fortress: FORTRESS_STAGE,
  open_plains: OPEN_PLAINS_STAGE,
  sky_citadel: SKY_CITADEL_STAGE,
};

export function getArenaStage(stageId?: ArenaStageId): ArenaStageDef {
  return (stageId && ARENA_STAGE_BY_ID[stageId]) || STANDARD_STAGE;
}

export function isStageId(val: unknown): val is ArenaStageId {
  return val === 'standard' || val === 'fortress' || val === 'open_plains' || val === 'sky_citadel';
}

export function getArenaFloorHeight(
  x: number,
  z: number,
  currentFootY: number,
  stageId: ArenaStageId = 'standard',
): number {
  const stage = getArenaStage(stageId);
  let bestY = stage.hasSolidGround ? 0 : -999;

  for (let i = 0; i < stage.ramps.length; i++) {
    const r = stage.ramps[i];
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

  for (let i = 0; i < stage.platforms.length; i++) {
    const p = stage.platforms[i];
    if (
      x >= p.minX - 0.35 &&
      x <= p.maxX + 0.35 &&
      z >= p.minZ - 0.35 &&
      z <= p.maxZ + 0.35
    ) {
      if (currentFootY >= p.topY - 0.55 && p.topY > bestY) {
        bestY = p.topY;
      }
    }
  }

  for (let i = 0; i < stage.boxes.length; i++) {
    const c = stage.boxes[i];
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

export function hitsArenaWall(
  x: number,
  z: number,
  footY: number,
  radius: number,
  stageId: ArenaStageId = 'standard',
): boolean {
  const stage = getArenaStage(stageId);
  const solids = stage.platforms.length > 0 ? [...stage.platforms, ...stage.boxes] : stage.boxes;
  for (let i = 0; i < solids.length; i++) {
    const c = solids[i];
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
  stageId: ArenaStageId = 'standard',
): boolean {
  const stage = getArenaStage(stageId);
  const solids = stage.platforms.length > 0 ? [...stage.platforms, ...stage.boxes] : stage.boxes;
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;

  if ((ay < stage.ceilingY && by >= stage.ceilingY) || (by < stage.ceilingY && ay >= stage.ceilingY)) {
    const t = Math.abs(dy) > 1e-6 ? (stage.ceilingY - ay) / dy : 0;
    const hx = ax + dx * t;
    const hz = az + dz * t;
    if (hx * hx + hz * hz <= (stage.arenaRadius + 6) ** 2) {
      return true;
    }
  }

  for (let i = 0; i < solids.length; i++) {
    const b = solids[i];
    let tMin = 0;
    let tMax = 1;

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
