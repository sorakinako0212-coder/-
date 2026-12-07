import React, { useRef, useState } from 'react';
import { ArrowUp, Cpu, Crosshair, Flame, RotateCw, Shield, Target, Zap } from 'lucide-react';
import {
  GadgetSlotId,
  GadgetSlotState,
  TouchButtonPositions,
  TouchButtonSizes,
} from '../types/game';
import { GADGET_BY_ID } from '../data/gadgets';

interface TouchControlsProps {
  isScoped: boolean;
  dashReady: boolean;
  guardReady: boolean;
  guardActive: boolean;
  guardRemaining: number;
  gadgetStates: Record<GadgetSlotId, GadgetSlotState>;
  fatalBombCount?: number;
  buttonSizes: TouchButtonSizes;
  buttonPositions: TouchButtonPositions;
  onMove: (x: number, y: number) => void;
  onLook: (dx: number, dy: number) => void;
  onFireChange: (active: boolean) => void;
  onToggleAds: () => void;
  onJump: () => void;
  onDash: () => void;
  onGuard: () => void;
  onReload: () => void;
  onGadget: (slot: GadgetSlotId) => void;
  onDetonateBombs?: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  isScoped,
  dashReady,
  guardReady,
  guardActive,
  guardRemaining,
  gadgetStates,
  fatalBombCount = 0,
  buttonSizes,
  buttonPositions,
  onMove,
  onLook,
  onFireChange,
  onToggleAds,
  onJump,
  onDash,
  onGuard,
  onReload,
  onGadget,
  onDetonateBombs,
}) => {
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [firing, setFiring] = useState(false);

  const stickPointerId = useRef<number | null>(null);
  const stickCenter = useRef({ x: 0, y: 0 });
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef({ x: 0, y: 0 });
  const firePointerId = useRef<number | null>(null);
  const lastFirePos = useRef({ x: 0, y: 0 });

  const stickScale = buttonSizes.stick ?? 1.0;
  const fireScale = buttonSizes.fire ?? 1.0;
  const jumpScale = buttonSizes.jump ?? 1.0;
  const adsScale = buttonSizes.ads ?? 1.0;
  const dashScale = buttonSizes.dash ?? 1.0;
  const reloadScale = buttonSizes.reload ?? 1.0;
  const guardScale = buttonSizes.guard ?? 1.0;
  const gadget1Scale = buttonSizes.gadget1 ?? 1.0;
  const gadget2Scale = buttonSizes.gadget2 ?? 1.0;

  const maxRadius = 42 * stickScale;

  // Left virtual analog joystick handlers
  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (stickPointerId.current !== null) return;
    stickPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    stickCenter.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    stickPointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const updateStick = (clientX: number, clientY: number) => {
    let dx = clientX - stickCenter.current.x;
    let dy = clientY - stickCenter.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnobOffset({ x: dx, y: dy });
    onMove(dx / maxRadius, -dy / maxRadius);
  };

  // Swipe aim pad handlers (covers wide touch area behind buttons)
  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    lookPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    lastLookPos.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lastLookPos.current.x;
    const dy = e.clientY - lastLookPos.current.y;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    onLook(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
  };

  // Fire button (tap/hold + drag to target while shooting)
  const handleFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (firePointerId.current !== null) return;
    firePointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    lastFirePos.current = { x: e.clientX, y: e.clientY };
    setFiring(true);
    onFireChange(true);
  };

  const handleFireMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerId.current !== e.pointerId) return;
    const dx = e.clientX - lastFirePos.current.x;
    const dy = e.clientY - lastFirePos.current.y;
    lastFirePos.current = { x: e.clientX, y: e.clientY };
    onLook(dx, dy);
  };

  const handleFireUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerId.current !== e.pointerId) return;
    firePointerId.current = null;
    setFiring(false);
    onFireChange(false);
  };

  const stickSize = Math.round(112 * stickScale);
  const knobSize = Math.round(48 * stickScale);
  const reloadPx = Math.round(48 * reloadScale);
  const dashPx = Math.round(48 * dashScale);
  const adsPx = Math.round(48 * adsScale);
  const jumpPx = Math.round(48 * jumpScale);
  const firePx = Math.round(72 * fireScale);
  const guardPx = Math.round(48 * guardScale);
  const gadget1Px = Math.round(46 * gadget1Scale);
  const gadget2Px = Math.round(46 * gadget2Scale);

  const posStick = buttonPositions.stick ?? { x: 15, y: 26 };
  const posFire = buttonPositions.fire ?? { x: 88, y: 26 };
  const posJump = buttonPositions.jump ?? { x: 88, y: 52 };
  const posGuard = buttonPositions.guard ?? { x: 88, y: 74 };
  const posAds = buttonPositions.ads ?? { x: 73, y: 24 };
  const posDash = buttonPositions.dash ?? { x: 73, y: 47 };
  const posReload = buttonPositions.reload ?? { x: 73, y: 70 };
  const posGadget1 = buttonPositions.gadget1 ?? { x: 58, y: 24 };
  const posGadget2 = buttonPositions.gadget2 ?? { x: 58, y: 47 };

  return (
    <div className="fixed inset-0 z-15 pointer-events-none touch-none select-none overflow-hidden">
      {/* Full-field swipe aim pad behind buttons (buttons stopPropagation so zero conflict) */}
      <div
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        className="fixed top-12 bottom-16 left-[22%] right-0 pointer-events-auto touch-none"
        aria-label="視点操作エリア"
      />

      {/* Virtual Analog Movement Stick */}
      <div
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        className="fixed rounded-full bg-[#090d14]/55 border-2 border-slate-400/40 flex items-center justify-center pointer-events-auto touch-none"
        style={{
          left: `${posStick.x}%`,
          bottom: `${posStick.y}%`,
          transform: 'translate(-50%, 50%)',
          width: `${stickSize}px`,
          height: `${stickSize}px`,
        }}
        aria-label="移動スティック"
      >
        <div
          className="rounded-full bg-slate-100/80 border-2 border-sky-400 shadow-lg"
          style={{
            width: `${knobSize}px`,
            height: `${knobSize}px`,
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
        />
      </div>

      {/* Reload Button */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          onReload();
        }}
        className="fixed rounded-full bg-[#090d14]/78 border border-slate-500/70 active:bg-slate-700 text-slate-100 flex flex-col items-center justify-center pointer-events-auto touch-none cursor-pointer"
        style={{
          left: `${posReload.x}%`,
          bottom: `${posReload.y}%`,
          transform: 'translate(-50%, 50%)',
          width: `${reloadPx}px`,
          height: `${reloadPx}px`,
        }}
        aria-label="リロード"
      >
        <RotateCw
          className="text-amber-300"
          style={{
            width: `${Math.round(16 * reloadScale)}px`,
            height: `${Math.round(16 * reloadScale)}px`,
          }}
        />
        <span
          className="font-bold leading-none mt-0.5"
          style={{ fontSize: `${Math.max(8, Math.round(9 * reloadScale))}px` }}
        >
          装填
        </span>
      </button>

      {/* Dash Button */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          onDash();
        }}
        className={`fixed rounded-full border flex flex-col items-center justify-center pointer-events-auto touch-none cursor-pointer ${
          dashReady
            ? 'bg-[#090d14]/78 border-amber-400/70 text-amber-300 active:bg-amber-500/30'
            : 'bg-[#090d14]/55 border-slate-700 text-slate-500'
        }`}
        style={{
          left: `${posDash.x}%`,
          bottom: `${posDash.y}%`,
          transform: 'translate(-50%, 50%)',
          width: `${dashPx}px`,
          height: `${dashPx}px`,
        }}
        aria-label="ダッシュ"
      >
        <Zap
          style={{
            width: `${Math.round(16 * dashScale)}px`,
            height: `${Math.round(16 * dashScale)}px`,
          }}
        />
        <span
          className="font-bold leading-none mt-0.5"
          style={{ fontSize: `${Math.max(8, Math.round(9 * dashScale))}px` }}
        >
          回避
        </span>
      </button>

      {/* Frontal Guard Button */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          onGuard();
        }}
        className={`fixed rounded-full border flex flex-col items-center justify-center pointer-events-auto touch-none cursor-pointer ${
          guardActive
            ? 'bg-sky-500/35 border-sky-300 text-sky-100 shadow-[0_0_16px_rgba(56,189,248,0.65)]'
            : guardReady
            ? 'bg-[#090d14]/82 border-sky-400/80 text-sky-300 active:bg-sky-500/30'
            : 'bg-[#090d14]/55 border-slate-700 text-slate-500'
        }`}
        style={{
          left: `${posGuard.x}%`,
          bottom: `${posGuard.y}%`,
          transform: 'translate(-50%, 50%)',
          width: `${guardPx}px`,
          height: `${guardPx}px`,
        }}
        aria-label="正面ガード"
      >
        {guardActive ? (
          <span className="font-mono-num font-bold text-xs text-sky-100 leading-none">
            {guardRemaining.toFixed(1)}
          </span>
        ) : (
          <Shield
            style={{
              width: `${Math.round(16 * guardScale)}px`,
              height: `${Math.round(16 * guardScale)}px`,
            }}
          />
        )}
        <span
          className="font-bold leading-none mt-0.5"
          style={{ fontSize: `${Math.max(8, Math.round(9 * guardScale))}px` }}
        >
          {guardActive ? '防御中' : '防御'}
        </span>
      </button>

      {/* ADS Toggle Button */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          onToggleAds();
        }}
        className={`fixed rounded-full border flex flex-col items-center justify-center pointer-events-auto touch-none cursor-pointer ${
          isScoped
            ? 'bg-sky-500 border-sky-300 text-slate-950'
            : 'bg-[#090d14]/78 border-slate-500/70 text-sky-300 active:bg-sky-500/30'
        }`}
        style={{
          left: `${posAds.x}%`,
          bottom: `${posAds.y}%`,
          transform: 'translate(-50%, 50%)',
          width: `${adsPx}px`,
          height: `${adsPx}px`,
        }}
        aria-label="照準切り替え"
      >
        <Target
          style={{
            width: `${Math.round(16 * adsScale)}px`,
            height: `${Math.round(16 * adsScale)}px`,
          }}
        />
        <span
          className="font-bold leading-none mt-0.5"
          style={{ fontSize: `${Math.max(8, Math.round(9 * adsScale))}px` }}
        >
          照準
        </span>
      </button>

      {/* Jump Button */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          onJump();
        }}
        className="fixed rounded-full bg-[#090d14]/78 border border-slate-400/70 active:bg-slate-700 text-white flex flex-col items-center justify-center pointer-events-auto touch-none cursor-pointer"
        style={{
          left: `${posJump.x}%`,
          bottom: `${posJump.y}%`,
          transform: 'translate(-50%, 50%)',
          width: `${jumpPx}px`,
          height: `${jumpPx}px`,
        }}
        aria-label="ジャンプ"
      >
        <ArrowUp
          className="text-emerald-300"
          style={{
            width: `${Math.round(18 * jumpScale)}px`,
            height: `${Math.round(18 * jumpScale)}px`,
          }}
        />
        <span
          className="font-bold leading-none"
          style={{ fontSize: `${Math.max(8, Math.round(9 * jumpScale))}px` }}
        >
          跳
        </span>
      </button>

      {/* Gadget 1 Button */}
      {(() => {
        const g1 = gadgetStates[1];
        const def1 = g1.gadgetId ? GADGET_BY_ID[g1.gadgetId] : undefined;
        const ready1 = Boolean(def1) && g1.cooldownRemaining <= 0;
        const active1 = g1.activeRemaining > 0;
        return (
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onGadget(1);
            }}
            className={`fixed rounded-full border flex flex-col items-center justify-center pointer-events-auto touch-none cursor-pointer ${
              !def1
                ? 'bg-[#090d14]/45 border-slate-800 text-slate-600'
                : active1
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                : ready1
                ? 'bg-[#090d14]/82 border-cyan-400/75 text-cyan-300 active:bg-cyan-500/30'
                : 'bg-[#090d14]/65 border-slate-700 text-slate-400'
            }`}
            style={{
              left: `${posGadget1.x}%`,
              bottom: `${posGadget1.y}%`,
              transform: 'translate(-50%, 50%)',
              width: `${gadget1Px}px`,
              height: `${gadget1Px}px`,
            }}
            aria-label="ガジェット1"
          >
            {g1.cooldownRemaining > 0 ? (
              <span className="font-mono-num font-bold text-xs text-amber-300">
                {Math.ceil(g1.cooldownRemaining)}
              </span>
            ) : (
              <Cpu
                style={{
                  width: `${Math.round(15 * gadget1Scale)}px`,
                  height: `${Math.round(15 * gadget1Scale)}px`,
                }}
              />
            )}
            <span
              className="font-bold leading-none mt-0.5"
              style={{ fontSize: `${Math.max(8, Math.round(9 * gadget1Scale))}px` }}
            >
              G1
            </span>
          </button>
        );
      })()}

      {/* Gadget 2 Button */}
      {(() => {
        const g2 = gadgetStates[2];
        const def2 = g2.gadgetId ? GADGET_BY_ID[g2.gadgetId] : undefined;
        const ready2 = Boolean(def2) && g2.cooldownRemaining <= 0;
        const active2 = g2.activeRemaining > 0;
        return (
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onGadget(2);
            }}
            className={`fixed rounded-full border flex flex-col items-center justify-center pointer-events-auto touch-none cursor-pointer ${
              !def2
                ? 'bg-[#090d14]/45 border-slate-800 text-slate-600'
                : active2
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                : ready2
                ? 'bg-[#090d14]/82 border-purple-400/75 text-purple-300 active:bg-purple-500/30'
                : 'bg-[#090d14]/65 border-slate-700 text-slate-400'
            }`}
            style={{
              left: `${posGadget2.x}%`,
              bottom: `${posGadget2.y}%`,
              transform: 'translate(-50%, 50%)',
              width: `${gadget2Px}px`,
              height: `${gadget2Px}px`,
            }}
            aria-label="ガジェット2"
          >
            {g2.cooldownRemaining > 0 ? (
              <span className="font-mono-num font-bold text-xs text-amber-300">
                {Math.ceil(g2.cooldownRemaining)}
              </span>
            ) : (
              <Cpu
                style={{
                  width: `${Math.round(15 * gadget2Scale)}px`,
                  height: `${Math.round(15 * gadget2Scale)}px`,
                }}
              />
            )}
            <span
              className="font-bold leading-none mt-0.5"
              style={{ fontSize: `${Math.max(8, Math.round(9 * gadget2Scale))}px` }}
            >
              G2
            </span>
          </button>
        );
      })()}

      {/* Fire Trigger Button */}
      <button
        type="button"
        onPointerDown={handleFireDown}
        onPointerMove={handleFireMove}
        onPointerUp={handleFireUp}
        onPointerCancel={handleFireUp}
        className={`fixed rounded-full border-2 flex flex-col items-center justify-center pointer-events-auto touch-none shadow-lg cursor-pointer ${
          guardActive
            ? 'bg-slate-800/80 border-slate-600 text-slate-400 opacity-75'
            : firing
            ? 'bg-amber-400 border-white text-slate-950'
            : 'bg-amber-500/90 border-amber-300 text-slate-950'
        }`}
        style={{
          left: `${posFire.x}%`,
          bottom: `${posFire.y}%`,
          transform: 'translate(-50%, 50%)',
          width: `${firePx}px`,
          height: `${firePx}px`,
        }}
        aria-label="射撃・攻撃"
      >
        <Crosshair
          style={{
            width: `${Math.round(24 * fireScale)}px`,
            height: `${Math.round(24 * fireScale)}px`,
          }}
        />
        <span
          className="font-bold leading-none mt-0.5"
          style={{ fontSize: `${Math.max(9, Math.round(11 * fireScale))}px` }}
        >
          {guardActive ? 'ガード中' : '攻撃'}
        </span>
      </button>

      {/* Fatal Disaster Planted Bombs Detonate Touch Button */}
      {fatalBombCount > 0 && onDetonateBombs && (
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            onDetonateBombs();
          }}
          className="fixed rounded-full border-2 border-rose-300 bg-rose-600/95 active:bg-rose-400 text-white flex flex-col items-center justify-center pointer-events-auto touch-none shadow-[0_0_18px_rgba(244,63,94,0.75)] cursor-pointer animate-pulse"
          style={{
            left: `${posFire.x}%`,
            bottom: `${Math.min(88, posFire.y + 15)}%`,
            transform: 'translate(-50%, 50%)',
            width: `${Math.round(52 * fireScale)}px`,
            height: `${Math.round(52 * fireScale)}px`,
          }}
          aria-label="時限爆弾起爆"
        >
          <Flame className="w-4 h-4 text-amber-200" />
          <span className="font-mono-num font-bold leading-none mt-0.5 text-[10px]">
            起爆 {fatalBombCount}
          </span>
        </button>
      )}
    </div>
  );
};
