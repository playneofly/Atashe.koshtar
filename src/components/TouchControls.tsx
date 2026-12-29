import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowUp, Crosshair, Eye, Repeat, RotateCw, ShieldAlert, ShoppingCart, Swords, Wind } from 'lucide-react';
import { ActiveSlot, TouchLayoutSettings } from '../game/types';

interface TouchControlsProps {
  visible: boolean;
  scoped: boolean;
  crouching: boolean;
  canBuy: boolean;
  freezeTime?: boolean;
  nearBombDefuse: boolean;
  nearBombPlant?: boolean;
  activeSlot?: ActiveSlot;
  touchLayout: TouchLayoutSettings;
  showTouchDebug?: boolean;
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

interface ActivePointer {
  id: number;
  role: 'move' | 'look' | 'fire' | 'scope' | 'crouch' | 'defuse' | 'jump' | 'slide' | 'reload' | 'inspect' | 'quickSwitch' | 'buy';
  lastX: number;
  lastY: number;
  targetName: string;
}

export function TouchControls({
  visible,
  scoped,
  crouching,
  canBuy,
  freezeTime = false,
  nearBombDefuse,
  nearBombPlant = false,
  activeSlot = 2,
  touchLayout,
  showTouchDebug = false,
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
  const rootRef = useRef<HTMLDivElement | null>(null);
  const stickRef = useRef<HTMLDivElement | null>(null);
  const pointersRef = useRef<Map<number, ActivePointer>>(new Map());

  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);
  const [fireActive, setFireActive] = useState(false);
  const [debugPoints, setDebugPoints] = useState<ActivePointer[]>([]);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 844,
    h: typeof window !== 'undefined' ? window.innerHeight : 390,
  }));

  const callbacksRef = useRef({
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
    onDefuse,
  });
  callbacksRef.current = {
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
    onDefuse,
  };

  const showTouchDebugRef = useRef(showTouchDebug);
  showTouchDebugRef.current = showTouchDebug;
  const freezeTimeRef = useRef(freezeTime);
  freezeTimeRef.current = freezeTime;

  const syncDebugState = useCallback(() => {
    if (showTouchDebugRef.current) {
      setDebugPoints(Array.from(pointersRef.current.values()).map((p) => ({ ...p })));
    } else {
      setDebugPoints((prev) => (prev.length > 0 ? [] : prev));
    }
  }, []);

  const updateJoystickFromPointer = useCallback((clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    let dx = clientX - (rect.left + rect.width / 2);
    let dy = clientY - (rect.top + rect.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > MAX_RADIUS) {
      dx = (dx / d) * MAX_RADIUS;
      dy = (dy / d) * MAX_RADIUS;
    }
    setKnob({ x: dx, y: dy });
    callbacksRef.current.onMove(dx / MAX_RADIUS, -dy / MAX_RADIUS);
  }, []);

  const evaluatePointerStates = useCallback(() => {
    let hasMove = false;
    let hasFire = false;
    let hasCrouch = false;
    let hasDefuse = false;

    pointersRef.current.forEach((ptr) => {
      if (ptr.role === 'move') hasMove = true;
      if (ptr.role === 'fire') hasFire = true;
      if (ptr.role === 'crouch') hasCrouch = true;
      if (ptr.role === 'defuse') hasDefuse = true;
    });

    setStickActive(hasMove);
    setFireActive(hasFire);
    if (!hasMove) {
      setKnob({ x: 0, y: 0 });
      callbacksRef.current.onMove(0, 0);
    }
    callbacksRef.current.onFire(hasFire);
    callbacksRef.current.onCrouch(hasCrouch);
    callbacksRef.current.onDefuse(hasDefuse);
  }, []);

  const resetAllTouches = useCallback(() => {
    pointersRef.current.clear();
    setStickActive(false);
    setFireActive(false);
    setKnob({ x: 0, y: 0 });
    setDebugPoints([]);
    callbacksRef.current.onMove(0, 0);
    callbacksRef.current.onFire(false);
    callbacksRef.current.onCrouch(false);
    callbacksRef.current.onDefuse(false);
  }, []);

  // When freezeTime ends, reset all touches so nothing is queued!
  const prevFreezeRef = useRef(freezeTime);
  useEffect(() => {
    if (prevFreezeRef.current && !freezeTime) {
      resetAllTouches();
    }
    prevFreezeRef.current = freezeTime;
  }, [freezeTime, resetAllTouches]);

  // Track active pointers via window-level listeners (NO setPointerCapture on pointer-events-none wrapper!)
  // so multitouch (joystick + look + fire simultaneously) works reliably on iOS Safari, Android Chrome & WebViews.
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
    const onGlobalMove = (e: PointerEvent) => {
      const ptr = pointersRef.current.get(e.pointerId);
      if (!ptr) return;

      const dx = e.clientX - ptr.lastX;
      const dy = e.clientY - ptr.lastY;
      ptr.lastX = e.clientX;
      ptr.lastY = e.clientY;

      if (ptr.role === 'move') {
        if (!freezeTimeRef.current) {
          updateJoystickFromPointer(e.clientX, e.clientY);
        }
      } else if (ptr.role === 'look' || ptr.role === 'fire' || ptr.role === 'scope') {
        if (dx !== 0 || dy !== 0) {
          callbacksRef.current.onLookDelta(dx, dy);
        }
      }
      if (showTouchDebugRef.current) syncDebugState();
    };
    const onGlobalEnd = (e: PointerEvent) => {
      if (!pointersRef.current.has(e.pointerId)) return;
      pointersRef.current.delete(e.pointerId);
      evaluatePointerStates();
      syncDebugState();
    };

    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', onOrientation);
    document.addEventListener('fullscreenchange', onOrientation);
    document.addEventListener('webkitfullscreenchange', onOrientation);
    window.visualViewport?.addEventListener('resize', syncViewport);
    window.addEventListener('blur', resetAllTouches);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointermove', onGlobalMove, { passive: true });
    window.addEventListener('pointerup', onGlobalEnd);
    window.addEventListener('pointercancel', onGlobalEnd);

    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', onOrientation);
      document.removeEventListener('fullscreenchange', onOrientation);
      document.removeEventListener('webkitfullscreenchange', onOrientation);
      window.visualViewport?.removeEventListener('resize', syncViewport);
      window.removeEventListener('blur', resetAllTouches);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointermove', onGlobalMove);
      window.removeEventListener('pointerup', onGlobalEnd);
      window.removeEventListener('pointercancel', onGlobalEnd);
    };
  }, [resetAllTouches, syncDebugState, evaluatePointerStates, updateJoystickFromPointer]);

  // Prevent iOS/Android browser scroll/zoom/gesture hijacking on active touch zones without breaking buy click
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !visible) return;
    const onTouchMove = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-touch-role]')) {
        e.preventDefault();
      }
    };
    root.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => {
      root.removeEventListener('touchmove', onTouchMove);
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) resetAllTouches();
  }, [visible, resetAllTouches]);

  if (!visible) return null;

  const handlePointerDown = (e: React.PointerEvent) => {
    const target = e.target as HTMLElement | null;
    const roleAttr = target?.closest('[data-touch-role]')?.getAttribute('data-touch-role');
    // Never intercept taps on HUD/modal buttons or non-touch-role interactive controls
    if (!roleAttr && target?.closest('button, a, input, select, textarea, [data-hud-interactive="true"]')) {
      return;
    }

    // Never preventDefault on the buy button so mobile click events always fire reliably
    if (roleAttr === 'buy') {
      return;
    }

    if (e.cancelable) {
      e.preventDefault();
    }

    const isFreeze = freezeTimeRef.current;
    let role: ActivePointer['role'] = 'look';
    let targetName = 'ناحیه نگاه (Look)';

    if (roleAttr === 'move') {
      if (isFreeze) {
        role = 'look';
        targetName = 'نگاه (زمان فریز)';
      } else {
        role = 'move';
        targetName = 'جوی‌استیک';
        setStickActive(true);
        updateJoystickFromPointer(e.clientX, e.clientY);
      }
    } else if (roleAttr) {
      role = roleAttr as ActivePointer['role'];
      targetName = roleAttr;
      if (role === 'fire') {
        if (isFreeze) {
          role = 'look';
          targetName = 'نگاه (زمان فریز)';
        } else {
          setFireActive(true);
          callbacksRef.current.onFire(true);
        }
      } else if (role === 'jump') {
        if (!isFreeze) callbacksRef.current.onJump();
      } else if (role === 'crouch') {
        if (!isFreeze) callbacksRef.current.onCrouch(true);
      } else if (role === 'slide') {
        if (!isFreeze) callbacksRef.current.onSlide();
      } else if (role === 'reload') {
        if (!isFreeze) callbacksRef.current.onReload();
      } else if (role === 'scope') {
        callbacksRef.current.onScope();
      } else if (role === 'inspect') {
        callbacksRef.current.onInspect();
      } else if (role === 'quickSwitch') {
        callbacksRef.current.onQuickSwitch?.();
      } else if (role === 'defuse') {
        if (!isFreeze) callbacksRef.current.onDefuse(true);
      }
    }

    pointersRef.current.set(e.pointerId, {
      id: e.pointerId,
      role,
      lastX: e.clientX,
      lastY: e.clientY,
      targetName,
    });
    syncDebugState();
  };

  // Scale & offsets
  const safeScale = Math.min(touchLayout.buttonScale, Math.max(0.7, viewport.h / 365));
  const stickSize = Math.round(98 * safeScale);
  const knobSize = Math.round(42 * safeScale);
  const maxOffsetX = Math.max(8, Math.round(viewport.w * 0.16));
  const maxOffsetY = Math.max(8, Math.round(viewport.h * 0.22));
  const clampedStickX = Math.min(touchLayout.stickOffsetX, maxOffsetX);
  const clampedStickY = Math.min(touchLayout.stickOffsetY, maxOffsetY);
  const clampedFireX = Math.min(touchLayout.fireOffsetX, maxOffsetX);
  const clampedFireY = Math.min(touchLayout.fireOffsetY, maxOffsetY);

  return (
    <div
      ref={rootRef}
      dir="ltr"
      className="fixed inset-0 pointer-events-none z-20 overflow-hidden select-none"
      style={{ touchAction: 'none', WebkitUserSelect: 'none' }}
      onPointerDown={handlePointerDown}
    >
      {/* Central Screen-Covering Look & Blank Space Zone (Pointer Events Auto) */}
      <div
        aria-label="ناحیه چرخش دوربین سراسری"
        data-testid="touch-look-zone"
        data-touch-role="look"
        className="pointer-events-auto absolute inset-0 z-0"
        style={{ touchAction: 'none' }}
      />

      {/* Left Movement Joystick (Pointer Events Auto) */}
      <div
        ref={stickRef}
        role="application"
        aria-label="جوی‌استیک حرکت"
        data-testid="touch-joystick"
        data-touch-role="move"
        className={`pointer-events-auto fixed rounded-full border-[3px] border-[#1A1820] bg-[#FFFDF2]/40 shadow-[0_3px_0_rgba(26,24,32,0.7)] flex items-center justify-center z-10 transition-opacity ${
          freezeTime ? 'opacity-35 pointer-events-none' : ''
        }`}
        style={{
          touchAction: 'none',
          left: `calc(max(6px, env(safe-area-inset-left)) + ${clampedStickX}px)`,
          bottom: `calc(max(6px, env(safe-area-inset-bottom)) + ${clampedStickY}px)`,
          width: `${stickSize}px`,
          height: `${stickSize}px`,
        }}
      >
        <div
          className={`rounded-full border-[3px] border-[#1A1820] shadow-[0_2px_0_#1A1820] pointer-events-none ${
            stickActive ? 'bg-[#FFD54F]' : 'bg-[#FFFDF2]/90'
          }`}
          style={{
            width: `${knobSize}px`,
            height: `${knobSize}px`,
            transform: `translate(${knob.x}px, ${knob.y}px)`,
          }}
        />
      </div>

      {/* Right Action Cluster (Pointer Events Auto) */}
      <div
        className="pointer-events-auto fixed flex items-end gap-2 origin-bottom-right z-10"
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
              data-touch-role="buy"
              onClick={(e) => {
                e.stopPropagation();
                onOpenBuy();
              }}
              className="pointer-events-auto comic-btn w-11 h-11 rounded-xl bg-[#FFD54F] flex flex-col items-center justify-center text-[#1A1820] cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4 pointer-events-none" />
              <span className="text-[9px] font-black leading-none mt-0.5 pointer-events-none">خرید</span>
            </button>
          )}

          {(nearBombDefuse || nearBombPlant) && (
            <button
              type="button"
              tabIndex={-1}
              aria-label={nearBombPlant ? 'کارگذاری بمب' : 'خنثی‌سازی'}
              data-touch-role="defuse"
              className={`pointer-events-auto comic-btn w-12 h-11 rounded-xl flex flex-col items-center justify-center cursor-pointer ${
                nearBombPlant ? 'bg-[#FF5252] text-white comic-outline-sm' : 'bg-[#FF9F43] text-[#1A1820]'
              }`}
            >
              <ShieldAlert className="w-4 h-4 pointer-events-none" />
              <span className="text-[8px] font-black leading-none mt-0.5 pointer-events-none">
                {nearBombPlant ? 'کارگذاری' : 'خنثی'}
              </span>
            </button>
          )}

          {onQuickSwitch && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="تغییر سریع سلاح"
              data-touch-role="quickSwitch"
              className="pointer-events-auto comic-btn w-10 h-10 rounded-xl bg-[#A29BFE]/90 flex flex-col items-center justify-center text-[#1A1820] cursor-pointer"
            >
              <Repeat className="w-3.5 h-3.5 pointer-events-none" />
              <span className="text-[8px] font-black leading-none mt-0.5 pointer-events-none">سوئیچ</span>
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            aria-label="بازرسی سلاح"
            data-touch-role="inspect"
            className="pointer-events-auto comic-btn w-10 h-10 rounded-xl bg-[#FFFDF2]/85 flex flex-col items-center justify-center text-[#1A1820] cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 pointer-events-none" />
            <span className="text-[8px] font-black leading-none mt-0.5 pointer-events-none">دید</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={activeSlot === 3 ? 'ضربه سنگین چاقو' : 'اسکوپ'}
            data-touch-role="scope"
            className={`pointer-events-auto comic-btn w-11 h-11 rounded-xl flex flex-col items-center justify-center text-[#1A1820] cursor-pointer ${
              activeSlot === 3 ? 'bg-[#FF9F43]' : scoped ? 'bg-[#FFD54F]' : 'bg-[#FFFDF2]/85'
            }`}
          >
            {activeSlot === 3 ? <Swords className="w-4 h-4 pointer-events-none" /> : <ScopeIcon />}
            <span className="text-[9px] font-black leading-none mt-0.5 pointer-events-none">
              {activeSlot === 3 ? 'سنگین' : 'اسکوپ'}
            </span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="خشاب‌گذاری"
            data-touch-role="reload"
            className={`pointer-events-auto comic-btn w-11 h-11 rounded-xl bg-[#FFD54F]/92 flex flex-col items-center justify-center text-[#1A1820] cursor-pointer transition-opacity ${
              freezeTime ? 'opacity-35 pointer-events-none' : ''
            }`}
          >
            <RotateCw className="w-4 h-4 pointer-events-none" />
            <span className="text-[9px] font-black leading-none mt-0.5 pointer-events-none">خشاب</span>
          </button>
        </div>

        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            tabIndex={-1}
            aria-label="اسلاید"
            data-touch-role="slide"
            className={`pointer-events-auto comic-btn w-11 h-11 rounded-2xl bg-[#4FC3F7]/92 flex flex-col items-center justify-center text-[#1A1820] cursor-pointer transition-opacity ${
              freezeTime ? 'opacity-35 pointer-events-none' : ''
            }`}
          >
            <Wind className="w-4 h-4 pointer-events-none" />
            <span className="text-[8px] font-black leading-none mt-0.5 pointer-events-none">اسلاید</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="نشستن"
            data-touch-role="crouch"
            className={`pointer-events-auto comic-btn w-11 h-11 rounded-2xl flex flex-col items-center justify-center text-[#1A1820] cursor-pointer transition-opacity ${
              crouching ? 'bg-[#FFD54F]' : 'bg-[#FFFDF2]/85'
            } ${freezeTime ? 'opacity-35 pointer-events-none' : ''}`}
          >
            <ArrowDownToLine className="w-4 h-4 pointer-events-none" />
            <span className="text-[8px] font-black leading-none mt-0.5 pointer-events-none">نشستن</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="پرش"
            data-touch-role="jump"
            className={`pointer-events-auto comic-btn w-12 h-12 rounded-full bg-[#2ED573]/95 flex flex-col items-center justify-center text-white cursor-pointer transition-opacity ${
              freezeTime ? 'opacity-35 pointer-events-none' : ''
            }`}
          >
            <ArrowUp className="w-5 h-5 pointer-events-none" />
            <span className="text-[8px] font-black leading-none comic-outline-sm pointer-events-none">پرش</span>
          </button>
        </div>

        {/* PRIMARY FIRE + DRAG-TO-LOOK BUTTON */}
        <button
          type="button"
          tabIndex={-1}
          aria-label="شلیک"
          data-testid="touch-fire"
          data-touch-role="fire"
          className={`pointer-events-auto comic-btn w-[74px] h-[74px] rounded-full flex flex-col items-center justify-center text-white cursor-pointer transition-opacity ${
            fireActive ? 'bg-[#D63031] scale-95' : 'bg-[#FF5252]/95'
          } ${freezeTime ? 'opacity-35 pointer-events-none' : ''}`}
        >
          <Crosshair className="w-7 h-7 pointer-events-none" />
          <span className="text-[10px] font-black leading-none mt-0.5 comic-outline-sm pointer-events-none">شلیک</span>
        </button>
      </div>

      {/* Temporary Touch Debug Overlay */}
      {showTouchDebug && debugPoints.length > 0 && (
        <div className="absolute inset-0 pointer-events-none z-50">
          {debugPoints.map((pt) => (
            <div
              key={pt.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none"
              style={{ left: pt.lastX, top: pt.lastY }}
            >
              <div className="w-10 h-10 rounded-full border-2 border-[#FFD54F] bg-[#9B59B6]/60 flex items-center justify-center text-[10px] font-black text-white animate-ping" />
              <div className="absolute w-6 h-6 rounded-full bg-[#FF3838] flex items-center justify-center text-[10px] font-black text-white shadow">
                {pt.id}
              </div>
              <div className="mt-1 px-1.5 py-0.5 rounded bg-[#1A1820]/85 text-[9px] font-black text-[#FFD54F] whitespace-nowrap">
                {pt.role} ({Math.round(pt.lastX)}, {Math.round(pt.lastY)})
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ScopeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 pointer-events-none" aria-hidden="true">
      <circle cx="12" cy="12" r="7" fill="none" stroke="#1A1820" strokeWidth="2.2" />
      <path d="M12 2v5M12 17v5M2 12h5M17 12h5" stroke="#1A1820" strokeWidth="2.2" />
      <circle cx="12" cy="12" r="1.8" fill="#FF3838" />
    </svg>
  );
}
