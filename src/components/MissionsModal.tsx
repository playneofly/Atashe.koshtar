import React, { useEffect, useState } from 'react';
import { Check, Clock, Flame, RefreshCw, Target, X } from 'lucide-react';
import {
  CosmeticSaveState,
  DailyMissionDef,
  formatCountdownFa,
  getActiveDailyMissions,
  getMsUntilNextTehranMidnight,
  pickReplacementMission,
} from '../game/cosmetics';
import { formatCoinsFa, toFaDigits } from '../game/rules';
import {
  canSkipDailyMission,
  getReplacedMissionsToday,
  loadSubscriptionPerks,
  PERKS_UPDATED_EVENT,
  recordDailyMissionReplaced,
} from '../game/subscriptionPerks';
import { PookehIcon } from './Icons';

interface MissionsModalProps {
  coins: number;
  cosmetics: CosmeticSaveState;
  isSubscribed?: boolean;
  onClaimMission: (mission: DailyMissionDef) => void;
  onClose: () => void;
}

export function MissionsModal({
  coins,
  cosmetics,
  isSubscribed = false,
  onClaimMission,
  onClose,
}: MissionsModalProps) {
  const [countdownText, setCountdownText] = useState(() =>
    formatCountdownFa(getMsUntilNextTehranMidnight()),
  );
  const [perks, setPerks] = useState(() => loadSubscriptionPerks());

  useEffect(() => {
    const update = () => {
      setCountdownText(formatCountdownFa(getMsUntilNextTehranMidnight()));
    };
    const syncPerks = () => setPerks(loadSubscriptionPerks());
    update();
    const id = window.setInterval(update, 1000);
    window.addEventListener(PERKS_UPDATED_EVENT, syncPerks);
    return () => {
      window.clearInterval(id);
      window.removeEventListener(PERKS_UPDATED_EVENT, syncPerks);
    };
  }, []);

  const includeVipExtras = Boolean(isSubscribed && perks.extraMissions);
  const isDoubleRewards = Boolean(isSubscribed && perks.doubleRewards);
  const replacedMap = isSubscribed ? getReplacedMissionsToday(perks) : {};
  const canSkipToday = Boolean(isSubscribed && perks.skipMissionEnabled && canSkipDailyMission(perks));

  const activeMissions = getActiveDailyMissions(cosmetics, Date.now(), {
    includeVipExtras,
    replacedMap,
  });

  const handleSkipMission = (missionId: string) => {
    if (!canSkipToday) return;
    const existingIds = new Set(activeMissions.map((m) => m.id));
    const replacement = pickReplacementMission(existingIds, missionId);
    const updated = recordDailyMissionReplaced(missionId, replacement.id);
    setPerks(updated);
  };

  const completedCount = activeMissions.filter((m) => {
    const prog = cosmetics.missions[m.id];
    return prog && prog.progress >= m.target;
  }).length;

  const claimableCount = activeMissions.filter((m) => {
    const prog = cosmetics.missions[m.id];
    return prog && !prog.claimed && prog.progress >= m.target;
  }).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1820]/75 p-2 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="مأموریت‌های روزانه"
        className="comic-box-lg bg-[#FFFDF2] rounded-3xl w-full max-w-2xl max-h-[95dvh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-5 py-3 bg-[#2D3436] text-[#FFFDF2] border-b-[3px] border-[#1A1820]">
          <div className="flex items-center gap-2 min-w-0">
            <Target className="w-5 h-5 text-[#2ED573] shrink-0" />
            <h2 className="text-lg sm:text-xl font-black truncate">مأموریت‌های روزانه</h2>
            <span className="hidden sm:inline-block px-2 py-0.5 rounded-lg bg-[#1A1820] text-[#FFD54F] text-[11px] font-black tabular-nums">
              {toFaDigits(completedCount)} / {toFaDigits(activeMissions.length)} تکمیل
            </span>
            {isDoubleRewards && (
              <span className="px-1.5 py-0.5 rounded-lg bg-[#FF4757] text-white text-[10px] font-black">
                2x
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              data-testid="missions-coins-balance"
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

        {/* Body */}
        <div className="modal-scroll flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 flex flex-col gap-2.5 bg-[#F5F0E1]">
          {activeMissions.map((mission) => {
            const prog = cosmetics.missions[mission.id] ?? { progress: 0, claimed: false };
            const clamped = Math.min(mission.target, prog.progress);
            const pct = Math.round((clamped / Math.max(1, mission.target)) * 100);
            const readyToClaim = clamped >= mission.target && !prog.claimed;
            const isVip = mission.id.startsWith('vip_');
            const displayReward = isDoubleRewards ? mission.rewardCoins * 2 : mission.rewardCoins;

            return (
              <div
                key={mission.id}
                data-mission-id={mission.id}
                className={`rounded-2xl border-[2.5px] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white ${
                  prog.claimed
                    ? 'border-[#2ED573]/70 bg-[#E8F8F0]'
                    : readyToClaim
                      ? 'border-[#F39C12] bg-[#FFFBEB] shadow-[2px_2px_0_#1A1820]'
                      : isVip
                        ? 'border-[#FF4757] bg-[#FFF5F5]'
                        : 'border-[#1A1820]'
                }`}
              >
                <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black text-[#1A1820] inline-flex items-center gap-1.5">
                      {isVip && <Flame className="w-3.5 h-3.5 text-[#FF4757] fill-current shrink-0" />}
                      <span>{mission.titleFa}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FFD54F] border border-[#1A1820] text-[#1A1820] text-[11px] font-black shrink-0 tabular-nums">
                      <PookehIcon className="w-3.5 h-3.5 shrink-0" />
                      +{formatCoinsFa(displayReward)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2.5 rounded-full bg-[#2D3436] overflow-hidden border border-[#1A1820]">
                      <div
                        className="h-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: prog.claimed || readyToClaim ? '#2ED573' : '#4FC3F7',
                        }}
                      />
                    </div>
                    <span className="text-[11px] font-black text-[#2D3436] tabular-nums shrink-0">
                      {toFaDigits(clamped)} از {toFaDigits(mission.target)}
                    </span>
                  </div>
                </div>

                <div className="shrink-0 flex items-center justify-end gap-1.5">
                  {!prog.claimed && !readyToClaim && canSkipToday && (
                    <button
                      type="button"
                      data-testid={`btn-skip-mission-${mission.id}`}
                      onClick={() => handleSkipMission(mission.id)}
                      title="رد کردن و جایگزینی (۱ بار در روز)"
                      className="comic-btn px-2.5 py-1.5 rounded-xl bg-[#FFF3CD] hover:bg-[#FFEAA7] border border-[#1A1820] text-[#92400E] text-[10px] font-black inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>جایگزینی</span>
                    </button>
                  )}

                  {prog.claimed ? (
                    <span className="px-3 py-1.5 rounded-xl bg-[#2ED573]/20 border-2 border-[#2ED573] text-[#1E8449] text-xs font-black inline-flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" />
                      <span>دریافت شد</span>
                    </span>
                  ) : readyToClaim ? (
                    <button
                      type="button"
                      data-mission-claim={mission.id}
                      onClick={() => onClaimMission(mission)}
                      className="comic-btn px-4 py-1.5 rounded-xl bg-[#2ED573] hover:bg-[#3BE682] text-white text-xs font-black comic-outline-sm cursor-pointer"
                    >
                      دریافت پاداش
                    </button>
                  ) : (
                    <span className="px-3 py-1.5 rounded-xl bg-[#ECEFF1] border border-[#B0BEC5] text-[#57606F] text-xs font-black">
                      در حال پیشرفت
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer — Automatic Tehran 00:00 countdown (no manual refresh button) */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#EFE9D8] border-t-2 border-[#1A1820]/25">
          <div className="text-xs font-bold text-[#2D3436]">
            {claimableCount > 0
              ? `${toFaDigits(claimableCount)} پاداش آماده دریافت است!`
              : 'در مسابقات بازی کن تا مأموریت‌ها پر شوند و پوکه بگیری.'}
          </div>

          <div
            data-testid="missions-countdown"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#2D3436] text-[#FFD54F] border-2 border-[#1A1820] text-[11px] sm:text-xs font-black tabular-nums"
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>مأموریت‌های جدید تا {countdownText}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
