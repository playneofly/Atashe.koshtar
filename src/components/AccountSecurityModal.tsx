import React, { useState } from 'react';
import { X, Shield, Mail, Phone, CheckCircle2, AlertCircle, Loader2, LogOut } from 'lucide-react';
import { User, linkGoogleAccount, linkPhoneAccount, unlinkAccount, logoutUser } from '../game/firebase';

interface AccountSecurityModalProps {
  user: User;
  onClose: () => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function AccountSecurityModal({ user, onClose, onNotice, onError }: AccountSecurityModalProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [showPhoneInput, setShowPhoneInput] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<any>(null);

  const providerIds = user.providerData?.map((p) => p.providerId) ?? [];
  const hasGoogle = providerIds.includes('google.com');
  const hasPassword = providerIds.includes('password');
  const hasPhone = providerIds.includes('phone');

  const handleLinkGoogle = async () => {
    setBusy('google');
    try {
      await linkGoogleAccount();
      onNotice('حساب Google با موفقیت به حساب شما متصل شد.');
    } catch (err: any) {
      onError(err?.message || 'خطا در اتصال حساب Google');
    } finally {
      setBusy(null);
    }
  };

  const handleStartPhoneLink = async () => {
    const cleanPhone = phoneInput.trim();
    if (!cleanPhone.startsWith('+')) {
      onError('لطفاً شماره را با فرمت بین‌المللی (مثلاً +989123456789) وارد کنید.');
      return;
    }
    setBusy('phone_send');
    try {
      const confirmation = await linkPhoneAccount(cleanPhone, 'recaptcha-container');
      setConfirmationResult(confirmation);
      onNotice('کد تأیید SMS ارسال شد.');
    } catch (err: any) {
      onError(err?.message || 'خطا در ارسال کد تأیید');
    } finally {
      setBusy(null);
    }
  };

  const handleVerifyPhoneCode = async () => {
    if (!confirmationResult || !verificationCode.trim()) return;
    setBusy('phone_verify');
    try {
      await confirmationResult.confirm(verificationCode.trim());
      onNotice('شماره موبایل با موفقیت به حساب شما متصل شد.');
      setShowPhoneInput(false);
      setConfirmationResult(null);
    } catch (err: any) {
      onError(err?.message || 'کد تأیید نامعتبر است');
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
    } catch (err: any) {
      onError(err?.message || 'خطا در جداسازی روش ورود');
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
                  {providerIds.length > 1 && (
                    <button
                      disabled={busy === 'google.com'}
                      onClick={() => handleUnlink('google.com')}
                      className="px-2.5 py-1 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-300 text-xs font-bold cursor-pointer transition-colors"
                    >
                      {busy === 'google.com' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'قطع'}
                    </button>
                  )}
                </div>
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
                  {hasPassword ? user.email || 'متصل با ایمیل' : 'غیرمتصل'}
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
                    {hasPhone ? user.phoneNumber || 'متصل با موبایل' : 'غیرمتصل'}
                  </div>
                </div>
              </div>
              <div>
                {hasPhone ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-emerald-400 flex items-center gap-1 bg-emerald-500/10 px-2.5 py-1 rounded-xl border border-emerald-500/20">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Connected
                    </span>
                    {providerIds.length > 1 && (
                      <button
                        disabled={busy === 'phone'}
                        onClick={() => handleUnlink('phone')}
                        className="px-2.5 py-1 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-300 text-xs font-bold cursor-pointer transition-colors"
                      >
                        {busy === 'phone' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'قطع'}
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    onClick={() => setShowPhoneInput(!showPhoneInput)}
                    className="px-3.5 py-1.5 rounded-xl bg-[#2ED573] hover:bg-[#26af5f] text-white text-xs font-black cursor-pointer shadow transition-all"
                  >
                    {showPhoneInput ? 'بستن' : 'Connect'}
                  </button>
                )}
              </div>
            </div>

            {showPhoneInput && !hasPhone && (
              <div className="flex flex-col gap-2.5 pt-2 border-t border-white/10">
                {!confirmationResult ? (
                  <>
                    <div className="text-[11px] text-slate-300">
                      شماره موبایل خود را با فرمت بین‌المللی وارد کنید (مثال: +989123456789):
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="tel"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="+989123456789"
                        className="flex-1 bg-black/40 border border-white/15 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-400"
                        dir="ltr"
                      />
                      <button
                        disabled={busy === 'phone_send'}
                        onClick={handleStartPhoneLink}
                        className="px-4 py-2 rounded-xl bg-[#2ED573] hover:bg-[#26af5f] text-white text-xs font-black cursor-pointer shrink-0"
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
          <div className="text-[11px] text-slate-400 font-mono">UID: {user.uid.slice(0, 10)}...</div>
          <button
            onClick={() => {
              logoutUser();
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
