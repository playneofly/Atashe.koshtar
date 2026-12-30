import React, { useEffect, useState } from 'react';
import { X, Shield, Mail, Phone, CheckCircle2, Loader2, LogOut } from 'lucide-react';
import {
  AppAuthUser,
  mapFirebaseAuthErrorFa,
  normalizeDigitsToAscii,
  normalizePhoneNumberE164,
} from '../game/authHelpers';
import {
  User,
  clearPhoneRecaptcha,
  linkGoogleAccount,
  linkPhoneAccount,
  unlinkAccount,
  logoutUser,
  type ConfirmationResult,
} from '../game/firebase';
import { toFaDigits } from '../game/rules';
import {
  consumeSmsQuotaDetailed,
  refundSmsQuota,
  SMS_DAILY_LIMIT,
  subscribeRemainingSmsQuota,
} from '../game/smsQuotaService';

const PHONE_LINK_ENABLED = false;
const PHONE_QUOTA_EXHAUSTED_MSG = 'ورود با شماره موبایل برای امروز تمام شده است.';

function normalizeIranLocalDigits(raw: string): string {
  let digits = normalizeDigitsToAscii(raw).replace(/\D/g, '');
  if (digits.startsWith('0098')) {
    digits = digits.slice(4);
  } else if (digits.startsWith('98') && digits.length > 10) {
    digits = digits.slice(2);
  }
  digits = digits.replace(/^0+/, '');
  return digits.slice(0, 10);
}

interface AccountSecurityModalProps {
  user: User | null;
  authUser: AppAuthUser;
  isVerified?: boolean;
  onLogout?: () => void;
  onClose: () => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function AccountSecurityModal({
  user,
  authUser,
  isVerified,
  onLogout,
  onClose,
  onNotice,
  onError,
}: AccountSecurityModalProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [showPhoneInput, setShowPhoneInput] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [remainingSms, setRemainingSms] = useState<number>(SMS_DAILY_LIMIT);
  const [quotaLoaded, setQuotaLoaded] = useState(false);

  const phoneQuotaExhausted = quotaLoaded && remainingSms <= 0;

  useEffect(() => {
    if (!PHONE_LINK_ENABLED) {
      return () => {
        clearPhoneRecaptcha();
      };
    }
    let active = true;
    const unsubscribe = subscribeRemainingSmsQuota((remaining) => {
      if (!active) return;
      setRemainingSms(Math.max(0, remaining));
      setQuotaLoaded(true);
    });
    return () => {
      active = false;
      unsubscribe();
      clearPhoneRecaptcha();
    };
  }, []);

  const isCfAccount = !user && authUser.uid.startsWith('u_');
  const providerIds = user
    ? (user.providerData?.map((p) => p.providerId) ?? [])
    : authUser.provider === 'google'
      ? ['google.com']
      : authUser.provider === 'email'
        ? ['password']
        : [];
  const hasGoogle = providerIds.includes('google.com');
  const hasPassword = providerIds.includes('password');
  const hasPhone = providerIds.includes('phone');
  const displayEmail = user?.email || authUser.email;
  const displayUid = user?.uid || authUser.uid;

  const handleLinkGoogle = async () => {
    if (!user) {
      onError('اتصال حساب گوگل به حساب فعلی روی این سرور فعال نیست.');
      return;
    }
    setBusy('google');
    try {
      await linkGoogleAccount();
      onNotice('حساب Google با موفقیت به حساب شما متصل شد.');
    } catch (err: unknown) {
      onError(mapFirebaseAuthErrorFa(err, { mode: 'google' }));
    } finally {
      setBusy(null);
    }
  };

  const handleStartPhoneLink = async () => {
    if (!PHONE_LINK_ENABLED) return;
    if (phoneQuotaExhausted) {
      onError(PHONE_QUOTA_EXHAUSTED_MSG);
      return;
    }
    const localDigits = normalizeIranLocalDigits(phoneInput);
    const cleanPhone = localDigits.length === 10 && localDigits.startsWith('9')
      ? normalizePhoneNumberE164(`+98${localDigits}`)
      : null;
    if (!cleanPhone) {
      onError('لطفاً شماره موبایل ۱۰ رقمی خود را بدون صفر اول وارد کنید (مثال: 9123456789).');
      return;
    }
    setBusy('phone_send');
    let quotaConsumed = false;
    try {
      const quotaRes = await consumeSmsQuotaDetailed();
      if (typeof quotaRes.remaining === 'number') {
        setRemainingSms(Math.max(0, quotaRes.remaining));
        setQuotaLoaded(true);
      }

      if (!quotaRes.allowed) {
        onError(
          quotaRes.error === 'quota_exhausted'
            ? PHONE_QUOTA_EXHAUSTED_MSG
            : quotaRes.messageFa || 'خطا در بررسی سهمیه پیامک روزانه.',
        );
        return;
      }
      quotaConsumed = true;

      const confirmation = await linkPhoneAccount(cleanPhone, 'recaptcha-container');
      setConfirmationResult(confirmation);
      onNotice('کد تأیید SMS ارسال شد.');
    } catch (err: unknown) {
      const code =
        err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
          ? (err as { code: string }).code
          : '';
      if (quotaConsumed && code !== 'auth/quota-exceeded') {
        await refundSmsQuota();
      }
      clearPhoneRecaptcha();
      onError(mapFirebaseAuthErrorFa(err, { mode: 'phone' }));
    } finally {
      setBusy(null);
    }
  };

  const handleVerifyPhoneCode = async () => {
    if (!confirmationResult) return;
    const cleanCode = normalizeDigitsToAscii(verificationCode).replace(/\D/g, '');
    if (cleanCode.length < 6) {
      onError('لطفاً کد تأیید ۶ رقمی ارسال‌شده را کامل وارد کنید.');
      return;
    }
    setBusy('phone_verify');
    try {
      await confirmationResult.confirm(cleanCode);
      clearPhoneRecaptcha();
      onNotice('شماره موبایل با موفقیت به حساب شما متصل شد.');
      setShowPhoneInput(false);
      setConfirmationResult(null);
      setVerificationCode('');
    } catch (err: unknown) {
      onError(mapFirebaseAuthErrorFa(err, { mode: 'phone' }));
    } finally {
      setBusy(null);
    }
  };

  const handleUnlink = async (providerId: string) => {
    if (providerIds.length <= 1) {
      onError('نمی‌توانید تنها روش ورود خود را جدا کنید.');
      return;
    }
    setBusy(providerId);
    try {
      await unlinkAccount(providerId);
      onNotice('روش ورود با موفقیت جدا شد.');
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'خطا در جداسازی روش ورود');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#070D19]/85 backdrop-blur-md p-4 select-text">
      <div className="comic-box-lg bg-[#0D1629] text-white rounded-3xl w-full max-w-md p-6 flex flex-col gap-5 border border-white/15 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#FF5722] to-[#FF4757] flex items-center justify-center text-white shadow-lg">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">Account & Security</h2>
              <p className="text-xs text-slate-400">مدیریت روش‌های ورود و امنیت حساب</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Methods List */}
        <div className="flex flex-col gap-3">
          {/* Google */}
          <div className="rounded-2xl bg-white/5 border border-white/10 p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-white text-slate-900 flex items-center justify-center font-bold shadow">
                G
              </div>
              <div>
                <div className="text-sm font-black text-white">Google</div>
                <div className="text-[11px] text-slate-400">
                  {hasGoogle ? 'متصل به حساب گوگل' : 'غیرمتصل'}
                </div>
              </div>
            </div>
            <div>
              {hasGoogle ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-emerald-400 flex items-center gap-1 bg-emerald-500/10 px-2.5 py-1 rounded-xl border border-emerald-500/20">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Connected
                  </span>
                  {providerIds.length > 1 && user && (
                    <button
                      disabled={busy === 'google.com'}
                      onClick={() => handleUnlink('google.com')}
                      className="px-2.5 py-1 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-300 text-xs font-bold cursor-pointer transition-colors"
                    >
                      {busy === 'google.com' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'قطع'}
                    </button>
                  )}
                </div>
              ) : isCfAccount ? (
                <span className="text-xs font-bold text-slate-400">غیرفعال</span>
              ) : (
                <button
                  disabled={busy === 'google'}
                  onClick={handleLinkGoogle}
                  className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#FF5722] to-[#FF4757] hover:brightness-110 text-white text-xs font-black cursor-pointer shadow transition-all flex items-center gap-1.5"
                >
                  {busy === 'google' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Connect'}
                </button>
              )}
            </div>
          </div>

          {/* Email & Password */}
          <div className="rounded-2xl bg-white/5 border border-white/10 p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#70A1FF]/20 text-[#70A1FF] flex items-center justify-center font-bold shadow">
                <Mail className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-black text-white">Email & Password</div>
                <div className="text-[11px] text-slate-400">
                  {hasPassword ? displayEmail || 'متصل با ایمیل' : 'غیرمتصل'}
                </div>
              </div>
            </div>
            <div>
              {hasPassword ? (
                <span className="text-xs font-black text-emerald-400 flex items-center gap-1 bg-emerald-500/10 px-2.5 py-1 rounded-xl border border-emerald-500/20">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Connected
                </span>
              ) : (
                <span className="text-xs font-bold text-slate-400">غیرفعال</span>
              )}
            </div>
          </div>

          {/* Phone Number */}
          <div className="rounded-2xl bg-white/5 border border-white/10 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#2ED573]/20 text-[#2ED573] flex items-center justify-center font-bold shadow">
                  <Phone className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-black text-white">Phone Number</div>
                  <div className="text-[11px] text-slate-400">
                    {hasPhone ? user?.phoneNumber || 'متصل با موبایل' : 'غیرمتصل'}
                  </div>
                </div>
              </div>
              <div>
                {hasPhone ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-emerald-400 flex items-center gap-1 bg-emerald-500/10 px-2.5 py-1 rounded-xl border border-emerald-500/20">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Connected
                    </span>
                    {providerIds.length > 1 && user && (
                      <button
                        disabled={busy === 'phone'}
                        onClick={() => handleUnlink('phone')}
                        className="px-2.5 py-1 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-300 text-xs font-bold cursor-pointer transition-colors"
                      >
                        {busy === 'phone' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'قطع'}
                      </button>
                    )}
                  </div>
                ) : !PHONE_LINK_ENABLED ? (
                  <button
                    type="button"
                    disabled
                    className="px-3.5 py-1.5 rounded-xl bg-slate-600 text-slate-300 opacity-80 text-xs font-black cursor-not-allowed"
                  >
                    به‌زودی...
                  </button>
                ) : (
                  <button
                    disabled={phoneQuotaExhausted && !showPhoneInput}
                    onClick={() => {
                      if (phoneQuotaExhausted && !showPhoneInput) return;
                      if (showPhoneInput) {
                        clearPhoneRecaptcha();
                        setConfirmationResult(null);
                        setVerificationCode('');
                      }
                      setShowPhoneInput(!showPhoneInput);
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black shadow transition-all ${
                      phoneQuotaExhausted && !showPhoneInput
                        ? 'bg-slate-600 text-slate-300 opacity-70 cursor-not-allowed'
                        : 'bg-[#2ED573] hover:bg-[#26af5f] text-white cursor-pointer'
                    }`}
                  >
                    {showPhoneInput ? 'بستن' : 'Connect'}
                  </button>
                )}
              </div>
            </div>

            {!hasPhone && (
              !PHONE_LINK_ENABLED ? (
                <p className="text-[11px] font-bold text-slate-400 text-right">
                  اتصال شماره موبایل به‌زودی فعال می‌شود.
                </p>
              ) : (
                <p
                  className={`text-[11px] font-black text-right ${
                    phoneQuotaExhausted ? 'text-[#DC2626]' : 'text-slate-300'
                  }`}
                >
                  {phoneQuotaExhausted
                    ? PHONE_QUOTA_EXHAUSTED_MSG
                    : `${toFaDigits(remainingSms)} پیامک رایگان باقی مانده برای امروز`}
                </p>
              )
            )}

            {PHONE_LINK_ENABLED && showPhoneInput && !hasPhone && (
              <div className="flex flex-col gap-2.5 pt-2 border-t border-white/10">
                {!confirmationResult ? (
                  <>
                    <div className="text-[11px] text-slate-300">
                      شماره موبایل خود را بدون صفر اول وارد کنید (مثال: 9123456789):
                    </div>
                    <div className="flex gap-2">
                      <div className="flex-1 flex items-center bg-black/40 border border-white/15 rounded-xl overflow-hidden focus-within:border-emerald-400" dir="ltr">
                        <span className="px-2.5 py-2 text-xs font-black text-emerald-300 bg-white/5 border-r border-white/10 select-none shrink-0">
                          +98
                        </span>
                        <input
                          type="tel"
                          inputMode="numeric"
                          maxLength={14}
                          value={phoneInput}
                          disabled={busy === 'phone_send' || phoneQuotaExhausted}
                          onChange={(e) => setPhoneInput(normalizeIranLocalDigits(e.target.value))}
                          placeholder="9123456789"
                          className="flex-1 min-w-0 bg-transparent px-3 py-2 text-sm text-white disabled:opacity-50 focus:outline-none text-left"
                          dir="ltr"
                        />
                      </div>
                      <button
                        disabled={busy === 'phone_send' || phoneQuotaExhausted}
                        onClick={handleStartPhoneLink}
                        className="px-4 py-2 rounded-xl bg-[#2ED573] hover:bg-[#26af5f] disabled:bg-slate-600 disabled:text-slate-300 disabled:cursor-not-allowed text-white text-xs font-black cursor-pointer shrink-0"
                      >
                        {busy === 'phone_send' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'ارسال کد'}
                      </button>
                    </div>
                    <div id="recaptcha-container" />
                  </>
                ) : (
                  <>
                    <div className="text-[11px] text-slate-300">کد تأیید ارسال شده به شماره را وارد کنید:</div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={verificationCode}
                        onChange={(e) => setVerificationCode(e.target.value)}
                        placeholder="123456"
                        className="flex-1 bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-sm text-white tracking-widest text-center font-mono focus:outline-none focus:border-emerald-400"
                        dir="ltr"
                      />
                      <button
                        disabled={busy === 'phone_verify'}
                        onClick={handleVerifyPhoneCode}
                        className="px-4 py-2 rounded-xl bg-[#2ED573] hover:bg-[#26af5f] text-white text-xs font-black cursor-pointer shrink-0"
                      >
                        {busy === 'phone_verify' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'تأیید و اتصال'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between pt-2 border-t border-white/10">
          <div className="flex flex-col gap-0.5">
            <div className="text-[11px] text-slate-400 font-mono">UID: {displayUid.slice(0, 10)}...</div>
            {isVerified && (
              <div className="text-[10px] font-black text-sky-400">حساب تاییدشده</div>
            )}
          </div>
          <button
            onClick={() => {
              onClose();
              if (onLogout) {
                onLogout();
              } else {
                void logoutUser();
              }
            }}
            className="px-3 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" /> خروج از حساب
          </button>
        </div>
      </div>
    </div>
  );
}