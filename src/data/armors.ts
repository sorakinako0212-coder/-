import type {
  ArmorBonusTotals,
  ArmorDef,
  ArmorLoadoutMap,
  ArmorSlotId,
  ArmorSlotMetadata,
  StatusAilmentId,
} from '../types/game.ts';

export const STATUS_AILMENT_ORDER: StatusAilmentId[] = [
  'burn',
  'bleed',
  'slow',
  'noJump',
  'blind',
  'sensDown',
  'atkWeak',
  'electrify',
  'halveAmmo',
];

export const STATUS_AILMENT_LABELS: Record<StatusAilmentId, string> = {
  burn: '燃焼',
  bleed: '出血',
  slow: '鈍足',
  noJump: '跳躍封じ',
  blind: '失明',
  sensDown: '感度低下',
  atkWeak: '攻撃低下',
  electrify: '帯電',
  halveAmmo: '弾薬半減',
};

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
    stats: { damagePct: 15, jumpPct: 36, reloadPct: 8 },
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
    stats: { damagePct: 23, moveSpeedPct: 7, bonusShield: 125 },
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
  {
    id: 'head_bio_purifier',
    slot: 'head',
    name: 'BIO-PURIFIER MASK',
    jpName: 'バイオピュリファイア兜',
    rank: 3,
    diamondCost: 14,
    steelCost: 46,
    primaryColor: '#064e3b',
    accentColor: '#2dd4bf',
    stats: {
      bonusHp: 85,
      bonusShield: 55,
      statusImmunities: ['blind'],
      statusReductions: { burn: 45, bleed: 45 },
      statusResistPct: 10,
    },
    traitLabel: '失明無効 · 燃焼/出血45%軽減 · 状態異常10%軽減',
    description:
      '神経・視界・呼吸を保護する特殊浄化ヘルム。失明を完全に無効化し、燃焼・出血を45%軽減、その他の状態異常も10%軽減する。',
  },
  {
    id: 'head_sky_falcon',
    slot: 'head',
    name: 'SKY FALCON HELM',
    jpName: 'スカイファルコン兜',
    rank: 3,
    diamondCost: 15,
    steelCost: 48,
    primaryColor: '#0c4a6e',
    accentColor: '#38bdf8',
    stats: { jumpPct: 28, moveSpeedPct: 10, damagePct: 12 },
    traitLabel: '跳躍力+28% · 高空制圧バイザー',
    description: '空戦機動に特化した軽量ヘルム。推力補正とバランサーにより跳躍力と空中での射撃火力を高める。',
  },
  {
    id: 'head_seraph_crown',
    slot: 'head',
    name: 'SERAPH AERO CROWN',
    jpName: 'セラフ・エアロクラウン',
    rank: 4,
    diamondCost: 22,
    steelCost: 72,
    primaryColor: '#312e81',
    accentColor: '#a5b4fc',
    stats: { doubleJump: true, jumpPct: 22, bonusHp: 90, damagePct: 18 },
    traitLabel: 'ダブルジャンプ解放 · 聖翼機構',
    description: '反重力制御ウィングを備えた聖翼の冠。空中で再度跳躍できるダブルジャンプを解放し、HPと火力も強化。',
  },
  {
    id: 'head_juggernaut_dome',
    slot: 'head',
    name: 'JUGGERNAUT DOME',
    jpName: 'ジャガーノート重装甲兜',
    rank: 4,
    diamondCost: 21,
    steelCost: 70,
    primaryColor: '#27272a',
    accentColor: '#fbbf24',
    stats: { bonusHp: 170, bonusShield: 110, reloadPct: 10 },
    traitLabel: 'HP+170 大幅底上げ · 衝撃吸収',
    description: '超厚複合装甲で構築された重戦車ヘルメット。最大HPとシールドを大きく底上げし、生存力を極限まで高める。',
  },
  {
    id: 'head_chronos_halo',
    slot: 'head',
    name: 'CHRONOS ABSOLUTE',
    jpName: 'クロノス・アブソリュート',
    rank: 5,
    diamondCost: 38,
    steelCost: 128,
    primaryColor: '#1e1b4b',
    accentColor: '#f472b6',
    stats: {
      statusImmunities: ['blind', 'sensDown'],
      statusResistPct: 20,
      doubleJump: true,
      damagePct: 24,
      bonusHp: 120,
      bonusShield: 90,
    },
    traitLabel: '失明/感度低下無効 · 状態異常20%軽減 + 二段跳躍',
    description:
      '時空制御回路を組み込んだ究極の頂点ヘルム。失明・感度低下の完全無効化と全状態異常20%軽減、空中二段跳躍、絶大な攻撃力を同時に付与する。',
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
    stats: { bonusHp: 90, bonusShield: 50, moveSpeedPct: 4 },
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
    stats: { bonusHp: 105, bonusShield: 75, damagePct: 6 },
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
    stats: { bonusHp: 125, bonusShield: 95, damagePct: 12 },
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
    stats: { bonusHp: 195, bonusShield: 150, damagePct: 20, reloadPct: 10 },
    traitLabel: '龍炉心・全性能超強化',
    description: '高出力エネルギー炉を心臓部に組み込んだ伝説級アーマー。圧倒的な耐久と火力を付与する。',
  },
  {
    id: 'chest_titan_bulwark',
    slot: 'chest',
    name: 'TITAN BULWARK PLATE',
    jpName: 'タイタン・ブルワーク胴鎧',
    rank: 3,
    diamondCost: 14,
    steelCost: 48,
    primaryColor: '#3f3f46',
    accentColor: '#fb923c',
    stats: { bonusHp: 210, bonusShield: 85 },
    traitLabel: 'HP+210 大幅底上げ · 生体装甲',
    description: 'ナノ筋繊維と超合金装甲を融合した重胴鎧。装着するだけで最大HPを+210も底上げする。',
  },
  {
    id: 'chest_purity_hazmat',
    slot: 'chest',
    name: 'PURITY AEGIS SUIT',
    jpName: 'ピュリティ・イージススーツ',
    rank: 3,
    diamondCost: 15,
    steelCost: 50,
    primaryColor: '#065f46',
    accentColor: '#34d399',
    stats: {
      statusImmunities: ['burn'],
      statusReductions: { bleed: 50, atkWeak: 35 },
      statusResistPct: 10,
      bonusHp: 135,
      bonusShield: 90,
      moveSpeedPct: 6,
    },
    traitLabel: '燃焼無効 · 出血50%/攻撃低下35%軽減',
    description:
      '高熱・毒素・衝撃干渉を遮断する防護胴鎧。燃焼を完全無効化し、出血を50%・攻撃力低下を35%・その他状態異常を10%軽減しつつ耐久力も底上げする。',
  },
  {
    id: 'chest_zephyr_jetpack',
    slot: 'chest',
    name: 'ZEPHYR JUMP CORE',
    jpName: 'ゼファー・ジャンプコア',
    rank: 4,
    diamondCost: 21,
    steelCost: 70,
    primaryColor: '#0c4a6e',
    accentColor: '#22d3ee',
    stats: { doubleJump: true, jumpPct: 30, moveSpeedPct: 12, bonusHp: 115 },
    traitLabel: 'ダブルジャンプ解放 + 跳躍+30%',
    description: '背面に高推力ベクトルブースターを内蔵。空中二段跳躍と+30%の跳躍力上昇で縦横無尽に立体機動を行える。',
  },
  {
    id: 'chest_immortal_citadel',
    slot: 'chest',
    name: 'IMMORTAL CITADEL',
    jpName: 'イモータル・シタデル',
    rank: 5,
    diamondCost: 36,
    steelCost: 122,
    primaryColor: '#450a0a',
    accentColor: '#f43f5e',
    stats: { bonusHp: 420, bonusShield: 270, damagePct: 44 },
    traitLabel: 'HP+320 超耐久コア · 不沈要塞',
    description: '「不沈の城塞」の名を冠する最高峰の生命維持重装甲。最大HP+420＆シールド+270で驚異の継戦能力を誇る。',
  },
  {
    id: 'chest_nirvana_shroud',
    slot: 'chest',
    name: 'NIRVANA SANCTUARY',
    jpName: 'ニルヴァーナ・聖域装甲',
    rank: 5,
    diamondCost: 39,
    steelCost: 132,
    primaryColor: '#1e1b4b',
    accentColor: '#2dd4bf',
    stats: {
      statusImmunities: ['burn', 'bleed'],
      statusReductions: { atkWeak: 45 },
      statusResistPct: 20,
      bonusHp: 240,
      bonusShield: 140,
      damagePct: 48,
      reloadPct: 14,
    },
    traitLabel: '燃焼/出血無効 · 攻撃低下45%軽減 + HP+240',
    description:
      '持続ダメージを遮断する聖域の鎧。燃焼・出血の完全無効化と攻撃低下45%・全状態異常20%軽減に加え、破格のHP・シールド・火力を兼備する。',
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
    stats: { damagePct: 22, reloadPct: 18, bonusHp: 105 },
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
    stats: { damagePct: 60, reloadPct: 52, moveSpeedPct: 5 },
    traitLabel: '電光石火・最大火力腕甲',
    description: '超電導アクチュエータを内蔵した神速の籠手。武器攻撃力+60%と高速装填を同時に実現。',
  },
  {
    id: 'arms_vital_injector',
    slot: 'arms',
    name: 'VITAL INJECTOR CUFF',
    jpName: 'バイタル注入パワード腕甲',
    rank: 2,
    diamondCost: 9,
    steelCost: 32,
    primaryColor: '#064e3b',
    accentColor: '#34d399',
    stats: { bonusHp: 110, reloadPct: 16, damagePct: 10 },
    traitLabel: 'HP+110 底上げ + 高速リロード',
    description: '生体強化ナノマシンを循環させる医療兼戦闘アーム。腕部装備ながら最大HPを+110増加させる。',
  },
  {
    id: 'arms_antidote_gauntlet',
    slot: 'arms',
    name: 'ANTIDOTE GUARD UNIT',
    jpName: 'アンチドート・シールド籠手',
    rank: 3,
    diamondCost: 15,
    steelCost: 50,
    primaryColor: '#0f172a',
    accentColor: '#2dd4bf',
    stats: {
      statusImmunities: ['sensDown'],
      statusReductions: { electrify: 40, atkWeak: 35, halveAmmo: 40 },
      damagePct: 36,
      reloadPct: 20,
    },
    traitLabel: '感度低下無効 · 帯電40%/攻撃低下35%/弾半減40%軽減',
    description:
      '照準ブレや武装ジャムを神経パルスで和らげる特殊籠手。感度低下を無効化し、帯電(40%)・攻撃低下(35%)・弾薬半減(40%)を軽減しつつ火力と装填を高める。',
  },
  {
    id: 'arms_skyhook_bracer',
    slot: 'arms',
    name: 'SKYHOOK ACROBATICS',
    jpName: 'スカイフック立体機動腕装',
    rank: 3,
    diamondCost: 14,
    steelCost: 46,
    primaryColor: '#083344',
    accentColor: '#38bdf8',
    stats: { doubleJump: true, jumpPct: 20, moveSpeedPct: 8, damagePct: 24 },
    traitLabel: 'ダブルジャンプ解放 + 跳躍+20%',
    description: '小型圧縮エア推進器を両腕に内蔵。空中での二次跳躍（ダブルジャンプ）と跳躍力上昇を可能にする。',
  },
  {
    id: 'arms_berserk_fortitude',
    slot: 'arms',
    name: 'BERSERK FORTITUDE',
    jpName: 'ベルセルク・剛健腕装',
    rank: 4,
    diamondCost: 22,
    steelCost: 74,
    primaryColor: '#450a0a',
    accentColor: '#fb7185',
    stats: { bonusHp: 185, damagePct: 34, reloadPct: 22 },
    traitLabel: 'HP+185 & 攻撃力+24% · 戦鬼の剛腕',
    description: '闘気を生命力と破壊力へ変換する紅蓮の重籠手。大幅なHP底上げと高水準の攻撃力・装填速度を誇る。',
  },
  {
    id: 'arms_divine_paladin',
    slot: 'arms',
    name: 'PALADIN SAINT ARMS',
    jpName: 'パラディン・セイントアーム',
    rank: 5,
    diamondCost: 36,
    steelCost: 120,
    primaryColor: '#312e81',
    accentColor: '#fde047',
    stats: {
      statusImmunities: ['atkWeak', 'halveAmmo'],
      statusReductions: { electrify: 50 },
      statusResistPct: 15,
      bonusHp: 150,
      damagePct: 56,
      reloadPct: 28,
      bonusShield: 75,
    },
    traitLabel: '攻撃低下/弾半減無効 · 帯電50%軽減 + 火力極大強化',
    description:
      '聖騎士の祝福を宿す最高峰パワードアーム。攻撃力低下と弾薬半減を完全無効化し、帯電を50%・その他状態異常を15%軽減しつつ圧倒的な耐久と火力を引き出す。',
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
    stats: { moveSpeedPct: 25, jumpPct: 26, damagePct: 26 },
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
    stats: { moveSpeedPct: 35, jumpPct: 36, damagePct: 32 },
    traitLabel: '極限スラスター・天翔機動',
    description: '重力制御と高圧ブースターを融合した究極の脚部アーマー。異次元の疾走と跳躍を解放する。',
  },
  {
    id: 'legs_feather_step',
    slot: 'legs',
    name: 'FEATHER STEP BOOTS',
    jpName: 'フェザーステップ脚装',
    rank: 2,
    diamondCost: 9,
    steelCost: 30,
    primaryColor: '#0c4a6e',
    accentColor: '#7dd3fc',
    stats: { doubleJump: true, jumpPct: 24, moveSpeedPct: 12 },
    traitLabel: 'ダブルジャンプ解放 · 二段跳躍ブーツ',
    description: '高反発エアクッションを搭載した俊敏ブーツ。空中での二段ジャンプと+24%の跳躍力を手軽に入手できる。',
  },
  {
    id: 'legs_moon_strider',
    slot: 'legs',
    name: 'MOON HIGH-JUMPER',
    jpName: 'ムーン・ハイジャンパー',
    rank: 3,
    diamondCost: 15,
    steelCost: 48,
    primaryColor: '#1e1b4b',
    accentColor: '#c084fc',
    stats: { jumpPct: 48, moveSpeedPct: 20, bonusHp: 60 },
    traitLabel: '跳躍力+48% 超強化 · 低重力脚',
    description: '局所重力軽減装置を脚部に組み込み、ジャンプ高度を劇的に引き上げる超高跳躍型レッグユニット。',
  },
  {
    id: 'legs_purifier_greaves',
    slot: 'legs',
    name: 'PURIFIER EARTH GREAVES',
    jpName: 'ピュリファイ・アースグリーヴ',
    rank: 4,
    diamondCost: 21,
    steelCost: 70,
    primaryColor: '#064e3b',
    accentColor: '#2dd4bf',
    stats: {
      statusImmunities: ['noJump'],
      statusReductions: { slow: 50, electrify: 30 },
      moveSpeedPct: 22,
      jumpPct: 22,
      bonusHp: 100,
    },
    traitLabel: '跳躍封じ無効 · 鈍足50%/帯電30%軽減 + 高機動',
    description:
      'アース放電機構によりジャンプ無効を完全遮断し、鈍足効果を50%・帯電を30%軽減する浄化脚甲。',
  },
  {
    id: 'legs_leviathan_stomp',
    slot: 'legs',
    name: 'LEVIATHAN HEAVY LEGS',
    jpName: 'リヴァイアサン重装脚甲',
    rank: 4,
    diamondCost: 20,
    steelCost: 68,
    primaryColor: '#1e293b',
    accentColor: '#f59e0b',
    stats: { bonusHp: 195, bonusShield: 90, jumpPct: 28, moveSpeedPct: 14 },
    traitLabel: 'HP+195 底上げ + 跳躍+28%',
    description: '超高圧油圧シリンダーで巨体を跳躍させる重装脚。HP+195＆シールド+90の圧倒的タフネスと機動力を両立。',
  },
  {
    id: 'legs_valkyrie_skywing',
    slot: 'legs',
    name: 'VALKYRIE SKYWING',
    jpName: 'ヴァルキリー・スカイウィング',
    rank: 5,
    diamondCost: 37,
    steelCost: 124,
    primaryColor: '#3b0764',
    accentColor: '#38bdf8',
    stats: {
      doubleJump: true,
      jumpPct: 44,
      moveSpeedPct: 32,
      statusImmunities: ['slow', 'noJump'],
      statusResistPct: 15,
      bonusHp: 90,
    },
    traitLabel: '鈍足/跳躍封じ無効 · 状態異常15%軽減 + 二段跳躍',
    description:
      '天空を翔ける戦乙女の究極脚装。空中二段跳躍・超跳躍・爆速移動に加え、鈍足と跳躍封じを完全無効化しその他の状態異常も15%軽減する。',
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
  let doubleJump = false;
  let generalResistPct = 0;
  const immuneSet = new Set<StatusAilmentId>();
  const rawReductions: Record<StatusAilmentId, number> = {
    burn: 0,
    bleed: 0,
    slow: 0,
    noJump: 0,
    blind: 0,
    sensDown: 0,
    atkWeak: 0,
    electrify: 0,
    halveAmmo: 0,
  };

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
    generalResistPct += armor.stats.statusResistPct ?? 0;
    if (armor.stats.statusImmunities) {
      for (const ailment of armor.stats.statusImmunities) {
        immuneSet.add(ailment);
      }
    }
    if (armor.stats.statusReductions) {
      for (const ailment of STATUS_AILMENT_ORDER) {
        const pct = armor.stats.statusReductions[ailment];
        if (pct) rawReductions[ailment] += pct;
      }
    }
    if (armor.stats.doubleJump) doubleJump = true;
  });

  const statusReductions: Record<StatusAilmentId, number> = {
    burn: 0,
    bleed: 0,
    slow: 0,
    noJump: 0,
    blind: 0,
    sensDown: 0,
    atkWeak: 0,
    electrify: 0,
    halveAmmo: 0,
  };
  for (const ailment of STATUS_AILMENT_ORDER) {
    if (immuneSet.has(ailment)) {
      statusReductions[ailment] = 100;
    } else {
      statusReductions[ailment] = Math.min(70, rawReductions[ailment] + generalResistPct);
    }
  }

  return {
    moveSpeedMult: 1 + movePct / 100,
    jumpMult: 1 + jumpPct / 100,
    damageMult: 1 + damagePct / 100,
    reloadSpeedMult: 1 + reloadPct / 100,
    bonusHp,
    bonusShield,
    statusImmunities: STATUS_AILMENT_ORDER.filter((a) => immuneSet.has(a)),
    statusReductions,
    doubleJump,
  };
}

export function getStatusAilmentScale(
  bonuses: ArmorBonusTotals,
  ailment: StatusAilmentId,
): number {
  const red = bonuses.statusReductions[ailment] ?? 0;
  return Math.max(0, 1 - red / 100);
}
