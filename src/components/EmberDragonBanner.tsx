import React, { useMemo } from 'react';
import { Flame } from 'lucide-react';
import { getItem } from '../game/arsenal';
import { SKIN_MAP } from '../game/cosmetics';
import { WeaponPreview3D } from './WeaponPreview3D';

interface EmberDragonBannerProps {
  onClick: () => void;
}

export function EmberDragonBanner({ onClick }: EmberDragonBannerProps) {
  const m4Item = useMemo(() => getItem('m4a1s'), []);
  const emberSkin = SKIN_MAP.m4a1s_ember_dragon;

  return (
    <button
      type="button"
      data-testid="btn-open-ember-dragon-draw"
      aria-label="قرعه‌کشی اژدهای آتشین"
      onClick={onClick}
      className="fixed z-30 pointer-events-auto group comic-box rounded-2xl overflow-hidden text-center cursor-pointer transition-transform active:scale-95 hover:scale-[1.03] w-[142px] sm:w-[206px]"
      style={{
        left: 'max(8px, env(safe-area-inset-left))',
        top: 'max(116px, calc(env(safe-area-inset-top) + 108px))',
        background:
          'linear-gradient(155deg, #2b0c0c p0%, #4d1510 54%, #1a0604 100%)',
      }}
    >
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <div
          className="absolute -inset-4 animate-pulse"
          style={{
            background:
              'radial-gradient(circle at 30% 30%, rgba(255, 82, 82, 0.45), transparent 55%), radial-gradient(circle at 75% 58%, rgba(255, 159, 67, 0.32), transparent 52%)',
          }}
        />
      </div>

      <div className="relative z-10 w-full h-[64px] sm:h-[96px]">
        {m4Item && emberSkin && (
          <WeaponPreview3D
            item={m4Item}
            skin={emberSkin}
            transparentBg
            interactive={false}
            enableBloom={false}
            className="w-full h-full"
          />
        )}
      </div>

      <div className="relative z-10 flex items-center justify-center gap-1 px-2 py-1 sm:py-1.5 bg-[#250806]/95 border-t-2 border-[#FF9F43]/75">
        <Flame className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#FF9F43] shrink-0" />
        <span className="text-[11px] sm:text-xs font-black text-[#FF9F43] whitespace-nowrap">
          اژدهای آتشین
        </span>
      </div>
    </button>
  );
}
