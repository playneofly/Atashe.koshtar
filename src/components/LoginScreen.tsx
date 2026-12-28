import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User as UserIcon,
  UserX,
} from 'lucide-react';
import {
  detectInAppBrowser,
  isValidEmail,
  validateDisplayName,
  validatePassword,
} from '../game/authHelpers';

type FormTab = 'signin' | 'signup' | 'reset';

interface LoginScreenProps {
  mode: 'checking' | 'login';
  busyAction: 'google' | 'email' | 'reset' | null;
  errorFa: string | null;
  noticeFa?: string | null;
  onClearError?: () => void;
  onGoogleSignIn: () => Promise<void> | void;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (name: string, email: string, password: string) => Promise<void>;
  onForgotPassword: (email: string) => Promise<boolean>;
  onGuestSignIn: () => void;
}

function OfficialGoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.81-.07-1.6-.21-2.36H12v4.47h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.73z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.11A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.37-2.29V6.6H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.4l4-3.11z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.94 1.19 15.23 0 12 0A12 12 0 0 0 1.27 6.6l4 3.11c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function AtashKoshtarLogo() {
  return (
    <div className="relative flex flex-col items-center select-none shrink-0">
      <svg
        viewBox="0 0 460 156"
        className="w-[210px] sm:w-[290px] max-w-[74vw] h-auto drop-shadow-[0_8px_18px_rgba(0,0,0,0.48)]"
        role="img"
        aria-label="آتش کشتار"
      >
        <defs>
          <linearGradient id="akBurstGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFE066" />
            <stop offset="100%" stopColor="#FF9F1C" />
          </linearGradient>
          <linearGradient id="akBannerGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FF3838" />
            <stop offset="50%" stopColor="#FF5252" />
            <stop offset="100%" stopColor="#D63031" />
          </linearGradient>
        </defs>
        <polygon
          points="230,4 256,30 298,10 308,42 356,30 348,64 398,74 364,102 384,136 334,130 318,150 278,132 230,152 182,132 142,150 126,130 76,136 96,102 62,74 112,64 104,30 152,42 162,10 204,30"
          fill="url(#akBurstGrad)"
          stroke="#1A1820"
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <path
          d="M32 46 L428 28 L412 118 L48 130 Z"
          fill="url(#akBannerGrad)"
          stroke="#1A1820"
          strokeWidth="7"
          strokeLinejoin="round"
        />
        <path d="M48 54 L412 38 L409 53 L45 69 Z" fill="#FFB8B8" opacity="0.55" />
        <g transform="translate(52,82)" opacity="0.95">
          <circle cx="0" cy="0" r="14" fill="#FFFDF2" stroke="#1A1820" strokeWidth="4" />
          <circle cx="0" cy="0" r="4" fill="#FF3838" />
        </g>
        <g transform="translate(404,76)" opacity="0.95">
          <circle cx="0" cy="0" r="14" fill="#FFFDF2" stroke="#1A1820" strokeWidth="4" />
          <circle cx="0" cy="0" r="4" fill="#FF3838" />
        </g>
        <text
          x="230"
          y="99"
          textAnchor="middle"
          fill="#FFFDF2"
          stroke="#1A1820"
          strokeWidth="12"
          paintOrder="stroke fill"
          fontSize="60"
          fontWeight="900"
          style={{ fontFamily: 'Vazirmatn, Noto Sans Arabic, Tahoma, sans-serif' }}
        >
          آتش کشتار
        </text>
      </svg>
    </div>
  );
}

export function LoginScreen({
  mode,
  busyAction,
  errorFa,
  noticeFa,
  onClearError,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onForgotPassword,
  onGuestSignIn,
}: LoginScreenProps) {
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<FormTab>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localErrorFa, setLocalErrorFa] = useState<string | null>(null);
  const [resetSentFa, setResetSentFa] = useState<string | null>(null);
  const submittingRef = useRef(false);

  const isBusy = busyAction !== null;
  const activeError = localErrorFa || errorFa;

  const inAppInfo = useMemo(() => {
    if (typeof navigator === 'undefined') return { isInApp: false, appNameFa: null };
    return detectInAppBrowser(navigator.userAgent);
  }, []);

  const switchTab = (next: FormTab) => {
    setTab(next);
    setLocalErrorFa(null);
    setResetSentFa(null);
    onClearError?.();
  };

  const handleCopyUrl = () => {
    const url = window.location.href;
    navigator.clipboard
      ?.writeText(url)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      })
      .catch(() => {
        setCopied(false);
      });
  };

  const openInChromeHref = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const raw = window.location.href;
    if (/^https?:\/\//i.test(raw)) {
      const stripped = raw.replace(/^https?:\/\//i, '');
      return `intent://${stripped}#Intent;scheme=https;package=com.android.chrome;end`;
    }
    return raw;
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy || submittingRef.current) return;

    setLocalErrorFa(null);
    setResetSentFa(null);
    onClearError?.();

    const cleanEmail = email.trim();

    if (tab === 'reset') {
      if (!isValidEmail(cleanEmail)) {
        setLocalErrorFa('لطفاً یک ایمیل معتبر وارد کنید.');
        return;
      }
      submittingRef.current = true;
      try {
        const ok = await onForgotPassword(cleanEmail);
        if (ok) {
          setResetSentFa('لینک بازیابی رمز عبور به ایمیل شما ارسال شد. پوشه Spam را هم بررسی کنید.');
        }
      } finally {
        submittingRef.current = false;
      }
      return;
    }

    if (tab === 'signup') {
      const nameErr = validateDisplayName(name);
      if (nameErr) {
        setLocalErrorFa(nameErr);
        return;
      }
    }

    if (!isValidEmail(cleanEmail)) {
      setLocalErrorFa('لطفاً یک ایمیل معتبر وارد کنید.');
      return;
    }

    const passErr = validatePassword(password, tab === 'signup');
    if (passErr) {
      setLocalErrorFa(passErr);
      return;
    }

    submittingRef.current = true;
    try {
      if (tab === 'signup') {
        await onEmailSignUp(name.trim(), cleanEmail, password);
      } else {
        await onEmailSignIn(cleanEmail, password);
      }
    } finally {
      submittingRef.current = false;
    }
  };

  const handleGoogleClick = () => {
    if (isBusy || submittingRef.current) return;
    setLocalErrorFa(null);
    setResetSentFa(null);
    onClearError?.();
    void onGoogleSignIn();
  };

  return (
    <div
      dir="rtl"
      data-testid={mode === 'checking' ? 'auth-loading-screen' : 'login-screen'}
      className="fixed inset-0 z-40 w-full h-[100dvh] flex items-start sm:items-center justify-center overflow-y-auto overscroll-contain px-3 sm:px-4"
      style={{
        touchAction: 'pan-y',
        userSelect: 'text',
        WebkitOverflowScrolling: 'touch',
        background:
          'radial-gradient(circle at 50% 38%, rgba(16, 20, 38, 0.28) 0%, rgba(10, 14, 28, 0.78) 100%)',
        paddingTop: 'max(14px, env(safe-area-inset-top))',
        paddingBottom: 'max(20px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(12px, env(safe-area-inset-left))',
        paddingRight: 'max(12px, env(safe-area-inset-right))',
      }}
    >
      {/* Subtle ambient embers */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute top-[16%] left-[12%] w-2 h-2 rounded-full bg-[#FFD54F]/80 animate-pulse" />
        <div className="absolute top-[28%] right-[16%] w-1.5 h-1.5 rounded-full bg-[#FF6B35]/80 animate-ping" />
        <div className="absolute bottom-[22%] left-[22%] w-2 h-2 rounded-full bg-[#4FC3F7]/75 animate-pulse" />
        <div className="absolute bottom-[30%] right-[12%] w-2.5 h-2.5 rounded-full bg-[#FFD54F]/70 animate-pulse" />
      </div>

      <div className="relative z-10 w-full max-w-[390px] my-auto py-2 flex flex-col items-center gap-3">
        <AtashKoshtarLogo />

        {mode === 'checking' ? (
          <div className="comic-box bg-[#FFFDF2]/95 text-[#1A1820] rounded-3xl px-7 py-5 flex flex-col items-center gap-3 shadow-2xl">
            <Loader2 className="w-8 h-8 text-[#FF5252] animate-spin" />
            <span className="text-sm font-black">در حال بررسی حساب کاربری...</span>
          </div>
        ) : (
          <div className="w-full flex flex-col items-center gap-2.5">
            {inAppInfo.isInApp && (
              <div
                data-testid="inapp-browser-warning"
                className="w-full comic-box bg-[#FFF3CD] text-[#1A1820] rounded-2xl p-3 text-center flex flex-col items-center gap-1.5 shadow-xl"
              >
                <div className="flex items-center gap-1.5 text-[#D63031] font-black text-xs">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>مرورگر داخلی {inAppInfo.appNameFa ?? 'برنامه'}</span>
                </div>
                <p className="text-[11px] font-bold text-[#2D3436] leading-relaxed">
                  ورود با گوگل در مرورگر داخلی پشتیبانی نمی‌شود. می‌توانید با ایمیل یا حالت مهمان وارد شوید یا لینک را در Chrome باز کنید.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-1.5 mt-0.5">
                  <a
                    href={openInChromeHref}
                    className="comic-btn px-3 py-1 rounded-xl bg-[#2ED573] text-white text-[11px] font-black comic-outline-sm inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Chrome</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="comic-btn px-3 py-1 rounded-xl bg-[#FFFDF2] text-[#1A1820] text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copied ? <Check className="w-3 h-3 text-[#1E8449]" /> : <Copy className="w-3 h-3" />}
                    <span>{copied ? 'کپی شد' : 'کپی لینک'}</span>
                  </button>
                </div>
              </div>
            )}

            {noticeFa && !activeError && (
              <div
                data-testid="auth-notice-box"
                className="w-full comic-box bg-[#FFF8E1] text-[#6D4C00] rounded-2xl px-3.5 py-2 text-center text-[11px] sm:text-xs font-black leading-relaxed shadow-lg"
              >
                {noticeFa}
              </div>
            )}

            <div className="w-full comic-box-lg bg-[#FFFDF2]/95 text-[#1A1820] rounded-3xl p-3.5 sm:p-4 shadow-2xl flex flex-col gap-2.5">
              {/* Mode Tabs */}
              {tab !== 'reset' ? (
                <div className="grid grid-cols-2 gap-1.5 bg-[#ECEFF4] p-1 rounded-2xl border-2 border-[#1A1820]">
                  <button
                    type="button"
                    data-testid="tab-email-signin"
                    disabled={isBusy}
                    onClick={() => switchTab('signin')}
                    className={`py-1.5 rounded-xl text-xs sm:text-sm font-black transition cursor-pointer ${
                      tab === 'signin'
                        ? 'bg-[#FFD54F] text-[#1A1820] border-2 border-[#1A1820] shadow-sm'
                        : 'text-[#4A5568] hover:text-[#1A1820]'
                    }`}
                  >
                    ورود
                  </button>
                  <button
                    type="button"
                    data-testid="tab-email-signup"
                    disabled={isBusy}
                    onClick={() => switchTab('signup')}
                    className={`py-1.5 rounded-xl text-xs sm:text-sm font-black transition cursor-pointer ${
                      tab === 'signup'
                        ? 'bg-[#FFD54F] text-[#1A1820] border-2 border-[#1A1820] shadow-sm'
                        : 'text-[#4A5568] hover:text-[#1A1820]'
                    }`}
                  >
                    ساخت حساب
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="text-sm font-black text-[#1A1820]">بازیابی رمز عبور</span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => switchTab('signin')}
                    className="inline-flex items-center gap-1 text-xs font-black text-[#1E8449] hover:underline cursor-pointer"
                  >
                    <span>بازگشت</span>
                    <ArrowRight className="w-3.5 h-3.5 rotate-180" />
                  </button>
                </div>
              )}

              {activeError && (
                <div
                  data-testid="auth-error-box"
                  role="alert"
                  className="w-full rounded-xl border-2 border-[#B71C1C] bg-[#FFEBEE] text-[#B71C1C] px-3 py-2 text-[11px] sm:text-xs font-black leading-relaxed text-center"
                >
                  {activeError}
                </div>
              )}

              {resetSentFa && (
                <div
                  data-testid="auth-reset-success"
                  className="w-full rounded-xl border-2 border-[#1E8449] bg-[#E8F8F0] text-[#1E8449] px-3 py-2 text-[11px] sm:text-xs font-black leading-relaxed flex items-center justify-center gap-1.5 text-center"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{resetSentFa}</span>
                </div>
              )}

              {/* Email / Password Form */}
              <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-2" noValidate>
                {tab === 'signup' && (
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-black text-[#2D3436] pr-1">نام بازیکن</span>
                    <div className="relative flex items-center">
                      <UserIcon className="w-4 h-4 text-[#636E72] absolute right-3 pointer-events-none" />
                      <input
                        type="text"
                        data-testid="input-auth-name"
                        name="name"
                        autoComplete="name"
                        maxLength={32}
                        value={name}
                        disabled={isBusy}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="مثلاً علیرضا"
                        style={{ touchAction: 'manipulation', userSelect: 'text' }}
                        className="w-full pr-9 pl-3 py-2 rounded-xl border-2 border-[#1A1820] bg-white text-sm font-bold text-[#1A1820] placeholder:text-[#95A5A6] focus:outline-none focus:ring-2 focus:ring-[#4FC3F7]"
                      />
                    </div>
                  </label>
                )}

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-black text-[#2D3436] pr-1">ایمیل</span>
                  <div className="relative flex items-center">
                    <Mail className="w-4 h-4 text-[#636E72] absolute right-3 pointer-events-none" />
                    <input
                      type="email"
                      inputMode="email"
                      dir="ltr"
                      data-testid="input-auth-email"
                      name="email"
                      autoComplete="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={email}
                      disabled={isBusy}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      style={{ touchAction: 'manipulation', userSelect: 'text' }}
                      className="w-full pr-9 pl-3 py-2 rounded-xl border-2 border-[#1A1820] bg-white text-sm font-bold text-[#1A1820] placeholder:text-[#95A5A6] focus:outline-none focus:ring-2 focus:ring-[#4FC3F7] text-left"
                    />
                  </div>
                </label>

                {tab !== 'reset' && (
                  <label className="flex flex-col gap-1">
                    <div className="flex items-center justify-between pr-1 pl-1">
                      <span className="text-[11px] font-black text-[#2D3436]">
                        رمز عبور {tab === 'signup' ? '(حداقل ۶ کاراکتر)' : ''}
                      </span>
                      {tab === 'signin' && (
                        <button
                          type="button"
                          data-testid="btn-forgot-password"
                          disabled={isBusy}
                          onClick={() => switchTab('reset')}
                          className="text-[11px] font-black text-[#1D4ED8] hover:underline cursor-pointer"
                        >
                          فراموشی رمز عبور؟
                        </button>
                      )}
                    </div>
                    <div className="relative flex items-center">
                      <Lock className="w-4 h-4 text-[#636E72] absolute right-3 pointer-events-none" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        dir="ltr"
                        data-testid="input-auth-password"
                        name="password"
                        autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                        value={password}
                        disabled={isBusy}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••"
                        style={{ touchAction: 'manipulation', userSelect: 'text' }}
                        className="w-full pr-9 pl-10 py-2 rounded-xl border-2 border-[#1A1820] bg-white text-sm font-bold text-[#1A1820] placeholder:text-[#95A5A6] focus:outline-none focus:ring-2 focus:ring-[#4FC3F7] text-left"
                      />
                      <button
                        type="button"
                        data-testid="btn-toggle-password"
                        aria-label={showPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                        onClick={() => setShowPassword((v) => !v)}
                        style={{ touchAction: 'manipulation' }}
                        className="absolute left-2 w-7 h-7 flex items-center justify-center text-[#4A5568] hover:text-[#1A1820] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </label>
                )}

                <button
                  type="submit"
                  data-testid={
                    tab === 'signup'
                      ? 'btn-email-signup'
                      : tab === 'reset'
                        ? 'btn-send-reset'
                        : 'btn-email-signin'
                  }
                  disabled={isBusy}
                  style={{ touchAction: 'manipulation' }}
                  className="comic-btn mt-1 w-full py-2.5 px-4 rounded-2xl bg-[#2ED573] hover:bg-[#3BE682] disabled:opacity-65 disabled:cursor-not-allowed text-white text-sm sm:text-base font-black comic-outline-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  {busyAction === 'email' || busyAction === 'reset' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span>در حال ارسال...</span>
                    </>
                  ) : tab === 'signup' ? (
                    <span>ساخت حساب کاربری</span>
                  ) : tab === 'reset' ? (
                    <span>ارسال لینک بازیابی</span>
                  ) : (
                    <span>ورود</span>
                  )}
                </button>
              </form>

              {tab !== 'reset' && (
                <>
                  <div className="flex items-center gap-2 my-0.5">
                    <div className="flex-1 h-[2px] bg-[#1A1820]/15 rounded" />
                    <span className="text-[10px] font-black text-[#636E72]">یا</span>
                    <div className="flex-1 h-[2px] bg-[#1A1820]/15 rounded" />
                  </div>

                  <button
                    type="button"
                    data-testid="btn-google-signin"
                    disabled={isBusy}
                    onClick={handleGoogleClick}
                    style={{ touchAction: 'manipulation' }}
                    className="comic-btn w-full py-2.5 px-4 rounded-2xl bg-white hover:bg-[#F8F9FA] disabled:opacity-65 disabled:cursor-not-allowed text-[#1A1820] text-sm font-black flex items-center justify-center gap-2.5 cursor-pointer"
                  >
                    {busyAction === 'google' ? (
                      <>
                        <Loader2 className="w-5 h-5 text-[#4285F4] animate-spin shrink-0" />
                        <span>در حال ورود با گوگل...</span>
                      </>
                    ) : (
                      <>
                        <OfficialGoogleLogo />
                        <span>ورود با گوگل</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    data-testid="btn-guest-signin"
                    disabled={isBusy}
                    onClick={onGuestSignIn}
                    style={{ touchAction: 'manipulation' }}
                    className="comic-btn w-full py-2 px-4 rounded-2xl bg-[#ECEFF4] hover:bg-[#E2E8F0] disabled:opacity-65 text-[#2D3436] text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <UserX className="w-4 h-4 shrink-0" />
                    <span>بازی به صورت مهمان (آفلاین)</span>
                  </button>
                </>
              )}
            </div>

            <p className="text-[10px] sm:text-[11px] font-bold text-[#FFFDF2]/90 bg-[#1A1820]/65 px-3 py-1 rounded-xl text-center">
              ذخیره محلی و همگام‌سازی خودکار سکه‌ها، اسکین‌ها و آمار
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
