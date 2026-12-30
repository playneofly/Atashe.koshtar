import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Info, Sparkles, Star, X } from 'lucide-react';
import { getItem } from '../game/arsenal';
import { CfApiError, cfDrawSpin } from '../game/cfApi';
import {
  CHARACTER_MAP,
  CosmeticSaveState,
  CosmeticSkinDef,
  GALAXY_DRAW_POOL,
  GALAXY_DRAW_PRICES,
  getGalaxyDrawSpinPrice,
  getGalaxySlotOddsPct,
  getRemainingGalaxyPool,
  KNIFE_MAP,
  performGalaxyDrawSpin,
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

interface GalaxyDrawModalProps {
  coins: number;
  cosmetics: CosmeticSaveState;
  isSubscribed?: boolean;
  isCfUser?: boolean;
  onSpinComplete: (nextState: CosmeticSaveState, nextCoins: number) => void;
  onEquipWonSkin: (skin: CosmeticSkinDef) => void;
  onSoundTick?: (step: number) => void;
  onSoundWin?: (tier: SkinTier) => void;
  onClose: () => void;
}

export function GalaxyDrawModal({
  coins,
  cosmetics,
  isSubscribed = false,
  isCfUser = false,
  onSpinComplete,
  onEquipWonSkin,
  onSoundTick,
  onSoundWin,
  onClose,
}: GalaxyDrawModalProps) {
  const [selectedSkinId, setSelectedSkinId] = useState<string>('awp_saturn');
  const [spinning, setSpinning] = useState(false);
  const [highlightSlot, setHighlightSlot] = useState<number | null>(null);
  const [revealedSkin, setRevealedSkin] = useState<CosmeticSkinDef | null>(null);
  const [showOdds, setShowOdds] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [freeSpinUsedLocal, setFreeSpinUsedLocal] = useState(false);
  const timerRef = useRef<number | null>(null);
  const spinningRef = useRef(false);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const remaining = useMemo(() => getRemainingGalaxyPool(cosmetics), [cosmetics]);
  const wonCount = cosmetics.luckyDrawWonIds.length;
  const rawSpinCost = getGalaxyDrawSpinPrice(wonCount);
  const subPerks = loadSubscriptionPerks();
  const hasFreeSpin = Boolean(isSubscribed && subPerks.freeSpinEnabled && !freeSpinUsedLocal && canClaimDailyFreeSpin(subPerks));
  const spinCost = rawSpinCost === null ? null : hasFreeSpin ? 0 : rawSpinCost;
  const allCollected = remaining.length === 0 || rawSpinCost === null;

  const inspectedSkin: CosmeticSkinDef = SKIN_MAP[selectedSkinId] ?? SKIN_MAP.awp_saturn;

  const renderPreviewTarget = (skin: CosmeticSkinDef) => {
    const cls = 'w-full h-40 sm:h-48 lg:h-56 shrink-0';
    if (skin.targetType === 'character') {
      return <WeaponPreview3D character={CHARACTER_MAP[skin.targetId]} transparentBg className={cls} />;
    }
    if (skin.targetType === 'knife') {
      return <WeaponPreview3D knife={KNIFE_MAP[skin.targetId]} skin={skin} transparentBg className={cls} />;
    }
    return <WeaponPreview3D item={getItem(skin.targetId)} skin={skin} transparentBg className={cls} />;
  };

  const handleSpin = async () => {
    if (spinningRef.current || spinning || allCollected || spinCost === null) return;
    setErrorMsg(null);
    setRevealedSkin(null);

    let winnerSlot: number;
    let wonSkin: CosmeticSkinDef | undefined;
    let nextState: CosmeticSaveState;
    let nextCoins: number;
    let usedFreeSpin = false;

    if (isCfUser) {
      spinningRef.current = true;
      setSpinning(true);
      try {
        const apiRes = await cfDrawSpin({ pool: 'galaxy', useFreeSpin: hasFreeSpin });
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
      const res = performGalaxyDrawSpin(cosmetics, coins, Math.random(), hasFreeSpin);
      if (!res.ok || !res.wonSlot || !res.wonSkin) {
        setErrorMsg(res.reasonFa ?? 'پوکه کافی نیست!');
        return;
      }
      winnerSlot = res.wonSlot.slotIndex;
      wonSkin = res.wonSkin;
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
    const totalSteps = poolSlots.length === 1 ? 1 : Math.min(18, poolSlots.length * 2 + 4);

    let step = 0;
    const runStep = () => {
      if (step >= totalSteps) {
        setHighlightSlot(winnerSlot);
        setSelectedSkinId(wonSkin!.id);
        onSpinComplete(nextState, nextCoins);
        onSoundWin?.(wonSkin!.tier);
        setRevealedSkin(wonSkin!);
        setSpinning(false);
        spinningRef.current = false;
        return;
      }

      const activeIdx =
        step === totalSteps - 1
          ? winnerSlot
          : poolSlots[step % poolSlots.length];
      setHighlightSlot(activeIdx);
      onSoundTick?.(step);
      step += 1;

      const delay = step > totalSteps - 4 ? 140 : 68;
      timerRef.current = window.setTimeout(runStep, delay);
    };

    runStep();
  };

  const starPositions = useMemo(
    () => [
      { top: '8%', left: '12%', size: 2 },
      { top: '18%', left: '78%', size: 3 },
      { top: '34%', left: '24%', size: 2 },
      { top: '42%', left: '88%', size: 2 },
      { top: '68%', left: '15%', size: 3 },
      { top: '76%', left: '64%', size: 2 },
      { top: '86%', left: '42%', size: 2 },
      { top: '26%', left: '52%', size: 3 },
    ],
    [],
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090517]/82 p-2 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="قرعه‌کشی کهکشانی"
        className="comic-box-lg rounded-3xl w-full max-w-5xl max-h-[95dvh] flex flex-col overflow-hidden relative text-[#FFFDF2]"
        style={{
          background:
            'radial-gradient(circle at 22% 18%, rgba(155, 89, 182, 0.36), transparent 45%), radial-gradient(circle at 82% 72%, rgba(255, 56, 56, 0.25), transparent 45%), linear-gradient(155deg, #130b2e 0%, #1d1145 52%, #0a061c 100%)',
        }}
      >
        {/* Starfield accents */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
          {starPositions.map((st, idx) => (
            <span
              key={idx}
              className="absolute rounded-full bg-white/80"
              style={{ top: st.top, left: st.left, width: `${st.size}px`, height: `${st.size}px` }}
            />
          ))}
        </div>

        {/* Header */}
        <div className="relative z-10 shrink-0 flex items-center justify-between px-3 sm:px-4 py-1.5 sm:py-2.5 bg-[#0e0824]/90 border-b-[3px] border-[#1A1820] gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-[#FFD54F]" />
            <h2 className="text-base sm:text-xl font-black text-[#FFD54F]">قرعه‌کشی کهکشانی (زحل)</h2>
            <span className="hidden sm:inline-flex px-2 py-0.5 rounded-lg bg-[#FF3838] text-white text-[10px] font-black">
              بدون جایزه تکراری
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowOdds((v) => !v)}
              className="comic-btn px-2.5 py-1 rounded-xl bg-[#2D1E63] text-[#FFFDF2] text-[11px] font-black flex items-center gap-1 cursor-pointer"
            >
              <Info className="w-3.5 h-3.5 text-[#4FC3F7]" />
              <span>احتمال</span>
            </button>
            <span
              data-testid="draw-coins-balance"
              className="comic-box bg-[#FFD54F] text-[#1A1820] px-2.5 py-0.5 rounded-xl text-xs font-black inline-flex items-center gap-1 tabular-nums"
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
        <div className="relative z-10 flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[1.25fr_1fr] gap-2 lg:gap-3 p-2 lg:p-3 overflow-y-auto modal-scroll">
          {/* Left/Top: 10-Item Board */}
          <div className="flex flex-col gap-1.5 lg:gap-2">
            <div className="flex items-center justify-between text-[11px] lg:text-xs font-black text-[#D6C6FF]">
              <span>آیتم‌های کهکشانی ({toFaDigits(wonCount)} / ۱۰ دریافت شده)</span>
              <span className="text-[11px] text-[#FFD54F]">
                {allCollected
                  ? 'کلکسیون کامل شد!'
                  : hasFreeSpin
                    ? 'چرخش رایگان روزانه آماده!'
                    : `چرخ بعدی: ${formatCoinsFa(spinCost ?? 0)}`}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 lg:gap-2">
              {GALAXY_DRAW_POOL.map((slot) => {
                const skin = SKIN_MAP[slot.skinId];
                const tier = TIER_META[slot.tier];
                const won = cosmetics.luckyDrawWonIds.includes(slot.skinId);
                const highlighted = highlightSlot === slot.slotIndex;
                const inspected = inspectedSkin.id === skin.id;
                const oddsPct = getGalaxySlotOddsPct(slot, remaining);

                return (
                  <button
                    key={slot.skinId}
                    type="button"
                    data-draw-slot={slot.slotIndex}
                    onClick={() => !spinning && setSelectedSkinId(skin.id)}
                    className="relative rounded-xl lg:rounded-2xl border-[2.5px] p-1.5 lg:p-2 text-right flex flex-col justify-between gap-0.5 lg:gap-1 cursor-pointer transition-transform"
                    style={{
                      backgroundColor: highlighted
                        ? '#FFD54F'
                        : won
                          ? '#1E293B'
                          : inspected
                            ? '#2B1B5E'
                            : '#171036',
                      borderColor: highlighted
                        ? '#FFFFFF'
                        : inspected
                          ? '#FFD54F'
                          : tier.borderHex,
                      color: highlighted ? '#1A1820' : '#FFFDF2',
                      transform: highlighted ? 'scale(1.04)' : undefined,
                      opacity: won && !highlighted ? 0.68 : 1,
                    }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="px-1.5 py-0.5 rounded text-[9px] font-black text-white"
                        style={{ backgroundColor: tier.badgeBg }}
                      >
                        {tier.labelFa}
                      </span>
                      {won ? (
                        <span className="w-4 h-4 rounded-full bg-[#2ED573] text-white flex items-center justify-center">
                          <Check className="w-3 h-3" />
                        </span>
                      ) : (
                        <span className="text-[9px] font-black tabular-nums opacity-85">
                          {toFaDigits(oddsPct < 1 ? oddsPct.toFixed(1) : Math.round(oddsPct))}٪
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] font-black leading-tight line-clamp-2 mt-1">
                      {skin.nameFa}
                    </div>

                    <div className="text-[9px] font-bold opacity-75 truncate" dir="ltr">
                      {skin.codeName}
                    </div>
                  </button>
                );
              })}
            </div>

            {showOdds && (
              <div className="rounded-2xl border-2 border-[#4FC3F7]/50 bg-[#0d0824]/90 p-2.5 text-[11px]">
                <div className="font-black text-[#4FC3F7] mb-1">قیمت چرخ‌ها و احتمال فعلی</div>
                <div className="flex flex-wrap gap-1 mb-1.5 text-[10px]">
                  {GALAXY_DRAW_PRICES.map((p, idx) => (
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
                <div className="text-[10px] text-[#D6C6FF]">
                  جوایز برده‌شده از گردونه حذف می‌شوند و احتمال آیتم‌های باقی‌مانده به‌صورت خودکار به‌روزرسانی می‌شود.
                </div>
              </div>
            )}

            {/* Revealed Prize Banner */}
            {revealedSkin && (
              <div
                data-testid="draw-prize-reveal"
                className="comic-box rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 bg-[#FFFDF2] text-[#1A1820]"
              >
                <div className="flex items-center gap-2">
                  <Star className="w-6 h-6 text-[#F39C12] fill-[#FFD54F]" />
                  <div>
                    <div className="text-xs font-black text-[#1E8449]">تبریک! جایزه جدید باز شد:</div>
                    <div className="text-sm font-black">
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
                <button
                  type="button"
                  data-testid="draw-equip-btn"
                  onClick={() => onEquipWonSkin(revealedSkin)}
                  className="comic-btn px-4 py-1.5 rounded-xl bg-[#2ED573] text-white text-xs font-black comic-outline-sm cursor-pointer"
                >
                  تجهیز فوری
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border-2 border-[#FF5252] bg-[#FF5252]/20 px-3 py-1.5 text-xs font-black text-[#FFB8B8]">
                {errorMsg}
              </div>
            )}

            {/* Spin Button */}
            <button
              type="button"
              data-testid="draw-spin-btn"
              disabled={spinning || allCollected}
              onClick={handleSpin}
              className={`comic-btn mt-auto w-full py-2 lg:py-3 rounded-2xl text-sm sm:text-base lg:text-lg font-black flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                allCollected
                  ? 'bg-[#2ED573] text-white comic-outline-sm'
                  : 'bg-[#FFD54F] hover:bg-[#FFE082] text-[#1A1820]'
              }`}
            >
              <Sparkles className="w-5 h-5" />
              <span>
                {spinning
                  ? 'در حال قرعه‌کشی...'
                  : allCollected
                    ? 'همه ۱۰ جایزه کهکشانی دریافت شد!'
                    : hasFreeSpin
                      ? 'چرخش رایگان روزانه (۰ پوکه)'
                      : `چرخاندن گردونه (${formatCoinsFa(spinCost ?? 0)})`}
              </span>
            </button>
          </div>

          {/* Right Spotlight Preview */}
          <div className="bg-[#120b2c]/95 rounded-2xl border-2 border-[#FFD54F]/60 p-2 lg:p-3 flex flex-col gap-1.5 lg:gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-base font-black text-[#FFFDF2]">{inspectedSkin.nameFa}</div>
                <div className="text-[11px] font-bold text-[#B8A9E8]" dir="ltr">{inspectedSkin.codeName}</div>
              </div>
              <span
                className="px-2 py-0.5 rounded-lg text-[11px] font-black text-white border border-[#1A1820]"
                style={{ backgroundColor: TIER_META[inspectedSkin.tier].badgeBg }}
              >
                {TIER_META[inspectedSkin.tier].labelFa}
              </span>
            </div>

            <div className="rounded-xl overflow-hidden bg-black/30 border border-[#FFD54F]/45 flex items-center justify-center">
              {renderPreviewTarget(inspectedSkin)}
            </div>

            <div className="rounded-xl bg-white/5 border border-white/15 p-2.5 text-xs font-bold text-[#E6DCFF] leading-relaxed">
              {inspectedSkin.saturnRings
                ? 'پوسته افسانه‌ای AWP با حلقه‌های طلایی زحل چرخان در دست و افکت حذف کیهانی!'
                : inspectedSkin.killEffect
                  ? 'دارای ردیاب تیر اختصاصی و انفجار رنگی ویژه هنگام حذف دشمن در میدان نبرد.'
                  : inspectedSkin.targetType === 'character'
                    ? 'پوسته افسانه‌ای تیم مهاجم (Punk) با نقاب ستاره‌ای، شنل سحابی، زره درخشان و ذرات چرخان!'
                    : 'پوسته ویژه کهکشانی بدون دریافت تکراری در گردونه.'}
            </div>

            {cosmetics.ownedSkinIds.includes(inspectedSkin.id) && (
              <button
                type="button"
                onClick={() => onEquipWonSkin(inspectedSkin)}
                className="comic-btn mt-auto w-full py-2 rounded-xl bg-[#4FC3F7] text-[#1A1820] text-xs font-black cursor-pointer"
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
