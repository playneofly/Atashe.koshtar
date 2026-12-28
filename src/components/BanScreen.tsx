import React from 'react';
import { LogOut, ShieldAlert } from 'lucide-react';
import { AppAuthUser } from '../game/authHelpers';
import { BanStatusInfo } from '../game/cloudSave';

interface BanScreenProps {
  ban: BanStatusInfo;
  user: AppAuthUser | null;
  onLogout: () => void;
}

export function BanScreen({ ban, user, onLogout }: BanScreenProps) {
  const reasonText = ban.reason.trim() || 'نقض قوانین بازی و محدودیت توسط مدیریت';

  return (
    <div
      dir="rtl"
      role="alertdialog"
      aria-modal="true"
      aria-label="حساب مسدود شده است"
      data-testid="ban-screen"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#140A0E]/92 p-4 select-text"
    >
      <div className="comic-box-lg bg-[#FFFDF2] text-[#1A1820] rounded-3xl w-full max-w-md p-6 flex flex-col gap-4 text-center">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-[#FFEBEE] border-[3px] border-[#1A1820] flex items-center justify-center shadow-[3px_3px_0_#1A1820]">
          <ShieldAlert className="w-9 h-9 text-[#D63031]" />
        </div>

        <div className="flex flex-col gap-1">
          <h1 className="text-xl sm:text-2xl font-black text-[#D63031]">
            حساب شما مسدود شده است
          </h1>
          <p className="text-xs font-bold text-[#57606F]">
            امکان ورود به بازی و استفاده از امکانات با این حساب وجود ندارد.
          </p>
        </div>

        <div className="rounded-2xl border-[2.5px] border-[#1A1820] bg-[#FFF5F5] p-3.5 text-right flex flex-col gap-1">
          <span className="text-[11px] font-black text-[#B71C1C]">علت مسدودسازی:</span>
          <p className="text-xs sm:text-sm font-bold text-[#1A1820] leading-relaxed break-words">
            {reasonText}
          </p>
        </div>

        {user && (
          <div className="rounded-xl bg-[#F1F5F9] border border-[#CBD5E1] px-3 py-2 text-[11px] font-bold text-[#334155] flex flex-col gap-0.5 text-right">
            <span className="truncate">نام حساب: {user.displayName}</span>
            {user.email && (
              <span dir="ltr" className="truncate text-right opacity-85">
                {user.email}
              </span>
            )}
            <span dir="ltr" className="font-mono text-[10px] text-right opacity-75 break-all">
              UID: {user.uid}
            </span>
          </div>
        )}

        <button
          type="button"
          data-testid="btn-ban-logout"
          onClick={onLogout}
          style={{ touchAction: 'manipulation' }}
          className="comic-btn w-full py-3 px-4 rounded-2xl bg-[#FF5252] hover:bg-[#FF6B6B] text-white text-sm font-black comic-outline-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>خروج از حساب</span>
        </button>
      </div>
    </div>
  );
}
