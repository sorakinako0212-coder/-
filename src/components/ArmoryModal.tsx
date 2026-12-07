import React, { useState } from 'react';
import { Check, ShieldCheck, X } from 'lucide-react';
import { LoadoutMap, WeaponDef, WeaponSlotId } from '../types/game';
import {
  computeWeaponSetBonuses,
  CROW_MOMENTUM_SET_IDS,
  CYAN_SPIRITS_SET_IDS,
  FATAL_ERROR_SET_IDS,
  getWeaponsBySlot,
  PROTOTYPE_SERIES_SET_IDS,
  RANK_STYLES,
  SAKURA_RESIST_SET_IDS,
  SLOT_METADATA,
  WEAPON_BY_ID,
} from '../data/weapons';

interface ArmoryModalProps {
  loadout: LoadoutMap;
  onEquipWeapon: (slot: WeaponSlotId, weaponId: string) => void;
  onClose: () => void;
  primaryButtonLabel: string;
}

export const ArmoryModal: React.FC<ArmoryModalProps> = ({
  loadout,
  onEquipWeapon,
  onClose,
  primaryButtonLabel,
}) => {
  const [selectedSlot, setSelectedSlot] = useState<WeaponSlotId>(1);
  const slotMeta = SLOT_METADATA[selectedSlot - 1];
  const candidates = getWeaponsBySlot(selectedSlot);
  const equippedId = loadout[selectedSlot];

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
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 sm:py-4 [@media(max-height:520px)]:py-2 border-b border-slate-800 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base sm:text-xl font-display font-bold text-white tracking-wide">
              6枠 武装ロードアウト編成
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 hidden sm:block">
              各部門（枠1〜枠6）に装備する武器を選択してください。☆1〜☆5でランク・希少度を確認できます。
            </p>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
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

        {/* Active Weapon Set Bonuses Banner */}
        {(() => {
          const eqIds = Object.values(loadout);
          const ownedSet = new Set(eqIds);
          const sets = computeWeaponSetBonuses(eqIds);
          const sakuraCount = SAKURA_RESIST_SET_IDS.filter((id) => ownedSet.has(id)).length;
          const crowCount = CROW_MOMENTUM_SET_IDS.filter((id) => ownedSet.has(id)).length;
          const protoCount = PROTOTYPE_SERIES_SET_IDS.filter((id) => ownedSet.has(id)).length;
          const cyanCount = CYAN_SPIRITS_SET_IDS.filter((id) => ownedSet.has(id)).length;
          const fatalCount = FATAL_ERROR_SET_IDS.filter((id) => ownedSet.has(id)).length;
          return (
            <div className="px-4 sm:px-6 py-2 bg-[#090e18] border-b border-slate-800/90 flex flex-wrap items-center gap-2 text-[11px] shrink-0">
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
                  sets.sakuraResist
                    ? 'bg-rose-950/60 border-rose-400/80 text-rose-200 font-bold'
                    : 'bg-slate-900/70 border-slate-800 text-slate-400'
                }`}
              >
                <span className="font-mono-num">[{sakuraCount}/3]</span>
                <span>合体双剣＋《黒桜・再生》＋《赫桜・破壊》: 帯電が状態異常軽減を貫通(最低2秒保証) & リロード後5s 敵エイムアシスト完全無視</span>
              </div>
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
                  sets.crowMomentum
                    ? 'bg-violet-950/60 border-violet-400/80 text-violet-200 font-bold'
                    : 'bg-slate-900/70 border-slate-800 text-slate-400'
                }`}
              >
                <span className="font-mono-num">[{crowCount}/3]</span>
                <span>クロウ・ナイトメア＋宵闇の黒鴉＋チェックメイト: キル後10s 移動速度UP & 被ダメ軽減</span>
              </div>
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
                  sets.prototypeResonance
                    ? 'bg-pink-950/60 border-pink-400/80 text-pink-200 font-bold'
                    : 'bg-slate-900/70 border-slate-800 text-slate-400'
                }`}
              >
                <span className="font-mono-num">[{protoCount}/3]</span>
                <span>プロトタイプ・KQ:H4R_U＋スプリング＋DLXXXVI: ガード時間+1秒 & 防いだ攻撃の100%ダメージ反射</span>
              </div>
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
                  sets.cyanSpirits
                    ? 'bg-cyan-950/60 border-cyan-400/80 text-cyan-200 font-bold'
                    : 'bg-slate-900/70 border-slate-800 text-slate-400'
                }`}
              >
                <span className="font-mono-num">[{cyanCount}/3]</span>
                <span>《シアン・スピリッツ》蒼精3種: 最大シールド+50 / 装填+45% / ダッシュCT短縮 & キル時HP30・盾50回復＋6s速度+25%・攻撃+20%</span>
              </div>
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border ${
                  sets.fatalError
                    ? 'bg-blue-950/80 border-blue-500/90 text-blue-100 font-bold shadow-[0_0_12px_rgba(37,99,235,0.4)]'
                    : 'bg-slate-900/70 border-slate-800 text-slate-400'
                }`}
              >
                <span className="font-mono-num">[{fatalCount}/3]</span>
                <span>「致命的なエラー」デッドリー・アクセス＋リーサル・ドローン＋フェイタル・ディザスター: 格上☆武器の敵へ攻撃時HP・盾大回復＆ダメージカット盾付与 / ガード中減速半減</span>
              </div>
            </div>
          );
        })()}

        {/* Body: Mobile horizontal tabs / Desktop sidebar + Weapon Cards */}
        <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-[240px_1fr] lg:grid-cols-[270px_1fr] overflow-hidden">
          {/* Slot Selector */}
          <div className="border-b md:border-b-0 md:border-r border-slate-800 p-2 sm:p-3 flex md:flex-col gap-2 overflow-x-auto md:overflow-y-auto touch-pan-x md:touch-pan-y bg-[#0a101b] shrink-0 md:min-h-0">
            {SLOT_METADATA.map((meta) => {
              const eq = WEAPON_BY_ID[loadout[meta.slot]];
              const rank = RANK_STYLES[eq.rank];
              const isSelected = selectedSlot === meta.slot;
              return (
                <button
                  key={meta.slot}
                  type="button"
                  onClick={() => setSelectedSlot(meta.slot)}
                  className={`min-w-[148px] md:min-w-0 md:w-full text-left p-2.5 sm:p-3 rounded-lg border transition-colors cursor-pointer shrink-0 ${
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
                  <div className="text-[10px] sm:text-[11px] text-slate-400 truncate mt-0.5 hidden md:block">
                    {rank.label} {rank.tierName} · {eq.traitLabel}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Panel: Weapons for Selected Slot */}
          <div className="flex-1 min-h-0 p-3.5 sm:p-5 overflow-y-auto touch-pan-y space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-lg font-display font-bold text-white">
                  {slotMeta.title}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">{slotMeta.roleDesc}</p>
              </div>
              <span className="text-xs text-slate-400 font-mono-num">
                選択可能: {candidates.length}種
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {candidates.map((w) => {
                const rank = RANK_STYLES[w.rank];
                const isEquipped = w.id === equippedId;
                const m = getWeaponMetrics(w);

                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onEquipWeapon(selectedSlot, w.id)}
                    className={`text-left p-4 rounded-xl border transition-colors flex flex-col justify-between gap-3 cursor-pointer ${
                      isEquipped
                        ? 'bg-slate-800/90 border-2'
                        : 'bg-[#11192a] border-slate-800 hover:border-slate-600'
                    }`}
                    style={{
                      borderColor: isEquipped ? rank.hex : undefined,
                    }}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2 text-xs font-bold">
                          <span
                            className="font-mono-num"
                            style={{ color: rank.hex }}
                          >
                            {rank.stars}
                          </span>
                          <span style={{ color: rank.hex }}>
                            {rank.label} {rank.tierName}
                          </span>
                        </div>
                        {isEquipped && (
                          <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                            <Check className="w-3.5 h-3.5" />
                            <span>装備中</span>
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
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
