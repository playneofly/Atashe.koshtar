import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Award, Coins, Crosshair, LogOut, Play, Plus, Settings, Target, Users } from 'lucide-react';
import { BuyMenu } from './components/BuyMenu';
import { EmberDragonBanner } from './components/EmberDragonBanner';
import { EmberDragonModal } from './components/EmberDragonModal';
import { EquipmentModal } from './components/EquipmentModal';
import { GalaxyDrawBanner } from './components/GalaxyDrawBanner';
import { GalaxyDrawModal } from './components/GalaxyDrawModal';
import { Hud } from './components/Hud';
import { ArenaTitleEmblem } from './components/Icons';
import { LoginScreen } from './components/LoginScreen';
import { MissionsModal } from './components/MissionsModal';
import {
  MapDifficultyModal,
  MatchEndModal,
  PauseModal,
  ProfileModal,
  ScoreboardTable,
  SettingsModal,
} from './components/Modals';
import { NetDebugOverlay } from './components/NetDebugOverlay';
import { OnlineLobbyView } from './components/OnlineLobbyView';
import { OnlineModal } from './components/OnlineModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RedeemModal } from './components/RedeemModal';
import { RotateOverlay } from './components/RotateOverlay';
import { TouchControls } from './components/TouchControls';
import { mapRtdbErrorFa, parseLobbyCodeFromUrl } from './game/lobbyLogic';
import { OnlineNetManager } from './game/netTransport';
import { LobbyChatMessage, LobbyData, LobbySettings, NetDebugStats } from './game/onlineTypes';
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
  DailyMissionDef,
  ensureDailyMissionsCurrent,
  equipCosmeticSkin,
  getActiveDailyMissions,
  KnifeDef,
  loadCosmeticState,
  MissionMetric,
  recordMissionProgress,
  saveCosmeticState,
} from './game/cosmetics';
import { GAME_CONFIG } from './game/config';
import { FpsEngine } from './game/engine';
import {
  auth,
  ensureAuthPersistence,
  logoutUser,
  mapFirebaseAuthErrorFa,
  onAuthStateChanged,
  signInWithGoogle,
  User,
} from './game/firebase';
import {
  loadOrMigrateUserSave,
  mapFirestoreErrorFa,
  saveUserCloudData,
} from './game/cloudSave';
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
  FPS_CONSTANTS,
  GameSettings,
  HudSnapshot,
  ProfileStats,
} from './game/types';

const EMPTY_HUD: HudSnapshot = {
  mode: 'title',
  mapId: 'harbor',
  mapNameFa: 'اسکله آفتاب',
  calloutFa: '',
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
  blueAlive: 5,
  redAlive: 5,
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

  const [authStatus, setAuthStatus] = useState<'checking' | 'signed_out' | 'signed_in'>('checking');
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [authErrorFa, setAuthErrorFa] = useState<string | null>(null);
  const [cloudNoticeFa, setCloudNoticeFa] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [webglLost, setWebglLost] = useState(false);

  const authUserRef = useRef<User | null>(null);
  const profileRef = useRef<ProfileStats>(profile);
  const cosmeticsRef = useRef<CosmeticSaveState>(cosmetics);
  const settingsRef = useRef<GameSettings>(settings);
  const modeRef = useRef<HudSnapshot['mode']>(hud.mode);
  const gameplayDirtyCloudRef = useRef(false);
  const cloudSyncTimerRef = useRef<number | null>(null);
  const cloudHydratedUidRef = useRef<string | null>(null);

  authUserRef.current = authUser;
  profileRef.current = profile;
  cosmeticsRef.current = cosmetics;
  settingsRef.current = settings;
  modeRef.current = hud.mode;

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [loadoutOpen, setLoadoutOpen] = useState(false);
  const [galaxyDrawOpen, setGalaxyDrawOpen] = useState(false);
  const [emberDragonOpen, setEmberDragonOpen] = useState(false);
  const [missionsOpen, setMissionsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [redeemOpen, setRedeemOpen] = useState(false);
  const [buyMenuOpen, setBuyMenuOpen] = useState(false);
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [tabHeld, setTabHeld] = useState(false);

  // Online P2P Multiplayer state
  const [onlineModalOpen, setOnlineModalOpen] = useState(false);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [onlineErrorFa, setOnlineErrorFa] = useState<string | null>(null);
  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(() =>
    typeof window !== 'undefined' ? parseLobbyCodeFromUrl(window.location.href) : null,
  );
  const [lobby, setLobby] = useState<LobbyData | null>(null);
  const [lobbyChat, setLobbyChat] = useState<LobbyChatMessage[]>([]);
  const [onlineNotice, setOnlineNotice] = useState<{ text: string; kind: 'info' | 'warn' | 'error' } | null>(null);
  const [netDebugStats, setNetDebugStats] = useState<NetDebugStats | null>(null);
  const netRef = useRef<OnlineNetManager | null>(null);
  const onlineNoticeTimerRef = useRef<number | null>(null);
  const onlineMatchStartedCodeRef = useRef<string | null>(null);
  const onlineLoadedSentCodeRef = useRef<string | null>(null);
  const inviteAutoJoinedRef = useRef(false);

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
    emberDragonOpen ||
    missionsOpen ||
    profileOpen ||
    redeemOpen ||
    onlineModalOpen ||
    buyMenuOpen;

  const flushCloudSave = useCallback(
    async (overrides?: {
      profile?: ProfileStats;
      cosmetics?: CosmeticSaveState;
      favoriteLoadoutId?: string;
    }) => {
      const user = authUserRef.current;
      if (!user || cloudHydratedUidRef.current !== user.uid) return;
      if (cloudSyncTimerRef.current !== null) {
        window.clearTimeout(cloudSyncTimerRef.current);
        cloudSyncTimerRef.current = null;
      }
      try {
        await saveUserCloudData({
          user,
          profile: overrides?.profile ?? profileRef.current,
          cosmetics: overrides?.cosmetics ?? cosmeticsRef.current,
          favoriteLoadoutId: overrides?.favoriteLoadoutId ?? settingsRef.current.favoriteLoadoutId,
        });
        setCloudNoticeFa((prev) => (prev && prev.includes('خطا') ? null : prev));
      } catch (err) {
        console.warn('Firestore save warning:', err);
        setCloudNoticeFa(mapFirestoreErrorFa(err));
      }
    },
    [],
  );

  const scheduleCloudSave = useCallback(() => {
    const user = authUserRef.current;
    if (!user || cloudHydratedUidRef.current !== user.uid) return;
    if (cloudSyncTimerRef.current !== null) {
      window.clearTimeout(cloudSyncTimerRef.current);
    }
    cloudSyncTimerRef.current = window.setTimeout(() => {
      cloudSyncTimerRef.current = null;
      void flushCloudSave();
    }, 900);
  }, [flushCloudSave]);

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
    const handleMissionEvt = (metric: MissionMetric, delta: number) => {
      setCosmetics((prev) => {
        const next = recordMissionProgress(prev, metric, delta);
        if (next !== prev) {
          saveCosmeticState(next);
          cosmeticsRef.current = next;
          // Save to Firestore only at match end during active gameplay to avoid mid-game lag
          if (modeRef.current === 'playing') {
            gameplayDirtyCloudRef.current = true;
          } else {
            scheduleCloudSave();
          }
        }
        return next;
      });
    };
    const engine = new FpsEngine(
      el,
      settings,
      (snap) => {
        if (engineRef.current) mapRef.current = engineRef.current.getArenaMap();
        modeRef.current = snap.mode;
        setHud(snap);
      },
      (nextProfile, persistCloud) => {
        setProfile(nextProfile);
        profileRef.current = nextProfile;
        if (persistCloud) {
          gameplayDirtyCloudRef.current = false;
          void flushCloudSave({ profile: nextProfile, cosmetics: cosmeticsRef.current });
        } else {
          gameplayDirtyCloudRef.current = true;
        }
      },
      false,
      cosmetics,
      handleMissionEvt,
      (lost) => setWebglLost(lost),
    );
    engine.setAuthLocked(true);
    engineRef.current = engine;
    (el as HTMLElement & { __fpsEngine?: FpsEngine }).__fpsEngine = engine;
    mapRef.current = engine.getArenaMap();

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

    // Auth persistence & session listener (no login flash when already signed in)
  useEffect(() => {
    if (import.meta.env.DEV && typeof window !== 'undefined' && window.location.search.includes('capture=1')) {
      const capCosmetics: CosmeticSaveState = {
        ...cosmeticsRef.current,
        ownedSkinIds: Array.from(
          new Set([
            ...cosmeticsRef.current.ownedSkinIds,
            'm4a1s_ember_dragon',
            'deagle_phoenix',
            'knife_katana_magma',
            'ak47_lava',
            'skin_char_ronin',
            'smoke_fire',
            'mp7_ember',
            'glock18_ember',
            'charm_dragon',
            'spray_flame',
            'awp_saturn',
            'knife_karambit_galaxy',
          ]),
        ),
        ownedKnifeIds: Array.from(
          new Set([...cosmeticsRef.current.ownedKnifeIds, 'knife_katana', 'knife_karambit']),
        ),
        ownedCharacterIds: Array.from(
          new Set([...cosmeticsRef.current.ownedCharacterIds, 'char_ronin']),
        ),
        equippedSkins: {
          ...cosmeticsRef.current.equippedSkins,
          m4a1s: 'm4a1s_ember_dragon',
          awp: 'awp_saturn',
          deagle: 'deagle_phoenix',
          knife_katana: 'knife_katana_magma',
          ak47: 'ak47_lava',
          smoke: 'smoke_fire',
          mp7: 'mp7_ember',
          glock18: 'glock18_ember',
        },
        equippedKnifeId: 'knife_katana',
        equippedCharacterId: 'char_ronin',
        luckyDraw2WonIds: [],
      };
      const capProfile: ProfileStats = { ...profileRef.current, coins: 50000 };
      setProfile(capProfile);
      profileRef.current = capProfile;
      setCosmetics(capCosmetics);
      cosmeticsRef.current = capCosmetics;
      setAuthUser({ uid: 'cap-user', displayName: 'بازیکن تست', photoURL: null } as unknown as User);
      setAuthStatus('signed_in');
      engineRef.current?.setProfile(capProfile);
      engineRef.current?.setCosmetics(capCosmetics);
      engineRef.current?.setAuthLocked(false);
      (window as unknown as Record<string, unknown>).__captureApp = {
        openEmberDraw: (open: boolean) => setEmberDragonOpen(open),
        openLoadout: (open: boolean) => setLoadoutOpen(open),
        startMatch: () => {
          setEmberDragonOpen(false);
          setLoadoutOpen(false);
          setGalaxyDrawOpen(false);
          engineRef.current?.startMatch('karvansara');
        },
        goTitle: () => {
          setEmberDragonOpen(false);
          setLoadoutOpen(false);
          engineRef.current?.goToTitle();
        },
        engine: () => engineRef.current,
      };
      return;
    }

    let active = true;
    let unsubscribe: (() => void) | null = null;
    let resolved = false;

    const authTimeoutTimer = window.setTimeout(() => {
      if (!active || resolved) return;
      if (authStatus === 'checking') {
        resolved = true;
        console.warn('Auth check timed out (network blockage or weak connection). Proceeding to guest mode.');
        setAuthStatus('signed_out');
        engineRef.current?.setAuthLocked(true);
      }
    }, GAME_CONFIG.authTimeoutMs);

    void ensureAuthPersistence().finally(() => {
      if (!active) return;
      unsubscribe = onAuthStateChanged(auth, async (user) => {
        if (!active) return;
        resolved = true;
        clearTimeout(authTimeoutTimer);
        if (!user) {
          cloudHydratedUidRef.current = null;
          setAuthUser(null);
          setAvatarFailed(false);
          setAuthStatus('signed_out');
          setBuyMenuOpen(false);
          setScoreboardOpen(false);
          setSettingsOpen(false);
          setMapModalOpen(false);
          setLoadoutOpen(false);
          setGalaxyDrawOpen(false);
          setMissionsOpen(false);
          setProfileOpen(false);
          setRedeemOpen(false);
          engineRef.current?.setAuthLocked(true);
          return;
        }

        setAuthUser(user);
        setAvatarFailed(false);
        setAuthErrorFa(null);

        try {
          const hydrated = await loadOrMigrateUserSave(
            user,
            profileRef.current,
            cosmeticsRef.current,
            settingsRef.current.favoriteLoadoutId,
          );
          if (!active) return;

          cloudHydratedUidRef.current = user.uid;
          setProfile(hydrated.profile);
          profileRef.current = hydrated.profile;
          saveProfile(hydrated.profile);

          const checkedMissions = ensureDailyMissionsCurrent(hydrated.cosmetics);
          setCosmetics(checkedMissions.state);
          cosmeticsRef.current = checkedMissions.state;
          saveCosmeticState(checkedMissions.state);

          if (hydrated.favoriteLoadoutId !== settingsRef.current.favoriteLoadoutId) {
            const nextSettings = {
              ...settingsRef.current,
              favoriteLoadoutId: hydrated.favoriteLoadoutId,
            };
            setSettings(nextSettings);
            settingsRef.current = nextSettings;
            saveSettings(nextSettings);
            engineRef.current?.updateSettings(nextSettings);
          }

          engineRef.current?.setProfile(hydrated.profile);
          engineRef.current?.setCosmetics(hydrated.cosmetics);
          engineRef.current?.setAuthLocked(false);

          if (hydrated.migrated) {
            setCloudNoticeFa('ذخیره قبلی شما به حساب گوگل منتقل شد!');
            window.setTimeout(() => {
              setCloudNoticeFa((prev) =>
                prev === 'ذخیره قبلی شما به حساب گوگل منتقل شد!' ? null : prev,
              );
            }, 4000);
          } else {
            setCloudNoticeFa(null);
          }
        } catch (err) {
          console.warn('Firestore hydrate error:', err);
          // Allow playing with local save while warning about Firestore rules/connection
          cloudHydratedUidRef.current = user.uid;
          engineRef.current?.setAuthLocked(false);
          setCloudNoticeFa(mapFirestoreErrorFa(err));
        }

        setAuthStatus('signed_in');
      });
    });

    return () => {
      active = false;
      if (unsubscribe) unsubscribe();
      if (cloudSyncTimerRef.current !== null) {
        window.clearTimeout(cloudSyncTimerRef.current);
      }
    };
  }, []);

  // Automatic 00:00 Asia/Tehran daily mission rollover (live even if app stays open)
  useEffect(() => {
    const checkRollover = () => {
      const { state: next, changed } = ensureDailyMissionsCurrent(cosmeticsRef.current);
      if (changed) {
        setCosmetics(next);
        cosmeticsRef.current = next;
        saveCosmeticState(next);
        engineRef.current?.setCosmetics(next);
        scheduleCloudSave();
      }
    };
    checkRollover();
    const id = window.setInterval(checkRollover, 1000);
    return () => window.clearInterval(id);
  }, [scheduleCloudSave]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthErrorFa(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthErrorFa(mapFirebaseAuthErrorFa(err));
    } finally {
      setSigningIn(false);
    }
  };

  const pushOnlineNotice = useCallback((text: string, kind: 'info' | 'warn' | 'error' = 'info') => {
    setOnlineNotice({ text, kind });
    if (onlineNoticeTimerRef.current !== null) window.clearTimeout(onlineNoticeTimerRef.current);
    onlineNoticeTimerRef.current = window.setTimeout(() => {
      setOnlineNotice((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  }, []);

  // Initialize OnlineNetManager once (Star-to-Host Authoritative Topology)
  useEffect(() => {
    const net = new OnlineNetManager({
      onLobbyChange: (next) => {
        setLobby(next);
        if (next && next.status === 'playing') {
          engineRef.current?.syncOnlineRoster(Object.values(next.players));
        }
      },
      onChatMessages: (msgs) => setLobbyChat(msgs),
      onNotice: (text, kind) => pushOnlineNotice(text, kind),
      onKicked: () => {
        pushOnlineNotice('شما توسط میزبان از لابی اخراج شدید.', 'error');
        setOnlineErrorFa('شما توسط میزبان از این لابی اخراج شده‌اید.');
        setOnlineModalOpen(true);
        engineRef.current?.endOnlineMatch();
      },
      onHostMigrated: (newHostUid, isNowHost) => {
        engineRef.current?.promoteToOnlineHost(newHostUid, isNowHost);
      },
      // Host-only intake from clients
      onClientInput: (fromUid, input) => engineRef.current?.applyRemoteClientInput(fromUid, input),
      onClientFire: (fromUid, action) => engineRef.current?.handleRemoteClientFire(fromUid, action),
      onClientMelee: (fromUid, action) => engineRef.current?.handleRemoteClientMelee(fromUid, action),
      onClientGrenade: (fromUid, action) => engineRef.current?.handleRemoteClientGrenade(fromUid, action),
      onClientBuyRequest: (fromUid, itemId) => engineRef.current?.handleRemoteClientBuy(fromUid, itemId),
      onClientSkipBuyRequest: () => engineRef.current?.handleRemoteClientSkipBuy(),
      // Client-only intake from authoritative host
      onAuthSnapshot: (snap) => engineRef.current?.applyAuthoritativeSnapshot(snap),
      onShotFx: (ev) => engineRef.current?.applyHostShotFx(ev),
      onKillEvent: (ev) => engineRef.current?.applyHostKillEvent(ev),
      onBuyResult: (res) => engineRef.current?.applyHostBuyResult(res),
      onAudioEvent: (ev) => engineRef.current?.applyHostAudioEvent(ev),
    });
    netRef.current = net;
    engineRef.current?.setOnlineCallbacks({
      onClientInput: (input) => net.sendClientInput(input),
      onClientFire: (action) => net.sendClientFire(action),
      onClientMelee: (action) => net.sendClientMelee(action),
      onClientGrenade: (action) => net.sendClientGrenade(action),
      onClientBuyReq: (itemId) => net.sendClientBuyRequest(itemId),
      onClientSkipBuyReq: () => net.sendClientSkipBuyRequest(),
      onHostShotFx: (ev) => net.broadcastShotFx(ev),
      onHostKillEvent: (ev) => net.broadcastKillEvent(ev),
      onHostBuyResult: (res) => net.broadcastBuyResult(res),
      onHostAudioEvent: (ev) => net.broadcastAudioEvent(ev),
    });
    return () => {
      if (onlineNoticeTimerRef.current !== null) window.clearTimeout(onlineNoticeTimerRef.current);
      net.dispose();
      netRef.current = null;
    };
  }, [pushOnlineNotice]);

  // Keep engine online callbacks wired even if engine initializes after mount
  useEffect(() => {
    const net = netRef.current;
    if (!net || !engineRef.current) return;
    engineRef.current.setOnlineCallbacks({
      onClientInput: (input) => net.sendClientInput(input),
      onClientFire: (action) => net.sendClientFire(action),
      onClientMelee: (action) => net.sendClientMelee(action),
      onClientGrenade: (action) => net.sendClientGrenade(action),
      onClientBuyReq: (itemId) => net.sendClientBuyRequest(itemId),
      onClientSkipBuyReq: () => net.sendClientSkipBuyRequest(),
      onHostShotFx: (ev) => net.broadcastShotFx(ev),
      onHostKillEvent: (ev) => net.broadcastKillEvent(ev),
      onHostBuyResult: (res) => net.broadcastBuyResult(res),
      onHostAudioEvent: (ev) => net.broadcastAudioEvent(ev),
    });
  }, [authStatus]);

  // Keep equipped skins synced into lobby when cosmetics change
  useEffect(() => {
    if (lobby && netRef.current) {
      netRef.current.updateCosmetics(cosmetics);
    }
  }, [cosmetics, lobby?.code]);

  // Auto-open lobby from invite link (?lobby=123456) right after Google sign-in
  useEffect(() => {
    if (authStatus !== 'signed_in' || !authUser || !pendingInviteCode || inviteAutoJoinedRef.current) return;
    inviteAutoJoinedRef.current = true;
    const codeToJoin = pendingInviteCode;
    // Clean URL param so refresh doesn't unexpectedly re-join
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('lobby');
      window.history.replaceState({}, '', url.toString());
    } catch {}
    setOnlineModalOpen(true);
    setOnlineBusy(true);
    setOnlineErrorFa(null);
    netRef.current
      ?.joinLobby(codeToJoin, authUser, cosmeticsRef.current)
      .then(() => {
        setOnlineModalOpen(false);
        setPendingInviteCode(null);
      })
      .catch((err) => {
        setOnlineErrorFa(mapRtdbErrorFa(err));
      })
      .finally(() => setOnlineBusy(false));
  }, [authStatus, authUser, pendingInviteCode]);

  // Loading handshake & launching synced online match once every player has loaded
  useEffect(() => {
    if (!lobby || !authUser || !netRef.current) {
      onlineMatchStartedCodeRef.current = null;
      onlineLoadedSentCodeRef.current = null;
      return;
    }
    if (lobby.status === 'loading' && onlineLoadedSentCodeRef.current !== lobby.code) {
      onlineLoadedSentCodeRef.current = lobby.code;
      engineRef.current?.preloadMapForOnline(lobby.settings.mapId);
      window.setTimeout(() => {
        void netRef.current?.markLoaded();
      }, 450);
    }
    if (lobby.status === 'playing' && onlineMatchStartedCodeRef.current !== lobby.code) {
      onlineMatchStartedCodeRef.current = lobby.code;
      const me = lobby.players[authUser.uid];
      engineRef.current?.startOnlineMatch({
        mapId: lobby.settings.mapId,
        roundsToWin: lobby.settings.roundsToWin,
        difficulty: lobby.settings.botDifficulty,
        fillBots: lobby.settings.fillBots,
        friendlyFire: lobby.settings.friendlyFire,
        isHost: lobby.hostUid === authUser.uid,
        hostUid: lobby.hostUid,
        myUid: authUser.uid,
        myName: me?.name ?? authUser.displayName ?? 'بازیکن',
        myTeam: me?.team ?? 'blue',
        players: Object.values(lobby.players),
      });
    }
    if (lobby.status === 'lobby') {
      onlineMatchStartedCodeRef.current = null;
      onlineLoadedSentCodeRef.current = null;
    }
  }, [lobby, authUser]);

  // Host-Authoritative Tick Loops:
  //  - Clients send input ONLY (~20 Hz) with real elapsed dt via WebRTC fast channel (RTDB relay fallback at 10 Hz)
  //  - Host broadcasts compact delta snapshots at 20 Hz via WebRTC (RTDB relay fallback strictly capped at 10 Hz)
  useEffect(() => {
    if (!lobby || lobby.status !== 'playing' || !authUser) {
      setNetDebugStats(null);
      return;
    }
    let lastTickMs = performance.now();
    const netTick = window.setInterval(() => {
      const eng = engineRef.current;
      const net = netRef.current;
      if (!eng || !net) return;
      const now = performance.now();
      const realDt = Math.min(0.08, Math.max(0.008, (now - lastTickMs) / 1000));
      lastTickMs = now;
      if (net.isHost()) {
        net.broadcastAuthSnapshot(eng.getAuthoritativeSnapshot());
      } else {
        net.sendClientInput(eng.getLocalClientInputFrame(realDt));
      }
    }, 50);

    const statsTick = window.setInterval(() => {
      const eng = engineRef.current;
      const net = netRef.current;
      if (!eng || !net) return;
      setNetDebugStats(net.getDebugStats(eng.getOnlineFps()));
    }, 500);

    return () => {
      window.clearInterval(netTick);
      window.clearInterval(statsTick);
      setNetDebugStats(null);
    };
  }, [lobby?.code, lobby?.status, authUser]);

  const handleCreateLobby = async () => {
    if (!authUser || !netRef.current) return;
    setOnlineBusy(true);
    setOnlineErrorFa(null);
    try {
      await netRef.current.createLobby(authUser, cosmeticsRef.current, {
        mapId: settings.mapId,
        botDifficulty: settings.difficulty,
      });
      setOnlineModalOpen(false);
    } catch (err) {
      setOnlineErrorFa(mapRtdbErrorFa(err));
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleJoinLobby = async (code: string) => {
    if (!authUser || !netRef.current) return;
    setOnlineBusy(true);
    setOnlineErrorFa(null);
    try {
      await netRef.current.joinLobby(code, authUser, cosmeticsRef.current);
      setOnlineModalOpen(false);
      setPendingInviteCode(null);
    } catch (err) {
      setOnlineErrorFa(mapRtdbErrorFa(err));
    } finally {
      setOnlineBusy(false);
    }
  };

  const handleLeaveLobby = async () => {
    engineRef.current?.endOnlineMatch();
    await netRef.current?.leaveLobby();
    setLobby(null);
    setLobbyChat([]);
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      if (lobby) await handleLeaveLobby();
      await flushCloudSave();
      await logoutUser();
    } catch (err) {
      setCloudNoticeFa(mapFirebaseAuthErrorFa(err));
    } finally {
      setLoggingOut(false);
    }
  };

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
    const loadoutChanged = next.favoriteLoadoutId !== settingsRef.current.favoriteLoadoutId;
    setSettings(next);
    settingsRef.current = next;
    saveSettings(next);
    engineRef.current?.updateSettings(next);
    if (engineRef.current) mapRef.current = engineRef.current.getArenaMap();
    if (loadoutChanged) {
      void flushCloudSave({ favoriteLoadoutId: next.favoriteLoadoutId });
    }
  };

  const handleOpenBuy = () => {
    document.exitPointerLock?.();
    setBuyMenuOpen(true);
  };

  const handleResetProfile = () => {
    const empty = getEmptyProfile();
    saveProfile(empty);
    setProfile(empty);
    profileRef.current = empty;
    engineRef.current?.setProfile(empty);
    void flushCloudSave({ profile: empty });
  };

  const applyCosmeticsUpdate = (next: CosmeticSaveState, nextProfileOverride?: ProfileStats) => {
    setCosmetics(next);
    cosmeticsRef.current = next;
    saveCosmeticState(next);
    engineRef.current?.setCosmetics(next);
    void flushCloudSave({ cosmetics: next, profile: nextProfileOverride });
  };

  const spendProfileCoins = (cost: number): ProfileStats | null => {
    if (profile.coins < cost) return null;
    const nextProfile = { ...profile, coins: profile.coins - cost };
    setProfile(nextProfile);
    profileRef.current = nextProfile;
    saveProfile(nextProfile);
    engineRef.current?.setProfile(nextProfile);
    return nextProfile;
  };

  const handleEquipKnife = (knifeId: string) => {
    if (!cosmetics.ownedKnifeIds.includes(knifeId)) return;
    applyCosmeticsUpdate({ ...cosmetics, equippedKnifeId: knifeId });
  };

  const handleBuyKnife = (knife: KnifeDef) => {
    if (cosmetics.ownedKnifeIds.includes(knife.id)) return;
    const nextProfile = spendProfileCoins(knife.unlockCoins);
    if (!nextProfile) return;
    applyCosmeticsUpdate(
      {
        ...cosmetics,
        ownedKnifeIds: [...cosmetics.ownedKnifeIds, knife.id],
        equippedKnifeId: knife.id,
      },
      nextProfile,
    );
  };

  const handleEquipCharacter = (charId: string) => {
    if (!cosmetics.ownedCharacterIds.includes(charId)) return;
    applyCosmeticsUpdate({ ...cosmetics, equippedCharacterId: charId });
  };

  const handleBuyCharacter = (char: CharacterSkinDef) => {
    if (cosmetics.ownedCharacterIds.includes(char.id)) return;
    const nextProfile = spendProfileCoins(char.unlockCoins);
    if (!nextProfile) return;
    applyCosmeticsUpdate(
      {
        ...cosmetics,
        ownedCharacterIds: [...cosmetics.ownedCharacterIds, char.id],
        equippedCharacterId: char.id,
      },
      nextProfile,
    );
  };

  const handleEquipSkin = (targetId: string, skinId: string | null) => {
    applyCosmeticsUpdate(equipCosmeticSkin(cosmetics, targetId, skinId));
  };

  const handleBuySkin = (skin: CosmeticSkinDef) => {
    if (!skin.shopPriceCoins || cosmetics.ownedSkinIds.includes(skin.id)) return;
    const nextProfile = spendProfileCoins(skin.shopPriceCoins);
    if (!nextProfile) return;
    const unlocked: CosmeticSaveState = {
      ...cosmetics,
      ownedSkinIds: [...cosmetics.ownedSkinIds, skin.id],
    };
    applyCosmeticsUpdate(equipCosmeticSkin(unlocked, skin.targetId, skin.id), nextProfile);
  };

  const handleGalaxySpinComplete = (nextState: CosmeticSaveState, nextCoins: number) => {
    const nextProfile = { ...profile, coins: nextCoins };
    setProfile(nextProfile);
    profileRef.current = nextProfile;
    saveProfile(nextProfile);
    engineRef.current?.setProfile(nextProfile);
    applyCosmeticsUpdate(nextState, nextProfile);
  };

  const handleEmberDragonSpinComplete = (nextState: CosmeticSaveState, nextCoins: number) => {
    const nextProfile = { ...profile, coins: nextCoins };
    setProfile(nextProfile);
    profileRef.current = nextProfile;
    saveProfile(nextProfile);
    engineRef.current?.setProfile(nextProfile);
    applyCosmeticsUpdate(nextState, nextProfile);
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
    profileRef.current = nextProfile;
    saveProfile(nextProfile);
    engineRef.current?.setProfile(nextProfile);
    applyCosmeticsUpdate(res.nextState, nextProfile);
    engineRef.current?.playDrawWin('legendary');
  };

  const activeMissions = getActiveDailyMissions(cosmetics);
  const claimableMissionsCount = activeMissions.filter((m) => {
    const p = cosmetics.missions[m.id];
    return p && !p.claimed && p.progress >= m.target;
  }).length;

  const touchVisible =
    settings.showTouchControls === 'on' ||
    (settings.showTouchControls === 'auto' && isTouchDevice);

  const handleConfirmStartMatch = () => {
    setMapModalOpen(false);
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

      {webglLost && (
        <div
          dir="rtl"
          role="alert"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#1A1820]/90 p-4 text-center"
        >
          <div className="comic-box-lg bg-[#FFFDF2] text-[#1A1820] rounded-3xl max-w-sm w-full p-5 flex flex-col gap-3">
            <h2 className="text-lg font-black text-[#D63031]">تصویر بازی موقتاً قطع شد</h2>
            <p className="text-xs font-bold leading-relaxed text-[#2D3436]">
              گرافیک دستگاه موقتاً از دسترس خارج شد. لطفاً چند لحظه صبر کنید تا تصویر به‌صورت خودکار بازیابی شود یا صفحه را تازه‌سازی کنید.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="comic-btn py-2.5 px-4 rounded-2xl bg-[#2ED573] text-white text-sm font-black cursor-pointer"
            >
              تازه‌سازی صفحه
            </button>
          </div>
        </div>
      )}

      {/* Auth Loading / Login Screen (first screen for everyone, responsive portrait & landscape) */}
      {authStatus !== 'signed_in' && (
        <LoginScreen
          mode={authStatus === 'checking' ? 'checking' : 'login'}
          signingIn={signingIn}
          errorFa={authErrorFa}
          onGoogleSignIn={() => void handleGoogleSignIn()}
        />
      )}

      {/* Main Menu Overlay over live animated 3D background */}
      {authStatus === 'signed_in' && hud.mode === 'title' && !anyModalOpen && !lobby && (
        <div className="fixed inset-0 z-20 pointer-events-none">
          {/* Top-Left: Account + Coins with '+' + Stacked Equal-Size Draw Banners */}
          <div
            dir="ltr"
            className="fixed z-30 pointer-events-none flex flex-col items-start gap-1.5 sm:gap-2"
            style={{
              top: 'max(8px, env(safe-area-inset-top))',
              left: 'max(8px, env(safe-area-inset-left))',
            }}
          >
            {/* Account + Coins Row */}
            <div dir="rtl" className="pointer-events-auto flex items-center gap-1.5 flex-wrap">
              {authUser && (
                <div
                  data-testid="menu-user-card"
                  className="flex items-center gap-1.5 comic-box bg-[#FFFDF2]/95 text-[#1A1820] rounded-2xl pl-1.5 pr-2 py-1 shadow-lg max-w-[175px]"
                >
                  {authUser.photoURL && !avatarFailed ? (
                    <img
                      src={authUser.photoURL}
                      alt={authUser.displayName ?? 'آواتار کاربر'}
                      onError={() => setAvatarFailed(true)}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-[#1A1820] object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-[#1A1820] bg-[#4FC3F7] text-[#1A1820] flex items-center justify-center font-black text-[10px] shrink-0">
                      {(authUser.displayName || 'ک').slice(0, 1)}
                    </div>
                  )}
                  <span className="text-[10px] sm:text-xs font-black truncate max-w-[78px]">
                    {authUser.displayName || 'بازیکن'}
                  </span>
                  <button
                    type="button"
                    data-testid="btn-logout"
                    disabled={loggingOut}
                    onClick={() => void handleLogout()}
                    aria-label="خروج از حساب گوگل"
                    className="comic-btn w-6 h-6 rounded-lg bg-[#FF5252] hover:bg-[#FF6B6B] text-white flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-60"
                  >
                    <LogOut className="w-3 h-3" />
                  </button>
                </div>
              )}

              <div className="inline-flex items-center gap-1">
                <span
                  className="comic-box bg-[#FFFDF2]/95 text-[#1A1820] px-2 py-1 rounded-2xl inline-flex items-center gap-1 text-[10px] sm:text-xs font-black tabular-nums"
                  data-testid="menu-coins"
                >
                  <Coins className="w-3.5 h-3.5 text-[#F39C12] shrink-0" />
                  <span>{formatCoinsFa(profile.coins)}</span>
                </span>
                <button
                  type="button"
                  data-testid="btn-open-redeem"
                  aria-label="وارد کردن کد هدیه سکه"
                  onClick={() => setRedeemOpen(true)}
                  className="comic-btn w-7 h-7 rounded-xl bg-[#2ED573] hover:bg-[#3BE682] text-white flex items-center justify-center font-black cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4 stroke-[3]" />
                </button>
              </div>
            </div>

            {/* Equal-Size Non-Overlapping Draw Banners */}
            <div className="flex flex-col gap-1.5 sm:gap-2">
              <GalaxyDrawBanner onClick={() => setGalaxyDrawOpen(true)} />
              <EmberDragonBanner onClick={() => setEmberDragonOpen(true)} />
            </div>
          </div>

          {/* Top-Center Emblem (subtle, non-intrusive) */}
          <div
            className="fixed z-20 left-1/2 -translate-x-1/2 pointer-events-none scale-[0.58] sm:scale-[0.82] origin-top"
            style={{ top: 'max(8px, env(safe-area-inset-top))' }}
          >
            <ArenaTitleEmblem />
          </div>

          {cloudNoticeFa && (
            <div
              data-testid="cloud-notice-toast"
              className="fixed z-30 left-1/2 -translate-x-1/2 comic-box bg-[#FFD54F]/95 text-[#1A1820] text-[11px] font-black px-3.5 py-1 rounded-xl shadow pointer-events-none"
              style={{ top: 'max(58px, calc(env(safe-area-inset-top) + 50px))' }}
            >
              {cloudNoticeFa}
            </div>
          )}

          {/* Top-Right Corner: Rotating Gear Icon + Stats Icon (Icons Only) */}
          <div
            className="fixed z-30 pointer-events-auto flex items-center gap-2"
            style={{
              top: 'max(8px, env(safe-area-inset-top))',
              right: 'max(8px, env(safe-area-inset-right))',
            }}
          >
            <button
              type="button"
              data-testid="btn-open-profile"
              aria-label="آمار و پروفایل"
              onClick={() => setProfileOpen(true)}
              className="comic-btn w-10 h-10 rounded-2xl bg-[#FFFDF2]/95 hover:bg-[#FFD54F] text-[#1A1820] flex items-center justify-center cursor-pointer"
            >
              <Award className="w-5 h-5" />
            </button>

            <button
              type="button"
              aria-label="تنظیمات"
              data-testid="btn-open-settings"
              onClick={() => setSettingsOpen(true)}
              className="comic-btn w-10 h-10 rounded-2xl bg-[#FFFDF2]/95 hover:bg-[#FFD54F] text-[#1A1820] flex items-center justify-center cursor-pointer"
            >
              <Settings className="w-5 h-5 animate-spin-slow" />
            </button>
          </div>

          {/* Right-Side Column: «شروع بازی» (largest), «آنلاین (بتا)», «تجهیزات من» */}
          <div
            className="fixed z-30 pointer-events-auto flex flex-col items-stretch gap-2.5 sm:gap-3 w-[176px] sm:w-[224px] top-1/2 -translate-y-1/2 pt-6"
            style={{ right: 'max(10px, env(safe-area-inset-right))' }}
          >
            <button
              type="button"
              data-testid="btn-open-start"
              onClick={() => setMapModalOpen(true)}
              className="comic-btn w-full py-3.5 sm:py-4 px-4 rounded-2xl bg-[#2ED573] hover:bg-[#3BE682] text-white text-xl sm:text-2xl font-black comic-outline flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-current shrink-0" />
              <span>شروع بازی</span>
            </button>

            <button
              type="button"
              data-testid="btn-open-online"
              onClick={() => {
                setOnlineErrorFa(null);
                setOnlineModalOpen(true);
              }}
              className="comic-btn w-full py-2.5 sm:py-3 px-4 rounded-2xl bg-[#6C5CE7] hover:bg-[#7E70F0] text-white text-sm sm:text-base font-black comic-outline-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Users className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span>آنلاین (بتا)</span>
            </button>

            <button
              type="button"
              data-testid="btn-open-loadout"
              onClick={() => setLoadoutOpen(true)}
              className="comic-btn w-full py-2.5 sm:py-3 px-4 rounded-2xl bg-[#4FC3F7] hover:bg-[#81D4FA] text-[#1A1820] text-sm sm:text-base font-black flex items-center justify-center gap-2 cursor-pointer"
            >
              <Crosshair className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span>تجهیزات من</span>
            </button>
          </div>

          {/* Bottom-Left: Small Missions Icon Button */}
          <div
            className="fixed z-30 pointer-events-auto"
            style={{
              left: 'max(8px, env(safe-area-inset-left))',
              bottom: 'max(8px, env(safe-area-inset-bottom))',
            }}
          >
            <button
              type="button"
              data-testid="btn-open-missions"
              aria-label="مأموریت‌های روزانه"
              onClick={() => setMissionsOpen(true)}
              className="relative comic-btn w-11 h-11 rounded-2xl bg-[#FFFDF2]/95 hover:bg-[#E8F8F0] text-[#1A1820] flex items-center justify-center cursor-pointer"
            >
              <Target className="w-5 h-5 text-[#1E8449]" />
              {claimableMissionsCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF3838] border-2 border-[#1A1820] text-white text-[10px] font-black flex items-center justify-center leading-none tabular-nums">
                  {toFaDigits(claimableMissionsCount)}
                </span>
              )}
            </button>
          </div>

          {/* Bottom-Right: Optional PWA Install Button */}
          <div
            className="fixed z-30 pointer-events-auto"
            style={{
              right: 'max(10px, env(safe-area-inset-right))',
              bottom: 'max(8px, env(safe-area-inset-bottom))',
            }}
          >
            <PWAInstallButton />
          </div>

          {/* Bottom-Center: PC Key Hints (HIDDEN on touch devices) */}
          {!touchVisible && !isTouchDevice && (
            <p
              className="fixed left-1/2 -translate-x-1/2 z-20 pointer-events-none text-[11px] font-black text-[#FFFDF2] bg-[#1A1820]/65 px-3 py-1 rounded-lg text-center whitespace-nowrap"
              style={{ bottom: 'max(8px, env(safe-area-inset-bottom))' }}
            >
              حرکت: WASD · خرید: B · پرش: Space · نشستن/اسلاید: C · خشاب: R · بازرسی: I · ADS: کلیک راست / F · بمب: E
            </p>
          )}
        </div>
      )}

      {/* Playing HUD + Multi-Touch Controls */}
      {hud.mode === 'playing' && (
        <>
          <Hud
            hud={hud}
            map={mapRef.current}
            muted={settings.muted}
            hideKeyHints={touchVisible || isTouchDevice}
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

          {lobby && lobby.status === 'playing' && (
            <NetDebugOverlay stats={netDebugStats} />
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
            if (lobby) {
              void handleLeaveLobby();
            } else {
              engineRef.current?.goToTitle();
            }
          }}
        />
      )}

      {/* Match End Modal */}
      {hud.mode === 'match_end' && (
        <MatchEndModal
          hud={hud}
          onRestart={() => {
            if (lobby && netRef.current?.isHost()) {
              void netRef.current.returnToLobby();
              engineRef.current?.endOnlineMatch();
            } else {
              engineRef.current?.restartMatch();
            }
          }}
          onTitle={() => {
            setBuyMenuOpen(false);
            if (lobby) {
              void handleLeaveLobby();
            } else {
              engineRef.current?.goToTitle();
            }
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
          onStart={handleConfirmStartMatch}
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
          onOpenEmberDragonDraw={() => {
            setLoadoutOpen(false);
            setEmberDragonOpen(true);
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

      {emberDragonOpen && (
        <EmberDragonModal
          coins={profile.coins}
          cosmetics={cosmetics}
          onSpinComplete={handleEmberDragonSpinComplete}
          onEquipWonSkin={handleEquipWonSkin}
          onOpenInventory={() => {
            setEmberDragonOpen(false);
            setLoadoutOpen(true);
          }}
          onSoundTick={(step) => engineRef.current?.playDrawTick(step)}
          onSoundWin={(tier) => engineRef.current?.playDrawWin(tier)}
          onMythicFlyThrough={() => engineRef.current?.playDragonFlyThrough()}
          onClose={() => setEmberDragonOpen(false)}
        />
      )}

      {missionsOpen && (
        <MissionsModal
          coins={profile.coins}
          cosmetics={cosmetics}
          onClaimMission={handleClaimMission}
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
            profileRef.current = nextProfile;
            saveProfile(nextProfile);
            engineRef.current?.setProfile(nextProfile);
            void flushCloudSave({ profile: nextProfile });
          }}
          onSuccessSound={() => engineRef.current?.playDrawWin('legendary')}
          onClose={() => setRedeemOpen(false)}
        />
      )}

      {onlineModalOpen && authStatus === 'signed_in' && (
        <OnlineModal
          initialJoinCode={pendingInviteCode}
          busy={onlineBusy}
          errorFa={onlineErrorFa}
          onCreateLobby={() => void handleCreateLobby()}
          onJoinLobby={(code) => void handleJoinLobby(code)}
          onClose={() => {
            setOnlineModalOpen(false);
            setOnlineErrorFa(null);
          }}
        />
      )}

      {authStatus === 'signed_in' && authUser && lobby && lobby.status !== 'playing' && (
        <OnlineLobbyView
          lobby={lobby}
          myUid={authUser.uid}
          chatMessages={lobbyChat}
          noticeFa={onlineNotice}
          onSwitchTeam={(team) => void netRef.current?.switchTeam(team)}
          onToggleReady={() => void netRef.current?.toggleReady()}
          onStartCountdown={() => void netRef.current?.startCountdown()}
          onUpdateSettings={(partial: Partial<LobbySettings>) => void netRef.current?.updateSettings(partial)}
          onKickPlayer={(uid) => void netRef.current?.kickPlayer(uid)}
          onSendQuickChat={(text) => void netRef.current?.sendQuickChat(text)}
          onLeaveLobby={() => void handleLeaveLobby()}
        />
      )}

      {/* Portrait Rotate-Your-Phone Overlay (only after sign-in; login works in both portrait & landscape) */}
      <RotateOverlay visible={authStatus === 'signed_in' && isPortrait} />
    </main>
  );
}
