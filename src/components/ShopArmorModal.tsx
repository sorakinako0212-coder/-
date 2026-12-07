import React, { useMemo, useState } from 'react';
import {
  Anvil,
  Check,
  Cpu,
  Gem,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ArmorDef,
  ArmorLoadoutMap,
  ArmorSlotId,
  GadgetCategory,
  GadgetDef,
  GadgetLoadoutMap,
  GadgetSlotId,
  PlayerCurrency,
} from '../types/game';
import {
  ARMOR_BY_ID,
  ARMOR_SLOT_METADATA,
  computeArmorBonuses,
  getArmorsBySlot,
  STATUS_AILMENT_LABELS,
  STATUS_AILMENT_ORDER,
} from '../data/armors';
import { GADGETS, GADGET_BY_ID, GADGET_CATEGORY_META } from '../data/gadgets';
import { RANK_STYLES } from '../data/weapons';

interface ShopArmorModalProps {
  currency: PlayerCurrency;
  ownedArmorIds: string[];
  armorLoadout: ArmorLoadoutMap;
  onBuyAndEquipArmor: (armor: ArmorDef) => void;
  onEquipArmor: (slot: ArmorSlotId, armorId: string) => void;
  onUnequipArmor: (slot: ArmorSlotId) => void;
  ownedGadgetIds: string[];
  gadgetLoadout: GadgetLoadoutMap;
  onBuyAndEquipGadget: (gadget: GadgetDef, slot: GadgetSlotId) => void;
  onEquipGadget: (slot: GadgetSlotId, gadgetId: string) => void;
  onUnequipGadget: (slot: GadgetSlotId) => void;
  onClose: () => void;
  primaryButtonLabel: string;
}

type ShopTab = 'armor' | 'gadget';

export const ShopArmorModal: React.FC<ShopArmorModalProps> = ({
  currency,
  ownedArmorIds,
  armorLoadout,
  onBuyAndEquipArmor,
  onEquipArmor,
  onUnequipArmor,
  ownedGadgetIds,
  gadgetLoadout,
  onBuyAndEquipGadget,
  onEquipGadget,
  onUnequipGadget,
  onClose,
  primaryButtonLabel,
}) => {
  const [shopTab, setShopTab] = useState<ShopTab>('armor');
  const [selectedSlot, setSelectedSlot] = useState<ArmorSlotId>('head');
  const [activeGadgetSlot, setActiveGadgetSlot] = useState<GadgetSlotId>(1);
  const [selectedGadgetCat, setSelectedGadgetCat] = useState<GadgetCategory | 'all'>('all');

  const ownedSet = useMemo(() => new Set(ownedArmorIds), [ownedArmorIds]);
  const ownedGadgetSet = useMemo(() => new Set(ownedGadgetIds), [ownedGadgetIds]);

  const slotMeta =
    ARMOR_SLOT_METADATA.find((s) => s.slot === selectedSlot) || ARMOR_SLOT_METADATA[0];
  const candidates = useMemo(() => getArmorsBySlot(selectedSlot), [selectedSlot]);
  const equippedId = armorLoadout[selectedSlot];
  const totals = useMemo(() => computeArmorBonuses(armorLoadout), [armorLoadout]);

  const filteredGadgets = useMemo(() => {
    const list =
      selectedGadgetCat === 'all'
        ? GADGETS
        : GADGETS.filter((g) => g.category === selectedGadgetCat);
    return [...list].sort((a, b) => a.rank - b.rank || a.diamondCost - b.diamondCost);
  }, [selectedGadgetCat]);

  const totalDamagePct = Math.round((totals.damageMult - 1) * 100);
  const totalMovePct = Math.round((totals.moveSpeedMult - 1) * 100);
  const totalJumpPct = Math.round((totals.jumpMult - 1) * 100);
  const totalReloadPct = Math.round((totals.reloadSpeedMult - 1) * 100);

  const formatStatEntries = (armor: ArmorDef) => {
    const entries: { label: string; value: string; color: string }[] = [];
    if (armor.stats.damagePct) {
      entries.push({
        label: '武器攻撃力',
        value: `+${armor.stats.damagePct}%`,
        color: 'text-rose-300',
      });
    }
    if (armor.stats.moveSpeedPct) {
      entries.push({
        label: '移動速度',
        value: `+${armor.stats.moveSpeedPct}%`,
        color: 'text-sky-300',
      });
    }
    if (armor.stats.jumpPct) {
      entries.push({
        label: 'ジャンプ速度',
        value: `+${armor.stats.jumpPct}%`,
        color: 'text-emerald-300',
      });
    }
    if (armor.stats.reloadPct) {
      entries.push({
        label: 'リロード速度',
        value: `+${armor.stats.reloadPct}%`,
        color: 'text-amber-300',
      });
    }
    if (armor.stats.bonusHp) {
      entries.push({
        label: '最大HP',
        value: `+${armor.stats.bonusHp}`,
        color: 'text-emerald-200',
      });
    }
    if (armor.stats.bonusShield) {
      entries.push({
        label: '最大シールド',
        value: `+${armor.stats.bonusShield}`,
        color: 'text-cyan-300',
      });
    }
    if (armor.stats.statusImmunities && armor.stats.statusImmunities.length > 0) {
      entries.push({
        label: '無効化',
        value: armor.stats.statusImmunities.map((a) => STATUS_AILMENT_LABELS[a]).join('・'),
        color: 'text-teal-300',
      });
    }
    if (armor.stats.statusReductions) {
      const redParts = STATUS_AILMENT_ORDER.filter((a) => (armor.stats.statusReductions?.[a] ?? 0) > 0).map(
        (a) => `${STATUS_AILMENT_LABELS[a]}-${armor.stats.statusReductions![a]}%`,
      );
      if (redParts.length > 0) {
        entries.push({
          label: '耐性軽減',
          value: redParts.join(' / '),
          color: 'text-sky-300',
        });
      }
    }
    if (armor.stats.statusResistPct) {
      entries.push({
        label: '全異常耐性',
        value: `-${armor.stats.statusResistPct}%`,
        color: 'text-teal-200',
      });
    }
    if (armor.stats.doubleJump) {
      entries.push({
        label: '特殊機動',
        value: 'ダブルジャンプ解放',
        color: 'text-violet-300',
      });
    }
    return entries;
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-2 sm:p-4 md:p-8 bg-[#05080f]/88">
      <div className="w-full max-w-5xl max-h-[94dvh] flex flex-col rounded-xl bg-[#0d1422] border border-slate-700/80 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 px-4 sm:px-6 py-3 sm:py-4 [@media(max-height:520px)]:py-2 border-b border-slate-800 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-amber-400 shrink-0" />
                <h2 className="text-base sm:text-xl font-display font-bold text-white tracking-wide">
                  ショップ・装備編成
                </h2>
              </div>

              {/* Shop Category Switcher: Armor vs Gadgets */}
              <div className="flex items-center p-1 rounded-lg bg-[#080d17] border border-slate-700/80">
                <button
                  type="button"
                  onClick={() => setShopTab('armor')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                    shopTab === 'armor'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>アーマー (4部位)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShopTab('gadget')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                    shopTab === 'gadget'
                      ? 'bg-cyan-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5" />
                  <span>ガジェット (2枠)</span>
                </button>
              </div>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-1 hidden sm:block">
              戦闘報酬の【ダイヤ】【鍛造鋼】で部位別アーマーや戦術ガジェットを購入・装備できます。性能が高いほど価格も上がります。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* Currency Readout */}
            <div className="flex items-center gap-4 px-3.5 py-2 rounded-lg bg-[#090f1c] border border-slate-700/80 font-mono-num">
              <div className="flex items-center gap-1.5" title="ダイヤ">
                <Gem className="w-4 h-4 text-cyan-400 shrink-0" />
                <span className="text-[11px] text-slate-400 font-sans">ダイヤ</span>
                <span className="text-sm font-bold text-cyan-300">
                  {currency.diamonds.toLocaleString()}
                </span>
              </div>
              <span className="text-slate-700">|</span>
              <div className="flex items-center gap-1.5" title="鍛造鋼">
                <Anvil className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="text-[11px] text-slate-400 font-sans">鍛造鋼</span>
                <span className="text-sm font-bold text-amber-300">
                  {currency.steel.toLocaleString()}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] flex items-center gap-2 px-4 sm:px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{primaryButtonLabel}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              aria-label="閉じる"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {shopTab === 'armor' ? (
          <>
            {/* Active Total Armor Bonus Bar */}
            <div className="px-4 sm:px-6 py-2.5 [@media(max-height:520px)]:py-1.5 bg-[#090f1c] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
              <div className="flex items-center gap-1.5 text-slate-300 font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>現在の合計アーマー効果</span>
              </div>
              <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-x-5 gap-y-1 font-mono-num">
                <div>
                  <span className="text-slate-400 font-sans mr-1.5">攻撃力</span>
                  <span className={totalDamagePct > 0 ? 'text-rose-300 font-bold' : 'text-slate-500'}>
                    +{totalDamagePct}%
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-sans mr-1.5">移動速度</span>
                  <span className={totalMovePct > 0 ? 'text-sky-300 font-bold' : 'text-slate-500'}>
                    +{totalMovePct}%
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-sans mr-1.5">跳躍力</span>
                  <span className={totalJumpPct > 0 ? 'text-emerald-300 font-bold' : 'text-slate-500'}>
                    +{totalJumpPct}%
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-sans mr-1.5">装填</span>
                  <span className={totalReloadPct > 0 ? 'text-amber-300 font-bold' : 'text-slate-500'}>
                    +{totalReloadPct}%
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-sans mr-1.5">最大HP</span>
                  <span className={totals.bonusHp > 0 ? 'text-emerald-200 font-bold' : 'text-slate-500'}>
                    +{totals.bonusHp}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-sans mr-1.5">シールド</span>
                  <span className={totals.bonusShield > 0 ? 'text-cyan-300 font-bold' : 'text-slate-500'}>
                    +{totals.bonusShield}
                  </span>
                </div>
                {totals.statusImmunities.length > 0 && (
                  <div className="px-2 py-0.5 rounded bg-teal-950/70 border border-teal-400/60 text-teal-200 font-sans font-bold">
                    無効: {totals.statusImmunities.map((a) => STATUS_AILMENT_LABELS[a]).join('・')}
                  </div>
                )}
                {(() => {
                  const redEntries = STATUS_AILMENT_ORDER.filter(
                    (a) => totals.statusReductions[a] > 0 && totals.statusReductions[a] < 100,
                  );
                  if (redEntries.length === 0) return null;
                  const maxRed = Math.max(...redEntries.map((a) => totals.statusReductions[a]));
                  return (
                    <div
                      className="px-2 py-0.5 rounded bg-sky-950/70 border border-sky-400/60 text-sky-200 font-sans font-bold"
                      title={redEntries
                        .map((a) => `${STATUS_AILMENT_LABELS[a]}-${totals.statusReductions[a]}%`)
                        .join(' / ')}
                    >
                      状態異常軽減 最大-{maxRed}%
                    </div>
                  );
                })()}
                {totals.doubleJump && (
                  <div className="px-2 py-0.5 rounded bg-violet-950/70 border border-violet-400/60 text-violet-200 font-sans font-bold">
                    二段ジャンプ
                  </div>
                )}
              </div>
            </div>

            {/* Body: Slot Selector + Armor Catalog */}
            <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-[230px_1fr] lg:grid-cols-[260px_1fr] overflow-hidden">
              {/* Body Part Tabs */}
              <div className="border-b md:border-b-0 md:border-r border-slate-800 p-2 sm:p-3 flex md:flex-col gap-2 overflow-x-auto md:overflow-y-auto touch-pan-x md:touch-pan-y bg-[#0a101b] shrink-0 md:min-h-0">
                {ARMOR_SLOT_METADATA.map((meta) => {
                  const eqId = armorLoadout[meta.slot];
                  const eq = eqId ? ARMOR_BY_ID[eqId] : undefined;
                  const rank = eq ? RANK_STYLES[eq.rank] : null;
                  const isSelected = selectedSlot === meta.slot;

                  return (
                    <button
                      key={meta.slot}
                      type="button"
                      onClick={() => setSelectedSlot(meta.slot)}
                      className={`min-w-[152px] md:min-w-0 md:w-full text-left p-3 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                        isSelected
                          ? 'bg-slate-800/95 border-amber-400'
                          : 'bg-slate-900/60 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] mb-0.5">
                        <span className="font-bold text-amber-400 font-mono-num">
                          {meta.shortLabel}
                        </span>
                        {rank ? (
                          <span className="font-mono-num font-bold" style={{ color: rank.hex }}>
                            {rank.label}
                          </span>
                        ) : (
                          <span className="text-slate-500 font-mono-num">--</span>
                        )}
                      </div>
                      <div className="text-xs sm:text-sm font-semibold text-white truncate">
                        {eq ? eq.jpName : '未装備'}
                      </div>
                      <div className="text-[10px] sm:text-[11px] text-slate-400 truncate mt-0.5 hidden md:block">
                        {eq ? eq.traitLabel : meta.roleDesc}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right Panel: Armor Items */}
              <div className="flex-1 min-h-0 p-3.5 sm:p-5 overflow-y-auto touch-pan-y space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-800">
                  <div>
                    <h3 className="text-lg font-display font-bold text-white">
                      {slotMeta.title}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">{slotMeta.roleDesc}</p>
                  </div>
                  <span className="text-xs text-slate-400 font-mono-num">
                    ラインナップ: {candidates.length}種
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  {candidates.map((armor) => {
                    const rank = RANK_STYLES[armor.rank];
                    const isOwned = ownedSet.has(armor.id);
                    const isEquipped = armor.id === equippedId;
                    const canAfford =
                      currency.diamonds >= armor.diamondCost &&
                      currency.steel >= armor.steelCost;
                    const missingDiamonds = Math.max(0, armor.diamondCost - currency.diamonds);
                    const missingSteel = Math.max(0, armor.steelCost - currency.steel);
                    const statEntries = formatStatEntries(armor);

                    return (
                      <div
                        key={armor.id}
                        className={`p-4 rounded-xl border flex flex-col justify-between gap-3.5 transition-colors ${
                          isEquipped
                            ? 'bg-slate-800/90 border-2'
                            : 'bg-[#11192a] border-slate-800'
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
                            ) : null}
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <h4 className="text-base font-bold text-white">{armor.jpName}</h4>
                            <span className="text-[11px] font-mono-num text-slate-400">
                              {armor.name}
                            </span>
                          </div>

                          <div className="text-xs font-semibold text-amber-300 mt-1">
                            {armor.traitLabel}
                          </div>
                          <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                            {armor.description}
                          </p>

                          {/* Stat Bonus Breakdown */}
                          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 mt-3 pt-2.5 border-t border-slate-800/80 text-xs">
                            {statEntries.map((st) => (
                              <div
                                key={st.label}
                                className="flex items-center justify-between"
                              >
                                <span className="text-slate-400">{st.label}</span>
                                <span className={`font-mono-num font-bold ${st.color}`}>
                                  {st.value}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Price & Action Footer */}
                        <div className="pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5">
                          {!isOwned ? (
                            <div className="flex items-center gap-3 text-xs font-mono-num">
                              <span
                                className={`flex items-center gap-1 font-bold ${
                                  currency.diamonds >= armor.diamondCost
                                    ? 'text-cyan-300'
                                    : 'text-rose-400'
                                }`}
                              >
                                <Gem className="w-3.5 h-3.5" />
                                {armor.diamondCost}
                              </span>
                              <span
                                className={`flex items-center gap-1 font-bold ${
                                  currency.steel >= armor.steelCost
                                    ? 'text-amber-300'
                                    : 'text-rose-400'
                                }`}
                              >
                                <Anvil className="w-3.5 h-3.5" />
                                {armor.steelCost}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              {isEquipped ? '現在この部位に装備中' : 'いつでも装備可能'}
                            </span>
                          )}

                          {isEquipped ? (
                            <button
                              type="button"
                              onClick={() => onUnequipArmor(selectedSlot)}
                              className="min-h-[44px] px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                            >
                              装備を外す
                            </button>
                          ) : isOwned ? (
                            <button
                              type="button"
                              onClick={() => onEquipArmor(selectedSlot, armor.id)}
                              className="min-h-[44px] px-5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer"
                            >
                              装備する
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!canAfford}
                              onClick={() => onBuyAndEquipArmor(armor)}
                              className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                                canAfford
                                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                                  : 'bg-slate-800/80 text-slate-500 border border-slate-700/70 cursor-not-allowed'
                              }`}
                            >
                              {canAfford
                                ? '購入して装備'
                                : `不足 (${
                                    missingDiamonds > 0 ? `ダイヤ${missingDiamonds}` : ''
                                  }${
                                    missingDiamonds > 0 && missingSteel > 0 ? ' / ' : ''
                                  }${missingSteel > 0 ? `鍛造鋼${missingSteel}` : ''})`}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Active 2-Slot Gadget Loadout Selector Bar */}
            <div className="px-4 sm:px-6 py-2.5 [@media(max-height:520px)]:py-1.5 bg-[#090f1c] border-b border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2.5 shrink-0">
              {([1, 2] as GadgetSlotId[]).map((slot) => {
                const eqId = gadgetLoadout[slot];
                const eq = eqId ? GADGET_BY_ID[eqId] : undefined;
                const rank = eq ? RANK_STYLES[eq.rank] : null;
                const isSelected = activeGadgetSlot === slot;
                const keyHint = slot === 1 ? 'Q / G1' : 'E / G2';

                return (
                  <div
                    key={slot}
                    onClick={() => setActiveGadgetSlot(slot)}
                    className={`flex items-center justify-between gap-2 px-3.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-slate-800/90 border-cyan-400'
                        : 'bg-slate-900/70 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="font-mono-num font-bold text-cyan-300">
                          ガジェット枠 {slot} [{keyHint}]
                        </span>
                        {isSelected && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-bold">
                            編集中
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white truncate mt-0.5">
                        {eq ? (
                          <>
                            <span style={{ color: rank?.hex }}>{rank?.label}</span>
                            <span className="truncate">{eq.jpName}</span>
                            <span className="text-[10px] font-mono-num text-slate-400 shrink-0">
                              CT {eq.cooldown}s
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-500">未装備（下の一覧から購入・セット）</span>
                        )}
                      </div>
                    </div>
                    {eq && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUnequipGadget(slot);
                        }}
                        className="px-2.5 py-1.5 rounded bg-slate-900 hover:bg-slate-700 border border-slate-700 text-[11px] text-slate-300 font-semibold shrink-0 cursor-pointer"
                      >
                        外す
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Body: Gadget Category Filter + Gadget Cards */}
            <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-[230px_1fr] lg:grid-cols-[260px_1fr] overflow-hidden">
              {/* Left Category Rail */}
              <div className="border-b md:border-b-0 md:border-r border-slate-800 p-2 sm:p-3 flex md:flex-col gap-2 overflow-x-auto md:overflow-y-auto touch-pan-x md:touch-pan-y bg-[#0a101b] shrink-0 md:min-h-0">
                <button
                  type="button"
                  onClick={() => setSelectedGadgetCat('all')}
                  className={`min-w-[136px] md:min-w-0 md:w-full text-left p-3 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                    selectedGadgetCat === 'all'
                      ? 'bg-slate-800/95 border-cyan-400'
                      : 'bg-slate-900/60 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] mb-0.5">
                    <span className="font-bold text-cyan-400">ALL GADGETS</span>
                    <span className="font-mono-num text-slate-400">{GADGETS.length}種</span>
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-white">すべて表示</div>
                </button>

                {GADGET_CATEGORY_META.map((cat) => {
                  const isSelected = selectedGadgetCat === cat.category;
                  const count = GADGETS.filter((g) => g.category === cat.category).length;
                  return (
                    <button
                      key={cat.category}
                      type="button"
                      onClick={() => setSelectedGadgetCat(cat.category)}
                      className={`min-w-[148px] md:min-w-0 md:w-full text-left p-3 rounded-lg border transition-colors cursor-pointer shrink-0 ${
                        isSelected
                          ? 'bg-slate-800/95 border-cyan-400'
                          : 'bg-slate-900/60 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] mb-0.5">
                        <span className="font-bold text-cyan-300">{cat.label}</span>
                        <span className="font-mono-num text-slate-400">{count}種</span>
                      </div>
                      <div className="text-[10px] sm:text-[11px] text-slate-400 truncate hidden md:block">
                        {cat.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right Panel: Gadget Cards */}
              <div className="flex-1 min-h-0 p-3.5 sm:p-5 overflow-y-auto touch-pan-y space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-800">
                  <div>
                    <h3 className="text-lg font-display font-bold text-white">
                      {selectedGadgetCat === 'all'
                        ? '全戦術ガジェット一覧'
                        : GADGET_CATEGORY_META.find((c) => c.category === selectedGadgetCat)?.label}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      戦闘中に【Q / E】キーまたはタッチボタン【G1 / G2】で即座に発動できます（枠{activeGadgetSlot}へセット中）
                    </p>
                  </div>
                  <span className="text-xs text-slate-400 font-mono-num">
                    表示中: {filteredGadgets.length}種
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  {filteredGadgets.map((gadget) => {
                    const rank = RANK_STYLES[gadget.rank];
                    const isOwned = ownedGadgetSet.has(gadget.id);
                    const equippedInSlot1 = gadgetLoadout[1] === gadget.id;
                    const equippedInSlot2 = gadgetLoadout[2] === gadget.id;
                    const isEquippedInSelected = gadgetLoadout[activeGadgetSlot] === gadget.id;
                    const canAfford =
                      currency.diamonds >= gadget.diamondCost &&
                      currency.steel >= gadget.steelCost;
                    const missingDiamonds = Math.max(0, gadget.diamondCost - currency.diamonds);
                    const missingSteel = Math.max(0, gadget.steelCost - currency.steel);
                    const catLabel =
                      GADGET_CATEGORY_META.find((c) => c.category === gadget.category)?.label ?? '';

                    return (
                      <div
                        key={gadget.id}
                        className={`p-4 rounded-xl border flex flex-col justify-between gap-3.5 transition-colors ${
                          isEquippedInSelected
                            ? 'bg-slate-800/90 border-2'
                            : 'bg-[#11192a] border-slate-800'
                        }`}
                        style={{
                          borderColor: isEquippedInSelected ? rank.hex : undefined,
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
                              <span className="text-[10px] text-slate-400 font-normal">
                                · {catLabel}
                              </span>
                            </div>
                            {equippedInSlot1 || equippedInSlot2 ? (
                              <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                                <Check className="w-3.5 h-3.5" />
                                <span>枠{equippedInSlot1 ? 1 : 2} 装備中</span>
                              </span>
                            ) : isOwned ? (
                              <span className="text-[11px] font-semibold text-sky-400">
                                所持済み
                              </span>
                            ) : null}
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <h4 className="text-base font-bold text-white">{gadget.jpName}</h4>
                            <span className="text-[11px] font-mono-num text-slate-400">
                              {gadget.name}
                            </span>
                          </div>

                          <div className="text-xs font-semibold text-cyan-300 mt-1">
                            {gadget.traitLabel}
                          </div>
                          <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                            {gadget.description}
                          </p>

                          {/* Specs Breakdown */}
                          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 mt-3 pt-2.5 border-t border-slate-800/80 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="text-slate-400">クールタイム</span>
                              <span className="font-mono-num font-bold text-amber-300">
                                {gadget.cooldown}秒
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-slate-400">持続時間</span>
                              <span className="font-mono-num font-bold text-sky-300">
                                {gadget.duration > 0 ? `${gadget.duration}秒` : '即時発動'}
                              </span>
                            </div>
                            {gadget.damage > 0 && (
                              <div className="flex items-center justify-between">
                                <span className="text-slate-400">威力</span>
                                <span className="font-mono-num font-bold text-rose-300">
                                  {gadget.damage}
                                </span>
                              </div>
                            )}
                            <div className="flex items-center justify-between">
                              <span className="text-slate-400">有効範囲 / 規模</span>
                              <span className="font-mono-num font-bold text-emerald-300">
                                {gadget.radius > 0 ? `${gadget.radius}m` : '自己強化'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Price & Action Footer */}
                        <div className="pt-2.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5">
                          {!isOwned ? (
                            <div className="flex items-center gap-3 text-xs font-mono-num">
                              <span
                                className={`flex items-center gap-1 font-bold ${
                                  currency.diamonds >= gadget.diamondCost
                                    ? 'text-cyan-300'
                                    : 'text-rose-400'
                                }`}
                              >
                                <Gem className="w-3.5 h-3.5" />
                                {gadget.diamondCost}
                              </span>
                              <span
                                className={`flex items-center gap-1 font-bold ${
                                  currency.steel >= gadget.steelCost
                                    ? 'text-amber-300'
                                    : 'text-rose-400'
                                }`}
                              >
                                <Anvil className="w-3.5 h-3.5" />
                                {gadget.steelCost}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              {isEquippedInSelected
                                ? `現在枠${activeGadgetSlot}にセット中`
                                : '任意の枠へセット可能'}
                            </span>
                          )}

                          {isEquippedInSelected ? (
                            <button
                              type="button"
                              onClick={() => onUnequipGadget(activeGadgetSlot)}
                              className="min-h-[44px] px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                            >
                              枠{activeGadgetSlot}から外す
                            </button>
                          ) : isOwned ? (
                            <button
                              type="button"
                              onClick={() => onEquipGadget(activeGadgetSlot, gadget.id)}
                              className="min-h-[44px] px-5 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold transition-colors cursor-pointer"
                            >
                              枠{activeGadgetSlot}に装備
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!canAfford}
                              onClick={() => onBuyAndEquipGadget(gadget, activeGadgetSlot)}
                              className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                                canAfford
                                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                                  : 'bg-slate-800/80 text-slate-500 border border-slate-700/70 cursor-not-allowed'
                              }`}
                            >
                              {canAfford
                                ? `購入して枠${activeGadgetSlot}へ`
                                : `不足 (${
                                    missingDiamonds > 0 ? `ダイヤ${missingDiamonds}` : ''
                                  }${
                                    missingDiamonds > 0 && missingSteel > 0 ? ' / ' : ''
                                  }${missingSteel > 0 ? `鍛造鋼${missingSteel}` : ''})`}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

