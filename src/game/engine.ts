import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ARSENAL_MAP, ArsenalItem, getItem, GrenadeKind } from './arsenal';
import { FpsAudio } from './audio';
import {
  classifyMythicReloadTheme,
  classifyReloadArchetype,
  computeReloadPose,
  createReloadPoseOut,
  getReloadTimings,
  getShotgunShellSchedule,
  MythicReloadTheme,
  ReloadArchetype,
  ReloadRigAnchors,
} from './reloadAnim';
import { buildShotgunShellMesh } from './reloadParts';
import { isSubscriptionRuntimeActive, loadSubscriptionPerks } from './subscriptionPerks';
import {
  assignTeamLaneWaypoint,
  BOT_DIFFICULTY_CONFIG,
  BotAiState,
  BotPersonality,
  BotStuckState,
  canHearSound,
  computeObstacleAvoidanceSteer,
  createBotStuckState,
  findGridPathFallback,
  findWaypointPath,
  isInVisionCone,
  isSegmentClear,
  nearestWaypointId,
  normalizeAngle,
  pickCombatStrafeDir,
  pickCoverSpot,
  pickFlankWaypoint,
  pickRecoveryWaypoint,
  planBotBuy,
  sampleReactionDelaySec,
  slideVelocityAlongWalls,
  smoothWaypointPath,
  updateBotStuckState,
} from './botAi';
import { BotDeathVariant } from './characterAnim';
import {
  CosmeticSaveState,
  getDefaultCosmeticState,
  getEffectiveCharacterSkinForTeam,
  getEquippedCharacterIdForTeam,
  getEquippedSkinForTarget,
  getKnifeDef,
  getMythicTracerColor,
  MissionMetric,
  SKIN_MAP,
  SkinTier,
} from './cosmetics';
import { onAnyCharacterGltfLoaded, prefetchCharacters, preloadBothCharacters } from './characterGltfLoader';
import { buildClassicMapVisuals, ClassicMapBuildResult } from './classicMapVisuals';
import { buildKarvansaraVisuals, KarvansaraBuildResult } from './karvansaraVisuals';
import { buildNightPortVisuals, NightPortBuildResult } from './nightPortVisuals';
import { buildArenaMap, getMapCalloutFa } from './map';
import { BotRig, BotWeaponVisualKind, FpsModelFactory, invalidateTpWeaponCache } from './models';
import { onAnyGunFbxLoaded, prefetchGunFbxList } from './gunFbxLoader';
import { isSharedFbxResource } from './gunSkinEffects';
import {
  calculateGentleAimAssistYawPitch,
  clampMoney,
  computeMatchWinCoins,
  computeRefilledStock,
  computeRoundEndFade,
  computeRoundEndTimeScale,
  computeRoundReward,
  computeStereoPan,
  computeWeaponDamage,
  evaluateMatchOutcome,
  getBombBeepInterval,
  getBomberTeamForRound,
  getDefuseDuration,
  getStreakBannerText,
  hasLineOfSight,
  isRoleSwapRound,
  isSuddenDeathRound,
  rayHitTarget,
  rayHitWorldDistance,
  rayHitWorldWithNormal,
  resolveHorizontalCollisions,
  RoundMvpCandidate,
  sampleFloorHeight,
  selectRoundMvp,
} from './rules';
import { detectDefaultTouch, loadProfile, saveProfile } from './settings';
import {
  computeMapShadowFrustum,
  computeQualityProfile,
  QualityRenderProfile,
  ShadowFrustumBounds,
  TITLE_SHADOW_FRUSTUM,
} from './graphicsQuality';
import { createFpsTextures, FpsTextures } from './textures';
import {
  ActiveSlot,
  ArenaMapData,
  BLUE_BOT_ROSTER,
  BuyFeedback,
  FPS_CONSTANTS,
  GameMode,
  GameSettings,
  HudSnapshot,
  KillFeedEntry,
  LastKillBanner,
  MapId,
  MinimapBlip,
  ProfileStats,
  QualityLevel,
  RED_BOT_ROSTER,
  RoundEndReasonKind,
  RoundEndSummary,
  RoundPhase,
  ScoreboardEntry,
  StreakBanner,
  TeamId,
  WeaponSlotSnapshot,
} from './types';
import {
  assignDeterministicSpawns,
  canMigrateFromSnapshot,
  clampInputFrame,
  getBotSpawnIndex,
  PoseInterpBuffer,
  PredictionEntry,
  reconcilePrediction,
  stepPlayerPhysics,
} from './netSim';
import {
  ClientFireAction,
  ClientGrenadeAction,
  ClientInputFrame,
  ClientMeleeAction,
  INTERP_DELAY_MS,
  LobbyPlayer,
  NetAudioEvent,
  NetBuyResultEvent,
  NetKillFeedEvent,
  NetPlayerAuthState,
  NetShotEvent,
  OnlineAuthoritativeSnapshot,
} from './onlineTypes';
import { buildKnifeRig, buildWeaponRig, updateWeaponRigEffects, WeaponRig } from './weaponBuilder';
import { SATURN_KILL_FX_CONFIG, updateSaturnInspectPose } from './weaponHeroBuilders';

interface RemotePlayerRig {
  uid: string;
  name: string;
  team: TeamId;
  characterId: string;
  weaponId: string;
  skinId: string | null;
  rig: BotRig;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  yaw: number;
  targetYaw: number;
  pitch: number;
  hp: number;
  armor: number;
  hasHelmet: boolean;
  hasDefuseKit: boolean;
  hasTaser: boolean;
  money: number;
  activeSlot: number;
  primaryId: string | null;
  pistolId: string;
  grenadeCount: number;
  kills: number;
  deaths: number;
  headshots: number;
  grounded: boolean;
  alive: boolean;
  crouching: boolean;
  shooting: boolean;
  ackSeq: number;
  lastInput: ClientInputFrame | null;
  fireCooldown: number;
  muzzleTimer: number;
  walkDist: number;
  lastUpdateMs: number;
  interpBuffer: PoseInterpBuffer;
}

interface BotEntity {
  id: string;
  nameFa: string;
  team: TeamId;
  colorHex: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  armor: number;
  hasHelmet: boolean;
  alive: boolean;
  money: number;
  kills: number;
  deaths: number;
  headshots: number;
  waypointId: number;
  strafeDir: 1 | -1;
  strafeTimer: number;
  fireCooldown: number;
  flashTimer: number;
  blindTimer: number;
  muzzleTimer: number;
  spottedTimer: number;
  walkDist: number;
  koTimer: number;
  hitReact: number;
  deathVariant: BotDeathVariant;
  crouching: boolean;
  airborne: boolean;
  aimPitch: number;
  reloadTimer: number;
  reloadDuration: number;
  weaponId: string;
  ammoInMag: number;
  hasDefuseKit: boolean;
  grenades: GrenadeKind[];
  grenadeCooldown: number;
  personality: BotPersonality;
  aiState: BotAiState;
  path: number[];
  goalWaypointId: number;
  lastSeenX: number;
  lastSeenY: number;
  lastSeenZ: number;
  lastSeenTimer: number;
  coverX: number;
  coverZ: number;
  coverTimer: number;
  reactionTimer: number;
  hadTarget: boolean;
  burstRemaining: number;
  burstPauseTimer: number;
  aimErrorYaw: number;
  aimErrorTimer: number;
  recoilBloom: number;
  stuckCheckX: number;
  stuckCheckZ: number;
  stuckTimer: number;
  stuckState: BotStuckState;
  escapeTimer: number;
  escapeYaw: number;
  targetBombSiteId: 'A' | 'B';
  rig: BotRig;
}

interface ThrownGrenade {
  id: number;
  kind: GrenadeKind;
  ownerIsPlayer: boolean;
  ownerTeam: TeamId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuse: number;
  mesh: THREE.Mesh;
}

interface ActiveHazard {
  kind: 'smoke' | 'fire' | 'decoy';
  x: number;
  y: number;
  z: number;
  radius: number;
  life: number;
  pulseTimer: number;
  ownerTeam: TeamId;
  mesh: THREE.Object3D;
}

interface TracerSlot {
  active: boolean;
  life: number;
  maxLife: number;
  start: THREE.Vector3;
  end: THREE.Vector3;
  dist: number;
  mesh: THREE.Mesh;
  haloMesh: THREE.Mesh;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface ShellSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  life: number;
  bounced: boolean;
}

interface BurstSlot {
  active: boolean;
  life: number;
  maxLife: number;
  sprite: THREE.Sprite;
}

interface OwnedGrenade {
  id: string;
  kind: GrenadeKind;
  nameFa: string;
  shortFa: string;
}

const MAX_TRACERS = 44;
const MAX_PARTICLES = 180;
const MAX_SHELLS = 36;
const MAX_BURSTS = 8;
const BOT_KO_DURATION = 0.78;
const _dummy = new THREE.Object3D();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vD = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _color = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _normal = new THREE.Vector3();
const _quat = new THREE.Quaternion();

export class FpsEngine {
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (snap: HudSnapshot) => void;
  private readonly onProfileChange?: (profile: ProfileStats, persistCloud?: boolean) => void;
  private readonly onMissionEvent?: (metric: MissionMetric, delta: number) => void;
  private readonly onContextLostChange?: (lost: boolean) => void;
  private readonly onFatalError?: (message: string) => void;
  private readonly audio = new FpsAudio();
  private cosmetics: CosmeticSaveState = getDefaultCosmeticState();

  private map: ArenaMapData;
  private mapGroup = new THREE.Group();
  private classicMapVisuals: ClassicMapBuildResult | null = null;
  private karvansaraVisuals: KarvansaraBuildResult | null = null;
  private nightPortVisuals: NightPortBuildResult | null = null;
  private bombMesh: THREE.Group;
  private bombLedMesh!: THREE.Mesh;
  private bombLedMat!: THREE.MeshBasicMaterial;
  private bombBeaconRing!: THREE.Mesh;
  private explosionShockwave: THREE.Mesh;
  private explosionFireball!: THREE.Mesh;
  private explosionCore!: THREE.Mesh;
  private defuseWave!: THREE.Mesh;
  private explosionShockTimer = 0;
  private defuseWaveTimer = 0;

  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly textures: FpsTextures;
  private readonly models: FpsModelFactory;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private environmentTex: THREE.Texture | null = null;
  private qualityProfile!: QualityRenderProfile;

  private readonly viewModelAnchor = new THREE.Group();
  private readonly viewModelCache = new Map<string, WeaponRig>();
  private readonly clouds: { mesh: THREE.Group; speed: number; baseY: number; phase: number }[] = [];
  private ambientDust: THREE.Points | null = null;
  private ambientDustGeo: THREE.BufferGeometry | null = null;

  private readonly bots: BotEntity[] = [];
  private readonly tracers: TracerSlot[] = [];
  private readonly particles: ParticleSlot[] = [];
  private readonly particleMesh: THREE.InstancedMesh;
  private particleCursor = 0;

  private readonly shells: ShellSlot[] = [];
  private readonly shellMesh: THREE.InstancedMesh;
  private shellCursor = 0;

  private readonly bursts: BurstSlot[] = [];
  private burstCursor = 0;
  private readonly skinHalos: { active: boolean; life: number; maxLife: number; mesh: THREE.Mesh }[] = [];
  private skinHaloCursor = 0;

  private readonly grenadesInFlight: ThrownGrenade[] = [];
  private readonly activeHazards: ActiveHazard[] = [];
  private grenadeSeq = 1;
  private readonly sharedGrenadeGeo = new THREE.SphereGeometry(0.14, 10, 8);
  private readonly sharedGrenadeMats: Record<GrenadeKind, THREE.MeshStandardMaterial> = {
    he: new THREE.MeshStandardMaterial({ color: 0x4b5d3f, roughness: 0.45, metalness: 0.5 }),
    flash: new THREE.MeshStandardMaterial({ color: 0xe0e0e0, roughness: 0.45, metalness: 0.5 }),
    smoke: new THREE.MeshStandardMaterial({ color: 0x607d8b, roughness: 0.45, metalness: 0.5 }),
    molotov: new THREE.MeshStandardMaterial({ color: 0xff6b35, roughness: 0.45, metalness: 0.5 }),
    incendiary: new THREE.MeshStandardMaterial({ color: 0xff6b35, roughness: 0.45, metalness: 0.5 }),
    decoy: new THREE.MeshStandardMaterial({ color: 0x8e44ad, roughness: 0.45, metalness: 0.5 }),
  };
  private readonly sharedSmokeGeo = new THREE.SphereGeometry(3.8, 12, 10);
  private readonly sharedSmokeMat = new THREE.MeshBasicMaterial({ color: 0xb0bec5, transparent: true, opacity: 0.78, depthWrite: false });
  private readonly sharedFireGeo = new THREE.CylinderGeometry(3.0, 3.2, 0.25, 16);
  private readonly sharedFireMat = new THREE.MeshBasicMaterial({ color: 0xff6b35, transparent: true, opacity: 0.68 });
  private readonly sharedDecoyGeo = new THREE.SphereGeometry(0.16, 8, 6);
  private readonly sharedDecoyMat = new THREE.MeshBasicMaterial({ color: 0xffd54f });
  private ownedMapTextures: THREE.Texture[] = [];
  private titleParticleTex: THREE.CanvasTexture | null = null;
  private impactTex: THREE.CanvasTexture | null = null;
  private burnMarkGeo: THREE.BufferGeometry | null = null;
  private contextLost = false;

  // Online Host-Authoritative Multiplayer state
  private onlineActive = false;
  private onlineIsHost = false;
  private onlineFillBots = true;
  private onlineFriendlyFire = false;
  private onlineRoundsToWin: number = FPS_CONSTANTS.ROUNDS_TO_WIN;
  private onlineMyUid = '';
  private onlineMyName = 'شما';
  private onlineMyTeam: TeamId = 'blue';
  private onlineHostUid = '';
  private onlineSnapshotSeq = 1;
  private localInputSeq = 0;
  private predictionBuffer: PredictionEntry[] = [];
  private reconOffsetX = 0;
  private reconOffsetY = 0;
  private reconOffsetZ = 0;
  private smoothedFps = 60;
  private lastAuthSnapshot: OnlineAuthoritativeSnapshot | null = null;
  private botInterpBuffers = new Map<string, PoseInterpBuffer>();
  private readonly remotePlayers = new Map<string, RemotePlayerRig>();
  // Client -> Host outbound callbacks
  private onOnlineClientInput?: (input: ClientInputFrame) => void;
  private onOnlineClientFire?: (action: ClientFireAction) => void;
  private onOnlineClientMelee?: (action: ClientMeleeAction) => void;
  private onOnlineClientGrenade?: (action: ClientGrenadeAction) => void;
  private onOnlineClientBuyReq?: (itemId: string) => void;
  private onOnlineClientSkipBuyReq?: () => void;
  // Host -> Clients outbound callbacks
  private onOnlineHostShotFx?: (event: NetShotEvent) => void;
  private onOnlineHostKillEvent?: (event: NetKillFeedEvent) => void;
  private onOnlineHostBuyResult?: (result: NetBuyResultEvent) => void;
  private onOnlineHostAudioEvent?: (event: NetAudioEvent) => void;

  private settings: GameSettings;
  private profile: ProfileStats;
  private mode: GameMode = 'title';
  private titleTime = 0;

  // Match & Round economy state
  private roundPhase: RoundPhase = 'buy';
  private roundNumber = 1;
  private blueRounds = 0;
  private redRounds = 0;
  private blueLossStreak = 0;
  private redLossStreak = 0;
  private phaseTimer: number = FPS_CONSTANTS.BUY_PHASE_TIME;
  private roundBannerText: string | null = null;
  private roundBannerTimer = 0;
  private roundBannerWin: boolean | null = null;
  private roundEndSummary: RoundEndSummary | null = null;
  private roundEndElapsed = 0;
  private roundEndFlash = 0;
  private roundEndFlashWin = true;
  private roundEndFade = 0;
  private roundStats: Map<string, RoundMvpCandidate> = new Map();
  private matchRewardCoins = 0;
  private killFeedSeq = 1;
  private killFeed: KillFeedEntry[] = [];

  // Bomb objective
  private bomberTeam: TeamId = 'red';
  private bombCarrierId: string | null = null;
  private bombDropped = false;
  private bombDropX = 0;
  private bombDropY = 0;
  private bombDropZ = 0;
  private bombPlanted = false;
  private plantedSiteId: 'A' | 'B' | null = null;
  private teamLastSeen: Record<TeamId, { x: number; y: number; z: number; timer: number }> = {
    blue: { x: 0, y: 0, z: 0, timer: 0 },
    red: { x: 0, y: 0, z: 0, timer: 0 },
  };
  private bombTimer = 0;
  private bombBeepTimer = 0;
  private bombLedFlash = 0;
  private defuseHeld = false;
  private plantProgress = 0;
  private defuseProgress = 0;

  // Player state
  private px = 0;
  private py = 0;
  private pz = 19.5;
  private pvx = 0;
  private pvy = 0;
  private pvz = 0;
  private yaw = 0;
  private pitch = 0;
  private eyeY: number = FPS_CONSTANTS.EYE_HEIGHT;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private crouching = false;
  private sliding = false;
  private slideTimer = 0;
  private slideCooldown = 0;
  private slideDirX = 0;
  private slideDirZ = -1;
  private sprinting = false;
  private walkBob = 0;
  private hp: number = FPS_CONSTANTS.MAX_HP;
  private armor = 0;
  private hasHelmet = false;
  private hasDefuseKit = false;
  private money: number = FPS_CONSTANTS.START_MONEY;
  private alive = true;
  private spectating = false;
  private spectateDelayTimer = 0;
  private spectateTargetIdx = 0;
  private spectateCamPos = new THREE.Vector3();
  private spectateCamYaw = 0;
  private spectateCamPitch = 0;
  private lastSpectatedBotId: string | null = null;
  private spectatedRecoilKick = 0;
  private spectatedMuzzleTimer = 0;
  private spectatedBoltTimer = 0;
  private shopOpen = false;
  private lastShopRenderTime = 0;
  private authLocked = false;
  private titleParticles: THREE.Points | null = null;
  private titleShowcaseGroup: THREE.Group | null = null;
  private titleHeroRig: BotRig | null = null;
  private titleHeroKey = '';
  private titleHeroYaw = 0;
  private unsubGunFbx: (() => void) | null = null;
  private unsubCharGltf: (() => void) | null = null;
  private titleBgColor = new THREE.Color(0x070d19);
  private titleFog = new THREE.Fog(0x070d19, 10, 30);
  private titleRingMat: THREE.MeshBasicMaterial | null = null;
  private fatalReported = false;
  private consecutiveTickErrors = 0;
  private damageFlash = 0;
  private flashBlind = 0;
  private kills = 0;
  private deaths = 0;
  private headshots = 0;
  private shotsFired = 0;
  private shotsHit = 0;

  // Player Arsenal Inventory
  private primaryId: string | null = null;
  private pistolId = 'usps';
  private hasTaser = false;
  private grenades: OwnedGrenade[] = [];
  private activeGrenadeIdx = 0;
  private activeSlot: ActiveSlot = 2;
  private prevActiveSlot: ActiveSlot = 2;
  private stocks = new Map<string, { mag: number; reserve: number }>();

  // Weapon feel & animation
  private fireCooldown = 0;
  private reloading = false;
  private reloadTimer = 0;
  private reloadDuration = 1.5;
  private scopeZoomLevel: 0 | 1 | 2 = 0;
  private adsBlend = 0;
  private recoilKick = 0;
  private recoilPitchRecover = 0;
  private recoilAccum = 0;
  private muzzleTimer = 0;
  private pumpTimer = 0;
  private switchAnim = 0;
  private inspectTimer = 0;
  private inspectDuration = 1.9;
  private dragonJawTimer = 0;
  private dragonFireBreathPlayed = false;
  private dragonRoarInspectPlayed = false;
  private fireSmokeMat: THREE.MeshStandardMaterial | null = null;
  private burnMarks: { active: boolean; life: number; maxLife: number; mesh: THREE.Mesh }[] = [];
  private burnMarkCursor = 0;
  private dragonSpirals: { active: boolean; life: number; maxLife: number; baseX: number; baseY: number; baseZ: number; group: THREE.Group }[] = [];
  private dragonSpiralCursor = 0;
  private mythicFxGroup: THREE.Group | null = null;
  private voxelPieces: { mesh: THREE.Mesh; dirX: number; dirY: number; dirZ: number }[] = [];
  private moltenOrbMesh: THREE.Mesh | null = null;
  private fireBreathGroup: THREE.Group | null = null;
  private meleeAnimTimer = 0;
  private meleeAnimDuration = 0.28;
  private meleeAnimHeavy = false;
  private hammerAnim = 0;
  private triggerAnim = 0;
  private dualLeftTurn = false;
  private dualLeftMuzzleTimer = 0;
  private dualLeftRecoil = 0;
  private lastStepIdx = 0;
  private reloadMagOutPlayed = false;
  private reloadMagInPlayed = false;
  private reloadSlapPlayed = false;
  private reloadSlidePlayed = false;
  private reloadAmmoInserted = false;
  private reloadArchetype: ReloadArchetype = 'rifle';
  private reloadMythicTheme: MythicReloadTheme = 'none';
  private reloadShellsToLoad = 0;
  private reloadShellsLoaded = 0;
  private reloadRevSpinPlayed = false;
  private reloadDroppedMagMesh: THREE.Mesh | null = null;
  private reloadShellMesh: THREE.Group | null = null;
  private reloadPoseOut = createReloadPoseOut();
  private reloadAnchors: ReloadRigAnchors = {
    magRestX: 0,
    magRestY: -0.09,
    magRestZ: -0.1,
    magBaseRotX: 0,
    leftRestX: -0.02,
    leftRestY: -0.02,
    leftRestZ: -0.25,
    boltRestZ: -0.08,
    pumpRestZ: -0.28,
    handleX: 0.02,
    handleY: 0.02,
    handleZ: -0.1,
    portX: 0,
    portY: -0.02,
    portZ: -0.14,
    cylRestX: 0,
    cylRestY: 0.01,
    cylRestZ: -0.09,
  };
  private emptyClickCooldown = 0;
  private shellDropCooldown = 0;

  // Feedback
  private hitMarkerTimer = 0;
  private hitMarkerHeadshot = false;
  private hitMarkerKill = false;
  private hitMarkerSeq = 0;
  private damageNumberText: string | null = null;
  private damageNumberHeadshot = false;
  private damageNumberTimer = 0;
  private damageNumberSeq = 0;
  private roundKillStreak = 0;
  private lastKillBanner: LastKillBanner | null = null;
  private lastKillTimer = 0;
  private lastKillSeq = 0;
  private streakBanner: StreakBanner | null = null;
  private streakTimer = 0;
  private streakSeq = 0;
  private screenShake = 0;

  // Input state
  private readonly keys = new Set<string>();
  private fireHeldMouse = false;
  private fireHeldTouch = false;
  private fireJustPressed = false;
  private pointerLocked = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private lastLookTouchTime = 0;

  // Loop & lifecycle
  private frameId = 0;
  private isTimerFrame = false;
  private disposed = false;
  private lastTs = 0;
  private hudTimer = 0;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    onHudUpdate: (snap: HudSnapshot) => void,
    onProfileChange?: (profile: ProfileStats, persistCloud?: boolean) => void,
    autoStart = false,
    initialCosmetics?: CosmeticSaveState,
    onMissionEvent?: (metric: MissionMetric, delta: number) => void,
    onContextLostChange?: (lost: boolean) => void,
    onFatalError?: (message: string) => void,
  ) {
    this.container = container;
    this.settings = { ...initialSettings, touchLayout: { ...initialSettings.touchLayout } };
    this.profile = loadProfile();
    this.onHudUpdate = onHudUpdate;
    this.onProfileChange = onProfileChange;
    this.onMissionEvent = onMissionEvent;
    this.onContextLostChange = onContextLostChange;
    this.onFatalError = onFatalError;
    if (initialCosmetics) this.cosmetics = initialCosmetics;
    this.audio.setMuted(initialSettings.muted);
    this.map = buildArenaMap(initialSettings.mapId);

    const preferAa = initialSettings.quality !== 'low';
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: preferAa,
        powerPreference: 'high-performance',
      });
    } catch {
      this.renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'default',
      });
    }

    this.isSoftwareGl = (() => {
      try {
        const gl = this.renderer.getContext();
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu) || (typeof navigator !== 'undefined' && navigator.webdriver === true);
      } catch {
        return true;
      }
    })();

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && initialSettings.quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.setAttribute('data-testid', 'fps-canvas');
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.map.palette.skyMid);
    this.scene.fog = new THREE.Fog(this.map.palette.fogColor, 46, 128);

    this.initEnvironmentMap();

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(FPS_CONSTANTS.DEFAULT_FOV, w / h, 0.05, 230);
    this.camera.rotation.order = 'YXZ';
    this.camera.add(this.viewModelAnchor);
    this.scene.add(this.camera);

    const isNightPort = initialSettings.mapId === 'nightport';
    const isKarvansara = initialSettings.mapId === 'karvansara';
    this.hemiLight = new THREE.HemisphereLight(this.map.palette.hemiSky, this.map.palette.hemiGround, isNightPort ? 0.92 : isKarvansara ? 0.98 : 0.95);
    this.scene.add(this.hemiLight);

    const qProf = computeQualityProfile(initialSettings.quality, {
      isSoftwareGl: this.isSoftwareGl,
      isCompactDevice: typeof navigator !== 'undefined' && /Mobi|Android|iPhone/i.test(navigator.userAgent),
      devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio : 1,
      maxTextureSize: this.renderer.capabilities.maxTextureSize,
    });
    this.qualityProfile = qProf;

    this.sunLight = new THREE.DirectionalLight(this.map.palette.sunColor, isNightPort ? 1.35 : isKarvansara ? 1.65 : 1.5);
    this.sunLight.position.set(28, 42, 22);
    const shadowRes = qProf.shadowMapSize > 0 ? qProf.shadowMapSize : 1024;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.02;
    this.sunLight.castShadow = !this.isSoftwareGl && qProf.shadowsEnabled;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
    this.applySunShadowFrustum(computeMapShadowFrustum(this.map, this.sunLight.position));

    const rim = new THREE.DirectionalLight(isNightPort ? 0x93c5fd : isKarvansara ? 0xfde047 : 0xbae6fd, isNightPort ? 0.65 : 0.42);
    rim.position.set(-28, 22, -26);
    this.scene.add(rim);

    // Subtle soft fill light from opposite flank to prevent pitch-black ambient shadow crushing
    const fillLight = new THREE.DirectionalLight(isNightPort ? 0x1e3a8a : isKarvansara ? 0x78350f : 0x334155, isNightPort ? 0.38 : 0.28);
    fillLight.position.set(24, 16, 28);
    this.scene.add(fillLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy?.() || 4;
    this.textures = createFpsTextures(maxAniso);
    this.models = new FpsModelFactory(this.textures);

    this.scene.add(this.mapGroup);
    this.bombMesh = this.buildBombProp();
    this.scene.add(this.bombMesh);

    this.explosionShockwave = new THREE.Mesh(
      new THREE.RingGeometry(0.72, 1.0, 32),
      new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.explosionShockwave.rotation.x = -Math.PI / 2;
    this.explosionShockwave.visible = false;
    this.scene.add(this.explosionShockwave);

    this.explosionFireball = new THREE.Mesh(
      new THREE.SphereGeometry(1, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0.92, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.explosionFireball.visible = false;
    this.scene.add(this.explosionFireball);

    this.explosionCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.7, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.explosionCore.visible = false;
    this.scene.add(this.explosionCore);

    this.defuseWave = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 1.0, 32),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.defuseWave.rotation.x = -Math.PI / 2;
    this.defuseWave.visible = false;
    this.scene.add(this.defuseWave);

    this.applyQuality(initialSettings.quality);
    this.renderer.setSize(w, h, false);

    this.rebuildWorldForMap(this.map);

    // Pooled mythic-only tracers: thin crisp cylindrical core + soft additive glow halo
    const tGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 1.0, 6);
    tGeo.rotateX(Math.PI / 2);
    const tHaloGeo = new THREE.CylinderGeometry(0.026, 0.026, 1.0, 6);
    tHaloGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < MAX_TRACERS; i++) {
      const m = new THREE.Mesh(
        tGeo,
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.98,
          depthWrite: false,
        }),
      );
      m.visible = false;
      this.scene.add(m);
      const halo = new THREE.Mesh(
        tHaloGeo,
        new THREE.MeshBasicMaterial({
          color: 0xff4500,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      halo.visible = false;
      this.scene.add(halo);
      this.tracers.push({
        active: false,
        life: 0,
        maxLife: 0.15,
        start: new THREE.Vector3(),
        end: new THREE.Vector3(),
        dist: 0,
        mesh: m,
        haloMesh: halo,
      });
    }

    // Pooled instanced particles
    const pGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({ active: false, x: 0, y: -100, z: 0, vx: 0, vy: 0, vz: 0, scale: 0, life: 0, maxLife: 1, color: new THREE.Color(0xffffff) });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _color);
    }

    // Pooled instanced brass shell casings!
    const shGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.036, 6);
    shGeo.rotateZ(Math.PI / 2);
    const shMat = new THREE.MeshStandardMaterial({ color: 0xd4a83b, metalness: 0.9, roughness: 0.24 });
    this.shellMesh = new THREE.InstancedMesh(shGeo, shMat, MAX_SHELLS);
    this.shellMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shellMesh.frustumCulled = false;
    this.scene.add(this.shellMesh);
    for (let i = 0; i < MAX_SHELLS; i++) {
      this.shells.push({ active: false, x: 0, y: -100, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, vrx: 0, vry: 0, life: 0, bounced: false });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.shellMesh.setMatrixAt(i, _dummy.matrix);
    }

    // Pooled cartoon kill impact burst sprites
    for (let i = 0; i < MAX_BURSTS; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.textures.cartoonBurstTex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }),
      );
      sp.visible = false;
      this.scene.add(sp);
      this.bursts.push({ active: false, life: 0, maxLife: 0.36, sprite: sp });
    }

    // Pooled expanding cosmic halo rings for skin kill effects
    const haloGeo = new THREE.TorusGeometry(0.65, 0.08, 8, 24);
    for (let i = 0; i < 6; i++) {
      const hm = new THREE.Mesh(
        haloGeo,
        new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0, depthWrite: false }),
      );
      hm.rotation.x = Math.PI / 2;
      hm.visible = false;
      this.scene.add(hm);
      this.skinHalos.push({ active: false, life: 0, maxLife: 0.52, mesh: hm });
    }

    // Red-orange Fire Smoke material for smoke_fire skin
    this.fireSmokeMat = new THREE.MeshStandardMaterial({
      color: 0xff5722,
      emissive: 0xbf360c,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.78,
      roughness: 0.9,
      depthWrite: false,
    });

    // Pooled 2.0s glowing flat impact/burn marks (polygonOffset + normal offset = zero z-fighting)
    const impactCanvas = document.createElement('canvas');
    impactCanvas.width = 64;
    impactCanvas.height = 64;
    const ictx = impactCanvas.getContext('2d');
    if (ictx) {
      const g = ictx.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.28, 'rgba(255,255,255,0.92)');
      g.addColorStop(0.62, 'rgba(255,255,255,0.52)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ictx.fillStyle = g;
      ictx.fillRect(0, 0, 64, 64);
    }
    const impactTex = new THREE.CanvasTexture(impactCanvas);
    impactTex.colorSpace = THREE.SRGBColorSpace;
    this.impactTex = impactTex;
    const burnGeo = new THREE.CircleGeometry(0.18, 16);
    this.burnMarkGeo = burnGeo;
    for (let i = 0; i < 36; i++) {
      const bm = new THREE.Mesh(
        burnGeo,
        new THREE.MeshBasicMaterial({
          color: 0xff6d00,
          map: impactTex,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
      );
      bm.visible = false;
      this.scene.add(bm);
      this.burnMarks.push({ active: false, life: 0, maxLife: 2.45, mesh: bm });
    }

    // Pooled 1.5s medium spiraling fire dragons for Ember Dragon kill effect
    const segGeo = new THREE.OctahedronGeometry(0.14, 0);
    const segHotMat = new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.92, depthWrite: false });
    const segFireMat = new THREE.MeshBasicMaterial({ color: 0xff4500, transparent: true, opacity: 0.86, depthWrite: false });
    for (let d = 0; d < 2; d++) {
      const grp = new THREE.Group();
      for (let s = 0; s < 10; s++) {
        const sm = new THREE.Mesh(segGeo, s === 9 || s % 3 === 0 ? segHotMat : segFireMat);
        sm.scale.setScalar(s === 9 ? 1.45 : 0.75 + (s / 10) * 0.45);
        grp.add(sm);
      }
      grp.visible = false;
      this.scene.add(grp);
      this.dragonSpirals.push({ active: false, life: 0, maxLife: 1.5, baseX: 0, baseY: 0, baseZ: 0, group: grp });
    }

    // ViewModel-local pooled FX (Saturn voxel mag squares, Ember Dragon molten orb & fire breath)
    this.mythicFxGroup = new THREE.Group();
    const voxGeo = new THREE.BoxGeometry(0.014, 0.014, 0.014);
    for (let v = 0; v < 12; v++) {
      const vm = new THREE.Mesh(
        voxGeo,
        new THREE.MeshBasicMaterial({
          color: v % 3 === 0 ? 0xffd54f : v % 2 === 0 ? 0xe879f9 : 0xa855f7,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
        }),
      );
      vm.visible = false;
      this.mythicFxGroup.add(vm);
      const ang = (v / 12) * Math.PI * 2;
      this.voxelPieces.push({
        mesh: vm,
        dirX: Math.cos(ang) * (0.09 + (v % 3) * 0.03),
        dirY: -0.04 + Math.sin(ang * 1.7) * 0.08,
        dirZ: Math.sin(ang) * (0.07 + (v % 2) * 0.03),
      });
    }
    this.moltenOrbMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.024, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xffab00, transparent: true, opacity: 0.95, depthWrite: false }),
    );
    this.moltenOrbMesh.visible = false;
    this.mythicFxGroup.add(this.moltenOrbMesh);

    this.fireBreathGroup = new THREE.Group();
    const fbGeo = new THREE.OctahedronGeometry(0.018, 0);
    for (let f = 0; f < 8; f++) {
      const fm = new THREE.Mesh(
        fbGeo,
        new THREE.MeshBasicMaterial({
          color: f % 2 === 0 ? 0xffd54f : 0xff5722,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        }),
      );
      this.fireBreathGroup.add(fm);
    }
    this.fireBreathGroup.visible = false;
    this.mythicFxGroup.add(this.fireBreathGroup);

    // Pooled detached falling magazine & 12-gauge shotgun shell (zero per-reload allocations!)
    this.reloadDroppedMagMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.095, 0.042),
      new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.45, metalness: 0.72 }),
    );
    this.reloadDroppedMagMesh.visible = false;
    this.viewModelAnchor.add(this.reloadDroppedMagMesh);

    this.reloadShellMesh = buildShotgunShellMesh();
    this.reloadShellMesh.visible = false;
    this.viewModelAnchor.add(this.reloadShellMesh);
    this.viewModelAnchor.add(this.mythicFxGroup);
    this.audio.preloadWeaponSounds();

    // Create 4 Blue ally bots + 5 Red enemy bots (5v5 CS-style team match!)
    const bluePersonalities: BotPersonality[] = ['rusher', 'support', 'sniper', 'rusher'];
    const redPersonalities: BotPersonality[] = ['rusher', 'sniper', 'support', 'rusher', 'support'];
    BLUE_BOT_ROSTER.forEach((entry, idx) => {
      const rig = this.models.createBotRig({
        bodyColor: entry.bodyColor,
        trimColor: entry.trimColor,
        team: 'blue',
        variant: idx,
      });
      this.scene.add(rig.root);
      this.bots.push({
        id: `blue-${idx}`,
        nameFa: entry.nameFa,
        team: 'blue',
        colorHex: entry.hex,
        x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0,
        hp: 100, armor: 0, hasHelmet: false, alive: true,
        money: FPS_CONSTANTS.START_MONEY,
        kills: 0, deaths: 0, headshots: 0,
        waypointId: 0, strafeDir: idx % 2 === 0 ? 1 : -1, strafeTimer: 1.2,
        fireCooldown: 0.8, flashTimer: 0, blindTimer: 0, muzzleTimer: 0, spottedTimer: 0,
        walkDist: 0, koTimer: 0, hitReact: 0, deathVariant: (idx % 3) as BotDeathVariant,
        crouching: false, airborne: false, aimPitch: 0, reloadTimer: 0, reloadDuration: 1.8,
        weaponId: 'usps', ammoInMag: 12, hasDefuseKit: false, grenades: [], grenadeCooldown: 2,
        personality: bluePersonalities[idx % bluePersonalities.length],
        aiState: 'patrol', path: [], goalWaypointId: 0,
        lastSeenX: 0, lastSeenY: 0, lastSeenZ: 0, lastSeenTimer: 0,
        coverX: 0, coverZ: 0, coverTimer: 0,
        reactionTimer: 0.35, hadTarget: false, burstRemaining: 3, burstPauseTimer: 0,
        aimErrorYaw: 0, aimErrorTimer: 0, recoilBloom: 0,
        stuckCheckX: 0, stuckCheckZ: 0, stuckTimer: 0, stuckState: createBotStuckState(0, 0), escapeTimer: 0, escapeYaw: 0,
        targetBombSiteId: idx % 2 === 0 ? 'A' : 'B',
        rig,
      });
    });
    RED_BOT_ROSTER.forEach((entry, idx) => {
      const rig = this.models.createBotRig({
        bodyColor: entry.bodyColor,
        trimColor: entry.trimColor,
        team: 'red',
        variant: idx,
      });
      this.scene.add(rig.root);
      this.bots.push({
        id: `red-${idx}`,
        nameFa: entry.nameFa,
        team: 'red',
        colorHex: entry.hex,
        x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: Math.PI,
        hp: 100, armor: 0, hasHelmet: false, alive: true,
        money: FPS_CONSTANTS.START_MONEY,
        kills: 0, deaths: 0, headshots: 0,
        waypointId: 0, strafeDir: idx % 2 === 0 ? 1 : -1, strafeTimer: 1.0,
        fireCooldown: 0.8, flashTimer: 0, blindTimer: 0, muzzleTimer: 0, spottedTimer: 0,
        walkDist: 0, koTimer: 0, hitReact: 0, deathVariant: (idx % 3) as BotDeathVariant,
        crouching: false, airborne: false, aimPitch: 0, reloadTimer: 0, reloadDuration: 1.8,
        weaponId: 'glock18', ammoInMag: 20, hasDefuseKit: false, grenades: [], grenadeCooldown: 2,
        personality: redPersonalities[idx % redPersonalities.length],
        aiState: 'patrol', path: [], goalWaypointId: 0,
        lastSeenX: 0, lastSeenY: 0, lastSeenZ: 0, lastSeenTimer: 0,
        coverX: 0, coverZ: 0, coverTimer: 0,
        reactionTimer: 0.35, hadTarget: false, burstRemaining: 3, burstPauseTimer: 0,
        aimErrorYaw: 0, aimErrorTimer: 0, recoilBloom: 0,
        stuckCheckX: 0, stuckCheckZ: 0, stuckTimer: 0, stuckState: createBotStuckState(0, 0), escapeTimer: 0, escapeYaw: 0,
        targetBombSiteId: idx % 2 === 0 ? 'A' : 'B',
        rig,
      });
    });

    this.resetMatchState();
    this.bindEvents();

    // Pre-create common weapon viewmodels and pre-compile all shaders during startup
    const prewarmIds = ['glock18', 'usps', 'ak47', 'm4a1s', 'awp', 'deagle', 'knife_tactical'];
    for (const wId of prewarmIds) {
      try {
        const rig = this.getOrCreateViewModel(wId);
        rig.root.visible = false;
      } catch {
        // ignore
      }
    }

    this.buildTitleAmbientParticles();
    this.buildTitleShowcaseStage();

    // Hot-swap lazy-loaded Quaternius FBX weapons into viewmodels, title hero, bots & remote players
    this.unsubGunFbx = onAnyGunFbxLoaded((weaponId) => {
      if (this.disposed) return;
      invalidateTpWeaponCache(weaponId);
      const cachedVm = this.viewModelCache.get(weaponId);
      if (cachedVm) {
        this.viewModelAnchor.remove(cachedVm.root);
        this.disposeObject3DResources(cachedVm.root);
        this.viewModelCache.delete(weaponId);
        if (this.mode === 'playing' && this.getActiveItemId() === weaponId) {
          this.applyActiveViewModelVisibility();
        }
      }
      if (this.getTitleHeroWeaponId() === weaponId) {
        this.titleHeroKey = '';
        this.syncTitleHeroRig();
      }
      for (const b of this.bots) {
        if (b.weaponId === weaponId) {
          b.rig.setEquippedWeapon(b.weaponId, null);
        }
      }
      this.remotePlayers.forEach((rp) => {
        if (rp.weaponId === weaponId) {
          rp.rig.setEquippedWeapon(rp.weaponId, rp.skinId);
        }
      });
    });

    // Non-blocking background prefetch for hero weapon, starter pistols, and featured draw weapons
    prefetchGunFbxList([
      this.getTitleHeroWeaponId(),
      'ak47',
      'm4a1s',
      'm4a4',
      'awp',
      'usps',
      'glock18',
      'deagle',
      'p90',
    ]);

    // Hot-swap lazy-loaded GLTF character models (Swat for blue/defender, Punk for red/attacker)
    this.unsubCharGltf = onAnyCharacterGltfLoaded((kind) => {
      if (this.disposed) return;
      const targetTeam: TeamId = kind === 'swat' ? 'blue' : 'red';
      this.titleHeroKey = '';
      this.syncTitleHeroRig();

      this.bots.forEach((b, idx) => {
        if (b.team !== targetTeam || b.rig.isGltf) return;
        const roster = b.team === 'blue' ? BLUE_BOT_ROSTER : RED_BOT_ROSTER;
        const entry = roster[idx % roster.length];
        const prevRig = b.rig;
        const nextRig = this.models.createBotRig({
          bodyColor: entry.bodyColor,
          trimColor: entry.trimColor,
          team: b.team,
          variant: idx,
        });
        nextRig.root.position.set(b.x, b.y, b.z);
        nextRig.bodyPivot.rotation.y = b.yaw;
        nextRig.root.visible = this.mode !== 'title' && (b.alive || b.koTimer > 0);
        nextRig.hpBarBg.visible = prevRig.hpBarBg.visible;
        nextRig.hpBarFill.scale.x = prevRig.hpBarFill.scale.x;
        nextRig.setCarryingBomb(b.id === this.bombCarrierId);
        nextRig.setEquippedWeapon(b.weaponId, null);
        const distToCam = Math.hypot(
          b.x - this.camera.position.x,
          b.y - this.camera.position.y,
          b.z - this.camera.position.z,
        );
        nextRig.setLod(distToCam > this.qualityProfile.botLodDistance);
        nextRig.applyAnim({
          horizSpeed: Math.hypot(b.vx, b.vz),
          strafeRatio: 0,
          forwardRatio: Math.hypot(b.vx, b.vz) > 0.3 ? 1 : 0,
          walkDist: b.walkDist,
          time: this.titleTime,
          crouching: b.crouching,
          airborne: b.airborne,
          aiming: true,
          aimPitch: b.aimPitch,
          reloadProgress: 0,
          hitReact: b.hitReact,
          dead: !b.alive,
          deathProgress: b.alive ? 0 : Math.min(1, 1 - b.koTimer / BOT_KO_DURATION),
          deathVariant: b.deathVariant,
          dt: 0.016,
          shooting: b.muzzleTimer > 0,
        });
        this.scene.add(nextRig.root);
        this.scene.remove(prevRig.root);
        prevRig.disposeGltf?.();
        this.disposeObject3DResources(prevRig.root);
        b.rig = nextRig;
      });

      this.remotePlayers.forEach((rp) => {
        if (rp.team !== targetTeam || rp.rig.isGltf) return;
        const prevRig = rp.rig;
        const effectiveChar = getEffectiveCharacterSkinForTeam(rp.characterId, rp.team);
        const nextRig = this.models.createBotRig({
          bodyColor: rp.team === 'blue' ? 0x2980b9 : 0xe55039,
          trimColor: rp.team === 'blue' ? 0x4fc3f7 : 0xff7043,
          team: rp.team,
          variant: 0,
          charSkin: effectiveChar,
        });
        nextRig.root.position.set(rp.x, rp.y, rp.z);
        nextRig.bodyPivot.rotation.y = rp.yaw;
        nextRig.root.visible = this.mode !== 'title' && rp.alive;
        nextRig.hpBarBg.visible = false;
        nextRig.setEquippedWeapon(rp.weaponId, rp.skinId);
        nextRig.applyAnim({
          horizSpeed: 0,
          strafeRatio: 0,
          forwardRatio: 0,
          walkDist: 0,
          time: this.titleTime,
          crouching: false,
          airborne: false,
          aiming: true,
          aimPitch: 0,
          reloadProgress: 0,
          hitReact: 0,
          dead: !rp.alive,
          deathProgress: rp.alive ? 0 : 1,
          deathVariant: 0,
          dt: 0.016,
          shooting: false,
        });
        this.scene.add(nextRig.root);
        this.scene.remove(prevRig.root);
        prevRig.disposeGltf?.();
        this.disposeObject3DResources(prevRig.root);
        rp.rig = nextRig;
      });
    });
    prefetchCharacters();

    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // Non-fatal: shaders will compile lazily on first draw
      }
    }

    if (autoStart && !this.authLocked) {
      this.startMatch();
    } else {
      this.setMode('title');
    }

    this.lastTs = performance.now();
    this.scheduleNextFrame();
  }

  private buildTitleShowcaseStage(): void {
    const group = new THREE.Group();
    group.visible = false;

    // Dark navy tactical ground disc
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(14, 48),
      new THREE.MeshStandardMaterial({
        color: 0x0b1324,
        roughness: 0.78,
        metalness: 0.35,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    group.add(floor);

    // Subtle hexagonal/concentric tactical podium
    const podium = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.72, 0.14, 32),
      new THREE.MeshStandardMaterial({
        color: 0x121d33,
        roughness: 0.48,
        metalness: 0.55,
      }),
    );
    podium.position.y = -0.07;
    group.add(podium);

    // Glowing fire-accent outer ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff5a26,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    this.titleRingMat = ringMat;
    const outerRing = new THREE.Mesh(new THREE.RingGeometry(1.48, 1.62, 48), ringMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.015;
    group.add(outerRing);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(2.35, 2.39, 48),
      new THREE.MeshBasicMaterial({
        color: 0x3b82f6,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      }),
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.01;
    group.add(innerRing);

    // Moody tactical backdrop ring / light pillars
    const pillarGeo = new THREE.CylinderGeometry(0.18, 0.22, 6.2, 8);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x0f1a30, roughness: 0.7, metalness: 0.4 });
    const stripGeo = new THREE.BoxGeometry(0.06, 4.4, 0.06);
    const stripMatOrange = new THREE.MeshBasicMaterial({ color: 0xff6b35 });
    const stripMatBlue = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    [
      [-3.8, -3.4, true],
      [3.8, -3.4, false],
      [-5.6, -1.6, false],
      [5.6, -1.6, true],
    ].forEach(([px, pz, isFire]) => {
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(px as number, 3.0, pz as number);
      group.add(p);
      const s = new THREE.Mesh(stripGeo, isFire ? stripMatOrange : stripMatBlue);
      s.position.set(px as number, 2.6, (pz as number) + 0.22);
      group.add(s);
    });

    // Dedicated warm fire rim + cool tactical key light for hero silhouette
    const fireRim = new THREE.PointLight(0xff5722, 16, 12, 1.8);
    fireRim.position.set(-2.4, 2.2, -1.8);
    group.add(fireRim);

    const coolKey = new THREE.PointLight(0x7cc8ff, 12, 12, 1.8);
    coolKey.position.set(2.4, 2.8, 2.6);
    group.add(coolKey);

    this.scene.add(group);
    this.titleShowcaseGroup = group;
    this.syncTitleHeroRig();
  }

  private getTitleHeroWeaponId(): string {
    const fav = this.settings.favoriteLoadoutId;
    if (fav && fav !== 'zeus_x27' && ARSENAL_MAP[fav] && ARSENAL_MAP[fav].subType !== 'grenade') {
      return fav;
    }
    return 'ak47';
  }

  private syncTitleHeroRig(): void {
    if (!this.titleShowcaseGroup) return;
    const showcaseTeam: TeamId = this.cosmetics.lobbyCharacterTeam === 'red' ? 'red' : 'blue';
    const charId = getEquippedCharacterIdForTeam(this.cosmetics, showcaseTeam);
    const charDef = getEffectiveCharacterSkinForTeam(charId, showcaseTeam);
    const weaponId = this.getTitleHeroWeaponId();
    const eqSkin = getEquippedSkinForTarget(weaponId, this.cosmetics);
    const key = `${showcaseTeam}|${charDef.id}|${weaponId}|${eqSkin?.id ?? 'default'}`;
    if (this.titleHeroRig && this.titleHeroKey === key) return;

    if (this.titleHeroRig) {
      while (this.titleHeroRig.customWeaponMount.children.length > 0) {
        this.titleHeroRig.customWeaponMount.remove(this.titleHeroRig.customWeaponMount.children[0]);
      }
      this.titleShowcaseGroup.remove(this.titleHeroRig.root);
      this.titleHeroRig.disposeGltf?.();
      this.disposeObject3DResources(this.titleHeroRig.root);
      this.titleHeroRig = null;
    }

    try {
      const rig = this.models.createBotRig({
        bodyColor: charDef.bodyColor,
        trimColor: charDef.trimColor,
        team: showcaseTeam,
        variant: 0,
        charSkin: charDef,
      });
      rig.hpBarBg.visible = false;
      rig.hpBarFill.visible = false;
      rig.shieldDome.visible = false;
      rig.setCarryingBomb(false);
      rig.setEquippedWeapon(weaponId, eqSkin?.id ?? null);
      rig.root.position.set(0, 0, 0);
      rig.bodyPivot.rotation.y = Math.PI + this.titleHeroYaw;
      rig.root.scale.setScalar(1.06);
      this.titleShowcaseGroup.add(rig.root);
      this.titleHeroRig = rig;
      this.titleHeroKey = key;
    } catch {
      // Non-fatal: hero showcase fallback without crashing engine
    }
  }

  private buildTitleAmbientParticles(): void {
    const count = 90;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const palette = [
      new THREE.Color(0xffd54f),
      new THREE.Color(0xff7043),
      new THREE.Color(0x81d4fa),
      new THREE.Color(0xfffdf2),
    ];
    for (let i = 0; i < count; i++) {
      const r = 6 + Math.random() * 28;
      const theta = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = 1.2 + Math.random() * 14;
      positions[i * 3 + 2] = Math.sin(theta) * r;
      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const spriteCanvas = document.createElement('canvas');
    spriteCanvas.width = 32;
    spriteCanvas.height = 32;
    const sctx = spriteCanvas.getContext('2d');
    if (sctx) {
      const grad = sctx.createRadialGradient(16, 16, 1, 16, 16, 15);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.45, 'rgba(255,255,255,0.85)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, 32, 32);
    }
    const spriteTex = new THREE.CanvasTexture(spriteCanvas);
    this.titleParticleTex = spriteTex;

    const mat = new THREE.PointsMaterial({
      size: 0.55,
      map: spriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    this.titleParticles = pts;
  }

  private buildBombProp(): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.16, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x3a4738, metalness: 0.45, roughness: 0.48 }),
    );
    body.position.y = 0.08;
    g.add(body);
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.03, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x1e242b, metalness: 0.6, roughness: 0.35 }),
    );
    pad.position.set(-0.08, 0.17, 0);
    g.add(pad);
    const strap = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.04, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xd68910, roughness: 0.6 }),
    );
    strap.position.set(0, 0.15, 0.07);
    g.add(strap);
    this.bombLedMat = new THREE.MeshBasicMaterial({ color: 0xff3838 });
    this.bombLedMesh = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), this.bombLedMat);
    this.bombLedMesh.position.set(0.11, 0.19, -0.02);
    g.add(this.bombLedMesh);
    this.bombBeaconRing = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.56, 20),
      new THREE.MeshBasicMaterial({ color: 0xffd54f, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
    );
    this.bombBeaconRing.rotation.x = -Math.PI / 2;
    this.bombBeaconRing.position.y = 0.03;
    this.bombBeaconRing.visible = false;
    g.add(this.bombBeaconRing);
    g.visible = false;
    return g;
  }

  private createBombSiteDecalTexture(label: string, colorHex: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);
    // Subtle weathered tactical spray stencil (no thick cartoon outline)
    ctx.strokeStyle = colorHex;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 6;
    ctx.setLineDash([28, 14]);
    ctx.beginPath();
    ctx.arc(128, 128, 108, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = colorHex;
    ctx.globalAlpha = 0.14;
    ctx.beginPath();
    ctx.arc(128, 128, 96, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.86;
    ctx.font = '800 120px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colorHex;
    ctx.fillText(label, 128, 134);

    // Subtle concrete wear specks over painted stencil
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 95; i++) {
      const sx = ((i * 73) % 240) + 8;
      const sy = ((i * 137) % 240) + 8;
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(sx, sy, 3 + (i % 4), 2 + (i % 3));
    }
    ctx.globalCompositeOperation = 'source-over';
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private disposeObject3DResources(root: THREE.Object3D): void {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    const sharedOutline = this.models?.outlineMat;
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) {
        const geo = (obj as THREE.Mesh).geometry;
        if (geo && !disposedGeos.has(geo) && !isSharedFbxResource(geo)) {
          disposedGeos.add(geo);
          geo.dispose();
        }
      }
      const rawMat = (obj as THREE.Mesh).material;
      if (rawMat) {
        const mats = Array.isArray(rawMat) ? rawMat : [rawMat];
        for (const m of mats) {
          if (m && m !== sharedOutline && !disposedMats.has(m) && !isSharedFbxResource(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      }
    });
  }

  private rebuildWorldForMap(mapData: ArenaMapData): void {
    this.map = mapData;
    this.classicMapVisuals?.dispose();
    this.classicMapVisuals = null;
    this.karvansaraVisuals?.dispose();
    this.karvansaraVisuals = null;
    this.nightPortVisuals?.dispose();
    this.nightPortVisuals = null;
    while (this.mapGroup.children.length > 0) {
      const child = this.mapGroup.children[0];
      this.disposeObject3DResources(child);
      this.mapGroup.remove(child);
    }
    for (const tex of this.ownedMapTextures) tex.dispose();
    this.ownedMapTextures.length = 0;
    for (const item of this.clouds) {
      if (item.mesh) this.disposeObject3DResources(item.mesh);
    }
    this.clouds.length = 0;
    if (this.ambientDust) {
      this.scene.remove(this.ambientDust);
      if (this.ambientDustGeo) this.ambientDustGeo.dispose();
      (this.ambientDust.material as THREE.Material).dispose();
      this.ambientDust = null;
      this.ambientDustGeo = null;
    }

    const pal = mapData.palette;
    const isKarvansara = mapData.id === 'karvansara';
    const isNightPort = mapData.id === 'nightport';
    this.camera.far = isNightPort ? 320 : 230;
    this.camera.updateProjectionMatrix();
    this.scene.background = new THREE.Color(pal.skyMid);
    this.scene.fog = new THREE.Fog(
      pal.fogColor,
      isNightPort ? 65 : isKarvansara ? 44 : 46,
      isNightPort ? 210 : isKarvansara ? 128 : 130,
    );
    this.hemiLight.color.setHex(pal.hemiSky);
    this.hemiLight.groundColor.setHex(pal.hemiGround);
    this.hemiLight.intensity = isNightPort ? 0.92 : isKarvansara ? 0.98 : 0.95;
    this.sunLight.color.setHex(pal.sunColor);
    if (isNightPort) {
      // Crisp cool moonlight bright enough for clear silhouettes & vivid mythic tracers
      this.sunLight.position.set(42, 48, -32);
      this.sunLight.intensity = 1.35;
    } else if (isKarvansara) {
      // Warm low-angle golden sunset light casting dramatic courtyard & arch shadows
      this.sunLight.position.set(-46, 22, 18);
      this.sunLight.intensity = 1.65;
    } else {
      this.sunLight.position.set(28, 42, 22);
      this.sunLight.intensity = 1.5;
    }
    this.applySunShadowFrustum(computeMapShadowFrustum(mapData, this.sunLight.position));

    // Sky dome gradient shader
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(isNightPort ? 240 : 150, 20, 14),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          topColor: { value: new THREE.Color(pal.skyTop) },
          midColor: { value: new THREE.Color(pal.skyMid) },
          horizonColor: { value: new THREE.Color(pal.skyHorizon) },
        },
        vertexShader: `varying vec3 vW; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
        fragmentShader: `uniform vec3 topColor; uniform vec3 midColor; uniform vec3 horizonColor; varying vec3 vW;
          void main(){ float h = normalize(vW).y; vec3 c = mix(horizonColor, midColor, smoothstep(-0.04, 0.25, h)); c = mix(c, topColor, smoothstep(0.25, 0.85, h)); gl_FragColor = vec4(c, 1.0); }`,
      }),
    );
    this.mapGroup.add(skyDome);

    // Phase 4: Realistic volumetric clouds & atmospheric particles
    const cloudMatP4 = new THREE.MeshStandardMaterial({
      color: isNightPort ? 0x1e3a60 : isKarvansara ? 0xfff3d6 : 0xf0f4f8,
      roughness: 0.9,
      metalness: 0.1,
      transparent: true,
      opacity: isNightPort ? 0.35 : 0.45,
      depthWrite: false,
    });
    const cloudGeo = new THREE.PlaneGeometry(35, 14);
    const cloudCount = isNightPort ? 14 : 10;
    for (let i = 0; i < cloudCount; i++) {
      const cm = new THREE.Mesh(cloudGeo, cloudMatP4);
      const angle = (i / cloudCount) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 70 + Math.random() * 50;
      const baseY = 45 + Math.random() * 25;
      cm.position.set(Math.cos(angle) * dist, baseY, Math.sin(angle) * dist);
      cm.lookAt(0, cm.position.y, 0);
      const group = new THREE.Group();
      group.add(cm);
      this.mapGroup.add(group);
      this.clouds.push({ mesh: group, speed: 0.3 + (i % 3) * 0.1, baseY, phase: i });
    }

    // Phase 4: Ambient Dust / Haze Particles matching map quality profile
    const qProf = this.qualityProfile;
    if (!this.isSoftwareGl && qProf.particleMultiplier > 0.4) {
      const dustCount = qProf.effectiveLevel === 'high' ? 180 : 90;
      const dustGeo = new THREE.BufferGeometry();
      const positions = new Float32Array(dustCount * 3);
      for (let i = 0; i < dustCount * 3; i += 3) {
        positions[i] = (Math.random() - 0.5) * 140;
        positions[i + 1] = Math.random() * 35;
        positions[i + 2] = (Math.random() - 0.5) * 140;
      }
      dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      this.ambientDustGeo = dustGeo;
      const dustMat = new THREE.PointsMaterial({
        color: isNightPort ? 0x93c5fd : isKarvansara ? 0xfde047 : 0xe2e8f0,
        size: isNightPort ? 0.7 : 0.5,
        transparent: true,
        opacity: isNightPort ? 0.38 : 0.28,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.ambientDust = new THREE.Points(dustGeo, dustMat);
      this.scene.add(this.ambientDust);
    }

    const isWaterOuter = isNightPort || mapData.id === 'harbor';
    const outer = new THREE.Mesh(
      new THREE.PlaneGeometry(isNightPort ? 520 : 380, isNightPort ? 520 : 380),
      new THREE.MeshStandardMaterial({
        color: isWaterOuter ? (isNightPort ? 0x0b1f36 : 0x16556e) : pal.waterOrOuterColor,
        roughness: isWaterOuter ? 0.28 : 0.94,
        metalness: isWaterOuter ? 0.45 : 0.02,
      }),
    );
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = isNightPort ? -1.15 : -0.95;
    outer.receiveShadow = true;
    this.mapGroup.add(outer);

    if (isNightPort) {
      this.nightPortVisuals = buildNightPortVisuals(mapData, this.textures, this.isSoftwareGl);
      this.mapGroup.add(this.nightPortVisuals.group);
    } else if (isKarvansara) {
      this.karvansaraVisuals = buildKarvansaraVisuals(mapData, this.textures, this.isSoftwareGl);
      this.mapGroup.add(this.karvansaraVisuals.group);
    } else {
      this.classicMapVisuals = buildClassicMapVisuals(
        mapData,
        this.textures,
        this.isSoftwareGl,
        this.qualityProfile.effectiveLevel,
      );
      this.mapGroup.add(this.classicMapVisuals.group);
    }

    // Painted Bomb Site A & B stencil markers (elevated cleanly to site.y!)
    for (const site of mapData.bombSites) {
      const siteColor = site.id === 'A' ? 0xd94b43 : 0xd98636;
      const cssColor = site.id === 'A' ? '#D94B43' : '#D98636';
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(site.radius - 0.26, site.radius, 36),
        new THREE.MeshStandardMaterial({
          color: siteColor,
          roughness: 0.78,
          metalness: 0.05,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(site.x, site.y + 0.02, site.z);
      this.mapGroup.add(ring);

      const decalTex = this.createBombSiteDecalTexture(site.id, cssColor);
      this.ownedMapTextures.push(decalTex);
      const decal = new THREE.Mesh(
        new THREE.PlaneGeometry(site.radius * 1.45, site.radius * 1.45),
        new THREE.MeshStandardMaterial({
          map: decalTex,
          roughness: 0.85,
          metalness: 0.02,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
      );
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(site.x, site.y + 0.025, site.z);
      this.mapGroup.add(decal);
    }

    // Instanced realistic multi-part PBR props for 60 FPS mobile performance
    const groups: Record<'barrel' | 'cone' | 'bollard' | 'bush', typeof mapData.propSpots> = {
      barrel: [], cone: [], bollard: [], bush: [],
    };
    for (const p of mapData.propSpots) groups[p.kind].push(p);
    const makeInst = (items: typeof mapData.propSpots, geo: THREE.BufferGeometry, mat: THREE.Material, yOff: number, tints?: number[], castShadow = true) => {
      if (items.length === 0) return;
      const inst = new THREE.InstancedMesh(geo, mat, items.length);
      inst.castShadow = castShadow && !this.isSoftwareGl;
      inst.receiveShadow = true;
      items.forEach((p, idx) => {
        _dummy.position.set(p.x, p.y + yOff * p.scale, p.z);
        _dummy.rotation.set(0, p.rot, 0);
        _dummy.scale.setScalar(p.scale);
        _dummy.updateMatrix();
        inst.setMatrixAt(idx, _dummy.matrix);
        if (tints) { _color.setHex(tints[idx % tints.length]); inst.setColorAt(idx, _color); }
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      this.mapGroup.add(inst);
    };

    if (groups.barrel.length > 0) {
      const barrelBodyMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.46,
        metalness: 0.62,
      });
      const barrelRimMat = new THREE.MeshStandardMaterial({
        color: 0x1e242c,
        roughness: 0.36,
        metalness: 0.78,
      });
      makeInst(groups.barrel, new THREE.CylinderGeometry(0.44, 0.44, 1.14, 14), barrelBodyMat, 0.57, [0x8c2d25, 0x24476b, 0x4a5d3a]);
      makeInst(groups.barrel, new THREE.CylinderGeometry(0.46, 0.46, 0.08, 14), barrelRimMat, 0.34, undefined, false);
      makeInst(groups.barrel, new THREE.CylinderGeometry(0.46, 0.46, 0.08, 14), barrelRimMat, 0.82, undefined, false);
    }

    if (groups.cone.length > 0) {
      const coneBaseMat = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.86, metalness: 0.08 });
      const coneBodyMat = new THREE.MeshStandardMaterial({ color: 0xd95826, roughness: 0.56, metalness: 0.06 });
      const coneBandMat = new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.3, metalness: 0.14 });
      makeInst(groups.cone, new THREE.BoxGeometry(0.62, 0.07, 0.62), coneBaseMat, 0.035, undefined, false);
      makeInst(groups.cone, new THREE.ConeGeometry(0.24, 0.66, 12), coneBodyMat, 0.36);
      makeInst(groups.cone, new THREE.CylinderGeometry(0.11, 0.15, 0.15, 12, 1, true), coneBandMat, 0.43, undefined, false);
    }

    if (groups.bollard.length > 0) {
      const bollardSteelMat = new THREE.MeshStandardMaterial({ color: 0x343f4a, roughness: 0.42, metalness: 0.68 });
      const bollardCapMat = new THREE.MeshStandardMaterial({ color: 0xc89624, roughness: 0.48, metalness: 0.28 });
      makeInst(groups.bollard, new THREE.CylinderGeometry(0.2, 0.24, 0.84, 12), bollardSteelMat, 0.42);
      makeInst(groups.bollard, new THREE.CylinderGeometry(0.21, 0.21, 0.14, 12), bollardCapMat, 0.72, undefined, false);
    }

    if (groups.bush.length > 0) {
      const foliageGeo = new THREE.IcosahedronGeometry(0.58, 1);
      const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.0 });
      const stemMat = new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.92, metalness: 0.0 });
      const bushColors = [0x4c6838, 0x5b7540, 0x435e35, 0x677c45];
      const bushInst = new THREE.InstancedMesh(foliageGeo, foliageMat, groups.bush.length * 3);
      bushInst.castShadow = !this.isSoftwareGl;
      bushInst.receiveShadow = true;
      const stemInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.16, 0.42, 6), stemMat, groups.bush.length);
      stemInst.receiveShadow = true;
      let bi = 0;
      groups.bush.forEach((p, idx) => {
        const s = p.scale;
        _dummy.position.set(p.x, p.y + 0.2 * s, p.z);
        _dummy.rotation.set(0, p.rot, 0);
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        stemInst.setMatrixAt(idx, _dummy.matrix);

        const offsets: [number, number, number, number][] = [
          [0, 0.56, 0, 1.0],
          [Math.cos(p.rot) * 0.34, 0.44, Math.sin(p.rot) * 0.34, 0.78],
          [-Math.sin(p.rot) * 0.3, 0.42, Math.cos(p.rot) * 0.3, 0.74],
        ];
        for (let k = 0; k < offsets.length; k++) {
          const [ox, oy, oz, cs] = offsets[k];
          _dummy.position.set(p.x + ox * s, p.y + oy * s, p.z + oz * s);
          _dummy.rotation.set(0.2 * k, p.rot + k * 0.9, 0);
          _dummy.scale.set(s * cs * 1.1, s * cs * 0.85, s * cs);
          _dummy.updateMatrix();
          bushInst.setMatrixAt(bi, _dummy.matrix);
          _color.setHex(bushColors[(idx + k) % bushColors.length]);
          bushInst.setColorAt(bi, _color);
          bi++;
        }
      });
      stemInst.instanceMatrix.needsUpdate = true;
      stemInst.computeBoundingSphere();
      bushInst.instanceMatrix.needsUpdate = true;
      if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
      bushInst.computeBoundingSphere();
      this.mapGroup.add(stemInst, bushInst);
    }

    // Soft atmospheric clouds without dark cartoon outlines
    const cloudMat = new THREE.MeshStandardMaterial({
      color: isNightPort ? 0x263a57 : isKarvansara ? 0xfad2a8 : 0xf4f7fb,
      roughness: 0.96,
      metalness: 0.0,
      transparent: true,
      opacity: isNightPort ? 0.24 : 0.66,
      depthWrite: false,
    });
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Group();
      const s1 = new THREE.Mesh(new THREE.SphereGeometry(3.1, 10, 7), cloudMat);
      const s2 = new THREE.Mesh(new THREE.SphereGeometry(2.2, 9, 6), cloudMat);
      s2.position.set(-2.6, -0.35, 0.2);
      const s3 = new THREE.Mesh(new THREE.SphereGeometry(2.3, 9, 6), cloudMat);
      s3.position.set(2.5, -0.25, -0.2);
      s1.scale.set(1.45, 0.64, 0.82);
      c.add(s1, s2, s3);
      const angle = (i / 8) * Math.PI * 2;
      const baseY = 27 + (i % 3) * 4;
      c.position.set(Math.cos(angle) * 68, baseY, Math.sin(angle) * 68);
      this.mapGroup.add(c);
      this.clouds.push({ mesh: c, speed: 0.42 + (i % 3) * 0.18, baseY, phase: i });
    }
    if (!this.isSoftwareGl && this.camera && !this.contextLost && this.bots.length > 0) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // ignore shader precompile issues during transient state
      }
    }
  }

  public setCosmetics(next: CosmeticSaveState): void {
    this.cosmetics = next;
    // Rebuild viewmodels lazily so equipped skins, knife, and character sleeves match immediately
    this.viewModelCache.forEach((rig) => {
      this.viewModelAnchor.remove(rig.root);
      this.disposeObject3DResources(rig.root);
    });
    this.viewModelCache.clear();
    this.syncTitleHeroRig();
    if (this.mode === 'playing') {
      this.applyActiveViewModelVisibility();
      this.emitHud(true);
    }
  }

  public rotateTitleHero(deltaX: number): void {
    if (!Number.isFinite(deltaX)) return;
    this.titleHeroYaw += deltaX * 0.012;
  }

  public resetTitleHeroRotation(): void {
    this.titleHeroYaw = 0;
  }

  private getActivePlayerTeamForCosmetics(): TeamId {
    if (this.onlineActive) return this.onlineMyTeam;
    return this.bomberTeam === 'blue' ? 'red' : 'blue';
  }

  private getActivePlayerCharacterId(): string {
    return getEquippedCharacterIdForTeam(this.cosmetics, this.getActivePlayerTeamForCosmetics());
  }

  public setProfile(next: ProfileStats): void {
    this.profile = { ...next, killsByWeapon: { ...next.killsByWeapon } };
    this.emitHud(true);
  }

  public getAudio(): FpsAudio {
    return this.audio;
  }

  public setAuthLocked(locked: boolean): void {
    this.authLocked = locked;
    if (locked && this.mode !== 'title') {
      this.goToTitle();
    }
  }

  public playDrawTick(step: number): void {
    this.audio.unlock();
    this.audio.playDrawTick(step);
  }

  public playDrawWin(tier: SkinTier): void {
    this.audio.unlock();
    this.audio.playDrawWin(tier);
  }

  public playDragonFlyThrough(): void {
    this.audio.unlock();
    this.audio.playDragonFlyThrough();
  }

  private getOrCreateViewModel(itemId: string): WeaponRig {
    let rig = this.viewModelCache.get(itemId);
    if (!rig) {
      const activeTeam = this.getActivePlayerTeamForCosmetics();
      const charSkin = getEffectiveCharacterSkinForTeam(
        getEquippedCharacterIdForTeam(this.cosmetics, activeTeam),
        activeTeam,
      );
      const eqSkin = getEquippedSkinForTarget(itemId, this.cosmetics);
      if (itemId.startsWith('knife_')) {
        rig = buildKnifeRig(getKnifeDef(itemId), this.textures, true, eqSkin, charSkin);
      } else {
        rig = buildWeaponRig(getItem(itemId), this.textures, true, eqSkin, charSkin);
      }
      rig.root.visible = false;
      this.viewModelAnchor.add(rig.root);
      this.viewModelCache.set(itemId, rig);
    }
    return rig;
  }

  private getActiveItemId(): string {
    if (this.activeSlot === 1 && this.primaryId) return this.primaryId;
    if (this.activeSlot === 2) return this.pistolId;
    if (this.activeSlot === 3) return this.cosmetics.equippedKnifeId || 'knife_tactical';
    if (this.activeSlot === 4 && this.grenades.length > 0) {
      const idx = Math.min(this.activeGrenadeIdx, this.grenades.length - 1);
      return this.grenades[idx].id;
    }
    if (this.activeSlot === 5 && this.hasTaser) return 'zeus_x27';
    return this.pistolId;
  }

  private ensureStock(itemId: string): { mag: number; reserve: number } {
    if (itemId.startsWith('knife_')) return { mag: 1, reserve: 0 };
    let s = this.stocks.get(itemId);
    if (!s) {
      const spec = getItem(itemId);
      s = computeRefilledStock(itemId, spec);
      this.stocks.set(itemId, s);
    }
    return s;
  }

  /** Refill magazine and reserve ammo of every carried weapon without granting free grenades. */
  private refillCarriedWeaponStocks(): void {
    const carriedIds: string[] = [];
    if (this.primaryId) carriedIds.push(this.primaryId);
    carriedIds.push(this.pistolId);
    if (this.hasTaser) carriedIds.push('zeus_x27');
    for (const id of carriedIds) {
      const spec = getItem(id);
      this.stocks.set(id, computeRefilledStock(id, spec));
    }
    this.reloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.emptyClickCooldown = 0;
    this.meleeAnimTimer = 0;
    this.pumpTimer = 0;
    this.switchAnim = 0;
    this.activeGrenadeIdx = Math.min(this.activeGrenadeIdx, Math.max(0, this.grenades.length - 1));
  }

  private recordRoundStat(
    id: string,
    nameFa: string,
    team: TeamId,
    delta: { kills?: number; damage?: number; planted?: boolean; defused?: boolean },
  ): void {
    let cur = this.roundStats.get(id);
    if (!cur) {
      cur = { id, nameFa, team, kills: 0, damage: 0, planted: false, defused: false };
      this.roundStats.set(id, cur);
    }
    cur.nameFa = nameFa;
    cur.team = team;
    if (delta.kills) cur.kills += delta.kills;
    if (delta.damage) cur.damage += delta.damage;
    if (delta.planted) cur.planted = true;
    if (delta.defused) cur.defused = true;
  }

  private applyActiveViewModelVisibility(): void {
    const activeId = this.getActiveItemId();
    this.getOrCreateViewModel(activeId);
    this.viewModelCache.forEach((rig, id) => {
      rig.root.visible = id === activeId;
    });
  }

  private clearActiveHazards(): void {
    for (const g of this.grenadesInFlight) this.scene.remove(g.mesh);
    this.grenadesInFlight.length = 0;
    for (const h of this.activeHazards) this.scene.remove(h.mesh);
    this.activeHazards.length = 0;
    for (const halo of this.skinHalos) {
      halo.active = false;
      halo.mesh.visible = false;
    }
  }

  private resetMatchState(): void {
    this.roundNumber = 1;
    this.blueRounds = 0;
    this.redRounds = 0;
    this.blueLossStreak = 0;
    this.redLossStreak = 0;
    this.matchRewardCoins = 0;
    this.money = FPS_CONSTANTS.START_MONEY;
    this.kills = 0;
    this.deaths = 0;
    this.headshots = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.killFeed = [];
    this.roundBannerText = null;
    this.roundBannerWin = null;
    this.roundBannerTimer = 0;
    this.roundEndSummary = null;
    this.roundEndElapsed = 0;
    this.roundEndFlash = 0;
    this.roundEndFade = 0;
    this.roundStats.clear();
    this.bomberTeam = getBomberTeamForRound(1);

    this.primaryId = null;
    this.pistolId = this.bomberTeam === 'blue' ? 'glock18' : 'usps';
    this.hasTaser = false;
    this.grenades = [];
    this.armor = 0;
    this.hasHelmet = false;
    this.hasDefuseKit = false;
    this.stocks.clear();
    this.ensureStock(this.pistolId);

    this.bots.forEach((b) => {
      b.money = FPS_CONSTANTS.START_MONEY;
      b.kills = 0;
      b.deaths = 0;
      b.headshots = 0;
      b.armor = 0;
      b.hasHelmet = false;
      b.hasDefuseKit = false;
      b.grenades = [];
      b.weaponId = b.team === this.bomberTeam ? 'glock18' : 'usps';
    });

    this.startNewRound(true);
  }

  private getPlantedSite() {
    if (this.plantedSiteId) {
      return this.map.bombSites.find((s) => s.id === this.plantedSiteId) ?? this.map.bombSites[0];
    }
    return this.map.bombSites[0];
  }

  private startNewRound(initial = false): void {
    this.clearActiveHazards();
    const prevBomberTeam = this.bomberTeam;
    this.bomberTeam = getBomberTeamForRound(this.roundNumber);
    const roleSwap = !initial && isRoleSwapRound(this.roundNumber) && prevBomberTeam !== this.bomberTeam;

    // Keep every player's and bot's weapons, ammo, armor, gear, grenades, and money on side swaps!
    if (roleSwap) {
      this.blueLossStreak = 0;
      this.redLossStreak = 0;
      if (!this.onlineActive) {
        this.viewModelCache.forEach((rig) => {
          this.viewModelAnchor.remove(rig.root);
          this.disposeObject3DResources(rig.root);
        });
        this.viewModelCache.clear();
      }
    }

    this.bombPlanted = false;
    this.plantedSiteId = null;
    this.bombDropped = false;
    this.bombCarrierId = null;
    this.bombTimer = 0;
    this.bombBeepTimer = 0;
    this.bombLedFlash = 0;
    this.plantProgress = 0;
    this.defuseProgress = 0;
    this.bombMesh.visible = false;
    this.bombBeaconRing.visible = false;
    this.explosionShockwave.visible = false;
    this.explosionFireball.visible = false;
    this.explosionCore.visible = false;
    this.defuseWave.visible = false;
    this.explosionShockTimer = 0;
    this.defuseWaveTimer = 0;
    this.roundEndSummary = null;
    this.roundEndElapsed = 0;
    this.roundEndFlash = 0;
    this.roundStats.clear();
    this.roundPhase = 'buy';
    this.phaseTimer = FPS_CONSTANTS.BUY_PHASE_TIME;
    if (roleSwap) {
      const playerIsBomber = this.bomberTeam === (this.onlineActive ? this.onlineMyTeam : 'blue');
      this.roundBannerText = playerIsBomber
        ? 'تعویض نقش! شما بمب‌گذار شدید'
        : 'تعویض نقش! شما خنثی‌ساز شدید';
      this.roundBannerWin = null;
      this.roundBannerTimer = 3.2;
    } else if (!initial && isSuddenDeathRound(this.blueRounds, this.redRounds, this.roundNumber)) {
      this.roundBannerText = 'راند سرنوشت‌ساز ۵-۵! برنده قهرمان می‌شود';
      this.roundBannerWin = null;
      this.roundBannerTimer = 3.5;
    } else {
      this.roundBannerText = null;
      this.roundBannerTimer = 0;
    }

    this.damageFlash = 0;
    this.flashBlind = 0;
    this.hitMarkerTimer = 0;
    this.damageNumberText = null;
    this.roundKillStreak = 0;
    this.lastKillBanner = null;
    this.lastKillTimer = 0;
    this.streakBanner = null;
    this.streakTimer = 0;
    this.reloading = false;
    this.scopeZoomLevel = 0;
    this.adsBlend = 0;
    this.inspectTimer = 0;
    this.hammerAnim = 0;
    this.triggerAnim = 0;
    this.muzzleTimer = 0;
    this.dualLeftMuzzleTimer = 0;
    this.dualLeftRecoil = 0;
    this.spectating = false;
    this.spectateDelayTimer = 0;
    this.lastSpectatedBotId = null;
    this.spectatedRecoilKick = 0;
    this.spectatedMuzzleTimer = 0;
    this.spectatedBoltTimer = 0;
    this.keys.clear();
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.fireHeldMouse = false;
    this.fireHeldTouch = false;
    this.fireJustPressed = false;
    this.jumpBufferTimer = 0;
    this.defuseHeld = false;

    const myTeam: TeamId = this.onlineActive ? this.onlineMyTeam : 'blue';
    const isClientOnly = this.onlineActive && !this.onlineIsHost;
    this.reconOffsetX = 0;
    this.reconOffsetY = 0;
    this.reconOffsetZ = 0;

    let spawnMap: Map<string, { x: number; y: number; z: number; yaw: number; spawnIndex: number }> | null = null;
    let blueHumanCount = 0;
    let redHumanCount = 0;
    if (this.onlineActive) {
      const roster = [
        { uid: this.onlineMyUid, team: this.onlineMyTeam },
        ...Array.from(this.remotePlayers.values()).map((rp) => ({ uid: rp.uid, team: rp.team })),
      ];
      spawnMap = assignDeterministicSpawns(roster, this.map);
      blueHumanCount = roster.filter((r) => r.team === 'blue').length;
      redHumanCount = roster.filter((r) => r.team === 'red').length;
    }

    // Reset player to their deterministic team spawn, keeping surviving guns, armor, and money
    const mySpawn = spawnMap?.get(this.onlineMyUid);
    const sp = mySpawn
      ? mySpawn
      : myTeam === 'blue'
        ? this.map.blueSpawns[0]
        : this.map.redSpawns[0];
    this.px = sp.x;
    this.py = sp.y;
    this.pz = sp.z;
    this.pvx = 0;
    this.pvy = 0;
    this.pvz = 0;
    this.yaw = sp.yaw;
    this.pitch = 0;
    this.hp = FPS_CONSTANTS.MAX_HP;
    this.alive = true;
    this.crouching = false;
    this.sliding = false;
    this.grounded = true;
    this.eyeY = FPS_CONSTANTS.EYE_HEIGHT;

    if (this.primaryId) {
      this.activeSlot = 1;
    } else {
      this.activeSlot = 2;
    }
    // Refill magazine & reserve ammo of every carried weapon (never gives free grenades)
    this.refillCarriedWeaponStocks();
    this.applyActiveViewModelVisibility();

    // Non-host online clients NEVER run bot AI, auto-buy, or random bomb carrier selection
    if (!isClientOnly) {
      const roundBomberSite: 'A' | 'B' = Math.random() < 0.5 ? 'A' : 'B';
      let blueBotIdx = 0;
      let redBotIdx = 0;
      for (const b of this.bots) {
        const spIdx = this.onlineActive
          ? getBotSpawnIndex(b.team, b.team === 'blue' ? blueHumanCount : redHumanCount, b.team === 'blue' ? blueBotIdx++ : redBotIdx++)
          : b.team === 'blue'
            ? 1 + blueBotIdx++
            : redBotIdx++;
        const spBot = b.team === 'blue' ? this.map.blueSpawns[spIdx % this.map.blueSpawns.length] : this.map.redSpawns[spIdx % this.map.redSpawns.length];
        b.x = spBot.x;
        b.y = spBot.y;
        b.z = spBot.z;
        b.vx = 0;
        b.vz = 0;
        b.yaw = spBot.yaw;
        b.hp = 100;
        b.alive = !this.onlineActive || this.onlineFillBots;
        b.blindTimer = 0;
        b.flashTimer = 0;
        b.muzzleTimer = 0;
        b.koTimer = 0;
        b.hitReact = 0;
        b.crouching = false;
        b.airborne = false;
        b.aimPitch = 0;
        b.reloadTimer = 0;
        b.aiState = 'patrol';
        b.lastSeenTimer = 0;
        b.coverTimer = 0;
        b.hadTarget = false;
        b.burstPauseTimer = 0;
        b.recoilBloom = 0;
        b.grenadeCooldown = 3.5 + Math.random() * 2.5;
        b.stuckCheckX = b.x;
        b.stuckCheckZ = b.z;
        b.stuckTimer = 0;
        b.escapeTimer = 0;
        const teamIdx = b.team === 'blue' ? blueBotIdx - 1 : redBotIdx - 1;
        const totalTeam = b.team === 'blue' ? BLUE_BOT_ROSTER.length : RED_BOT_ROSTER.length;
        b.targetBombSiteId = b.team === this.bomberTeam ? roundBomberSite : teamIdx % 2 === 0 ? 'A' : 'B';
        const startWp = nearestWaypointId(this.map.waypoints, b.x, b.y, b.z);
        const laneWp = assignTeamLaneWaypoint(this.map.waypoints, b.team, Math.max(0, teamIdx), totalTeam);
        b.waypointId = startWp;
        b.goalWaypointId = laneWp;
        b.path = smoothWaypointPath(
          this.map.waypoints,
          findWaypointPath(this.map.waypoints, startWp, laneWp),
          b.y,
          this.map.solids,
          0.56,
        );
        b.rig.root.visible = b.alive;
        b.rig.root.position.set(b.x, b.y, b.z);
        b.rig.bodyPivot.position.set(0, 0, 0);
        b.rig.bodyPivot.rotation.set(0, b.yaw, 0);
        b.rig.hpBarBg.visible = false;
        b.fireCooldown = 0.5 + Math.random() * 0.4;
        if (b.alive) this.botAutoBuy(b);
        const wSpec = getItem(b.weaponId);
        // Always refill every bot's magazine at round start
        b.ammoInMag = wSpec.magSize;
        b.reloadTimer = 0;
        b.reloadDuration = wSpec.reloadTime;
        b.rig.setEquippedWeapon(b.weaponId, null);
        b.rig.applyAnim({
          horizSpeed: 0, strafeRatio: 0, forwardRatio: 0, walkDist: 0,
          time: this.titleTime, crouching: false, airborne: false,
          aiming: false, aimPitch: 0, reloadProgress: 0, hitReact: 0,
          dead: !b.alive, deathProgress: b.alive ? 0 : 1, deathVariant: b.deathVariant,
          dt: 0.016,
          shooting: false,
        });
      }

      // Assign bomb to ONE member of bomberTeam (including remote human players when online!)
      const carrierPool: string[] = [];
      if (this.bomberTeam === myTeam) {
        carrierPool.push(this.onlineActive ? this.onlineMyUid : 'player');
      }
      if (this.onlineActive) {
        for (const rp of this.remotePlayers.values()) {
          if (rp.team === this.bomberTeam) carrierPool.push(rp.uid);
        }
      }
      for (const b of this.bots) {
        if (b.alive && b.team === this.bomberTeam) carrierPool.push(b.id);
      }
      this.bombCarrierId = carrierPool[Math.floor(Math.random() * carrierPool.length)] ?? null;
      for (const b of this.bots) {
        b.rig.setCarryingBomb(b.id === this.bombCarrierId);
      }
    }

    this.teamLastSeen.blue.timer = 0;
    this.teamLastSeen.red.timer = 0;
    this.emitHud(true);
  }

  private weaponVisualKind(weaponId: string): BotWeaponVisualKind {
    if (weaponId === 'c4_bomb' || weaponId === 'bomb') return 'bomb';
    if (weaponId.startsWith('knife_')) return 'knife';
    const sub = ARSENAL_MAP[weaponId]?.subType;
    if (sub === 'grenade') return 'grenade';
    if (sub === 'sniper') return 'sniper';
    if (sub === 'smg') return 'smg';
    if (sub === 'shotgun') return 'shotgun';
    if (sub === 'mg') return 'mg';
    if (sub === 'pistol' || sub === 'taser') return 'pistol';
    return 'rifle';
  }

  private botAutoBuy(b: BotEntity): void {
    const isDefuser = b.team !== this.bomberTeam;
    const plan = planBotBuy(
      b.team,
      b.money,
      this.roundNumber,
      b.personality,
      this.settings.difficulty,
      b.weaponId,
      b.armor,
      b.hasHelmet,
      isDefuser,
    );
    const prevWeaponId = b.weaponId;
    b.money = Math.max(0, b.money - plan.cost);
    if (plan.buyArmor) b.armor = 100;
    if (plan.buyHelmet) b.hasHelmet = true;
    if (plan.buyDefuseKit) b.hasDefuseKit = true;
    if (plan.weaponId !== prevWeaponId) {
      b.weaponId = plan.weaponId;
      const spec = getItem(b.weaponId);
      b.ammoInMag = spec.magSize;
      b.reloadDuration = spec.reloadTime;
    }
    if (plan.grenades.length > 0 && b.grenades.length < 2) {
      for (const g of plan.grenades) {
        if (b.grenades.length >= 2) break;
        b.grenades.push(g);
      }
    }
  }

  private reportSound(x: number, y: number, z: number, radius: number, sourceTeam: TeamId): void {
    const cfg = BOT_DIFFICULTY_CONFIG[this.settings.difficulty];
    for (const b of this.bots) {
      if (!b.alive || b.team === sourceTeam || b.aiState === 'engage') continue;
      if (canHearSound(b.x, b.z, x, z, radius, cfg.hearMult)) {
        b.lastSeenX = x;
        b.lastSeenY = y;
        b.lastSeenZ = z;
        b.lastSeenTimer = Math.max(b.lastSeenTimer, 4.2);
        if (b.aiState === 'patrol' || b.aiState === 'search') {
          const sWp = nearestWaypointId(this.map.waypoints, b.x, b.y, b.z);
          const gWp = nearestWaypointId(this.map.waypoints, x, y, z);
          b.path = smoothWaypointPath(
            this.map.waypoints,
            findWaypointPath(this.map.waypoints, sWp, gWp),
            b.y,
            this.map.solids,
            0.56,
          );
          b.goalWaypointId = gWp;
          b.aiState = 'search';
        }
      }
    }
  }

  private spawnBotGrenade(b: BotEntity, kind: GrenadeKind, tx: number, ty: number, tz: number): void {
    const dx = tx - b.x;
    const dy = ty - (b.y + 1.45);
    const dz = tz - b.z;
    const horiz = Math.hypot(dx, dz) || 1;
    const flightT = Math.max(0.45, Math.min(1.25, horiz / 13.5));
    const mesh = new THREE.Mesh(this.sharedGrenadeGeo, this.sharedGrenadeMats[kind]);
    mesh.position.set(b.x + (dx / horiz) * 0.65, b.y + 1.55, b.z + (dz / horiz) * 0.65);
    this.scene.add(mesh);
    this.grenadesInFlight.push({
      id: this.grenadeSeq++,
      kind,
      ownerIsPlayer: false,
      ownerTeam: b.team,
      x: mesh.position.x,
      y: mesh.position.y,
      z: mesh.position.z,
      vx: dx / flightT,
      vy: (dy + 0.5 * 19.5 * flightT * flightT) / flightT,
      vz: dz / flightT,
      fuse: kind === 'flash' ? 1.25 : 1.5,
      mesh,
    });
    const distS = Math.hypot(b.x - this.px, b.z - this.pz);
    if (distS < 32) this.audio.playSwitch();
  }

  public buyItem(itemId: string): BuyFeedback {
    this.audio.unlock();
    const item = ARSENAL_MAP[itemId];
    if (!item) return { ok: false, reasonFa: 'آیتم نامعتبر' };
    if (this.mode !== 'playing' || this.roundPhase !== 'buy') {
      this.audio.playBuy(false);
      return { ok: false, reasonFa: 'فقط در زمان خرید می‌توانید خرید کنید' };
    }
    // Non-host online clients send buy requests to the authoritative host; never mutate money locally
    if (this.onlineActive && !this.onlineIsHost) {
      this.onOnlineClientBuyReq?.(itemId);
      return { ok: true };
    }
    if (this.money < item.price) {
      this.audio.playBuy(false);
      return { ok: false, reasonFa: 'پول کافی ندارید' };
    }

    if (item.subType === 'gear') {
      if (item.gearKind === 'kevlar') {
        if (this.armor >= 100) return { ok: false, reasonFa: 'جلیقه شما کامل است' };
        this.armor = 100;
      } else if (item.gearKind === 'helmet') {
        if (this.armor >= 100 && this.hasHelmet) return { ok: false, reasonFa: 'کلاه‌خود و جلیقه کامل است' };
        this.armor = 100;
        this.hasHelmet = true;
      } else if (item.gearKind === 'defuse_kit') {
        if (this.bomberTeam === 'blue') {
          this.audio.playBuy(false);
          return { ok: false, reasonFa: 'در نقش بمب‌گذار نیاز به کیت نیست' };
        }
        if (this.hasDefuseKit) return { ok: false, reasonFa: 'کیت خنثی‌سازی دارید' };
        this.hasDefuseKit = true;
      }
    } else if (item.subType === 'taser') {
      if (this.hasTaser) return { ok: false, reasonFa: 'شوکر زئوس دارید' };
      this.hasTaser = true;
      this.stocks.set('zeus_x27', { mag: 1, reserve: 0 });
      this.prevActiveSlot = this.activeSlot;
      this.activeSlot = 5;
    } else if (item.subType === 'grenade' && item.grenadeKind) {
      if (this.grenades.length >= FPS_CONSTANTS.MAX_GRENADES) {
        this.audio.playBuy(false);
        return { ok: false, reasonFa: 'حداکثر ۴ نارنجک مجاز است' };
      }
      this.grenades.push({ id: item.id, kind: item.grenadeKind, nameFa: item.nameFa, shortFa: item.shortFa });
      this.activeGrenadeIdx = this.grenades.length - 1;
    } else if (item.slot === 1) {
      this.primaryId = item.id;
      this.stocks.set(item.id, { mag: item.magSize, reserve: item.maxReserve });
      this.activeSlot = 1;
    } else if (item.slot === 2) {
      this.pistolId = item.id;
      this.stocks.set(item.id, { mag: item.magSize, reserve: item.maxReserve });
      this.activeSlot = 2;
    }

    this.money = clampMoney(this.money - item.price);
    this.reloading = false;
    this.scopeZoomLevel = 0;
    this.switchAnim = 0.85;
    this.applyActiveViewModelVisibility();
    this.audio.playBuy(true);
    this.emitHud(true);
    return { ok: true };
  }

  private clearBuyFreezeInputs(): void {
    this.keys.clear();
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.fireHeldMouse = false;
    this.fireHeldTouch = false;
    this.fireJustPressed = false;
    this.jumpBufferTimer = 0;
    this.defuseHeld = false;
    this.crouching = false;
    this.sliding = false;
    this.sprinting = false;
  }

  public skipBuyPhase(): void {
    if (this.mode !== 'playing' || this.roundPhase !== 'buy') return;
    if (this.onlineActive && !this.onlineIsHost) {
      this.onOnlineClientSkipBuyReq?.();
      return;
    }
    this.roundPhase = 'live';
    this.phaseTimer = FPS_CONSTANTS.LIVE_ROUND_TIME;
    this.roundBannerText = null;
    this.clearBuyFreezeInputs();
    this.audio.playRoundStart();
    if (this.onlineActive && this.onlineIsHost) {
      this.onOnlineHostAudioEvent?.({ kind: 'round_start', ts: Date.now() });
    }
    this.emitHud(true);
  }

  private endRound(winner: TeamId, reasonFa: string, reasonKind: RoundEndReasonKind = 'elimination'): void {
    if (this.roundPhase === 'round_end') return;
    if (this.onlineActive && !this.onlineIsHost) return;
    this.roundPhase = 'round_end';
    this.phaseTimer = FPS_CONSTANTS.ROUND_END_TIME;
    this.roundEndElapsed = 0;
    this.roundEndFade = 0;
    const myTeam = this.onlineActive ? this.onlineMyTeam : 'blue';
    const playerWon = winner === myTeam;
    const blueWon = winner === 'blue';

    if (blueWon) {
      this.blueRounds += 1;
      this.blueLossStreak = 0;
      this.redLossStreak += 1;
    } else {
      this.redRounds += 1;
      this.redLossStreak = 0;
      this.blueLossStreak += 1;
    }
    if (playerWon) {
      this.profile.roundsWon += 1;
      this.onMissionEvent?.('rounds_won', 1);
    }

    const blueBonus = computeRoundReward(blueWon, this.blueLossStreak);
    const redBonus = computeRoundReward(!blueWon, this.redLossStreak);
    const myBonus = myTeam === 'blue' ? blueBonus : redBonus;
    this.money = clampMoney(this.money + myBonus);
    this.profile.moneyEarned += myBonus;
    this.saveCurrentProfile(false);

    this.bots.forEach((b) => {
      b.money = clampMoney(b.money + (b.team === 'blue' ? blueBonus : redBonus));
    });

    const mvp = selectRoundMvp(Array.from(this.roundStats.values()), winner);
    const summary: RoundEndSummary = {
      winner,
      playerWon,
      reasonFa,
      reasonKind,
      blueRounds: this.blueRounds,
      redRounds: this.redRounds,
      blueBonus,
      redBonus,
      mvpNameFa: mvp.nameFa,
      mvpTeam: mvp.team,
      mvpKills: mvp.kills,
      mvpDamage: mvp.damage,
      mvpReasonFa: mvp.reasonFa,
      moneyEarned: myBonus,
    };
    this.roundEndSummary = summary;
    this.roundEndFlash = 0.85;
    this.roundEndFlashWin = playerWon;

    if (this.onlineActive && this.onlineIsHost) {
      this.remotePlayers.forEach((rp) => {
        rp.money = clampMoney(rp.money + (rp.team === 'blue' ? blueBonus : redBonus));
      });
      this.onOnlineHostAudioEvent?.({ kind: 'round_end', won: blueWon, roundEndSummary: summary, ts: Date.now() });
    }

    this.roundBannerWin = playerWon;
    this.roundBannerText = null;
    this.roundBannerTimer = 0;
    this.audio.playRoundEnd(playerWon);
    this.emitHud(true);
  }

  private saveCurrentProfile(persistCloud = false): void {
    saveProfile(this.profile);
    this.onProfileChange?.({ ...this.profile, killsByWeapon: { ...this.profile.killsByWeapon } }, persistCloud);
  }

  // ==================== INPUT & CONTROLS ====================

  private resizeSettleTimer: number | null = null;

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.handleBlur();
    this.onContextLostChange?.(true);
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.initEnvironmentMap();
    this.applyQuality(this.settings.quality);
    this.handleResize();
    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // ignore
      }
    }
    this.lastTs = performance.now();
    this.onContextLostChange?.(false);
    this.emitHud(true);
  };

  private handleViewportChange = (): void => {
    this.handleResize();
    if (this.resizeSettleTimer !== null) window.clearTimeout(this.resizeSettleTimer);
    this.resizeSettleTimer = window.setTimeout(() => {
      this.resizeSettleTimer = null;
      if (!this.disposed) this.handleResize();
    }, 140);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleBlur);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    document.addEventListener('fullscreenchange', this.handleViewportChange);
    document.addEventListener('webkitfullscreenchange', this.handleViewportChange);
    window.addEventListener('resize', this.handleViewportChange);
    window.addEventListener('orientationchange', this.handleViewportChange);
    window.visualViewport?.addEventListener('resize', this.handleViewportChange);
    window.addEventListener('mousemove', this.handleMouseMove);
    this.renderer.domElement.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);
    this.renderer.domElement.addEventListener('wheel', this.handleWheel, { passive: true });
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
  }

  public dispose(): void {
    this.disposed = true;
    this.unsubGunFbx?.();
    this.unsubGunFbx = null;
    this.unsubCharGltf?.();
    this.unsubCharGltf = null;
    if (this.resizeSettleTimer !== null) window.clearTimeout(this.resizeSettleTimer);
    if (this.isTimerFrame) window.clearTimeout(this.frameId);
    else cancelAnimationFrame(this.frameId);
    document.exitPointerLock?.();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleBlur);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    document.removeEventListener('fullscreenchange', this.handleViewportChange);
    document.removeEventListener('webkitfullscreenchange', this.handleViewportChange);
    window.removeEventListener('resize', this.handleViewportChange);
    window.removeEventListener('orientationchange', this.handleViewportChange);
    window.visualViewport?.removeEventListener('resize', this.handleViewportChange);
    window.removeEventListener('mousemove', this.handleMouseMove);
    this.renderer.domElement.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheel);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.resizeObserver?.disconnect();
    this.clearActiveHazards();
    this.clearRemotePlayers();
    this.classicMapVisuals?.dispose();
    this.classicMapVisuals = null;
    if (this.reloadDroppedMagMesh) {
      this.reloadDroppedMagMesh.geometry.dispose();
      (this.reloadDroppedMagMesh.material as THREE.Material).dispose();
      this.reloadDroppedMagMesh.removeFromParent();
      this.reloadDroppedMagMesh = null;
    }
    if (this.reloadShellMesh) {
      this.reloadShellMesh.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
      this.reloadShellMesh.removeFromParent();
      this.reloadShellMesh = null;
    }
    this.karvansaraVisuals?.dispose();
    this.karvansaraVisuals = null;
    this.nightPortVisuals?.dispose();
    this.nightPortVisuals = null;
    this.disposeObject3DResources(this.mapGroup);
    for (const tex of this.ownedMapTextures) tex.dispose();
    this.ownedMapTextures.length = 0;
    this.viewModelCache.forEach((rig) => this.disposeObject3DResources(rig.root));
    this.viewModelCache.clear();
    this.bots.forEach((b) => {
      b.rig.disposeGltf?.();
      this.disposeObject3DResources(b.rig.root);
    });
    this.disposeObject3DResources(this.bombMesh);
    this.disposeObject3DResources(this.explosionShockwave);
    this.disposeObject3DResources(this.explosionFireball);
    this.disposeObject3DResources(this.explosionCore);
    this.disposeObject3DResources(this.defuseWave);
    if (this.titleParticles) {
      this.disposeObject3DResources(this.titleParticles);
      this.titleParticles = null;
    }
    if (this.titleShowcaseGroup) {
      if (this.titleHeroRig) {
        while (this.titleHeroRig.customWeaponMount.children.length > 0) {
          this.titleHeroRig.customWeaponMount.remove(this.titleHeroRig.customWeaponMount.children[0]);
        }
        this.titleHeroRig.disposeGltf?.();
      }
      this.disposeObject3DResources(this.titleShowcaseGroup);
      this.titleShowcaseGroup = null;
      this.titleHeroRig = null;
      this.titleRingMat = null;
    }
    this.titleParticleTex?.dispose();
    this.titleParticleTex = null;
    this.tracers.forEach((t) => {
      t.mesh.geometry.dispose();
      (t.mesh.material as THREE.Material).dispose();
    });
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.shellMesh.geometry.dispose();
    (this.shellMesh.material as THREE.Material).dispose();
    this.bursts.forEach((b) => (b.sprite.material as THREE.Material).dispose());
    this.skinHalos.forEach((h) => {
      h.mesh.geometry.dispose();
      (h.mesh.material as THREE.Material).dispose();
    });
    this.burnMarks.forEach((bm) => {
      (bm.mesh.material as THREE.Material).dispose();
    });
    this.burnMarkGeo?.dispose();
    this.burnMarkGeo = null;
    this.impactTex?.dispose();
    this.impactTex = null;
    this.dragonSpirals.forEach((ds) => this.disposeObject3DResources(ds.group));
    if (this.mythicFxGroup) {
      this.disposeObject3DResources(this.mythicFxGroup);
      this.mythicFxGroup = null;
    }
    this.fireSmokeMat?.dispose();
    this.fireSmokeMat = null;
    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      (this.sunLight.shadow as { map: THREE.WebGLRenderTarget | null }).map = null;
    }
    if (this.environmentTex) {
      if (this.scene.environment === this.environmentTex) {
        this.scene.environment = null;
      }
      this.environmentTex.dispose();
      this.environmentTex = null;
    }
    this.sharedGrenadeGeo.dispose();
    Object.values(this.sharedGrenadeMats).forEach((m) => m.dispose());
    this.sharedSmokeGeo.dispose();
    this.sharedSmokeMat.dispose();
    this.sharedFireGeo.dispose();
    this.sharedFireMat.dispose();
    this.sharedDecoyGeo.dispose();
    this.sharedDecoyMat.dispose();
    this.models.outlineMat.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private initEnvironmentMap(): void {
    if (this.environmentTex) {
      if (this.scene.environment === this.environmentTex) {
        this.scene.environment = null;
      }
      this.environmentTex.dispose();
      this.environmentTex = null;
    }
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
      this.environmentTex = env;
      this.scene.environment = env;
    } catch {
      // Proceed cleanly without PMREM environment if GPU refuses it
    }
  }

  private applySunShadowFrustum(bounds: ShadowFrustumBounds): void {
    const cam = this.sunLight.shadow.camera;
    cam.left = bounds.left;
    cam.right = bounds.right;
    cam.top = bounds.top;
    cam.bottom = bounds.bottom;
    cam.near = bounds.near;
    cam.far = bounds.far;
    cam.updateProjectionMatrix();
    this.sunLight.shadow.needsUpdate = true;
    this.renderer.shadowMap.needsUpdate = true;
  }

  public forceResize(): void {
    this.handleResize();
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private handleBlur = (): void => {
    this.keys.clear();
    this.fireHeldMouse = false;
    this.fireHeldTouch = false;
    this.fireJustPressed = false;
    this.defuseHeld = false;
    this.crouching = false;
    this.jumpBufferTimer = 0;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
  };

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud(true);
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  // ZERO input smoothing lag; uses separate ADS/Scope sensitivity whenever zoomed!
  private handleMouseMove = (e: MouseEvent): void => {
    if (this.mode !== 'playing' || !this.pointerLocked || !this.alive) return;
    const isAds = this.scopeZoomLevel > 0 || this.adsBlend > 0.35;
    const sens = isAds ? this.settings.scopeSensitivity : this.settings.sensitivity;
    const scale = 0.0022 * sens;
    this.yaw -= e.movementX * scale;
    this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * scale, -1.42, 1.42);
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (this.mode !== 'playing') return;
    this.audio.unlock();
    if (!this.pointerLocked) {
      this.renderer.domElement.requestPointerLock?.();
    }
    if (e.button === 0) {
      if (this.roundPhase === 'live') {
        this.fireHeldMouse = true;
        this.fireJustPressed = true;
      }
    } else if (e.button === 2) {
      if (this.activeSlot === 3) {
        if (this.alive && this.roundPhase === 'live' && this.fireCooldown <= 0) this.firePlayerKnife(true);
      } else {
        this.toggleScope();
      }
    }
  };

  private handleMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.fireHeldMouse = false;
  };

  private handleWheel = (e: WheelEvent): void => {
    if (this.mode !== 'playing' || !this.alive) return;
    if (Math.abs(e.deltaY) > 4) this.cycleSlot(e.deltaY > 0 ? 1 : -1);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.audio.unlock();
    const code = e.code;
    if (this.mode === 'title' && (code === 'Enter' || code === 'Space')) {
      if (this.authLocked) return;
      e.preventDefault();
      this.startMatch();
      return;
    }
    if (code === 'KeyP' || code === 'Escape') {
      if (this.mode === 'playing') { e.preventDefault(); this.pauseMatch(); }
      else if (this.mode === 'paused') { e.preventDefault(); this.resumeMatch(); }
      return;
    }
    if (this.mode !== 'playing') return;
    if (code === 'Space' || code === 'Tab' || code.startsWith('Arrow')) e.preventDefault();

    const wasHeld = this.keys.has(code);
    this.keys.add(code);
    if (!wasHeld) {
      if (code === 'Space') {
        if (this.roundPhase === 'live') this.jumpBufferTimer = FPS_CONSTANTS.JUMP_BUFFER;
      }
      if (code === 'KeyC') {
        if (this.roundPhase === 'live') this.tryCrouchOrSlide();
      }
      if (code === 'ControlLeft' || code === 'ControlRight') {
        if (this.roundPhase === 'live') this.crouching = true;
      }
      if (code === 'KeyR') this.triggerReload();
      if (code === 'KeyF' || code === 'KeyI') this.triggerInspect();
      if (code === 'Digit1') this.selectSlot(1);
      if (code === 'Digit2') this.selectSlot(2);
      if (code === 'Digit3') this.selectSlot(3);
      if (code === 'Digit4') this.selectSlot(4);
      if (code === 'Digit5') this.selectSlot(5);
      if (code === 'KeyQ') this.quickSwitchSlot();
      if (code === 'KeyE') {
        if (this.roundPhase === 'live') this.defuseHeld = true;
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'ControlLeft' || e.code === 'ControlRight') this.crouching = false;
    if (e.code === 'KeyE') this.defuseHeld = false;
  };

  // Public API for React UI & Multi-Touch Controls
  public updateSettings(next: GameSettings): void {
    const prevQ = this.settings.quality;
    const prevMap = this.settings.mapId;
    this.settings = { ...next, touchLayout: { ...next.touchLayout } };
    this.audio.setMuted(next.muted);
    if (prevQ !== next.quality) this.applyQuality(next.quality);
    if (prevMap !== next.mapId && this.mode === 'title') {
      this.rebuildWorldForMap(buildArenaMap(next.mapId));
      this.resetMatchState();
      this.applySceneModeVisibility('title');
    }
    this.syncTitleHeroRig();
    this.emitHud(true);
  }

  public getQualityProfile(): Readonly<QualityRenderProfile> {
    return this.qualityProfile;
  }

  private applyQuality(q: QualityLevel): void {
    const isCompactDevice = detectDefaultTouch() || window.innerWidth <= 920;
    const maxTextureSize = this.renderer.capabilities?.maxTextureSize || 1024;
    const profile = computeQualityProfile(q, {
      isSoftwareGl: this.isSoftwareGl,
      isCompactDevice,
      devicePixelRatio: window.devicePixelRatio || 1,
      maxTextureSize,
    });
    this.qualityProfile = profile;

    if (this.renderer.getPixelRatio() !== profile.pixelRatio) {
      this.renderer.setPixelRatio(profile.pixelRatio);
      this.handleResize();
    }

    this.renderer.shadowMap.enabled = profile.shadowsEnabled;
    this.sunLight.castShadow = profile.shadowsEnabled;

    if (!profile.shadowsEnabled) {
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        (this.sunLight.shadow as { map: THREE.WebGLRenderTarget | null }).map = null;
      }
    } else {
      const curW = this.sunLight.shadow.mapSize.x;
      const curH = this.sunLight.shadow.mapSize.y;
      if (curW !== profile.shadowMapSize || curH !== profile.shadowMapSize) {
        this.sunLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
        if (this.sunLight.shadow.map) {
          this.sunLight.shadow.map.dispose();
          (this.sunLight.shadow as { map: THREE.WebGLRenderTarget | null }).map = null;
        }
      }
      this.sunLight.shadow.needsUpdate = true;
      this.renderer.shadowMap.needsUpdate = true;
    }

    if (this.titleParticles) {
      this.titleParticles.visible = this.mode === 'title' && profile.enableTitleParticles;
    }
  }

  public async preloadCharactersForMatch(timeoutMs = 2500): Promise<void> {
    await preloadBothCharacters(timeoutMs);
  }

  public startMatch(overrideMap?: MapId): void {
    if (this.authLocked) return;
    this.audio.unlock();
    prefetchCharacters();
    if (overrideMap && overrideMap !== this.map.id) {
      this.settings.mapId = overrideMap;
      this.rebuildWorldForMap(buildArenaMap(overrideMap));
    }
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    this.resetMatchState();
    this.handleBlur();
    this.setMode('playing');
  }

  public restartMatch(): void {
    this.startMatch();
  }

  public pauseMatch(): void {
    if (this.mode !== 'playing') return;
    document.exitPointerLock?.();
    this.handleBlur();
    this.setMode('paused');
  }

  public resumeMatch(): void {
    if (this.mode !== 'paused') return;
    this.audio.unlock();
    this.lastTs = performance.now();
    this.setMode('playing');
  }

  public goToTitle(): void {
    document.exitPointerLock?.();
    this.handleBlur();
    this.titleHeroYaw = 0;
    this.resetMatchState();
    this.setMode('title');
  }

  public requestPointerLock(): void {
    if (this.mode === 'playing') this.renderer.domElement.requestPointerLock?.();
  }

  public nextSpectatorTeammate(): void {
    this.roundBannerText = null;
    this.roundBannerTimer = 0;
    const living = this.getLivingSpectateTargets();
    if (living.length === 0) return;
    this.spectateTargetIdx = (this.spectateTargetIdx + 1) % living.length;
  }

  public prevSpectatorTeammate(): void {
    this.roundBannerText = null;
    this.roundBannerTimer = 0;
    const living = this.getLivingSpectateTargets();
    if (living.length === 0) return;
    this.spectateTargetIdx = (this.spectateTargetIdx - 1 + living.length) % living.length;
  }

  public setShopOpen(open: boolean): void {
    this.shopOpen = open;
  }

  // ==================== ONLINE HOST-AUTHORITATIVE MULTIPLAYER API ====================

  public setOnlineCallbacks(cbs: {
    onClientInput?: (input: ClientInputFrame) => void;
    onClientFire?: (action: ClientFireAction) => void;
    onClientMelee?: (action: ClientMeleeAction) => void;
    onClientGrenade?: (action: ClientGrenadeAction) => void;
    onClientBuyReq?: (itemId: string) => void;
    onClientSkipBuyReq?: () => void;
    onHostShotFx?: (event: NetShotEvent) => void;
    onHostKillEvent?: (event: NetKillFeedEvent) => void;
    onHostBuyResult?: (result: NetBuyResultEvent) => void;
    onHostAudioEvent?: (event: NetAudioEvent) => void;
  }): void {
    this.onOnlineClientInput = cbs.onClientInput;
    this.onOnlineClientFire = cbs.onClientFire;
    this.onOnlineClientMelee = cbs.onClientMelee;
    this.onOnlineClientGrenade = cbs.onClientGrenade;
    this.onOnlineClientBuyReq = cbs.onClientBuyReq;
    this.onOnlineClientSkipBuyReq = cbs.onClientSkipBuyReq;
    this.onOnlineHostShotFx = cbs.onHostShotFx;
    this.onOnlineHostKillEvent = cbs.onHostKillEvent;
    this.onOnlineHostBuyResult = cbs.onHostBuyResult;
    this.onOnlineHostAudioEvent = cbs.onHostAudioEvent;
  }

  public startOnlineMatch(opts: {
    mapId: MapId;
    roundsToWin: number;
    difficulty: GameSettings['difficulty'];
    fillBots: boolean;
    friendlyFire: boolean;
    isHost: boolean;
    hostUid: string;
    myUid: string;
    myName: string;
    myTeam: TeamId;
    players: LobbyPlayer[];
  }): void {
    if (this.authLocked) return;
    this.audio.unlock();
    this.onlineActive = true;
    this.onlineIsHost = opts.isHost;
    this.onlineHostUid = opts.hostUid;
    this.onlineFillBots = opts.fillBots;
    this.onlineFriendlyFire = opts.friendlyFire;
    this.onlineRoundsToWin = opts.roundsToWin;
    this.onlineMyUid = opts.myUid;
    this.onlineMyName = opts.myName;
    this.onlineMyTeam = opts.myTeam;
    this.onlineSnapshotSeq = 1;
    this.localInputSeq = 0;
    this.predictionBuffer = [];
    this.reconOffsetX = 0;
    this.reconOffsetY = 0;
    this.reconOffsetZ = 0;
    this.lastAuthSnapshot = null;
    this.botInterpBuffers.clear();
    this.settings.difficulty = opts.difficulty;
    this.clearRemotePlayers();

    if (opts.mapId !== this.map.id) {
      this.settings.mapId = opts.mapId;
      this.rebuildWorldForMap(buildArenaMap(opts.mapId));
    }
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    this.resetMatchState();
    this.seedOnlinePlayers(opts.players);

    if (!this.onlineFillBots) {
      for (const b of this.bots) {
        b.alive = false;
        b.hp = 0;
        b.rig.root.visible = false;
      }
    }
    // Re-sync deterministic host spawns & bomb carrier AFTER remote players are seeded
    if (this.onlineIsHost) {
      this.startNewRound(true);
    }
    this.handleBlur();
    this.setMode('playing');
  }

  public getOnlineFps(): number {
    return this.smoothedFps;
  }

  private seedOnlinePlayers(lobbyPlayers: LobbyPlayer[]): void {
    const spawnMap = assignDeterministicSpawns(lobbyPlayers, this.map);
    const mySp = spawnMap.get(this.onlineMyUid)
      ?? (this.onlineMyTeam === 'blue' ? this.map.blueSpawns[0] : this.map.redSpawns[0]);
    this.px = mySp.x;
    this.py = mySp.y;
    this.pz = mySp.z;
    this.yaw = mySp.yaw;

    for (const lp of lobbyPlayers) {
      if (lp.uid === this.onlineMyUid) continue;
      const sp = spawnMap.get(lp.uid)
        ?? (lp.team === 'blue' ? this.map.blueSpawns[0] : this.map.redSpawns[0]);
      const pistolId = lp.team === this.bomberTeam ? 'glock18' : 'usps';
      this.createRemotePlayerRig({
        uid: lp.uid,
        name: lp.name,
        team: lp.team,
        characterId: lp.characterId,
        skinId: lp.equippedSkinId,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        yaw: sp.yaw,
        pistolId,
        weaponId: pistolId,
        money: FPS_CONSTANTS.START_MONEY,
      });
    }
  }

  private createRemotePlayerRig(opts: {
    uid: string;
    name: string;
    team: TeamId;
    characterId: string;
    skinId: string | null;
    x: number;
    y: number;
    z: number;
    yaw: number;
    pistolId: string;
    weaponId: string;
    money: number;
  }): RemotePlayerRig {
    const charSkin = getEffectiveCharacterSkinForTeam(opts.characterId, opts.team);
    const rig = this.models.createBotRig({
      bodyColor: opts.team === 'blue' ? 0x2980b9 : 0xe55039,
      trimColor: opts.team === 'blue' ? 0x4fc3f7 : 0xff7043,
      team: opts.team,
      variant: this.remotePlayers.size,
      charSkin,
    });
    rig.root.position.set(opts.x, opts.y, opts.z);
    rig.bodyPivot.rotation.y = opts.yaw;
    rig.hpBarBg.visible = false;
    rig.setEquippedWeapon(opts.weaponId, opts.skinId);
    this.scene.add(rig.root);

    const rp: RemotePlayerRig = {
      uid: opts.uid,
      name: opts.name,
      team: opts.team,
      characterId: opts.characterId,
      weaponId: opts.weaponId,
      skinId: opts.skinId,
      rig,
      x: opts.x,
      y: opts.y,
      z: opts.z,
      vx: 0,
      vy: 0,
      vz: 0,
      targetX: opts.x,
      targetY: opts.y,
      targetZ: opts.z,
      yaw: opts.yaw,
      targetYaw: opts.yaw,
      pitch: 0,
      hp: FPS_CONSTANTS.MAX_HP,
      armor: 0,
      hasHelmet: false,
      hasDefuseKit: false,
      hasTaser: false,
      money: opts.money,
      activeSlot: 2,
      primaryId: null,
      pistolId: opts.pistolId,
      grenadeCount: 0,
      kills: 0,
      deaths: 0,
      headshots: 0,
      grounded: true,
      alive: true,
      crouching: false,
      shooting: false,
      ackSeq: 0,
      lastInput: null,
      fireCooldown: 0,
      muzzleTimer: 0,
      walkDist: 0,
      lastUpdateMs: performance.now(),
      interpBuffer: new PoseInterpBuffer(),
    };
    rp.interpBuffer.resetTo({
      ts: performance.now(),
      x: opts.x,
      y: opts.y,
      z: opts.z,
      yaw: opts.yaw,
      pitch: 0,
    });
    this.remotePlayers.set(opts.uid, rp);
    return rp;
  }

  public syncOnlineRoster(lobbyPlayers: LobbyPlayer[]): void {
    if (!this.onlineActive) return;
    const activeUids = new Set(lobbyPlayers.map((p) => p.uid));
    for (const uid of Array.from(this.remotePlayers.keys())) {
      if (!activeUids.has(uid)) {
        this.removeRemotePlayer(uid);
      }
    }
    for (const lp of lobbyPlayers) {
      if (lp.uid === this.onlineMyUid) continue;
      if (!this.remotePlayers.has(lp.uid)) {
        const sp = lp.team === 'blue' ? this.map.blueSpawns[1] : this.map.redSpawns[1];
        const pistolId = lp.team === this.bomberTeam ? 'glock18' : 'usps';
        this.createRemotePlayerRig({
          uid: lp.uid,
          name: lp.name,
          team: lp.team,
          characterId: lp.characterId,
          skinId: lp.equippedSkinId,
          x: sp.x,
          y: sp.y,
          z: sp.z,
          yaw: sp.yaw,
          pistolId,
          weaponId: pistolId,
          money: FPS_CONSTANTS.START_MONEY,
        });
      }
    }
  }

  /**
   * Seamless host migration: promotes this client to authoritative server
   * hydrated from the last received authoritative snapshot (no reset of scores/money/weapons).
   */
  public promoteToOnlineHost(newHostUid: string, isNowHost: boolean): void {
    if (!this.onlineActive) return;
    this.onlineHostUid = newHostUid;
    if (!isNowHost) {
      this.onlineIsHost = false;
      return;
    }

    const migrated = canMigrateFromSnapshot(this.lastAuthSnapshot, this.onlineMyUid);
    this.onlineIsHost = true;
    this.predictionBuffer = [];
    this.reconOffsetX = 0;
    this.reconOffsetY = 0;
    this.reconOffsetZ = 0;

    if (migrated) {
      this.onlineSnapshotSeq = migrated.seq + 1;
      this.roundNumber = migrated.roundNumber;
      this.roundPhase = migrated.phase;
      this.phaseTimer = migrated.phaseTimer;
      this.blueRounds = migrated.blueRounds;
      this.redRounds = migrated.redRounds;
      this.blueLossStreak = migrated.blueLossStreak;
      this.redLossStreak = migrated.redLossStreak;
      this.bomberTeam = migrated.bomberTeam;
      this.bombPlanted = migrated.bombPlanted;
      this.plantedSiteId = migrated.plantedSiteId;
      this.bombTimer = migrated.bombTimer;
      this.bombDropped = migrated.bombDropped;
      this.bombDropX = migrated.bombX;
      this.bombDropY = migrated.bombY;
      this.bombDropZ = migrated.bombZ;
      this.bombCarrierId = migrated.bombCarrierId;
      this.plantProgress = migrated.plantProgress;
      this.defuseProgress = migrated.defuseProgress;
      this.roundBannerText = migrated.bannerText;
      this.roundBannerWin = migrated.bannerWin;
      this.roundEndSummary = migrated.roundEndSummary ?? null;

      this.bombMesh.visible = this.bombPlanted || this.bombDropped;
      if (this.bombPlanted || this.bombDropped) {
        this.bombMesh.position.set(this.bombDropX, this.bombDropY, this.bombDropZ);
      }

      for (const p of migrated.players) {
        if (p.uid === this.onlineMyUid) {
          this.px = p.x;
          this.py = p.y;
          this.pz = p.z;
          this.pvx = p.vx;
          this.pvy = p.vy;
          this.pvz = p.vz;
          this.hp = p.hp;
          this.armor = p.armor;
          this.hasHelmet = p.hasHelmet;
          this.hasDefuseKit = p.hasDefuseKit;
          this.hasTaser = p.hasTaser;
          this.money = p.money;
          this.alive = p.alive;
          this.primaryId = p.primaryId;
          this.pistolId = p.pistolId;
          this.kills = p.kills;
          this.deaths = p.deaths;
          this.headshots = p.headshots;
        } else {
          const rp = this.remotePlayers.get(p.uid);
          if (rp) {
            rp.x = p.x; rp.y = p.y; rp.z = p.z;
            rp.vx = p.vx; rp.vy = p.vy; rp.vz = p.vz;
            rp.yaw = p.yaw; rp.pitch = p.pitch;
            rp.hp = p.hp; rp.armor = p.armor;
            rp.hasHelmet = p.hasHelmet; rp.hasDefuseKit = p.hasDefuseKit;
            rp.hasTaser = p.hasTaser; rp.money = p.money;
            rp.alive = p.alive; rp.primaryId = p.primaryId;
            rp.pistolId = p.pistolId; rp.weaponId = p.weaponId;
            rp.kills = p.kills; rp.deaths = p.deaths; rp.headshots = p.headshots;
          }
        }
      }

      for (const sb of migrated.bots) {
        const b = this.bots.find((x) => x.id === sb.id);
        if (!b) continue;
        b.x = sb.x; b.y = sb.y; b.z = sb.z;
        b.yaw = sb.yaw; b.aimPitch = sb.pitch;
        b.hp = sb.hp; b.armor = sb.armor;
        b.hasHelmet = sb.hasHelmet; b.hasDefuseKit = sb.hasDefuseKit;
        b.money = sb.money; b.alive = sb.alive;
        b.crouching = sb.crouching; b.weaponId = sb.weaponId;
        b.kills = sb.kills; b.deaths = sb.deaths; b.headshots = sb.headshots;
        b.rig.root.visible = b.alive;
        b.rig.setCarryingBomb(sb.carryingBomb);
      }
    }
    this.emitHud(true);
  }

  public endOnlineMatch(): void {
    this.onlineActive = false;
    this.onlineIsHost = false;
    this.onlineHostUid = '';
    this.onlineFillBots = true;
    this.onlineFriendlyFire = false;
    this.onlineRoundsToWin = FPS_CONSTANTS.ROUNDS_TO_WIN;
    this.predictionBuffer = [];
    this.reconOffsetX = 0;
    this.reconOffsetY = 0;
    this.reconOffsetZ = 0;
    this.lastAuthSnapshot = null;
    this.botInterpBuffers.clear();
    this.clearRemotePlayers();
    this.goToTitle();
  }

  public preloadMapForOnline(mapId: MapId): void {
    if (mapId !== this.map.id) {
      this.settings.mapId = mapId;
      this.rebuildWorldForMap(buildArenaMap(mapId));
    }
  }

  private clearRemotePlayers(): void {
    this.remotePlayers.forEach((rp) => {
      this.scene.remove(rp.rig.root);
      this.disposeObject3DResources(rp.rig.root);
    });
    this.remotePlayers.clear();
  }

  public removeRemotePlayer(uid: string): void {
    const rp = this.remotePlayers.get(uid);
    if (!rp) return;
    this.scene.remove(rp.rig.root);
    this.disposeObject3DResources(rp.rig.root);
    this.remotePlayers.delete(uid);
  }

  // ==================== HOST: REMOTE CLIENT INPUT & ACTIONS ====================

  public applyRemoteClientInput(fromUid: string, rawInput: ClientInputFrame): void {
    if (!this.onlineActive || !this.onlineIsHost) return;
    const rp = this.remotePlayers.get(fromUid);
    if (!rp) return;
    const input = clampInputFrame(rawInput);
    rp.lastInput = input;
    rp.ackSeq = input.seq;
    rp.yaw = input.yaw;
    rp.targetYaw = input.yaw;
    rp.pitch = input.pitch;
    rp.shooting = input.shooting;
    rp.activeSlot = input.slot;
    const desiredWeapon = this.getRemoteActiveWeaponId(rp);
    if (desiredWeapon !== rp.weaponId) {
      rp.weaponId = desiredWeapon;
      rp.rig.setEquippedWeapon(desiredWeapon, rp.skinId);
    }
    rp.lastUpdateMs = performance.now();
  }

  private getRemoteActiveWeaponId(rp: RemotePlayerRig): string {
    if (rp.activeSlot === 1 && rp.primaryId) return rp.primaryId;
    if (rp.activeSlot === 2) return rp.pistolId;
    if (rp.activeSlot === 3) return 'knife_tactical';
    if (rp.activeSlot === 4 && rp.grenadeCount > 0) return 'he_grenade';
    if (rp.activeSlot === 5 && rp.hasTaser) return 'zeus_x27';
    if (rp.activeSlot === 6 && this.bombCarrierId === rp.uid) return 'c4_bomb';
    return rp.pistolId;
  }

  private respawnRemotePlayersForNewRound(): void {
    const roster = [
      { uid: this.onlineMyUid, team: this.onlineMyTeam },
      ...Array.from(this.remotePlayers.values()).map((rp) => ({ uid: rp.uid, team: rp.team })),
    ];
    const spawnMap = assignDeterministicSpawns(roster, this.map);
    const nowPerf = performance.now();
    for (const rp of this.remotePlayers.values()) {
      const sp = spawnMap.get(rp.uid)
        ?? (rp.team === 'blue' ? this.map.blueSpawns[0] : this.map.redSpawns[0]);
      rp.x = sp.x;
      rp.y = sp.y;
      rp.z = sp.z;
      rp.vx = 0;
      rp.vy = 0;
      rp.vz = 0;
      rp.targetX = sp.x;
      rp.targetY = sp.y;
      rp.targetZ = sp.z;
      rp.yaw = sp.yaw;
      rp.targetYaw = sp.yaw;
      rp.hp = FPS_CONSTANTS.MAX_HP;
      rp.alive = true;
      rp.grounded = true;
      rp.crouching = false;
      rp.fireCooldown = 0;
      rp.muzzleTimer = 0;
      rp.activeSlot = rp.primaryId ? 1 : 2;
      rp.weaponId = this.getRemoteActiveWeaponId(rp);
      rp.rig.setEquippedWeapon(rp.weaponId, rp.skinId);
      rp.interpBuffer.resetTo({ ts: nowPerf, x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw, pitch: 0 });
      rp.rig.root.visible = true;
      rp.rig.root.position.set(rp.x, rp.y, rp.z);
    }
  }

  private updateHostSimulatedRemotePlayers(dt: number): void {
    for (const rp of this.remotePlayers.values()) {
      rp.fireCooldown = Math.max(0, rp.fireCooldown - dt);
      rp.muzzleTimer = Math.max(0, rp.muzzleTimer - dt);
      if (rp.alive && this.roundPhase === 'live' && rp.lastInput) {
        const spec = getItem(this.getRemoteActiveWeaponId(rp));
        const next = stepPlayerPhysics(
          {
            x: rp.x,
            y: rp.y,
            z: rp.z,
            vx: rp.vx,
            vy: rp.vy,
            vz: rp.vz,
            grounded: rp.grounded,
            crouching: rp.crouching,
          },
          rp.lastInput,
          dt,
          this.map,
          spec.moveSpeedMult,
          false,
        );
        const moveDist = Math.hypot(next.x - rp.x, next.z - rp.z);
        rp.x = next.x;
        rp.y = next.y;
        rp.z = next.z;
        rp.vx = next.vx;
        rp.vy = next.vy;
        rp.vz = next.vz;
        rp.grounded = next.grounded;
        rp.crouching = next.crouching;
        rp.targetX = next.x;
        rp.targetY = next.y;
        rp.targetZ = next.z;
        if (moveDist > 0.005) rp.walkDist += moveDist;
      } else if (this.roundPhase === 'buy') {
        rp.vx = 0;
        rp.vy = 0;
        rp.vz = 0;
      }
      const speed = Math.hypot(rp.vx, rp.vz);
      rp.rig.root.visible = rp.alive;
      rp.rig.gunFlash.visible = rp.muzzleTimer > 0 && rp.alive;
      rp.rig.root.position.set(rp.x, rp.y, rp.z);
      rp.rig.bodyPivot.rotation.y = rp.yaw;
      rp.rig.applyAnim({
        horizSpeed: Math.min(speed, 10),
        strafeRatio: 0,
        forwardRatio: speed > 0.3 ? 1 : 0,
        walkDist: rp.walkDist,
        time: this.titleTime,
        crouching: rp.crouching,
        airborne: !rp.grounded,
        aiming: true,
        aimPitch: rp.pitch,
        reloadProgress: 0,
        hitReact: 0,
        dead: !rp.alive,
        deathProgress: rp.alive ? 0 : 1,
        deathVariant: 0,
        dt,
        shooting: rp.muzzleTimer > 0,
      });
    }
  }

  public handleRemoteClientFire(fromUid: string, action: ClientFireAction): void {
    if (!this.onlineActive || !this.onlineIsHost || this.roundPhase !== 'live') return;
    const rp = this.remotePlayers.get(fromUid);
    if (!rp || !rp.alive) return;
    if (rp.fireCooldown > 0.02) return;

    const spec = getItem(rp.weaponId);
    rp.fireCooldown = Math.max(0.06, 1 / spec.fireRate * 0.85);
    rp.muzzleTimer = 0.085;

    // Validate origin stays close to player's authoritative head position
    const authOx = rp.x;
    const authOy = rp.y + (rp.crouching ? FPS_CONSTANTS.CROUCH_EYE_HEIGHT : FPS_CONSTANTS.EYE_HEIGHT);
    const authOz = rp.z;
    const ox = Math.hypot(action.ox - authOx, action.oz - authOz) < 2.2 ? action.ox : authOx;
    const oy = Math.abs(action.oy - authOy) < 1.5 ? action.oy : authOy;
    const oz = Math.hypot(action.ox - authOx, action.oz - authOz) < 2.2 ? action.oz : authOz;

    const dLen = Math.hypot(action.dx, action.dy, action.dz) || 1;
    const ndx = action.dx / dLen;
    const ndy = action.dy / dLen;
    const ndz = action.dz / dLen;

    const worldHit = rayHitWorldWithNormal(ox, oy, oz, ndx, ndy, ndz, spec.range, this.map.solids);
    let bestDist = worldHit.dist;
    let hitBot: BotEntity | null = null;
    let hitRemote: RemotePlayerRig | null = null;
    let hitHostPlayer = false;
    let hitHead = false;

    for (const b of this.bots) {
      if (!b.alive) continue;
      if (b.team === rp.team && !this.onlineFriendlyFire) continue;
      const h = rayHitTarget(ox, oy, oz, ndx, ndy, ndz, b.x, b.y, b.z, bestDist);
      if (h && h.dist < bestDist) {
        bestDist = h.dist;
        hitBot = b; hitRemote = null; hitHostPlayer = false;
        hitHead = h.headshot;
      }
    }

    if (this.alive && (this.onlineMyTeam !== rp.team || this.onlineFriendlyFire)) {
      const h = rayHitTarget(ox, oy, oz, ndx, ndy, ndz, this.px, this.py, this.pz, bestDist);
      if (h && h.dist < bestDist) {
        bestDist = h.dist;
        hitBot = null; hitRemote = null; hitHostPlayer = true;
        hitHead = h.headshot;
      }
    }

    for (const other of this.remotePlayers.values()) {
      if (!other.alive || other.uid === rp.uid) continue;
      if (other.team === rp.team && !this.onlineFriendlyFire) continue;
      const h = rayHitTarget(ox, oy, oz, ndx, ndy, ndz, other.x, other.y, other.z, bestDist);
      if (h && h.dist < bestDist) {
        bestDist = h.dist;
        hitBot = null; hitHostPlayer = false; hitRemote = other;
        hitHead = h.headshot;
      }
    }

    const ex = ox + ndx * bestDist;
    const ey = oy + ndy * bestDist;
    const ez = oz + ndz * bestDist;
    let hitKind: NetShotEvent['hitKind'] = bestDist < spec.range - 0.1 ? 'world' : 'none';
    let damage = 0;
    let killed = false;
    let hitTargetUid: string | undefined;

    if (hitBot) {
      const res = computeWeaponDamage(spec.id, hitHead, bestDist, hitBot.armor, hitBot.hasHelmet);
      hitBot.armor = Math.max(0, hitBot.armor - res.armorDamage);
      damage = res.hpDamage;
      hitKind = hitHead ? 'head' : 'body';
      killed = this.damageBot(hitBot, damage, hitHead, spec, rp.name, false);
      this.recordRoundStat(rp.uid, rp.name, rp.team, { damage, kills: killed ? 1 : 0 });
      if (killed) {
        rp.kills += 1;
        if (hitHead) rp.headshots += 1;
        rp.money = clampMoney(rp.money + spec.killReward);
        this.onOnlineHostKillEvent?.({
          killer: rp.name,
          victim: hitBot.nameFa,
          killerUid: rp.uid,
          weaponNameFa: spec.shortFa,
          weaponSubType: spec.subType,
          headshot: hitHead,
          ts: Date.now(),
        });
      }
    } else if (hitHostPlayer) {
      const res = computeWeaponDamage(spec.id, hitHead, bestDist, this.armor, this.hasHelmet);
      this.armor = Math.max(0, this.armor - res.armorDamage);
      this.hp = Math.max(0, this.hp - res.hpDamage);
      damage = res.hpDamage;
      hitKind = hitHead ? 'head' : 'body';
      hitTargetUid = this.onlineMyUid;
      this.damageFlash = 0.85;
      this.screenShake = Math.min(1, this.screenShake + 0.3);
      this.audio.playHurt();
      if (this.hp <= 0) {
        killed = true;
        rp.kills += 1;
        if (hitHead) rp.headshots += 1;
        rp.money = clampMoney(rp.money + spec.killReward);
        this.handlePlayerDeath();
        const kEv: NetKillFeedEvent = {
          killer: rp.name,
          victim: this.onlineMyName,
          killerUid: rp.uid,
          victimUid: this.onlineMyUid,
          weaponNameFa: spec.shortFa,
          weaponSubType: spec.subType,
          headshot: hitHead,
          ts: Date.now(),
        };
        this.pushKillFeed({
          killer: kEv.killer,
          victim: kEv.victim,
          weaponNameFa: kEv.weaponNameFa,
          weaponSubType: kEv.weaponSubType as KillFeedEntry['weaponSubType'],
          headshot: kEv.headshot,
          isPlayerKiller: false,
          isPlayerVictim: true,
        });
        this.onOnlineHostKillEvent?.(kEv);
      }
      this.recordRoundStat(rp.uid, rp.name, rp.team, { damage, kills: killed ? 1 : 0 });
    } else if (hitRemote) {
      const res = computeWeaponDamage(spec.id, hitHead, bestDist, hitRemote.armor, hitRemote.hasHelmet);
      hitRemote.armor = Math.max(0, hitRemote.armor - res.armorDamage);
      hitRemote.hp = Math.max(0, hitRemote.hp - res.hpDamage);
      damage = res.hpDamage;
      hitKind = hitHead ? 'head' : 'body';
      hitTargetUid = hitRemote.uid;
      this.onOnlineHostAudioEvent?.({
        kind: 'hurt',
        targetUid: hitRemote.uid,
        damage,
        ts: Date.now(),
      });
      if (hitRemote.hp <= 0) {
        killed = true;
        hitRemote.alive = false;
        hitRemote.deaths += 1;
        hitRemote.primaryId = null;
        hitRemote.armor = 0;
        hitRemote.hasHelmet = false;
        hitRemote.hasDefuseKit = false;
        hitRemote.hasTaser = false;
        hitRemote.grenadeCount = 0;
        hitRemote.activeSlot = 2;
        hitRemote.rig.root.visible = false;
        rp.kills += 1;
        if (hitHead) rp.headshots += 1;
        rp.money = clampMoney(rp.money + spec.killReward);
        this.handleBombCarrierDeath(hitRemote.uid, hitRemote.x, hitRemote.y, hitRemote.z);
        const kEv: NetKillFeedEvent = {
          killer: rp.name,
          victim: hitRemote.name,
          killerUid: rp.uid,
          victimUid: hitRemote.uid,
          weaponNameFa: spec.shortFa,
          weaponSubType: spec.subType,
          headshot: hitHead,
          ts: Date.now(),
        };
        this.pushKillFeed({
          killer: kEv.killer,
          victim: kEv.victim,
          weaponNameFa: kEv.weaponNameFa,
          weaponSubType: kEv.weaponSubType as KillFeedEntry['weaponSubType'],
          headshot: kEv.headshot,
          isPlayerKiller: false,
          isPlayerVictim: false,
        });
        this.onOnlineHostKillEvent?.(kEv);
      }
      this.recordRoundStat(rp.uid, rp.name, rp.team, { damage, kills: killed ? 1 : 0 });
    }

    const rpSkin = rp.skinId ? SKIN_MAP[rp.skinId] ?? null : null;
    const activeRpSkin = rpSkin && rpSkin.targetId === spec.id && rpSkin.tier === 'mythic' ? rpSkin : null;
    const isMythicShot = activeRpSkin !== null;
    const tracerCol = activeRpSkin ? getMythicTracerColor(activeRpSkin) : 0;

    rp.rig.root.updateMatrixWorld(true);
    const tpMuzzle = rp.rig.gunFlash.getWorldPosition(_vA);
    const mx = tpMuzzle.x;
    const my = tpMuzzle.y;
    const mz = tpMuzzle.z;

    const shotFx: NetShotEvent = {
      fromUid: rp.uid,
      ox: mx, oy: my, oz: mz, ex, ey, ez,
      weaponId: spec.id,
      skinId: activeRpSkin?.id ?? null,
      nx: worldHit.nx,
      ny: worldHit.ny,
      nz: worldHit.nz,
      hitKind,
      hitTargetUid,
      damage,
      killed,
      ts: Date.now(),
    };
    if (isMythicShot) {
      this.spawnTracer(mx, my, mz, ex, ey, ez, tracerCol, 0.15);
      if (hitKind === 'world') {
        this.spawnImpactMark(ex, ey, ez, worldHit.nx, worldHit.ny, worldHit.nz, tracerCol);
      }
    }
    const dist = Math.hypot(ox - this.px, oz - this.pz);
    const vol = Math.max(0.05, 0.34 * (1 - Math.min(1, dist / 55)));
    const pan = computeStereoPan(this.px, this.pz, this.yaw, ox, oz);
    this.audio.playShoot(spec, vol, pan);
    this.onOnlineHostShotFx?.(shotFx);
    if (hitKind === 'body' || hitKind === 'head') {
      this.onOnlineHostAudioEvent?.({
        kind: 'hit',
        targetUid: rp.uid,
        headshot: hitHead,
        killed,
        damage,
        ts: Date.now(),
      });
    }
  }

  public handleRemoteClientMelee(fromUid: string, action: ClientMeleeAction): void {
    if (!this.onlineActive || !this.onlineIsHost || this.roundPhase !== 'live') return;
    const rp = this.remotePlayers.get(fromUid);
    if (!rp || !rp.alive) return;
    const dLen = Math.hypot(action.dx, action.dy, action.dz) || 1;
    const ndx = action.dx / dLen;
    const ndy = action.dy / dLen;
    const ndz = action.dz / dLen;
    const meleeRange = 2.7;

    for (const b of this.bots) {
      if (!b.alive) continue;
      if (b.team === rp.team && !this.onlineFriendlyFire) continue;
      const h = rayHitTarget(rp.x, rp.y + 1.3, rp.z, ndx, ndy, ndz, b.x, b.y, b.z, meleeRange);
      if (h) {
        const spec = getItem('glock18');
        const killed = this.damageBot(b, 55, false, spec, rp.name, false);
        this.recordRoundStat(rp.uid, rp.name, rp.team, { damage: 55, kills: killed ? 1 : 0 });
        if (killed) {
          rp.kills += 1;
          rp.money = clampMoney(rp.money + 1500);
        }
        return;
      }
    }
    for (const other of this.remotePlayers.values()) {
      if (!other.alive || other.uid === rp.uid) continue;
      if (other.team === rp.team && !this.onlineFriendlyFire) continue;
      const h = rayHitTarget(rp.x, rp.y + 1.3, rp.z, ndx, ndy, ndz, other.x, other.y, other.z, meleeRange);
      if (h) {
        other.hp = Math.max(0, other.hp - 55);
        const killed = other.hp <= 0;
        this.recordRoundStat(rp.uid, rp.name, rp.team, { damage: 55, kills: killed ? 1 : 0 });
        if (killed) {
          other.alive = false;
          other.deaths += 1;
          other.primaryId = null;
          other.armor = 0;
          other.hasHelmet = false;
          other.hasDefuseKit = false;
          other.hasTaser = false;
          other.grenadeCount = 0;
          other.activeSlot = 2;
          other.rig.root.visible = false;
          rp.kills += 1;
          rp.money = clampMoney(rp.money + 1500);
          this.handleBombCarrierDeath(other.uid, other.x, other.y, other.z);
        }
        return;
      }
    }
  }

  public handleRemoteClientGrenade(fromUid: string, action: ClientGrenadeAction): void {
    if (!this.onlineActive || !this.onlineIsHost || this.roundPhase !== 'live') return;
    const rp = this.remotePlayers.get(fromUid);
    if (!rp || !rp.alive || rp.grenadeCount <= 0) return;
    rp.grenadeCount -= 1;
    const dLen = Math.hypot(action.dx, action.dy, action.dz) || 1;
    this.spawnGrenadeProjectile(
      action.kind,
      rp.team,
      rp.name,
      rp.x,
      rp.y + 1.45,
      rp.z,
      (action.dx / dLen) * 18,
      (action.dy / dLen) * 18 + 3.2,
      (action.dz / dLen) * 18,
    );
  }

  public handleRemoteClientBuy(fromUid: string, itemId: string): void {
    if (!this.onlineActive || !this.onlineIsHost) return;
    const rp = this.remotePlayers.get(fromUid);
    if (!rp) return;

    const reply = (ok: boolean, reasonFa?: string) => {
      this.onOnlineHostBuyResult?.({
        targetUid: rp.uid,
        itemId,
        ok,
        reasonFa,
        money: rp.money,
        primaryId: rp.primaryId,
        pistolId: rp.pistolId,
        armor: rp.armor,
        hasHelmet: rp.hasHelmet,
        hasDefuseKit: rp.hasDefuseKit,
        hasTaser: rp.hasTaser,
        grenadeCount: rp.grenadeCount,
        ts: Date.now(),
      });
    };

    const item = ARSENAL_MAP[itemId];
    if (!item) return reply(false, 'آیتم نامعتبر');
    if (this.roundPhase !== 'buy') return reply(false, 'فقط در زمان خرید می‌توانید خرید کنید');
    if (rp.money < item.price) return reply(false, 'پول کافی ندارید');

    if (item.subType === 'gear') {
      if (item.gearKind === 'kevlar') {
        if (rp.armor >= 100) return reply(false, 'جلیقه شما کامل است');
        rp.armor = 100;
      } else if (item.gearKind === 'helmet') {
        if (rp.armor >= 100 && rp.hasHelmet) return reply(false, 'کلاه‌خود و جلیقه کامل است');
        rp.armor = 100;
        rp.hasHelmet = true;
      } else if (item.gearKind === 'defuse_kit') {
        if (this.bomberTeam === rp.team) return reply(false, 'در نقش بمب‌گذار نیاز به کیت نیست');
        if (rp.hasDefuseKit) return reply(false, 'کیت خنثی‌سازی دارید');
        rp.hasDefuseKit = true;
      }
    } else if (item.subType === 'taser') {
      if (rp.hasTaser) return reply(false, 'شوکر زئوس دارید');
      rp.hasTaser = true;
      rp.activeSlot = 5;
    } else if (item.subType === 'grenade') {
      if (rp.grenadeCount >= FPS_CONSTANTS.MAX_GRENADES) return reply(false, 'حداکثر ۴ نارنجک مجاز است');
      rp.grenadeCount += 1;
    } else if (item.slot === 1) {
      rp.primaryId = item.id;
      rp.activeSlot = 1;
    } else if (item.slot === 2) {
      rp.pistolId = item.id;
      rp.activeSlot = 2;
    }

    rp.money = clampMoney(rp.money - item.price);
    rp.weaponId = this.getRemoteActiveWeaponId(rp);
    rp.rig.setEquippedWeapon(rp.weaponId, rp.skinId);
    reply(true);
  }

  public handleRemoteClientSkipBuy(): void {
    if (!this.onlineActive || !this.onlineIsHost) return;
    this.skipBuyPhase();
  }

  // ==================== CLIENT: RECEIVE AUTHORITATIVE HOST STATE & EVENTS ====================

  public getLocalClientInputFrame(dt = 0.05): ClientInputFrame {
    let fIn = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
              (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    let rIn = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
              (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    if (Math.hypot(this.touchMoveX, this.touchMoveY) > 0.08) {
      rIn = this.touchMoveX;
      fIn = this.touchMoveY;
    }
    const len = Math.hypot(fIn, rIn);
    if (len > 1) { fIn /= len; rIn /= len; }
    const input: ClientInputFrame = {
      seq: ++this.localInputSeq,
      dt: Math.min(0.08, Math.max(0.008, dt)),
      moveX: rIn,
      moveY: fIn,
      yaw: this.yaw,
      pitch: this.pitch,
      jump: this.jumpBufferTimer > 0,
      crouch: this.crouching,
      sprint: this.sprinting,
      defuse: this.defuseHeld,
      slot: this.activeSlot,
      reloading: this.reloading,
      shooting: this.fireHeldMouse || this.fireHeldTouch || this.muzzleTimer > 0,
      ts: Date.now(),
    };
    this.predictionBuffer.push({
      seq: input.seq,
      input,
      x: this.px,
      y: this.py,
      z: this.pz,
      vx: this.pvx,
      vy: this.pvy,
      vz: this.pvz,
      grounded: this.grounded,
    });
    if (this.predictionBuffer.length > 64) {
      this.predictionBuffer.shift();
    }
    return input;
  }

  public applyAuthoritativeSnapshot(snapshot: OnlineAuthoritativeSnapshot): void {
    if (!this.onlineActive || this.onlineIsHost) return;
    if (snapshot.hostUid !== this.onlineHostUid) return;
    this.lastAuthSnapshot = snapshot;

    const roundChanged = snapshot.roundNumber !== this.roundNumber;
    const prevPhase = this.roundPhase;
    this.roundNumber = snapshot.roundNumber;
    this.roundPhase = snapshot.phase;
    this.phaseTimer = snapshot.phaseTimer;
    this.blueRounds = snapshot.blueRounds;
    this.redRounds = snapshot.redRounds;
    this.blueLossStreak = snapshot.blueLossStreak;
    this.redLossStreak = snapshot.redLossStreak;
    this.bomberTeam = snapshot.bomberTeam;
    this.bombPlanted = snapshot.bombPlanted;
    this.plantedSiteId = snapshot.plantedSiteId;
    this.bombTimer = snapshot.bombTimer;
    this.bombDropped = snapshot.bombDropped;
    this.bombDropX = snapshot.bombX;
    this.bombDropY = snapshot.bombY;
    this.bombDropZ = snapshot.bombZ;
    this.bombCarrierId = snapshot.bombCarrierId;
    this.plantProgress = snapshot.plantProgress;
    this.defuseProgress = snapshot.defuseProgress;
    this.roundBannerText = snapshot.bannerText;
    this.roundBannerWin = snapshot.bannerWin;
    if (snapshot.phase === 'round_end' && snapshot.roundEndSummary) {
      const s = snapshot.roundEndSummary;
      const myWon = s.winner === this.onlineMyTeam;
      this.roundEndSummary = {
        ...s,
        playerWon: myWon,
        moneyEarned: this.onlineMyTeam === 'blue' ? s.blueBonus : s.redBonus,
      };
      if (prevPhase !== 'round_end') {
        this.roundEndElapsed = 0;
        this.roundEndFlash = 0.85;
        this.roundEndFlashWin = myWon;
        this.audio.playRoundEnd(myWon);
      }
    } else if (snapshot.phase !== 'round_end') {
      this.roundEndSummary = null;
      this.roundEndElapsed = 0;
    }

    this.bombMesh.visible = this.bombPlanted || this.bombDropped;
    if (this.bombPlanted || this.bombDropped) {
      this.bombMesh.position.set(this.bombDropX, this.bombDropY, this.bombDropZ);
    }
    this.bombBeaconRing.visible = this.bombDropped && !this.bombPlanted;

    // 1. Reconcile local client prediction + authoritative stats/inventory
    const myAuth = snapshot.players.find((p) => p.uid === this.onlineMyUid);
    if (myAuth) {
      const wasAlive = this.alive;
      this.alive = myAuth.alive;
      this.hp = myAuth.hp;
      this.armor = myAuth.armor;
      this.hasHelmet = myAuth.hasHelmet;
      this.hasDefuseKit = myAuth.hasDefuseKit;
      this.hasTaser = myAuth.hasTaser;
      this.money = myAuth.money;
      this.kills = myAuth.kills;
      this.deaths = myAuth.deaths;
      this.headshots = myAuth.headshots;
      if (myAuth.primaryId !== this.primaryId || myAuth.pistolId !== this.pistolId) {
        this.primaryId = myAuth.primaryId;
        this.pistolId = myAuth.pistolId;
        if (this.primaryId) this.ensureStock(this.primaryId);
        this.ensureStock(this.pistolId);
        this.applyActiveViewModelVisibility();
      }

      if (wasAlive && !myAuth.alive) {
        this.handlePlayerDeath();
      } else if ((!wasAlive && myAuth.alive) || roundChanged) {
        this.predictionBuffer = [];
        this.reconOffsetX = 0;
        this.reconOffsetY = 0;
        this.reconOffsetZ = 0;
        this.px = myAuth.x;
        this.py = myAuth.y;
        this.pz = myAuth.z;
        this.pvx = myAuth.vx;
        this.pvy = myAuth.vy;
        this.pvz = myAuth.vz;
        this.yaw = myAuth.yaw;
        this.grounded = myAuth.grounded;
        this.spectating = false;
        this.spectateDelayTimer = 0;
        this.clearBuyFreezeInputs();
        if (roundChanged) {
          if (myAuth.grenadeCount < this.grenades.length) {
            this.grenades.length = Math.max(0, myAuth.grenadeCount);
          }
          this.activeSlot = this.primaryId ? 1 : 2;
          this.clearActiveHazards();
          this.refillCarriedWeaponStocks();
          this.roundEndFade = 0;
          this.explosionShockTimer = 0;
          this.defuseWaveTimer = 0;
          this.explosionShockwave.visible = false;
          this.explosionFireball.visible = false;
          this.explosionCore.visible = false;
          this.defuseWave.visible = false;
          this.applyActiveViewModelVisibility();
        }
      } else if (myAuth.alive && this.roundPhase === 'live') {
        const spec = getItem(this.getActiveItemId());
        const rec = reconcilePrediction(
          this.predictionBuffer,
          myAuth,
          this.px,
          this.py,
          this.pz,
          this.map,
          spec.moveSpeedMult,
          4.5,
        );
        this.predictionBuffer = rec.remainingBuffer;
        if (rec.snapped) {
          this.px = rec.state.x;
          this.py = rec.state.y;
          this.pz = rec.state.z;
          this.pvx = rec.state.vx;
          this.pvy = rec.state.vy;
          this.pvz = rec.state.vz;
          this.grounded = rec.state.grounded;
          this.reconOffsetX = 0;
          this.reconOffsetY = 0;
          this.reconOffsetZ = 0;
        } else {
          this.px = rec.state.x;
          this.py = rec.state.y;
          this.pz = rec.state.z;
          this.pvx = rec.state.vx;
          this.pvy = rec.state.vy;
          this.pvz = rec.state.vz;
          this.grounded = rec.state.grounded;
          // Smooth visual offset so camera NEVER snaps under latency
          this.reconOffsetX = THREE.MathUtils.clamp(rec.offsetX, -2.5, 2.5);
          this.reconOffsetY = THREE.MathUtils.clamp(rec.offsetY, -1.5, 1.5);
          this.reconOffsetZ = THREE.MathUtils.clamp(rec.offsetZ, -2.5, 2.5);
        }
      } else if (myAuth.alive && this.roundPhase === 'buy') {
        // Keep frozen spawn coords strictly aligned with host during buy time
        this.predictionBuffer = [];
        this.reconOffsetX = 0;
        this.reconOffsetY = 0;
        this.reconOffsetZ = 0;
        this.px = myAuth.x;
        this.py = myAuth.y;
        this.pz = myAuth.z;
      }
    }

    // 2. Push remote players' poses into 100ms interpolation buffers
    const nowPerf = performance.now();
    const seenUids = new Set<string>();
    for (const p of snapshot.players) {
      if (p.uid === this.onlineMyUid) continue;
      seenUids.add(p.uid);
      let rp = this.remotePlayers.get(p.uid);
      if (rp && (rp.characterId !== p.characterId || rp.team !== p.team)) {
        this.removeRemotePlayer(p.uid);
        rp = undefined;
      }
      if (!rp) {
        rp = this.createRemotePlayerRig({
          uid: p.uid,
          name: p.name,
          team: p.team,
          characterId: p.characterId,
          skinId: p.skinId,
          x: p.x,
          y: p.y,
          z: p.z,
          yaw: p.yaw,
          pistolId: p.pistolId,
          weaponId: p.weaponId,
          money: p.money,
        });
      }
      const wasRpAlive = rp.alive;
      rp.name = p.name;
      rp.targetX = p.x;
      rp.targetY = p.y;
      rp.targetZ = p.z;
      rp.targetYaw = p.yaw;
      rp.pitch = p.pitch;
      rp.hp = p.hp;
      rp.armor = p.armor;
      rp.hasHelmet = p.hasHelmet;
      rp.hasDefuseKit = p.hasDefuseKit;
      rp.money = p.money;
      rp.kills = p.kills;
      rp.deaths = p.deaths;
      rp.headshots = p.headshots;
      rp.alive = p.alive;
      rp.crouching = p.crouching;
      rp.grounded = p.grounded;
      if (p.weaponId !== rp.weaponId) {
        rp.weaponId = p.weaponId;
        rp.rig.setEquippedWeapon(p.weaponId, rp.skinId);
      }
      if (p.shooting) rp.muzzleTimer = 0.085;
      if (roundChanged || (!wasRpAlive && p.alive)) {
        rp.interpBuffer.resetTo({ ts: nowPerf, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch });
        rp.x = p.x; rp.y = p.y; rp.z = p.z; rp.yaw = p.yaw;
      } else {
        rp.interpBuffer.push({ ts: nowPerf, x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch });
      }
      rp.lastUpdateMs = nowPerf;
    }
    for (const uid of Array.from(this.remotePlayers.keys())) {
      if (!seenUids.has(uid)) this.removeRemotePlayer(uid);
    }

    // 3. Push bots' poses into 100ms interpolation buffers (driven solely by host snapshots)
    for (const sb of snapshot.bots) {
      const b = this.bots.find((x) => x.id === sb.id);
      if (!b) continue;
      const wasBotAlive = b.alive;
      b.hp = sb.hp;
      b.armor = sb.armor;
      b.hasHelmet = sb.hasHelmet;
      b.hasDefuseKit = sb.hasDefuseKit;
      b.money = sb.money;
      b.alive = sb.alive;
      b.crouching = sb.crouching;
      b.kills = sb.kills;
      b.deaths = sb.deaths;
      b.headshots = sb.headshots;
      if (sb.weaponId !== b.weaponId) {
        b.weaponId = sb.weaponId;
        b.rig.setEquippedWeapon(sb.weaponId, null);
      }
      if (sb.shooting) b.muzzleTimer = 0.085;
      b.rig.setCarryingBomb(sb.carryingBomb);
      b.rig.root.visible = b.alive;
      let buf = this.botInterpBuffers.get(b.id);
      if (!buf) {
        buf = new PoseInterpBuffer();
        this.botInterpBuffers.set(b.id, buf);
      }
      if (roundChanged || (!wasBotAlive && sb.alive)) {
        buf.resetTo({ ts: nowPerf, x: sb.x, y: sb.y, z: sb.z, yaw: sb.yaw, pitch: sb.pitch });
        b.x = sb.x; b.y = sb.y; b.z = sb.z; b.yaw = sb.yaw; b.aimPitch = sb.pitch;
      } else {
        buf.push({ ts: nowPerf, x: sb.x, y: sb.y, z: sb.z, yaw: sb.yaw, pitch: sb.pitch });
      }
    }
  }

  public applyHostShotFx(event: NetShotEvent): void {
    if (!this.onlineActive || event.fromUid === this.onlineMyUid) return;
    const spec = getItem(event.weaponId);
    const eqSkin = event.skinId ? SKIN_MAP[event.skinId] ?? null : null;
    const isMythicShot = eqSkin?.tier === 'mythic';
    const rp = this.remotePlayers.get(event.fromUid);
    if (rp) rp.muzzleTimer = 0.09;

    if (isMythicShot && eqSkin) {
      const tracerCol = getMythicTracerColor(eqSkin);
      let sx = event.ox;
      let sy = event.oy;
      let sz = event.oz;
      if (rp) {
        rp.rig.root.updateMatrixWorld(true);
        const mp = rp.rig.gunFlash.getWorldPosition(_vA);
        sx = mp.x;
        sy = mp.y;
        sz = mp.z;
      }
      this.spawnTracer(sx, sy, sz, event.ex, event.ey, event.ez, tracerCol, 0.15);
      if (event.hitKind === 'world') {
        this.spawnImpactMark(event.ex, event.ey, event.ez, event.nx ?? 0, event.ny ?? 1, event.nz ?? 0, tracerCol);
      }
    }
    const dist = Math.hypot(event.ox - this.px, event.oz - this.pz);
    const vol = Math.max(0.05, 0.34 * (1 - Math.min(1, dist / 55)));
    const pan = computeStereoPan(this.px, this.pz, this.yaw, event.ox, event.oz);
    this.audio.playShoot(spec, vol, pan);
    if (event.hitKind === 'body' || event.hitKind === 'head') {
      this.spawnParticles(event.ex, event.ey, event.ez, event.hitKind === 'head' ? 9 : 5, event.hitKind === 'head' ? 0xffd54f : 0xff5252, 5.5);
    }
  }

  public applyHostKillEvent(event: NetKillFeedEvent): void {
    if (!this.onlineActive || this.onlineIsHost) return;
    this.pushKillFeed({
      killer: event.killer,
      victim: event.victim,
      weaponNameFa: event.weaponNameFa,
      weaponSubType: event.weaponSubType as KillFeedEntry['weaponSubType'],
      headshot: event.headshot,
      isPlayerKiller: event.killerUid === this.onlineMyUid,
      isPlayerVictim: event.victimUid === this.onlineMyUid,
    });
    this.emitHud(true);
  }

  public applyHostBuyResult(result: NetBuyResultEvent): void {
    if (!this.onlineActive || this.onlineIsHost) return;
    this.money = result.money;
    this.primaryId = result.primaryId;
    this.pistolId = result.pistolId;
    this.armor = result.armor;
    this.hasHelmet = result.hasHelmet;
    this.hasDefuseKit = result.hasDefuseKit;
    this.hasTaser = result.hasTaser;
    this.audio.playBuy(result.ok);
    if (result.ok) {
      const item = ARSENAL_MAP[result.itemId];
      if (item?.slot === 1) {
        this.stocks.set(item.id, { mag: item.magSize, reserve: item.maxReserve });
        this.activeSlot = 1;
      } else if (item?.slot === 2) {
        this.stocks.set(item.id, { mag: item.magSize, reserve: item.maxReserve });
        this.activeSlot = 2;
      } else if (item?.subType === 'taser') {
        this.stocks.set('zeus_x27', { mag: 1, reserve: 0 });
        this.activeSlot = 5;
      } else if (item?.subType === 'grenade' && item.grenadeKind) {
        this.grenades.push({ id: item.id, kind: item.grenadeKind, nameFa: item.nameFa, shortFa: item.shortFa });
        this.activeGrenadeIdx = this.grenades.length - 1;
      }
      this.reloading = false;
      this.scopeZoomLevel = 0;
      this.switchAnim = 0.85;
      this.applyActiveViewModelVisibility();
    } else if (result.reasonFa) {
      this.roundBannerText = result.reasonFa;
    }
    this.emitHud(true);
  }

  public applyHostAudioEvent(event: NetAudioEvent): void {
    if (!this.onlineActive || this.onlineIsHost) return;
    if (event.kind === 'round_start') {
      this.clearBuyFreezeInputs();
      this.roundEndSummary = null;
      this.audio.playRoundStart();
    } else if (event.kind === 'round_end') {
      if (event.roundEndSummary) {
        const s = event.roundEndSummary;
        const myWon = s.winner === this.onlineMyTeam;
        this.roundEndSummary = {
          ...s,
          playerWon: myWon,
          moneyEarned: this.onlineMyTeam === 'blue' ? s.blueBonus : s.redBonus,
        };
        this.roundEndElapsed = 0;
        this.roundEndFlash = 0.85;
        this.roundEndFlashWin = myWon;
        this.audio.playRoundEnd(myWon);
      } else {
        const myWon = Boolean(event.won) === (this.onlineMyTeam === 'blue');
        this.roundEndElapsed = 0;
        this.roundEndFlash = 0.85;
        this.roundEndFlashWin = myWon;
        this.audio.playRoundEnd(myWon);
      }
    } else if (event.kind === 'bomb_planted') {
      this.audio.playBombPlanted();
    } else if (event.kind === 'bomb_defused') {
      const site = this.map.bombSites.find((s) => s.id === event.siteId) ?? this.map.bombSites[0];
      this.triggerDefuseEffect(site);
    } else if (event.kind === 'bomb_exploded') {
      const site = this.map.bombSites.find((s) => s.id === event.siteId) ?? this.map.bombSites[0];
      this.triggerBigBombExplosion(site);
    } else if (event.kind === 'hit' && event.targetUid === this.onlineMyUid) {
      this.hitMarkerTimer = 0.15;
      this.hitMarkerHeadshot = Boolean(event.headshot);
      this.hitMarkerKill = Boolean(event.killed);
      this.hitMarkerSeq += 1;
      this.damageNumberText = event.damage ? `${event.damage}` : null;
      this.damageNumberHeadshot = Boolean(event.headshot);
      this.damageNumberTimer = 0.55;
      this.damageNumberSeq += 1;
      this.audio.playHitMarker(Boolean(event.headshot), Boolean(event.killed));
    } else if (event.kind === 'hurt' && event.targetUid === this.onlineMyUid) {
      this.damageFlash = 0.85;
      this.screenShake = Math.min(1, this.screenShake + 0.3);
      this.audio.playHurt();
    }
  }

  public getAuthoritativeSnapshot(): OnlineAuthoritativeSnapshot {
    const myActiveId = this.getActiveItemId();
    const mySkin = getEquippedSkinForTarget(myActiveId, this.cosmetics);
    const players: NetPlayerAuthState[] = [
      {
        uid: this.onlineMyUid,
        name: this.onlineMyName,
        team: this.onlineMyTeam,
        characterId: getEquippedCharacterIdForTeam(this.cosmetics, this.onlineMyTeam),
        skinId: mySkin?.id ?? null,
        x: this.px, y: this.py, z: this.pz,
        vx: this.pvx, vy: this.pvy, vz: this.pvz,
        yaw: this.yaw, pitch: this.pitch,
        hp: Math.round(this.hp),
        armor: Math.round(this.armor),
        hasHelmet: this.hasHelmet,
        hasDefuseKit: this.hasDefuseKit,
        hasTaser: this.hasTaser,
        money: Math.round(this.money),
        alive: this.alive,
        crouching: this.crouching,
        grounded: this.grounded,
        shooting: this.muzzleTimer > 0,
        activeSlot: this.activeSlot,
        primaryId: this.primaryId,
        pistolId: this.pistolId,
        weaponId: myActiveId,
        grenadeCount: this.grenades.length,
        kills: this.kills,
        deaths: this.deaths,
        headshots: this.headshots,
        ackSeq: 0,
      },
    ];

    for (const rp of this.remotePlayers.values()) {
      players.push({
        uid: rp.uid,
        name: rp.name,
        team: rp.team,
        characterId: rp.characterId,
        skinId: rp.skinId,
        x: rp.x, y: rp.y, z: rp.z,
        vx: rp.vx, vy: rp.vy, vz: rp.vz,
        yaw: rp.yaw, pitch: rp.pitch,
        hp: Math.round(rp.hp),
        armor: Math.round(rp.armor),
        hasHelmet: rp.hasHelmet,
        hasDefuseKit: rp.hasDefuseKit,
        hasTaser: rp.hasTaser,
        money: Math.round(rp.money),
        alive: rp.alive,
        crouching: rp.crouching,
        grounded: rp.grounded,
        shooting: rp.muzzleTimer > 0,
        activeSlot: rp.activeSlot,
        primaryId: rp.primaryId,
        pistolId: rp.pistolId,
        weaponId: rp.weaponId,
        grenadeCount: rp.grenadeCount,
        kills: rp.kills,
        deaths: rp.deaths,
        headshots: rp.headshots,
        ackSeq: rp.ackSeq,
      });
    }

    const bots = this.bots.map((b) => ({
      id: b.id,
      nameFa: b.nameFa,
      team: b.team,
      x: b.x, y: b.y, z: b.z,
      yaw: b.yaw, pitch: b.aimPitch,
      hp: Math.round(b.hp),
      armor: Math.round(b.armor),
      hasHelmet: b.hasHelmet,
      hasDefuseKit: b.hasDefuseKit,
      money: Math.round(b.money),
      alive: b.alive,
      crouching: b.crouching,
      weaponId: b.weaponId,
      shooting: b.muzzleTimer > 0,
      carryingBomb: this.bombCarrierId === b.id,
      kills: b.kills,
      deaths: b.deaths,
      headshots: b.headshots,
    }));

    const snap: OnlineAuthoritativeSnapshot = {
      seq: this.onlineSnapshotSeq++,
      hostUid: this.onlineMyUid,
      roundNumber: this.roundNumber,
      phase: this.roundPhase,
      phaseTimer: this.phaseTimer,
      blueRounds: this.blueRounds,
      redRounds: this.redRounds,
      blueLossStreak: this.blueLossStreak,
      redLossStreak: this.redLossStreak,
      bomberTeam: this.bomberTeam,
      bombPlanted: this.bombPlanted,
      plantedSiteId: this.plantedSiteId,
      bombTimer: this.bombTimer,
      bombDropped: this.bombDropped,
      bombX: this.bombPlanted ? this.bombMesh.position.x : this.bombDropX,
      bombY: this.bombPlanted ? this.bombMesh.position.y : this.bombDropY,
      bombZ: this.bombPlanted ? this.bombMesh.position.z : this.bombDropZ,
      bombCarrierId: this.bombCarrierId,
      plantProgress: this.plantProgress,
      defuseProgress: this.defuseProgress,
      bannerText: this.roundBannerText,
      bannerWin: this.roundBannerWin,
      roundEndSummary: this.roundEndSummary,
      players,
      bots,
      ts: Date.now(),
    };
    this.lastAuthSnapshot = snap;
    return snap;
  }

  private updateRemotePlayers(dt: number): void {
    if (this.onlineIsHost) {
      this.updateHostSimulatedRemotePlayers(dt);
      return;
    }

    // Sample remote players & bots with a 100ms interpolation buffer
    const renderTs = performance.now() - INTERP_DELAY_MS;
    const safeDt = Math.max(0.016, dt);

    for (const rp of this.remotePlayers.values()) {
      const sampled = rp.interpBuffer.sampleAt(renderTs);
      if (sampled) {
        const dx = sampled.x - rp.x;
        const dz = sampled.z - rp.z;
        const speed = Math.hypot(dx, dz) / safeDt;
        rp.x = sampled.x;
        rp.y = sampled.y;
        rp.z = sampled.z;
        rp.yaw = sampled.yaw;
        rp.pitch = sampled.pitch;
        if (rp.alive && speed > 0.25) rp.walkDist += Math.hypot(dx, dz);
        rp.rig.applyAnim({
          horizSpeed: Math.min(speed, 10),
          strafeRatio: 0,
          forwardRatio: speed > 0.3 ? 1 : 0,
          walkDist: rp.walkDist,
          time: this.titleTime,
          crouching: rp.crouching,
          airborne: !rp.grounded,
          aiming: true,
          aimPitch: rp.pitch,
          reloadProgress: 0,
          hitReact: 0,
          dead: !rp.alive,
          deathProgress: rp.alive ? 0 : 1,
          deathVariant: 0,
          dt,
          shooting: rp.muzzleTimer > 0,
        });
      }
      rp.muzzleTimer = Math.max(0, rp.muzzleTimer - dt);
      rp.rig.root.visible = rp.alive;
      rp.rig.gunFlash.visible = rp.muzzleTimer > 0 && rp.alive;
      rp.rig.root.position.set(rp.x, rp.y, rp.z);
      rp.rig.bodyPivot.rotation.y = rp.yaw;
    }

    // Client interpolation for bots (driven solely by host snapshots with 100ms buffer)
    for (const b of this.bots) {
      const buf = this.botInterpBuffers.get(b.id);
      const sampled = buf?.sampleAt(renderTs);
      if (!sampled) continue;
      const dx = sampled.x - b.x;
      const dz = sampled.z - b.z;
      const speed = Math.hypot(dx, dz) / safeDt;
      b.x = sampled.x;
      b.y = sampled.y;
      b.z = sampled.z;
      b.yaw = sampled.yaw;
      b.aimPitch = sampled.pitch;
      b.muzzleTimer = Math.max(0, b.muzzleTimer - dt);
      if (b.alive && speed > 0.25) b.walkDist += Math.hypot(dx, dz);
      b.rig.root.visible = b.alive;
      b.rig.gunFlash.visible = b.muzzleTimer > 0 && b.alive;
      b.rig.root.position.set(b.x, b.y, b.z);
      b.rig.bodyPivot.rotation.y = b.yaw;
      b.rig.applyAnim({
        horizSpeed: Math.min(speed, 10),
        strafeRatio: 0,
        forwardRatio: speed > 0.3 ? 1 : 0,
        walkDist: b.walkDist,
        time: this.titleTime,
        crouching: b.crouching,
        airborne: false,
        aiming: true,
        aimPitch: b.aimPitch,
        reloadProgress: 0,
        hitReact: 0,
        dead: !b.alive,
        deathProgress: b.alive ? 0 : 1,
        deathVariant: b.deathVariant,
        dt,
        shooting: b.muzzleTimer > 0,
      });
    }
  }

  private getLivingTeammates(): BotEntity[] {
    const myTeam: TeamId = this.onlineActive ? this.onlineMyTeam : 'blue';
    return this.bots.filter((b) => b.team === myTeam && b.alive);
  }

  private getLivingSpectateTargets(): Array<
    | { kind: 'bot'; id: string; bot: BotEntity }
    | { kind: 'remote'; id: string; rp: RemotePlayerRig }
  > {
    const myTeam: TeamId = this.onlineActive ? this.onlineMyTeam : 'blue';
    const out: Array<
      | { kind: 'bot'; id: string; bot: BotEntity }
      | { kind: 'remote'; id: string; rp: RemotePlayerRig }
    > = [];
    if (this.onlineActive) {
      for (const rp of this.remotePlayers.values()) {
        if (rp.team === myTeam && rp.alive) {
          out.push({ kind: 'remote', id: rp.uid, rp });
        }
      }
    }
    for (const b of this.bots) {
      if (b.team === myTeam && b.alive) {
        out.push({ kind: 'bot', id: b.id, bot: b });
      }
    }
    return out;
  }

  private handlePlayerDeath(): void {
    if (!this.alive) return;
    const myTeam: TeamId = this.onlineActive ? this.onlineMyTeam : 'blue';
    this.alive = false;
    this.deaths += 1;
    this.profile.deaths += 1;
    this.hitMarkerTimer = 0;
    this.scopeZoomLevel = 0;
    this.cancelReloadAndResetVisuals();
    this.spectateDelayTimer = 2.0;
    this.spectating = false;
    if (this.roundPhase !== 'round_end') {
      this.roundBannerText = null;
      this.roundBannerTimer = 0;
    }
    // Dying loses weapons and armor (money is always preserved)
    this.primaryId = null;
    this.hasTaser = false;
    this.grenades = [];
    this.armor = 0;
    this.hasHelmet = false;
    this.hasDefuseKit = false;
    this.pistolId = this.bomberTeam === myTeam ? 'glock18' : 'usps';
    this.stocks.clear();
    this.ensureStock(this.pistolId);
  }

  public setTouchMove(x: number, y: number): void {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public applyTouchLookDelta(dx: number, dy: number): void {
    if (this.mode !== 'playing' || !this.alive) return;
    const isAds = this.scopeZoomLevel > 0 || this.adsBlend > 0.35;
    const sens = isAds ? this.settings.scopeSensitivity : this.settings.sensitivity;
    const scale = 0.0046 * sens;
    this.yaw -= dx * scale;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * scale, -1.42, 1.42);
    this.lastLookTouchTime = performance.now();
  }

  public setTouchFire(held: boolean): void {
    this.audio.unlock();
    if (this.roundPhase !== 'live') {
      this.fireHeldTouch = false;
      return;
    }
    if (held && !this.fireHeldTouch) this.fireJustPressed = true;
    this.fireHeldTouch = held;
  }

  public triggerTouchJump(): void {
    this.audio.unlock();
    if (this.roundPhase !== 'live') return;
    this.jumpBufferTimer = FPS_CONSTANTS.JUMP_BUFFER;
  }

  public setTouchCrouch(held: boolean): void {
    if (this.roundPhase !== 'live') return;
    this.crouching = held;
    if (held && Math.hypot(this.pvx, this.pvz) > 6.5 && this.grounded && !this.sliding && this.slideCooldown <= 0) {
      this.tryStartSlide();
    }
  }

  public setTouchDefuse(held: boolean): void {
    if (this.roundPhase !== 'live') return;
    this.defuseHeld = held;
  }

  public tryCrouchOrSlide(): void {
    if (this.roundPhase !== 'live') return;
    if (Math.hypot(this.pvx, this.pvz) > 6.0 && this.grounded && !this.sliding && this.slideCooldown <= 0) {
      this.tryStartSlide();
    } else {
      this.crouching = !this.crouching;
    }
  }

  public tryStartSlide(): void {
    if (this.mode !== 'playing' || !this.alive || this.roundPhase !== 'live' || this.sliding || this.slideCooldown > 0 || !this.grounded) return;
    const speed = Math.hypot(this.pvx, this.pvz);
    this.slideDirX = speed < 2.5 ? -Math.sin(this.yaw) : this.pvx / speed;
    this.slideDirZ = speed < 2.5 ? -Math.cos(this.yaw) : this.pvz / speed;
    this.sliding = true;
    this.slideTimer = FPS_CONSTANTS.SLIDE_DURATION;
    this.slideCooldown = FPS_CONSTANTS.SLIDE_COOLDOWN;
    this.pvx = this.slideDirX * FPS_CONSTANTS.SLIDE_SPEED;
    this.pvz = this.slideDirZ * FPS_CONSTANTS.SLIDE_SPEED;
    this.audio.playSlide();
  }

  public toggleScope(): void {
    if (this.mode !== 'playing' || !this.alive || this.reloading) return;
    if (this.activeSlot === 3) {
      if (this.fireCooldown <= 0) this.firePlayerKnife(true);
      return;
    }
    const spec = getItem(this.getActiveItemId());
    if (spec.subType === 'grenade' || spec.subType === 'taser') return;
    // Cancel inspect instantly on aim/scope
    this.inspectTimer = 0;
    this.dragonFireBreathPlayed = false;
    this.dragonRoarInspectPlayed = false;
    if (spec.scopeLevels === 2) {
      this.scopeZoomLevel = ((this.scopeZoomLevel + 1) % 3) as 0 | 1 | 2;
    } else {
      this.scopeZoomLevel = this.scopeZoomLevel === 0 ? 1 : 0;
    }
    this.audio.playScope(this.scopeZoomLevel > 0);
    this.emitHud(true);
  }

  public triggerInspect(): void {
    if (this.mode !== 'playing' || !this.alive || this.reloading) return;
    const activeId = this.getActiveItemId();
    const isKnife = this.activeSlot === 3;
    const eqSkin = !isKnife ? getEquippedSkinForTarget(activeId, this.cosmetics) : null;
    const isSaturn = !isKnife && activeId === 'awp' && eqSkin?.id === 'awp_saturn';
    const isEmberDragon = !isKnife && activeId === 'm4a1s' && eqSkin?.id === 'm4a1s_ember_dragon';
    this.inspectDuration = isSaturn || isEmberDragon ? 4.0 : 1.9;
    this.inspectTimer = this.inspectDuration;
    this.dragonFireBreathPlayed = false;
    this.dragonRoarInspectPlayed = false;
    this.scopeZoomLevel = 0;
    if (isSaturn) {
      this.audio.playSaturnInspect();
    } else if (isEmberDragon) {
      this.audio.playInspect();
    } else {
      this.audio.playInspect();
    }
  }

  public selectSlot(slot: ActiveSlot): void {
    if (this.mode !== 'playing' || !this.alive) return;
    if (slot === 1 && !this.primaryId) return;
    if (slot === 5 && !this.hasTaser) return;
    if (slot === 4) {
      if (this.grenades.length === 0) return;
      if (this.activeSlot === 4) {
        this.activeGrenadeIdx = (this.activeGrenadeIdx + 1) % this.grenades.length;
      }
    }
    if (this.activeSlot === slot && slot !== 4) return;
    if (this.activeSlot !== slot) this.prevActiveSlot = this.activeSlot;
    this.activeSlot = slot;
    this.cancelReloadAndResetVisuals();
    this.scopeZoomLevel = 0;
    this.inspectTimer = 0;
    this.meleeAnimTimer = 0;
    this.switchAnim = 1.0;
    this.fireCooldown = Math.min(this.fireCooldown, 0.14);
    this.applyActiveViewModelVisibility();
    this.audio.playSwitch();
    this.emitHud(true);
  }

  public quickSwitchSlot(): void {
    if (this.mode !== 'playing' || !this.alive) return;
    const isSlotAvailable = (slot: ActiveSlot): boolean => {
      if (slot === 1) return Boolean(this.primaryId);
      if (slot === 2 || slot === 3) return true;
      if (slot === 4) return this.grenades.length > 0;
      if (slot === 5) return this.hasTaser;
      return false;
    };
    if (this.prevActiveSlot !== this.activeSlot && isSlotAvailable(this.prevActiveSlot)) {
      this.selectSlot(this.prevActiveSlot);
    } else {
      this.cycleSlot(-1);
    }
  }

  public cycleSlot(dir: 1 | -1): void {
    const avail: ActiveSlot[] = [];
    if (this.primaryId) avail.push(1);
    avail.push(2);
    avail.push(3);
    if (this.grenades.length > 0) avail.push(4);
    if (this.hasTaser) avail.push(5);
    const idx = avail.indexOf(this.activeSlot);
    const next = avail[(idx + dir + avail.length) % avail.length];
    this.selectSlot(next);
  }

  private cancelReloadAndResetVisuals(): void {
    this.reloading = false;
    this.reloadTimer = 0;
    this.reloadAmmoInserted = false;
    this.reloadMagOutPlayed = false;
    this.reloadMagInPlayed = false;
    this.reloadSlapPlayed = false;
    this.reloadSlidePlayed = false;
    this.reloadRevSpinPlayed = false;
    this.reloadShellsToLoad = 0;
    this.reloadShellsLoaded = 0;
    if (this.reloadDroppedMagMesh) this.reloadDroppedMagMesh.visible = false;
    if (this.reloadShellMesh) this.reloadShellMesh.visible = false;
    if (this.moltenOrbMesh) this.moltenOrbMesh.visible = false;
    for (let i = 0; i < this.voxelPieces.length; i++) {
      this.voxelPieces[i].mesh.visible = false;
    }
    const activeId = this.getActiveItemId();
    const rig = this.viewModelCache.get(activeId);
    if (rig) {
      rig.magMesh.visible = true;
      rig.magMesh.scale.setScalar(1);
      rig.magMesh.position.copy(rig.magRestPos);
      rig.magMesh.rotation.set(rig.magBaseRotX, 0, 0);
      if (rig.dualLeftMagMesh && rig.dualLeftMagRestPos) {
        rig.dualLeftMagMesh.visible = true;
        rig.dualLeftMagMesh.position.copy(rig.dualLeftMagRestPos);
        rig.dualLeftMagMesh.rotation.set(rig.magBaseRotX, 0, 0);
      }
      if (rig.boltMesh) {
        rig.boltMesh.position.copy(rig.boltRestPos);
        rig.boltMesh.rotation.z = 0;
      }
      if (rig.pumpMesh) {
        rig.pumpMesh.position.copy(rig.pumpRestPos);
      }
      if (rig.cylinderMesh) {
        rig.cylinderMesh.position.copy(rig.cylinderRestPos);
        rig.cylinderMesh.rotation.set(0, 0, 0);
      }
      if (rig.saturnRingsGroup) {
        rig.saturnRingsGroup.scale.setScalar(1);
      }
      rig.leftHandRig?.reset();
    }
  }

  public triggerReload(): void {
    if (this.mode !== 'playing' || !this.alive || this.roundPhase !== 'live' || this.reloading || this.activeSlot === 3) return;
    const id = this.getActiveItemId();
    const spec = getItem(id);
    if (spec.subType === 'grenade' || spec.subType === 'taser') return;
    const st = this.ensureStock(id);
    if (st.mag >= spec.magSize || st.reserve <= 0) return;

    const eqSkin = getEquippedSkinForTarget(id, this.cosmetics);
    this.reloadArchetype = classifyReloadArchetype(spec);
    this.reloadMythicTheme = classifyMythicReloadTheme(eqSkin);

    const shellsNeeded = Math.min(spec.magSize - st.mag, st.reserve);
    this.reloadShellsToLoad = this.reloadArchetype === 'shotgun' ? shellsNeeded : 0;
    this.reloadShellsLoaded = 0;

    // Match reloadDuration exactly to spec.reloadTime (shotguns scale cleanly when topping up fewer shells)
    const dur =
      this.reloadArchetype === 'shotgun'
        ? Math.max(0.75, spec.reloadTime * (0.3 + 0.7 * (shellsNeeded / Math.max(1, spec.magSize))))
        : spec.reloadTime;

    this.reloading = true;
    this.scopeZoomLevel = 0;
    this.inspectTimer = 0;
    this.reloadDuration = dur;
    this.reloadTimer = dur;
    this.reloadAmmoInserted = false;
    this.reloadMagOutPlayed = false;
    this.reloadMagInPlayed = false;
    this.reloadSlapPlayed = false;
    this.reloadSlidePlayed = false;
    this.reloadRevSpinPlayed = false;

    // Match dropped mag visual material to active weapon skin
    const rig = this.viewModelCache.get(id);
    if (this.reloadDroppedMagMesh && rig?.magMaterial && rig.magMaterial instanceof THREE.MeshStandardMaterial) {
      const dmMat = this.reloadDroppedMagMesh.material as THREE.MeshStandardMaterial;
      dmMat.color.copy(rig.magMaterial.color);
      dmMat.metalness = rig.magMaterial.metalness;
      dmMat.roughness = rig.magMaterial.roughness;
    }

    if (this.reloadMythicTheme === 'saturn') {
      this.audio.playSaturnVoxelReload();
    } else if (this.reloadMythicTheme === 'ember_dragon') {
      this.audio.playMoltenOrbReload();
    } else if (this.reloadMythicTheme === 'galaxy') {
      this.audio.playGalaxyStarReload();
    } else if (this.reloadArchetype === 'revolver') {
      this.audio.playRevolverOpen();
      this.reloadMagOutPlayed = true;
    } else if (this.reloadArchetype === 'shotgun') {
      // Per-shell cues fire inside the frame loop
      this.reloadMagOutPlayed = true;
    }
    this.emitHud(true);
  }

  public getArenaMap(): ArenaMapData {
    return this.map;
  }

  private applySceneModeVisibility(mode: GameMode): void {
    const isTitle = mode === 'title';
    if (this.titleShowcaseGroup) {
      this.titleShowcaseGroup.visible = isTitle;
    }
    this.mapGroup.visible = !isTitle;
    this.bots.forEach((b) => {
      b.rig.root.visible = !isTitle && b.alive;
    });
    if (isTitle) {
      this.bombMesh.visible = false;
      this.scene.background = this.titleBgColor;
      this.scene.fog = this.titleFog;
      this.hemiLight.color.setHex(0x88b8ff);
      this.hemiLight.groundColor.setHex(0x1b1f2e);
      this.hemiLight.intensity = 1.15;
      this.sunLight.color.setHex(0xfff1dc);
      this.sunLight.position.set(6, 10, 8);
      this.sunLight.intensity = 1.55;
      this.applySunShadowFrustum(TITLE_SHADOW_FRUSTUM);
      this.syncTitleHeroRig();
    } else {
      const pal = this.map.palette;
      const isKarvansara = this.map.id === 'karvansara';
      const isNightPort = this.map.id === 'nightport';
      this.scene.background = new THREE.Color(pal.skyMid);
      this.scene.fog = new THREE.Fog(
        pal.fogColor,
        isNightPort ? 65 : isKarvansara ? 44 : 46,
        isNightPort ? 210 : isKarvansara ? 128 : 130,
      );
      this.hemiLight.color.setHex(pal.hemiSky);
      this.hemiLight.groundColor.setHex(pal.hemiGround);
      this.hemiLight.intensity = isNightPort ? 1.28 : isKarvansara ? 1.15 : 1.08;
      this.sunLight.color.setHex(pal.sunColor);
      if (isNightPort) {
        this.sunLight.position.set(42, 48, -32);
        this.sunLight.intensity = 1.25;
      } else if (isKarvansara) {
        this.sunLight.position.set(-46, 22, 18);
        this.sunLight.intensity = 1.7;
      } else {
        this.sunLight.position.set(28, 42, 22);
        this.sunLight.intensity = 1.45;
      }
      this.applySunShadowFrustum(computeMapShadowFrustum(this.map, this.sunLight.position));
    }
  }

  private setMode(next: GameMode): void {
    this.mode = next;
    this.applySceneModeVisibility(next);
    document.body.dataset.state = next === 'match_end' ? 'gameover' : next;
    this.emitHud(true);
  }

  // ==================== LOOP ====================

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gapMs = typeof navigator !== 'undefined' && navigator.webdriver ? 240 : 80;
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (sync) {
        gl.flush();
        const poll = () => {
          if (this.disposed) { gl.deleteSync(sync); return; }
          if (gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) {
            this.isTimerFrame = true;
            this.frameId = window.setTimeout(poll, 12);
          } else {
            gl.deleteSync(sync);
            this.isTimerFrame = true;
            this.frameId = window.setTimeout(this.tick, gapMs);
          }
        };
        this.isTimerFrame = true;
        this.frameId = window.setTimeout(poll, 12);
        return;
      }
      this.isTimerFrame = true;
      this.frameId = window.setTimeout(this.tick, gapMs);
    } else {
      this.isTimerFrame = false;
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    if (this.contextLost) {
      this.scheduleNextFrame();
      return;
    }
    try {
      const now = performance.now();

      if (this.shopOpen) {
        // Completely pause rendering while title/menu scene is hidden behind lucky draw or loadout modals
        if (this.mode === 'title') {
          this.lastTs = now;
          this.scheduleNextFrame();
          return;
        }
        if (now - this.lastShopRenderTime < 200) {
          this.scheduleNextFrame();
          return;
        }
        this.lastShopRenderTime = now;
      }

      const dt = Math.min(Math.max((now - this.lastTs) / 1000, 0.001), 0.05);
      this.lastTs = now;
      if (!this.shopOpen) {
        this.smoothedFps = this.smoothedFps * 0.9 + (1 / Math.max(0.004, dt)) * 0.1;
      }

      this.titleTime += dt;
      if (this.mode !== 'title') {
        for (const c of this.clouds) {
          c.mesh.position.x += c.speed * dt;
          c.mesh.position.y = c.baseY + Math.sin(this.titleTime * 0.4 + c.phase) * 0.4;
          if (c.mesh.position.x > 85) c.mesh.position.x = -85;
        }
      }

      if (this.mode === 'title') {
        // Frame the player's 3D hero character cleanly in the center of the night-tactical lobby
        const swayX = Math.sin(this.titleTime * 0.52) * 0.14;
        const swayY = 1.48 + Math.sin(this.titleTime * 0.9) * 0.04;
        this.camera.position.set(swayX, swayY, 4.15);
        this.camera.lookAt(0, 1.08, 0);
        this.viewModelAnchor.visible = false;
        this.camera.fov = 38;
        this.camera.updateProjectionMatrix();
        if (this.titleParticles) {
          this.titleParticles.visible = this.qualityProfile.enableTitleParticles;
          this.titleParticles.rotation.y = this.titleTime * 0.1;
          this.titleParticles.position.y = Math.sin(this.titleTime * 0.65) * 0.35;
        }
        if (this.titleRingMat) {
          this.titleRingMat.opacity = 0.68 + Math.sin(this.titleTime * 2.2) * 0.18;
        }
        if (this.titleHeroRig) {
          this.titleHeroRig.bodyPivot.rotation.y = Math.PI + this.titleHeroYaw;
          this.titleHeroRig.applyAnim({
            horizSpeed: 0,
            strafeRatio: 0,
            forwardRatio: 0,
            walkDist: 0,
            time: this.titleTime,
            crouching: false,
            airborne: false,
            aiming: true,
            aimPitch: 0,
            reloadProgress: 0,
            hitReact: 0,
            dead: false,
            deathProgress: 0,
            deathVariant: 0,
            dt,
            shooting: false,
          });
        }
      } else if (this.mode === 'playing') {
        if (this.titleParticles) this.titleParticles.visible = false;
        this.updateMatch(dt);
      }

      const fxDt = this.mode === 'playing' && this.roundPhase === 'round_end'
        ? dt * computeRoundEndTimeScale(this.roundEndElapsed)
        : dt;
      if (this.mode !== 'title') {
        this.classicMapVisuals?.update(fxDt);
        this.karvansaraVisuals?.update(fxDt);
        this.nightPortVisuals?.update(fxDt);
      }
      this.updateTracers(fxDt);
      this.updateParticles(fxDt);
      this.updateShells(fxDt);
      this.updateBursts(fxDt);
      this.updateSkinHalos(fxDt);
      this.renderer.render(this.scene, this.camera);

      this.hudTimer += dt;
      if (this.hudTimer >= 0.08) {
        this.hudTimer = 0;
        this.emitHud(false);
      }
      this.consecutiveTickErrors = 0;
      this.scheduleNextFrame();
    } catch (err) {
      this.consecutiveTickErrors += 1;
      const msg = err instanceof Error ? err.message : String(err);
      console.error('FpsEngine tick error:', err);
      if (this.consecutiveTickErrors < 4 && !this.disposed) {
        this.scheduleNextFrame();
        return;
      }
      if (!this.fatalReported) {
        this.fatalReported = true;
        this.onFatalError?.(msg || 'خطای غیرمنتظره در موتور سه‌بعدی بازی');
      }
    }
  };

  private updateMatch(dt: number): void {
    const nowMs = Date.now();
    this.killFeed = this.killFeed.filter((k) => nowMs - k.timestamp < 6500);
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    this.damageNumberTimer = Math.max(0, this.damageNumberTimer - dt);
    if (this.damageNumberTimer <= 0) this.damageNumberText = null;
    this.lastKillTimer = Math.max(0, this.lastKillTimer - dt);
    if (this.lastKillTimer <= 0) this.lastKillBanner = null;
    this.streakTimer = Math.max(0, this.streakTimer - dt);
    if (this.streakTimer <= 0) this.streakBanner = null;
    this.roundBannerTimer = Math.max(0, this.roundBannerTimer - dt);
    if (this.roundBannerTimer <= 0) this.roundBannerText = null;
    this.emptyClickCooldown = Math.max(0, this.emptyClickCooldown - dt);
    this.shellDropCooldown = Math.max(0, this.shellDropCooldown - dt);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.1);
    this.flashBlind = Math.max(0, this.flashBlind - dt * 0.55);
    this.screenShake = Math.max(0, this.screenShake - dt * 2.1);
    this.roundEndFlash = Math.max(0, this.roundEndFlash - dt * 1.45);

    const isSimAuthority = !this.onlineActive || this.onlineIsHost;
    if (isSimAuthority || this.roundPhase === 'round_end') {
      this.phaseTimer = Math.max(0, this.phaseTimer - dt);
    }

    if (this.roundPhase === 'round_end') {
      this.roundEndElapsed += dt;
      this.roundEndFade = computeRoundEndFade(this.phaseTimer, 0.65);
    } else if (this.roundEndFade > 0) {
      this.roundEndFade = Math.max(0, this.roundEndFade - dt * 2.8);
    }

    const simDt = this.roundPhase === 'round_end'
      ? dt * computeRoundEndTimeScale(this.roundEndElapsed)
      : dt;

    if (this.explosionShockTimer > 0) {
      this.explosionShockTimer -= simDt;
      const p = Math.max(0, 1 - this.explosionShockTimer / 1.15);
      const eased = 1 - Math.pow(1 - p, 2.2);
      this.explosionShockwave.scale.setScalar(1 + eased * 24);
      (this.explosionShockwave.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.88 * (1 - p));
      this.explosionFireball.scale.setScalar(1.2 + eased * 9.5);
      this.explosionFireball.position.y = Math.max(1.2, this.explosionShockwave.position.y + 0.6 + eased * 5.2);
      (this.explosionFireball.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.92 * Math.pow(1 - p, 1.35));
      this.explosionCore.scale.setScalar(0.9 + eased * 6.5);
      this.explosionCore.position.y = this.explosionFireball.position.y;
      (this.explosionCore.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.96 * Math.pow(1 - p, 1.9));
      if (this.explosionShockTimer <= 0) {
        this.explosionShockwave.visible = false;
        this.explosionFireball.visible = false;
        this.explosionCore.visible = false;
      }
    }

    if (this.defuseWaveTimer > 0) {
      this.defuseWaveTimer -= dt;
      const p = Math.max(0, 1 - this.defuseWaveTimer / 1.1);
      const eased = 1 - Math.pow(1 - p, 2.0);
      this.defuseWave.scale.setScalar(1 + eased * 13);
      (this.defuseWave.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 * (1 - p));
      if (this.defuseWaveTimer <= 0) this.defuseWave.visible = false;
    }

    if (isSimAuthority) {
      if (this.roundPhase === 'buy') {
        if (this.phaseTimer <= 0) {
          this.roundPhase = 'live';
          this.phaseTimer = FPS_CONSTANTS.LIVE_ROUND_TIME;
          this.roundBannerText = null;
          this.roundBannerTimer = 0;
          this.clearBuyFreezeInputs();
          this.audio.playRoundStart();
          if (this.onlineActive && this.onlineIsHost) {
            this.onOnlineHostAudioEvent?.({ kind: 'round_start', ts: Date.now() });
          }
          this.emitHud(true);
        }
      } else if (this.roundPhase === 'live') {
        // Dropped bomb pickup check (only bomberTeam members can pick up dropped bomb)
        if (this.bombDropped && !this.bombPlanted) {
          this.bombBeaconRing.rotation.z += dt * 2.4;
          const pulse = 0.88 + Math.sin(this.titleTime * 7) * 0.14;
          this.bombBeaconRing.scale.setScalar(pulse);

          if (
            this.bomberTeam === this.onlineMyTeam &&
            this.alive &&
            Math.hypot(this.px - this.bombDropX, this.pz - this.bombDropZ) <= 1.85 &&
            Math.abs(this.py - this.bombDropY) < 1.6
          ) {
            this.bombCarrierId = this.onlineActive ? this.onlineMyUid : 'player';
            this.bombDropped = false;
            this.bombMesh.visible = false;
            this.bombBeaconRing.visible = false;
            this.audio.playSwitch();
            this.roundBannerText = 'شما بمب را برداشتید!';
            this.roundBannerWin = true;
            this.roundBannerTimer = 2.5;
          } else {
            let pickedByRemote = false;
            if (this.onlineActive) {
              for (const rp of this.remotePlayers.values()) {
                if (
                  rp.alive &&
                  rp.team === this.bomberTeam &&
                  Math.hypot(rp.x - this.bombDropX, rp.z - this.bombDropZ) <= 1.85 &&
                  Math.abs(rp.y - this.bombDropY) < 1.6
                ) {
                  this.bombCarrierId = rp.uid;
                  this.bombDropped = false;
                  this.bombMesh.visible = false;
                  this.bombBeaconRing.visible = false;
                  pickedByRemote = true;
                  break;
                }
              }
            }
            if (!pickedByRemote) {
              const pickerBot = this.bots.find(
                (b) =>
                  b.alive &&
                  b.team === this.bomberTeam &&
                  Math.hypot(b.x - this.bombDropX, b.z - this.bombDropZ) <= 1.85 &&
                  Math.abs(b.y - this.bombDropY) < 1.6,
              );
              if (pickerBot) {
                this.bombCarrierId = pickerBot.id;
                this.bombDropped = false;
                this.bombMesh.visible = false;
                this.bombBeaconRing.visible = false;
                pickerBot.rig.setCarryingBomb(true);
                this.audio.playSwitch();
              }
            }
          }
        }

        // Bomb Planting (Player, Remote Client, or Bomber Bot carrying the bomb inside Site A or B)
        if (!this.bombPlanted && !this.bombDropped && this.bombCarrierId) {
          let activePlantSite: (typeof this.map.bombSites)[number] | null = null;
          let planterName = '';

          if ((this.bombCarrierId === 'player' || this.bombCarrierId === this.onlineMyUid) && this.bomberTeam === this.onlineMyTeam && this.alive) {
            const nearSite = this.map.bombSites.find(
              (s) => Math.hypot(this.px - s.x, this.pz - s.z) <= s.radius + 0.5 && Math.abs(this.py - s.y) < 1.8,
            );
            if (nearSite && this.defuseHeld) {
              activePlantSite = nearSite;
              planterName = this.onlineActive ? this.onlineMyName : 'شما';
            }
          } else if (this.onlineActive && this.remotePlayers.has(this.bombCarrierId)) {
            const rp = this.remotePlayers.get(this.bombCarrierId)!;
            if (rp.alive && rp.team === this.bomberTeam && rp.lastInput?.defuse) {
              const nearSite = this.map.bombSites.find(
                (s) => Math.hypot(rp.x - s.x, rp.z - s.z) <= s.radius + 0.5 && Math.abs(rp.y - s.y) < 1.8,
              );
              if (nearSite) {
                activePlantSite = nearSite;
                planterName = rp.name;
              }
            }
          } else {
            const carrierBot = this.bots.find(
              (b) => b.alive && b.id === this.bombCarrierId && b.aiState === 'plant',
            );
            if (carrierBot) {
              const site =
                this.map.bombSites.find((s) => s.id === carrierBot.targetBombSiteId) ?? this.map.bombSites[0];
              if (Math.hypot(carrierBot.x - site.x, carrierBot.z - site.z) <= site.radius + 0.45 && Math.abs(carrierBot.y - site.y) < 1.8) {
                activePlantSite = site;
                planterName = carrierBot.nameFa;
              }
            }
          }

          if (activePlantSite) {
            this.plantProgress += dt / FPS_CONSTANTS.BOMB_PLANT_TIME;
            if (this.plantProgress >= 1) {
              this.plantBombAtSite(activePlantSite, planterName);
              if (this.onlineActive && this.onlineIsHost) {
                this.onOnlineHostAudioEvent?.({ kind: 'bomb_planted', siteId: activePlantSite.id, ts: Date.now() });
              }
            }
          } else {
            this.plantProgress = 0;
          }
        } else {
          this.plantProgress = 0;
        }

        // Planted bomb countdown, accelerating beep + LED flash, defuse (with kit bonus), and explosion
        if (this.bombPlanted) {
          this.bombTimer -= dt;
          this.bombBeepTimer -= dt;
          this.bombLedFlash = Math.max(0, this.bombLedFlash - dt);

          if (this.bombBeepTimer <= 0 && this.bombTimer > 0) {
            const interval = getBombBeepInterval(this.bombTimer, FPS_CONSTANTS.BOMB_TIMER);
            this.bombBeepTimer = interval;
            this.bombLedFlash = Math.min(0.11, interval * 0.48);
            const urgency = 1 - Math.max(0, Math.min(1, this.bombTimer / FPS_CONSTANTS.BOMB_TIMER));
            const site = this.getPlantedSite();
            const dist = Math.hypot(site.x - this.px, site.z - this.pz);
            const vol = Math.max(0.06, 0.36 * (1 - Math.min(1, dist / 52)));
            const pan = computeStereoPan(this.px, this.pz, this.yaw, site.x, site.z);
            this.audio.playBombBeep(urgency, vol, pan);
          }
          this.bombLedMat.color.setHex(this.bombLedFlash > 0 ? 0xff3838 : 0x4a0b0b);

          const site = this.getPlantedSite();
          const defuserTeam: TeamId = this.bomberTeam === 'red' ? 'blue' : 'red';
          const distBomb = Math.hypot(this.px - site.x, this.pz - site.z);
          const playerDefusing =
            defuserTeam === this.onlineMyTeam &&
            this.alive &&
            distBomb <= site.radius + 0.6 &&
            this.defuseHeld;
          let remoteDefuser: RemotePlayerRig | null = null;
          if (this.onlineActive) {
            for (const rp of this.remotePlayers.values()) {
              if (
                rp.alive &&
                rp.team === defuserTeam &&
                rp.lastInput?.defuse &&
                Math.hypot(rp.x - site.x, rp.z - site.z) <= site.radius + 0.6
              ) {
                remoteDefuser = rp;
                break;
              }
            }
          }
          const defusingBot = this.bots.find(
            (b) =>
              b.alive &&
              b.team === defuserTeam &&
              b.aiState === 'defuse' &&
              Math.hypot(b.x - site.x, b.z - site.z) <= site.radius + 0.9,
          );
          if (playerDefusing) {
            this.defuseProgress += dt / getDefuseDuration(this.hasDefuseKit);
            if (this.defuseProgress >= 1) {
              this.onMissionEvent?.('bomb_actions', 1);
              const myId = this.onlineActive ? this.onlineMyUid : 'player';
              const myName = this.onlineActive ? this.onlineMyName : 'شما';
              this.recordRoundStat(myId, myName, this.onlineMyTeam, { defused: true });
              this.triggerDefuseEffect(site);
              if (this.onlineActive && this.onlineIsHost) {
                this.onOnlineHostAudioEvent?.({ kind: 'bomb_defused', siteId: site.id, ts: Date.now() });
              }
              this.endRound(defuserTeam, 'بمب خنثی شد', 'bomb_defused');
            }
          } else if (remoteDefuser) {
            this.defuseProgress += dt / getDefuseDuration(remoteDefuser.hasDefuseKit);
            if (this.defuseProgress >= 1) {
              this.recordRoundStat(remoteDefuser.uid, remoteDefuser.name, remoteDefuser.team, { defused: true });
              this.triggerDefuseEffect(site);
              if (this.onlineActive && this.onlineIsHost) {
                this.onOnlineHostAudioEvent?.({ kind: 'bomb_defused', siteId: site.id, ts: Date.now() });
              }
              this.endRound(defuserTeam, `${remoteDefuser.name} بمب را خنثی کرد`, 'bomb_defused');
            }
          } else if (defusingBot) {
            this.defuseProgress += dt / getDefuseDuration(defusingBot.hasDefuseKit);
            if (this.defuseProgress >= 1) {
              this.recordRoundStat(defusingBot.id, defusingBot.nameFa, defusingBot.team, { defused: true });
              this.triggerDefuseEffect(site);
              if (this.onlineActive && this.onlineIsHost) {
                this.onOnlineHostAudioEvent?.({ kind: 'bomb_defused', siteId: site.id, ts: Date.now() });
              }
              this.endRound(defuserTeam, `${defusingBot.nameFa} بمب را خنثی کرد`, 'bomb_defused');
            }
          } else {
            this.defuseProgress = 0;
          }

          if (this.bombTimer <= 0 && this.roundPhase === 'live') {
            this.triggerBigBombExplosion(site);
            if (this.onlineActive && this.onlineIsHost) {
              this.onOnlineHostAudioEvent?.({ kind: 'bomb_exploded', siteId: site.id, ts: Date.now() });
            }
            this.endRound(this.bomberTeam, 'بمب منفجر شد', 'bomb_exploded');
          }
        } else if (this.phaseTimer <= 0) {
          const defuserTeam: TeamId = this.bomberTeam === 'red' ? 'blue' : 'red';
          this.endRound(defuserTeam, 'پایان زمان', 'time_out');
        }

        // Team elimination checks (respecting bomber/defuser swap & online remote players!)
        let blueAlive = (this.alive && (!this.onlineActive || this.onlineMyTeam === 'blue') ? 1 : 0) + this.bots.filter((b) => b.team === 'blue' && b.alive).length;
        let redAlive = (this.alive && this.onlineActive && this.onlineMyTeam === 'red' ? 1 : 0) + this.bots.filter((b) => b.team === 'red' && b.alive).length;
        if (this.onlineActive) {
          this.remotePlayers.forEach((rp) => {
            if (!rp.alive) return;
            if (rp.team === 'blue') blueAlive += 1;
            else redAlive += 1;
          });
        }
        const bomberAlive = this.bomberTeam === 'blue' ? blueAlive : redAlive;
        const defuserAlive = this.bomberTeam === 'blue' ? redAlive : blueAlive;
        const defuserTeam: TeamId = this.bomberTeam === 'red' ? 'blue' : 'red';

        if (this.roundPhase === 'live') {
          if (this.onlineActive && this.remotePlayers.size === 0 && !this.onlineFillBots) {
            // Solo test online lobby with bots disabled: keep round live
          } else if (defuserAlive === 0) {
            this.endRound(this.bomberTeam, defuserTeam === 'red' ? 'حذف تیم حریف' : 'حذف تیم شما', 'elimination');
          } else if (bomberAlive === 0 && !this.bombPlanted) {
            this.endRound(defuserTeam, this.bomberTeam === 'red' ? 'حذف تیم بمب‌گذار' : 'حذف تیم شما', 'elimination');
          }
        }
      } else if (this.roundPhase === 'round_end') {
        if (this.phaseTimer <= 0) {
          const outcome = evaluateMatchOutcome(this.blueRounds, this.redRounds, this.roundNumber);
          if (outcome.over && outcome.winner) {
            const won = outcome.winner === this.onlineMyTeam;
            const baseReward = computeMatchWinCoins(won);
            const subPerks = loadSubscriptionPerks();
            const reward = baseReward > 0 && isSubscriptionRuntimeActive() && subPerks.doubleRewards ? baseReward * 2 : baseReward;
            this.matchRewardCoins = reward;
            this.profile.matchesPlayed += 1;
            if (won) {
              this.profile.matchesWon += 1;
              this.onMissionEvent?.('matches_won', 1);
            }
            if (reward > 0) this.profile.coins += reward;
            this.saveCurrentProfile(true);
            document.exitPointerLock?.();
            this.handleBlur();
            this.audio.playMatchEnd(won);
            this.roundEndFade = 0;
            this.roundEndFlash = 0;
            this.roundEndSummary = null;
            this.setMode('match_end');
            return;
          }
          this.roundNumber += 1;
          this.roundBannerText = null;
          this.roundBannerWin = null;
          this.startNewRound(false);
          if (this.onlineActive && this.onlineIsHost) {
            this.respawnRemotePlayersForNewRound();
          }
        }
      }
    } else if (this.bombPlanted) {
      // Visual-only accelerating bomb beep on clients between host snapshots
      this.bombBeepTimer -= dt;
      this.bombLedFlash = Math.max(0, this.bombLedFlash - dt);
      if (this.bombBeepTimer <= 0 && this.bombTimer > 0) {
        const interval = getBombBeepInterval(this.bombTimer, FPS_CONSTANTS.BOMB_TIMER);
        this.bombBeepTimer = interval;
        this.bombLedFlash = Math.min(0.11, interval * 0.48);
        const urgency = 1 - Math.max(0, Math.min(1, this.bombTimer / FPS_CONSTANTS.BOMB_TIMER));
        const site = this.getPlantedSite();
        const dist = Math.hypot(site.x - this.px, site.z - this.pz);
        const vol = Math.max(0.06, 0.36 * (1 - Math.min(1, dist / 52)));
        const pan = computeStereoPan(this.px, this.pz, this.yaw, site.x, site.z);
        this.audio.playBombBeep(urgency, vol, pan);
      }
      this.bombLedMat.color.setHex(this.bombLedFlash > 0 ? 0xff3838 : 0x4a0b0b);
    }

    this.updatePlayer(dt);
    if (this.onlineActive) {
      this.updateRemotePlayers(dt);
    }
    if (isSimAuthority) {
      if (this.roundPhase !== 'buy' && (!this.onlineActive || this.onlineFillBots)) {
        this.updateBots(dt);
      } else if (!this.onlineActive || this.onlineFillBots) {
        for (const b of this.bots) {
          if (!b.alive) continue;
          b.vx = 0;
          b.vz = 0;
          b.rig.applyAnim({
            horizSpeed: 0,
            strafeRatio: 0,
            forwardRatio: 0,
            walkDist: 0,
            time: this.titleTime,
            crouching: false,
            airborne: false,
            aiming: false,
            aimPitch: 0,
            reloadProgress: 0,
            hitReact: 0,
            dead: false,
            deathProgress: 0,
            deathVariant: b.deathVariant,
            dt,
            shooting: false,
          });
          b.rig.root.position.set(b.x, b.y, b.z);
          b.rig.bodyPivot.rotation.y = b.yaw;
        }
      }
      this.updateGrenades(dt);
      this.updateHazards(dt);
    }
    this.updateViewModel(dt);
  }

  private plantBombAtSite(site: { id: 'A' | 'B'; x: number; y: number; z: number }, planterName: string): void {
    this.bombPlanted = true;
    this.plantedSiteId = site.id;
    this.bombDropped = false;
    this.bombCarrierId = null;
    this.plantProgress = 0;
    this.defuseProgress = 0;
    this.bombTimer = FPS_CONSTANTS.BOMB_TIMER;
    this.bombBeepTimer = 0.25;
    this.bombLedFlash = 0.14;
    this.bombMesh.position.set(site.x, site.y, site.z);
    this.bombMesh.visible = true;
    this.bombBeaconRing.visible = false;
    for (const b of this.bots) b.rig.setCarryingBomb(false);
    this.audio.playBombPlanted();
    if (planterName === 'شما' || (this.onlineActive && planterName === this.onlineMyName)) {
      this.onMissionEvent?.('bomb_actions', 1);
      this.recordRoundStat(this.onlineActive ? this.onlineMyUid : 'player', planterName, this.bomberTeam, { planted: true });
    } else {
      const botPlanter = this.bots.find((b) => b.nameFa === planterName && b.team === this.bomberTeam);
      if (botPlanter) this.recordRoundStat(botPlanter.id, botPlanter.nameFa, botPlanter.team, { planted: true });
      else {
        for (const rp of this.remotePlayers.values()) {
          if (rp.name === planterName && rp.team === this.bomberTeam) {
            this.recordRoundStat(rp.uid, rp.name, rp.team, { planted: true });
            break;
          }
        }
      }
    }
    this.roundBannerText = `${planterName} بمب را در سایت ${site.id} کار گذاشت!`;
    this.roundBannerWin = this.bomberTeam === (this.onlineActive ? this.onlineMyTeam : 'blue');
    this.roundBannerTimer = 2.5;
    this.emitHud(true);
  }

  private triggerDefuseEffect(site: { x: number; y: number; z: number }): void {
    this.audio.playBombDefused();
    this.bombMesh.visible = false;
    this.bombBeaconRing.visible = false;
    this.bombLedMat.color.setHex(0x38bdf8);
    this.defuseWave.position.set(site.x, site.y + 0.18, site.z);
    this.defuseWave.scale.setScalar(1);
    this.defuseWave.visible = true;
    this.defuseWaveTimer = 1.1;
    this.spawnParticles(site.x, site.y + 0.55, site.z, 34, 0x38bdf8, 9.5);
    this.spawnParticles(site.x, site.y + 0.85, site.z, 22, 0xe0f2fe, 6.5);
  }

  private triggerBigBombExplosion(site: { x: number; y: number; z: number }): void {
    const pan = computeStereoPan(this.px, this.pz, this.yaw, site.x, site.z);
    this.audio.playBombExplosion(pan);
    this.bombMesh.visible = false;
    this.explosionShockwave.position.set(site.x, site.y + 0.25, site.z);
    this.explosionShockwave.scale.setScalar(1);
    this.explosionShockwave.visible = true;
    this.explosionFireball.position.set(site.x, site.y + 1.4, site.z);
    this.explosionFireball.scale.setScalar(1.2);
    this.explosionFireball.visible = true;
    this.explosionCore.position.set(site.x, site.y + 1.4, site.z);
    this.explosionCore.scale.setScalar(0.9);
    this.explosionCore.visible = true;
    this.explosionShockTimer = 1.15;
    this.screenShake = 1.6;

    // Multi-layered massive fireball + debris + smoke column
    this.spawnParticles(site.x, site.y + 1.2, site.z, 56, 0xff5a1f, 20);
    this.spawnParticles(site.x, site.y + 2.2, site.z, 44, 0xffd54f, 16);
    this.spawnParticles(site.x, site.y + 3.0, site.z, 38, 0x3d3d3d, 11.5);
    this.spawnCartoonBurst(site.x, site.y + 2.6, site.z, true);

    const isAuthority = !this.onlineActive || this.onlineIsHost;
    if (isAuthority) {
      const blastSpec = getItem('he_grenade');
      for (const b of this.bots) {
        if (!b.alive) continue;
        const d = Math.hypot(b.x - site.x, b.z - site.z);
        if (d < 20) {
          const dmg = Math.round(240 * (1 - d / 21));
          this.damageBot(b, dmg, false, blastSpec, 'بمب C4', false);
        }
      }
      if (this.onlineActive && this.onlineIsHost) {
        this.remotePlayers.forEach((rp) => {
          if (!rp.alive) return;
          const d = Math.hypot(rp.x - site.x, rp.z - site.z);
          if (d < 20) {
            const dmg = Math.round(220 * (1 - d / 21));
            rp.hp = Math.max(0, rp.hp - dmg);
            this.onOnlineHostAudioEvent?.({ kind: 'hurt', targetUid: rp.uid, damage: dmg, ts: Date.now() });
            if (rp.hp <= 0) {
              rp.alive = false;
              rp.deaths += 1;
              rp.primaryId = null;
              rp.armor = 0;
              rp.hasHelmet = false;
              rp.hasDefuseKit = false;
              rp.hasTaser = false;
              rp.grenadeCount = 0;
              rp.activeSlot = 2;
            }
          }
        });
      }
    }
    if (this.alive) {
      const dp = Math.hypot(this.px - site.x, this.pz - site.z);
      if (dp < 20) {
        if (isAuthority) {
          const pDmg = Math.round(220 * (1 - dp / 21));
          this.hp = Math.max(0, this.hp - pDmg);
          if (this.hp <= 0) {
            this.handlePlayerDeath();
          }
        }
        this.damageFlash = 1.0;
      } else {
        this.damageFlash = Math.max(this.damageFlash, 0.45);
      }
    }
  }

  private handleBombCarrierDeath(victimId: string, x: number, y: number, z: number): void {
    if (this.bombPlanted || this.bombCarrierId !== victimId) return;
    this.bombCarrierId = null;
    this.bombDropped = true;
    this.plantProgress = 0;
    this.bombDropX = x;
    this.bombDropY = sampleFloorHeight(x, y + 0.3, z, 0.3, this.map);
    this.bombDropZ = z;
    this.bombMesh.position.set(this.bombDropX, this.bombDropY, this.bombDropZ);
    this.bombMesh.visible = true;
    this.bombBeaconRing.visible = true;
    this.bombLedMat.color.setHex(0xffd54f);
    for (const b of this.bots) b.rig.setCarryingBomb(false);
  }

  private updatePlayer(dt: number): void {
    if (!this.alive) {
      if (this.roundPhase === 'live') {
        if (this.spectateDelayTimer > 0) {
          this.spectateDelayTimer -= dt;
          this.viewModelAnchor.visible = false;
          this.camera.position.set(this.px, Math.max(0.55, this.py + 0.65), this.pz);
          this.camera.rotation.set(-0.32, this.yaw, 0.22);
        } else {
          this.spectating = true;
          const living = this.getLivingSpectateTargets();
          if (living.length > 0) {
            this.spectateTargetIdx = ((this.spectateTargetIdx % living.length) + living.length) % living.length;
            const entry = living[this.spectateTargetIdx];
            const tId = entry.id;
            const tX = entry.kind === 'bot' ? entry.bot.x : entry.rp.x;
            const tY = entry.kind === 'bot' ? entry.bot.y : entry.rp.y;
            const tZ = entry.kind === 'bot' ? entry.bot.z : entry.rp.z;
            const tYaw = entry.kind === 'bot' ? entry.bot.yaw : entry.rp.yaw;
            const tPitch = entry.kind === 'bot' ? entry.bot.aimPitch : entry.rp.pitch;
            const tCrouch = entry.kind === 'bot' ? entry.bot.crouching : entry.rp.crouching;
            const tWeaponId = entry.kind === 'bot' ? entry.bot.weaponId : entry.rp.weaponId;
            const tSpd = entry.kind === 'bot' ? Math.hypot(entry.bot.vx, entry.bot.vz) : 0;
            const tWalkDist = entry.kind === 'bot' ? entry.bot.walkDist : entry.rp.walkDist;
            const tReloadTimer = entry.kind === 'bot' ? entry.bot.reloadTimer : 0;
            const tReloadDur = entry.kind === 'bot' ? entry.bot.reloadDuration : 1;
            const tRigRoot = entry.kind === 'bot' ? entry.bot.rig.root : entry.rp.rig.root;
            const tIsSniperScoped =
              entry.kind === 'bot' &&
              getItem(tWeaponId).hasScopeOverlay &&
              (entry.bot.hadTarget || entry.bot.aiState === 'defuse');

            const eyeH = tCrouch ? 1.05 : FPS_CONSTANTS.EYE_HEIGHT;
            const targetEyePos = new THREE.Vector3(tX, tY + eyeH, tZ);

            if (this.lastSpectatedBotId !== tId) {
              this.spectateCamPos.copy(targetEyePos);
              this.spectateCamYaw = tYaw;
              this.spectateCamPitch = tPitch;
              this.lastSpectatedBotId = tId;
            } else {
              this.spectateCamPos.lerp(targetEyePos, 1 - Math.exp(-32 * dt));
              let dY = tYaw - this.spectateCamYaw;
              while (dY > Math.PI) dY -= Math.PI * 2;
              while (dY < -Math.PI) dY += Math.PI * 2;
              this.spectateCamYaw += dY * (1 - Math.exp(-28 * dt));
              this.spectateCamPitch += (tPitch - this.spectateCamPitch) * (1 - Math.exp(-28 * dt));
            }
            this.camera.position.copy(this.spectateCamPos);
            this.camera.rotation.set(this.spectateCamPitch, this.spectateCamYaw, 0, 'YXZ');

            // Hide ONLY the spectated teammate's own body model so it never clips!
            for (const b of this.bots) {
              b.rig.root.visible = b.alive && b.id !== tId;
            }
            for (const rp of this.remotePlayers.values()) {
              rp.rig.root.visible = rp.alive && rp.uid !== tId;
            }
            tRigRoot.visible = false;

            const targetSpec = getItem(tWeaponId);
            if (tIsSniperScoped) {
              this.viewModelAnchor.visible = false;
            } else {
              this.viewModelAnchor.visible = true;
              const rig = this.getOrCreateViewModel(tWeaponId);
              this.viewModelCache.forEach((r, id) => {
                r.root.visible = id === tWeaponId;
              });
              this.spectatedRecoilKick = THREE.MathUtils.damp(this.spectatedRecoilKick, 0, 16, dt);
              this.spectatedMuzzleTimer = Math.max(0, this.spectatedMuzzleTimer - dt);
              this.spectatedBoltTimer = Math.max(0, this.spectatedBoltTimer - dt);
              const muzzleOn = entry.kind === 'remote' ? entry.rp.muzzleTimer > 0 : this.spectatedMuzzleTimer > 0;
              rig.muzzleFlash.visible = !targetSpec.model.boltAction && muzzleOn;
              updateWeaponRigEffects(rig, this.titleTime, dt);

              const bobAmt = tSpd > 0.6 ? Math.min(1, tSpd / 6.5) : 0;
              const bobX = Math.sin(tWalkDist * 2.1) * 0.008 * bobAmt;
              const bobY = Math.abs(Math.cos(tWalkDist * 2.1)) * 0.011 * bobAmt;
              const reloadDip =
                tReloadTimer > 0
                  ? Math.sin((1 - tReloadTimer / Math.max(0.01, tReloadDur)) * Math.PI) * 0.19
                  : 0;

              this.viewModelAnchor.position.set(
                rig.hipLocalPos.x + bobX,
                rig.hipLocalPos.y - bobY - reloadDip - this.spectatedRecoilKick * 0.025,
                rig.hipLocalPos.z + this.spectatedRecoilKick * 0.095,
              );
              this.viewModelAnchor.rotation.set(
                this.spectatedRecoilKick * 0.11 - reloadDip * 1.1,
                0,
                tReloadTimer > 0 ? -0.28 : 0,
              );

              if (tReloadTimer > 0) {
                const rpProg = 1 - tReloadTimer / Math.max(0.01, tReloadDur);
                const drop = rpProg < 0.5 ? rpProg * 2 : (1 - rpProg) * 2;
                rig.magMesh.position.y = rig.magRestY - drop * 0.16;
              } else {
                rig.magMesh.position.y = rig.magRestY;
              }

              if (rig.boltMesh) {
                if (targetSpec.model.boltAction) {
                  const activeBolt = this.spectatedBoltTimer > 0;
                  const bp = activeBolt ? 1 - this.spectatedBoltTimer / 0.45 : 0;
                  const slideBack = activeBolt ? Math.sin(bp * Math.PI) * 0.075 : 0;
                  const liftSpin = activeBolt ? Math.sin(Math.min(1, bp * 1.25) * Math.PI) * 0.62 : 0;
                  rig.boltMesh.position.z = rig.boltRestZ + slideBack;
                  rig.boltMesh.rotation.z = liftSpin;
                } else {
                  rig.boltMesh.position.z = rig.boltRestZ + this.spectatedRecoilKick * 0.045;
                  rig.boltMesh.rotation.z = 0;
                }
              }
              if (rig.pumpMesh) {
                rig.pumpMesh.position.z =
                  rig.pumpRestZ + Math.sin(this.spectatedBoltTimer * Math.PI * 2.2) * 0.075 * (this.spectatedBoltTimer > 0 ? 1 : 0);
              }
            }
          } else {
            // Nobody alive -> overview camera
            this.viewModelAnchor.visible = false;
            this.lastSpectatedBotId = null;
            this.camera.position.set(0, 24, 0);
            this.camera.lookAt(0, 0, 0);
            for (const b of this.bots) b.rig.root.visible = b.alive;
            for (const rp of this.remotePlayers.values()) rp.rig.root.visible = rp.alive;
          }
        }
      } else {
        this.viewModelAnchor.visible = false;
        this.camera.position.set(this.px, Math.max(0.55, this.py + 0.65), this.pz);
        this.camera.rotation.set(-0.32, this.yaw, 0.22);
      }
      return;
    }

    // Freeze Time: player cannot move, jump, crouch, slide, shoot, reload, or plant; looking around and buying is allowed
    if (this.roundPhase === 'buy') {
      this.pvx = 0;
      this.pvz = 0;
      this.pvy = 0;
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      this.fireHeldMouse = false;
      this.fireHeldTouch = false;
      this.fireJustPressed = false;
      this.jumpBufferTimer = 0;
      this.defuseHeld = false;
      this.crouching = false;
      this.sprinting = false;
      this.sliding = false;
      const floorY = sampleFloorHeight(this.px, this.py, this.pz, FPS_CONSTANTS.PLAYER_RADIUS, this.map);
      this.py = floorY;
      this.camera.position.set(this.px, this.py + this.eyeY, this.pz);
      this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      this.camera.updateMatrixWorld();
      this.viewModelAnchor.visible = true;
      return;
    }

    if (this.settings.aimAssist && (this.fireHeldTouch || performance.now() - this.lastLookTouchTime < 420)) {
      this.applyGentleMobileAimAssist(dt);
    }

    let fIn = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
              (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    let rIn = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
              (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    if (Math.hypot(this.touchMoveX, this.touchMoveY) > 0.08) {
      rIn = this.touchMoveX;
      fIn = this.touchMoveY;
    }
    const len = Math.hypot(fIn, rIn);
    if (len > 1) { fIn /= len; rIn /= len; }

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    const wishX = fwdX * fIn + rightX * rIn;
    const wishZ = fwdZ * fIn + rightZ * rIn;

    const isKnife = this.activeSlot === 3;
    const knifeSpec = isKnife ? getKnifeDef(this.cosmetics.equippedKnifeId) : null;
    const spec = isKnife ? getItem('glock18') : getItem(this.getActiveItemId());
    const activeMoveSpeedMult = knifeSpec ? knifeSpec.moveSpeedMult : spec.moveSpeedMult;
    const autoSprint = Math.hypot(this.touchMoveX, this.touchMoveY) > 0.9 && this.touchMoveY > 0.55;
    this.sprinting = !this.crouching && this.scopeZoomLevel === 0 && !this.sliding && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || autoSprint) && fIn > 0.2;

    if (this.slideCooldown > 0) this.slideCooldown = Math.max(0, this.slideCooldown - dt);
    if (this.sliding) {
      this.slideTimer -= dt;
      const drag = Math.exp(-1.55 * dt);
      this.pvx *= drag;
      this.pvz *= drag;
      if (this.slideTimer <= 0 || !this.grounded) this.sliding = false;
    } else {
      const baseSpeed = this.crouching ? FPS_CONSTANTS.CROUCH_SPEED : this.sprinting ? FPS_CONSTANTS.SPRINT_SPEED : FPS_CONSTANTS.WALK_SPEED;
      const targetSpeed = baseSpeed * activeMoveSpeedMult * (this.scopeZoomLevel > 0 ? 0.58 : 1.0);
      const accel = this.grounded ? FPS_CONSTANTS.GROUND_ACCEL : FPS_CONSTANTS.AIR_ACCEL;
      if (len > 0.05) {
        const tx = wishX * targetSpeed;
        const tz = wishZ * targetSpeed;
        const dvx = tx - this.pvx;
        const dvz = tz - this.pvz;
        const dLen = Math.hypot(dvx, dvz);
        const step = accel * dt;
        if (dLen <= step) { this.pvx = tx; this.pvz = tz; }
        else { this.pvx += (dvx / dLen) * step; this.pvz += (dvz / dLen) * step; }
      } else if (this.grounded) {
        const damp = Math.exp(-FPS_CONSTANTS.GROUND_FRICTION * dt);
        this.pvx *= damp;
        this.pvz *= damp;
      }
    }

    if (this.grounded) this.coyoteTimer = FPS_CONSTANTS.COYOTE_TIME;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.pvy = FPS_CONSTANTS.JUMP_VELOCITY;
      if (this.sliding) { this.pvx *= 1.1; this.pvz *= 1.1; this.sliding = false; }
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.audio.playJump();
    }

    const nextX = THREE.MathUtils.clamp(this.px + this.pvx * dt, -this.map.halfSize + 0.65, this.map.halfSize - 0.65);
    const nextZ = THREE.MathUtils.clamp(this.pz + this.pvz * dt, -this.map.halfSize + 0.65, this.map.halfSize - 0.65);
    const pHeight = this.sliding || this.crouching ? FPS_CONSTANTS.CROUCH_HEIGHT : FPS_CONSTANTS.PLAYER_HEIGHT;
    const res = resolveHorizontalCollisions(nextX, this.py, nextZ, FPS_CONSTANTS.PLAYER_RADIUS, pHeight, this.map.solids);
    this.px = res.x;
    this.pz = res.z;

    this.pvy -= FPS_CONSTANTS.GRAVITY * dt;
    this.py += this.pvy * dt;
    const floorH = sampleFloorHeight(this.px, this.py, this.pz, FPS_CONSTANTS.PLAYER_RADIUS, this.map);
    if (this.py <= floorH && this.pvy <= 0) {
      if (!this.grounded && this.pvy < -7.5) this.audio.playLand(this.pvy < -12);
      this.py = floorH;
      this.pvy = 0;
      this.grounded = true;
    } else if (this.grounded && this.py - floorH < 0.45 && this.pvy <= 0) {
      this.py = floorH;
    } else if (this.py > floorH + 0.08) {
      this.grounded = false;
    }

    const targetEye = this.sliding ? FPS_CONSTANTS.SLIDE_EYE_HEIGHT : this.crouching ? FPS_CONSTANTS.CROUCH_EYE_HEIGHT : FPS_CONSTANTS.EYE_HEIGHT;
    this.eyeY = THREE.MathUtils.damp(this.eyeY, targetEye, 16, dt);

    if (this.recoilPitchRecover > 0) this.recoilPitchRecover = Math.max(0, this.recoilPitchRecover - dt * 0.24);
    this.recoilAccum = Math.max(0, this.recoilAccum - dt * 2.6);

    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.muzzleTimer = Math.max(0, this.muzzleTimer - dt);
    this.dualLeftMuzzleTimer = Math.max(0, this.dualLeftMuzzleTimer - dt);
    this.pumpTimer = Math.max(0, this.pumpTimer - dt);
    this.hammerAnim = Math.max(0, this.hammerAnim - dt * 11);
    this.triggerAnim = Math.max(0, this.triggerAnim - dt * 14);
    this.switchAnim = Math.max(0, this.switchAnim - dt * 4.8);
    this.inspectTimer = Math.max(0, this.inspectTimer - dt);
    this.dragonJawTimer = Math.max(0, this.dragonJawTimer - dt);
    this.meleeAnimTimer = Math.max(0, this.meleeAnimTimer - dt);

    if (this.reloading && !isKnife) {
      this.reloadTimer -= dt;
      const prog = THREE.MathUtils.clamp(1 - this.reloadTimer / Math.max(0.01, this.reloadDuration), 0, 1);
      const id = this.getActiveItemId();
      const st = this.ensureStock(id);

      if (this.reloadArchetype === 'shotgun' && this.reloadMythicTheme === 'none') {
        const sched = getShotgunShellSchedule(this.reloadShellsToLoad);
        while (
          this.reloadShellsLoaded < this.reloadShellsToLoad &&
          prog >= sched.shellInsertAt(this.reloadShellsLoaded)
        ) {
          this.reloadShellsLoaded += 1;
          if (st.reserve > 0 && st.mag < spec.magSize) {
            st.mag += 1;
            st.reserve -= 1;
          }
          this.audio.playShellInsert(0.08);
          this.emitHud(true);
        }
        if (!this.reloadSlidePlayed && prog >= sched.pumpStart + 0.04) {
          this.reloadSlidePlayed = true;
          this.audio.playPumpRack(0, 0.9, 0.06);
        }
      } else {
        const timings = getReloadTimings(this.reloadArchetype, this.reloadMythicTheme);
        if (!this.reloadMagOutPlayed && prog >= timings.magOutAt) {
          this.reloadMagOutPlayed = true;
          if (this.reloadMythicTheme === 'none') {
            this.audio.playMagOut(0.08);
          }
        }
        if (this.reloadArchetype === 'revolver' && !this.reloadRevSpinPlayed && prog >= 0.24) {
          this.reloadRevSpinPlayed = true;
          this.audio.playRevolverSpin(0.06);
        }
        if (!this.reloadMagInPlayed && prog >= timings.magInAt) {
          this.reloadMagInPlayed = true;
          if (this.reloadMythicTheme === 'none') {
            if (this.reloadArchetype === 'revolver') this.audio.playShellInsert(0.06);
            else this.audio.playMagIn(0.08);
          }
          // Ammo updates ONLY when the magazine is actually inserted!
          if (!this.reloadAmmoInserted) {
            this.reloadAmmoInserted = true;
            const take = Math.min(spec.magSize - st.mag, st.reserve);
            st.mag += take;
            st.reserve -= take;
            this.emitHud(true);
          }
        }
        if (!this.reloadSlapPlayed && prog >= timings.slapAt) {
          this.reloadSlapPlayed = true;
          if (this.reloadMythicTheme === 'none' && this.reloadArchetype !== 'revolver' && this.reloadArchetype !== 'dual') {
            this.audio.playMagSlap(0.08);
          }
        }
        if (!this.reloadSlidePlayed && prog >= timings.rackAt) {
          this.reloadSlidePlayed = true;
          if (this.reloadArchetype === 'sniper') {
            this.audio.playBoltCycle(0, 0.85, 0.1);
          } else if (this.reloadArchetype === 'revolver') {
            this.audio.playRevolverClose(0.08);
          } else if (this.reloadArchetype === 'rifle' || this.reloadArchetype === 'smg' || this.reloadArchetype === 'mg') {
            this.audio.playChargingHandle(0.08);
          } else {
            this.audio.playSlideRack(0.08);
          }
        }
      }

      if (this.reloadTimer <= 0) {
        if (!this.reloadAmmoInserted && this.reloadArchetype !== 'shotgun') {
          const take = Math.min(spec.magSize - st.mag, st.reserve);
          st.mag += take;
          st.reserve -= take;
        }
        this.cancelReloadAndResetVisuals();
        this.emitHud(true);
      }
    }

    const held = this.fireHeldMouse || this.fireHeldTouch;
    const wantsFire = isKnife
      ? held || this.fireJustPressed
      : spec.auto
        ? held
        : this.fireJustPressed || (this.fireHeldTouch && this.fireCooldown <= 0);
    // Shotguns can interrupt shell-by-shell reload to fire immediately once at least 1 shell is loaded!
    if (
      wantsFire &&
      this.fireCooldown <= 0 &&
      this.reloading &&
      this.reloadArchetype === 'shotgun' &&
      this.roundPhase === 'live'
    ) {
      const sgStock = this.ensureStock(spec.id);
      if (sgStock.mag > 0) {
        this.cancelReloadAndResetVisuals();
      }
    }
    if (wantsFire && this.fireCooldown <= 0 && !this.reloading && this.roundPhase === 'live') {
      if (isKnife) {
        this.firePlayerKnife(false);
      } else if (spec.subType === 'grenade' && spec.grenadeKind) {
        this.throwPlayerGrenade();
      } else {
        const st = this.ensureStock(spec.id);
        if (st.mag > 0) this.firePlayerWeapon(spec);
        else if (st.reserve > 0) this.triggerReload();
        else if (this.emptyClickCooldown <= 0) {
          this.audio.playEmptyClick();
          this.emptyClickCooldown = 0.28;
        }
      }
    }
    this.fireJustPressed = false;

    // ADS blend + exact FOV interpolation
    const adsTarget = !isKnife && this.scopeZoomLevel > 0 ? 1 : 0;
    this.adsBlend = THREE.MathUtils.damp(this.adsBlend, adsTarget, 26, dt);
    const baseFov = this.sliding ? FPS_CONSTANTS.SLIDE_FOV : this.sprinting ? FPS_CONSTANTS.SPRINT_FOV : FPS_CONSTANTS.DEFAULT_FOV;
    const targetZoomFov = this.scopeZoomLevel === 2 ? Math.max(12, spec.adsFov * 0.56) : spec.adsFov;
    const targetFov = THREE.MathUtils.lerp(baseFov, targetZoomFov, this.adsBlend);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 16, dt);
      this.camera.updateProjectionMatrix();
    }

    // Exponentially decay reconciliation offset so local player correction is silky smooth (zero snapping)
    const reconDecay = Math.exp(-12 * dt);
    this.reconOffsetX *= reconDecay;
    this.reconOffsetY *= reconDecay;
    this.reconOffsetZ *= reconDecay;
    if (Math.abs(this.reconOffsetX) < 0.002) this.reconOffsetX = 0;
    if (Math.abs(this.reconOffsetY) < 0.002) this.reconOffsetY = 0;
    if (Math.abs(this.reconOffsetZ) < 0.002) this.reconOffsetZ = 0;

    const shakeAmt = this.screenShake * (this.screenShake > 0.65 ? 0.048 : 0.022);
    this.camera.position.set(
      this.px + this.reconOffsetX + (Math.random() - 0.5) * shakeAmt * 2.2,
      this.py + this.eyeY + this.reconOffsetY + (Math.random() - 0.5) * shakeAmt * 1.6,
      this.pz + this.reconOffsetZ + (Math.random() - 0.5) * shakeAmt * 2.2,
    );
    this.camera.rotation.set(
      THREE.MathUtils.clamp(this.pitch + this.recoilPitchRecover + (Math.random() - 0.5) * shakeAmt, -1.45, 1.45),
      this.yaw + (Math.random() - 0.5) * shakeAmt,
      this.sliding ? -0.06 : -rIn * 0.012,
    );

    // Ensure world matrices are fresh BEFORE firing raycasts or placing viewmodels!
    this.camera.updateMatrixWorld();

    // Hide 3D model when inside full-screen telescopic sniper scope overlay
    this.viewModelAnchor.visible = !(!isKnife && spec.hasScopeOverlay && this.adsBlend > 0.65);
    const hSpeed = Math.hypot(this.pvx, this.pvz);
    if (this.grounded && hSpeed > 0.8 && !this.sliding) {
      this.walkBob += hSpeed * dt * 1.45;
      const stepIdx = Math.floor(this.walkBob / Math.PI);
      if (stepIdx !== this.lastStepIdx) {
        this.lastStepIdx = stepIdx;
        this.audio.playFootstep(this.sprinting, stepIdx % 2 === 0 ? -0.18 : 0.18);
        if (this.sprinting) this.reportSound(this.px, this.py, this.pz, 14, 'blue');
      }
    }
  }

  private firePlayerWeapon(spec: ArsenalItem): void {
    const st = this.ensureStock(spec.id);
    st.mag -= 1;
    this.fireCooldown = 1 / spec.fireRate;
    this.shotsFired += spec.pellets;
    this.profile.shotsFired += spec.pellets;
    this.inspectTimer = 0;

    // Capture exact first-shot status BEFORE mutating recoil or random yaw kick so bullet hits exact crosshair center dot
    const isFirstShot = this.recoilAccum < 0.08 && spec.subType !== 'shotgun';
    const prevRecoilAccum = this.recoilAccum;
    const yawKick = (Math.random() - 0.5) * spec.recoilYaw * (1 + Math.min(1, prevRecoilAccum + 0.24) * 0.7) * 2;
    this.recoilKick = Math.min(1, this.recoilKick + spec.kickBack * 4.5);
    this.recoilPitchRecover = Math.min(0.22, this.recoilPitchRecover + spec.recoilPitch);
    this.recoilAccum = Math.min(1, this.recoilAccum + 0.24);
    this.screenShake = Math.min(1, this.screenShake + (spec.subType === 'sniper' || spec.subType === 'shotgun' ? 0.55 : 0.16));
    this.hammerAnim = 1;
    this.triggerAnim = 1;
    if (spec.model.pumpAction || spec.model.boltAction) this.pumpTimer = 0.45;

    const rig = this.getOrCreateViewModel(spec.id);
    const useLeftDual = Boolean(spec.model.dualWield && rig.dualAltLeft && this.dualLeftTurn);
    if (spec.model.dualWield && rig.dualAltLeft) {
      this.dualLeftTurn = !this.dualLeftTurn;
    }

    if (spec.model.revolver && rig.cylinderMesh) {
      rig.cylinderMesh.rotation.z += (Math.PI * 2) / 8;
    }

    let activeMuzzleObj = rig.muzzlePoint;
    let activeEjectObj = rig.ejectPoint;
    if (useLeftDual && rig.dualAltLeft) {
      this.dualLeftMuzzleTimer = 0.055;
      this.dualLeftRecoil = Math.min(1, this.dualLeftRecoil + 0.95);
      rig.dualAltLeft.muzzleFlash.visible = true;
      rig.dualAltLeft.muzzleFlash.material.rotation = Math.random() * Math.PI * 2;
      activeMuzzleObj = rig.dualAltLeft.muzzlePoint;
      activeEjectObj = rig.dualAltLeft.ejectPoint;
    } else {
      this.muzzleTimer = 0.055;
      rig.muzzleFlash.visible = true;
      rig.muzzleFlash.material.rotation = Math.random() * Math.PI * 2;
    }
    const activeEqSkin = getEquippedSkinForTarget(spec.id, this.cosmetics);
    const isEmberDragonM4 = spec.id === 'm4a1s' && activeEqSkin?.id === 'm4a1s_ember_dragon';
    if (isEmberDragonM4) {
      this.dragonJawTimer = 0.22;
    }
    this.audio.playShoot(spec, 1, useLeftDual ? -0.14 : spec.model.dualWield ? 0.14 : 0, activeEqSkin);
    this.reportSound(this.px, this.py + this.eyeY, this.pz, spec.id === 'm4a1s' || spec.id === 'usps' ? 18 : 36, 'blue');

    // Brass shell ejection!
    if (spec.subType !== 'taser' && !spec.model.revolver) {
      const ejPos = activeEjectObj.getWorldPosition(_vB);
      this.spawnShell(ejPos.x, ejPos.y, ejPos.z, useLeftDual ? -1 : 1);
    }

    // EXACT sight-aligned ray from camera optical axis (center pixel)!
    this.camera.updateMatrixWorld(true);
    const ox = this.camera.position.x;
    const oy = this.camera.position.y;
    const oz = this.camera.position.z;
    const camDir = this.camera.getWorldDirection(_dir);
    let muzzleX = ox;
    let muzzleY = oy;
    let muzzleZ = oz;
    if (spec.hasScopeOverlay && this.scopeZoomLevel > 0) {
      // Full-screen sniper scope hides viewmodel; start cleanly from barrel line below center axis
      const scopeUp = _vB.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
      muzzleX = ox + camDir.x * 0.85 - scopeUp.x * 0.09;
      muzzleY = oy + camDir.y * 0.85 - scopeUp.y * 0.09;
      muzzleZ = oz + camDir.z * 0.85 - scopeUp.z * 0.09;
    } else {
      const mw = activeMuzzleObj.getWorldPosition(_vA);
      muzzleX = mw.x;
      muzzleY = mw.y;
      muzzleZ = mw.z;
    }

    const moveFactor = Math.min(1, Math.hypot(this.pvx, this.pvz) / FPS_CONSTANTS.SPRINT_SPEED);
    const baseSpread = THREE.MathUtils.lerp(spec.hipSpread, spec.adsSpread, this.adsBlend);
    const spreadRad = isFirstShot
      ? 0
      : baseSpread + spec.moveSpread * moveFactor * (1 - this.adsBlend * 0.78) + prevRecoilAccum * spec.recoilYaw * 0.45;

    // Build orthonormal basis around camera exact center ray without allocating
    const right = _vC.crossVectors(camDir, _up).normalize();
    const up = _vD.crossVectors(right, camDir).normalize();

    let anyHit = false;
    let anyHeadshot = false;
    let anyKill = false;
    let totalDamage = 0;

    for (let p = 0; p < spec.pellets; p++) {
      const sx = (Math.random() - 0.5) * spreadRad * 2;
      const sy = (Math.random() - 0.5) * spreadRad * 2;
      const dx = camDir.x + right.x * sx + up.x * sy;
      const dy = camDir.y + right.y * sx + up.y * sy;
      const dz = camDir.z + right.z * sx + up.z * sy;
      const rLen = Math.hypot(dx, dy, dz) || 1;
      const ndx = dx / rLen;
      const ndy = dy / rLen;
      const ndz = dz / rLen;

      const worldHit = rayHitWorldWithNormal(ox, oy, oz, ndx, ndy, ndz, spec.range, this.map.solids);
      let bestDist = worldHit.dist;
      let hitBot: BotEntity | null = null;
      let hitHead = false;

      let hitRemote: RemotePlayerRig | null = null;
      for (const b of this.bots) {
        if (!b.alive || (b.team === (this.onlineActive ? this.onlineMyTeam : 'blue') && !this.onlineFriendlyFire)) continue;
        const h = rayHitTarget(ox, oy, oz, ndx, ndy, ndz, b.x, b.y, b.z, bestDist);
        if (h && h.dist < bestDist) {
          bestDist = h.dist;
          hitBot = b;
          hitRemote = null;
          hitHead = h.headshot;
        }
      }
      if (this.onlineActive) {
        for (const rp of this.remotePlayers.values()) {
          if (!rp.alive) continue;
          if (rp.team === this.onlineMyTeam && !this.onlineFriendlyFire) continue;
          const h = rayHitTarget(ox, oy, oz, ndx, ndy, ndz, rp.x, rp.y, rp.z, bestDist);
          if (h && h.dist < bestDist) {
            bestDist = h.dist;
            hitBot = null;
            hitRemote = rp;
            hitHead = h.headshot;
          }
        }
      }

      const endX = ox + ndx * bestDist;
      const endY = oy + ndy * bestDist;
      const endZ = oz + ndz * bestDist;
      const eqSkin = getEquippedSkinForTarget(spec.id, this.cosmetics);
      const isMythicShot = eqSkin?.tier === 'mythic';
      const tracerCol = isMythicShot && eqSkin ? getMythicTracerColor(eqSkin) : 0;
      if (isMythicShot) {
        this.spawnTracer(muzzleX, muzzleY, muzzleZ, endX, endY, endZ, tracerCol, 0.15);
      }

      if (this.onlineActive && !this.onlineIsHost) {
        // Clients predict mythic tracer/muzzle/sound locally and send fire input ray to authoritative host ONLY
        this.onOnlineClientFire?.({
          seq: ++this.localInputSeq,
          ox,
          oy,
          oz,
          dx: ndx,
          dy: ndy,
          dz: ndz,
          weaponId: spec.id,
          ts: Date.now(),
        });
        if (bestDist < spec.range - 0.1 && !hitBot && !hitRemote) {
          this.spawnParticles(endX, endY, endZ, isMythicShot ? 5 : 3, isMythicShot ? tracerCol : 0xfff3c4, 3.8);
          if (isMythicShot) {
            this.spawnImpactMark(endX, endY, endZ, worldHit.nx, worldHit.ny, worldHit.nz, tracerCol);
          }
        }
        continue;
      }

      if (this.onlineActive && this.onlineIsHost) {
        this.onOnlineHostShotFx?.({
          fromUid: this.onlineMyUid,
          ox: muzzleX,
          oy: muzzleY,
          oz: muzzleZ,
          ex: endX,
          ey: endY,
          ez: endZ,
          weaponId: spec.id,
          skinId: isMythicShot ? eqSkin?.id ?? null : null,
          nx: worldHit.nx,
          ny: worldHit.ny,
          nz: worldHit.nz,
          hitKind: hitBot || hitRemote ? (hitHead ? 'head' : 'body') : bestDist < spec.range - 0.1 ? 'world' : 'none',
          hitTargetUid: hitRemote?.uid,
          ts: Date.now(),
        });
      }

      if (hitBot) {
        anyHit = true;
        if (hitHead) anyHeadshot = true;
        this.shotsHit += 1;
        this.profile.shotsHit += 1;
        const { hpDamage, armorDamage } = computeWeaponDamage(spec.id, hitHead, bestDist, hitBot.armor, hitBot.hasHelmet);
        hitBot.armor = Math.max(0, hitBot.armor - armorDamage);
        totalDamage += hpDamage;
        if (this.damageBot(hitBot, hpDamage, hitHead, spec, this.onlineActive ? this.onlineMyName : 'شما', true)) anyKill = true;
        this.spawnParticles(endX, endY, endZ, hitHead ? 9 : 5, hitHead ? 0xffd54f : 0xff5252, 5.5);
      } else if (hitRemote) {
        anyHit = true;
        if (hitHead) anyHeadshot = true;
        this.shotsHit += 1;
        this.profile.shotsHit += 1;
        const { hpDamage, armorDamage } = computeWeaponDamage(spec.id, hitHead, bestDist, hitRemote.armor, hitRemote.hasHelmet);
        hitRemote.armor = Math.max(0, hitRemote.armor - armorDamage);
        hitRemote.hp = Math.max(0, hitRemote.hp - hpDamage);
        totalDamage += hpDamage;
        const remoteKilled = hitRemote.hp <= 0;
        this.recordRoundStat(
          this.onlineActive ? this.onlineMyUid : 'player',
          this.onlineActive ? this.onlineMyName : 'شما',
          this.onlineActive ? this.onlineMyTeam : 'blue',
          { damage: hpDamage, kills: remoteKilled ? 1 : 0 },
        );
        this.onOnlineHostAudioEvent?.({
          kind: 'hurt',
          targetUid: hitRemote.uid,
          damage: hpDamage,
          ts: Date.now(),
        });
        if (remoteKilled) {
          anyKill = true;
          hitRemote.alive = false;
          hitRemote.deaths += 1;
          hitRemote.primaryId = null;
          hitRemote.armor = 0;
          hitRemote.hasHelmet = false;
          hitRemote.hasDefuseKit = false;
          hitRemote.hasTaser = false;
          hitRemote.grenadeCount = 0;
          hitRemote.activeSlot = 2;
          hitRemote.rig.root.visible = false;
          this.kills += 1;
          if (hitHead) this.headshots += 1;
          this.money = clampMoney(this.money + spec.killReward);
          this.handleBombCarrierDeath(hitRemote.uid, hitRemote.x, hitRemote.y, hitRemote.z);
          const kEv: NetKillFeedEvent = {
            killer: this.onlineMyName,
            victim: hitRemote.name,
            killerUid: this.onlineMyUid,
            victimUid: hitRemote.uid,
            weaponNameFa: spec.shortFa,
            weaponSubType: spec.subType,
            headshot: hitHead,
            ts: Date.now(),
          };
          this.pushKillFeed({
            killer: kEv.killer,
            victim: kEv.victim,
            weaponNameFa: kEv.weaponNameFa,
            weaponSubType: kEv.weaponSubType as KillFeedEntry['weaponSubType'],
            headshot: kEv.headshot,
            isPlayerKiller: true,
            isPlayerVictim: false,
          });
          this.onOnlineHostKillEvent?.(kEv);
        }
        this.spawnParticles(endX, endY, endZ, hitHead ? 9 : 5, hitHead ? 0xffd54f : 0xff5252, 5.5);
      } else if (bestDist < spec.range - 0.1) {
        this.spawnParticles(endX, endY, endZ, isMythicShot ? 5 : 3, isMythicShot ? tracerCol : 0xfff3c4, 3.8);
        if (isMythicShot) {
          this.spawnImpactMark(endX, endY, endZ, worldHit.nx, worldHit.ny, worldHit.nz, tracerCol);
        }
      }
    }

    // Apply random horizontal recoil kick AFTER raycasting so shot 1 lands dead-center
    this.yaw += yawKick;

    if (anyHit) {
      this.hitMarkerTimer = 0.15;
      this.hitMarkerHeadshot = anyHeadshot;
      this.hitMarkerKill = anyKill;
      this.hitMarkerSeq += 1;
      this.damageNumberText = `${totalDamage}`;
      this.damageNumberHeadshot = anyHeadshot;
      this.damageNumberTimer = 0.55;
      this.damageNumberSeq += 1;
      this.audio.playHitMarker(anyHeadshot, anyKill);
    }

    if (st.mag === 0 && st.reserve > 0 && !this.reloading && spec.subType !== 'taser') {
      this.triggerReload();
    }
    this.emitHud(true);
  }

  private firePlayerKnife(heavy: boolean): void {
    const knife = getKnifeDef(this.cosmetics.equippedKnifeId);
    this.fireCooldown = heavy ? knife.stabCooldown : knife.slashCooldown;
    this.meleeAnimDuration = heavy ? 0.34 : 0.24;
    this.meleeAnimTimer = this.meleeAnimDuration;
    this.meleeAnimHeavy = heavy;
    this.inspectTimer = 0;
    const knifeSkin = getEquippedSkinForTarget(knife.id, this.cosmetics);
    if (knifeSkin?.id === 'knife_karambit_galaxy' || knifeSkin?.tier === 'mythic') {
      this.audio.playGalaxyKnifeSlash(heavy);
    } else {
      this.audio.playKnifeSlash(heavy);
    }

    this.camera.updateMatrixWorld();
    const ox = this.camera.position.x;
    const oy = this.camera.position.y;
    const oz = this.camera.position.z;
    const camDir = this.camera.getWorldDirection(_dir);

    if (this.onlineActive && !this.onlineIsHost) {
      this.onOnlineClientMelee?.({
        ox,
        oy,
        oz,
        dx: camDir.x,
        dy: camDir.y,
        dz: camDir.z,
        ts: Date.now(),
      });
      this.emitHud(true);
      return;
    }

    const worldDist = rayHitWorldDistance(ox, oy, oz, camDir.x, camDir.y, camDir.z, knife.range, this.map.solids);
    let bestDist = worldDist;
    let hitBot: BotEntity | null = null;
    let hitHead = false;

    for (const b of this.bots) {
      if (!b.alive || b.team === 'blue') continue;
      const h = rayHitTarget(ox, oy, oz, camDir.x, camDir.y, camDir.z, b.x, b.y, b.z, bestDist);
      if (h && h.dist < bestDist) {
        bestDist = h.dist;
        hitBot = b;
        hitHead = h.headshot;
      }
    }

    const endX = ox + camDir.x * bestDist;
    const endY = oy + camDir.y * bestDist;
    const endZ = oz + camDir.z * bestDist;

    if (hitBot) {
      const bFwdX = -Math.sin(hitBot.yaw);
      const bFwdZ = -Math.cos(hitBot.yaw);
      const backstabDot = camDir.x * bFwdX + camDir.z * bFwdZ;
      const isBackstab = backstabDot > 0.35;
      const dmg = heavy ? (isBackstab ? knife.backstabDamage : knife.stabDamage) : knife.slashDamage;

      const knifeSpec = {
        ...getItem('glock18'),
        id: knife.id,
        subType: 'knife',
        nameFa: knife.nameFa,
        shortFa: knife.shortFa,
        killReward: 1500,
      } as ArsenalItem;

      const killed = this.damageBot(hitBot, dmg, hitHead || isBackstab, knifeSpec, 'شما', true);
      this.audio.playKnifeHit(true);
      this.spawnParticles(endX, endY, endZ, isBackstab ? 12 : 7, isBackstab ? 0xffd54f : 0xff5252, 5.2);
      this.hitMarkerTimer = 0.15;
      this.hitMarkerHeadshot = isBackstab || hitHead;
      this.hitMarkerKill = killed;
      this.hitMarkerSeq += 1;
      this.damageNumberText = isBackstab ? `پشت‌خنجر ${dmg}` : `${dmg}`;
      this.damageNumberHeadshot = isBackstab;
      this.damageNumberTimer = 0.65;
      this.damageNumberSeq += 1;
      this.audio.playHitMarker(isBackstab, killed);
    } else if (bestDist < knife.range - 0.05) {
      // Metallic spark shower against walls/crates
      this.audio.playKnifeHit(false);
      this.spawnParticles(endX, endY, endZ, 8, 0xffd54f, 6.2);
    }
    this.emitHud(true);
  }

  private spawnGrenadeProjectile(
    kind: 'he' | 'flash' | 'smoke' | 'molotov' | 'incendiary',
    ownerTeam: TeamId,
    _ownerName: string,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
  ): void {
    const mesh = new THREE.Mesh(this.sharedGrenadeGeo, this.sharedGrenadeMats[kind]);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.grenadesInFlight.push({
      id: this.grenadeSeq++,
      kind,
      ownerIsPlayer: false,
      ownerTeam,
      x, y, z,
      vx, vy, vz,
      fuse: kind === 'molotov' || kind === 'incendiary' ? 1.8 : 1.55,
      mesh,
    });
  }

  private throwPlayerGrenade(): void {
    const idx = Math.min(this.activeGrenadeIdx, this.grenades.length - 1);
    const g = this.grenades[idx];
    if (!g) return;
    this.grenades.splice(idx, 1);
    if (this.activeGrenadeIdx >= this.grenades.length) this.activeGrenadeIdx = Math.max(0, this.grenades.length - 1);

    const dir = this.camera.getWorldDirection(_dir);
    if (this.onlineActive && !this.onlineIsHost) {
      const normalizedKind: 'he' | 'flash' | 'smoke' | 'molotov' =
        g.kind === 'incendiary' ? 'molotov' : g.kind === 'decoy' ? 'flash' : g.kind;
      this.onOnlineClientGrenade?.({
        kind: normalizedKind,
        ox: this.px + dir.x * 0.6,
        oy: this.py + this.eyeY + dir.y * 0.4,
        oz: this.pz + dir.z * 0.6,
        dx: dir.x,
        dy: dir.y,
        dz: dir.z,
        ts: Date.now(),
      });
      this.audio.playSwitch();
      if (this.grenades.length === 0) this.activeSlot = this.primaryId ? 1 : 2;
      this.applyActiveViewModelVisibility();
      this.emitHud(true);
      return;
    }

    const mesh = new THREE.Mesh(this.sharedGrenadeGeo, this.sharedGrenadeMats[g.kind]);
    mesh.position.set(this.px + dir.x * 0.6, this.py + this.eyeY + dir.y * 0.4, this.pz + dir.z * 0.6);
    this.scene.add(mesh);

    this.grenadesInFlight.push({
      id: this.grenadeSeq++,
      kind: g.kind,
      ownerIsPlayer: true,
      ownerTeam: this.onlineActive ? this.onlineMyTeam : 'blue',
      x: mesh.position.x, y: mesh.position.y, z: mesh.position.z,
      vx: dir.x * 16.5 + this.pvx * 0.25,
      vy: dir.y * 15.0 + 4.2,
      vz: dir.z * 16.5 + this.pvz * 0.25,
      fuse: g.kind === 'molotov' || g.kind === 'incendiary' ? 1.8 : 1.55,
      mesh,
    });
    this.audio.playSwitch();

    if (this.grenades.length === 0) {
      this.activeSlot = this.primaryId ? 1 : 2;
    }
    this.applyActiveViewModelVisibility();
    this.emitHud(true);
  }

  private updateGrenades(dt: number): void {
    for (let i = this.grenadesInFlight.length - 1; i >= 0; i--) {
      const g = this.grenadesInFlight[i];
      g.fuse -= dt;
      g.vy -= 18 * dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.z += g.vz * dt;
      g.mesh.rotation.x += dt * 7;
      g.mesh.rotation.z += dt * 5;

      const fl = sampleFloorHeight(g.x, g.y, g.z, 0.2, this.map);
      if (g.y < fl + 0.14) {
        g.y = fl + 0.14;
        g.vy = -g.vy * 0.42;
        g.vx *= 0.72;
        g.vz *= 0.72;
        if (g.kind === 'molotov' || g.kind === 'incendiary') g.fuse = 0;
      }
      g.mesh.position.set(g.x, g.y, g.z);

      if (g.fuse <= 0) {
        this.detonateGrenade(g);
        this.scene.remove(g.mesh);
        this.grenadesInFlight.splice(i, 1);
      }
    }
  }

  private detonateGrenade(g: ThrownGrenade): void {
    this.audio.playGrenade(g.kind);
    if (g.kind === 'he') {
      this.spawnParticles(g.x, g.y + 0.4, g.z, 24, 0xff7043, 10);
      this.spawnParticles(g.x, g.y + 0.6, g.z, 12, 0xffd54f, 7);
      const spec = getItem('he_grenade');
      for (const b of this.bots) {
        if (!b.alive) continue;
        const d = Math.hypot(b.x - g.x, b.y - g.y, b.z - g.z);
        if (d < 8.0) {
          const dmg = Math.round(92 * (1 - d / 8.5));
          this.damageBot(b, dmg, false, spec, g.ownerIsPlayer ? 'شما' : 'نارنجک', g.ownerIsPlayer);
        }
      }
    } else if (g.kind === 'flash') {
      this.spawnParticles(g.x, g.y + 0.3, g.z, 18, 0xffffff, 8);
      for (const b of this.bots) {
        if (!b.alive) continue;
        if (Math.hypot(b.x - g.x, b.z - g.z) < 16 && hasLineOfSight(g.x, g.y + 0.3, g.z, b.x, b.y + 1.4, b.z, this.map.solids)) {
          b.blindTimer = 2.6;
        }
      }
      const pd = Math.hypot(this.px - g.x, this.pz - g.z);
      if (pd < 18 && hasLineOfSight(g.x, g.y + 0.3, g.z, this.px, this.py + this.eyeY, this.pz, this.map.solids)) {
        this.flashBlind = Math.min(1, 0.95 * (1 - pd / 22));
      }
    } else if (g.kind === 'smoke') {
      const useFireSmoke =
        g.ownerIsPlayer &&
        this.fireSmokeMat &&
        getEquippedSkinForTarget('smoke', this.cosmetics)?.id === 'smoke_fire';
      const m = new THREE.Mesh(this.sharedSmokeGeo, useFireSmoke ? this.fireSmokeMat! : this.sharedSmokeMat);
      m.position.set(g.x, g.y + 1.8, g.z);
      this.scene.add(m);
      this.activeHazards.push({ kind: 'smoke', x: g.x, y: g.y, z: g.z, radius: 4.0, life: 9.0, pulseTimer: 0, ownerTeam: g.ownerTeam, mesh: m });
    } else if (g.kind === 'molotov' || g.kind === 'incendiary') {
      const m = new THREE.Mesh(this.sharedFireGeo, this.sharedFireMat);
      m.position.set(g.x, g.y + 0.12, g.z);
      this.scene.add(m);
      this.activeHazards.push({ kind: 'fire', x: g.x, y: g.y, z: g.z, radius: 3.2, life: 6.0, pulseTimer: 0, ownerTeam: g.ownerTeam, mesh: m });
    } else if (g.kind === 'decoy') {
      const m = new THREE.Mesh(this.sharedDecoyGeo, this.sharedDecoyMat);
      m.position.set(g.x, g.y + 0.16, g.z);
      this.scene.add(m);
      this.activeHazards.push({ kind: 'decoy', x: g.x, y: g.y, z: g.z, radius: 1.0, life: 8.0, pulseTimer: 0.3, ownerTeam: g.ownerTeam, mesh: m });
    }
  }

  private updateHazards(dt: number): void {
    for (let i = this.activeHazards.length - 1; i >= 0; i--) {
      const h = this.activeHazards[i];
      h.life -= dt;
      if (h.life <= 0) {
        this.scene.remove(h.mesh);
        this.activeHazards.splice(i, 1);
        continue;
      }
      if (h.kind === 'fire') {
        h.pulseTimer -= dt;
        if (h.pulseTimer <= 0) {
          h.pulseTimer = 0.4;
          this.spawnParticles(h.x + (Math.random() - 0.5) * 3.8, h.y + 0.25, h.z + (Math.random() - 0.5) * 3.8, 3, 0xff9f43, 3.2);
          const fireSpec = getItem('molotov');
          for (const b of this.bots) {
            if (b.alive && Math.hypot(b.x - h.x, b.z - h.z) < h.radius) {
              this.damageBot(b, 14, false, fireSpec, 'آتش', h.ownerTeam === 'blue');
            }
          }
        }
      } else if (h.kind === 'decoy') {
        h.pulseTimer -= dt;
        if (h.pulseTimer <= 0) {
          h.pulseTimer = 0.42 + Math.random() * 0.45;
          const decoyPan = computeStereoPan(this.px, this.pz, this.yaw, h.x, h.z);
          this.audio.playShoot(getItem('ak47'), 0.24, decoyPan);
        }
      }
    }
  }

  private isBlockedBySmoke(ax: number, az: number, bx: number, bz: number): boolean {
    for (const h of this.activeHazards) {
      if (h.kind !== 'smoke') continue;
      if (Math.hypot(ax - h.x, az - h.z) < h.radius * 0.9 || Math.hypot(bx - h.x, bz - h.z) < h.radius * 0.9) {
        return true;
      }
    }
    return false;
  }

  private damageBot(
    bot: BotEntity,
    dmg: number,
    headshot: boolean,
    spec: ArsenalItem,
    killerName: string,
    killerIsPlayer: boolean,
    killerBot?: BotEntity,
  ): boolean {
    if (!bot.alive) return false;
    bot.hp -= dmg;
    if (killerIsPlayer) {
      this.recordRoundStat(
        this.onlineActive ? this.onlineMyUid : 'player',
        this.onlineActive ? this.onlineMyName : 'شما',
        this.onlineActive ? this.onlineMyTeam : 'blue',
        { damage: Math.max(0, dmg) },
      );
    } else if (killerBot) {
      this.recordRoundStat(killerBot.id, killerBot.nameFa, killerBot.team, { damage: Math.max(0, dmg) });
    }
    bot.flashTimer = 0.08;
    bot.hitReact = 1.0;
    bot.spottedTimer = 3.2;
    bot.rig.hpBarBg.visible = true;
    const pct = Math.max(0.01, bot.hp / 100);
    bot.rig.hpBarFill.scale.x = pct;
    bot.rig.hpBarFill.position.x = -(1 - pct) * 0.49;

    if (bot.hp <= 0) {
      bot.alive = false;
      bot.deaths += 1;
      bot.koTimer = BOT_KO_DURATION;
      bot.deathVariant = (Math.floor(Math.random() * 3) as BotDeathVariant);
      bot.rig.hpBarBg.visible = false;
      bot.rig.gunFlash.visible = false;
      // Dying loses weapons and armor (bot money is always preserved)
      bot.armor = 0;
      bot.hasHelmet = false;
      bot.hasDefuseKit = false;
      bot.grenades = [];
      bot.weaponId = bot.team === this.bomberTeam ? 'glock18' : 'usps';
      bot.ammoInMag = getItem(bot.weaponId).magSize;
      this.handleBombCarrierDeath(bot.id, bot.x, bot.y, bot.z);
      this.spawnParticles(bot.x, bot.y + 1.1, bot.z, 14, headshot ? 0xffd54f : 0xff5252, 6.8);
      this.spawnCartoonBurst(bot.x, bot.y + 1.18, bot.z, headshot);

      if (killerIsPlayer) {
        this.kills += 1;
        this.roundKillStreak += 1;
        this.recordRoundStat(
          this.onlineActive ? this.onlineMyUid : 'player',
          this.onlineActive ? this.onlineMyName : 'شما',
          this.onlineActive ? this.onlineMyTeam : 'blue',
          { kills: 1 },
        );
        this.money = clampMoney(this.money + spec.killReward);
        this.profile.kills += 1;
        this.profile.moneyEarned += spec.killReward;
        this.profile.killsByWeapon[spec.id] = (this.profile.killsByWeapon[spec.id] ?? 0) + 1;
        if (headshot) { this.headshots += 1; this.profile.headshots += 1; }

        this.onMissionEvent?.('kills', 1);
        if (headshot) this.onMissionEvent?.('headshots', 1);
        if (spec.subType === 'knife' || spec.subType === 'pistol') {
          this.onMissionEvent?.('melee_pistol_kills', 1);
        }

        const killTargetId = spec.subType === 'knife' ? this.cosmetics.equippedKnifeId : spec.id;
        const killSkin = getEquippedSkinForTarget(killTargetId, this.cosmetics);
        if (killSkin?.killEffect) {
          this.spawnSkinKillEffect(bot.x, bot.y + 1.15, bot.z, killSkin.killEffect);
        }

        this.lastKillSeq += 1;
        this.lastKillTimer = 2.2;
        this.lastKillBanner = {
          victim: bot.nameFa,
          weaponNameFa: spec.shortFa,
          weaponSubType: spec.subType,
          headshot,
          streak: this.roundKillStreak,
          seq: this.lastKillSeq,
        };

        const streakText = getStreakBannerText(this.roundKillStreak);
        if (streakText) {
          this.streakSeq += 1;
          this.streakTimer = 2.4;
          this.streakBanner = { textFa: streakText, count: this.roundKillStreak, seq: this.streakSeq };
          this.audio.playStreak(this.roundKillStreak);
        }
      } else if (killerBot) {
        killerBot.kills += 1;
        this.recordRoundStat(killerBot.id, killerBot.nameFa, killerBot.team, { kills: 1 });
        killerBot.money = clampMoney(killerBot.money + spec.killReward);
        if (headshot) killerBot.headshots += 1;
      }

      this.pushKillFeed({
        killer: killerName,
        victim: bot.nameFa,
        weaponNameFa: spec.shortFa,
        weaponSubType: spec.subType,
        headshot,
        isPlayerKiller: killerIsPlayer,
        isPlayerVictim: false,
      });
      return true;
    }
    return false;
  }

  private damagePlayer(rawDmg: number, attacker: BotEntity, headshot: boolean): void {
    if (!this.alive || this.roundPhase !== 'live') return;
    const { hpDamage, armorDamage } = computeWeaponDamage(attacker.weaponId, headshot, Math.hypot(attacker.x - this.px, attacker.z - this.pz), this.armor, this.hasHelmet);
    const dmg = Math.min(rawDmg, hpDamage);
    this.armor = Math.max(0, this.armor - armorDamage);
    this.hp = Math.max(0, this.hp - dmg);
    this.damageFlash = 0.85;
    this.screenShake = Math.min(1, this.screenShake + 0.3);
    this.audio.playHurt();

    if (this.hp <= 0) {
      this.handlePlayerDeath();
      this.handleBombCarrierDeath('player', this.px, this.py, this.pz);
      attacker.kills += 1;
      if (headshot) attacker.headshots += 1;
      const aSpec = getItem(attacker.weaponId);
      this.pushKillFeed({
        killer: attacker.nameFa,
        victim: 'شما',
        weaponNameFa: aSpec.shortFa,
        weaponSubType: aSpec.subType,
        headshot,
        isPlayerKiller: false,
        isPlayerVictim: true,
      });
    }
    this.emitHud(true);
  }

  private pushKillFeed(entry: Omit<KillFeedEntry, 'id' | 'timestamp'>): void {
    this.killFeed.unshift({ ...entry, id: this.killFeedSeq++, timestamp: Date.now() });
    if (this.killFeed.length > 5) this.killFeed.pop();
  }

  private updateBots(dt: number): void {
    const diff = this.settings.difficulty;
    const cfg = BOT_DIFFICULTY_CONFIG[diff];
    this.teamLastSeen.blue.timer = Math.max(0, this.teamLastSeen.blue.timer - dt);
    this.teamLastSeen.red.timer = Math.max(0, this.teamLastSeen.red.timer - dt);

    const followPathToward = (b: BotEntity, speed: number): void => {
      if (b.path.length === 0) {
        const curWp = this.map.waypoints[nearestWaypointId(this.map.waypoints, b.x, b.y, b.z)] ?? this.map.waypoints[0];
        const nextId = curWp.neighbors[Math.floor(Math.random() * curWp.neighbors.length)] ?? 0;
        b.path = [nextId];
      }
      // Skip intermediate waypoint if bot already has a clear straight line to the next one
      while (b.path.length > 1) {
        const skipCand = this.map.waypoints.find((w) => w.id === b.path[1]);
        if (
          skipCand &&
          Math.abs(skipCand.y - b.y) <= 0.65 &&
          isSegmentClear(b.x, b.z, skipCand.x, skipCand.z, b.y, 0.56, this.map.solids)
        ) {
          b.path.shift();
        } else {
          break;
        }
      }
      const nextWp = this.map.waypoints.find((w) => w.id === b.path[0]) ?? this.map.waypoints[0];
      const dx = nextWp.x - b.x;
      const dz = nextWp.z - b.z;
      const d = Math.hypot(dx, dz);
      if (d < 2.1) {
        b.waypointId = nextWp.id;
        b.path.shift();
        if (b.path.length === 0) {
          const nextId = nextWp.neighbors[Math.floor(Math.random() * nextWp.neighbors.length)] ?? nextWp.id;
          b.path = [nextId];
        }
      } else {
        const nx = dx / d;
        const nz = dz / d;
        const steer = computeObstacleAvoidanceSteer(
          b.x,
          b.y,
          b.z,
          nx,
          nz,
          this.map.solids,
          FPS_CONSTANTS.BOT_RADIUS + 0.14,
        );
        b.vx = steer.steerX * speed;
        b.vz = steer.steerZ * speed;
        const dYaw = normalizeAngle(Math.atan2(-steer.steerX, -steer.steerZ) - b.yaw);
        b.yaw += dYaw * Math.min(1, dt * 7.2);
      }
    };

    for (const b of this.bots) {
      if (!b.alive) {
        if (b.koTimer > 0) {
          b.koTimer -= dt;
          const t = Math.min(1, 1 - b.koTimer / BOT_KO_DURATION);
          b.rig.applyAnim({
            horizSpeed: 0, strafeRatio: 0, forwardRatio: 0, walkDist: b.walkDist,
            time: this.titleTime, crouching: false, airborne: false,
            aiming: false, aimPitch: 0, reloadProgress: 0, hitReact: 0,
            dead: true, deathProgress: t, deathVariant: b.deathVariant,
            dt,
            shooting: false,
          });
          if (b.koTimer <= 0) {
            b.rig.root.visible = false;
            b.rig.bodyPivot.rotation.set(0, b.yaw, 0);
            b.rig.bodyPivot.position.set(0, 0, 0);
          }
        }
        continue;
      }

      b.hitReact = Math.max(0, b.hitReact - dt * 5.2);
      b.blindTimer = Math.max(0, b.blindTimer - dt);
      b.spottedTimer = Math.max(0, b.spottedTimer - dt);
      b.muzzleTimer = Math.max(0, b.muzzleTimer - dt);
      b.grenadeCooldown = Math.max(0, b.grenadeCooldown - dt);
      b.lastSeenTimer = Math.max(0, b.lastSeenTimer - dt);
      b.coverTimer = Math.max(0, b.coverTimer - dt);
      b.burstPauseTimer = Math.max(0, b.burstPauseTimer - dt);
      b.recoilBloom = Math.max(0, b.recoilBloom - dt * 0.14);
      b.escapeTimer = Math.max(0, b.escapeTimer - dt);
      b.rig.gunFlash.visible = b.muzzleTimer > 0;

      if (b.flashTimer > 0) {
        b.flashTimer -= dt;
        const on = b.flashTimer > 0;
        b.rig.setHitFlash?.(on);
        for (const m of b.rig.flashMeshes) {
          const mat = m.material as THREE.MeshToonMaterial;
          mat.emissive.setHex(on ? 0xffffff : 0x000000);
          mat.emissiveIntensity = on ? 0.85 : 0;
        }
      }

      // Active weapon reload tick (bots reload safely behind cover!)
      if (b.reloadTimer > 0) {
        b.reloadTimer -= dt;
        if (b.reloadTimer <= 0) {
          b.ammoInMag = getItem(b.weaponId).magSize;
          b.burstRemaining = cfg.burstMax;
        }
      }

      // Vision cone + LOS + smoke blocking target acquisition (never sees through walls!)
      let targetDist = b.personality === 'sniper' ? 48 : 34;
      let targetX = 0;
      let targetY = 0;
      let targetZ = 0;
      let targetIsPlayer = false;
      let targetBot: BotEntity | null = null;

      if (b.blindTimer <= 0) {
        if (b.team === 'red' && this.alive) {
          const dp = Math.hypot(this.px - b.x, this.pz - b.z);
          if (
            dp < targetDist &&
            isInVisionCone(b.x, b.z, b.yaw, this.px, this.pz, cfg.fovRad) &&
            !this.isBlockedBySmoke(b.x, b.z, this.px, this.pz) &&
            hasLineOfSight(b.x, b.y + 1.4, b.z, this.px, this.py + 1.2, this.pz, this.map.solids)
          ) {
            targetDist = dp; targetX = this.px; targetY = this.py + 1.2; targetZ = this.pz; targetIsPlayer = true;
          }
        }
        for (const other of this.bots) {
          if (other === b || !other.alive || other.team === b.team) continue;
          const d = Math.hypot(other.x - b.x, other.z - b.z);
          if (
            d < targetDist &&
            isInVisionCone(b.x, b.z, b.yaw, other.x, other.z, cfg.fovRad) &&
            !this.isBlockedBySmoke(b.x, b.z, other.x, other.z) &&
            hasLineOfSight(b.x, b.y + 1.4, b.z, other.x, other.y + 1.2, other.z, this.map.solids)
          ) {
            targetDist = d; targetX = other.x; targetY = other.y + 1.2; targetZ = other.z; targetIsPlayer = false; targetBot = other;
          }
        }
      }

      const hasTarget = targetIsPlayer || targetBot !== null;
      const spec = getItem(b.weaponId);

      // Update personal + shared team target memory
      if (hasTarget) {
        b.lastSeenX = targetX;
        b.lastSeenY = targetY;
        b.lastSeenZ = targetZ;
        b.lastSeenTimer = 5.5;
        this.teamLastSeen[b.team] = { x: targetX, y: targetY, z: targetZ, timer: 5.0 };
        if (!b.hadTarget) {
          b.reactionTimer = sampleReactionDelaySec(diff);
          b.burstRemaining = cfg.burstMin + Math.floor(Math.random() * (cfg.burstMax - cfg.burstMin + 1));
        }
        b.hadTarget = true;
      } else {
        b.hadTarget = false;
      }

      // Throw tactical grenade/flash/smoke when target broke LOS behind cover
      if (
        this.roundPhase === 'live' &&
        !hasTarget &&
        b.lastSeenTimer > 2.2 &&
        b.grenades.length > 0 &&
        b.grenadeCooldown <= 0
      ) {
        const dMem = Math.hypot(b.lastSeenX - b.x, b.lastSeenZ - b.z);
        if (dMem > 6 && dMem < 26 && Math.random() < cfg.grenadeChance * dt * 2.2) {
          const nade = b.grenades.shift()!;
          this.spawnBotGrenade(b, nade, b.lastSeenX, b.lastSeenY, b.lastSeenZ);
          b.grenadeCooldown = 6.5 + Math.random() * 4;
        }
      }

      // Determine closest bomber bot to dropped bomb if bomb is on the ground
      let closestDropPickerId: string | null = null;
      if (this.bombDropped && !this.bombPlanted) {
        let bestDropD = Infinity;
        for (const cand of this.bots) {
          if (!cand.alive || cand.team !== this.bomberTeam) continue;
          const dd = Math.hypot(cand.x - this.bombDropX, cand.z - this.bombDropZ);
          if (dd < bestDropD) { bestDropD = dd; closestDropPickerId = cand.id; }
        }
      }

      // Determine Tactical AI State
      const isBomber = b.team === this.bomberTeam;
      const activeSite = this.bombPlanted
        ? this.getPlantedSite()
        : this.map.bombSites.find((s) => s.id === b.targetBombSiteId) ?? this.map.bombSites[0];

      if (b.reloadTimer > 0 && b.coverTimer <= 0 && hasTarget && Math.random() < cfg.useCoverProb) {
        const cover = pickCoverSpot(b.x, b.y, b.z, targetX, targetZ, this.map.solids, this.map.halfSize);
        if (cover) {
          b.coverX = cover.x;
          b.coverZ = cover.z;
          b.coverTimer = Math.max(1.2, b.reloadTimer);
          b.aiState = 'take_cover';
        }
      } else if (this.roundPhase === 'live' && !isBomber && this.bombPlanted && !hasTarget && b.hp > 18) {
        b.aiState = 'defuse';
      } else if (
        this.roundPhase === 'live' &&
        isBomber &&
        this.bombDropped &&
        !this.bombPlanted &&
        b.id === closestDropPickerId &&
        !hasTarget
      ) {
        b.aiState = 'pickup_bomb';
      } else if (
        this.roundPhase === 'live' &&
        isBomber &&
        !this.bombPlanted &&
        this.bombCarrierId === b.id &&
        !hasTarget
      ) {
        b.aiState = 'plant';
      } else if (b.coverTimer > 0) {
        b.aiState = b.hp < 32 ? 'retreat' : 'take_cover';
      } else if (hasTarget) {
        if (b.hp < 30 && Math.random() < cfg.useCoverProb * dt * 2.5) {
          const cover = pickCoverSpot(b.x, b.y, b.z, targetX, targetZ, this.map.solids, this.map.halfSize);
          if (cover) {
            b.coverX = cover.x;
            b.coverZ = cover.z;
            b.coverTimer = 1.6;
            b.aiState = 'retreat';
          } else {
            b.aiState = 'engage';
          }
        } else {
          b.aiState = 'engage';
        }
      } else if (b.lastSeenTimer > 0) {
        b.aiState = b.personality === 'rusher' && Math.random() < 0.01 ? 'flank' : 'search';
      } else if (this.teamLastSeen[b.team].timer > 1.5 && b.aiState === 'patrol') {
        // Help teammate who spotted an enemy!
        const intel = this.teamLastSeen[b.team];
        b.lastSeenX = intel.x;
        b.lastSeenY = intel.y;
        b.lastSeenZ = intel.z;
        b.lastSeenTimer = 3.0;
        const sWp = nearestWaypointId(this.map.waypoints, b.x, b.y, b.z);
        const gWp = nearestWaypointId(this.map.waypoints, intel.x, intel.y, intel.z);
        b.path = smoothWaypointPath(
          this.map.waypoints,
          findWaypointPath(this.map.waypoints, sWp, gWp),
          b.y,
          this.map.solids,
          0.56,
        );
        b.aiState = 'search';
      } else {
        b.aiState = 'patrol';
      }

      const knifeSprint =
        !hasTarget &&
        b.lastSeenTimer <= 0 &&
        b.reloadTimer <= 0 &&
        (b.aiState === 'patrol' || b.aiState === 'pickup_bomb');
      const baseSpeed = (b.aiState === 'engage' ? 4.85 : knifeSprint ? 6.45 : 5.75) * cfg.moveSpeedMult;
      b.crouching = false;

      // Wall-tangent stuck escape overrides steering briefly if jammed
      if (b.escapeTimer > 0) {
        b.vx = -Math.sin(b.escapeYaw) * baseSpeed * 0.9;
        b.vz = -Math.cos(b.escapeYaw) * baseSpeed * 0.9;
      } else if (b.aiState === 'take_cover' || b.aiState === 'retreat') {
        const dx = b.coverX - b.x;
        const dz = b.coverZ - b.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.9) {
          b.vx = (dx / d) * baseSpeed;
          b.vz = (dz / d) * baseSpeed;
          b.yaw += normalizeAngle(Math.atan2(-dx, -dz) - b.yaw) * Math.min(1, dt * 8);
        } else {
          b.vx = 0;
          b.vz = 0;
          b.crouching = true;
        }
      } else if (b.aiState === 'pickup_bomb') {
        const dx = this.bombDropX - b.x;
        const dz = this.bombDropZ - b.z;
        const d = Math.hypot(dx, dz);
        if (d > 3.5) {
          const gWp = nearestWaypointId(this.map.waypoints, this.bombDropX, this.bombDropY, this.bombDropZ);
          if (b.goalWaypointId !== gWp || b.path.length === 0) {
            b.goalWaypointId = gWp;
            b.path = smoothWaypointPath(
              this.map.waypoints,
              findWaypointPath(this.map.waypoints, nearestWaypointId(this.map.waypoints, b.x, b.y, b.z), gWp),
              b.y,
              this.map.solids,
              0.56,
            );
          }
          followPathToward(b, baseSpeed * 1.06);
        } else if (d > 0.1) {
          b.vx = (dx / d) * baseSpeed * 1.06;
          b.vz = (dz / d) * baseSpeed * 1.06;
          b.yaw += normalizeAngle(Math.atan2(-dx, -dz) - b.yaw) * Math.min(1, dt * 8);
        }
      } else if (b.aiState === 'defuse' || b.aiState === 'plant') {
        const dx = activeSite.x - b.x;
        const dz = activeSite.z - b.z;
        const d = Math.hypot(dx, dz);
        if (d > 2.3) {
          const gWp = nearestWaypointId(this.map.waypoints, activeSite.x, activeSite.y, activeSite.z);
          if (b.goalWaypointId !== gWp || b.path.length === 0) {
            b.goalWaypointId = gWp;
            b.path = smoothWaypointPath(
              this.map.waypoints,
              findWaypointPath(this.map.waypoints, nearestWaypointId(this.map.waypoints, b.x, b.y, b.z), gWp),
              b.y,
              this.map.solids,
              0.56,
            );
          }
          followPathToward(b, baseSpeed);
        } else {
          b.vx = 0;
          b.vz = 0;
          b.crouching = true;
        }
      } else if (b.aiState === 'engage' && hasTarget) {
        // Imperfect human tracking error offset that drifts realistically
        b.aimErrorTimer -= dt;
        if (b.aimErrorTimer <= 0) {
          b.aimErrorTimer = 0.22 + Math.random() * 0.3;
          b.aimErrorYaw = (Math.random() - 0.5) * 2 * (cfg.trackingErrorRad + b.recoilBloom);
        }
        const dx = targetX - b.x;
        const dz = targetZ - b.z;
        const desiredYaw = Math.atan2(-dx, -dz) + b.aimErrorYaw;
        const dYaw = normalizeAngle(desiredYaw - b.yaw);
        b.yaw += dYaw * Math.min(1, dt * cfg.aimTurnSpeed);

        b.strafeTimer -= dt;
        if (b.strafeTimer <= 0) {
          b.strafeTimer = (b.personality === 'sniper' ? 1.15 : 0.65) + Math.random() * 0.85;
          b.strafeDir = b.strafeDir === 1 ? -1 : 1;
        }
        b.strafeDir = pickCombatStrafeDir(
          b.x,
          b.y,
          b.z,
          targetX,
          targetZ,
          b.strafeDir,
          this.map.solids,
          FPS_CONSTANTS.BOT_RADIUS,
        ) >= 0 ? 1 : -1;
        const rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw);
        const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw);
        const idealMin = b.personality === 'sniper' ? 18 : b.personality === 'rusher' ? 5 : 10;
        const idealMax = b.personality === 'sniper' ? 32 : b.personality === 'rusher' ? 11 : 18;
        const app = targetDist > idealMax ? 0.68 : targetDist < idealMin ? -0.48 : 0;
        const strafeScale = b.personality === 'sniper' ? 0.45 : 0.88;
        b.crouching = b.personality === 'sniper' && targetDist > 16 && Math.abs(app) < 0.1;
        const moveMul = b.crouching ? 0.35 : 1;
        b.vx = (rx * b.strafeDir * strafeScale + fx * app) * baseSpeed * moveMul;
        b.vz = (rz * b.strafeDir * strafeScale + fz * app) * baseSpeed * moveMul;

        // Reaction delay + strict LOS gate + burst fire + reload behind cover
        b.reactionTimer = Math.max(0, b.reactionTimer - dt);
        b.fireCooldown -= dt;
        const clearToShoot =
          this.roundPhase === 'live' &&
          b.reloadTimer <= 0 &&
          b.reactionTimer <= 0 &&
          b.burstPauseTimer <= 0 &&
          b.fireCooldown <= 0 &&
          Math.abs(dYaw) < 0.28 &&
          hasLineOfSight(b.x, b.y + 1.4, b.z, targetX, targetY, targetZ, this.map.solids);
        if (clearToShoot) {
          if (b.ammoInMag <= 0) {
            b.reloadTimer = spec.reloadTime;
            b.reloadDuration = spec.reloadTime;
            const cover = pickCoverSpot(b.x, b.y, b.z, targetX, targetZ, this.map.solids, this.map.halfSize);
            if (cover) {
              b.coverX = cover.x;
              b.coverZ = cover.z;
              b.coverTimer = Math.max(1.2, spec.reloadTime * 0.9);
              b.aiState = 'take_cover';
            }
            if (this.spectating && this.lastSpectatedBotId === b.id) {
              this.audio.playMagOut(0);
            }
          } else {
            b.ammoInMag -= 1;
            b.spottedTimer = 2.6;
            b.muzzleTimer = 0.06;
            b.recoilBloom = Math.min(0.18, b.recoilBloom + 0.025);
            b.burstRemaining -= 1;
            const shotDelay = 1 / Math.max(0.7, spec.fireRate);
            b.fireCooldown = targetDist > 20 ? Math.max(shotDelay * 1.9, 0.3) : Math.max(shotDelay * 1.35, 0.16);
            if (b.burstRemaining <= 0) {
              b.burstPauseTimer = cfg.burstPauseSec;
              b.burstRemaining = cfg.burstMin + Math.floor(Math.random() * (cfg.burstMax - cfg.burstMin + 1));
            }
            const isSpectatedShot = this.spectating && this.lastSpectatedBotId === b.id;
            if (isSpectatedShot) {
              this.spectatedRecoilKick = 1.0;
              this.spectatedMuzzleTimer = 0.06;
              if (spec.model.boltAction || spec.model.pumpAction) {
                this.spectatedBoltTimer = 0.45;
              }
              this.audio.playShoot(spec, 1.0, 0);
            } else {
              const distS = Math.hypot(b.x - this.px, b.z - this.pz);
              if (distS < 42) {
                const pan = computeStereoPan(this.px, this.pz, this.yaw, b.x, b.z);
                this.audio.playShoot(spec, Math.max(0.06, 0.36 * (1 - distS / 44)), pan);
              }
            }
            this.reportSound(b.x, b.y + 1.4, b.z, 32, b.team);
            const hitBase = targetDist < 12 ? cfg.hitChanceClose : cfg.hitChanceFar;
            const sniperBonus = spec.subType === 'sniper' ? 0.14 : 0;
            if (Math.random() < Math.min(0.84, hitBase + sniperBonus)) {
              const isHead = Math.random() < cfg.headshotProb;
              const rawDmg = isHead ? Math.min(38, Math.round(spec.headDamage * 0.32)) : Math.min(24, Math.round(spec.bodyDamage * 0.44));
              if (targetIsPlayer) this.damagePlayer(rawDmg, b, isHead);
              else if (targetBot) this.damageBot(targetBot, rawDmg * 1.15, isHead, spec, b.nameFa, false, b);
            }
          }
        }
      } else if (b.aiState === 'flank') {
        const flankWp = pickFlankWaypoint(this.map.waypoints, b.x, b.z, b.lastSeenX, b.lastSeenZ);
        if (b.goalWaypointId !== flankWp) {
          b.goalWaypointId = flankWp;
          b.path = smoothWaypointPath(
            this.map.waypoints,
            findWaypointPath(this.map.waypoints, nearestWaypointId(this.map.waypoints, b.x, b.y, b.z), flankWp),
            b.y,
            this.map.solids,
            0.56,
          );
        }
        followPathToward(b, baseSpeed * 1.04);
      } else if (b.aiState === 'search') {
        const dx = b.lastSeenX - b.x;
        const dz = b.lastSeenZ - b.z;
        if (Math.hypot(dx, dz) < 2.2) {
          b.lastSeenTimer = 0;
        } else {
          followPathToward(b, baseSpeed * 0.96);
        }
      } else {
        followPathToward(b, baseSpeed);
      }

      // Apply horizontal movement with smooth wall sliding & collision
      const prevX = b.x;
      const prevZ = b.z;
      const slid = slideVelocityAlongWalls(
        b.x,
        b.y,
        b.z,
        b.vx,
        b.vz,
        dt,
        this.map.solids,
        FPS_CONSTANTS.BOT_RADIUS,
      );
      const nextX = THREE.MathUtils.clamp(b.x + slid.vx * dt, -this.map.halfSize + 1, this.map.halfSize - 1);
      const nextZ = THREE.MathUtils.clamp(b.z + slid.vz * dt, -this.map.halfSize + 1, this.map.halfSize - 1);
      const res = resolveHorizontalCollisions(nextX, b.y, nextZ, FPS_CONSTANTS.BOT_RADIUS, FPS_CONSTANTS.BOT_HEIGHT, this.map.solids);
      b.x = res.x;
      b.z = res.z;

      // Smart stuck detector (1.0s threshold) with 2D A* nav-grid fallback & recovery waypoint
      const desiredSpeed = Math.hypot(b.vx, b.vz);
      if (desiredSpeed > 1.2 && b.escapeTimer <= 0) {
        const stuckRes = updateBotStuckState(b.stuckState, b.x, b.z, desiredSpeed, dt);
        if (stuckRes.isStuck && stuckRes.shouldRepath) {
          b.escapeYaw = b.yaw + stuckRes.recoveryYawOffset;
          b.escapeTimer = 0.55;
          const curWp = nearestWaypointId(this.map.waypoints, b.x, b.y, b.z);
          const goalWpNode = this.map.waypoints.find((w) => w.id === b.goalWaypointId);
          let repathed = false;
          if (goalWpNode) {
            const gridPts = findGridPathFallback(
              b.x, b.z, goalWpNode.x, goalWpNode.z, b.y, this.map.solids, this.map.halfSize, 2.0, 0.58,
            );
            if (gridPts.length > 0) {
              const firstWp = nearestWaypointId(this.map.waypoints, gridPts[0].x, b.y, gridPts[0].z);
              if (firstWp !== curWp) {
                b.path = smoothWaypointPath(
                  this.map.waypoints,
                  findWaypointPath(this.map.waypoints, firstWp, b.goalWaypointId),
                  b.y,
                  this.map.solids,
                  0.56,
                );
                repathed = b.path.length > 0;
              }
            }
          }
          if (!repathed) {
            const norm = Math.max(0.001, desiredSpeed);
            const recoveryGoal = pickRecoveryWaypoint(
              this.map.waypoints,
              b.x,
              b.z,
              b.vx / norm,
              b.vz / norm,
            );
            b.goalWaypointId = recoveryGoal;
            b.path = smoothWaypointPath(
              this.map.waypoints,
              findWaypointPath(this.map.waypoints, curWp, recoveryGoal),
              b.y,
              this.map.solids,
              0.56,
            );
          }
        }
      } else {
        b.stuckState.lastX = b.x;
        b.stuckState.lastZ = b.z;
        b.stuckState.stuckTimer = 0;
      }

      const fl = sampleFloorHeight(b.x, b.y, b.z, FPS_CONSTANTS.BOT_RADIUS, this.map);
      b.airborne = Math.abs(b.y - fl) > 0.22;
      b.y = THREE.MathUtils.damp(b.y, fl, 14, dt);
      const actVx = (b.x - prevX) / Math.max(0.001, dt);
      const actVz = (b.z - prevZ) / Math.max(0.001, dt);
      const spd = Math.hypot(actVx, actVz);
      b.walkDist += spd * dt;

      const fwdX = -Math.sin(b.yaw), fwdZ = -Math.cos(b.yaw);
      const rightX = Math.cos(b.yaw), rightZ = -Math.sin(b.yaw);
      const forwardRatio = spd > 0.2 ? (actVx * fwdX + actVz * fwdZ) / spd : 0;
      const strafeRatio = spd > 0.2 ? (actVx * rightX + actVz * rightZ) / spd : 0;

      if (hasTarget) {
        const dy = targetY - (b.y + 1.45);
        b.aimPitch = Math.atan2(dy, Math.max(0.5, targetDist));
      } else {
        b.aimPitch = THREE.MathUtils.damp(b.aimPitch, 0, 8, dt);
      }

      const distToCam = Math.hypot(
        b.x - this.camera.position.x,
        b.y - this.camera.position.y,
        b.z - this.camera.position.z,
      );
      b.rig.setLod(distToCam > this.qualityProfile.botLodDistance);
      b.rig.setEquippedWeapon(knifeSprint ? 'knife_tactical' : b.weaponId, null);
      b.rig.updateCarrierBombBlink(this.titleTime);
      b.rig.applyAnim({
        horizSpeed: spd,
        strafeRatio,
        forwardRatio,
        walkDist: b.walkDist,
        time: this.titleTime,
        crouching: b.crouching,
        airborne: b.airborne,
        aiming: hasTarget || b.aiState === 'search',
        aimPitch: b.aimPitch,
        reloadProgress: b.reloadTimer > 0 ? Math.min(1, 1 - b.reloadTimer / Math.max(0.1, b.reloadDuration)) : 0,
        hitReact: b.hitReact,
        dead: false,
        deathProgress: 0,
        deathVariant: b.deathVariant,
        dt,
        shooting: b.muzzleTimer > 0,
      });

      b.rig.root.position.set(b.x, b.y, b.z);
      b.rig.bodyPivot.rotation.y = b.yaw;
      b.rig.hpBarBg.lookAt(this.camera.position);
    }
  }

  private applyGentleMobileAimAssist(dt: number): void {
    const eyeY = this.py + this.eyeY;
    let bestAng = 0.16;
    let bestYaw = this.yaw;
    let bestPitch = this.pitch;
    let found = false;
    for (const b of this.bots) {
      if (!b.alive || b.team === 'blue') continue;
      const dx = b.x - this.px;
      const dy = b.y + 1.15 - eyeY;
      const dz = b.z - this.pz;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 45 || dist < 1.5 || this.isBlockedBySmoke(this.px, this.pz, b.x, b.z)) continue;
      if (!hasLineOfSight(this.px, eyeY, this.pz, b.x, b.y + 1.15, b.z, this.map.solids)) continue;
      const tYaw = Math.atan2(-dx, -dz);
      const tPitch = Math.atan2(dy, Math.hypot(dx, dz));
      let dY = tYaw - this.yaw;
      while (dY > Math.PI) dY -= Math.PI * 2;
      while (dY < -Math.PI) dY += Math.PI * 2;
      const ang = Math.hypot(dY, tPitch - this.pitch);
      if (ang < bestAng) { bestAng = ang; bestYaw = tYaw; bestPitch = tPitch; found = true; }
    }
    if (found) {
      const a = calculateGentleAimAssistYawPitch(this.yaw, this.pitch, bestYaw, bestPitch, 0.16, 3.0, dt);
      if (a.assisted) {
        this.yaw = a.yaw;
        this.pitch = THREE.MathUtils.clamp(a.pitch, -1.42, 1.42);
      }
    }
  }

  private updateViewModel(dt: number): void {
    if (!this.alive || this.spectating) return;
    const activeId = this.getActiveItemId();
    const isKnife = this.activeSlot === 3;
    const spec = isKnife ? getItem('glock18') : getItem(activeId);
    const rig = this.getOrCreateViewModel(activeId);
    rig.muzzleFlash.visible = !isKnife && this.muzzleTimer > 0;
    this.recoilKick = THREE.MathUtils.damp(this.recoilKick, 0, 16, dt);
    this.dualLeftRecoil = THREE.MathUtils.damp(this.dualLeftRecoil, 0, 16, dt);

    updateWeaponRigEffects(rig, this.titleTime, dt);

    // Smoothly move from hip pose to EXACT sight-aligned ADS pose!
    const bobFade = Math.max(0, 1 - this.adsBlend * 1.15);
    const bobX = Math.sin(this.walkBob) * 0.011 * bobFade;
    const bobY = Math.abs(Math.cos(this.walkBob)) * 0.014 * bobFade;
    const switchDip = this.switchAnim * 0.22;

    const ix = THREE.MathUtils.lerp(rig.hipLocalPos.x, rig.adsLocalPos.x, this.adsBlend);
    const iy = THREE.MathUtils.lerp(rig.hipLocalPos.y, rig.adsLocalPos.y, this.adsBlend);
    const iz = THREE.MathUtils.lerp(rig.hipLocalPos.z, rig.adsLocalPos.z, this.adsBlend);

    const equippedSkin = !isKnife ? getEquippedSkinForTarget(activeId, this.cosmetics) : null;
    const isSaturnAwp = !isKnife && activeId === 'awp' && equippedSkin?.id === 'awp_saturn';
    const isEmberDragonM4 = !isKnife && activeId === 'm4a1s' && equippedSkin?.id === 'm4a1s_ember_dragon';

    // Kill-streak glow scaling on Ember Dragon M4A1-S
    if (isEmberDragonM4 && rig.dragonGlowMats.length > 0) {
      const streakBoost = 1 + Math.min(4, this.roundKillStreak) * 0.42;
      const fireFlash = this.dragonJawTimer > 0 ? 1.35 : 0;
      rig.dragonGlowMats[0].emissiveIntensity = 1.45 * streakBoost + fireFlash;
      if (rig.dragonGlowMats[1]) {
        rig.dragonGlowMats[1].emissiveIntensity = 2.1 * streakBoost + fireFlash * 1.4;
      }
    }

    // Default reset for mythic FX before pose computation
    if (this.moltenOrbMesh) this.moltenOrbMesh.visible = false;
    if (this.fireBreathGroup) this.fireBreathGroup.visible = false;
    for (let i = 0; i < this.voxelPieces.length; i++) {
      this.voxelPieces[i].mesh.visible = false;
    }

    // Inspect & melee swing animations
    let insYaw = 0;
    let insPitch = 0;
    let insRoll = 0;
    let insLift = 0;
    let insCenterX = 0;
    let meleeFwd = 0;
    let meleeLeft = 0;
    let meleePitch = 0;
    let meleeYaw = 0;
    let meleeRoll = 0;

    if (rig.dragonGroup) {
      const rest = (rig.dragonGroup.userData.restPos as [number, number, number] | undefined) ?? [0, 0.026, -0.45];
      rig.dragonGroup.position.set(rest[0], rest[1], rest[2]);
      rig.dragonGroup.rotation.set(0, 0, 0);
    }

    if (this.meleeAnimTimer > 0) {
      const p = 1 - this.meleeAnimTimer / Math.max(0.05, this.meleeAnimDuration);
      const wave = Math.sin(p * Math.PI);
      if (this.meleeAnimHeavy) {
        meleeFwd = -0.22 * wave;
        meleeLeft = -0.05 * wave;
        meleePitch = -0.45 * wave;
        meleeRoll = 0.15 * wave;
      } else {
        meleeFwd = -0.15 * wave;
        meleeLeft = -0.16 * wave;
        meleeYaw = 0.72 * wave;
        meleeRoll = -0.68 * wave;
      }
    } else if (this.inspectTimer > 0) {
      const p = 1 - this.inspectTimer / Math.max(0.1, this.inspectDuration);
      const env = Math.sin(p * Math.PI);
      if (isKnife) {
        insYaw = p * Math.PI * 2;
        insRoll = -0.55 * env;
        insLift = 0.06 * env;
      } else if (isSaturnAwp) {
        const saturnPose = updateSaturnInspectPose(
          {
            group: rig.root,
            galaxyCoreGroup: rig.galaxyCoreGroup ?? undefined,
            saturnRingGroup: rig.saturnRingsGroup ?? undefined,
            saturnPlanetsGroup: rig.saturnPlanetsGroup ?? undefined,
            animatedNebulaTex: rig.animatedNebulaTex ?? undefined,
          } as unknown as Parameters<typeof updateSaturnInspectPose>[0],
          p,
          this.titleTime,
        );
        insLift = saturnPose.floatY + env * 0.04;
        insYaw = saturnPose.rotY + Math.sin(p * Math.PI * 2) * 0.25;
        insPitch = saturnPose.rotX;
        insRoll = saturnPose.rotZ;
        insCenterX = -0.08 * env;
        if (rig.saturnSunMesh) {
          rig.saturnSunMesh.scale.setScalar(0.35 + env * 1.15);
        }
        if (rig.saturnStarsGroup) {
          rig.saturnStarsGroup.rotation.y += dt * 1.8;
          rig.saturnStarsGroup.scale.setScalar(0.4 + env * 0.9);
        }
      } else if (isEmberDragonM4 && rig.dragonGroup) {
        // ~4s inspect: dragon uncoils, flies one circle around gun, roars & breathes fire along barrel, then coils back!
        const orbitEnv = Math.sin(Math.min(1, p / 0.85) * Math.PI);
        const orbitAng = p * Math.PI * 2;
        insLift = env * 0.055;
        insRoll = -0.24 * env;
        insYaw = Math.sin(p * Math.PI * 2) * 0.32;
        insCenterX = -0.05 * env;

        const dRest = (rig.dragonGroup.userData.restPos as [number, number, number] | undefined) ?? [0, 0.026, -0.45];
        rig.dragonGroup.position.set(
          dRest[0] + Math.sin(orbitAng) * 0.22 * orbitEnv,
          dRest[1] + Math.abs(Math.sin(orbitAng * 2)) * 0.08 * orbitEnv,
          dRest[2] + Math.cos(orbitAng) * 0.14 * orbitEnv,
        );
        rig.dragonGroup.rotation.y = orbitAng * 0.38 * orbitEnv;
        rig.dragonGroup.rotation.z = Math.sin(orbitAng) * 0.22 * orbitEnv;

        if (p >= 0.38 && !this.dragonRoarInspectPlayed) {
          this.dragonRoarInspectPlayed = true;
          this.audio.playDragonRoar(0.65);
        }
        if (p >= 0.48 && p <= 0.78) {
          if (!this.dragonFireBreathPlayed) {
            this.dragonFireBreathPlayed = true;
            this.audio.playFireBreath(0.8);
          }
          if (this.fireBreathGroup) {
            this.fireBreathGroup.visible = true;
            const kids = this.fireBreathGroup.children;
            for (let i = 0; i < kids.length; i++) {
              const fm = kids[i];
              const fp = ((this.titleTime * 4.5 + i / kids.length) % 1);
              fm.position.set(
                Math.sin(fp * 10 + i) * 0.018,
                -0.02 + fp * 0.05,
                -0.78 + fp * 0.56,
              );
              fm.scale.setScalar(0.55 + fp * 1.15);
            }
          }
        }
      } else {
        insYaw = Math.sin(p * Math.PI * 2) * 0.62;
        insRoll = -0.52 * env;
        insLift = 0.055 * env;
      }
    } else if (isSaturnAwp) {
      if (rig.saturnRingsGroup) {
        const s = THREE.MathUtils.lerp(rig.saturnRingsGroup.scale.x, 1, Math.min(1, dt * 8));
        rig.saturnRingsGroup.scale.setScalar(s);
      }
      if (rig.saturnPlanetsGroup) {
        const s = THREE.MathUtils.lerp(rig.saturnPlanetsGroup.scale.x, 0.45, Math.min(1, dt * 8));
        rig.saturnPlanetsGroup.scale.setScalar(s);
      }
      if (rig.saturnSunMesh) {
        const s = THREE.MathUtils.lerp(rig.saturnSunMesh.scale.x, 0.35, Math.min(1, dt * 8));
        rig.saturnSunMesh.scale.setScalar(s);
      }
      if (rig.saturnStarsGroup) {
        const s = THREE.MathUtils.lerp(rig.saturnStarsGroup.scale.x, 1, Math.min(1, dt * 8));
        rig.saturnStarsGroup.scale.setScalar(s);
      }
    }

    // Default reset for pooled reload FX
    if (this.reloadDroppedMagMesh) this.reloadDroppedMagMesh.visible = false;
    if (this.reloadShellMesh) this.reloadShellMesh.visible = false;

    const activeMythicTheme = !isKnife ? classifyMythicReloadTheme(equippedSkin) : 'none';
    const activeArchetype = !isKnife ? classifyReloadArchetype(spec) : 'pistol';
    let rPose = null;
    if (this.reloading && !isKnife) {
      const rp = THREE.MathUtils.clamp(1 - this.reloadTimer / Math.max(0.01, this.reloadDuration), 0, 1);
      const a = this.reloadAnchors;
      a.magRestX = rig.magRestPos.x;
      a.magRestY = rig.magRestPos.y;
      a.magRestZ = rig.magRestPos.z;
      a.magBaseRotX = rig.magBaseRotX;
      a.leftRestX = rig.leftHandRig ? rig.leftHandRig.restWristPos.x : -0.02;
      a.leftRestY = rig.leftHandRig ? rig.leftHandRig.restWristPos.y : -0.02;
      a.leftRestZ = rig.leftHandRig ? rig.leftHandRig.restWristPos.z : -0.25;
      a.boltRestZ = rig.boltRestPos.z;
      a.pumpRestZ = rig.pumpRestPos.z;
      a.handleX = rig.chargingHandlePos.x;
      a.handleY = rig.chargingHandlePos.y;
      a.handleZ = rig.chargingHandlePos.z;
      a.portX = rig.loadingPortPos.x;
      a.portY = rig.loadingPortPos.y;
      a.portZ = rig.loadingPortPos.z;
      a.cylRestX = rig.cylinderRestPos.x;
      a.cylRestY = rig.cylinderRestPos.y;
      a.cylRestZ = rig.cylinderRestPos.z;
      a.isTopMag = activeId === 'p90';
      rPose = computeReloadPose(activeArchetype, activeMythicTheme, rp, a, this.reloadShellsToLoad, this.reloadPoseOut);
    }

    // Dragon articulated lower jaw opens on shot, roar inspect, or molten-orb reload
    if (rig.dragonJawMesh) {
      let jawOpen = this.dragonJawTimer > 0 ? Math.sin((this.dragonJawTimer / 0.22) * Math.PI) * 0.58 : 0;
      if (isEmberDragonM4 && this.inspectTimer > 0) {
        const ip = 1 - this.inspectTimer / Math.max(0.1, this.inspectDuration);
        if (ip >= 0.42 && ip <= 0.8) jawOpen = Math.max(jawOpen, 0.55);
      }
      if (rPose && rPose.dragonJawOpen > jawOpen) {
        jawOpen = rPose.dragonJawOpen;
      }
      rig.dragonJawMesh.rotation.x = jawOpen;
    }

    // Boost Saturn rings during mythic reload
    if (rig.saturnRingsGroup && rPose && rPose.saturnRingBoost > 0) {
      const b = rPose.saturnRingBoost;
      rig.saturnRingsGroup.scale.setScalar(1 + b * 0.65);
      rig.saturnRingsGroup.rotation.y += dt * (b * 5.2);
    }

    this.viewModelAnchor.position.set(
      ix + bobX + meleeLeft + insCenterX + (rPose ? rPose.gunX : 0),
      iy - bobY - switchDip + insLift + (rPose ? rPose.gunY : 0),
      iz + this.recoilKick * 0.11 + meleeFwd + (rPose ? rPose.gunZ : 0),
    );
    this.viewModelAnchor.rotation.set(
      this.recoilKick * 0.11 - switchDip * 1.4 + meleePitch + insPitch + (rPose ? rPose.gunPitch : 0),
      (this.sprinting ? 0.14 : 0) + insYaw + meleeYaw + (rPose ? rPose.gunYaw : 0),
      (this.sliding ? 0.22 : 0) + insRoll + meleeRoll + (rPose ? rPose.gunRoll : 0),
    );

    if (isKnife) return;

    // Apply reload transforms to magazine, falling mag, left hand, shell, cylinder, bolt & pump
    if (rPose) {
      const p = THREE.MathUtils.clamp(1 - this.reloadTimer / Math.max(0.01, this.reloadDuration), 0, 1);

      rig.magMesh.visible = rPose.magVisible;
      rig.magMesh.position.set(rPose.magX, rPose.magY, rPose.magZ);
      rig.magMesh.rotation.set(rPose.magRotX, rPose.magRotY, rPose.magRotZ);
      rig.magMesh.scale.setScalar(rPose.magScale);

      if (rig.dualLeftMagMesh && rig.dualLeftMagRestPos) {
        rig.dualLeftMagMesh.visible = rPose.magVisible;
        rig.dualLeftMagMesh.position.set(
          rig.dualLeftMagRestPos.x,
          rig.dualLeftMagRestPos.y + rPose.dualLeftMagOffsetY,
          rig.dualLeftMagRestPos.z,
        );
        rig.dualLeftMagMesh.rotation.set(rig.magBaseRotX, 0, rPose.dualLeftMagRotZ);
      }

      if (this.reloadDroppedMagMesh && rPose.dropMagActive) {
        this.reloadDroppedMagMesh.visible = true;
        this.reloadDroppedMagMesh.position.set(
          rig.magRestPos.x + rPose.dropMagOffsetX,
          rig.magRestPos.y + rPose.dropMagOffsetY,
          rig.magRestPos.z + rPose.dropMagOffsetZ,
        );
        this.reloadDroppedMagMesh.rotation.set(rPose.dropMagRotX, 0, rPose.dropMagRotZ);
      }

      if (this.reloadShellMesh && rPose.shellVisible) {
        this.reloadShellMesh.visible = true;
        this.reloadShellMesh.position.set(rPose.shellX, rPose.shellY, rPose.shellZ);
        this.reloadShellMesh.rotation.set(rPose.shellRotX, 0, 0);
      }

      if (rig.cylinderMesh) {
        rig.cylinderMesh.position.set(
          rig.cylinderRestPos.x + rPose.cylOffsetX,
          rig.cylinderRestPos.y + rPose.cylOffsetY,
          rig.cylinderRestPos.z,
        );
        rig.cylinderMesh.rotation.set(rPose.cylSpinX, 0, rPose.cylRotZ);
      }

      // Move left articulated hand + forearm sleeve together (zero floating hands!)
      if (rig.leftHandRig && activeArchetype !== 'dual') {
        rig.leftHandRig.setWristTarget(
          rPose.handX,
          rPose.handY,
          rPose.handZ,
          rPose.handRotX,
          rPose.handRotY,
          rPose.handRotZ,
        );
      }

      // Mythic particle/orb FX (pooled, zero allocations)
      if (activeMythicTheme === 'saturn' || activeMythicTheme === 'galaxy') {
        const fx = rPose.fxIntensity;
        for (let i = 0; i < this.voxelPieces.length; i++) {
          const vp = this.voxelPieces[i];
          vp.mesh.visible = fx > 0.04;
          const orbitAng = p * Math.PI * 3.6 + (i / this.voxelPieces.length) * Math.PI * 2;
          const rSpread = fx * (activeMythicTheme === 'saturn' ? 0.11 : 0.095);
          vp.mesh.position.set(
            rig.magRestPos.x + Math.cos(orbitAng) * rSpread + vp.dirX * fx * 0.35,
            rig.magRestPos.y - 0.04 + Math.sin(orbitAng * 1.4) * (0.045 * fx) + vp.dirY * fx * 0.3,
            rig.magRestPos.z + Math.sin(orbitAng) * rSpread * 0.65,
          );
          vp.mesh.rotation.set(p * 7 + i, p * 5, 0);
          vp.mesh.scale.setScalar(0.45 + fx * 0.85);
          const vMat = vp.mesh.material as THREE.MeshBasicMaterial;
          if (activeMythicTheme === 'galaxy') {
            vMat.color.setHex(i % 2 === 0 ? 0xe879f9 : 0x67e8f9);
          } else {
            vMat.color.setHex(i % 3 === 0 ? 0xffd54f : i % 2 === 0 ? 0xe879f9 : 0xa855f7);
          }
        }
      } else if (activeMythicTheme === 'ember_dragon') {
        if (this.moltenOrbMesh && p >= 0.24 && p <= 0.74) {
          const op = (p - 0.24) / 0.5;
          this.moltenOrbMesh.visible = true;
          this.moltenOrbMesh.position.set(
            rig.magRestPos.x,
            THREE.MathUtils.lerp(0.03, rig.magRestPos.y - 0.02, op) + Math.sin(op * Math.PI) * 0.045,
            THREE.MathUtils.lerp(-0.62, rig.magRestPos.z, op),
          );
          this.moltenOrbMesh.scale.setScalar(0.7 + Math.sin(op * Math.PI) * 0.55);
        }
        for (let i = 0; i < 8; i++) {
          const vp = this.voxelPieces[i];
          vp.mesh.visible = p >= 0.08 && p <= 0.55;
          const ap = Math.max(0, (p - 0.08) / 0.47);
          const vMat = vp.mesh.material as THREE.MeshBasicMaterial;
          vMat.color.setHex(i % 2 === 0 ? 0xff5722 : 0xffd54f);
          vp.mesh.position.set(
            rig.magRestPos.x + vp.dirX * ap * 0.75,
            rig.magRestPos.y - 0.06 + ap * 0.16,
            rig.magRestPos.z + vp.dirZ * ap * 0.65,
          );
          vp.mesh.scale.setScalar(Math.max(0.1, (1 - ap) * 0.85));
        }
      }
    } else {
      rig.magMesh.visible = true;
      rig.magMesh.scale.setScalar(1);
      rig.magMesh.position.copy(rig.magRestPos);
      rig.magMesh.rotation.set(rig.magBaseRotX, 0, 0);
      if (rig.dualLeftMagMesh && rig.dualLeftMagRestPos) {
        rig.dualLeftMagMesh.visible = true;
        rig.dualLeftMagMesh.position.copy(rig.dualLeftMagRestPos);
        rig.dualLeftMagMesh.rotation.set(rig.magBaseRotX, 0, 0);
      }
      if (rig.cylinderMesh) {
        rig.cylinderMesh.position.copy(rig.cylinderRestPos);
        rig.cylinderMesh.rotation.set(0, 0, 0);
      }
      rig.leftHandRig?.reset();
    }

    // Bolt/slide blowback + reload cycle, shotgun pump rack, hammer snap, trigger pull, & dual-wield left pistol!
    if (rig.boltMesh) {
      if (spec.model.boltAction) {
        const activeBolt = this.pumpTimer > 0;
        const bp = activeBolt ? 1 - this.pumpTimer / 0.45 : 0;
        const shotSlide = activeBolt ? Math.sin(bp * Math.PI) * 0.075 : 0;
        const shotLift = activeBolt ? Math.sin(Math.min(1, bp * 1.25) * Math.PI) * 0.62 : 0;
        rig.boltMesh.position.z = rig.boltRestZ + shotSlide + (rPose ? rPose.boltOffsetZ : 0);
        rig.boltMesh.rotation.z = shotLift + (rPose ? rPose.boltRotZ : 0);
      } else {
        rig.boltMesh.position.z = rig.boltRestZ + this.recoilKick * 0.045 + (rPose ? rPose.boltOffsetZ : 0);
        rig.boltMesh.rotation.z = rPose ? rPose.boltRotZ : 0;
      }
    }
    if (rig.pumpMesh) {
      const shotPump = this.pumpTimer > 0 ? Math.sin(this.pumpTimer * Math.PI * 2.2) * 0.075 : 0;
      rig.pumpMesh.position.z = rig.pumpRestZ + shotPump + (rPose ? rPose.pumpOffsetZ : 0);
    }
    if (rig.hammerMesh) {
      rig.hammerMesh.rotation.x = rig.hammerRestRotX + this.hammerAnim * 0.72;
    }
    if (rig.triggerMesh) {
      rig.triggerMesh.rotation.x = rig.triggerRestRotX + this.triggerAnim * 0.42;
    }
    if (rig.dualAltLeft) {
      rig.dualAltLeft.muzzleFlash.visible = this.dualLeftMuzzleTimer > 0;
      rig.dualAltLeft.slideMesh.position.z =
        rig.dualAltLeft.slideRestZ + this.dualLeftRecoil * 0.045 + (rPose ? rPose.boltOffsetZ : 0);
      if (rig.dualAltLeft.hammerMesh) {
        rig.dualAltLeft.hammerMesh.rotation.x = rig.dualAltLeft.hammerRestRotX + (this.dualLeftRecoil > 0.2 ? 0.65 : 0);
      }
    }
  }

  private spawnTracer(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    colorHex: number,
    life = 0.15,
  ): void {
    const slot = this.tracers.find((t) => !t.active);
    if (!slot) return;
    _vA.set(x0, y0, z0);
    _vB.set(x1, y1, z1);
    const dist = _vA.distanceTo(_vB);
    if (dist < 0.2) return;
    slot.active = true;
    slot.maxLife = life;
    slot.life = life;
    slot.dist = Math.min(dist, 90);
    slot.start.copy(_vA);
    slot.end.copy(_vA).add(_dir.copy(_vB).sub(_vA).normalize().multiplyScalar(slot.dist));

    const coreMat = slot.mesh.material as THREE.MeshBasicMaterial;
    coreMat.color.setHex(0xffffff);
    coreMat.opacity = 1.0;

    const haloMat = slot.haloMesh.material as THREE.MeshBasicMaterial;
    haloMat.color.setHex(colorHex);
    haloMat.opacity = 0.5;

    // Position initial segment right at exact 3D muzzle tip heading to hit point
    this.positionTracerSegment(slot, 0);
    slot.mesh.visible = true;
    slot.haloMesh.visible = true;
  }

  private positionTracerSegment(slot: TracerSlot, progress: number): void {
    // Fast crisp traveling streak from exact muzzle (t=0) to exact hit point (t=1) in ~0.15s
    const headT = Math.min(1, progress * 1.65);
    const tailT = Math.max(0, progress * 1.65 - 0.65);
    const segLen = Math.max(0.25, (headT - tailT) * slot.dist);
    const midT = (headT + tailT) * 0.5;

    _vA.copy(slot.start).lerp(slot.end, midT);
    slot.mesh.position.copy(_vA);
    slot.mesh.scale.set(1, 1, 1);
    slot.mesh.lookAt(slot.end);
    slot.mesh.scale.set(1, 1, segLen);

    slot.haloMesh.position.copy(_vA);
    slot.haloMesh.quaternion.copy(slot.mesh.quaternion);
    slot.haloMesh.scale.set(1, 1, segLen);

    const fade = progress < 0.7 ? 1.0 : Math.max(0, 1 - (progress - 0.7) / 0.3);
    (slot.mesh.material as THREE.MeshBasicMaterial).opacity = fade;
    (slot.haloMesh.material as THREE.MeshBasicMaterial).opacity = fade * 0.5;
  }

  private updateTracers(dt: number): void {
    for (const t of this.tracers) {
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        t.mesh.visible = false;
        t.haloMesh.visible = false;
        continue;
      }
      const progress = Math.max(0, Math.min(1, 1 - t.life / t.maxLife));
      this.positionTracerSegment(t, progress);
    }
  }

  private spawnShell(x: number, y: number, z: number, sideDir = 1): void {
    if (!this.qualityProfile.enableShellCasings) return;
    const s = this.shells[this.shellCursor];
    this.shellCursor = (this.shellCursor + 1) % MAX_SHELLS;
    const rx = Math.cos(this.yaw) * sideDir;
    const rz = -Math.sin(this.yaw) * sideDir;
    s.active = true;
    s.bounced = false;
    s.x = x; s.y = y; s.z = z;
    s.vx = rx * (1.8 + Math.random() * 0.9) + this.pvx * 0.2;
    s.vy = 1.6 + Math.random() * 0.8;
    s.vz = rz * (1.8 + Math.random() * 0.9) + this.pvz * 0.2;
    s.rx = 0; s.ry = 0; s.rz = 0;
    s.vrx = 12 + Math.random() * 8;
    s.vry = 8 + Math.random() * 6;
    s.life = 1.2;
  }

  private updateShells(dt: number): void {
    let dirty = false;
    for (let i = 0; i < MAX_SHELLS; i++) {
      const s = this.shells[i];
      if (!s.active) continue;
      dirty = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.shellMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      s.vy -= 12 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      if (s.y < 0.03) {
        s.y = 0.03;
        s.vy = -s.vy * 0.35;
        s.vx *= 0.6;
        s.vz *= 0.6;
        if (!s.bounced) {
          s.bounced = true;
          if (this.shellDropCooldown <= 0) {
            this.audio.playShellDrop(computeStereoPan(this.px, this.pz, this.yaw, s.x, s.z));
            this.shellDropCooldown = 0.07;
          }
        }
      }
      s.rx += s.vrx * dt;
      s.ry += s.vry * dt;
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.rotation.set(s.rx, s.ry, s.rz);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      this.shellMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (dirty) this.shellMesh.instanceMatrix.needsUpdate = true;
  }

  private spawnImpactMark(x: number, y: number, z: number, nx: number, ny: number, nz: number, colorHex = 0xff6d00): void {
    const slot = this.burnMarks[this.burnMarkCursor];
    this.burnMarkCursor = (this.burnMarkCursor + 1) % this.burnMarks.length;
    slot.active = true;
    // Stay bright for 2.0s, then fade out cleanly over 0.45s
    slot.maxLife = 2.45;
    slot.life = 2.45;
    const len = Math.hypot(nx, ny, nz) || 1;
    _normal.set(nx / len, ny / len, nz / len);
    // Offset slightly along exact surface normal to eliminate z-fighting
    slot.mesh.position.set(x + _normal.x * 0.045, y + _normal.y * 0.045, z + _normal.z * 0.045);
    _quat.setFromUnitVectors(_zAxis, _normal);
    slot.mesh.quaternion.copy(_quat);
    // Fixed consistent size across floors and walls
    slot.mesh.scale.setScalar(1.0);
    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(colorHex);
    mat.opacity = 0.96;
    slot.mesh.visible = true;
  }

  private spawnBurnMark(x: number, y: number, z: number, onFloor: boolean, colorHex = 0xff6d00): void {
    if (onFloor) {
      this.spawnImpactMark(x, y, z, 0, 1, 0, colorHex);
    } else {
      _normal.set(this.camera.position.x - x, 0, this.camera.position.z - z).normalize();
      this.spawnImpactMark(x, y, z, _normal.x, _normal.y, _normal.z, colorHex);
    }
  }

  private spawnDragonSpiral(x: number, y: number, z: number): void {
    const slot = this.dragonSpirals[this.dragonSpiralCursor];
    this.dragonSpiralCursor = (this.dragonSpiralCursor + 1) % this.dragonSpirals.length;
    slot.active = true;
    slot.maxLife = 1.5;
    slot.life = 1.5;
    slot.baseX = x;
    slot.baseY = y - 0.85;
    slot.baseZ = z;
    slot.group.position.set(x, slot.baseY, z);
    slot.group.visible = true;
  }

  private spawnSkinKillEffect(
    x: number,
    y: number,
    z: number,
    kind: 'saturn' | 'starlight' | 'galaxy' | 'nebula' | 'emerald' | 'ember_dragon' | 'phoenix' | 'magma' | 'lava',
  ): void {
    const colorMap: Record<typeof kind, [number, number]> = {
      saturn: [0xff3838, 0xffd54f],
      starlight: [0xffd54f, 0xfff59d],
      galaxy: [0x00e5ff, 0x9b59b6],
      nebula: [0xc084fc, 0x7e22ce],
      emerald: [0x2ed573, 0x55efc4],
      ember_dragon: [0xff4500, 0xffd54f],
      phoenix: [0xff6d00, 0xffe082],
      magma: [0xff3d00, 0xff9f43],
      lava: [0xe65100, 0xff7043],
    };
    const [primary, secondary] = colorMap[kind];
    this.spawnParticles(x, y, z, 22, primary, 9.2);
    this.spawnParticles(x, y + 0.3, z, 14, secondary, 7.6);
    const halo = this.skinHalos[this.skinHaloCursor];
    this.skinHaloCursor = (this.skinHaloCursor + 1) % this.skinHalos.length;
    halo.active = true;
    halo.maxLife = kind === 'saturn' ? 0.68 : 0.48;
    halo.life = halo.maxLife;
    halo.mesh.position.set(x, y, z);
    halo.mesh.rotation.set(Math.PI / 2 + (kind === 'saturn' ? 0.35 : kind === 'magma' ? 0.72 : 0), 0, 0);
    halo.mesh.scale.setScalar(0.5);
    (halo.mesh.material as THREE.MeshBasicMaterial).color.setHex(secondary);
    (halo.mesh.material as THREE.MeshBasicMaterial).opacity = 0.94;
    halo.mesh.visible = true;

    if (kind === 'ember_dragon') {
      this.spawnDragonSpiral(x, y, z);
      this.spawnBurnMark(x, y - 1.15, z, true, 0xff4500);
      this.audio.playDragonRoar(0.85, computeStereoPan(this.px, this.pz, this.yaw, x, z));
    } else if (kind === 'phoenix') {
      this.spawnParticles(x, y + 0.4, z, 24, 0xffd54f, 11.2);
      this.audio.playPhoenixBurst();
    } else if (kind === 'magma') {
      this.spawnParticles(x, y + 0.25, z, 20, 0xff5722, 10.5);
      this.audio.playMagmaSlash();
    } else if (kind === 'lava') {
      this.spawnParticles(x, y + 0.1, z, 16, 0xff6d00, 8.6);
    }

    if (kind === 'saturn') {
      this.spawnParticles(x, y, z, SATURN_KILL_FX_CONFIG.starBurstCount, SATURN_KILL_FX_CONFIG.starColor, 11.5);
      this.spawnParticles(x, y + 0.2, z, 18, SATURN_KILL_FX_CONFIG.nebulaColor, 8.8);
      this.spawnParticles(x, y + 0.1, z, 14, SATURN_KILL_FX_CONFIG.coreColor, 6.2);
      const ringSpecs: Array<{ tiltX: number; tiltY: number; color: number; scale: number; life: number }> = [
        {
          tiltX: Math.PI / 2 + 0.36,
          tiltY: 0,
          color: SATURN_KILL_FX_CONFIG.ringColor,
          scale: SATURN_KILL_FX_CONFIG.ringStartRadius * 2.2,
          life: SATURN_KILL_FX_CONFIG.durationSec * 0.72,
        },
        {
          tiltX: Math.PI / 2 - 0.42,
          tiltY: 0.28,
          color: SATURN_KILL_FX_CONFIG.nebulaColor,
          scale: SATURN_KILL_FX_CONFIG.ringStartRadius * 1.8,
          life: SATURN_KILL_FX_CONFIG.durationSec * 0.62,
        },
        {
          tiltX: Math.PI / 2 + 0.08,
          tiltY: -0.35,
          color: SATURN_KILL_FX_CONFIG.coreColor,
          scale: SATURN_KILL_FX_CONFIG.ringStartRadius * 1.35,
          life: SATURN_KILL_FX_CONFIG.durationSec * 0.5,
        },
      ];
      if (this.qualityProfile.enableExtraKillRings) {
        for (const spec of ringSpecs) {
          const ring = this.skinHalos[this.skinHaloCursor];
          this.skinHaloCursor = (this.skinHaloCursor + 1) % this.skinHalos.length;
          ring.active = true;
          ring.maxLife = spec.life;
          ring.life = spec.life;
          ring.mesh.position.set(x, y, z);
          ring.mesh.rotation.set(spec.tiltX, spec.tiltY, 0);
          ring.mesh.scale.setScalar(spec.scale);
          (ring.mesh.material as THREE.MeshBasicMaterial).color.setHex(spec.color);
          (ring.mesh.material as THREE.MeshBasicMaterial).opacity = 0.96;
          ring.mesh.visible = true;
        }
      }
      this.spawnCartoonBurst(x, y + 0.15, z, true);
    }
  }

  private updateSkinHalos(dt: number): void {
    for (const h of this.skinHalos) {
      if (!h.active) continue;
      h.life -= dt;
      if (h.life <= 0) {
        h.active = false;
        h.mesh.visible = false;
        continue;
      }
      const p = 1 - h.life / h.maxLife;
      h.mesh.scale.setScalar(0.5 + p * 3.8);
      h.mesh.rotation.z += dt * 3.2;
      (h.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 * (1 - p));
    }
    for (const bm of this.burnMarks) {
      if (!bm.active) continue;
      bm.life -= dt;
      if (bm.life <= 0) {
        bm.active = false;
        bm.mesh.visible = false;
        continue;
      }
      // Hold full brightness for 2.0s (life > 0.45), then fade out smoothly
      const mat = bm.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = bm.life > 0.45 ? 0.96 : Math.max(0, (bm.life / 0.45) * 0.96);
    }
    for (const ds of this.dragonSpirals) {
      if (!ds.active) continue;
      ds.life -= dt;
      if (ds.life <= 0) {
        ds.active = false;
        ds.group.visible = false;
        continue;
      }
      const p = 1 - ds.life / ds.maxLife;
      ds.group.position.set(ds.baseX, ds.baseY + p * 2.8, ds.baseZ);
      const kids = ds.group.children;
      for (let i = 0; i < kids.length; i++) {
        const ang = p * Math.PI * 5 - i * 0.52;
        const r = 0.42 + Math.sin(p * Math.PI) * 0.25;
        kids[i].position.set(Math.cos(ang) * r, i * 0.14, Math.sin(ang) * r);
      }
    }
  }

  private spawnCartoonBurst(x: number, y: number, z: number, headshot: boolean): void {
    const slot = this.bursts[this.burstCursor];
    this.burstCursor = (this.burstCursor + 1) % MAX_BURSTS;
    slot.active = true;
    slot.maxLife = headshot ? 0.42 : 0.32;
    slot.life = slot.maxLife;
    slot.sprite.position.set(x, y, z);
    slot.sprite.scale.setScalar(headshot ? 0.85 : 0.6);
    slot.sprite.material.color.setHex(headshot ? 0xffe066 : 0xffffff);
    slot.sprite.material.rotation = Math.random() * Math.PI * 2;
    slot.sprite.material.opacity = 1;
    slot.sprite.visible = true;
  }

  private updateBursts(dt: number): void {
    for (const b of this.bursts) {
      if (!b.active) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.active = false;
        b.sprite.visible = false;
        continue;
      }
      const p = 1 - b.life / b.maxLife;
      b.sprite.scale.setScalar(0.55 + p * 1.9);
      b.sprite.material.opacity = Math.max(0, 1 - p * p);
    }
  }

  private spawnParticles(x: number, y: number, z: number, count: number, colorHex: number, speed: number): void {
    const mult = this.qualityProfile.particleMultiplier;
    const n = Math.max(1, Math.round(count * mult));
    _color.setHex(colorHex);
    for (let i = 0; i < n; i++) {
      const s = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      s.active = true; s.x = x; s.y = y; s.z = z;
      s.vx = (Math.random() - 0.5) * speed * 2;
      s.vy = Math.random() * speed * 1.1;
      s.vz = (Math.random() - 0.5) * speed * 2;
      s.scale = 0.7 + Math.random() * 0.7;
      s.maxLife = 0.25 + Math.random() * 0.28;
      s.life = s.maxLife;
      s.color.copy(_color);
    }
  }

  private updateParticles(dt: number): void {
    let dirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.scale.setScalar(p.scale * (p.life / p.maxLife));
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private buildScoreboard(): ScoreboardEntry[] {
    const myTeam: TeamId = this.onlineActive ? this.onlineMyTeam : 'blue';
    const myName = this.onlineActive ? this.onlineMyName : 'شما';
    const myId = this.onlineActive ? this.onlineMyUid : 'player';
    const list: ScoreboardEntry[] = [
      {
        id: myId, nameFa: myName, team: myTeam, isPlayer: true, alive: this.alive,
        kills: this.kills, deaths: this.deaths, headshots: this.headshots, money: this.money,
        score: this.kills * 100 + this.headshots * 25, colorHex: '#2ED573',
      },
      ...Array.from(this.remotePlayers.values()).map((rp) => ({
        id: rp.uid, nameFa: rp.name, team: rp.team, isPlayer: false, alive: rp.alive,
        kills: rp.kills, deaths: rp.deaths, headshots: rp.headshots, money: rp.money,
        score: rp.kills * 100 + rp.headshots * 25,
        colorHex: rp.team === 'blue' ? '#4FC3F7' : '#FF7043',
      })),
      ...this.bots
        .filter((b) => !this.onlineActive || this.onlineFillBots)
        .map((b) => ({
          id: b.id, nameFa: b.nameFa, team: b.team, isPlayer: false, alive: b.alive,
          kills: b.kills, deaths: b.deaths, headshots: b.headshots, money: b.money,
          score: b.kills * 100 + b.headshots * 25, colorHex: b.colorHex,
        })),
    ];
    list.sort((a, b) => (a.team === b.team ? b.kills - a.kills || a.deaths - b.deaths : a.team === 'blue' ? -1 : 1));
    return list;
  }

  private emitHud(force: boolean): void {
    if (this.disposed && !force) return;
    const myTeam: TeamId = this.onlineActive ? this.onlineMyTeam : 'blue';
    const myId = this.onlineActive ? this.onlineMyUid : 'player';
    const activeId = this.getActiveItemId();
    const isKnife = this.activeSlot === 3;
    const knife = getKnifeDef(this.cosmetics.equippedKnifeId);
    const spec = isKnife ? getItem('glock18') : getItem(activeId);
    const st = this.ensureStock(activeId);
    const eqSkin = getEquippedSkinForTarget(activeId, this.cosmetics);
    const speedRatio = Math.min(1, Math.hypot(this.pvx, this.pvz) / FPS_CONSTANTS.SPRINT_SPEED);
    const spreadPx = Math.round(THREE.MathUtils.lerp(11 + speedRatio * 10 + this.recoilKick * 20, 3 + this.recoilKick * 8, this.adsBlend));

    const ownedSlots: WeaponSlotSnapshot[] = [];
    if (this.primaryId) {
      const s = getItem(this.primaryId);
      const ss = this.ensureStock(this.primaryId);
      ownedSlots.push({ slot: 1, itemId: s.id, nameFa: s.nameFa, shortFa: s.shortFa, mag: ss.mag, reserve: ss.reserve });
    }
    {
      const s = getItem(this.pistolId);
      const ss = this.ensureStock(this.pistolId);
      ownedSlots.push({ slot: 2, itemId: s.id, nameFa: s.nameFa, shortFa: s.shortFa, mag: ss.mag, reserve: ss.reserve });
    }
    {
      ownedSlots.push({ slot: 3, itemId: knife.id, nameFa: knife.nameFa, shortFa: knife.shortFa, mag: 0, reserve: 0 });
    }
    if (this.grenades.length > 0) {
      const g = this.grenades[Math.min(this.activeGrenadeIdx, this.grenades.length - 1)];
      ownedSlots.push({ slot: 4, itemId: g.id, nameFa: g.nameFa, shortFa: g.shortFa, mag: this.grenades.length, reserve: 0 });
    }
    if (this.hasTaser) {
      const s = getItem('zeus_x27');
      const ss = this.ensureStock('zeus_x27');
      ownedSlots.push({ slot: 5, itemId: s.id, nameFa: s.nameFa, shortFa: s.shortFa, mag: ss.mag, reserve: ss.reserve });
    }

    const livingTargets = this.getLivingSpectateTargets();
    const specEntry = this.spectating && livingTargets.length > 0
      ? livingTargets[((this.spectateTargetIdx % livingTargets.length) + livingTargets.length) % livingTargets.length]
      : null;
    const currentSpectated = specEntry?.kind === 'bot' ? specEntry.bot : null;
    const currentSpecRemote = specEntry?.kind === 'remote' ? specEntry.rp : null;

    const minimapBlips: MinimapBlip[] = [
      {
        x: this.px, z: this.pz, yaw: this.yaw, isPlayer: true, team: myTeam, alive: this.alive,
        color: '#2ED573', spotted: true, isCarrier: this.bombCarrierId === myId || this.bombCarrierId === 'player',
      },
      ...this.bots
        .filter((b) => !this.onlineActive || this.onlineFillBots)
        .map((b) => ({
          x: b.x, z: b.z, yaw: b.yaw, isPlayer: false, team: b.team, alive: b.alive,
          color: b.team === 'blue' ? '#4FC3F7' : '#FF3838',
          spotted: b.team === myTeam || b.spottedTimer > 0 || Math.hypot(b.x - this.px, b.z - this.pz) < 18,
          isCarrier: this.bombCarrierId === b.id && (b.team === myTeam || b.spottedTimer > 0),
        })),
      ...Array.from(this.remotePlayers.values()).map((rp) => ({
        x: rp.x, z: rp.z, yaw: rp.yaw, isPlayer: false, team: rp.team, alive: rp.alive,
        color: rp.team === 'blue' ? '#4FC3F7' : '#FF3838',
        spotted: rp.team === myTeam || Math.hypot(rp.x - this.px, rp.z - this.pz) < 18,
        isCarrier: this.bombCarrierId === rp.uid && rp.team === myTeam,
      })),
      ...this.activeHazards.filter((h) => h.kind === 'decoy').map((h) => ({
        x: h.x, z: h.z, yaw: 0, isPlayer: false, team: 'red' as TeamId, alive: true, color: '#FF3838', spotted: true, isDecoy: true,
      })),
    ];

    const inSmoke = this.activeHazards.some((h) => h.kind === 'smoke' && Math.hypot(this.px - h.x, this.pz - h.z) < h.radius * 0.9);
    const plantedSite = this.getPlantedSite();
    const nearBombDefuse =
      this.bombPlanted &&
      this.bomberTeam !== myTeam &&
      this.alive &&
      Math.hypot(this.px - plantedSite.x, this.pz - plantedSite.z) <= plantedSite.radius + 0.6;

    const playerCarriesBomb = (this.bombCarrierId === myId || this.bombCarrierId === 'player') && !this.bombPlanted;
    const nearPlantSite =
      !this.bombPlanted &&
      this.bomberTeam === myTeam &&
      playerCarriesBomb &&
      this.alive &&
      this.roundPhase === 'live'
        ? this.map.bombSites.find(
            (s) => Math.hypot(this.px - s.x, this.pz - s.z) <= s.radius + 0.5 && Math.abs(this.py - s.y) < 1.8,
          )?.id ?? null
        : null;

    let bombCarrierNameFa: string | null = null;
    let bombPos: { x: number; z: number } | null = null;
    if (this.bombPlanted) {
      bombPos = { x: plantedSite.x, z: plantedSite.z };
    } else if (this.bombDropped) {
      bombPos = { x: this.bombDropX, z: this.bombDropZ };
    } else if (playerCarriesBomb) {
      bombCarrierNameFa = 'شما';
      bombPos = { x: this.px, z: this.pz };
    } else if (this.bombCarrierId) {
      const carrierRemote = this.remotePlayers.get(this.bombCarrierId);
      if (carrierRemote) {
        bombCarrierNameFa = carrierRemote.name;
        if (carrierRemote.team === myTeam) {
          bombPos = { x: carrierRemote.x, z: carrierRemote.z };
        }
      } else {
        const carrierBot = this.bots.find((b) => b.id === this.bombCarrierId);
        if (carrierBot) {
          bombCarrierNameFa = carrierBot.nameFa;
          if (carrierBot.team === myTeam || carrierBot.spottedTimer > 0) {
            bombPos = { x: carrierBot.x, z: carrierBot.z };
          }
        }
      }
    }

    const specWeaponId = currentSpectated?.weaponId ?? currentSpecRemote?.weaponId ?? null;
    const targetSpec = specWeaponId ? getItem(specWeaponId) : null;
    const isBotSniperScoped = Boolean(targetSpec?.hasScopeOverlay && (currentSpectated?.hadTarget || currentSpectated?.aiState === 'defuse'));
    const blueAlive =
      (this.alive && myTeam === 'blue' ? 1 : 0) +
      this.bots.filter((b) => (!this.onlineActive || this.onlineFillBots) && b.team === 'blue' && b.alive).length +
      Array.from(this.remotePlayers.values()).filter((rp) => rp.team === 'blue' && rp.alive).length;
    const redAlive =
      (this.alive && myTeam === 'red' ? 1 : 0) +
      this.bots.filter((b) => (!this.onlineActive || this.onlineFillBots) && b.team === 'red' && b.alive).length +
      Array.from(this.remotePlayers.values()).filter((rp) => rp.team === 'red' && rp.alive).length;

    const specX = currentSpectated?.x ?? currentSpecRemote?.x ?? 0;
    const specZ = currentSpectated?.z ?? currentSpecRemote?.z ?? 0;
    const activeCalloutX = currentSpectated?.x ?? currentSpecRemote?.x ?? this.px;
    const activeCalloutY = currentSpectated?.y ?? currentSpecRemote?.y ?? this.py;
    const activeCalloutZ = currentSpectated?.z ?? currentSpecRemote?.z ?? this.pz;

    this.onHudUpdate({
      mode: this.mode,
      mapId: this.map.id,
      mapNameFa: this.map.nameFa,
      calloutFa: getMapCalloutFa(this.map, activeCalloutX, activeCalloutY, activeCalloutZ),
      roundPhase: this.roundPhase,
      roundNumber: this.roundNumber,
      roundsToWin: this.onlineActive ? this.onlineRoundsToWin : FPS_CONSTANTS.ROUNDS_TO_WIN,
      blueRounds: this.blueRounds,
      redRounds: this.redRounds,
      phaseTimer: this.phaseTimer,
      roundBannerText: this.roundBannerText,
      roundBannerWin: this.roundBannerWin,
      roundEndSummary: this.roundEndSummary,
      roundEndFlash: this.roundEndFlash,
      roundEndFlashWin: this.roundEndFlashWin,
      roundEndFade: this.roundEndFade,
      money: this.money,
      armor: currentSpectated ? Math.round(currentSpectated.armor) : currentSpecRemote ? Math.round(currentSpecRemote.armor) : Math.round(this.armor),
      hasHelmet: currentSpectated ? currentSpectated.hasHelmet : currentSpecRemote ? currentSpecRemote.hasHelmet : this.hasHelmet,
      hasDefuseKit: currentSpectated ? currentSpectated.hasDefuseKit : currentSpecRemote ? currentSpecRemote.hasDefuseKit : this.hasDefuseKit,
      hp: currentSpectated ? Math.round(currentSpectated.hp) : currentSpecRemote ? Math.round(currentSpecRemote.hp) : Math.round(this.hp),
      maxHp: FPS_CONSTANTS.MAX_HP,
      alive: this.alive,
      crouching: currentSpectated ? currentSpectated.crouching : currentSpecRemote ? currentSpecRemote.crouching : this.crouching,
      sliding: this.sliding,
      sprinting: currentSpectated ? Math.hypot(currentSpectated.vx, currentSpectated.vz) > 5.5 : this.sprinting,
      pointerLocked: this.pointerLocked,
      activeSlot: specEntry && specWeaponId ? (specWeaponId.startsWith('knife') ? 3 : 1) : this.activeSlot,
      activeWeaponId: specEntry && specWeaponId ? specWeaponId : isKnife ? knife.id : spec.id,
      activeWeaponNameFa: specEntry && targetSpec ? targetSpec.nameFa : isKnife ? knife.shortFa : spec.shortFa,
      activeWeaponHasScope: specEntry && targetSpec ? targetSpec.hasScopeOverlay : isKnife ? false : spec.hasScopeOverlay,
      activeWeaponScopeLevels: specEntry && targetSpec ? targetSpec.scopeLevels : isKnife ? 0 : spec.scopeLevels,
      scopeZoomLevel: specEntry ? (isBotSniperScoped ? 1 : 0) : isKnife ? 0 : this.scopeZoomLevel,
      mag: currentSpectated ? currentSpectated.ammoInMag : currentSpecRemote ? (targetSpec?.magSize ?? 0) : isKnife ? 0 : spec.subType === 'grenade' ? this.grenades.length : st.mag,
      magSize: specEntry && targetSpec ? targetSpec.magSize : isKnife ? 0 : spec.magSize,
      reserve: specEntry ? 120 : isKnife ? 0 : st.reserve,
      reloading: currentSpectated ? currentSpectated.reloadTimer > 0 : currentSpecRemote ? false : !isKnife && this.reloading,
      reloadProgress: currentSpectated
        ? (currentSpectated.reloadTimer > 0 ? (1 - currentSpectated.reloadTimer / currentSpectated.reloadDuration) : 0)
        : !isKnife && this.reloading && !currentSpecRemote
          ? THREE.MathUtils.clamp(1 - this.reloadTimer / Math.max(0.01, this.reloadDuration), 0, 1)
          : 0,
      inspecting: this.inspectTimer > 0,
      scoped: specEntry ? isBotSniperScoped : !isKnife && this.scopeZoomLevel > 0,
      adsBlend: specEntry ? (isBotSniperScoped ? 1 : 0) : isKnife ? 0 : this.adsBlend,
      crosshairSpread: currentSpectated
        ? (8 + (Math.hypot(currentSpectated.vx, currentSpectated.vz) > 1 ? 6 : 0) + Math.round(this.spectatedRecoilKick * 16))
        : currentSpecRemote ? 10
        : isKnife ? 8 : spreadPx,
      hitMarker: { active: this.hitMarkerTimer > 0, headshot: this.hitMarkerHeadshot, kill: this.hitMarkerKill, seq: this.hitMarkerSeq },
      damageFlash: this.damageFlash,
      flashBlind: this.flashBlind,
      inSmoke,
      bomberTeam: this.bomberTeam,
      playerRole: this.bomberTeam === myTeam ? 'bomber' : 'defuser',
      isSuddenDeath: isSuddenDeathRound(this.blueRounds, this.redRounds, this.roundNumber),
      playerHasBomb: playerCarriesBomb,
      bombCarrierId: this.bombCarrierId,
      bombCarrierNameFa,
      bombDropped: this.bombDropped,
      bombPos,
      bombPlanted: this.bombPlanted,
      plantedSiteId: this.plantedSiteId,
      bombTimer: Math.max(0, this.bombTimer),
      nearBombPlantSite: nearPlantSite,
      plantProgress: this.plantProgress,
      nearBombDefuse,
      defuseProgress: this.defuseProgress,
      matchRewardCoins: this.matchRewardCoins,
      coinsBalance: this.profile.coins,
      knifeId: knife.id,
      knifeNameFa: knife.shortFa,
      equippedSkinNameFa: eqSkin?.nameFa ?? null,
      equippedCharacterId: this.getActivePlayerCharacterId(),
      kills: this.kills,
      deaths: this.deaths,
      headshots: this.headshots,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      blueAlive,
      redAlive,
      killFeed: [...this.killFeed],
      scoreboard: this.buildScoreboard(),
      minimapBlips,
      playerX: this.px,
      playerZ: this.pz,
      playerYaw: this.yaw,
      primaryId: this.primaryId,
      pistolId: this.pistolId,
      hasTaser: this.hasTaser,
      grenades: [...this.grenades],
      activeGrenadeIdx: this.activeGrenadeIdx,
      ownedSlots,
      damageNumberText: this.damageNumberText,
      damageNumberHeadshot: this.damageNumberHeadshot,
      damageNumberSeq: this.damageNumberSeq,
      lastKill: this.lastKillBanner,
      streakBanner: this.streakBanner,
      spectating: this.spectating,
      spectatedNameFa: currentSpectated?.nameFa ?? currentSpecRemote?.name ?? null,
      spectatedTeam: currentSpectated?.team ?? currentSpecRemote?.team ?? null,
      spectatedHp: currentSpectated ? Math.round(currentSpectated.hp) : currentSpecRemote ? Math.round(currentSpecRemote.hp) : 0,
      spectatedMaxHp: 100,
      spectatedWeaponNameFa: targetSpec ? targetSpec.shortFa : null,
      spectatedHasBomb: specEntry ? this.bombCarrierId === specEntry.id : false,
      spectatedDefusing: specEntry ? this.plantedSiteId !== null && Math.hypot(specX - plantedSite.x, specZ - plantedSite.z) < 2.5 : false,
      fpsModeQuality: this.settings.quality,
    });
  }
}