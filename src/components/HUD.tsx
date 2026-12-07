import React from 'react';
import {
  Cpu,
  Crosshair,
  Flame,
  Pause,
  Shield,
  Sliders,
  SlidersHorizontal,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  DamageIndicator,
  GadgetSlotId,
  HudSnapshot,
  LoadoutMap,
  WeaponSlotId,
} from '../types/game';
import { RANK_STYLES, SLOT_METADATA, WEAPON_BY_ID } from '../data/weapons';
import { STATUS_AILMENT_LABELS } from '../data/armors';
import { GADGET_BY_ID } from '../data/gadgets';
import type { MpKillFeedEntry } from '../types/multiplayer';

interface HUDProps {
  hud: HudSnapshot;
  loadout: LoadoutMap;
  damageNumbers: DamageIndicator[];
  killFeed?: MpKillFeedEntry[];
  muted: boolean;
  touchActive: boolean;
  onToggleMute: () => void;
  onOpenArmory: () => void;
  onOpenSettings: () => void;
  onPause: () => void;
  onSelectSlot: (slot: WeaponSlotId) => void;
  onTriggerGadget: (slot: GadgetSlotId) => void;
  onDetonateBombs?: () => void;
}

const SLOTS: WeaponSlotId[] = [1, 2, 3, 4, 5, 6];

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export const HUD: React.FC<HUDProps> = ({
  hud,
  loadout,
  damageNumbers,
  killFeed = [],
  muted,
  touchActive,
  onToggleMute,
  onOpenArmory,
  onOpenSettings,
  onPause,
  onSelectSlot,
  onTriggerGadget,
  onDetonateBombs,
}) => {
  const activeWeapon = WEAPON_BY_ID[loadout[hud.activeSlot]];
  const activeState = hud.slotStates[hud.activeSlot];
  const isNaginataSniper = activeWeapon.special === 'naginata_curse';
  const isSniperScoped = hud.isScoped && (hud.activeSlot === 6 || isNaginataSniper);
  const isTimedMode = hud.gameMode !== 'wave';
  const isTeamColoredMode = hud.gameMode === 'team_5v5' || hud.gameMode === 'duel';
  const localIsBlue = (hud.localTeam ?? 1) === 1;

  const spreadPx = 6 + Math.round(hud.spreadNorm * 22);

  // Top 5 entries for compact always-visible top-edge ranking
  const topEntries = hud.scoreboard.slice(0, 5);
  const playerInTop = topEntries.some((e) => e.isPlayer);
  const playerEntry = hud.scoreboard.find((e) => e.isPlayer);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none overflow-hidden">
      {/* Screen Damage / Heal Edge Vignette */}
      {hud.damageFlash > 0.01 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: `inset 0 0 110px rgba(239, 68, 68, ${hud.damageFlash * 0.75})`,
          }}
        />
      )}
      {hud.healFlash > 0.01 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: `inset 0 0 90px rgba(16, 185, 129, ${hud.healFlash * 0.65})`,
          }}
        />
      )}
      {hud.guardBlockFlash > 0.01 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: `inset 0 0 105px rgba(56, 189, 248, ${hud.guardBlockFlash * 0.72})`,
          }}
        />
      )}
      {(hud.electrifiedActiveTimer ?? 0) > 0.05 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow:
              'inset 0 0 92px rgba(220, 38, 38, 0.3), inset 0 0 28px rgba(10, 1, 4, 0.72)',
          }}
        />
      )}
      {(hud.blindTimer ?? 0) > 0.02 && (() => {
        const isCrimsonBlind = (hud.noJumpTimer ?? 0) > 0.05;
        return (
          <>
            <div
              className="fixed inset-0 z-15 pointer-events-none transition-opacity duration-100"
              style={{
                opacity: Math.min(1, (hud.blindTimer ?? 0) / 0.65),
                background: isCrimsonBlind
                  ? 'radial-gradient(circle at center, rgba(220, 38, 38, 0.92) 0%, rgba(127, 29, 29, 0.96) 46%, rgba(10, 2, 5, 0.99) 100%)'
                  : 'radial-gradient(circle at center, rgba(167, 243, 208, 0.94) 0%, rgba(16, 185, 129, 0.96) 46%, rgba(4, 47, 36, 0.98) 100%)',
              }}
            />
            <div
              className={`fixed top-20 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-lg text-xs font-mono-num font-bold tracking-wide shadow-lg pointer-events-none whitespace-nowrap ${
                isCrimsonBlind
                  ? 'bg-[#1f050a]/95 border border-rose-500/85 text-rose-200'
                  : 'bg-[#052e16]/90 border border-emerald-400/80 text-emerald-200'
              }`}
            >
              {isCrimsonBlind
                ? `視界奪取 · 失明＆跳躍封じ · ${(hud.blindTimer ?? 0).toFixed(1)}s`
                : `視界奪取 · WIND BLIND · ${(hud.blindTimer ?? 0).toFixed(1)}s`}
            </div>
          </>
        );
      })()}
      {(hud.softBlindTimer ?? 0) > 0.02 && (
        <>
          <div
            className="fixed inset-0 z-14 pointer-events-none transition-opacity duration-150"
            style={{
              opacity: Math.min(1, (hud.softBlindTimer ?? 0) / 0.5),
              background:
                'radial-gradient(circle at center, rgba(244, 114, 182, 0.32) 0%, rgba(236, 72, 153, 0.52) 52%, rgba(131, 24, 67, 0.68) 100%)',
              backdropFilter: 'blur(2.2px) saturate(1.3)',
            }}
          />
          <div className="fixed top-20 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-lg bg-[#240a1a]/90 border border-pink-400/80 text-pink-200 text-xs font-mono-num font-bold tracking-wide shadow-lg pointer-events-none whitespace-nowrap">
            薄桃視界妨害 · 視認性低下 · {(hud.softBlindTimer ?? 0).toFixed(1)}s
          </div>
        </>
      )}
      {hud.stealthTimer > 0.02 && (
        <>
          <div
            className="fixed inset-0 pointer-events-none transition-opacity duration-150"
            style={{
              boxShadow: 'inset 0 0 115px rgba(225, 29, 72, 0.34), inset 0 0 42px rgba(9, 9, 15, 0.72)',
            }}
          />
          <div className="fixed top-14 [@media(max-height:520px)]:top-12 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-lg bg-[#09090d]/92 border border-rose-500/70 text-rose-300 text-xs font-mono-num font-bold tracking-wide shadow-lg pointer-events-none whitespace-nowrap">
            STEALTH 透明化 · {hud.stealthTimer.toFixed(1)}s
          </div>
        </>
      )}
      {hud.pseudoStealthActive && hud.stealthTimer <= 0.02 && (
        <>
          <div
            className="fixed inset-0 pointer-events-none transition-opacity duration-150"
            style={{
              boxShadow: 'inset 0 0 105px rgba(168, 85, 247, 0.34), inset 0 0 42px rgba(9, 9, 15, 0.72)',
            }}
          />
          <div className="fixed top-14 [@media(max-height:520px)]:top-12 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-lg bg-[#0f091d]/92 border border-purple-400/75 text-purple-200 text-xs font-mono-num font-bold tracking-wide shadow-lg pointer-events-none whitespace-nowrap">
            STEALTH 完全透明化 · リロード中
          </div>
        </>
      )}
      {(hud.guardActive ||
        hud.orbitShieldTimer > 0.05 ||
        hud.overdriveTimer > 0.05 ||
        hud.sakuraSetEquipped ||
        hud.crowKillSetEquipped ||
        hud.prototypeSetEquipped ||
        hud.cyanSpiritsEquipped ||
        hud.fatalErrorEquipped ||
        (hud.fatalDamageCutTimer ?? 0) > 0.05 ||
        hud.deadlyAccessBurstActive ||
        ((hud.statusImmunities?.length ?? 0) > 0 || (hud.maxStatusResistPct ?? 0) > 0) ||
        hud.doubleJumpEnabled ||
        (hud.bloodlustTimer ?? 0) > 0.05 ||
        (hud.blinkSpeedTimer ?? 0) > 0.05 ||
        hud.phantomAmbushActive ||
        hud.dlxxxviEquipped ||
        (hud.dlxxxviReviveCooldown ?? 0) > 0.05 ||
        (hud.softBlindTimer ?? 0) > 0.05 ||
        (hud.sensDownTimer ?? 0) > 0.05 ||
        (hud.weakenedTimer ?? 0) > 0.05 ||
        (hud.electrifiedActiveTimer ?? 0) > 0.05 ||
        (hud.slowTimer ?? 0) > 0.05 ||
        (hud.bleedTimer ?? 0) > 0.05 ||
        (hud.noJumpTimer ?? 0) > 0.05 ||
        (hud.isScoped && activeWeapon.special === 'shotgun_lifesteal')) && (
        <div className="fixed top-24 [@media(max-height:520px)]:top-16 left-1/2 -translate-x-1/2 z-20 flex flex-wrap justify-center items-center gap-2 pointer-events-none">
          {((hud.statusImmunities?.length ?? 0) > 0 || (hud.maxStatusResistPct ?? 0) > 0) && (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#081d1c]/92 border border-teal-400/75 text-teal-200 text-[11px] font-mono-num font-bold shadow-md whitespace-nowrap">
              {(hud.statusImmunities?.length ?? 0) > 0
                ? `無効: ${hud.statusImmunities!.map((a) => STATUS_AILMENT_LABELS[a]).join('・')}`
                : ''}
              {(hud.statusImmunities?.length ?? 0) > 0 && (hud.maxStatusResistPct ?? 0) > 0
                ? ' / '
                : ''}
              {(hud.maxStatusResistPct ?? 0) > 0
                ? `耐性軽減 最大-${hud.maxStatusResistPct}%`
                : ''}
            </div>
          )}
          {hud.doubleJumpEnabled && (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#140d29]/92 border border-violet-400/75 text-violet-200 text-[11px] font-mono-num font-bold shadow-md whitespace-nowrap">
              二段ジャンプ可能
            </div>
          )}
          {(hud.bloodlustTimer ?? 0) > 0.05 && (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#2a0711]/95 border border-rose-400/85 text-rose-100 text-[11px] font-mono-num font-bold shadow-[0_0_12px_rgba(244,63,94,0.45)] whitespace-nowrap">
              血渇暴走 火力+28% / 吸血25% · {(hud.bloodlustTimer ?? 0).toFixed(1)}s
            </div>
          )}
          {(hud.blinkSpeedTimer ?? 0) > 0.05 && (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#071e2b]/94 border border-cyan-400/80 text-cyan-100 text-[11px] font-mono-num font-bold shadow-md whitespace-nowrap">
              位相加速 +40% · {(hud.blinkSpeedTimer ?? 0).toFixed(1)}s
            </div>
          )}
          {hud.phantomAmbushActive && (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#150826]/95 border border-purple-400/85 text-purple-100 text-[11px] font-mono-num font-bold shadow-[0_0_12px_rgba(168,85,247,0.45)] whitespace-nowrap">
              幽影奇襲 初撃+45%待機
            </div>
          )}
          {hud.sakuraSetEquipped && (
            (hud.sakuraAntiAssistTimer ?? 0) > 0.05 ? (
              <div className="px-2.5 py-0.5 rounded-lg bg-[#240715]/95 border-2 border-rose-400 text-rose-100 text-[11px] font-mono-num font-bold shadow-[0_0_14px_rgba(244,63,94,0.45)] whitespace-nowrap">
                桜雷共鳴 · 帯電無効貫通(2s) / 敵エイムアシスト無視 · {(hud.sakuraAntiAssistTimer ?? 0).toFixed(1)}s
              </div>
            ) : (
              <div className="px-2.5 py-0.5 rounded-lg bg-[#1d0914]/92 border border-rose-400/75 text-rose-200 text-[11px] font-mono-num font-semibold shadow-md whitespace-nowrap">
                桜雷共鳴 · 帯電無効貫通(2s) / リロード後5sアシスト無視待機
              </div>
            )
          )}
          {hud.prototypeSetEquipped && (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#240c1d]/94 border border-pink-400/80 text-pink-100 text-[11px] font-mono-num font-bold shadow-[0_0_12px_rgba(244,114,182,0.35)] whitespace-nowrap">
              プロトタイプ共鳴 · ガード+1.0s & 100%ダメージ反射
            </div>
          )}
          {(hud.crowKillBuffTimer ?? 0) > 0.05 ? (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#140e24]/95 border-2 border-violet-400 text-violet-100 text-[11px] font-mono-num font-bold shadow-[0_0_14px_rgba(167,139,250,0.45)] whitespace-nowrap">
              黒鴉王手 · 速度+30% / 被ダメ30%軽減 · {(hud.crowKillBuffTimer ?? 0).toFixed(1)}s
            </div>
          ) : hud.crowKillSetEquipped ? (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#0d101b]/90 border border-slate-500/70 text-slate-300 text-[11px] font-mono-num font-semibold shadow-md whitespace-nowrap">
              黒鴉王手 · キル時10s強化待機
            </div>
          ) : null}
          {(hud.cyanSpiritsBuffTimer ?? 0) > 0.05 ? (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#061c26]/95 border-2 border-cyan-400 text-cyan-100 text-[11px] font-mono-num font-bold shadow-[0_0_14px_rgba(34,211,238,0.45)] whitespace-nowrap">
              蒼精覚醒 · 速度+25% / 攻撃+20% · {(hud.cyanSpiritsBuffTimer ?? 0).toFixed(1)}s
            </div>
          ) : hud.cyanSpiritsEquipped ? (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#071822]/92 border border-cyan-500/70 text-cyan-200 text-[11px] font-mono-num font-semibold shadow-md whitespace-nowrap">
              シアン・スピリッツ · 盾+50 / 装填+45% / ダッシュ短縮 (キル覚醒待機)
            </div>
          ) : null}
          {(hud.fatalDamageCutTimer ?? 0) > 0.05 ? (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#081330]/95 border-2 border-blue-400 text-blue-100 text-[11px] font-mono-num font-bold shadow-[0_0_14px_rgba(37,99,235,0.55)] whitespace-nowrap">
              致命的なエラー · ダメージカットシールド(40%軽減) · {(hud.fatalDamageCutTimer ?? 0).toFixed(1)}s
            </div>
          ) : hud.fatalErrorEquipped ? (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#071129]/92 border border-blue-500/80 text-blue-200 text-[11px] font-mono-num font-semibold shadow-md whitespace-nowrap">
              致命的なエラー · ガード減速半減 / 格上武器へ攻撃時回復・軽減盾
            </div>
          ) : null}
          {hud.deadlyAccessBurstActive && (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#081538]/95 border border-blue-400/90 text-blue-100 text-[11px] font-mono-num font-bold shadow-[0_0_12px_rgba(59,130,246,0.45)] whitespace-nowrap">
              デッドリー・アクセス · 全弾自動掃射中
            </div>
          )}
          {hud.dlxxxviEquipped && (
            (hud.dlxxxviReviveCooldown ?? 0) > 0.05 ? (
              <div className="px-2.5 py-0.5 rounded-lg bg-[#160e18]/92 border border-slate-500/75 text-slate-300 text-[11px] font-mono-num font-semibold shadow-md whitespace-nowrap">
                DLXXXVI 自己蘇生 CT · {(hud.dlxxxviReviveCooldown ?? 0).toFixed(1)}s
              </div>
            ) : (
              <div className="px-2.5 py-0.5 rounded-lg bg-[#240d1d]/95 border border-pink-400/85 text-pink-200 text-[11px] font-mono-num font-bold shadow-[0_0_12px_rgba(244,114,182,0.38)] whitespace-nowrap">
                DLXXXVI 自己蘇生 待機中 (3s復活 / CT44s)
              </div>
            )
          )}
          {(hud.softBlindTimer ?? 0) > 0.05 && (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#240a1a]/94 border border-pink-400/80 text-pink-200 text-[11px] font-mono-num font-bold shadow-md whitespace-nowrap">
              薄桃視界妨害 · {(hud.softBlindTimer ?? 0).toFixed(1)}s
            </div>
          )}
          {(hud.electrifiedActiveTimer ?? 0) > 0.05 && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#1c0609]/95 border-2 border-red-500 text-red-200 text-xs font-mono-num font-bold shadow-[0_0_16px_rgba(220,38,38,0.45)] whitespace-nowrap">
              <Zap className="w-3.5 h-3.5 text-red-400 shrink-0" />
              <span>
                帯電：{activeWeapon.jpName} 射撃不可 · {(hud.electrifiedActiveTimer ?? 0).toFixed(1)}s
              </span>
            </div>
          )}
          {(hud.bleedTimer ?? 0) > 0.05 && (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#240710]/95 border border-rose-500/85 text-rose-200 text-[11px] font-mono-num font-bold shadow-md whitespace-nowrap">
              出血継続ダメージ · {(hud.bleedTimer ?? 0).toFixed(1)}s
            </div>
          )}
          {(hud.slowTimer ?? 0) > 0.05 && (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#0d192e]/95 border border-cyan-400/80 text-cyan-200 text-[11px] font-mono-num font-bold shadow-md whitespace-nowrap">
              鈍足 · {(hud.slowTimer ?? 0).toFixed(1)}s
            </div>
          )}
          {(hud.noJumpTimer ?? 0) > 0.05 && (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#21080c]/95 border border-red-400/85 text-red-200 text-[11px] font-mono-num font-bold shadow-md whitespace-nowrap">
              ジャンプ無効 · {(hud.noJumpTimer ?? 0).toFixed(1)}s
            </div>
          )}
          {hud.guardActive && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#061829]/95 border-2 border-sky-400 text-sky-100 text-xs font-mono-num font-bold shadow-[0_0_16px_rgba(56,189,248,0.45)] whitespace-nowrap">
              <Shield className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span>正面ガード展開中 · 射撃不可 · {hud.guardRemaining.toFixed(1)}s</span>
              {hud.guardBlockedCount > 0 && (
                <span className="text-amber-300 ml-1">+{hud.guardBlockedCount} 防御</span>
              )}
            </div>
          )}
          {(hud.sensDownTimer ?? 0) > 0.05 && (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#0c1324]/95 border border-sky-400/80 text-sky-300 text-[11px] font-mono-num font-bold shadow-md whitespace-nowrap">
              視点感度大幅ダウン · {(hud.sensDownTimer ?? 0).toFixed(1)}s
            </div>
          )}
          {(hud.weakenedTimer ?? 0) > 0.05 && (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#1a1426]/95 border border-lime-400/80 text-lime-300 text-[11px] font-mono-num font-bold shadow-md whitespace-nowrap">
              {(() => {
                const pct = hud.weakenedPct ?? 50;
                const multStr = ((100 - pct) / 100).toFixed(2).replace(/0$/, '');
                return `攻撃力${pct}%低下 (×${multStr}) · ${(hud.weakenedTimer ?? 0).toFixed(1)}s`;
              })()}
            </div>
          )}
          {hud.isScoped && activeWeapon.special === 'shotgun_lifesteal' && (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#061812]/90 border border-emerald-400/80 text-emerald-300 text-[11px] font-mono-num font-bold shadow-md whitespace-nowrap">
              抜刀構え中 · 移動速度低下
            </div>
          )}
          {hud.orbitShieldTimer > 0.05 && (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#090d14]/90 border border-cyan-400/70 text-cyan-300 text-[11px] font-mono-num font-bold shadow-md whitespace-nowrap">
              追尾シールド · {hud.orbitShieldTimer.toFixed(1)}s
            </div>
          )}
          {hud.overdriveTimer > 0.05 && (
            <div className="px-2.5 py-0.5 rounded-lg bg-[#090d14]/90 border border-amber-400/80 text-amber-300 text-[11px] font-mono-num font-bold shadow-md whitespace-nowrap">
              OVERDRIVE 火力+35% / 装填+35%
            </div>
          )}
        </div>
      )}

      {/* Respawn / DLXXXVI Self-Revive Overlay */}
      {hud.respawnTimer > 0 && (
        <div className="fixed inset-0 z-25 flex items-center justify-center bg-[#05080f]/60 pointer-events-none">
          {hud.dlxxxviRevivePending ? (
            <div className="px-6 py-4 rounded-xl bg-[#160b18]/95 border-2 border-pink-400/85 text-center shadow-[0_0_28px_rgba(244,114,182,0.45)]">
              <div className="text-xs font-bold text-pink-300 tracking-wider">
                プロトタイプ・DLXXXVI 自己蘇生発動（相手への得点無効）
              </div>
              <div className="text-2xl font-display font-bold font-mono-num text-white mt-1">
                その場に復活まで {hud.respawnTimer.toFixed(1)}s
              </div>
            </div>
          ) : (
            <div className="px-6 py-4 rounded-xl bg-[#0d1422]/95 border border-rose-500/60 text-center shadow-2xl">
              <div className="text-xs font-bold text-rose-400 tracking-wider">撃破されました</div>
              <div className="text-2xl font-display font-bold font-mono-num text-white mt-1">
                リスポーンまで {hud.respawnTimer.toFixed(1)}s
              </div>
            </div>
          )}
        </div>
      )}

      {/* Sniper Scope Overlay when ADS in Slot 6 or Naginata */}
      {isSniperScoped && hud.respawnTimer <= 0 && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
          <div
            className="w-full h-full flex items-center justify-center"
            style={{
              background: isNaginataSniper
                ? 'radial-gradient(circle at center, transparent 26%, rgba(16, 4, 28, 0.96) 39%)'
                : activeWeapon.archetype === 'prototype_dlxxxvi'
                ? 'radial-gradient(circle at center, transparent 26%, rgba(14, 12, 32, 0.96) 39%)'
                : 'radial-gradient(circle at center, transparent 26%, rgba(4, 7, 14, 0.96) 39%)',
            }}
          >
            <div
              className={`relative w-[52vmin] h-[52vmin] rounded-full border-2 flex items-center justify-center ${
                isNaginataSniper
                  ? 'border-purple-400/60'
                  : activeWeapon.archetype === 'prototype_dlxxxvi'
                  ? 'border-[#7b68ee]/75'
                  : 'border-sky-400/50'
              }`}
            >
              <div
                className={`absolute inset-x-0 h-[1px] ${
                  isNaginataSniper
                    ? 'bg-purple-400/50'
                    : activeWeapon.archetype === 'prototype_dlxxxvi'
                    ? 'bg-[#7b68ee]/60'
                    : 'bg-sky-400/45'
                }`}
              />
              <div
                className={`absolute inset-y-0 w-[1px] ${
                  isNaginataSniper
                    ? 'bg-purple-400/50'
                    : activeWeapon.archetype === 'prototype_dlxxxvi'
                    ? 'bg-[#7b68ee]/60'
                    : 'bg-sky-400/45'
                }`}
              />
              <div
                className={`w-2.5 h-2.5 rounded-full border ${
                  isNaginataSniper
                    ? 'border-fuchsia-300'
                    : activeWeapon.archetype === 'prototype_dlxxxvi'
                    ? 'border-[#7b68ee]'
                    : 'border-amber-400'
                }`}
              />
              <div
                className={`absolute bottom-6 text-[11px] font-mono-num tracking-widest ${
                  isNaginataSniper
                    ? 'text-purple-300/95'
                    : activeWeapon.archetype === 'prototype_dlxxxvi'
                    ? 'text-[#b5a9ff]'
                    : 'text-sky-300/90'
                }`}
              >
                {activeWeapon.name} · {RANK_STYLES[activeWeapon.rank].label}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Center Crosshair & Hitmarker */}
      {!isSniperScoped && hud.respawnTimer <= 0 && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
          <div className="relative w-16 h-16 flex items-center justify-center">
            <div className="w-1 h-1 rounded-full bg-white/95 shadow-[0_0_4px_rgba(0,0,0,0.9)]" />
            <div
              className="absolute w-2.5 h-[2px] bg-white/90 shadow-[0_0_2px_rgba(0,0,0,0.9)]"
              style={{ transform: `translateX(-${spreadPx}px)` }}
            />
            <div
              className="absolute w-2.5 h-[2px] bg-white/90 shadow-[0_0_2px_rgba(0,0,0,0.9)]"
              style={{ transform: `translateX(${spreadPx}px)` }}
            />
            <div
              className="absolute h-2.5 w-[2px] bg-white/90 shadow-[0_0_2px_rgba(0,0,0,0.9)]"
              style={{ transform: `translateY(-${spreadPx}px)` }}
            />
            <div
              className="absolute h-2.5 w-[2px] bg-white/90 shadow-[0_0_2px_rgba(0,0,0,0.9)]"
              style={{ transform: `translateY(${spreadPx}px)` }}
            />

            {hud.hitmarkerKind !== 'none' && (
              <svg viewBox="0 0 32 32" className="w-8 h-8 absolute" aria-hidden="true">
                <g
                  stroke={
                    hud.hitmarkerKind === 'kill'
                      ? '#ef4444'
                      : hud.hitmarkerKind === 'crit'
                      ? '#f59e0b'
                      : '#ffffff'
                  }
                  strokeWidth="2.5"
                  strokeLinecap="round"
                >
                  <line x1="6" y1="6" x2="12" y2="12" />
                  <line x1="26" y1="6" x2="20" y2="12" />
                  <line x1="6" y1="26" x2="12" y2="20" />
                  <line x1="26" y1="26" x2="20" y2="20" />
                </g>
              </svg>
            )}
          </div>
        </div>
      )}

      {/* Reload Progress Bar under Crosshair */}
      {activeState.reloading && hud.respawnTimer <= 0 && (
        <div className="fixed left-1/2 top-[56%] -translate-x-1/2 flex flex-col items-center gap-1">
          <div className="text-[11px] font-mono-num text-amber-300 font-bold tracking-wider bg-[#090d14]/85 px-2 py-0.5 rounded">
            リロード中
          </div>
          <div className="w-28 h-1.5 bg-slate-800 rounded-full overflow-hidden border border-slate-600/70">
            <div
              className="h-full bg-amber-400"
              style={{ width: `${Math.round(activeState.reloadProgress * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Charge Progress Bar under Crosshair for Charge Weapons */}
      {hud.weaponChargeRatio > 0.02 && hud.respawnTimer <= 0 && (
        <div className="fixed left-1/2 top-[58%] -translate-x-1/2 flex flex-col items-center gap-1 pointer-events-none z-20">
          <div
            className={`text-[11px] font-mono-num font-bold tracking-wider bg-[#090d14]/88 px-2.5 py-0.5 rounded border shadow-lg ${
              activeWeapon.special === 'prototype_spring'
                ? hud.weaponChargeRatio >= 0.35
                  ? 'text-[#d8d2ff] border-[#7b68ee]'
                  : 'text-[#b4a7ff] border-[#7b68ee]/60'
                : activeWeapon.special === 'dual_crow_charge'
                ? 'text-violet-300 border-violet-500/60'
                : 'text-sky-300 border-sky-400/50'
            }`}
          >
            {activeWeapon.special === 'prototype_spring'
              ? hud.weaponChargeRatio >= 0.35
                ? '広角3又レーザー持続射出中！'
                : '追尾弾 (長押しで広角3又レーザー持続射出)'
              : activeWeapon.special === 'dual_crow_charge'
              ? '宵闇チャージ突進'
              : 'チャージ突進'}{' '}
            {Math.round(hud.weaponChargeRatio * 100)}%
          </div>
          <div
            className={`w-36 h-2 bg-slate-800 rounded-full overflow-hidden border shadow-md ${
              activeWeapon.special === 'prototype_spring'
                ? 'border-[#7b68ee]/80'
                : activeWeapon.special === 'dual_crow_charge'
                ? 'border-violet-400/60'
                : 'border-sky-400/60'
            }`}
          >
            <div
              className={`h-full transition-[width] duration-75 ${
                activeWeapon.special === 'prototype_spring'
                  ? 'bg-gradient-to-r from-[#5b47d6] via-[#7b68ee] to-white'
                  : activeWeapon.special === 'dual_crow_charge'
                  ? 'bg-gradient-to-r from-violet-500 to-fuchsia-400'
                  : 'bg-gradient-to-r from-sky-400 to-amber-400'
              }`}
              style={{ width: `${Math.round(hud.weaponChargeRatio * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Floating Damage Numbers */}
      {damageNumbers.map((d) => (
        <div
          key={d.id}
          className={`fixed font-mono-num font-bold pointer-events-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] ${
            d.crit ? 'text-amber-300 text-lg' : 'text-white text-sm'
          }`}
          style={{
            left: `${d.x * 100}%`,
            top: `${d.y * 100}%`,
            transform: `translate(-50%, calc(-50% - ${d.age * 38}px))`,
            opacity: Math.max(0, 1 - d.age / 0.75),
          }}
        >
          {d.crit ? `${d.value}!` : d.value}
        </div>
      ))}

      {/* Top-Left Compact Combat Metrics */}
      <div className="fixed top-2 left-[max(0.5rem,env(safe-area-inset-left))] md:top-3 md:left-4 [@media(max-height:520px)]:top-1.5 flex flex-col gap-1 z-20">
        {!isTimedMode ? (
          <div className="flex items-center gap-2.5 md:gap-4 [@media(max-height:520px)]:gap-2 px-3 py-1.5 md:px-4 md:py-2 [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-1 rounded-lg bg-[#090d14]/88 border border-slate-700/70">
            <div>
              <div className="text-[9px] md:text-[10px] text-slate-400 font-medium">WAVE</div>
              <div className="text-sm md:text-xl [@media(max-height:520px)]:text-sm font-display font-bold text-amber-400 font-mono-num leading-tight">
                {hud.wave}
              </div>
            </div>
            <div className="h-5 w-[1px] bg-slate-700/70" />
            <div>
              <div className="text-[9px] md:text-[10px] text-slate-400 font-medium">残敵</div>
              <div className="text-sm md:text-xl [@media(max-height:520px)]:text-sm font-display font-bold text-rose-400 font-mono-num leading-tight">
                {hud.enemiesRemaining}
              </div>
            </div>
            <div className="h-5 w-[1px] bg-slate-700/70" />
            <div>
              <div className="text-[9px] md:text-[10px] text-slate-400 font-medium">SCORE</div>
              <div className="text-sm md:text-xl [@media(max-height:520px)]:text-sm font-display font-bold text-slate-100 font-mono-num leading-tight">
                {hud.score.toLocaleString()}
              </div>
            </div>
            {hud.combo > 1 && (
              <>
                <div className="h-5 w-[1px] bg-slate-700/70" />
                <div>
                  <div className="text-[9px] md:text-[10px] text-sky-400 font-medium">COMBO</div>
                  <div className="text-sm md:text-xl [@media(max-height:520px)]:text-sm font-display font-bold text-sky-300 font-mono-num leading-tight">
                    x{hud.combo}
                  </div>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2 [@media(max-height:520px)]:gap-2 px-2.5 py-1 md:px-3 md:py-1.5 rounded-lg bg-[#090d14]/88 border border-slate-700/70">
            <div>
              <div className="text-[9px] text-slate-400 font-medium">K / D</div>
              <div className="text-xs md:text-sm [@media(max-height:520px)]:text-xs font-mono-num font-bold text-white">
                {hud.kills} / {hud.deaths}
              </div>
            </div>
            <div className="h-5 w-[1px] bg-slate-700/70" />
            <div>
              <div className="text-[9px] text-slate-400 font-medium">MY SCORE</div>
              <div className="text-xs md:text-sm [@media(max-height:520px)]:text-xs font-mono-num font-bold text-amber-300">
                {hud.score.toLocaleString()}
              </div>
            </div>
            {hud.isMultiplayer && hud.roomCode && (
              <>
                <div className="h-5 w-[1px] bg-slate-700/70" />
                <div>
                  <div className="text-[9px] text-slate-400 font-medium">ROOM</div>
                  <div className="text-xs md:text-sm [@media(max-height:520px)]:text-xs font-mono-num font-bold text-sky-300">
                    {hud.roomCode}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Compact Vitals under Top-Left when touch controls are active */}
        {touchActive && (
          <div className="w-40 [@media(max-height:520px)]:w-36 px-2.5 [@media(max-height:520px)]:px-2 py-1.5 [@media(max-height:520px)]:py-1 rounded-lg bg-[#090d14]/85 border border-slate-700/70 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-mono-num">
              <span className="text-sky-300 w-6">SHD</span>
              <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-sky-400"
                  style={{ width: `${(hud.shield / hud.maxShield) * 100}%` }}
                />
              </div>
              <span className="text-sky-200 w-6 text-right">{hud.shield}</span>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono-num">
              <span className={hud.hp <= 30 ? 'text-rose-400 w-6' : 'text-emerald-300 w-6'}>HP</span>
              <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full ${hud.hp <= 30 ? 'bg-rose-500' : 'bg-emerald-400'}`}
                  style={{ width: `${(hud.hp / hud.maxHp) * 100}%` }}
                />
              </div>
              <span className="text-white font-bold w-6 text-right">{hud.hp}</span>
            </div>
            <div className="flex items-center justify-between text-[9px] font-mono-num pt-0.5 border-t border-slate-800/80">
              <span className="flex items-center gap-1 text-sky-300">
                <Shield className="w-2.5 h-2.5" />
                <span>GUARD</span>
              </span>
              <span
                className={
                  hud.guardActive
                    ? 'text-sky-200 font-bold'
                    : hud.guardReady
                    ? 'text-sky-300 font-bold'
                    : 'text-slate-400'
                }
              >
                {hud.guardActive
                  ? `${hud.guardRemaining.toFixed(1)}s`
                  : hud.guardReady
                  ? 'READY'
                  : `${hud.guardCooldownRemaining.toFixed(1)}s`}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Top-Edge Always-Visible Score Ranking & 3-Minute Timer for Team 5v5 and FFA */}
      {isTimedMode && (
        <div className="fixed top-14 [@media(max-height:520px)]:top-1.5 lg:top-2 left-1/2 -translate-x-1/2 z-20 w-[96vw] sm:w-auto max-w-[600px] [@media(max-height:520px)]:max-w-[330px] sm:[@media(max-height:520px)]:max-w-[410px] pointer-events-none">
          <div className="rounded-xl bg-[#090d14]/90 border border-slate-700/80 px-3 py-1.5 [@media(max-height:520px)]:px-2 [@media(max-height:520px)]:py-1 shadow-xl">
            {/* Top Row: Match Score Summary + Timer */}
            {hud.gameMode === 'duel' ? (
              <>
                <div className="flex items-center justify-between gap-4 pb-1 border-b border-slate-800/90">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-sky-400">YOU</span>
                    <span className="text-base md:text-lg font-display font-bold font-mono-num text-sky-300">
                      {hud.score.toLocaleString()}
                    </span>
                    <span className="text-[10px] font-mono-num text-slate-400">
                      ({hud.kills}K)
                    </span>
                  </div>
                  <div
                    className={`px-2.5 py-0.5 rounded font-mono-num font-bold text-sm md:text-base ${
                      hud.matchTimeRemaining <= 30
                        ? 'bg-rose-500/25 text-rose-300'
                        : 'bg-slate-800/90 text-amber-300'
                    }`}
                  >
                    {formatTimer(hud.matchTimeRemaining)}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono-num text-slate-400">
                      ({hud.duelInfo?.botKills ?? 0}K)
                    </span>
                    <span className="text-base md:text-lg font-display font-bold font-mono-num text-rose-300">
                      {(hud.duelInfo?.botScore ?? hud.team2Score).toLocaleString()}
                    </span>
                    <span className="text-[11px] font-bold text-rose-400">DUEL BOT</span>
                  </div>
                </div>
                {hud.duelInfo && (
                  <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 pt-1 text-[10px] md:text-[11px]">
                    <span className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-400/50 text-rose-200 font-mono-num font-bold">
                      適応 Lv.{hud.duelInfo.botLevel}
                    </span>
                    <span className="text-amber-300 font-semibold truncate max-w-[170px]">
                      戦術: {hud.duelInfo.mimicStyle}
                    </span>
                    <span className="text-sky-300 font-semibold truncate max-w-[160px]">
                      武装: {WEAPON_BY_ID[hud.duelInfo.mimicWeaponId]?.jpName ?? '解析中'}
                    </span>
                  </div>
                )}
              </>
            ) : hud.gameMode === 'team_5v5' ? (
              <div className="flex items-center justify-between gap-4 pb-1 border-b border-slate-800/90">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-sky-400">
                    BLUE {hud.isMultiplayer ? (localIsBlue ? '(味方)' : '(敵)') : '(味方)'}
                  </span>
                  <span className="text-base md:text-lg font-display font-bold font-mono-num text-sky-300">
                    {hud.team1Score.toLocaleString()}
                  </span>
                </div>
                <div
                  className={`px-2.5 py-0.5 rounded font-mono-num font-bold text-sm md:text-base ${
                    hud.matchTimeRemaining <= 30
                      ? 'bg-rose-500/25 text-rose-300'
                      : 'bg-slate-800/90 text-amber-300'
                  }`}
                >
                  {formatTimer(hud.matchTimeRemaining)}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-base md:text-lg font-display font-bold font-mono-num text-rose-300">
                    {hud.team2Score.toLocaleString()}
                  </span>
                  <span className="text-[11px] font-bold text-rose-400">
                    RED {hud.isMultiplayer ? (!localIsBlue ? '(味方)' : '(敵)') : '(敵)'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-4 pb-1 border-b border-slate-800/90">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <Trophy className="w-3.5 h-3.5 text-amber-400" />
                  <span>{hud.isMultiplayer ? 'プライベート デスマッチ' : '10人デスマッチ'}</span>
                </div>
                <div
                  className={`px-2.5 py-0.5 rounded font-mono-num font-bold text-sm md:text-base ${
                    hud.matchTimeRemaining <= 30
                      ? 'bg-rose-500/25 text-rose-300'
                      : 'bg-slate-800/90 text-amber-300'
                  }`}
                >
                  {formatTimer(hud.matchTimeRemaining)}
                </div>
                <div className="text-xs font-mono-num font-bold text-sky-300">
                  現在 {hud.playerRank}位 / {hud.scoreboard.length}人
                </div>
              </div>
            )}

            {/* Live Ranking Strip (Always visible at top edge for Team/FFA) */}
            {hud.gameMode !== 'duel' && (
              <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 pt-1 text-[10px] md:text-[11px] font-mono-num">
                {topEntries.map((entry, idx) => {
                  const rank = idx + 1;
                  const isTeam1 = hud.gameMode === 'team_5v5' && entry.team === 1;
                  const isTeam2 = hud.gameMode === 'team_5v5' && entry.team === 2;
                  return (
                    <div
                      key={entry.id}
                      className={`flex items-center gap-1 px-1.5 py-0.5 rounded ${
                        entry.isPlayer
                          ? 'bg-amber-500/20 border border-amber-400/60 text-amber-200 font-bold'
                          : isTeam1
                          ? 'text-sky-300'
                          : isTeam2
                          ? 'text-rose-300'
                          : 'text-slate-300'
                      }`}
                    >
                      <span className="text-slate-400">#{rank}</span>
                      <span className="max-w-[74px] truncate">
                        {entry.isPlayer ? 'あなた' : entry.name}
                      </span>
                      <span className="font-bold text-white">{entry.score}</span>
                    </div>
                  );
                })}

                {!playerInTop && playerEntry && (
                  <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/60 text-amber-200 font-bold">
                    <span>#{hud.playerRank}</span>
                    <span>あなた</span>
                    <span className="text-white">{playerEntry.score}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Wave Banner / Pointer Lock Tip (shifted cleanly below top scoreboard when timed) */}
      {(hud.waveBanner || hud.statusTip) && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 pointer-events-none ${
            isTimedMode
              ? 'top-32 [@media(max-height:520px)]:top-16 lg:top-20'
              : 'top-16 [@media(max-height:520px)]:top-2 md:top-4'
          }`}
        >
          {hud.waveBanner && (
            <div className="px-4 py-1.5 md:px-5 md:py-2 [@media(max-height:520px)]:px-3 [@media(max-height:520px)]:py-1 rounded-lg bg-[#0f172a]/95 border border-amber-400/70 text-amber-300 font-display font-bold text-sm md:text-base [@media(max-height:520px)]:text-xs tracking-wide shadow-lg whitespace-nowrap">
              {hud.waveBanner}
            </div>
          )}
          {hud.statusTip && (
            <div className="px-3 py-1 rounded bg-[#090d14]/90 border border-slate-700 text-slate-300 text-[11px] whitespace-nowrap">
              {hud.statusTip}
            </div>
          )}
        </div>
      )}

      {/* Top-Right Compact Utility Cluster + Live FPS Readout */}
      <div className="fixed top-2 right-[max(0.5rem,env(safe-area-inset-right))] md:top-3 md:right-4 [@media(max-height:520px)]:top-1.5 flex items-center gap-1.5 md:gap-2 pointer-events-auto z-20">
        <div className="hidden lg:block px-2.5 py-2 rounded-lg bg-[#090d14]/88 border border-slate-700/70 text-xs font-mono-num text-emerald-400 font-bold">
          {hud.fps} FPS
        </div>
        <button
          type="button"
          onClick={onOpenArmory}
          className="min-h-[40px] [@media(max-height:520px)]:min-h-[36px] flex items-center gap-1.5 px-2.5 md:px-3 py-2 [@media(max-height:520px)]:py-1.5 rounded-lg bg-[#090d14]/92 hover:bg-slate-800 border border-slate-700/80 hover:border-sky-400 text-slate-100 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          aria-label="武器編成"
        >
          <SlidersHorizontal className="w-4 h-4 text-sky-400" />
          <span className="hidden xl:inline">武器編成 (Tab)</span>
          <span className="xl:hidden">武器</span>
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="min-w-[40px] min-h-[40px] [@media(max-height:520px)]:min-w-[36px] [@media(max-height:520px)]:min-h-[36px] flex items-center justify-center gap-1.5 px-2.5 [@media(max-height:520px)]:px-2 rounded-lg bg-[#090d14]/92 hover:bg-slate-800 border border-slate-700/80 hover:border-amber-400 text-slate-100 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          aria-label="感度・操作設定"
        >
          <Sliders className="w-4 h-4 text-amber-400" />
          <span className="hidden xl:inline">設定</span>
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          className="min-w-[40px] min-h-[40px] [@media(max-height:520px)]:min-w-[36px] [@media(max-height:520px)]:min-h-[36px] flex items-center justify-center rounded-lg bg-[#090d14]/92 hover:bg-slate-800 border border-slate-700/80 text-slate-200 transition-colors cursor-pointer"
          aria-label={muted ? 'ミュート解除' : 'ミュート'}
        >
          {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-sky-400" />}
        </button>
        <button
          type="button"
          onClick={onPause}
          className="min-w-[40px] min-h-[40px] [@media(max-height:520px)]:min-w-[36px] [@media(max-height:520px)]:min-h-[36px] flex items-center justify-center rounded-lg bg-[#090d14]/92 hover:bg-slate-800 border border-slate-700/80 text-slate-200 transition-colors cursor-pointer"
          aria-label="一時停止"
        >
          <Pause className="w-4 h-4" />
        </button>
      </div>

      {/* Top-Right Compact Multiplayer Killfeed */}
      {killFeed.length > 0 && (
        <div className="fixed top-14 right-[max(0.5rem,env(safe-area-inset-right))] md:top-16 md:right-4 [@media(max-height:520px)]:top-12 flex flex-col items-end gap-1 pointer-events-none z-20">
          {killFeed.slice(-4).map((k) => {
            const killerColor =
              isTeamColoredMode
                ? k.killerTeam === 1
                  ? 'text-sky-300'
                  : 'text-rose-300'
                : 'text-amber-300';
            const victimColor =
              isTeamColoredMode
                ? k.victimTeam === 1
                  ? 'text-sky-300'
                  : 'text-rose-300'
                : 'text-slate-200';
            return (
              <div
                key={k.id}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#090d14]/88 border border-slate-700/75 text-[10px] md:text-[11px] font-medium shadow"
              >
                <span className={`font-bold truncate max-w-[84px] ${killerColor}`}>
                  {k.killerName}
                </span>
                <span className="text-slate-400 text-[10px]">
                  [{k.weaponName}
                  {k.isHeadshot ? ' HS' : ''}]
                </span>
                <span className={`font-bold truncate max-w-[84px] ${victimColor}`}>
                  {k.victimName}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Desktop Bottom-Left Vitals & Dash */}
      {!touchActive && (
        <div className="fixed bottom-4 left-4 w-56 px-3.5 py-2.5 rounded-lg bg-[#090d14]/90 border border-slate-700/70 space-y-2 hidden md:block">
          <div>
            <div className="flex justify-between text-[11px] font-medium mb-1">
              <span className="text-sky-300">SHIELD</span>
              <span className="font-mono-num text-sky-200">
                {hud.shield} / {hud.maxShield}
              </span>
            </div>
            <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-sky-400 transition-[width] duration-75"
                style={{ width: `${(hud.shield / hud.maxShield) * 100}%` }}
              />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-[11px] font-medium mb-1">
              <span className={hud.hp <= 30 ? 'text-rose-400' : 'text-emerald-300'}>HP</span>
              <span className="font-mono-num text-slate-100 font-bold">
                {hud.hp} / {hud.maxHp}
              </span>
            </div>
            <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-[width] duration-75 ${
                  hud.hp <= 30 ? 'bg-rose-500' : 'bg-emerald-400'
                }`}
                style={{ width: `${(hud.hp / hud.maxHp) * 100}%` }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between pt-0.5 text-[11px]">
            <span className="flex items-center gap-1 text-slate-300">
              <Zap className="w-3 h-3 text-amber-400" />
              <span>ダッシュ (Shift)</span>
            </span>
            <span
              className={`font-mono-num font-bold ${
                hud.dashReady ? 'text-amber-300' : 'text-slate-500'
              }`}
            >
              {hud.dashReady ? 'READY' : `${Math.round(hud.dashCooldownRatio * 100)}%`}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1 text-slate-300">
              <Shield className="w-3 h-3 text-sky-400" />
              <span>ガード (F)</span>
            </span>
            <span
              className={`font-mono-num font-bold ${
                hud.guardActive
                  ? 'text-sky-200'
                  : hud.guardReady
                  ? 'text-sky-300'
                  : 'text-slate-500'
              }`}
            >
              {hud.guardActive
                ? `展開 ${hud.guardRemaining.toFixed(1)}s`
                : hud.guardReady
                ? 'READY'
                : `${hud.guardCooldownRemaining.toFixed(1)}s`}
            </span>
          </div>
        </div>
      )}

      {/* Fatal Disaster Planted Bombs Detonate Button (Desktop / Non-touch) */}
      {!touchActive && (hud.fatalBombCount ?? 0) > 0 && (
        <button
          type="button"
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.stopPropagation();
            e.preventDefault();
            onDetonateBombs?.();
          }}
          onClick={(e) => {
            if (e.detail === 0) onDetonateBombs?.();
          }}
          className="fixed bottom-24 md:bottom-24 lg:bottom-40 right-4 hidden md:flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-950/95 hover:bg-blue-900 border-2 border-blue-400 text-blue-100 text-xs font-mono-num font-bold shadow-[0_0_18px_rgba(37,99,235,0.6)] pointer-events-auto cursor-pointer z-20 animate-pulse"
        >
          <Flame className="w-4 h-4 text-blue-300 shrink-0" />
          <span>時限爆弾一斉起爆 [X] ({hud.fatalBombCount}個)</span>
        </button>
      )}

      {/* Desktop Gadget 2-Slot Dock [Q] & [E] */}
      {!touchActive && (
        <div className="fixed bottom-4 lg:bottom-24 right-4 hidden md:flex items-center gap-2 pointer-events-auto z-20">
          {([1, 2] as GadgetSlotId[]).map((slot) => {
            const st = hud.gadgetStates[slot];
            const def = st.gadgetId ? GADGET_BY_ID[st.gadgetId] : undefined;
            const rank = def ? RANK_STYLES[def.rank] : null;
            const ready = Boolean(def) && st.cooldownRemaining <= 0;
            const active = st.activeRemaining > 0;
            const keyLabel = slot === 1 ? 'Q' : 'E';

            return (
              <button
                key={slot}
                type="button"
                onClick={() => onTriggerGadget(slot)}
                className={`min-w-[116px] px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                  !def
                    ? 'bg-[#090d14]/75 border-slate-800 text-slate-500'
                    : active
                    ? 'bg-emerald-950/85 border-emerald-400 text-emerald-200'
                    : ready
                    ? 'bg-[#090d14]/92 border-cyan-500/70 hover:border-cyan-300 text-white'
                    : 'bg-[#090d14]/85 border-slate-700 text-slate-400'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono-num">
                  <span className="flex items-center gap-1 font-bold text-cyan-300">
                    <Cpu className="w-3 h-3" />
                    [{keyLabel}]
                  </span>
                  {def ? (
                    active ? (
                      <span className="text-emerald-300 font-bold">
                        稼働 {st.activeRemaining.toFixed(1)}s
                      </span>
                    ) : st.cooldownRemaining > 0 ? (
                      <span className="text-amber-300 font-bold">
                        {st.cooldownRemaining.toFixed(1)}s
                      </span>
                    ) : (
                      <span className="text-cyan-300 font-bold">READY</span>
                    )
                  ) : (
                    <span>--</span>
                  )}
                </div>
                <div className="text-[11px] font-semibold truncate mt-0.5 flex items-center gap-1">
                  {def && rank && (
                    <span className="font-mono-num font-bold shrink-0" style={{ color: rank.hex }}>
                      {rank.label}
                    </span>
                  )}
                  <span className="truncate">{def ? def.jpName : 'ガジェット未装備'}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Desktop Bottom-Right Active Weapon Magazine Display */}
      {!touchActive && (
        <div className="fixed bottom-4 right-4 px-4 py-2.5 rounded-lg bg-[#090d14]/90 border border-slate-700/70 text-right hidden lg:block">
          <div className="flex items-center justify-end gap-2 text-xs">
            <span className="font-bold" style={{ color: RANK_STYLES[activeWeapon.rank].hex }}>
              {RANK_STYLES[activeWeapon.rank].label} {RANK_STYLES[activeWeapon.rank].tierName}
            </span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-300 font-semibold">{activeWeapon.jpName}</span>
          </div>
          <div className="text-2xl font-display font-bold font-mono-num text-white mt-0.5 flex items-baseline justify-end gap-1.5">
            {(hud.electrifiedActiveTimer ?? 0) > 0.05 ? (
              <span className="text-red-400 text-base flex items-center gap-1">
                <Zap className="w-4 h-4" />
                <span>帯電 {(hud.electrifiedActiveTimer ?? 0).toFixed(1)}s</span>
              </span>
            ) : activeWeapon.magSize === 0 ? (
              <span className="text-sky-300">∞ 接近</span>
            ) : (
              <>
                <span
                  className={
                    activeState.ammo <= Math.ceil(activeState.maxAmmo * 0.25)
                      ? 'text-rose-400'
                      : 'text-white'
                  }
                >
                  {activeState.ammo}
                </span>
                <span className="text-sm text-slate-400">/ {activeState.maxAmmo}</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Bottom-Center 6-Slot Weapon Equipment Dock */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className={`fixed left-1/2 -translate-x-1/2 grid grid-cols-6 items-center rounded-xl bg-[#090d14]/92 border border-slate-700/80 pointer-events-auto touch-none z-20 ${
          touchActive
            ? 'bottom-1.5 gap-1 p-1 w-auto max-w-[356px] sm:max-w-[408px]'
            : 'bottom-2 md:bottom-4 [@media(max-height:520px)]:bottom-1.5 md:flex gap-1 md:gap-1.5 p-1 md:p-1.5 w-[96vw] md:w-auto max-w-[96vw] [@media(max-height:520px)]:max-w-[420px]'
        }`}
      >
        {SLOTS.map((slot) => {
          const w = WEAPON_BY_ID[loadout[slot]];
          const st = hud.slotStates[slot];
          const meta = SLOT_METADATA[slot - 1];
          const rank = RANK_STYLES[w.rank];
          const isActive = hud.activeSlot === slot;
          const electrifiedRem = hud.electrifiedSlots?.[slot] ?? 0;
          const isElectrified = electrifiedRem > 0.05;

          return (
            <button
              key={slot}
              type="button"
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                e.stopPropagation();
                e.preventDefault();
                onSelectSlot(slot);
              }}
              onClick={(e) => {
                if (e.detail === 0) {
                  onSelectSlot(slot);
                }
              }}
              className={`relative flex flex-col justify-between rounded-lg text-left transition-colors cursor-pointer touch-none ${
                touchActive
                  ? 'px-1.5 py-1 min-h-[42px] min-w-[50px] sm:min-w-[58px]'
                  : 'px-1.5 md:px-2.5 py-1.5 min-h-[46px] [@media(max-height:520px)]:min-h-[38px] [@media(max-height:520px)]:py-1 md:min-w-[112px] [@media(max-height:520px)]:min-w-[54px]'
              } ${
                isElectrified
                  ? 'bg-[#21070b]/95 border-2 border-red-500'
                  : isActive
                  ? 'bg-slate-800 border-2'
                  : 'bg-slate-900/70 border border-slate-800 hover:border-slate-600 opacity-85 hover:opacity-100'
              }`}
              style={{
                borderColor: isElectrified ? '#ef4444' : isActive ? rank.hex : undefined,
              }}
            >
              <div className="flex items-center justify-between gap-1 w-full">
                <span className="text-[9px] md:text-[10px] font-mono-num font-bold text-slate-400 truncate">
                  {slot}·{meta.shortLabel.split(' ')[0]}
                </span>
                <span
                  className="text-[9px] md:text-[10px] font-mono-num font-bold shrink-0"
                  style={{ color: rank.hex }}
                >
                  {rank.label}
                </span>
              </div>
              {!touchActive && (
                <div className="text-[10px] md:text-[11px] font-semibold text-slate-100 truncate w-full mt-0.5 hidden sm:block [@media(max-height:520px)]:hidden">
                  {w.jpName}
                </div>
              )}
              <div className="flex items-center justify-between text-[9px] md:text-[10px] font-mono-num text-slate-300 mt-0.5">
                {isElectrified ? (
                  <span className="text-red-400 font-bold">⚡帯電 {electrifiedRem.toFixed(1)}s</span>
                ) : (
                  <span>
                    {w.magSize === 0 ? '∞' : st.reloading ? '装填' : `${st.ammo}/${st.maxAmmo}`}
                  </span>
                )}
                {isActive && <Crosshair className="w-2.5 h-2.5 md:w-3 md:h-3 shrink-0" style={{ color: isElectrified ? '#ef4444' : rank.hex }} />}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
