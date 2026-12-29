import React, { useEffect, useRef, useState } from 'react';
import { Award, Clock, Eye, Flame, ListOrdered, Pause, Play, Settings, ShieldCheck, ShoppingCart, Smile, Volume2, VolumeX } from 'lucide-react';
import { getItem } from '../game/arsenal';
import { getKnifeDef } from '../game/cosmetics';
import { formatMoneyFa, formatTimeFa, toFaDigits } from '../game/rules';
import { CARTOON_EMOTES, EmoteDef, loadSubscriptionPerks, PERKS_UPDATED_EVENT } from '../game/subscriptionPerks';
import { ActiveSlot, ArenaMapData, HudSnapshot } from '../game/types';
import { HeadshotIcon, HeartIcon, ShieldIcon, WeaponSilhouette } from './Icons';
import { Minimap } from './Minimap';

interface HudProps {
  hud: HudSnapshot;
  map: ArenaMapData | null;
  muted: boolean;
  hideKeyHints?: boolean;
  onSelectSlot: (slot: ActiveSlot) => void;
  onOpenBuy: () => void;
  onSkipBuy: () => void;
  onInspect: () => void;
  onOpenSettings: () => void;
  onToggleScoreboard: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onLockPointer: () => void;
  onPrevSpectate: () => void;
  onNextSpectate: () => void;
  isSubscribed?: boolean;
  playerDisplayName?: string;
  incomingEmote?: { name: string; emoji: string; labelFa: string; seq: number } | null;
  onSendEmote?: (emote: EmoteDef) => void;
}

function AlivePips({ count, total = 5, colorClass, align }: { count: number; total?: number; colorClass: string; align: 'left' | 'right' }) {
  const pips = Array.from({ length: total }, (_, idx) => {
    const alive = align === 'right' ? idx >= total - count : idx < count;
    return (
      <span
        key={idx}
        className={`w-1.5 h-2.5 sm:w-2 sm:h-3 rounded-[2px] border border-black/50 transition-opacity ${
          alive ? colorClass : 'bg-white/15 opacity-45'
        }`}
      />
    );
  });
  return <div className="flex items-center gap-[2px]">{pips}</div>;
}

export function Hud({
  hud,
  map,
  muted,
  hideKeyHints = false,
  onSelectSlot,
  onOpenBuy,
  onSkipBuy,
  onInspect,
  onOpenSettings,
  onToggleScoreboard,
  onToggleMute,
  onPause,
  onLockPointer,
  onPrevSpectate,
  onNextSpectate,
  isSubscribed = false,
  playerDisplayName = '',
  incomingEmote = null,
  onSendEmote,
}: HudProps) {
  const [subPerks, setSubPerks] = useState(() => loadSubscriptionPerks());
  const [emoteWheelOpen, setEmoteWheelOpen] = useState(false);
  const [activeEmoteBubble, setActiveEmoteBubble] = useState<{ name: string; emoji: string; labelFa: string; seq: number } | null>(null);
  const emoteTimerRef = useRef<number | null>(null);
  const emoteSeqRef = useRef(0);

  useEffect(() => {
    const sync = () => setSubPerks(loadSubscriptionPerks());
    window.addEventListener(PERKS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(PERKS_UPDATED_EVENT, sync);
  }, []);

  useEffect(() => {
    if (!incomingEmote) return;
    setActiveEmoteBubble(incomingEmote);
    if (emoteTimerRef.current !== null) window.clearTimeout(emoteTimerRef.current);
    emoteTimerRef.current = window.setTimeout(() => setActiveEmoteBubble(null), 2600);
  }, [incomingEmote]);

  useEffect(() => {
    return () => {
      if (emoteTimerRef.current !== null) window.clearTimeout(emoteTimerRef.current);
    };
  }, []);

  const triggerEmote = (em: EmoteDef) => {
    setEmoteWheelOpen(false);
    emoteSeqRef.current += 1;
    const bubble = { name: playerDisplayName || 'شما', emoji: em.emoji, labelFa: em.nameFa, seq: emoteSeqRef.current };
    setActiveEmoteBubble(bubble);
    if (emoteTimerRef.current !== null) window.clearTimeout(emoteTimerRef.current);
    emoteTimerRef.current = window.setTimeout(() => setActiveEmoteBubble(null), 2600);
    onSendEmote?.(em);
  };

  const canShowEmotes = Boolean(isSubscribed && subPerks.emotesEnabled);
  const canShowFireTick = Boolean(isSubscribed && subPerks.fireTick);
  const canShowMvpEntrance = Boolean(isSubscribed && subPerks.mvpEntrance && hud.roundPhase === 'round_end' && hud.roundBannerWin === true);
  const isKnife = hud.activeSlot === 3;
  const activeKnife = isKnife ? getKnifeDef(hud.knifeId) : null;
  const activeItem = isKnife ? null : getItem(hud.activeWeaponId);
  const activeSubType = isKnife ? 'knife' : activeItem!.subType;
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const showSniperScope =
    hud.activeWeaponHasScope &&
    hud.scopeZoomLevel > 0 &&
    hud.adsBlend > 0.55 &&
    (hud.alive || (hud.spectating && Boolean(hud.spectatedNameFa)));

  // Show player role briefly ONLY at round start (auto-hides after 3.2s)
  const [showBriefRole, setShowBriefRole] = useState(true);
  const lastRoundKeyRef = useRef<string>('');
  const roleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const key = `${hud.roundNumber}-${hud.playerRole}`;
    if (lastRoundKeyRef.current !== key) {
      lastRoundKeyRef.current = key;
      setShowBriefRole(true);
      if (roleTimerRef.current !== null) window.clearTimeout(roleTimerRef.current);
      roleTimerRef.current = window.setTimeout(() => {
        setShowBriefRole(false);
        roleTimerRef.current = null;
      }, 3200);
    }
    return () => {
      if (roleTimerRef.current !== null) {
        window.clearTimeout(roleTimerRef.current);
        roleTimerRef.current = null;
      }
    };
  }, [hud.roundNumber, hud.playerRole]);

  const roleToastVisible = showBriefRole && hud.roundPhase !== 'round_end' && hud.alive;

  return (
    <div className="fixed inset-0 z-30 pointer-events-none overflow-hidden">
      {/* Full-screen Sniper Scope Overlay (strictly behind HUD at z-0) */}
      {showSniperScope && (
        <div className="fixed inset-0 z-0 pointer-events-none flex items-center justify-center">
          <div
            className="w-full h-full"
            style={{
              background:
                'radial-gradient(circle at center, transparent 27%, rgba(16, 20, 26, 0.95) 30%, #0D1117 100%)',
            }}
          />
          <div className="fixed w-[60vmin] h-[60vmin] rounded-full border-4 border-[#1A1820]" />
          <div className="fixed inset-x-0 top-1/2 h-[2px] bg-[#1A1820]/85 -translate-y-1/2" />
          <div className="fixed inset-y-0 left-1/2 w-[2px] bg-[#1A1820]/85 -translate-x-1/2" />
          <div className="fixed w-2 h-2 rounded-full bg-[#FF3838]" />
          <div className="fixed bottom-[16%] left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-[#1A1820]/80 text-[#FFD54F] text-[10px] font-black tabular-nums">
            {hud.scopeZoomLevel === 2 ? 'زوم ۲×' : 'زوم ۱×'}
          </div>
        </div>
      )}

      {/* Exact Center Dot Crosshair (hidden only during sniper scope) + Hit Markers */}
      {(hud.alive || (hud.spectating && Boolean(hud.spectatedNameFa))) && (
        <div
          className="fixed left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        >
          {!showSniperScope && (
            <div
              data-testid="crosshair-dot"
              className="w-[6px] h-[6px] rounded-full bg-[#FFFDF2] border-[1.5px] border-[#1A1820] shadow-[0_0_2px_rgba(0,0,0,0.95)]"
            />
          )}

          {hud.hitMarker.active && (
            <svg
              key={hud.hitMarker.seq}
              viewBox="0 0 40 40"
              className="absolute left-1/2 top-1/2 w-8 h-8 -translate-x-1/2 -translate-y-1/2 opacity-95 transition-opacity duration-150"
            >
              <g
                stroke={hud.hitMarker.headshot || hud.hitMarker.kill ? '#FFD54F' : '#FFFDF2'}
                strokeWidth={hud.hitMarker.headshot ? 3.5 : 2.5}
                strokeLinecap="round"
              >
                <line x1="10" y1="10" x2="16" y2="16" />
                <line x1="30" y1="10" x2="24" y2="16" />
                <line x1="10" y1="30" x2="16" y2="24" />
                <line x1="30" y1="30" x2="24" y2="24" />
              </g>
            </svg>
          )}

          {hud.damageNumberText && (
            <div
              key={hud.damageNumberSeq}
              className={`absolute left-7 -top-8 text-sm font-black tabular-nums comic-outline-sm whitespace-nowrap ${
                hud.damageNumberHeadshot ? 'text-[#FFD54F] scale-125' : 'text-white'
              }`}
            >
              {hud.damageNumberHeadshot ? 'هدشات ' : ''}
              {toFaDigits(hud.damageNumberText)}
            </div>
          )}
        </div>
      )}

      {/* Damage Flash */}
      {hud.damageFlash > 0.05 && (
        <div
          className="fixed inset-0 z-[5] pointer-events-none"
          style={{
            boxShadow: `inset 0 0 110px rgba(255, 56, 56, ${Math.min(0.75, hud.damageFlash * 0.7)})`,
          }}
        />
      )}

      {/* Smoke Screen Haze */}
      {hud.inSmoke && (
        <div
          className="fixed inset-0 z-[12] pointer-events-none"
          style={{ backgroundColor: 'rgba(182, 192, 200, 0.72)' }}
        />
      )}

      {/* Flashbang Whiteout */}
      {hud.flashBlind > 0.02 && (
        <div
          className="fixed inset-0 z-[15] pointer-events-none"
          style={{ backgroundColor: `rgba(255, 255, 255, ${Math.min(0.98, hud.flashBlind)})` }}
        />
      )}

      {/* Round-End Winner-Colour Flash */}
      {hud.roundEndFlash > 0.02 && (
        <div
          className="fixed inset-0 z-[36] pointer-events-none"
          style={{
            background: hud.roundEndFlashWin
              ? `radial-gradient(circle at center, rgba(56, 189, 248, ${Math.min(0.45, hud.roundEndFlash * 0.45)}) 0%, rgba(16, 185, 129, ${Math.min(0.55, hud.roundEndFlash * 0.52)}) 100%)`
              : `radial-gradient(circle at center, rgba(251, 146, 60, ${Math.min(0.4, hud.roundEndFlash * 0.4)}) 0%, rgba(239, 68, 68, ${Math.min(0.55, hud.roundEndFlash * 0.55)}) 100%)`,
          }}
        />
      )}

      {/* Big Persian Round-End Feedback Banner (5s phase) */}
      {hud.roundPhase === 'round_end' && hud.roundEndSummary && (() => {
        const s = hud.roundEndSummary;
        const winColor = s.playerWon ? '#2ED573' : '#FF5252';
        const teamBg = s.winner === 'blue' ? 'from-[#0C2D48]/95 via-[#0F172A]/95 to-[#0B1E36]/95' : 'from-[#450A0A]/95 via-[#18181B]/95 to-[#3B0A0A]/95';
        const borderClass = s.winner === 'blue' ? 'border-[#38BDF8]' : 'border-[#FF5252]';
        const teamLabel = s.winner === 'blue' ? 'برد تیم آبی!' : 'برد تیم قرمز!';
        const pctLeft = Math.max(0, Math.min(100, (hud.phaseTimer / 5.0) * 100));
        return (
          <div
            data-testid="round-end-banner"
            className="fixed inset-x-0 top-[14%] sm:top-[17%] z-[42] flex justify-center px-3 pointer-events-none"
          >
            <div
              className={`w-full max-w-[390px] sm:max-w-[440px] rounded-2xl border-2 ${borderClass} bg-gradient-to-br ${teamBg} text-white shadow-[0_18px_50px_rgba(0,0,0,0.68)] overflow-hidden`}
            >
              <div className="px-4 pt-3.5 pb-3 flex flex-col items-center text-center gap-1.5">
                <div
                  className="px-3 py-0.5 rounded-full text-[11px] font-black tracking-wide"
                  style={{ backgroundColor: s.playerWon ? 'rgba(46,213,115,0.22)' : 'rgba(255,82,82,0.22)', color: winColor, border: `1px solid ${winColor}` }}
                >
                  {s.playerWon ? 'پیروزی در این راند' : 'شکست در این راند'}
                </div>

                <div
                  className="text-2xl sm:text-3xl font-black leading-tight"
                  style={{ color: s.winner === 'blue' ? '#7DD3FC' : '#FCA5A5', textShadow: '0 2px 14px rgba(0,0,0,0.7)' }}
                >
                  {teamLabel}
                </div>

                <div
                  className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-lg text-xs font-black border ${
                    s.reasonKind === 'bomb_defused'
                      ? 'bg-[#0EA5E9]/25 border-[#38BDF8]/80 text-[#BAE6FD]'
                      : s.reasonKind === 'bomb_exploded'
                        ? 'bg-[#F97316]/25 border-[#FB923C]/80 text-[#FED7AA]'
                        : 'bg-white/10 border-white/25 text-white'
                  }`}
                >
                  {s.reasonKind === 'bomb_defused' && <ShieldCheck className="w-3.5 h-3.5 text-[#38BDF8]" />}
                  {s.reasonKind === 'bomb_exploded' && <Flame className="w-3.5 h-3.5 text-[#FB923C]" />}
                  {s.reasonKind === 'time_out' && <Clock className="w-3.5 h-3.5 text-[#FFD54F]" />}
                  <span>{s.reasonFa}</span>
                </div>

                <div dir="ltr" className="flex items-center justify-center gap-4 my-1 text-2xl sm:text-3xl font-black tabular-nums">
                  <span className="text-[#4FC3F7]">{toFaDigits(s.blueRounds)}</span>
                  <span className="text-white/40 text-lg">–</span>
                  <span className="text-[#FF5252]">{toFaDigits(s.redRounds)}</span>
                </div>

                <div className="w-full grid grid-cols-2 gap-2 mt-0.5">
                  <div className="rounded-xl bg-black/35 border border-white/15 px-2.5 py-1.5 flex flex-col items-center">
                    <span className="text-[9px] font-black text-[#FFD54F] flex items-center gap-1">
                      <Award className="w-3 h-3" />
                      MVP راند
                    </span>
                    <span className="text-xs sm:text-sm font-black text-white truncate max-w-full mt-0.5">
                      {s.mvpNameFa}
                    </span>
                    <span className="text-[10px] font-bold text-white/70 truncate max-w-full">
                      {s.mvpReasonFa}
                    </span>
                  </div>

                  <div className="rounded-xl bg-black/35 border border-white/15 px-2.5 py-1.5 flex flex-col items-center justify-center">
                    <span className="text-[9px] font-black text-white/70">پاداش راند</span>
                    <span className="text-base sm:text-lg font-black text-[#2ED573] tabular-nums mt-0.5">
                      +{formatMoneyFa(s.moneyEarned)}
                    </span>
                    <span className="text-[9px] font-bold text-white/55 tabular-nums">
                      راند بعدی: {toFaDigits(Math.max(1, Math.ceil(hud.phaseTimer)))}ث
                    </span>
                  </div>
                </div>
              </div>

              <div className="w-full h-1.5 bg-black/45">
                <div
                  className="h-full transition-all duration-100 ease-linear"
                  style={{
                    width: `${pctLeft}%`,
                    backgroundColor: s.winner === 'blue' ? '#38BDF8' : '#FF5252',
                  }}
                />
              </div>
            </div>
          </div>
        );
      })()}

      {/* Short dark fade transition into the next round */}
      {hud.roundEndFade > 0.01 && (
        <div
          className="fixed inset-0 z-[50] pointer-events-none bg-[#060B14]"
          style={{ opacity: Math.min(0.95, hud.roundEndFade) }}
        />
      )}

      {/* TOP LEFT (physical): Round radar + small icon row beside it */}
      <div
        dir="ltr"
        className="fixed z-30 flex items-start gap-1.5 pointer-events-none"
        style={{
          top: 'max(6px, env(safe-area-inset-top))',
          left: 'max(6px, env(safe-area-inset-left))',
        }}
      >
        <div className="flex flex-col items-center gap-0.5 shrink-0">
          <Minimap
            map={map}
            blips={hud.minimapBlips}
            playerX={hud.playerX}
            playerZ={hud.playerZ}
            playerYaw={hud.playerYaw}
            bombPlanted={hud.bombPlanted}
            plantedSiteId={hud.plantedSiteId}
            bombDropped={hud.bombDropped}
            bombPos={hud.bombPos}
          />
          {hud.calloutFa && (
            <div
              data-testid="hud-callout"
              className="max-w-[88px] text-center px-1.5 py-[1px] rounded bg-[#0D1117]/75 text-[#FFD54F] text-[9px] font-black leading-tight truncate"
            >
              {hud.calloutFa}
            </div>
          )}
        </div>

        {/* Small utility icon row beside radar */}
        <div
          data-hud-interactive="true"
          className="flex items-center gap-1 pointer-events-auto pt-0.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            tabIndex={-1}
            aria-label="بازرسی سلاح"
            data-testid="hud-eye-btn"
            style={{ touchAction: 'manipulation' }}
            onClick={(e) => {
              onInspect();
              e.currentTarget.blur();
            }}
            className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-[#0D1117]/65 hover:bg-[#0D1117]/90 border border-white/20 text-white flex items-center justify-center cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 pointer-events-none" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="جدول امتیازات"
            data-testid="hud-scoreboard-btn"
            style={{ touchAction: 'manipulation' }}
            onClick={(e) => {
              onToggleScoreboard();
              e.currentTarget.blur();
            }}
            className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-[#0D1117]/65 hover:bg-[#0D1117]/90 border border-white/20 text-[#FFD54F] flex items-center justify-center cursor-pointer"
          >
            <ListOrdered className="w-3.5 h-3.5 pointer-events-none" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="تنظیمات"
            data-testid="hud-settings-btn"
            style={{ touchAction: 'manipulation' }}
            onClick={(e) => {
              onOpenSettings();
              e.currentTarget.blur();
            }}
            className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-[#0D1117]/65 hover:bg-[#0D1117]/90 border border-white/20 text-[#4FC3F7] flex items-center justify-center cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5 pointer-events-none" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'فعال کردن صدا' : 'بی‌صدا کردن'}
            data-testid="hud-mute-btn"
            style={{ touchAction: 'manipulation' }}
            onClick={(e) => {
              onToggleMute();
              e.currentTarget.blur();
            }}
            className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-[#0D1117]/65 hover:bg-[#0D1117]/90 border border-white/20 text-white flex items-center justify-center cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 pointer-events-none" /> : <Volume2 className="w-3.5 h-3.5 pointer-events-none" />}
          </button>
          {canShowEmotes && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="ایموت‌های کارتونی"
              data-testid="hud-emote-btn"
              style={{ touchAction: 'manipulation' }}
              onClick={(e) => {
                setEmoteWheelOpen((v) => !v);
                e.currentTarget.blur();
              }}
              className={`w-6 h-6 sm:w-7 sm:h-7 rounded-md border flex items-center justify-center cursor-pointer ${
                emoteWheelOpen
                  ? 'bg-[#FF4757] border-[#FFD54F] text-white'
                  : 'bg-[#0D1117]/65 hover:bg-[#0D1117]/90 border-[#FFD54F]/60 text-[#FFD54F]'
              }`}
            >
              <Smile className="w-3.5 h-3.5 pointer-events-none" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            aria-label="توقف بازی"
            data-testid="hud-pause-btn"
            style={{ touchAction: 'manipulation' }}
            onClick={(e) => {
              onPause();
              e.currentTarget.blur();
            }}
            className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-[#0D1117]/65 hover:bg-[#0D1117]/90 border border-white/20 text-white flex items-center justify-center cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5 pointer-events-none" />
          </button>
          {canShowFireTick && (
            <span
              title="اشتراک آتشی ویژه"
              className="w-6 h-6 rounded-md bg-[#FF4757]/25 border border-[#FF4757] text-[#FF4757] flex items-center justify-center"
            >
              <Flame className="w-3.5 h-3.5 fill-current animate-pulse" />
            </span>
          )}
        </div>

        {/* Emote Wheel Popup */}
        {canShowEmotes && emoteWheelOpen && (
          <div
            data-hud-interactive="true"
            data-testid="hud-emote-wheel"
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto absolute top-full mt-1 left-0 z-40 grid grid-cols-3 gap-1.5 p-2 rounded-2xl border-[2.5px] border-[#1A1820] bg-[#FFFDF2]/98 shadow-[0_4px_0_#1A1820]"
          >
            {CARTOON_EMOTES.map((em) => (
              <button
                key={em.id}
                type="button"
                onClick={() => triggerEmote(em)}
                className="comic-btn flex flex-col items-center justify-center px-2 py-1.5 rounded-xl border border-[#1A1820]/30 hover:border-[#1A1820] bg-white hover:bg-[#FFF3CD] text-[#1A1820] cursor-pointer"
              >
                <span className="text-xl leading-none">{em.emoji}</span>
                <span className="text-[8.5px] font-black mt-0.5 whitespace-nowrap">{em.nameFa}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Floating Cartoon Emote Bubble */}
      {activeEmoteBubble && (
        <div
          key={`emote-${activeEmoteBubble.seq}`}
          data-testid="hud-emote-bubble"
          className="fixed left-1/2 -translate-x-1/2 top-[28%] z-40 pointer-events-none animate-banner-pop flex flex-col items-center gap-0.5"
        >
          <div className="px-3.5 py-2 rounded-3xl border-[3px] border-[#1A1820] bg-[#FFFDF2] shadow-[0_4px_0_#1A1820] flex items-center gap-2">
            <span className="text-3xl leading-none">{activeEmoteBubble.emoji}</span>
            <div className="flex flex-col leading-tight">
              <span className="text-[10px] font-black text-[#FF4757]">{activeEmoteBubble.name}</span>
              <span className="text-xs font-black text-[#1A1820]">{activeEmoteBubble.labelFa}</span>
            </div>
          </div>
        </div>
      )}

      {/* Special MVP Entrance Animation Banner */}
      {canShowMvpEntrance && (
        <div
          data-testid="hud-mvp-entrance"
          className="fixed left-1/2 -translate-x-1/2 top-[15%] z-40 pointer-events-none animate-banner-pop"
        >
          <div className="rounded-2xl border-[3px] border-[#1A1820] bg-gradient-to-r from-[#FF4757] via-[#FFA502] to-[#FF4757] px-5 py-2 text-white shadow-[0_5px_0_#1A1820] flex items-center gap-2">
            <Flame className="w-5 h-5 fill-current text-[#FFD54F] animate-pulse shrink-0" />
            <div className="flex flex-col leading-tight text-center">
              <span className="text-[9.5px] font-black text-[#FFF3CD]">MVP آتشی ویژه</span>
              <span className="text-sm sm:text-base font-black">{playerDisplayName || 'قهرمان میدان'}</span>
            </div>
            <Award className="w-5 h-5 text-[#FFD54F] shrink-0" />
          </div>
        </div>
      )}

      {/* TOP CENTER: Thin CS2-style bar with timer, team scores, small alive-player icons */}
      <div
        className="fixed left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1 pointer-events-none"
        style={{ top: 'max(6px, env(safe-area-inset-top))' }}
      >
        <div
          dir="ltr"
          className="flex items-center gap-1.5 sm:gap-2 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg bg-[#0D1117]/75 border border-white/20 backdrop-blur-[2px]"
        >
          <AlivePips count={hud.blueAlive} colorClass="bg-[#4FC3F7]" align="right" />
          <span className="text-xs sm:text-sm font-black text-[#4FC3F7] tabular-nums min-w-[14px] text-center">
            {toFaDigits(hud.blueRounds)}
          </span>

          <div className="flex flex-col items-center px-1.5 border-x border-white/15 leading-none min-w-[54px] sm:min-w-[64px]">
            <span
              className={`text-xs sm:text-sm font-black tabular-nums whitespace-nowrap ${
                hud.bombPlanted
                  ? 'text-[#FF4757]'
                  : hud.roundPhase === 'buy'
                    ? 'text-[#2ED573]'
                    : 'text-white'
              }`}
              data-testid="hud-timer"
            >
              {hud.bombPlanted
                ? `${hud.plantedSiteId ?? 'A'} · ${toFaDigits(Math.ceil(hud.bombTimer))}`
                : formatTimeFa(hud.phaseTimer)}
            </span>
            <span className="text-[8px] font-bold text-white/60 tabular-nums mt-[1px]">
              R{toFaDigits(hud.roundNumber)}
            </span>
          </div>

          <span className="text-xs sm:text-sm font-black text-[#FF5252] tabular-nums min-w-[14px] text-center">
            {toFaDigits(hud.redRounds)}
          </span>
          <AlivePips count={hud.redAlive} colorClass="bg-[#FF5252]" align="left" />
        </div>

        {/* Single-line auto-hiding announcement banner under score bar (hidden during big round-end banner) */}
        {hud.roundBannerText && !(hud.roundPhase === 'round_end' && hud.roundEndSummary) && (
          <div
            className={`px-3 py-0.5 rounded-md text-[10px] sm:text-xs font-black text-white shadow whitespace-nowrap pointer-events-none ${
              hud.roundBannerWin ? 'bg-[#2ED573]/90' : 'bg-[#FF5252]/90'
            }`}
          >
            {hud.roundBannerText}
          </div>
        )}

        {/* Brief role indicator shown only for ~3s at round start */}
        {roleToastVisible && !hud.roundBannerText && (
          <div
            data-testid="hud-role"
            className={`px-2 py-[1px] rounded text-[9px] sm:text-[10px] font-black pointer-events-none border border-black/40 ${
              hud.playerRole === 'bomber'
                ? 'bg-[#FF9F43]/90 text-[#1A1820]'
                : 'bg-[#4FC3F7]/90 text-[#1A1820]'
            }`}
          >
            {hud.playerRole === 'bomber' ? 'نقش: بمب‌گذار' : 'نقش: خنثی‌ساز'}
            {hud.isSuddenDeath ? ' · راند سرنوشت‌ساز' : ''}
          </div>
        )}

        {/* Subtle one-line bomb carrier alert for bomber before plant */}
        {!hud.roundBannerText && hud.playerRole === 'bomber' && !hud.bombPlanted && (hud.playerHasBomb || hud.bombDropped) && (
          <div className="px-2 py-[1px] rounded bg-[#0D1117]/75 border border-[#FF5252]/70 text-[#FFD54F] text-[9px] font-black pointer-events-none whitespace-nowrap">
            {hud.playerHasBomb ? 'بمب همراه شماست' : 'بمب روی زمین افتاده'}
          </div>
        )}

        {/* Compact Buy-Phase actions */}
        {hud.roundPhase === 'buy' && (
          <div
            data-hud-interactive="true"
            className="flex items-center gap-1 pointer-events-auto"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-buy-btn"
              style={{ touchAction: 'manipulation' }}
              onClick={(e) => {
                onOpenBuy();
                e.currentTarget.blur();
              }}
              className="px-2 py-0.5 rounded-md bg-[#FFD54F]/95 border border-black/50 text-[#1A1820] text-[10px] font-black flex items-center gap-1 cursor-pointer"
            >
              <ShoppingCart className="w-3 h-3 pointer-events-none" />
              <span className="pointer-events-none">خرید</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-skip-buy-btn"
              style={{ touchAction: 'manipulation' }}
              onClick={(e) => {
                onSkipBuy();
                e.currentTarget.blur();
              }}
              className="px-2 py-0.5 rounded-md bg-[#2ED573]/95 border border-black/50 text-[#1A1820] text-[10px] font-black flex items-center gap-1 cursor-pointer"
            >
              <Play className="w-2.5 h-2.5 fill-current pointer-events-none" />
              <span className="pointer-events-none">شروع</span>
            </button>
          </div>
        )}

        {(hud.sliding || hud.crouching || hud.inspecting) && (
          <div className="px-1.5 py-[1px] rounded bg-[#0D1117]/65 text-[9px] font-black text-[#FFD54F] pointer-events-none">
            {hud.sliding ? 'اسلاید' : hud.inspecting ? 'بازرسی' : 'نشسته'}
          </div>
        )}
      </div>

      {/* TOP RIGHT (physical): Compact Kill Feed */}
      <div
        dir="ltr"
        className="fixed z-30 flex flex-col items-end gap-[3px] max-w-[190px] sm:max-w-[235px] pointer-events-none"
        style={{
          top: 'max(6px, env(safe-area-inset-top))',
          right: 'max(6px, env(safe-area-inset-right))',
        }}
      >
        {hud.killFeed.slice(0, 4).map((entry) => (
          <div
            key={entry.id}
            dir="rtl"
            className={`px-1.5 py-[2px] rounded text-[9px] sm:text-[10px] font-black flex items-center gap-1 whitespace-nowrap border ${
              entry.isPlayerKiller
                ? 'bg-[#0D1117]/80 border-[#2ED573]/80 text-[#A8FFCD]'
                : entry.isPlayerVictim
                  ? 'bg-[#2C0B0E]/85 border-[#FF5252]/80 text-[#FFB8B8]'
                  : 'bg-[#0D1117]/65 border-white/15 text-white/90'
            }`}
          >
            <span className="truncate max-w-[60px]">{entry.killer}</span>
            {entry.headshot && <HeadshotIcon className="w-3 h-3 shrink-0" />}
            <WeaponSilhouette
              subType={entry.weaponSubType}
              className="w-4 h-2 shrink-0 opacity-90"
            />
            <span className="truncate max-w-[60px]">{entry.victim}</span>
          </div>
        ))}
      </div>

      {/* Streak Banner */}
      {hud.streakBanner && !hud.roundBannerText && (
        <div
          key={hud.streakBanner.seq}
          className="fixed top-[18%] left-1/2 z-30 pointer-events-none animate-banner-pop"
          data-testid="hud-streak-banner"
        >
          <div className="rounded-xl px-4 py-1 bg-[#FFD54F]/95 border-2 border-[#1A1820] text-[#1A1820] text-base sm:text-lg font-black whitespace-nowrap">
            {hud.streakBanner.textFa}
          </div>
        </div>
      )}

      {/* Bomb Plant Progress */}
      {hud.nearBombPlantSite && hud.playerHasBomb && hud.alive && (
        <div
          className="fixed left-1/2 -translate-x-1/2 z-30 w-44 rounded-lg bg-[#0D1117]/85 border border-[#FF5252]/70 px-2.5 py-1 text-center pointer-events-none"
          style={{ bottom: 'max(66px, calc(env(safe-area-inset-bottom) + 60px))' }}
        >
          <div className="text-[10px] font-black text-[#FFD54F] mb-0.5">
            {hud.plantProgress > 0
              ? `کارگذاری (${hud.nearBombPlantSite})...`
              : `نگه‌داشتن E · سایت ${hud.nearBombPlantSite}`}
          </div>
          <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full bg-[#FF5252]" style={{ width: `${Math.round(hud.plantProgress * 100)}%` }} />
          </div>
        </div>
      )}

      {/* Bomb Defuse Progress */}
      {hud.nearBombDefuse && hud.alive && (
        <div
          className="fixed left-1/2 -translate-x-1/2 z-30 w-44 rounded-lg bg-[#0D1117]/85 border border-[#4FC3F7]/70 px-2.5 py-1 text-center pointer-events-none"
          style={{ bottom: 'max(66px, calc(env(safe-area-inset-bottom) + 60px))' }}
        >
          <div className="text-[10px] font-black text-[#4FC3F7] mb-0.5">
            {hud.defuseProgress > 0 ? 'خنثی‌سازی بمب...' : 'نگه‌داشتن E برای خنثی‌سازی'}
          </div>
          <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full bg-[#4FC3F7]" style={{ width: `${Math.round(hud.defuseProgress * 100)}%` }} />
          </div>
        </div>
      )}

      {/* Compact Kill Toast */}
      {hud.lastKill && (
        <div
          key={hud.lastKill.seq}
          className="fixed left-1/2 z-30 pointer-events-none animate-banner-pop"
          style={{ bottom: 'max(70px, calc(env(safe-area-inset-bottom) + 64px))' }}
          data-testid="hud-last-kill"
        >
          <div
            className={`rounded-lg px-2.5 py-0.5 border flex items-center gap-1.5 text-[10px] font-black whitespace-nowrap ${
              hud.lastKill.headshot
                ? 'bg-[#FFD54F]/92 border-[#1A1820] text-[#1A1820]'
                : 'bg-[#0D1117]/80 border-[#2ED573] text-[#A8FFCD]'
            }`}
          >
            {hud.lastKill.headshot && <HeadshotIcon className="w-3.5 h-3.5 shrink-0" />}
            <WeaponSilhouette subType={hud.lastKill.weaponSubType} className="w-5 h-2.5 shrink-0" />
            <span>{hud.lastKill.victim}</span>
          </div>
        </div>
      )}

      {/* BOTTOM CENTER: Slim Health, Armor, Money + transparent Ammo & Weapon Slots strips */}
      <div
        className="fixed left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-[3px] pointer-events-none max-w-[290px] sm:max-w-[380px]"
        style={{ bottom: 'max(6px, env(safe-area-inset-bottom))' }}
      >
        {hud.reloading && (
          <div className="w-28 rounded bg-[#0D1117]/75 px-1.5 py-[2px] text-center">
            <div className="h-1 rounded-full bg-white/20 overflow-hidden">
              <div className="h-full bg-[#FFD54F]" style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }} />
            </div>
          </div>
        )}

        {/* Slim Health / Armor / Money strip */}
        <div
          dir="ltr"
          className="flex items-center gap-2 sm:gap-3 px-2.5 py-[3px] rounded-md bg-[#0D1117]/60 border border-white/15 text-white text-[11px] sm:text-xs font-black tabular-nums"
        >
          <span className="inline-flex items-center gap-1" data-testid="hud-hp">
            <HeartIcon className="w-3 h-3 shrink-0" />
            <span className={hpPct < 30 ? 'text-[#FF5252]' : 'text-[#2ED573]'}>{toFaDigits(hud.hp)}</span>
          </span>
          <span className="inline-flex items-center gap-1 text-[#4FC3F7]">
            <ShieldIcon className="w-3 h-3 shrink-0" />
            <span>{toFaDigits(hud.armor)}</span>
          </span>
          <span className="text-[#FFD54F]" data-testid="hud-money">
            {formatMoneyFa(hud.money)}
          </span>
          <span className="text-white/75 text-[10px]" data-testid="hud-kills">
            K:{toFaDigits(hud.kills)}
          </span>
          {hud.hasDefuseKit && (
            <span className="px-1 rounded bg-[#FFD54F]/90 text-[#1A1820] text-[8px] font-black">کیت</span>
          )}
        </div>

        {/* Small transparent Ammo & Weapon Slots strip */}
        <div
          data-hud-interactive="true"
          className="flex items-center gap-1.5 px-2 py-[2px] rounded-md bg-[#0D1117]/45 border border-white/10 pointer-events-auto"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1 pl-1.5 border-l border-white/15 text-white" data-testid="hud-ammo">
            <WeaponSilhouette subType={activeSubType} className="w-5 h-2.5 shrink-0 opacity-90" />
            {isKnife ? (
              <span className="text-[10px] font-black text-[#2ED573]">∞</span>
            ) : (
              <span className="text-[11px] font-black tabular-nums">
                <span className={hud.mag === 0 ? 'text-[#FF5252]' : 'text-white'}>{toFaDigits(hud.mag)}</span>
                {hud.activeSlot !== 4 && (
                  <span className="text-[9px] text-white/60">/{toFaDigits(hud.reserve)}</span>
                )}
              </span>
            )}
          </div>

          <div className="flex items-center gap-[3px]">
            {hud.ownedSlots.map((s) => {
              const active = hud.activeSlot === s.slot;
              return (
                <button
                  key={s.slot}
                  type="button"
                  tabIndex={-1}
                  aria-label={`انتخاب ${s.nameFa}`}
                  disabled={hud.spectating}
                  onClick={(e) => {
                    if (!hud.spectating) onSelectSlot(s.slot);
                    e.currentTarget.blur();
                  }}
                  className={`inline-flex items-center gap-[2px] rounded px-1.5 py-[2px] text-[9px] font-black leading-none whitespace-nowrap border ${
                    hud.spectating ? 'cursor-default opacity-80' : 'cursor-pointer'
                  } ${
                    active
                      ? 'bg-[#FFD54F]/90 border-[#FFD54F] text-[#1A1820]'
                      : 'bg-white/10 border-white/15 text-white/80 hover:bg-white/20'
                  }`}
                >
                  <span className="opacity-70">{toFaDigits(s.slot)}</span>
                  <span dir="auto" className="hidden sm:inline">{s.shortFa}</span>
                  {s.slot === 4 && hud.grenades.length > 1 ? `(${toFaDigits(hud.grenades.length)})` : ''}
                </button>
              );
            })}
          </div>
        </div>

        {/* PC-only mouse lock hint (hidden on touch devices) */}
        {!hideKeyHints && !hud.pointerLocked && hud.alive && (
          <button
            type="button"
            tabIndex={-1}
            onClick={onLockPointer}
            className="hidden lg:inline-flex pointer-events-auto px-2 py-[1px] rounded bg-[#0D1117]/65 text-white/80 text-[9px] font-bold cursor-pointer"
          >
            قفل ماوس: کلیک · خرید: B · سوئیچ: Q · بازرسی: F · بمب: E
          </button>
        )}
      </div>

      {/* Merged Compact Bottom Spectator / Eliminated Panel */}
      {(hud.spectating || (!hud.alive && hud.roundPhase !== 'round_end')) && (
        <div
          data-hud-interactive="true"
          data-testid="spectator-banner"
          className="fixed left-1/2 -translate-x-1/2 z-40 pointer-events-auto flex flex-col items-center gap-1"
          style={{ bottom: 'max(62px, calc(env(safe-area-inset-bottom) + 56px))' }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="bg-[#0D1117]/88 border border-white/25 text-[#FFFDF2] rounded-xl px-3.5 py-1.5 flex flex-col items-center gap-1 shadow-lg max-w-xs text-center">
            {!hud.alive && (
              <div className="text-[10px] font-black text-[#FF5252]">در این راند حذف شدی</div>
            )}
            <div className="text-[10px] font-black text-[#FFD54F] flex items-center gap-1 flex-wrap justify-center">
              <Eye className="w-3 h-3 text-[#4FC3F7]" />
              <span>
                {hud.spectating && hud.spectatedNameFa ? `تماشا: ${hud.spectatedNameFa}` : 'در انتظار پایان راند...'}
              </span>
              {hud.spectatedHasBomb && <span className="px-1 rounded bg-[#FF5252] text-white text-[8px]">حامل بمب</span>}
              {hud.spectatedDefusing && <span className="px-1 rounded bg-[#4FC3F7] text-[#1A1820] text-[8px]">خنثی‌سازی</span>}
            </div>
            {hud.spectating && hud.spectatedNameFa && (
              <div className="text-[9px] font-bold text-[#2ED573] tabular-nums">
                HP: {toFaDigits(hud.spectatedHp)} · {hud.spectatedWeaponNameFa ?? 'کلت'}
              </div>
            )}
            {hud.spectating && (
              <div className="flex items-center gap-1.5 mt-0.5">
                <button
                  type="button"
                  data-testid="spectate-prev-btn"
                  style={{ touchAction: 'manipulation' }}
                  onClick={onPrevSpectate}
                  className="pointer-events-auto px-2.5 py-0.5 rounded-md bg-[#FFD54F] text-[#1A1820] text-[10px] font-black cursor-pointer"
                >
                  قبلی
                </button>
                <button
                  type="button"
                  data-testid="spectate-next-btn"
                  style={{ touchAction: 'manipulation' }}
                  onClick={onNextSpectate}
                  className="pointer-events-auto px-2.5 py-0.5 rounded-md bg-[#FFD54F] text-[#1A1820] text-[10px] font-black cursor-pointer"
                >
                  بعدی
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
