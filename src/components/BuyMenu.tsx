import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Play, ShoppingCart, X } from 'lucide-react';
import { ArsenalItem, CATEGORY_META, getByCategory, WeaponCategory } from '../game/arsenal';
import { formatMoneyFa, toFaDigits } from '../game/rules';
import { BuyFeedback, FPS_CONSTANTS, HudSnapshot } from '../game/types';
import { WeaponSilhouette } from './Icons';
import { WeaponPreview3D } from './WeaponPreview3D';

interface BuyMenuProps {
  hud: HudSnapshot;
  onBuy: (itemId: string) => BuyFeedback;
  onSkipBuy: () => void;
  onClose: () => void;
}

type CardState = 'affordable' | 'unaffordable' | 'owned';

interface TapGesture {
  id: number;
  itemId: string;
  x: number;
  y: number;
  moved: boolean;
  scrolled: boolean;
}

const SCROLL_DRAG_THRESHOLD_PX = 10;
const SCROLL_COOLDOWN_MS = 180;

export function BuyMenu({ hud, onBuy, onSkipBuy, onClose }: BuyMenuProps) {
  const [category, setCategory] = useState<WeaponCategory>('rifle');
  const [selectedId, setSelectedId] = useState<string>('ak47');
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: React.ReactNode } | null>(null);
  const [shakingCard, setShakingCard] = useState<{ id: string; seq: number } | null>(null);
  const [missingNotice, setMissingNotice] = useState<{ id: string; amount: number } | null>(null);

  const gestureRef = useRef<TapGesture | null>(null);
  const lastScrollAtRef = useRef<number>(0);
  const shakeTimerRef = useRef<number | null>(null);
  const missingTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const shakeSeqRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
      if (missingTimerRef.current !== null) window.clearTimeout(missingTimerRef.current);
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const items = useMemo(() => getByCategory(category), [category]);
  const selected: ArsenalItem = useMemo(
    () => items.find((i) => i.id === selectedId) ?? items[0],
    [items, selectedId],
  );

  const canBuyNow = hud.roundPhase === 'buy' && hud.alive;

  const getGrenadeCount = (itemId: string): number =>
    hud.grenades.reduce((acc, g) => (g.id === itemId ? acc + 1 : acc), 0);

  const isOwned = (item: ArsenalItem): boolean => {
    if (item.id === hud.primaryId) return true;
    if (item.id === hud.pistolId) return true;
    if (item.id === 'zeus_x27' && hud.hasTaser) return true;
    if (item.id === 'kevlar' && hud.armor >= 100) return true;
    if (item.id === 'helmet' && hud.hasHelmet && hud.armor >= 100) return true;
    if (item.id === 'defuse_kit' && hud.hasDefuseKit) return true;
    if (item.subType === 'grenade' && hud.grenades.length >= FPS_CONSTANTS.MAX_GRENADES) return true;
    return false;
  };

  const getCardState = (item: ArsenalItem): CardState => {
    if (isOwned(item)) return 'owned';
    if (hud.money < item.price) return 'unaffordable';
    return 'affordable';
  };

  // Clear missing-money hint immediately if the player becomes able to afford it
  useEffect(() => {
    if (missingNotice) {
      const target = items.find((i) => i.id === missingNotice.id);
      if (!target || hud.money >= target.price || isOwned(target)) {
        setMissingNotice(null);
      }
    }
  });

  const showFeedback = (ok: boolean, msg: React.ReactNode, ms = 1900) => {
    if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
    setFeedback({ ok, msg });
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
      feedbackTimerRef.current = null;
    }, ms);
  };

  const triggerShake = (item: ArsenalItem) => {
    const missing = Math.max(0, item.price - hud.money);
    shakeSeqRef.current += 1;
    const seq = shakeSeqRef.current;

    setShakingCard({ id: item.id, seq });
    setMissingNotice({ id: item.id, amount: missing });
    showFeedback(
      false,
      <>
        پول کافی نداری!{' '}
        <span dir="ltr" className="inline-block tabular-nums">
          {formatMoneyFa(missing)}
        </span>{' '}
        کم داری
      </>,
      2200,
    );

    if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = window.setTimeout(() => {
      setShakingCard((prev) => (prev && prev.seq === seq ? null : prev));
      shakeTimerRef.current = null;
    }, 440);

    if (missingTimerRef.current !== null) window.clearTimeout(missingTimerRef.current);
    missingTimerRef.current = window.setTimeout(() => {
      setMissingNotice((prev) => (prev && prev.id === item.id ? null : prev));
      missingTimerRef.current = null;
    }, 2200);
  };

  const handlePurchaseAttempt = (item: ArsenalItem) => {
    setSelectedId(item.id);
    const state = getCardState(item);

    if (state === 'owned') {
      const msg =
        item.subType === 'grenade'
          ? 'ظرفیت نارنجک‌ها پر است (حداکثر ۴ عدد)'
          : `«${item.shortFa}» قبلاً خریداری شده`;
      showFeedback(true, msg, 1500);
      return;
    }

    if (state === 'unaffordable') {
      onBuy(item.id); // Plays the muted error buzz sound without purchasing
      triggerShake(item);
      return;
    }

    if (!canBuyNow) {
      showFeedback(false, 'فقط در زمان خرید می‌توانید خرید کنید', 1800);
      return;
    }

    const res = onBuy(item.id);
    if (res.ok) {
      showFeedback(true, `«${item.shortFa}» خریداری شد!`, 1700);
    } else if (hud.money < item.price) {
      triggerShake(item);
    } else {
      showFeedback(false, res.reasonFa ?? 'امکان خرید نیست', 1800);
    }
  };

  const handleCardPointerDown = (e: React.PointerEvent<HTMLButtonElement>, itemId: string) => {
    // Ignore non-primary mouse buttons
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    gestureRef.current = {
      id: e.pointerId,
      itemId,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      scrolled: false,
    };
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const g = gestureRef.current;
    if (!g || g.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > SCROLL_DRAG_THRESHOLD_PX) {
      g.moved = true;
    }
  };

  const handleCardPointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    const g = gestureRef.current;
    if (g && g.id === e.pointerId) {
      gestureRef.current = null;
    }
  };

  const handleListScroll = () => {
    lastScrollAtRef.current = Date.now();
    if (gestureRef.current) {
      gestureRef.current.scrolled = true;
    }
  };

  const handleCardClick = (e: React.MouseEvent<HTMLButtonElement>, item: ArsenalItem) => {
    // Keyboard activation (detail === 0) should always work cleanly
    if (e.detail !== 0) {
      const g = gestureRef.current;
      const recentlyScrolled = Date.now() - lastScrollAtRef.current < SCROLL_COOLDOWN_MS;
      const wasDragOrScroll = Boolean(g && g.itemId === item.id && (g.moved || g.scrolled));
      gestureRef.current = null;
      if (wasDragOrScroll || recentlyScrolled) {
        return;
      }
    }
    handlePurchaseAttempt(item);
  };

  const handleCategoryChange = (cat: WeaponCategory) => {
    setCategory(cat);
    setFeedback(null);
    setMissingNotice(null);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    const list = getByCategory(cat);
    if (list.length > 0) setSelectedId(list[0].id);
  };

  const statRows = useMemo(() => {
    if (selected.subType === 'gear' || selected.subType === 'grenade') return [];
    return [
      { label: 'آسیب بدن', pct: Math.min(100, Math.round((selected.bodyDamage / 115) * 100)), val: toFaDigits(selected.bodyDamage), color: '#FF5252' },
      { label: 'آسیب هدشات', pct: Math.min(100, Math.round((selected.headDamage / 240) * 100)), val: toFaDigits(selected.headDamage), color: '#FFD54F' },
      { label: 'نفوذ زره', pct: Math.round(selected.armorPen * 100), val: `${toFaDigits(Math.round(selected.armorPen * 100))}٪`, color: '#4FC3F7' },
      { label: 'نرخ شلیک', pct: Math.min(100, Math.round((selected.fireRate / 16) * 100)), val: toFaDigits(selected.fireRate.toFixed(1)), color: '#2ED573' },
      { label: 'کنترل لگد', pct: Math.max(8, Math.min(100, Math.round((1 - selected.recoilPitch / 0.085) * 100))), val: toFaDigits(Math.max(10, Math.round((1 - selected.recoilPitch / 0.085) * 100))), color: '#A29BFE' },
      { label: 'خشاب', pct: Math.min(100, Math.round((selected.magSize / 150) * 100)), val: `${toFaDigits(selected.magSize)}/${toFaDigits(selected.maxReserve)}`, color: '#FF9F43' },
    ];
  }, [selected]);

  const selectedState = getCardState(selected);
  const selectedMissing = Math.max(0, selected.price - hud.money);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1820]/72 p-1.5 lg:p-4"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="منوی خرید تجهیزات"
        className="comic-box-lg bg-[#FFFDF2] rounded-2xl lg:rounded-3xl w-full max-w-5xl max-h-[96dvh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-5 py-1.5 lg:py-2.5 bg-[#2D3436] text-[#FFFDF2] border-b-[3px] border-[#1A1820]">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <ShoppingCart className="w-5 h-5 text-[#FFD54F] shrink-0" />
            <h2 className="text-base sm:text-xl font-black whitespace-nowrap">منوی خرید</h2>
            <span className="hidden sm:inline-block text-xs font-bold text-[#CFD8DC]">
              راند {toFaDigits(hud.roundNumber)} · {hud.roundPhase === 'buy' ? `زمان خرید: ${toFaDigits(Math.ceil(hud.phaseTimer))}ث` : 'فاز خرید تمام شده'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              dir="ltr"
              className="comic-box bg-[#2ED573] text-[#1A1820] rounded-xl px-2.5 sm:px-3 py-0.5 text-sm sm:text-base font-black tabular-nums"
              data-testid="buy-money"
            >
              {formatMoneyFa(hud.money)}
            </div>
            {hud.roundPhase === 'buy' && (
              <button
                type="button"
                onClick={() => {
                  onSkipBuy();
                  onClose();
                }}
                className="comic-btn px-2.5 sm:px-3 py-1 rounded-xl bg-[#FFD54F] text-[#1A1820] text-xs font-black flex items-center gap-1 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>شروع راند</span>
              </button>
            )}
            <button
              type="button"
              aria-label="بستن منوی خرید"
              onClick={onClose}
              className="comic-btn w-8 h-8 rounded-xl bg-[#FF5252] text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="shrink-0 flex items-center gap-1.5 px-2.5 sm:px-4 py-1.5 lg:py-2 bg-[#EFE9D8] border-b-2 border-[#1A1820]/25 overflow-x-auto">
          {CATEGORY_META.map((c) => {
            const active = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                data-buy-cat={c.id}
                onClick={() => handleCategoryChange(c.id)}
                className={`comic-btn px-2.5 sm:px-3.5 py-1 lg:py-1.5 rounded-xl text-[11px] sm:text-xs font-black whitespace-nowrap cursor-pointer ${
                  active ? 'bg-[#4FC3F7] text-[#1A1820]' : 'bg-[#FFFDF2] text-[#2D3436]'
                }`}
              >
                {c.labelFa}
                <span className="mr-1 opacity-70 tabular-nums">({toFaDigits(c.count)})</span>
              </button>
            );
          })}
        </div>

        {/* Main Body: Item List + 3D Preview & Stats */}
        <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-[1.32fr_1fr] gap-2 lg:gap-3 p-2 lg:p-3.5 overflow-hidden">
          {/* Items Grid */}
          <div
            onScroll={handleListScroll}
            data-testid="buy-items-grid"
            className="modal-scroll min-h-0 overflow-y-auto pl-1 pb-1 grid grid-cols-2 lg:grid-cols-3 auto-rows-max gap-1.5 lg:gap-2 content-start"
          >
            {items.map((item) => {
              const active = selected.id === item.id;
              const state = getCardState(item);
              const grenadeCount = item.subType === 'grenade' ? getGrenadeCount(item.id) : 0;
              const isShaking = shakingCard?.id === item.id;
              const missingHere = missingNotice?.id === item.id ? missingNotice.amount : null;

              const borderClass =
                state === 'owned'
                  ? 'border-[#0984E3]'
                  : state === 'unaffordable'
                    ? 'border-[#C0392B]'
                    : 'border-[#1E8449]';

              const overlayVeilClass =
                state === 'owned'
                  ? 'bg-[#2196F3]/24'
                  : state === 'unaffordable'
                    ? 'bg-[#FF5252]/22'
                    : 'bg-[#2ED573]/22 group-hover:bg-[#2ED573]/30';

              const priceBadgeClass =
                state === 'owned'
                  ? 'bg-white/95 text-[#0652A3] border-[#0984E3]/60'
                  : state === 'unaffordable'
                    ? 'bg-white/95 text-[#921B1B] border-[#C0392B]/60'
                    : 'bg-white/95 text-[#0E5A31] border-[#1E8449]/60';

              const cardShadowClass = active
                ? 'ring-2 ring-[#FFD54F] shadow-[3px_3px_0_#1A1820]'
                : 'shadow-[2px_2px_0_#1A1820]/70';

              return (
                <button
                  key={`${item.id}-${isShaking ? shakingCard.seq : 'still'}`}
                  type="button"
                  data-buy-item={item.id}
                  data-buy-state={state}
                  aria-disabled={state !== 'affordable' || !canBuyNow}
                  onPointerDown={(e) => handleCardPointerDown(e, item.id)}
                  onPointerMove={handleCardPointerMove}
                  onPointerCancel={handleCardPointerCancel}
                  onClick={(e) => handleCardClick(e, item)}
                  className={`group relative overflow-hidden shrink-0 min-h-[84px] text-right rounded-2xl border-[2.5px] bg-white p-0 transition-transform flex flex-col cursor-pointer select-none ${borderClass} ${cardShadowClass} ${
                    isShaking ? 'animate-card-shake' : 'active:scale-[0.98]'
                  }`}
                >
                  {/* Soft semi-transparent state overlay tint (keeps card content readable underneath) */}
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 z-[1] transition-colors ${overlayVeilClass}`}
                  />

                  {/* Top readable card content: Weapon image, name, price */}
                  <div className="relative z-[2] shrink-0 flex flex-col gap-1 p-2 pb-1.5 w-full">
                    <div className="flex items-center justify-between gap-1">
                      <div className="bg-white/92 rounded-lg px-1.5 py-0.5 border border-[#1A1820]/15 flex items-center gap-1 shrink-0">
                        <WeaponSilhouette subType={item.subType} className="w-8 h-4 shrink-0" />
                        {grenadeCount > 0 && (
                          <span className="text-[9px] font-black text-[#0652A3] tabular-nums">
                            ×{toFaDigits(grenadeCount)}
                          </span>
                        )}
                      </div>
                      <span
                        dir="ltr"
                        className={`text-[10px] font-black tabular-nums rounded-lg px-1.5 py-0.5 border ${priceBadgeClass}`}
                      >
                        {formatMoneyFa(item.price)}
                      </span>
                    </div>

                    <div className="text-[11px] sm:text-xs font-black text-[#1A1820] leading-tight truncate drop-shadow-[0_1px_0_rgba(255,255,255,0.9)]">
                      {item.shortFa}
                    </div>
                    <div
                      className="text-[9px] font-extrabold text-[#2D3436] leading-none truncate drop-shadow-[0_1px_0_rgba(255,255,255,0.85)]"
                      dir="ltr"
                    >
                      {item.codeName}
                    </div>
                  </div>

                  {/* State status label band */}
                  {state === 'affordable' && (
                    <div className="relative z-[2] mt-auto shrink-0 w-full px-1.5 py-1 bg-[#1E8449]/92 text-white text-[9.5px] sm:text-[10px] font-black text-center leading-tight border-t border-[#145A32]/50">
                      برای خرید کلیک کنید
                    </div>
                  )}

                  {state === 'unaffordable' && (
                    <div
                      className={`relative z-[2] mt-auto shrink-0 w-full px-1.5 py-1 text-white text-[9.5px] sm:text-[10px] font-black text-center leading-tight border-t border-[#7B241C]/50 flex items-center justify-center gap-1 ${
                        missingHere !== null ? 'bg-[#D63031]' : 'bg-[#C0392B]/92'
                      }`}
                    >
                      <AlertCircle className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">
                        {missingHere !== null ? (
                          <>
                            <span dir="ltr" className="inline-block tabular-nums">
                              {formatMoneyFa(missingHere)}
                            </span>{' '}
                            کم داری!
                          </>
                        ) : (
                          'پول کافی نداری!'
                        )}
                      </span>
                    </div>
                  )}

                  {state === 'owned' && (
                    <div className="relative z-[2] mt-auto shrink-0 w-full px-1.5 py-1 bg-[#0984E3]/92 text-white text-[9.5px] sm:text-[10px] font-black text-center leading-tight border-t border-[#0652A3]/50 flex items-center justify-center gap-1">
                      <Check className="w-2.5 h-2.5 shrink-0" />
                      <span>خریداری شده</span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Live 3D Preview + Details + Buy Action */}
          <div className="modal-scroll overflow-y-auto flex flex-col gap-2 bg-[#F5F0E1] rounded-2xl border-2 border-[#1A1820] p-2.5 sm:p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm sm:text-base font-black text-[#1A1820] truncate">{selected.nameFa}</div>
                <div className="text-[10px] font-bold text-[#57606F]" dir="ltr">
                  {selected.codeName}
                  {selected.silenced ? ' · Silenced' : ''}
                  {selected.hasScopeOverlay ? ' · Scope' : ''}
                  {selected.auto ? ' · Auto' : ''}
                </div>
              </div>
              <div
                dir="ltr"
                className={`text-sm sm:text-base font-black tabular-nums shrink-0 ${
                  selectedState === 'owned'
                    ? 'text-[#0984E3]'
                    : selectedState === 'unaffordable'
                      ? 'text-[#C0392B]'
                      : 'text-[#1E8449]'
                }`}
              >
                {formatMoneyFa(selected.price)}
              </div>
            </div>

            <WeaponPreview3D item={selected} className="w-full h-20 sm:h-24 lg:h-36 shrink-0" />

            {statRows.length > 0 ? (
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px] font-black text-[#1A1820]">
                {statRows.map((s) => (
                  <div key={s.label} className="flex flex-col gap-0.5">
                    <div className="flex justify-between">
                      <span>{s.label}</span>
                      <span className="tabular-nums">{s.val}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#2D3436] overflow-hidden">
                      <div className="h-full" style={{ width: `${s.pct}%`, backgroundColor: s.color }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-[11px] font-bold text-[#2D3436] bg-white rounded-xl border border-[#1A1820]/30 p-2">
                {selected.id === 'kevlar' && 'جلیقه ضدگلوله — کاهش آسیب دریافتی به بدن تا ۱۰۰ امتیاز زره.'}
                {selected.id === 'helmet' && 'جلیقه و کلاه‌خود کامل — محافظت از سر در برابر هدشات و افزایش زره به ۱۰۰.'}
                {selected.id === 'defuse_kit' && 'کیت خنثی‌سازی بمب — سرعت خنثی‌سازی بمب را دو برابر می‌کند (۳ ثانیه).'}
                {selected.grenadeKind === 'he' && 'نارنجک انفجاری با آسیب ناحیه‌ای بالا در برابر دشمنان.'}
                {selected.grenadeKind === 'flash' && 'نارنجک نوری برای کور کردن موقت دشمنان در زاویه‌گیری.'}
                {selected.grenadeKind === 'smoke' && 'نارنجک دودزا برای بستن خط دید اسنایپر و عبور ایمن.'}
                {selected.grenadeKind === 'molotov' && 'بطری آتش‌زا برای سوزاندن ناحیه و بیرون راندن دشمن از سنگر.'}
                {selected.grenadeKind === 'incendiary' && 'نارنجک آتش‌زای تاکتیکی با پوشش سریع زمین.'}
                {selected.grenadeKind === 'decoy' && 'نارنجک فریب‌دهنده با صدای شلیک و علامت جعلی روی نقشه.'}
              </div>
            )}

            {feedback && (
              <div
                data-testid="buy-feedback"
                className={`rounded-xl px-3 py-1 text-center text-xs font-black border-2 border-[#1A1820] ${
                  feedback.ok ? 'bg-[#2ED573] text-white' : 'bg-[#FF5252] text-white'
                }`}
              >
                {feedback.msg}
              </div>
            )}

            <button
              type="button"
              data-testid="buy-confirm-btn"
              onClick={() => handlePurchaseAttempt(selected)}
              className={`comic-btn mt-auto w-full py-2 sm:py-2.5 rounded-2xl text-sm sm:text-base font-black flex items-center justify-center gap-2 cursor-pointer ${
                selectedState === 'owned'
                  ? 'bg-[#0984E3] text-white comic-outline-sm'
                  : selectedState === 'unaffordable'
                    ? 'bg-[#FF5252] text-white comic-outline-sm'
                    : canBuyNow
                      ? 'bg-[#2ED573] hover:bg-[#3BE682] text-white comic-outline-sm'
                      : 'bg-[#CFD8DC] text-[#57606F]'
              }`}
            >
              {selectedState === 'owned' ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>خریداری شده</span>
                </>
              ) : selectedState === 'unaffordable' ? (
                <>
                  <AlertCircle className="w-4 h-4" />
                  <span>
                    پول کافی نداری! (
                    <span dir="ltr" className="inline-block tabular-nums">
                      {formatMoneyFa(selectedMissing)}
                    </span>{' '}
                    کم داری)
                  </span>
                </>
              ) : !canBuyNow ? (
                <>
                  <ShoppingCart className="w-4 h-4" />
                  <span>فقط در فاز خرید</span>
                </>
              ) : (
                <>
                  <ShoppingCart className="w-4 h-4" />
                  <span>
                    برای خرید کلیک کنید (
                    <span dir="ltr" className="inline-block tabular-nums">
                      {formatMoneyFa(selected.price)}
                    </span>
                    )
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
