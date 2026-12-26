import React from 'react';
import { Maximize2, Smartphone } from 'lucide-react';
import { enterFullscreenAndLandscape } from '../utils/fullscreen';

interface RotateOverlayProps {
  visible: boolean;
}

export function RotateOverlay({ visible }: RotateOverlayProps) {
  if (!visible) return null;

  return (
    <div
      data-testid="rotate-overlay"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#1E96FC] text-[#FFFDF2] p-6 text-center"
      style={{
        paddingTop: 'max(24px, env(safe-area-inset-top))',
        paddingBottom: 'max(24px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(24px, env(safe-area-inset-left))',
        paddingRight: 'max(24px, env(safe-area-inset-right))',
        touchAction: 'none',
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="comic-box-lg bg-[#FFFDF2] text-[#1A1820] rounded-3xl p-7 max-w-xs w-full flex flex-col items-center gap-4">
        <div className="w-20 h-20 rounded-2xl bg-[#FFD54F] border-[3px] border-[#1A1820] flex items-center justify-center">
          <Smartphone className="w-11 h-11 text-[#1A1820] animate-phone-rotate" />
        </div>

        <h2 className="text-2xl font-black text-[#FF5252] comic-outline-sm">
          گوشی را بچرخانید
        </h2>

        <p className="text-sm font-bold text-[#2D3436] leading-relaxed">
          برای تجربه کامل و کنترل دقیق‌تر، لطفاً گوشی خود را در حالت افقی قرار دهید.
        </p>

        <button
          type="button"
          onClick={() => void enterFullscreenAndLandscape()}
          className="comic-btn w-full py-2.5 px-4 rounded-2xl bg-[#2ED573] text-white text-sm font-black comic-outline-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" />
          <span>تمام‌صفحه و چرخش افقی</span>
        </button>
      </div>
    </div>
  );
}
