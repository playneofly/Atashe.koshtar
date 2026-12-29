import React, { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Flame, Sparkles, Crown } from 'lucide-react';
import { getItem } from '../game/arsenal';
import { SKIN_MAP } from '../game/cosmetics';
import { toFaDigits } from '../game/rules';
import { WeaponPreview3D } from './WeaponPreview3D';

interface MenuPromoCarouselProps {
  onOpenGalaxyDraw: () => void;
  onOpenEmberDragon: () => void;
  onOpenSubscription: () => void;
  isSubscribed: boolean;
  daysLeft: number;
}

const SLIDE_COUNT = 3;

export function MenuPromoCarousel({
  onOpenGalaxyDraw,
  onOpenEmberDragon,
  onOpenSubscription,
  isSubscribed,
  daysLeft,
}: MenuPromoCarouselProps) {
  const [index, setIndex] = useState(0);
  const dragStartXRef = useRef<number | null>(null);
  const draggedRef = useRef(false);

  const awpItem = useMemo(() => getItem('awp'), []);
  const m4Item = useMemo(() => getItem('m4a1s'), []);
  const saturnSkin = SKIN_MAP.awp_saturn;
  const emberSkin = SKIN_MAP.m4a1s_ember_dragon;

  const goPrev = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setIndex((prev) => (prev - 1 + SLIDE_COUNT) % SLIDE_COUNT);
  };

  const goNext = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setIndex((prev) => (prev + 1) % SLIDE_COUNT);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    dragStartXRef.current = e.clientX;
    draggedRef.current = false;
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (dragStartXRef.current === null) return;
    const dx = e.clientX - dragStartXRef.current;
    dragStartXRef.current = null;
    if (Math.abs(dx) > 36) {
      draggedRef.current = true;
      // Swipe right -> previous, swipe left -> next (works naturally in landscape)
      if (dx > 0) goPrev();
      else goNext();
    }
  };

  const handleAction = () => {
    if (draggedRef.current) {
      draggedRef.current = false;
      return;
    }
    if (index === 0) onOpenGalaxyDraw();
    else if (index === 1) onOpenEmberDragon();
    else onOpenSubscription();
  };

  const activeTestId =
    index === 0
      ? 'btn-open-galaxy-draw'
      : index === 1
        ? 'btn-open-ember-dragon-draw'
        : 'btn-open-atashi-menu';

  const cardBg =
    index === 0
      ? 'linear-gradient(155deg, rgba(16,9,36,0.92) 0%, rgba(36,16,74,0.90) 58%, rgba(10,14,28,0.94) 100%)'
      : index === 1
        ? 'linear-gradient(155deg, rgba(38,11,10,0.92) 0%, rgba(76,22,12,0.90) 58%, rgba(14,10,20,0.94) 100%)'
        : 'linear-gradient(155deg, rgba(46,14,18,0.94) 0%, rgba(92,26,14,0.92) 56%, rgba(12,18,34,0.95) 100%)';

  const borderColor =
    index === 0
      ? 'rgba(192,132,252,0.48)'
      : index === 1
        ? 'rgba(255,159,67,0.52)'
        : 'rgba(255,87,34,0.62)';

  const accentGlow =
    index === 0
      ? 'radial-gradient(circle at 30% 25%, rgba(168,85,247,0.34), transparent 62%)'
      : index === 1
        ? 'radial-gradient(circle at 30% 25%, rgba(255,87,34,0.38), transparent 62%)'
        : 'radial-gradient(circle at 30% 25%, rgba(255,107,53,0.42), transparent 62%)';

  return (
    <div
      dir="ltr"
      className="pointer-events-auto flex flex-col gap-1.5 w-[166px] sm:w-[208px] shrink-0 select-none"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        dragStartXRef.current = null;
      }}
      style={{ touchAction: 'pan-y' }}
    >
      <div
        role="button"
        tabIndex={0}
        data-testid={activeTestId}
        onClick={handleAction}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleAction();
          }
        }}
        className="relative w-full rounded-2xl overflow-hidden cursor-pointer transition-all duration-200 active:scale-[0.98] shadow-[0_12px_28px_rgba(0,0,0,0.5)] backdrop-blur-md border"
        style={{ background: cardBg, borderColor }}
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: accentGlow }}
          aria-hidden="true"
        />

        {/* Slide Top Eyebrow */}
        <div
          dir="rtl"
          className="relative z-10 flex items-center justify-between px-2.5 pt-2 pb-1 text-[10px] font-black"
        >
          <span
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/10 border border-white/10"
            style={{ color: index === 0 ? '#E9D5FF' : '#FED7AA' }}
          >
            {index === 0 ? (
              <Sparkles className="w-3 h-3 text-[#C084FC]" />
            ) : index === 1 ? (
              <Flame className="w-3 h-3 text-[#FF9F43]" />
            ) : (
              <Crown className="w-3 h-3 text-[#FFD54F]" />
            )}
            <span>{index === 2 ? 'ویژه' : 'قرعه‌کشی'}</span>
          </span>

          {index === 2 && isSubscribed ? (
            <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[9px] font-black whitespace-nowrap">
              فعال، {toFaDigits(daysLeft)} روز
            </span>
          ) : (
            <span className="text-[9px] text-white/60 font-bold">
              {toFaDigits(index + 1)}/{toFaDigits(SLIDE_COUNT)}
            </span>
          )}
        </div>

        {/* Visual Showcase */}
        <div className="relative z-10 w-full h-[78px] sm:h-[96px] flex items-center justify-center px-2">
          {index === 0 && (
            <WeaponPreview3D
              item={awpItem}
              skin={saturnSkin}
              transparentBg
              interactive={false}
              enableBloom={false}
              className="w-full h-full pointer-events-none"
            />
          )}
          {index === 1 && m4Item && emberSkin && (
            <WeaponPreview3D
              item={m4Item}
              skin={emberSkin}
              transparentBg
              interactive={false}
              enableBloom={false}
              className="w-full h-full pointer-events-none"
            />
          )}
          {index === 2 && (
            <div className="flex flex-col items-center justify-center gap-1 text-center">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#FF5722] via-[#FF4757] to-[#FFA502] p-[2px] shadow-[0_0_24px_rgba(255,87,34,0.55)]">
                <div className="w-full h-full rounded-[14px] bg-[#140B12] flex items-center justify-center">
                  <Flame className="w-7 h-7 sm:w-8 sm:h-8 text-[#FF9F43] fill-[#FF5722] animate-pulse" />
                </div>
              </div>
              <span className="text-[9px] sm:text-[10px] font-bold text-orange-100/90 leading-tight">
                ۲× پوکه و XP • چرخش رایگان • ایموت
              </span>
            </div>
          )}
        </div>

        {/* Footer Title */}
        <div
          dir="rtl"
          className="relative z-10 flex items-center justify-between gap-1 px-2.5 py-2 bg-[#070D19]/75 border-t border-white/10"
        >
          <span className="text-[11px] sm:text-xs font-black text-white truncate">
            {index === 0
              ? 'قرعه‌کشی کهکشانی'
              : index === 1
                ? 'اژدهای آتشین'
                : 'اشتراک آتشی ویژه'}
          </span>
          <span
            className="text-[10px] font-black shrink-0"
            style={{ color: index === 0 ? '#C084FC' : '#FF9F43' }}
          >
            {index === 2 && isSubscribed ? 'مشاهده' : 'باز کردن'}
          </span>
        </div>
      </div>

      {/* Subtle Prev / Dots / Next Controls */}
      <div className="flex items-center justify-between px-1">
        <button
          type="button"
          onClick={goPrev}
          aria-label="کارت قبلی"
          className="w-6 h-6 rounded-lg bg-[#0B1222]/80 hover:bg-[#16233E] border border-white/12 text-white/80 flex items-center justify-center cursor-pointer active:scale-95"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        <div className="flex items-center gap-1.5" role="tablist" aria-label="پیشنهادهای ویژه">
          {[0, 1, 2].map((i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={index === i}
              aria-label={`اسلاید ${toFaDigits(i + 1)}`}
              onClick={() => setIndex(i)}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                index === i
                  ? 'w-5 bg-gradient-to-r from-[#FF5722] to-[#FF9F43]'
                  : 'w-1.5 bg-white/30 hover:bg-white/50'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={goNext}
          aria-label="کارت بعدی"
          className="w-6 h-6 rounded-lg bg-[#0B1222]/80 hover:bg-[#16233E] border border-white/12 text-white/80 flex items-center justify-center cursor-pointer active:scale-95"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
