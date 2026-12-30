import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Award, BadgeCheck, Crosshair, Flame, LogOut, Play, Plus, Settings, Sliders, Target, Users, WifiOff } from 'lucide-react';
import { MenuPromoCarousel } from './components/MenuPromoCarousel';
import { TouchControls } from './components/TouchControls';
import { PookehIcon } from './components/Icons';
import { SubscriptionSettingsModal } from './components/SubscriptionSettingsModal';
import {
  getReplacedMissionsToday,
  loadSubscriptionPerks,
  PERKS_UPDATED_EVENT,
  setActiveSubscriptionFlag,
} from './game/subscriptionPerks';
import { LoginScreen } from './components/LoginScreen';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RotateOverlay } from './components/RotateOverlay';
import { ensureCloudflareProxyReady } from './game/cfProxy';
import { mapRtdbErrorFa, parseLobbyCodeFromUrl } from './game/lobbyLogic';
import type { FpsEngine } from './game/engine';
import type { OnlineNetManager } from './game/netTransport';
import { LobbyChatMessage, LobbyData, LobbySettings } from './game/onlineTypes';
import {
  enterFullscreenAndLandscape,
  isFullscreenActive,
  isPortraitViewport,
  toggleFullscreenAndLandscape,
} from './utils/fullscreen';
import {
  AppAuthUser,
  AuthProviderKind,
  clearActiveSession,
  getActiveSession,
  GUEST_UID,
  isNetworkOrTimeoutError,
  loadUidCache,
  mapFirebaseAuthErrorFa,
  reconcileCloudAndLocal,
  saveUidCache,
  setActiveSession,
  withTimeout,
} from './game/authHelpers';
import {
  CHARACTER_MAP,
  CharacterSkinDef,
  CharacterTeamId,
  claimMissionReward,
  CosmeticSaveState,
  CosmeticSkinDef,
  DailyMissionDef,
  ensureDailyMissionsCurrent,
  equipCharacterForTeam,
  equipCosmeticSkin,
  getActiveDailyMissions,
  getDefaultCosmeticState,
  KnifeDef,
  loadCosmeticState,
  MissionMetric,
  recordMissionProgress,
  sanitizeCosmeticState,
  saveCosmeticState,
  setLobbyCharacterTeam,
} from './game/cosmetics';
import { GAME_CONFIG } from './game/config';
import {
  createAccountWithEmail,
  detectUserProvider,
  isCloudflareHost,
  logoutUser,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  subscribeAuthState,
  toAppAuthUser,
  type User,
} from './game/firebase';
import {
  CfApiError,
  cfClaimMatchReward,
  cfClaimMission,
  cfLogin,
  cfLogout,
  cfMe,
  cfRegister,
  cfShopBuy,
  hasCfSessionToken,
  isCfApiHost,
  isCfUserUid,
  setCfSessionToken,
} from './game/cfApi';
import {
  BanStatusInfo,
  mapFirestoreErrorFa,
  parseCloudPayload,
  readBanStatus,
  readCloudUserDoc,
  readVerifiedStatus,
  saveUserCloudData,
  subscribeAccountStatus,
} from './game/cloudSave';
import { formatCoinsFa, toFaDigits } from './game/rules';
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
  MapId,
  ProfileStats,
} from './game/types';

const BuyMenu = lazy(() => import('./components/BuyMenu').then((m) => ({ default: m.BuyMenu })));
const CoinShopModal = lazy(() =>
  import('./components/CoinShopModal').then((m) => ({ default: m.CoinShopModal })),
);
const EmberDragonModal = lazy(() =>
  import('./components/EmberDragonModal').then((m) => ({ default: m.EmberDragonModal })),
);
const EquipmentModal = lazy(() =>
  import('./components/EquipmentModal').then((m) => ({ default: m.EquipmentModal })),
);
const GalaxyDrawModal = lazy(() =>
  import('./components/GalaxyDrawModal').then((m) => ({ default: m.GalaxyDrawModal })),
);
const Hud = lazy(() => import('./components/Hud').then((m) => ({ default: m.Hud })));
const MissionsModal = lazy(() =>
  import('./components/MissionsModal').then((m) => ({ default: m.MissionsModal })),
);
const MapDifficultyModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.MapDifficultyModal })),
);
const MatchEndModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.MatchEndModal })),
);
const PauseModal = lazy(() => import('./components/Modals').then((m) => ({ default: m.PauseModal })));
const ProfileModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.ProfileModal })),
);
const ScoreboardTable = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.ScoreboardTable })),
);
const SettingsModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.SettingsModal })),
);
const OnlineLobbyView = lazy(() =>
  import('./components/OnlineLobbyView').then((m) => ({ default: m.OnlineLobbyView })),
);
const OnlineModal = lazy(() => import('./components/OnlineModal').then((m) => ({ default: m.OnlineModal })));
const RedeemModal = lazy(() => import('./components/RedeemModal').then((m) => ({ default: m.RedeemModal })));
const AtashiVizhehModal = lazy(() => import('./components/AtashiVizhehModal').then((m) => ({ default: m.AtashiVizhehModal })));
const BanScreen = lazy(() => import('./components/BanScreen').then((m) => ({ default: m.BanScreen })));
const AccountSecurityModal = lazy(() =>
  import('./components/AccountSecurityModal').then((m) => ({ default: m.AccountSecurityModal })),
);

const ONLINE_FEATURE_ENABLED = false;

function readInitialBootState() {
  const settings = loadSettings();
  const session = getActiveSession();
  if (session) {
    const cached = loadUidCache(session.uid);
    const profile = cached ? cached.profile : loadProfile();
    const rawCosmetics = cached ? cached.cosmetics : loadCosmeticState();
    const cosmetics = ensureDailyMissionsCurrent(rawCosmetics).state;
    const favoriteLoadoutId = cached ? cached.favoriteLoadoutId : settings.favoriteLoadoutId;
    const mergedSettings =
      favoriteLoadoutId !== settings.favoriteLoadoutId
        ? { ...settings, favoriteLoadoutId }
        : settings;
    return {
      authStatus: 'signed_in' as const,
      authUser: {
        uid: session.uid,
        displayName: session.displayName,
        email: session.email,
        photoURL: session.photoURL,
        provider: session.provider,
      } as AppAuthUser,
      settings: mergedSettings,
      profile,
      cosmetics,
      updatedAt: cached?.updatedAt ?? 0,
      dirty: cached?.dirty ?? false,
      syncedCoins: cached?.syncedCoins ?? profile.coins,
      knownAdminAdjustedAt: cached?.knownAdminAdjustedAt ?? 0,
    };
  }
  return {
    authStatus: 'signed_out' as const,
    authUser: null as AppAuthUser | null,
    settings,
    profile: loadProfile(),
    cosmetics: ensureDailyMissionsCurrent(loadCosmeticState()).state,
    updatedAt: 0,
    dirty: false,
    syncedCoins: 0,
    knownAdminAdjustedAt: 0,
  };
}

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
  roundEndSummary: null,
  roundEndFlash: 0,
  roundEndFlashWin: true,
  roundEndFade: 0,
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

  const bootRef = useRef<ReturnType<typeof readInitialBootState> | null>(null);
  if (!bootRef.current) bootRef.current = readInitialBootState();
  const boot = bootRef.current;

  const [settings, setSettings] = useState<GameSettings>(() => boot.settings);
  const [profile, setProfile] = useState<ProfileStats>(() => boot.profile);
  const [cosmetics, setCosmetics] = useState<CosmeticSaveState>(() => boot.cosmetics);
  const [hud, setHud] = useState<HudSnapshot>(EMPTY_HUD);

  const [authStatus, setAuthStatus] = useState<'checking' | 'signed_out' | 'signed_in'>(
    () => boot.authStatus,
  );
  const [authUser, setAuthUser] = useState<AppAuthUser | null>(() => boot.authUser);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authBusyAction, setAuthBusyAction] = useState<'google' | 'email' | 'reset' | null>(null);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [authErrorFa, setAuthErrorFa] = useState<string | null>(null);
  const [authNoticeFa, setAuthNoticeFa] = useState<string | null>(null);
  const [cloudNoticeFa, setCloudNoticeFa] = useState<string | null>(null);
  const [banInfo, setBanInfo] = useState<BanStatusInfo | null>(null);
  const [accountVerified, setAccountVerified] = useState<boolean>(false);
  const [isOffline, setIsOffline] = useState<boolean>(
    () => typeof navigator !== 'undefined' && navigator.onLine === false,
  );
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [webglLost, setWebglLost] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [engineRetryKey, setEngineRetryKey] = useState(0);

  const authUserRef = useRef<AppAuthUser | null>(authUser);
  const profileRef = useRef<ProfileStats>(profile);
  const cosmeticsRef = useRef<CosmeticSaveState>(cosmetics);
  const settingsRef = useRef<GameSettings>(settings);
  const modeRef = useRef<HudSnapshot['mode']>(hud.mode);
  const pendingStartMapRef = useRef<MapId | null>(null);
  const shopOpenRef = useRef(false);
  const gameplayDirtyCloudRef = useRef(false);
  const cloudSyncTimerRef = useRef<number | null>(null);
  /** UID for which the FIRST Firestore read has actually succeeded. Blocks all uploads until set! */
  const cloudReadSucceededUidRef = useRef<string | null>(null);
  const lastLocalUpdatedAtRef = useRef<number>(boot.updatedAt);
  const localDirtyRef = useRef<boolean>(boot.dirty);
  const syncedCoinsRef = useRef<number>(boot.syncedCoins);
  const knownAdminAdjustedAtRef = useRef<number>(boot.knownAdminAdjustedAt);
  const bannedRef = useRef<boolean>(false);
  const syncInFlightRef = useRef<boolean>(false);
  const explicitSignInRef = useRef<boolean>(false);
  const sessionResolvedOnceRef = useRef<boolean>(false);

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
  const [accountSecurityOpen, setAccountSecurityOpen] = useState(false);
  const [coinShopOpen, setCoinShopOpen] = useState(false);
  const [redeemOpen, setRedeemOpen] = useState(false);
  const [buyMenuOpen, setBuyMenuOpen] = useState(false);
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [tabHeld, setTabHeld] = useState(false);
  const [onlineSoonToast, setOnlineSoonToast] = useState(false);
  const onlineSoonTimerRef = useRef<number | null>(null);
  const lobbyHeroDragRef = useRef<{ pointerId: number; lastX: number } | null>(null);

  // Online P2P Multiplayer state (lazy-loaded on demand)
  const [onlineModalOpen, setOnlineModalOpen] = useState(false);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const [onlineErrorFa, setOnlineErrorFa] = useState<string | null>(null);
  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const code = parseLobbyCodeFromUrl(window.location.href);
    if (!ONLINE_FEATURE_ENABLED) {
      if (code) {
        try {
          const url = new URL(window.location.href);
          url.searchParams.delete('lobby');
          window.history.replaceState({}, '', url.toString());
        } catch {}
      }
      return null;
    }
    return code;
  });
  const [lobby, setLobby] = useState<LobbyData | null>(null);
  const [lobbyChat, setLobbyChat] = useState<LobbyChatMessage[]>([]);
  const [onlineNotice, setOnlineNotice] = useState<{ text: string; kind: 'info' | 'warn' | 'error' } | null>(null);
  const netRef = useRef<OnlineNetManager | null>(null);
  const startingMatchRef = useRef(false);
  const netInitPromiseRef = useRef<Promise<OnlineNetManager> | null>(null);
  const onlineNoticeTimerRef = useRef<number | null>(null);
  const onlineMatchStartedCodeRef = useRef<string | null>(null);
  const onlineLoadedSentCodeRef = useRef<string | null>(null);
  const inviteAutoJoinedRef = useRef(false);

  const [isSubscribed, setIsSubscribed] = useState(false);
  const [subDaysLeft, setSubDaysLeft] = useState(0);
  const [atashiVizhehOpen, setAtashiVizhehOpen] = useState(false);
  const [subSettingsOpen, setSubSettingsOpen] = useState(false);
  const [subPerks, setSubPerks] = useState(() => loadSubscriptionPerks());
  const [incomingEmote, setIncomingEmote] = useState<{ name: string; emoji: string; labelFa: string; seq: number } | null>(null);
  const lastSeenChatIdRef = useRef<string | null>(null);
  const emoteSeqRef = useRef(0);

  useEffect(() => {
    setActiveSubscriptionFlag(isSubscribed);
  }, [isSubscribed]);

  useEffect(() => {
    const syncPerks = () => setSubPerks(loadSubscriptionPerks());
    window.addEventListener(PERKS_UPDATED_EVENT, syncPerks);
    return () => window.removeEventListener(PERKS_UPDATED_EVENT, syncPerks);
  }, []);

  // Forward incoming online emote messages to floating in-match emote bubble
  useEffect(() => {
    if (lobbyChat.length === 0) return;
    const latest = lobbyChat[lobbyChat.length - 1];
    if (!latest || latest.id === lastSeenChatIdRef.current) return;
    lastSeenChatIdRef.current = latest.id;
    if (latest.uid === authUser?.uid) return;
    const m = /^EMOTE:([^:]+):(.+)$/.exec(latest.text);
    if (m) {
      emoteSeqRef.current += 1;
      setIncomingEmote({ name: latest.name, emoji: m[1], labelFa: m[2], seq: emoteSeqRef.current });
    }
  }, [lobbyChat, authUser?.uid]);

  useEffect(() => {
    if (!authUser || authUser.provider === 'guest') {
      setIsSubscribed(false);
      setSubDaysLeft(0);
      return;
    }
    let active = true;
    void import('./game/subscriptionService').then(({ readSubscriptionStatus }) => {
      if (!active) return;
      readSubscriptionStatus(authUser.uid).then((st) => {
        if (!active) return;
        setIsSubscribed(st.isSubscribed);
        setSubDaysLeft(st.daysLeft);
      }).catch(() => {});
    });
    return () => {
      active = false;
    };
  }, [authUser?.uid]);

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
    accountSecurityOpen ||
    coinShopOpen ||
    redeemOpen ||
    onlineModalOpen ||
    logoutConfirmOpen ||
    atashiVizhehOpen ||
    subSettingsOpen ||
    buyMenuOpen;

  const persistUidLocal = useCallback(
    (
      nextProfile: ProfileStats,
      nextCosmetics: CosmeticSaveState,
      nextFavoriteLoadoutId: string,
      dirty: boolean,
      updatedAtOverride?: number,
      syncedCoinsOverride?: number,
      knownAdminAdjustedAtOverride?: number,
    ) => {
      const ts = updatedAtOverride ?? Date.now();
      lastLocalUpdatedAtRef.current = ts;
      localDirtyRef.current = dirty;
      if (typeof syncedCoinsOverride === 'number' && Number.isFinite(syncedCoinsOverride)) {
        syncedCoinsRef.current = syncedCoinsOverride;
      }
      if (typeof knownAdminAdjustedAtOverride === 'number' && Number.isFinite(knownAdminAdjustedAtOverride)) {
        knownAdminAdjustedAtRef.current = knownAdminAdjustedAtOverride;
      }
      saveProfile(nextProfile);
      saveCosmeticState(nextCosmetics);
      const user = authUserRef.current;
      if (user) {
        saveUidCache({
          uid: user.uid,
          profile: nextProfile,
          cosmetics: nextCosmetics,
          favoriteLoadoutId: nextFavoriteLoadoutId,
          updatedAt: ts,
          dirty,
          syncedCoins: syncedCoinsRef.current,
          knownAdminAdjustedAt: knownAdminAdjustedAtRef.current,
        });
      }
    },
    [],
  );

  const flushCloudSave = useCallback(
    async (overrides?: {
      profile?: ProfileStats;
      cosmetics?: CosmeticSaveState;
      favoriteLoadoutId?: string;
    }) => {
      const user = authUserRef.current;
      const nextProfile = overrides?.profile ?? profileRef.current;
      const nextCosmetics = overrides?.cosmetics ?? cosmeticsRef.current;
      const nextLoadout = overrides?.favoriteLoadoutId ?? settingsRef.current.favoriteLoadoutId;
      const ts = Date.now();

      // Always persist locally keyed by uid first (even if offline or before first cloud read)
      persistUidLocal(nextProfile, nextCosmetics, nextLoadout, user?.provider !== 'guest', ts);

      if (!user || user.provider === 'guest' || bannedRef.current) return;
      // CRITICAL: Never upload before the first successful cloud read for this uid!
      if (cloudReadSucceededUidRef.current !== user.uid) {
        return;
      }
      if (cloudSyncTimerRef.current !== null) {
        window.clearTimeout(cloudSyncTimerRef.current);
        cloudSyncTimerRef.current = null;
      }
      try {
        const saved = await saveUserCloudData({
          user,
          profile: nextProfile,
          cosmetics: nextCosmetics,
          favoriteLoadoutId: nextLoadout,
          updatedAt: ts,
          syncedCoins: syncedCoinsRef.current,
          knownAdminAdjustedAt: knownAdminAdjustedAtRef.current,
        });
        if (authUserRef.current?.uid === user.uid) {
          localDirtyRef.current = false;
          syncedCoinsRef.current = saved.coins;
          knownAdminAdjustedAtRef.current = saved.adminAdjustedAt;

          const resolvedProfile =
            saved.coins !== nextProfile.coins
              ? { ...nextProfile, coins: saved.coins }
              : nextProfile;
          if (saved.coins !== nextProfile.coins) {
            setProfile(resolvedProfile);
            profileRef.current = resolvedProfile;
            saveProfile(resolvedProfile);
            engineRef.current?.setProfile(resolvedProfile);
          }

          saveUidCache({
            uid: user.uid,
            profile: resolvedProfile,
            cosmetics: nextCosmetics,
            favoriteLoadoutId: nextLoadout,
            updatedAt: ts,
            dirty: false,
            syncedCoins: saved.coins,
            knownAdminAdjustedAt: saved.adminAdjustedAt,
          });
          setIsOffline(false);
          setCloudNoticeFa((prev) => (prev && (prev.includes('خطا') || prev.includes('آفلاین')) ? null : prev));
        }
      } catch (err) {
        console.warn('Firestore save warning:', err);
        if (isNetworkOrTimeoutError(err)) {
          setIsOffline(true);
        } else {
          setCloudNoticeFa(mapFirestoreErrorFa(err));
        }
      }
    },
    [persistUidLocal],
  );

  const scheduleCloudSave = useCallback(() => {
    const user = authUserRef.current;
    if (!user || user.provider === 'guest' || bannedRef.current) return;
    if (cloudSyncTimerRef.current !== null) {
      window.clearTimeout(cloudSyncTimerRef.current);
    }
    cloudSyncTimerRef.current = window.setTimeout(() => {
      cloudSyncTimerRef.current = null;
      void flushCloudSave();
    }, 900);
  }, [flushCloudSave]);

  const showTransientCloudNotice = useCallback((msg: string, ms = 3600) => {
    setCloudNoticeFa(msg);
    window.setTimeout(() => {
      setCloudNoticeFa((prev) => (prev === msg ? null : prev));
    }, ms);
  }, []);

  const syncUserWithCloud = useCallback(
    async (user: AppAuthUser) => {
      if (user.provider === 'guest' || syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      try {
        const [banStatus, verifiedStatus, docRes] = await Promise.all([
          readBanStatus(user.uid),
          readVerifiedStatus(user.uid),
          readCloudUserDoc(user.uid),
        ]);
        if (authUserRef.current?.uid !== user.uid) return;

        setAccountVerified(verifiedStatus);
        if (banStatus.banned) {
          bannedRef.current = true;
          setBanInfo(banStatus);
          engineRef.current?.endOnlineMatch();
          engineRef.current?.goToTitle();
          engineRef.current?.setAuthLocked(true);
          return;
        }
        bannedRef.current = false;
        setBanInfo(null);
        engineRef.current?.setAuthLocked(false);

        const { exists, data } = docRes;

        // First cloud read succeeded — uploads are now safely unlocked for this uid!
        cloudReadSucceededUidRef.current = user.uid;
        setIsOffline(false);

        const parsed = parseCloudPayload(data, getEmptyProfile(), cosmeticsRef.current, settingsRef.current.favoriteLoadoutId);
        const reconciled = reconcileCloudAndLocal({
          local: {
            profile: profileRef.current,
            cosmetics: cosmeticsRef.current,
            favoriteLoadoutId: settingsRef.current.favoriteLoadoutId,
            updatedAt: lastLocalUpdatedAtRef.current,
            dirty: localDirtyRef.current,
            syncedCoins: syncedCoinsRef.current,
            knownAdminAdjustedAt: knownAdminAdjustedAtRef.current,
          },
          cloud: {
            exists,
            profile: parsed.profile,
            cosmetics: parsed.cosmetics,
            favoriteLoadoutId: parsed.favoriteLoadoutId,
            updatedAt: parsed.updatedAt,
            adminAdjustedAt: parsed.adminAdjustedAt,
          },
        });

        const checkedMissions = ensureDailyMissionsCurrent(reconciled.cosmetics);

        if (reconciled.source === 'cloud') {
          setProfile(reconciled.profile);
          profileRef.current = reconciled.profile;
          setCosmetics(checkedMissions.state);
          cosmeticsRef.current = checkedMissions.state;
          engineRef.current?.setProfile(reconciled.profile);
          engineRef.current?.setCosmetics(checkedMissions.state);

          if (reconciled.favoriteLoadoutId !== settingsRef.current.favoriteLoadoutId) {
            const nextSettings = {
              ...settingsRef.current,
              favoriteLoadoutId: reconciled.favoriteLoadoutId,
            };
            setSettings(nextSettings);
            settingsRef.current = nextSettings;
            saveSettings(nextSettings);
            engineRef.current?.updateSettings(nextSettings);
          }

          persistUidLocal(
            reconciled.profile,
            checkedMissions.state,
            reconciled.favoriteLoadoutId,
            checkedMissions.changed,
            checkedMissions.changed ? Date.now() : reconciled.updatedAt,
            reconciled.profile.coins,
            reconciled.adminAdjustedAt ?? undefined,
          );
          if (checkedMissions.changed || reconciled.shouldUpload) {
            void saveUserCloudData({
              user,
              profile: reconciled.profile,
              cosmetics: checkedMissions.state,
              favoriteLoadoutId: reconciled.favoriteLoadoutId,
              updatedAt: lastLocalUpdatedAtRef.current,
              syncedCoins: reconciled.profile.coins,
              knownAdminAdjustedAt: reconciled.adminAdjustedAt ?? undefined,
            })
              .then((saved) => {
                if (authUserRef.current?.uid === user.uid) {
                  syncedCoinsRef.current = saved.coins;
                  knownAdminAdjustedAtRef.current = saved.adminAdjustedAt;
                }
              })
              .catch(() => {});
          }
          setCloudNoticeFa((prev) => (prev && prev.includes('آفلاین') ? null : prev));
        } else {
          // Local is newer or cloud doc does not exist -> push local safely
          const saved = await saveUserCloudData({
            user,
            profile: reconciled.profile,
            cosmetics: checkedMissions.state,
            favoriteLoadoutId: reconciled.favoriteLoadoutId,
            updatedAt: reconciled.updatedAt,
            createdAt: !exists ? Date.now() : undefined,
            syncedCoins: reconciled.profile.coins,
            knownAdminAdjustedAt: reconciled.adminAdjustedAt ?? undefined,
          });
          if (authUserRef.current?.uid !== user.uid) return;
          const finalProfile =
            saved.coins !== reconciled.profile.coins
              ? { ...reconciled.profile, coins: saved.coins }
              : reconciled.profile;
          if (saved.coins !== reconciled.profile.coins) {
            setProfile(finalProfile);
            profileRef.current = finalProfile;
            engineRef.current?.setProfile(finalProfile);
          }
          persistUidLocal(
            finalProfile,
            checkedMissions.state,
            reconciled.favoriteLoadoutId,
            false,
            reconciled.updatedAt,
            saved.coins,
            saved.adminAdjustedAt,
          );
          if (reconciled.migrated) {
            showTransientCloudNotice('اطلاعات محلی شما با حساب ابری همگام شد!');
          }
        }
      } catch (err) {
        console.warn('Background cloud sync deferred:', err);
        if (authUserRef.current?.uid !== user.uid) return;
        if (isNetworkOrTimeoutError(err) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
          setIsOffline(true);
        } else {
          setCloudNoticeFa(mapFirestoreErrorFa(err));
        }
      } finally {
        syncInFlightRef.current = false;
      }
    },
    [persistUidLocal, showTransientCloudNotice],
  );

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
    let cancelled = false;
    let createdEngine: FpsEngine | null = null;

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

    setEngineError(null);
    setWebglLost(false);
    void import('./game/engine')
      .then(({ FpsEngine: EngineCtor }) => {
        if (cancelled || !mountRef.current) return;
        try {
          const engine = new EngineCtor(
            el,
            settingsRef.current,
            (snap) => {
              if (engineRef.current) mapRef.current = engineRef.current.getArenaMap();
              modeRef.current = snap.mode;
              setHud(snap);
            },
            (nextProfile, persistCloud) => {
              const prevMatchesWon = profileRef.current.matchesWon;
              const activeUser = authUserRef.current;
              const isCf = isCfUserUid(activeUser?.uid);
              setProfile(nextProfile);
              profileRef.current = nextProfile;
              if (persistCloud) {
                gameplayDirtyCloudRef.current = false;
                void flushCloudSave({ profile: nextProfile, cosmetics: cosmeticsRef.current });
                if (isCf && activeUser && nextProfile.matchesWon > prevMatchesWon) {
                  void cfClaimMatchReward(true)
                    .then((res) => {
                      if (authUserRef.current?.uid !== activeUser.uid) return;
                      const serverCoins = Math.max(0, Math.floor(Number(res.nextCoins) || 0));
                      const synced = { ...profileRef.current, coins: serverCoins };
                      setProfile(synced);
                      profileRef.current = synced;
                      syncedCoinsRef.current = serverCoins;
                      saveProfile(synced);
                      engineRef.current?.setProfile(synced);
                      persistUidLocal(
                        synced,
                        cosmeticsRef.current,
                        settingsRef.current.favoriteLoadoutId,
                        false,
                        res.updatedAt ?? Date.now(),
                        serverCoins,
                        knownAdminAdjustedAtRef.current,
                      );
                    })
                    .catch((err) => {
                      if (err instanceof CfApiError && err.code !== 'cooldown') {
                        showTransientCloudNotice(err.messageFa);
                      }
                    });
                }
              } else {
                gameplayDirtyCloudRef.current = true;
                persistUidLocal(
                  nextProfile,
                  cosmeticsRef.current,
                  settingsRef.current.favoriteLoadoutId,
                  activeUser?.provider !== 'guest',
                );
              }
            },
            false,
            cosmeticsRef.current,
            handleMissionEvt,
            (lost) => setWebglLost(lost),
            (fatalMsg) => setEngineError(fatalMsg),
          );
          engine.setProfile(profileRef.current);
          engine.setCosmetics(cosmeticsRef.current);
          engine.setAuthLocked(authUserRef.current === null || bannedRef.current);
          engine.setShopOpen(shopOpenRef.current);
          createdEngine = engine;
          engineRef.current = engine;
          mapRef.current = engine.getArenaMap();
          setEngineError(null);

          if (netRef.current) {
            wireEngineOnlineCallbacks(netRef.current);
          }
          if (pendingStartMapRef.current) {
            const queuedMap = pendingStartMapRef.current;
            pendingStartMapRef.current = null;
            void engine
              .preloadCharactersForMatch(2500)
              .catch(() => {})
              .finally(() => {
                if (engineRef.current === engine && !cancelled) {
                  engine.startMatch(queuedMap);
                }
              });
          }
        } catch (err) {
          console.error('FpsEngine init failed:', err);
          const msg = err instanceof Error ? err.message : String(err);
          if (!cancelled) {
            setEngineError(msg || 'خطا در راه‌اندازی گرافیک سه‌بعدی (WebGL)');
          }
        }
      })
      .catch((err) => {
        console.error('FpsEngine module load failed:', err);
        const msg = err instanceof Error ? err.message : String(err);
        if (!cancelled) {
          setEngineError(msg || 'خطا در بارگذاری موتور سه‌بعدی بازی');
        }
      });

    return () => {
      cancelled = true;
      createdEngine?.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineRetryKey]);

  const handleRetryEngine = useCallback(() => {
    setEngineError(null);
    setWebglLost(false);
    setEngineRetryKey((k) => k + 1);
  }, []);

  const closeAllOverlays = useCallback(() => {
    setBuyMenuOpen(false);
    setScoreboardOpen(false);
    setSettingsOpen(false);
    setMapModalOpen(false);
    setLoadoutOpen(false);
    setGalaxyDrawOpen(false);
    setEmberDragonOpen(false);
    setMissionsOpen(false);
    setProfileOpen(false);
    setAccountSecurityOpen(false);
    setCoinShopOpen(false);
    setRedeemOpen(false);
    setOnlineModalOpen(false);
    setLogoutConfirmOpen(false);
    setAtashiVizhehOpen(false);
    setSubSettingsOpen(false);
  }, []);

  const activateLocalUserSession = useCallback(
    (appUser: AppAuthUser, options?: { syncCloud?: boolean; isNewEmailAccount?: boolean }) => {
      const cached = loadUidCache(appUser.uid);
      const emptyProfile = getEmptyProfile();
      const emptyCosmetics = ensureDailyMissionsCurrent(getDefaultCosmeticState()).state;
      const nextProfile = cached ? cached.profile : emptyProfile;
      const nextCosmetics = cached ? ensureDailyMissionsCurrent(cached.cosmetics).state : emptyCosmetics;
      const nextLoadout = cached ? cached.favoriteLoadoutId : settingsRef.current.favoriteLoadoutId;
      const nextUpdatedAt = cached?.updatedAt ?? 0;
      const nextDirty = options?.isNewEmailAccount ? true : (cached?.dirty ?? false);
      const nextSyncedCoins = cached?.syncedCoins ?? nextProfile.coins;
      const nextKnownAdminAdjustedAt = cached?.knownAdminAdjustedAt ?? 0;

      authUserRef.current = appUser;
      bannedRef.current = false;
      setBanInfo(null);
      setAccountVerified(false);
      setAuthUser(appUser);
      setAvatarFailed(false);
      setAuthErrorFa(null);
      setAuthNoticeFa(null);
      setProfile(nextProfile);
      profileRef.current = nextProfile;
      setCosmetics(nextCosmetics);
      cosmeticsRef.current = nextCosmetics;
      lastLocalUpdatedAtRef.current = nextUpdatedAt;
      localDirtyRef.current = nextDirty;
      syncedCoinsRef.current = nextSyncedCoins;
      knownAdminAdjustedAtRef.current = nextKnownAdminAdjustedAt;
      cloudReadSucceededUidRef.current = null;

      if (nextLoadout !== settingsRef.current.favoriteLoadoutId) {
        const nextSettings = { ...settingsRef.current, favoriteLoadoutId: nextLoadout };
        setSettings(nextSettings);
        settingsRef.current = nextSettings;
        saveSettings(nextSettings);
        engineRef.current?.updateSettings(nextSettings);
      }

      setActiveSession({
        uid: appUser.uid,
        displayName: appUser.displayName,
        email: appUser.email,
        photoURL: appUser.photoURL,
        provider: appUser.provider,
        updatedAt: Date.now(),
      });
      saveProfile(nextProfile);
      saveCosmeticState(nextCosmetics);
      saveUidCache({
        uid: appUser.uid,
        profile: nextProfile,
        cosmetics: nextCosmetics,
        favoriteLoadoutId: nextLoadout,
        updatedAt: nextUpdatedAt,
        dirty: nextDirty,
        syncedCoins: nextSyncedCoins,
        knownAdminAdjustedAt: nextKnownAdminAdjustedAt,
      });

      engineRef.current?.setProfile(nextProfile);
      engineRef.current?.setCosmetics(nextCosmetics);
      engineRef.current?.setAuthLocked(false);
      setAuthStatus('signed_in');

      if (options?.syncCloud !== false && appUser.provider !== 'guest') {
        void syncUserWithCloud(appUser);
      }
    },
    [syncUserWithCloud],
  );

  // Background lazy Firebase auth restoration & sync (never blocks initial menu!)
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
        equippedCharacterIdBlue: 'char_ronin',
        equippedCharacterIdRed: 'char_classic',
        lobbyCharacterTeam: 'blue',
        luckyDraw2WonIds: [],
      };
      const capProfile: ProfileStats = { ...profileRef.current, coins: 50000 };
      setProfile(capProfile);
      profileRef.current = capProfile;
      setCosmetics(capCosmetics);
      cosmeticsRef.current = capCosmetics;
      const capUser: AppAuthUser = {
        uid: 'cap-user',
        displayName: 'بازیکن تست',
        email: null,
        photoURL: null,
        provider: 'guest',
      };
      setAuthUser(capUser);
      setAuthStatus('signed_in');
      engineRef.current?.setProfile(capProfile);
      engineRef.current?.setCosmetics(capCosmetics);
      engineRef.current?.setAuthLocked(false);
      return;
    }

    let active = true;
    let unsubscribe: (() => void) | null = null;
    const initialUser = authUserRef.current;

    // If booting into a cached non-guest session, start a 10s offline watchdog
    const watchdogTimer =
      initialUser && initialUser.provider !== 'guest'
        ? window.setTimeout(() => {
            if (!active || sessionResolvedOnceRef.current) return;
            setIsOffline(true);
          }, 10000)
        : null;

    // Check if returning from Cloudflare Google OAuth or if we have a CF token
    if (typeof window !== 'undefined' && window.location) {
      const searchParams = new URLSearchParams(window.location.search);
      const urlToken = searchParams.get('token');
      const authErr = searchParams.get('auth_error');
      if (authErr) {
        setAuthErrorFa('ورود با حساب گوگل با خطا مواجه شد.');
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, '', cleanUrl);
      }
      if (urlToken) {
        setCfSessionToken(urlToken);
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, '', cleanUrl);
      }
    }

    if (hasCfSessionToken() || (initialUser && initialUser.uid.startsWith('u_'))) {
      void cfMe()
        .then((res) => {
          if (!active || !res?.user) return;
          sessionResolvedOnceRef.current = true;
          if (watchdogTimer !== null) window.clearTimeout(watchdogTimer);
          const appUser: AppAuthUser = {
            uid: res.user.uid,
            displayName: res.user.displayName,
            email: res.user.email,
            photoURL: res.user.photoURL,
            provider: (res.user.provider === 'google' ? 'google' : 'email') as AuthProviderKind,
          };
          activateLocalUserSession(appUser, { syncCloud: true });
        })
        .catch(() => {});
    }

    // Start Cloudflare edge proxy probe immediately (non-blocking) and defer Firebase SDK load slightly
    void ensureCloudflareProxyReady();
    const deferTimer = window.setTimeout(() => {
      if (!active) return;
      void withTimeout(
        subscribeAuthState((fbUser) => {
          if (!active) return;
          sessionResolvedOnceRef.current = true;
          if (watchdogTimer !== null) window.clearTimeout(watchdogTimer);

          const current = authUserRef.current;

          if (!fbUser) {
            // Guest or Cloudflare D1 users never need a Firebase session
            if (current?.provider === 'guest' || current?.uid?.startsWith('u_') || hasCfSessionToken()) return;
            // Ignore transient null while an explicit sign-in call is finishing
            if (explicitSignInRef.current) return;
            // If offline, keep cached local session active instead of kicking user out
            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
              if (current) setIsOffline(true);
              return;
            }
            // Confirmed invalid session on a previously cached non-guest account -> preserve per-uid local data!
            if (current) {
              clearActiveSession();
              cloudReadSucceededUidRef.current = null;
              bannedRef.current = false;
              syncedCoinsRef.current = 0;
              knownAdminAdjustedAtRef.current = 0;
              setBanInfo(null);
              setAccountVerified(false);
              authUserRef.current = null;
              setAuthUser(null);
              setFirebaseUser(null);
              setAvatarFailed(false);
              closeAllOverlays();
              setAuthStatus('signed_out');
              setAuthNoticeFa('نشست حساب شما منقضی شده است. اطلاعات شما روی دستگاه محفوظ است؛ لطفاً دوباره وارد شوید.');
              engineRef.current?.setAuthLocked(true);
            }
            return;
          }

          // Real Firebase user restored (Google or Email)
          setIsOffline(false);
          setFirebaseUser(fbUser);
          const provider = detectUserProvider(fbUser, current?.provider === 'google' ? 'google' : 'email');
          const appUser = toAppAuthUser(fbUser, provider);
          // Avoid wiping displayName if newly created email user hasn't propagated profile yet
          if (!appUser.displayName || appUser.displayName === 'بازیکن') {
            if (current?.uid === appUser.uid && current.displayName && current.displayName !== 'بازیکن') {
              appUser.displayName = current.displayName;
            }
          }

          const sameUid = current?.uid === appUser.uid;
          if (sameUid) {
            authUserRef.current = appUser;
            setAuthUser(appUser);
            setActiveSession({
              uid: appUser.uid,
              displayName: appUser.displayName,
              email: appUser.email,
              photoURL: appUser.photoURL,
              provider: appUser.provider,
              updatedAt: Date.now(),
            });
            engineRef.current?.setAuthLocked(bannedRef.current);
            setAuthStatus('signed_in');
            void syncUserWithCloud(appUser);
          } else {
            activateLocalUserSession(appUser, { syncCloud: true });
          }
        }),
        GAME_CONFIG.authTimeoutMs,
        'auth-subscribe',
      )
        .then((unsub) => {
          if (!active) {
            unsub();
            return;
          }
          unsubscribe = unsub;
        })
        .catch((err) => {
          console.warn('Lazy Firebase auth init deferred (offline/slow):', err);
          if (active && authUserRef.current && authUserRef.current.provider !== 'guest') {
            setIsOffline(true);
          }
        });
    }, 60);

    return () => {
      active = false;
      window.clearTimeout(deferTimer);
      if (watchdogTimer !== null) window.clearTimeout(watchdogTimer);
      if (unsubscribe) unsubscribe();
      if (cloudSyncTimerRef.current !== null) {
        window.clearTimeout(cloudSyncTimerRef.current);
      }
    };
  }, [activateLocalUserSession, closeAllOverlays, syncUserWithCloud]);

  // Real-time listeners for ban status, verified badge, and admin coin adjustments
  useEffect(() => {
    if (authStatus !== 'signed_in' || !authUser || authUser.provider === 'guest') {
      return;
    }
    let active = true;
    let unsub: (() => void) | null = null;

    void subscribeAccountStatus({
      uid: authUser.uid,
      onBanChange: (ban) => {
        if (!active || authUserRef.current?.uid !== authUser.uid) return;
        bannedRef.current = ban.banned;
        if (ban.banned) {
          setBanInfo(ban);
          engineRef.current?.endOnlineMatch();
          engineRef.current?.goToTitle();
          engineRef.current?.setAuthLocked(true);
          closeAllOverlays();
        } else {
          setBanInfo(null);
          engineRef.current?.setAuthLocked(false);
        }
      },
      onVerifiedChange: (verified) => {
        if (!active || authUserRef.current?.uid !== authUser.uid) return;
        setAccountVerified(verified);
      },
      onSubscriptionChange: (subInfo) => {
        if (!active || authUserRef.current?.uid !== authUser.uid) return;
        setIsSubscribed(subInfo.isSubscribed);
        setSubDaysLeft(subInfo.daysLeft);
      },
      onAdminBalanceUpdate: (serverCoins, serverAdminAdjustedAt) => {
        if (!active || authUserRef.current?.uid !== authUser.uid) return;
        if (serverAdminAdjustedAt <= knownAdminAdjustedAtRef.current) return;

        const delta = localDirtyRef.current ? profileRef.current.coins - syncedCoinsRef.current : 0;
        const resolvedCoins = Math.max(0, serverCoins + delta);
        knownAdminAdjustedAtRef.current = serverAdminAdjustedAt;
        syncedCoinsRef.current = serverCoins;

        const nextProfile = { ...profileRef.current, coins: resolvedCoins };
        setProfile(nextProfile);
        profileRef.current = nextProfile;
        saveProfile(nextProfile);
        engineRef.current?.setProfile(nextProfile);

        const nextTs =
          delta === 0
            ? Math.max(lastLocalUpdatedAtRef.current, serverAdminAdjustedAt)
            : lastLocalUpdatedAtRef.current;
        if (delta === 0) {
          lastLocalUpdatedAtRef.current = nextTs;
        }
        saveUidCache({
          uid: authUser.uid,
          profile: nextProfile,
          cosmetics: cosmeticsRef.current,
          favoriteLoadoutId: settingsRef.current.favoriteLoadoutId,
          updatedAt: nextTs,
          dirty: delta !== 0,
          syncedCoins: serverCoins,
          knownAdminAdjustedAt: serverAdminAdjustedAt,
        });
        if (delta !== 0) {
          scheduleCloudSave();
        }
        showTransientCloudNotice('موجودی پوکه شما توسط مدیریت به‌روزرسانی شد.');
      },
    })
      .then((fn) => {
        if (!active) {
          fn();
          return;
        }
        unsub = fn;
      })
      .catch(() => {});

    return () => {
      active = false;
      if (unsub) unsub();
    };
  }, [authStatus, authUser?.uid, authUser?.provider, closeAllOverlays, scheduleCloudSave, showTransientCloudNotice]);

  // Automatic retry when connection comes back or periodically while offline/dirty
  useEffect(() => {
    const retryIfNeeded = () => {
      const user = authUserRef.current;
      if (!user || user.provider === 'guest' || bannedRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setIsOffline(true);
        return;
      }
      if (cloudReadSucceededUidRef.current !== user.uid || localDirtyRef.current || isOffline) {
        void syncUserWithCloud(user);
      }
    };
    const onOnline = () => {
      setIsOffline(false);
      retryIfNeeded();
    };
    const onOffline = () => {
      setIsOffline(true);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const id = window.setInterval(retryIfNeeded, 25000);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.clearInterval(id);
    };
  }, [isOffline, syncUserWithCloud]);

  // Automatic 00:00 Asia/Tehran daily mission rollover (live even if app stays open)
  useEffect(() => {
    const checkRollover = () => {
      const { state: next, changed } = ensureDailyMissionsCurrent(cosmeticsRef.current);
      if (changed) {
        setCosmetics(next);
        cosmeticsRef.current = next;
        persistUidLocal(
          profileRef.current,
          next,
          settingsRef.current.favoriteLoadoutId,
          authUserRef.current?.provider !== 'guest',
        );
        engineRef.current?.setCosmetics(next);
        scheduleCloudSave();
      }
    };
    checkRollover();
    const id = window.setInterval(checkRollover, 1000);
    return () => window.clearInterval(id);
  }, [persistUidLocal, scheduleCloudSave]);

  const handleGoogleSignIn = async () => {
    if (authBusyAction) return;
    setAuthBusyAction('google');
    setAuthErrorFa(null);
    setAuthNoticeFa(null);
    explicitSignInRef.current = true;
    try {
      if (isCloudflareHost()) {
        window.location.href = '/api/auth/google';
        return;
      }
      const fbUser = await signInWithGoogle();
      if (fbUser) {
        setFirebaseUser(fbUser);
        const appUser = toAppAuthUser(fbUser, 'google');
        activateLocalUserSession(appUser, { syncCloud: true });
      }
    } catch (err) {
      if (isCfApiHost()) {
        window.location.href = '/api/auth/google';
        return;
      }
      setAuthErrorFa(mapFirebaseAuthErrorFa(err, { mode: 'google' }));
    } finally {
      explicitSignInRef.current = false;
      setAuthBusyAction(null);
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    if (authBusyAction) return;
    setAuthBusyAction('email');
    setAuthErrorFa(null);
    setAuthNoticeFa(null);
    explicitSignInRef.current = true;
    try {
      if (isCfApiHost()) {
        try {
          const res = await cfLogin({ email, password });
          if (res?.user) {
            const appUser: AppAuthUser = {
              uid: res.user.uid,
              displayName: res.user.displayName,
              email: res.user.email,
              photoURL: res.user.photoURL,
              provider: 'email',
            };
            activateLocalUserSession(appUser, { syncCloud: true });
            return;
          }
        } catch (cfErr) {
          if (cfErr instanceof CfApiError && cfErr.status !== 503) {
            throw cfErr;
          }
        }
      }
      const fbUser = await signInWithEmail(email, password);
      setFirebaseUser(fbUser);
      const appUser = toAppAuthUser(fbUser, 'email');
      activateLocalUserSession(appUser, { syncCloud: true });
    } catch (err) {
      if (err instanceof CfApiError) {
        setAuthErrorFa(err.messageFa);
      } else {
        const isGoogleEmail =
          Boolean(err && typeof err === 'object' && 'isGoogleEmail' in err && (err as { isGoogleEmail?: boolean }).isGoogleEmail);
        setAuthErrorFa(mapFirebaseAuthErrorFa(err, { mode: 'signin', isGoogleEmail }));
      }
    } finally {
      explicitSignInRef.current = false;
      setAuthBusyAction(null);
    }
  };

  const handleEmailSignUp = async (name: string, email: string, password: string) => {
    if (authBusyAction) return;
    setAuthBusyAction('email');
    setAuthErrorFa(null);
    setAuthNoticeFa(null);
    explicitSignInRef.current = true;
    try {
      if (isCfApiHost()) {
        try {
          const res = await cfRegister({ email, password, displayName: name });
          if (res?.user) {
            const appUser: AppAuthUser = {
              uid: res.user.uid,
              displayName: res.user.displayName,
              email: res.user.email,
              photoURL: res.user.photoURL,
              provider: 'email',
            };
            activateLocalUserSession(appUser, { syncCloud: true, isNewEmailAccount: true });
            return;
          }
        } catch (cfErr) {
          if (cfErr instanceof CfApiError && cfErr.status !== 503) {
            throw cfErr;
          }
        }
      }
      const fbUser = await createAccountWithEmail(name, email, password);
      setFirebaseUser(fbUser);
      const appUser = toAppAuthUser(fbUser, 'email');
      appUser.displayName = name.trim() || appUser.displayName;
      activateLocalUserSession(appUser, { syncCloud: true, isNewEmailAccount: true });
    } catch (err) {
      if (err instanceof CfApiError) {
        setAuthErrorFa(err.messageFa);
      } else {
        const isGoogleEmail =
          Boolean(err && typeof err === 'object' && 'isGoogleEmail' in err && (err as { isGoogleEmail?: boolean }).isGoogleEmail);
        setAuthErrorFa(mapFirebaseAuthErrorFa(err, { mode: 'signup', isGoogleEmail }));
      }
    } finally {
      explicitSignInRef.current = false;
      setAuthBusyAction(null);
    }
  };

  const handleForgotPassword = async (email: string): Promise<boolean> => {
    if (authBusyAction) return false;
    setAuthBusyAction('reset');
    setAuthErrorFa(null);
    setAuthNoticeFa(null);
    try {
      await sendPasswordReset(email);
      return true;
    } catch (err) {
      setAuthErrorFa(mapFirebaseAuthErrorFa(err, { mode: 'reset' }));
      return false;
    } finally {
      setAuthBusyAction(null);
    }
  };

  const handleGuestSignIn = () => {
    if (authBusyAction) return;
    const guestUser: AppAuthUser = {
      uid: GUEST_UID,
      displayName: 'بازیکن مهمان',
      email: null,
      photoURL: null,
      provider: 'guest',
    };
    activateLocalUserSession(guestUser, { syncCloud: false });
  };

  const pushOnlineNotice = useCallback((text: string, kind: 'info' | 'warn' | 'error' = 'info') => {
    setOnlineNotice({ text, kind });
    if (onlineNoticeTimerRef.current !== null) window.clearTimeout(onlineNoticeTimerRef.current);
    onlineNoticeTimerRef.current = window.setTimeout(() => {
      setOnlineNotice((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  }, []);

  const wireEngineOnlineCallbacks = useCallback((net: OnlineNetManager) => {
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
  }, []);

  const showOnlineSoonToast = useCallback(() => {
    setOnlineSoonToast(true);
    if (onlineSoonTimerRef.current !== null) window.clearTimeout(onlineSoonTimerRef.current);
    onlineSoonTimerRef.current = window.setTimeout(() => {
      onlineSoonTimerRef.current = null;
      setOnlineSoonToast(false);
    }, 2600);
  }, []);

  // Lazy-load OnlineNetManager only when online mode is needed (keeps startup fast & edge-proxied)
  const ensureOnlineNet = useCallback(async (): Promise<OnlineNetManager> => {
    if (!ONLINE_FEATURE_ENABLED) {
      throw new Error('حالت آنلاین به زودی!');
    }
    if (netRef.current) return netRef.current;
    if (!netInitPromiseRef.current) {
      netInitPromiseRef.current = (async () => {
        try {
          await ensureCloudflareProxyReady().catch(() => false);
          const { OnlineNetManager: NetMgr } = await import('./game/netTransport');
          const net = new NetMgr({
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
            onClientInput: (fromUid, input) => engineRef.current?.applyRemoteClientInput(fromUid, input),
            onClientFire: (fromUid, action) => engineRef.current?.handleRemoteClientFire(fromUid, action),
            onClientMelee: (fromUid, action) => engineRef.current?.handleRemoteClientMelee(fromUid, action),
            onClientGrenade: (fromUid, action) => engineRef.current?.handleRemoteClientGrenade(fromUid, action),
            onClientBuyRequest: (fromUid, itemId) => engineRef.current?.handleRemoteClientBuy(fromUid, itemId),
            onClientSkipBuyRequest: () => engineRef.current?.handleRemoteClientSkipBuy(),
            onAuthSnapshot: (snap) => engineRef.current?.applyAuthoritativeSnapshot(snap),
            onShotFx: (ev) => engineRef.current?.applyHostShotFx(ev),
            onKillEvent: (ev) => engineRef.current?.applyHostKillEvent(ev),
            onBuyResult: (res) => engineRef.current?.applyHostBuyResult(res),
            onAudioEvent: (ev) => engineRef.current?.applyHostAudioEvent(ev),
          });
          netRef.current = net;
          wireEngineOnlineCallbacks(net);
          return net;
        } catch (err) {
          netInitPromiseRef.current = null;
          throw err;
        }
      })();
    }
    return netInitPromiseRef.current;
  }, [pushOnlineNotice, wireEngineOnlineCallbacks]);

  useEffect(() => {
    return () => {
      if (onlineNoticeTimerRef.current !== null) window.clearTimeout(onlineNoticeTimerRef.current);
      if (onlineSoonTimerRef.current !== null) window.clearTimeout(onlineSoonTimerRef.current);
      netRef.current?.dispose();
      netRef.current = null;
      netInitPromiseRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (netRef.current) wireEngineOnlineCallbacks(netRef.current);
  }, [authStatus, wireEngineOnlineCallbacks]);

  // Keep equipped skins synced into lobby when cosmetics change
  useEffect(() => {
    if (lobby && netRef.current) {
      netRef.current.updateCosmetics(cosmetics);
    }
  }, [cosmetics, lobby?.code]);

  // Auto-open lobby from invite link (?lobby=123456) right after Google/Email sign-in
  useEffect(() => {
    if (!ONLINE_FEATURE_ENABLED) return;
    if (
      authStatus !== 'signed_in' ||
      !authUser ||
      authUser.provider === 'guest' ||
      !pendingInviteCode ||
      inviteAutoJoinedRef.current
    ) {
      return;
    }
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
    void ensureOnlineNet()
      .then((net) => net.joinLobby(codeToJoin, authUser, cosmeticsRef.current))
      .then(() => {
        setOnlineModalOpen(false);
        setPendingInviteCode(null);
      })
      .catch((err) => {
        setOnlineErrorFa(mapRtdbErrorFa(err));
      })
      .finally(() => setOnlineBusy(false));
  }, [authStatus, authUser, pendingInviteCode, ensureOnlineNet]);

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
      void engineRef.current?.preloadCharactersForMatch(2500);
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

    return () => {
      window.clearInterval(netTick);
    };
  }, [lobby?.code, lobby?.status, authUser]);

  const handleCreateLobby = async () => {
    if (!ONLINE_FEATURE_ENABLED) {
      showOnlineSoonToast();
      return;
    }
    if (!authUser) return;
    if (authUser.provider === 'guest') {
      setOnlineErrorFa('برای بازی آنلاین، لطفاً ابتدا با ایمیل یا حساب گوگل وارد شوید.');
      return;
    }
    setOnlineBusy(true);
    setOnlineErrorFa(null);
    try {
      const net = await ensureOnlineNet();
      await net.createLobby(authUser, cosmeticsRef.current, {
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
    if (!ONLINE_FEATURE_ENABLED) {
      showOnlineSoonToast();
      return;
    }
    if (!authUser) return;
    if (authUser.provider === 'guest') {
      setOnlineErrorFa('برای بازی آنلاین، لطفاً ابتدا با ایمیل یا حساب گوگل وارد شوید.');
      return;
    }
    setOnlineBusy(true);
    setOnlineErrorFa(null);
    try {
      const net = await ensureOnlineNet();
      await net.joinLobby(code, authUser, cosmeticsRef.current);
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
    const net = netRef.current;
    setLobby(null);
    setLobbyChat([]);
    if (net) {
      await withTimeout(net.leaveLobby(), 2500, 'leave-lobby').catch(() => {});
    }
  };

  const handleRequestLogout = () => {
    setLogoutConfirmOpen(true);
  };

  const handleConfirmLogout = () => {
    const prevUser = authUserRef.current;
    const prevLobby = lobby;
    const net = netRef.current;

    // 1) Immediately clear active session flag (keeps per-uid cached data safe!)
    clearActiveSession();
    cloudReadSucceededUidRef.current = null;
    if (cloudSyncTimerRef.current !== null) {
      window.clearTimeout(cloudSyncTimerRef.current);
      cloudSyncTimerRef.current = null;
    }

    // 2) Immediately update UI back to login screen and clear in-memory state — NEVER hangs offline!
    const emptyProfile = getEmptyProfile();
    const emptyCosmetics = ensureDailyMissionsCurrent(getDefaultCosmeticState()).state;
    authUserRef.current = null;
    lastLocalUpdatedAtRef.current = 0;
    localDirtyRef.current = false;
    syncedCoinsRef.current = 0;
    knownAdminAdjustedAtRef.current = 0;
    bannedRef.current = false;
    setBanInfo(null);
    setAccountVerified(false);
    setAuthUser(null);
    setFirebaseUser(null);
    setAvatarFailed(false);
    setAuthErrorFa(null);
    setAuthNoticeFa(null);
    setCloudNoticeFa(null);
    setProfile(emptyProfile);
    profileRef.current = emptyProfile;
    setCosmetics(emptyCosmetics);
    cosmeticsRef.current = emptyCosmetics;
    setLobby(null);
    setLobbyChat([]);
    closeAllOverlays();
    setAuthStatus('signed_out');
    engineRef.current?.setProfile(emptyProfile);
    engineRef.current?.setCosmetics(emptyCosmetics);
    engineRef.current?.endOnlineMatch();
    engineRef.current?.goToTitle();
    engineRef.current?.setAuthLocked(true);

    // 3) Best-effort background cleanup with short timeouts
    if (prevLobby && net) {
      void withTimeout(net.leaveLobby(), 2000, 'logout-leave-lobby').catch(() => {});
    }
    if (prevUser && prevUser.provider !== 'guest') {
      void logoutUser();
      if (isCfApiHost() || hasCfSessionToken()) {
        void cfLogout();
      }
    }
  };

  // Pause hidden game scene while shop, lucky draws, or loadout modals are open for instant zero-lag feel
  useEffect(() => {
    const isShop = buyMenuOpen || galaxyDrawOpen || emberDragonOpen || loadoutOpen;
    shopOpenRef.current = isShop;
    engineRef.current?.setShopOpen(isShop);
  }, [buyMenuOpen, galaxyDrawOpen, emberDragonOpen, loadoutOpen]);

  // Keyboard shortcuts: Tab scoreboard + B buy menu toggle
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (banInfo?.banned) return;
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
        !emberDragonOpen &&
        !missionsOpen &&
        !profileOpen &&
        !accountSecurityOpen &&
        !coinShopOpen &&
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
  }, [
    banInfo?.banned,
    hud.mode,
    buyMenuOpen,
    settingsOpen,
    mapModalOpen,
    loadoutOpen,
    galaxyDrawOpen,
    emberDragonOpen,
    missionsOpen,
    profileOpen,
    accountSecurityOpen,
    coinShopOpen,
    redeemOpen,
  ]);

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

  const applyServerEconomySnapshot = (
    nextCoins: number,
    nextCosmetics?: CosmeticSaveState,
    updatedAt?: number,
  ) => {
    const safeCoins = Math.max(0, Math.floor(Number(nextCoins) || 0));
    const nextProfile = { ...profileRef.current, coins: safeCoins };
    setProfile(nextProfile);
    profileRef.current = nextProfile;
    syncedCoinsRef.current = safeCoins;
    saveProfile(nextProfile);
    engineRef.current?.setProfile(nextProfile);

    const resolvedCosmetics = nextCosmetics ?? cosmeticsRef.current;
    if (nextCosmetics) {
      setCosmetics(nextCosmetics);
      cosmeticsRef.current = nextCosmetics;
      saveCosmeticState(nextCosmetics);
      engineRef.current?.setCosmetics(nextCosmetics);
    }

    persistUidLocal(
      nextProfile,
      resolvedCosmetics,
      settingsRef.current.favoriteLoadoutId,
      false,
      updatedAt ?? Date.now(),
      safeCoins,
      knownAdminAdjustedAtRef.current,
    );
  };

  const handleEquipKnife = (knifeId: string) => {
    if (!cosmetics.ownedKnifeIds.includes(knifeId)) return;
    applyCosmeticsUpdate({ ...cosmetics, equippedKnifeId: knifeId });
  };

  const handleBuyKnife = (knife: KnifeDef) => {
    if (cosmetics.ownedKnifeIds.includes(knife.id)) return;
    if (isCfUserUid(authUserRef.current?.uid)) {
      void cfShopBuy({ kind: 'knife', itemId: knife.id })
        .then((res) => {
          const nextCos = sanitizeCosmeticState({
            ...cosmeticsRef.current,
            ...(res.cosmetics as Partial<CosmeticSaveState>),
          });
          applyServerEconomySnapshot(res.nextCoins, nextCos, res.updatedAt);
        })
        .catch((err) => {
          showTransientCloudNotice(
            err instanceof CfApiError ? err.messageFa : 'خطا در خرید چاقو از سرور.',
          );
        });
      return;
    }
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

  const handleEquipCharacter = (charId: string, team: CharacterTeamId) => {
    applyCosmeticsUpdate(equipCharacterForTeam(cosmetics, charId, team));
  };

  const handleBuyCharacter = (char: CharacterSkinDef, team: CharacterTeamId) => {
    if (cosmetics.ownedCharacterIds.includes(char.id)) return;
    if (isCfUserUid(authUserRef.current?.uid)) {
      void cfShopBuy({ kind: 'character', itemId: char.id, team })
        .then((res) => {
          const nextCos = sanitizeCosmeticState({
            ...cosmeticsRef.current,
            ...(res.cosmetics as Partial<CosmeticSaveState>),
          });
          applyServerEconomySnapshot(res.nextCoins, nextCos, res.updatedAt);
        })
        .catch((err) => {
          showTransientCloudNotice(
            err instanceof CfApiError ? err.messageFa : 'خطا در خرید کاراکتر از سرور.',
          );
        });
      return;
    }
    const nextProfile = spendProfileCoins(char.unlockCoins);
    if (!nextProfile) return;
    const withOwned: CosmeticSaveState = {
      ...cosmetics,
      ownedCharacterIds: [...cosmetics.ownedCharacterIds, char.id],
    };
    applyCosmeticsUpdate(equipCharacterForTeam(withOwned, char.id, team), nextProfile);
  };

  const handleSetLobbyCharacterTeam = (team: CharacterTeamId) => {
    applyCosmeticsUpdate(setLobbyCharacterTeam(cosmetics, team));
  };

  const handleEquipSkin = (targetId: string, skinId: string | null) => {
    applyCosmeticsUpdate(equipCosmeticSkin(cosmetics, targetId, skinId));
  };

  const handleBuySkin = (skin: CosmeticSkinDef) => {
    if (!skin.shopPriceCoins || cosmetics.ownedSkinIds.includes(skin.id)) return;
    if (isCfUserUid(authUserRef.current?.uid)) {
      void cfShopBuy({ kind: 'skin', itemId: skin.id })
        .then((res) => {
          const nextCos = sanitizeCosmeticState({
            ...cosmeticsRef.current,
            ...(res.cosmetics as Partial<CosmeticSaveState>),
          });
          applyServerEconomySnapshot(res.nextCoins, nextCos, res.updatedAt);
        })
        .catch((err) => {
          showTransientCloudNotice(
            err instanceof CfApiError ? err.messageFa : 'خطا در خرید پوسته از سرور.',
          );
        });
      return;
    }
    const nextProfile = spendProfileCoins(skin.shopPriceCoins);
    if (!nextProfile) return;
    const unlocked: CosmeticSaveState = {
      ...cosmetics,
      ownedSkinIds: [...cosmetics.ownedSkinIds, skin.id],
    };
    applyCosmeticsUpdate(equipCosmeticSkin(unlocked, skin.targetId, skin.id), nextProfile);
  };

  const handleGalaxySpinComplete = (nextState: CosmeticSaveState, nextCoins: number) => {
    if (isCfUserUid(authUserRef.current?.uid)) {
      applyServerEconomySnapshot(nextCoins, nextState);
      return;
    }
    const nextProfile = { ...profile, coins: nextCoins };
    setProfile(nextProfile);
    profileRef.current = nextProfile;
    saveProfile(nextProfile);
    engineRef.current?.setProfile(nextProfile);
    applyCosmeticsUpdate(nextState, nextProfile);
  };

  const handleEmberDragonSpinComplete = (nextState: CosmeticSaveState, nextCoins: number) => {
    if (isCfUserUid(authUserRef.current?.uid)) {
      applyServerEconomySnapshot(nextCoins, nextState);
      return;
    }
    const nextProfile = { ...profile, coins: nextCoins };
    setProfile(nextProfile);
    profileRef.current = nextProfile;
    saveProfile(nextProfile);
    engineRef.current?.setProfile(nextProfile);
    applyCosmeticsUpdate(nextState, nextProfile);
  };

  const handleEquipWonSkin = (skin: CosmeticSkinDef) => {
    if (skin.targetType === 'character') {
      const charTeam: CharacterTeamId =
        CHARACTER_MAP[skin.targetId]?.team ?? cosmetics.lobbyCharacterTeam ?? 'blue';
      const equipped = equipCharacterForTeam(cosmetics, skin.targetId, charTeam);
      applyCosmeticsUpdate(setLobbyCharacterTeam(equipped, charTeam));
    } else if (skin.targetType === 'knife') {
      const nextWithKnife: CosmeticSaveState = { ...cosmetics, equippedKnifeId: skin.targetId };
      applyCosmeticsUpdate(equipCosmeticSkin(nextWithKnife, skin.targetId, skin.id));
    } else {
      applyCosmeticsUpdate(equipCosmeticSkin(cosmetics, skin.targetId, skin.id));
    }
  };

  const handleClaimMission = (mission: DailyMissionDef) => {
    if (isCfUserUid(authUserRef.current?.uid)) {
      void cfClaimMission(mission.id)
        .then((res) => {
          const nextCos = sanitizeCosmeticState({
            ...cosmeticsRef.current,
            ...(res.cosmetics as Partial<CosmeticSaveState>),
          });
          applyServerEconomySnapshot(res.nextCoins, nextCos, res.updatedAt);
          engineRef.current?.playDrawWin('legendary');
        })
        .catch((err) => {
          showTransientCloudNotice(
            err instanceof CfApiError ? err.messageFa : 'خطا در دریافت جایزه مأموریت.',
          );
        });
      return;
    }
    const includeVipExtras = Boolean(isSubscribed && subPerks.extraMissions);
    const replacedMap = isSubscribed ? getReplacedMissionsToday(subPerks) : {};
    const multiplier = isSubscribed && subPerks.doubleRewards ? 2 : 1;
    const res = claimMissionReward(cosmetics, mission.id, profile.coins, Date.now(), {
      multiplier,
      includeVipExtras,
      replacedMap,
    });
    if (!res.ok) return;
    const nextProfile = { ...profile, coins: res.nextCoins };
    setProfile(nextProfile);
    profileRef.current = nextProfile;
    saveProfile(nextProfile);
    engineRef.current?.setProfile(nextProfile);
    applyCosmeticsUpdate(res.nextState, nextProfile);
    engineRef.current?.playDrawWin('legendary');
  };

  const activeMissions = getActiveDailyMissions(cosmetics, Date.now(), {
    includeVipExtras: Boolean(isSubscribed && subPerks.extraMissions),
    replacedMap: isSubscribed ? getReplacedMissionsToday(subPerks) : {},
  });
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
    const engine = engineRef.current;
    if (engine) {
      if (startingMatchRef.current) return;
      startingMatchRef.current = true;
      const chosenMap = settings.mapId;
      showTransientCloudNotice('در حال آماده‌سازی مدل‌ها و نقشه سه‌بعدی...', 2600);
      void engine
        .preloadCharactersForMatch(2500)
        .catch(() => {})
        .finally(() => {
          startingMatchRef.current = false;
          if (engineRef.current === engine) {
            setCloudNoticeFa((prev) =>
              prev === 'در حال آماده‌سازی مدل‌ها و نقشه سه‌بعدی...' ? null : prev,
            );
            engine.startMatch(chosenMap);
          }
        });
    } else if (engineError) {
      showTransientCloudNotice('خطا در گرافیک سه‌بعدی؛ روی تلاش مجدد بزنید.', 2800);
    } else {
      pendingStartMapRef.current = settings.mapId;
      showTransientCloudNotice('در حال آماده‌سازی نقشه سه‌بعدی...', 2400);
    }
  };

  return (
    <main
      className="fixed inset-0 w-full h-[100dvh] overflow-hidden overscroll-none bg-[#070D19]"
      style={{ touchAction: 'none', userSelect: 'none' }}
      dir="rtl"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {engineError && (
        <div
          dir="rtl"
          role="alert"
          data-testid="engine-error-overlay"
          className="fixed inset-0 z-[95] flex items-center justify-center bg-[#070D19]/92 backdrop-blur-md p-4 text-center"
        >
          <div className="rounded-3xl bg-[#0D1629]/95 border border-[#FF5722]/45 shadow-[0_18px_48px_rgba(0,0,0,0.65)] max-w-sm w-full p-5 flex flex-col gap-3 text-white">
            <h2 className="text-base sm:text-lg font-black text-[#FF6B6B]">خطا در راه‌اندازی گرافیک سه‌بعدی</h2>
            <p className="text-xs font-bold leading-relaxed text-slate-300">
              نمایشگر سه‌بعدی (WebGL) نتوانست اجرا شود. لطفاً دوباره تلاش کنید.
            </p>
            <div className="text-[11px] font-mono bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-orange-200 break-words" dir="ltr">
              {engineError}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                data-testid="btn-retry-engine"
                onClick={handleRetryEngine}
                className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#FF5722] to-[#FF4757] hover:from-[#FF6B35] hover:to-[#FF5E6C] text-white text-sm font-black cursor-pointer shadow-lg"
              >
                تلاش مجدد
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-black cursor-pointer"
              >
                بارگذاری مجدد
              </button>
            </div>
          </div>
        </div>
      )}

      {webglLost && !engineError && (
        <div
          dir="rtl"
          role="alert"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#070D19]/90 backdrop-blur-md p-4 text-center"
        >
          <div className="rounded-3xl bg-[#0D1629]/95 border border-[#FF9F43]/45 shadow-[0_18px_48px_rgba(0,0,0,0.65)] max-w-sm w-full p-5 flex flex-col gap-3 text-white">
            <h2 className="text-lg font-black text-[#FF9F43]">تصویر بازی موقتاً قطع شد</h2>
            <p className="text-xs font-bold leading-relaxed text-slate-300">
              گرافیک دستگاه موقتاً از دسترس خارج شد. می‌توانید صبر کنید تا خودکار برگردد یا دوباره تلاش کنید.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRetryEngine}
                className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#FF5722] to-[#FF9F43] text-white text-sm font-black cursor-pointer"
              >
                تلاش مجدد
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="py-2.5 px-4 rounded-xl bg-white/10 border border-white/15 text-white text-xs font-black cursor-pointer"
              >
                تازه‌سازی
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auth Loading / Login Screen (first screen when no cached session) */}
      {authStatus !== 'signed_in' && (
        <LoginScreen
          mode={authStatus === 'checking' ? 'checking' : 'login'}
          busyAction={authBusyAction}
          errorFa={authErrorFa}
          noticeFa={authNoticeFa}
          onClearError={() => setAuthErrorFa(null)}
          onGoogleSignIn={handleGoogleSignIn}
          onEmailSignIn={handleEmailSignIn}
          onEmailSignUp={handleEmailSignUp}
          onForgotPassword={handleForgotPassword}
          onGuestSignIn={handleGuestSignIn}
        />
      )}

      {/* Main Menu Overlay — Night-Tactical Mobile Landscape over live 3D Character Stage */}
      {authStatus === 'signed_in' && !banInfo?.banned && hud.mode === 'title' && !anyModalOpen && !lobby && (
        <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between">
          {/* Subtle top & side vignettes to ensure razor-sharp contrast over the 3D scene */}
          <div
            className="fixed inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse at 50% 52%, transparent 30%, rgba(5,10,20,0.52) 100%), linear-gradient(180deg, rgba(6,11,22,0.72) 0%, transparent 24%, transparent 82%, rgba(6,11,22,0.55) 100%)',
            }}
            aria-hidden="true"
          />

          {/* TOP BAR: Single crisp non-overlapping glass row */}
          <header
            dir="rtl"
            className="relative z-40 w-full flex items-center justify-between gap-2 pointer-events-none"
            style={{
              paddingTop: 'max(8px, env(safe-area-inset-top))',
              paddingLeft: 'max(10px, env(safe-area-inset-left))',
              paddingRight: 'max(10px, env(safe-area-inset-right))',
            }}
          >
            {/* Right cluster (RTL start): Profile chip + پوکه balance */}
            <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 min-w-0">
              {authUser && (
                <button
                  type="button"
                  data-testid="menu-user-card"
                  aria-label="تنظیمات حساب و امنیت"
                  title="حساب و امنیت"
                  style={{ touchAction: 'manipulation' }}
                  onClick={() => {
                    if (authUser.provider === 'guest') {
                      showTransientCloudNotice('برای مدیریت حساب و امنیت، لطفاً با حساب کاربری وارد شوید.');
                      return;
                    }
                    setAccountSecurityOpen(true);
                  }}
                  className="flex items-center gap-1.5 bg-[#0B1325]/75 hover:bg-[#152340]/90 active:scale-[0.98] backdrop-blur-md border border-white/12 hover:border-white/25 text-white rounded-2xl pl-2.5 pr-1.5 py-1 shadow-[0_6px_20px_rgba(0,0,0,0.35)] min-w-0 max-w-[205px] sm:max-w-[260px] cursor-pointer transition-all"
                >
                  {authUser.photoURL && !avatarFailed ? (
                    <img
                      src={authUser.photoURL}
                      alt={authUser.displayName ?? 'آواتار کاربر'}
                      onError={() => setAvatarFailed(true)}
                      referrerPolicy="no-referrer"
                      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl object-cover shrink-0 border ${
                        isSubscribed ? 'border-[#FF7043] shadow-[0_0_10px_rgba(255,87,34,0.45)]' : 'border-white/20'
                      }`}
                    />
                  ) : (
                    <div
                      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-gradient-to-br from-[#FF5722] to-[#FF9F43] text-white flex items-center justify-center font-black text-xs shrink-0 border ${
                        isSubscribed ? 'border-[#FFD54F]' : 'border-white/20'
                      }`}
                    >
                      {(authUser.displayName || 'ک').slice(0, 1)}
                    </div>
                  )}
                  <div className="flex items-center gap-1 min-w-0">
                    <span
                      className={`text-[11px] sm:text-xs font-black truncate max-w-[92px] sm:max-w-[132px] ${
                        isSubscribed && subPerks.gradientName
                          ? 'bg-gradient-to-r from-[#FF6B6B] via-[#FFD54F] to-[#FF6B35] bg-clip-text text-transparent'
                          : 'text-white'
                      }`}
                    >
                      {authUser.displayName || 'بازیکن'}
                    </span>
                    {accountVerified && (
                      <span title="حساب تاییدشده (ادمین)" className="inline-flex items-center shrink-0">
                        <BadgeCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#38BDF8]" />
                      </span>
                    )}
                    {isSubscribed && subPerks.fireTick && (
                      <span title="اشتراک آتشی ویژه" className="inline-flex items-center shrink-0">
                        <Flame className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-[#FF5722] text-[#FF9F43] animate-pulse" />
                      </span>
                    )}
                  </div>
                </button>
              )}

              {(isOffline || authUser?.provider === 'guest') && (
                <span
                  data-testid="offline-badge"
                  className="bg-amber-500/20 border border-amber-400/35 text-amber-200 px-2 py-1 rounded-xl inline-flex items-center gap-1 text-[10px] font-black shrink-0 backdrop-blur-md"
                >
                  <WifiOff className="w-3 h-3 shrink-0" />
                  <span className="hidden sm:inline">{authUser?.provider === 'guest' ? 'مهمان' : 'آفلاین'}</span>
                </span>
              )}

              {/* پوکه Balance + '+' button */}
              <div className="flex items-center bg-[#0B1325]/75 backdrop-blur-md border border-white/12 rounded-2xl p-1 pl-1 gap-1 shadow-[0_6px_20px_rgba(0,0,0,0.35)] shrink-0">
                <span
                  className="px-1.5 inline-flex items-center gap-1 text-[11px] sm:text-xs font-black text-[#FFD54F] tabular-nums"
                  data-testid="menu-coins"
                >
                  <PookehIcon className="w-4 h-4 shrink-0" />
                  <span>{formatCoinsFa(profile.coins)}</span>
                </span>
                <button
                  type="button"
                  data-testid="btn-open-coin-shop"
                  aria-label="افزایش پوکه و فروشگاه"
                  title="فروشگاه پوکه"
                  onClick={() => setCoinShopOpen(true)}
                  style={{ touchAction: 'manipulation' }}
                  className="w-6 h-6 sm:w-7 sm:h-7 rounded-xl bg-gradient-to-br from-[#FF9F43] to-[#FF5722] hover:brightness-110 text-white flex items-center justify-center cursor-pointer active:scale-95 shrink-0 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[3]" />
                </button>
              </div>
            </div>

            {/* Left cluster (RTL end): Icon buttons — Subscription Settings, Missions, Stats, Settings, Logout */}
            <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
              {isSubscribed && (
                <button
                  type="button"
                  data-testid="btn-open-sub-settings"
                  onClick={() => setSubSettingsOpen(true)}
                  title="تنظیمات اشتراک آتشی ویژه"
                  aria-label="تنظیمات اشتراک"
                  style={{ touchAction: 'manipulation' }}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-[#FF5722]/90 to-[#FF4757]/90 hover:brightness-110 border border-[#FFD54F]/45 text-white flex items-center justify-center cursor-pointer active:scale-95 shadow-[0_6px_18px_rgba(255,87,34,0.35)]"
                >
                  <Sliders className="w-4 h-4 text-[#FFD54F]" />
                </button>
              )}

              <button
                type="button"
                data-testid="btn-open-missions"
                aria-label="مأموریت‌های روزانه"
                title="مأموریت‌ها"
                onClick={() => setMissionsOpen(true)}
                style={{ touchAction: 'manipulation' }}
                className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#0B1325]/75 hover:bg-[#152340]/90 backdrop-blur-md border border-white/12 text-slate-100 flex items-center justify-center cursor-pointer active:scale-95"
              >
                <Target className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-[#34D399]" />
                {claimableMissionsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#FF4757] border border-[#070D19] text-white text-[9px] font-black flex items-center justify-center leading-none tabular-nums">
                    {toFaDigits(claimableMissionsCount)}
                  </span>
                )}
              </button>

              <button
                type="button"
                data-testid="btn-open-profile"
                aria-label="آمار و پروفایل"
                title="آمار"
                onClick={() => setProfileOpen(true)}
                style={{ touchAction: 'manipulation' }}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#0B1325]/75 hover:bg-[#152340]/90 backdrop-blur-md border border-white/12 text-slate-100 flex items-center justify-center cursor-pointer active:scale-95"
              >
                <Award className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-[#FFD54F]" />
              </button>

              <button
                type="button"
                aria-label="تنظیمات"
                title="تنظیمات"
                data-testid="btn-open-settings"
                onClick={() => setSettingsOpen(true)}
                style={{ touchAction: 'manipulation' }}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#0B1325]/75 hover:bg-[#152340]/90 backdrop-blur-md border border-white/12 text-slate-100 flex items-center justify-center cursor-pointer active:scale-95"
              >
                <Settings className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
              </button>

              <button
                type="button"
                data-testid="btn-logout"
                onClick={handleRequestLogout}
                aria-label="خروج از حساب"
                title="خروج"
                style={{ touchAction: 'manipulation' }}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#2A1219]/80 hover:bg-[#FF4757]/90 backdrop-blur-md border border-[#FF4757]/35 text-[#FF8A95] hover:text-white flex items-center justify-center cursor-pointer active:scale-95 transition-colors"
              >
                <LogOut className="w-4 h-4 sm:w-[18px] sm:h-[18px] pointer-events-none" />
              </button>
            </div>
          </header>

          {/* Transient Toasts */}
          {onlineSoonToast && (
            <div
              role="status"
              data-testid="online-soon-toast"
              className="fixed z-40 left-1/2 -translate-x-1/2 bg-[#0B1325]/92 backdrop-blur-md border border-[#FF9F43]/50 text-[#FFD54F] text-xs sm:text-sm font-black px-4 py-2 rounded-2xl shadow-xl pointer-events-none whitespace-nowrap"
              style={{ top: 'max(58px, calc(env(safe-area-inset-top) + 52px))' }}
            >
              حالت آنلاین به زودی!
            </div>
          )}

          {cloudNoticeFa && (
            <div
              data-testid="cloud-notice-toast"
              className="fixed z-40 left-1/2 -translate-x-1/2 bg-[#FF9F43]/95 text-[#0B1325] text-[11px] font-black px-3.5 py-1.5 rounded-xl shadow-lg pointer-events-none"
              style={{ top: 'max(58px, calc(env(safe-area-inset-top) + 52px))' }}
            >
              {cloudNoticeFa}
            </div>
          )}

          {/* MIDDLE ZONE: Left swipeable promo card + unobstructed Center 3D Hero + Right primary action stack */}
          <div
            dir="rtl"
            className="relative z-30 flex-1 w-full flex items-center justify-between gap-2 pointer-events-none"
            style={{
              paddingLeft: 'max(10px, env(safe-area-inset-left))',
              paddingRight: 'max(10px, env(safe-area-inset-right))',
            }}
          >
            {/* Right side (RTL start): Primary CTA stack */}
            <div className="pointer-events-auto flex flex-col items-stretch gap-2 sm:gap-2.5 w-[166px] sm:w-[214px] shrink-0">
              <button
                type="button"
                data-testid="btn-open-start"
                onClick={() => setMapModalOpen(true)}
                style={{ touchAction: 'manipulation' }}
                className="w-full py-3.5 sm:py-4 px-4 rounded-2xl bg-gradient-to-r from-[#FF5722] via-[#FF4757] to-[#FF6B35] hover:brightness-110 border border-[#FFD54F]/45 text-white text-lg sm:text-2xl font-black flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all shadow-[0_12px_28px_rgba(255,71,87,0.42)]"
              >
                <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-current shrink-0" />
                <span>شروع بازی</span>
              </button>

              <button
                type="button"
                data-testid="btn-open-loadout"
                onClick={() => setLoadoutOpen(true)}
                style={{ touchAction: 'manipulation' }}
                className="w-full py-2.5 sm:py-3 px-4 rounded-2xl bg-[#0B1325]/78 hover:bg-[#16233E]/92 backdrop-blur-md border border-white/14 text-white text-sm sm:text-base font-black flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all shadow-lg"
              >
                <Crosshair className="w-4 h-4 sm:w-5 sm:h-5 text-[#38BDF8] shrink-0" />
                <span>تجهیزات</span>
              </button>

              <button
                type="button"
                data-testid="btn-open-online"
                aria-disabled={!ONLINE_FEATURE_ENABLED}
                style={{ touchAction: 'manipulation' }}
                onClick={() => {
                  if (!ONLINE_FEATURE_ENABLED) {
                    showOnlineSoonToast();
                    return;
                  }
                  setOnlineErrorFa(null);
                  setOnlineModalOpen(true);
                }}
                className={
                  ONLINE_FEATURE_ENABLED
                    ? 'w-full py-2.5 sm:py-3 px-4 rounded-2xl bg-[#6C5CE7]/85 hover:bg-[#7E70F0] backdrop-blur-md border border-violet-300/35 text-white text-sm sm:text-base font-black flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] shadow-lg'
                    : 'w-full py-2.5 sm:py-3 px-3 rounded-2xl bg-[#0B1325]/62 hover:bg-[#111D35]/78 backdrop-blur-md border border-white/10 text-slate-300 text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]'
                }
              >
                <Users className="w-4 h-4 shrink-0 text-slate-400" />
                <span className="whitespace-nowrap">
                  {ONLINE_FEATURE_ENABLED ? 'آنلاین' : 'آنلاین (به زودی)'}
                </span>
              </button>
            </div>

            {/* Center: Interactive 360-degree drag area for rotating the live 3D Lobby Character */}
            <div
              data-testid="lobby-hero-rotate-area"
              className="flex-1 min-w-0 self-stretch pointer-events-auto cursor-grab active:cursor-grabbing select-none"
              style={{ touchAction: 'none' }}
              aria-label="چرخش کاراکتر لابی"
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                e.currentTarget.setPointerCapture?.(e.pointerId);
                lobbyHeroDragRef.current = { pointerId: e.pointerId, lastX: e.clientX };
              }}
              onPointerMove={(e) => {
                const drag = lobbyHeroDragRef.current;
                if (!drag || drag.pointerId !== e.pointerId) return;
                const dx = e.clientX - drag.lastX;
                drag.lastX = e.clientX;
                engineRef.current?.rotateTitleHero(dx);
              }}
              onPointerUp={(e) => {
                if (lobbyHeroDragRef.current?.pointerId === e.pointerId) {
                  lobbyHeroDragRef.current = null;
                }
              }}
              onPointerCancel={(e) => {
                if (lobbyHeroDragRef.current?.pointerId === e.pointerId) {
                  lobbyHeroDragRef.current = null;
                }
              }}
            />

            {/* Left side (RTL end): Single swipeable card for Galaxy Draw, Ember Dragon, and Atashi Vizheh */}
            <MenuPromoCarousel
              onOpenGalaxyDraw={() => setGalaxyDrawOpen(true)}
              onOpenEmberDragon={() => setEmberDragonOpen(true)}
              onOpenSubscription={() => setAtashiVizhehOpen(true)}
              isSubscribed={isSubscribed}
              daysLeft={subDaysLeft}
            />
          </div>

          {/* BOTTOM BAR: Optional PWA Install Button + PC Key Hints (hidden on touch) */}
          <footer
            className="relative z-30 w-full flex items-end justify-between pointer-events-none"
            style={{
              paddingBottom: 'max(8px, env(safe-area-inset-bottom))',
              paddingLeft: 'max(10px, env(safe-area-inset-left))',
              paddingRight: 'max(10px, env(safe-area-inset-right))',
            }}
          >
            <div className="pointer-events-auto">
              <PWAInstallButton />
            </div>

            {!touchVisible && !isTouchDevice && (
              <p className="mx-auto text-[10px] sm:text-[11px] font-bold text-slate-200/80 bg-[#0B1325]/65 backdrop-blur-md border border-white/10 px-3 py-1 rounded-xl text-center whitespace-nowrap">
                حرکت: WASD · خرید: B · پرش: Space · نشستن/اسلاید: C · خشاب: R · بازرسی: F · ADS: کلیک راست · بمب: E
              </p>
            )}

            <div className="w-8 shrink-0" aria-hidden="true" />
          </footer>
        </div>
      )}

      {/* Playing HUD + Multi-Touch Controls */}
      {hud.mode === 'playing' && (
        <Suspense fallback={null}>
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
            isSubscribed={isSubscribed}
            playerDisplayName={authUser?.displayName || 'بازیکن'}
            incomingEmote={incomingEmote}
            onSendEmote={(em) => {
              if (lobby && netRef.current) {
                void netRef.current.sendQuickChat(`EMOTE:${em.emoji}:${em.nameFa}`);
              }
            }}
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
              isSubscribed={isSubscribed}
              isVerified={accountVerified}
              onClose={scoreboardOpen ? () => setScoreboardOpen(false) : undefined}
            />
          )}

        </Suspense>
      )}

      {/* Pause Modal */}
      {hud.mode === 'paused' && !settingsOpen && (
        <Suspense fallback={null}>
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
        </Suspense>
      )}

      {/* Match End Modal */}
      {hud.mode === 'match_end' && (
        <Suspense fallback={null}>
          <MatchEndModal
            hud={hud}
            isSubscribed={isSubscribed}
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
        </Suspense>
      )}

      {/* Shared Menu Modals */}
      <Suspense fallback={null}>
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
            onSetLobbyCharacterTeam={handleSetLobbyCharacterTeam}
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
            isSubscribed={isSubscribed}
            isCfUser={isCfUserUid(authUser?.uid)}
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
            isSubscribed={isSubscribed}
            isCfUser={isCfUserUid(authUser?.uid)}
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
            isSubscribed={isSubscribed}
            onClaimMission={handleClaimMission}
            onClose={() => setMissionsOpen(false)}
          />
        )}

        {profileOpen && (
          <ProfileModal
            profile={profile}
            favoriteLoadoutId={settings.favoriteLoadoutId}
            isSubscribed={isSubscribed}
            isVerified={accountVerified}
            displayName={authUser?.displayName || 'بازیکن'}
            onReset={handleResetProfile}
            onClose={() => setProfileOpen(false)}
          />
        )}

        {accountSecurityOpen && authUser && authUser.provider !== 'guest' && (
          <AccountSecurityModal
            user={firebaseUser}
            authUser={authUser}
            isVerified={accountVerified}
            onLogout={handleConfirmLogout}
            onClose={() => setAccountSecurityOpen(false)}
            onNotice={(msg) => showTransientCloudNotice(msg)}
            onError={(msg) => showTransientCloudNotice(msg)}
          />
        )}

        {coinShopOpen && (
          <CoinShopModal
            coins={profile.coins}
            onOpenRedeem={() => setRedeemOpen(true)}
            onOpenAtashiVizheh={() => setAtashiVizhehOpen(true)}
            onClose={() => setCoinShopOpen(false)}
          />
        )}

        {atashiVizhehOpen && (
          <AtashiVizhehModal
            coins={profile.coins}
            authUser={authUser}
            isSubscribed={isSubscribed}
            daysLeft={subDaysLeft}
            onSubscriptionSuccess={(nextCoins, newExpiresAtMs) => {
              const nextProfile = { ...profileRef.current, coins: nextCoins };
              setProfile(nextProfile);
              profileRef.current = nextProfile;
              saveProfile(nextProfile);
              engineRef.current?.setProfile(nextProfile);
              setIsSubscribed(true);
              setSubDaysLeft(Math.max(1, Math.ceil((newExpiresAtMs - Date.now()) / (1000 * 60 * 60 * 24))));
              persistUidLocal(
                nextProfile,
                cosmeticsRef.current,
                settingsRef.current.favoriteLoadoutId,
                false,
                Date.now(),
                nextCoins,
                knownAdminAdjustedAtRef.current,
              );
            }}
            onSuccessSound={() => engineRef.current?.playDrawWin('legendary')}
            onClose={() => setAtashiVizhehOpen(false)}
          />
        )}

        {subSettingsOpen && (
          <SubscriptionSettingsModal
            coins={profile.coins}
            daysLeft={subDaysLeft}
            profile={profile}
            audio={engineRef.current?.getAudio()}
            isCfUser={isCfUserUid(authUser?.uid)}
            onCoinsChange={(nextCoins) => {
              if (isCfUserUid(authUserRef.current?.uid)) {
                applyServerEconomySnapshot(nextCoins);
                return;
              }
              const nextProfile = { ...profileRef.current, coins: nextCoins };
              setProfile(nextProfile);
              profileRef.current = nextProfile;
              saveProfile(nextProfile);
              engineRef.current?.setProfile(nextProfile);
              persistUidLocal(
                nextProfile,
                cosmeticsRef.current,
                settingsRef.current.favoriteLoadoutId,
                true,
                Date.now(),
                nextCoins,
                knownAdminAdjustedAtRef.current,
              );
              scheduleCloudSave();
            }}
            onOpenGalaxyDraw={() => setGalaxyDrawOpen(true)}
            onOpenProfileStats={() => setProfileOpen(true)}
            onClose={() => setSubSettingsOpen(false)}
          />
        )}

        {redeemOpen && (
          <RedeemModal
            coins={profile.coins}
            authUser={authUser}
            profile={profile}
            cosmetics={cosmetics}
            favoriteLoadoutId={settings.favoriteLoadoutId}
            onRedeemSuccess={(_reward, nextCoins, updatedAt) => {
              const nextProfile = { ...profileRef.current, coins: nextCoins };
              setProfile(nextProfile);
              profileRef.current = nextProfile;
              engineRef.current?.setProfile(nextProfile);
              persistUidLocal(
                nextProfile,
                cosmeticsRef.current,
                settingsRef.current.favoriteLoadoutId,
                false,
                updatedAt,
                nextCoins,
                knownAdminAdjustedAtRef.current,
              );
            }}
            onSuccessSound={() => engineRef.current?.playDrawWin('legendary')}
            onClose={() => setRedeemOpen(false)}
          />
        )}

        {ONLINE_FEATURE_ENABLED && onlineModalOpen && authStatus === 'signed_in' && (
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

        {ONLINE_FEATURE_ENABLED && authStatus === 'signed_in' && authUser && lobby && lobby.status !== 'playing' && (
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
            isSubscribed={isSubscribed}
            myDisplayName={authUser?.displayName || 'بازیکن'}
          />
        )}

        {authStatus === 'signed_in' && banInfo?.banned && (
          <BanScreen ban={banInfo} user={authUser} onLogout={handleConfirmLogout} />
        )}
      </Suspense>

      {/* Logout Confirmation Modal */}
      {logoutConfirmOpen && (
        <div
          dir="rtl"
          role="dialog"
          aria-modal="true"
          data-testid="logout-confirm-modal"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-[#1A1820]/70 p-4"
          onClick={() => setLogoutConfirmOpen(false)}
        >
          <div
            className="comic-box-lg bg-[#FFFDF2] text-[#1A1820] rounded-3xl w-full max-w-xs p-5 flex flex-col gap-4 shadow-2xl text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-black text-[#1A1820]">از حساب خارج می‌شوی؟</h2>
            <p className="text-xs font-bold text-[#636E72] leading-relaxed">
              اطلاعات و پیشرفت شما روی دستگاه محفوظ می‌ماند و می‌توانید هر زمان دوباره وارد شوید.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="btn-logout-confirm"
                onClick={handleConfirmLogout}
                style={{ touchAction: 'manipulation' }}
                className="comic-btn py-2.5 px-3 rounded-2xl bg-[#FF5252] hover:bg-[#FF6B6B] text-white text-sm font-black comic-outline-sm cursor-pointer"
              >
                بله، خروج
              </button>
              <button
                type="button"
                data-testid="btn-logout-cancel"
                onClick={() => setLogoutConfirmOpen(false)}
                style={{ touchAction: 'manipulation' }}
                className="comic-btn py-2.5 px-3 rounded-2xl bg-[#ECEFF4] hover:bg-[#E2E8F0] text-[#1A1820] text-sm font-black cursor-pointer"
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Portrait Rotate-Your-Phone Overlay (only after sign-in; login works in both portrait & landscape) */}
      <RotateOverlay visible={authStatus === 'signed_in' && !banInfo?.banned && isPortrait} />
    </main>
  );
}