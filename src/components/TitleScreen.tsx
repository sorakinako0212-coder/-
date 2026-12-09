import React from 'react';
import {
  Anvil,
  Crosshair,
  Gem,
  Package,
  Shield,
  ShoppingBag,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ARENA_STAGES } from '../data/arenaLayout';
import { EXP_CHEST_COST, EXP_PICKUP_SLOTS, WEAPON_BY_ID } from '../data/weapons';
import { ArenaStageId, GameMode, PlayerCurrency } from '../types/game';

interface TitleScreenProps {
  gameMode: GameMode;
  stageId: ArenaStageId;
  currency: PlayerCurrency;
  pickupWeaponIds: string[];
  apologyWeapons: string[] | null;
  onDismissApology: () => void;
  onSelectGameMode: (mode: GameMode) => void;
  onSelectStage: (stageId: ArenaStageId) => void;
  onStart: () => void;
  onOpenMultiplayer: () => void;
  onOpenExpChest: () => void;
  onOpenArmory: () => void;
  onOpenShop: () => void;
  onOpenSettings: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

const MODE_OPTIONS: { mode: GameMode; label: string; desc: string }[] = [
  { mode: 'wave', label: 'ウェーブ制圧', desc: '敵群を連続撃破' },
  { mode: 'team_5v5', label: '5v5 チーム戦', desc: '3分間・味方と共闘' },
  { mode: 'free_for_all', label: '10人デスマッチ', desc: '3分間・全員が敵' },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  gameMode,
  stageId,
  currency,
  pickupWeaponIds,
  apologyWeapons,
  onDismissApology,
  onSelectGameMode,
  onSelectStage,
  onStart,
  onOpenMultiplayer,
  onOpenExpChest,
  onOpenArmory,
  onOpenShop,
  onOpenSettings,
  muted,
  onToggleMute,
}) => {
  const expReady = currency.exp >= EXP_CHEST_COST;
  const expPct = Math.min(100, Math.round((currency.exp / EXP_CHEST_COST) * 100));
  const pickupNames = pickupWeaponIds
    .map((id) => WEAPON_BY_ID[id]?.jpName)
    .filter((name): name is string => Boolean(name));
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6 md:p-10 [@media(max-height:520px)]:p-3 [@media(max-height:520px)]:px-[max(1rem,env(safe-area-inset-left))] pointer-events-auto bg-gradient-to-t from-[#090d14]/88 via-[#090d14]/25 to-[#090d14]/65 overflow-y-auto touch-pan-y">
      {/* Top minimal utility bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-3 text-[11px] sm:text-xs tracking-wider text-slate-300 font-medium">
          <span>3D TACTICAL ARENA FPS</span>
          <span aria-hidden="true" className="text-slate-600 hidden sm:inline">·</span>
          <span className="hidden sm:inline">6 WEAPON SLOTS</span>
          <span aria-hidden="true" className="text-slate-600 hidden sm:inline">·</span>
          <span className="hidden sm:inline">ARMOR SYSTEM</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={onOpenShop}
            className="min-h-[40px] flex items-center gap-3 px-3 py-1.5 rounded-lg bg-[#0f172a]/92 border border-slate-700/80 hover:border-cyan-400/70 transition-colors text-xs font-mono-num cursor-pointer"
            title="ショップ（アーマー・ガジェット）を開く"
          >
            <span className="flex items-center gap-1 text-cyan-300 font-bold">
              <Gem className="w-3.5 h-3.5 text-cyan-400" />
              <span>{currency.diamonds.toLocaleString()}</span>
            </span>
            <span className="text-slate-700">|</span>
            <span className="flex items-center gap-1 text-amber-300 font-bold">
              <Anvil className="w-3.5 h-3.5 text-amber-400" />
              <span>{currency.steel.toLocaleString()}</span>
            </span>
            <span className="text-slate-700">|</span>
            <span className="flex items-center gap-1 text-emerald-300 font-bold" title="ウェポンクーポン">
              <Ticket className="w-3.5 h-3.5 text-emerald-400" />
              <span>{currency.coupons.toLocaleString()}</span>
            </span>
            <span className="text-slate-700">|</span>
            <span className="flex items-center gap-1 text-violet-300 font-bold" title="EXP（250でピックアップチェスト）">
              <Sparkles className="w-3.5 h-3.5 text-violet-400" />
              <span>{currency.exp}/{EXP_CHEST_COST}</span>
            </span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[40px] flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0f172a]/90 border border-slate-700/70 text-slate-200 hover:border-amber-400/70 hover:text-white transition-colors text-xs font-medium cursor-pointer"
          >
            <Sliders className="w-4 h-4 text-amber-400" />
            <span>感度・タッチ調整</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#0f172a]/90 border border-slate-700/70 text-slate-200 hover:border-sky-400/70 hover:text-white transition-colors text-xs font-medium cursor-pointer"
            aria-label={muted ? '音声をオンにする' : '音声をミュートする'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-sky-400" />}
            <span className="hidden sm:inline">{muted ? 'ミュート中' : 'サウンド ON'}</span>
          </button>
        </div>
      </div>

      {/* Center-left hero lockup */}
      <div className="max-w-2xl my-auto py-4 [@media(max-height:520px)]:py-2">
        <svg
          viewBox="0 0 460 110"
          className="w-full max-w-[440px] [@media(max-height:520px)]:max-w-[270px] h-auto mb-3 sm:mb-4 [@media(max-height:520px)]:mb-1.5 drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)]"
          aria-label="VANGUARD SIX"
        >
          <defs>
            <linearGradient id="v6grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="65%" stopColor="#e2e8f0" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
          </defs>
          <polygon
            points="44,12 76,30 76,68 44,86 12,68 12,30"
            fill="#0f172a"
            fillOpacity="0.9"
            stroke="#38bdf8"
            strokeWidth="2.5"
          />
          <polygon
            points="44,23 65,35 65,63 44,75 23,63 23,35"
            fill="none"
            stroke="#f59e0b"
            strokeWidth="1.5"
            strokeDasharray="6 4"
          />
          <circle cx="44" cy="49" r="5" fill="#f59e0b" />
          <line x1="44" y1="30" x2="44" y2="40" stroke="#38bdf8" strokeWidth="2" />
          <line x1="44" y1="58" x2="44" y2="68" stroke="#38bdf8" strokeWidth="2" />
          <line x1="25" y1="49" x2="35" y2="49" stroke="#38bdf8" strokeWidth="2" />
          <line x1="53" y1="49" x2="63" y2="49" stroke="#38bdf8" strokeWidth="2" />

          <text
            x="96"
            y="54"
            fill="url(#v6grad)"
            fontSize="42"
            fontWeight="700"
            fontFamily="Chakra Petch, Noto Sans JP, sans-serif"
            letterSpacing="2"
          >
            VANGUARD SIX
          </text>
          <text
            x="98"
            y="80"
            fill="#94a3b8"
            fontSize="15"
            fontWeight="600"
            fontFamily="Plus Jakarta Sans, Noto Sans JP, sans-serif"
            letterSpacing="1.5"
          >
            6枠武装切替・ハイスピード3DアリーナFPS
          </text>
        </svg>

        <p className="text-slate-200/90 text-xs sm:text-sm md:text-base leading-relaxed mb-4 max-w-lg drop-shadow [@media(max-height:520px)]:hidden">
          連射・単射・接近・重装・特殊・スナイパーの計6枠と24種の武器で戦う一人称シューター。AIボットも多彩な武器を持ち替えて交戦する5v5チーム戦・10人デスマッチを搭載。
        </p>

        {apologyWeapons && apologyWeapons.length > 0 && (
          <div className="mb-4 max-w-xl p-3.5 rounded-lg bg-[#0f172a]/95 border border-cyan-400/60 flex items-start justify-between gap-3 pointer-events-auto">
            <div className="space-y-1 text-xs">
              <div className="font-bold text-cyan-300">
                武器システム調整のお詫び配布（ダイヤ 250個・クーポン 250枚）
              </div>
              <p className="text-slate-200 leading-relaxed">
                アップデート前にチェスト対象武器（{apologyWeapons.join('・')}）を装備されていたため、お詫びとしてウェポンクーポン250枚とダイヤ250個を付与しました。
              </p>
            </div>
            <button
              type="button"
              onClick={onDismissApology}
              className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
              aria-label="お詫び通知を閉じる"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Direct Game Mode Selector */}
        <div className="grid grid-cols-3 gap-2 max-w-xl mb-2.5 [@media(max-height:520px)]:mb-1.5 pointer-events-auto">
          {MODE_OPTIONS.map((opt) => {
            const active = gameMode === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                onClick={() => onSelectGameMode(opt.mode)}
                className={`min-h-[52px] [@media(max-height:520px)]:min-h-[40px] px-2.5 py-2 [@media(max-height:520px)]:py-1 rounded-lg text-left border transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-500/20 border-sky-400 text-white shadow-md'
                    : 'bg-[#0f172a]/85 border-slate-700/80 text-slate-300 hover:border-slate-500'
                }`}
              >
                <div className="text-xs font-bold truncate">{opt.label}</div>
                <div className="text-[10px] text-slate-400 truncate mt-0.5">{opt.desc}</div>
              </button>
            );
          })}
        </div>

        {/* Stage Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-w-xl mb-4 [@media(max-height:520px)]:mb-2 pointer-events-auto">
          {ARENA_STAGES.map((st) => {
            const active = stageId === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectStage(st.id)}
                className={`min-h-[48px] [@media(max-height:520px)]:min-h-[38px] px-2.5 py-1.5 [@media(max-height:520px)]:py-1 rounded-lg text-left border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#111c33]/95 border-amber-400 text-white shadow-md'
                    : 'bg-[#0f172a]/80 border-slate-700/80 text-slate-300 hover:border-slate-500'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold truncate">{st.jpName}</span>
                  <span
                    className="w-1.5 h-1.5 rounded-sm shrink-0"
                    style={{ backgroundColor: st.accentColor }}
                  />
                </div>
                <div
                  className="text-[10px] font-semibold truncate mt-0.5"
                  style={{ color: active ? st.accentColor : '#94a3b8' }}
                >
                  {st.badge}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pointer-events-auto">
          <button
            type="button"
            onClick={onStart}
            className="min-h-[48px] [@media(max-height:520px)]:min-h-[42px] flex items-center gap-2.5 px-6 sm:px-7 py-3 [@media(max-height:520px)]:py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm sm:text-base tracking-wide shadow-lg shadow-amber-500/20 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Crosshair className="w-5 h-5" />
            <span>出撃する</span>
          </button>

          <button
            type="button"
            onClick={onOpenMultiplayer}
            className="min-h-[48px] [@media(max-height:520px)]:min-h-[42px] flex items-center gap-2 px-4 sm:px-5 py-3 [@media(max-height:520px)]:py-2 rounded-lg bg-sky-600/90 hover:bg-sky-500 border border-sky-400/80 text-white font-bold text-sm tracking-wide shadow-lg shadow-sky-500/20 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Users className="w-4 h-4" />
            <span>プライベートルーム対戦</span>
          </button>

          <button
            type="button"
            onClick={onOpenArmory}
            className="min-h-[48px] [@media(max-height:520px)]:min-h-[42px] flex items-center gap-2 px-4 sm:px-5 py-3 [@media(max-height:520px)]:py-2 rounded-lg bg-[#0f172a]/92 hover:bg-slate-800 border border-slate-600/80 hover:border-sky-400 text-slate-100 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="w-4 h-4 text-sky-400" />
            <span>6枠ロードアウト</span>
          </button>

          <button
            type="button"
            onClick={onOpenShop}
            className="min-h-[48px] [@media(max-height:520px)]:min-h-[42px] flex items-center gap-2 px-4 sm:px-5 py-3 [@media(max-height:520px)]:py-2 rounded-lg bg-[#0f172a]/92 hover:bg-slate-800 border border-slate-600/80 hover:border-cyan-400 text-slate-100 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <ShoppingBag className="w-4 h-4 text-cyan-400" />
            <span>ショップ・装備</span>
          </button>
        </div>

        {/* EXP Pickup Weapon Chest Banner */}
        <button
          type="button"
          onClick={onOpenExpChest}
          className={`mt-3 [@media(max-height:520px)]:mt-2 w-full max-w-xl p-3 [@media(max-height:520px)]:p-2 rounded-xl border text-left transition-colors pointer-events-auto cursor-pointer ${
            expReady
              ? 'bg-gradient-to-r from-violet-950/90 via-[#151332]/95 to-amber-950/60 border-violet-400 shadow-lg shadow-violet-500/20 hover:border-amber-300'
              : 'bg-[#0f172a]/90 border-violet-500/40 hover:border-violet-400/80'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Package className={`w-4 h-4 shrink-0 ${expReady ? 'text-amber-300' : 'text-violet-400'}`} />
              <span className="text-xs sm:text-sm font-bold text-white truncate">
                EXP ピックアップウェポンチェスト
              </span>
              {expReady && (
                <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-bold whitespace-nowrap">
                  開封可能！
                </span>
              )}
            </div>
            <span className="text-xs font-mono-num font-bold text-violet-300">
              EXP {currency.exp.toLocaleString()} / {EXP_CHEST_COST}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 rounded-full bg-slate-900 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                expReady ? 'bg-gradient-to-r from-violet-400 to-amber-400' : 'bg-violet-500'
              }`}
              style={{ width: `${expPct}%` }}
            />
          </div>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-300 truncate">
              {pickupNames.length > 0
                ? `ピックアップ(${pickupNames.length}/${EXP_PICKUP_SLOTS}): ${pickupNames.join(' · ')}`
                : `ピックアップ武器を${EXP_PICKUP_SLOTS}つ選択可能（クリックして設定）`}
            </span>
            <span className="text-violet-300 font-semibold shrink-0">
              チーム戦・デスマッチで獲得
            </span>
          </div>
        </button>

        <div className="mt-5 [@media(max-height:520px)]:mt-2.5 grid grid-cols-3 sm:grid-cols-6 gap-2 max-w-xl">
          {[
            ['1', '連射 MG'],
            ['2', '単射 SEMI'],
            ['3', '接近 MELEE'],
            ['4', '重装 AoE'],
            ['5', '特殊 SPEC'],
            ['6', '狙撃 SNIPER'],
          ].map(([num, label]) => (
            <div
              key={num}
              className="px-2 py-2 [@media(max-height:520px)]:py-1 rounded-md bg-[#0f172a]/85 border border-slate-700/70 text-center"
            >
              <div className="text-[10px] font-mono-num text-sky-400 font-bold">枠 {num}</div>
              <div className="text-[11px] font-medium text-slate-200 whitespace-nowrap">{label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Single flat control-hint line */}
      <div className="flex flex-wrap items-center justify-between gap-4 text-[11px] sm:text-xs text-slate-300/90 border-t border-slate-800/80 pt-3 [@media(max-height:520px)]:pt-2 [@media(max-height:520px)]:mt-2">
        <div className="flex items-center gap-2">
          <Shield className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="hidden md:inline">
            WASD 移動 · Space ジャンプ · Shift ダッシュ · F 正面ガード · 左クリック 攻撃 · 右クリック 精密照準 · Q/E ガジェット · 1–6 / ホイール 武器切替 · R リロード · Tab 武器編成
          </span>
          <span className="md:hidden">
            左スティック 移動 · 右画面スワイプ 視点 · 右ボタン 攻撃/照準/跳/防御 · 下部バー 武器切替
          </span>
        </div>
      </div>
    </div>
  );
};
