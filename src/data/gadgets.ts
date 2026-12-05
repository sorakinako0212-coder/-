import type { GadgetCategory, GadgetDef } from '../types/game.ts';

export interface GadgetCategoryMeta {
  category: GadgetCategory;
  label: string;
  desc: string;
}

export const GADGET_CATEGORY_META: GadgetCategoryMeta[] = [
  {
    category: 'turret',
    label: '設置タレット',
    desc: '自動索敵して敵を攻撃する自律砲台を展開',
  },
  {
    category: 'orbit_shield',
    label: '追尾シールド',
    desc: 'プレイヤーに追従し被ダメ軽減＆シールド再生',
  },
  {
    category: 'deploy_shield',
    label: '前方展開シールド',
    desc: '前方にエネルギー防壁を展開し敵弾のみ遮断',
  },
  {
    category: 'homing_missile',
    label: '追尾ミサイル',
    desc: '敵を自動追尾して着弾爆発する誘導弾を発射',
  },
  {
    category: 'mine',
    label: '地雷トラップ',
    desc: '敵が接近すると起爆する近接設置トラップ',
  },
  {
    category: 'beacon',
    label: '支援ビーコン',
    desc: '範囲内の回復や火力バフを行う戦術フィールド',
  },
];

export const GADGETS: GadgetDef[] = [
  // =====================================================
  // 1. 設置型タレット (Turret)
  // =====================================================
  {
    id: 'turret_sentry',
    category: 'turret',
    name: 'AUTO SENTRY MK.I',
    jpName: 'オートセントリー砲台',
    rank: 3,
    diamondCost: 13,
    steelCost: 42,
    cooldown: 18,
    duration: 14,
    damage: 26,
    radius: 32,
    hp: 160,
    primaryColor: '#1e293b',
    accentColor: '#38bdf8',
    traitLabel: '自動索敵レーザー · 持続14秒',
    description:
      '足元に自律型セントリータレットを設置。半径32m以内の敵を自動ロックし、0.28秒間隔でレーザー掃射を行う。',
  },
  {
    id: 'turret_overlord',
    category: 'turret',
    name: 'HEAVY GATLING TURRET',
    jpName: '重装ガトリング要塞',
    rank: 5,
    diamondCost: 34,
    steelCost: 115,
    cooldown: 24,
    duration: 18,
    damage: 34,
    radius: 42,
    hp: 260,
    primaryColor: '#18181b',
    accentColor: '#f59e0b',
    traitLabel: '超高速連射 · 長射程42m · 持続18秒',
    description:
      '双門ガトリングを搭載した最上位設置タレット。0.15秒間隔の猛連射と高耐久装甲で拠点と前線を制圧する。',
  },

  // =====================================================
  // 2. 追尾シールド (Orbiting / Tracking Shield)
  // =====================================================
  {
    id: 'orbit_aegis',
    category: 'orbit_shield',
    name: 'AEGIS ORBIT DRONE',
    jpName: '追尾イージスドローン',
    rank: 2,
    diamondCost: 8,
    steelCost: 28,
    cooldown: 14,
    duration: 7,
    damage: 0,
    radius: 1.6,
    hp: 30,
    primaryColor: '#0f172a',
    accentColor: '#22d3ee',
    traitLabel: '被ダメ45%軽減 · シールド+30 & 毎秒回復',
    description:
      '周囲を周回追尾する小型防御ドローンを展開。発動時にシールドを30即時回復し、7秒間被ダメージ45%カット＆持続再生。',
  },
  {
    id: 'orbit_reflector',
    category: 'orbit_shield',
    name: 'ABSOLUTE TRACKER BARRIER',
    jpName: '絶対追尾バリア・改',
    rank: 5,
    diamondCost: 35,
    steelCost: 118,
    cooldown: 20,
    duration: 9,
    damage: 45,
    radius: 5.5,
    hp: 55,
    primaryColor: '#1e1b4b',
    accentColor: '#c084fc',
    traitLabel: '被ダメ70%軽減 · 反撃衝撃波 · シールド+55',
    description:
      '多重追尾障壁を展開する決戦防御ガジェット。9秒間被ダメ70%カット＆高速再生しつつ、1.5秒ごとに周囲5.5mへ衝撃波を放つ。',
  },

  // =====================================================
  // 3. 前方展開シールド (Forward Deployable Barrier)
  // =====================================================
  {
    id: 'wall_barrier',
    category: 'deploy_shield',
    name: 'FORCE BARRICADE',
    jpName: 'フォースバリケード',
    rank: 2,
    diamondCost: 7,
    steelCost: 24,
    cooldown: 13,
    duration: 10,
    damage: 0,
    radius: 3.8,
    hp: 320,
    primaryColor: '#0c4a6e',
    accentColor: '#38bdf8',
    traitLabel: '前方防壁(耐久320) · 味方弾貫通',
    description:
      '視線方向の前方に横幅3.8mのエネルギー防壁を即時展開。敵の銃弾や爆発物を遮断し、味方の攻撃のみを通過させる。',
  },
  {
    id: 'wall_fortress',
    category: 'deploy_shield',
    name: 'ARK FORTRESS WALL',
    jpName: 'アーク・フォートレス盾',
    rank: 4,
    diamondCost: 20,
    steelCost: 68,
    cooldown: 17,
    duration: 13,
    damage: 0,
    radius: 5.2,
    hp: 650,
    primaryColor: '#064e3b',
    accentColor: '#34d399',
    traitLabel: '大型要塞防壁(耐久650) · 周囲HP+12/s回復',
    description:
      '横幅5.2m・高耐久650の広域防壁を展開。盾の背後4.5m以内にいる間、プレイヤーのHPを持続回復する支援効果付き。',
  },

  // =====================================================
  // 4. 追尾ミサイル (Homing Missiles)
  // =====================================================
  {
    id: 'missile_seeker',
    category: 'homing_missile',
    name: 'SEEKER MISSILE POD',
    jpName: 'シーカー追尾ミサイル',
    rank: 3,
    diamondCost: 14,
    steelCost: 45,
    cooldown: 11,
    duration: 0,
    damage: 155,
    radius: 5.0,
    hp: 1,
    primaryColor: '#450a0a',
    accentColor: '#fb7185',
    traitLabel: '高誘導単発ミサイル · 爆風155ダメ',
    description:
      '前方視界の敵へ鋭く旋回追尾するスマートミサイルを1発発射。直撃・近接爆発で半径5mに大ダメージを与える。',
  },
  {
    id: 'missile_swarm',
    category: 'homing_missile',
    name: 'HYDRA 5-POD SWARM',
    jpName: 'ハイドラ5連装追尾弾',
    rank: 5,
    diamondCost: 38,
    steelCost: 128,
    cooldown: 21,
    duration: 0,
    damage: 78,
    radius: 3.8,
    hp: 5,
    primaryColor: '#2e1065',
    accentColor: '#f43f5e',
    traitLabel: '5発同時誘導弾(最大390ダメ) · 広域爆撃',
    description:
      '5基の小型追尾ミサイルを上空へ扇状に一斉発射。各弾が敵を自動補足して急降下爆撃する最強の誘導火砲。',
  },

  // =====================================================
  // 5. 地雷トラップ (Proximity Landmines)
  // =====================================================
  {
    id: 'mine_frag',
    category: 'mine',
    name: 'FRAG PROXIMITY MINE',
    jpName: 'フラグ近接地雷',
    rank: 2,
    diamondCost: 6,
    steelCost: 22,
    cooldown: 9,
    duration: 35,
    damage: 175,
    radius: 5.5,
    hp: 1,
    primaryColor: '#27272a',
    accentColor: '#ef4444',
    traitLabel: '設置トラップ(最大3個) · 爆風175ダメ',
    description:
      '前方床面に近接信管付き地雷を投擲設置。敵が踏むと大爆発を起こし175ダメージ＋吹き飛ばしを与える（最大3個維持）。',
  },
  {
    id: 'mine_cryo_emp',
    category: 'mine',
    name: 'CRYO-EMP SHOCK MINE',
    jpName: 'EMP・クライオ地雷',
    rank: 4,
    diamondCost: 19,
    steelCost: 64,
    cooldown: 13,
    duration: 40,
    damage: 210,
    radius: 7.0,
    hp: 1,
    primaryColor: '#083344',
    accentColor: '#67e8f9',
    traitLabel: '広域起爆(7m) · 210ダメ + 2.8秒スタン＆凍結',
    description:
      '高出力EMPと凍結剤を封入した上位地雷。半径7mの敵へ210ダメージを与えつつ2.8秒間行動不能＋減速させる。',
  },

  // =====================================================
  // 6. 支援ビーコン (Tactical Field Beacons — AIバリエーション)
  // =====================================================
  {
    id: 'beacon_nano',
    category: 'beacon',
    name: 'NANO REPAIR BEACON',
    jpName: 'ナノリペアビーコン',
    rank: 3,
    diamondCost: 13,
    steelCost: 42,
    cooldown: 16,
    duration: 8,
    damage: 0,
    radius: 5.5,
    hp: 18,
    primaryColor: '#064e3b',
    accentColor: '#10b981',
    traitLabel: '範囲回復フィールド · HP+18/s & 盾+15/s',
    description:
      '半径5.5mのナノ回復フィールドを展開。フィールド内に留まる間、HPとシールドを毎秒高速で修復する。',
  },
  {
    id: 'beacon_overdrive',
    category: 'beacon',
    name: 'OVERDRIVE CORE FIELD',
    jpName: 'オーバードライブ・コア',
    rank: 5,
    diamondCost: 36,
    steelCost: 122,
    cooldown: 24,
    duration: 9,
    damage: 35,
    radius: 6.5,
    hp: 24,
    primaryColor: '#3b0764',
    accentColor: '#facc15',
    traitLabel: '攻撃力+35% & 装填+35% & 毎秒HP+24/盾+20',
    description:
      '最高峰の戦術支援コアを展開。範囲内でHP・シールドを強力に再生しつつ、全武器の攻撃力と装填速度を+35%増幅する。',
  },
];

export const GADGET_BY_ID: Record<string, GadgetDef> = Object.fromEntries(
  GADGETS.map((g) => [g.id, g]),
);
