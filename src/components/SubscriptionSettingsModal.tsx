import React, { useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  ChevronRight,
  Flame,
  Gift,
  HelpCircle,
  Music,
  Play,
  RotateCcw,
  Sliders,
  Smile,
  Sparkles,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { FpsAudio } from '../game/audio';
import { CfApiError, cfClaimDailyGift } from '../game/cfApi';
import { formatCoinsFa, toFaDigits } from '../game/rules';
import {
  canClaimDailyFreeSpin,
  canClaimDailyGift,
  CARTOON_EMOTES,
  claimDailyGift,
  DEFAULT_PERKS_CONFIG,
  getTehranDateKey,
  KILL_SOUND_OPTIONS,
  loadSubscriptionPerks,
  MVP_MUSIC_OPTIONS,
  saveSubscriptionPerks,
  SubscriptionPerksConfig,
} from '../game/subscriptionPerks';
import { ProfileStats } from '../game/types';
import { PookehIcon } from './Icons';

interface SubscriptionSettingsModalProps {
  coins: number;
  daysLeft: number;
  profile: ProfileStats;
  audio?: FpsAudio | null;
  isCfUser?: boolean;
  onCoinsChange?: (nextCoins: number) => void;
  onOpenGalaxyDraw?: () => void;
  onOpenProfileStats?: () => void;
  onClose: () => void;
}

export function SubscriptionSettingsModal({
  coins,
  daysLeft,
  profile,
  audio,
  isCfUser = false,
  onCoinsChange,
  onOpenGalaxyDraw,
  onOpenProfileStats,
  onClose,
}: SubscriptionSettingsModalProps) {
  const [config, setConfig] = useState<SubscriptionPerksConfig>(() => loadSubscriptionPerks());
  const [giftResult, setGiftResult] = useState<{ ok: boolean; messageFa: string } | null>(null);
  const [giftBusy, setGiftBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<'perks' | 'audio' | 'stats'>('perks');

  const updateSetting = <K extends keyof SubscriptionPerksConfig>(key: K, val: SubscriptionPerksConfig[K]) => {
    const updated = saveSubscriptionPerks({ [key]: val });
    setConfig(updated);
  };

  const handleClaimGift = async () => {
    if (giftBusy) return;
    if (isCfUser) {
      setGiftBusy(true);
      try {
        const res = await cfClaimDailyGift();
        const updated = saveSubscriptionPerks({ lastDailyGiftDateKey: getTehranDateKey() });
        setConfig(updated);
        setGiftResult({ ok: true, messageFa: res.messageFa });
        onCoinsChange?.(Math.max(0, Math.floor(Number(res.nextCoins) || 0)));
        audio?.playStreak(3);
      } catch (err) {
        if (err instanceof CfApiError) {
          if (err.code === 'already_claimed') {
            setConfig(saveSubscriptionPerks({ lastDailyGiftDateKey: getTehranDateKey() }));
          }
          setGiftResult({ ok: false, messageFa: err.messageFa });
        } else {
          setGiftResult({ ok: false, messageFa: 'خطا در ارتباط با سرور برای دریافت هدیه روزانه.' });
        }
      } finally {
        setGiftBusy(false);
      }
      return;
    }

    const res = claimDailyGift(coins);
    setGiftResult({ ok: res.ok, messageFa: res.messageFa });
    if (res.ok) {
      onCoinsChange?.(res.nextCoins);
      audio?.playStreak(3);
      setConfig(loadSubscriptionPerks());
    }
  };

  const handlePreviewKillSound = (soundId: SubscriptionPerksConfig['killSound']) => {
    if (audio) {
      audio.playCustomKillSound(soundId);
    }
  };

  const handlePreviewMvpMusic = (musicId: SubscriptionPerksConfig['mvpMusic']) => {
    if (audio) {
      audio.playCustomMvpMusic(musicId);
    }
  };

  const hasDailyGift = config.dailyGiftEnabled && canClaimDailyGift(config);
  const hasFreeSpin = config.freeSpinEnabled && canClaimDailyFreeSpin(config);

  const kdRatio = profile.deaths > 0 ? (profile.kills / profile.deaths).toFixed(2) : profile.kills.toFixed(2);
  const headshotPct = profile.kills > 0 ? Math.round((profile.headshots / profile.kills) * 100) : 0;
  const winRate =
    profile.matchesPlayed > 0 ? Math.round((profile.matchesWon / profile.matchesPlayed) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1820]/80 p-3 select-text">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="تنظیمات اشتراک آتشی ویژه"
        className="comic-box-lg bg-[#FFFDF2] rounded-3xl w-full max-w-lg max-h-[92dvh] overflow-y-auto modal-scroll flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#FF4757] text-white border-b-[3px] border-[#1A1820] sticky top-0 z-20">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#FFFDF2] text-[#FF4757] flex items-center justify-center font-black border-2 border-[#1A1820]">
              <Flame className="w-5 h-5 fill-current animate-pulse" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-white">تنظیمات اشتراک آتشی ویژه</h2>
              <p className="text-[10px] font-bold text-white/90">
                وضعیت: فعال ({toFaDigits(daysLeft)} روز باقی مانده)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span
              className="comic-box bg-[#FFD54F] text-[#1A1820] px-2.5 py-1 rounded-xl text-xs font-black inline-flex items-center gap-1 tabular-nums"
              title="موجودی پوکه"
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

        {/* Tab Navigation */}
        <div className="flex border-b-2 border-[#1A1820] bg-[#ECEFF1] p-1 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('perks')}
            className={`flex-1 py-1.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'perks'
                ? 'bg-white text-[#FF4757] shadow border-2 border-[#1A1820]'
                : 'text-[#57606F] hover:text-[#1A1820]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>مزایا و کلیدها</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audio')}
            className={`flex-1 py-1.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'audio'
                ? 'bg-white text-[#FF4757] shadow border-2 border-[#1A1820]'
                : 'text-[#57606F] hover:text-[#1A1820]'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>صداهای ویژه</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('stats')}
            className={`flex-1 py-1.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'stats'
                ? 'bg-white text-[#FF4757] shadow border-2 border-[#1A1820]'
                : 'text-[#57606F] hover:text-[#1A1820]'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>آمار تفکیکی</span>
          </button>
        </div>

        <div className="p-4 sm:p-5 flex flex-col gap-4">
          {giftResult && (
            <div
              className={`rounded-xl border-2 p-3 text-xs font-black text-center ${
                giftResult.ok
                  ? 'border-[#2ED573] bg-[#E8F5E9] text-[#1E8449]'
                  : 'border-[#F59E0B] bg-[#FFFBEB] text-[#92400E]'
              }`}
            >
              {giftResult.messageFa}
            </div>
          )}

          {activeTab === 'perks' && (
            <div className="flex flex-col gap-3">
              {/* Daily Claims Bar */}
              <div className="rounded-2xl border-2 border-[#1A1820] bg-gradient-to-r from-[#FFF3CD] to-[#FFEAA7] p-3 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-[#FF4757] text-white flex items-center justify-center shrink-0">
                    <Gift className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-[#1A1820]">جعبه هدیه روزانه</h4>
                    <p className="text-[10px] font-bold text-[#57606F]">۵,۰۰۰ تا ۲۵,۰۰۰ پوکه رایگان (بازنشانی ۰۰:۰۰ تهران)</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!hasDailyGift || giftBusy}
                  onClick={() => void handleClaimGift()}
                  className="comic-btn px-3 py-1.5 rounded-xl bg-[#2ED573] hover:bg-[#26af5f] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-black cursor-pointer shrink-0"
                >
                  {giftBusy ? 'در حال دریافت...' : hasDailyGift ? 'دریافت هدیه امروز' : 'امروز دریافت شده'}
                </button>
              </div>

              {/* Free Spin Card */}
              <div className="rounded-2xl border-2 border-[#1A1820] bg-white p-3 shadow-sm flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-[#70A1FF] text-white flex items-center justify-center shrink-0">
                    <RotateCcw className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-[#1A1820]">۱ چرخش گردونه شانس رایگان</h4>
                    <p className="text-[10px] font-bold text-[#57606F]">
                      {hasFreeSpin ? 'چرخش رایگان امروز آماده است!' : 'چرخش رایگان امروز مصرف شده'}
                    </p>
                  </div>
                </div>
                {onOpenGalaxyDraw && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenGalaxyDraw();
                    }}
                    className="comic-btn px-3 py-1.5 rounded-xl bg-[#FF4757] hover:bg-[#ff6b6b] text-white text-xs font-black cursor-pointer shrink-0"
                  >
                    رفتن به گردونه
                  </button>
                )}
              </div>

              {/* Switches List */}
              <div className="flex flex-col gap-2 pt-1">
                <h4 className="text-xs font-black text-[#2D3436]">سفارشی‌سازی کلیدها و قابلیت‌ها:</h4>

                {/* 1. Fire Tick Badge */}
                <div className="rounded-xl border-2 border-[#1A1820] bg-white p-2.5 flex items-center justify-between gap-2 shadow-sm">
                  <div className="flex items-center gap-2">
                    <Flame className="w-4 h-4 text-[#FF4757] fill-current animate-pulse shrink-0" />
                    <div>
                      <span className="text-xs font-black text-[#1A1820] block">نشان آتش متحرک</span>
                      <span className="text-[10px] font-bold text-[#636E72]">نمایش تیک آتش در کنار نام شما</span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.fireTick}
                    onChange={(e) => updateSetting('fireTick', e.target.checked)}
                    className="w-5 h-5 accent-[#FF4757] cursor-pointer"
                  />
                </div>

                {/* 2. Gradient Name & Exclusive Frame */}
                <div className="rounded-xl border-2 border-[#1A1820] bg-white p-2.5 flex items-center justify-between gap-2 shadow-sm">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#FFA502] shrink-0" />
                    <div>
                      <span className="text-xs font-black text-[#1A1820] block">نام رنگین‌کمانی و فریم اختصاصی</span>
                      <span className="text-[10px] font-bold text-[#636E72]">گرادیان طلایی-آتشین برای نام کاربری</span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.gradientName}
                    onChange={(e) => updateSetting('gradientName', e.target.checked)}
                    className="w-5 h-5 accent-[#FF4757] cursor-pointer"
                  />
                </div>

                {/* 3. MVP Entrance */}
                <div className="rounded-xl border-2 border-[#1A1820] bg-white p-2.5 flex items-center justify-between gap-2 shadow-sm">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#FFD54F] shrink-0" />
                    <div>
                      <span className="text-xs font-black text-[#1A1820] block">انیمیشن ورود MVP</span>
                      <span className="text-[10px] font-bold text-[#636E72]">ورود ویژه همراه با افکت آتش هنگام بهترین بازیکن دور</span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.mvpEntrance}
                    onChange={(e) => updateSetting('mvpEntrance', e.target.checked)}
                    className="w-5 h-5 accent-[#FF4757] cursor-pointer"
                  />
                </div>

                {/* 4. 2x Rewards */}
                <div className="rounded-xl border-2 border-[#1A1820] bg-white p-2.5 flex items-center justify-between gap-2 shadow-sm">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-[#2ED573] shrink-0" />
                    <div>
                      <span className="text-xs font-black text-[#1A1820] block">پاداش دوبرابر (2x پوکه و XP)</span>
                      <span className="text-[10px] font-bold text-[#636E72]">افزایش صددرصدی جوایز پایان هر مسابقه</span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.doubleRewards}
                    onChange={(e) => updateSetting('doubleRewards', e.target.checked)}
                    className="w-5 h-5 accent-[#FF4757] cursor-pointer"
                  />
                </div>

                {/* 5. Emote Wheel & Selection */}
                <div className="rounded-xl border-2 border-[#1A1820] bg-white p-2.5 flex flex-col gap-2 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Smile className="w-4 h-4 text-[#FF6B6B] shrink-0" />
                      <div>
                        <span className="text-xs font-black text-[#1A1820] block">ایموت‌های کارتونی در بازی (۶ عدد)</span>
                        <span className="text-[10px] font-bold text-[#636E72]">نمایش حباب ایموت در میدان نبرد</span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.emotesEnabled}
                      onChange={(e) => updateSetting('emotesEnabled', e.target.checked)}
                      className="w-5 h-5 accent-[#FF4757] cursor-pointer"
                    />
                  </div>
                  {config.emotesEnabled && (
                    <div className="pt-1 border-t border-[#1A1820]/10 flex flex-wrap gap-1.5">
                      {CARTOON_EMOTES.map((em) => {
                        const isSelected = config.activeEmoteId === em.id;
                        return (
                          <button
                            key={em.id}
                            type="button"
                            onClick={() => updateSetting('activeEmoteId', em.id)}
                            className={`px-2.5 py-1 rounded-xl text-xs font-black flex items-center gap-1.5 border-2 cursor-pointer transition-transform ${
                              isSelected
                                ? 'bg-[#FF4757] text-white border-[#1A1820] scale-105 shadow'
                                : 'bg-[#FFFDF2] text-[#1A1820] border-[#1A1820]/30 hover:border-[#1A1820]'
                            }`}
                          >
                            <span className="text-base">{em.emoji}</span>
                            <span>{em.nameFa}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 6. Profile Card in Scoreboard */}
                <div className="rounded-xl border-2 border-[#1A1820] bg-white p-2.5 flex items-center justify-between gap-2 shadow-sm">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#2ED573] shrink-0" />
                    <div>
                      <span className="text-xs font-black text-[#1A1820] block">کارت پروفایل پیشرفته</span>
                      <span className="text-[10px] font-bold text-[#636E72]">نمایش رنک و مدال‌ها در جدول امتیازات</span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.profileCard}
                    onChange={(e) => updateSetting('profileCard', e.target.checked)}
                    className="w-5 h-5 accent-[#FF4757] cursor-pointer"
                  />
                </div>

                {/* 7. Free Daily Spin */}
                <div className="rounded-xl border-2 border-[#1A1820] bg-white p-2.5 flex items-center justify-between gap-2 shadow-sm">
                  <div className="flex items-center gap-2">
                    <RotateCcw className="w-4 h-4 text-[#70A1FF] shrink-0" />
                    <div>
                      <span className="text-xs font-black text-[#1A1820] block">۱ چرخش گردونه رایگان روزانه</span>
                      <span className="text-[10px] font-bold text-[#636E72]">فعال در گردونه کهکشانی و اژدهای آتشین</span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.freeSpinEnabled}
                    onChange={(e) => updateSetting('freeSpinEnabled', e.target.checked)}
                    className="w-5 h-5 accent-[#FF4757] cursor-pointer"
                  />
                </div>

                {/* 8. 3 Extra Daily Missions */}
                <div className="rounded-xl border-2 border-[#1A1820] bg-white p-2.5 flex items-center justify-between gap-2 shadow-sm">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#FF4757] shrink-0" />
                    <div>
                      <span className="text-xs font-black text-[#1A1820] block">۳ مأموریت روزانه اضافی</span>
                      <span className="text-[10px] font-bold text-[#636E72]">افزودن ۳ مأموریت ویژه با پاداش بالاتر</span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.extraMissions}
                    onChange={(e) => updateSetting('extraMissions', e.target.checked)}
                    className="w-5 h-5 accent-[#FF4757] cursor-pointer"
                  />
                </div>

                {/* 9. Daily Gift Box */}
                <div className="rounded-xl border-2 border-[#1A1820] bg-white p-2.5 flex items-center justify-between gap-2 shadow-sm">
                  <div className="flex items-center gap-2">
                    <Gift className="w-4 h-4 text-[#FFA502] shrink-0" />
                    <div>
                      <span className="text-xs font-black text-[#1A1820] block">جعبه هدیه روزانه پوکه</span>
                      <span className="text-[10px] font-bold text-[#636E72]">فعال بودن دریافت هدیه تصادفی روزانه</span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.dailyGiftEnabled}
                    onChange={(e) => updateSetting('dailyGiftEnabled', e.target.checked)}
                    className="w-5 h-5 accent-[#FF4757] cursor-pointer"
                  />
                </div>

                {/* 10. Skip & Replace Hard Mission */}
                <div className="rounded-xl border-2 border-[#1A1820] bg-white p-2.5 flex items-center justify-between gap-2 shadow-sm">
                  <div className="flex items-center gap-2">
                    <RotateCcw className="w-4 h-4 text-[#E67E22] shrink-0" />
                    <div>
                      <span className="text-xs font-black text-[#1A1820] block">جایگزینی مأموریت دشوار</span>
                      <span className="text-[10px] font-bold text-[#636E72]">رد کردن و جایگزینی ۱ مأموریت سخت در روز</span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.skipMissionEnabled}
                    onChange={(e) => updateSetting('skipMissionEnabled', e.target.checked)}
                    className="w-5 h-5 accent-[#FF4757] cursor-pointer"
                  />
                </div>

                {/* 11. Detailed Stats */}
                <div className="rounded-xl border-2 border-[#1A1820] bg-white p-2.5 flex items-center justify-between gap-2 shadow-sm">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#0EA5E9] shrink-0" />
                    <div>
                      <span className="text-xs font-black text-[#1A1820] block">آمار تفکیکی سلاح‌ها</span>
                      <span className="text-[10px] font-bold text-[#636E72]">نمایش تحلیل کامل عملکرد در پروفایل</span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.detailedStatsEnabled}
                    onChange={(e) => updateSetting('detailedStatsEnabled', e.target.checked)}
                    className="w-5 h-5 accent-[#FF4757] cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'audio' && (
            <div className="flex flex-col gap-4">
              {/* Kill Sound Choice */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 text-xs font-black text-[#1A1820]">
                  <div className="flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-[#FF4757]" />
                    <span>انتخاب صدای تایید کیل (Kill Sound):</span>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="فعال بودن صدای کیل سفارشی"
                    checked={config.killSoundEnabled}
                    onChange={(e) => updateSetting('killSoundEnabled', e.target.checked)}
                    className="w-5 h-5 accent-[#FF4757] cursor-pointer"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  {KILL_SOUND_OPTIONS.map((opt) => {
                    const isSelected = config.killSound === opt.id;
                    return (
                      <div
                        key={opt.id}
                        className={`rounded-xl border-2 p-2.5 flex items-center justify-between gap-2 shadow-sm ${
                          isSelected ? 'bg-[#FFF3CD] border-[#FF4757]' : 'bg-white border-[#1A1820]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => updateSetting('killSound', opt.id as any)}
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center cursor-pointer ${
                              isSelected ? 'border-[#FF4757] bg-[#FF4757] text-white' : 'border-[#1A1820] bg-white'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </button>
                          <div>
                            <span className="text-xs font-black text-[#1A1820] block">{opt.nameFa}</span>
                            <span className="text-[10px] font-bold text-[#636E72]">{opt.descFa}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handlePreviewKillSound(opt.id as any)}
                          className="comic-btn px-2.5 py-1 rounded-xl bg-[#2D3436] hover:bg-[#404040] text-white text-[10px] font-black flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>پخش نمونه</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* MVP Music Choice */}
              <div className="flex flex-col gap-2 pt-2 border-t border-[#1A1820]/15">
                <div className="flex items-center justify-between gap-2 text-xs font-black text-[#1A1820]">
                  <div className="flex items-center gap-1.5">
                    <Music className="w-4 h-4 text-[#0EA5E9]" />
                    <span>انتخاب موسیقی انحصاری MVP:</span>
                  </div>
                  <input
                    type="checkbox"
                    aria-label="فعال بودن موسیقی MVP سفارشی"
                    checked={config.mvpMusicEnabled}
                    onChange={(e) => updateSetting('mvpMusicEnabled', e.target.checked)}
                    className="w-5 h-5 accent-[#0EA5E9] cursor-pointer"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  {MVP_MUSIC_OPTIONS.map((opt) => {
                    const isSelected = config.mvpMusic === opt.id;
                    return (
                      <div
                        key={opt.id}
                        className={`rounded-xl border-2 p-2.5 flex items-center justify-between gap-2 shadow-sm ${
                          isSelected ? 'bg-[#E0F2FE] border-[#0EA5E9]' : 'bg-white border-[#1A1820]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => updateSetting('mvpMusic', opt.id as any)}
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center cursor-pointer ${
                              isSelected ? 'border-[#0EA5E9] bg-[#0EA5E9] text-white' : 'border-[#1A1820] bg-white'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </button>
                          <div>
                            <span className="text-xs font-black text-[#1A1820] block">{opt.nameFa}</span>
                            <span className="text-[10px] font-bold text-[#636E72]">{opt.descFa}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handlePreviewMvpMusic(opt.id as any)}
                          className="comic-btn px-2.5 py-1 rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] text-white text-[10px] font-black flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>پخش نمونه</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'stats' && (
            <div className="flex flex-col gap-3">
              <div className="rounded-2xl border-2 border-[#1A1820] bg-gradient-to-r from-[#2ED573] to-[#1E8449] p-3 text-white shadow-sm flex items-center justify-between">
                <div>
                  <h4 className="text-xs sm:text-sm font-black">کارنامه دقیق عملکرد و دقت</h4>
                  <p className="text-[10px] text-white/90">تحلیل کامل شلیک‌ها و بازدهی مسابقات</p>
                </div>
                <div className="text-xl font-black bg-white/20 px-3 py-1 rounded-xl tabular-nums">
                  K/D: {toFaDigits(kdRatio)}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <div className="rounded-xl border-2 border-[#1A1820] bg-white p-2.5 text-center">
                  <div className="text-[10px] font-bold text-[#57606F]">تعداد کشتار</div>
                  <div className="text-base font-black text-[#1A1820] tabular-nums">{toFaDigits(profile.kills)}</div>
                </div>
                <div className="rounded-xl border-2 border-[#1A1820] bg-white p-2.5 text-center">
                  <div className="text-[10px] font-bold text-[#57606F]">تعداد مرگ</div>
                  <div className="text-base font-black text-[#1A1820] tabular-nums">{toFaDigits(profile.deaths)}</div>
                </div>
                <div className="rounded-xl border-2 border-[#1A1820] bg-white p-2.5 text-center">
                  <div className="text-[10px] font-bold text-[#57606F]">درصد هدشات</div>
                  <div className="text-base font-black text-[#D63031] tabular-nums">٪{toFaDigits(headshotPct)}</div>
                </div>
                <div className="rounded-xl border-2 border-[#1A1820] bg-white p-2.5 text-center">
                  <div className="text-[10px] font-bold text-[#57606F]">مسابقات انجام‌شده</div>
                  <div className="text-base font-black text-[#1A1820] tabular-nums">{toFaDigits(profile.matchesPlayed)}</div>
                </div>
                <div className="rounded-xl border-2 border-[#1A1820] bg-white p-2.5 text-center">
                  <div className="text-[10px] font-bold text-[#57606F]">پیروزی‌ها (برد)</div>
                  <div className="text-base font-black text-[#1E8449] tabular-nums">{toFaDigits(profile.matchesWon)}</div>
                </div>
                <div className="rounded-xl border-2 border-[#1A1820] bg-white p-2.5 text-center">
                  <div className="text-[10px] font-bold text-[#57606F]">درصد پیروزی</div>
                  <div className="text-base font-black text-[#0EA5E9] tabular-nums">٪{toFaDigits(winRate)}</div>
                </div>
              </div>

              {onOpenProfileStats && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfileStats();
                  }}
                  className="comic-btn w-full py-2.5 px-3 rounded-2xl bg-[#2D3436] hover:bg-[#404040] text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Award className="w-4 h-4 text-[#FFD54F]" />
                  <span>مشاهده جزئیات کامل سلاح‌ها در پروفایل</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
