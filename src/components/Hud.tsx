import React from 'react';
import { Eye, ListOrdered, Pause, Play, Settings, ShoppingCart, Volume2, VolumeX } from 'lucide-react';
import { getItem } from '../game/arsenal';
import { getKnifeDef } from '../game/cosmetics';
import { formatMoneyFa, formatTimeFa, toFaDigits } from '../game/rules';
import { ActiveSlot, ArenaMapData, HudSnapshot } from '../game/types';
import { HeadshotIcon, HeartIcon, ShieldIcon, WeaponSilhouette } from './Icons';
import { Minimap } from './Minimap';

interface HudProps {
  hud: HudSnapshot;
  map: ArenaMapData | null;
  muted: boolean;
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
}

export function Hud({
  hud,
  map,
  muted,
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
}: HudProps) {
  const isKnife = hud.activeSlot === 3;
  const activeKnife = isKnife ? getKnifeDef(hud.knifeId) : null;
  const activeItem = isKnife ? null : getItem(hud.activeWeaponId);
  const activeSubType = isKnife ? 'knife' : activeItem!.subType;
  const activeShortFa = isKnife ? activeKnife!.shortFa : activeItem!.shortFa;
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const armorPct = Math.max(0, Math.min(100, hud.armor));
  const showSniperScope =
    hud.activeWeaponHasScope &&
    hud.scopeZoomLevel > 0 &&
    hud.adsBlend > 0.55 &&
    (hud.alive || (hud.spectating && Boolean(hud.spectatedNameFa)));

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
          <div className="fixed bottom-[16%] left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-[#1A1820]/80 text-[#FFD54F] text-[11px] font-black tabular-nums">
            {hud.scopeZoomLevel === 2 ? 'زوم ۲×' : 'زوم ۱×'}
          </div>
        </div>
      )}

      {/* Dynamic Crosshair + Hit Markers (always above scope vignette) */}
      {(hud.alive || (hud.spectating && Boolean(hud.spectatedNameFa))) && (
        <div
          className="fixed left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        >
          {!showSniperScope && hud.adsBlend < 0.7 && (
            <>
              <div className="w-1.5 h-1.5 rounded-full bg-[#FFFDF2] border border-[#1A1820] shadow-[0_0_2px_#1A1820]" />
              <div
                className="absolute left-1/2 -translate-x-1/2 w-[3px] h-2.5 bg-[#FFFDF2] border border-[#1A1820]"
                style={{ bottom: `${hud.crosshairSpread}px` }}
              />
              <div
                className="absolute left-1/2 -translate-x-1/2 w-[3px] h-2.5 bg-[#FFFDF2] border border-[#1A1820]"
                style={{ top: `${hud.crosshairSpread}px` }}
              />
              <div
                className="absolute top-1/2 -translate-y-1/2 h-[3px] w-2.5 bg-[#FFFDF2] border border-[#1A1820]"
                style={{ right: `${hud.crosshairSpread}px` }}
              />
              <div
                className="absolute top-1/2 -translate-y-1/2 h-[3px] w-2.5 bg-[#FFFDF2] border border-[#1A1820]"
                style={{ left: `${hud.crosshairSpread}px` }}
              />
            </>
          )}

          {hud.hitMarker.active && (
            <svg
              key={hud.hitMarker.seq}
              viewBox="0 0 40 40"
              className="absolute left-1/2 top-1/2 w-10 h-10 animate-hit-pop"
            >
              <g
                stroke={hud.hitMarker.headshot || hud.hitMarker.kill ? '#FFD54F' : '#FFFFFF'}
                strokeWidth={hud.hitMarker.headshot ? 4 : 3}
                strokeLinecap="round"
              >
                <line x1="8" y1="8" x2="15" y2="15" />
                <line x1="32" y1="8" x2="25" y2="15" />
                <line x1="8" y1="32" x2="15" y2="25" />
                <line x1="32" y1="32" x2="25" y2="25" />
              </g>
            </svg>
          )}

          {hud.damageNumberText && (
            <div
              key={hud.damageNumberSeq}
              className={`absolute left-7 -top-8 text-base font-black tabular-nums comic-outline-sm whitespace-nowrap ${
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

      {/* Top perimeter */}
      <div className="relative z-30 flex items-start justify-between safe-hud-pad sm:p-3 gap-2">
        {/* Top-right (RTL start): Minimap + HP/Armor/Cash */}
        <div className="flex items-start gap-2">
          <div className="flex flex-col items-center gap-1 shrink-0">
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
                className="w-[86px] sm:w-[112px] text-center px-1.5 py-0.5 rounded-lg bg-[#1A1820]/85 border border-[#FFD54F]/75 text-[#FFD54F] text-[9px] sm:text-[10px] font-black leading-tight truncate"
              >
                {hud.calloutFa}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-1 min-w-[126px] sm:min-w-[158px]">
            <div className="comic-box bg-[#FFFDF2]/94 rounded-xl px-2 py-1">
              <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-black text-[#1A1820] mb-0.5">
                <span className="flex items-center gap-1">
                  <HeartIcon className="w-3.5 h-3.5" />
                  سلامتی
                </span>
                <span className="tabular-nums text-xs sm:text-sm" data-testid="hud-hp">
                  {toFaDigits(hud.hp)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#2D3436] border border-[#1A1820] overflow-hidden">
                <div
                  className={`h-full transition-[width] duration-75 ${hpPct < 30 ? 'bg-[#FF3838]' : 'bg-[#2ED573]'}`}
                  style={{ width: `${hpPct}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-black text-[#1A1820] mt-1">
                <span className="flex items-center gap-1">
                  <ShieldIcon className="w-3 h-3" />
                  زره {hud.hasHelmet ? '+ کلاه' : ''}
                </span>
                <span className="tabular-nums">{toFaDigits(hud.armor)}</span>
              </div>
              <div className="h-1.5 rounded-full bg-[#2D3436] overflow-hidden mt-0.5">
                <div className="h-full bg-[#4FC3F7]" style={{ width: `${armorPct}%` }} />
              </div>
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              <div
                className="comic-box bg-[#2ED573] text-[#1A1820] rounded-lg px-2 py-0.5 text-[11px] font-black tabular-nums"
                data-testid="hud-money"
              >
                {formatMoneyFa(hud.money)}
              </div>
              <div className="comic-box bg-[#FFFDF2]/92 rounded-lg px-1.5 py-0.5 text-[10px] font-black text-[#1A1820] tabular-nums">
                کشتار: <span data-testid="hud-kills">{toFaDigits(hud.kills)}</span>
              </div>
              {hud.hasDefuseKit && (
                <div className="comic-box bg-[#FFD54F] rounded-lg px-1.5 py-0.5 text-[9px] font-black text-[#1A1820]">
                  کیت
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Top-center: CS-style 5v5 round scoreboard + phase timer + Buy Phase controls */}
        <div className="flex flex-col items-center gap-1">
          <div className="flex items-center gap-1.5 comic-box bg-[#FFFDF2]/95 rounded-2xl px-2.5 py-1">
            <div className="flex items-center gap-1 text-[#0984E3]">
              <span className="text-[10px] font-black hidden sm:inline">آبی</span>
              <span className="px-1.5 py-0.5 rounded-lg bg-[#4FC3F7] border border-[#1A1820] text-[#1A1820] text-sm font-black tabular-nums">
                {toFaDigits(hud.blueRounds)}
              </span>
            </div>

            <div className="flex flex-col items-center px-1.5 leading-none">
              <span className="text-[9px] font-black text-[#57606F] tabular-nums">
                راند {toFaDigits(hud.roundNumber)}
              </span>
              <span
                className={`text-sm sm:text-base font-black tabular-nums ${
                  hud.bombPlanted
                    ? 'text-[#FF3838]'
                    : hud.roundPhase === 'buy'
                      ? 'text-[#1E8449]'
                      : 'text-[#1A1820]'
                }`}
                data-testid="hud-timer"
              >
                {hud.bombPlanted
                  ? `بمب ${hud.plantedSiteId ?? 'A'} · ${toFaDigits(Math.ceil(hud.bombTimer))}`
                  : formatTimeFa(hud.phaseTimer)}
              </span>
            </div>

            <div className="flex items-center gap-1 text-[#C0392B]">
              <span className="px-1.5 py-0.5 rounded-lg bg-[#FF5252] border border-[#1A1820] text-white text-sm font-black tabular-nums">
                {toFaDigits(hud.redRounds)}
              </span>
              <span className="text-[10px] font-black hidden sm:inline">قرمز</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1 text-[9px] sm:text-[10px] font-black">
            <span className="px-1.5 py-0.5 rounded bg-[#4FC3F7]/90 border border-[#1A1820] text-[#1A1820] tabular-nums">
              زنده آبی: {toFaDigits(hud.blueAlive)}
            </span>
            <span
              data-testid="hud-role"
              className={`px-1.5 py-0.5 rounded border border-[#1A1820] ${
                hud.playerRole === 'bomber'
                  ? 'bg-[#FF9F43] text-[#1A1820]'
                  : 'bg-[#FFFDF2] text-[#0984E3]'
              }`}
            >
              {hud.playerRole === 'bomber' ? 'نقش: بمب‌گذار' : 'نقش: خنثی‌ساز'}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-[#FF5252]/90 border border-[#1A1820] text-white tabular-nums">
              زنده قرمز: {toFaDigits(hud.redAlive)}
            </span>
          </div>

          {(hud.isSuddenDeath || (hud.playerRole === 'bomber' && !hud.bombPlanted && (hud.playerHasBomb || hud.bombDropped || hud.bombCarrierNameFa))) && (
            <div className="flex flex-wrap items-center justify-center gap-1 text-[9px] sm:text-[10px] font-black">
              {hud.isSuddenDeath && (
                <span className="px-2 py-0.5 rounded bg-[#FFD54F] border border-[#1A1820] text-[#D63031]">
                  راند سرنوشت‌ساز ۵-۵!
                </span>
              )}
              {hud.playerRole === 'bomber' && !hud.bombPlanted && hud.playerHasBomb && (
                <span className="px-2 py-0.5 rounded bg-[#FF5252] border border-[#1A1820] text-white">
                  بمب همراه شماست (در سایت A یا B بکارید)
                </span>
              )}
              {hud.playerRole === 'bomber' && !hud.bombPlanted && !hud.playerHasBomb && hud.bombDropped && (
                <span className="px-2 py-0.5 rounded bg-[#FFD54F] border border-[#1A1820] text-[#1A1820]">
                  بمب روی زمین افتاده است!
                </span>
              )}
              {hud.playerRole === 'bomber' && !hud.bombPlanted && !hud.playerHasBomb && !hud.bombDropped && hud.bombCarrierNameFa && (
                <span className="px-2 py-0.5 rounded bg-[#FFFDF2]/90 border border-[#1A1820] text-[#1A1820]">
                  حامل بمب: {hud.bombCarrierNameFa}
                </span>
              )}
            </div>
          )}

          {hud.roundPhase === 'buy' && (
            <div
              data-hud-interactive="true"
              className="relative z-40 flex items-center gap-1.5 pointer-events-auto mt-0.5"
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
                className="pointer-events-auto comic-btn px-3 py-1.5 rounded-xl bg-[#FFD54F] text-[#1A1820] text-[11px] font-black flex items-center gap-1 cursor-pointer"
              >
                <ShoppingCart className="w-3.5 h-3.5 pointer-events-none" />
                <span className="pointer-events-none">خرید (B)</span>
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
                className="pointer-events-auto comic-btn px-3 py-1.5 rounded-xl bg-[#2ED573] text-white text-[11px] font-black flex items-center gap-1 comic-outline-sm cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current pointer-events-none" />
                <span className="pointer-events-none">شروع راند</span>
              </button>
            </div>
          )}

          {hud.sliding && (
            <div className="px-2 py-0.5 rounded-md bg-[#4FC3F7] border-2 border-[#1A1820] text-[10px] font-black text-[#1A1820]">
              اسلاید!
            </div>
          )}
          {hud.crouching && !hud.sliding && (
            <div className="px-2 py-0.5 rounded-md bg-[#FFD54F] border-2 border-[#1A1820] text-[10px] font-black text-[#1A1820]">
              نشسته
            </div>
          )}
          {hud.inspecting && (
            <div className="px-2 py-0.5 rounded-md bg-[#FFFDF2] border-2 border-[#1A1820] text-[10px] font-black text-[#1A1820]">
              بازرسی سلاح
            </div>
          )}
        </div>

        {/* Top-left (RTL end): Utility buttons + Kill feed */}
        <div className="flex flex-col items-end gap-1.5">
          <div
            data-hud-interactive="true"
            className="relative z-40 flex items-center gap-1 pointer-events-auto"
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
              className="pointer-events-auto flex comic-btn w-8 h-8 rounded-xl bg-[#FFFDF2]/95 text-[#1A1820] items-center justify-center cursor-pointer"
            >
              <Eye className="w-4 h-4 pointer-events-none" />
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
              className="pointer-events-auto comic-btn w-8 h-8 rounded-xl bg-[#FFD54F]/95 text-[#1A1820] flex items-center justify-center cursor-pointer"
            >
              <ListOrdered className="w-4 h-4 pointer-events-none" />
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
              className="pointer-events-auto comic-btn w-8 h-8 rounded-xl bg-[#4FC3F7]/95 text-[#1A1820] flex items-center justify-center cursor-pointer"
            >
              <Settings className="w-4 h-4 pointer-events-none" />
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
              className="pointer-events-auto comic-btn w-8 h-8 rounded-xl bg-[#FFFDF2]/95 text-[#1A1820] flex items-center justify-center cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 pointer-events-none" /> : <Volume2 className="w-4 h-4 pointer-events-none" />}
            </button>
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
              className="pointer-events-auto comic-btn w-8 h-8 rounded-xl bg-[#FFFDF2]/95 text-[#1A1820] flex items-center justify-center cursor-pointer"
            >
              <Pause className="w-4 h-4 pointer-events-none" />
            </button>
          </div>

          <div className="flex flex-col items-end gap-1 max-w-[260px]">
            {hud.killFeed.slice(0, 4).map((entry) => (
              <div
                key={entry.id}
                className={`px-2 py-0.5 rounded-lg border-2 border-[#1A1820] text-[10px] font-black flex items-center gap-1.5 whitespace-nowrap ${
                  entry.isPlayerKiller
                    ? 'bg-[#2ED573]/95 text-white comic-outline-sm'
                    : entry.isPlayerVictim
                      ? 'bg-[#FF5252]/95 text-white comic-outline-sm'
                      : 'bg-[#FFFDF2]/88 text-[#1A1820]'
                }`}
              >
                <span>{entry.killer}</span>
                {entry.headshot && <HeadshotIcon className="w-3.5 h-3.5 shrink-0" />}
                <WeaponSilhouette
                  subType={entry.weaponSubType}
                  className="w-5 h-2.5 shrink-0 opacity-95"
                />
                <span className="opacity-85 text-[9px]">{entry.weaponNameFa}</span>
                <span>{entry.victim}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Spectator Overlay */}
      {hud.spectating && (
        <div
          data-hud-interactive="true"
          data-testid="spectator-banner"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-40 pointer-events-auto flex flex-col items-center gap-2"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="comic-box bg-[#1A1820]/90 text-[#FFFDF2] rounded-2xl px-5 py-2.5 flex flex-col items-center gap-1.5 shadow-xl">
            <div className="text-xs font-black text-[#FFD54F] flex items-center gap-1.5 flex-wrap justify-center">
              <Eye className="w-4 h-4 text-[#4FC3F7]" />
              <span>
                {hud.spectatedNameFa ? `در حال تماشای: ${hud.spectatedNameFa}` : 'نمای کلی نقشه (هیچ هم‌تیمی زنده نیست)'}
              </span>
              {hud.spectatedHasBomb && <span className="px-1.5 py-0.5 rounded bg-[#FF5252] text-white text-[9px]">حامل بمب</span>}
              {hud.spectatedDefusing && <span className="px-1.5 py-0.5 rounded bg-[#4FC3F7] text-[#1A1820] text-[9px]">در حال خنثی‌سازی</span>}
            </div>
            {hud.spectatedNameFa && (
              <div className="text-[11px] font-bold text-[#2ED573] tabular-nums">
                سلامتی: {toFaDigits(hud.spectatedHp)}٪ · سلاح: {hud.spectatedWeaponNameFa ?? 'کلت'}
              </div>
            )}
            {hud.spectatedNameFa && (
              <div className="flex items-center gap-2 mt-1">
                <button
                  type="button"
                  data-testid="spectate-prev-btn"
                  style={{ touchAction: 'manipulation' }}
                  onClick={onPrevSpectate}
                  className="pointer-events-auto comic-btn px-4 py-1.5 rounded-xl bg-[#FFD54F] text-[#1A1820] text-xs font-black cursor-pointer"
                >
                  یار قبلی
                </button>
                <button
                  type="button"
                  data-testid="spectate-next-btn"
                  style={{ touchAction: 'manipulation' }}
                  onClick={onNextSpectate}
                  className="pointer-events-auto comic-btn px-4 py-1.5 rounded-xl bg-[#FFD54F] text-[#1A1820] text-xs font-black cursor-pointer"
                >
                  یار بعدی
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Round End Banner */}
      {hud.roundBannerText && (
        <div className="fixed top-[24%] left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <div
            className={`comic-box-lg rounded-3xl px-7 py-2.5 text-2xl sm:text-3xl font-black comic-outline whitespace-nowrap ${
              hud.roundBannerWin ? 'bg-[#2ED573] text-white' : 'bg-[#FF5252] text-white'
            }`}
          >
            {hud.roundBannerText}
          </div>
        </div>
      )}

      {/* Bomb Plant Progress */}
      {hud.nearBombPlantSite && hud.playerHasBomb && hud.alive && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-30 w-56 comic-box bg-[#FFFDF2] rounded-2xl p-2 text-center">
          <div className="text-xs font-black text-[#D63031] mb-1">
            {hud.plantProgress > 0
              ? `در حال کارگذاری بمب (سایت ${hud.nearBombPlantSite})...`
              : `برای کارگذاری در سایت ${hud.nearBombPlantSite} کلید E را نگه دار`}
          </div>
          <div className="h-2 rounded-full bg-[#2D3436] overflow-hidden">
            <div className="h-full bg-[#FF5252]" style={{ width: `${Math.round(hud.plantProgress * 100)}%` }} />
          </div>
        </div>
      )}

      {/* Bomb Defuse Progress */}
      {hud.nearBombDefuse && hud.alive && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-30 w-52 comic-box bg-[#FFFDF2] rounded-2xl p-2 text-center">
          <div className="text-xs font-black text-[#D63031] mb-1">
            {hud.defuseProgress > 0 ? 'در حال خنثی‌سازی بمب...' : 'برای خنثی‌سازی E را نگه دار'}
          </div>
          <div className="h-2 rounded-full bg-[#2D3436] overflow-hidden">
            <div className="h-full bg-[#4FC3F7]" style={{ width: `${Math.round(hud.defuseProgress * 100)}%` }} />
          </div>
        </div>
      )}

      {/* Streak Announcement Banner */}
      {hud.streakBanner && !hud.roundBannerText && (
        <div
          key={hud.streakBanner.seq}
          className="fixed top-[18%] left-1/2 z-30 pointer-events-none animate-banner-pop"
          data-testid="hud-streak-banner"
        >
          <div className="comic-box-lg rounded-2xl px-5 py-1.5 bg-[#FFD54F] text-[#1A1820] text-xl sm:text-2xl font-black whitespace-nowrap">
            {hud.streakBanner.textFa}
          </div>
        </div>
      )}

      {/* Kill Confirmation Icon + Weapon Name Toast */}
      {hud.lastKill && (
        <div
          key={hud.lastKill.seq}
          className="fixed bottom-[86px] sm:bottom-[94px] left-1/2 z-30 pointer-events-none animate-banner-pop"
          data-testid="hud-last-kill"
        >
          <div
            className={`comic-box rounded-xl px-3 py-1 flex items-center gap-2 text-xs font-black whitespace-nowrap ${
              hud.lastKill.headshot
                ? 'bg-[#FFD54F] text-[#1A1820]'
                : 'bg-[#2ED573] text-white comic-outline-sm'
            }`}
          >
            {hud.lastKill.headshot && <HeadshotIcon className="w-4 h-4 shrink-0" />}
            <WeaponSilhouette subType={hud.lastKill.weaponSubType} className="w-7 h-3.5 shrink-0" />
            <span>{hud.lastKill.weaponNameFa}</span>
            <span className="opacity-75">•</span>
            <span>{hud.lastKill.victim}</span>
          </div>
        </div>
      )}

      {/* Bottom-center: Active weapon + owned slot strip */}
      <div className="fixed safe-bottom-center left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1 max-w-[calc(100vw-24px)]">
        {hud.reloading && (
          <div className="w-36 comic-box bg-[#FFFDF2] rounded-lg px-2 py-0.5 text-center">
            <div className="h-1.5 rounded-full bg-[#2D3436] overflow-hidden">
              <div className="h-full bg-[#FFD54F]" style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }} />
            </div>
            <span className="text-[10px] font-black text-[#D63031]">در حال خشاب‌گذاری</span>
          </div>
        )}

        <div
          data-hud-interactive="true"
          className="comic-box bg-[#FFFDF2]/95 rounded-2xl px-2 py-1 flex items-center gap-1.5 sm:gap-2 pointer-events-auto"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5 pl-1.5 sm:pl-2 border-l-2 border-[#1A1820]/20">
            <WeaponSilhouette subType={activeSubType} className="w-7 h-3.5 sm:w-8 sm:h-4 shrink-0" />
            <div className="flex flex-col leading-none">
              <div className="flex items-center gap-1">
                <span className="text-[9px] font-black text-[#57606F] truncate max-w-[82px]">{activeShortFa}</span>
                {hud.equippedSkinNameFa && (
                  <span className="text-[8px] font-black px-1 py-0.2 rounded bg-[#9B59B6]/15 text-[#6C3483] truncate max-w-[68px]">
                    {hud.equippedSkinNameFa}
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-1 tabular-nums" data-testid="hud-ammo">
                {isKnife ? (
                  <span className="text-xs sm:text-sm font-black text-[#1E8449]">ضربه / ∞</span>
                ) : (
                  <>
                    <span className={`text-sm sm:text-base font-black ${hud.mag === 0 ? 'text-[#FF3838]' : 'text-[#1A1820]'}`}>
                      {toFaDigits(hud.mag)}
                    </span>
                    {hud.activeSlot !== 4 && (
                      <span className="text-[10px] font-bold text-[#57606F]">/ {toFaDigits(hud.reserve)}</span>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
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
                  className={`inline-flex items-center gap-1 rounded-lg border-2 border-[#1A1820] px-1.5 py-0.5 text-[9px] sm:text-[10px] font-black leading-none whitespace-nowrap ${
                    hud.spectating ? 'cursor-default opacity-85' : 'cursor-pointer'
                  } ${
                    active ? 'bg-[#FFD54F] text-[#1A1820]' : 'bg-[#ECF0F1] text-[#2D3436]'
                  }`}
                >
                  <span className="opacity-70">{toFaDigits(s.slot)}</span>
                  <span dir="auto">{s.shortFa}</span>
                  {s.slot === 4 && hud.grenades.length > 1 ? ` (${toFaDigits(hud.grenades.length)})` : ''}
                </button>
              );
            })}
          </div>
        </div>

        {!hud.pointerLocked && hud.alive && (
          <button
            type="button"
            tabIndex={-1}
            onClick={onLockPointer}
            className="hidden lg:inline-flex pointer-events-auto px-2.5 py-0.5 rounded-lg bg-[#1A1820]/75 text-[#FFFDF2] text-[10px] font-bold cursor-pointer"
          >
            قفل ماوس: کلیک · خرید: B · چاقو: 3 · سوئیچ: Q · بازرسی: I · کاشت/خنثی: E
          </button>
        )}
      </div>

      {/* Waiting for next round overlay when eliminated */}
      {!hud.alive && hud.roundPhase !== 'round_end' && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <div className="comic-box bg-[#1A1820]/85 text-[#FFFDF2] rounded-2xl px-5 py-2 text-center">
            <div className="text-sm font-black text-[#FF5252]">در این راند حذف شدی</div>
            <div className="text-[11px] font-bold text-[#FFD54F]">تا پایان راند منتظر بمان...</div>
          </div>
        </div>
      )}
    </div>
  );
}
