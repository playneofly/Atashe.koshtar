import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Play, ShoppingCart, Sparkles, X } from 'lucide-react';
import { ArsenalItem, CATEGORY_META, getByCategory, WeaponCategory } from '../game/arsenal';
import { CosmeticSaveState, getEquippedSkinForTarget, TIER_META } from '../game/cosmetics';
import { formatMoneyFa, toFaDigits } from '../game/rules';
import { BuyFeedback, FPS_CONSTANTS, HudSnapshot } from '../game/types';
import { getCachedWeaponPreview } from '../game/weaponPreviewCache';
import { WeaponSilhouette } from './Icons';
import { WeaponPreviewImage } from './WeaponPreviewImage';

interface BuyMenuProps {
  visible?: boolean;
  hud: HudSnapshot;
  cosmetics?: CosmeticSaveState;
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
const OPEN_TAP_GUARD_MS = 350;

function useIsPortraitSheetMode(): boolean {
  const getMatch = () => {
    if (typeof window === 'undefined') return false;
    const w = window.innerWidth;
    const h = window.innerHeight;
    // Show fixed bottom sheet on narrow/portrait viewports; side panel on landscape/desktop
    return h > w || w < 600;
  };
  const [isSheet, setIsSheet] = useState<boolean>(getMatch);
  useEffect(() => {
    const update = () => setIsSheet(getMatch());
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);
  return isSheet;
}

export function BuyMenu({ visible = true, hud, cosmetics, onBuy, onSkipBuy, onClose }: BuyMenuProps) {
  const [category, setCategory] = useState<WeaponCategory>('rifle');
  // Start with null so the FIRST tap on ANY card always selects (never buys immediately)
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: React.ReactNode } | null>(null);
  const [shakingCard, setShakingCard] = useState<{ id: string; seq: number } | null>(null);
  const [missingNotice, setMissingNotice] = useState<{ id: string; amount: number } | null>(null);

  const isPortraitSheet = useIsPortraitSheetMode();
  const gestureRef = useRef<TapGesture | null>(null);
  const lastScrollAtRef = useRef<number>(0);
  const openedAtRef = useRef<number>(0);
  const prevVisibleRef = useRef<boolean>(false);
  const shakeTimerRef = useRef<number | null>(null);
  const missingTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const shakeSeqRef = useRef<number>(0);
  const cardRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (visible && !prevVisibleRef.current) {
      openedAtRef.current = Date.now();
      gestureRef.current = null;
      setSelectedId(null);
      setFeedback(null);
      setMissingNotice(null);
    }
    prevVisibleRef.current = visible;
  }, [visible]);

  const isTapBlockedByOpenGuard = () => Date.now() - openedAtRef.current < OPEN_TAP_GUARD_MS;

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
      if (missingTimerRef.current !== null) window.clearTimeout(missingTimerRef.current);
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const items = useMemo(() => getByCategory(category), [category]);
  const selected: ArsenalItem | null = useMemo(
    () => (selectedId ? items.find((i) => i.id === selectedId) ?? null : null),
    [items, selectedId],
  );
  // On landscape/desktop side panel, preview first item nicely until user taps a card
  const detailItem: ArsenalItem | null = selected ?? (isPortraitSheet ? null : items[0] ?? null);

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

  useEffect(() => {
    if (missingNotice) {
      const target = items.find((i) => i.id === missingNotice.id);
      if (!target || hud.money >= target.price || isOwned(target)) {
        setMissingNotice(null);
      }
    }
  });

  // Ensure selected card scrolls cleanly into view above the fixed mobile bottom sheet
  useEffect(() => {
    if (!selectedId) return;
    const node = cardRefs.current[selectedId];
    if (node) {
      node.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [selectedId, isPortraitSheet]);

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

  const executeBuy = (item: ArsenalItem) => {
    if (isTapBlockedByOpenGuard()) return;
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
      onBuy(item.id);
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

  // Phase 1 core rule:
  // First tap SELECTS the card (highlight + details).
  // Second tap on the SAME already-selected card BUYS it.
  // Tapping another card ONLY selects it.
  const handleCardTap = (item: ArsenalItem) => {
    if (isTapBlockedByOpenGuard()) return;
    const state = getCardState(item);

    if (selectedId !== item.id) {
      setSelectedId(item.id);
      setFeedback(null);
      if (state === 'unaffordable') {
        triggerShake(item);
      }
      return;
    }

    // Second tap on the exact same card -> buy (or shake if unaffordable / notify if owned)
    executeBuy(item);
  };

  const handleCardPointerDown = (e: React.PointerEvent<HTMLButtonElement>, itemId: string) => {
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
    if (isTapBlockedByOpenGuard()) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.detail !== 0) {
      const g = gestureRef.current;
      const recentlyScrolled = Date.now() - lastScrollAtRef.current < SCROLL_COOLDOWN_MS;
      const wasDragOrScroll = Boolean(g && g.itemId === item.id && (g.moved || g.scrolled));
      gestureRef.current = null;
      if (wasDragOrScroll || recentlyScrolled) {
        return;
      }
    }
    handleCardTap(item);
  };

  const handleCategoryChange = (cat: WeaponCategory) => {
    if (isTapBlockedByOpenGuard()) return;
    setCategory(cat);
    setSelectedId(null); // Require explicit first tap on new tab
    setFeedback(null);
    setMissingNotice(null);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
  };

  const statRows = useMemo(() => {
    if (!detailItem || detailItem.subType === 'gear' || detailItem.subType === 'grenade') return [];
    return [
      { label: 'آسیب بدن', pct: Math.min(100, Math.round((detailItem.bodyDamage / 115) * 100)), val: toFaDigits(detailItem.bodyDamage), color: '#FF5252' },
      { label: 'آسیب هدشات', pct: Math.min(100, Math.round((detailItem.headDamage / 240) * 100)), val: toFaDigits(detailItem.headDamage), color: '#FFD54F' },
      { label: 'نفوذ زره', pct: Math.round(detailItem.armorPen * 100), val: `${toFaDigits(Math.round(detailItem.armorPen * 100))}٪`, color: '#4FC3F7' },
      { label: 'نرخ شلیک', pct: Math.min(100, Math.round((detailItem.fireRate / 16) * 100)), val: toFaDigits(detailItem.fireRate.toFixed(1)), color: '#2ED573' },
      { label: 'کنترل لگد', pct: Math.max(8, Math.min(100, Math.round((1 - detailItem.recoilPitch / 0.085) * 100))), val: toFaDigits(Math.max(10, Math.round((1 - detailItem.recoilPitch / 0.085) * 100))), color: '#A29BFE' },
      { label: 'خشاب', pct: Math.min(100, Math.round((detailItem.magSize / 150) * 100)), val: `${toFaDigits(detailItem.magSize)}/${toFaDigits(detailItem.maxReserve)}`, color: '#FF9F43' },
    ];
  }, [detailItem]);

  const detailState: CardState = detailItem ? getCardState(detailItem) : 'affordable';
  const detailMissing = detailItem ? Math.max(0, detailItem.price - hud.money) : 0;

  const renderDetailsContent = (item: ArsenalItem, compactSheet: boolean) => (
    <>
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="min-w-0 flex-1">
          <div className={`${compactSheet ? 'text-sm' : 'text-sm lg:text-base'} font-black text-[#1A1820] whitespace-normal break-words leading-snug`}>
            {item.nameFa}
          </div>
          <div className="text-[10px] font-bold text-[#57606F] whitespace-normal break-words" dir="ltr">
            {item.codeName}
            {item.silenced ? ' · Silenced' : ''}
            {item.hasScopeOverlay ? ' · Scope' : ''}
            {item.auto ? ' · Auto' : ''}
          </div>
        </div>
        <div
          dir="ltr"
          className={`${compactSheet ? 'text-sm' : 'text-sm lg:text-base'} font-black tabular-nums shrink-0 ${
            detailState === 'owned'
              ? 'text-[#0984E3]'
              : detailState === 'unaffordable'
                ? 'text-[#C0392B]'
                : 'text-[#1E8449]'
          }`}
        >
          {formatMoneyFa(item.price)}
        </div>
      </div>

          <div
            className={`w-full shrink-0 flex items-center justify-center bg-gradient-to-b from-[#2D3436]/5 to-[#1A1820]/15 rounded-xl border border-[#1A1820]/20 p-1 overflow-hidden relative ${
              compactSheet ? 'h-24' : 'h-[78px] lg:h-36'
            }`}
          >
            <WeaponPreviewImage itemId={item.id} cosmetics={cosmetics} className="w-full h-full object-contain pointer-events-none drop-shadow-md select-none" />
          </div>

      {statRows.length > 0 ? (
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px] font-black text-[#1A1820]">
          {statRows.map((s) => (
            <div key={s.label} className="flex flex-col gap-0.5 min-w-0">
              <div className="flex justify-between gap-1">
                <span className="whitespace-normal break-words">{s.label}</span>
                <span className="tabular-nums shrink-0">{s.val}</span>
              </div>
              <div className="h-1.5 rounded-full bg-[#2D3436] overflow-hidden">
                <div className="h-full" style={{ width: `${s.pct}%`, backgroundColor: s.color }} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-[11px] font-bold text-[#2D3436] bg-white rounded-xl border border-[#1A1820]/30 p-2 leading-relaxed whitespace-normal break-words">
          {item.id === 'kevlar' && 'جلیقه ضدگلوله — کاهش آسیب دریافتی به بدن تا ۱۰۰ امتیاز زره.'}
          {item.id === 'helmet' && 'جلیقه و کلاه‌خود کامل — محافظت از سر در برابر هدشات و افزایش زره به ۱۰۰.'}
          {item.id === 'defuse_kit' && 'کیت خنثی‌سازی بمب — سرعت خنثی‌سازی بمب را دو برابر می‌کند (۳ ثانیه).'}
          {item.grenadeKind === 'he' && 'نارنجک انفجاری با آسیب ناحیه‌ای بالا در برابر دشمنان.'}
          {item.grenadeKind === 'flash' && 'نارنجک نوری برای کور کردن موقت دشمنان در زاویه‌گیری.'}
          {item.grenadeKind === 'smoke' && 'نارنجک دودزا برای بستن خط دید اسنایپر و عبور ایمن.'}
          {item.grenadeKind === 'molotov' && 'بطری آتش‌زا برای سوزاندن ناحیه و بیرون راندن دشمن از سنگر.'}
          {item.grenadeKind === 'incendiary' && 'نارنجک آتش‌زای تاکتیکی با پوشش سریع زمین.'}
          {item.grenadeKind === 'decoy' && 'نارنجک فریب‌دهنده با صدای شلیک و علامت جعلی روی نقشه.'}
          {item.id === 'zeus_x27' && 'شوکر برقی تک‌شلیک برد کوتاه با آسیب فوری.'}
        </div>
      )}

      {feedback && (feedback.ok || detailState !== 'unaffordable') && (
        <div
          data-testid="buy-feedback"
          className={`rounded-xl px-3 py-1 text-center text-xs font-black border-2 border-[#1A1820] whitespace-normal break-words ${
            feedback.ok ? 'bg-[#2ED573] text-white' : 'bg-[#FF5252] text-white'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      <button
        type="button"
        data-testid="buy-confirm-btn"
        onClick={() => executeBuy(item)}
        className={`comic-btn mt-auto w-full py-1.5 lg:py-2 px-3 rounded-2xl text-[11px] sm:text-xs lg:text-sm font-black flex items-center justify-center gap-1.5 whitespace-normal break-words text-center cursor-pointer ${
          detailState === 'owned'
            ? 'bg-[#0984E3] text-white comic-outline-sm'
            : detailState === 'unaffordable'
              ? 'bg-[#FF5252] text-white comic-outline-sm'
              : canBuyNow
                ? 'bg-[#2ED573] hover:bg-[#3BE682] text-white comic-outline-sm'
                : 'bg-[#CFD8DC] text-[#57606F]'
        }`}
      >
        {detailState === 'owned' ? (
          <>
            <Check className="w-4 h-4 shrink-0" />
            <span>خریداری شده</span>
          </>
        ) : detailState === 'unaffordable' ? (
          <>
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              پول کافی نداری! (
              <span dir="ltr" className="inline-block tabular-nums">
                {formatMoneyFa(detailMissing)}
              </span>{' '}
              کم داری)
            </span>
          </>
        ) : !canBuyNow ? (
          <>
            <ShoppingCart className="w-4 h-4 shrink-0" />
            <span>فقط در فاز خرید</span>
          </>
        ) : (
          <>
            <ShoppingCart className="w-4 h-4 shrink-0" />
            <span>
              {selected?.id === item.id ? 'خرید نهایی' : 'برای خرید بزنید'} (
              <span dir="ltr" className="inline-block tabular-nums">
                {formatMoneyFa(item.price)}
              </span>
              )
            </span>
          </>
        )}
      </button>
    </>
  );

  return (
    <div
      className={`fixed inset-0 z-50 ${visible ? 'flex' : 'hidden'} ${
        isPortraitSheet
          ? 'items-start justify-center p-1.5 pt-[max(8px,env(safe-area-inset-top))]'
          : 'items-center justify-center p-1.5 lg:p-4'
      } bg-[#1A1820]/72`}
      style={{ display: visible ? 'flex' : 'none' }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="منوی خرید تجهیزات"
        className={`comic-box-lg bg-[#FFFDF2] rounded-2xl lg:rounded-3xl w-full max-w-5xl flex flex-col overflow-hidden ${
          isPortraitSheet && selected ? 'max-h-[57dvh]' : 'max-h-[96dvh]'
        }`}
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
                  if (isTapBlockedByOpenGuard()) return;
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
              onClick={() => {
                if (isTapBlockedByOpenGuard()) return;
                onClose();
              }}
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

        {/* Main Body: Item Grid (+ Landscape Side Panel) */}
        <div
          className={`flex-1 min-h-0 gap-2 lg:gap-3 p-2 lg:p-3.5 overflow-hidden ${
            isPortraitSheet ? 'flex flex-col' : 'grid grid-cols-[1.32fr_1fr]'
          }`}
        >
          {/* Items Grid */}
          <div
            onScroll={handleListScroll}
            data-testid="buy-items-grid"
            className="modal-scroll min-h-0 flex-1 overflow-y-auto pl-1 pb-2 grid grid-cols-2 lg:grid-cols-3 auto-rows-max gap-1.5 lg:gap-2 content-start"
          >
            {items.map((item) => {
              const isSelected = selectedId === item.id;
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

              // Faint overlays as specified in Phase 1
              const overlayVeilClass =
                state === 'owned'
                  ? isSelected ? 'bg-[#2196F3]/28' : 'bg-[#2196F3]/18'
                  : state === 'unaffordable'
                    ? isSelected ? 'bg-[#FF5252]/22' : 'bg-[#FF5252]/14'
                    : isSelected
                      ? 'bg-[#2ED573]/28'
                      : 'bg-[#2ED573]/14 group-hover:bg-[#2ED573]/22';

              const priceBadgeClass =
                state === 'owned'
                  ? 'bg-white/95 text-[#0652A3] border-[#0984E3]/60'
                  : state === 'unaffordable'
                    ? 'bg-white/95 text-[#921B1B] border-[#C0392B]/60'
                    : 'bg-white/95 text-[#0E5A31] border-[#1E8449]/60';

              const cardShadowClass = isSelected
                ? 'ring-3 ring-[#FFD54F] shadow-[3px_3px_0_#1A1820] scale-[1.01]'
                : 'shadow-[2px_2px_0_#1A1820]/65';

              return (
                <button
                  key={`${item.id}-${isShaking ? shakingCard.seq : 'still'}`}
                  ref={(el) => {
                    cardRefs.current[item.id] = el;
                  }}
                  type="button"
                  data-buy-item={item.id}
                  data-buy-state={state}
                  data-selected={isSelected ? 'true' : 'false'}
                  aria-pressed={isSelected}
                  onPointerDown={(e) => handleCardPointerDown(e, item.id)}
                  onPointerMove={handleCardPointerMove}
                  onPointerCancel={handleCardPointerCancel}
                  onClick={(e) => handleCardClick(e, item)}
                  className={`group relative overflow-hidden shrink-0 min-h-[86px] text-right rounded-2xl border-[2.5px] bg-white p-0 transition-transform flex flex-col cursor-pointer select-none ${borderClass} ${cardShadowClass} ${
                    isShaking ? 'animate-card-shake' : 'active:scale-[0.98]'
                  }`}
                >
                  {/* Faint state overlay tint */}
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 z-[1] transition-colors ${overlayVeilClass}`}
                  />

                  {/* Readable weapon content */}
                  <div className="relative z-[2] shrink-0 flex flex-col gap-1 p-2 pb-1.5 w-full">
                    <div className="flex items-center justify-between gap-1">
                      <div className="bg-gradient-to-br from-white/95 to-slate-100/90 rounded-xl px-1.5 py-0.5 border border-[#1A1820]/20 flex items-center justify-center shrink-0 w-20 h-13 sm:w-24 sm:h-14 overflow-hidden shadow-inner">
                        <WeaponPreviewImage itemId={item.id} cosmetics={cosmetics} className="w-full h-full object-contain" />
                        {grenadeCount > 0 && (
                          <span className="text-[9px] font-black text-[#0652A3] tabular-nums mr-1">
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

                    <div className="flex items-center justify-between gap-1">
                      <div className="text-[11px] sm:text-xs font-black text-[#1A1820] leading-tight whitespace-normal break-words">
                        {item.shortFa}
                      </div>
                      {cosmetics && (() => {
                        const eqSkin = getEquippedSkinForTarget(item.id, cosmetics);
                        if (!eqSkin) return null;
                        return (
                          <span
                            className="shrink-0 inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[8.5px] font-black text-white"
                            style={{ backgroundColor: TIER_META[eqSkin.tier].badgeBg }}
                            title={eqSkin.nameFa}
                          >
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>{eqSkin.nameFa.split(' ')[0]}</span>
                          </span>
                        );
                      })()}
                    </div>
                    <div className="text-[9px] font-extrabold text-[#2D3436] leading-none truncate" dir="ltr">
                      {item.codeName}
                    </div>
                  </div>

                  {/* Phase 1 State Label Band */}
                  {state === 'affordable' && (
                    <div
                      className={`relative z-[2] mt-auto shrink-0 w-full px-1.5 py-1 text-[9.5px] sm:text-[10px] font-black text-center leading-tight border-t ${
                        isSelected
                          ? 'bg-[#1E8449] text-white border-[#145A32]'
                          : 'bg-[#1E8449]/80 text-white border-[#145A32]/40'
                      }`}
                    >
                      برای خرید دوباره بزنید
                    </div>
                  )}

                  {state === 'unaffordable' && (
                    <div
                      className={`relative z-[2] mt-auto shrink-0 w-full px-1.5 py-1 text-white text-[9.5px] sm:text-[10px] font-black text-center leading-tight border-t border-[#7B241C]/45 flex items-center justify-center gap-1 ${
                        missingHere !== null ? 'bg-[#D63031]' : 'bg-[#C0392B]/84'
                      }`}
                    >
                      <AlertCircle className="w-2.5 h-2.5 shrink-0" />
                      <span className="whitespace-normal break-words">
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
                    <div className="relative z-[2] mt-auto shrink-0 w-full px-1.5 py-1 bg-[#0984E3]/90 text-white text-[9.5px] sm:text-[10px] font-black text-center leading-tight border-t border-[#0652A3]/45 flex items-center justify-center gap-1">
                      <Check className="w-2.5 h-2.5 shrink-0" />
                      <span>خریداری شده</span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Landscape / Desktop Side Details Panel */}
          {!isPortraitSheet && detailItem && (
            <div
              data-testid="buy-details-side"
              className="modal-scroll min-h-0 overflow-y-auto flex flex-col gap-1.5 lg:gap-2 bg-[#F5F0E1] rounded-2xl border-2 border-[#1A1820] p-2 lg:p-3"
            >
              {renderDetailsContent(detailItem, false)}
            </div>
          )}
        </div>
      </div>

      {/* Portrait Mobile Fixed Bottom Sheet Details Panel (max-height 40dvh, own scroll, safe-area padding) */}
      {isPortraitSheet && selected && (
        <div
          data-testid="buy-details-sheet"
          className="fixed inset-x-0 bottom-0 z-[60] max-h-[40dvh] rounded-t-3xl border-t-[3.5px] border-x-[2px] border-[#1A1820] bg-[#F5F0E1] flex flex-col overflow-hidden shadow-[0_-6px_0_rgba(26,24,32,0.16)]"
          style={{ paddingBottom: 'max(10px, env(safe-area-inset-bottom))' }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="shrink-0 flex items-center justify-between px-3 py-1.5 border-b border-[#1A1820]/20">
            <span className="text-[11px] font-black text-[#1A1820]">جزئیات سلاح انتخاب‌شده</span>
            <button
              type="button"
              aria-label="بستن جزئیات"
              onClick={() => setSelectedId(null)}
              className="w-6 h-6 rounded-lg bg-[#FFFDF2] border-2 border-[#1A1820] flex items-center justify-center text-[#1A1820] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="modal-scroll flex-1 min-h-0 overflow-y-auto px-3 pt-2 pb-1 flex flex-col gap-2">
            {renderDetailsContent(selected, true)}
          </div>
        </div>
      )}
    </div>
  );
}
