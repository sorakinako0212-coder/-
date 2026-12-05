import type {
  ArmorBonusTotals,
  ArmorDef,
  ArmorLoadoutMap,
  ArmorSlotId,
  ArmorSlotMetadata,
} from '../types/game.ts';

export const ARMOR_SLOT_METADATA: ArmorSlotMetadata[] = [
  {
    slot: 'head',
    title: '頭部・タクティカルヘルム',
    shortLabel: '頭部 HEAD',
    roleDesc: '武器攻撃力・光学照準補正・シールド容量を強化',
  },
  {
    slot: 'chest',
    title: '胴体・アーマーコア',
    shortLabel: '胴体 CHEST',
    roleDesc: '最大HP・最大シールド・戦闘継続力を底上げ',
  },
  {
    slot: 'arms',
    title: '腕部・パワードアーム',
    shortLabel: '腕部 ARMS',
    roleDesc: '武器攻撃力・リロード速度を大幅に強化',
  },
  {
    slot: 'legs',
    title: '脚部・スラスター脚装',
    shortLabel: '脚部 LEGS',
    roleDesc: '移動速度・ジャンプ速度（跳躍力）を強化',
  },
];

export const ARMORS: ArmorDef[] = [
  // =====================================================
  // 頭部 (HEAD)
  // =====================================================
  {
    id: 'head_recon_visor',
    slot: 'head',
    name: 'RECON VISOR MK.I',
    jpName: 'レコンバイザー',
    rank: 1,
    diamondCost: 3,
    steelCost: 12,
    primaryColor: '#334155',
    accentColor: '#38bdf8',
    stats: { damagePct: 6, moveSpeedPct: 3 },
    traitLabel: '索敵補正・初級火力強化',
    description: '軽量な戦闘用バイザー。弱点解析により全武器の攻撃力を底上げし、軽快な機動力も維持する。',
  },
  {
    id: 'head_tactical_helm',
    slot: 'head',
    name: 'TACTICAL HELM V2',
    jpName: 'タクティカルヘルム',
    rank: 2,
    diamondCost: 8,
    steelCost: 28,
    primaryColor: '#1e293b',
    accentColor: '#22c55e',
    stats: { damagePct: 10, bonusShield: 55, reloadPct: 6 },
    traitLabel: 'シールド増強・装填補助',
    description: '補助シールド発生器を内蔵した標準戦術ヘルメット。安定した火力と防御バランスを発揮。',
  },
  {
    id: 'head_crimson_eye',
    slot: 'head',
    name: 'CRIMSON SNIPER HOOD',
    jpName: '紅蓮狙撃ヘルム',
    rank: 3,
    diamondCost: 13,
    steelCost: 42,
    primaryColor: '#450a0a',
    accentColor: '#f43f5e',
    stats: { damagePct: 15, jumpPct: 6, reloadPct: 8 },
    traitLabel: '高火力弾道計算モジュール',
    description: '射撃精度と火力増幅に特化した深紅の狙撃兜。単発・連射問わず一撃の重みを引き上げる。',
  },
  {
    id: 'head_valkyrie_crest',
    slot: 'head',
    name: 'VALKYRIE CREST',
    jpName: 'ヴァルキリー・ヘルム',
    rank: 4,
    diamondCost: 18,
    steelCost: 60,
    primaryColor: '#311042',
    accentColor: '#c084fc',
    stats: { damagePct: 18, moveSpeedPct: 7, bonusShield: 65 },
    traitLabel: '高機動・攻撃同期リンク',
    description: '翼状センサーを備えた精鋭用ヘルム。素早い立ち回りと強力なエネルギー出力を両立。',
  },
  {
    id: 'head_overlord_crown',
    slot: 'head',
    name: 'OVERLORD WAR CROWN',
    jpName: '覇王の戦兜',
    rank: 5,
    diamondCost: 32,
    steelCost: 105,
    primaryColor: '#422006',
    accentColor: '#f59e0b',
    stats: { damagePct: 26, moveSpeedPct: 8, jumpPct: 8, bonusShield: 65 },
    traitLabel: '最高峰マルチブースト兜',
    description: '戦場を統べる覇者の黄金戦兜。全武器攻撃力を極限まで高め、跳躍力とシールドも強化。',
  },

  // =====================================================
  // 胴体 (CHEST)
  // =====================================================
  {
    id: 'chest_scout_vest',
    slot: 'chest',
    name: 'SCOUT FIELD VEST',
    jpName: 'スカウトベスト',
    rank: 1,
    diamondCost: 3,
    steelCost: 14,
    primaryColor: '#1e293b',
    accentColor: '#94a3b8',
    stats: { bonusHp: 50, bonusShield: 40, moveSpeedPct: 4 },
    traitLabel: '軽量機動アーマー',
    description: '動きやすさを重視した初期型コンバットベスト。耐久力を補いながら移動速度も向上。',
  },
  {
    id: 'chest_composite_plate',
    slot: 'chest',
    name: 'COMPOSITE PLATE',
    jpName: 'コンポジット胴鎧',
    rank: 2,
    diamondCost: 8,
    steelCost: 30,
    primaryColor: '#0f172a',
    accentColor: '#38bdf8',
    stats: { bonusHp: 75, bonusShield: 55, damagePct: 6 },
    traitLabel: '複合装甲・動力増幅',
    description: '多層セラミックと小型動力炉を搭載した主力胴鎧。銃撃戦での撃ち合い性能を高める。',
  },
  {
    id: 'chest_aegis_core',
    slot: 'chest',
    name: 'AEGIS HEAVY CORE',
    jpName: 'イージス重装コア',
    rank: 4,
    diamondCost: 19,
    steelCost: 65,
    primaryColor: '#064e3b',
    accentColor: '#34d399',
    stats: { bonusHp: 95, bonusShield: 75, damagePct: 12 },
    traitLabel: '超高耐久シールドコア',
    description: '重シールド展開能力を持つ防衛用コアアーマー。前線での生存率と火力を大幅に向上。',
  },
  {
    id: 'chest_dragon_reactor',
    slot: 'chest',
    name: 'DRAGON REACTOR ARMOR',
    jpName: 'ドラゴン・リアクター',
    rank: 5,
    diamondCost: 36,
    steelCost: 120,
    primaryColor: '#451a03',
    accentColor: '#fb923c',
    stats: { bonusHp: 155, bonusShield: 120, damagePct: 20, reloadPct: 10 },
    traitLabel: '龍炉心・全性能超強化',
    description: '高出力エネルギー炉を心臓部に組み込んだ伝説級アーマー。圧倒的な耐久と火力を付与する。',
  },

  // =====================================================
  // 腕部 (ARMS)
  // =====================================================
  {
    id: 'arms_tactical_gloves',
    slot: 'arms',
    name: 'TACTICAL GRIP GLOVES',
    jpName: 'タクティカルグラブ',
    rank: 1,
    diamondCost: 3,
    steelCost: 14,
    primaryColor: '#334155',
    accentColor: '#38bdf8',
    stats: { damagePct: 8, reloadPct: 10 },
    traitLabel: '反動抑制・高速装填',
    description: '筋電アシスト内蔵の戦闘グローブ。リロード時間を短縮し、武器の威力を引き上げる。',
  },
  {
    id: 'arms_quickload_gauntlet',
    slot: 'arms',
    name: 'QUICKLOAD GAUNTLET',
    jpName: '加速装填ガントレット',
    rank: 2,
    diamondCost: 8,
    steelCost: 30,
    primaryColor: '#1e1b4b',
    accentColor: '#818cf8',
    stats: { damagePct: 12, reloadPct: 22 },
    traitLabel: 'マガジン高速交換機構',
    description: '自動装填サーボを搭載したアームガード。連戦での弾切れの隙を大幅に削減する。',
  },
  {
    id: 'arms_titan_vambrace',
    slot: 'arms',
    name: 'TITAN POWER VAMBRACE',
    jpName: '剛力パワードアーム',
    rank: 4,
    diamondCost: 18,
    steelCost: 62,
    primaryColor: '#3b0764',
    accentColor: '#e879f9',
    stats: { damagePct: 22, reloadPct: 18, bonusHp: 45 },
    traitLabel: '出力直結・重火力腕装',
    description: '武器のエネルギー回路へ直結し、弾丸と近接斬撃の破壊力を大きく増幅させる強化外骨格。',
  },
  {
    id: 'arms_raijin_unit',
    slot: 'arms',
    name: 'RAIJIN STRIKE UNIT',
    jpName: '雷神のアームユニット',
    rank: 5,
    diamondCost: 34,
    steelCost: 112,
    primaryColor: '#172554',
    accentColor: '#facc15',
    stats: { damagePct: 30, reloadPct: 32, moveSpeedPct: 5 },
    traitLabel: '電光石火・最大火力腕甲',
    description: '超電導アクチュエータを内蔵した神速の籠手。武器攻撃力+30%と高速装填を同時に実現。',
  },

  // =====================================================
  // 脚部 (LEGS)
  // =====================================================
  {
    id: 'legs_light_boots',
    slot: 'legs',
    name: 'STRIDER LIGHT BOOTS',
    jpName: 'ライトウェイトブーツ',
    rank: 1,
    diamondCost: 3,
    steelCost: 12,
    primaryColor: '#1e293b',
    accentColor: '#34d399',
    stats: { moveSpeedPct: 10, jumpPct: 8 },
    traitLabel: '軽量ダッシュソール',
    description: '高反発カーボンソールを採用した機動ブーツ。基本の移動速度とジャンプ力を快適に向上。',
  },
  {
    id: 'legs_hop_thruster',
    slot: 'legs',
    name: 'HOP THRUSTER GREAVES',
    jpName: 'ホップスラスター脚甲',
    rank: 2,
    diamondCost: 8,
    steelCost: 28,
    primaryColor: '#083344',
    accentColor: '#22d3ee',
    stats: { moveSpeedPct: 16, jumpPct: 18 },
    traitLabel: '二段階噴射ジャンプ補助',
    description: '足首に小型ベクトル噴射器を搭載。遮蔽物を飛び越える高い跳躍速度をもたらす。',
  },
  {
    id: 'legs_gale_greaves',
    slot: 'legs',
    name: 'GALE BOOSTER LEGS',
    jpName: '疾風ブースターレッグ',
    rank: 4,
    diamondCost: 18,
    steelCost: 60,
    primaryColor: '#064e3b',
    accentColor: '#4ade80',
    stats: { moveSpeedPct: 25, jumpPct: 26, damagePct: 6 },
    traitLabel: '高機動ストレイフ脚装',
    description: '戦場を疾風のごとく駆け抜ける高出力レッグ。高速の横移動で敵の照準を翻弄する。',
  },
  {
    id: 'legs_celestial_zero',
    slot: 'legs',
    name: 'CELESTIAL ZERO GREAVES',
    jpName: '天翔・零式脚装',
    rank: 5,
    diamondCost: 34,
    steelCost: 112,
    primaryColor: '#3b0764',
    accentColor: '#f59e0b',
    stats: { moveSpeedPct: 35, jumpPct: 36, damagePct: 12 },
    traitLabel: '極限スラスター・天翔機動',
    description: '重力制御と高圧ブースターを融合した究極の脚部アーマー。異次元の疾走と跳躍を解放する。',
  },
];

export const ARMOR_BY_ID: Record<string, ArmorDef> = Object.fromEntries(
  ARMORS.map((a) => [a.id, a]),
);

export function getArmorsBySlot(slot: ArmorSlotId): ArmorDef[] {
  return ARMORS.filter((a) => a.slot === slot);
}

export function pickRandomHighRankArmorLoadout(): ArmorLoadoutMap {
  const loadout: ArmorLoadoutMap = {};
  (['head', 'chest', 'arms', 'legs'] as ArmorSlotId[]).forEach((slot) => {
    const pool = ARMORS.filter((a) => a.slot === slot && (a.rank === 4 || a.rank === 5));
    if (pool.length > 0) {
      loadout[slot] = pool[Math.floor(Math.random() * pool.length)].id;
    }
  });
  return loadout;
}

export function computeArmorBonuses(armorLoadout: ArmorLoadoutMap): ArmorBonusTotals {
  let movePct = 0;
  let jumpPct = 0;
  let damagePct = 0;
  let reloadPct = 0;
  let bonusHp = 0;
  let bonusShield = 0;

  (['head', 'chest', 'arms', 'legs'] as ArmorSlotId[]).forEach((slot) => {
    const id = armorLoadout[slot];
    if (!id) return;
    const armor = ARMOR_BY_ID[id];
    if (!armor || armor.slot !== slot) return;
    movePct += armor.stats.moveSpeedPct ?? 0;
    jumpPct += armor.stats.jumpPct ?? 0;
    damagePct += armor.stats.damagePct ?? 0;
    reloadPct += armor.stats.reloadPct ?? 0;
    bonusHp += armor.stats.bonusHp ?? 0;
    bonusShield += armor.stats.bonusShield ?? 0;
  });

  return {
    moveSpeedMult: 1 + movePct / 100,
    jumpMult: 1 + jumpPct / 100,
    damageMult: 1 + damagePct / 100,
    reloadSpeedMult: 1 + reloadPct / 100,
    bonusHp,
    bonusShield,
  };
}
