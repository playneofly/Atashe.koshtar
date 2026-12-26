import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="comic-btn px-3.5 py-2.5 rounded-2xl bg-[#FF9F43] hover:bg-[#FFB162] text-[#1A1820] text-sm sm:text-base font-black flex items-center gap-1.5 cursor-pointer"
      >
        <Download className="w-4 h-4" />
        <span>نصب بازی</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="comic-btn px-3.5 py-2.5 rounded-2xl bg-[#FF9F43] hover:bg-[#FFB162] text-[#1A1820] text-sm sm:text-base font-black flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>نصب روی آیفون</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#1A1820]/70 p-4">
            <div className="comic-box-lg bg-[#FFFDF2] rounded-3xl max-w-sm w-full p-5 text-center text-[#1A1820]">
              <h3 className="text-lg font-black mb-2">نصب تمام‌صفحه روی آیفون و آیپد</h3>
              <p className="text-sm font-bold leading-relaxed mb-4">
                ۱. دکمه <strong>اشتراک‌گذاری (Share)</strong> را در نوار سافاری بزنید.
                <br />
                ۲. گزینه <strong>Add to Home Screen</strong> را انتخاب کنید.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="comic-btn w-full py-2 rounded-2xl bg-[#2ED573] text-white font-black comic-outline-sm cursor-pointer"
              >
                متوجه شدم
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
