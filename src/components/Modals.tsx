import React, { useMemo, useState } from 'react';
import { Award, BadgeCheck, Check, Flame, Map, Maximize2, Minimize2, RotateCcw, Star, X } from 'lucide-react';
import { ArsenalItem, CATEGORY_META, getByCategory, getItem, WeaponCategory } from '../game/arsenal';
import { MAP_LIST } from '../game/map';
import { formatCoinsFa, formatMoneyFa, toFaDigits } from '../game/rules';
import { computePlayerRank, loadSubscriptionPerks } from '../game/subscriptionPerks';
import {
  BotDifficulty,
  DIFFICULTY_META,
  GameSettings,
  HudSnapshot,
  MapId,
  ProfileStats,
  QualityLevel,
} from '../game/types';
import { PookehIcon, WeaponSilhouette } from './Icons';
import { WeaponPreview3D } from './WeaponPreview3D';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

export function SettingsModal({ settings, onChange, onClose }: SettingsModalProps) {
  const update = <K extends keyof GameSettings>(key: K, val: GameSettings[K]) => {
    onChange({ ...settings, [key]: val });
  };

  const updateTouch = <K extends keyof GameSettings['touchLayout']>(
    key: K,
    val: GameSettings['touchLayout'][K],
  ) => {
    onChange({ ...settings, touchLayout: { ...settings.touchLayout, [key]: val } });
  };

  const qualities: { id: QualityLevel; label: string }[] = [
    { id: 'low', label: 'کم' },
    { id: 'medium', label: 'متوسط' },
    { id: 'high', label: 'بالا' },
  ];

  const touchOpts: { id: GameSettings['showTouchControls']; label: string }[] = [
    { id: 'auto', label: 'خودکار' },
    { id: 'on', label: 'روشن' },
    { id: 'off', label: 'خاموش' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1820]/65 p-3">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="تنظیمات"
        className="comic-box-lg bg-[#FFFDF2] rounded-3xl w-full max-w-md max-h-[92vh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3 bg-[#2D3436] text-[#FFFDF2] border-b-[3px] border-[#1A1820]">
          <h2 className="text-xl font-black text-[#4FC3F7]">تنظیمات</h2>
          <button
            type="button"
            aria-label="بستن"
            onClick={onClose}
            className="comic-btn w-8 h-8 rounded-xl bg-[#FF5252] text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="modal-scroll overflow-y-auto p-4 sm:p-5 flex flex-col gap-3.5 text-sm font-black text-[#1A1820]">
          {/* Sensitivity */}
          <label className="flex flex-col gap-1">
            <div className="flex justify-between">
              <span>حساسیت نشونه‌گیری</span>
              <span className="tabular-nums text-[#1E88E5]">{toFaDigits(settings.sensitivity.toFixed(2))}</span>
            </div>
            <input
              type="range"
              min="0.25"
              max="3"
              step="0.05"
              value={settings.sensitivity}
              onChange={(e) => update('sensitivity', parseFloat(e.target.value))}
              className="accent-[#FF5252] w-full"
            />
          </label>

          {/* ADS & Scope Sensitivity */}
          <label className="flex flex-col gap-1">
            <div className="flex justify-between">
              <span>حساسیت ADS و اسکوپ</span>
              <span className="tabular-nums text-[#1E88E5]">{toFaDigits(settings.scopeSensitivity.toFixed(2))}</span>
            </div>
            <input
              type="range"
              min="0.15"
              max="2.5"
              step="0.05"
              value={settings.scopeSensitivity}
              onChange={(e) => update('scopeSensitivity', parseFloat(e.target.value))}
              className="accent-[#FFD54F] w-full"
            />
          </label>

          {/* Aim Assist */}
          <div className="flex items-center justify-between">
            <span>کمک هدف‌گیری لمسی</span>
            <button
              type="button"
              onClick={() => update('aimAssist', !settings.aimAssist)}
              className={`comic-btn px-4 py-1.5 rounded-xl text-xs font-black cursor-pointer ${
                settings.aimAssist ? 'bg-[#2ED573] text-white comic-outline-sm' : 'bg-[#ECEFF1] text-[#2D3436]'
              }`}
            >
              {settings.aimAssist ? 'روشن' : 'خاموش'}
            </button>
          </div>

          {/* Quality */}
          <div className="flex items-center justify-between gap-2">
            <span>کیفیت گرافیک</span>
            <div className="flex gap-1.5">
              {qualities.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => update('quality', q.id)}
                  className={`comic-btn px-3 py-1 rounded-xl text-xs font-black cursor-pointer ${
                    settings.quality === q.id ? 'bg-[#FFD54F] text-[#1A1820]' : 'bg-[#ECEFF1] text-[#2D3436]'
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          {/* Touch Controls Mode */}
          <div className="flex items-center justify-between gap-2">
            <span>کنترل لمسی</span>
            <div className="flex gap-1.5">
              {touchOpts.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => update('showTouchControls', t.id)}
                  className={`comic-btn px-2.5 py-1 rounded-xl text-xs font-black cursor-pointer ${
                    settings.showTouchControls === t.id ? 'bg-[#4FC3F7] text-[#1A1820]' : 'bg-[#ECEFF1] text-[#2D3436]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Touch Debug Toggle */}
          <div className="flex items-center justify-between">
            <span>دیباگ لمسی (نمایش نقاط لمس)</span>
            <button
              type="button"
              onClick={() => update('showTouchDebug', !settings.showTouchDebug)}
              className={`comic-btn px-4 py-1.5 rounded-xl text-xs font-black cursor-pointer ${
                settings.showTouchDebug ? 'bg-[#9B59B6] text-white comic-outline-sm' : 'bg-[#ECEFF1] text-[#2D3436]'
              }`}
            >
              {settings.showTouchDebug ? 'روشن' : 'خاموش'}
            </button>
          </div>

          {/* Touch Button Size & Position */}
          <div className="rounded-2xl border-2 border-[#1A1820]/25 bg-[#F5F0E1] p-3 flex flex-col gap-2.5 text-xs">
            <div className="text-[12px] font-black text-[#2D3436]">اندازه و جای دکمه‌های لمسی</div>

            <label className="flex flex-col gap-0.5">
              <div className="flex justify-between">
                <span>اندازه دکمه‌ها</span>
                <span className="tabular-nums text-[#1E88E5]">{toFaDigits(Math.round(settings.touchLayout.buttonScale * 100))}٪</span>
              </div>
              <input
                type="range"
                min="0.75"
                max="1.35"
                step="0.05"
                value={settings.touchLayout.buttonScale}
                onChange={(e) => updateTouch('buttonScale', parseFloat(e.target.value))}
                className="accent-[#4FC3F7] w-full"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-0.5">
                <div className="flex justify-between">
                  <span>فاصله شلیک از راست</span>
                  <span className="tabular-nums">{toFaDigits(settings.touchLayout.fireOffsetX)}</span>
                </div>
                <input
                  type="range"
                  min="4"
                  max="80"
                  step="2"
                  value={settings.touchLayout.fireOffsetX}
                  onChange={(e) => updateTouch('fireOffsetX', parseFloat(e.target.value))}
                  className="accent-[#FF5252] w-full"
                />
              </label>

              <label className="flex flex-col gap-0.5">
                <div className="flex justify-between">
                  <span>فاصله شلیک از پایین</span>
                  <span className="tabular-nums">{toFaDigits(settings.touchLayout.fireOffsetY)}</span>
                </div>
                <input
                  type="range"
                  min="4"
                  max="90"
                  step="2"
                  value={settings.touchLayout.fireOffsetY}
                  onChange={(e) => updateTouch('fireOffsetY', parseFloat(e.target.value))}
                  className="accent-[#FF5252] w-full"
                />
              </label>

              <label className="flex flex-col gap-0.5">
                <div className="flex justify-between">
                  <span>فاصله جوی‌استیک از چپ</span>
                  <span className="tabular-nums">{toFaDigits(settings.touchLayout.stickOffsetX)}</span>
                </div>
                <input
                  type="range"
                  min="4"
                  max="80"
                  step="2"
                  value={settings.touchLayout.stickOffsetX}
                  onChange={(e) => updateTouch('stickOffsetX', parseFloat(e.target.value))}
                  className="accent-[#2ED573] w-full"
                />
              </label>

              <label className="flex flex-col gap-0.5">
                <div className="flex justify-between">
                  <span>فاصله جوی‌استیک از پایین</span>
                  <span className="tabular-nums">{toFaDigits(settings.touchLayout.stickOffsetY)}</span>
                </div>
                <input
                  type="range"
                  min="4"
                  max="90"
                  step="2"
                  value={settings.touchLayout.stickOffsetY}
                  onChange={(e) => updateTouch('stickOffsetY', parseFloat(e.target.value))}
                  className="accent-[#2ED573] w-full"
                />
              </label>
            </div>
          </div>

          {/* Sound */}
          <div className="flex items-center justify-between">
            <span>صدای بازی</span>
            <button
              type="button"
              onClick={() => update('muted', !settings.muted)}
              className={`comic-btn px-4 py-1.5 rounded-xl text-xs font-black cursor-pointer ${
                !settings.muted ? 'bg-[#2ED573] text-white comic-outline-sm' : 'bg-[#FF5252] text-white comic-outline-sm'
              }`}
            >
              {settings.muted ? 'بی‌صدا' : 'روشن'}
            </button>
          </div>

          {/* Desktop Key Bindings */}
          <div
            data-testid="settings-keybindings"
            className="rounded-2xl border-2 border-[#1A1820]/25 bg-[#F5F0E1] p-3 flex flex-col gap-2 text-xs"
          >
            <div className="text-[12px] font-black text-[#2D3436]">کلیدهای کنترل دسکتاپ</div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
              {[
                { key: 'WASD', label: 'حرکت' },
                { key: 'Space', label: 'پرش' },
                { key: 'Shift', label: 'دویدن' },
                { key: 'C / Ctrl', label: 'نشستن و اسلاید' },
                { key: 'کلیک چپ', label: 'شلیک / ضربه' },
                { key: 'کلیک راست', label: 'نشونه‌گیری / اسکوپ' },
                { key: 'R', label: 'تعویض خشاب' },
                { key: 'F', label: 'بازرسی سلاح' },
                { key: 'E', label: 'کارگذاری / خنثی بمب' },
                { key: 'Q', label: 'سلاح قبلی' },
                { key: '۱ تا ۵', label: 'انتخاب سلاح' },
                { key: 'B', label: 'منوی خرید' },
                { key: 'Tab', label: 'جدول امتیازات' },
                { key: 'Esc / P', label: 'توقف بازی' },
              ].map((b) => (
                <div
                  key={b.key}
                  className="flex items-center justify-between gap-1.5 border-b border-[#1A1820]/10 pb-1"
                >
                  <span className="font-bold text-[#2D3436] truncate">{b.label}</span>
                  <kbd
                    dir="ltr"
                    className="px-1.5 py-0.5 rounded-md bg-[#FFFDF2] border border-[#1A1820]/30 text-[10px] font-black text-[#1A1820] shrink-0 whitespace-nowrap"
                  >
                    {b.key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="px-4 sm:px-5 pb-4 pt-2 border-t-2 border-[#1A1820]/15">
          <button
            type="button"
            onClick={onClose}
            className="comic-btn w-full py-2.5 rounded-2xl bg-[#2ED573] text-white text-base font-black comic-outline-sm cursor-pointer"
          >
            تأیید و بستن
          </button>
        </div>
      </div>
    </div>
  );
}

interface MapDifficultyModalProps {
  mapId: MapId;
  difficulty: BotDifficulty;
  onSelectMap: (id: MapId) => void;
  onSelectDifficulty: (d: BotDifficulty) => void;
  onStart: () => void;
  onClose: () => void;
}

function MapCardPreview({ id }: { id: MapId }) {
  if (id === 'nightport') {
    return (
      <svg viewBox="0 0 160 82" className="w-full h-16 sm:h-[72px] rounded-xl border-2 border-[#1A1820] block" aria-hidden="true">
        <defs>
          <linearGradient id="npSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#09132B" />
            <stop offset="65%" stopColor="#16294A" />
            <stop offset="100%" stopColor="#1F3B63" />
          </linearGradient>
        </defs>
        <rect width="160" height="82" fill="url(#npSky)" />
        <rect y="55" width="160" height="12" fill="#0E2A4A" />
        <rect y="64" width="160" height="18" fill="#232D3F" />
        <circle cx="132" cy="18" r="9" fill="#E2F0FF" opacity="0.95" />
        <circle cx="132" cy="18" r="14" fill="#7DD3FC" opacity="0.18" />
        {/* Crane silhouette */}
        <path d="M52 64 V20 L86 24 M52 26 H98 L94 31 H52" stroke="#F59E0B" strokeWidth="2.4" fill="none" />
        <line x1="88" y1="24" x2="88" y2="42" stroke="#FCD34D" strokeWidth="1" />
        {/* Cargo Ship */}
        <path d="M100 58 H152 L148 48 H104 Z" fill="#334155" stroke="#0F172A" strokeWidth="1.2" />
        <rect x="130" y="34" width="14" height="14" fill="#1E293B" stroke="#38BDF8" strokeWidth="0.9" />
        {/* Containers & Neon */}
        <rect x="12" y="46" width="24" height="18" fill="#EA580C" stroke="#0F172A" strokeWidth="1.2" />
        <rect x="20" y="35" width="22" height="11" fill="#0284C7" stroke="#0F172A" strokeWidth="1.2" />
        <rect x="58" y="56" width="20" height="8" rx="1" fill="#0EA5E9" opacity="0.9" />
        <circle cx="48" cy="64" r="2.2" fill="#FDE047" />
        <circle cx="92" cy="64" r="2.2" fill="#38BDF8" />
        <rect x="14" y="68" width="18" height="2" fill="#FF6B2B" opacity="0.85" />
        <rect x="108" y="67" width="24" height="2" fill="#38BDF8" opacity="0.8" />
      </svg>
    );
  }
  if (id === 'karvansara') {
    return (
      <svg viewBox="0 0 160 82" className="w-full h-16 sm:h-[72px] rounded-xl border-2 border-[#1A1820] block" aria-hidden="true">
        <defs>
          <linearGradient id="kvSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#D97236" />
            <stop offset="65%" stopColor="#F2B866" />
            <stop offset="100%" stopColor="#E6C287" />
          </linearGradient>
        </defs>
        <rect width="160" height="82" fill="url(#kvSky)" />
        <rect y="52" width="160" height="30" fill="#D5A664" />
        <rect x="20" y="28" width="120" height="28" rx="2" fill="#B87E43" stroke="#5A3918" strokeWidth="1.5" />
        <rect x="64" y="14" width="18" height="34" fill="#A96E35" stroke="#5A3918" strokeWidth="1.2" />
        <path d="M40 56 V40 A9 9 0 0 1 58 40 V56 Z" fill="#4E3118" />
        <path d="M71 56 V38 A10 10 0 0 1 91 38 V56 Z" fill="#3B2511" />
        <path d="M102 56 V40 A9 9 0 0 1 120 40 V56 Z" fill="#4E3118" />
        <circle cx="80" cy="65" r="7" fill="#2E8B99" stroke="#F4DFBA" strokeWidth="2" />
        <circle cx="128" cy="24" r="10" fill="#FFE082" opacity="0.9" />
      </svg>
    );
  }
  if (id === 'harbor') {
    return (
      <svg viewBox="0 0 160 82" className="w-full h-16 sm:h-[72px] rounded-xl border-2 border-[#1A1820] block" aria-hidden="true">
        <rect width="160" height="82" fill="#5BC8FA" />
        <rect y="48" width="160" height="14" fill="#0984E3" />
        <rect y="58" width="160" height="24" fill="#E8D5B0" />
        <rect x="16" y="34" width="38" height="24" fill="#E55039" stroke="#1A1820" strokeWidth="1.5" />
        <rect x="104" y="30" width="40" height="28" fill="#2EC4B6" stroke="#1A1820" strokeWidth="1.5" />
        <rect x="54" y="42" width="52" height="7" fill="#2E8B99" stroke="#1A1820" strokeWidth="1.2" />
        <rect x="64" y="49" width="6" height="16" fill="#3B4252" />
        <rect x="90" y="49" width="6" height="16" fill="#3B4252" />
        <circle cx="32" cy="18" r="8" fill="#FFF176" />
      </svg>
    );
  }
  if (id === 'desert') {
    return (
      <svg viewBox="0 0 160 82" className="w-full h-16 sm:h-[72px] rounded-xl border-2 border-[#1A1820] block" aria-hidden="true">
        <rect width="160" height="82" fill="#F6C88B" />
        <path d="M0 54 Q40 42 80 54 T160 52 V82 H0 Z" fill="#E2A45A" />
        <rect x="18" y="30" width="44" height="30" fill="#F3D9B1" stroke="#8C5D2F" strokeWidth="1.5" />
        <rect x="98" y="26" width="46" height="34" fill="#E7C291" stroke="#8C5D2F" strokeWidth="1.5" />
        <path d="M62 60 V36 Q80 22 98 36 V60 Z" fill="#C98842" stroke="#8C5D2F" strokeWidth="1.5" />
        <path d="M69 60 V43 Q80 34 91 43 V60 Z" fill="#63401F" />
        <circle cx="128" cy="16" r="8" fill="#FFF59D" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 160 82" className="w-full h-16 sm:h-[72px] rounded-xl border-2 border-[#1A1820] block" aria-hidden="true">
      <rect width="160" height="82" fill="#90A4AE" />
      <rect y="54" width="160" height="28" fill="#607D8B" />
      <rect x="14" y="22" width="28" height="36" rx="4" fill="#CFD8DC" stroke="#263238" strokeWidth="1.5" />
      <rect x="46" y="28" width="28" height="30" rx="4" fill="#B0BEC5" stroke="#263238" strokeWidth="1.5" />
      <rect x="86" y="38" width="60" height="20" fill="#455A64" stroke="#263238" strokeWidth="1.5" />
      <rect x="92" y="42" width="14" height="10" fill="#FF9F43" />
      <rect x="112" y="42" width="14" height="10" fill="#FFD54F" />
      <rect x="74" y="18" width="68" height="5" fill="#37474F" />
    </svg>
  );
}

export function MapDifficultyModal({
  mapId,
  difficulty,
  onSelectMap,
  onSelectDifficulty,
  onStart,
  onClose,
}: MapDifficultyModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1820]/72 p-2.5 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="شروع بازی — انتخاب نقشه و سختی"
        className="comic-box-lg bg-[#FFFDF2] rounded-3xl w-full max-w-2xl max-h-[94dvh] flex flex-col overflow-hidden"
      >
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-5 py-2.5 bg-[#2D3436] text-[#FFFDF2] border-b-[3px] border-[#1A1820]">
          <div className="flex items-center gap-2">
            <Map className="w-5 h-5 text-[#FFD54F]" />
            <h2 className="text-base sm:text-lg font-black">شروع بازی</h2>
          </div>
          <button
            type="button"
            aria-label="بستن"
            onClick={onClose}
            className="comic-btn w-8 h-8 rounded-xl bg-[#FF5252] text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="modal-scroll overflow-y-auto p-3 sm:p-4 flex flex-col gap-3">
          <div>
            <div className="text-xs font-black text-[#57606F] mb-1.5">انتخاب نقشه</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {MAP_LIST.map((m) => {
                const active = m.id === mapId;
                return (
                  <button
                    key={m.id}
                    type="button"
                    data-map-id={m.id}
                    onClick={() => onSelectMap(m.id)}
                    className={`comic-btn relative text-right rounded-2xl p-1.5 flex flex-col gap-1 cursor-pointer ${
                      active ? 'bg-[#FFD54F] text-[#1A1820]' : 'bg-white text-[#1A1820] hover:bg-[#FFF8E1]'
                    }`}
                  >
                    <MapCardPreview id={m.id} />
                    <div className="flex items-center justify-between gap-1 px-0.5">
                      <span className="text-xs font-black truncate">{m.nameFa}</span>
                      {active && (
                        <span className="w-4 h-4 rounded-full bg-[#2ED573] border border-[#1A1820] text-white flex items-center justify-center shrink-0">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-black text-[#57606F] mb-1.5">سختی ربات‌ها</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {DIFFICULTY_META.map((d) => {
                const active = d.id === difficulty;
                return (
                  <button
                    key={d.id}
                    type="button"
                    data-difficulty-id={d.id}
                    onClick={() => onSelectDifficulty(d.id)}
                    className={`comic-btn rounded-2xl py-2 px-2 text-center cursor-pointer ${
                      active ? 'bg-[#4FC3F7] text-[#1A1820]' : 'bg-white text-[#1A1820] hover:bg-[#E1F5FE]'
                    }`}
                  >
                    <div className="text-xs sm:text-sm font-black">{d.labelFa}</div>
                    <div className="text-[9px] sm:text-[10px] font-bold text-[#2D3436] mt-0.5 leading-tight line-clamp-1">
                      {d.descFa}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            data-start="true"
            data-testid="btn-confirm-start"
            onClick={onStart}
            className="comic-btn w-full py-2.5 sm:py-3 rounded-2xl bg-[#2ED573] hover:bg-[#3BE682] text-white text-lg sm:text-xl font-black comic-outline cursor-pointer mt-0.5"
          >
            استارت
          </button>
        </div>
      </div>
    </div>
  );
}

interface LoadoutModalProps {
  favoriteId: string;
  onSelectFavorite: (id: string) => void;
  onClose: () => void;
}

export function LoadoutModal({ favoriteId, onSelectFavorite, onClose }: LoadoutModalProps) {
  const [category, setCategory] = useState<WeaponCategory>('rifle');
  const [selectedId, setSelectedId] = useState<string>(favoriteId || 'ak47');

  const items = useMemo(() => getByCategory(category), [category]);
  const selected: ArsenalItem = useMemo(
    () => items.find((i) => i.id === selectedId) ?? items[0],
    [items, selectedId],
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1820]/70 p-2 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="تجهیزات من"
        className="comic-box-lg bg-[#FFFDF2] rounded-3xl w-full max-w-5xl max-h-[95vh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#2D3436] text-[#FFFDF2] border-b-[3px] border-[#1A1820]">
          <h2 className="text-lg sm:text-xl font-black text-[#FFD54F]">زرادخانه و تجهیزات (۴۴ مورد)</h2>
          <button
            type="button"
            aria-label="بستن"
            onClick={onClose}
            className="comic-btn w-8 h-8 rounded-xl bg-[#FF5252] text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 px-3 py-2 bg-[#EFE9D8] border-b-2 border-[#1A1820]/25 overflow-x-auto">
          {CATEGORY_META.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setCategory(c.id);
                const list = getByCategory(c.id);
                if (list.length > 0) setSelectedId(list[0].id);
              }}
              className={`comic-btn px-3 py-1 rounded-xl text-xs font-black whitespace-nowrap cursor-pointer ${
                category === c.id ? 'bg-[#4FC3F7] text-[#1A1820]' : 'bg-[#FFFDF2] text-[#2D3436]'
              }`}
            >
              {c.labelFa} ({toFaDigits(c.count)})
            </button>
          ))}
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-[1.2fr_1fr] gap-2.5 p-3 overflow-hidden">
          <div className="modal-scroll overflow-y-auto grid grid-cols-2 lg:grid-cols-3 gap-1.5 content-start">
            {items.map((item) => {
              const active = selected.id === item.id;
              const isFav = item.id === favoriteId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`text-right rounded-2xl border-[2.5px] p-2 flex flex-col gap-1 cursor-pointer ${
                    active
                      ? 'bg-[#FFD54F] border-[#1A1820] shadow-[2px_2px_0_#1A1820]'
                      : 'bg-white border-[#1A1820]/60 hover:border-[#1A1820]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <WeaponSilhouette subType={item.subType} className="w-8 h-4" />
                    {isFav && <Star className="w-3.5 h-3.5 fill-[#FF9F43] text-[#1A1820]" />}
                  </div>
                  <div className="text-[11px] font-black text-[#1A1820] truncate">{item.shortFa}</div>
                  <div className="text-[9px] font-bold text-[#57606F] truncate" dir="ltr">{item.codeName}</div>
                </button>
              );
            })}
          </div>

          <div className="modal-scroll overflow-y-auto bg-[#F5F0E1] rounded-2xl border-2 border-[#1A1820] p-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-base font-black text-[#1A1820]">{selected.nameFa}</div>
                <div className="text-[11px] font-bold text-[#57606F]" dir="ltr">{selected.codeName}</div>
              </div>
              <div className="text-sm font-black text-[#1E8449] tabular-nums">{formatMoneyFa(selected.price)}</div>
            </div>

            <WeaponPreview3D item={selected} className="w-full h-36 sm:h-44 shrink-0" />

            <div className="grid grid-cols-3 gap-1.5 text-center text-[10px] font-black">
              <div className="bg-white rounded-xl border border-[#1A1820]/30 p-1.5">
                <div className="text-[#57606F]">آسیب</div>
                <div className="text-sm text-[#FF5252] tabular-nums">{toFaDigits(selected.bodyDamage)}</div>
              </div>
              <div className="bg-white rounded-xl border border-[#1A1820]/30 p-1.5">
                <div className="text-[#57606F]">هدشات</div>
                <div className="text-sm text-[#F39C12] tabular-nums">{toFaDigits(selected.headDamage)}</div>
              </div>
              <div className="bg-white rounded-xl border border-[#1A1820]/30 p-1.5">
                <div className="text-[#57606F]">خشاب</div>
                <div className="text-sm text-[#1E88E5] tabular-nums">{toFaDigits(selected.magSize)}</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectFavorite(selected.id)}
              className={`comic-btn mt-auto w-full py-2 rounded-2xl text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                selected.id === favoriteId
                  ? 'bg-[#2ED573] text-white comic-outline-sm'
                  : 'bg-[#FFD54F] text-[#1A1820]'
              }`}
            >
              <Star className="w-4 h-4 fill-current" />
              <span>{selected.id === favoriteId ? 'سلاح محبوب شما' : 'انتخاب به عنوان سلاح محبوب'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ProfileModalProps {
  profile: ProfileStats;
  favoriteLoadoutId: string;
  isSubscribed?: boolean;
  isVerified?: boolean;
  displayName?: string;
  onReset: () => void;
  onClose: () => void;
}

export function ProfileModal({
  profile,
  favoriteLoadoutId,
  isSubscribed = false,
  isVerified = false,
  displayName = 'بازیکن',
  onReset,
  onClose,
}: ProfileModalProps) {
  const kd = profile.deaths > 0 ? (profile.kills / profile.deaths).toFixed(2) : profile.kills.toFixed(2);
  const acc = profile.shotsFired > 0 ? Math.round((profile.shotsHit / profile.shotsFired) * 100) : 0;
  const hsPct = profile.kills > 0 ? Math.round((profile.headshots / profile.kills) * 100) : 0;
  const winRate = profile.matchesPlayed > 0 ? Math.round((profile.matchesWon / profile.matchesPlayed) * 100) : 0;
  const sortedWeapons = Object.entries(profile.killsByWeapon).sort((a, b) => b[1] - a[1]);
  const topWeaponEntry = sortedWeapons[0];
  const topWeapon = topWeaponEntry ? getItem(topWeaponEntry[0]) : getItem(favoriteLoadoutId);
  const subPerks = loadSubscriptionPerks();
  const showVipFrame = Boolean(isSubscribed && subPerks.gradientName);
  const showFireTick = Boolean(isSubscribed && subPerks.fireTick);
  const showDetailedStats = Boolean(isSubscribed && subPerks.detailedStatsEnabled);
  const rank = computePlayerRank(profile);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1820]/68 p-3">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="آمار و پروفایل"
        className={`comic-box-lg bg-[#FFFDF2] rounded-3xl w-full max-w-md max-h-[92vh] flex flex-col overflow-hidden ${
          showVipFrame ? 'ring-4 ring-[#FF6B6B] border-[#FFA502]' : ''
        }`}
      >
        <div
          className={`flex items-center justify-between px-5 py-3 text-[#FFFDF2] border-b-[3px] border-[#1A1820] ${
            showVipFrame
              ? 'bg-gradient-to-r from-[#FF4757] via-[#FFA502] to-[#FF4757]'
              : 'bg-[#2D3436]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Award className="w-5 h-5 text-[#FFD54F] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-lg font-black inline-flex items-center gap-1 truncate">
                <span className={showVipFrame ? 'text-white drop-shadow' : ''}>{displayName}</span>
                {isVerified && (
                  <span title="حساب تاییدشده (ادمین)" className="inline-flex">
                    <BadgeCheck className="w-4 h-4 text-[#0EA5E9]" />
                  </span>
                )}
                {showFireTick && (
                  <span title="اشتراک آتشی ویژه" className="inline-flex">
                    <Flame className="w-4 h-4 fill-current text-[#FFD54F] animate-pulse" />
                  </span>
                )}
              </h2>
              <div className="text-[10px] font-black text-white/90">
                رتبه: {rank.titleFa} · سطح {toFaDigits(rank.level)} · {toFaDigits(rank.xp)} XP
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label="بستن"
            onClick={onClose}
            className="comic-btn w-8 h-8 rounded-xl bg-[#FF5252] text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="modal-scroll overflow-y-auto p-4 sm:p-5 flex flex-col gap-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-center font-black">
            <div className="comic-box bg-[#E3F2FD] rounded-2xl p-2.5">
              <div className="text-[10px] text-[#57606F]">مسابقات</div>
              <div className="text-xl tabular-nums">{toFaDigits(profile.matchesPlayed)}</div>
            </div>
            <div className="comic-box bg-[#E8F5E9] rounded-2xl p-2.5">
              <div className="text-[10px] text-[#57606F]">پیروزی ({toFaDigits(winRate)}٪)</div>
              <div className="text-xl text-[#1E8449] tabular-nums">{toFaDigits(profile.matchesWon)}</div>
            </div>
            <div className="comic-box bg-[#FFF3E0] rounded-2xl p-2.5">
              <div className="text-[10px] text-[#57606F]">راند برده</div>
              <div className="text-xl tabular-nums">{toFaDigits(profile.roundsWon)}</div>
            </div>
            <div className="comic-box bg-[#FFEBEE] rounded-2xl p-2.5">
              <div className="text-[10px] text-[#57606F]">نسبت K/D</div>
              <div className="text-xl text-[#D63031] tabular-nums">{toFaDigits(kd)}</div>
            </div>
            <div className="comic-box bg-[#FFFDE7] rounded-2xl p-2.5">
              <div className="text-[10px] text-[#57606F]">دقت تیر</div>
              <div className="text-xl tabular-nums">{toFaDigits(acc)}٪</div>
            </div>
            <div className="comic-box bg-[#F3E5F5] rounded-2xl p-2.5">
              <div className="text-[10px] text-[#57606F]">هدشات ({toFaDigits(hsPct)}٪)</div>
              <div className="text-xl tabular-nums">{toFaDigits(profile.headshots)}</div>
            </div>
          </div>

          <div className="comic-box bg-white rounded-2xl p-3 flex items-center justify-between text-sm font-black">
            <div>
              <div className="text-[10px] text-[#57606F]">سلاح برتر</div>
              <div>{topWeapon.nameFa}</div>
            </div>
            <WeaponSilhouette subType={topWeapon.subType} className="w-12 h-6" />
          </div>

          {showDetailedStats && sortedWeapons.length > 0 && (
            <div className="comic-box bg-white rounded-2xl p-3 flex flex-col gap-1.5">
              <div className="text-[11px] font-black text-[#FF4757] flex items-center gap-1">
                <Flame className="w-3.5 h-3.5 fill-current" />
                <span>آمار تفکیکی سلاح‌ها (ویژه)</span>
              </div>
              {sortedWeapons.slice(0, 5).map(([wId, count]) => (
                <div key={wId} className="flex items-center justify-between text-xs font-black text-[#2D3436] border-t border-[#1A1820]/10 pt-1">
                  <span>{getItem(wId).shortFa}</span>
                  <span className="tabular-nums text-[#D63031]">{toFaDigits(count)} کشتار</span>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 text-sm font-black">
            <div className="comic-box bg-[#E8F5E9] rounded-2xl px-3 py-2 flex items-center justify-between">
              <span className="text-xs">درآمد کل</span>
              <span className="text-[#1E8449] tabular-nums">{formatMoneyFa(profile.moneyEarned)}</span>
            </div>
            <div className="comic-box bg-[#FFF8E1] rounded-2xl px-3 py-2 flex items-center justify-between">
              <span className="text-xs flex items-center gap-1">
                <PookehIcon className="w-3.5 h-3.5 shrink-0" />
                پوکه
              </span>
              <span className="text-[#B7791F] tabular-nums">{formatCoinsFa(profile.coins)}</span>
            </div>
          </div>

          <div className="flex gap-2 mt-1">
            <button
              type="button"
              onClick={onReset}
              className="comic-btn px-3 py-2 rounded-2xl bg-[#FFEBEE] text-[#D63031] text-xs font-black flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>بازنشانی</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="comic-btn flex-1 py-2 rounded-2xl bg-[#2ED573] text-white text-base font-black comic-outline-sm cursor-pointer"
            >
              بستن
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ScoreboardOverlayProps {
  hud: HudSnapshot;
  isSubscribed?: boolean;
  isVerified?: boolean;
  onClose?: () => void;
  title?: string;
}

export function ScoreboardTable({ hud, isSubscribed, isVerified, onClose, title = 'جدول امتیازات' }: ScoreboardOverlayProps) {
  const [selectedCard, setSelectedCard] = useState<HudSnapshot['scoreboard'][number] | null>(null);
  const subPerks = loadSubscriptionPerks();
  const showFireTick = Boolean(isSubscribed && subPerks.fireTick);
  const showGradient = Boolean(isSubscribed && subPerks.gradientName);
  const canOpenProfileCard = Boolean(isSubscribed && subPerks.profileCard);

  const blueTeam = hud.scoreboard.filter((r) => r.team === 'blue');
  const redTeam = hud.scoreboard.filter((r) => r.team === 'red');

  const renderTeam = (label: string, badgeBg: string, rows: typeof blueTeam) => (
    <div className="overflow-hidden rounded-2xl border-2 border-[#1A1820]">
      <div className={`px-3 py-1 text-xs font-black text-[#1A1820] border-b-2 border-[#1A1820] flex justify-between ${badgeBg}`}>
        <span>{label}</span>
        <span className="tabular-nums">
          راند: {toFaDigits(label.includes('آبی') ? hud.blueRounds : hud.redRounds)}
        </span>
      </div>
      <table className="w-full text-[11px] sm:text-xs font-black text-[#1A1820]">
        <thead className="bg-[#2D3436] text-[#FFFDF2]">
          <tr>
            <th className="py-1 px-2 text-right">بازیکن</th>
            <th className="py-1 px-1.5 text-center">کشتار</th>
            <th className="py-1 px-1.5 text-center">مرگ</th>
            <th className="py-1 px-1.5 text-center">هدشات</th>
            <th className="py-1 px-1.5 text-center">پول</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              onClick={() => {
                if (canOpenProfileCard) setSelectedCard(row);
              }}
              className={`border-t border-[#1A1820]/15 ${
                row.isPlayer ? 'bg-[#2ED573]/30' : 'bg-white'
              } ${!row.alive ? 'opacity-60' : ''} ${canOpenProfileCard ? 'cursor-pointer hover:bg-[#FFF3CD]/60' : ''}`}
            >
              <td className="py-1 px-2 flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full border border-[#1A1820]" style={{ backgroundColor: row.colorHex }} />
                <span
                  className={`truncate max-w-[120px] ${
                    row.isPlayer && showGradient
                      ? 'bg-gradient-to-r from-[#FF4757] via-[#FFA502] to-[#FF4757] bg-clip-text text-transparent'
                      : ''
                  }`}
                >
                  {row.nameFa}
                </span>
                {row.isPlayer && isVerified && (
                  <span title="حساب تاییدشده (ادمین)" className="inline-flex items-center shrink-0">
                    <BadgeCheck className="w-3.5 h-3.5 text-[#0EA5E9]" />
                  </span>
                )}
                {row.isPlayer && showFireTick && (
                  <span title="اشتراک آتشی ویژه" className="inline-flex items-center shrink-0">
                    <Flame className="w-3.5 h-3.5 fill-current text-[#FF4757] animate-pulse" />
                  </span>
                )}
              </td>
              <td className="py-1 px-1.5 text-center tabular-nums">{toFaDigits(row.kills)}</td>
              <td className="py-1 px-1.5 text-center tabular-nums">{toFaDigits(row.deaths)}</td>
              <td className="py-1 px-1.5 text-center tabular-nums text-[#D63031]">{toFaDigits(row.headshots)}</td>
              <td className="py-1 px-1.5 text-center tabular-nums text-[#1E8449]">{formatMoneyFa(row.money)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const cardRank = selectedCard
    ? computePlayerRank({
        kills: selectedCard.kills,
        headshots: selectedCard.headshots,
        roundsWon: selectedCard.team === 'blue' ? hud.blueRounds : hud.redRounds,
        matchesWon: 0,
      })
    : null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#1A1820]/65 p-3">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="comic-box-lg bg-[#FFFDF2] rounded-3xl w-full max-w-2xl max-h-[92dvh] overflow-y-auto modal-scroll p-3 sm:p-5"
      >
        <h2 className="text-2xl font-black text-[#FFD54F] comic-outline text-center mb-1">
          {title} — {hud.mapNameFa}
        </h2>
        {canOpenProfileCard && (
          <p className="text-[10px] font-bold text-[#636E72] text-center mb-2">
            روی نام هر بازیکن بزنید تا کارت پروفایل و رنک نمایش داده شود
          </p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {renderTeam('تیم آبی (شما)', 'bg-[#4FC3F7]', blueTeam)}
          {renderTeam('تیم قرمز', 'bg-[#FF8A80]', redTeam)}
        </div>

        {/* Clickable Player Profile Card (Perk #12) */}
        {selectedCard && cardRank && (
          <div
            data-testid="scoreboard-profile-card"
            className="mt-3 rounded-2xl border-[2.5px] border-[#1A1820] bg-gradient-to-r from-[#FFF8E1] to-[#FFFFFF] p-3 flex items-center justify-between gap-3 shadow"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-10 h-10 rounded-xl border-2 border-[#1A1820] flex items-center justify-center text-white font-black shrink-0"
                style={{ backgroundColor: selectedCard.colorHex }}
              >
                {selectedCard.nameFa.slice(0, 1)}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black text-[#1A1820] flex items-center gap-1">
                  <span className="truncate">{selectedCard.nameFa}</span>
                  {selectedCard.isPlayer && isVerified && <BadgeCheck className="w-4 h-4 text-[#0EA5E9]" />}
                  {selectedCard.isPlayer && showFireTick && <Flame className="w-4 h-4 fill-current text-[#FF4757]" />}
                </div>
                <div className="text-[10px] font-black" style={{ color: cardRank.colorHex }}>
                  رنک: {cardRank.titleFa} · {toFaDigits(cardRank.xp)} XP
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs font-black tabular-nums shrink-0">
              <span className="px-2 py-1 rounded-lg bg-[#E3F2FD] border border-[#1A1820]/20">
                K/D: {toFaDigits(selectedCard.deaths > 0 ? (selectedCard.kills / selectedCard.deaths).toFixed(2) : selectedCard.kills.toFixed(2))}
              </span>
              <span className="px-2 py-1 rounded-lg bg-[#FFEBEE] border border-[#1A1820]/20 text-[#D63031]">
                HS: {toFaDigits(selectedCard.headshots)}
              </span>
              <button
                type="button"
                aria-label="بستن کارت"
                onClick={() => setSelectedCard(null)}
                className="w-6 h-6 rounded-lg bg-[#2D3436] text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="comic-btn mt-4 w-full py-2 rounded-2xl bg-[#ECEFF1] text-[#1A1820] font-black cursor-pointer"
          >
            بستن
          </button>
        )}
      </div>
    </div>
  );
}

interface PauseModalProps {
  hud: HudSnapshot;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onResume: () => void;
  onSettings: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

export function PauseModal({
  hud,
  isFullscreen,
  onToggleFullscreen,
  onResume,
  onSettings,
  onRestart,
  onTitle,
}: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#1A1820]/60 p-2 sm:p-4 safe-hud-pad">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="توقف بازی"
        className="comic-box-lg bg-[#FFFDF2] rounded-3xl w-full max-w-sm max-h-[92dvh] overflow-y-auto modal-scroll p-3.5 sm:p-5 text-center"
      >
        <h2 className="text-2xl sm:text-3xl font-black text-[#FFD54F] comic-outline mb-2 sm:mb-3">توقف بازی</h2>
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2 mb-2.5 sm:mb-4">
          <div className="comic-box bg-[#E3F2FD] rounded-xl p-1.5 sm:p-2">
            <div className="text-[10px] font-black">نتیجه</div>
            <div className="text-sm sm:text-base font-black tabular-nums">
              {toFaDigits(hud.blueRounds)} - {toFaDigits(hud.redRounds)}
            </div>
          </div>
          <div className="comic-box bg-[#E8F5E9] rounded-xl p-1.5 sm:p-2">
            <div className="text-[10px] font-black">کشتار</div>
            <div className="text-sm sm:text-base font-black tabular-nums">{toFaDigits(hud.kills)}</div>
          </div>
          <div className="comic-box bg-[#FFF3E0] rounded-xl p-1.5 sm:p-2">
            <div className="text-[10px] font-black">پول</div>
            <div className="text-xs sm:text-sm font-black tabular-nums text-[#1E8449]">{formatMoneyFa(hud.money)}</div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onResume}
            className="comic-btn col-span-2 w-full py-2.5 rounded-2xl bg-[#2ED573] text-white text-lg font-black comic-outline-sm cursor-pointer"
          >
            ادامه بازی
          </button>
          <button
            type="button"
            data-testid="pause-fullscreen-btn"
            onClick={onToggleFullscreen}
            className="comic-btn w-full py-2 px-2 rounded-2xl bg-[#A29BFE] text-[#1A1820] text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4 shrink-0" /> : <Maximize2 className="w-4 h-4 shrink-0" />}
            <span>{isFullscreen ? 'خروج تمام‌صفحه' : 'تمام‌صفحه'}</span>
          </button>
          <button
            type="button"
            onClick={onSettings}
            className="comic-btn w-full py-2 rounded-2xl bg-[#4FC3F7] text-[#1A1820] text-sm font-black cursor-pointer"
          >
            تنظیمات
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="comic-btn w-full py-2 rounded-2xl bg-[#FFD54F] text-[#1A1820] text-sm font-black cursor-pointer"
          >
            شروع مجدد
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="comic-btn w-full py-2 rounded-2xl bg-[#ECEFF1] text-[#1A1820] text-sm font-black cursor-pointer"
          >
            صفحه اصلی
          </button>
        </div>
      </div>
    </div>
  );
}

interface MatchEndModalProps {
  hud: HudSnapshot;
  isSubscribed?: boolean;
  onRestart: () => void;
  onTitle: () => void;
}

export function MatchEndModal({ hud, isSubscribed = false, onRestart, onTitle }: MatchEndModalProps) {
  const won = hud.blueRounds > hud.redRounds;
  const acc = hud.shotsFired > 0 ? Math.round((hud.shotsHit / hud.shotsFired) * 100) : 0;
  const subPerks = loadSubscriptionPerks();
  const isDouble = Boolean(isSubscribed && subPerks.doubleRewards);
  const showMvp = Boolean(isSubscribed && subPerks.mvpEntrance && won);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#1A1820]/68 p-3 overflow-y-auto modal-scroll">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="پایان مسابقه"
        className={`comic-box-lg bg-[#FFFDF2] rounded-3xl w-full max-w-lg p-5 text-center ${
          showMvp ? 'ring-4 ring-[#FFA502]' : ''
        }`}
      >
        {showMvp && (
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-xl border-2 border-[#1A1820] bg-gradient-to-r from-[#FF4757] via-[#FFA502] to-[#FF4757] px-3 py-1 text-xs font-black text-white animate-bounce">
            <Flame className="w-4 h-4 fill-current text-[#FFD54F]" />
            <span>MVP آتشی ویژه</span>
          </div>
        )}
        <h2 className={`text-3xl sm:text-4xl font-black comic-outline mb-1 ${won ? 'text-[#2ED573]' : 'text-[#FF5252]'}`}>
          {won ? 'پیروزی تیم آبی!' : 'پایان مسابقه'}
        </h2>
        <div className="text-lg font-black text-[#1A1820] tabular-nums mb-2">
          {toFaDigits(hud.blueRounds)} — {toFaDigits(hud.redRounds)}
        </div>

        {/* Coin Reward Banner */}
        <div
          className={`comic-box rounded-2xl px-4 py-2.5 my-2 flex items-center justify-between text-sm font-black ${
            hud.matchRewardCoins > 0 ? 'bg-[#FFD54F] text-[#1A1820]' : 'bg-[#ECEFF1] text-[#57606F]'
          }`}
          data-testid="match-coin-reward"
        >
          <span className="flex items-center gap-1.5">
            <PookehIcon className="w-5 h-5 shrink-0" />
            <span>
              {hud.matchRewardCoins > 0
                ? `+${formatCoinsFa(hud.matchRewardCoins)} پاداش پیروزی${isDouble ? ' (2x ویژه)' : ''}!`
                : 'پاداش پیروزی فقط به تیم برنده می‌رسد'}
            </span>
          </span>
          <span className="text-xs bg-white/85 px-2 py-0.5 rounded-lg border border-[#1A1820] tabular-nums">
            کل: {formatCoinsFa(hud.coinsBalance)}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-2 my-3">
          <div className="comic-box bg-[#FFD54F] rounded-xl p-2">
            <div className="text-[10px] font-black">کشتار</div>
            <div className="text-lg font-black tabular-nums">{toFaDigits(hud.kills)}</div>
          </div>
          <div className="comic-box bg-[#FFEBEE] rounded-xl p-2">
            <div className="text-[10px] font-black">مرگ</div>
            <div className="text-lg font-black tabular-nums">{toFaDigits(hud.deaths)}</div>
          </div>
          <div className="comic-box bg-[#FFF3E0] rounded-xl p-2">
            <div className="text-[10px] font-black">هدشات</div>
            <div className="text-lg font-black tabular-nums">{toFaDigits(hud.headshots)}</div>
          </div>
          <div className="comic-box bg-[#E3F2FD] rounded-xl p-2">
            <div className="text-[10px] font-black">دقت</div>
            <div className="text-lg font-black tabular-nums">{toFaDigits(acc)}٪</div>
          </div>
        </div>

        <div className="flex gap-2.5 mt-4">
          <button
            type="button"
            data-start="true"
            onClick={onRestart}
            className="comic-btn flex-1 py-3 rounded-2xl bg-[#2ED573] text-white text-lg font-black comic-outline-sm cursor-pointer"
          >
            مسابقه جدید
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="comic-btn px-5 py-3 rounded-2xl bg-[#ECEFF1] text-[#1A1820] text-base font-black cursor-pointer"
          >
            منو
          </button>
        </div>
      </div>
    </div>
  );
}
