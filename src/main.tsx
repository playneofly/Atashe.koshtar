import React, { Component, ErrorInfo, lazy, ReactNode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const WeaponShowcaseView = lazy(() =>
  import('./components/WeaponShowcaseView.tsx').then((m) => ({ default: m.WeaponShowcaseView })),
);

declare global {
  interface Window {
    __APP_MOUNTED__?: boolean;
  }
}

function dismissInitialLoader() {
  if (typeof window !== 'undefined') {
    window.__APP_MOUNTED__ = true;
    try {
      sessionStorage.removeItem('ma_boot_retried');
    } catch {
      // ignore
    }
  }
  const loader = document.getElementById('initial-loader');
  if (loader) {
    loader.style.opacity = '0';
    loader.style.pointerEvents = 'none';
    setTimeout(() => loader.remove(), 260);
  }
}

// Quietly unregister any legacy Workbox service worker caches so deploys never stall
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener(
    'load',
    () => {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => {
          for (const reg of regs) {
            void reg.unregister();
          }
        })
        .catch(() => {});
      if ('caches' in window) {
        caches
          .keys()
          .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
          .catch(() => {});
      }
    },
    { once: true },
  );
}

class RootErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Root render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="fixed inset-0 flex items-center justify-center bg-[#4FC3F7] p-4 text-center text-[#1A1820]"
        >
          <div className="comic-box-lg bg-[#FFFDF2] rounded-3xl max-w-xs w-full p-5 flex flex-col gap-3">
            <h2 className="text-base font-black text-[#D63031]">خطا در اجرای بازی</h2>
            <p className="text-xs font-bold leading-relaxed text-[#2D3436]">
              مشکلی هنگام شروع برنامه پیش آمد. با زدن دکمه زیر صفحه را تازه‌سازی کنید.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="comic-btn py-2.5 px-4 rounded-2xl bg-[#FFD54F] text-[#1A1820] text-sm font-black cursor-pointer"
            >
              تازه‌سازی صفحه
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const isWeaponShowcase =
  typeof window !== 'undefined' && window.location.search.includes('weaponShowcase=');

dismissInitialLoader();

createRoot(document.getElementById('root')!).render(
  <RootErrorBoundary>
    {isWeaponShowcase ? (
      <Suspense fallback={null}>
        <WeaponShowcaseView />
      </Suspense>
    ) : (
      <App />
    )}
  </RootErrorBoundary>,
);
