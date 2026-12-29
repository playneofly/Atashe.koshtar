import React, { useRef, useState } from 'react';
import { CheckCircle2, Flame, Loader2, LogIn, Sparkles, X } from 'lucide-react';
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
  const [status, setStatus] = useState<{
    ok: boolean;
    messageFa: string;
    errorCode?: string;
    seq: number;
  } | null>(null);
  const seqRef = useRef(0);

  const canBuy = Boolean(authUser && authUser.provider !== 'guest');
  const PRICE = 350000;

  const handlePurchase = async () => {
    if (submitting || isSubscribed || !authUser || authUser.provider === 'guest') return;
    setSubmitting(true);
    setStatus(null);

    try {
      const res = await purchaseAtashiVizhehSubscription({
        user: authUser,
        currentCoins: coins,
      });

      seqRef.current += 1;
      setStatus({
        ok: res.ok,
        messageFa: res.messageFa,
        errorCode: res.errorCode,
        seq: seqRef.current,
      });

      if (res.ok) {
        onSubscriptionSuccess(res.nextCoins, res.newExpiresAtMs);
        onSuccessSound?.();
      }
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
          ? (err as { code: string }).code
          : 'unexpected';
      const msg = err instanceof Error ? err.message : 'خطای غیرمنتظره در پردازش خرید.';
      seqRef.current += 1;
      setStatus({ ok: false, messageFa: msg, errorCode: code, seq: seqRef.current });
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
    { title: 'انتخاب صداهای سفارشی', desc: 'انتخاب صدای کیل و موسیقی MVP دلخواه' },
    { title: 'کارت پروفایل پیشرفته', desc: 'نمایش رنک، مدال‌ها و افتخارات در جدول امتیازات' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1820]/80 p-3 select-text">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="اشتراک آتشی ویژه"
        className="comic-box-lg bg-[#FFFDF2] rounded-3xl w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#FF4757] text-white border-b-[3px] border-[#1A1820] shrink-0">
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

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 flex-1 min-h-0 overflow-y-auto modal-scroll flex flex-col gap-4">
          {/* Status / Hero Banner */}
          <div className="rounded-2xl border-[2.5px] border-[#1A1820] bg-gradient-to-r from-[#FF6B6B] to-[#FF4757] p-4 text-white shadow flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-right">
            <div className="flex flex-col gap-1">
              <div className="inline-flex items-center justify-center sm:justify-start gap-1.5 text-xs font-black bg-white/20 px-2.5 py-0.5 rounded-lg w-fit">
                <Sparkles className="w-3.5 h-3.5 text-[#FFD54F]" />
                <span>مزایای انحصاری آتشی ویژه</span>
              </div>
              <h3 className="text-sm sm:text-base font-black">
                {isSubscribed ? `فعال، ${toFaDigits(daysLeft)} روز مانده` : 'عضو باشگاه ویژه بازیکنان برتر شو'}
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
        </div>

        {/* Sticky Footer with Inline Result Popup Right Next to Button */}
        <div className="relative shrink-0 p-3.5 sm:px-5 bg-[#FFFDF2] border-t-[3px] border-[#1A1820] flex flex-col gap-2">
          {status && !status.ok && (
            <div
              key={`err-${status.seq}`}
              role="alert"
              data-testid="sub-error"
              className="animate-card-shake rounded-2xl border-[2.5px] border-[#B71C1C] bg-[#FFEBEE] px-3 py-2.5 text-xs font-black text-[#B71C1C] shadow-[0_3px_0_#1A1820] flex items-start justify-between gap-2"
            >
              <div className="flex flex-col gap-1 min-w-0">
                <span>{status.messageFa}</span>
                {status.errorCode && (
                  <span
                    dir="ltr"
                    className="inline-block w-fit rounded-md border border-[#B71C1C]/40 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#7F1D1D]"
                  >
                    code: {status.errorCode}
                  </span>
                )}
              </div>
              <button
                type="button"
                aria-label="بستن پیام"
                onClick={() => setStatus(null)}
                className="shrink-0 w-5 h-5 rounded-md bg-white/80 text-[#B71C1C] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {status?.ok && (
            <div
              key={`ok-${status.seq}`}
              role="status"
              data-testid="sub-success"
              className="rounded-2xl border-[2.5px] border-[#1E8449] bg-[#E8F5E9] p-2.5 shadow-[0_3px_0_#1A1820] animate-redeem-pop flex items-center justify-between gap-2 text-xs sm:text-sm font-black text-[#1E8449]"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-[#2ED573] shrink-0" />
                <span>{status.messageFa}</span>
              </div>
              <button
                type="button"
                aria-label="بستن پیام"
                onClick={() => setStatus(null)}
                className="shrink-0 w-5 h-5 rounded-md bg-white/80 text-[#1E8449] flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={!canBuy || submitting || isSubscribed}
            data-testid="btn-purchase-sub"
            onClick={() => void handlePurchase()}
            className={`comic-btn w-full py-3.5 px-4 rounded-2xl disabled:cursor-not-allowed text-white text-sm sm:text-base font-black comic-outline-sm flex items-center justify-center gap-2 ${
              isSubscribed
                ? 'bg-[#1E8449] opacity-95'
                : 'bg-[#FF4757] hover:bg-[#FF6B6B] disabled:opacity-55 cursor-pointer'
            }`}
          >
            {submitting && <Loader2 className="w-5 h-5 animate-spin shrink-0" />}
            <span>
              {submitting
                ? 'در حال پردازش...'
                : isSubscribed
                ? `فعال، ${toFaDigits(daysLeft)} روز مانده`
                : 'خرید اشتراک آتشی ویژه (۳۵۰,۰۰۰ پوکه)'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
