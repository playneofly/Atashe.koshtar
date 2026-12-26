import React, { useMemo, useState } from 'react';
import { Check, Play, ShoppingCart, X } from 'lucide-react';
import { ArsenalItem, CATEGORY_META, getByCategory, WeaponCategory } from '../game/arsenal';
import { formatMoneyFa, toFaDigits } from '../game/rules';
import { BuyFeedback, HudSnapshot } from '../game/types';
import { WeaponSilhouette } from './Icons';
import { WeaponPreview3D } from './WeaponPreview3D';

interface BuyMenuProps {
  hud: HudSnapshot;
  onBuy: (itemId: string) => BuyFeedback;
  onSkipBuy: () => void;
  onClose: () => void;
}

export function BuyMenu({ hud, onBuy, onSkipBuy, onClose }: BuyMenuProps) {
  const [category, setCategory] = useState<WeaponCategory>('rifle');
  const [selectedId, setSelectedId] = useState<string>('ak47');
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const items = useMemo(() => getByCategory(category), [category]);
  const selected: ArsenalItem = useMemo(
    () => items.find((i) => i.id === selectedId) ?? items[0],
    [items, selectedId],
  );

  const canBuyNow = hud.roundPhase === 'buy' && hud.alive;

  const isOwned = (item: ArsenalItem): boolean => {
    if (item.id === hud.primaryId) return true;
    if (item.id === hud.pistolId) return true;
    if (item.id === 'zeus_x27' && hud.hasTaser) return true;
    if (item.id === 'kevlar' && hud.armor >= 100) return true;
    if (item.id === 'helmet' && hud.hasHelmet && hud.armor >= 100) return true;
    if (item.id === 'defuse_kit' && hud.hasDefuseKit) return true;
    return false;
  };

  const handleBuy = (item: ArsenalItem) => {
    const res = onBuy(item.id);
    if (res.ok) {
      setFeedback({ ok: true, msg: `«${item.shortFa}» خریداری شد!` });
    } else {
      setFeedback({ ok: false, msg: res.reasonFa ?? 'امکان خرید نیست' });
    }
    window.setTimeout(() => setFeedback(null), 1900);
  };

  const handleCategoryChange = (cat: WeaponCategory) => {
    setCategory(cat);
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1820]/72 p-2 sm:p-4"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="منوی خرید تجهیزات"
        className="comic-box-lg bg-[#FFFDF2] rounded-3xl w-full max-w-5xl max-h-[96vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-5 py-2 sm:py-2.5 bg-[#2D3436] text-[#FFFDF2] border-b-[3px] border-[#1A1820]">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <ShoppingCart className="w-5 h-5 text-[#FFD54F] shrink-0" />
            <h2 className="text-base sm:text-xl font-black whitespace-nowrap">منوی خرید</h2>
            <span className="hidden sm:inline-block text-xs font-bold text-[#CFD8DC]">
              راند {toFaDigits(hud.roundNumber)} · {hud.roundPhase === 'buy' ? `زمان خرید: ${toFaDigits(Math.ceil(hud.phaseTimer))}ث` : 'فاز خرید تمام شده'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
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
        <div className="flex items-center gap-1.5 px-2.5 sm:px-4 py-2 bg-[#EFE9D8] border-b-2 border-[#1A1820]/25 overflow-x-auto">
          {CATEGORY_META.map((c) => {
            const active = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                data-buy-cat={c.id}
                onClick={() => handleCategoryChange(c.id)}
                className={`comic-btn px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-black whitespace-nowrap cursor-pointer ${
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
        <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-[1.25fr_1fr] gap-2.5 sm:gap-3 p-2.5 sm:p-3.5 overflow-hidden">
          {/* Items Grid */}
          <div className="modal-scroll overflow-y-auto pl-1 grid grid-cols-2 lg:grid-cols-3 gap-1.5 sm:gap-2 content-start">
            {items.map((item) => {
              const active = selected.id === item.id;
              const owned = isOwned(item);
              const affordable = hud.money >= item.price;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-buy-item={item.id}
                  onClick={() => setSelectedId(item.id)}
                  className={`text-right rounded-2xl border-[2.5px] p-2 transition-colors flex flex-col gap-1 cursor-pointer ${
                    active
                      ? 'bg-[#FFD54F] border-[#1A1820] shadow-[2px_2px_0_#1A1820]'
                      : owned
                        ? 'bg-[#E8F5E9] border-[#1A1820]'
                        : 'bg-white border-[#1A1820]/60 hover:border-[#1A1820]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <WeaponSilhouette subType={item.subType} className="w-8 h-4 shrink-0" />
                    {owned ? (
                      <span className="inline-flex items-center gap-0.5 text-[9px] font-black bg-[#2ED573] text-white px-1.5 py-0.5 rounded-md border border-[#1A1820]">
                        <Check className="w-2.5 h-2.5" /> داری
                      </span>
                    ) : (
                      <span
                        className={`text-[10px] font-black tabular-nums ${
                          affordable ? 'text-[#1E8449]' : 'text-[#D63031]'
                        }`}
                      >
                        {formatMoneyFa(item.price)}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] sm:text-xs font-black text-[#1A1820] leading-tight truncate">
                    {item.shortFa}
                  </div>
                  <div className="text-[9px] font-bold text-[#57606F] leading-none truncate" dir="ltr">
                    {item.codeName}
                  </div>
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
              <div className="text-sm sm:text-base font-black text-[#1E8449] tabular-nums shrink-0">
                {formatMoneyFa(selected.price)}
              </div>
            </div>

            <WeaponPreview3D item={selected} className="w-full h-28 sm:h-36 shrink-0" />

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
              disabled={!canBuyNow || hud.money < selected.price}
              onClick={() => handleBuy(selected)}
              className={`comic-btn mt-auto w-full py-2 sm:py-2.5 rounded-2xl text-sm sm:text-base font-black flex items-center justify-center gap-2 ${
                canBuyNow && hud.money >= selected.price
                  ? 'bg-[#2ED573] hover:bg-[#3BE682] text-white comic-outline-sm cursor-pointer'
                  : 'bg-[#CFD8DC] text-[#57606F] cursor-not-allowed'
              }`}
            >
              <ShoppingCart className="w-4 h-4" />
              <span>
                {!canBuyNow
                  ? 'فقط در فاز خرید'
                  : hud.money < selected.price
                    ? 'پول کافی نیست'
                    : `خرید (${formatMoneyFa(selected.price)})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
