import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowUp, Crosshair, Eye, Repeat, RotateCw, ShieldAlert, ShoppingCart, Swords, Wind } from 'lucide-react';
import { ActiveSlot, TouchLayoutSettings } from '../game/types';

interface TouchControlsProps {
  visible: boolean;
  scoped: boolean;
  crouching: boolean;
  canBuy: boolean;
  nearBombDefuse: boolean;
  nearBombPlant?: boolean;
  activeSlot?: ActiveSlot;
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
  onQuickSwitch?: () => void;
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
  nearBombPlant = false,
  activeSlot = 2,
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
  onQuickSwitch,
  onOpenBuy,
  onDefuse,
}: TouchControlsProps) {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });
  const firePointerId = useRef<number | null>(null);
  const fireLast = useRef({ x: 0, y: 0 });
  const crouchPointerId = useRef<number | null>(null);
  const defusePointerId = useRef<number | null>(null);

  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);
  const [fireActive, setFireActive] = useState(false);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 844,
    h: typeof window !== 'undefined' ? window.innerHeight : 390,
  }));

  const callbacksRef = useRef({ onMove, onFire, onCrouch, onDefuse });
  callbacksRef.current = { onMove, onFire, onCrouch, onDefuse };

  const resetAllTouches = useCallback(() => {
    stickPointerId.current = null;
    lookPointerId.current = null;
    firePointerId.current = null;
    crouchPointerId.current = null;
    defusePointerId.current = null;
    setStickActive(false);
    setFireActive(false);
    setKnob({ x: 0, y: 0 });
    callbacksRef.current.onMove(0, 0);
    callbacksRef.current.onFire(false);
    callbacksRef.current.onCrouch(false);
    callbacksRef.current.onDefuse(false);
  }, []);

  // Recompute clamped button offsets on resize / orientationchange / fullscreenchange
  // and guarantee no touch stays stuck on blur, visibilitychange, pointercancel, or pointerup
  useEffect(() => {
    const syncViewport = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    const onOrientation = () => {
      resetAllTouches();
      syncViewport();
      window.setTimeout(syncViewport, 140);
    };
    const onVisibility = () => {
      if (document.hidden) resetAllTouches();
    };
    const onGlobalPointerEnd = (e: PointerEvent) => {
      if (stickPointerId.current === e.pointerId) {
        stickPointerId.current = null;
        setStickActive(false);
        setKnob({ x: 0, y: 0 });
        callbacksRef.current.onMove(0, 0);
      }
      if (lookPointerId.current === e.pointerId) {
        lookPointerId.current = null;
      }
      if (firePointerId.current === e.pointerId) {
        firePointerId.current = null;
        setFireActive(false);
        callbacksRef.current.onFire(false);
      }
      if (crouchPointerId.current === e.pointerId) {
        crouchPointerId.current = null;
        callbacksRef.current.onCrouch(false);
      }
      if (defusePointerId.current === e.pointerId) {
        defusePointerId.current = null;
        callbacksRef.current.onDefuse(false);
      }
    };

    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', onOrientation);
    document.addEventListener('fullscreenchange', onOrientation);
    document.addEventListener('webkitfullscreenchange', onOrientation);
    window.visualViewport?.addEventListener('resize', syncViewport);
    window.addEventListener('blur', resetAllTouches);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointerup', onGlobalPointerEnd);
    window.addEventListener('pointercancel', onGlobalPointerEnd);

    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', onOrientation);
      document.removeEventListener('fullscreenchange', onOrientation);
      document.removeEventListener('webkitfullscreenchange', onOrientation);
      window.visualViewport?.removeEventListener('resize', syncViewport);
      window.removeEventListener('blur', resetAllTouches);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerup', onGlobalPointerEnd);
      window.removeEventListener('pointercancel', onGlobalPointerEnd);
    };
  }, [resetAllTouches]);

  useEffect(() => {
    if (!visible) resetAllTouches();
  }, [visible, resetAllTouches]);

  if (!visible) return null;

  // Clamp scale & offsets inside viewport so buttons are never pushed off-screen on compact phones
  const safeScale = Math.min(touchLayout.buttonScale, Math.max(0.7, viewport.h / 365));
  const stickSize = Math.round(98 * safeScale);
  const knobSize = Math.round(42 * safeScale);
  const maxOffsetX = Math.max(8, Math.round(viewport.w * 0.16));
  const maxOffsetY = Math.max(8, Math.round(viewport.h * 0.22));
  const clampedStickX = Math.min(touchLayout.stickOffsetX, maxOffsetX);
  const clampedStickY = Math.min(touchLayout.stickOffsetY, maxOffsetY);
  const clampedFireX = Math.min(touchLayout.fireOffsetX, maxOffsetX);
  const clampedFireY = Math.min(touchLayout.fireOffsetY, maxOffsetY);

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
      {/* Right-side swipe-to-look area */}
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

      {/* Left Movement Joystick with safe-area insets */}
      <div
        ref={stickRef}
        role="application"
        aria-label="جوی‌استیک حرکت"
        data-testid="touch-joystick"
        className="pointer-events-auto fixed rounded-full border-[3px] border-[#1A1820] bg-[#FFFDF2]/40 shadow-[0_3px_0_rgba(26,24,32,0.7)] flex items-center justify-center"
        style={{
          touchAction: 'none',
          left: `calc(max(6px, env(safe-area-inset-left)) + ${clampedStickX}px)`,
          bottom: `calc(max(6px, env(safe-area-inset-bottom)) + ${clampedStickY}px)`,
          width: `${stickSize}px`,
          height: `${stickSize}px`,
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
            width: `${knobSize}px`,
            height: `${knobSize}px`,
            transform: `translate(${knob.x}px, ${knob.y}px)`,
          }}
        />
      </div>

      {/* Right Action Cluster with safe-area insets & clamped scale */}
      <div
        className="pointer-events-auto fixed flex items-end gap-2 origin-bottom-right"
        style={{
          touchAction: 'none',
          right: `calc(max(6px, env(safe-area-inset-right)) + ${clampedFireX}px)`,
          bottom: `calc(max(6px, env(safe-area-inset-bottom)) + ${clampedFireY}px)`,
          transform: `scale(${safeScale})`,
        }}
      >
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

          {(nearBombDefuse || nearBombPlant) && (
            <button
              type="button"
              tabIndex={-1}
              aria-label={nearBombPlant ? 'کارگذاری بمب' : 'خنثی‌سازی'}
              style={{ touchAction: 'none' }}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (defusePointerId.current !== null) return;
                safeCapture(e.currentTarget, e.pointerId);
                defusePointerId.current = e.pointerId;
                onDefuse(true);
              }}
              onPointerUp={(e) => {
                if (defusePointerId.current === e.pointerId) {
                  defusePointerId.current = null;
                  onDefuse(false);
                }
              }}
              onPointerCancel={(e) => {
                if (defusePointerId.current === e.pointerId) {
                  defusePointerId.current = null;
                  onDefuse(false);
                }
              }}
              className={`comic-btn w-12 h-11 rounded-xl flex flex-col items-center justify-center ${
                nearBombPlant ? 'bg-[#FF5252] text-white comic-outline-sm' : 'bg-[#FF9F43] text-[#1A1820]'
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              <span className="text-[8px] font-black leading-none mt-0.5">
                {nearBombPlant ? 'کارگذاری' : 'خنثی'}
              </span>
            </button>
          )}

          {onQuickSwitch && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="تغییر سریع سلاح"
              style={{ touchAction: 'none' }}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onQuickSwitch();
              }}
              className="comic-btn w-10 h-10 rounded-xl bg-[#A29BFE]/90 flex flex-col items-center justify-center text-[#1A1820]"
            >
              <Repeat className="w-3.5 h-3.5" />
              <span className="text-[8px] font-black leading-none mt-0.5">سوئیچ</span>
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
            aria-label={activeSlot === 3 ? 'ضربه سنگین چاقو' : 'اسکوپ'}
            style={{ touchAction: 'none' }}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onScope();
            }}
            className={`comic-btn w-11 h-11 rounded-xl flex flex-col items-center justify-center text-[#1A1820] ${
              activeSlot === 3 ? 'bg-[#FF9F43]' : scoped ? 'bg-[#FFD54F]' : 'bg-[#FFFDF2]/85'
            }`}
          >
            {activeSlot === 3 ? <Swords className="w-4 h-4" /> : <ScopeIcon />}
            <span className="text-[9px] font-black leading-none mt-0.5">
              {activeSlot === 3 ? 'سنگین' : 'اسکوپ'}
            </span>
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
              if (crouchPointerId.current !== null) return;
              safeCapture(e.currentTarget, e.pointerId);
              crouchPointerId.current = e.pointerId;
              onCrouch(true);
            }}
            onPointerUp={(e) => {
              if (crouchPointerId.current === e.pointerId) {
                crouchPointerId.current = null;
                onCrouch(false);
              }
            }}
            onPointerCancel={(e) => {
              if (crouchPointerId.current === e.pointerId) {
                crouchPointerId.current = null;
                onCrouch(false);
              }
            }}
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

        {/* PRIMARY FIRE + DRAG-TO-LOOK BUTTON */}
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
