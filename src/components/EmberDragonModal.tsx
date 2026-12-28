import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Coins, Flame, Info, Sparkles, Star, X } from 'lucide-react';
import { getItem } from '../game/arsenal';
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
  SKIN_MAP,
  SkinTier,
  TIER_META,
} from '../game/cosmetics';
import { formatCoinsFa, toFaDigits } from '../game/rules';
import { WeaponPreview3D } from './WeaponPreview3D';

interface EmberDragonModalProps {
  coins: number;
  cosmetics: CosmeticSaveState;
  onSpinComplete: (nextState: CosmeticSaveState, nextCoins: number) => void;
  onEquipWonSkin: (skin: CosmeticSkinDef) => void;
  onSoundTick?: (step: number) => void;
  onSoundWin?: (tier: SkinTier) => void;
  onClose: () => void;
}

export function EmberDragonModal({
  coins,
  cosmetics,
  onSpinComplete,
  onEquipWonSkin,
  onSoundTick,
  onSoundWin,
  onClose,
}: EmberDragonModalProps) {
  const [selectedSkinId, setSelectedSkinId] = useState<string>('m4a1s_ember_dragon');
  const [spinning, setSpinning] = useState(false);
  const [highlightSlot, setHighlightSlot] = useState<number | null>(null);
  const [revealedSkin, setRevealedSkin] = useState<CosmeticSkinDef | null>(null);
  const [showOdds, setShowOdds] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const remaining = useMemo(() => getRemainingEmberDragonPool(cosmetics), [cosmetics]);
  const wonCount = cosmetics.luckyDraw2WonIds.length;
  const spinCost = getEmberDragonDrawSpinPrice(wonCount);
  const allCollected = remaining.length === 0 || spinCost === null;

  const inspectedSkin: CosmeticSkinDef = SKIN_MAP[selectedSkinId] ?? SKIN_MAP.m4a1s_ember_dragon;

  const renderPreviewTarget = (skin: CosmeticSkinDef) => {
    if (skin.targetType === 'character') {
      return <WeaponPreview3D character={CHARACTER_MAP[skin.targetId]} className="w-full h-32 lg:h-48 shrink-0" />;
    }
    if (skin.targetType === 'knife') {
      return <WeaponPreview3D knife={KNIFE_MAP[skin.targetId]} skin={skin} className="w-full h-32 lg:h-48 shrink-0" />;
    }
    return <WeaponPreview3D item={getItem(skin.targetId)} skin={skin} className="w-full h-32 lg:h-48 shrink-0" />;
  };

  const handleSpin = () => {
    if (spinning || allCollected || spinCost === null) return;
    setErrorMsg(null);
    setRevealedSkin(null);

    const res = performEmberDragonDrawSpin(cosmetics, coins);
    if (!res.ok || !res.wonSlot || !res.wonSkin) {
      setErrorMsg(res.reasonFa ?? 'سکه کافی نیست!');
      return;
    }

    setSpinning(true);
    const poolSlots = remaining.map((s) => s.slotIndex);
    const winnerSlot = res.wonSlot.slotIndex;
    const totalSteps = poolSlots.length === 1 ? 1 : Math.min(18, poolSlots.length * 2 + 4);

    let step = 0;
    const runStep = () => {
      if (step >= totalSteps) {
        setHighlightSlot(winnerSlot);
        setSelectedSkinId(res.wonSkin!.id);
        onSpinComplete(res.nextState, res.nextCoins);
        onSoundWin?.(res.wonSkin!.tier);
        setRevealedSkin(res.wonSkin!);
        setSpinning(false);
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

  const sparkPositions = useMemo(
    () => [
      { top: '10%', left: '15%', size: 2 },
      { top: '24%', left: '82%', size: 3 },
      { top: '36%', left: '18%', size: 2 },
      { top: '48%', left: '85%', size: 2 },
      { top: '70%', left: '12%', size: 3 },
      { top: '80%', left: '60%', size: 2 },
      { top: '88%', left: '38%', size: 2 },
    ],
    [],
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1a0503]/85 p-2 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="قرعه‌کشی اژدهای آتشین"
        className="comic-box-lg rounded-3xl w-full max-w-5xl max-h-[95dvh] flex flex-col overflow-hidden relative text-[#FFFDF2]"
        style={{
          background:
            'radial-gradient(circle at 22% 18%, rgba(255, 82, 82, 0.4), transparent 45%), radial-gradient(circle at 82% 72%, rgba(255, 159, 67, 0.3), transparent 45%), linear-gradient(155deg, #260906 0%, #3d120a 52%, #120302 100%)',
        }}
      >
        {/* Volcano lava sparks overlay */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
          {sparkPositions.map((st, idx) => (
            <span
              key={idx}
              className="absolute rounded-full bg-[#FFD54F] animate-pulse"
              style={{ top: st.top, left: st.left, width: `${st.size}px`, height: `${st.size}px` }}
            />
          ))}
        </div>

        {/* Header */}
        <div className="relative z-10 shrink-0 flex items-center justify-between px-3 sm:px-4 py-1.5 sm:py-2.5 bg-[#1b0503]/95 border-b-[3px] border-[#1A1820] gap-2">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 sm:w-5 sm:h-5 text-[#FF9F43]" />
            <h2 className="text-base sm:text-xl font-black text-[#FF9F43]">قرعه‌کشی اژدهای آتشین</h2>
            <span className="hidden sm:inline-flex px-2 py-0.5 rounded-lg bg-[#FF5252] text-white text-[10px] font-black">
              آتشین و افسانه‌ای
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowOdds((v) => !v)}
              className="comic-btn px-2.5 py-1 rounded-xl bg-[#4a150c] text-[#FFFDF2] text-[11px] font-black flex items-center gap-1 cursor-pointer"
            >
              <Info className="w-3.5 h-3.5 text-[#FFD54F]" />
              <span>احتمال</span>
            </button>
            <span
              data-testid="draw2-coins-balance"
              className="comic-box bg-[#FFD54F] text-[#1A1820] px-2.5 py-0.5 rounded-xl text-xs font-black inline-flex items-center gap-1 tabular-nums"
            >
              <Coins className="w-3.5 h-3.5 text-[#D35400]" />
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
          {/* Left: 10-Item Board */}
          <div className="flex flex-col gap-1.5 lg:gap-2">
            <div className="flex items-center justify-between text-[11px] lg:text-xs font-black text-[#FFD6A5]">
              <span>آیتم‌های آتشی ({toFaDigits(wonCount)} / ۱۰ دریافت شده)</span>
              <span className="text-[11px] text-[#FF9F43]">
                {allCollected ? 'کلکسیون کامل شد!' : `چرخ بعدی: ${formatCoinsFa(spinCost ?? 0)}`}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 lg:gap-2">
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
                    className="relative rounded-xl lg:rounded-2xl border-[2.5px] p-1.5 lg:p-2 text-right flex flex-col justify-between gap-0.5 lg:gap-1 cursor-pointer transition-transform"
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
              <div className="rounded-2xl border-2 border-[#FF9F43]/50 bg-[#1b0503]/95 p-2.5 text-[11px]">
                <div className="font-black text-[#FF9F43] mb-1">قیمت چرخ‌ها و احتمال فعلی</div>
                <div className="flex flex-wrap gap-1 mb-1.5 text-[10px]">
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
                  جوایز برده‌شده از گردونه حذف می‌شوند و احتمال آیتم‌های باقی‌مانده به‌صورت خودکار به‌روزرسانی می‌شود.
                </div>
              </div>
            )}

            {/* Revealed Prize Banner */}
            {revealedSkin && (
              <div
                data-testid="draw2-prize-reveal"
                className="comic-box rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 bg-[#FFFDF2] text-[#1A1820]"
              >
                <div className="flex items-center gap-2">
                  <Flame className="w-6 h-6 text-[#D35400]" />
                  <div>
                    <div className="text-xs font-black text-[#1E8449]">تبریک! اژدهای آتشین آزاد شد:</div>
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
                  data-testid="draw2-equip-btn"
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
              data-testid="draw2-spin-btn"
              disabled={spinning || allCollected}
              onClick={handleSpin}
              className={`comic-btn mt-auto w-full py-2 lg:py-3 rounded-2xl text-sm sm:text-base lg:text-lg font-black flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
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
                    ? 'همه ۱۰ جایزه اژدها دریافت شد!'
                    : `چرخاندن گردونه اژدها (${formatCoinsFa(spinCost ?? 0)})`}
              </span>
            </button>
          </div>

          {/* Right Spotlight Preview */}
          <div className="bg-[#1f0705]/95 rounded-2xl border-2 border-[#FF9F43]/60 p-2 lg:p-3 flex flex-col gap-1.5 lg:gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-base font-black text-[#FFFDF2]">{inspectedSkin.nameFa}</div>
                <div className="text-[11px] font-bold text-[#FFD6A5]" dir="ltr">{inspectedSkin.codeName}</div>
              </div>
              <span
                className="px-2 py-0.5 rounded-lg text-[11px] font-black text-white border border-[#1A1820]"
                style={{ backgroundColor: TIER_META[inspectedSkin.tier].badgeBg }}
              >
                {TIER_META[inspectedSkin.tier].labelFa}
              </span>
            </div>

            {renderPreviewTarget(inspectedSkin)}

            <div className="rounded-xl bg-white/5 border border-white/15 p-2.5 text-xs font-bold text-[#FFD6A5] leading-relaxed">
              {inspectedSkin.emberDragon
                ? 'M4A1-S افسانه‌ای با اژدهای آتشین حکاکی‌شده، ترک‌های گدازه‌ای درخشان و افکت اژدهای مارپیچ هنگام حذف حریف!'
                : inspectedSkin.killEffect
                  ? 'دارای افکت آتشین ویژه و ردیاب گلوله نارنجی‌رنگ در میدان نبرد.'
                  : 'آیتم ویژه قرعه‌کشی اژدهای آتشین بدون دریافت تکراری.'}
            </div>

            {cosmetics.ownedSkinIds.includes(inspectedSkin.id) && (
              <button
                type="button"
                onClick={() => onEquipWonSkin(inspectedSkin)}
                className="comic-btn mt-auto w-full py-2 rounded-xl bg-[#FF9F43] text-[#1A1820] text-xs font-black cursor-pointer"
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
