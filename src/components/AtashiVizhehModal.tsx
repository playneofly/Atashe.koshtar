import React, { useState } from 'react';
import { Award, CheckCircle2, Flame, Gift, Loader2, LogIn, Sparkles, Star, Trophy, X } from 'lucide-react';
import { AppAuthUser } from '../game/authHelpers';
import { formatCoinsFa, toFaDigits } from '../game/rules';
import { purchaseAtashiVizhehSubscription } from '../game/subscriptionService';
import { PookehIcon } from './Icons';

interface AtashiVizhehModalProps {
  coins: number;
  authUser: AppAuthUser | null;
  isSubscribed: boolean;
  daysLeft: number;
  onSubscriptionSuccess: (nextCoins: number, newExpiresAtMs: number) => void;
  onSuccessSound?: () => void;
  onClose: () => void;
}

export function AtashiVizhehModal({
  coins,
  authUser,
  isSubscribed,
  daysLeft,
  onSubscriptionSuccess,
  onSuccessSound,
  onClose,
}: AtashiVizhehModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; messageFa: string; seq: number } | null>(null);

  const canBuy = Boolean(authUser && authUser.provider !== 'guest');
  const PRICE = 350000;

  const handlePurchase = async () => {
    if (submitting || !authUser || authUser.provider === 'guest') return;
    setSubmitting(true);
    setStatus(null);

    try {
      const res = await purchaseAtashiVizhehSubscription({
        user: authUser,
        currentCoins: coins,
      });

      const seq = (status?.seq ?? 0) + 1;
      setStatus({ ok: res.ok, messageFa: res.messageFa, seq });

      if (res.ok) {
        onSubscriptionSuccess(res.nextCoins, res.newExpiresAtMs);
        onSuccessSound?.();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطای غیرمنتظره در پردازش خرید.';
      setStatus({ ok: false, messageFa: msg, seq: (status?.seq ?? 0) + 1 });
    } finally {
      setSubmitting(false);
    }
  };

  const perksList = [
    { title: 'نشان آتش متحرک', desc: 'نمایش شعله آتش در کنار نام در لابی، جدول امتیازات و مسابقه' },
    { title: 'نام گرادیان و قاب انحصاری', desc: 'نام رنگارنگ، فریم آواتار و بنر اختصاصی پروفایل' },
    { title: 'انیمیشن ویژه MVP', desc: 'انیمیشن ورود اختصاصی هنگام بهترین بازیکن دور' },
    { title: 'پوکه و XP دوبرابر (2x)', desc: 'پاداش دوبرابر پوکه و امتیاز از مسابقات و مأموریت‌ها' },
    { title: 'گردونه شانس روزانه رایگان', desc: '۱ چرخش رایگان هر روز در گردونه کهکشان و اژدهای آتشین' },
    { title: '۳ مأموریت روزانه اضافی', desc: 'دریافت ماموریت‌های بیشتر و جوایز اساطیری' },
    { title: 'صفحه آمار دقیق و تفکیکی', desc: 'نمایش جزئیات کامل عملکرد و دقت شلیک‌ها' },
    { title: 'چرخ ایموت‌های کمدی (۶ عدد)', desc: 'استفاده از ایموت‌های خنده‌دار در طول مسابقه قابل مشاهده برای دیگران' },
    { title: 'جعبه هدیه روزانه پوکه', desc: 'دریافت هدایای تصادفی پوکه هر ۲۴ ساعت' },
    { title: 'جایگزینی مأموریت دشوار', desc: 'امکان رد کردن و جایگزینی روزانه یک مأموریت سخت' },
    { title: 'انتخـاب صداهای سفارشی', desc: 'انتخاب صدای کیل و موسیقی MVP دلخواه' },
    { title: 'کارت پروفایل پیشرفته', desc: 'نمایش رنک، مدال‌ها و افتخارات در جدول امتیازات' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1820]/80 p-3 select-text">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="اشتراک آتشی ویژه"
        className="comic-box-lg bg-[#FFFDF2] rounded-3xl w-full max-w-lg max-h-[92dvh] overflow-y-auto modal-scroll flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#FF4757] text-white border-b-[3px] border-[#1A1820] sticky top-0 z-20">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#FFFDF2] text-[#FF4757] flex items-center justify-center font-black border-2 border-[#1A1820]">
              <Flame className="w-5 h-5 fill-current animate-pulse" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-white">اشتراک آتشی ویژه</h2>
              <p className="text-[10px] font-bold text-white/90">۳۰ روز دسترسی کامل به تمامی امکانات لوکس</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span
              data-testid="sub-coins-balance"
              className="comic-box bg-[#FFD54F] text-[#1A1820] px-2.5 py-1 rounded-xl text-xs font-black inline-flex items-center gap-1 tabular-nums"
            >
              <PookehIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{formatCoinsFa(coins)}</span>
            </span>
            <button
              type="button"
              aria-label="بستن"
              onClick={onClose}
              className="comic-btn w-8 h-8 rounded-xl bg-[#2D3436] text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 flex flex-col gap-4">
          {/* Status / Hero Banner */}
          <div className="rounded-2xl border-[2.5px] border-[#1A1820] bg-gradient-to-r from-[#FF6B6B] to-[#FF4757] p-4 text-white shadow flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-right">
            <div className="flex flex-col gap-1">
              <div className="inline-flex items-center justify-center sm:justify-start gap-1.5 text-xs font-black bg-white/20 px-2.5 py-0.5 rounded-lg w-fit">
                <Sparkles className="w-3.5 h-3.5 text-[#FFD54F]" />
                <span>مزایای انحصاری آتشی ویژه</span>
              </div>
              <h3 className="text-sm sm:text-base font-black">
                {isSubscribed ? `اشتراک شما فعال است! (${toFaDigits(daysLeft)} روز باقی مانده)` : 'عضو باشگاه ویژه بازیکنان برتر شو'}
              </h3>
            </div>
            {!isSubscribed && (
              <div className="comic-box bg-[#FFD54F] text-[#1A1820] px-3.5 py-2 rounded-xl text-center font-black shrink-0">
                <div className="text-[10px] text-[#57606F]">قیمت ۳۰ روزه</div>
                <div className="text-sm sm:text-base inline-flex items-center gap-1 tabular-nums">
                  <PookehIcon className="w-4 h-4" />
                  <span>{formatCoinsFa(PRICE)}</span>
                </div>
              </div>
            )}
          </div>

          {!canBuy && (
            <div className="rounded-xl border-2 border-[#F59E0B] bg-[#FFFBEB] px-3 py-2 text-xs font-black text-[#92400E] flex items-center gap-2">
              <LogIn className="w-4 h-4 shrink-0" />
              <span>برای خرید اشتراک ویژه باید با حساب گوگل یا ایمیل وارد شوید.</span>
            </div>
          )}

          {status && !status.ok && (
            <div
              key={`err-${status.seq}`}
              data-testid="sub-error"
              className="animate-card-shake rounded-xl border-2 border-[#FF3838] bg-[#FFEBEE] px-3 py-2 text-xs font-black text-[#B71C1C] text-center"
            >
              {status.messageFa}
            </div>
          )}

          {status?.ok && (
            <div
              key={`ok-${status.seq}`}
              data-testid="sub-success"
              className="rounded-2xl border-[2.5px] border-[#1E8449] bg-[#E8F5E9] p-3 text-center animate-redeem-pop flex items-center justify-center gap-2 text-sm font-black text-[#1E8449]"
            >
              <CheckCircle2 className="w-5 h-5 text-[#2ED573]" />
              <span>{status.messageFa}</span>
            </div>
          )}

          {/* Perks Grid */}
          <div className="flex flex-col gap-1.5">
            <h4 className="text-xs font-black text-[#2D3436] px-1">۱۲ ویژگی فوق‌العاده اشتراک ویژه:</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {perksList.map((perk, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border-2 border-[#1A1820] bg-white p-3 flex items-start gap-2.5 shadow-sm"
                >
                  <div className="w-6 h-6 rounded-lg bg-[#FFF3CD] border border-[#1A1820] text-[#D97706] flex items-center justify-center font-black text-xs shrink-0 mt-0.5">
                    {toFaDigits(idx + 1)}
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs font-black text-[#1A1820]">{perk.title}</span>
                    <span className="text-[11px] font-bold text-[#636E72] leading-relaxed">{perk.desc}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Action Button */}
          <div className="pt-2">
            <button
              type="button"
              disabled={!canBuy || submitting}
              data-testid="btn-purchase-sub"
              onClick={() => void handlePurchase()}
              className="comic-btn w-full py-3.5 px-4 rounded-2xl bg-[#FF4757] hover:bg-[#FF6B6B] disabled:opacity-55 disabled:cursor-not-allowed text-white text-sm sm:text-base font-black comic-outline-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting && <Loader2 className="w-5 h-5 animate-spin shrink-0" />}
              <span>
                {submitting
                  ? 'در حال پردازش...'
                  : isSubscribed
                  ? 'تمدید اشتراک آتشی ویژه (۳۵۰,۰۰۰ پوکه)'
                  : 'خرید اشتراک آتشی ویژه (۳۵۰,۰۰۰ پوکه)'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
