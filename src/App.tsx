import React, { useEffect, useRef, useState } from 'react';
import { Award, Crosshair, Map, Settings } from 'lucide-react';
import { BuyMenu } from './components/BuyMenu';
import { Hud } from './components/Hud';
import { ArenaTitleEmblem } from './components/Icons';
import {
  LoadoutModal,
  MapDifficultyModal,
  MatchEndModal,
  PauseModal,
  ProfileModal,
  ScoreboardTable,
  SettingsModal,
} from './components/Modals';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RotateOverlay } from './components/RotateOverlay';
import { TouchControls } from './components/TouchControls';
import {
  enterFullscreenAndLandscape,
  isFullscreenActive,
  isPortraitViewport,
  toggleFullscreenAndLandscape,
} from './utils/fullscreen';
import { FpsEngine } from './game/engine';
import { MAP_LIST } from './game/map';
import {
  detectDefaultTouch,
  getEmptyProfile,
  loadProfile,
  loadSettings,
  saveProfile,
  saveSettings,
} from './game/settings';
import {
  ArenaMapData,
  DIFFICULTY_META,
  FPS_CONSTANTS,
  GameSettings,
  HudSnapshot,
  ProfileStats,
} from './game/types';

const EMPTY_HUD: HudSnapshot = {
  mode: 'title',
  mapId: 'harbor',
  mapNameFa: 'اسکله آفتاب',
  roundPhase: 'buy',
  roundNumber: 1,
  roundsToWin: FPS_CONSTANTS.ROUNDS_TO_WIN,
  blueRounds: 0,
  redRounds: 0,
  phaseTimer: FPS_CONSTANTS.BUY_PHASE_TIME,
  roundBannerText: null,
  roundBannerWin: null,
  money: FPS_CONSTANTS.START_MONEY,
  armor: 0,
  hasHelmet: false,
  hasDefuseKit: false,
  hp: FPS_CONSTANTS.MAX_HP,
  maxHp: FPS_CONSTANTS.MAX_HP,
  alive: true,
  crouching: false,
  sliding: false,
  sprinting: false,
  pointerLocked: false,
  activeSlot: 2,
  activeWeaponId: 'glock18',
  activeWeaponNameFa: 'گلاک-۱۸ تاکتیکال',
  activeWeaponHasScope: false,
  activeWeaponScopeLevels: 0,
  scopeZoomLevel: 0,
  mag: 20,
  magSize: 20,
  reserve: 120,
  reloading: false,
  reloadProgress: 0,
  inspecting: false,
  scoped: false,
  adsBlend: 0,
  crosshairSpread: 12,
  hitMarker: { active: false, headshot: false, kill: false, seq: 0 },
  damageFlash: 0,
  flashBlind: 0,
  inSmoke: false,
  bombPlanted: false,
  bombTimer: 0,
  nearBombDefuse: false,
  defuseProgress: 0,
  kills: 0,
  deaths: 0,
  headshots: 0,
  shotsFired: 0,
  shotsHit: 0,
  blueAlive: 4,
  redAlive: 4,
  killFeed: [],
  scoreboard: [],
  minimapBlips: [],
  playerX: 0,
  playerZ: 19.5,
  playerYaw: 0,
  primaryId: null,
  pistolId: 'glock18',
  hasTaser: false,
  grenades: [],
  activeGrenadeIdx: 0,
  ownedSlots: [],
  damageNumberText: null,
  damageNumberHeadshot: false,
  damageNumberSeq: 0,
  lastKill: null,
  streakBanner: null,
  fpsModeQuality: 'medium',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FpsEngine | null>(null);
  const mapRef = useRef<ArenaMapData | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [profile, setProfile] = useState<ProfileStats>(() => loadProfile());
  const [hud, setHud] = useState<HudSnapshot>(EMPTY_HUD);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [loadoutOpen, setLoadoutOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [buyMenuOpen, setBuyMenuOpen] = useState(false);
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [tabHeld, setTabHeld] = useState(false);
  const [isTouchDevice] = useState(() => detectDefaultTouch());
  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== 'undefined' ? isPortraitViewport(window.innerWidth, window.innerHeight) : false,
  );
  const [isFullscreen, setIsFullscreen] = useState(() => isFullscreenActive());

  const anyModalOpen = settingsOpen || mapModalOpen || loadoutOpen || profileOpen || buyMenuOpen;

  // Global mobile hardening: block context menu + track portrait/fullscreen/resize
  useEffect(() => {
    const syncViewportState = () => {
      setIsPortrait(isPortraitViewport(window.innerWidth, window.innerHeight));
      setIsFullscreen(isFullscreenActive());
      engineRef.current?.forceResize();
    };
    const onOrientationOrFs = () => {
      syncViewportState();
      window.setTimeout(syncViewportState, 140);
    };
    const blockContext = (e: MouseEvent) => e.preventDefault();

    window.addEventListener('resize', syncViewportState);
    window.addEventListener('orientationchange', onOrientationOrFs);
    document.addEventListener('fullscreenchange', onOrientationOrFs);
    document.addEventListener('webkitfullscreenchange', onOrientationOrFs);
    window.visualViewport?.addEventListener('resize', syncViewportState);
    window.addEventListener('contextmenu', blockContext);

    return () => {
      window.removeEventListener('resize', syncViewportState);
      window.removeEventListener('orientationchange', onOrientationOrFs);
      document.removeEventListener('fullscreenchange', onOrientationOrFs);
      document.removeEventListener('webkitfullscreenchange', onOrientationOrFs);
      window.visualViewport?.removeEventListener('resize', syncViewportState);
      window.removeEventListener('contextmenu', blockContext);
    };
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const autoStart = new URLSearchParams(window.location.search).get('autostart') === '1';
    const engine = new FpsEngine(
      el,
      settings,
      (snap) => {
        if (engineRef.current) mapRef.current = engineRef.current.getArenaMap();
        setHud(snap);
      },
      (nextProfile) => setProfile(nextProfile),
      autoStart,
    );
    engineRef.current = engine;
    mapRef.current = engine.getArenaMap();

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keyboard shortcuts: Tab scoreboard + B buy menu toggle
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.code === 'Tab' && hud.mode === 'playing') {
        e.preventDefault();
        setTabHeld(true);
      }
      if (e.code === 'KeyB' && hud.mode === 'playing' && !settingsOpen && !mapModalOpen && !loadoutOpen && !profileOpen) {
        e.preventDefault();
        setBuyMenuOpen((prev) => {
          const next = !prev;
          if (next) document.exitPointerLock?.();
          return next;
        });
      }
      if (e.code === 'Escape' && buyMenuOpen) {
        e.stopPropagation();
        setBuyMenuOpen(false);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === 'Tab') setTabHeld(false);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [hud.mode, buyMenuOpen, settingsOpen, mapModalOpen, loadoutOpen, profileOpen]);

  // Close buy menu automatically once round enters live phase? Keep accessible so user can inspect prices anytime!
  const handleSettingsChange = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.updateSettings(next);
    if (engineRef.current) mapRef.current = engineRef.current.getArenaMap();
  };

  const handleOpenBuy = () => {
    document.exitPointerLock?.();
    setBuyMenuOpen(true);
  };

  const handleResetProfile = () => {
    const empty = getEmptyProfile();
    saveProfile(empty);
    setProfile(empty);
  };

  const touchVisible =
    settings.showTouchControls === 'on' ||
    (settings.showTouchControls === 'auto' && isTouchDevice);

  const currentMapMeta = MAP_LIST.find((m) => m.id === settings.mapId) ?? MAP_LIST[0];
  const currentDiffMeta = DIFFICULTY_META.find((d) => d.id === settings.difficulty) ?? DIFFICULTY_META[1];

  const handleTapToPlay = () => {
    void enterFullscreenAndLandscape();
    engineRef.current?.startMatch(settings.mapId);
  };

  return (
    <main
      className="fixed inset-0 w-full h-[100dvh] overflow-hidden overscroll-none bg-[#4FC3F7]"
      style={{ touchAction: 'none', userSelect: 'none' }}
      dir="rtl"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Main Menu Overlay over live animated 3D background */}
      {hud.mode === 'title' && !anyModalOpen && (
        <div className="fixed inset-0 z-20 pointer-events-none flex flex-col items-center justify-between safe-hud-pad py-4 sm:py-8 px-4">
          <div className="mt-0.5 sm:mt-2 flex flex-col items-center gap-2 sm:gap-2.5">
            <div className="scale-90 sm:scale-100 origin-top">
              <ArenaTitleEmblem />
            </div>
            <div className="flex items-center gap-2 text-[11px] sm:text-xs font-black -mt-1 sm:mt-0">
              <span className="comic-box bg-[#FFFDF2]/92 text-[#1A1820] px-2.5 py-0.5 rounded-xl">
                نقشه: {currentMapMeta.nameFa}
              </span>
              <span className="comic-box bg-[#FFD54F]/95 text-[#1A1820] px-2.5 py-0.5 rounded-xl">
                ربات‌ها: {currentDiffMeta.labelFa}
              </span>
            </div>
          </div>

          <div className="flex flex-col items-center gap-2.5 mb-0.5 sm:mb-2 w-full max-w-4xl">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 pointer-events-auto">
              <button
                type="button"
                data-start="true"
                onClick={handleTapToPlay}
                className="comic-btn px-9 sm:px-11 py-3 sm:py-3.5 rounded-2xl bg-[#2ED573] hover:bg-[#3BE682] text-white text-xl sm:text-2xl font-black comic-outline cursor-pointer"
              >
                بزن و بازی کن
              </button>

              <button
                type="button"
                data-testid="btn-open-map"
                onClick={() => setMapModalOpen(true)}
                className="comic-btn px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl bg-[#FFD54F] hover:bg-[#FFE082] text-[#1A1820] text-sm sm:text-base font-black flex items-center gap-1.5 cursor-pointer"
              >
                <Map className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>نقشه و ربات</span>
              </button>

              <button
                type="button"
                data-testid="btn-open-loadout"
                onClick={() => setLoadoutOpen(true)}
                className="comic-btn px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl bg-[#4FC3F7] hover:bg-[#81D4FA] text-[#1A1820] text-sm sm:text-base font-black flex items-center gap-1.5 cursor-pointer"
              >
                <Crosshair className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>تجهیزات من</span>
              </button>

              <button
                type="button"
                data-testid="btn-open-profile"
                onClick={() => setProfileOpen(true)}
                className="comic-btn px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl bg-[#FFFDF2] hover:bg-[#FFD54F] text-[#1A1820] text-sm sm:text-base font-black flex items-center gap-1.5 cursor-pointer"
              >
                <Award className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>آمار</span>
              </button>

              <button
                type="button"
                aria-label="تنظیمات"
                data-testid="btn-open-settings"
                onClick={() => setSettingsOpen(true)}
                className="comic-btn px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl bg-[#FFFDF2] hover:bg-[#FFD54F] text-[#1A1820] text-sm sm:text-base font-black flex items-center gap-1.5 cursor-pointer"
              >
                <Settings className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>تنظیمات</span>
              </button>

              <PWAInstallButton />
            </div>

            <p className="text-[11px] sm:text-xs font-black text-[#FFFDF2] bg-[#1A1820]/65 px-3 py-1 rounded-lg text-center">
              حرکت: WASD · خرید: B · پرش: Space · نشستن/اسلاید: C · خشاب: R · بازرسی: I · ADS: کلیک راست / F · خنثی: E
            </p>
          </div>
        </div>
      )}

      {/* Playing HUD + Multi-Touch Controls */}
      {hud.mode === 'playing' && (
        <>
          <Hud
            hud={hud}
            map={mapRef.current}
            muted={settings.muted}
            onSelectSlot={(slot) => engineRef.current?.selectSlot(slot)}
            onOpenBuy={handleOpenBuy}
            onSkipBuy={() => engineRef.current?.skipBuyPhase()}
            onInspect={() => engineRef.current?.triggerInspect()}
            onOpenSettings={() => {
              engineRef.current?.pauseMatch();
              setSettingsOpen(true);
            }}
            onToggleScoreboard={() => setScoreboardOpen((v) => !v)}
            onToggleMute={() => handleSettingsChange({ ...settings, muted: !settings.muted })}
            onPause={() => engineRef.current?.pauseMatch()}
            onLockPointer={() => engineRef.current?.requestPointerLock()}
          />

          <TouchControls
            visible={touchVisible && !anyModalOpen && !scoreboardOpen}
            scoped={hud.scoped || hud.adsBlend > 0.35}
            crouching={hud.crouching}
            canBuy={hud.roundPhase === 'buy' && hud.alive}
            nearBombDefuse={hud.nearBombDefuse && hud.alive}
            touchLayout={settings.touchLayout}
            onMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
            onLookDelta={(dx, dy) => engineRef.current?.applyTouchLookDelta(dx, dy)}
            onFire={(held) => engineRef.current?.setTouchFire(held)}
            onJump={() => engineRef.current?.triggerTouchJump()}
            onCrouch={(held) => engineRef.current?.setTouchCrouch(held)}
            onSlide={() => engineRef.current?.tryStartSlide()}
            onReload={() => engineRef.current?.triggerReload()}
            onScope={() => engineRef.current?.toggleScope()}
            onInspect={() => engineRef.current?.triggerInspect()}
            onOpenBuy={handleOpenBuy}
            onDefuse={(held) => engineRef.current?.setTouchDefuse(held)}
          />

          {buyMenuOpen && (
            <BuyMenu
              hud={hud}
              onBuy={(id) => engineRef.current?.buyItem(id) ?? { ok: false, reasonFa: 'خطا' }}
              onSkipBuy={() => engineRef.current?.skipBuyPhase()}
              onClose={() => setBuyMenuOpen(false)}
            />
          )}

          {(tabHeld || scoreboardOpen) && !buyMenuOpen && (
            <ScoreboardTable
              hud={hud}
              onClose={scoreboardOpen ? () => setScoreboardOpen(false) : undefined}
            />
          )}
        </>
      )}

      {/* Pause Modal */}
      {hud.mode === 'paused' && !settingsOpen && (
        <PauseModal
          hud={hud}
          isFullscreen={isFullscreen}
          onToggleFullscreen={() => void toggleFullscreenAndLandscape().then(setIsFullscreen)}
          onResume={() => engineRef.current?.resumeMatch()}
          onSettings={() => setSettingsOpen(true)}
          onRestart={() => engineRef.current?.restartMatch()}
          onTitle={() => {
            setBuyMenuOpen(false);
            engineRef.current?.goToTitle();
          }}
        />
      )}

      {/* Match End Modal */}
      {hud.mode === 'match_end' && (
        <MatchEndModal
          hud={hud}
          onRestart={() => engineRef.current?.restartMatch()}
          onTitle={() => {
            setBuyMenuOpen(false);
            engineRef.current?.goToTitle();
          }}
        />
      )}

      {/* Shared Menu Modals */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {mapModalOpen && (
        <MapDifficultyModal
          mapId={settings.mapId}
          difficulty={settings.difficulty}
          onSelectMap={(mapId) => handleSettingsChange({ ...settings, mapId })}
          onSelectDifficulty={(difficulty) => handleSettingsChange({ ...settings, difficulty })}
          onClose={() => setMapModalOpen(false)}
        />
      )}

      {loadoutOpen && (
        <LoadoutModal
          favoriteId={settings.favoriteLoadoutId}
          onSelectFavorite={(favoriteLoadoutId) => handleSettingsChange({ ...settings, favoriteLoadoutId })}
          onClose={() => setLoadoutOpen(false)}
        />
      )}

      {profileOpen && (
        <ProfileModal
          profile={profile}
          favoriteLoadoutId={settings.favoriteLoadoutId}
          onReset={handleResetProfile}
          onClose={() => setProfileOpen(false)}
        />
      )}

      {/* Portrait Rotate-Your-Phone Overlay */}
      <RotateOverlay visible={isPortrait} />
    </main>
  );
}
