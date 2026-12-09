export type WeaponSlotId = 1 | 2 | 3 | 4 | 5 | 6;

export type WeaponRank = 1 | 2 | 3 | 4 | 5;

export type WeaponCategoryKey =
  | 'auto'
  | 'semi'
  | 'melee'
  | 'heavy'
  | 'special'
  | 'sniper';

export type FireMode = 'auto' | 'semi' | 'melee' | 'beam';

export type DeliveryType = 'hitscan' | 'projectile' | 'melee' | 'beam';

export type WeaponSpecialEffect =
  | 'none'
  | 'ricochet'
  | 'chain'
  | 'cryo'
  | 'vortex'
  | 'pierce'
  | 'burn'
  | 'knockback'
  | 'stun'
  | 'lunge'
  | 'crimson_lightning'
  | 'wall_pierce'
  | 'charge_dash'
  | 'kill_stealth'
  | 'dual_crow_charge'
  | 'checkmate'
  | 'wind_infinite_slash'
  | 'shotgun_lifesteal'
  | 'wind_blind'
  | 'sens_down'
  | 'atk_halve'
  | 'atk_weaken_33'
  | 'naginata_curse'
  | 'prototype_spring'
  | 'prototype_dlxxxvi'
  | 'prototype_kq_h4ru'
  | 'slow_bleed'
  | 'blind_nojump'
  | 'cyan_frost'
  | 'cyan_echo'
  | 'cyan_nova'
  | 'lethal_drone'
  | 'deadly_access'
  | 'fatal_disaster';

export type WeaponArchetype =
  | 'smg'
  | 'assault'
  | 'lmg'
  | 'gatling'
  | 'mini_railgun'
  | 'pistol'
  | 'revolver'
  | 'shotgun'
  | 'railpistol'
  | 'exterminate_laser'
  | 'bird_strike'
  | 'knife'
  | 'baton'
  | 'katana'
  | 'claymore'
  | 'lightning_katana'
  | 'dual_blades'
  | 'grenade_launcher'
  | 'flamethrower'
  | 'rpg'
  | 'mortar'
  | 'heavy_shotgun'
  | 'disc_launcher'
  | 'tesla'
  | 'cryo_cannon'
  | 'vortex_cannon'
  | 'star_hunter'
  | 'cataclysm_bomber'
  | 'dmr'
  | 'bolt_sniper'
  | 'heavy_sniper'
  | 'railgun'
  | 'soul_sniper'
  | 'meteor_sniper'
  | 'checkmate_sniper'
  | 'aegis_barrier_gun'
  | 'inori_seimu'
  | 'inori_senga'
  | 'inori_kouka'
  | 'anima_ghostwriter'
  | 'sloth_creature'
  | 'yumeyo_naginata'
  | 'crow_nightmare'
  | 'prototype_spring'
  | 'prototype_dlxxxvi'
  | 'prototype_kq_h4ru'
  | 'kurozakura_saisei'
  | 'kakuzakura_hakai'
  | 'cyan_carbine'
  | 'cyan_revolver'
  | 'cyan_lance'
  | 'lethal_drone_system'
  | 'deadly_access'
  | 'fatal_disaster';

export interface WeaponDef {
  id: string;
  slot: WeaponSlotId;
  category: WeaponCategoryKey;
  name: string;
  jpName: string;
  rank: WeaponRank;
  archetype: WeaponArchetype;
  fireMode: FireMode;
  delivery: DeliveryType;
  special: WeaponSpecialEffect;
  damage: number;
  headshotMult: number;
  fireRate: number; // shots or swings per second
  magSize: number; // 0 = infinite (melee)
  reloadTime: number; // seconds
  spread: number; // radians
  recoilKick: number;
  pellets: number;
  projectileSpeed: number; // m/s for projectile weapons
  gravityScale: number; // 0 = straight, >0 = arc
  explosionRadius: number; // >0 = AoE splash
  range: number; // max meters
  zoomFov: number; // ADS FOV
  moveSpeedMult: number;
  primaryColor: string;
  accentColor: string;
  traitLabel: string;
  description: string;
}

export type WeaponUnlockMethod = 'starter' | 'purchase' | 'chest';

export interface WeaponAcquisitionInfo {
  method: WeaponUnlockMethod;
  steelCost: number;
  diamondCost: number;
}

export interface SlotMetadata {
  slot: WeaponSlotId;
  category: WeaponCategoryKey;
  title: string;
  shortLabel: string;
  roleDesc: string;
}

export type ArmorSlotId = 'head' | 'chest' | 'arms' | 'legs';

export type StatusAilmentId =
  | 'burn'
  | 'bleed'
  | 'slow'
  | 'noJump'
  | 'blind'
  | 'sensDown'
  | 'atkWeak'
  | 'electrify'
  | 'halveAmmo';

export interface ArmorStatBonus {
  moveSpeedPct?: number; // e.g., 15 => +15% move speed
  jumpPct?: number; // e.g., 20 => +20% jump velocity
  damagePct?: number; // e.g., 12 => +12% weapon attack power
  bonusHp?: number; // flat max HP increase
  bonusShield?: number; // flat max Shield increase
  reloadPct?: number; // e.g., 20 => +20% reload speed
  statusImmunities?: StatusAilmentId[]; // Specific status ailments completely nullified
  statusReductions?: Partial<Record<StatusAilmentId, number>>; // Specific ailment duration/effect reduction %
  statusResistPct?: number; // General status ailment duration/effect reduction %
  doubleJump?: boolean; // Unlocks mid-air double jump
}

export interface ArmorDef {
  id: string;
  slot: ArmorSlotId;
  name: string;
  jpName: string;
  rank: WeaponRank;
  diamondCost: number;
  steelCost: number;
  primaryColor: string;
  accentColor: string;
  stats: ArmorStatBonus;
  traitLabel: string;
  description: string;
}

export interface ArmorSlotMetadata {
  slot: ArmorSlotId;
  title: string;
  shortLabel: string;
  roleDesc: string;
}

export type ArmorLoadoutMap = Partial<Record<ArmorSlotId, string>>;

export interface ArmorBonusTotals {
  moveSpeedMult: number;
  jumpMult: number;
  damageMult: number;
  reloadSpeedMult: number;
  bonusHp: number;
  bonusShield: number;
  statusImmunities: StatusAilmentId[];
  statusReductions: Record<StatusAilmentId, number>;
  doubleJump: boolean;
}

export interface PlayerCurrency {
  diamonds: number;
  steel: number;
  coupons: number;
  exp: number;
}

export type WeaponChestReward =
  | { kind: 'weapon'; weapon: WeaponDef; isPickup?: boolean }
  | { kind: 'diamonds'; amount: number }
  | { kind: 'coupons'; amount: number }
  | { kind: 'steel'; amount: number };

export interface WeaponTraderState {
  periodIndex: number;
  weaponIds: string[];
  rerollsUsed: number;
}

export type GadgetSlotId = 1 | 2;

export type GadgetCategory =
  | 'turret'
  | 'orbit_shield'
  | 'deploy_shield'
  | 'homing_missile'
  | 'mine'
  | 'beacon'
  | 'blink_step'
  | 'gravity_vortex'
  | 'emp_pulse'
  | 'vampiric_stim'
  | 'phantom_cloak';

export interface GadgetDef {
  id: string;
  category: GadgetCategory;
  name: string;
  jpName: string;
  rank: WeaponRank;
  diamondCost: number;
  steelCost: number;
  cooldown: number; // seconds
  duration: number; // seconds (0 for instant / trap until triggered)
  damage: number;
  radius: number;
  hp: number;
  primaryColor: string;
  accentColor: string;
  traitLabel: string;
  description: string;
}

export type GadgetLoadoutMap = Partial<Record<GadgetSlotId, string>>;

export interface GadgetSlotState {
  gadgetId: string | null;
  cooldownRemaining: number;
  cooldownTotal: number;
  activeRemaining: number;
}

export type LoadoutMap = Record<WeaponSlotId, string>;

export type GamePhase = 'title' | 'playing' | 'paused' | 'armory' | 'shop' | 'gameover';

export type EnemyArchetype = 'scout' | 'trooper' | 'juggernaut' | 'sniper';

export interface SlotAmmoState {
  ammo: number;
  maxAmmo: number;
  reloading: boolean;
  reloadProgress: number;
}

export interface DamageIndicator {
  id: number;
  value: number;
  crit: boolean;
  x: number; // screen normalized 0..1
  y: number;
  age: number;
}

export type TouchMode = 'auto' | 'on' | 'off';

export type GameMode = 'wave' | 'team_5v5' | 'free_for_all' | 'duel';

export type ArenaStageId = 'standard' | 'fortress' | 'open_plains' | 'sky_citadel';

export type TouchButtonKey =
  | 'stick'
  | 'fire'
  | 'jump'
  | 'ads'
  | 'dash'
  | 'guard'
  | 'reload'
  | 'gadget1'
  | 'gadget2';

export type TouchButtonSizes = Record<TouchButtonKey, number>;

export interface ButtonPos {
  x: number; // percentage from left 0..100
  y: number; // percentage from bottom 0..100
}

export type TouchButtonPositions = Record<TouchButtonKey, ButtonPos>;

export interface ControlSettings {
  lookSensitivity: number; // 0.2 - 3.0
  adsSensitivity: number; // 0.15 - 1.5
  touchSensitivity: number; // 0.3 - 3.0
  aimAssist: boolean; // Mild FPS aim assist (friction + gentle tracking, non-auto-aim)
  aimAssistStrength: number; // 0.2 - 1.0
  touchButtonSizes: TouchButtonSizes; // 0.6 - 1.8 per button
  touchButtonPositions: TouchButtonPositions; // percentage offset
  botHpMatch: boolean; // True = AI bot has equal HP (150 EHP) as player for fair PvP
  gameMode: GameMode; // 'wave' | 'team_5v5' | 'free_for_all' | 'duel'
  stageId: ArenaStageId; // 'standard' | 'fortress' | 'open_plains' | 'sky_citadel'
  invertY: boolean;
  touchMode: TouchMode;
}

export interface ScoreboardEntry {
  id: number | string; // 0 = Player, >0 = Bot ID, string = MP actor ID
  name: string;
  team: number; // 1 = Blue, 2 = Red, unique in FFA
  isPlayer: boolean;
  isBot?: boolean;
  kills: number;
  deaths: number;
  score: number;
  weaponName: string;
  isDead: boolean;
}

export interface MatchResultStats {
  gameMode: GameMode;
  stageId?: ArenaStageId;
  isMultiplayer?: boolean;
  roomCode?: string;
  localTeam?: number;
  wave: number;
  score: number;
  kills: number;
  deaths: number;
  playerRank: number;
  team1Score: number;
  team2Score: number;
  outcome: 'victory' | 'defeat' | 'draw' | 'gameover';
  scoreboard: ScoreboardEntry[];
  rewardDiamonds?: number;
  rewardSteel?: number;
  rewardExp?: number;
  duelBotLevel?: number;
  duelMimicStyle?: string;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  dashReady: boolean;
  dashCooldownRatio: number;
  guardActive: boolean;
  guardReady: boolean;
  guardRemaining: number;
  guardCooldownRemaining: number;
  guardCooldownRatio: number;
  guardBlockFlash: number;
  guardBlockedCount: number;
  activeSlot: WeaponSlotId;
  slotStates: Record<WeaponSlotId, SlotAmmoState>;
  gameMode: GameMode;
  stageId?: ArenaStageId;
  isMultiplayer?: boolean;
  localTeam?: number;
  roomCode?: string;
  wave: number;
  matchTimeRemaining: number;
  respawnTimer: number;
  team1Score: number;
  team2Score: number;
  playerRank: number;
  scoreboard: ScoreboardEntry[];
  enemiesRemaining: number;
  score: number;
  kills: number;
  deaths: number;
  combo: number;
  fps: number;
  isScoped: boolean;
  pointerLocked: boolean;
  hitmarkerKind: 'none' | 'normal' | 'crit' | 'kill';
  spreadNorm: number;
  waveBanner: string | null;
  damageFlash: number;
  healFlash: number;
  statusTip: string | null;
  weaponChargeRatio: number;
  stealthTimer: number;
  pseudoStealthActive?: boolean;
  gadgetStates: Record<GadgetSlotId, GadgetSlotState>;
  orbitShieldTimer: number;
  overdriveTimer: number;
  blindTimer?: number;
  sensDownTimer?: number;
  weakenedTimer?: number;
  weakenedPct?: number;
  electrifiedActiveTimer?: number;
  electrifiedSlots?: Partial<Record<WeaponSlotId, number>>;
  slowTimer?: number;
  bleedTimer?: number;
  noJumpTimer?: number;
  sakuraSetEquipped?: boolean;
  sakuraAntiAssistTimer?: number;
  crowSetEquipped?: boolean;
  dlxxxviEquipped?: boolean;
  dlxxxviReviveCooldown?: number;
  dlxxxviRevivePending?: boolean;
  softBlindTimer?: number;
  prototypeSetEquipped?: boolean;
  cyanSpiritsEquipped?: boolean;
  cyanSpiritsBuffTimer?: number;
  fatalErrorEquipped?: boolean;
  fatalDamageCutTimer?: number;
  fatalBombCount?: number;
  deadlyAccessBurstActive?: boolean;
  statusImmunities?: StatusAilmentId[];
  maxStatusResistPct?: number;
  doubleJumpEnabled?: boolean;
  bloodlustTimer?: number;
  blinkSpeedTimer?: number;
  phantomAmbushActive?: boolean;
  duelInfo?: {
    botLevel: number;
    mimicStyle: string;
    mimicWeaponId: string;
    botScore: number;
    botKills: number;
    botDeaths: number;
  };
}
