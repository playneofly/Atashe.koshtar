import React, { Component, ErrorInfo, lazy, ReactNode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const WeaponShowcaseView = lazy(() =>
  import('./components/WeaponShowcaseView.tsx').then((m) => ({ default: m.WeaponShowcaseView })),
);
const AdminPanelRoute = lazy(() =>
  import('./components/AdminPanelRoute.tsx').then((m) => ({ default: m.AdminPanelRoute })),
);

// Register versioned Service Worker for instant offline cache and asset management
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener(
    'load',
    () => {
      navigator.serviceWorker.register('/sw.js').catch((err) => {
        console.warn('SW registration warning:', err);
      });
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
          className="fixed inset-0 flex items-center justify-center bg-[#0f172a] p-4 text-center text-[#1A1820]"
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

const isAdminRoute =
  typeof window !== 'undefined' &&
  window.location.pathname.replace(/\/+$/, '') === '/animoitempookkkepanlecoiner';

async function mountApp() {
  if (typeof window !== 'undefined' && (window as unknown as { __PRELOAD_PROMISE__?: Promise<void> }).__PRELOAD_PROMISE__) {
    try {
      await (window as unknown as { __PRELOAD_PROMISE__?: Promise<void> }).__PRELOAD_PROMISE__;
    } catch {
      // Non-fatal, mount regardless
    }
  }

  const container = document.getElementById('root');
  if (!container) return;

  createRoot(container).render(
    <RootErrorBoundary>
      {isAdminRoute ? (
        <Suspense fallback={<div className="fixed inset-0 bg-[#0f172a]" />}>
          <AdminPanelRoute />
        </Suspense>
      ) : isWeaponShowcase ? (
        <Suspense fallback={null}>
          <WeaponShowcaseView />
        </Suspense>
      ) : (
        <App />
      )}
    </RootErrorBoundary>,
  );
}

void mountApp();
