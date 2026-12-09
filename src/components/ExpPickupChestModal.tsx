import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Gem,
  Lock,
  Package,
  Sparkles,
  Star,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import {
  APEX_CHEST_WEAPON_IDS,
  EXP_CHEST_COST,
  EXP_PICKUP_SLOTS,
  EXP_REWARD_DEFEAT,
  EXP_REWARD_VICTORY,
  PICKUP_ELIGIBLE_WEAPONS,
  RANK_STYLES,
  WEAPON_BY_ID,
  getWeaponAcquisition,
} from '../data/weapons';
import {
  LoadoutMap,
  PlayerCurrency,
  WeaponChestReward,
  WeaponDef,
  WeaponRank,
  WeaponSlotId,
} from '../types/game';

interface ExpPickupChestModalProps {
  currency: PlayerCurrency;
  ownedWeaponIds: string[];
  loadout: LoadoutMap;
  pickupWeaponIds: string[];
  onChangePickupWeapons: (nextIds: string[]) => void;
  onOpenExpChest: () => WeaponChestReward | null;
  onEquipWeapon: (slot: WeaponSlotId, weaponId: string) => void;
  onClose: () => void;
}

export const ExpPickupChestModal: React.FC<ExpPickupChestModalProps> = ({
  currency,
  ownedWeaponIds,
  loadout,
  pickupWeaponIds,
  onChangePickupWeapons,
  onOpenExpChest,
  onEquipWeapon,
  onClose,
}) => {
  const [slotFilter, setSlotFilter] = useState<WeaponSlotId | 'all'>('all');
  const [rankFilter, setRankFilter] = useState<WeaponRank | 'all'>('all');
  const [showOwnedToo, setShowOwnedToo] = useState(false);
  const [isOpening, setIsOpening] = useState(false);
  const [rollingName, setRollingName] = useState('');
  const [lastReward, setLastReward] = useState<WeaponChestReward | null>(null);

  const rollIntervalRef = useRef<number | null>(null);
  const rollTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rollIntervalRef.current !== null) window.clearInterval(rollIntervalRef.current);
      if (rollTimeoutRef.current !== null) window.clearTimeout(rollTimeoutRef.current);
    };
  }, []);

  const ownedSet = useMemo(() => new Set(ownedWeaponIds), [ownedWeaponIds]);
  const unownedEligible = useMemo(
    () => PICKUP_ELIGIBLE_WEAPONS.filter((w) => !ownedSet.has(w.id)),
    [ownedSet],
  );

  // Selected pickup weapons in order (including if one was just won so we can show status)
  const selectedSlots = useMemo(() => {
    return Array.from({ length: EXP_PICKUP_SLOTS }, (_, idx) => {
      const id = pickupWeaponIds[idx];
      const weapon = id ? WEAPON_BY_ID[id] ?? null : null;
      const isOwned = weapon ? ownedSet.has(weapon.id) : false;
      return { index: idx, weapon, isOwned };
    });
  }, [pickupWeaponIds, ownedSet]);

  const validUnownedPickups = useMemo(
    () =>
      pickupWeaponIds
        .map((id) => WEAPON_BY_ID[id])
        .filter((w): w is WeaponDef => Boolean(w) && !ownedSet.has(w.id)),
    [pickupWeaponIds, ownedSet],
  );

  const requiredPickups = Math.min(EXP_PICKUP_SLOTS, unownedEligible.length);
  const hasRequiredPickups =
    unownedEligible.length === 0 || validUnownedPickups.length >= requiredPickups;
  const hasEnoughExp = currency.exp >= EXP_CHEST_COST;
  const canPull = !isOpening && hasEnoughExp && hasRequiredPickups;

  const filteredCatalog = useMemo(() => {
    return PICKUP_ELIGIBLE_WEAPONS.filter((w) => {
      if (!showOwnedToo && ownedSet.has(w.id)) return false;
      if (slotFilter !== 'all' && w.slot !== slotFilter) return false;
      if (rankFilter !== 'all' && w.rank !== rankFilter) return false;
      return true;
    }).sort((a, b) => b.rank - a.rank || a.slot - b.slot);
  }, [showOwnedToo, ownedSet, slotFilter, rankFilter]);

  const handleToggleWeapon = (weapon: WeaponDef) => {
    if (ownedSet.has(weapon.id)) return;
    // Strip already-owned entries first so swapping out won weapons is seamless
    const activeIds = pickupWeaponIds.filter((id) => !ownedSet.has(id));
    if (activeIds.includes(weapon.id)) {
      onChangePickupWeapons(activeIds.filter((id) => id !== weapon.id));
      return;
    }
    if (activeIds.length >= EXP_PICKUP_SLOTS) {
      // Replace the oldest pickup slot so user can swap quickly without extra clicks
      onChangePickupWeapons([...activeIds.slice(1), weapon.id]);
      return;
    }
    onChangePickupWeapons([...activeIds, weapon.id]);
  };

  const handleRemovePickupSlot = (weaponId: string) => {
    onChangePickupWeapons(pickupWeaponIds.filter((id) => id !== weaponId && !ownedSet.has(id)));
  };

  const handlePull = () => {
    if (!canPull) return;
    const previewLabels: string[] = [
      ...validUnownedPickups.map((w) => `★PICKUP ${w.jpName}`),
      ...unownedEligible
        .filter((w) => !validUnownedPickups.some((p) => p.id === w.id))
        .slice(0, 6)
        .map((w) => w.jpName),
      'ダイヤ 補給パック',
      'ウェポンクーポン',
    ];

    const reward = onOpenExpChest();
    if (!reward) return;

    const fallbackLabel =
      reward.kind === 'weapon'
        ? reward.weapon.jpName
        : reward.kind === 'diamonds'
        ? `ダイヤ ×${reward.amount}`
        : reward.kind === 'coupons'
        ? `ウェポンクーポン ×${reward.amount}`
        : `鍛造鋼 ×${reward.amount}`;

    setLastReward(null);
    setIsOpening(true);
    let tick = 0;
    setRollingName(previewLabels[0] ?? fallbackLabel);

    if (rollIntervalRef.current !== null) window.clearInterval(rollIntervalRef.current);
    if (rollTimeoutRef.current !== null) window.clearTimeout(rollTimeoutRef.current);

    rollIntervalRef.current = window.setInterval(() => {
      tick++;
      setRollingName(previewLabels[tick % previewLabels.length] ?? fallbackLabel);
    }, 65);

    rollTimeoutRef.current = window.setTimeout(() => {
      if (rollIntervalRef.current !== null) {
        window.clearInterval(rollIntervalRef.current);
        rollIntervalRef.current = null;
      }
      rollTimeoutRef.current = null;
      setIsOpening(false);
      setRollingName('');
      setLastReward(reward);
    }, 580);
  };

  const expProgressPct = Math.min(100, Math.round((currency.exp / EXP_CHEST_COST) * 100));
  const pullCount = Math.floor(currency.exp / EXP_CHEST_COST);
  const perPickupPct =
    validUnownedPickups.length > 0 ? Math.round(60 / validUnownedPickups.length) : 0;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4 md:p-8 bg-[#05080f]/88">
      <div className="w-full max-w-5xl max-h-[94dvh] flex flex-col rounded-xl bg-[#0d1422] border border-violet-500/50 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-800 bg-[#0a101b] shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-violet-400 shrink-0" />
              <h2 className="text-base sm:text-xl font-display font-bold text-white tracking-wide">
                EXP ピックアップウェポンチェスト
              </h2>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
              チーム戦・デスマッチで獲得したEXP（勝利+{EXP_REWARD_VICTORY} / 敗北+{EXP_REWARD_DEFEAT}）を{EXP_CHEST_COST}消費し、選んだ3武器を高確率で排出します。
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="px-3.5 py-2 rounded-lg bg-[#090f1c] border border-violet-500/45 font-mono-num">
              <div className="text-[10px] text-slate-400 leading-none mb-1">所持 EXP</div>
              <div className="flex items-baseline gap-1.5">
                <span
                  className={`text-sm sm:text-base font-bold ${
                    hasEnoughExp ? 'text-violet-300' : 'text-slate-200'
                  }`}
                >
                  {currency.exp.toLocaleString()}
                </span>
                <span className="text-xs text-slate-500">/ {EXP_CHEST_COST}</span>
                {pullCount > 0 && (
                  <span className="ml-1 text-[11px] font-bold text-amber-300">
                    ({pullCount}回開封可)
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              aria-label="閉じる"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto touch-pan-y p-4 sm:p-6 space-y-5">
          {/* Top Console: 3 Pickup Slots + Pull Action */}
          <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-4">
            {/* 3 Selected Pickup Weapons */}
            <div className="p-4 sm:p-5 rounded-xl bg-[#11192a] border border-slate-700/80 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm sm:text-base font-display font-bold text-white flex items-center gap-2">
                    <Star className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>ピックアップ設定枠（最大{EXP_PICKUP_SLOTS}種）</span>
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    下のリストから未所持の武器を3つ選択すると、合計60%の高確率で排出対象になります。
                  </p>
                </div>
                <span className="text-xs font-mono-num font-bold text-violet-300">
                  {validUnownedPickups.length} / {requiredPickups} 選択中
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {selectedSlots.map(({ index, weapon, isOwned }) => {
                  if (!weapon) {
                    return (
                      <div
                        key={`empty-${index}`}
                        className="p-3 rounded-lg border border-dashed border-slate-700 bg-[#090f1c]/70 flex flex-col items-center justify-center text-center min-h-[92px]"
                      >
                        <div className="text-[11px] font-mono-num text-slate-500 font-bold">
                          PICKUP {index + 1}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1">
                          下の武器一覧から選択
                        </div>
                      </div>
                    );
                  }

                  const rank = RANK_STYLES[weapon.rank];
                  return (
                    <div
                      key={weapon.id}
                      className={`p-3 rounded-lg border flex flex-col justify-between gap-2 min-h-[92px] ${
                        isOwned
                          ? 'bg-emerald-950/30 border-emerald-500/50'
                          : 'bg-[#090f1c] border-violet-400/55'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[10px] font-mono-num font-bold">
                            <span style={{ color: rank.hex }}>{rank.label}</span>
                            <span className="text-sky-400">枠{weapon.slot}</span>
                            {!isOwned && (
                              <span className="text-violet-300">({perPickupPct}%)</span>
                            )}
                          </div>
                          <div className="text-xs font-bold text-white truncate mt-0.5">
                            {weapon.jpName}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemovePickupSlot(weapon.id)}
                          className="p-1 rounded bg-slate-800/80 hover:bg-rose-900/60 text-slate-400 hover:text-rose-200 transition-colors cursor-pointer shrink-0"
                          title="ピックアップから外す"
                          aria-label={`${weapon.jpName}をピックアップから外す`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="text-[10px] truncate">
                        {isOwned ? (
                          <span className="text-emerald-300 font-bold">
                            獲得済み（他の未所持武器を選択してください）
                          </span>
                        ) : (
                          <span className="text-slate-400">{weapon.traitLabel}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* EXP Progress + Pull Console */}
            <div className="p-4 sm:p-5 rounded-xl bg-[#11192a] border border-violet-400/50 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-mono-num">
                  <span className="text-slate-300 font-semibold">EXP ゲージ</span>
                  <span className={hasEnoughExp ? 'text-violet-300 font-bold' : 'text-slate-300'}>
                    {currency.exp.toLocaleString()} / {EXP_CHEST_COST}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[#090f1c] border border-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      hasEnoughExp
                        ? 'bg-gradient-to-r from-violet-500 via-fuchsia-400 to-amber-400'
                        : 'bg-violet-500'
                    }`}
                    style={{ width: `${expProgressPct}%` }}
                  />
                </div>
                <div className="text-[11px] text-slate-300 space-y-1 pt-1">
                  {unownedEligible.length > 0 ? (
                    <>
                      <div className="flex items-center justify-between font-mono-num">
                        <span className="text-violet-300 font-semibold">
                          選択ピックアップ ({requiredPickups}種)
                        </span>
                        <span className="text-white font-bold">60%（各{perPickupPct}%）</span>
                      </div>
                      <div className="flex items-center justify-between font-mono-num">
                        <span className="text-slate-300">その他未所持武器</span>
                        <span className="text-slate-200 font-bold">15%</span>
                      </div>
                      <div className="flex items-center justify-between font-mono-num">
                        <span className="text-slate-400">ダイヤ / クーポン補給</span>
                        <span className="text-slate-300 font-bold">25%</span>
                      </div>
                    </>
                  ) : (
                    <div className="text-emerald-300 font-semibold">
                      全武器コンプリート済み！ダイヤ(25〜40)またはクーポン(35〜55)が排出されます。
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={!canPull}
                onClick={handlePull}
                className={`w-full min-h-[48px] px-4 py-2.5 rounded-lg font-bold text-sm transition-colors flex items-center justify-center gap-2 whitespace-nowrap ${
                  isOpening
                    ? 'bg-violet-500/70 text-white cursor-wait'
                    : canPull
                    ? 'bg-gradient-to-r from-violet-500 to-amber-500 hover:from-violet-400 hover:to-amber-400 text-slate-950 cursor-pointer shadow-lg shadow-violet-500/25'
                    : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                }`}
              >
                <Package className="w-4 h-4 shrink-0" />
                <span>
                  {isOpening
                    ? 'ピックアップチェスト開封中...'
                    : !hasEnoughExp
                    ? `EXP不足 (あと ${EXP_CHEST_COST - currency.exp} EXP)`
                    : !hasRequiredPickups
                    ? `ピックアップ武器をあと ${requiredPickups - validUnownedPickups.length} つ選択`
                    : `ピックアップチェストを引く (EXP ${EXP_CHEST_COST})`}
                </span>
              </button>
            </div>
          </div>

          {/* Rolling / Result Showcase */}
          {(isOpening || lastReward) && (
            <div className="p-4 sm:p-5 rounded-xl bg-[#090f1c] border border-violet-400/75">
              {isOpening ? (
                <div className="py-5 flex flex-col items-center justify-center gap-2 text-center">
                  <div className="text-xs font-semibold tracking-wider text-violet-300">
                    EXP ピックアップ高確率抽選中
                  </div>
                  <div className="text-xl sm:text-2xl font-display font-bold text-white">
                    {rollingName}
                  </div>
                </div>
              ) : lastReward?.kind === 'weapon' ? (
                (() => {
                  const won = lastReward.weapon;
                  const rank = RANK_STYLES[won.rank];
                  const isEquipped = loadout[won.slot] === won.id;
                  return (
                    <div className="flex flex-col md:flex-row items-stretch justify-between gap-4">
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold">
                          <span className="flex items-center gap-1.5 text-violet-300">
                            <Sparkles className="w-4 h-4 text-amber-400" />
                            <span>
                              {lastReward.isPickup
                                ? 'PICKUP武器 大当たり獲得！'
                                : 'EXPチェストから武器を獲得！'}
                            </span>
                          </span>
                          <span className="font-mono-num" style={{ color: rank.hex }}>
                            {rank.stars} {rank.label} {rank.tierName}
                          </span>
                          <span className="font-mono-num text-sky-400">枠{won.slot}</span>
                        </div>
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          <h4 className="text-xl font-display font-bold text-white">
                            {won.jpName}
                          </h4>
                          <span className="text-xs font-mono-num text-slate-400">{won.name}</span>
                        </div>
                        <div className="text-xs font-semibold text-sky-300">
                          特性: {won.traitLabel}
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">{won.description}</p>
                      </div>

                      <div className="flex flex-col justify-center gap-2 shrink-0 md:min-w-[200px]">
                        {isEquipped ? (
                          <div className="min-h-[42px] px-4 py-2 rounded-lg bg-emerald-950/60 border border-emerald-500/60 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5">
                            <Check className="w-4 h-4" />
                            <span>枠{won.slot}に装備済み</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onEquipWeapon(won.slot, won.id)}
                            className="min-h-[42px] px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
                          >
                            枠{won.slot}に今すぐ装備
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()
              ) : lastReward?.kind === 'diamonds' ? (
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-cyan-950/60 border border-cyan-400/60 flex items-center justify-center shrink-0">
                    <Gem className="w-6 h-6 text-cyan-300" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-cyan-300">補給ドロップ：ダイヤ獲得</div>
                    <div className="text-xl font-display font-bold text-white font-mono-num">
                      +{lastReward.amount} ダイヤ
                    </div>
                  </div>
                </div>
              ) : lastReward?.kind === 'coupons' ? (
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-emerald-950/60 border border-emerald-400/60 flex items-center justify-center shrink-0">
                    <Ticket className="w-6 h-6 text-emerald-300" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-emerald-300">
                      補給ドロップ：ウェポンクーポン獲得
                    </div>
                    <div className="text-xl font-display font-bold text-white font-mono-num">
                      +{lastReward.amount} 枚
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* Pickup Candidate Catalog */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-slate-800">
              <div>
                <h3 className="text-sm sm:text-base font-display font-bold text-white">
                  ピックアップ候補武器（{filteredCatalog.length}種表示）
                </h3>
                <p className="text-[11px] text-slate-400">
                  欲しい未所持武器を3つクリックしてピックアップに指定してください。
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Slot filter */}
                <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#080d17] border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSlotFilter('all')}
                    className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                      slotFilter === 'all'
                        ? 'bg-violet-500 text-white font-bold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    全枠
                  </button>
                  {([1, 2, 3, 4, 5, 6] as WeaponSlotId[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSlotFilter(s)}
                      className={`px-2 py-1 rounded text-[11px] font-mono-num font-semibold transition-colors cursor-pointer ${
                        slotFilter === s
                          ? 'bg-violet-500 text-white font-bold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      枠{s}
                    </button>
                  ))}
                </div>

                {/* Rank filter */}
                <div className="flex items-center gap-1 p-1 rounded-lg bg-[#080d17] border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setRankFilter('all')}
                    className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                      rankFilter === 'all'
                        ? 'bg-amber-400 text-slate-950 font-bold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    全☆
                  </button>
                  {([5, 4, 3, 2] as WeaponRank[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRankFilter(r)}
                      className={`px-2 py-1 rounded text-[11px] font-mono-num font-semibold transition-colors cursor-pointer ${
                        rankFilter === r
                          ? 'bg-amber-400 text-slate-950 font-bold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      ☆{r}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowOwnedToo((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                    showOwnedToo
                      ? 'bg-slate-800 border-sky-400/60 text-sky-300'
                      : 'bg-[#080d17] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {showOwnedToo ? '所持済みも表示中' : '未所持のみ表示'}
                </button>
              </div>
            </div>

            {filteredCatalog.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400 bg-[#0a101b] rounded-xl border border-slate-800">
                条件に一致する武器がありません。フィルターを切り替えてください。
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {filteredCatalog.map((w) => {
                  const rank = RANK_STYLES[w.rank];
                  const isOwned = ownedSet.has(w.id);
                  const pickupIdx = validUnownedPickups.findIndex((p) => p.id === w.id);
                  const isSelected = pickupIdx !== -1;
                  const acq = getWeaponAcquisition(w.id);
                  const isApex = APEX_CHEST_WEAPON_IDS.has(w.id);

                  return (
                    <button
                      key={w.id}
                      type="button"
                      disabled={isOwned}
                      onClick={() => handleToggleWeapon(w)}
                      className={`p-3 rounded-xl border text-left transition-colors flex flex-col justify-between gap-2 ${
                        isOwned
                          ? 'bg-[#0b1019]/70 border-slate-800/70 opacity-60 cursor-not-allowed'
                          : isSelected
                          ? 'bg-violet-950/45 border-violet-400 shadow-md shadow-violet-500/15 cursor-pointer'
                          : 'bg-[#0b111d] border-slate-800 hover:border-violet-400/50 cursor-pointer'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                          <span className="font-mono-num font-bold" style={{ color: rank.hex }}>
                            {rank.label} · 枠{w.slot}
                          </span>
                          {isSelected ? (
                            <span className="flex items-center gap-1 text-violet-300 font-bold font-mono-num">
                              <Check className="w-3.5 h-3.5" />
                              <span>PICKUP #{pickupIdx + 1}</span>
                            </span>
                          ) : isOwned ? (
                            <span className="text-emerald-400 font-semibold">所持済み</span>
                          ) : acq.method === 'chest' ? (
                            <span className="flex items-center gap-1 text-amber-300/90 font-semibold">
                              <Lock className="w-3 h-3" />
                              <span>{isApex ? '最上位☆5' : 'チェスト限定'}</span>
                            </span>
                          ) : (
                            <span className="text-sky-300/90 font-semibold">ショップ枠</span>
                          )}
                        </div>
                        <div className="text-sm font-bold text-white truncate">{w.jpName}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                          {w.traitLabel}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
