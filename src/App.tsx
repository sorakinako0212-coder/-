import { useCallback, useEffect, useRef, useState } from 'react';
import {
  APEX_CHEST_WEAPONS,
  APEX_CHEST_WEAPON_IDS,
  CHEST_WEAPONS,
  DEFAULT_LOADOUT,
  DIAMOND_CHEST_DIAMOND_COST,
  EXP_CHEST_COST,
  EXP_PICKUP_SLOTS,
  EXP_REWARD_DEFEAT,
  EXP_REWARD_VICTORY,
  INITIAL_FREE_WEAPON_UNLOCKS,
  MAX_TRADER_REROLLS,
  PICKUP_ELIGIBLE_WEAPONS,
  STARTER_WEAPON_IDS,
  STARTER_WEAPON_SET,
  TRADER_REROLL_DIAMOND_COST,
  WEAPON_BY_ID,
  WEAPON_CHEST_STEEL_COST,
  WEAPON_COUPON_EXCHANGE_COST,
  getTraderDiamondPrice,
  getTraderPeriodIndex,
  getWeaponAcquisition,
  isCouponExchangeEligible,
  rollTraderLineup,
} from './data/weapons';
import { ARMOR_BY_ID } from './data/armors';
import { GADGET_BY_ID } from './data/gadgets';
import { isStageId } from './data/arenaLayout';
import {
  ArmorDef,
  ArmorLoadoutMap,
  ArmorSlotId,
  ArenaStageId,
  ControlSettings,
  DamageIndicator,
  GadgetDef,
  GadgetLoadoutMap,
  GadgetSlotId,
  GameMode,
  GamePhase,
  HudSnapshot,
  LoadoutMap,
  MatchResultStats,
  PlayerCurrency,
  TouchButtonKey,
  TouchButtonPositions,
  TouchButtonSizes,
  WeaponChestReward,
  WeaponDef,
  WeaponSlotId,
  WeaponTraderState,
} from './types/game';
import { FPSEngine } from './game/FPSEngine';
import { soundEngine } from './audio/soundEngine';
import { TitleScreen } from './components/TitleScreen';
import { HUD } from './components/HUD';
import { ArmoryModal } from './components/ArmoryModal';
import { ShopArmorModal } from './components/ShopArmorModal';
import { GameOverModal, PauseModal } from './components/PauseGameOverModal';
import { SettingsModal } from './components/SettingsModal';
import { TouchControls } from './components/TouchControls';
import { MultiplayerModal } from './components/MultiplayerModal';
import { ExpPickupChestModal } from './components/ExpPickupChestModal';
import { mpClient } from './net/mpClient';
import type {
  MpChatMessage,
  MpKillFeedEntry,
  MpRoomSettings,
  MpRoomSnapshot,
} from './types/multiplayer';

const STORAGE_KEY = 'vanguard_six_loadout_v1';
const OWNED_WEAPONS_STORAGE_KEY = 'vanguard_six_owned_weapons_v1';
const FREE_WEAPON_UNLOCKS_STORAGE_KEY = 'vanguard_six_free_weapon_unlocks_v1';
const WEAPON_TRADER_STORAGE_KEY = 'vanguard_six_weapon_trader_v1';
const CHEST_APOLOGY_STORAGE_KEY = 'vanguard_six_chest_apology_v1';
const CHEST_APOLOGY_DIAMONDS = 250;
const CHEST_APOLOGY_COUPONS = 250;
const SETTINGS_STORAGE_KEY = 'vanguard_six_settings_v2';
const CURRENCY_STORAGE_KEY = 'vanguard_six_currency_v1';
const EXP_PICKUP_STORAGE_KEY = 'vanguard_six_exp_pickup_v1';
const OWNED_ARMORS_STORAGE_KEY = 'vanguard_six_owned_armors_v1';
const ARMOR_LOADOUT_STORAGE_KEY = 'vanguard_six_armor_loadout_v1';
const OWNED_GADGETS_STORAGE_KEY = 'vanguard_six_owned_gadgets_v1';
const GADGET_LOADOUT_STORAGE_KEY = 'vanguard_six_gadget_loadout_v1';
const MP_NAME_STORAGE_KEY = 'vanguard_six_mp_name_v1';
const MP_SESSION_STORAGE_KEY = 'vanguard_six_mp_session_v1';

interface StoredMpSession {
  roomCode: string;
  playerId: string;
  reconnectToken: string;
}

function saveMpSession(session: StoredMpSession) {
  try {
    sessionStorage.setItem(MP_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
}

function loadMpSession(): StoredMpSession | null {
  try {
    const raw = sessionStorage.getItem(MP_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredMpSession>;
    if (
      typeof parsed.roomCode === 'string' &&
      parsed.roomCode.length >= 3 &&
      typeof parsed.playerId === 'string' &&
      parsed.playerId.length > 0 &&
      typeof parsed.reconnectToken === 'string' &&
      parsed.reconnectToken.length > 0
    ) {
      return {
        roomCode: parsed.roomCode,
        playerId: parsed.playerId,
        reconnectToken: parsed.reconnectToken,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function clearMpSession() {
  try {
    sessionStorage.removeItem(MP_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

const DEFAULT_TOUCH_BUTTON_SIZES: TouchButtonSizes = {
  stick: 1.0,
  fire: 1.0,
  jump: 1.0,
  ads: 1.0,
  dash: 1.0,
  guard: 1.0,
  reload: 1.0,
  gadget1: 1.0,
  gadget2: 1.0,
};

const DEFAULT_TOUCH_BUTTON_POSITIONS: TouchButtonPositions = {
  stick: { x: 15, y: 26 },
  fire: { x: 88, y: 26 },
  jump: { x: 88, y: 52 },
  guard: { x: 88, y: 74 },
  ads: { x: 73, y: 24 },
  dash: { x: 73, y: 47 },
  reload: { x: 73, y: 70 },
  gadget1: { x: 58, y: 24 },
  gadget2: { x: 58, y: 47 },
};

const DEFAULT_SETTINGS: ControlSettings = {
  lookSensitivity: 1.0,
  adsSensitivity: 0.6,
  touchSensitivity: 1.15,
  aimAssist: true,
  aimAssistStrength: 0.55,
  touchButtonSizes: { ...DEFAULT_TOUCH_BUTTON_SIZES },
  touchButtonPositions: { ...DEFAULT_TOUCH_BUTTON_POSITIONS },
  botHpMatch: false,
  gameMode: 'wave',
  stageId: 'standard',
  invertY: false,
  touchMode: 'auto',
};

const TOUCH_KEYS: TouchButtonKey[] = [
  'stick',
  'fire',
  'jump',
  'ads',
  'dash',
  'guard',
  'reload',
  'gadget1',
  'gadget2',
];

function clampBtnSize(val: unknown, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val)
    ? Math.min(1.8, Math.max(0.6, val))
    : fallback;
}

function loadInitialOwnedWeapons(): string[] {
  const base = new Set<string>(STARTER_WEAPON_IDS);
  try {
    const raw = localStorage.getItem(OWNED_WEAPONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const id of parsed) {
          if (typeof id === 'string' && WEAPON_BY_ID[id]) {
            base.add(id);
          }
        }
      }
    }
  } catch {
    // Ignore storage errors
  }
  return Array.from(base);
}

function loadInitialFreeWeaponUnlocks(): number {
  try {
    const raw = localStorage.getItem(FREE_WEAPON_UNLOCKS_STORAGE_KEY);
    if (raw === null) return INITIAL_FREE_WEAPON_UNLOCKS;
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.min(INITIAL_FREE_WEAPON_UNLOCKS, Math.floor(parsed)));
    }
    return INITIAL_FREE_WEAPON_UNLOCKS;
  } catch {
    return INITIAL_FREE_WEAPON_UNLOCKS;
  }
}

function loadInitialLoadout(ownedIds: string[]): LoadoutMap {
  const ownedSet = new Set(ownedIds);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LOADOUT };
    const parsed = JSON.parse(raw) as Partial<LoadoutMap>;
    const merged: LoadoutMap = { ...DEFAULT_LOADOUT };
    ([1, 2, 3, 4, 5, 6] as WeaponSlotId[]).forEach((slot) => {
      const id = parsed[slot];
      if (id && WEAPON_BY_ID[id] && WEAPON_BY_ID[id].slot === slot && ownedSet.has(id)) {
        merged[slot] = id;
      }
    });
    return merged;
  } catch {
    return { ...DEFAULT_LOADOUT };
  }
}

function loadInitialSettings(): ControlSettings {
  try {
    const raw =
      localStorage.getItem(SETTINGS_STORAGE_KEY) ||
      localStorage.getItem('vanguard_six_settings_v1');
    if (!raw) return { ...DEFAULT_SETTINGS, touchButtonSizes: { ...DEFAULT_TOUCH_BUTTON_SIZES } };
    const parsed = JSON.parse(raw) as Partial<ControlSettings> & { touchButtonScale?: number };
    const legacyScale =
      typeof parsed.touchButtonScale === 'number'
        ? clampBtnSize(parsed.touchButtonScale, 1.0)
        : 1.0;

    const sizes: TouchButtonSizes = { ...DEFAULT_TOUCH_BUTTON_SIZES };
    for (const k of TOUCH_KEYS) {
      sizes[k] = clampBtnSize(parsed.touchButtonSizes?.[k], legacyScale);
    }

    const positions: TouchButtonPositions = { ...DEFAULT_TOUCH_BUTTON_POSITIONS };
    for (const k of TOUCH_KEYS) {
      const p = parsed.touchButtonPositions?.[k];
      if (p && typeof p.x === 'number' && typeof p.y === 'number' && Number.isFinite(p.x) && Number.isFinite(p.y)) {
        positions[k] = {
          x: Math.min(94, Math.max(6, p.x)),
          y: Math.min(86, Math.max(10, p.y)),
        };
      }
    }

    return {
      lookSensitivity:
        typeof parsed.lookSensitivity === 'number'
          ? Math.min(3, Math.max(0.2, parsed.lookSensitivity))
          : DEFAULT_SETTINGS.lookSensitivity,
      adsSensitivity:
        typeof parsed.adsSensitivity === 'number'
          ? Math.min(1.5, Math.max(0.15, parsed.adsSensitivity))
          : DEFAULT_SETTINGS.adsSensitivity,
      touchSensitivity:
        typeof parsed.touchSensitivity === 'number'
          ? Math.min(3, Math.max(0.3, parsed.touchSensitivity))
          : DEFAULT_SETTINGS.touchSensitivity,
      aimAssist:
        typeof parsed.aimAssist === 'boolean'
          ? parsed.aimAssist
          : DEFAULT_SETTINGS.aimAssist,
      aimAssistStrength:
        typeof parsed.aimAssistStrength === 'number'
          ? Math.min(1.0, Math.max(0.2, parsed.aimAssistStrength))
          : DEFAULT_SETTINGS.aimAssistStrength,
      touchButtonSizes: sizes,
      touchButtonPositions: positions,
      botHpMatch: Boolean(parsed.botHpMatch),
      gameMode:
        parsed.gameMode === 'wave' ||
        parsed.gameMode === 'team_5v5' ||
        parsed.gameMode === 'free_for_all'
          ? parsed.gameMode
          : 'wave',
      stageId: isStageId(parsed.stageId) ? parsed.stageId : 'standard',
      invertY: Boolean(parsed.invertY),
      touchMode:
        parsed.touchMode === 'on' || parsed.touchMode === 'off' || parsed.touchMode === 'auto'
          ? parsed.touchMode
          : 'auto',
    };
  } catch {
    return {
      ...DEFAULT_SETTINGS,
      touchButtonSizes: { ...DEFAULT_TOUCH_BUTTON_SIZES },
      touchButtonPositions: { ...DEFAULT_TOUCH_BUTTON_POSITIONS },
    };
  }
}

function loadInitialCurrency(): PlayerCurrency {
  try {
    const raw = localStorage.getItem(CURRENCY_STORAGE_KEY);
    if (!raw) return { diamonds: 0, steel: 0, coupons: 0, exp: 0 };
    const parsed = JSON.parse(raw) as Partial<PlayerCurrency>;
    return {
      diamonds:
        typeof parsed.diamonds === 'number' && Number.isFinite(parsed.diamonds)
          ? Math.max(0, Math.floor(parsed.diamonds))
          : 0,
      steel:
        typeof parsed.steel === 'number' && Number.isFinite(parsed.steel)
          ? Math.max(0, Math.floor(parsed.steel))
          : 0,
      coupons:
        typeof parsed.coupons === 'number' && Number.isFinite(parsed.coupons)
          ? Math.max(0, Math.floor(parsed.coupons))
          : 0,
      exp:
        typeof parsed.exp === 'number' && Number.isFinite(parsed.exp)
          ? Math.max(0, Math.floor(parsed.exp))
          : 0,
    };
  } catch {
    return { diamonds: 0, steel: 0, coupons: 0, exp: 0 };
  }
}

function loadInitialPickupWeapons(): string[] {
  try {
    const raw = localStorage.getItem(EXP_PICKUP_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const valid: string[] = [];
    for (const id of parsed) {
      if (
        typeof id === 'string' &&
        WEAPON_BY_ID[id] &&
        !STARTER_WEAPON_SET.has(id) &&
        !seen.has(id)
      ) {
        seen.add(id);
        valid.push(id);
        if (valid.length >= EXP_PICKUP_SLOTS) break;
      }
    }
    return valid;
  } catch {
    return [];
  }
}

function loadInitialWeaponTrader(ownedWeaponIds: string[]): WeaponTraderState {
  const currentPeriod = getTraderPeriodIndex();
  try {
    const raw = localStorage.getItem(WEAPON_TRADER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WeaponTraderState>;
      if (
        parsed.periodIndex === currentPeriod &&
        Array.isArray(parsed.weaponIds) &&
        parsed.weaponIds.length === 3 &&
        parsed.weaponIds.every((id) => typeof id === 'string' && Boolean(WEAPON_BY_ID[id]))
      ) {
        const rerollsUsed =
          typeof parsed.rerollsUsed === 'number' && Number.isFinite(parsed.rerollsUsed)
            ? Math.max(0, Math.min(MAX_TRADER_REROLLS, Math.floor(parsed.rerollsUsed)))
            : 0;
        return {
          periodIndex: currentPeriod,
          weaponIds: parsed.weaponIds,
          rerollsUsed,
        };
      }
    }
  } catch {
    // Ignore storage errors
  }

  const fresh: WeaponTraderState = {
    periodIndex: currentPeriod,
    weaponIds: rollTraderLineup(currentPeriod, 0, ownedWeaponIds),
    rerollsUsed: 0,
  };
  try {
    localStorage.setItem(WEAPON_TRADER_STORAGE_KEY, JSON.stringify(fresh));
  } catch {
    // Ignore storage errors
  }
  return fresh;
}

function loadInitialOwnedArmors(): string[] {
  try {
    const raw = localStorage.getItem(OWNED_ARMORS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && Boolean(ARMOR_BY_ID[id]));
  } catch {
    return [];
  }
}

function loadInitialArmorLoadout(): ArmorLoadoutMap {
  try {
    const raw = localStorage.getItem(ARMOR_LOADOUT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as ArmorLoadoutMap;
    const cleaned: ArmorLoadoutMap = {};
    (['head', 'chest', 'arms', 'legs'] as ArmorSlotId[]).forEach((slot) => {
      const id = parsed[slot];
      if (id && ARMOR_BY_ID[id] && ARMOR_BY_ID[id].slot === slot) {
        cleaned[slot] = id;
      }
    });
    return cleaned;
  } catch {
    return {};
  }
}

function loadInitialOwnedGadgets(): string[] {
  try {
    const raw = localStorage.getItem(OWNED_GADGETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && Boolean(GADGET_BY_ID[id]));
  } catch {
    return [];
  }
}

function loadInitialGadgetLoadout(): GadgetLoadoutMap {
  try {
    const raw = localStorage.getItem(GADGET_LOADOUT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as GadgetLoadoutMap;
    const cleaned: GadgetLoadoutMap = {};
    ([1, 2] as GadgetSlotId[]).forEach((slot) => {
      const id = parsed[slot];
      if (id && GADGET_BY_ID[id]) {
        cleaned[slot] = id;
      }
    });
    if (cleaned[1] && cleaned[2] && cleaned[1] === cleaned[2]) {
      delete cleaned[2];
    }
    return cleaned;
  } catch {
    return {};
  }
}

function loadInitialMpName(): string {
  try {
    const raw = localStorage.getItem(MP_NAME_STORAGE_KEY);
    if (raw && raw.trim().length > 0) {
      return raw.trim().slice(0, 16);
    }
  } catch {
    // Ignore storage errors
  }
  return 'VANGUARD-1';
}

function parseInitialRoomCodeFromUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = new URLSearchParams(window.location.search).get('room') || '';
    const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    return cleaned.length >= 3 ? cleaned : '';
  } catch {
    return '';
  }
}

function computeMatchRewards(stats: MatchResultStats): {
  diamonds: number;
  steel: number;
  exp: number;
} {
  if (stats.gameMode === 'duel') {
    if (stats.outcome === 'victory') return { diamonds: 15, steel: 45, exp: 0 };
    if (stats.outcome === 'draw') return { diamonds: 6, steel: 22, exp: 0 };
    return { diamonds: 3, steel: 12, exp: 0 };
  }
  if (stats.gameMode === 'team_5v5') {
    const exp = stats.outcome === 'victory' ? EXP_REWARD_VICTORY : EXP_REWARD_DEFEAT;
    if (stats.outcome === 'victory') return { diamonds: 12, steel: 40, exp };
    if (stats.outcome === 'draw') return { diamonds: 5, steel: 20, exp };
    return { diamonds: 2, steel: 10, exp };
  }
  if (stats.gameMode === 'free_for_all') {
    const isWin = stats.outcome === 'victory' || stats.playerRank === 1;
    const exp = isWin ? EXP_REWARD_VICTORY : EXP_REWARD_DEFEAT;
    if (isWin) {
      return { diamonds: 18, steel: 55, exp };
    }
    if (stats.playerRank <= 3) return { diamonds: 6, steel: 22, exp };
    return { diamonds: 2, steel: 10, exp };
  }
  // Wave survival modest progression bonus on higher waves
  if (stats.wave >= 3) {
    return {
      diamonds: Math.min(10, stats.wave - 2),
      steel: stats.wave * 4,
      exp: 0,
    };
  }
  return { diamonds: 0, steel: 0, exp: 0 };
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FPSEngine | null>(null);

  const [ownedWeaponIds, setOwnedWeaponIds] = useState<string[]>(loadInitialOwnedWeapons);
  const [freeWeaponUnlocks, setFreeWeaponUnlocks] = useState<number>(loadInitialFreeWeaponUnlocks);
  const [weaponTrader, setWeaponTrader] = useState<WeaponTraderState>(() =>
    loadInitialWeaponTrader(loadInitialOwnedWeapons()),
  );
  const [loadout, setLoadout] = useState<LoadoutMap>(() =>
    loadInitialLoadout(loadInitialOwnedWeapons()),
  );
  const [settings, setSettings] = useState<ControlSettings>(loadInitialSettings);
  const [currency, setCurrency] = useState<PlayerCurrency>(loadInitialCurrency);
  const [pickupWeaponIds, setPickupWeaponIds] = useState<string[]>(loadInitialPickupWeapons);
  const [expChestOpen, setExpChestOpen] = useState(false);
  const [chestApologyWeapons, setChestApologyWeapons] = useState<string[] | null>(null);
  const [ownedArmorIds, setOwnedArmorIds] = useState<string[]>(loadInitialOwnedArmors);
  const [armorLoadout, setArmorLoadout] = useState<ArmorLoadoutMap>(loadInitialArmorLoadout);
  const [ownedGadgetIds, setOwnedGadgetIds] = useState<string[]>(loadInitialOwnedGadgets);
  const [gadgetLoadout, setGadgetLoadout] = useState<GadgetLoadoutMap>(loadInitialGadgetLoadout);
  const ownedWeaponIdsRef = useRef<string[]>(ownedWeaponIds);
  ownedWeaponIdsRef.current = ownedWeaponIds;
  const [detectedTouch, setDetectedTouch] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  });

  const [phase, setPhase] = useState<GamePhase>('title');
  const [armoryOrigin, setArmoryOrigin] = useState<'title' | 'playing' | 'paused' | 'gameover' | 'mp_lobby'>('title');
  const [shopOrigin, setShopOrigin] = useState<'title' | 'playing' | 'paused' | 'gameover' | 'mp_lobby'>('title');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsReturnToPlay, setSettingsReturnToPlay] = useState(false);
  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [damageNumbers, setDamageNumbers] = useState<DamageIndicator[]>([]);
  const [initialRoomCode] = useState<string>(parseInitialRoomCodeFromUrl);
  const [mpModalOpen, setMpModalOpen] = useState<boolean>(() => Boolean(parseInitialRoomCodeFromUrl()));
  const [mpPlayerName, setMpPlayerName] = useState<string>(loadInitialMpName);
  const [mpRoom, setMpRoom] = useState<MpRoomSnapshot | null>(null);
  const [mpLocalPlayerId, setMpLocalPlayerId] = useState<string | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);
  const [mpBusy, setMpBusy] = useState<boolean>(false);
  const [mpConnected, setMpConnected] = useState<boolean>(mpClient.connected);
  const [mpChatMessages, setMpChatMessages] = useState<MpChatMessage[]>([]);
  const [killFeed, setKillFeed] = useState<MpKillFeedEntry[]>([]);
  const [gameOverStats, setGameOverStats] = useState<MatchResultStats>({
    gameMode: 'wave',
    stageId: 'standard',
    wave: 1,
    score: 0,
    kills: 0,
    deaths: 0,
    playerRank: 1,
    team1Score: 0,
    team2Score: 0,
    outcome: 'gameover',
    scoreboard: [],
  });

  const mpLocalPlayerIdRef = useRef<string | null>(mpLocalPlayerId);
  const mpPlayerNameRef = useRef<string>(mpPlayerName);
  const mpRoomCodeRef = useRef<string | null>(null);
  const mpReconnectTokenRef = useRef<string | null>(null);
  const needsRejoinRef = useRef<boolean>(false);
  const silentRejoinRef = useRef<boolean>(false);
  const autoJoinedInitialRef = useRef<boolean>(false);
  useEffect(() => {
    mpLocalPlayerIdRef.current = mpLocalPlayerId;
  }, [mpLocalPlayerId]);
  useEffect(() => {
    mpPlayerNameRef.current = mpPlayerName;
  }, [mpPlayerName]);

  const touchActive =
    settings.touchMode === 'on'
      ? true
      : settings.touchMode === 'off'
      ? false
      : detectedTouch;

  useEffect(() => {
    try {
      if (localStorage.getItem(CHEST_APOLOGY_STORAGE_KEY) === '1') return;
      const rawLoadout = localStorage.getItem(STORAGE_KEY);
      if (!rawLoadout) return;
      const parsedLoadout = JSON.parse(rawLoadout) as Partial<LoadoutMap>;

      const storedOwnedSet = new Set<string>(STARTER_WEAPON_IDS);
      const rawOwned = localStorage.getItem(OWNED_WEAPONS_STORAGE_KEY);
      if (rawOwned) {
        const parsedOwned = JSON.parse(rawOwned);
        if (Array.isArray(parsedOwned)) {
          for (const id of parsedOwned) {
            if (typeof id === 'string') storedOwnedSet.add(id);
          }
        }
      }

      const affectedNames: string[] = [];
      ([1, 2, 3, 4, 5, 6] as WeaponSlotId[]).forEach((slot) => {
        const id = parsedLoadout[slot];
        if (
          id &&
          WEAPON_BY_ID[id] &&
          WEAPON_BY_ID[id].slot === slot &&
          getWeaponAcquisition(id).method === 'chest' &&
          !storedOwnedSet.has(id)
        ) {
          affectedNames.push(WEAPON_BY_ID[id].jpName);
        }
      });

      if (affectedNames.length === 0) return;

      localStorage.setItem(CHEST_APOLOGY_STORAGE_KEY, '1');
      setCurrency((prev) => {
        const updated: PlayerCurrency = {
          diamonds: prev.diamonds + CHEST_APOLOGY_DIAMONDS,
          steel: prev.steel,
          coupons: prev.coupons + CHEST_APOLOGY_COUPONS,
          exp: prev.exp,
        };
        try {
          localStorage.setItem(CURRENCY_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // Ignore storage quota errors
        }
        return updated;
      });
      setChestApologyWeapons(affectedNames);
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        setDetectedTouch(true);
      }
    };
    window.addEventListener('pointerdown', onPointer, { passive: true });
    return () => window.removeEventListener('pointerdown', onPointer);
  }, []);

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const engine = new FPSEngine(
      container,
      loadout,
      settings,
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onDamageNumber: (dmg) => {
          setDamageNumbers((prev) => [...prev.slice(-14), dmg]);
        },
        onPhaseChange: (nextPhase) => setPhase(nextPhase),
        onGameOver: (stats) => {
          const reward = computeMatchRewards(stats);
          if (reward.diamonds > 0 || reward.steel > 0 || reward.exp > 0) {
            setCurrency((prev) => {
              const updated: PlayerCurrency = {
                diamonds: prev.diamonds + reward.diamonds,
                steel: prev.steel + reward.steel,
                coupons: prev.coupons,
                exp: prev.exp + reward.exp,
              };
              try {
                localStorage.setItem(CURRENCY_STORAGE_KEY, JSON.stringify(updated));
              } catch {
                // Ignore storage quota errors
              }
              return updated;
            });
          }
          setGameOverStats({
            ...stats,
            rewardDiamonds: reward.diamonds,
            rewardSteel: reward.steel,
            rewardExp: reward.exp,
          });
        },
      },
      armorLoadout,
      gadgetLoadout,
    );

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (damageNumbers.length === 0) return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      setDamageNumbers((prev) =>
        prev
          .map((d) => ({ ...d, age: d.age + dt }))
          .filter((d) => d.age < 0.75),
      );
    }, 32);
    return () => window.clearInterval(timer);
  }, [damageNumbers.length > 0]);

  useEffect(() => {
    if (killFeed.length === 0) return;
    const timer = window.setInterval(() => {
      const cutoff = Date.now() - 5500;
      setKillFeed((prev) => prev.filter((k) => k.timestamp >= cutoff));
    }, 500);
    return () => window.clearInterval(timer);
  }, [killFeed.length > 0]);

  useEffect(() => {
    mpClient.setKeepAlive(Boolean(mpRoom));
  }, [mpRoom]);

  useEffect(() => {
    const unsubStatus = mpClient.subscribeStatus((conn) => {
      setMpConnected(conn);
      if (!conn) {
        if (mpRoomCodeRef.current && mpLocalPlayerIdRef.current && mpReconnectTokenRef.current) {
          needsRejoinRef.current = true;
        }
        return;
      }
      if (needsRejoinRef.current) {
        needsRejoinRef.current = false;
        const code = mpRoomCodeRef.current;
        const pid = mpLocalPlayerIdRef.current;
        const token = mpReconnectTokenRef.current;
        if (code && pid && token) {
          mpClient.sendImmediate({
            type: 'room:rejoin',
            roomCode: code,
            playerId: pid,
            reconnectToken: token,
          });
        }
      }
    });
    const unsub = mpClient.subscribe((msg) => {
      if (msg.type === 'room:joined') {
        silentRejoinRef.current = false;
        needsRejoinRef.current = false;
        mpLocalPlayerIdRef.current = msg.playerId;
        mpRoomCodeRef.current = msg.room.roomCode;
        const token = msg.reconnectToken ?? mpReconnectTokenRef.current ?? null;
        mpReconnectTokenRef.current = token;
        if (token) {
          saveMpSession({
            roomCode: msg.room.roomCode,
            playerId: msg.playerId,
            reconnectToken: token,
          });
        }
        mpClient.setKeepAlive(true);
        setMpLocalPlayerId(msg.playerId);
        setMpRoom(msg.room);
        setMpError(null);
        setMpBusy(false);
        return;
      }
      if (msg.type === 'room:updated') {
        mpRoomCodeRef.current = msg.room.roomCode;
        setMpRoom(msg.room);
        if (msg.room.phase === 'lobby' && engineRef.current?.isCurrentlyInMultiplayerMatch()) {
          setSettingsOpen(false);
          engineRef.current.stopMultiplayerMatch();
          engineRef.current.unlockPointer();
          engineRef.current.setPhase('title');
          setPhase('title');
          setMpModalOpen(true);
        }
        return;
      }
      if (msg.type === 'room:error') {
        setMpBusy(false);
        const curCode = mpRoomCodeRef.current;
        const isExpiredOrMissingSession =
          msg.message.includes('有効期限が切れました') ||
          (curCode !== null && msg.message.includes(`「${curCode}」が見つかりません`));
        if (isExpiredOrMissingSession) {
          mpRoomCodeRef.current = null;
          mpReconnectTokenRef.current = null;
          mpLocalPlayerIdRef.current = null;
          needsRejoinRef.current = false;
          clearMpSession();
          mpClient.setKeepAlive(false);
          setMpRoom(null);
          setMpLocalPlayerId(null);
        }
        if (silentRejoinRef.current) {
          silentRejoinRef.current = false;
          return;
        }
        setMpError(msg.message);
        return;
      }
      if (msg.type === 'room:chat') {
        setMpChatMessages((prev) => [...prev.slice(-39), msg.message]);
        return;
      }
      if (msg.type === 'match:killfeed') {
        setKillFeed((prev) => [
          ...prev.slice(-5),
          { ...msg.entry, timestamp: Date.now() },
        ]);
        return;
      }
      if (msg.type === 'match:started') {
        silentRejoinRef.current = false;
        setMpModalOpen(false);
        setSettingsOpen(false);
        setMpBusy(false);
        setMpError(null);
        setMpRoom(msg.room);
        const myId = msg.playerId || mpLocalPlayerIdRef.current;
        if (myId) {
          mpLocalPlayerIdRef.current = myId;
          setMpLocalPlayerId(myId);
          if (msg.isResync && engineRef.current?.isInMultiplayerRoom(msg.room.roomCode, myId)) {
            engineRef.current.resyncMultiplayerMatch({
              client: mpClient,
              localPlayerId: myId,
              localPlayerName: mpPlayerNameRef.current || 'PLAYER',
              localTeam: msg.localTeam,
              roomCode: msg.room.roomCode,
              mode: msg.room.settings.mode,
              stageId: msg.room.settings.stageId ?? 'standard',
              durationSec: msg.room.settings.durationSec,
              spawn: msg.spawn,
              actors: msg.actors,
              duelInfo: msg.duelInfo,
            });
          } else {
            setKillFeed([]);
            engineRef.current?.startMultiplayerMatch({
              client: mpClient,
              localPlayerId: myId,
              localPlayerName: mpPlayerNameRef.current || 'PLAYER',
              localTeam: msg.localTeam,
              roomCode: msg.room.roomCode,
              mode: msg.room.settings.mode,
              stageId: msg.room.settings.stageId ?? 'standard',
              durationSec: msg.room.settings.durationSec,
              spawn: msg.spawn,
              actors: msg.actors,
              duelInfo: msg.duelInfo,
            });
          }
        }
      }
    });

    // Attempt silent session restore if tab reloaded mid-room and no ?room= override is present
    if (!parseInitialRoomCodeFromUrl()) {
      const saved = loadMpSession();
      if (saved) {
        mpRoomCodeRef.current = saved.roomCode;
        mpLocalPlayerIdRef.current = saved.playerId;
        mpReconnectTokenRef.current = saved.reconnectToken;
        needsRejoinRef.current = true;
        silentRejoinRef.current = true;
        mpClient.setKeepAlive(true);
        void mpClient.ensureConnected().catch(() => {});
      }
    }

    const tryRejoinOnResume = async () => {
      if (document.visibilityState === 'hidden') return;
      const code = mpRoomCodeRef.current;
      const pid = mpLocalPlayerIdRef.current;
      const token = mpReconnectTokenRef.current;
      if (!code || !pid || !token) return;
      if (mpClient.connected) {
        mpClient.sendImmediate({ type: 'ping' });
        return;
      }
      needsRejoinRef.current = true;
      try {
        await mpClient.ensureConnected();
        if (needsRejoinRef.current) {
          needsRejoinRef.current = false;
          mpClient.sendImmediate({
            type: 'room:rejoin',
            roomCode: code,
            playerId: pid,
            reconnectToken: token,
          });
        }
      } catch {
        // Auto-reconnect watchdog will retry
      }
    };
    window.addEventListener('focus', tryRejoinOnResume);
    document.addEventListener('visibilitychange', tryRejoinOnResume);

    return () => {
      unsubStatus();
      unsub();
      window.removeEventListener('focus', tryRejoinOnResume);
      document.removeEventListener('visibilitychange', tryRejoinOnResume);
    };
  }, []);

  useEffect(() => {
    if (mpModalOpen) {
      void mpClient.ensureConnected().catch(() => {});
    }
  }, [mpModalOpen]);

  const handleStart = useCallback(() => {
    setSettingsOpen(false);
    if (mpRoom || mpRoomCodeRef.current) {
      mpClient.sendImmediate({ type: 'room:leave' });
      mpRoomCodeRef.current = null;
      mpReconnectTokenRef.current = null;
      mpLocalPlayerIdRef.current = null;
      needsRejoinRef.current = false;
      clearMpSession();
      mpClient.setKeepAlive(false);
      setMpRoom(null);
      setMpLocalPlayerId(null);
      setMpChatMessages([]);
      setMpError(null);
    }
    engineRef.current?.stopMultiplayerMatch();
    engineRef.current?.startNewGame();
  }, [mpRoom]);

  useEffect(() => {
    if (phase !== 'title' || settingsOpen || mpModalOpen || expChestOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        handleStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, settingsOpen, mpModalOpen, expChestOpen, handleStart]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.muted = next;
      return next;
    });
  }, []);

  const equipWeaponInternal = useCallback(
    (slot: WeaponSlotId, weaponId: string) => {
      soundEngine.playSwitch();
      setLoadout((prev) => {
        const updated = { ...prev, [slot]: weaponId };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // Ignore storage quota errors
        }
        engineRef.current?.updateLoadout(updated);
        if (slot === 1 && mpRoom) {
          mpClient.sendImmediate({
            type: 'room:update_profile',
            weaponId,
          });
        }
        return updated;
      });
    },
    [mpRoom],
  );

  const handleEquipWeapon = useCallback(
    (slot: WeaponSlotId, weaponId: string) => {
      if (!ownedWeaponIdsRef.current.includes(weaponId)) return;
      equipWeaponInternal(slot, weaponId);
    },
    [equipWeaponInternal],
  );

  const handleFreeUnlockWeapon = useCallback(
    (weapon: WeaponDef) => {
      if (ownedWeaponIdsRef.current.includes(weapon.id)) {
        equipWeaponInternal(weapon.slot, weapon.id);
        return;
      }
      if (freeWeaponUnlocks <= 0) return;
      if (getWeaponAcquisition(weapon.id).method !== 'purchase') return;

      soundEngine.playPickup();
      const nextFree = Math.max(0, freeWeaponUnlocks - 1);
      setFreeWeaponUnlocks(nextFree);
      try {
        localStorage.setItem(FREE_WEAPON_UNLOCKS_STORAGE_KEY, String(nextFree));
      } catch {
        // Ignore storage quota errors
      }

      const nextOwned = [...ownedWeaponIdsRef.current, weapon.id];
      ownedWeaponIdsRef.current = nextOwned;
      setOwnedWeaponIds(nextOwned);
      try {
        localStorage.setItem(OWNED_WEAPONS_STORAGE_KEY, JSON.stringify(nextOwned));
      } catch {
        // Ignore storage quota errors
      }

      equipWeaponInternal(weapon.slot, weapon.id);
    },
    [freeWeaponUnlocks, equipWeaponInternal],
  );

  const handleBuyWeapon = useCallback(
    (weapon: WeaponDef, payWith: 'steel' | 'diamonds') => {
      if (ownedWeaponIdsRef.current.includes(weapon.id)) {
        equipWeaponInternal(weapon.slot, weapon.id);
        return;
      }
      const acq = getWeaponAcquisition(weapon.id);
      if (acq.method !== 'purchase') return;
      const cost = payWith === 'steel' ? acq.steelCost : acq.diamondCost;
      if (payWith === 'steel' && currency.steel < cost) return;
      if (payWith === 'diamonds' && currency.diamonds < cost) return;

      soundEngine.playPickup();
      const nextCurrency: PlayerCurrency = {
        diamonds: payWith === 'diamonds' ? currency.diamonds - cost : currency.diamonds,
        steel: payWith === 'steel' ? currency.steel - cost : currency.steel,
        coupons: currency.coupons,
        exp: currency.exp,
      };
      setCurrency(nextCurrency);
      try {
        localStorage.setItem(CURRENCY_STORAGE_KEY, JSON.stringify(nextCurrency));
      } catch {
        // Ignore storage quota errors
      }

      const nextOwned = [...ownedWeaponIdsRef.current, weapon.id];
      ownedWeaponIdsRef.current = nextOwned;
      setOwnedWeaponIds(nextOwned);
      try {
        localStorage.setItem(OWNED_WEAPONS_STORAGE_KEY, JSON.stringify(nextOwned));
      } catch {
        // Ignore storage quota errors
      }

      equipWeaponInternal(weapon.slot, weapon.id);
    },
    [currency, equipWeaponInternal],
  );

  const handleOpenWeaponChest = useCallback((): WeaponChestReward | null => {
    if (currency.steel < WEAPON_CHEST_STEEL_COST) return null;

    const ownedSet = new Set(ownedWeaponIdsRef.current);
    const pool = CHEST_WEAPONS.filter((w) => !ownedSet.has(w.id));
    const diamondDropTable = [12, 16, 20, 24] as const;
    const couponDropTable = [20, 25, 30, 35] as const;

    const roll = Math.random();
    let reward: WeaponChestReward;
    if (pool.length > 0 && roll < 0.35) {
      const won = pool[Math.floor(Math.random() * pool.length)];
      reward = { kind: 'weapon', weapon: won };
    } else if (pool.length > 0 ? roll < 0.65 : roll < 0.45) {
      const amount = diamondDropTable[Math.floor(Math.random() * diamondDropTable.length)];
      reward = { kind: 'diamonds', amount };
    } else {
      const amount = couponDropTable[Math.floor(Math.random() * couponDropTable.length)];
      reward = { kind: 'coupons', amount };
    }

    soundEngine.playPickup();

    const nextCurrency: PlayerCurrency = {
      diamonds: currency.diamonds + (reward.kind === 'diamonds' ? reward.amount : 0),
      steel: currency.steel - WEAPON_CHEST_STEEL_COST,
      coupons: currency.coupons + (reward.kind === 'coupons' ? reward.amount : 0),
      exp: currency.exp,
    };
    setCurrency(nextCurrency);
    try {
      localStorage.setItem(CURRENCY_STORAGE_KEY, JSON.stringify(nextCurrency));
    } catch {
      // Ignore storage quota errors
    }

    if (reward.kind === 'weapon') {
      const nextOwned = [...ownedWeaponIdsRef.current, reward.weapon.id];
      ownedWeaponIdsRef.current = nextOwned;
      setOwnedWeaponIds(nextOwned);
      try {
        localStorage.setItem(OWNED_WEAPONS_STORAGE_KEY, JSON.stringify(nextOwned));
      } catch {
        // Ignore storage quota errors
      }
    }

    return reward;
  }, [currency]);

  const handleOpenDiamondChest = useCallback((): WeaponChestReward | null => {
    if (currency.diamonds < DIAMOND_CHEST_DIAMOND_COST) return null;

    const ownedSet = new Set(ownedWeaponIdsRef.current);
    const unownedAll = CHEST_WEAPONS.filter((w) => !ownedSet.has(w.id));
    const unownedApex = APEX_CHEST_WEAPONS.filter((w) => !ownedSet.has(w.id));
    const unownedOther = unownedAll.filter((w) => !APEX_CHEST_WEAPON_IDS.has(w.id));
    const steelDropTable = [50, 65, 80, 100] as const;

    let reward: WeaponChestReward;
    if (unownedAll.length > 0 && Math.random() < 0.65) {
      const pool =
        unownedApex.length > 0 && (unownedOther.length === 0 || Math.random() < 0.8)
          ? unownedApex
          : unownedOther.length > 0
          ? unownedOther
          : unownedAll;
      const won = pool[Math.floor(Math.random() * pool.length)];
      reward = { kind: 'weapon', weapon: won };
    } else {
      const amount = steelDropTable[Math.floor(Math.random() * steelDropTable.length)];
      reward = { kind: 'steel', amount };
    }

    soundEngine.playPickup();

    const nextCurrency: PlayerCurrency = {
      diamonds: currency.diamonds - DIAMOND_CHEST_DIAMOND_COST,
      steel: currency.steel + (reward.kind === 'steel' ? reward.amount : 0),
      coupons: currency.coupons,
      exp: currency.exp,
    };
    setCurrency(nextCurrency);
    try {
      localStorage.setItem(CURRENCY_STORAGE_KEY, JSON.stringify(nextCurrency));
    } catch {
      // Ignore storage quota errors
    }

    if (reward.kind === 'weapon') {
      const nextOwned = [...ownedWeaponIdsRef.current, reward.weapon.id];
      ownedWeaponIdsRef.current = nextOwned;
      setOwnedWeaponIds(nextOwned);
      try {
        localStorage.setItem(OWNED_WEAPONS_STORAGE_KEY, JSON.stringify(nextOwned));
      } catch {
        // Ignore storage quota errors
      }
    }

    return reward;
  }, [currency]);

  const handleUpdatePickupWeapons = useCallback((nextIds: string[]) => {
    const ownedSet = new Set(ownedWeaponIdsRef.current);
    const seen = new Set<string>();
    const cleaned: string[] = [];
    for (const id of nextIds) {
      if (
        WEAPON_BY_ID[id] &&
        !STARTER_WEAPON_SET.has(id) &&
        !ownedSet.has(id) &&
        !seen.has(id)
      ) {
        seen.add(id);
        cleaned.push(id);
        if (cleaned.length >= EXP_PICKUP_SLOTS) break;
      }
    }
    setPickupWeaponIds(cleaned);
    try {
      localStorage.setItem(EXP_PICKUP_STORAGE_KEY, JSON.stringify(cleaned));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const handleOpenExpPickupChest = useCallback((): WeaponChestReward | null => {
    if (currency.exp < EXP_CHEST_COST) return null;

    const ownedSet = new Set(ownedWeaponIdsRef.current);
    const unownedAll = PICKUP_ELIGIBLE_WEAPONS.filter((w) => !ownedSet.has(w.id));
    const unownedPickups = pickupWeaponIds
      .map((id) => WEAPON_BY_ID[id])
      .filter(
        (w): w is WeaponDef =>
          Boolean(w) && !STARTER_WEAPON_SET.has(w.id) && !ownedSet.has(w.id),
      );
    const requiredPickups = Math.min(EXP_PICKUP_SLOTS, unownedAll.length);
    if (unownedAll.length > 0 && unownedPickups.length < requiredPickups) {
      return null;
    }

    const pickupIdSet = new Set(unownedPickups.map((w) => w.id));
    const unownedOthers = unownedAll.filter((w) => !pickupIdSet.has(w.id));
    const diamondDropTable = [25, 30, 35, 40] as const;
    const couponDropTable = [35, 40, 45, 55] as const;

    const roll = Math.random();
    let reward: WeaponChestReward;
    if (unownedAll.length > 0) {
      if (roll < 0.60 && unownedPickups.length > 0) {
        const won = unownedPickups[Math.floor(Math.random() * unownedPickups.length)];
        reward = { kind: 'weapon', weapon: won, isPickup: true };
      } else if (roll < 0.75) {
        const pool = unownedOthers.length > 0 ? unownedOthers : unownedPickups;
        const won = pool[Math.floor(Math.random() * pool.length)];
        reward = { kind: 'weapon', weapon: won, isPickup: pickupIdSet.has(won.id) };
      } else if (roll < 0.875) {
        const amount = diamondDropTable[Math.floor(Math.random() * diamondDropTable.length)];
        reward = { kind: 'diamonds', amount };
      } else {
        const amount = couponDropTable[Math.floor(Math.random() * couponDropTable.length)];
        reward = { kind: 'coupons', amount };
      }
    } else {
      if (roll < 0.5) {
        const amount = diamondDropTable[Math.floor(Math.random() * diamondDropTable.length)];
        reward = { kind: 'diamonds', amount };
      } else {
        const amount = couponDropTable[Math.floor(Math.random() * couponDropTable.length)];
        reward = { kind: 'coupons', amount };
      }
    }

    soundEngine.playPickup();

    const nextCurrency: PlayerCurrency = {
      diamonds: currency.diamonds + (reward.kind === 'diamonds' ? reward.amount : 0),
      steel: currency.steel,
      coupons: currency.coupons + (reward.kind === 'coupons' ? reward.amount : 0),
      exp: Math.max(0, currency.exp - EXP_CHEST_COST),
    };
    setCurrency(nextCurrency);
    try {
      localStorage.setItem(CURRENCY_STORAGE_KEY, JSON.stringify(nextCurrency));
    } catch {
      // Ignore storage quota errors
    }

    if (reward.kind === 'weapon') {
      const nextOwned = [...ownedWeaponIdsRef.current, reward.weapon.id];
      ownedWeaponIdsRef.current = nextOwned;
      setOwnedWeaponIds(nextOwned);
      try {
        localStorage.setItem(OWNED_WEAPONS_STORAGE_KEY, JSON.stringify(nextOwned));
      } catch {
        // Ignore storage quota errors
      }
    }

    return reward;
  }, [currency, pickupWeaponIds]);

  const handleExchangeCouponWeapon = useCallback(
    (weapon: WeaponDef) => {
      if (ownedWeaponIdsRef.current.includes(weapon.id)) {
        equipWeaponInternal(weapon.slot, weapon.id);
        return;
      }
      if (!isCouponExchangeEligible(weapon.id)) return;
      if (currency.coupons < WEAPON_COUPON_EXCHANGE_COST) return;

      soundEngine.playPickup();
      const nextCurrency: PlayerCurrency = {
        diamonds: currency.diamonds,
        steel: currency.steel,
        coupons: currency.coupons - WEAPON_COUPON_EXCHANGE_COST,
        exp: currency.exp,
      };
      setCurrency(nextCurrency);
      try {
        localStorage.setItem(CURRENCY_STORAGE_KEY, JSON.stringify(nextCurrency));
      } catch {
        // Ignore storage quota errors
      }

      const nextOwned = [...ownedWeaponIdsRef.current, weapon.id];
      ownedWeaponIdsRef.current = nextOwned;
      setOwnedWeaponIds(nextOwned);
      try {
        localStorage.setItem(OWNED_WEAPONS_STORAGE_KEY, JSON.stringify(nextOwned));
      } catch {
        // Ignore storage quota errors
      }

      equipWeaponInternal(weapon.slot, weapon.id);
    },
    [currency, equipWeaponInternal],
  );

  const syncWeaponTraderPeriod = useCallback(() => {
    const currentPeriod = getTraderPeriodIndex();
    setWeaponTrader((prev) => {
      if (prev.periodIndex === currentPeriod) return prev;
      const rotated: WeaponTraderState = {
        periodIndex: currentPeriod,
        weaponIds: rollTraderLineup(currentPeriod, 0, ownedWeaponIdsRef.current),
        rerollsUsed: 0,
      };
      try {
        localStorage.setItem(WEAPON_TRADER_STORAGE_KEY, JSON.stringify(rotated));
      } catch {
        // Ignore storage errors
      }
      return rotated;
    });
  }, []);

  useEffect(() => {
    if (phase !== 'armory') return;
    syncWeaponTraderPeriod();
    const timer = window.setInterval(syncWeaponTraderPeriod, 15000);
    return () => window.clearInterval(timer);
  }, [phase, syncWeaponTraderPeriod]);

  const handleBuyTraderWeapon = useCallback(
    (weapon: WeaponDef) => {
      const currentPeriod = getTraderPeriodIndex();
      if (weaponTrader.periodIndex !== currentPeriod) {
        syncWeaponTraderPeriod();
        return;
      }
      if (!weaponTrader.weaponIds.includes(weapon.id)) return;
      if (ownedWeaponIdsRef.current.includes(weapon.id)) {
        equipWeaponInternal(weapon.slot, weapon.id);
        return;
      }
      const price = getTraderDiamondPrice(weapon);
      if (currency.diamonds < price) return;

      soundEngine.playPickup();
      const nextCurrency: PlayerCurrency = {
        diamonds: currency.diamonds - price,
        steel: currency.steel,
        coupons: currency.coupons,
        exp: currency.exp,
      };
      setCurrency(nextCurrency);
      try {
        localStorage.setItem(CURRENCY_STORAGE_KEY, JSON.stringify(nextCurrency));
      } catch {
        // Ignore storage quota errors
      }

      const nextOwned = [...ownedWeaponIdsRef.current, weapon.id];
      ownedWeaponIdsRef.current = nextOwned;
      setOwnedWeaponIds(nextOwned);
      try {
        localStorage.setItem(OWNED_WEAPONS_STORAGE_KEY, JSON.stringify(nextOwned));
      } catch {
        // Ignore storage quota errors
      }

      equipWeaponInternal(weapon.slot, weapon.id);
    },
    [currency, weaponTrader, equipWeaponInternal, syncWeaponTraderPeriod],
  );

  const handleRerollTrader = useCallback(() => {
    const currentPeriod = getTraderPeriodIndex();
    if (weaponTrader.periodIndex !== currentPeriod) {
      syncWeaponTraderPeriod();
      return;
    }
    if (weaponTrader.rerollsUsed >= MAX_TRADER_REROLLS) return;
    if (currency.diamonds < TRADER_REROLL_DIAMOND_COST) return;

    soundEngine.playSwitch();
    const nextCurrency: PlayerCurrency = {
      diamonds: currency.diamonds - TRADER_REROLL_DIAMOND_COST,
      steel: currency.steel,
      coupons: currency.coupons,
      exp: currency.exp,
    };
    setCurrency(nextCurrency);
    try {
      localStorage.setItem(CURRENCY_STORAGE_KEY, JSON.stringify(nextCurrency));
    } catch {
      // Ignore storage quota errors
    }

    const nextRerolls = weaponTrader.rerollsUsed + 1;
    const nextTrader: WeaponTraderState = {
      periodIndex: currentPeriod,
      weaponIds: rollTraderLineup(
        currentPeriod,
        nextRerolls,
        ownedWeaponIdsRef.current,
        weaponTrader.weaponIds,
      ),
      rerollsUsed: nextRerolls,
    };
    setWeaponTrader(nextTrader);
    try {
      localStorage.setItem(WEAPON_TRADER_STORAGE_KEY, JSON.stringify(nextTrader));
    } catch {
      // Ignore storage errors
    }
  }, [currency, weaponTrader, syncWeaponTraderPeriod]);

  const handleUpdateSettings = useCallback((next: ControlSettings) => {
    setSettings(next);
    engineRef.current?.updateSettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const handleSelectGameMode = useCallback(
    (mode: GameMode) => {
      handleUpdateSettings({ ...settings, gameMode: mode });
    },
    [settings, handleUpdateSettings],
  );

  const handleSelectStage = useCallback(
    (stageId: ArenaStageId) => {
      handleUpdateSettings({ ...settings, stageId });
    },
    [settings, handleUpdateSettings],
  );

  const handleResetSettings = useCallback(() => {
    handleUpdateSettings({
      ...DEFAULT_SETTINGS,
      touchButtonSizes: { ...DEFAULT_TOUCH_BUTTON_SIZES },
      touchButtonPositions: { ...DEFAULT_TOUCH_BUTTON_POSITIONS },
    });
  }, [handleUpdateSettings]);

  const handleOpenSettings = useCallback((fromPlaying: boolean) => {
    setSettingsReturnToPlay(fromPlaying);
    if (fromPlaying) {
      engineRef.current?.pauseGame();
    }
    setSettingsOpen(true);
  }, []);

  const handleCloseSettings = useCallback(() => {
    setSettingsOpen(false);
    if (settingsReturnToPlay) {
      setSettingsReturnToPlay(false);
      engineRef.current?.resumeGame();
    }
  }, [settingsReturnToPlay]);

  const handleOpenArmory = useCallback(
    (from: 'title' | 'playing' | 'paused' | 'gameover' | 'mp_lobby') => {
      setArmoryOrigin(from);
      if (from === 'mp_lobby') {
        setMpModalOpen(false);
      }
      if (from === 'playing') {
        engineRef.current?.openArmory();
      } else {
        engineRef.current?.setPhase('armory');
        setPhase('armory');
      }
    },
    [],
  );

  const handleCloseArmory = useCallback(() => {
    if (armoryOrigin === 'playing') {
      engineRef.current?.closeArmoryAndResume();
    } else if (armoryOrigin === 'mp_lobby') {
      engineRef.current?.setPhase('title');
      setPhase('title');
      setMpModalOpen(true);
    } else {
      engineRef.current?.setPhase(armoryOrigin);
      setPhase(armoryOrigin);
    }
  }, [armoryOrigin]);

  const handleOpenShop = useCallback(
    (from: 'title' | 'playing' | 'paused' | 'gameover' | 'mp_lobby') => {
      setShopOrigin(from);
      if (from === 'mp_lobby') {
        setMpModalOpen(false);
      }
      if (from === 'playing') {
        engineRef.current?.unlockPointer();
      }
      engineRef.current?.setPhase('shop');
      setPhase('shop');
    },
    [],
  );

  const handleCloseShop = useCallback(() => {
    if (shopOrigin === 'playing') {
      engineRef.current?.resumeGame();
    } else if (shopOrigin === 'mp_lobby') {
      engineRef.current?.setPhase('title');
      setPhase('title');
      setMpModalOpen(true);
    } else {
      engineRef.current?.setPhase(shopOrigin);
      setPhase(shopOrigin);
    }
  }, [shopOrigin]);

  const handleEquipArmor = useCallback(
    (slot: ArmorSlotId, armorId: string) => {
      soundEngine.playSwitch();
      setArmorLoadout((prev) => {
        const updated: ArmorLoadoutMap = { ...prev, [slot]: armorId };
        try {
          localStorage.setItem(ARMOR_LOADOUT_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // Ignore storage quota errors
        }
        engineRef.current?.updateArmorLoadout(updated);
        if (mpRoom) {
          mpClient.sendImmediate({
            type: 'room:update_profile',
            armorLoadout: updated,
          });
        }
        return updated;
      });
    },
    [mpRoom],
  );

  const handleUnequipArmor = useCallback(
    (slot: ArmorSlotId) => {
      soundEngine.playSwitch();
      setArmorLoadout((prev) => {
        const updated: ArmorLoadoutMap = { ...prev };
        delete updated[slot];
        try {
          localStorage.setItem(ARMOR_LOADOUT_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // Ignore storage quota errors
        }
        engineRef.current?.updateArmorLoadout(updated);
        if (mpRoom) {
          mpClient.sendImmediate({
            type: 'room:update_profile',
            armorLoadout: updated,
          });
        }
        return updated;
      });
    },
    [mpRoom],
  );

  const handleBuyAndEquipArmor = useCallback(
    (armor: ArmorDef) => {
      if (ownedArmorIds.includes(armor.id)) {
        handleEquipArmor(armor.slot, armor.id);
        return;
      }
      if (currency.diamonds < armor.diamondCost || currency.steel < armor.steelCost) {
        return;
      }

      soundEngine.playPickup();
      const nextCurrency: PlayerCurrency = {
        diamonds: currency.diamonds - armor.diamondCost,
        steel: currency.steel - armor.steelCost,
        coupons: currency.coupons,
        exp: currency.exp,
      };
      setCurrency(nextCurrency);
      try {
        localStorage.setItem(CURRENCY_STORAGE_KEY, JSON.stringify(nextCurrency));
      } catch {
        // Ignore storage quota errors
      }

      const nextOwned = [...ownedArmorIds, armor.id];
      setOwnedArmorIds(nextOwned);
      try {
        localStorage.setItem(OWNED_ARMORS_STORAGE_KEY, JSON.stringify(nextOwned));
      } catch {
        // Ignore storage quota errors
      }

      setArmorLoadout((prev) => {
        const updated: ArmorLoadoutMap = { ...prev, [armor.slot]: armor.id };
        try {
          localStorage.setItem(ARMOR_LOADOUT_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // Ignore storage quota errors
        }
        engineRef.current?.updateArmorLoadout(updated);
        if (mpRoom) {
          mpClient.sendImmediate({
            type: 'room:update_profile',
            armorLoadout: updated,
          });
        }
        return updated;
      });
    },
    [currency, ownedArmorIds, handleEquipArmor, mpRoom],
  );

  const handleEquipGadget = useCallback((slot: GadgetSlotId, gadgetId: string) => {
    soundEngine.playSwitch();
    setGadgetLoadout((prev) => {
      const otherSlot: GadgetSlotId = slot === 1 ? 2 : 1;
      const updated: GadgetLoadoutMap = { ...prev, [slot]: gadgetId };
      if (updated[otherSlot] === gadgetId) {
        delete updated[otherSlot];
      }
      try {
        localStorage.setItem(GADGET_LOADOUT_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage quota errors
      }
      engineRef.current?.updateGadgetLoadout(updated);
      return updated;
    });
  }, []);

  const handleUnequipGadget = useCallback((slot: GadgetSlotId) => {
    soundEngine.playSwitch();
    setGadgetLoadout((prev) => {
      const updated: GadgetLoadoutMap = { ...prev };
      delete updated[slot];
      try {
        localStorage.setItem(GADGET_LOADOUT_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage quota errors
      }
      engineRef.current?.updateGadgetLoadout(updated);
      return updated;
    });
  }, []);

  const handleBuyAndEquipGadget = useCallback(
    (gadget: GadgetDef, slot: GadgetSlotId) => {
      if (ownedGadgetIds.includes(gadget.id)) {
        handleEquipGadget(slot, gadget.id);
        return;
      }
      if (currency.diamonds < gadget.diamondCost || currency.steel < gadget.steelCost) {
        return;
      }

      soundEngine.playPickup();
      const nextCurrency: PlayerCurrency = {
        diamonds: currency.diamonds - gadget.diamondCost,
        steel: currency.steel - gadget.steelCost,
        coupons: currency.coupons,
        exp: currency.exp,
      };
      setCurrency(nextCurrency);
      try {
        localStorage.setItem(CURRENCY_STORAGE_KEY, JSON.stringify(nextCurrency));
      } catch {
        // Ignore storage quota errors
      }

      const nextOwned = [...ownedGadgetIds, gadget.id];
      setOwnedGadgetIds(nextOwned);
      try {
        localStorage.setItem(OWNED_GADGETS_STORAGE_KEY, JSON.stringify(nextOwned));
      } catch {
        // Ignore storage quota errors
      }

      setGadgetLoadout((prev) => {
        const otherSlot: GadgetSlotId = slot === 1 ? 2 : 1;
        const updated: GadgetLoadoutMap = { ...prev, [slot]: gadget.id };
        if (updated[otherSlot] === gadget.id) {
          delete updated[otherSlot];
        }
        try {
          localStorage.setItem(GADGET_LOADOUT_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // Ignore storage quota errors
        }
        engineRef.current?.updateGadgetLoadout(updated);
        return updated;
      });
    },
    [currency, ownedGadgetIds, handleEquipGadget],
  );

  const handleReturnRoomLobby = useCallback(() => {
    setSettingsOpen(false);
    engineRef.current?.stopMultiplayerMatch();
    engineRef.current?.unlockPointer();
    engineRef.current?.setPhase('title');
    setPhase('title');
    mpClient.sendImmediate({ type: 'room:return_lobby' });
    setMpModalOpen(true);
  }, []);

  const handleReturnTitle = useCallback(() => {
    setSettingsOpen(false);
    engineRef.current?.stopMultiplayerMatch();
    engineRef.current?.unlockPointer();
    engineRef.current?.setPhase('title');
    setPhase('title');
    if (mpRoom || mpRoomCodeRef.current) {
      mpClient.sendImmediate({ type: 'room:leave' });
      mpRoomCodeRef.current = null;
      mpReconnectTokenRef.current = null;
      mpLocalPlayerIdRef.current = null;
      needsRejoinRef.current = false;
      clearMpSession();
      mpClient.setKeepAlive(false);
      setMpRoom(null);
      setMpLocalPlayerId(null);
      setMpChatMessages([]);
      setMpError(null);
    }
    setKillFeed([]);
  }, [mpRoom]);

  const handleChangeMpName = useCallback(
    (name: string) => {
      const cleaned = name.slice(0, 16);
      setMpPlayerName(cleaned);
      try {
        localStorage.setItem(MP_NAME_STORAGE_KEY, cleaned);
      } catch {
        // Ignore storage errors
      }
      if (mpRoom && cleaned.trim().length > 0) {
        mpClient.sendImmediate({
          type: 'room:update_profile',
          playerName: cleaned.trim(),
        });
      }
    },
    [mpRoom],
  );

  const handleCreateRoom = useCallback(
    async (roomSettings: MpRoomSettings) => {
      setMpError(null);
      setMpBusy(true);
      try {
        await mpClient.ensureConnected();
        setMpChatMessages([]);
        mpClient.sendImmediate({
          type: 'room:create',
          playerName: mpPlayerName.trim() || 'VANGUARD-1',
          weaponId: loadout[1],
          armorLoadout,
          settings: roomSettings,
        });
      } catch {
        setMpBusy(false);
        setMpError('サーバーへ接続できませんでした。通信環境をご確認ください。');
      }
    },
    [mpPlayerName, loadout, armorLoadout],
  );

  const handleJoinRoom = useCallback(
    async (roomCode: string) => {
      const cleaned = roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (cleaned.length < 3) {
        setMpError('ルームコードを正しく入力してください。');
        return;
      }
      setMpError(null);
      setMpBusy(true);
      try {
        await mpClient.ensureConnected();
        setMpChatMessages([]);
        mpClient.sendImmediate({
          type: 'room:join',
          roomCode: cleaned,
          playerName: mpPlayerName.trim() || 'VANGUARD-1',
          weaponId: loadout[1],
          armorLoadout,
        });
      } catch {
        setMpBusy(false);
        setMpError('サーバーへ接続できませんでした。通信環境をご確認ください。');
      }
    },
    [mpPlayerName, loadout, armorLoadout],
  );

  useEffect(() => {
    if (initialRoomCode && !autoJoinedInitialRef.current && !mpRoom) {
      autoJoinedInitialRef.current = true;
      void handleJoinRoom(initialRoomCode);
    }
  }, [initialRoomCode, mpRoom, handleJoinRoom]);

  const handleLeaveRoom = useCallback(() => {
    mpClient.sendImmediate({ type: 'room:leave' });
    mpRoomCodeRef.current = null;
    mpReconnectTokenRef.current = null;
    mpLocalPlayerIdRef.current = null;
    needsRejoinRef.current = false;
    clearMpSession();
    mpClient.setKeepAlive(false);
    setMpRoom(null);
    setMpLocalPlayerId(null);
    setMpChatMessages([]);
    setMpError(null);
    setMpBusy(false);
  }, []);

  const handleRejoinActiveMatch = useCallback(async () => {
    const code = mpRoomCodeRef.current;
    const pid = mpLocalPlayerIdRef.current;
    const token = mpReconnectTokenRef.current;
    if (!code || !pid || !token) return;
    setMpError(null);
    setMpBusy(true);
    try {
      await mpClient.ensureConnected();
      mpClient.sendImmediate({
        type: 'room:rejoin',
        roomCode: code,
        playerId: pid,
        reconnectToken: token,
      });
    } catch {
      setMpBusy(false);
      setMpError('サーバーへ接続できませんでした。通信環境をご確認ください。');
    }
  }, []);

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-[#090d14]">
      {/* Dedicated isolated WebGL Canvas Mount */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full touch-none" />

      {phase === 'title' && (
        <TitleScreen
          gameMode={settings.gameMode}
          stageId={settings.stageId}
          currency={currency}
          pickupWeaponIds={pickupWeaponIds}
          apologyWeapons={chestApologyWeapons}
          onDismissApology={() => setChestApologyWeapons(null)}
          onSelectGameMode={handleSelectGameMode}
          onSelectStage={handleSelectStage}
          onStart={handleStart}
          onOpenMultiplayer={() => {
            setMpError(null);
            setMpModalOpen(true);
          }}
          onOpenExpChest={() => setExpChestOpen(true)}
          onOpenArmory={() => handleOpenArmory('title')}
          onOpenShop={() => handleOpenShop('title')}
          onOpenSettings={() => handleOpenSettings(false)}
          muted={muted}
          onToggleMute={handleToggleMute}
        />
      )}

      {phase === 'playing' && hud && (
        <>
          <HUD
            hud={hud}
            loadout={loadout}
            damageNumbers={damageNumbers}
            killFeed={killFeed}
            muted={muted}
            touchActive={touchActive}
            onToggleMute={handleToggleMute}
            onOpenArmory={() => handleOpenArmory('playing')}
            onOpenSettings={() => handleOpenSettings(true)}
            onPause={() => engineRef.current?.pauseGame()}
            onSelectSlot={(slot) => engineRef.current?.equipSlot(slot)}
            onTriggerGadget={(slot) => engineRef.current?.triggerGadget(slot)}
            onDetonateBombs={() => engineRef.current?.triggerDetonateFatalBombs()}
          />
          {touchActive && !settingsOpen && hud.respawnTimer <= 0 && (
            <TouchControls
              isScoped={hud.isScoped}
              dashReady={hud.dashReady}
              guardReady={hud.guardReady}
              guardActive={hud.guardActive}
              guardRemaining={hud.guardRemaining}
              gadgetStates={hud.gadgetStates}
              fatalBombCount={hud.fatalBombCount ?? 0}
              buttonSizes={settings.touchButtonSizes}
              buttonPositions={settings.touchButtonPositions}
              onMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
              onLook={(dx, dy) => engineRef.current?.addTouchLook(dx, dy)}
              onFireChange={(active) => engineRef.current?.setTouchFire(active)}
              onToggleAds={() => engineRef.current?.toggleAds()}
              onJump={() => engineRef.current?.triggerJump()}
              onDash={() => engineRef.current?.triggerDash()}
              onGuard={() => engineRef.current?.triggerGuard()}
              onReload={() => engineRef.current?.triggerReloadAction()}
              onGadget={(slot) => engineRef.current?.triggerGadget(slot)}
              onDetonateBombs={() => engineRef.current?.triggerDetonateFatalBombs()}
            />
          )}
        </>
      )}

      {phase === 'armory' && (
        <ArmoryModal
          loadout={loadout}
          currency={currency}
          ownedWeaponIds={ownedWeaponIds}
          freeWeaponUnlocks={freeWeaponUnlocks}
          traderState={weaponTrader}
          onEquipWeapon={handleEquipWeapon}
          onFreeUnlockWeapon={handleFreeUnlockWeapon}
          onBuyWeapon={handleBuyWeapon}
          onOpenWeaponChest={handleOpenWeaponChest}
          onOpenDiamondChest={handleOpenDiamondChest}
          onExchangeCouponWeapon={handleExchangeCouponWeapon}
          onBuyTraderWeapon={handleBuyTraderWeapon}
          onRerollTrader={handleRerollTrader}
          onClose={handleCloseArmory}
          primaryButtonLabel={
            armoryOrigin === 'playing' ? '戦闘に戻る' : '編成を確定する'
          }
        />
      )}

      {phase === 'shop' && (
        <ShopArmorModal
          currency={currency}
          ownedArmorIds={ownedArmorIds}
          armorLoadout={armorLoadout}
          onBuyAndEquipArmor={handleBuyAndEquipArmor}
          onEquipArmor={handleEquipArmor}
          onUnequipArmor={handleUnequipArmor}
          ownedGadgetIds={ownedGadgetIds}
          gadgetLoadout={gadgetLoadout}
          onBuyAndEquipGadget={handleBuyAndEquipGadget}
          onEquipGadget={handleEquipGadget}
          onUnequipGadget={handleUnequipGadget}
          onClose={handleCloseShop}
          primaryButtonLabel={
            shopOrigin === 'playing' ? '戦闘に戻る' : '装備を確定する'
          }
        />
      )}

      {phase === 'paused' && !settingsOpen && (
        <PauseModal
          isMultiplayer={Boolean(hud?.isMultiplayer)}
          onResume={() => engineRef.current?.resumeGame()}
          onOpenArmory={() => handleOpenArmory('paused')}
          onOpenShop={() => handleOpenShop('paused')}
          onOpenSettings={() => handleOpenSettings(false)}
          onRestart={handleStart}
          onReturnRoomLobby={handleReturnRoomLobby}
          onReturnTitle={handleReturnTitle}
        />
      )}

      {phase === 'gameover' && (
        <GameOverModal
          stats={gameOverStats}
          currentExp={currency.exp}
          onRetry={handleStart}
          onReturnRoomLobby={handleReturnRoomLobby}
          onOpenArmory={() => handleOpenArmory('gameover')}
          onOpenShop={() => handleOpenShop('gameover')}
          onReturnTitle={handleReturnTitle}
        />
      )}

      {expChestOpen && phase === 'title' && (
        <ExpPickupChestModal
          currency={currency}
          ownedWeaponIds={ownedWeaponIds}
          loadout={loadout}
          pickupWeaponIds={pickupWeaponIds}
          onChangePickupWeapons={handleUpdatePickupWeapons}
          onOpenExpChest={handleOpenExpPickupChest}
          onEquipWeapon={handleEquipWeapon}
          onClose={() => setExpChestOpen(false)}
        />
      )}

      {mpModalOpen && phase === 'title' && (
        <MultiplayerModal
          playerName={mpPlayerName}
          onChangePlayerName={handleChangeMpName}
          room={mpRoom}
          localPlayerId={mpLocalPlayerId}
          initialRoomCode={initialRoomCode}
          errorText={mpError}
          busy={mpBusy}
          connected={mpConnected}
          chatMessages={mpChatMessages}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onLeaveRoom={handleLeaveRoom}
          onUpdateSettings={(partial) =>
            mpClient.sendImmediate({ type: 'room:update_settings', settings: partial })
          }
          onSwitchTeam={(team) =>
            mpClient.sendImmediate({ type: 'room:switch_team', team })
          }
          onToggleReady={(ready) =>
            mpClient.sendImmediate({ type: 'room:toggle_ready', ready })
          }
          onStartMatch={() =>
            mpClient.sendImmediate({ type: 'room:start_match' })
          }
          onRejoinActiveMatch={handleRejoinActiveMatch}
          onSendChat={(text) =>
            mpClient.sendImmediate({ type: 'room:chat', text })
          }
          onOpenArmory={() => handleOpenArmory('mp_lobby')}
          onOpenShop={() => handleOpenShop('mp_lobby')}
          onClose={() => {
            setMpError(null);
            setMpModalOpen(false);
          }}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onChange={handleUpdateSettings}
          onReset={handleResetSettings}
          onClose={handleCloseSettings}
          closeLabel={settingsReturnToPlay ? '戦闘に戻る' : '設定を閉じる'}
        />
      )}
    </div>
  );
}
