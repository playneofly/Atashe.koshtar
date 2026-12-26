import React, { useRef, useState } from 'react';
import { ArrowDownToLine, ArrowUp, Crosshair, Eye, RotateCw, ShieldAlert, ShoppingCart, Wind } from 'lucide-react';
import { TouchLayoutSettings } from '../game/types';

interface TouchControlsProps {
  visible: boolean;
  scoped: boolean;
  crouching: boolean;
  canBuy: boolean;
  nearBombDefuse: boolean;
  touchLayout: TouchLayoutSettings;
  onMove: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onFire: (held: boolean) => void;
  onJump: () => void;
  onCrouch: (held: boolean) => void;
  onSlide: () => void;
  onReload: () => void;
  onScope: () => void;
  onInspect: () => void;
  onOpenBuy: () => void;
  onDefuse: (held: boolean) => void;
}

const MAX_RADIUS = 40;

function safeCapture(el: Element, pointerId: number): void {
  try {
    el.setPointerCapture?.(pointerId);
  } catch {
    // Ignore when pointer is already released or synthetic
  }
}

export function TouchControls({
  visible,
  scoped,
  crouching,
  canBuy,
  nearBombDefuse,
  touchLayout,
  onMove,
  onLookDelta,
  onFire,
  onJump,
  onCrouch,
  onSlide,
  onReload,
  onScope,
  onInspect,
  onOpenBuy,
  onDefuse,
}: TouchControlsProps) {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });
  const firePointerId = useRef<number | null>(null);
  const fireLast = useRef({ x: 0, y: 0 });

  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);
  const [fireActive, setFireActive] = useState(false);

  if (!visible) return null;

  const scale = touchLayout.buttonScale;

  const updateStick = (cx: number, cy: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    let dx = cx - (rect.left + rect.width / 2);
    let dy = cy - (rect.top + rect.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > MAX_RADIUS) {
      dx = (dx / d) * MAX_RADIUS;
      dy = (dy / d) * MAX_RADIUS;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / MAX_RADIUS, -dy / MAX_RADIUS);
  };

  const resetStick = () => {
    stickPointerId.current = null;
    setStickActive(false);
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const stopFire = () => {
    firePointerId.current = null;
    setFireActive(false);
    onFire(false);
  };

  return (
    <div dir="ltr" className="fixed inset-0 pointer-events-none z-20" style={{ touchAction: 'none' }}>
      {/* Right-side swipe-to-look area (zero-lag raw pointer deltas, independent pointerId) */}
      <div
        aria-label="ناحیه چرخش دوربین"
        data-testid="touch-look-zone"
        className="pointer-events-auto absolute top-20 right-0 bottom-28 w-[55%]"
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          if (lookPointerId.current !== null) return;
          safeCapture(e.currentTarget, e.pointerId);
          lookPointerId.current = e.pointerId;
          lookLast.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (lookPointerId.current !== e.pointerId) return;
          const dx = e.clientX - lookLast.current.x;
          const dy = e.clientY - lookLast.current.y;
          lookLast.current = { x: e.clientX, y: e.clientY };
          onLookDelta(dx, dy);
        }}
        onPointerUp={(e) => {
          if (lookPointerId.current === e.pointerId) lookPointerId.current = null;
        }}
        onPointerCancel={(e) => {
          if (lookPointerId.current === e.pointerId) lookPointerId.current = null;
        }}
      />

      {/* Left Movement Joystick */}
      <div
        ref={stickRef}
        role="application"
        aria-label="جوی‌استیک حرکت"
        data-testid="touch-joystick"
        className="pointer-events-auto fixed rounded-full border-[3px] border-[#1A1820] bg-[#FFFDF2]/40 shadow-[0_3px_0_rgba(26,24,32,0.7)] flex items-center justify-center"
        style={{
          touchAction: 'none',
          left: `${touchLayout.stickOffsetX}px`,
          bottom: `${touchLayout.stickOffsetY}px`,
          width: `${Math.round(98 * scale)}px`,
          height: `${Math.round(98 * scale)}px`,
        }}
        onPointerDown={(e) => {
          if (stickPointerId.current !== null) return;
          e.stopPropagation();
          safeCapture(e.currentTarget, e.pointerId);
          stickPointerId.current = e.pointerId;
          setStickActive(true);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (stickPointerId.current !== e.pointerId) return;
          updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (stickPointerId.current === e.pointerId) resetStick();
        }}
        onPointerCancel={(e) => {
          if (stickPointerId.current === e.pointerId) resetStick();
        }}
      >
        <div
          className={`rounded-full border-[3px] border-[#1A1820] shadow-[0_2px_0_#1A1820] ${
            stickActive ? 'bg-[#FFD54F]' : 'bg-[#FFFDF2]/90'
          }`}
          style={{
            width: `${Math.round(42 * scale)}px`,
            height: `${Math.round(42 * scale)}px`,
            transform: `translate(${knob.x}px, ${knob.y}px)`,
          }}
        />
      </div>

      {/* Right Action Cluster — scaled & offset by touchLayout */}
      <div
        className="pointer-events-auto fixed flex items-end gap-2 origin-bottom-right"
        style={{
          touchAction: 'none',
          right: `${touchLayout.fireOffsetX}px`,
          bottom: `${touchLayout.fireOffsetY}px`,
          transform: `scale(${scale})`,
        }}
      >
        {/* Contextual Buy / Defuse + Utility column */}
        <div className="flex flex-col gap-1.5">
          {canBuy && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="خرید"
              style={{ touchAction: 'none' }}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onOpenBuy();
              }}
              className="comic-btn w-11 h-11 rounded-xl bg-[#FFD54F] flex flex-col items-center justify-center text-[#1A1820]"
            >
              <ShoppingCart className="w-4 h-4" />
              <span className="text-[9px] font-black leading-none mt-0.5">خرید</span>
            </button>
          )}

          {nearBombDefuse && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="خنثی‌سازی"
              style={{ touchAction: 'none' }}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                safeCapture(e.currentTarget, e.pointerId);
                onDefuse(true);
              }}
              onPointerUp={() => onDefuse(false)}
              onPointerCancel={() => onDefuse(false)}
              className="comic-btn w-12 h-11 rounded-xl bg-[#FF9F43] flex flex-col items-center justify-center text-[#1A1820]"
            >
              <ShieldAlert className="w-4 h-4" />
              <span className="text-[8px] font-black leading-none mt-0.5">خنثی</span>
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            aria-label="بازرسی سلاح"
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onInspect();
            }}
            className="comic-btn w-10 h-10 rounded-xl bg-[#FFFDF2]/85 flex flex-col items-center justify-center text-[#1A1820]"
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="text-[8px] font-black leading-none mt-0.5">دید</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="اسکوپ"
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onScope();
            }}
            className={`comic-btn w-11 h-11 rounded-xl flex flex-col items-center justify-center text-[#1A1820] ${
              scoped ? 'bg-[#FFD54F]' : 'bg-[#FFFDF2]/85'
            }`}
          >
            <ScopeIcon />
            <span className="text-[9px] font-black leading-none mt-0.5">اسکوپ</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="خشاب‌گذاری"
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onReload();
            }}
            className="comic-btn w-11 h-11 rounded-xl bg-[#FFD54F]/92 flex flex-col items-center justify-center text-[#1A1820]"
          >
            <RotateCw className="w-4 h-4" />
            <span className="text-[9px] font-black leading-none mt-0.5">خشاب</span>
          </button>
        </div>

        {/* Slide / Crouch / Jump column */}
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            tabIndex={-1}
            aria-label="اسلاید"
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onSlide();
            }}
            className="comic-btn w-11 h-11 rounded-2xl bg-[#4FC3F7]/92 flex flex-col items-center justify-center text-[#1A1820]"
          >
            <Wind className="w-4 h-4" />
            <span className="text-[8px] font-black leading-none mt-0.5">اسلاید</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="نشستن"
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              safeCapture(e.currentTarget, e.pointerId);
              onCrouch(true);
            }}
            onPointerUp={() => onCrouch(false)}
            onPointerCancel={() => onCrouch(false)}
            className={`comic-btn w-11 h-11 rounded-2xl flex flex-col items-center justify-center text-[#1A1820] ${
              crouching ? 'bg-[#FFD54F]' : 'bg-[#FFFDF2]/85'
            }`}
          >
            <ArrowDownToLine className="w-4 h-4" />
            <span className="text-[8px] font-black leading-none mt-0.5">نشستن</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="پرش"
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onJump();
            }}
            className="comic-btn w-12 h-12 rounded-full bg-[#2ED573]/95 flex flex-col items-center justify-center text-white"
          >
            <ArrowUp className="w-5 h-5" />
            <span className="text-[8px] font-black leading-none comic-outline-sm">پرش</span>
          </button>
        </div>

        {/* PRIMARY FIRE + DRAG-TO-LOOK BUTTON (same thumb aims while firing!) */}
        <button
          type="button"
          tabIndex={-1}
          aria-label="شلیک"
          data-testid="touch-fire"
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (firePointerId.current !== null) return;
            safeCapture(e.currentTarget, e.pointerId);
            firePointerId.current = e.pointerId;
            fireLast.current = { x: e.clientX, y: e.clientY };
            setFireActive(true);
            onFire(true);
          }}
          onPointerMove={(e) => {
            if (firePointerId.current !== e.pointerId) return;
            const dx = e.clientX - fireLast.current.x;
            const dy = e.clientY - fireLast.current.y;
            fireLast.current = { x: e.clientX, y: e.clientY };
            if (dx !== 0 || dy !== 0) {
              onLookDelta(dx, dy);
            }
          }}
          onPointerUp={(e) => {
            if (firePointerId.current === e.pointerId) stopFire();
          }}
          onPointerCancel={(e) => {
            if (firePointerId.current === e.pointerId) stopFire();
          }}
          className={`comic-btn w-[74px] h-[74px] rounded-full flex flex-col items-center justify-center text-white ${
            fireActive ? 'bg-[#D63031] scale-95' : 'bg-[#FF5252]/95'
          }`}
        >
          <Crosshair className="w-7 h-7" />
          <span className="text-[10px] font-black leading-none mt-0.5 comic-outline-sm">شلیک</span>
        </button>
      </div>
    </div>
  );
}

function ScopeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
      <circle cx="12" cy="12" r="7" fill="none" stroke="#1A1820" strokeWidth="2.2" />
      <path d="M12 2v5M12 17v5M2 12h5M17 12h5" stroke="#1A1820" strokeWidth="2.2" />
      <circle cx="12" cy="12" r="1.8" fill="#FF3838" />
    </svg>
  );
}
