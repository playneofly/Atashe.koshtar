import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, ExternalLink, Loader2 } from 'lucide-react';
import { detectInAppBrowser } from '../game/firebase';

interface LoginScreenProps {
  mode: 'checking' | 'login';
  signingIn: boolean;
  errorFa: string | null;
  onGoogleSignIn: () => void;
}

function OfficialGoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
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
    <div className="relative flex flex-col items-center select-none">
      <svg
        viewBox="0 0 460 156"
        className="w-[270px] sm:w-[370px] md:w-[410px] max-w-[84vw] h-auto drop-shadow-[0_10px_22px_rgba(0,0,0,0.48)]"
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

export function LoginScreen({ mode, signingIn, errorFa, onGoogleSignIn }: LoginScreenProps) {
  const [copied, setCopied] = useState(false);

  const inAppInfo = useMemo(() => {
    if (typeof navigator === 'undefined') return { isInApp: false, appNameFa: null };
    return detectInAppBrowser(navigator.userAgent);
  }, []);

  const handleCopyUrl = () => {
    const url = window.location.href;
    navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }).catch(() => {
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

  return (
    <div
      dir="rtl"
      data-testid={mode === 'checking' ? 'auth-loading-screen' : 'login-screen'}
      className="fixed inset-0 z-40 w-full h-[100dvh] flex flex-col items-center justify-center overflow-y-auto px-4 py-5"
      style={{
        background:
          'radial-gradient(circle at 50% 40%, rgba(16, 20, 38, 0.22) 0%, rgba(10, 14, 28, 0.68) 100%)',
        paddingTop: 'max(16px, env(safe-area-inset-top))',
        paddingBottom: 'max(16px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(16px, env(safe-area-inset-left))',
        paddingRight: 'max(16px, env(safe-area-inset-right))',
      }}
    >
      {/* Subtle floating CSS ambient embers complementing the live 3D particles */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute top-[16%] left-[12%] w-2 h-2 rounded-full bg-[#FFD54F]/80 animate-pulse" />
        <div className="absolute top-[28%] right-[16%] w-1.5 h-1.5 rounded-full bg-[#FF6B35]/80 animate-ping" />
        <div className="absolute bottom-[22%] left-[22%] w-2 h-2 rounded-full bg-[#4FC3F7]/75 animate-pulse" />
        <div className="absolute bottom-[30%] right-[12%] w-2.5 h-2.5 rounded-full bg-[#FFD54F]/70 animate-pulse" />
      </div>

      <div className="relative z-10 w-full max-w-md flex flex-col items-center gap-4 sm:gap-5">
        <AtashKoshtarLogo />

        {mode === 'checking' ? (
          <div className="comic-box bg-[#FFFDF2]/95 text-[#1A1820] rounded-3xl px-7 py-5 flex flex-col items-center gap-3 shadow-2xl">
            <Loader2 className="w-8 h-8 text-[#FF5252] animate-spin" />
            <span className="text-sm sm:text-base font-black">در حال بررسی حساب کاربری...</span>
          </div>
        ) : (
          <div className="w-full flex flex-col items-center gap-3">
            {inAppInfo.isInApp && (
              <div
                data-testid="inapp-browser-warning"
                className="w-full comic-box bg-[#FFF3CD] text-[#1A1820] rounded-2xl p-3.5 text-center flex flex-col items-center gap-2 shadow-xl"
              >
                <div className="flex items-center gap-1.5 text-[#D63031] font-black text-xs sm:text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>شما در مرورگر داخلی {inAppInfo.appNameFa ?? 'برنامه'} هستید!</span>
                </div>
                <p className="text-[11px] sm:text-xs font-bold text-[#2D3436] leading-relaxed">
                  ورود با گوگل در مرورگر داخلی {inAppInfo.appNameFa ?? 'پیام‌رسان'} پشتیبانی نمی‌شود. لطفاً این صفحه را در مرورگر کروم (Chrome) باز کنید.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 w-full mt-0.5">
                  <a
                    href={openInChromeHref}
                    className="comic-btn px-3.5 py-1.5 rounded-xl bg-[#2ED573] text-white text-xs font-black comic-outline-sm inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>باز کردن در Chrome</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="comic-btn px-3.5 py-1.5 rounded-xl bg-[#FFFDF2] text-[#1A1820] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-[#1E8449]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'لینک کپی شد!' : 'کپی لینک'}</span>
                  </button>
                </div>
              </div>
            )}

            {errorFa && (
              <div
                data-testid="auth-error-box"
                role="alert"
                className="w-full comic-box bg-[#FFEBEE] text-[#B71C1C] rounded-2xl px-4 py-2.5 text-center text-xs sm:text-sm font-black leading-relaxed shadow-xl"
              >
                {errorFa}
              </div>
            )}

            <button
              type="button"
              data-testid="btn-google-signin"
              disabled={signingIn}
              onClick={onGoogleSignIn}
              className="comic-btn w-full max-w-[330px] py-3.5 sm:py-4 px-6 rounded-2xl bg-[#FFFDF2] hover:bg-white disabled:opacity-75 disabled:cursor-not-allowed text-[#1A1820] text-base sm:text-lg font-black flex items-center justify-center gap-3 shadow-[0_8px_0_#1A1820,0_16px_32px_rgba(0,0,0,0.45)] cursor-pointer transition-transform active:translate-y-1"
            >
              {signingIn ? (
                <>
                  <Loader2 className="w-6 h-6 text-[#4285F4] animate-spin shrink-0" />
                  <span>در حال ورود...</span>
                </>
              ) : (
                <>
                  <OfficialGoogleLogo />
                  <span>ورود با گوگل</span>
                </>
              )}
            </button>

            <p className="max-w-[330px] text-[11px] sm:text-xs font-bold text-[#FFFDF2]/95 bg-[#1A1820]/65 px-3.5 py-1.5 rounded-xl text-center leading-relaxed">
              ذخیره خودکار سکه‌ها، اسکین‌ها و آمار روی حساب گوگل
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
