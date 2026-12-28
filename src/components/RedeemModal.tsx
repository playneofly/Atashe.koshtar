import React, { useState } from 'react';
import { CheckCircle2, Gift, Loader2, LogIn, Sparkles, X } from 'lucide-react';
import { AppAuthUser } from '../game/authHelpers';
import { redeemPromoCodeOnline } from '../game/cloudSave';
import { CosmeticSaveState } from '../game/cosmetics';
import { formatCoinsFa, toFaDigits } from '../game/rules';
import { ProfileStats } from '../game/types';
import { PookehIcon } from './Icons';

interface RedeemModalProps {
  coins: number;
  authUser: AppAuthUser | null;
  profile: ProfileStats;
  cosmetics: CosmeticSaveState;
  favoriteLoadoutId: string;
  onRedeemSuccess: (reward: number, nextCoins: number, updatedAt: number) => void;
  onSuccessSound?: () => void;
  onClose: () => void;
}

export function RedeemModal({
  coins,
  authUser,
  profile,
  cosmetics,
  favoriteLoadoutId,
  onRedeemSuccess,
  onSuccessSound,
  onClose,
}: RedeemModalProps) {
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; messageFa: string; seq: number } | null>(null);
  const [burstCoins, setBurstCoins] = useState<number | null>(null);

  const canRedeemWithAccount = Boolean(authUser && authUser.provider !== 'guest');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!authUser || authUser.provider === 'guest') {
      const seq = (status?.seq ?? 0) + 1;
      setStatus({
        ok: false,
        messageFa: 'برای استفاده از کد هدیه باید با حساب گوگل یا ایمیل وارد شوید.',
        seq,
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await redeemPromoCodeOnline({
        user: authUser,
        rawCode: code,
        currentCoins: coins,
        fallbackProfile: profile,
        fallbackCosmetics: cosmetics,
        fallbackFavoriteLoadoutId: favoriteLoadoutId,
      });
      const seq = (status?.seq ?? 0) + 1;
      setStatus({ ok: res.ok, messageFa: res.messageFa, seq });

      if (res.ok) {
        onRedeemSuccess(res.reward, res.nextCoins, res.updatedAt);
        onSuccessSound?.();
        setBurstCoins(res.reward);
        setCode('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1820]/75 p-3">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="کد هدیه پوکه"
        className="comic-box-lg bg-[#FFFDF2] rounded-3xl w-full max-w-md overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#2D3436] text-[#FFFDF2] border-b-[3px] border-[#1A1820]">
          <div className="flex items-center gap-2">
            <Gift className="w-5 h-5 text-[#FFD54F]" />
            <h2 className="text-lg font-black text-[#FFD54F]">کد هدیه پوکه</h2>
          </div>
          <div className="flex items-center gap-2">
            <span
              data-testid="redeem-coins-balance"
              className="comic-box bg-[#FFD54F] text-[#1A1820] px-2.5 py-0.5 rounded-xl text-xs font-black inline-flex items-center gap-1 tabular-nums"
            >
              <PookehIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{formatCoinsFa(coins)}</span>
            </span>
            <button
              type="button"
              aria-label="بستن"
              onClick={onClose}
              className="comic-btn w-8 h-8 rounded-xl bg-[#FF5252] text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-4 flex flex-col gap-3">
          <p className="text-xs font-black text-[#2D3436]">
            کد هدیه خود را وارد کنید تا پوکه رایگان دریافت کنید:
          </p>

          {!canRedeemWithAccount && (
            <div className="rounded-xl border-2 border-[#F59E0B] bg-[#FFFBEB] px-3 py-2 text-xs font-black text-[#92400E] flex items-center gap-2">
              <LogIn className="w-4 h-4 shrink-0" />
              <span>استفاده از کد هدیه فقط با حساب کاربری (گوگل یا ایمیل) امکان‌پذیر است.</span>
            </div>
          )}

          <div className="relative">
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="کد هدیه..."
              data-testid="redeem-code-input"
              autoFocus
              disabled={!canRedeemWithAccount || submitting}
              dir="ltr"
              className="w-full rounded-2xl border-[2.5px] border-[#1A1820] bg-white px-4 py-2.5 text-center text-base font-black text-[#1A1820] placeholder:text-[#95A5A6] focus:outline-none focus:ring-2 focus:ring-[#FFD54F] disabled:opacity-60"
            />
          </div>

          {status && !status.ok && (
            <div
              key={`err-${status.seq}`}
              data-testid="redeem-error"
              className="animate-card-shake rounded-xl border-2 border-[#FF3838] bg-[#FFEBEE] px-3 py-2 text-xs font-black text-[#B71C1C] text-center"
            >
              {status.messageFa}
            </div>
          )}

          {status?.ok && burstCoins !== null && (
            <div
              key={`ok-${status.seq}`}
              data-testid="redeem-success"
              className="relative overflow-hidden rounded-2xl border-[2.5px] border-[#1E8449] bg-[#E8F5E9] px-3 py-2.5 text-center animate-redeem-pop"
            >
              <div className="flex items-center justify-center gap-1.5 text-sm font-black text-[#1E8449]">
                <CheckCircle2 className="w-5 h-5 text-[#2ED573]" />
                <span>+{toFaDigits(burstCoins.toLocaleString('en-US'))} پوکه اضافه شد!</span>
                <Sparkles className="w-4 h-4 text-[#F39C12] animate-spin" />
              </div>
              <div className="text-[11px] font-bold text-[#2D3436] mt-0.5">
                موجودی جدید: {formatCoinsFa(coins)}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={!canRedeemWithAccount || submitting}
              data-testid="redeem-submit-btn"
              className="comic-btn flex-1 py-2.5 rounded-2xl bg-[#2ED573] hover:bg-[#3BE682] disabled:opacity-55 disabled:cursor-not-allowed text-white text-sm font-black comic-outline-sm cursor-pointer flex items-center justify-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
              <span>{submitting ? 'در حال بررسی...' : 'تایید و دریافت پوکه'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
