import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Ban,
  Check,
  Copy,
  Edit3,
  Flame,
  Gift,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import {
  AccountFilterMode,
  AccountSortMode,
  adjustAccountCoinsAsAdmin,
  AdminAccountRow,
  AdminPromoCodeRow,
  createPromoCodeAsAdmin,
  deletePromoCodeAsAdmin,
  fetchAdminDashboardData,
  filterAndSortAdminAccounts,
  formatFaDateTime,
  formatRelativeTimeFa,
  fromDatetimeLocalValue,
  mapAdminFirestoreErrorFa,
  setAccountBanAsAdmin,
  setAccountSubscriptionAsAdmin,
  setAccountVerifiedAsAdmin,
  toDatetimeLocalValue,
  togglePromoCodeEnabledAsAdmin,
  updatePromoCodeAsAdmin,
} from '../game/adminService';
import { isConfiguredAdminUid } from '../game/config';
import { subscribeAuthState, User } from '../game/firebase';
import { formatCoinsFa, toFaDigits } from '../game/rules';
import { PookehIcon } from './Icons';

function NotFoundPage() {
  return (
    <div
      dir="rtl"
      className="fixed inset-0 w-full h-[100dvh] overflow-y-auto modal-scroll bg-[#0f172a] text-[#F8FAFC] flex items-center justify-center p-4"
    >
      <div className="comic-box-lg bg-[#FFFDF2] text-[#1A1820] rounded-3xl max-w-sm w-full p-6 flex flex-col items-center text-center gap-3">
        <div className="text-5xl font-black text-[#FF5252] tabular-nums">۴۰۴</div>
        <h1 className="text-lg sm:text-xl font-black">صفحه مورد نظر پیدا نشد</h1>
        <p className="text-xs font-bold text-[#57606F] leading-relaxed">
          نشانی واردشده وجود ندارد یا ممکن است جابه‌جا شده باشد.
        </p>
        <a
          href="/"
          className="comic-btn mt-1 w-full py-2.5 px-4 rounded-2xl bg-[#FFD54F] hover:bg-[#FFE082] text-[#1A1820] text-sm font-black inline-flex items-center justify-center gap-1.5"
        >
          <ArrowRight className="w-4 h-4 shrink-0" />
          <span>بازگشت به صفحه اصلی</span>
        </a>
      </div>
    </div>
  );
}

interface PromoModalState {
  mode: 'create' | 'edit';
  code: string;
  amount: string;
  unlimitedUses: boolean;
  maxUses: string;
  neverExpires: boolean;
  expiresAtLocal: string;
  enabled: boolean;
}

export function AdminPanelRoute() {
  const [authChecked, setAuthChecked] = useState(false);
  const [adminUser, setAdminUser] = useState<User | null>(null);

  const [tab, setTab] = useState<'codes' | 'accounts'>('codes');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [accounts, setAccounts] = useState<AdminAccountRow[]>([]);
  const [promoCodes, setPromoCodes] = useState<AdminPromoCodeRow[]>([]);

  // Accounts filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<AccountFilterMode>('all');
  const [sortMode, setSortMode] = useState<AccountSortMode>('lastSeen');

  // Code modal & delete confirm
  const [promoModal, setPromoModal] = useState<PromoModalState | null>(null);
  const [promoSaving, setPromoSaving] = useState(false);
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(null);

  // Account action modals
  const [coinTarget, setCoinTarget] = useState<AdminAccountRow | null>(null);
  const [coinOpMode, setCoinOpMode] = useState<'add' | 'subtract'>('add');
  const [coinAmountInput, setCoinAmountInput] = useState('1000');
  const [coinSaving, setCoinSaving] = useState(false);

  const [banTarget, setBanTarget] = useState<AdminAccountRow | null>(null);
  const [banReasonInput, setBanReasonInput] = useState('');
  const [banSaving, setBanSaving] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  useEffect(() => {
    let active = true;
    let unsub: (() => void) | null = null;
    const timeout = window.setTimeout(() => {
      if (active) setAuthChecked(true);
    }, 3500);

    void subscribeAuthState((fbUser) => {
      if (!active) return;
      window.clearTimeout(timeout);
      if (fbUser && isConfiguredAdminUid(fbUser.uid)) {
        setAdminUser(fbUser);
      } else {
        setAdminUser(null);
      }
      setAuthChecked(true);
    })
      .then((fn) => {
        if (!active) {
          fn();
          return;
        }
        unsub = fn;
      })
      .catch(() => {
        if (active) {
          window.clearTimeout(timeout);
          setAdminUser(null);
          setAuthChecked(true);
        }
      });

    return () => {
      active = false;
      window.clearTimeout(timeout);
      if (unsub) unsub();
    };
  }, []);

  const loadData = useCallback(async () => {
    if (!adminUser || !isConfiguredAdminUid(adminUser.uid)) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchAdminDashboardData();
      setAccounts(res.accounts);
      setPromoCodes(res.promoCodes);
    } catch (err) {
      setErrorMsg(mapAdminFirestoreErrorFa(err));
    } finally {
      setLoading(false);
    }
  }, [adminUser]);

  useEffect(() => {
    if (adminUser && isConfiguredAdminUid(adminUser.uid)) {
      void loadData();
    }
  }, [adminUser, loadData]);

  const filteredAccounts = useMemo(
    () => filterAndSortAdminAccounts(accounts, searchQuery, filterMode, sortMode),
    [accounts, searchQuery, filterMode, sortMode],
  );

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} کپی شد.`);
    } catch {
      showToast('کپی انجام نشد.');
    }
  };

  const openCreateCodeModal = () => {
    setErrorMsg(null);
    setPromoModal({
      mode: 'create',
      code: '',
      amount: '1000',
      unlimitedUses: false,
      maxUses: '50',
      neverExpires: true,
      expiresAtLocal: '',
      enabled: true,
    });
  };

  const openEditCodeModal = (row: AdminPromoCodeRow) => {
    setErrorMsg(null);
    setPromoModal({
      mode: 'edit',
      code: row.code,
      amount: String(row.amount),
      unlimitedUses: row.maxUses === null,
      maxUses: String(row.maxUses ?? 50),
      neverExpires: row.expiresAtMs === null,
      expiresAtLocal: toDatetimeLocalValue(row.expiresAtMs),
      enabled: row.enabled,
    });
  };

  const handleSavePromoModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoModal || !adminUser || promoSaving) return;

    const amount = Math.floor(Number(promoModal.amount) || 0);
    const maxUses = promoModal.unlimitedUses ? null : Math.floor(Number(promoModal.maxUses) || 0);
    const expiresAtMs = promoModal.neverExpires ? null : fromDatetimeLocalValue(promoModal.expiresAtLocal);

    if (!promoModal.neverExpires && !expiresAtMs) {
      setErrorMsg('لطفاً تاریخ و ساعت انقضای معتبر انتخاب کنید یا گزینه «بدون انقضا» را بزنید.');
      return;
    }

    setPromoSaving(true);
    setErrorMsg(null);
    try {
      if (promoModal.mode === 'create') {
        const created = await createPromoCodeAsAdmin(
          {
            code: promoModal.code,
            amount,
            maxUses,
            expiresAtMs,
            enabled: promoModal.enabled,
          },
          adminUser.uid,
        );
        setPromoCodes((prev) => [created, ...prev]);
        showToast(`کد ${created.code} ساخته شد.`);
      } else {
        const updated = await updatePromoCodeAsAdmin(promoModal.code, {
          amount,
          maxUses,
          expiresAtMs,
          enabled: promoModal.enabled,
        });
        setPromoCodes((prev) =>
          prev.map((c) => (c.code === promoModal.code ? { ...c, ...updated } : c)),
        );
        showToast(`کد ${promoModal.code} ویرایش شد.`);
      }
      setPromoModal(null);
    } catch (err) {
      setErrorMsg(mapAdminFirestoreErrorFa(err));
    } finally {
      setPromoSaving(false);
    }
  };

  const handleToggleCodeEnabled = async (row: AdminPromoCodeRow) => {
    try {
      const nextEnabled = !row.enabled;
      const updatedAt = await togglePromoCodeEnabledAsAdmin(row.code, nextEnabled);
      setPromoCodes((prev) =>
        prev.map((c) => (c.code === row.code ? { ...c, enabled: nextEnabled, updatedAt } : c)),
      );
      showToast(nextEnabled ? `کد ${row.code} فعال شد.` : `کد ${row.code} غیرفعال شد.`);
    } catch (err) {
      setErrorMsg(mapAdminFirestoreErrorFa(err));
    }
  };

  const handleDeleteCode = async (code: string) => {
    try {
      await deletePromoCodeAsAdmin(code);
      setPromoCodes((prev) => prev.filter((c) => c.code !== code));
      setConfirmDeleteCode(null);
      showToast(`کد ${code} حذف شد.`);
    } catch (err) {
      setErrorMsg(mapAdminFirestoreErrorFa(err));
    }
  };

  const handleSubmitCoinAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coinTarget || coinSaving) return;
    const amt = Math.floor(Number(coinAmountInput) || 0);
    if (amt < 1) {
      setErrorMsg('مقدار پوکه باید حداقل ۱ باشد.');
      return;
    }

    setCoinSaving(true);
    setErrorMsg(null);
    try {
      const res = await adjustAccountCoinsAsAdmin({
        uid: coinTarget.uid,
        mode: coinOpMode,
        amount: amt,
      });
      setAccounts((prev) =>
        prev.map((a) =>
          a.uid === coinTarget.uid
            ? {
                ...a,
                coins: res.nextCoins,
                adminAdjustedAt: res.adminAdjustedAt,
                updatedAt: res.adminAdjustedAt,
              }
            : a,
        ),
      );
      showToast(
        `موجودی ${coinTarget.displayName} به ${formatCoinsFa(res.nextCoins)} تغییر یافت.`,
      );
      setCoinTarget(null);
    } catch (err) {
      setErrorMsg(mapAdminFirestoreErrorFa(err));
    } finally {
      setCoinSaving(false);
    }
  };

  const handleBanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banTarget || !adminUser || banSaving) return;
    setBanSaving(true);
    setErrorMsg(null);
    try {
      const res = await setAccountBanAsAdmin({
        uid: banTarget.uid,
        banned: true,
        reason: banReasonInput,
        adminUid: adminUser.uid,
      });
      setAccounts((prev) =>
        prev.map((a) =>
          a.uid === banTarget.uid
            ? { ...a, banned: res.banned, banReason: res.reason, bannedAt: res.bannedAt }
            : a,
        ),
      );
      showToast(`حساب ${banTarget.displayName} مسدود شد.`);
      setBanTarget(null);
      setBanReasonInput('');
    } catch (err) {
      setErrorMsg(mapAdminFirestoreErrorFa(err));
    } finally {
      setBanSaving(false);
    }
  };

  const handleUnban = async (acc: AdminAccountRow) => {
    if (!adminUser || busyUid) return;
    setBusyUid(acc.uid);
    setErrorMsg(null);
    try {
      await setAccountBanAsAdmin({
        uid: acc.uid,
        banned: false,
        reason: '',
        adminUid: adminUser.uid,
      });
      setAccounts((prev) =>
        prev.map((a) => (a.uid === acc.uid ? { ...a, banned: false, banReason: '', bannedAt: null } : a)),
      );
      showToast(`مسدودیت ${acc.displayName} رفع شد.`);
    } catch (err) {
      setErrorMsg(mapAdminFirestoreErrorFa(err));
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleVerified = async (acc: AdminAccountRow) => {
    if (!adminUser || busyUid) return;
    setBusyUid(acc.uid);
    setErrorMsg(null);
    try {
      const nextVerified = !acc.verified;
      await setAccountVerifiedAsAdmin({
        uid: acc.uid,
        verified: nextVerified,
        adminUid: adminUser.uid,
      });
      setAccounts((prev) =>
        prev.map((a) => (a.uid === acc.uid ? { ...a, verified: nextVerified } : a)),
      );
      showToast(
        nextVerified ? `حساب ${acc.displayName} تایید شد.` : `تایید حساب ${acc.displayName} برداشته شد.`,
      );
    } catch (err) {
      setErrorMsg(mapAdminFirestoreErrorFa(err));
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleSubscription = async (acc: AdminAccountRow) => {
    if (!adminUser || busyUid) return;
    setBusyUid(acc.uid);
    setErrorMsg(null);
    try {
      const nextSub = !acc.isSubscribed;
      await setAccountSubscriptionAsAdmin({
        uid: acc.uid,
        days: nextSub ? 30 : 0,
        adminUid: adminUser.uid,
      });
      setAccounts((prev) =>
        prev.map((a) => (a.uid === acc.uid ? { ...a, isSubscribed: nextSub } : a)),
      );
      showToast(
        nextSub
          ? `اشتراک ۳۰ روزه برای ${acc.displayName} فعال شد.`
          : `اشتراک ویژه ${acc.displayName} لغو شد.`,
      );
    } catch (err) {
      setErrorMsg(mapAdminFirestoreErrorFa(err));
    } finally {
      setBusyUid(null);
    }
  };

  if (!authChecked) {
    return <div className="fixed inset-0 bg-[#0f172a]" aria-hidden="true" />;
  }

  if (!adminUser || !isConfiguredAdminUid(adminUser.uid)) {
    return <NotFoundPage />;
  }

  const nowMs = Date.now();
  const activeCodesCount = promoCodes.filter(
    (c) =>
      c.enabled &&
      (c.expiresAtMs === null || nowMs < c.expiresAtMs) &&
      (c.maxUses === null || c.usedCount < c.maxUses),
  ).length;
  const bannedCount = accounts.filter((a) => a.banned).length;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 w-full h-[100dvh] overflow-y-auto modal-scroll bg-[#E2ECF5] text-[#1A1820] select-text"
    >
      <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col gap-4 pb-16">
        {/* Top Bar */}
        <header className="comic-box-lg bg-[#2D3436] text-[#FFFDF2] rounded-3xl px-4 py-3 sm:px-6 sm:py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#FFD54F] text-[#1A1820] border-2 border-[#1A1820] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl font-black text-[#FFD54F] truncate">
                پنل مدیریت میدان آتش
              </h1>
              <div className="text-[11px] font-bold text-white/75 truncate" dir="ltr">
                {adminUser.email || adminUser.uid}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="comic-btn px-3 py-1.5 rounded-xl bg-[#4FC3F7] hover:bg-[#81D4FA] text-[#1A1820] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>بروزرسانی</span>
            </button>
            <a
              href="/"
              className="comic-btn px-3 py-1.5 rounded-xl bg-[#FFFDF2] hover:bg-[#FFF8E1] text-[#1A1820] text-xs font-black inline-flex items-center gap-1.5"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>بازگشت به بازی</span>
            </a>
          </div>
        </header>

        {/* Feedback banners */}
        {toastMsg && (
          <div
            role="status"
            className="comic-box rounded-2xl bg-[#E8F8F0] border-[#1E8449] text-[#1E8449] px-4 py-2.5 text-xs sm:text-sm font-black flex items-center justify-between gap-2"
          >
            <span>{toastMsg}</span>
            <button type="button" onClick={() => setToastMsg(null)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="comic-box rounded-2xl bg-[#FFEBEE] border-[#D63031] text-[#B71C1C] px-4 py-2.5 text-xs sm:text-sm font-black flex items-center justify-between gap-2"
          >
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Navigation Tabs & Quick Counts */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('codes')}
              className={`comic-btn px-4 py-2 rounded-2xl text-xs sm:text-sm font-black inline-flex items-center gap-2 cursor-pointer ${
                tab === 'codes' ? 'bg-[#FFD54F] text-[#1A1820]' : 'bg-[#FFFDF2] text-[#2D3436]'
              }`}
            >
              <Gift className="w-4 h-4 shrink-0" />
              <span>کدهای هدیه ({toFaDigits(promoCodes.length)})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('accounts')}
              className={`comic-btn px-4 py-2 rounded-2xl text-xs sm:text-sm font-black inline-flex items-center gap-2 cursor-pointer ${
                tab === 'accounts' ? 'bg-[#FFD54F] text-[#1A1820]' : 'bg-[#FFFDF2] text-[#2D3436]'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>حساب‌ها ({toFaDigits(accounts.length)})</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11px] font-black text-[#334155]">
            <span className="px-2.5 py-1 rounded-xl bg-white border-2 border-[#1A1820]">
              کد فعال: {toFaDigits(activeCodesCount)}
            </span>
            <span className="px-2.5 py-1 rounded-xl bg-white border-2 border-[#1A1820] text-[#D63031]">
              مسدود: {toFaDigits(bannedCount)}
            </span>
          </div>
        </div>

        {/* Tab 1: Redeem Codes */}
        {tab === 'codes' && (
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-black text-[#1A1820]">
                مدیریت کدهای هدیه پوکه
              </h2>
              <button
                type="button"
                data-testid="btn-admin-new-code"
                onClick={openCreateCodeModal}
                className="comic-btn px-4 py-2 rounded-2xl bg-[#2ED573] hover:bg-[#3BE682] text-white text-xs sm:text-sm font-black comic-outline-sm inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>ساخت کد جدید</span>
              </button>
            </div>

            {loading && promoCodes.length === 0 ? (
              <div className="comic-box bg-[#FFFDF2] rounded-3xl p-8 flex items-center justify-center gap-2 text-sm font-black text-[#57606F]">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>در حال بارگذاری کدها...</span>
              </div>
            ) : promoCodes.length === 0 ? (
              <div className="comic-box bg-[#FFFDF2] rounded-3xl p-8 text-center text-sm font-black text-[#57606F]">
                هنوز هیچ کد هدیه‌ای ساخته نشده است.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {promoCodes.map((row) => {
                  const expired = row.expiresAtMs !== null && nowMs >= row.expiresAtMs;
                  const full = row.maxUses !== null && row.usedCount >= row.maxUses;
                  const confirmingDel = confirmDeleteCode === row.code;

                  return (
                    <div
                      key={row.code}
                      className="comic-box bg-[#FFFDF2] rounded-2xl p-3.5 sm:p-4 flex flex-col gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-col gap-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              dir="ltr"
                              className="font-mono text-sm sm:text-base font-black bg-[#1A1820] text-[#FFD54F] px-2.5 py-0.5 rounded-lg"
                            >
                              {row.code}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopyText(row.code, 'کد هدیه')}
                              aria-label="کپی کد"
                              className="p-1 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] border border-[#CBD5E1] cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-[#B7791F] tabular-nums">
                            <PookehIcon className="w-4 h-4 shrink-0" />
                            <span>{formatCoinsFa(row.amount)}</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-1">
                          <span
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-black border ${
                              !row.enabled
                                ? 'bg-[#ECEFF1] border-[#94A3B8] text-[#475569]'
                                : expired
                                  ? 'bg-[#FFEBEE] border-[#EF4444] text-[#B91C1C]'
                                  : full
                                    ? 'bg-[#FFF3E0] border-[#F59E0B] text-[#B45309]'
                                    : 'bg-[#E8F8F0] border-[#2ED573] text-[#1E8449]'
                            }`}
                          >
                            {!row.enabled
                              ? 'غیرفعال'
                              : expired
                                ? 'منقضی شده'
                                : full
                                  ? 'تکمیل ظرفیت'
                                  : 'فعال'}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[11px] font-bold bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl p-2.5">
                        <div>
                          <span className="text-[#64748B] block">تعداد استفاده</span>
                          <span className="font-black text-[#1A1820] tabular-nums">
                            {toFaDigits(row.usedCount)} از{' '}
                            {row.maxUses === null ? 'نامحدود' : toFaDigits(row.maxUses)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#64748B] block">تاریخ انقضا</span>
                          <span className="font-black text-[#1A1820] tabular-nums">
                            {row.expiresAtMs === null ? 'بدون انقضا' : formatFaDateTime(row.expiresAtMs)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleCodeEnabled(row)}
                          className={`comic-btn flex-1 min-w-[96px] py-1.5 px-2.5 rounded-xl text-xs font-black cursor-pointer ${
                            row.enabled
                              ? 'bg-[#FFF3CD] text-[#7D4E00]'
                              : 'bg-[#E8F8F0] text-[#1E8449]'
                          }`}
                        >
                          {row.enabled ? 'غیرفعال کردن' : 'فعال کردن'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditCodeModal(row)}
                          className="comic-btn py-1.5 px-3 rounded-xl bg-[#4FC3F7] text-[#1A1820] text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>ویرایش</span>
                        </button>
                        {confirmingDel ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDeleteCode(row.code)}
                              className="comic-btn py-1.5 px-2.5 rounded-xl bg-[#FF5252] text-white text-xs font-black cursor-pointer"
                            >
                              تایید حذف
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteCode(null)}
                              className="comic-btn py-1.5 px-2.5 rounded-xl bg-[#ECEFF4] text-[#1A1820] text-xs font-black cursor-pointer"
                            >
                              لغو
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCode(row.code)}
                            aria-label={`حذف کد ${row.code}`}
                            className="comic-btn py-1.5 px-2.5 rounded-xl bg-[#FFEBEE] text-[#D63031] text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>حذف</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Tab 2: Accounts */}
        {tab === 'accounts' && (
          <section className="flex flex-col gap-3">
            {/* Search + Filters */}
            <div className="comic-box bg-[#FFFDF2] rounded-2xl p-3 flex flex-col gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="جستجو بر اساس نام، ایمیل، UID، پوکه یا آخرین بازدید..."
                  className="w-full rounded-xl border-2 border-[#1A1820] bg-white pr-9 pl-3 py-2 text-xs sm:text-sm font-bold text-[#1A1820] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#FFD54F]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', 'همه'],
                      ['banned', 'مسدودشده'],
                      ['verified', 'تاییدشده'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFilterMode(id)}
                      className={`px-3 py-1 rounded-xl border-2 text-xs font-black cursor-pointer ${
                        filterMode === id
                          ? 'bg-[#1A1820] border-[#1A1820] text-[#FFD54F]'
                          : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="مرتب‌سازی حساب‌ها"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as AccountSortMode)}
                  className="rounded-xl border-2 border-[#1A1820] bg-white px-2.5 py-1 text-xs font-black text-[#1A1820]"
                >
                  <option value="lastSeen">جدیدترین بازدید</option>
                  <option value="coinsDesc">بیشترین پوکه</option>
                  <option value="coinsAsc">کمترین پوکه</option>
                </select>
              </div>
            </div>

            {loading && accounts.length === 0 ? (
              <div className="comic-box bg-[#FFFDF2] rounded-3xl p-8 flex items-center justify-center gap-2 text-sm font-black text-[#57606F]">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>در حال بارگذاری حساب‌ها...</span>
              </div>
            ) : filteredAccounts.length === 0 ? (
              <div className="comic-box bg-[#FFFDF2] rounded-3xl p-8 text-center text-sm font-black text-[#57606F]">
                حسابی مطابق جستجو پیدا نشد.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {filteredAccounts.map((acc) => {
                  const isSelfAdmin = acc.uid === adminUser.uid;
                  const rowBusy = busyUid === acc.uid;
                  return (
                    <div
                      key={acc.uid}
                      className={`comic-box rounded-2xl p-3.5 sm:p-4 flex flex-col gap-2.5 ${
                        acc.banned ? 'bg-[#FFF5F5]' : 'bg-[#FFFDF2]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {acc.photoURL ? (
                            <img
                              src={acc.photoURL}
                              alt={acc.displayName}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-full border-2 border-[#1A1820] object-cover shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full border-2 border-[#1A1820] bg-[#4FC3F7] text-[#1A1820] flex items-center justify-center font-black text-sm shrink-0">
                              {acc.displayName.slice(0, 1)}
                            </div>
                          )}

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-sm font-black text-[#1A1820] truncate">
                                {acc.displayName}
                              </span>
                              {acc.verified && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#E0F2FE] border border-[#0284C7] text-[#0369A1] text-[10px] font-black">
                                  <BadgeCheck className="w-3 h-3" />
                                  تاییدشده
                                </span>
                              )}
                              {acc.isSubscribed && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#FFEAA7] border border-[#FF4757] text-[#D63031] text-[10px] font-black">
                                  <Flame className="w-3 h-3 text-[#FF4757] fill-current animate-pulse" />
                                  آتشی ویژه
                                </span>
                              )}
                              {acc.banned && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#FFEBEE] border border-[#EF4444] text-[#B91C1C] text-[10px] font-black">
                                  <Ban className="w-3 h-3" />
                                  مسدود
                                </span>
                              )}
                              {isSelfAdmin && (
                                <span className="px-1.5 py-0.5 rounded-md bg-[#FFD54F] border border-[#1A1820] text-[#1A1820] text-[10px] font-black">
                                  ادمین
                                </span>
                              )}
                            </div>

                            <div className="text-[11px] font-bold text-[#475569] truncate" dir="ltr">
                              {acc.email || 'بدون ایمیل'}
                            </div>
                          </div>
                        </div>

                        <div className="comic-box bg-[#FFD54F] text-[#1A1820] px-2.5 py-1 rounded-xl text-xs font-black inline-flex items-center gap-1 tabular-nums shrink-0">
                          <PookehIcon className="w-3.5 h-3.5 shrink-0" />
                          <span>{formatCoinsFa(acc.coins)}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] px-2.5 py-1.5 text-[11px]">
                        <span className="font-mono text-[#334155] truncate" dir="ltr">
                          {acc.uid}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyText(acc.uid, 'UID')}
                          className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-[#CBD5E1] font-black text-[10px] cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>کپی</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[11px] font-bold text-[#475569]">
                        <div>
                          <span className="text-[#64748B]">آخرین بازدید: </span>
                          <span className="text-[#1A1820] font-black">
                            {formatRelativeTimeFa(acc.lastSeenAt)}
                          </span>
                          <div className="text-[10px] text-[#64748B] tabular-nums">
                            {formatFaDateTime(acc.lastSeenAt)}
                          </div>
                        </div>
                        <div className="text-left sm:text-right">
                          <span className="text-[#64748B]">آمار: </span>
                          <span className="text-[#1A1820] font-black tabular-nums">
                            {toFaDigits(acc.matchesPlayed)} بازی · {toFaDigits(acc.kills)} کشتار
                          </span>
                        </div>
                      </div>

                      {acc.banned && (
                        <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-1.5 text-[11px] font-bold text-[#991B1B]">
                          <span className="font-black">علت مسدودی: </span>
                          <span>{acc.banReason || 'نامشخص'}</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setCoinTarget(acc);
                            setCoinOpMode('add');
                            setCoinAmountInput('1000');
                          }}
                          className="comic-btn flex-1 min-w-[110px] py-1.5 px-2.5 rounded-xl bg-[#FFD54F] hover:bg-[#FFE082] text-[#1A1820] text-xs font-black inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <PookehIcon className="w-3.5 h-3.5 shrink-0" />
                          <span>تغییر پوکه</span>
                        </button>

                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() => void handleToggleVerified(acc)}
                          className={`comic-btn py-1.5 px-2.5 rounded-xl text-xs font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                            acc.verified
                              ? 'bg-[#E0F2FE] text-[#0369A1]'
                              : 'bg-[#ECEFF4] text-[#334155]'
                          }`}
                        >
                          <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>{acc.verified ? 'لغو تایید' : 'تایید حساب'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={rowBusy}
                          onClick={() => void handleToggleSubscription(acc)}
                          className={`comic-btn py-1.5 px-2.5 rounded-xl text-xs font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                            acc.isSubscribed
                              ? 'bg-[#FF7675] text-white hover:bg-[#D63031]'
                              : 'bg-[#FFF3CD] text-[#7D4E00] hover:bg-[#FFEAA7]'
                          }`}
                        >
                          <Flame className="w-3.5 h-3.5 shrink-0" />
                          <span>{acc.isSubscribed ? 'لغو اشتراک ویژه' : 'اعطای اشتراک ۳۰ روزه'}</span>
                        </button>

                        {!isSelfAdmin &&
                          (acc.banned ? (
                            <button
                              type="button"
                              disabled={rowBusy}
                              onClick={() => void handleUnban(acc)}
                              className="comic-btn py-1.5 px-3 rounded-xl bg-[#2ED573] text-white text-xs font-black comic-outline-sm inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Unlock className="w-3.5 h-3.5 shrink-0" />
                              <span>رفع مسدودیت</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={rowBusy}
                              onClick={() => {
                                setBanTarget(acc);
                                setBanReasonInput('');
                              }}
                              className="comic-btn py-1.5 px-3 rounded-xl bg-[#FF5252] text-white text-xs font-black comic-outline-sm inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Ban className="w-3.5 h-3.5 shrink-0" />
                              <span>مسدود کردن</span>
                            </button>
                          ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Create / Edit Promo Code Modal */}
      {promoModal && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1820]/75 p-3"
          onClick={() => !promoSaving && setPromoModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="comic-box-lg bg-[#FFFDF2] rounded-3xl w-full max-w-md max-h-[92dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 bg-[#2D3436] text-[#FFFDF2] border-b-[3px] border-[#1A1820]">
              <h3 className="text-base sm:text-lg font-black text-[#FFD54F]">
                {promoModal.mode === 'create' ? 'ساخت کد هدیه جدید' : `ویرایش کد ${promoModal.code}`}
              </h3>
              <button
                type="button"
                disabled={promoSaving}
                onClick={() => setPromoModal(null)}
                className="comic-btn w-8 h-8 rounded-xl bg-[#FF5252] text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSavePromoModal(e)}
              className="modal-scroll overflow-y-auto p-4 flex flex-col gap-3"
            >
              <label className="flex flex-col gap-1 text-xs font-black">
                <span>متن کد (فقط حروف انگلیسی، اعداد، _ یا -)</span>
                <input
                  type="text"
                  required
                  dir="ltr"
                  disabled={promoModal.mode === 'edit' || promoSaving}
                  value={promoModal.code}
                  onChange={(e) =>
                    setPromoModal((p) => (p ? { ...p, code: e.target.value.toUpperCase() } : p))
                  }
                  placeholder="EID_1405"
                  className="rounded-xl border-2 border-[#1A1820] bg-white px-3 py-2 font-mono text-sm font-black disabled:bg-[#E2E8F0]"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-black">
                <span>مقدار پوکه</span>
                <input
                  type="number"
                  min={1}
                  max={10000000}
                  required
                  disabled={promoSaving}
                  value={promoModal.amount}
                  onChange={(e) => setPromoModal((p) => (p ? { ...p, amount: e.target.value } : p))}
                  className="rounded-xl border-2 border-[#1A1820] bg-white px-3 py-2 text-sm font-black tabular-nums"
                />
              </label>

              <div className="rounded-xl border-2 border-[#CBD5E1] bg-white p-3 flex flex-col gap-2">
                <label className="flex items-center gap-2 text-xs font-black cursor-pointer">
                  <input
                    type="checkbox"
                    checked={promoModal.unlimitedUses}
                    disabled={promoSaving}
                    onChange={(e) =>
                      setPromoModal((p) => (p ? { ...p, unlimitedUses: e.target.checked } : p))
                    }
                    className="w-4 h-4 accent-[#1A1820]"
                  />
                  <span>تعداد کاربر نامحدود</span>
                </label>

                {!promoModal.unlimitedUses && (
                  <label className="flex flex-col gap-1 text-xs font-bold">
                    <span>حداکثر تعداد کاربر قابل استفاده</span>
                    <input
                      type="number"
                      min={1}
                      max={10000000}
                      required
                      disabled={promoSaving}
                      value={promoModal.maxUses}
                      onChange={(e) =>
                        setPromoModal((p) => (p ? { ...p, maxUses: e.target.value } : p))
                      }
                      className="rounded-xl border-2 border-[#1A1820] bg-[#FFFDF2] px-3 py-1.5 text-sm font-black tabular-nums"
                    />
                  </label>
                )}
              </div>

              <div className="rounded-xl border-2 border-[#CBD5E1] bg-white p-3 flex flex-col gap-2">
                <label className="flex items-center gap-2 text-xs font-black cursor-pointer">
                  <input
                    type="checkbox"
                    checked={promoModal.neverExpires}
                    disabled={promoSaving}
                    onChange={(e) =>
                      setPromoModal((p) => (p ? { ...p, neverExpires: e.target.checked } : p))
                    }
                    className="w-4 h-4 accent-[#1A1820]"
                  />
                  <span>بدون تاریخ انقضا</span>
                </label>

                {!promoModal.neverExpires && (
                  <label className="flex flex-col gap-1 text-xs font-bold">
                    <span>تاریخ و ساعت انقضا</span>
                    <input
                      type="datetime-local"
                      dir="ltr"
                      required
                      disabled={promoSaving}
                      value={promoModal.expiresAtLocal}
                      onChange={(e) =>
                        setPromoModal((p) => (p ? { ...p, expiresAtLocal: e.target.value } : p))
                      }
                      className="rounded-xl border-2 border-[#1A1820] bg-[#FFFDF2] px-3 py-1.5 text-xs font-black"
                    />
                  </label>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs font-black cursor-pointer px-1">
                <input
                  type="checkbox"
                  checked={promoModal.enabled}
                  disabled={promoSaving}
                  onChange={(e) =>
                    setPromoModal((p) => (p ? { ...p, enabled: e.target.checked } : p))
                  }
                  className="w-4 h-4 accent-[#2ED573]"
                />
                <span>کد فعال باشد</span>
              </label>

              <button
                type="submit"
                disabled={promoSaving}
                className="comic-btn mt-1 w-full py-2.5 rounded-2xl bg-[#2ED573] hover:bg-[#3BE682] text-white text-sm font-black comic-outline-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {promoSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>{promoSaving ? 'در حال ذخیره...' : 'ذخیره کد هدیه'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Coin Adjustment Modal */}
      {coinTarget && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1820]/75 p-3"
          onClick={() => !coinSaving && setCoinTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="comic-box-lg bg-[#FFFDF2] rounded-3xl w-full max-w-sm overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 bg-[#2D3436] text-[#FFFDF2] border-b-[3px] border-[#1A1820]">
              <h3 className="text-base font-black text-[#FFD54F] truncate">
                مدیریت پوکه: {coinTarget.displayName}
              </h3>
              <button
                type="button"
                disabled={coinSaving}
                onClick={() => setCoinTarget(null)}
                className="comic-btn w-8 h-8 rounded-xl bg-[#FF5252] text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitCoinAdjust(e)} className="p-4 flex flex-col gap-3">
              <div className="rounded-xl bg-[#FFF8E1] border-2 border-[#1A1820] px-3 py-2 flex items-center justify-between text-xs font-black">
                <span>موجودی فعلی:</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <PookehIcon className="w-4 h-4 shrink-0" />
                  {formatCoinsFa(coinTarget.coins)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCoinOpMode('add')}
                  className={`comic-btn py-2 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1 cursor-pointer ${
                    coinOpMode === 'add'
                      ? 'bg-[#2ED573] text-white comic-outline-sm'
                      : 'bg-[#ECEFF4] text-[#334155]'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  <span>افزایش پوکه</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCoinOpMode('subtract')}
                  className={`comic-btn py-2 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1 cursor-pointer ${
                    coinOpMode === 'subtract'
                      ? 'bg-[#FF5252] text-white comic-outline-sm'
                      : 'bg-[#ECEFF4] text-[#334155]'
                  }`}
                >
                  <Minus className="w-4 h-4" />
                  <span>کاهش پوکه</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[500, 1000, 5000, 10000, 50000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCoinAmountInput(String(preset))}
                    className="px-2.5 py-1 rounded-lg bg-[#FFF8E1] border border-[#1A1820] text-[11px] font-black tabular-nums cursor-pointer"
                  >
                    {toFaDigits(preset.toLocaleString('en-US'))}
                  </button>
                ))}
              </div>

              <label className="flex flex-col gap-1 text-xs font-black">
                <span>مقدار</span>
                <input
                  type="number"
                  min={1}
                  max={100000000}
                  required
                  disabled={coinSaving}
                  value={coinAmountInput}
                  onChange={(e) => setCoinAmountInput(e.target.value)}
                  className="rounded-xl border-2 border-[#1A1820] bg-white px-3 py-2 text-sm font-black tabular-nums"
                />
              </label>

              <button
                type="submit"
                disabled={coinSaving}
                className="comic-btn w-full py-2.5 rounded-2xl bg-[#FFD54F] hover:bg-[#FFE082] text-[#1A1820] text-sm font-black flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {coinSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>اعمال تغییر موجودی</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Ban User Modal */}
      {banTarget && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1820]/75 p-3"
          onClick={() => !banSaving && setBanTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="comic-box-lg bg-[#FFFDF2] rounded-3xl w-full max-w-sm overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 bg-[#2D3436] text-[#FFFDF2] border-b-[3px] border-[#1A1820]">
              <h3 className="text-base font-black text-[#FF5252] truncate">
                مسدودسازی: {banTarget.displayName}
              </h3>
              <button
                type="button"
                disabled={banSaving}
                onClick={() => setBanTarget(null)}
                className="comic-btn w-8 h-8 rounded-xl bg-[#FF5252] text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleBanSubmit(e)} className="p-4 flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-xs font-black">
                <span>علت مسدودسازی (به کاربر نمایش داده می‌شود)</span>
                <textarea
                  rows={3}
                  required
                  maxLength={300}
                  disabled={banSaving}
                  value={banReasonInput}
                  onChange={(e) => setBanReasonInput(e.target.value)}
                  placeholder="مثلاً: استفاده از تقلب یا نقض قوانین بازی"
                  className="rounded-xl border-2 border-[#1A1820] bg-white px-3 py-2 text-xs sm:text-sm font-bold"
                />
              </label>

              <button
                type="submit"
                disabled={banSaving}
                className="comic-btn w-full py-2.5 rounded-2xl bg-[#FF5252] hover:bg-[#FF6B6B] text-white text-sm font-black comic-outline-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {banSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>تایید مسدودسازی حساب</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
