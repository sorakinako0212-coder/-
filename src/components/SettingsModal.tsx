import React, { useRef, useState } from 'react';
import {
  ArrowUp,
  Cpu,
  Crosshair,
  Move,
  RotateCcw,
  RotateCw,
  Shield,
  Sliders,
  Smartphone,
  Target,
  X,
  Zap,
} from 'lucide-react';
import {
  ControlSettings,
  GameMode,
  TouchButtonKey,
  TouchButtonPositions,
  TouchMode,
} from '../types/game';
import { ARENA_STAGES } from '../data/arenaLayout';

interface SettingsModalProps {
  settings: ControlSettings;
  onChange: (next: ControlSettings) => void;
  onReset: () => void;
  onClose: () => void;
  closeLabel: string;
}

const BUTTON_META: {
  key: TouchButtonKey;
  label: string;
  basePx: number;
  accent: string;
}[] = [
  { key: 'stick', label: '移動スティック', basePx: 112, accent: 'text-sky-400' },
  { key: 'fire', label: '攻撃ボタン', basePx: 72, accent: 'text-amber-400' },
  { key: 'jump', label: 'ジャンプ (跳)', basePx: 48, accent: 'text-emerald-400' },
  { key: 'ads', label: '照準 (ADS)', basePx: 48, accent: 'text-sky-300' },
  { key: 'dash', label: 'ダッシュ (回避)', basePx: 48, accent: 'text-amber-300' },
  { key: 'guard', label: '正面ガード (防御)', basePx: 48, accent: 'text-sky-300' },
  { key: 'reload', label: 'リロード (装填)', basePx: 48, accent: 'text-slate-200' },
  { key: 'gadget1', label: 'ガジェット 1 (G1)', basePx: 46, accent: 'text-cyan-300' },
  { key: 'gadget2', label: 'ガジェット 2 (G2)', basePx: 46, accent: 'text-purple-300' },
];

const DEFAULT_POSITIONS: TouchButtonPositions = {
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

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onReset,
  onClose,
  closeLabel,
}) => {
  const [selectedBtn, setSelectedBtn] = useState<TouchButtonKey>('fire');
  const [draggingBtn, setDraggingBtn] = useState<TouchButtonKey | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);

  const update = <K extends keyof ControlSettings>(key: K, value: ControlSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const updateButtonSize = (key: TouchButtonKey, value: number) => {
    onChange({
      ...settings,
      touchButtonSizes: {
        ...settings.touchButtonSizes,
        [key]: value,
      },
    });
  };

  const updateButtonPosition = (key: TouchButtonKey, x: number, y: number) => {
    onChange({
      ...settings,
      touchButtonPositions: {
        ...settings.touchButtonPositions,
        [key]: {
          x: Math.round(Math.min(94, Math.max(6, x)) * 10) / 10,
          y: Math.round(Math.min(86, Math.max(10, y)) * 10) / 10,
        },
      },
    });
  };

  const handleResetPositions = () => {
    onChange({
      ...settings,
      touchButtonPositions: { ...DEFAULT_POSITIONS },
    });
  };

  const handleDragStart = (
    key: TouchButtonKey,
    e: React.PointerEvent<HTMLButtonElement>,
  ) => {
    e.stopPropagation();
    setSelectedBtn(key);
    setDraggingBtn(key);
    e.currentTarget.setPointerCapture(e.pointerId);
    applyPointerPos(key, e.clientX, e.clientY);
  };

  const handleDragMove = (
    key: TouchButtonKey,
    e: React.PointerEvent<HTMLButtonElement>,
  ) => {
    if (draggingBtn !== key) return;
    applyPointerPos(key, e.clientX, e.clientY);
  };

  const handleDragEnd = (
    key: TouchButtonKey,
    e: React.PointerEvent<HTMLButtonElement>,
  ) => {
    if (draggingBtn !== key) return;
    setDraggingBtn(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const applyPointerPos = (key: TouchButtonKey, clientX: number, clientY: number) => {
    const box = previewRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = ((clientX - rect.left) / rect.width) * 100;
    const yPct = ((rect.bottom - clientY) / rect.height) * 100;
    updateButtonPosition(key, xPct, yPct);
  };

  const touchOptions: { value: TouchMode; label: string }[] = [
    { value: 'auto', label: '自動判定' },
    { value: 'on', label: '常に表示' },
    { value: 'off', label: '非表示' },
  ];

  const gameModes: { value: GameMode; label: string; sub: string }[] = [
    { value: 'wave', label: 'ウェーブ制圧', sub: 'エンドレス防衛' },
    { value: 'team_5v5', label: '5v5 チーム戦', sub: '3分間ポイント勝負' },
    { value: 'free_for_all', label: '10人デスマッチ', sub: '3分間・個人戦' },
  ];

  const previewRatio = 0.56;
  const s = settings.touchButtonSizes;
  const p = settings.touchButtonPositions || DEFAULT_POSITIONS;
  const selectedPos = p[selectedBtn] ?? DEFAULT_POSITIONS[selectedBtn];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4 bg-[#05080f]/86">
      <div className="w-full max-w-2xl max-h-[94dvh] flex flex-col rounded-xl bg-[#0d1422] border border-slate-700/85 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 sm:py-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sliders className="w-5 h-5 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-display font-bold text-white truncate">
                設定・ゲームモード・タッチ調整
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate hidden sm:block">
                感度・対戦ルール・各タッチボタンのサイズと位置を自由にカスタマイズできます
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
            aria-label="閉じる"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 p-3.5 sm:p-5 space-y-4 sm:space-y-5 overflow-y-auto touch-pan-y">
          {/* Game Mode Selection */}
          <div className="space-y-2">
            <div className="text-sm font-semibold text-slate-100">ゲームモード</div>
            <div className="grid grid-cols-3 gap-2">
              {gameModes.map((m) => {
                const active = settings.gameMode === m.value;
                return (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => update('gameMode', m.value)}
                    className={`min-h-[48px] px-2.5 sm:px-3 py-2 rounded-lg text-left border transition-colors cursor-pointer ${
                      active
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="text-xs font-bold truncate">{m.label}</div>
                    <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 truncate">{m.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stage Selection */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <div className="text-sm font-semibold text-slate-100">戦闘ステージ</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ARENA_STAGES.map((st) => {
                const active = settings.stageId === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => update('stageId', st.id)}
                    className={`min-h-[52px] px-2.5 py-2 rounded-lg text-left border transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="text-xs font-bold truncate">{st.jpName}</div>
                    <div
                      className="text-[10px] font-semibold mt-0.5 truncate"
                      style={{ color: st.accentColor }}
                    >
                      {st.badge}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* PvP Equal HP + Invert Y + Aim Assist Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => update('botHpMatch', !settings.botHpMatch)}
              className={`min-h-[46px] flex items-center justify-between px-3.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                settings.botHpMatch
                  ? 'bg-emerald-500/15 border-emerald-400 text-emerald-200'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
                <div>
                  <div className="text-xs font-bold">BOT対等HP (PvPバランス)</div>
                  <div className="text-[10px] text-slate-400">全BOTをプレイヤーと同等HPに設定</div>
                </div>
              </div>
              <span className="text-xs font-mono-num font-bold">
                {settings.botHpMatch ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => update('invertY', !settings.invertY)}
              className={`min-h-[46px] flex items-center justify-between px-3.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                settings.invertY
                  ? 'bg-sky-500/15 border-sky-400 text-sky-200'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div>
                <div className="text-xs font-bold">上下視点（Y軸）反転</div>
                <div className="text-[10px] text-slate-400">マウス・タッチの上下操作を反転</div>
              </div>
              <span className="text-xs font-mono-num font-bold">
                {settings.invertY ? '反転 ON' : '通常'}
              </span>
            </button>
          </div>

          {/* Aim Assist */}
          <div className="p-3 rounded-lg bg-slate-900/75 border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Crosshair className="w-4 h-4 text-amber-400 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-slate-100">エイムアシスト（軽度補助）</div>
                  <div className="text-[10px] text-slate-400">
                    敵付近での照準減速と吸い付き追従（オートエイムなし）
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => update('aimAssist', !settings.aimAssist)}
                className={`min-h-[36px] px-3.5 rounded-lg border text-xs font-mono-num font-bold transition-colors cursor-pointer ${
                  settings.aimAssist
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                {settings.aimAssist ? 'ON' : 'OFF'}
              </button>
            </div>
            {settings.aimAssist && (
              <div className="space-y-1 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="aim-assist-strength" className="text-slate-300 font-semibold">
                    アシスト強度
                  </label>
                  <span className="font-mono-num text-amber-300 font-bold">
                    {Math.round(settings.aimAssistStrength * 100)}%
                  </span>
                </div>
                <input
                  id="aim-assist-strength"
                  type="range"
                  min={0.2}
                  max={1.0}
                  step={0.05}
                  value={settings.aimAssistStrength}
                  onChange={(e) => update('aimAssistStrength', parseFloat(e.target.value))}
                  className="w-full h-2 accent-amber-400 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>
            )}
          </div>

          {/* Sensitivity Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2 border-t border-slate-800">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="look-sens" className="font-semibold text-slate-200">
                  通常視点感度
                </label>
                <span className="font-mono-num text-sky-400 font-bold">
                  {settings.lookSensitivity.toFixed(2)}x
                </span>
              </div>
              <input
                id="look-sens"
                type="range"
                min={0.2}
                max={3.0}
                step={0.05}
                value={settings.lookSensitivity}
                onChange={(e) => update('lookSensitivity', parseFloat(e.target.value))}
                className="w-full h-2 accent-amber-400 bg-slate-800 rounded-lg cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="ads-sens" className="font-semibold text-slate-200">
                  精密照準 (ADS)
                </label>
                <span className="font-mono-num text-amber-400 font-bold">
                  {settings.adsSensitivity.toFixed(2)}x
                </span>
              </div>
              <input
                id="ads-sens"
                type="range"
                min={0.15}
                max={1.5}
                step={0.05}
                value={settings.adsSensitivity}
                onChange={(e) => update('adsSensitivity', parseFloat(e.target.value))}
                className="w-full h-2 accent-sky-400 bg-slate-800 rounded-lg cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="touch-sens" className="font-semibold text-slate-200">
                  スマホスワイプ感度
                </label>
                <span className="font-mono-num text-emerald-400 font-bold">
                  {settings.touchSensitivity.toFixed(2)}x
                </span>
              </div>
              <input
                id="touch-sens"
                type="range"
                min={0.3}
                max={3.0}
                step={0.05}
                value={settings.touchSensitivity}
                onChange={(e) => update('touchSensitivity', parseFloat(e.target.value))}
                className="w-full h-2 accent-emerald-400 bg-slate-800 rounded-lg cursor-pointer"
              />
            </div>
          </div>

          {/* Touch Pad Visibility + Drag-to-Position & Individual Button Size */}
          <div className="space-y-3 pt-2 border-t border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <Smartphone className="w-4 h-4 text-sky-400" />
                <span>タッチ配置（ドラッグで移動）& ボタンサイズ</span>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-lg border border-slate-800">
                {touchOptions.map((opt) => {
                  const active = settings.touchMode === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => update('touchMode', opt.value)}
                      className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-500/25 text-sky-200'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive Drag-to-Position Live Sample Canvas */}
            <div className="rounded-xl bg-[#070b14] border border-slate-700/80 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="flex items-center gap-1.5 text-slate-300">
                  <Move className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>ボタンをドラッグして好きな位置へ移動できます</span>
                </span>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono-num text-sky-300">
                    {BUTTON_META.find((b) => b.key === selectedBtn)?.label} (X:{Math.round(selectedPos.x)}% Y:{Math.round(selectedPos.y)}%)
                  </span>
                  <button
                    type="button"
                    onClick={handleResetPositions}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-[10px] font-semibold cursor-pointer"
                  >
                    位置リセット
                  </button>
                </div>
              </div>

              <div
                ref={previewRef}
                className="relative h-52 sm:h-56 w-full rounded-lg bg-gradient-to-b from-[#0e172a] to-[#080d17] border border-slate-800/90 overflow-hidden select-none touch-none"
              >
                {/* Faint Reference Center Crosshair */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-25">
                  <div className="w-4 h-[1px] bg-slate-400" />
                  <div className="h-4 w-[1px] bg-slate-400 absolute" />
                </div>

                {/* Top Reference HUD Strip */}
                <div className="absolute top-1.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded bg-slate-900/75 border border-slate-800 text-[9px] text-slate-500 pointer-events-none">
                  スコア / タイマー表示位置
                </div>

                {/* Bottom Reference Weapon Dock */}
                <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2 py-0.5 rounded bg-[#090d14]/80 border border-slate-800 text-[9px] text-slate-500 font-mono-num pointer-events-none whitespace-nowrap">
                  <span>[1]</span>
                  <span>[2]</span>
                  <span>[3]</span>
                  <span>[4]</span>
                  <span>[5]</span>
                  <span>[6]</span>
                  <span className="font-sans ml-0.5">武器枠</span>
                </div>

                {/* Draggable Stick */}
                <button
                  type="button"
                  onPointerDown={(e) => handleDragStart('stick', e)}
                  onPointerMove={(e) => handleDragMove('stick', e)}
                  onPointerUp={(e) => handleDragEnd('stick', e)}
                  onPointerCancel={(e) => handleDragEnd('stick', e)}
                  className={`absolute rounded-full bg-[#090d14]/75 border-2 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing ${
                    selectedBtn === 'stick'
                      ? 'border-sky-400 ring-2 ring-sky-400/40 z-10'
                      : 'border-slate-500/60 hover:border-slate-300'
                  }`}
                  style={{
                    left: `${(p.stick ?? DEFAULT_POSITIONS.stick).x}%`,
                    bottom: `${(p.stick ?? DEFAULT_POSITIONS.stick).y}%`,
                    transform: 'translate(-50%, 50%)',
                    width: `${Math.round(112 * s.stick * previewRatio)}px`,
                    height: `${Math.round(112 * s.stick * previewRatio)}px`,
                  }}
                >
                  <div
                    className="rounded-full bg-slate-100/85 border-2 border-sky-400 pointer-events-none"
                    style={{
                      width: `${Math.round(48 * s.stick * previewRatio)}px`,
                      height: `${Math.round(48 * s.stick * previewRatio)}px`,
                    }}
                  />
                </button>

                {/* Draggable Reload */}
                <button
                  type="button"
                  onPointerDown={(e) => handleDragStart('reload', e)}
                  onPointerMove={(e) => handleDragMove('reload', e)}
                  onPointerUp={(e) => handleDragEnd('reload', e)}
                  onPointerCancel={(e) => handleDragEnd('reload', e)}
                  className={`absolute rounded-full bg-[#090d14]/85 border flex flex-col items-center justify-center touch-none cursor-grab active:cursor-grabbing ${
                    selectedBtn === 'reload'
                      ? 'border-sky-400 ring-2 ring-sky-400/40 z-10'
                      : 'border-slate-500/70'
                  }`}
                  style={{
                    left: `${(p.reload ?? DEFAULT_POSITIONS.reload).x}%`,
                    bottom: `${(p.reload ?? DEFAULT_POSITIONS.reload).y}%`,
                    transform: 'translate(-50%, 50%)',
                    width: `${Math.round(48 * s.reload * previewRatio)}px`,
                    height: `${Math.round(48 * s.reload * previewRatio)}px`,
                  }}
                >
                  <RotateCw className="w-3 h-3 text-amber-300 pointer-events-none" />
                  <span className="text-[8px] font-bold text-slate-100 leading-none pointer-events-none">装填</span>
                </button>

                {/* Draggable Dash */}
                <button
                  type="button"
                  onPointerDown={(e) => handleDragStart('dash', e)}
                  onPointerMove={(e) => handleDragMove('dash', e)}
                  onPointerUp={(e) => handleDragEnd('dash', e)}
                  onPointerCancel={(e) => handleDragEnd('dash', e)}
                  className={`absolute rounded-full bg-[#090d14]/85 border flex flex-col items-center justify-center touch-none cursor-grab active:cursor-grabbing ${
                    selectedBtn === 'dash'
                      ? 'border-sky-400 ring-2 ring-sky-400/40 z-10'
                      : 'border-amber-400/70'
                  }`}
                  style={{
                    left: `${(p.dash ?? DEFAULT_POSITIONS.dash).x}%`,
                    bottom: `${(p.dash ?? DEFAULT_POSITIONS.dash).y}%`,
                    transform: 'translate(-50%, 50%)',
                    width: `${Math.round(48 * s.dash * previewRatio)}px`,
                    height: `${Math.round(48 * s.dash * previewRatio)}px`,
                  }}
                >
                  <Zap className="w-3 h-3 text-amber-300 pointer-events-none" />
                  <span className="text-[8px] font-bold text-amber-300 leading-none pointer-events-none">回避</span>
                </button>

                {/* Draggable Guard */}
                <button
                  type="button"
                  onPointerDown={(e) => handleDragStart('guard', e)}
                  onPointerMove={(e) => handleDragMove('guard', e)}
                  onPointerUp={(e) => handleDragEnd('guard', e)}
                  onPointerCancel={(e) => handleDragEnd('guard', e)}
                  className={`absolute rounded-full bg-[#090d14]/85 border flex flex-col items-center justify-center touch-none cursor-grab active:cursor-grabbing ${
                    selectedBtn === 'guard'
                      ? 'border-sky-400 ring-2 ring-sky-400/40 z-10'
                      : 'border-sky-400/75'
                  }`}
                  style={{
                    left: `${(p.guard ?? DEFAULT_POSITIONS.guard).x}%`,
                    bottom: `${(p.guard ?? DEFAULT_POSITIONS.guard).y}%`,
                    transform: 'translate(-50%, 50%)',
                    width: `${Math.round(48 * (s.guard ?? 1) * previewRatio)}px`,
                    height: `${Math.round(48 * (s.guard ?? 1) * previewRatio)}px`,
                  }}
                >
                  <Shield className="w-3 h-3 text-sky-300 pointer-events-none" />
                  <span className="text-[8px] font-bold text-sky-300 leading-none pointer-events-none">防御</span>
                </button>

                {/* Draggable ADS */}
                <button
                  type="button"
                  onPointerDown={(e) => handleDragStart('ads', e)}
                  onPointerMove={(e) => handleDragMove('ads', e)}
                  onPointerUp={(e) => handleDragEnd('ads', e)}
                  onPointerCancel={(e) => handleDragEnd('ads', e)}
                  className={`absolute rounded-full bg-[#090d14]/85 border flex flex-col items-center justify-center touch-none cursor-grab active:cursor-grabbing ${
                    selectedBtn === 'ads'
                      ? 'border-sky-400 ring-2 ring-sky-400/40 z-10'
                      : 'border-slate-500/70'
                  }`}
                  style={{
                    left: `${(p.ads ?? DEFAULT_POSITIONS.ads).x}%`,
                    bottom: `${(p.ads ?? DEFAULT_POSITIONS.ads).y}%`,
                    transform: 'translate(-50%, 50%)',
                    width: `${Math.round(48 * s.ads * previewRatio)}px`,
                    height: `${Math.round(48 * s.ads * previewRatio)}px`,
                  }}
                >
                  <Target className="w-3 h-3 text-sky-300 pointer-events-none" />
                  <span className="text-[8px] font-bold text-sky-300 leading-none pointer-events-none">照準</span>
                </button>

                {/* Draggable Jump */}
                <button
                  type="button"
                  onPointerDown={(e) => handleDragStart('jump', e)}
                  onPointerMove={(e) => handleDragMove('jump', e)}
                  onPointerUp={(e) => handleDragEnd('jump', e)}
                  onPointerCancel={(e) => handleDragEnd('jump', e)}
                  className={`absolute rounded-full bg-[#090d14]/85 border flex flex-col items-center justify-center touch-none cursor-grab active:cursor-grabbing ${
                    selectedBtn === 'jump'
                      ? 'border-sky-400 ring-2 ring-sky-400/40 z-10'
                      : 'border-slate-400/70'
                  }`}
                  style={{
                    left: `${(p.jump ?? DEFAULT_POSITIONS.jump).x}%`,
                    bottom: `${(p.jump ?? DEFAULT_POSITIONS.jump).y}%`,
                    transform: 'translate(-50%, 50%)',
                    width: `${Math.round(48 * s.jump * previewRatio)}px`,
                    height: `${Math.round(48 * s.jump * previewRatio)}px`,
                  }}
                >
                  <ArrowUp className="w-3.5 h-3.5 text-emerald-300 pointer-events-none" />
                  <span className="text-[8px] font-bold text-white leading-none pointer-events-none">跳</span>
                </button>

                {/* Draggable Gadget 1 */}
                <button
                  type="button"
                  onPointerDown={(e) => handleDragStart('gadget1', e)}
                  onPointerMove={(e) => handleDragMove('gadget1', e)}
                  onPointerUp={(e) => handleDragEnd('gadget1', e)}
                  onPointerCancel={(e) => handleDragEnd('gadget1', e)}
                  className={`absolute rounded-full bg-[#090d14]/85 border flex flex-col items-center justify-center touch-none cursor-grab active:cursor-grabbing ${
                    selectedBtn === 'gadget1'
                      ? 'border-sky-400 ring-2 ring-sky-400/40 z-10'
                      : 'border-cyan-400/75'
                  }`}
                  style={{
                    left: `${(p.gadget1 ?? DEFAULT_POSITIONS.gadget1).x}%`,
                    bottom: `${(p.gadget1 ?? DEFAULT_POSITIONS.gadget1).y}%`,
                    transform: 'translate(-50%, 50%)',
                    width: `${Math.round(46 * (s.gadget1 ?? 1) * previewRatio)}px`,
                    height: `${Math.round(46 * (s.gadget1 ?? 1) * previewRatio)}px`,
                  }}
                >
                  <Cpu className="w-3 h-3 text-cyan-300 pointer-events-none" />
                  <span className="text-[8px] font-bold text-cyan-300 leading-none pointer-events-none">G1</span>
                </button>

                {/* Draggable Gadget 2 */}
                <button
                  type="button"
                  onPointerDown={(e) => handleDragStart('gadget2', e)}
                  onPointerMove={(e) => handleDragMove('gadget2', e)}
                  onPointerUp={(e) => handleDragEnd('gadget2', e)}
                  onPointerCancel={(e) => handleDragEnd('gadget2', e)}
                  className={`absolute rounded-full bg-[#090d14]/85 border flex flex-col items-center justify-center touch-none cursor-grab active:cursor-grabbing ${
                    selectedBtn === 'gadget2'
                      ? 'border-sky-400 ring-2 ring-sky-400/40 z-10'
                      : 'border-purple-400/75'
                  }`}
                  style={{
                    left: `${(p.gadget2 ?? DEFAULT_POSITIONS.gadget2).x}%`,
                    bottom: `${(p.gadget2 ?? DEFAULT_POSITIONS.gadget2).y}%`,
                    transform: 'translate(-50%, 50%)',
                    width: `${Math.round(46 * (s.gadget2 ?? 1) * previewRatio)}px`,
                    height: `${Math.round(46 * (s.gadget2 ?? 1) * previewRatio)}px`,
                  }}
                >
                  <Cpu className="w-3 h-3 text-purple-300 pointer-events-none" />
                  <span className="text-[8px] font-bold text-purple-300 leading-none pointer-events-none">G2</span>
                </button>

                {/* Draggable Fire */}
                <button
                  type="button"
                  onPointerDown={(e) => handleDragStart('fire', e)}
                  onPointerMove={(e) => handleDragMove('fire', e)}
                  onPointerUp={(e) => handleDragEnd('fire', e)}
                  onPointerCancel={(e) => handleDragEnd('fire', e)}
                  className={`absolute rounded-full bg-amber-500/90 border-2 flex flex-col items-center justify-center touch-none cursor-grab active:cursor-grabbing ${
                    selectedBtn === 'fire'
                      ? 'border-white ring-2 ring-amber-300/60 z-10'
                      : 'border-amber-300'
                  }`}
                  style={{
                    left: `${(p.fire ?? DEFAULT_POSITIONS.fire).x}%`,
                    bottom: `${(p.fire ?? DEFAULT_POSITIONS.fire).y}%`,
                    transform: 'translate(-50%, 50%)',
                    width: `${Math.round(72 * s.fire * previewRatio)}px`,
                    height: `${Math.round(72 * s.fire * previewRatio)}px`,
                  }}
                >
                  <Crosshair className="w-4 h-4 text-slate-950 pointer-events-none" />
                  <span className="text-[9px] font-bold text-slate-950 leading-none pointer-events-none">攻撃</span>
                </button>
              </div>
            </div>

            {/* Individual Sliders for Each Touch Pad Button */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {BUTTON_META.map((btn) => {
                const scale = settings.touchButtonSizes[btn.key] ?? 1.0;
                const isSelected = selectedBtn === btn.key;
                const px = Math.round(btn.basePx * scale);
                return (
                  <div
                    key={btn.key}
                    onClick={() => setSelectedBtn(btn.key)}
                    className={`p-2.5 rounded-lg border transition-colors ${
                      isSelected
                        ? 'bg-slate-800/80 border-sky-400/70'
                        : 'bg-slate-900/75 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <label htmlFor={`btn-size-${btn.key}`} className={`font-semibold ${btn.accent}`}>
                        {btn.label}
                      </label>
                      <span className="font-mono-num text-slate-200 font-bold">
                        {Math.round(scale * 100)}% ({px}px)
                      </span>
                    </div>
                    <input
                      id={`btn-size-${btn.key}`}
                      type="range"
                      min={0.6}
                      max={1.8}
                      step={0.05}
                      value={scale}
                      onFocus={() => setSelectedBtn(btn.key)}
                      onChange={(e) => updateButtonSize(btn.key, parseFloat(e.target.value))}
                      className="w-full h-2 accent-sky-400 bg-slate-800 rounded-lg cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 sm:py-4 border-t border-slate-800 bg-[#0a101b] shrink-0">
          <button
            type="button"
            onClick={onReset}
            className="min-h-[44px] flex items-center gap-1.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>初期値に戻す</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-6 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
          >
            {closeLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
