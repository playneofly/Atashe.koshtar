import React, { useMemo } from 'react';
import { Sparkles } from 'lucide-react';
import { getItem } from '../game/arsenal';
import { SKIN_MAP } from '../game/cosmetics';
import { WeaponPreview3D } from './WeaponPreview3D';

interface GalaxyDrawBannerProps {
  onClick: () => void;
}

const BANNER_STARS = [
  { top: '10%', left: '12%', size: 2, delay: '0s' },
  { top: '22%', left: '84%', size: 3, delay: '0.6s' },
  { top: '38%', left: '20%', size: 2, delay: '1.1s' },
  { top: '16%', left: '54%', size: 2, delay: '0.3s' },
  { top: '62%', left: '78%', size: 3, delay: '1.5s' },
  { top: '54%', left: '8%', size: 2, delay: '0.9s' },
  { top: '28%', left: '36%', size: 2, delay: '1.8s' },
];

export function GalaxyDrawBanner({ onClick }: GalaxyDrawBannerProps) {
  const awpItem = useMemo(() => getItem('awp'), []);
  const saturnSkin = SKIN_MAP.awp_saturn;

  return (
    <button
      type="button"
      data-testid="btn-open-galaxy-draw"
      aria-label="قرعه‌کشی کهکشانی"
      onClick={onClick}
      className="fixed z-30 pointer-events-auto group comic-box rounded-2xl overflow-hidden text-center cursor-pointer transition-transform active:scale-95 hover:scale-[1.03] w-[142px] sm:w-[206px]"
      style={{
        left: 'max(8px, env(safe-area-inset-left))',
        top: 'max(8px, env(safe-area-inset-top))',
        background:
          'linear-gradient(155deg, #130829 0%, #24104d 54%, #0b051c 100%)',
      }}
    >
      {/* Animated galaxy nebula glow & twinkling starfield */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <div
          className="absolute -inset-4 animate-galaxy-nebula"
          style={{
            background:
              'radial-gradient(circle at 30% 30%, rgba(192, 38, 211, 0.45), transparent 55%), radial-gradient(circle at 75% 58%, rgba(255, 56, 56, 0.28), transparent 52%), radial-gradient(circle at 50% 45%, rgba(56, 189, 248, 0.2), transparent 60%)',
          }}
        />
        {BANNER_STARS.map((st, idx) => (
          <span
            key={idx}
            className="absolute rounded-full bg-white animate-star-twinkle"
            style={{
              top: st.top,
              left: st.left,
              width: `${st.size}px`,
              height: `${st.size}px`,
              animationDelay: st.delay,
            }}
          />
        ))}
      </div>

      {/* Real 3D Render of Mythic AWP Saturn */}
      <div className="relative z-10 w-full h-[64px] sm:h-[96px]">
        <WeaponPreview3D
          item={awpItem}
          skin={saturnSkin}
          transparentBg
          interactive={false}
          enableBloom={false}
          className="w-full h-full"
        />
      </div>

      {/* Bottom Label: قرعه‌کشی کهکشانی */}
      <div className="relative z-10 flex items-center justify-center gap-1 px-2 py-1 sm:py-1.5 bg-[#0e0722]/90 border-t-2 border-[#FFD54F]/55">
        <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#FFD54F] shrink-0" />
        <span className="text-[11px] sm:text-xs font-black text-[#FFD54F] whitespace-nowrap">
          قرعه‌کشی کهکشانی
        </span>
      </div>
    </button>
  );
}
