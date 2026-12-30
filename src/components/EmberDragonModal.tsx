import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, FastForward, Flame, Info, Layers, X } from 'lucide-react';
import { getItem } from '../game/arsenal';
import { CfApiError, cfDrawSpin } from '../game/cfApi';
import {
  CHARACTER_MAP,
  CosmeticSaveState,
  CosmeticSkinDef,
  EMBER_DRAGON_DRAW_POOL,
  EMBER_DRAGON_DRAW_PRICES,
  getEmberDragonDrawSpinPrice,
  getEmberDragonSlotOddsPct,
  getRemainingEmberDragonPool,
  KNIFE_MAP,
  performEmberDragonDrawSpin,
  sanitizeCosmeticState,
  SKIN_MAP,
  SkinTier,
  TIER_META,
} from '../game/cosmetics';
import { formatCoinsFa, toFaDigits } from '../game/rules';
import {
  canClaimDailyFreeSpin,
  loadSubscriptionPerks,
  recordFreeSpinClaimed,
} from '../game/subscriptionPerks';
import { PookehIcon } from './Icons';
import { WeaponPreview3D } from './WeaponPreview3D';

interface EmberDragonModalProps {
  coins: number;
  cosmetics: CosmeticSaveState;
  isSubscribed?: boolean;
  isCfUser?: boolean;
  onSpinComplete: (nextState: CosmeticSaveState, nextCoins: number) => void;
  onEquipWonSkin: (skin: CosmeticSkinDef) => void;
  onOpenInventory?: () => void;
  onSoundTick?: (step: number) => void;
  onSoundWin?: (tier: SkinTier) => void;
  onMythicFlyThrough?: () => void;
  onClose: () => void;
}

export function EmberDragonModal({
  coins,
  cosmetics,
  isSubscribed = false,
  isCfUser = false,
  onSpinComplete,
  onEquipWonSkin,
  onOpenInventory,
  onSoundTick,
  onSoundWin,
  onMythicFlyThrough,
  onClose,
}: EmberDragonModalProps) {
  const [selectedSkinId, setSelectedSkinId] = useState<string>('m4a1s_ember_dragon');
  const [spinning, setSpinning] = useState(false);
  const [highlightSlot, setHighlightSlot] = useState<number | null>(null);
  const [revealedSkin, setRevealedSkin] = useState<CosmeticSkinDef | null>(null);
  const [showDragonFly, setShowDragonFly] = useState(false);
  const [showOdds, setShowOdds] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [freeSpinUsedLocal, setFreeSpinUsedLocal] = useState(false);

  const timerRef = useRef<number | null>(null);
  const flyTimerRef = useRef<number | null>(null);
  const spinningRef = useRef(false);
  const pendingWinRef = useRef<{ skin: CosmeticSkinDef; slotIndex: number } | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (flyTimerRef.current !== null) window.clearTimeout(flyTimerRef.current);
    };
  }, []);

  const remaining = useMemo(() => getRemainingEmberDragonPool(cosmetics), [cosmetics]);
  const wonCount = cosmetics.luckyDraw2WonIds.length;
  const rawSpinCost = getEmberDragonDrawSpinPrice(wonCount);
  const subPerks = loadSubscriptionPerks();
  const hasFreeSpin = Boolean(isSubscribed && subPerks.freeSpinEnabled && !freeSpinUsedLocal && canClaimDailyFreeSpin(subPerks));
  const spinCost = rawSpinCost === null ? null : hasFreeSpin ? 0 : rawSpinCost;
  const allCollected = remaining.length === 0 || rawSpinCost === null;

  const inspectedSkin: CosmeticSkinDef = SKIN_MAP[selectedSkinId] ?? SKIN_MAP.m4a1s_ember_dragon;

  const finishSpinReveal = (wonSkin: CosmeticSkinDef, winnerSlot: number) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    pendingWinRef.current = null;
    setHighlightSlot(winnerSlot);
    setSelectedSkinId(wonSkin.id);
    setRevealedSkin(wonSkin);
    setSpinning(false);
    spinningRef.current = false;

    if (wonSkin.tier === 'mythic') {
      setShowDragonFly(true);
      onMythicFlyThrough?.();
      flyTimerRef.current = window.setTimeout(() => setShowDragonFly(false), 1850);
    } else {
      onSoundWin?.(wonSkin.tier);
    }
  };

  const handleSkip = () => {
    const pending = pendingWinRef.current;
    if (!pending) return;
    finishSpinReveal(pending.skin, pending.slotIndex);
  };

  const renderPreviewTarget = (
    skin: CosmeticSkinDef,
    className = 'w-full h-40 sm:h-48 lg:h-56 shrink-0',
  ) => {
    if (skin.targetType === 'character') {
      return (
        <WeaponPreview3D
          character={CHARACTER_MAP[skin.targetId]}
          transparentBg
          className={className}
        />
      );
    }
    if (skin.targetType === 'knife') {
      return (
        <WeaponPreview3D
          knife={KNIFE_MAP[skin.targetId]}
          skin={skin}
          transparentBg
          className={className}
        />
      );
    }
    return (
      <WeaponPreview3D
        item={getItem(skin.targetId)}
        skin={skin}
        transparentBg
        className={className}
      />
    );
  };

  const handleSpin = async () => {
    // Hard double-tap guard
    if (spinningRef.current || spinning || allCollected || spinCost === null) return;
    setErrorMsg(null);
    setRevealedSkin(null);

    let wonSkin: CosmeticSkinDef | undefined;
    let winnerSlot: number;
    let nextState: CosmeticSaveState;
    let nextCoins: number;
    let usedFreeSpin = false;

    if (isCfUser) {
      spinningRef.current = true;
      setSpinning(true);
      try {
        const apiRes = await cfDrawSpin({ pool: 'ember_dragon', useFreeSpin: hasFreeSpin });
        wonSkin = SKIN_MAP[apiRes.chosenSkinId];
        if (!wonSkin) {
          setErrorMsg('پاسخ گردونه نامعتبر بود. لطفاً دوباره تلاش کنید.');
          setSpinning(false);
          spinningRef.current = false;
          return;
        }
        winnerSlot = apiRes.slotIndex;
        nextState = sanitizeCosmeticState({
          ...cosmetics,
          ...(apiRes.cosmetics as Partial<CosmeticSaveState>),
          missions: cosmetics.missions,
          missionDayKey: cosmetics.missionDayKey,
        });
        nextCoins = Math.max(0, Math.floor(Number(apiRes.nextCoins) || 0));
        usedFreeSpin = apiRes.usedFreeSpin === true;
      } catch (err) {
        if (err instanceof CfApiError) {
          if (err.code === 'free_spin_used') {
            recordFreeSpinClaimed();
            setFreeSpinUsedLocal(true);
          }
          setErrorMsg(err.messageFa);
        } else {
          setErrorMsg('خطا در ارتباط با سرور گردونه.');
        }
        setSpinning(false);
        spinningRef.current = false;
        return;
      }
    } else {
      const res = performEmberDragonDrawSpin(cosmetics, coins, Math.random(), hasFreeSpin);
      if (!res.ok || !res.wonSlot || !res.wonSkin) {
        setErrorMsg(res.reasonFa ?? 'پوکه کافی نیست!');
        return;
      }
      wonSkin = res.wonSkin;
      winnerSlot = res.wonSlot.slotIndex;
      nextState = res.nextState;
      nextCoins = res.nextCoins;
      usedFreeSpin = hasFreeSpin;
      spinningRef.current = true;
      setSpinning(true);
    }

    if (usedFreeSpin) {
      recordFreeSpinClaimed();
      setFreeSpinUsedLocal(true);
    }

    const poolSlots = remaining.map((s) => s.slotIndex);

    // Refresh-safe commit: persist & sync spin result immediately before animation runs
    // so a refresh mid-spin never loses coins or duplicates rewards.
    onSpinComplete(nextState, nextCoins);

    pendingWinRef.current = { skin: wonSkin, slotIndex: winnerSlot };

    const totalSteps = poolSlots.length === 1 ? 1 : Math.min(20, poolSlots.length * 2 + 6);
    let step = 0;

    const runStep = () => {
      if (!pendingWinRef.current) return;
      if (step >= totalSteps) {
        finishSpinReveal(wonSkin!, winnerSlot);
        return;
      }

      const activeIdx = step === totalSteps - 1 ? winnerSlot : poolSlots[step % poolSlots.length];
      setHighlightSlot(activeIdx);
      onSoundTick?.(step);
      step += 1;

      const slowdown = step > totalSteps - 5 ? 110 + (step - (totalSteps - 5)) * 42 : 66;
      timerRef.current = window.setTimeout(runStep, slowdown);
    };

    runStep();
  };

  const sparkPositions = useMemo(() => {
    const all = [
      { bottom: '6%', left: '10%', size: 3, dur: '2.1s' },
      { bottom: '12%', left: '26%', size: 2, dur: '2.6s' },
      { bottom: '8%', left: '48%', size: 3, dur: '1.9s' },
      { bottom: '18%', left: '68%', size: 2, dur: '2.4s' },
      { bottom: '10%', left: '84%', size: 3, dur: '2.2s' },
      { bottom: '32%', left: '18%', size: 2, dur: '2.8s' },
      { bottom: '42%', left: '78%', size: 3, dur: '2.3s' },
      { bottom: '28%', left: '58%', size: 2, dur: '2.5s' },
    ];
    const isMobile =
      typeof window !== 'undefined' &&
      (window.innerWidth < 768 || (navigator.maxTouchPoints ?? 0) > 0);
    return isMobile ? all.slice(0, 4) : all;
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#180402]/88 p-1.5 sm:p-3">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="قرعه‌کشی اژدهای آتشین"
        className="comic-box-lg rounded-3xl w-full max-w-5xl max-h-[96dvh] flex flex-col overflow-hidden relative text-[#FFFDF2]"
        style={{
          background:
            'radial-gradient(circle at 20% 95%, rgba(255, 87, 34, 0.58), transparent 46%), radial-gradient(circle at 82% 85%, rgba(255, 160, 0, 0.4), transparent 44%), radial-gradient(circle at 50% 10%, rgba(183, 28, 28, 0.45), transparent 52%), linear-gradient(160deg, #1f0604 0%, #3d1008 48%, #120302 100%)',
        }}
      >
        {/* Lava flow floor glow & rising volcano sparks */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
          <div
            className="absolute inset-x-0 bottom-0 h-24 opacity-45 animate-pulse"
            style={{
              background:
                'linear-gradient(0deg, rgba(255, 61, 0, 0.65) 0%, rgba(255, 152, 0, 0.25) 55%, transparent 100%)',
            }}
          />
          {sparkPositions.map((st, idx) => (
            <span
              key={idx}
              className="absolute rounded-full bg-[#FFD54F] animate-bounce"
              style={{
                bottom: st.bottom,
                left: st.left,
                width: `${st.size + 1}px`,
                height: `${st.size + 1}px`,
                animationDuration: st.dur,
                boxShadow: '0 0 8px rgba(255, 109, 0, 0.95)',
              }}
            />
          ))}
        </div>

        {/* Mythic Dragon Fly-Through Reveal Overlay */}
        {showDragonFly && (
          <div
            data-testid="draw2-dragon-flythrough"
            className="absolute inset-0 z-40 pointer-events-none flex items-center justify-center bg-[#2a0602]/70"
          >
            <div className="flex flex-col items-center gap-2 animate-pulse px-6 py-4 rounded-3xl border-4 border-[#FFD54F] bg-gradient-to-br from-[#FF3D00] via-[#BF360C] to-[#260602] shadow-[0_0_50px_rgba(255,109,0,0.9)]">
              <Flame className="w-14 h-14 text-[#FFE082]" />
              <div className="text-xl sm:text-3xl font-black text-[#FFE082]">
                اژدهای آتشین بیدار شد!
              </div>
              <div className="text-xs sm:text-sm font-black text-white">
                M4A1-S Ember Dragon (میتیک)
              </div>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="relative z-10 shrink-0 flex items-center justify-between px-3 sm:px-4 py-1.5 sm:py-2 bg-[#1a0503]/95 border-b-[3px] border-[#1A1820] gap-2">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 sm:w-5 sm:h-5 text-[#FF9F43]" />
            <h2 className="text-sm sm:text-xl font-black text-[#FF9F43]">قرعه‌کشی اژدهای آتشین</h2>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setShowOdds((v) => !v)}
              className="comic-btn px-2 py-1 rounded-xl bg-[#4a150c] text-[#FFFDF2] text-[10px] sm:text-[11px] font-black flex items-center gap-1 cursor-pointer"
            >
              <Info className="w-3.5 h-3.5 text-[#FFD54F]" />
              <span>احتمال</span>
            </button>
            <span
              data-testid="draw2-coins-balance"
              className="comic-box bg-[#FFD54F] text-[#1A1820] px-2.5 py-0.5 rounded-xl text-[11px] sm:text-xs font-black inline-flex items-center gap-1 tabular-nums"
            >
              <PookehIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{formatCoinsFa(coins)}</span>
            </span>
            <button
              type="button"
              aria-label="بستن"
              disabled={spinning}
              onClick={onClose}
              className="comic-btn w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[#FF5252] text-white flex items-center justify-center cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="relative z-10 flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[1.22fr_1fr] gap-2 lg:gap-3 p-2 lg:p-3 overflow-y-auto modal-scroll">
          {/* Left: 10-Item Board */}
          <div className="flex flex-col gap-1.5 lg:gap-2">
            <div className="flex items-center justify-between text-[11px] lg:text-xs font-black text-[#FFD6A5]">
              <span>جوایز آتشین ({toFaDigits(wonCount)} / ۱۰ دریافت شده)</span>
              <span className="text-[11px] text-[#FF9F43]">
                {allCollected
                  ? 'کلکسیون کامل شد!'
                  : hasFreeSpin
                    ? 'چرخش رایگان روزانه آماده!'
                    : `چرخ بعدی: ${formatCoinsFa(spinCost ?? 0)}`}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              {EMBER_DRAGON_DRAW_POOL.map((slot) => {
                const skin = SKIN_MAP[slot.skinId];
                const tier = TIER_META[slot.tier];
                const won = cosmetics.luckyDraw2WonIds.includes(slot.skinId);
                const highlighted = highlightSlot === slot.slotIndex;
                const inspected = inspectedSkin.id === skin.id;
                const oddsPct = getEmberDragonSlotOddsPct(slot, remaining);

                return (
                  <button
                    key={slot.skinId}
                    type="button"
                    data-draw2-slot={slot.slotIndex}
                    onClick={() => !spinning && setSelectedSkinId(skin.id)}
                    className="relative rounded-xl border-[2.5px] p-1.5 text-right flex flex-col justify-between gap-0.5 cursor-pointer transition-transform"
                    style={{
                      backgroundColor: highlighted
                        ? '#FFD54F'
                        : won
                          ? '#2a1210'
                          : inspected
                            ? '#4a150c'
                            : '#200806',
                      borderColor: highlighted
                        ? '#FFFFFF'
                        : inspected
                          ? '#FF9F43'
                          : tier.borderHex,
                      color: highlighted ? '#1A1820' : '#FFFDF2',
                      transform: highlighted ? 'scale(1.05)' : undefined,
                      opacity: won && !highlighted ? 0.6 : 1,
                    }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="px-1 py-0.5 rounded text-[8px] font-black text-white"
                        style={{ backgroundColor: tier.badgeBg }}
                      >
                        {tier.labelFa}
                      </span>
                      {won ? (
                        <span className="w-3.5 h-3.5 rounded-full bg-[#2ED573] text-white flex items-center justify-center">
                          <Check className="w-2.5 h-2.5" />
                        </span>
                      ) : (
                        <span className="text-[9px] font-black tabular-nums opacity-90">
                          {toFaDigits(oddsPct < 10 ? oddsPct.toFixed(1) : Math.round(oddsPct))}٪
                        </span>
                      )}
                    </div>

                    <div className="text-[10px] sm:text-[11px] font-black leading-tight line-clamp-2 mt-0.5">
                      {skin.nameFa}
                    </div>

                    <div className="text-[8px] font-bold opacity-75 truncate" dir="ltr">
                      {skin.codeName}
                    </div>
                  </button>
                );
              })}
            </div>

            {showOdds && (
              <div className="rounded-2xl border-2 border-[#FF9F43]/50 bg-[#1b0503]/95 p-2 text-[10px] sm:text-[11px]">
                <div className="font-black text-[#FF9F43] mb-1">قیمت چرخ‌ها و احتمال فعلی</div>
                <div className="flex flex-wrap gap-1 mb-1 text-[9px] sm:text-[10px]">
                  {EMBER_DRAGON_DRAW_PRICES.map((p, idx) => (
                    <span
                      key={p}
                      className={`px-1.5 py-0.5 rounded border tabular-nums ${
                        idx < wonCount
                          ? 'bg-[#2ED573]/25 border-[#2ED573] text-[#2ED573]'
                          : idx === wonCount
                            ? 'bg-[#FFD54F] border-[#1A1820] text-[#1A1820] font-black'
                            : 'bg-white/5 border-white/20 text-white/75'
                      }`}
                    >
                      {toFaDigits(idx + 1)}: {toFaDigits(p)}
                    </span>
                  ))}
                </div>
                <div className="text-[10px] text-[#FFD6A5]">
                  بدون دریافت تکراری؛ پوکه فقط با بازی‌کردن به دست می‌آید و احتمال باقی‌مانده به‌صورت زنده به‌روزرسانی می‌شود.
                </div>
              </div>
            )}

            {/* Revealed Prize Banner (fiery tier-styled) */}
            {revealedSkin && (
              <div
                data-testid="draw2-prize-reveal"
                className="comic-box rounded-2xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-[#1A1820]"
                style={{
                  background:
                    revealedSkin.tier === 'mythic'
                      ? 'linear-gradient(135deg, #FFE082 0%, #FF7043 100%)'
                      : revealedSkin.tier === 'legendary'
                        ? 'linear-gradient(135deg, #FFF3CD 0%, #FFD54F 100%)'
                        : '#FFFDF2',
                }}
              >
                <div className="flex items-center gap-2">
                  <Flame className="w-6 h-6 text-[#BF360C]" />
                  <div>
                    <div className="text-[10px] font-black text-[#4E1006]">آیتم آزاد شد:</div>
                    <div className="text-xs sm:text-sm font-black">
                      {revealedSkin.nameFa}{' '}
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] text-white"
                        style={{ backgroundColor: TIER_META[revealedSkin.tier].badgeBg }}
                      >
                        {TIER_META[revealedSkin.tier].labelFa}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="draw2-equip-btn"
                    onClick={() => onEquipWonSkin(revealedSkin)}
                    className="comic-btn px-3 py-1.5 rounded-xl bg-[#2ED573] text-white text-xs font-black comic-outline-sm cursor-pointer"
                  >
                    تجهیز فوری
                  </button>
                  {onOpenInventory && (
                    <button
                      type="button"
                      onClick={onOpenInventory}
                      className="comic-btn px-2.5 py-1.5 rounded-xl bg-[#2D3436] text-[#FFD54F] text-xs font-black flex items-center gap-1 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>تجهیزات</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border-2 border-[#FF5252] bg-[#FF5252]/20 px-3 py-1.5 text-xs font-black text-[#FFB8B8]">
                {errorMsg}
              </div>
            )}

            {/* Spin & Skip Buttons */}
            <div className="mt-auto flex items-center gap-2">
              <button
                type="button"
                data-testid="draw2-spin-btn"
                disabled={spinning || allCollected}
                onClick={handleSpin}
                className={`comic-btn flex-1 py-2 lg:py-2.5 rounded-2xl text-sm sm:text-base font-black flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                  allCollected
                    ? 'bg-[#2ED573] text-white comic-outline-sm'
                    : 'bg-[#FF9F43] hover:bg-[#FFB74D] text-[#1A1820]'
                }`}
              >
                <Flame className="w-5 h-5" />
                <span>
                  {spinning
                    ? 'در حال چرخش آتشی...'
                    : allCollected
                      ? 'همه ۱۰ جایزه دریافت شد!'
                      : hasFreeSpin
                        ? 'چرخش رایگان روزانه (۰ پوکه)'
                        : `چرخاندن (${formatCoinsFa(spinCost ?? 0)})`}
                </span>
              </button>

              {spinning && (
                <button
                  type="button"
                  data-testid="draw2-skip-btn"
                  onClick={handleSkip}
                  className="comic-btn px-3 py-2 lg:py-2.5 rounded-2xl bg-[#FFFDF2] text-[#1A1820] text-xs sm:text-sm font-black flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <FastForward className="w-4 h-4" />
                  <span>رد کردن</span>
                </button>
              )}
            </div>
          </div>

          {/* Right Spotlight Preview: Single large 3D model of the currently selected item */}
          <div className="bg-[#1f0705]/95 rounded-2xl border-2 border-[#FF9F43]/60 p-2 lg:p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm sm:text-base font-black text-[#FFFDF2] truncate">{inspectedSkin.nameFa}</div>
                <div className="text-[10px] font-bold text-[#FFD6A5] truncate" dir="ltr">{inspectedSkin.codeName}</div>
              </div>
              <span
                className="px-2 py-0.5 rounded-lg text-[10px] font-black text-white border border-[#1A1820] shrink-0"
                style={{ backgroundColor: TIER_META[inspectedSkin.tier].badgeBg }}
              >
                {TIER_META[inspectedSkin.tier].labelFa}
              </span>
            </div>

            <div className="rounded-xl overflow-hidden bg-black/30 border border-[#FF6D00]/45 flex items-center justify-center">
              {renderPreviewTarget(inspectedSkin)}
            </div>

            <div className="rounded-xl bg-white/5 border border-white/15 p-2 text-[11px] font-bold text-[#FFD6A5] leading-relaxed">
              {inspectedSkin.emberDragon
                ? 'M4A1-S میتیک با اژدهای سه‌بعدی پیچیده روی بدنه، آرواره متحرک، خشاب مذاب، بازرسی پرواز اژدها، ریلود گوی مذاب، صدای شلیک عمیق و اثر سوختگی نارنجی!'
                : inspectedSkin.id === 'deagle_phoenix'
                  ? 'حکاکی طلایی-سرخ بال ققنوس روی اسلاید، ذرات اخگر و انفجار شعله هنگام حذف.'
                  : inspectedSkin.id === 'knife_katana_magma'
                    ? 'تیغه سیاه با ترک‌های گدازه، دسته بندپیچی شده و اثر برش آتشین.'
                    : inspectedSkin.id === 'smoke_fire'
                      ? 'دود قرمز-نارنجی آتشین برای پوشش تاکتیکی.'
                      : 'آیتم ویژه قرعه‌کشی اژدهای آتشین بدون دریافت تکراری.'}
            </div>

            {cosmetics.ownedSkinIds.includes(inspectedSkin.id) && (
              <button
                type="button"
                onClick={() => onEquipWonSkin(inspectedSkin)}
                className="comic-btn mt-auto w-full py-1.5 rounded-xl bg-[#FF9F43] text-[#1A1820] text-xs font-black cursor-pointer"
              >
                تجهیز این آیتم
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
