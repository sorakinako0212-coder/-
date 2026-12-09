import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Anvil,
  Check,
  Clock,
  Gem,
  Layers,
  Lock,
  Package,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Store,
  Ticket,
  X,
} from 'lucide-react';
import {
  LoadoutMap,
  PlayerCurrency,
  WeaponChestReward,
  WeaponDef,
  WeaponSlotId,
  WeaponTraderState,
} from '../types/game';
import {
  APEX_CHEST_WEAPONS,
  APEX_CHEST_WEAPON_IDS,
  CHEST_WEAPONS,
  COUPON_EXCHANGE_WEAPONS,
  computeWeaponSetBonuses,
  CROW_MOMENTUM_SET_IDS,
  CYAN_SPIRITS_SET_IDS,
  DIAMOND_CHEST_DIAMOND_COST,
  FATAL_ERROR_SET_IDS,
  getTraderDiamondPrice,
  getWeaponAcquisition,
  getWeaponsBySlot,
  MAX_TRADER_REROLLS,
  PROTOTYPE_SERIES_SET_IDS,
  RANK_STYLES,
  SAKURA_RESIST_SET_IDS,
  SLOT_METADATA,
  TRADER_REROLL_DIAMOND_COST,
  TRADER_ROTATION_MS,
  WEAPON_BY_ID,
  WEAPON_CHEST_STEEL_COST,
  WEAPON_COUPON_EXCHANGE_COST,
} from '../data/weapons';

interface ArmoryModalProps {
  loadout: LoadoutMap;
  currency: PlayerCurrency;
  ownedWeaponIds: string[];
  freeWeaponUnlocks: number;
  traderState: WeaponTraderState;
  onEquipWeapon: (slot: WeaponSlotId, weaponId: string) => void;
  onFreeUnlockWeapon: (weapon: WeaponDef) => void;
  onBuyWeapon: (weapon: WeaponDef, payWith: 'steel' | 'diamonds') => void;
  onOpenWeaponChest: () => WeaponChestReward | null;
  onOpenDiamondChest: () => WeaponChestReward | null;
  onExchangeCouponWeapon: (weapon: WeaponDef) => void;
  onBuyTraderWeapon: (weapon: WeaponDef) => void;
  onRerollTrader: () => void;
  onClose: () => void;
  primaryButtonLabel: string;
}

type ArmoryViewMode = 'weapons' | 'chest' | 'trader' | 'sets';

function formatTraderCountdown(msRemaining: number): string {
  const clamped = Math.max(0, Math.floor(msRemaining / 1000));
  const days = Math.floor(clamped / 86400);
  const hours = Math.floor((clamped % 86400) / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const hh = String(hours).padStart(2, '0');
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return days > 0 ? `${days}日 ${hh}:${mm}:${ss}` : `${hh}:${mm}:${ss}`;
}

interface WeaponSetCatalogItem {
  key: 'sakuraResist' | 'crowMomentum' | 'prototypeResonance' | 'cyanSpirits' | 'fatalError';
  title: string;
  effectText: string;
  weaponIds: readonly string[];
  accentHex: string;
}

const WEAPON_SET_CATALOG: WeaponSetCatalogItem[] = [
  {
    key: 'sakuraResist',
    title: '黒桜・赫桜セット',
    effectText:
      '帯電が状態異常無効化を貫通（最低2秒保証）し、リロード開始から5秒間、敵のエイムアシスト（設定アシスト含む）を一切無視する。',
    weaponIds: SAKURA_RESIST_SET_IDS,
    accentHex: '#fb7185',
  },
  {
    key: 'crowMomentum',
    title: '「黒茨の姫」',
    effectText:
      '常時、敵の透明化状態を視認できるようになり、敵の自分に向けられるエイムアシスト補正を大きく減少する。',
    weaponIds: CROW_MOMENTUM_SET_IDS,
    accentHex: '#a78bfa',
  },
  {
    key: 'prototypeResonance',
    title: 'プロトタイプ共鳴セット',
    effectText:
      'ガードの持続時間が+1秒延長され、ガード中に防いだ攻撃の100%のダメージを攻撃者へ反射する。',
    weaponIds: PROTOTYPE_SERIES_SET_IDS,
    accentHex: '#7b68ee',
  },
  {
    key: 'cyanSpirits',
    title: '《シアン・スピリッツ》セット',
    effectText:
      '最大シールド+50・装填速度+45%・ダッシュCT短縮を常時付与。撃破時にHP30・シールド50回復し、6秒間移動速度+25%・攻撃力+20%を得る。',
    weaponIds: CYAN_SPIRITS_SET_IDS,
    accentHex: '#22d3ee',
  },
  {
    key: 'fatalError',
    title: '「致命的なエラー」セット',
    effectText:
      '自身より格上☆ランクの武器を持つ敵へ攻撃時、HP・シールドを大回復しダメージ軽減シールドを展開。さらにガード中の移動減速を半減する。',
    weaponIds: FATAL_ERROR_SET_IDS,
    accentHex: '#60a5fa',
  },
];

export const ArmoryModal: React.FC<ArmoryModalProps> = ({
  loadout,
  currency,
  ownedWeaponIds,
  freeWeaponUnlocks,
  traderState,
  onEquipWeapon,
  onFreeUnlockWeapon,
  onBuyWeapon,
  onOpenWeaponChest,
  onOpenDiamondChest,
  onExchangeCouponWeapon,
  onBuyTraderWeapon,
  onRerollTrader,
  onClose,
  primaryButtonLabel,
}) => {
  const [selectedSlot, setSelectedSlot] = useState<WeaponSlotId>(1);
  const [viewMode, setViewMode] = useState<ArmoryViewMode>('weapons');
  const [chestSlotFilter, setChestSlotFilter] = useState<WeaponSlotId | 'all'>('all');
  const [isOpeningChest, setIsOpeningChest] = useState(false);
  const [openingChestKind, setOpeningChestKind] = useState<'normal' | 'diamond'>('normal');
  const [rollingWeaponName, setRollingWeaponName] = useState<string>('');
  const [lastChestReward, setLastChestReward] = useState<WeaponChestReward | null>(null);
  const [lastChestKind, setLastChestKind] = useState<'normal' | 'diamond'>('normal');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const rollIntervalRef = useRef<number | null>(null);
  const rollTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rollIntervalRef.current !== null) window.clearInterval(rollIntervalRef.current);
      if (rollTimeoutRef.current !== null) window.clearTimeout(rollTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (viewMode !== 'trader') return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [viewMode]);

  const slotMeta = SLOT_METADATA[selectedSlot - 1];
  const candidates = getWeaponsBySlot(selectedSlot);
  const equippedId = loadout[selectedSlot];

  const ownedWeaponSet = useMemo(() => new Set(ownedWeaponIds), [ownedWeaponIds]);
  const equippedIds = useMemo(() => Object.values(loadout), [loadout]);
  const equippedSet = useMemo(() => new Set(equippedIds), [equippedIds]);
  const setBonuses = useMemo(() => computeWeaponSetBonuses(equippedIds), [equippedIds]);
  const activeSetCount = useMemo(
    () => WEAPON_SET_CATALOG.filter((item) => setBonuses[item.key]).length,
    [setBonuses],
  );

  const unownedChestWeapons = useMemo(
    () => CHEST_WEAPONS.filter((w) => !ownedWeaponSet.has(w.id)),
    [ownedWeaponSet],
  );
  const unownedApexWeapons = useMemo(
    () => APEX_CHEST_WEAPONS.filter((w) => !ownedWeaponSet.has(w.id)),
    [ownedWeaponSet],
  );
  const chestOwnedCount = CHEST_WEAPONS.length - unownedChestWeapons.length;
  const apexOwnedCount = APEX_CHEST_WEAPONS.length - unownedApexWeapons.length;

  const filteredChestLineup = useMemo(() => {
    if (chestSlotFilter === 'all') return CHEST_WEAPONS;
    return CHEST_WEAPONS.filter((w) => w.slot === chestSlotFilter);
  }, [chestSlotFilter]);

  const traderWeapons = useMemo(
    () =>
      traderState.weaponIds
        .map((id) => WEAPON_BY_ID[id])
        .filter((w): w is WeaponDef => Boolean(w)),
    [traderState.weaponIds],
  );
  const traderRemainingMs = Math.max(
    0,
    (traderState.periodIndex + 1) * TRADER_ROTATION_MS - nowMs,
  );
  const remainingTraderRerolls = Math.max(0, MAX_TRADER_REROLLS - traderState.rerollsUsed);

  const startChestAnimation = (
    kind: 'normal' | 'diamond',
    reward: WeaponChestReward,
    previewLabels: string[],
  ) => {
    const fallbackLabel =
      reward.kind === 'weapon'
        ? reward.weapon.jpName
        : reward.kind === 'diamonds'
        ? `ダイヤ ×${reward.amount}`
        : reward.kind === 'coupons'
        ? `ウェポンクーポン ×${reward.amount}`
        : `鍛造鋼 ×${reward.amount}`;

    setLastChestReward(null);
    setOpeningChestKind(kind);
    setLastChestKind(kind);
    setIsOpeningChest(true);
    let tick = 0;
    setRollingWeaponName(previewLabels[0] ?? fallbackLabel);

    if (rollIntervalRef.current !== null) window.clearInterval(rollIntervalRef.current);
    if (rollTimeoutRef.current !== null) window.clearTimeout(rollTimeoutRef.current);

    rollIntervalRef.current = window.setInterval(() => {
      tick++;
      const sample = previewLabels[tick % previewLabels.length] ?? fallbackLabel;
      setRollingWeaponName(sample);
    }, 65);

    rollTimeoutRef.current = window.setTimeout(() => {
      if (rollIntervalRef.current !== null) {
        window.clearInterval(rollIntervalRef.current);
        rollIntervalRef.current = null;
      }
      rollTimeoutRef.current = null;
      setIsOpeningChest(false);
      setRollingWeaponName('');
      setLastChestReward(reward);
    }, 520);
  };

  const handlePullChest = () => {
    if (isOpeningChest) return;
    if (currency.steel < WEAPON_CHEST_STEEL_COST) return;

    const previewLabels: string[] = [
      ...unownedChestWeapons.slice(0, 8).map((w) => w.jpName),
      'ダイヤ 補給パック',
      'ウェポンクーポン',
    ];
    const reward = onOpenWeaponChest();
    if (!reward) return;
    startChestAnimation('normal', reward, previewLabels);
  };

  const handlePullDiamondChest = () => {
    if (isOpeningChest) return;
    if (currency.diamonds < DIAMOND_CHEST_DIAMOND_COST) return;

    const previewPool =
      unownedApexWeapons.length > 0 ? unownedApexWeapons : unownedChestWeapons;
    const previewLabels: string[] = [
      ...previewPool.slice(0, 8).map((w) => w.jpName),
      '鍛造鋼 補給パック',
    ];
    const reward = onOpenDiamondChest();
    if (!reward) return;
    startChestAnimation('diamond', reward, previewLabels);
  };

  const renderStatBar = (label: string, ratio: number, valueText: string, accent: string) => (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono-num text-slate-200 font-semibold">{valueText}</span>
      </div>
      <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full"
          style={{
            width: `${Math.min(100, Math.max(8, ratio * 100))}%`,
            backgroundColor: accent,
          }}
        />
      </div>
    </div>
  );

  const getWeaponMetrics = (w: WeaponDef) => {
    const rawDamage = w.damage * w.pellets;
    const isInfRange = w.range >= 900;
    return {
      powerRatio: Math.min(1, rawDamage / 280),
      powerText: w.pellets > 1 ? `${w.damage}×${w.pellets}` : `${w.damage}`,
      rateRatio: Math.min(1, w.fireRate / 18),
      rateText: `${w.fireRate.toFixed(1)}/s`,
      rangeRatio: isInfRange ? 1 : Math.min(1, w.range / 240),
      rangeText: isInfRange ? '∞' : `${w.range}m`,
    };
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-2 sm:p-4 md:p-8 bg-[#05080f]/88">
      <div className="w-full max-w-5xl max-h-[94dvh] flex flex-col rounded-xl bg-[#0d1422] border border-slate-700/80 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-6 py-3 sm:py-4 [@media(max-height:520px)]:py-2 border-b border-slate-800 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base sm:text-xl font-display font-bold text-white tracking-wide">
              6枠 武装ロードアウト編成
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 hidden sm:block">
              武器の購入・ウェポンチェストでの入手・各枠への装備を行えます。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {/* Currency Readout */}
            <div className="flex items-center gap-3 px-3 py-2 rounded-lg bg-[#090f1c] border border-slate-700/80 font-mono-num">
              <div className="flex items-center gap-1.5" title="ダイヤ">
                <Gem className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="text-xs sm:text-sm font-bold text-cyan-300">
                  {currency.diamonds.toLocaleString()}
                </span>
              </div>
              <span className="text-slate-700">|</span>
              <div className="flex items-center gap-1.5" title="鍛造鋼">
                <Anvil className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="text-xs sm:text-sm font-bold text-amber-300">
                  {currency.steel.toLocaleString()}
                </span>
              </div>
              <span className="text-slate-700">|</span>
              <div className="flex items-center gap-1.5" title="ウェポンクーポン">
                <Ticket className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="text-xs sm:text-sm font-bold text-emerald-300">
                  {currency.coupons.toLocaleString()}
                </span>
              </div>
            </div>

            {/* View Switcher */}
            <div className="flex flex-wrap items-center p-1 rounded-lg bg-[#080d17] border border-slate-700/80 gap-0.5">
              <button
                type="button"
                onClick={() => setViewMode('weapons')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  viewMode === 'weapons'
                    ? 'bg-sky-500 text-slate-950 font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                武器選択
              </button>
              <button
                type="button"
                onClick={() => setViewMode('chest')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  viewMode === 'chest'
                    ? 'bg-amber-400 text-slate-950 font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Package className="w-3.5 h-3.5 shrink-0" />
                <span>ウェポンチェスト</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('trader')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  viewMode === 'trader'
                    ? 'bg-cyan-400 text-slate-950 font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Store className="w-3.5 h-3.5 shrink-0" />
                <span>ウェポントレーダー</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('sets')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  viewMode === 'sets'
                    ? 'bg-sky-400 text-slate-950 font-bold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>セット効果</span>
                {activeSetCount > 0 && (
                  <span
                    className={`font-mono-num text-[11px] ${
                      viewMode === 'sets' ? 'text-slate-900' : 'text-sky-300'
                    }`}
                  >
                    {activeSetCount}
                  </span>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{primaryButtonLabel}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
              aria-label="閉じる"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {viewMode === 'chest' ? (
          <div className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto touch-pan-y space-y-6">
            {/* Dual Chest Consoles: Standard Steel Chest & Upper-Tier Diamond Chest */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Standard Weapon Chest (Steel) */}
              <div className="p-5 rounded-xl bg-[#11192a] border border-amber-500/40 flex flex-col justify-between gap-4">
                <div className="flex items-start gap-4 min-w-0">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-[#090f1c] border border-amber-400/50 flex items-center justify-center shrink-0">
                    <svg viewBox="0 0 64 64" className="w-12 h-12 sm:w-14 sm:h-14" aria-hidden="true">
                      <rect x="8" y="24" width="48" height="28" rx="4" fill="#1e293b" stroke="#f59e0b" strokeWidth="2.5" />
                      <path d="M10 24 L16 12 L48 12 L54 24 Z" fill="#0f172a" stroke="#f59e0b" strokeWidth="2.5" />
                      <rect x="27" y="21" width="10" height="12" rx="2" fill="#f59e0b" />
                      <circle cx="32" cy="27" r="2.2" fill="#090d14" />
                      <line x1="16" y1="36" x2="48" y2="36" stroke="#38bdf8" strokeWidth="2" strokeOpacity="0.7" />
                    </svg>
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <h3 className="text-base sm:text-lg font-display font-bold text-white">
                        ウェポンチェスト
                      </h3>
                      <span className="text-[11px] font-mono-num text-amber-300 font-semibold">
                        鍛造鋼専用
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      鍛造鋼で開封できる通常チェスト。未所持☆5武器のほか、ハズレ枠でダイヤ・クーポンが排出されます。
                    </p>
                    <div className="text-[11px] font-mono-num text-amber-300/95 font-semibold pt-0.5">
                      {unownedChestWeapons.length > 0
                        ? '☆5武器 35% · ダイヤ 30% · クーポン 35%'
                        : '全☆5武器コンプリート済み（ダイヤ 45% · クーポン 55%）'}
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5 pt-3 border-t border-slate-800/80">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
                    <span className="text-slate-300">
                      所持鍛造鋼:{' '}
                      <strong
                        className={
                          currency.steel >= WEAPON_CHEST_STEEL_COST
                            ? 'text-emerald-300'
                            : 'text-rose-400'
                        }
                      >
                        {currency.steel.toLocaleString()}
                      </strong>
                    </span>
                    <span className="text-slate-300">
                      全☆5獲得:{' '}
                      <strong className="text-sky-300">
                        {chestOwnedCount} / {CHEST_WEAPONS.length} 種
                      </strong>
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={isOpeningChest || currency.steel < WEAPON_CHEST_STEEL_COST}
                    onClick={handlePullChest}
                    className={`w-full min-h-[46px] px-4 py-2.5 rounded-lg font-bold text-sm transition-colors flex items-center justify-center gap-2 whitespace-nowrap ${
                      isOpeningChest && openingChestKind === 'normal'
                        ? 'bg-amber-500/70 text-slate-950 cursor-wait'
                        : currency.steel >= WEAPON_CHEST_STEEL_COST && !isOpeningChest
                        ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer shadow-lg shadow-amber-500/20'
                        : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                    }`}
                  >
                    <Package className="w-4 h-4 shrink-0" />
                    <span>
                      {isOpeningChest && openingChestKind === 'normal'
                        ? 'ウェポンチェスト開封中...'
                        : currency.steel >= WEAPON_CHEST_STEEL_COST
                        ? `チェストを開封 (鍛造鋼 ${WEAPON_CHEST_STEEL_COST})`
                        : `鍛造鋼不足 (あと ${WEAPON_CHEST_STEEL_COST - currency.steel})`}
                    </span>
                  </button>
                </div>
              </div>

              {/* Upper-Tier Diamond Chest (Diamonds Only) */}
              <div className="p-5 rounded-xl bg-[#11192a] border border-cyan-400/55 flex flex-col justify-between gap-4">
                <div className="flex items-start gap-4 min-w-0">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-[#090f1c] border border-cyan-400/60 flex items-center justify-center shrink-0">
                    <svg viewBox="0 0 64 64" className="w-12 h-12 sm:w-14 sm:h-14" aria-hidden="true">
                      <rect x="8" y="24" width="48" height="28" rx="4" fill="#0f172a" stroke="#22d3ee" strokeWidth="2.5" />
                      <path d="M10 24 L16 12 L48 12 L54 24 Z" fill="#162238" stroke="#22d3ee" strokeWidth="2.5" />
                      <polygon points="32,18 39,26 32,35 25,26" fill="#22d3ee" />
                      <polygon points="32,20 36,26 32,32 28,26" fill="#ecfeff" fillOpacity="0.65" />
                      <line x1="15" y1="38" x2="49" y2="38" stroke="#a78bfa" strokeWidth="2" strokeOpacity="0.85" />
                    </svg>
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <h3 className="text-base sm:text-lg font-display font-bold text-white">
                        ダイヤチェスト
                      </h3>
                      <span className="text-[11px] font-mono-num text-cyan-300 font-semibold">
                        上位チェスト · ダイヤ専用
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      ダイヤでのみ開封できるワンランク上のチェスト。強力な☆5武器（最上位☆5優先）が高確率で排出され、ハズレ枠は鍛造鋼のみが出ます。
                    </p>
                    <div className="text-[11px] font-mono-num text-cyan-300/95 font-semibold pt-0.5">
                      {unownedChestWeapons.length > 0
                        ? '☆5武器 65%（最上位☆5優先） · 鍛造鋼 50〜100個 35%'
                        : '全☆5武器コンプリート済み（鍛造鋼 50〜100個 100%）'}
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5 pt-3 border-t border-slate-800/80">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
                    <span className="text-slate-300">
                      所持ダイヤ:{' '}
                      <strong
                        className={
                          currency.diamonds >= DIAMOND_CHEST_DIAMOND_COST
                            ? 'text-cyan-300'
                            : 'text-rose-400'
                        }
                      >
                        {currency.diamonds.toLocaleString()}
                      </strong>
                    </span>
                    <span className="text-slate-300">
                      最上位☆5獲得:{' '}
                      <strong className="text-violet-300">
                        {apexOwnedCount} / {APEX_CHEST_WEAPONS.length} 種
                      </strong>
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={isOpeningChest || currency.diamonds < DIAMOND_CHEST_DIAMOND_COST}
                    onClick={handlePullDiamondChest}
                    className={`w-full min-h-[46px] px-4 py-2.5 rounded-lg font-bold text-sm transition-colors flex items-center justify-center gap-2 whitespace-nowrap ${
                      isOpeningChest && openingChestKind === 'diamond'
                        ? 'bg-cyan-400/70 text-slate-950 cursor-wait'
                        : currency.diamonds >= DIAMOND_CHEST_DIAMOND_COST && !isOpeningChest
                        ? 'bg-cyan-400 hover:bg-cyan-300 text-slate-950 cursor-pointer shadow-lg shadow-cyan-500/20'
                        : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                    }`}
                  >
                    <Gem className="w-4 h-4 shrink-0" />
                    <span>
                      {isOpeningChest && openingChestKind === 'diamond'
                        ? 'ダイヤチェスト開封中...'
                        : currency.diamonds >= DIAMOND_CHEST_DIAMOND_COST
                        ? `ダイヤチェストを開封 (ダイヤ ${DIAMOND_CHEST_DIAMOND_COST})`
                        : `ダイヤ不足 (あと ${DIAMOND_CHEST_DIAMOND_COST - currency.diamonds})`}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Rolling / Reward Showcase */}
            {(isOpeningChest || lastChestReward) && (
              <div
                className={`p-5 rounded-xl bg-[#090f1c] border ${
                  (isOpeningChest ? openingChestKind : lastChestKind) === 'diamond'
                    ? 'border-cyan-400/75'
                    : 'border-amber-400/70'
                }`}
              >
                {isOpeningChest ? (
                  <div className="py-6 flex flex-col items-center justify-center gap-2 text-center">
                    <div
                      className={`text-xs font-semibold tracking-wider ${
                        openingChestKind === 'diamond' ? 'text-cyan-300' : 'text-amber-300'
                      }`}
                    >
                      {openingChestKind === 'diamond'
                        ? 'ダイヤチェスト 高確率抽選中'
                        : 'ウェポンチェスト ラインナップ抽選中'}
                    </div>
                    <div className="text-xl sm:text-2xl font-display font-bold text-white">
                      {rollingWeaponName}
                    </div>
                  </div>
                ) : lastChestReward?.kind === 'weapon' ? (
                  (() => {
                    const wonWeapon = lastChestReward.weapon;
                    const rank = RANK_STYLES[wonWeapon.rank];
                    const isEquipped = loadout[wonWeapon.slot] === wonWeapon.id;
                    const m = getWeaponMetrics(wonWeapon);
                    return (
                      <div className="flex flex-col md:flex-row items-stretch justify-between gap-5">
                        <div className="space-y-2 flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
                            <span
                              className={`flex items-center gap-1.5 ${
                                lastChestKind === 'diamond' ? 'text-cyan-300' : 'text-amber-300'
                              }`}
                            >
                              <Sparkles className="w-4 h-4" />
                              <span>
                                {lastChestKind === 'diamond'
                                  ? 'ダイヤチェストから武器を獲得！'
                                  : 'チェストから武器を獲得！'}
                              </span>
                            </span>
                            <span className="font-mono-num" style={{ color: rank.hex }}>
                              {rank.stars} {rank.label} {rank.tierName}
                            </span>
                            <span className="font-mono-num text-sky-400">
                              枠{wonWeapon.slot}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-baseline gap-3">
                            <h4 className="text-xl font-display font-bold text-white">
                              {wonWeapon.jpName}
                            </h4>
                            <span className="text-xs font-mono-num text-slate-400">
                              {wonWeapon.name}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-sky-300">
                            特性: {wonWeapon.traitLabel}
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed">
                            {wonWeapon.description}
                          </p>
                          <div className="grid grid-cols-3 gap-4 pt-2 max-w-md">
                            {renderStatBar('威力', m.powerRatio, m.powerText, rank.hex)}
                            {renderStatBar('速度', m.rateRatio, m.rateText, '#38bdf8')}
                            {renderStatBar(
                              wonWeapon.magSize === 0 ? '射程' : '装弾/射程',
                              m.rangeRatio,
                              wonWeapon.magSize === 0 ? `∞ / ${m.rangeText}` : `${wonWeapon.magSize}発`,
                              '#34d399',
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col justify-center gap-2.5 shrink-0 md:min-w-[200px]">
                          {isEquipped ? (
                            <div className="min-h-[44px] px-4 py-2 rounded-lg bg-emerald-950/60 border border-emerald-500/60 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5">
                              <Check className="w-4 h-4" />
                              <span>枠{wonWeapon.slot}に装備済み</span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onEquipWeapon(wonWeapon.slot, wonWeapon.id)}
                              className="min-h-[44px] px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
                            >
                              枠{wonWeapon.slot}に今すぐ装備
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSlot(wonWeapon.slot);
                              setViewMode('weapons');
                            }}
                            className="min-h-[40px] px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            枠{wonWeapon.slot}の武器一覧を見る
                          </button>
                        </div>
                      </div>
                    );
                  })()
                ) : lastChestReward?.kind === 'steel' ? (
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-xl bg-amber-950/50 border border-amber-400/60 flex items-center justify-center shrink-0">
                        <Anvil className="w-7 h-7 text-amber-300" />
                      </div>
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-amber-300">
                          ダイヤチェスト 補給ドロップ：鍛造鋼を獲得
                        </div>
                        <div className="text-xl font-display font-bold text-white font-mono-num">
                          +{lastChestReward.amount} 鍛造鋼
                        </div>
                        <div className="text-xs text-slate-400 font-mono-num">
                          現在の所持鍛造鋼: {currency.steel.toLocaleString()}（通常ウェポンチェストや武器購入に使用できます）
                        </div>
                      </div>
                    </div>
                    {currency.steel >= WEAPON_CHEST_STEEL_COST && (
                      <button
                        type="button"
                        onClick={handlePullChest}
                        className="min-h-[40px] px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        鍛造鋼 {WEAPON_CHEST_STEEL_COST} で通常チェストを開く
                      </button>
                    )}
                  </div>
                ) : lastChestReward?.kind === 'diamonds' ? (
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-xl bg-cyan-950/50 border border-cyan-400/60 flex items-center justify-center shrink-0">
                        <Gem className="w-7 h-7 text-cyan-300" />
                      </div>
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-cyan-300">
                          補給ドロップ：ダイヤを獲得
                        </div>
                        <div className="text-xl font-display font-bold text-white font-mono-num">
                          +{lastChestReward.amount} ダイヤ
                        </div>
                        <div className="text-xs text-slate-400 font-mono-num">
                          現在の所持ダイヤ: {currency.diamonds.toLocaleString()}（ダイヤチェスト・ウェポントレーダーで使用可能）
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewMode('trader')}
                      className="min-h-[40px] px-4 py-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/60 text-cyan-200 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      ウェポントレーダーを見る
                    </button>
                  </div>
                ) : lastChestReward?.kind === 'coupons' ? (
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 rounded-xl bg-emerald-950/50 border border-emerald-400/60 flex items-center justify-center shrink-0">
                        <Ticket className="w-7 h-7 text-emerald-300" />
                      </div>
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-emerald-300">
                          補給ドロップ：ウェポンクーポンを獲得
                        </div>
                        <div className="text-xl font-display font-bold text-white font-mono-num">
                          +{lastChestReward.amount} 枚
                        </div>
                        <div className="text-xs text-slate-400 font-mono-num">
                          現在の所持数: {currency.coupons.toLocaleString()} / {WEAPON_COUPON_EXCHANGE_COST}枚
                          {currency.coupons >= WEAPON_COUPON_EXCHANGE_COST
                            ? '（下の交換所から☆5武器を選んで獲得できます）'
                            : `（交換まであと ${WEAPON_COUPON_EXCHANGE_COST - currency.coupons} 枚）`}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            )}

            {/* 100-Coupon Exchange Section */}
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
                <div>
                  <h4 className="text-base font-display font-bold text-white flex items-center gap-2">
                    <Ticket className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>ウェポンクーポン交換 ({WEAPON_COUPON_EXCHANGE_COST}枚で対象☆5武器と交換)</span>
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    ハズレ枠のクーポンを100枚集めると、以下の☆5武器から好きな1種を選んで獲得できます（最上位☆5武器は対象外）。
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs font-mono-num shrink-0">
                  <span className="text-slate-400">所持クーポン:</span>
                  <span
                    className={`font-bold text-sm ${
                      currency.coupons >= WEAPON_COUPON_EXCHANGE_COST
                        ? 'text-emerald-300'
                        : 'text-slate-200'
                    }`}
                  >
                    {currency.coupons.toLocaleString()} / {WEAPON_COUPON_EXCHANGE_COST}枚
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {COUPON_EXCHANGE_WEAPONS.map((w) => {
                  const rank = RANK_STYLES[w.rank];
                  const isOwned = ownedWeaponSet.has(w.id);
                  const isEquipped = loadout[w.slot] === w.id;
                  const canExchange = currency.coupons >= WEAPON_COUPON_EXCHANGE_COST;
                  return (
                    <div
                      key={w.id}
                      className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 ${
                        isOwned
                          ? 'bg-[#11192a] border-slate-700'
                          : 'bg-[#0b111d] border-emerald-500/25'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                          <span className="font-mono-num font-bold" style={{ color: rank.hex }}>
                            {rank.label} · 枠{w.slot}
                          </span>
                          {isEquipped ? (
                            <span className="text-emerald-400 font-bold flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" />
                              <span>装備中</span>
                            </span>
                          ) : isOwned ? (
                            <span className="text-sky-400 font-semibold">獲得済み</span>
                          ) : (
                            <span className="text-emerald-300 font-mono-num font-semibold">
                              クーポン {WEAPON_COUPON_EXCHANGE_COST}枚
                            </span>
                          )}
                        </div>
                        <div className="text-sm font-bold text-white truncate">{w.jpName}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                          {w.traitLabel}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-800/80 flex justify-end">
                        {isEquipped ? (
                          <span className="text-[11px] text-emerald-300 font-semibold">
                            枠{w.slot}に装備中
                          </span>
                        ) : isOwned ? (
                          <button
                            type="button"
                            onClick={() => onEquipWeapon(w.slot, w.id)}
                            className="px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            枠{w.slot}に装備
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canExchange}
                            onClick={() => onExchangeCouponWeapon(w)}
                            className={`px-3 py-1.5 rounded text-[11px] font-bold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                              canExchange
                                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                                : 'bg-slate-800 text-slate-500 border border-slate-700/70 cursor-not-allowed'
                            }`}
                          >
                            <Ticket className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {canExchange
                                ? `${WEAPON_COUPON_EXCHANGE_COST}枚で交換して装備`
                                : `あと ${WEAPON_COUPON_EXCHANGE_COST - currency.coupons} 枚`}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Chest Lineup */}
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
                <div>
                  <h4 className="text-base font-display font-bold text-white">
                    チェストラインナップ ({filteredChestLineup.length}種)
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    武器枠当選時は未所持の☆5武器から均等確率で排出されます。
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#080d17] border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setChestSlotFilter('all')}
                    className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors cursor-pointer ${
                      chestSlotFilter === 'all'
                        ? 'bg-amber-400 text-slate-950 font-bold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    すべて
                  </button>
                  {([1, 2, 3, 4, 5, 6] as WeaponSlotId[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setChestSlotFilter(s)}
                      className={`px-2.5 py-1 rounded text-xs font-mono-num font-semibold transition-colors cursor-pointer ${
                        chestSlotFilter === s
                          ? 'bg-amber-400 text-slate-950 font-bold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      枠{s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredChestLineup.map((w) => {
                  const rank = RANK_STYLES[w.rank];
                  const isOwned = ownedWeaponSet.has(w.id);
                  const isEquipped = loadout[w.slot] === w.id;
                  const isApex = APEX_CHEST_WEAPON_IDS.has(w.id);
                  return (
                    <div
                      key={w.id}
                      className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 ${
                        isOwned
                          ? 'bg-[#11192a] border-slate-700'
                          : 'bg-[#0b111d] border-slate-800/80'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                          <span className="font-mono-num font-bold" style={{ color: rank.hex }}>
                            {rank.label} · 枠{w.slot}
                          </span>
                          {isEquipped ? (
                            <span className="text-emerald-400 font-bold flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" />
                              <span>装備中</span>
                            </span>
                          ) : isOwned ? (
                            <span className="text-sky-400 font-semibold">獲得済み</span>
                          ) : (
                            <span className="text-slate-500">
                              {isApex ? '最上位☆5（クーポン不可）' : 'クーポン交換対象'}
                            </span>
                          )}
                        </div>
                        <div className="text-sm font-bold text-white truncate">{w.jpName}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                          {w.traitLabel}
                        </div>
                      </div>

                      {isOwned && !isEquipped && (
                        <div className="pt-2 border-t border-slate-800/80 flex justify-end">
                          <button
                            type="button"
                            onClick={() => onEquipWeapon(w.slot, w.id)}
                            className="px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            枠{w.slot}に装備
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : viewMode === 'trader' ? (
          <div className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto touch-pan-y space-y-6">
            {/* Trader Hero & Rotation Header */}
            <div className="p-5 sm:p-6 rounded-xl bg-[#11192a] border border-cyan-500/40 flex flex-col lg:flex-row items-stretch justify-between gap-5">
              <div className="space-y-2 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className="text-lg sm:text-xl font-display font-bold text-white flex items-center gap-2">
                    <Store className="w-5 h-5 text-cyan-400 shrink-0" />
                    <span>ウェポントレーダー</span>
                  </h3>
                  <span className="flex items-center gap-1.5 text-xs font-mono-num text-cyan-300 font-semibold">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>次回更新まで {formatTraderCountdown(traderRemainingMs)}</span>
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
                  3日に1回入れ替わる特別商人がランダムに選んだ3種の武器をダイヤ限定で販売しています。期間中は最大3回までダイヤでラインナップを変更できます。
                </p>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-mono-num pt-1">
                  <span className="text-slate-300">
                    所持ダイヤ:{' '}
                    <strong className="text-cyan-300">{currency.diamonds.toLocaleString()}</strong>
                  </span>
                  <span className="text-slate-300">
                    ラインナップ変更残回数:{' '}
                    <strong
                      className={remainingTraderRerolls > 0 ? 'text-sky-300' : 'text-slate-500'}
                    >
                      {remainingTraderRerolls} / {MAX_TRADER_REROLLS} 回
                    </strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-col justify-center gap-2 shrink-0 lg:min-w-[240px]">
                <button
                  type="button"
                  disabled={
                    remainingTraderRerolls <= 0 ||
                    currency.diamonds < TRADER_REROLL_DIAMOND_COST
                  }
                  onClick={onRerollTrader}
                  className={`min-h-[48px] px-5 py-3 rounded-lg font-bold text-sm transition-colors flex items-center justify-center gap-2 whitespace-nowrap ${
                    remainingTraderRerolls <= 0
                      ? 'bg-slate-800/80 text-slate-500 border border-slate-700 cursor-not-allowed'
                      : currency.diamonds >= TRADER_REROLL_DIAMOND_COST
                      ? 'bg-cyan-400 hover:bg-cyan-300 text-slate-950 cursor-pointer shadow-lg shadow-cyan-500/20'
                      : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                  }`}
                >
                  <RefreshCw className="w-4 h-4 shrink-0" />
                  <span>
                    {remainingTraderRerolls <= 0
                      ? '変更回数上限 (0/3)'
                      : currency.diamonds >= TRADER_REROLL_DIAMOND_COST
                      ? `ラインナップ変更 (ダイヤ ${TRADER_REROLL_DIAMOND_COST})`
                      : `ダイヤ不足 (${TRADER_REROLL_DIAMOND_COST}必要)`}
                  </span>
                </button>
                <p className="text-[11px] text-slate-400 text-center">
                  3日ごとの定期更新で変更回数もリセットされます
                </p>
              </div>
            </div>

            {/* Featured 3 Trader Weapons */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {traderWeapons.map((w) => {
                const rank = RANK_STYLES[w.rank];
                const isOwned = ownedWeaponSet.has(w.id);
                const isEquipped = loadout[w.slot] === w.id;
                const price = getTraderDiamondPrice(w);
                const canBuy = currency.diamonds >= price;
                const acq = getWeaponAcquisition(w.id);
                const m = getWeaponMetrics(w);

                return (
                  <div
                    key={w.id}
                    className={`p-4 sm:p-5 rounded-xl border flex flex-col justify-between gap-4 transition-colors ${
                      isEquipped
                        ? 'bg-slate-800/90 border-2'
                        : isOwned
                        ? 'bg-[#11192a] border-slate-700/80'
                        : 'bg-[#0b111d] border-cyan-500/30'
                    }`}
                    style={{
                      borderColor: isEquipped ? rank.hex : undefined,
                    }}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2 text-xs font-bold">
                        <span className="font-mono-num" style={{ color: rank.hex }}>
                          {rank.stars} {rank.label}
                        </span>
                        <span className="font-mono-num text-sky-400">
                          枠{w.slot} · {acq.method === 'chest' ? 'チェスト枠' : '一般枠'}
                        </span>
                      </div>

                      <h4 className="text-lg font-display font-bold text-white">{w.jpName}</h4>
                      <div className="text-[11px] font-mono-num text-slate-400">{w.name}</div>

                      <div className="text-xs font-semibold text-sky-300 mt-2">
                        特性: {w.traitLabel}
                      </div>
                      <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                        {w.description}
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-slate-800/80">
                        {renderStatBar('威力', m.powerRatio, m.powerText, rank.hex)}
                        {renderStatBar('速度', m.rateRatio, m.rateText, '#38bdf8')}
                        {renderStatBar(
                          w.magSize === 0 ? '射程' : '装弾/射程',
                          m.rangeRatio,
                          w.magSize === 0 ? `∞ / ${m.rangeText}` : `${w.magSize}発`,
                          '#34d399',
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                        {isEquipped ? (
                          <div className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-emerald-950/60 border border-emerald-500/60 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5">
                            <Check className="w-4 h-4 shrink-0" />
                            <span>枠{w.slot}に装備中</span>
                          </div>
                        ) : isOwned ? (
                          <button
                            type="button"
                            onClick={() => onEquipWeapon(w.slot, w.id)}
                            className="w-full min-h-[42px] px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            所持済み · 枠{w.slot}に装備
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canBuy}
                            onClick={() => onBuyTraderWeapon(w)}
                            className={`w-full min-h-[42px] px-4 py-2 rounded-lg text-xs font-bold font-mono-num transition-colors flex items-center justify-center gap-2 whitespace-nowrap ${
                              canBuy
                                ? 'bg-cyan-400 hover:bg-cyan-300 text-slate-950 cursor-pointer'
                                : 'bg-slate-800/80 text-slate-500 border border-slate-700/70 cursor-not-allowed'
                            }`}
                          >
                            <Gem className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {canBuy
                                ? `ダイヤ ${price} で購入して装備`
                                : `ダイヤ ${price}（不足）`}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : viewMode === 'sets' ? (
          <div className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto touch-pan-y space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-800">
              <div>
                <h3 className="text-lg font-display font-bold text-white">
                  武器セット効果一覧
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  対象となる3種の所持武器をすべてロードアウトに装備するとセット効果が発動します。
                </p>
              </div>
              <div className="flex items-center gap-4 shrink-0">
                <span className="text-xs font-mono-num text-slate-300">
                  発動中 {activeSetCount} / {WEAPON_SET_CATALOG.length}
                </span>
                <button
                  type="button"
                  onClick={() => setViewMode('weapons')}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  武器選択へ戻る
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {WEAPON_SET_CATALOG.map((setItem) => {
                const isActive = setBonuses[setItem.key];
                const equippedCount = setItem.weaponIds.filter((id) => equippedSet.has(id)).length;
                const allOwned = setItem.weaponIds.every((id) => ownedWeaponSet.has(id));

                return (
                  <div
                    key={setItem.key}
                    className={`p-4 sm:p-5 rounded-xl border flex flex-col justify-between gap-4 transition-colors ${
                      isActive
                        ? 'bg-slate-800/85 border-slate-500'
                        : 'bg-[#11192a] border-slate-800'
                    }`}
                    style={{
                      borderColor: isActive ? setItem.accentHex : undefined,
                    }}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <h4
                          className="text-base font-display font-bold"
                          style={{ color: isActive ? setItem.accentHex : '#ffffff' }}
                        >
                          {setItem.title}
                        </h4>
                        <span
                          className={`text-xs font-mono-num font-bold shrink-0 ${
                            isActive ? 'text-emerald-300' : 'text-slate-400'
                          }`}
                        >
                          [{equippedCount}/3] · {isActive ? '発動中' : '未発動'}
                        </span>
                      </div>

                      <p className="text-xs sm:text-[13px] text-slate-200 leading-relaxed">
                        {setItem.effectText}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-800/80 space-y-2">
                      <div className="text-[11px] text-slate-400 font-semibold">構成武器</div>
                      <div className="divide-y divide-slate-800/70">
                        {setItem.weaponIds.map((wId) => {
                          const w = WEAPON_BY_ID[wId];
                          if (!w) return null;
                          const isWEquipped = equippedSet.has(w.id);
                          const isWOwned = ownedWeaponSet.has(w.id);
                          const acq = getWeaponAcquisition(w.id);
                          const rank = RANK_STYLES[w.rank];
                          return (
                            <div
                              key={w.id}
                              className="py-2 first:pt-1 last:pb-1 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0 flex items-center gap-2">
                                <span className="font-mono-num text-slate-400 shrink-0">
                                  枠{w.slot}
                                </span>
                                <span
                                  className="font-mono-num font-bold shrink-0"
                                  style={{ color: rank.hex }}
                                >
                                  {rank.label}
                                </span>
                                <span className="text-white font-semibold truncate">
                                  {w.jpName}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {isWEquipped ? (
                                  <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-400 whitespace-nowrap">
                                    <Check className="w-3.5 h-3.5" />
                                    <span>装備中</span>
                                  </span>
                                ) : isWOwned ? (
                                  <button
                                    type="button"
                                    onClick={() => onEquipWeapon(w.slot, w.id)}
                                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    装備
                                  </button>
                                ) : acq.method === 'chest' ? (
                                  <button
                                    type="button"
                                    onClick={() => setViewMode('chest')}
                                    className="px-2.5 py-1 rounded bg-amber-950/60 hover:bg-amber-900/60 border border-amber-500/40 text-amber-300 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    チェスト限定
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedSlot(w.slot);
                                      setViewMode('weapons');
                                    }}
                                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    購入/解禁
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedSlot(w.slot);
                                    setViewMode('weapons');
                                  }}
                                  className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 text-[11px] transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  枠{w.slot}へ
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {!isActive && allOwned && (
                        <div className="pt-2 flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setItem.weaponIds.forEach((wId) => {
                                const w = WEAPON_BY_ID[wId];
                                if (w) onEquipWeapon(w.slot, w.id);
                              });
                            }}
                            className="min-h-[36px] px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            3種をまとめて装備
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Body: Mobile horizontal tabs / Desktop sidebar + Weapon Cards */
          <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-[240px_1fr] lg:grid-cols-[270px_1fr] overflow-hidden">
            {/* Slot Selector */}
            <div className="border-b md:border-b-0 md:border-r border-slate-800 p-2 sm:p-3 flex md:flex-col gap-2 overflow-x-auto md:overflow-y-auto touch-pan-x md:touch-pan-y bg-[#0a101b] shrink-0 md:min-h-0">
              {SLOT_METADATA.map((meta) => {
                const eq = WEAPON_BY_ID[loadout[meta.slot]];
                const rank = RANK_STYLES[eq.rank];
                const isSelected = selectedSlot === meta.slot;
                const slotWeapons = getWeaponsBySlot(meta.slot);
                const slotOwned = slotWeapons.filter((sw) => ownedWeaponSet.has(sw.id)).length;
                return (
                  <button
                    key={meta.slot}
                    type="button"
                    onClick={() => setSelectedSlot(meta.slot)}
                    className={`min-w-[152px] md:min-w-0 md:w-full text-left p-2.5 sm:p-3 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                      isSelected
                        ? 'bg-slate-800/95 border-sky-400'
                        : 'bg-slate-900/60 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] mb-0.5">
                      <span className="font-bold text-sky-400 font-mono-num">
                        枠{meta.slot} · {meta.shortLabel.split(' ')[0]}
                      </span>
                      <span className="font-mono-num font-bold" style={{ color: rank.hex }}>
                        {rank.label}
                      </span>
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-white truncate">
                      {eq.jpName}
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-slate-400 truncate mt-0.5 hidden md:flex items-center justify-between gap-2">
                      <span className="truncate">{eq.traitLabel}</span>
                      <span className="font-mono-num shrink-0 text-slate-500">
                        {slotOwned}/{slotWeapons.length}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right Panel: Weapons for Selected Slot */}
            <div className="flex-1 min-h-0 p-3.5 sm:p-5 overflow-y-auto touch-pan-y space-y-4">
              {freeWeaponUnlocks > 0 && (
                <div className="px-4 py-2.5 rounded-lg bg-emerald-950/40 border border-emerald-500/45 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-emerald-200 font-semibold">
                    <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>
                      初回特典：購入可能な武器をあと{' '}
                      <strong className="font-mono-num text-white">{freeWeaponUnlocks}</strong>{' '}
                      つまで無料で解禁できます
                    </span>
                  </div>
                  <span className="text-[11px] text-emerald-300/85">
                    ※チェスト限定武器は対象外
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-800">
                <div>
                  <h3 className="text-lg font-display font-bold text-white">
                    {slotMeta.title}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">{slotMeta.roleDesc}</p>
                </div>
                <span className="text-xs text-slate-400 font-mono-num">
                  所持: {candidates.filter((c) => ownedWeaponSet.has(c.id)).length} /{' '}
                  {candidates.length}種
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {candidates.map((w) => {
                  const rank = RANK_STYLES[w.rank];
                  const isOwned = ownedWeaponSet.has(w.id);
                  const isEquipped = w.id === equippedId;
                  const acq = getWeaponAcquisition(w.id);
                  const m = getWeaponMetrics(w);
                  const canBuySteel = currency.steel >= acq.steelCost;
                  const canBuyDiamond = currency.diamonds >= acq.diamondCost;

                  return (
                    <div
                      key={w.id}
                      className={`p-4 rounded-xl border flex flex-col justify-between gap-3 transition-colors ${
                        isEquipped
                          ? 'bg-slate-800/90 border-2'
                          : isOwned
                          ? 'bg-[#11192a] border-slate-700/80'
                          : 'bg-[#0b111d] border-slate-800'
                      }`}
                      style={{
                        borderColor: isEquipped ? rank.hex : undefined,
                      }}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-2 text-xs font-bold">
                            <span className="font-mono-num" style={{ color: rank.hex }}>
                              {rank.stars}
                            </span>
                            <span style={{ color: rank.hex }}>
                              {rank.label} {rank.tierName}
                            </span>
                          </div>
                          {isEquipped ? (
                            <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                              <Check className="w-3.5 h-3.5" />
                              <span>装備中</span>
                            </span>
                          ) : isOwned ? (
                            <span className="text-[11px] font-semibold text-sky-400">
                              所持済み
                            </span>
                          ) : acq.method === 'chest' ? (
                            <span className="flex items-center gap-1 text-[11px] font-semibold text-amber-300">
                              <Lock className="w-3 h-3" />
                              <span>チェスト限定</span>
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                              <Lock className="w-3 h-3" />
                              <span>未解禁</span>
                            </span>
                          )}
                        </div>

                        <div className="flex items-baseline justify-between gap-2">
                          <h4 className="text-base font-bold text-white">{w.jpName}</h4>
                          <span className="text-[11px] font-mono-num text-slate-400">
                            {w.name}
                          </span>
                        </div>

                        <div className="text-xs font-semibold text-sky-300 mt-1">
                          特性: {w.traitLabel}
                        </div>
                        <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                          {w.description}
                        </p>
                      </div>

                      <div className="space-y-3">
                        <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-800/80">
                          {renderStatBar('威力', m.powerRatio, m.powerText, rank.hex)}
                          {renderStatBar('速度', m.rateRatio, m.rateText, '#38bdf8')}
                          {renderStatBar(
                            w.magSize === 0 ? '射程' : '装弾/射程',
                            m.rangeRatio,
                            w.magSize === 0 ? `∞ / ${m.rangeText}` : `${w.magSize}発`,
                            '#34d399',
                          )}
                        </div>

                        {/* Acquisition / Equip Action Footer */}
                        <div className="pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                          {isEquipped ? (
                            <>
                              <span className="text-[11px] text-emerald-300 font-medium">
                                枠{selectedSlot}に装備中
                              </span>
                              <span className="text-[11px] text-slate-500">
                                {acq.method === 'starter' ? '初期武装' : '解禁済み'}
                              </span>
                            </>
                          ) : isOwned ? (
                            <>
                              <span className="text-[11px] text-slate-400">
                                いつでも装備可能
                              </span>
                              <button
                                type="button"
                                onClick={() => onEquipWeapon(selectedSlot, w.id)}
                                className="min-h-[40px] px-5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer"
                              >
                                装備する
                              </button>
                            </>
                          ) : acq.method === 'purchase' ? (
                            freeWeaponUnlocks > 0 ? (
                              <>
                                <span className="text-[11px] text-slate-400 font-mono-num">
                                  通常: 鍛造鋼{acq.steelCost} / ダイヤ{acq.diamondCost}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onFreeUnlockWeapon(w)}
                                  className="min-h-[40px] px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  無料で解禁して装備 (残{freeWeaponUnlocks})
                                </button>
                              </>
                            ) : (
                              <>
                                <span className="text-[11px] text-slate-400">
                                  鍛造鋼またはダイヤで購入
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={!canBuySteel}
                                    onClick={() => onBuyWeapon(w, 'steel')}
                                    className={`min-h-[40px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold font-mono-num transition-colors whitespace-nowrap ${
                                      canBuySteel
                                        ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                                        : 'bg-slate-800/80 text-slate-500 border border-slate-700/70 cursor-not-allowed'
                                    }`}
                                  >
                                    <Anvil className="w-3.5 h-3.5" />
                                    <span>{acq.steelCost}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!canBuyDiamond}
                                    onClick={() => onBuyWeapon(w, 'diamonds')}
                                    className={`min-h-[40px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold font-mono-num transition-colors whitespace-nowrap ${
                                      canBuyDiamond
                                        ? 'bg-cyan-400 hover:bg-cyan-300 text-slate-950 cursor-pointer'
                                        : 'bg-slate-800/80 text-slate-500 border border-slate-700/70 cursor-not-allowed'
                                    }`}
                                  >
                                    <Gem className="w-3.5 h-3.5" />
                                    <span>{acq.diamondCost}</span>
                                  </button>
                                </div>
                              </>
                            )
                          ) : (
                            <>
                              <span className="text-[11px] text-amber-300/90">
                                ウェポンチェスト抽選で入手
                              </span>
                              <button
                                type="button"
                                onClick={() => setViewMode('chest')}
                                className="min-h-[40px] flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/60 text-amber-200 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <Package className="w-3.5 h-3.5" />
                                <span>チェストへ</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
