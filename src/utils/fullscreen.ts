export interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

export interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export async function requestFullscreenSafe(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  try {
    const el = document.documentElement as FullscreenElement;
    if (el.requestFullscreen) {
      await el.requestFullscreen();
      return true;
    }
    if (el.webkitRequestFullscreen) {
      await el.webkitRequestFullscreen();
      return true;
    }
  } catch {
    // Fullscreen can be blocked by iframe policy or iOS Safari — continue gracefully
  }
  return false;
}

export async function lockLandscapeSafe(): Promise<boolean> {
  if (typeof screen === 'undefined') return false;
  try {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (mode: 'landscape' | 'landscape-primary' | 'portrait') => Promise<void>;
    };
    if (orientation && typeof orientation.lock === 'function') {
      await orientation.lock('landscape');
      return true;
    }
  } catch {
    // Orientation lock is only allowed in fullscreen on supported browsers
  }
  return false;
}

export async function enterFullscreenAndLandscape(): Promise<void> {
  try {
    await requestFullscreenSafe();
  } catch {
    // ignore
  }
  try {
    await lockLandscapeSafe();
  } catch {
    // ignore
  }
}

export async function exitFullscreenSafe(): Promise<void> {
  if (typeof document === 'undefined') return;
  try {
    const doc = document as FullscreenDocument;
    if (doc.exitFullscreen && doc.fullscreenElement) {
      await doc.exitFullscreen();
    } else if (doc.webkitExitFullscreen && doc.webkitFullscreenElement) {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // ignore
  }
}

export async function toggleFullscreenAndLandscape(): Promise<boolean> {
  if (isFullscreenActive()) {
    await exitFullscreenSafe();
    return false;
  }
  await enterFullscreenAndLandscape();
  return isFullscreenActive();
}

export function isPortraitViewport(width: number, height: number): boolean {
  return height > width && width < 1024;
}
