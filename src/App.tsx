import React, { useEffect, useRef, useState } from 'react';
import { Award, Coins, Crosshair, Map, Plus, Settings, Target } from 'lucide-react';
import { BuyMenu } from './components/BuyMenu';
import { EquipmentModal } from './components/EquipmentModal';
import { GalaxyDrawBanner } from './components/GalaxyDrawBanner';
import { GalaxyDrawModal } from './components/GalaxyDrawModal';
import { Hud } from './components/Hud';
import { ArenaTitleEmblem } from './components/Icons';
import { MissionsModal } from './components/MissionsModal';
import {
  MapDifficultyModal,
  MatchEndModal,
  PauseModal,
  ProfileModal,
  ScoreboardTable,
  SettingsModal,
} from './components/Modals';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RedeemModal } from './components/RedeemModal';
import { RotateOverlay } from './components/RotateOverlay';
import { TouchControls } from './components/TouchControls';
import {
  enterFullscreenAndLandscape,
  isFullscreenActive,
  isPortraitViewport,
  toggleFullscreenAndLandscape,
} from './utils/fullscreen';
import {
  CharacterSkinDef,
  claimMissionReward,
  CosmeticSaveState,
  CosmeticSkinDef,
  DAILY_MISSIONS,
  DailyMissionDef,
  equipCosmeticSkin,
  KnifeDef,
  loadCosmeticState,
  MissionMetric,
  recordMissionProgress,
  resetDailyMissions,
  saveCosmeticState,
} from './game/cosmetics';
import { FpsEngine } from './game/engine';
import { MAP_LIST } from './game/map';
import { formatCoinsFa, toFaDigits } from './game/rules';
import { preloadAllArsenalPreviews } from './game/weaponPreviewCache';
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
  bomberTeam: 'red',
  playerRole: 'defuser',
  isSuddenDeath: false,
  playerHasBomb: false,
  bombCarrierId: null,
  bombCarrierNameFa: null,
  bombDropped: false,
  bombPos: null,
  bombPlanted: false,
  plantedSiteId: null,
  bombTimer: 0,
  nearBombPlantSite: null,
  plantProgress: 0,
  nearBombDefuse: false,
  defuseProgress: 0,
  matchRewardCoins: 0,
  coinsBalance: 0,
  knifeId: 'knife_tactical',
  knifeNameFa: 'چاقو',
  equippedSkinNameFa: null,
  equippedCharacterId: 'char_classic',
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
  spectating: false,
  spectatedNameFa: null,
  spectatedTeam: null,
  spectatedHp: 100,
  spectatedMaxHp: 100,
  spectatedWeaponNameFa: null,
  spectatedHasBomb: false,
  spectatedDefusing: false,
  fpsModeQuality: 'medium',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FpsEngine | null>(null);
  const mapRef = useRef<ArenaMapData | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [profile, setProfile] = useState<ProfileStats>(() => loadProfile());
  const [cosmetics, setCosmetics] = useState<CosmeticSaveState>(() => loadCosmeticState());
  const [hud, setHud] = useState<HudSnapshot>(EMPTY_HUD);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [loadoutOpen, setLoadoutOpen] = useState(false);
  const [galaxyDrawOpen, setGalaxyDrawOpen] = useState(false);
  const [missionsOpen, setMissionsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [redeemOpen, setRedeemOpen] = useState(false);
  const [buyMenuOpen, setBuyMenuOpen] = useState(false);
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [tabHeld, setTabHeld] = useState(false);
  const [isTouchDevice] = useState(() => detectDefaultTouch());
  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== 'undefined' ? isPortraitViewport(window.innerWidth, window.innerHeight) : false,
  );
  const [isFullscreen, setIsFullscreen] = useState(() => isFullscreenActive());

  const anyModalOpen =
    settingsOpen ||
    mapModalOpen ||
    loadoutOpen ||
    galaxyDrawOpen ||
    missionsOpen ||
    profileOpen ||
    redeemOpen ||
    buyMenuOpen;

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
    const handleMissionEvt = (metric: MissionMetric, delta: number) => {
      setCosmetics((prev) => {
        const next = recordMissionProgress(prev, metric, delta);
        if (next !== prev) saveCosmeticState(next);
        return next;
      });
    };
    const engine = new FpsEngine(
      el,
      settings,
      (snap) => {
        if (engineRef.current) mapRef.current = engineRef.current.getArenaMap();
        setHud(snap);
      },
      (nextProfile) => setProfile(nextProfile),
      autoStart,
      cosmetics,
      handleMissionEvt,
    );
    engineRef.current = engine;
    mapRef.current = engine.getArenaMap();

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Preload cached weapon shop previews once during idle startup
  useEffect(() => {
    const timer = window.setTimeout(() => {
      preloadAllArsenalPreviews();
    }, 350);
    return () => window.clearTimeout(timer);
  }, []);

  // Throttle game rendering while shop is open for instant zero-lag feel
  useEffect(() => {
    engineRef.current?.setShopOpen(buyMenuOpen);
  }, [buyMenuOpen]);

  // Keyboard shortcuts: Tab scoreboard + B buy menu toggle
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.code === 'Tab' && hud.mode === 'playing') {
        e.preventDefault();
        setTabHeld(true);
      }
      if (
        e.code === 'KeyB' &&
        hud.mode === 'playing' &&
        !settingsOpen &&
        !mapModalOpen &&
        !loadoutOpen &&
        !galaxyDrawOpen &&
        !missionsOpen &&
        !profileOpen &&
        !redeemOpen
      ) {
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
  }, [hud.mode, buyMenuOpen, settingsOpen, mapModalOpen, loadoutOpen, galaxyDrawOpen, missionsOpen, profileOpen]);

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

  const applyCosmeticsUpdate = (next: CosmeticSaveState) => {
    setCosmetics(next);
    saveCosmeticState(next);
    engineRef.current?.setCosmetics(next);
  };

  const spendProfileCoins = (cost: number): boolean => {
    if (profile.coins < cost) return false;
    const nextProfile = { ...profile, coins: profile.coins - cost };
    setProfile(nextProfile);
    saveProfile(nextProfile);
    return true;
  };

  const handleEquipKnife = (knifeId: string) => {
    if (!cosmetics.ownedKnifeIds.includes(knifeId)) return;
    applyCosmeticsUpdate({ ...cosmetics, equippedKnifeId: knifeId });
  };

  const handleBuyKnife = (knife: KnifeDef) => {
    if (cosmetics.ownedKnifeIds.includes(knife.id) || !spendProfileCoins(knife.unlockCoins)) return;
    applyCosmeticsUpdate({
      ...cosmetics,
      ownedKnifeIds: [...cosmetics.ownedKnifeIds, knife.id],
      equippedKnifeId: knife.id,
    });
  };

  const handleEquipCharacter = (charId: string) => {
    if (!cosmetics.ownedCharacterIds.includes(charId)) return;
    applyCosmeticsUpdate({ ...cosmetics, equippedCharacterId: charId });
  };

  const handleBuyCharacter = (char: CharacterSkinDef) => {
    if (cosmetics.ownedCharacterIds.includes(char.id) || !spendProfileCoins(char.unlockCoins)) return;
    applyCosmeticsUpdate({
      ...cosmetics,
      ownedCharacterIds: [...cosmetics.ownedCharacterIds, char.id],
      equippedCharacterId: char.id,
    });
  };

  const handleEquipSkin = (targetId: string, skinId: string | null) => {
    applyCosmeticsUpdate(equipCosmeticSkin(cosmetics, targetId, skinId));
  };

  const handleBuySkin = (skin: CosmeticSkinDef) => {
    if (!skin.shopPriceCoins || cosmetics.ownedSkinIds.includes(skin.id)) return;
    if (!spendProfileCoins(skin.shopPriceCoins)) return;
    const unlocked: CosmeticSaveState = {
      ...cosmetics,
      ownedSkinIds: [...cosmetics.ownedSkinIds, skin.id],
    };
    applyCosmeticsUpdate(equipCosmeticSkin(unlocked, skin.targetId, skin.id));
  };

  const handleGalaxySpinComplete = (nextState: CosmeticSaveState, nextCoins: number) => {
    const nextProfile = { ...profile, coins: nextCoins };
    setProfile(nextProfile);
    saveProfile(nextProfile);
    applyCosmeticsUpdate(nextState);
  };

  const handleEquipWonSkin = (skin: CosmeticSkinDef) => {
    if (skin.targetType === 'character') {
      applyCosmeticsUpdate({ ...cosmetics, equippedCharacterId: skin.targetId });
    } else if (skin.targetType === 'knife') {
      const nextWithKnife: CosmeticSaveState = { ...cosmetics, equippedKnifeId: skin.targetId };
      applyCosmeticsUpdate(equipCosmeticSkin(nextWithKnife, skin.targetId, skin.id));
    } else {
      applyCosmeticsUpdate(equipCosmeticSkin(cosmetics, skin.targetId, skin.id));
    }
  };

  const handleClaimMission = (mission: DailyMissionDef) => {
    const res = claimMissionReward(cosmetics, mission.id, profile.coins);
    if (!res.ok) return;
    const nextProfile = { ...profile, coins: res.nextCoins };
    setProfile(nextProfile);
    saveProfile(nextProfile);
    applyCosmeticsUpdate(res.nextState);
    engineRef.current?.playDrawWin('legendary');
  };

  const handleResetMissions = () => {
    applyCosmeticsUpdate(resetDailyMissions(cosmetics));
  };

  const claimableMissionsCount = DAILY_MISSIONS.filter((m) => {
    const p = cosmetics.missions[m.id];
    return p && !p.claimed && p.progress >= m.target;
  }).length;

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
        <div className="fixed inset-0 z-20 pointer-events-none flex flex-col items-center justify-between safe-hud-pad py-3 sm:py-8 px-4">
          {/* Top-Left Galaxy Draw Banner with real Mythic AWP Saturn 3D render */}
          <GalaxyDrawBanner onClick={() => setGalaxyDrawOpen(true)} />

          <div className="mt-0.5 sm:mt-2 flex flex-col items-center gap-2 sm:gap-2.5">
            <div className="scale-75 sm:scale-100 origin-top">
              <ArenaTitleEmblem />
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] sm:text-xs font-black -mt-3 sm:mt-0">
              <span className="comic-box bg-[#FFFDF2]/92 text-[#1A1820] px-2.5 py-0.5 rounded-xl">
                نقشه: {currentMapMeta.nameFa}
              </span>
              <span className="comic-box bg-[#FFD54F]/95 text-[#1A1820] px-2.5 py-0.5 rounded-xl">
                ربات‌ها: {currentDiffMeta.labelFa}
              </span>
              <div className="inline-flex items-center gap-1 pointer-events-auto">
                <span
                  className="comic-box bg-[#FFFDF2]/95 text-[#1A1820] px-2.5 py-0.5 rounded-xl inline-flex items-center gap-1 tabular-nums"
                  data-testid="menu-coins"
                >
                  <Coins className="w-3.5 h-3.5 text-[#F39C12]" />
                  <span>{formatCoinsFa(profile.coins)}</span>
                </span>
                <button
                  type="button"
                  data-testid="btn-open-redeem"
                  aria-label="وارد کردن کد هدیه سکه"
                  onClick={() => setRedeemOpen(true)}
                  className="comic-btn w-7 h-7 rounded-xl bg-[#2ED573] hover:bg-[#3BE682] text-white flex items-center justify-center font-black cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[3]" />
                </button>
              </div>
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
                data-testid="btn-open-missions"
                onClick={() => setMissionsOpen(true)}
                className="relative comic-btn px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl bg-[#FFFDF2] hover:bg-[#E8F8F0] text-[#1A1820] text-sm sm:text-base font-black flex items-center gap-1.5 cursor-pointer"
              >
                <Target className="w-4 h-4 sm:w-5 sm:h-5 text-[#1E8449]" />
                <span>مأموریت‌ها</span>
                {claimableMissionsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#FF3838] text-white text-[10px] font-black leading-none tabular-nums">
                    {toFaDigits(claimableMissionsCount)}
                  </span>
                )}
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
              حرکت: WASD · خرید: B · پرش: Space · نشستن/اسلاید: C · خشاب: R · بازرسی: I · ADS: کلیک راست / F · بمب: E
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
            onPrevSpectate={() => engineRef.current?.prevSpectatorTeammate()}
            onNextSpectate={() => engineRef.current?.nextSpectatorTeammate()}
          />

          <TouchControls
            visible={touchVisible && !anyModalOpen && !scoreboardOpen && !hud.spectating}
            scoped={hud.scoped || hud.adsBlend > 0.35}
            crouching={hud.crouching}
            canBuy={hud.roundPhase === 'buy' && hud.alive}
            freezeTime={hud.roundPhase === 'buy'}
            nearBombDefuse={hud.nearBombDefuse && hud.alive}
            nearBombPlant={Boolean(hud.nearBombPlantSite && hud.playerHasBomb && hud.alive)}
            activeSlot={hud.activeSlot}
            touchLayout={settings.touchLayout}
            showTouchDebug={settings.showTouchDebug}
            onMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
            onLookDelta={(dx, dy) => engineRef.current?.applyTouchLookDelta(dx, dy)}
            onFire={(held) => engineRef.current?.setTouchFire(held)}
            onJump={() => engineRef.current?.triggerTouchJump()}
            onCrouch={(held) => engineRef.current?.setTouchCrouch(held)}
            onSlide={() => engineRef.current?.tryStartSlide()}
            onReload={() => engineRef.current?.triggerReload()}
            onScope={() => engineRef.current?.toggleScope()}
            onInspect={() => engineRef.current?.triggerInspect()}
            onQuickSwitch={() => engineRef.current?.quickSwitchSlot()}
            onOpenBuy={handleOpenBuy}
            onDefuse={(held) => engineRef.current?.setTouchDefuse(held)}
          />

          <BuyMenu
            visible={buyMenuOpen}
            hud={hud}
            cosmetics={cosmetics}
            onBuy={(id) => engineRef.current?.buyItem(id) ?? { ok: false, reasonFa: 'خطا' }}
            onSkipBuy={() => engineRef.current?.skipBuyPhase()}
            onClose={() => setBuyMenuOpen(false)}
          />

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
        <EquipmentModal
          coins={profile.coins}
          favoriteId={settings.favoriteLoadoutId}
          cosmetics={cosmetics}
          onSelectFavorite={(favoriteLoadoutId) => handleSettingsChange({ ...settings, favoriteLoadoutId })}
          onEquipKnife={handleEquipKnife}
          onBuyKnife={handleBuyKnife}
          onEquipCharacter={handleEquipCharacter}
          onBuyCharacter={handleBuyCharacter}
          onEquipSkin={handleEquipSkin}
          onBuySkin={handleBuySkin}
          onOpenGalaxyDraw={() => {
            setLoadoutOpen(false);
            setGalaxyDrawOpen(true);
          }}
          onClose={() => setLoadoutOpen(false)}
        />
      )}

      {galaxyDrawOpen && (
        <GalaxyDrawModal
          coins={profile.coins}
          cosmetics={cosmetics}
          onSpinComplete={handleGalaxySpinComplete}
          onEquipWonSkin={handleEquipWonSkin}
          onSoundTick={(step) => engineRef.current?.playDrawTick(step)}
          onSoundWin={(tier) => engineRef.current?.playDrawWin(tier)}
          onClose={() => setGalaxyDrawOpen(false)}
        />
      )}

      {missionsOpen && (
        <MissionsModal
          coins={profile.coins}
          cosmetics={cosmetics}
          onClaimMission={handleClaimMission}
          onResetMissions={handleResetMissions}
          onClose={() => setMissionsOpen(false)}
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

      {redeemOpen && (
        <RedeemModal
          coins={profile.coins}
          onCoinsGranted={(nextCoins) => {
            const nextProfile = { ...profile, coins: nextCoins };
            setProfile(nextProfile);
            saveProfile(nextProfile);
          }}
          onSuccessSound={() => engineRef.current?.playDrawWin('legendary')}
          onClose={() => setRedeemOpen(false)}
        />
      )}

      {/* Portrait Rotate-Your-Phone Overlay */}
      <RotateOverlay visible={isPortrait} />
    </main>
  );
}
