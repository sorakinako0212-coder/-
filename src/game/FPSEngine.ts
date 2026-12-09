import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArenaStageId,
  ArmorBonusTotals,
  ArmorLoadoutMap,
  ControlSettings,
  DamageIndicator,
  EnemyArchetype,
  GadgetDef,
  GadgetLoadoutMap,
  GadgetSlotId,
  GadgetSlotState,
  GameMode,
  GamePhase,
  HudSnapshot,
  LoadoutMap,
  MatchResultStats,
  ScoreboardEntry,
  SlotAmmoState,
  StatusAilmentId,
  WeaponDef,
  WeaponSlotId,
} from '../types/game';
import { computeWeaponSetBonuses, RANK_STYLES, WEAPON_BY_ID, WEAPONS, type WeaponSetBonusState } from '../data/weapons';
import {
  computeArmorBonuses,
  getStatusAilmentScale,
  pickRandomHighRankArmorLoadout,
} from '../data/armors';
import { GADGET_BY_ID } from '../data/gadgets';
import { soundEngine } from '../audio/soundEngine';
import { createProceduralTextures, ProceduralTextures } from './textures';
import { buildArena, ArenaData } from './arena';
import { buildWeaponViewModel, WeaponViewModel } from './weaponModels';
import { buildEnemyRig, createActorNameplate, ActorNameplate, EnemyRig } from './enemyModels';
import { MultiplayerClient } from '../net/mpClient';
import type { MpDuelInfo, MpFxEvent, MpGameMode, MpNetActorState, MpServerMsg } from '../types/multiplayer';

// Module-scope scratch math objects (Zero GC in requestAnimationFrame)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _raycaster = new THREE.Raycaster();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

const BOT_CALLSIGNS = [
  'VIPER',
  'TITAN',
  'SPECTRE',
  'FALCON',
  'NOVA',
  'REAPER',
  'ORION',
  'GHOST',
  'BLAZE',
  'APEX',
];

const FFA_COLORS = [
  0xef4444,
  0xf97316,
  0xf59e0b,
  0x10b981,
  0x06b6d4,
  0x3b82f6,
  0x8b5cf6,
  0xd946ef,
  0xf43f5e,
];

interface EnemyEntity {
  id: number;
  name: string;
  archetype: EnemyArchetype;
  rig: EnemyRig;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  hp: number;
  maxHp: number;
  speed: number;
  fireCooldown: number;
  windupTimer: number;
  isWindingUp: boolean;
  hitFlashTimer: number;
  slowTimer: number;
  burnTimer: number;
  burnDps: number;
  burnOwnerId: number;
  burnOwnerTeam: number;
  bleedTimer: number;
  bleedDps: number;
  bleedOwnerId: number;
  bleedOwnerTeam: number;
  stunTimer: number;
  blindTimer: number;
  softBlindTimer: number;
  noJumpTimer: number;
  sensDownTimer: number;
  atkWeakTimer: number;
  atkWeakMult: number;
  electrifiedWeaponId: string | null;
  electrifiedTimer: number;
  strafeSign: number;
  strafeTimer: number;
  team: number; // 1 = Blue / Player team in 5v5, 2 = Red in 5v5, unique in FFA
  isAlly: boolean;
  kills: number;
  deaths: number;
  score: number;
  isDead: boolean;
  respawnTimer: number;
  invulnTimer: number;
  weapon: WeaponDef;
  weaponSwitchTimer: number;
  burstLeft: number;
  armorLoadout: ArmorLoadoutMap;
  armorBonuses: ArmorBonusTotals;
  netId?: string;
  isRemotePlayer?: boolean;
  netTargetPos?: THREE.Vector3;
  netTargetYaw?: number;
  netStealth?: boolean;
  netPseudoStealth?: boolean;
  netOrbitShield?: boolean;
  netGuarding?: boolean;
  netElectrified?: boolean;
  netAntiAimAssist?: boolean;
  netCrowAssistReduce?: boolean;
  netDisconnected?: boolean;
  walkPhase?: number;
  nameplate?: ActorNameplate;
  lastAttackerId?: number;
  lastAttackerTeam?: number;
  lastDamagedAt?: number;
  fatalBombStacks?: number;
  fatalBombDmg?: number;
  fatalBombMarker?: THREE.Mesh;
}

interface ProjectileEntity {
  active: boolean;
  ownerId: number; // 0 = Player, >0 = Bot ID, -1 = Remote MP visual projectile
  ownerTeam: number;
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  gravityScale: number;
  damage: number;
  explosionRadius: number;
  special: WeaponDef['special'];
  bouncesLeft: number;
  life: number;
  color: THREE.Color;
  isVortex: boolean;
  isFlame: boolean;
  isHoming?: boolean;
  homingTurnRate?: number;
  trailAccum?: number;
  prevTrailPos?: THREE.Vector3;
  weaponId?: string;
  visualOnly?: boolean;
  targetNetId?: string;
  senderNetId?: string;
  isMissile?: boolean;
  isDrone?: boolean;
}

interface VortexEntity {
  ownerId: number;
  ownerTeam: number;
  pos: THREE.Vector3;
  timer: number;
  maxTime: number;
  damage: number;
  radius: number;
  color: THREE.Color;
  mesh: THREE.Mesh;
  weaponId?: string;
  pullStrength?: number;
  tickDmg?: number;
  tickTimer?: number;
}

interface TracerBeam {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxRadius: number;
}

interface ParticleItem {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
  gravity: number;
}

interface PickupItem {
  kind: 'health' | 'ammo';
  pos: THREE.Vector3;
  mesh: THREE.Group;
  cooldown: number;
}

interface TurretEntity {
  entityId?: string;
  def: GadgetDef;
  group: THREE.Group;
  headGroup: THREE.Group;
  muzzlePoint: THREE.Object3D;
  aimLaser: THREE.Mesh;
  beaconCrystal: THREE.Mesh;
  pos: THREE.Vector3;
  life: number;
  fireCooldown: number;
  color: THREE.Color;
}

interface RemoteTurretEntity {
  entityId: string;
  senderId: string;
  ownerTeam: number;
  def: GadgetDef;
  group: THREE.Group;
  headGroup: THREE.Group;
  muzzlePoint: THREE.Object3D;
  aimLaser: THREE.Mesh;
  beaconCrystal: THREE.Mesh;
  pos: THREE.Vector3;
  life: number;
  color: THREE.Color;
}

interface RemoteGadgetEntity {
  entityId: string;
  senderId: string;
  kind: 'deploy_shield' | 'mine' | 'beacon';
  group: THREE.Group;
  ringMesh?: THREE.Mesh;
  coreMesh?: THREE.Mesh;
  pos: THREE.Vector3;
  life: number;
}

interface DeployShieldEntity {
  entityId?: string;
  def: GadgetDef;
  group: THREE.Group;
  shieldMesh: THREE.Mesh;
  pos: THREE.Vector3;
  hp: number;
  maxHp: number;
  life: number;
  healsNearby: boolean;
  healRadius: number;
}

interface HomingMissileEntity {
  def: GadgetDef;
  group: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  targetId: number | null;
  life: number;
  speed: number;
  turnRate: number;
  damage: number;
  radius: number;
  color: THREE.Color;
  trailAccum?: number;
  prevTrailPos?: THREE.Vector3;
}

interface MineEntity {
  entityId?: string;
  def: GadgetDef;
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  grounded: boolean;
  life: number;
  armTimer: number;
  damage: number;
  radius: number;
  isCryoEmp: boolean;
  color: THREE.Color;
}

interface BeaconEntity {
  entityId?: string;
  def: GadgetDef;
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
  pos: THREE.Vector3;
  life: number;
  radius: number;
  hpPerSec: number;
  shieldPerSec: number;
  isOverdrive: boolean;
  color: THREE.Color;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onDamageNumber: (dmg: DamageIndicator) => void;
  onPhaseChange: (phase: GamePhase) => void;
  onGameOver: (stats: MatchResultStats) => void;
}

export class FPSEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: ProceduralTextures;
  private arena: ArenaData;

  private phase: GamePhase = 'title';
  private loadout: LoadoutMap;
  private armorLoadout: ArmorLoadoutMap = {};
  private armorBonuses: ArmorBonusTotals = computeArmorBonuses({});
  private activeSlot: WeaponSlotId = 1;
  private slotStates: Record<WeaponSlotId, SlotAmmoState>;
  private viewModels: Partial<Record<WeaponSlotId, WeaponViewModel>> = {};
  private weaponMount = new THREE.Group();

  // Player kinematics
  private playerPos = new THREE.Vector3(0, 0, 26);
  private playerVel = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private isGrounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private airJumpsLeft = 0;
  private hp = 100;
  private maxHp = 100;
  private shield = 50;
  private maxShield = 50;
  private shieldRegenDelay = 0;
  private dashCooldown = 0;
  private dashTimer = 0;
  private dashDir = new THREE.Vector3();
  private guardTimer = 0;
  private guardCooldown = 0;
  private guardBlockFlash = 0;
  private guardBlockedCount = 0;
  private guardShieldGroup: THREE.Group | null = null;
  private guardPanelMat: THREE.MeshBasicMaterial | null = null;
  private guardFrameMat: THREE.MeshBasicMaterial | null = null;
  private playerBurnTimer = 0;
  private playerBurnTick = 0;
  private playerBurnDps = 10;
  private playerBurnOwnerId = -1;
  private playerBurnOwnerTeam = 2;

  // Weapon feel state
  private slotFireCooldowns: Record<WeaponSlotId, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
    6: 0,
  };
  private get fireCooldown(): number {
    return this.slotFireCooldowns[this.activeSlot];
  }
  private set fireCooldown(v: number) {
    this.slotFireCooldowns[this.activeSlot] = v;
  }
  private recoilOffset = 0;
  private recoilPitch = 0;
  private cameraShake = 0;
  private meleeAnimTimer = 0;
  private muzzleFlashTimer = 0;
  private dualFireParity = false;
  private recoilLeft = 0;
  private recoilRight = 0;
  private muzzleFlashSide: 'left' | 'right' = 'right';
  private weaponBobTime = 0;
  private currentFov = 75;
  private isScoped = false;
  private triggerReleased = true;
  private hitstopTimer = 0;
  private weaponChargeTime = 0;
  private wasFiringHeld = false;
  private protoLaserActive = false;
  private protoLaserTickTimer = 0;
  private protoLaserAmmoTicks = 0;
  private protoLaserFxThrottle = 0;
  private protoLaserSoundThrottle = 0;
  private protoBeamMeshes: { outer: THREE.Mesh; inner: THREE.Mesh }[] = [];
  private playerStealthTimer = 0;
  private playerBlindTimer = 0;
  private playerSlowTimer = 0;
  private playerBleedTimer = 0;
  private playerBleedTick = 0;
  private playerBleedDps = 22;
  private playerBleedOwnerId = 0;
  private playerBleedOwnerTeam = 2;
  private playerNoJumpTimer = 0;
  private playerSensDownTimer = 0;
  private playerWeakTimer = 0;
  private playerWeakMult = 1;
  private electrifiedSlotTimers: Record<WeaponSlotId, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
    6: 0,
  };
  private electrifyJamNoticeCooldown = 0;
  private cyanSpiritsBuffTimer = 0;
  private sakuraAntiAssistTimer = 0;
  private crowDashTimer = 0;
  private crowDashSpeed = 38;
  private crowDashDir = new THREE.Vector3();
  private crowDashPulseTimer = 0;
  private crowDashDamageMult = 1;
  private dlxxxviReviveCooldown = 0;
  private dlxxxviRevivePending = false;
  private dlxxxviVoidFallRevive = false;
  private mpVoidFallSent = false;
  private lastPlayerDamagerId = -1;
  private lastPlayerDamagerTeam = 2;
  private lastPlayerDamagerAt = 0;
  private playerSoftBlindTimer = 0;
  private grappleTimer = 0;
  private grappleExtendTimer = 0;
  private grappleExtendDuration = 0.14;
  private grappleTargetPos = new THREE.Vector3();
  private grappleTargetEnemy: EnemyEntity | null = null;
  private grappleSpeed = 42;
  private grappleIsEnemyRush = false;
  private grappleBeamRefresh = 0;
  private grappleStallTimer = 0;
  private deadlyAccessAutoFiring = false;
  private fatalDamageCutTimer = 0;
  private fatalErrorProcCooldown = 0;
  private mpFatalBombCount = 0;

  // Combat & match state
  private activeGameMode: GameMode = 'wave';
  private wave = 1;
  private matchTimeRemaining = 180;
  private playerRespawnTimer = 0;
  private playerInvulnTimer = 0;
  private team1Score = 0;
  private team2Score = 0;
  private score = 0;
  private kills = 0;
  private deaths = 0;
  private combo = 0;
  private comboTimer = 0;
  private waveBanner: string | null = null;
  private waveBannerTimer = 0;
  private betweenWaveTimer = 0;
  private pendingSpawns: EnemyArchetype[] = [];
  private spawnTimer = 0;
  private nextEntityId = 1;
  private nextDmgId = 1;
  private hitmarkerKind: HudSnapshot['hitmarkerKind'] = 'none';
  private hitmarkerTimer = 0;
  private damageFlash = 0;
  private healFlash = 0;
  private statusTip: string | null = null;
  private statusTipTimer = 0;

  // World entities
  private enemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private vortexes: VortexEntity[] = [];
  private tracers: TracerBeam[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private windBlades: { mesh: THREE.Mesh; pos: THREE.Vector3; vel: THREE.Vector3; life: number; maxLife: number }[] = [];
  private purpleAuras: {
    group: THREE.Group;
    pool: THREE.Mesh;
    pillar: THREE.Mesh;
    ring: THREE.Mesh;
    tendrils: THREE.Mesh[];
    life: number;
    maxLife: number;
  }[] = [];
  private pendingCrimsonChains: {
    delay: number;
    fromPos: THREE.Vector3;
    dmg: number;
    attackerId: number;
    attackerTeam: number;
    visited: Set<number>;
    hopsLeft: number;
  }[] = [];
  private pickups: PickupItem[] = [];
  private particles: ParticleItem[] = [];
  private particleMesh: THREE.InstancedMesh;
  private maxParticles = 240;

  // Gadget system state & deployed entities
  private gadgetLoadout: GadgetLoadoutMap = {};
  private gadgetCooldowns: Record<GadgetSlotId, number> = { 1: 0, 2: 0 };
  private gadgetActives: Record<GadgetSlotId, number> = { 1: 0, 2: 0 };
  private turrets: TurretEntity[] = [];
  private remoteTurrets: RemoteTurretEntity[] = [];
  private remoteGadgets: RemoteGadgetEntity[] = [];
  private nextGadgetNetId = 1;
  private flameFxThrottle = 0;
  private deployShields: DeployShieldEntity[] = [];
  private homingMissiles: HomingMissileEntity[] = [];
  private mines: MineEntity[] = [];
  private beacons: BeaconEntity[] = [];
  private orbitShieldTimer = 0;
  private orbitShieldDmgReduction = 0;
  private orbitShieldRegenPerSec = 0;
  private orbitShieldPulseTimer = 0;
  private orbitShieldPulseDmg = 0;
  private orbitShieldPulseRadius = 0;
  private orbitShieldGroup: THREE.Group | null = null;
  private overdriveTimer = 0;
  private blinkSpeedTimer = 0;
  private bloodlustTimer = 0;
  private phantomSpeedTimer = 0;
  private phantomAmbushActive = false;

  // Shared projectile/fx geometries & materials
  private projCoreGeo = new THREE.SphereGeometry(0.11, 8, 8);
  private projSphereGeo = new THREE.SphereGeometry(0.24, 10, 10);
  private projHaloGeo = new THREE.SphereGeometry(0.46, 10, 10);
  private projRingGeo = new THREE.TorusGeometry(0.38, 0.045, 6, 16);
  private projDiscGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.1, 14);
  private projDiscHaloGeo = new THREE.TorusGeometry(0.48, 0.06, 6, 16);
  private projMissileBodyGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.58, 8);
  private projMissileNoseGeo = new THREE.ConeGeometry(0.095, 0.24, 8);
  private projDroneHullGeo = new THREE.BoxGeometry(0.16, 0.085, 0.54);
  private projDroneSpineGeo = new THREE.BoxGeometry(0.11, 0.045, 0.44);
  private projDroneWingGeo = new THREE.BoxGeometry(0.46, 0.022, 0.2);
  private projDroneWingTipGeo = new THREE.BoxGeometry(0.48, 0.016, 0.045);
  private projDroneFinGeo = new THREE.BoxGeometry(0.028, 0.14, 0.16);
  private projDroneNacelleGeo = new THREE.CylinderGeometry(0.042, 0.054, 0.34, 8);
  private projDroneSensorGeo = new THREE.OctahedronGeometry(0.068, 0);
  private tracerGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 6);
  private shockGeo = new THREE.SphereGeometry(1, 16, 12);
  private windBladeGeo = new THREE.TorusGeometry(0.92, 0.085, 6, 18, Math.PI * 0.92);
  private auraPillarGeo = new THREE.CylinderGeometry(0.42, 1.48, 2.25, 14, 1, true);
  private auraRingGeo = new THREE.RingGeometry(0.48, 1.58, 24);
  private auraPoolGeo = new THREE.CircleGeometry(1.52, 24);
  private auraTendrilGeo = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.98, -0.06, 0.0),
      new THREE.Vector3(0.86, 0.34, 0.16),
      new THREE.Vector3(0.56, 0.92, -0.15),
      new THREE.Vector3(0.32, 1.48, 0.12),
      new THREE.Vector3(0.58, 1.98, -0.04),
    ]),
    16,
    0.068,
    6,
    false,
  );

  // Input & Sensitivity state
  private keys: Record<string, boolean> = {};
  private mouseDownLeft = false;
  private mouseDownRight = false;
  private pointerLocked = false;
  private fallbackDragLook = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchFireActive = false;
  private isTouchEnvironment =
    typeof window !== 'undefined' &&
    (navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches);
  private settings: ControlSettings;
  private recentLookTimer = 0;
  private assistCloseness = 0;
  private assistTargetReduced = false;

  // Loop & FPS tracking
  private frameId = 0;
  private lastTime = performance.now();
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private hudThrottle = 0;
  private titleOrbitAngle = 0;
  private disposed = false;

  // Multiplayer room state
  private isMultiplayer = false;
  private mpClient: MultiplayerClient | null = null;
  private mpUnsub: (() => void) | null = null;
  private localPlayerId = '0';
  private localPlayerName = 'あなた (PLAYER)';
  private localPlayerTeam = 1;
  private mpRoomCode = '';
  private mpStateTimer = 0;
  private mpHealAccumHp = 0;
  private mpHealAccumShield = 0;
  private mpHealTimer = 0;
  private mpDamageWeaponOverride = '';
  private duelInfo?: HudSnapshot['duelInfo'];

  constructor(
    container: HTMLElement,
    initialLoadout: LoadoutMap,
    initialSettings: ControlSettings,
    callbacks: EngineCallbacks,
    initialArmorLoadout: ArmorLoadoutMap = {},
    initialGadgetLoadout: GadgetLoadoutMap = {},
  ) {
    this.container = container;
    this.loadout = { ...initialLoadout };
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;
    this.gadgetLoadout = { ...initialGadgetLoadout };

    this.slotStates = this.createInitialSlotStates();
    this.updateArmorLoadout(initialArmorLoadout);

    // Detect software WebGL per Three.js skill directives
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene, Camera, Horizon-matched Fog
    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0x0c1322);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(0x0c1322, 0.0082);

    this.camera = new THREE.PerspectiveCamera(
      75,
      (container.clientWidth || window.innerWidth) /
        (container.clientHeight || window.innerHeight),
      0.08,
      360,
    );
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // Mount first-person weapon group & frontal guard shield to camera
    this.weaponMount.position.set(0.27, -0.24, -0.42);
    this.camera.add(this.weaponMount);
    this.buildFirstPersonGuardShield();

    // Studio Environment Reflection (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    pmremGenerator.dispose();

    // Warm Key Light + Cool Hemisphere Fill + Rim Light
    const hemiLight = new THREE.HemisphereLight(0x8bb8f8, 0x1a2233, 0.92);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.25);
    keyLight.position.set(34, 52, 26);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 5;
    keyLight.shadow.camera.far = 140;
    const d = 48;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rimLight.position.set(-40, 24, -36);
    this.scene.add(rimLight);
    this.rimLight = rimLight;

    // Procedural Textures & Arena
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.arena = buildArena(this.textures, this.settings.stageId);
    this.applyArenaAtmosphere();
    this.scene.add(this.arena.group);

    // Pooled Instanced Particle System (single draw call)
    const partGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const partMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(partGeo, partMat, this.maxParticles);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        size: 1,
        color: new THREE.Color(0xffffff),
        gravity: 9.8,
      });
      _dummy.position.set(0, -999, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Build initial viewmodels & pickups
    this.rebuildAllWeaponModels();
    this.createPickups();
    this.equipSlot(1, false);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.pushHudSnapshot();
    this.startLoop();
  }

  private createInitialSlotStates(): Record<WeaponSlotId, SlotAmmoState> {
    const states = {} as Record<WeaponSlotId, SlotAmmoState>;
    ([1, 2, 3, 4, 5, 6] as WeaponSlotId[]).forEach((slot) => {
      const w = WEAPON_BY_ID[this.loadout[slot]];
      states[slot] = {
        ammo: w.magSize,
        maxAmmo: w.magSize,
        reloading: false,
        reloadProgress: 0,
      };
    });
    return states;
  }

  private rebuildAllWeaponModels() {
    ([1, 2, 3, 4, 5, 6] as WeaponSlotId[]).forEach((slot) => {
      const prev = this.viewModels[slot];
      if (prev) {
        this.weaponMount.remove(prev.root);
        prev.dispose();
      }
      const w = WEAPON_BY_ID[this.loadout[slot]];
      const vm = buildWeaponViewModel(w, this.textures.voxelWeaponPattern);
      vm.root.visible = slot === this.activeSlot && this.phase !== 'title';
      this.weaponMount.add(vm.root);
      this.viewModels[slot] = vm;
    });
  }

  public updateLoadout(newLoadout: LoadoutMap) {
    const changedSlots: WeaponSlotId[] = [];
    ([1, 2, 3, 4, 5, 6] as WeaponSlotId[]).forEach((slot) => {
      if (this.loadout[slot] !== newLoadout[slot]) {
        changedSlots.push(slot);
      }
    });
    this.loadout = { ...newLoadout };
    for (const slot of changedSlots) {
      const prev = this.viewModels[slot];
      if (prev) {
        this.weaponMount.remove(prev.root);
        prev.dispose();
      }
      const w = WEAPON_BY_ID[this.loadout[slot]];
      const vm = buildWeaponViewModel(w, this.textures.voxelWeaponPattern);
      const hideInScope =
        slot === this.activeSlot && this.isScoped && (w.slot === 6 || w.special === 'naginata_curse');
      vm.root.visible = slot === this.activeSlot && this.phase !== 'title' && !hideInScope;
      this.weaponMount.add(vm.root);
      this.viewModels[slot] = vm;
      this.slotStates[slot] = {
        ammo: w.magSize,
        maxAmmo: w.magSize,
        reloading: false,
        reloadProgress: 0,
      };
    }
    const prevMaxShield = this.maxShield;
    this.maxShield =
      50 + this.armorBonuses.bonusShield + (this.getWeaponSetBonuses().cyanSpirits ? 50 : 0);
    const shDelta = this.maxShield - prevMaxShield;
    if (shDelta > 0) this.shield = Math.min(this.maxShield, this.shield + shDelta);
    else this.shield = Math.min(this.maxShield, this.shield);
    if (!this.getWeaponSetBonuses().cyanSpirits) {
      this.cyanSpiritsBuffTimer = 0;
    }
    if (!this.getWeaponSetBonuses().sakuraResist) {
      this.sakuraAntiAssistTimer = 0;
    }
    if (this.isMultiplayer) {
      this.sendMpPlayerState();
    }
    this.pushHudSnapshot();
  }

  private isDlxxxviEquipped(): boolean {
    return this.loadout[6] === 'prototype_dlxxxvi';
  }

  private getWeaponSetBonuses(): WeaponSetBonusState {
    return computeWeaponSetBonuses(Object.values(this.loadout));
  }

  private getFatalBombCount(): number {
    if (this.isMultiplayer) {
      return this.mpFatalBombCount;
    }
    let total = 0;
    for (const e of this.enemies) {
      if (!e.isDead && (e.fatalBombStacks ?? 0) > 0) {
        total += e.fatalBombStacks ?? 0;
      }
    }
    return total;
  }

  public triggerDetonateFatalBombs() {
    if (this.phase !== 'playing' || this.playerRespawnTimer > 0) return;
    this.detonateFatalBombs();
  }

  private attachFatalBombMarker(enemy: EnemyEntity) {
    if (!enemy.fatalBombMarker) {
      const geo = new THREE.OctahedronGeometry(0.24, 0);
      const mat = new THREE.MeshBasicMaterial({
        color: 0x2563eb,
        wireframe: false,
        transparent: true,
        opacity: 0.94,
      });
      const marker = new THREE.Mesh(geo, mat);
      marker.position.set(0, enemy.rig.height * 0.62, 0.42);
      enemy.rig.root.add(marker);
      enemy.fatalBombMarker = marker;
    }
    enemy.fatalBombMarker.visible = true;
  }

  private detonateFatalBombs() {
    if (this.isMultiplayer) {
      if (this.mpFatalBombCount <= 0) return;
      this.mpFatalBombCount = 0;
      for (const e of this.enemies) {
        if ((e.fatalBombStacks ?? 0) > 0) {
          e.fatalBombStacks = 0;
          if (e.fatalBombMarker) e.fatalBombMarker.visible = false;
          _v2.set(e.pos.x, e.pos.y + e.rig.height * 0.55, e.pos.z);
          this.spawnShockwave(_v2, 4.4, new THREE.Color(0x2563eb));
          this.spawnParticles(_v2, 16, new THREE.Color(0x3b82f6), 9);
        }
      }
      this.mpClient?.sendImmediate({ type: 'combat:detonate_bombs' });
      soundEngine.playBombDetonate();
      this.cameraShake = Math.min(0.18, this.cameraShake + 0.08);
      this.pushHudSnapshot();
      return;
    }

    let detonatedAny = false;
    const upDir = new THREE.Vector3(0, 1, 0);
    for (const e of [...this.enemies]) {
      const stacks = e.fatalBombStacks ?? 0;
      if (e.isDead || stacks <= 0) continue;
      detonatedAny = true;
      const dmg = stacks * (e.fatalBombDmg ?? 230);
      e.fatalBombStacks = 0;
      if (e.fatalBombMarker) e.fatalBombMarker.visible = false;
      const center = new THREE.Vector3(e.pos.x, e.pos.y + e.rig.height * 0.55, e.pos.z);
      this.spawnShockwave(center, 4.2 + stacks * 0.6, new THREE.Color(0x2563eb));
      this.spawnParticles(center, 18, new THREE.Color(0x2563eb), 10);
      this.spawnParticles(center, 8, new THREE.Color(0x60a5fa), 7);
      this.damageEnemy(e, dmg, false, center, upDir, 'none', 0, 1);
    }
    if (detonatedAny) {
      soundEngine.playBombDetonate();
      this.cameraShake = Math.min(0.18, this.cameraShake + 0.08);
      this.statusTip = 'フェイタル・ディザスター：時限爆弾一斉起爆！';
      this.statusTipTimer = 1.4;
      this.pushHudSnapshot();
    }
  }

  private isSakuraAntiAssistActive(): boolean {
    return (
      this.phase === 'playing' &&
      this.playerRespawnTimer <= 0 &&
      this.sakuraAntiAssistTimer > 0 &&
      this.getWeaponSetBonuses().sakuraResist
    );
  }

  private triggerSakuraReloadAntiAssist() {
    if (!this.getWeaponSetBonuses().sakuraResist) return;
    this.sakuraAntiAssistTimer = 5.0;
    if (this.isMultiplayer) {
      this.sendMpPlayerState();
    }
  }

  private getStatusScale(ailment: StatusAilmentId): number {
    return getStatusAilmentScale(this.armorBonuses, ailment);
  }

  private applyPlayerBurn(duration: number, dps: number, ownerId: number, ownerTeam: number) {
    const scale = this.getStatusScale('burn');
    if (scale <= 0) return;
    this.playerBurnTimer = Math.max(this.playerBurnTimer, duration * scale);
    this.playerBurnDps = Math.max(1, dps * scale);
    this.playerBurnOwnerId = ownerId;
    this.playerBurnOwnerTeam = ownerTeam;
  }

  private applyPlayerBleed(duration: number, dps: number, ownerId: number, ownerTeam: number) {
    const scale = this.getStatusScale('bleed');
    if (scale <= 0) return;
    this.playerBleedTimer = Math.max(this.playerBleedTimer, duration * scale);
    this.playerBleedDps = Math.max(1, dps * scale);
    this.playerBleedOwnerId = ownerId;
    this.playerBleedOwnerTeam = ownerTeam;
  }

  private applyPlayerBlind(duration: number) {
    const scale = this.getStatusScale('blind');
    if (scale <= 0) return;
    this.playerBlindTimer = Math.max(this.playerBlindTimer, duration * scale);
  }

  private applyPlayerSlow(duration: number) {
    const scale = this.getStatusScale('slow');
    if (scale <= 0) return;
    this.playerSlowTimer = Math.max(this.playerSlowTimer, duration * scale);
  }

  private applyPlayerNoJump(duration: number) {
    const scale = this.getStatusScale('noJump');
    if (scale <= 0) return;
    this.playerNoJumpTimer = Math.max(this.playerNoJumpTimer, duration * scale);
  }

  private applyPlayerSensDown(duration: number) {
    const scale = this.getStatusScale('sensDown');
    if (scale <= 0) return;
    this.playerSensDownTimer = Math.max(this.playerSensDownTimer, duration * scale);
  }

  private applyPlayerWeak(duration: number, rawMult: number) {
    const scale = this.getStatusScale('atkWeak');
    if (scale <= 0) return;
    const effectiveMult = 1 - (1 - rawMult) * scale;
    this.playerWeakTimer = Math.max(this.playerWeakTimer, duration * scale);
    this.playerWeakMult = Math.min(this.playerWeakMult, effectiveMult);
  }

  private rimLight!: THREE.DirectionalLight;

  private applyArenaAtmosphere() {
    this.scene.background = new THREE.Color(this.arena.skyBgHex);
    this.scene.fog = new THREE.FogExp2(this.arena.fogHex, this.arena.fogDensity);
    if (this.rimLight) {
      this.rimLight.color.setHex(this.arena.rimLightHex);
    }
  }

  public setStage(stageId: ArenaStageId) {
    if (this.arena && this.arena.stageId === stageId) return;
    if (this.arena) {
      this.scene.remove(this.arena.group);
      this.arena.dispose();
    }
    this.arena = buildArena(this.textures, stageId);
    this.scene.add(this.arena.group);
    this.applyArenaAtmosphere();
    this.createPickups();
  }

  private createPickups() {
    for (const pk of this.pickups) {
      this.scene.remove(pk.mesh);
      this.disposeObjectTree(pk.mesh);
    }
    this.pickups = [];
    this.arena.pickupSpots.forEach((spot, idx) => {
      const kind: 'health' | 'ammo' = idx % 2 === 0 ? 'health' : 'ammo';
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color: kind === 'health' ? 0x10b981 : 0xf59e0b,
        emissive: kind === 'health' ? 0x059669 : 0xd97706,
        emissiveIntensity: 1.2,
        roughness: 0.25,
        metalness: 0.5,
      });
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.45, 0.65), mat);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.55, 0.05, 6, 16),
        mat,
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.35;
      g.add(box, ring);
      g.position.set(spot.x, spot.y + 0.75, spot.z);
      this.scene.add(g);
      this.pickups.push({
        kind,
        pos: new THREE.Vector3(spot.x, spot.y + 0.75, spot.z),
        mesh: g,
        cooldown: 0,
      });
    });
  }

  public startNewGame() {
    soundEngine.unlock();
    this.stopMultiplayerMatch();
    this.clearCombatEntities();
    this.setStage(this.settings.stageId);
    this.isMultiplayer = false;
    this.localPlayerTeam = 1;
    this.localPlayerName = 'あなた (PLAYER)';
    this.activeGameMode = this.settings.gameMode;
    this.duelInfo = undefined;
    const startSp = this.pickSafeSpawnPoint(1, 0);
    this.playerPos.copy(startSp);
    this.playerVel.set(0, 0, 0);
    this.yaw = Math.atan2(-startSp.x, -startSp.z);
    this.pitch = 0;
    this.dlxxxviVoidFallRevive = false;
    this.mpVoidFallSent = false;
    this.lastPlayerDamagerId = -1;
    this.hp = this.maxHp;
    this.shield = this.maxShield;
    this.dashCooldown = 0;
    this.guardTimer = 0;
    this.guardCooldown = 0;
    this.guardBlockFlash = 0;
    this.guardBlockedCount = 0;
    if (this.guardShieldGroup) this.guardShieldGroup.visible = false;
    this.playerStealthTimer = 0;
    this.playerBlindTimer = 0;
    this.playerSlowTimer = 0;
    this.playerBleedTimer = 0;
    this.playerBleedTick = 0;
    this.playerNoJumpTimer = 0;
    this.playerSensDownTimer = 0;
    this.playerWeakTimer = 0;
    this.playerWeakMult = 1;
    this.cyanSpiritsBuffTimer = 0;
    this.sakuraAntiAssistTimer = 0;
    this.deadlyAccessAutoFiring = false;
    this.fatalDamageCutTimer = 0;
    this.fatalErrorProcCooldown = 0;
    this.mpFatalBombCount = 0;
    this.clearPlayerElectrified();
    this.slotFireCooldowns = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
    this.recoilLeft = 0;
    this.recoilRight = 0;
    this.crowDashTimer = 0;
    this.crowDashPulseTimer = 0;
    this.weaponChargeTime = 0;
    this.wasFiringHeld = false;
    this.stopContinuousPrototypeLaser();
    this.playerBurnTimer = 0;
    this.playerBurnTick = 0;
    this.dlxxxviReviveCooldown = 0;
    this.dlxxxviRevivePending = false;
    this.playerSoftBlindTimer = 0;
    this.airJumpsLeft = this.armorBonuses.doubleJump ? 1 : 0;
    this.blinkSpeedTimer = 0;
    this.bloodlustTimer = 0;
    this.phantomSpeedTimer = 0;
    this.phantomAmbushActive = false;
    this.grappleTimer = 0;
    this.grappleExtendTimer = 0;
    this.grappleTargetEnemy = null;
    this.wave = 1;
    this.matchTimeRemaining = 180;
    this.playerRespawnTimer = 0;
    this.playerInvulnTimer = this.activeGameMode === 'wave' ? 0 : 1.5;
    this.team1Score = 0;
    this.team2Score = 0;
    this.score = 0;
    this.kills = 0;
    this.deaths = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.damageFlash = 0;
    this.healFlash = 0;
    this.betweenWaveTimer = 0;
    this.gadgetCooldowns = { 1: 0, 2: 0 };
    this.gadgetActives = { 1: 0, 2: 0 };
    this.orbitShieldTimer = 0;
    this.overdriveTimer = 0;
    this.slotStates = this.createInitialSlotStates();
    this.equipSlot(1, false);
    this.setPhase('playing');
    this.startWave(1);
    this.requestLock();
  }

  public resumeGame() {
    soundEngine.unlock();
    this.setPhase('playing');
    this.requestLock();
  }

  public openArmory() {
    this.unlockPointer();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.touchFireActive = false;
    this.weaponChargeTime = 0;
    this.wasFiringHeld = false;
    this.grappleTimer = 0;
    this.grappleExtendTimer = 0;
    this.grappleTargetEnemy = null;
    this.stopContinuousPrototypeLaser();
    this.isScoped = false;
    this.setPhase('armory');
  }

  public closeArmoryAndResume() {
    soundEngine.unlock();
    this.setPhase('playing');
    this.requestLock();
  }

  public pauseGame() {
    this.unlockPointer();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.touchFireActive = false;
    this.weaponChargeTime = 0;
    this.wasFiringHeld = false;
    this.grappleTimer = 0;
    this.grappleExtendTimer = 0;
    this.grappleTargetEnemy = null;
    this.stopContinuousPrototypeLaser();
    this.isScoped = false;
    this.setPhase('paused');
  }

  public setPhase(phase: GamePhase) {
    this.phase = phase;
    if (phase !== 'playing') {
      this.stopContinuousPrototypeLaser();
    }
    const vm = this.viewModels[this.activeSlot];
    if (vm) {
      const aw = this.getActiveWeapon();
      const hideInScope = this.isScoped && (aw.slot === 6 || aw.special === 'naginata_curse');
      vm.root.visible = phase === 'playing' && !hideInScope;
    }
    this.callbacks.onPhaseChange(phase);
    this.pushHudSnapshot();
  }

  public updateSettings(next: ControlSettings) {
    this.settings = { ...next };
    if (!this.isMultiplayer && next.stageId && this.arena && next.stageId !== this.arena.stageId) {
      this.setStage(next.stageId);
    }
  }

  public updateArmorLoadout(next: ArmorLoadoutMap) {
    const prevMaxHp = this.maxHp;
    const prevMaxShield = this.maxShield;
    this.armorLoadout = { ...next };
    this.armorBonuses = computeArmorBonuses(this.armorLoadout);
    this.maxHp = 100 + this.armorBonuses.bonusHp;
    this.maxShield =
      50 + this.armorBonuses.bonusShield + (this.getWeaponSetBonuses().cyanSpirits ? 50 : 0);

    const hpGain = this.maxHp - prevMaxHp;
    const shieldGain = this.maxShield - prevMaxShield;
    if (hpGain > 0) this.hp = Math.min(this.maxHp, this.hp + hpGain);
    else this.hp = Math.min(this.maxHp, this.hp);

    if (shieldGain > 0) this.shield = Math.min(this.maxShield, this.shield + shieldGain);
    else this.shield = Math.min(this.maxShield, this.shield);

    if (this.getStatusScale('burn') <= 0) this.playerBurnTimer = 0;
    if (this.getStatusScale('bleed') <= 0) this.playerBleedTimer = 0;
    if (this.getStatusScale('blind') <= 0) {
      this.playerBlindTimer = 0;
      this.playerSoftBlindTimer = 0;
    }
    if (this.getStatusScale('slow') <= 0) this.playerSlowTimer = 0;
    if (this.getStatusScale('noJump') <= 0) this.playerNoJumpTimer = 0;
    if (this.getStatusScale('sensDown') <= 0) this.playerSensDownTimer = 0;
    if (this.getStatusScale('atkWeak') <= 0) {
      this.playerWeakTimer = 0;
      this.playerWeakMult = 1;
    }
    if (this.getStatusScale('electrify') <= 0) {
      this.clearPlayerElectrified();
    }
    if (this.isGrounded) {
      this.airJumpsLeft = this.armorBonuses.doubleJump ? 1 : 0;
    }

    if (this.callbacks && this.slotStates && this.arena) {
      this.pushHudSnapshot();
    }
  }

  public updateGadgetLoadout(next: GadgetLoadoutMap) {
    ([1, 2] as GadgetSlotId[]).forEach((slot) => {
      if (this.gadgetLoadout[slot] !== next[slot]) {
        this.gadgetCooldowns[slot] = 0;
        this.gadgetActives[slot] = 0;
      }
    });
    this.gadgetLoadout = { ...next };
    if (this.callbacks && this.slotStates && this.arena) {
      this.pushHudSnapshot();
    }
  }

  public setTouchMove(x: number, y: number) {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  private getAimFrictionScale(): number {
    const activeW = this.getActiveWeapon();
    const isStrongSniperAssist =
      activeW.special === 'checkmate' || activeW.special === 'prototype_dlxxxvi';
    const isSakuraAssist =
      activeW.archetype === 'kurozakura_saisei' || activeW.archetype === 'kakuzakura_hakai';
    const isCyanAssist = activeW.special === 'cyan_echo';
    const isCrowNightmare = activeW.special === 'atk_weaken_33';
    const hasBuiltinAssist = isStrongSniperAssist || isCrowNightmare || isSakuraAssist || isCyanAssist;
    if ((!this.settings.aimAssist && !hasBuiltinAssist) || this.assistCloseness <= 0.001) return 1.0;
    const strength = isStrongSniperAssist
      ? Math.max(1.0, this.settings.aimAssistStrength * 1.3)
      : isCrowNightmare
      ? Math.max(0.95, this.settings.aimAssistStrength * 1.25)
      : isSakuraAssist || isCyanAssist
      ? Math.max(0.88, this.settings.aimAssistStrength * 1.15)
      : this.settings.aimAssistStrength;
    const frictionScale = this.assistTargetReduced ? 0.2 : 1.0;
    return Math.max(0.35, 1.0 - this.assistCloseness * 0.4 * strength * frictionScale);
  }

  public addTouchLook(dx: number, dy: number) {
    if (this.phase !== 'playing') return;
    if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) {
      this.recentLookTimer = 0.25;
    }
    const base = 0.0036 * this.settings.lookSensitivity * this.settings.touchSensitivity;
    const debuffSensMult =
      this.playerSensDownTimer > 0 ? 1 - (1 - 0.22) * this.getStatusScale('sensDown') : 1.0;
    const mult =
      (this.isScoped ? this.settings.adsSensitivity : 1.0) *
      this.getAimFrictionScale() *
      debuffSensMult;
    const ySign = this.settings.invertY ? -1 : 1;
    this.yaw -= dx * base * mult;
    this.pitch -= dy * base * mult * ySign;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.46, 1.46);
  }

  public setTouchFire(active: boolean) {
    if (this.phase !== 'playing') {
      this.touchFireActive = false;
      return;
    }
    soundEngine.unlock();
    this.touchFireActive = active;
    if (active) {
      this.tryFire();
    } else {
      this.triggerReleased = true;
    }
  }

  public toggleAds() {
    if (this.phase !== 'playing') return;
    this.isScoped = !this.isScoped;
    const w = this.getActiveWeapon();
    const vm = this.viewModels[this.activeSlot];
    if (vm) {
      vm.root.visible = !(this.isScoped && (w.slot === 6 || w.special === 'naginata_curse'));
    }
    this.pushHudSnapshot();
  }

  public triggerJump() {
    if (this.phase === 'playing') {
      this.jumpBufferTimer = 0.14;
    }
  }

  public triggerDash() {
    this.tryDash();
  }

  public triggerGuard() {
    this.tryGuard();
  }

  public triggerReloadAction() {
    if (this.phase === 'playing') {
      this.triggerReload();
    }
  }

  public triggerGadget(slot: GadgetSlotId) {
    if (this.phase !== 'playing' || this.playerRespawnTimer > 0) return;
    soundEngine.unlock();
    const gId = this.gadgetLoadout[slot];
    const def = gId ? GADGET_BY_ID[gId] : undefined;
    if (!def) {
      this.statusTip = `ガジェット枠${slot}は未装備です（ショップで設定）`;
      this.statusTipTimer = 1.6;
      this.pushHudSnapshot();
      return;
    }
    if (this.gadgetCooldowns[slot] > 0) return;

    this.gadgetCooldowns[slot] = def.cooldown;
    this.gadgetActives[slot] = def.duration;
    this.activateGadgetEffect(def);
    this.statusTip = `${def.jpName} 起動！`;
    this.statusTipTimer = 1.5;
    this.pushHudSnapshot();
  }

  private shouldUseTouchControls(): boolean {
    if (this.settings.touchMode === 'on') return true;
    if (this.settings.touchMode === 'off') return false;
    return this.isTouchEnvironment;
  }

  public requestLock() {
    if (this.shouldUseTouchControls()) return;
    const canvas = this.renderer.domElement;
    if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
      try {
        const res = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch {
        // Fallback drag look remains active
      }
    }
  }

  public unlockPointer() {
    if (document.pointerLockElement && document.exitPointerLock) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
  }

  private clearCombatEntities() {
    for (const e of this.enemies) {
      e.nameplate?.dispose();
      this.scene.remove(e.rig.root);
      e.rig.dispose();
    }
    this.enemies = [];

    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
      this.disposeProjectileMesh(p.mesh);
    }
    this.projectiles = [];

    for (const v of this.vortexes) {
      this.scene.remove(v.mesh);
      v.mesh.geometry.dispose();
      (v.mesh.material as THREE.Material).dispose();
    }
    this.vortexes = [];

    for (const t of this.tracers) {
      this.scene.remove(t.mesh);
      (t.mesh.material as THREE.Material).dispose();
    }
    this.tracers = [];
    this.stopContinuousPrototypeLaser();

    for (const s of this.shockwaves) {
      this.scene.remove(s.mesh);
      (s.mesh.material as THREE.Material).dispose();
    }
    this.shockwaves = [];

    for (const wb of this.windBlades) {
      this.scene.remove(wb.mesh);
      (wb.mesh.material as THREE.Material).dispose();
    }
    this.windBlades = [];
    for (const aura of this.purpleAuras) {
      this.scene.remove(aura.group);
      (aura.pool.material as THREE.Material).dispose();
      (aura.pillar.material as THREE.Material).dispose();
      (aura.ring.material as THREE.Material).dispose();
      for (const t of aura.tendrils) {
        (t.material as THREE.Material).dispose();
      }
    }
    this.purpleAuras = [];
    this.pendingCrimsonChains = [];
    this.playerBlindTimer = 0;
    this.playerSoftBlindTimer = 0;
    this.playerSlowTimer = 0;
    this.playerBleedTimer = 0;
    this.playerBleedTick = 0;
    this.playerNoJumpTimer = 0;
    this.playerSensDownTimer = 0;
    this.playerWeakTimer = 0;
    this.playerWeakMult = 1;
    this.cyanSpiritsBuffTimer = 0;
    this.sakuraAntiAssistTimer = 0;
    this.deadlyAccessAutoFiring = false;
    this.fatalDamageCutTimer = 0;
    this.fatalErrorProcCooldown = 0;
    this.mpFatalBombCount = 0;
    this.grappleTimer = 0;
    this.grappleExtendTimer = 0;
    this.grappleTargetEnemy = null;
    this.clearPlayerElectrified();

    for (const t of this.turrets) {
      this.scene.remove(t.group);
      this.disposeObjectTree(t.group);
    }
    this.turrets = [];

    for (const rt of this.remoteTurrets) {
      this.scene.remove(rt.group);
      this.disposeObjectTree(rt.group);
    }
    this.remoteTurrets = [];

    for (const rg of this.remoteGadgets) {
      this.scene.remove(rg.group);
      this.disposeObjectTree(rg.group);
    }
    this.remoteGadgets = [];

    for (const sh of this.deployShields) {
      this.scene.remove(sh.group);
      this.disposeObjectTree(sh.group);
    }
    this.deployShields = [];

    for (const m of this.homingMissiles) {
      this.scene.remove(m.group);
      this.disposeObjectTree(m.group);
    }
    this.homingMissiles = [];

    for (const mine of this.mines) {
      this.scene.remove(mine.group);
      this.disposeObjectTree(mine.group);
    }
    this.mines = [];

    for (const b of this.beacons) {
      this.scene.remove(b.group);
      this.disposeObjectTree(b.group);
    }
    this.beacons = [];

    if (this.orbitShieldGroup) {
      this.scene.remove(this.orbitShieldGroup);
      this.disposeObjectTree(this.orbitShieldGroup);
      this.orbitShieldGroup = null;
    }
    this.orbitShieldTimer = 0;
    this.overdriveTimer = 0;
    this.blinkSpeedTimer = 0;
    this.bloodlustTimer = 0;
    this.phantomSpeedTimer = 0;
    this.phantomAmbushActive = false;

    this.pendingSpawns = [];
  }

  private disposeObjectTree(root: THREE.Object3D) {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }

  private pickRandomBotWeapon(): WeaponDef {
    return WEAPONS[Math.floor(Math.random() * WEAPONS.length)];
  }

  private isHostile(attackerId: number, attackerTeam: number, targetId: number, targetTeam: number): boolean {
    if (attackerId === targetId) return false;
    if (this.activeGameMode === 'free_for_all') return true;
    const effTeamA = attackerId === 0 ? this.localPlayerTeam : attackerTeam;
    const effTeamB = targetId === 0 ? this.localPlayerTeam : targetTeam;
    return effTeamA !== effTeamB;
  }

  private pickSafeSpawnPoint(forTeam: number, forId: number): THREE.Vector3 {
    const spots = this.arena.spawnPoints;
    let bestSpot = spots[Math.floor(Math.random() * spots.length)];
    let bestMinDist = -1;

    for (let i = 0; i < spots.length; i++) {
      const sp = spots[i];
      let minHostileDist = 999;

      if (this.playerRespawnTimer <= 0 && this.isHostile(forId, forTeam, 0, 1)) {
        const d = Math.hypot(sp.x - this.playerPos.x, sp.z - this.playerPos.z);
        if (d < minHostileDist) minHostileDist = d;
      }

      for (const e of this.enemies) {
        if (e.isDead) continue;
        if (!this.isHostile(forId, forTeam, e.id, e.team)) continue;
        const d = Math.hypot(sp.x - e.pos.x, sp.z - e.pos.z);
        if (d < minHostileDist) minHostileDist = d;
      }

      // Add small random tie-breaker so respawns don't always stack on exact same tile
      const jittered = minHostileDist + Math.random() * 6;
      if (jittered > bestMinDist) {
        bestMinDist = jittered;
        bestSpot = sp;
      }
    }

    const jitterRange = this.arena.hasSolidGround ? 3.4 : 1.5;
    const jx = bestSpot.x + (Math.random() - 0.5) * jitterRange;
    const jz = bestSpot.z + (Math.random() - 0.5) * jitterRange;
    const fy = this.arena.getFloorHeight(jx, jz, bestSpot.y + 1.0);
    if (!this.arena.hasSolidGround && fy < -100) {
      return new THREE.Vector3(bestSpot.x, bestSpot.y, bestSpot.z);
    }
    return new THREE.Vector3(jx, fy, jz);
  }

  private startWave(waveNum: number) {
    this.wave = waveNum;
    const mode = this.activeGameMode;

    if (mode === 'team_5v5') {
      // 5v5 Team Battle: Player + 4 AI allies (Team 1) vs 5 AI enemies (Team 2)
      this.waveBanner = `チーム戦 5v5（3分間ポイント勝負）`;
      this.waveBannerTimer = 3.2;
      this.pendingSpawns = [];
      for (let i = 0; i < 4; i++) {
        this.spawnBotWithTeam(1, i === 0 ? 'scout' : i === 3 ? 'sniper' : 'trooper', `ALLY-${i + 1}`);
      }
      for (let i = 0; i < 5; i++) {
        this.spawnBotWithTeam(2, i === 0 ? 'scout' : i === 4 ? 'sniper' : 'trooper', BOT_CALLSIGNS[i]);
      }
    } else if (mode === 'free_for_all') {
      // 10-player Free For All Deathmatch (Player + 9 Bots)
      this.waveBanner = `10人デスマッチ（3分間・1位を目指せ！）`;
      this.waveBannerTimer = 3.2;
      this.pendingSpawns = [];
      for (let i = 0; i < 9; i++) {
        const arch: EnemyArchetype = i % 4 === 1 ? 'scout' : i % 4 === 3 ? 'sniper' : 'trooper';
        this.spawnBotWithTeam(100 + i, arch, BOT_CALLSIGNS[i], FFA_COLORS[i % FFA_COLORS.length]);
      }
    } else {
      const total = 5 + waveNum * 3;
      const queue: EnemyArchetype[] = [];
      for (let i = 0; i < total; i++) {
        const r = Math.random();
        if (waveNum >= 3 && i % 5 === 4) {
          queue.push('juggernaut');
        } else if (waveNum >= 2 && r < 0.22) {
          queue.push('sniper');
        } else if (r < 0.52) {
          queue.push('scout');
        } else {
          queue.push('trooper');
        }
      }
      this.pendingSpawns = queue;
      this.spawnTimer = 0.4;
      this.waveBanner = `WAVE ${waveNum} 開始`;
      this.waveBannerTimer = 2.6;
    }
    this.pushHudSnapshot();
  }

  private spawnEnemy(archetype: EnemyArchetype) {
    this.spawnBotWithTeam(2, archetype);
  }

  private spawnBotWithTeam(
    team: number,
    archetype: EnemyArchetype,
    customName?: string,
    customVisorHex?: number,
  ) {
    const entityId = this.nextEntityId++;
    const armorLoadout = pickRandomHighRankArmorLoadout();
    const armorBonuses = computeArmorBonuses(armorLoadout);
    const rig = buildEnemyRig(archetype, this.textures.contactShadow, armorLoadout);
    const mode = this.activeGameMode;
    const isAlly = mode === 'team_5v5' && team === 1;

    if (isAlly) {
      rig.visorMat.color.setHex(0x38bdf8);
      rig.visorMat.emissive.setHex(0x0284c7);
    } else if (mode === 'team_5v5' && team === 2) {
      rig.visorMat.color.setHex(0xef4444);
      rig.visorMat.emissive.setHex(0xdc2626);
    } else if (customVisorHex !== undefined) {
      rig.visorMat.color.setHex(customVisorHex);
      rig.visorMat.emissive.setHex(customVisorHex);
    }

    const weapon = this.pickRandomBotWeapon();
    rig.gunMat.emissive.set(weapon.accentColor);
    rig.setWeaponVisual(weapon.archetype);

    let maxHp = 120;
    if (this.settings.botHpMatch || mode !== 'wave') {
      // Fair PvP HP parity (150 EHP = Player 100 HP + 50 Shield) + random ☆4/☆5 4-piece armor HP/Shield
      maxHp = this.settings.botHpMatch ? 150 : archetype === 'juggernaut' ? 180 : 125;
    } else {
      const waveScale = 1 + (this.wave - 1) * 0.14;
      maxHp = Math.round(
        (archetype === 'juggernaut' ? 230 : archetype === 'sniper' ? 95 : archetype === 'scout' ? 85 : 115) *
          waveScale,
      );
    }
    maxHp += armorBonuses.bonusHp + armorBonuses.bonusShield;

    const speed =
      archetype === 'scout'
        ? 9.2
        : archetype === 'juggernaut'
        ? 3.8
        : archetype === 'sniper'
        ? 4.8
        : 6.2;

    const pos = this.pickSafeSpawnPoint(team, entityId);
    rig.root.position.copy(pos);
    this.scene.add(rig.root);

    this.enemies.push({
      id: entityId,
      name: customName ?? `BOT-${entityId}`,
      archetype,
      rig,
      pos,
      vel: new THREE.Vector3(),
      hp: maxHp,
      maxHp,
      speed,
      fireCooldown: 0.7 + Math.random() * 1.1,
      windupTimer: 0,
      isWindingUp: false,
      hitFlashTimer: 0,
      slowTimer: 0,
      burnTimer: 0,
      burnDps: 18,
      burnOwnerId: 0,
      burnOwnerTeam: 1,
      bleedTimer: 0,
      bleedDps: 26,
      bleedOwnerId: 0,
      bleedOwnerTeam: 1,
      stunTimer: 0,
      blindTimer: 0,
      softBlindTimer: 0,
      noJumpTimer: 0,
      sensDownTimer: 0,
      atkWeakTimer: 0,
      atkWeakMult: 1,
      electrifiedWeaponId: null,
      electrifiedTimer: 0,
      strafeSign: Math.random() > 0.5 ? 1 : -1,
      strafeTimer: 1.4 + Math.random() * 2,
      team,
      isAlly,
      kills: 0,
      deaths: 0,
      score: 0,
      isDead: false,
      respawnTimer: 0,
      invulnTimer: 1.0,
      weapon,
      weaponSwitchTimer: 6 + Math.random() * 7,
      burstLeft: 0,
      armorLoadout,
      armorBonuses,
    });
  }

  private getActiveWeapon(): WeaponDef {
    return WEAPON_BY_ID[this.loadout[this.activeSlot]];
  }

  public equipSlot(slot: WeaponSlotId, playSound = true) {
    if (this.activeSlot === slot && this.viewModels[slot]?.root.visible) return;
    const prev = this.viewModels[this.activeSlot];
    if (prev) prev.root.visible = false;

    this.activeSlot = slot;
    this.isScoped = false;
    this.weaponChargeTime = 0;
    this.wasFiringHeld = false;
    this.deadlyAccessAutoFiring = false;
    this.grappleTimer = 0;
    this.grappleExtendTimer = 0;
    this.grappleTargetEnemy = null;
    this.stopContinuousPrototypeLaser();
    this.recoilOffset = 0.08;
    const next = this.viewModels[slot];
    if (next && this.phase === 'playing') {
      next.root.visible = true;
    }
    if (playSound) soundEngine.playSwitch();
    this.pushHudSnapshot();
  }

  private triggerReload() {
    const w = this.getActiveWeapon();
    if (w.magSize === 0) return;
    const st = this.slotStates[this.activeSlot];
    if (st.reloading || st.ammo >= st.maxAmmo) return;
    this.stopContinuousPrototypeLaser();
    this.weaponChargeTime = 0;
    this.deadlyAccessAutoFiring = false;
    st.reloading = true;
    st.reloadProgress = 0;
    this.isScoped = false;
    this.triggerSakuraReloadAntiAssist();
    soundEngine.playReload();
    this.pushHudSnapshot();
  }

  private tryFire() {
    if (this.phase !== 'playing' || this.playerRespawnTimer > 0 || this.guardTimer > 0) return;
    const w = this.getActiveWeapon();
    if (this.electrifiedSlotTimers[this.activeSlot] > 0) {
      this.notifyElectrifiedJam(w);
      return;
    }
    const st = this.slotStates[this.activeSlot];
    if (st.reloading || this.fireCooldown > 0) return;
    if (w.magSize > 0 && st.ammo <= 0) {
      this.triggerReload();
      return;
    }
    if (
      w.special === 'charge_dash' ||
      w.special === 'dual_crow_charge' ||
      w.special === 'prototype_spring'
    ) {
      return;
    }
    if (w.fireMode === 'semi' && !this.triggerReleased) return;

    if (w.magSize > 0) {
      st.ammo -= 1;
    }
    if (w.fireMode === 'semi') {
      this.triggerReleased = false;
    }

    this.fireCooldown = 1 / Math.max(0.2, w.fireRate);
    if (w.archetype === 'crow_nightmare') {
      this.dualFireParity = !this.dualFireParity;
      if (this.dualFireParity) {
        this.recoilLeft = Math.min(0.115, this.recoilLeft + 0.085);
        this.muzzleFlashSide = 'left';
      } else {
        this.recoilRight = Math.min(0.115, this.recoilRight + 0.085);
        this.muzzleFlashSide = 'right';
      }
      this.recoilOffset = Math.min(0.08, this.recoilOffset + w.recoilKick * 0.9);
    } else {
      this.muzzleFlashSide = 'right';
      this.recoilOffset = Math.min(0.18, this.recoilOffset + w.recoilKick * 2.2);
    }
    this.recoilPitch = Math.min(0.12, this.recoilPitch + w.recoilKick * 0.75);
    this.cameraShake = Math.min(0.16, this.cameraShake + w.recoilKick * 0.55);
    this.muzzleFlashTimer = w.category === 'melee' ? 0 : 0.045;

    soundEngine.playShoot(w.category, w.archetype);

    if (w.id === 'aegis_barrier_gun') {
      this.shield = Math.min(this.maxShield + 45, this.shield + 45);
      if (this.isMultiplayer) {
        this.mpHealAccumShield += 45;
      }
      this.healFlash = 0.35;
      soundEngine.playPickup();
    }

    if (w.special === 'deadly_access' && st.ammo > 0) {
      this.deadlyAccessAutoFiring = true;
    }

    if (w.delivery === 'melee') {
      this.performMeleeAttack(w);
    } else if (w.delivery === 'hitscan' || w.delivery === 'beam') {
      this.performHitscanOrBeam(w);
    } else if (w.delivery === 'projectile') {
      this.performProjectileShot(w);
    }

    if (w.magSize > 0 && st.ammo <= 0) {
      this.deadlyAccessAutoFiring = false;
      this.triggerReload();
    }
    this.pushHudSnapshot();
  }

  private performMeleeAttack(w: WeaponDef, is360Override = false, dmgMultOverride = 1.0) {
    this.meleeAnimTimer = 0.24;

    if (w.special === 'lunge') {
      this.camera.getWorldDirection(_dir);
      _dir.y = 0;
      _dir.normalize();
      this.playerVel.x += _dir.x * 11;
      this.playerVel.z += _dir.z * 11;
    }

    const eyePos = new THREE.Vector3().copy(this.camera.position);
    const camForward = new THREE.Vector3();
    this.camera.getWorldDirection(camForward);

    const isRank5Melee = w.rank === 5;
    const isWindInfinite = w.special === 'wind_infinite_slash';
    const isCrimsonLightning = w.special === 'crimson_lightning';
    const isNaginata = w.special === 'naginata_curse';
    const isProtoKq = w.special === 'prototype_kq_h4ru';
    const is360 = is360Override || w.special === 'dual_crow_charge';
    const meleeReach = isWindInfinite
      ? 6.4
      : isCrimsonLightning
      ? 5.6
      : isNaginata
      ? 7.5
      : isProtoKq
      ? 4.6
      : w.range;
    let hitCount = 0;

    // Clamp forward hitCenter before any wall unless this weapon pierces walls
    _raycaster.set(eyePos, camForward);
    _raycaster.far = meleeReach;
    const forwardWallHits =
      isWindInfinite || isCrimsonLightning
        ? []
        : _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
    const forwardWallDist =
      forwardWallHits.length > 0 ? forwardWallHits[0].distance : meleeReach;
    const hitCenterDist = Math.min(meleeReach * 0.55, Math.max(0.3, forwardWallDist - 0.15));
    const hitCenter = new THREE.Vector3().copy(eyePos).addScaledVector(camForward, hitCenterDist);

    const minDot = isWindInfinite ? 0.12 : isNaginata ? 0.36 : isProtoKq ? 0.55 : isRank5Melee ? 0.68 : 0.72;
    const weakMult = this.playerWeakTimer > 0 ? this.playerWeakMult : 1.0;
    const meleeDirectHits = new Set<number>();

    // Pass 1 for Naginata: sweeping blade-arc raycasts against actual enemy meshes (grounded & airborne)
    const naginataRayHits = new Map<
      number,
      { isHead: boolean; hitPoint: THREE.Vector3; pushDir: THREE.Vector3 }
    >();
    if (isNaginata) {
      const hitMeshes: THREE.Object3D[] = [];
      for (const e of this.enemies) {
        if (e.isDead || e.invulnTimer > 0 || !this.isHostile(0, 1, e.id, e.team)) continue;
        e.rig.headMesh.userData.enemyRef = e;
        e.rig.bodyMesh.userData.enemyRef = e;
        hitMeshes.push(e.rig.headMesh, e.rig.bodyMesh);
      }

      if (hitMeshes.length > 0) {
        const rightAxis = new THREE.Vector3().crossVectors(camForward, new THREE.Vector3(0, 1, 0));
        if (rightAxis.lengthSq() < 1e-4) rightAxis.set(1, 0, 0);
        else rightAxis.normalize();
        const upAxis = new THREE.Vector3().crossVectors(rightAxis, camForward).normalize();

        const sweepOffsets: [number, number][] = [
          [0, 0],
          [-0.075, 0],
          [0.075, 0],
          [-0.15, -0.02],
          [0.15, 0.02],
          [0, 0.065],
          [0, -0.065],
        ];
        for (const [ox, oy] of sweepOffsets) {
          const rayDir = camForward
            .clone()
            .addScaledVector(rightAxis, ox)
            .addScaledVector(upAxis, oy)
            .normalize();
          _raycaster.set(eyePos, rayDir);
          _raycaster.far = meleeReach;
          const wallHits = _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
          const wallDist = wallHits.length > 0 ? wallHits[0].distance : meleeReach;
          const enemyHits = _raycaster.intersectObjects(hitMeshes, false);
          for (const hit of enemyHits) {
            if (hit.distance > wallDist + 0.15) break;
            const enemy = hit.object.userData.enemyRef as EnemyEntity | undefined;
            if (!enemy || enemy.isDead || enemy.invulnTimer > 0) continue;
            const isHead = hit.object.userData.hitPart === 'head';
            const prev = naginataRayHits.get(enemy.id);
            if (!prev) {
              naginataRayHits.set(enemy.id, {
                isHead,
                hitPoint: hit.point.clone(),
                pushDir: rayDir.clone(),
              });
            } else if (isHead && !prev.isHead) {
              prev.isHead = true;
              prev.hitPoint.copy(hit.point);
            }
          }
        }
      }
    }

    const probePos = new THREE.Vector3();
    const probeDir = new THREE.Vector3();
    const losTargetPos = new THREE.Vector3();
    const losDir = new THREE.Vector3();
    const rayClosest = new THREE.Vector3();
    const enemyMid = new THREE.Vector3();

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.isDead || e.invulnTimer > 0 || !this.isHostile(0, 1, e.id, e.team)) continue;

      const directRayHit = isNaginata ? naginataRayHits.get(e.id) : undefined;
      let hitConfirmed = false;
      let isHead = false;

      if (directRayHit) {
        hitConfirmed = true;
        isHead = directRayHit.isHead;
        probePos.copy(directRayHit.hitPoint);
        probeDir.copy(directRayHit.pushDir);
      } else {
        if (isNaginata) {
          // Nearest point on enemy's vertical capsule [feet+0.25 .. headTop] to camera aim ray
          const segBottom = e.pos.y + 0.25;
          const segTop = e.pos.y + e.rig.height;
          enemyMid.set(e.pos.x, e.pos.y + e.rig.height * 0.55, e.pos.z);
          const rayT = THREE.MathUtils.clamp(
            enemyMid.sub(eyePos).dot(camForward),
            0,
            meleeReach,
          );
          rayClosest.copy(eyePos).addScaledVector(camForward, rayT);
          const targetY = THREE.MathUtils.clamp(rayClosest.y, segBottom, segTop);
          probePos.set(e.pos.x, targetY, e.pos.z);
        } else {
          probePos.set(e.pos.x, e.pos.y + e.rig.height * 0.5, e.pos.z);
        }

        const distToEye = probePos.distanceTo(eyePos);
        if (distToEye > meleeReach + e.rig.hitRadius * (isNaginata ? 1.15 : 1.0)) continue;

        probeDir.copy(probePos).sub(eyePos);
        const rawLen = probeDir.length();
        if (rawLen > 1e-4) probeDir.divideScalar(rawLen);
        else probeDir.copy(camForward);

        const dot = probeDir.dot(camForward);
        const proj = Math.max(0, rawLen * dot);
        const perpDist = Math.sqrt(Math.max(0, rawLen * rawLen - proj * proj));

        const arcMatch = isNaginata
          ? dot > minDot ||
            (distToEye < 4.5 && dot > -0.15) ||
            (proj > 0 && perpDist <= e.rig.hitRadius + 1.05)
          : is360 ||
            dot > minDot ||
            (distToEye < (isWindInfinite ? 2.8 : 1.5) && dot > (isWindInfinite ? -0.2 : 0.45));

        if (!arcMatch) continue;

        if (!isWindInfinite && !isCrimsonLightning) {
          // Line-of-sight wall check aimed at upper torso/closest point (avoids floor/ramp lip false blocks)
          const losY = isNaginata
            ? Math.max(e.pos.y + e.rig.height * 0.62, probePos.y)
            : probePos.y;
          losTargetPos.set(e.pos.x, losY, e.pos.z);
          const losDist = losTargetPos.distanceTo(eyePos);
          if (losDist > 0.25) {
            losDir.copy(losTargetPos).sub(eyePos).divideScalar(losDist);
            _raycaster.set(eyePos, losDir);
            _raycaster.far = losDist;
            const losWalls = _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
            if (losWalls.length > 0 && losWalls[0].distance < losDist - Math.max(0.25, e.rig.hitRadius * 0.45)) {
              continue;
            }
          }
        }

        hitConfirmed = true;
        isHead = is360 ? dot > 0.85 : dot > 0.90;
      }

      if (hitConfirmed) {
        hitCount++;
        meleeDirectHits.add(e.id);
        const odMult = this.overdriveTimer > 0 ? 1.35 : 1.0;
        const dmg = Math.round(
          w.damage * dmgMultOverride * this.armorBonuses.damageMult * odMult * weakMult * (isHead ? 1.5 : 1),
        );
        this.damageEnemy(e, dmg, isHead, probePos, probeDir, w.special, 0, 1);
        if (w.special === 'stun') {
          e.stunTimer = 1.6;
        }
        if (isNaginata) {
          // Spawn purple aura ONLY from hit target's feet (ground or mid-air) & disrupt bot burst
          this.spawnPurpleFeetAura(e.pos);
          this.spawnParticles(probePos, 14, new THREE.Color(w.accentColor), 8.5);
          e.burstLeft = 0;
          e.fireCooldown = Math.max(e.fireCooldown, 0.95);
          if (this.isMultiplayer) {
            this.mpClient?.sendImmediate({
              type: 'combat:fx',
              kind: 'feet_aura',
              startX: e.pos.x,
              startY: e.pos.y,
              startZ: e.pos.z,
              colorHex: w.accentColor,
            });
          }
        }
      }
    }

    // Pass 2 for Naginata: pinpoint sniper-like cursed shot up to w.range (200m) + aura ONLY on hit
    if (isNaginata) {
      const muzzleWorld = new THREE.Vector3();
      this.getMuzzleWorldPos(muzzleWorld);
      const auraAccent = new THREE.Color(w.accentColor);

      const sniperMeshes: THREE.Object3D[] = [];
      for (const e of this.enemies) {
        if (e.isDead || e.invulnTimer > 0 || !this.isHostile(0, 1, e.id, e.team)) continue;
        e.rig.headMesh.userData.enemyRef = e;
        e.rig.bodyMesh.userData.enemyRef = e;
        sniperMeshes.push(e.rig.headMesh, e.rig.bodyMesh);
      }

      _raycaster.set(eyePos, camForward);
      _raycaster.far = w.range;
      const wallHits = _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
      const wallDist = wallHits.length > 0 ? wallHits[0].distance : w.range;
      let traceEnd = eyePos.clone().addScaledVector(camForward, Math.min(wallDist, 200));

      if (sniperMeshes.length > 0) {
        const sniperHits = _raycaster.intersectObjects(sniperMeshes, false);
        for (const hit of sniperHits) {
          if (hit.distance > wallDist) break;
          const enemy = hit.object.userData.enemyRef as EnemyEntity | undefined;
          if (!enemy || enemy.isDead || enemy.invulnTimer > 0) continue;

          traceEnd = hit.point.clone();
          if (!meleeDirectHits.has(enemy.id)) {
            hitCount++;
            meleeDirectHits.add(enemy.id);
            const isHead = hit.object.userData.hitPart === 'head';
            const odMult = this.overdriveTimer > 0 ? 1.35 : 1.0;
            const dmg = Math.round(
              w.damage * dmgMultOverride * this.armorBonuses.damageMult * odMult * weakMult * (isHead ? 1.5 : 1),
            );
            this.damageEnemy(enemy, dmg, isHead, hit.point, camForward, w.special, 0, 1);
            this.spawnPurpleFeetAura(enemy.pos);
            this.spawnParticles(hit.point, 14, auraAccent, 8.5);
            enemy.burstLeft = 0;
            enemy.fireCooldown = Math.max(enemy.fireCooldown, 0.95);
            if (this.isMultiplayer) {
              this.mpClient?.sendImmediate({
                type: 'combat:fx',
                kind: 'feet_aura',
                startX: enemy.pos.x,
                startY: enemy.pos.y,
                startZ: enemy.pos.z,
                colorHex: w.accentColor,
              });
            }
          }
          break;
        }
      }

      this.spawnTracer(muzzleWorld, traceEnd, auraAccent, 0.24, 1.75);
      if (this.isMultiplayer) {
        this.mpClient?.sendImmediate({
          type: 'combat:fx',
          kind: 'tracer',
          startX: muzzleWorld.x,
          startY: muzzleWorld.y,
          startZ: muzzleWorld.z,
          endX: traceEnd.x,
          endY: traceEnd.y,
          endZ: traceEnd.z,
          colorHex: w.accentColor,
          widthScale: 1.75,
          duration: 0.24,
        });
      }

      if (hitCount > 0) {
        this.hitstopTimer = 0.032;
      }
      return;
    }

    // 《祈・晴霧》 Wall-piercing wide slash + infinite-range green wind blades!
    if (isWindInfinite) {
      const windColor = new THREE.Color(w.accentColor);
      const muzzleWorld = new THREE.Vector3();
      this.getMuzzleWorldPos(muzzleWorld);
      const camForward = new THREE.Vector3();
      this.camera.getWorldDirection(camForward);
      const rightAxis = new THREE.Vector3().crossVectors(camForward, new THREE.Vector3(0, 1, 0)).normalize();

      this.spawnShockwave(hitCenter, w.explosionRadius || 5.2, windColor);
      this.spawnParticles(hitCenter, 16, windColor, 9);
      this.applySplashDamage(
        hitCenter,
        w.explosionRadius || 5.2,
        w.damage * this.armorBonuses.damageMult * 0.65,
        'knockback',
        0,
        1,
        false,
      );

      // Launch visible green crescent wind blade wave piercing through walls infinitely
      this.spawnWindBladeWave(muzzleWorld, camForward, windColor);

      const hitMeshes: THREE.Object3D[] = [];
      for (const e of this.enemies) {
        if (e.isDead || !this.isHostile(0, 1, e.id, e.team)) continue;
        e.rig.headMesh.userData.enemyRef = e;
        e.rig.bodyMesh.userData.enemyRef = e;
        hitMeshes.push(e.rig.headMesh, e.rig.bodyMesh);
      }

      const windSeen = new Set<number>(meleeDirectHits);
      const odMult = this.overdriveTimer > 0 ? 1.35 : 1.0;
      const fanOffsets = [-0.075, -0.036, 0, 0.036, 0.075];

      for (let f = 0; f < fanOffsets.length; f++) {
        const rayDir = camForward.clone().addScaledVector(rightAxis, fanOffsets[f]).normalize();
        _raycaster.set(this.camera.position, rayDir);
        _raycaster.far = w.range;
        const enemyHits = _raycaster.intersectObjects(hitMeshes, false);

        for (const hit of enemyHits) {
          const enemy = hit.object.userData.enemyRef as EnemyEntity | undefined;
          if (!enemy || enemy.isDead || enemy.invulnTimer > 0 || windSeen.has(enemy.id)) continue;
          windSeen.add(enemy.id);

          const isHead = hit.object.userData.hitPart === 'head';
          const windDmg = Math.round(
            w.damage * this.armorBonuses.damageMult * odMult * weakMult * 0.9 * (isHead ? 1.5 : 1),
          );
          this.damageEnemy(enemy, windDmg, isHead, hit.point, rayDir, 'wind_infinite_slash', 0, 1);
          this.spawnParticles(hit.point, 12, windColor, 8.5);
        }

        const traceEnd = this.camera.position.clone().addScaledVector(rayDir, Math.min(w.range, 220));
        if (f === 2) {
          this.spawnTracer(muzzleWorld, traceEnd, windColor, 0.24, 2.2);
          if (this.isMultiplayer) {
            this.mpClient?.sendImmediate({
              type: 'combat:fx',
              kind: 'tracer',
              startX: muzzleWorld.x,
              startY: muzzleWorld.y,
              startZ: muzzleWorld.z,
              endX: traceEnd.x,
              endY: traceEnd.y,
              endZ: traceEnd.z,
              colorHex: w.accentColor,
              widthScale: 2.2,
              duration: 0.24,
            });
          }
        } else if (f === 0 || f === 4) {
          this.spawnTracer(muzzleWorld, traceEnd, windColor, 0.18, 1.1);
        }
      }
      return;
    }

    // Kuroikazuchi: wall-piercing crimson-black lightning + cascading falling thunderbolts!
    if (isCrimsonLightning) {
      const muzzleWorld = new THREE.Vector3();
      this.getMuzzleWorldPos(muzzleWorld);
      const odMult = this.overdriveTimer > 0 ? 1.35 : 1.0;

      const hitMeshes: THREE.Object3D[] = [];
      for (const e of this.enemies) {
        if (e.isDead || !this.isHostile(0, 1, e.id, e.team)) continue;
        e.rig.headMesh.userData.enemyRef = e;
        e.rig.bodyMesh.userData.enemyRef = e;
        hitMeshes.push(e.rig.headMesh, e.rig.bodyMesh);
      }

      // Trace straight through all walls/obstacles up to w.range
      _raycaster.set(eyePos, camForward);
      _raycaster.far = w.range;
      const worldHits = _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
      const wallFocalDist = worldHits.length > 0 ? worldHits[0].distance : Math.min(w.range, 36);
      const enemyHits = _raycaster.intersectObjects(hitMeshes, false);

      let primaryEnemy: EnemyEntity | null = null;
      let primaryHitPoint: THREE.Vector3 | null = null;
      let primaryIsHead = false;

      for (const hit of enemyHits) {
        const enemy = hit.object.userData.enemyRef as EnemyEntity | undefined;
        if (!enemy || enemy.isDead || enemy.invulnTimer > 0) continue;
        primaryEnemy = enemy;
        primaryHitPoint = hit.point.clone();
        primaryIsHead = hit.object.userData.hitPart === 'head';
        break;
      }

      // Fallback 1: generous magnetic corridor along aim ray (works cleanly through walls)
      if (!primaryEnemy) {
        let bestRayProj = Infinity;
        for (const e of this.enemies) {
          if (e.isDead || e.invulnTimer > 0 || !this.isHostile(0, 1, e.id, e.team)) continue;
          const centerY = e.pos.y + e.rig.height * 0.55;
          const dx = e.pos.x - eyePos.x;
          const dy = centerY - eyePos.y;
          const dz = e.pos.z - eyePos.z;
          const proj = dx * camForward.x + dy * camForward.y + dz * camForward.z;
          if (proj <= 0 || proj > w.range) continue;
          const perpSq = dx * dx + dy * dy + dz * dz - proj * proj;
          if (perpSq <= 1.35 * 1.35 && proj < bestRayProj) {
            bestRayProj = proj;
            primaryEnemy = e;
            primaryHitPoint = new THREE.Vector3(e.pos.x, centerY, e.pos.z);
            primaryIsHead = false;
          }
        }
      }

      // Fallback 2: if close swing already hit someone, center lightning on that victim
      if (!primaryEnemy && meleeDirectHits.size > 0) {
        const firstId = meleeDirectHits.values().next().value;
        const closeTarget = this.enemies.find((e) => e.id === firstId && !e.isDead);
        if (closeTarget) {
          primaryEnemy = closeTarget;
          primaryHitPoint = new THREE.Vector3(
            closeTarget.pos.x,
            closeTarget.pos.y + closeTarget.rig.height * 0.6,
            closeTarget.pos.z,
          );
        }
      }

      // Fallback 3: enemy waiting just behind the struck wall
      if (!primaryEnemy && worldHits.length > 0) {
        const wp = worldHits[0].point;
        let bestD = 6.5;
        for (const e of this.enemies) {
          if (e.isDead || e.invulnTimer > 0 || !this.isHostile(0, 1, e.id, e.team)) continue;
          const centerPos = new THREE.Vector3(e.pos.x, e.pos.y + e.rig.height * 0.55, e.pos.z);
          const d = wp.distanceTo(centerPos);
          if (d < bestD) {
            bestD = d;
            primaryEnemy = e;
            primaryHitPoint = centerPos;
          }
        }
      }

      const endPoint = primaryHitPoint
        ? primaryHitPoint.clone()
        : eyePos.clone().addScaledVector(camForward, wallFocalDist);

      this.spawnCrimsonBlackLightning(muzzleWorld, endPoint);
      this.spawnFallingCrimsonLightning(endPoint);

      const chainDmg = Math.round(
        w.damage * this.armorBonuses.damageMult * odMult * weakMult * 0.44,
      );

      if (primaryEnemy && primaryHitPoint) {
        if (!meleeDirectHits.has(primaryEnemy.id)) {
          const lightningDmg = Math.round(
            w.damage *
              this.armorBonuses.damageMult *
              odMult *
              weakMult *
              0.72 *
              (primaryIsHead ? 1.5 : 1),
          );
          this.damageEnemy(
            primaryEnemy,
            lightningDmg,
            primaryIsHead,
            primaryHitPoint,
            camForward,
            'crimson_lightning',
            0,
            1,
          );
          this.hitstopTimer = Math.max(this.hitstopTimer, 0.024);
        }
        this.triggerCrimsonChainCascade(primaryEnemy, primaryHitPoint, chainDmg, 0, 1);
      } else {
        this.triggerCrimsonChainCascade(null, endPoint, chainDmg, 0, 1);
      }
      return;
    }

    if (isProtoKq) {
      const muzzleWorld = new THREE.Vector3();
      this.getMuzzleWorldPos(muzzleWorld);
      const pinkColor = new THREE.Color(w.accentColor);
      const silverColor = new THREE.Color(0xe2e8f0);
      const odMult = this.overdriveTimer > 0 ? 1.35 : 1.0;

      const hitMeshes: THREE.Object3D[] = [];
      for (const e of this.enemies) {
        if (e.isDead || e.invulnTimer > 0 || !this.isHostile(0, 1, e.id, e.team)) continue;
        e.rig.headMesh.userData.enemyRef = e;
        e.rig.bodyMesh.userData.enemyRef = e;
        hitMeshes.push(e.rig.headMesh, e.rig.bodyMesh);
      }

      _raycaster.set(eyePos, camForward);
      _raycaster.far = w.range;
      const wallHits = _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
      const wallDist = wallHits.length > 0 ? wallHits[0].distance : w.range;
      const enemyHits = hitMeshes.length > 0 ? _raycaster.intersectObjects(hitMeshes, false) : [];

      let rushEnemy: EnemyEntity | null = null;
      let rushPoint: THREE.Vector3 | null = null;
      let rushIsHead = false;

      for (const hit of enemyHits) {
        if (hit.distance > wallDist) break;
        const enemy = hit.object.userData.enemyRef as EnemyEntity | undefined;
        if (!enemy || enemy.isDead || enemy.invulnTimer > 0) continue;
        rushEnemy = enemy;
        rushPoint = hit.point.clone();
        rushIsHead = hit.object.userData.hitPart === 'head';
        break;
      }

      // Gentle magnetic ray check if crosshair grazed near enemy silhouette before wall
      if (!rushEnemy) {
        let bestProj = wallDist;
        for (const e of this.enemies) {
          if (e.isDead || e.invulnTimer > 0 || !this.isHostile(0, 1, e.id, e.team)) continue;
          const cy = e.pos.y + e.rig.height * 0.56;
          const dx = e.pos.x - eyePos.x;
          const dy = cy - eyePos.y;
          const dz = e.pos.z - eyePos.z;
          const proj = dx * camForward.x + dy * camForward.y + dz * camForward.z;
          if (proj <= 0.8 || proj >= bestProj) continue;
          const perpSq = dx * dx + dy * dy + dz * dz - proj * proj;
          if (perpSq <= 0.68 * 0.68) {
            bestProj = proj;
            rushEnemy = e;
            rushPoint = new THREE.Vector3(e.pos.x, cy, e.pos.z);
            rushIsHead = false;
          }
        }
      }

      if (rushEnemy && rushPoint) {
        if (!meleeDirectHits.has(rushEnemy.id)) {
          hitCount++;
          const dmg = Math.round(
            w.damage *
              dmgMultOverride *
              this.armorBonuses.damageMult *
              odMult *
              weakMult *
              (rushIsHead ? 1.5 : 1),
          );
          this.damageEnemy(rushEnemy, dmg, rushIsHead, rushPoint, camForward, w.special, 0, 1);
          this.spawnParticles(rushPoint, 12, pinkColor, 8);
          this.spawnParticles(rushPoint, 6, silverColor, 6.5);
        }

        const dirToEnemy = rushPoint.clone().sub(this.playerPos);
        const rawDist = dirToEnemy.length();
        if (rawDist > 2.2) {
          dirToEnemy.divideScalar(rawDist);
          this.grappleExtendTimer = 0;
          this.grappleTargetEnemy = rushEnemy;
          this.grappleIsEnemyRush = true;
          this.grappleTargetPos.set(
            rushEnemy.pos.x - dirToEnemy.x * 1.7,
            rushEnemy.pos.y + 0.15,
            rushEnemy.pos.z - dirToEnemy.z * 1.7,
          );
          this.grappleTimer = 1.65;
          this.grappleSpeed = 46;
          this.grappleBeamRefresh = 0.05;
          this.grappleStallTimer = 0;
          this.statusTip = 'KQ:H4R_U · 敵へ高速突撃！';
          this.statusTipTimer = 0.9;
        }

        this.spawnTracer(muzzleWorld, rushPoint, pinkColor, 0.22, 1.85);
        this.spawnTracer(muzzleWorld, rushPoint, silverColor, 0.16, 0.85);
        this.spawnShockwave(rushPoint, 2.2, pinkColor);
        if (this.isMultiplayer) {
          this.mpClient?.sendImmediate({
            type: 'combat:fx',
            kind: 'tracer',
            startX: muzzleWorld.x,
            startY: muzzleWorld.y,
            startZ: muzzleWorld.z,
            endX: rushPoint.x,
            endY: rushPoint.y,
            endZ: rushPoint.z,
            colorHex: w.accentColor,
            widthScale: 1.85,
            duration: 0.22,
          });
        }
      } else if (wallHits.length > 0) {
        const hit = wallHits[0];
        const worldNormal = new THREE.Vector3(0, 1, 0);
        if (hit.face) {
          worldNormal
            .copy(hit.face.normal)
            .transformDirection(hit.object.matrixWorld)
            .normalize();
        }
        const dest = hit.point.clone();
        if (worldNormal.y > 0.6) {
          dest.y = hit.point.y + 0.22;
        } else if (worldNormal.y < -0.5) {
          dest.y = Math.max(0, Math.min(this.arena.ceilingY - 2.15, hit.point.y - 2.15));
        } else {
          dest.addScaledVector(worldNormal, 1.05);
          dest.y = Math.max(0, hit.point.y - 0.65);
        }
        const maxR = this.arena.arenaRadius - 1.3;
        const rSq = dest.x * dest.x + dest.z * dest.z;
        if (rSq > maxR * maxR) {
          const d = Math.sqrt(rSq);
          dest.x = (dest.x / d) * maxR;
          dest.z = (dest.z / d) * maxR;
        }

        this.grappleExtendTimer = 0;
        this.grappleTargetEnemy = null;
        this.grappleIsEnemyRush = false;
        this.grappleTargetPos.copy(dest);
        this.grappleTimer = 1.65;
        this.grappleSpeed = 44;
        this.grappleBeamRefresh = 0.05;
        this.grappleStallTimer = 0;

        this.spawnTracer(muzzleWorld, hit.point, pinkColor, 0.24, 1.75);
        this.spawnTracer(muzzleWorld, hit.point, silverColor, 0.16, 0.8);
        this.spawnShockwave(hit.point, 2.0, pinkColor);
        this.spawnParticles(hit.point, 12, pinkColor, 7.5);
        this.spawnParticles(hit.point, 6, silverColor, 6);
        if (this.isMultiplayer) {
          this.mpClient?.sendImmediate({
            type: 'combat:fx',
            kind: 'tracer',
            startX: muzzleWorld.x,
            startY: muzzleWorld.y,
            startZ: muzzleWorld.z,
            endX: hit.point.x,
            endY: hit.point.y,
            endZ: hit.point.z,
            colorHex: w.accentColor,
            widthScale: 1.75,
            duration: 0.24,
          });
          this.mpClient?.sendImmediate({
            type: 'combat:fx',
            kind: 'shockwave',
            startX: hit.point.x,
            startY: hit.point.y,
            startZ: hit.point.z,
            colorHex: w.accentColor,
            radius: 2.0,
          });
        }
      } else {
        const airDest = eyePos.clone().addScaledVector(camForward, w.range);
        const maxR = this.arena.arenaRadius - 1.3;
        const rSq = airDest.x * airDest.x + airDest.z * airDest.z;
        if (rSq > maxR * maxR) {
          const d = Math.sqrt(rSq);
          airDest.x = (airDest.x / d) * maxR;
          airDest.z = (airDest.z / d) * maxR;
        }
        airDest.y = THREE.MathUtils.clamp(airDest.y, 0.5, this.arena.ceilingY - 2.15);

        this.grappleTargetEnemy = null;
        this.grappleIsEnemyRush = false;
        this.grappleTargetPos.copy(airDest);
        this.grappleExtendDuration = 0.14;
        this.grappleExtendTimer = 0.14;
        this.grappleTimer = 0;
        this.grappleSpeed = 46;
        this.grappleBeamRefresh = 0;
        this.grappleStallTimer = 0;
        this.statusTip = 'KQ:H4R_U · 射程限界へグラップル展開中...';
        this.statusTipTimer = 0.7;

        const firstTip = muzzleWorld.clone().lerp(airDest, 0.28);
        this.spawnTracer(muzzleWorld, firstTip, pinkColor, 0.08, 1.5);
        this.spawnTracer(muzzleWorld, firstTip, silverColor, 0.06, 0.75);
      }

      if (hitCount > 0) {
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.024);
      }
      return;
    }

    if (w.special === 'dual_crow_charge') {
      const selfCenter = new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.05, this.playerPos.z);
      this.spawnShockwave(selfCenter, w.explosionRadius || w.range, new THREE.Color(w.accentColor));
      this.spawnParticles(selfCenter, 12, new THREE.Color(0x09090f), 8);
      this.spawnParticles(selfCenter, 10, new THREE.Color(w.accentColor), 9);
      if (hitCount > 0) {
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.022);
      }
      return;
    }

    if (w.explosionRadius > 0) {
      this.spawnShockwave(hitCenter, w.explosionRadius, new THREE.Color(w.accentColor));
      this.spawnParticles(hitCenter, 14, new THREE.Color(w.accentColor), 8);
      if (hitCount > 0) {
        this.applySplashDamage(
          hitCenter,
          w.explosionRadius,
          w.damage * this.armorBonuses.damageMult * weakMult * 0.45,
          'knockback',
          0,
          1,
          true,
        );
      }
    } else if (hitCount > 0) {
      this.hitstopTimer = 0.032;
    }
  }

  private getMuzzleWorldPos(out: THREE.Vector3) {
    const vm = this.viewModels[this.activeSlot];
    if (vm && vm.root.visible) {
      const mp =
        this.muzzleFlashSide === 'left' && vm.muzzlePointLeft
          ? vm.muzzlePointLeft
          : vm.muzzlePoint;
      mp.getWorldPosition(out);
    } else {
      this.camera.getWorldDirection(_v4);
      out.copy(this.camera.position).addScaledVector(_v4, 0.7);
      out.y -= 0.12;
    }
  }

  private performHitscanOrBeam(w: WeaponDef) {
    const muzzleWorld = new THREE.Vector3();
    this.getMuzzleWorldPos(muzzleWorld);
    const rankColor = new THREE.Color(RANK_STYLES[w.rank].hex);
    const tracerColor =
      w.special === 'cryo'
        ? new THREE.Color(0x67e8f9)
        : w.special === 'chain'
        ? new THREE.Color(0x38bdf8)
        : w.archetype === 'checkmate_sniper'
        ? new THREE.Color(0xe2e8f0)
        : w.archetype === 'exterminate_laser' ||
          w.archetype === 'soul_sniper' ||
          w.archetype === 'bird_strike' ||
          w.archetype === 'inori_senga' ||
          w.archetype === 'inori_kouka' ||
          w.archetype === 'anima_ghostwriter' ||
          w.archetype === 'sloth_creature' ||
          w.archetype === 'crow_nightmare' ||
          w.archetype === 'kurozakura_saisei' ||
          w.archetype === 'kakuzakura_hakai' ||
          w.archetype === 'prototype_dlxxxvi' ||
          w.archetype === 'fatal_disaster' ||
          w.archetype === 'deadly_access' ||
          w.archetype.startsWith('cyan_')
        ? new THREE.Color(w.accentColor)
        : rankColor;

    // Gather hostile enemy hit targets (body & head meshes)
    const hitMeshes: THREE.Object3D[] = [];
    for (const e of this.enemies) {
      if (e.isDead || !this.isHostile(0, 1, e.id, e.team)) continue;
      e.rig.headMesh.userData.enemyRef = e;
      e.rig.bodyMesh.userData.enemyRef = e;
      hitMeshes.push(e.rig.headMesh, e.rig.bodyMesh);
    }

    const spreadScale = this.isScoped ? 0.12 : 1.0;
    const camForward = new THREE.Vector3();
    this.camera.getWorldDirection(camForward);
    const weakMult = this.playerWeakTimer > 0 ? this.playerWeakMult : 1.0;
    const burnDpsOverride =
      w.archetype === 'soul_sniper' ? Math.round(28 * this.armorBonuses.damageMult * weakMult) : undefined;
    const widthScale =
      w.archetype === 'exterminate_laser'
        ? 2.8
        : w.archetype === 'railgun'
        ? 2.1
        : w.archetype === 'inori_kouka' || w.archetype === 'kurozakura_saisei'
        ? 1.85
        : w.archetype === 'prototype_dlxxxvi' || w.archetype === 'fatal_disaster' || w.archetype === 'cyan_lance'
        ? 1.65
        : w.archetype === 'anima_ghostwriter'
        ? 1.45
        : w.archetype === 'sloth_creature' || w.archetype === 'checkmate_sniper' || w.archetype === 'cyan_revolver'
        ? 1.35
        : w.archetype === 'crow_nightmare' || w.archetype === 'cyan_carbine'
        ? 1.05
        : w.archetype === 'mini_railgun'
        ? 0.9
        : 1.0;
    const tracerDuration =
      w.archetype === 'exterminate_laser'
        ? 0.28
        : w.archetype === 'inori_kouka' ||
          w.archetype === 'sloth_creature' ||
          w.archetype === 'kurozakura_saisei' ||
          w.archetype === 'cyan_lance'
        ? 0.14
        : w.category === 'sniper'
        ? 0.22
        : 0.08;

    let anyEnemyHit = false;
    let hitPelletCount = 0;

    for (let p = 0; p < w.pellets; p++) {
      const rx = (Math.random() - 0.5) * w.spread * 2 * spreadScale;
      const ry = (Math.random() - 0.5) * w.spread * 2 * spreadScale;
      const rz = (Math.random() - 0.5) * w.spread * 2 * spreadScale;

      _dir.copy(camForward);
      _dir.x += rx;
      _dir.y += ry;
      _dir.z += rz;
      _dir.normalize();

      _raycaster.set(this.camera.position, _dir);
      _raycaster.far = w.range;

      const worldHits = _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
      const wallDist =
        w.special === 'wall_pierce'
          ? w.range
          : worldHits.length > 0
          ? worldHits[0].distance
          : w.range;

      const enemyHits = _raycaster.intersectObjects(hitMeshes, false);
      let endPoint = _v1.copy(this.camera.position).addScaledVector(_dir, wallDist);

      const hitEnemiesSeen = new Set<number>();
      let pierced = 0;

      for (const hit of enemyHits) {
        if (hit.distance > wallDist) break;
        const enemy = hit.object.userData.enemyRef as EnemyEntity | undefined;
        if (!enemy || enemy.isDead || enemy.invulnTimer > 0 || hitEnemiesSeen.has(enemy.id)) continue;
        hitEnemiesSeen.add(enemy.id);
        anyEnemyHit = true;
        hitPelletCount++;

        const isHead = hit.object.userData.hitPart === 'head';
        const odMult = this.overdriveTimer > 0 ? 1.35 : 1.0;
        const dmg = Math.round(
          w.damage * this.armorBonuses.damageMult * odMult * weakMult * (isHead ? 1.5 : 1),
        );
        this.damageEnemy(enemy, dmg, isHead, hit.point, _dir, w.special, 0, 1, burnDpsOverride);
        this.spawnParticles(hit.point, isHead ? 12 : 6, tracerColor, 7);

        if (w.special === 'chain') {
          this.triggerChainLightning(
            enemy,
            hit.point,
            Math.round(w.damage * this.armorBonuses.damageMult * odMult * weakMult * 0.72),
            tracerColor,
            0,
            1,
          );
        }

        if (w.special === 'cryo') {
          const s = getStatusAilmentScale(enemy.armorBonuses, 'slow');
          if (s > 0) enemy.slowTimer = Math.max(enemy.slowTimer, 3.2 * s);
        }

        if (w.special === 'cyan_frost') {
          const s = getStatusAilmentScale(enemy.armorBonuses, 'slow');
          if (s > 0) enemy.slowTimer = Math.max(enemy.slowTimer, 2.4 * s);
          this.shield = Math.min(this.maxShield, this.shield + 2);
          if (this.isMultiplayer) {
            this.mpHealAccumShield += 2;
          }
        }

        if (w.special === 'cyan_echo') {
          const s = getStatusAilmentScale(enemy.armorBonuses, 'slow');
          if (s > 0) enemy.slowTimer = Math.max(enemy.slowTimer, 1.8 * s);
          this.triggerChainLightning(
            enemy,
            hit.point,
            Math.round(w.damage * this.armorBonuses.damageMult * odMult * weakMult * 0.55),
            tracerColor,
            0,
            1,
            1,
            1.8,
          );
        }

        if (w.special === 'cyan_nova') {
          const s = getStatusAilmentScale(enemy.armorBonuses, 'slow');
          if (s > 0) enemy.slowTimer = Math.max(enemy.slowTimer, 3.0 * s);
        }

        if (w.special === 'prototype_dlxxxvi') {
          const s = getStatusAilmentScale(enemy.armorBonuses, 'slow');
          if (s > 0) enemy.slowTimer = Math.max(enemy.slowTimer, 4.2 * s);
        }

        if (w.special === 'wind_blind') {
          const s = getStatusAilmentScale(enemy.armorBonuses, 'blind');
          if (s > 0) enemy.blindTimer = Math.max(enemy.blindTimer, 3.2 * s);
          _v2.set(enemy.pos.x, enemy.pos.y + enemy.rig.height * 0.85, enemy.pos.z);
          this.spawnParticles(_v2, 7, tracerColor, 4.5);
        }

        if (w.special === 'sens_down') {
          const s = getStatusAilmentScale(enemy.armorBonuses, 'sensDown');
          if (s > 0) enemy.sensDownTimer = Math.max(enemy.sensDownTimer, 4.5 * s);
          _v2.set(enemy.pos.x, enemy.pos.y + enemy.rig.height * 0.85, enemy.pos.z);
          this.spawnParticles(_v2, 8, tracerColor, 5);
        }

        if (w.special === 'atk_halve' || w.special === 'atk_weaken_33') {
          const s = getStatusAilmentScale(enemy.armorBonuses, 'atkWeak');
          if (s > 0) {
            const rawMult = w.special === 'atk_weaken_33' ? 0.67 : 0.5;
            const effMult = 1 - (1 - rawMult) * s;
            enemy.atkWeakTimer = Math.max(enemy.atkWeakTimer, 5.0 * s);
            enemy.atkWeakMult = Math.min(enemy.atkWeakMult, effMult);
          }
          _v2.set(enemy.pos.x, enemy.pos.y + enemy.rig.height * 0.55, enemy.pos.z);
          this.spawnParticles(_v2, 8, tracerColor, 4.5);
        }

        endPoint = hit.point.clone();
        pierced++;
        if (w.special === 'cyan_echo') {
          if (pierced >= 2) break;
        } else if (w.special !== 'pierce' || pierced >= 4) {
          break;
        }
      }

      if (w.explosionRadius > 0 && (enemyHits.length > 0 || worldHits.length > 0)) {
        const blastPos =
          enemyHits.length > 0 && enemyHits[0].distance <= wallDist
            ? enemyHits[0].point
            : endPoint;
        this.spawnShockwave(blastPos, w.explosionRadius, tracerColor);
        if (this.isMultiplayer && p === 0) {
          this.mpClient?.sendImmediate({
            type: 'combat:fx',
            kind: 'shockwave',
            startX: blastPos.x,
            startY: blastPos.y,
            startZ: blastPos.z,
            radius: w.explosionRadius,
            colorHex: `#${tracerColor.getHexString()}`,
            duration: 0.24,
          });
        }
        this.applySplashDamage(
          blastPos,
          w.explosionRadius,
          w.damage * this.armorBonuses.damageMult * weakMult * (w.special === 'cyan_nova' ? 0.48 : 0.4),
          w.special === 'cyan_nova' ? 'cyan_nova' : 'knockback',
          0,
          1,
        );
      }

      if (worldHits.length > 0 && (enemyHits.length === 0 || worldHits[0].distance < enemyHits[0].distance)) {
        this.spawnParticles(worldHits[0].point, 4, new THREE.Color(0x94a3b8), 4.5);
      }

      this.spawnTracer(muzzleWorld, endPoint, tracerColor, tracerDuration, widthScale);
      if (this.isMultiplayer && p === 0) {
        this.mpClient?.sendImmediate({
          type: 'combat:fx',
          kind: 'tracer',
          startX: muzzleWorld.x,
          startY: muzzleWorld.y,
          startZ: muzzleWorld.z,
          endX: endPoint.x,
          endY: endPoint.y,
          endZ: endPoint.z,
          colorHex: `#${tracerColor.getHexString()}`,
          widthScale,
          duration: tracerDuration,
        });
      }
    }

    // 《祈・閃牙》 Lifesteal on hit
    if (w.special === 'shotgun_lifesteal' && hitPelletCount > 0) {
      const healAmount = Math.min(36, hitPelletCount * 4 + 8);
      this.hp = Math.min(this.maxHp, this.hp + healAmount);
      this.healFlash = 0.32;
      soundEngine.playPickup();
      if (this.isMultiplayer) {
        this.mpHealAccumHp += healAmount;
      }
    }

    // Checkmate: 30% chance on hit to instantly auto-reload the magazine
    if (w.special === 'checkmate' && anyEnemyHit && Math.random() < 0.30) {
      const st = this.slotStates[this.activeSlot];
      st.ammo = st.maxAmmo;
      st.reloading = false;
      st.reloadProgress = 0;
      this.triggerSakuraReloadAntiAssist();
      soundEngine.playCheckmateReload();
      this.statusTip = 'CHECKMATE! 自動即時リロード発動';
      this.statusTipTimer = 1.1;
    }
  }

  private triggerChainLightning(
    sourceEnemy: EnemyEntity | null,
    originPoint: THREE.Vector3,
    chainDmg: number,
    color: THREE.Color,
    attackerId: number,
    attackerTeam: number,
    maxJumps = 3,
    applySlowSec = 0,
  ) {
    const visited = new Set<number>();
    if (sourceEnemy) visited.add(sourceEnemy.id);
    let currPos = originPoint.clone();

    for (let jump = 0; jump < maxJumps; jump++) {
      let best: EnemyEntity | null = null;
      let bestDist = 11.5;

      for (const cand of this.enemies) {
        if (cand.isDead || cand.hp <= 0 || cand.invulnTimer > 0 || visited.has(cand.id)) continue;
        if (!this.isHostile(attackerId, attackerTeam, cand.id, cand.team)) continue;
        _v2.set(cand.pos.x, cand.pos.y + cand.rig.height * 0.55, cand.pos.z);
        const d = currPos.distanceTo(_v2);
        if (d < bestDist) {
          bestDist = d;
          best = cand;
        }
      }

      // Can also chain onto Player if attacker is hostile to player
      let chainToPlayer = false;
      if (
        !visited.has(0) &&
        this.playerRespawnTimer <= 0 &&
        this.playerInvulnTimer <= 0 &&
        this.isHostile(attackerId, attackerTeam, 0, 1)
      ) {
        _v2.set(this.playerPos.x, this.playerPos.y + 1.15, this.playerPos.z);
        const dP = currPos.distanceTo(_v2);
        if (dP < bestDist) {
          bestDist = dP;
          chainToPlayer = true;
        }
      }

      if (chainToPlayer) {
        visited.add(0);
        const targetPos = new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.15, this.playerPos.z);
        this.spawnTracer(currPos, targetPos, color, 0.14);
        if (this.takePlayerDamage(Math.max(4, Math.round(chainDmg * 0.45)), attackerId, attackerTeam, false, false, currPos)) {
          if (applySlowSec > 0) {
            this.applyPlayerSlow(applySlowSec);
          }
          this.spawnParticles(targetPos, 5, color, 5);
        }
        currPos = targetPos;
        continue;
      }

      if (!best) break;
      visited.add(best.id);
      const targetPos = new THREE.Vector3(
        best.pos.x,
        best.pos.y + best.rig.height * 0.55,
        best.pos.z,
      );
      this.spawnTracer(currPos, targetPos, color, 0.14);
      if (this.isMultiplayer && attackerId === 0) {
        this.mpClient?.sendImmediate({
          type: 'combat:fx',
          kind: 'tracer',
          startX: currPos.x,
          startY: currPos.y,
          startZ: currPos.z,
          endX: targetPos.x,
          endY: targetPos.y,
          endZ: targetPos.z,
          colorHex: `#${color.getHexString()}`,
          widthScale: 1.25,
          duration: 0.14,
        });
      }
      this.damageEnemy(
        best,
        chainDmg,
        false,
        targetPos,
        _dir,
        applySlowSec > 0 ? 'cyan_echo' : 'chain',
        attackerId,
        attackerTeam,
      );
      if (applySlowSec > 0) {
        best.slowTimer = Math.max(best.slowTimer, applySlowSec);
      }
      this.spawnParticles(targetPos, 5, color, 5);
      currPos = targetPos;
    }
  }

  private createProjectileVisual(
    color: THREE.Color,
    opts: {
      scale: number;
      isDisc?: boolean;
      isHoming?: boolean;
      isVortex?: boolean;
      isFlame?: boolean;
      isMissile?: boolean;
      isDrone?: boolean;
    },
  ): THREE.Group {
    const root = new THREE.Group();
    root.scale.setScalar(opts.scale);

    if (opts.isDrone) {
      const hullMat = new THREE.MeshStandardMaterial({
        color: 0x0a1936,
        metalness: 0.88,
        roughness: 0.24,
      });
      const cobaltMat = new THREE.MeshStandardMaterial({
        color: 0x1e3a8a,
        metalness: 0.85,
        roughness: 0.22,
      });
      const glowBlueMat = new THREE.MeshBasicMaterial({
        color: 0x3b82f6,
      });
      const sapphireMat = new THREE.MeshBasicMaterial({
        color: 0x60a5fa,
      });

      const hull = new THREE.Mesh(this.projDroneHullGeo, hullMat);
      hull.userData.sharedGeo = true;

      const spine = new THREE.Mesh(this.projDroneSpineGeo, cobaltMat);
      spine.position.set(0, 0.055, -0.02);
      spine.userData.sharedGeo = true;

      // Swept stealth delta wing + deep-blue LED edge trim
      const wing = new THREE.Mesh(this.projDroneWingGeo, cobaltMat);
      wing.position.set(0, 0.005, -0.05);
      wing.userData.sharedGeo = true;

      const wingEdge = new THREE.Mesh(this.projDroneWingTipGeo, glowBlueMat);
      wingEdge.position.set(0, 0.008, -0.14);
      wingEdge.userData.sharedGeo = true;

      // Angled twin V-tail stabilizer fins
      const finL = new THREE.Mesh(this.projDroneFinGeo, hullMat);
      finL.position.set(-0.14, 0.075, -0.18);
      finL.rotation.z = 0.42;
      finL.userData.sharedGeo = true;

      const finR = new THREE.Mesh(this.projDroneFinGeo, hullMat);
      finR.position.set(0.14, 0.075, -0.18);
      finR.rotation.z = -0.42;
      finR.userData.sharedGeo = true;

      // Twin side propulsion nacelles + rear sapphire jet cores
      for (const side of [-1, 1] as const) {
        const nac = new THREE.Mesh(this.projDroneNacelleGeo, hullMat);
        nac.rotation.x = Math.PI / 2;
        nac.position.set(side * 0.13, -0.01, -0.06);
        nac.userData.sharedGeo = true;

        const jet = new THREE.Mesh(this.projCoreGeo, sapphireMat);
        jet.scale.set(0.55, 0.55, 0.9);
        jet.position.set(side * 0.13, -0.01, -0.25);
        jet.userData.sharedGeo = true;
        root.add(nac, jet);
      }

      // Forward holographic targeting sensor eye
      const sensor = new THREE.Mesh(this.projDroneSensorGeo, sapphireMat);
      sensor.position.set(0, 0.01, 0.28);
      sensor.userData.sharedGeo = true;

      // Spinning cyber halo ring around drone chassis
      const haloRingMat = new THREE.MeshBasicMaterial({
        color: 0x3b82f6,
        transparent: true,
        opacity: 0.78,
      });
      const spinRing = new THREE.Mesh(this.projRingGeo, haloRingMat);
      spinRing.scale.setScalar(0.88);
      spinRing.userData.sharedGeo = true;
      root.userData.spinRing = spinRing;

      const thrusterHaloMat = new THREE.MeshBasicMaterial({
        color: 0x2563eb,
        transparent: true,
        opacity: 0.46,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const thrusterHalo = new THREE.Mesh(this.projHaloGeo, thrusterHaloMat);
      thrusterHalo.position.z = -0.24;
      thrusterHalo.userData.sharedGeo = true;

      root.add(hull, spine, wing, wingEdge, finL, finR, sensor, spinRing, thrusterHalo);
      return root;
    }

    if (opts.isMissile) {
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.7,
        roughness: 0.25,
      });
      const body = new THREE.Mesh(this.projMissileBodyGeo, bodyMat);
      body.rotation.x = Math.PI / 2;
      body.userData.sharedGeo = true;

      const noseMat = new THREE.MeshBasicMaterial({ color });
      const nose = new THREE.Mesh(this.projMissileNoseGeo, noseMat);
      nose.rotation.x = Math.PI / 2;
      nose.position.z = 0.4;
      nose.userData.sharedGeo = true;

      const thrusterMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.9,
      });
      const thruster = new THREE.Mesh(this.projCoreGeo, thrusterMat);
      thruster.position.z = -0.34;
      thruster.userData.sharedGeo = true;

      const haloMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(this.projHaloGeo, haloMat);
      halo.position.z = -0.25;
      halo.userData.sharedGeo = true;

      root.add(body, nose, thruster, halo);
      return root;
    }

    if (opts.isDisc) {
      const discMat = new THREE.MeshBasicMaterial({ color });
      const disc = new THREE.Mesh(this.projDiscGeo, discMat);
      disc.userData.sharedGeo = true;

      const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const core = new THREE.Mesh(this.projCoreGeo, coreMat);
      core.scale.set(1.4, 0.5, 1.4);
      core.userData.sharedGeo = true;

      const haloMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const haloRing = new THREE.Mesh(this.projDiscHaloGeo, haloMat);
      haloRing.rotation.x = Math.PI / 2;
      haloRing.userData.sharedGeo = true;

      root.add(disc, core, haloRing);
      return root;
    }

    const coreColor = opts.isFlame ? new THREE.Color(0xfef08a) : new THREE.Color(0xf8fafc);
    const coreMat = new THREE.MeshBasicMaterial({ color: coreColor });
    const core = new THREE.Mesh(this.projCoreGeo, coreMat);
    core.userData.sharedGeo = true;

    const bodyMat = new THREE.MeshBasicMaterial({
      color,
      transparent: opts.isFlame ? true : false,
      opacity: opts.isFlame ? 0.85 : 1,
    });
    const body = new THREE.Mesh(this.projSphereGeo, bodyMat);
    body.userData.sharedGeo = true;

    const haloMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: opts.isFlame ? 0.34 : 0.46,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Mesh(this.projHaloGeo, haloMat);
    halo.userData.sharedGeo = true;

    root.add(body, core, halo);

    if (opts.isHoming || opts.isVortex) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: opts.isVortex ? 0xffffff : 0xe9d5ff,
        transparent: true,
        opacity: 0.88,
      });
      const spinRing = new THREE.Mesh(this.projRingGeo, ringMat);
      spinRing.userData.sharedGeo = true;
      root.add(spinRing);
      root.userData.spinRing = spinRing;
    }

    return root;
  }

  private disposeProjectileMesh(root: THREE.Object3D) {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (!obj.userData.sharedGeo) {
          obj.geometry.dispose();
        }
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }

  private performProjectileShot(w: WeaponDef, damageMult = 1.0) {
    const muzzleWorld = new THREE.Vector3();
    this.getMuzzleWorldPos(muzzleWorld);
    const camForward = new THREE.Vector3();
    this.camera.getWorldDirection(camForward);
    const camRight = new THREE.Vector3().crossVectors(camForward, _up).normalize();
    if (camRight.lengthSq() < 0.001) camRight.set(1, 0, 0);
    const color = new THREE.Color(w.accentColor);
    const nowSec = performance.now() * 0.001;
    const isFlame = w.archetype === 'flamethrower';
    const isLethalDrone = w.special === 'lethal_drone';
    const sendFlameFx = !isFlame || nowSec - this.flameFxThrottle >= 0.06;
    if (isFlame && sendFlameFx) {
      this.flameFxThrottle = nowSec;
    }

    let mpTargetNetId: string | undefined;
    if (isLethalDrone && this.isMultiplayer) {
      const canSeeStealth = this.getWeaponSetBonuses().crowMomentum;
      let bestScore = Infinity;
      for (const e of this.enemies) {
        if (e.isDead || !e.netId || e.isAlly || (e.netStealth && !canSeeStealth)) continue;
        if (!this.isHostile(0, 1, e.id, e.team)) continue;
        _v2.set(e.pos.x, e.pos.y + e.rig.height * 0.56, e.pos.z).sub(muzzleWorld);
        const dist = _v2.length();
        if (dist < 0.5 || dist > 75) continue;
        _v2.divideScalar(dist);
        const dot = _v2.dot(camForward);
        const sc = dist - dot * 22;
        if (sc < bestScore) {
          bestScore = sc;
          mpTargetNetId = e.netId;
        }
      }
    }

    for (let p = 0; p < w.pellets; p++) {
      _dir.copy(camForward);
      if (isLethalDrone) {
        const sideSign = p % 2 === 0 ? -1 : 1;
        _dir.addScaledVector(camRight, sideSign * 0.16);
        _dir.y += 0.06;
      }
      _dir.x += (Math.random() - 0.5) * w.spread * 2;
      _dir.y += (Math.random() - 0.5) * w.spread * 2;
      _dir.z += (Math.random() - 0.5) * w.spread * 2;
      _dir.normalize();

      const isDisc = w.archetype === 'disc_launcher';
      const isVortex = w.special === 'vortex';
      const sc = isLethalDrone
        ? 1.4
        : isFlame
        ? 1.55
        : isVortex
        ? 1.75
        : w.archetype === 'mortar'
        ? 1.6
        : w.archetype === 'rpg'
        ? 1.45
        : 1.25;
      const mesh = this.createProjectileVisual(color, {
        scale: sc,
        isDisc,
        isVortex,
        isFlame,
        isHoming: isLethalDrone,
        isMissile: isLethalDrone,
        isDrone: isLethalDrone,
      });
      mesh.position.copy(muzzleWorld).addScaledVector(_dir, 0.45);
      if (isLethalDrone) {
        mesh.position.addScaledVector(camRight, (p % 2 === 0 ? -1 : 1) * 0.22);
      }
      this.scene.add(mesh);

      const vel = _dir.clone().multiplyScalar(w.projectileSpeed);
      const life = isFlame ? 0.72 : isLethalDrone ? 4.4 : 4.2;

      this.projectiles.push({
        active: true,
        ownerId: 0,
        ownerTeam: 1,
        mesh,
        pos: mesh.position.clone(),
        vel,
        gravityScale: w.gravityScale,
        damage: Math.round(
          w.damage *
            this.armorBonuses.damageMult *
            (this.overdriveTimer > 0 ? 1.35 : 1.0) *
            (this.playerWeakTimer > 0 ? this.playerWeakMult : 1.0) *
            damageMult,
        ),
        explosionRadius: w.explosionRadius,
        special: w.special,
        bouncesLeft: w.special === 'ricochet' ? 4 : 0,
        life,
        color,
        isVortex,
        isFlame,
        isHoming: isLethalDrone,
        homingTurnRate: isLethalDrone ? 6.4 : 0,
        isMissile: isLethalDrone,
        isDrone: isLethalDrone,
        weaponId: w.id,
        trailAccum: 0,
        prevTrailPos: mesh.position.clone(),
      });

      if (this.isMultiplayer && (!isFlame || (sendFlameFx && p === 0))) {
        this.mpClient?.sendImmediate({
          type: 'combat:fx',
          kind: 'projectile',
          startX: mesh.position.x,
          startY: mesh.position.y,
          startZ: mesh.position.z,
          vx: vel.x,
          vy: vel.y,
          vz: vel.z,
          gravityScale: w.gravityScale,
          homing: isLethalDrone ? true : undefined,
          homingTurnRate: isLethalDrone ? 6.4 : undefined,
          isMissile: isLethalDrone ? true : undefined,
          isDrone: isLethalDrone ? true : undefined,
          targetNetId: mpTargetNetId,
          isDisc,
          isVortex,
          isFlame,
          team: this.localPlayerTeam,
          colorHex: w.accentColor,
          radius: w.explosionRadius > 0 ? w.explosionRadius : undefined,
          widthScale: sc,
          duration: life,
        });
      }
    }
  }

  private triggerChargeDashAttack(w: WeaponDef, chargeRatio: number) {
    if (this.guardTimer > 0 || this.electrifiedSlotTimers[this.activeSlot] > 0) return;
    const st = this.slotStates[this.activeSlot];
    if (st.reloading || this.fireCooldown > 0) return;
    if (w.magSize > 0 && st.ammo <= 0) {
      this.triggerReload();
      return;
    }
    if (w.magSize > 0) {
      st.ammo -= 1;
    }

    this.fireCooldown = 1 / Math.max(0.2, w.fireRate);
    soundEngine.playShoot(w.category, w.archetype);

    this.camera.getWorldDirection(_dir);
    _dir.y = 0;
    _dir.normalize();
    this.playerVel.x += _dir.x * (14 + chargeRatio * 16);
    this.playerVel.z += _dir.z * (14 + chargeRatio * 16);
    this.playerVel.y += 4.5;

    this.performProjectileShot(w, 0.7 + 1.3 * chargeRatio);

    if (w.magSize > 0 && st.ammo <= 0) {
      this.triggerReload();
    }
    this.pushHudSnapshot();
  }

  private triggerCrowChargeDash(w: WeaponDef, chargeRatio: number) {
    if (this.fireCooldown > 0 || this.guardTimer > 0 || this.electrifiedSlotTimers[this.activeSlot] > 0) return;
    const st = this.slotStates[this.activeSlot];
    if (st.reloading) return;
    if (w.magSize > 0 && st.ammo <= 0) {
      this.triggerReload();
      return;
    }
    if (w.magSize > 0) {
      st.ammo -= 1;
    }
    const power = THREE.MathUtils.clamp((chargeRatio - 0.2) / 0.8, 0.15, 1.0);
    this.fireCooldown = 1 / Math.max(0.2, w.fireRate);
    this.recoilOffset = 0.14;
    this.meleeAnimTimer = 0.36;
    this.cameraShake = Math.min(0.14, this.cameraShake + 0.08);
    soundEngine.playCrowDash();
    soundEngine.playShoot(w.category, w.archetype);

    this.camera.getWorldDirection(_dir);
    if (this.isGrounded && _dir.y < -0.18) {
      _dir.y = -0.18;
      _dir.normalize();
    }

    this.crowDashDir.copy(_dir);
    this.crowDashSpeed = 30 + power * 24;
    this.crowDashTimer = 0.24 + power * 0.22;
    this.crowDashPulseTimer = 0.095;
    this.crowDashDamageMult = 0.9 + power * 0.7;
    this.isGrounded = false;

    // Immediate 360-degree dual-knife shockwave slash on dash launch
    this.performMeleeAttack(w, true, this.crowDashDamageMult);
    if (w.magSize > 0 && st.ammo <= 0) {
      this.triggerReload();
    }
    this.pushHudSnapshot();
  }

  private isReloadStealthActive(): boolean {
    if (this.phase !== 'playing' || this.playerRespawnTimer > 0) return false;
    const w = this.getActiveWeapon();
    const st = this.slotStates[this.activeSlot];
    return w.special === 'prototype_spring' && st.reloading;
  }

  private isPlayerStealthActive(): boolean {
    if (this.playerRespawnTimer > 0) return false;
    return this.playerStealthTimer > 0 || this.isReloadStealthActive();
  }

  private healPlayerFromPrototypeSpring(hpHeal: number, shieldHeal: number, playSfx = true) {
    if (this.phase !== 'playing' || this.playerRespawnTimer > 0) return;
    const hpGain = Math.max(0, Math.min(this.maxHp - this.hp, hpHeal));
    const shGain = Math.max(0, Math.min(this.maxShield - this.shield, shieldHeal));
    this.hp = Math.min(this.maxHp, this.hp + hpHeal);
    this.shield = Math.min(this.maxShield, this.shield + shieldHeal);
    this.healFlash = Math.max(this.healFlash, 0.34);
    if (playSfx && (hpGain > 0 || shGain > 0)) {
      soundEngine.playPickup();
    }
    if (this.isMultiplayer && (hpHeal > 0 || shieldHeal > 0)) {
      this.mpHealAccumHp += hpHeal;
      this.mpHealAccumShield += shieldHeal;
    }
  }

  private ensureProtoBeamMeshes() {
    if (this.protoBeamMeshes.length === 3) return;
    const outerColor = new THREE.Color(0x7b68ee);
    const coreColor = new THREE.Color(0xe6e2ff);
    for (let i = 0; i < 3; i++) {
      const outerMat = new THREE.MeshBasicMaterial({
        color: outerColor,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const innerMat = new THREE.MeshBasicMaterial({
        color: coreColor,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
      });
      const outer = new THREE.Mesh(this.tracerGeo, outerMat);
      const inner = new THREE.Mesh(this.tracerGeo, innerMat);
      outer.visible = false;
      inner.visible = false;
      outer.frustumCulled = false;
      inner.frustumCulled = false;
      this.scene.add(outer, inner);
      this.protoBeamMeshes.push({ outer, inner });
    }
  }

  private stopContinuousPrototypeLaser() {
    this.protoLaserActive = false;
    this.protoLaserTickTimer = 0;
    this.protoLaserAmmoTicks = 0;
    this.protoLaserFxThrottle = 0;
    this.protoLaserSoundThrottle = 0;
    for (const beam of this.protoBeamMeshes) {
      beam.outer.visible = false;
      beam.inner.visible = false;
    }
  }

  private startContinuousPrototypeLaser(w: WeaponDef) {
    if (this.guardTimer > 0 || this.electrifiedSlotTimers[this.activeSlot] > 0) return;
    const st = this.slotStates[this.activeSlot];
    if (st.reloading) return;
    if (w.magSize > 0 && st.ammo <= 0) {
      this.triggerReload();
      return;
    }
    this.ensureProtoBeamMeshes();
    this.protoLaserActive = true;
    this.protoLaserTickTimer = 0;
    this.protoLaserAmmoTicks = 0;
    this.protoLaserFxThrottle = 0;
    this.protoLaserSoundThrottle = 0.24;
    soundEngine.playPrototypeLaser();
    this.updateContinuousPrototypeLaser(w, 0);
  }

  private updateContinuousPrototypeLaser(w: WeaponDef, dt: number) {
    if (!this.protoLaserActive) return;
    const st = this.slotStates[this.activeSlot];
    if (
      st.reloading ||
      this.guardTimer > 0 ||
      this.electrifiedSlotTimers[this.activeSlot] > 0 ||
      (w.magSize > 0 && st.ammo <= 0)
    ) {
      this.stopContinuousPrototypeLaser();
      if (w.magSize > 0 && st.ammo <= 0 && !st.reloading) {
        this.triggerReload();
      }
      return;
    }

    this.ensureProtoBeamMeshes();

    const vm = this.viewModels[this.activeSlot];
    const rightMuzzle = new THREE.Vector3();
    const leftMuzzle = new THREE.Vector3();
    const centerMuzzle = new THREE.Vector3();
    if (vm && vm.root.visible) {
      vm.muzzlePoint.getWorldPosition(rightMuzzle);
      if (vm.muzzlePointLeft) {
        vm.muzzlePointLeft.getWorldPosition(leftMuzzle);
      } else {
        leftMuzzle.copy(rightMuzzle);
      }
      centerMuzzle.copy(leftMuzzle).lerp(rightMuzzle, 0.5);
    } else {
      this.getMuzzleWorldPos(rightMuzzle);
      leftMuzzle.copy(rightMuzzle);
      centerMuzzle.copy(rightMuzzle);
    }

    const camForward = new THREE.Vector3();
    this.camera.getWorldDirection(camForward);
    const camRight = new THREE.Vector3().crossVectors(camForward, _up).normalize();
    if (camRight.lengthSq() < 0.001) camRight.set(1, 0, 0);

    const outerColor = new THREE.Color(0x7b68ee);
    const hitMeshes: THREE.Object3D[] = [];
    for (const e of this.enemies) {
      if (e.isDead || !this.isHostile(0, 1, e.id, e.team)) continue;
      e.rig.headMesh.userData.enemyRef = e;
      e.rig.bodyMesh.userData.enemyRef = e;
      hitMeshes.push(e.rig.headMesh, e.rig.bodyMesh);
    }

    this.protoLaserTickTimer -= dt;
    this.protoLaserFxThrottle -= dt;
    this.protoLaserSoundThrottle -= dt;

    const doDamageTick = this.protoLaserTickTimer <= 0;
    const doMpFx = this.isMultiplayer && this.protoLaserFxThrottle <= 0;
    if (doDamageTick) {
      this.protoLaserTickTimer = 0.1;
      if (this.protoLaserSoundThrottle <= 0) {
        this.protoLaserSoundThrottle = 0.22;
        soundEngine.playPrototypeLaserPulse();
      }
      if (w.magSize > 0) {
        if (this.protoLaserAmmoTicks % 3 === 0) {
          st.ammo = Math.max(0, st.ammo - 1);
          this.pushHudSnapshot();
        }
        this.protoLaserAmmoTicks++;
      }
      this.recoilOffset = Math.min(0.09, this.recoilOffset + 0.025);
      this.recoilLeft = Math.min(0.08, this.recoilLeft + 0.032);
      this.recoilRight = Math.min(0.08, this.recoilRight + 0.032);
      this.cameraShake = Math.min(0.08, this.cameraShake + 0.02);
    }
    if (doMpFx) {
      this.protoLaserFxThrottle = 0.1;
    }

    const power = THREE.MathUtils.clamp((this.weaponChargeTime - 0.35) / 0.65, 0, 1);
    const odMult = this.overdriveTimer > 0 ? 1.35 : 1.0;
    const weakMult = this.playerWeakTimer > 0 ? this.playerWeakMult : 1.0;
    const tickLaserDmg = 240 + 180 * power;
    const laserRange = Math.max(w.range, 450);
    const beamHitRadius = 0.72 + 0.28 * power;
    const pulseWave = 1 + Math.sin(performance.now() * 0.035) * 0.14;

    const prongOrigins = [leftMuzzle, centerMuzzle, rightMuzzle];
    const prongAngles = [-0.38, 0, 0.38];
    let hitEnemyCount = 0;
    const camPos = this.camera.position;

    for (let idx = 0; idx < prongAngles.length; idx++) {
      const yawAngle = prongAngles[idx];
      const beamStart = prongOrigins[idx];
      _dir
        .copy(camForward)
        .multiplyScalar(Math.cos(yawAngle))
        .addScaledVector(camRight, Math.sin(yawAngle))
        .normalize();

      _raycaster.set(camPos, _dir);
      _raycaster.far = laserRange;

      const worldHits = _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
      const wallDist = worldHits.length > 0 ? worldHits[0].distance : laserRange;
      const enemyHits = _raycaster.intersectObjects(hitMeshes, false);

      let endPoint = _v1.copy(camPos).addScaledVector(_dir, wallDist);
      const collectedHits: Array<{
        enemy: EnemyEntity;
        dist: number;
        isHead: boolean;
        point: THREE.Vector3;
      }> = [];
      const seenIds = new Set<number>();

      for (const hit of enemyHits) {
        if (hit.distance > wallDist) break;
        const enemy = hit.object.userData.enemyRef as EnemyEntity | undefined;
        if (!enemy || enemy.isDead || enemy.invulnTimer > 0 || seenIds.has(enemy.id)) continue;
        seenIds.add(enemy.id);
        collectedHits.push({
          enemy,
          dist: hit.distance,
          isHead: hit.object.userData.hitPart === 'head',
          point: hit.point.clone(),
        });
      }

      // Thick beam capsule sweep so the wide laser reliably hits targets grazing the beam
      for (const e of this.enemies) {
        if (e.isDead || e.invulnTimer > 0 || seenIds.has(e.id)) continue;
        if (!this.isHostile(0, 1, e.id, e.team)) continue;

        const minY = e.pos.y + 0.2;
        const maxY = e.pos.y + e.rig.height * 0.98;
        const midY = (minY + maxY) * 0.5;
        const dx = e.pos.x - camPos.x;
        const dz = e.pos.z - camPos.z;
        let t = dx * _dir.x + (midY - camPos.y) * _dir.y + dz * _dir.z;
        if (t < 0.05 || t > wallDist + 0.25) continue;

        let by = camPos.y + _dir.y * t;
        let cy = Math.max(minY, Math.min(maxY, by));
        t = Math.max(0.05, Math.min(wallDist + 0.25, dx * _dir.x + (cy - camPos.y) * _dir.y + dz * _dir.z));
        const bx = camPos.x + _dir.x * t;
        by = camPos.y + _dir.y * t;
        const bz = camPos.z + _dir.z * t;
        cy = Math.max(minY, Math.min(maxY, by));

        const distSq = (bx - e.pos.x) ** 2 + (by - cy) ** 2 + (bz - e.pos.z) ** 2;
        const hitRad = e.rig.hitRadius + beamHitRadius;
        if (distSq <= hitRad * hitRad) {
          seenIds.add(e.id);
          collectedHits.push({
            enemy: e,
            dist: t,
            isHead: by >= e.pos.y + e.rig.height * 0.72,
            point: new THREE.Vector3(bx, cy, bz),
          });
        }
      }

      collectedHits.sort((a, b) => a.dist - b.dist);

      let pierced = 0;
      for (const hit of collectedHits) {
        hitEnemyCount++;

        if (doDamageTick) {
          const dmg = Math.round(
            tickLaserDmg * this.armorBonuses.damageMult * odMult * weakMult * (hit.isHead ? 1.5 : 1),
          );
          this.damageEnemy(hit.enemy, dmg, hit.isHead, hit.point, _dir, 'prototype_spring', 0, 1);
          this.spawnParticles(hit.point, hit.isHead ? 8 : 5, outerColor, 8.0);
          if (pierced === 0) {
            this.spawnShockwave(hit.point, 1.8, outerColor);
          }
        }

        endPoint = hit.point;
        pierced++;
        if (pierced >= 8) break;
      }

      if (
        doDamageTick &&
        worldHits.length > 0 &&
        collectedHits.length === 0
      ) {
        this.spawnParticles(worldHits[0].point, 3, outerColor, 5.0);
      }

      // Position continuous live beam mesh from arm blade muzzle to impact point
      const beamPair = this.protoBeamMeshes[idx];
      const dist = beamStart.distanceTo(endPoint);
      if (beamPair && dist > 0.08) {
        const beamDir = _v3.copy(endPoint).sub(beamStart).normalize();
        const outerScale = (5.4 + power * 1.4) * pulseWave;
        const innerScale = (2.4 + power * 0.6) * pulseWave;

        beamPair.outer.visible = true;
        beamPair.outer.position.copy(beamStart).lerp(endPoint, 0.5);
        beamPair.outer.scale.set(outerScale, dist, outerScale);
        beamPair.outer.quaternion.setFromUnitVectors(_v2.set(0, 1, 0), beamDir);

        beamPair.inner.visible = true;
        beamPair.inner.position.copy(beamPair.outer.position);
        beamPair.inner.scale.set(innerScale, dist, innerScale);
        beamPair.inner.quaternion.copy(beamPair.outer.quaternion);
      } else if (beamPair) {
        beamPair.outer.visible = false;
        beamPair.inner.visible = false;
      }

      if (doMpFx) {
        this.mpClient?.sendImmediate({
          type: 'combat:fx',
          kind: 'tracer',
          startX: beamStart.x,
          startY: beamStart.y,
          startZ: beamStart.z,
          endX: endPoint.x,
          endY: endPoint.y,
          endZ: endPoint.z,
          colorHex: '#7b68ee',
          widthScale: 5.6 + power * 1.0,
          duration: 0.16,
        });
      }
    }

    if (doDamageTick && hitEnemyCount > 0) {
      const hpHeal = Math.min(10, 4 + hitEnemyCount * 2);
      const shieldHeal = Math.min(10, 4 + hitEnemyCount * 2);
      this.healPlayerFromPrototypeSpring(hpHeal, shieldHeal, true);
    }

    if (doDamageTick && w.magSize > 0 && st.ammo <= 0) {
      this.stopContinuousPrototypeLaser();
      this.fireCooldown = 1 / Math.max(0.2, w.fireRate);
      this.weaponChargeTime = 0;
      this.triggerReload();
    }
  }

  private triggerPrototypeSpringOrbs(w: WeaponDef) {
    if (this.guardTimer > 0 || this.electrifiedSlotTimers[this.activeSlot] > 0) return;
    const st = this.slotStates[this.activeSlot];
    if (st.reloading || this.fireCooldown > 0) return;
    if (w.magSize > 0 && st.ammo <= 0) {
      this.triggerReload();
      return;
    }
    if (w.magSize > 0) st.ammo -= 1;

    this.fireCooldown = 1 / Math.max(0.2, w.fireRate);
    this.muzzleFlashSide = 'right';
    this.recoilOffset = Math.min(0.14, this.recoilOffset + w.recoilKick * 1.5);
    this.recoilLeft = 0.095;
    this.recoilRight = 0.095;
    this.recoilPitch = Math.min(0.08, this.recoilPitch + w.recoilKick * 0.45);
    this.cameraShake = Math.min(0.1, this.cameraShake + 0.045);
    this.muzzleFlashTimer = 0.055;
    soundEngine.playPrototypeOrbs();

    const vm = this.viewModels[this.activeSlot];
    const muzzleRight = new THREE.Vector3();
    const muzzleLeft = new THREE.Vector3();
    if (vm && vm.root.visible) {
      vm.muzzlePoint.getWorldPosition(muzzleRight);
      if (vm.muzzlePointLeft) vm.muzzlePointLeft.getWorldPosition(muzzleLeft);
      else muzzleLeft.copy(muzzleRight);
    } else {
      this.getMuzzleWorldPos(muzzleRight);
      muzzleLeft.copy(muzzleRight);
    }

    const camForward = new THREE.Vector3();
    this.camera.getWorldDirection(camForward);
    const camRight = new THREE.Vector3().crossVectors(camForward, _up).normalize();
    if (camRight.lengthSq() < 0.001) camRight.set(1, 0, 0);
    const camUp = new THREE.Vector3().crossVectors(camRight, camForward).normalize();

    const orbColor = new THREE.Color(0x7b68ee);
    const odMult = this.overdriveTimer > 0 ? 1.35 : 1.0;
    const weakMult = this.playerWeakTimer > 0 ? this.playerWeakMult : 1.0;
    const orbDmg = Math.round(w.damage * this.armorBonuses.damageMult * odMult * weakMult);

    let bestNetTargetId: string | undefined;
    if (this.isMultiplayer) {
      const canSeeStealth = this.getWeaponSetBonuses().crowMomentum;
      let bestScore = -Infinity;
      for (const e of this.enemies) {
        if (e.isDead || e.invulnTimer > 0 || !e.netId || !this.isHostile(0, 1, e.id, e.team)) continue;
        if (e.netStealth && !e.isAlly && !canSeeStealth) continue;
        _v1.set(e.pos.x, e.pos.y + e.rig.height * 0.56, e.pos.z).sub(this.camera.position);
        const dist = _v1.length();
        if (dist > 68 || dist < 0.25) continue;
        const dot = _v1.normalize().dot(camForward);
        const score = dot * 20 - dist * 0.4;
        if (score > bestScore) {
          bestScore = score;
          bestNetTargetId = e.netId;
        }
      }
    }

    const orbCount = Math.max(8, w.pellets);
    for (let i = 0; i < orbCount; i++) {
      const ang = (i / orbCount) * Math.PI * 2;
      const radialCone = 0.14 + (i % 2) * 0.05;
      _dir
        .copy(camForward)
        .addScaledVector(camRight, Math.cos(ang) * radialCone)
        .addScaledVector(camUp, Math.sin(ang) * radialCone * 0.65)
        .normalize();

      const spawnOrigin = i % 2 === 0 ? muzzleRight : muzzleLeft;
      const mesh = this.createProjectileVisual(orbColor, {
        scale: 1.55,
        isHoming: true,
      });
      mesh.position.copy(spawnOrigin).addScaledVector(_dir, 0.35);
      this.scene.add(mesh);

      const vel = _dir.clone().multiplyScalar(w.projectileSpeed);

      this.projectiles.push({
        active: true,
        ownerId: 0,
        ownerTeam: 1,
        mesh,
        pos: mesh.position.clone(),
        vel,
        gravityScale: 0,
        damage: orbDmg,
        explosionRadius: 0,
        special: 'prototype_spring',
        bouncesLeft: 0,
        life: 3.4,
        color: orbColor,
        isVortex: false,
        isFlame: false,
        isHoming: true,
        homingTurnRate: 5.8,
        trailAccum: 0,
        prevTrailPos: mesh.position.clone(),
      });

      if (this.isMultiplayer) {
        this.mpClient?.sendImmediate({
          type: 'combat:fx',
          kind: 'projectile',
          startX: mesh.position.x,
          startY: mesh.position.y,
          startZ: mesh.position.z,
          vx: vel.x,
          vy: vel.y,
          vz: vel.z,
          gravityScale: 0,
          homing: true,
          homingTurnRate: 5.8,
          targetNetId: bestNetTargetId,
          team: this.localPlayerTeam,
          colorHex: '#7b68ee',
          widthScale: 1.55,
          duration: 3.4,
        });
      }
    }

    if (w.magSize > 0 && st.ammo <= 0) {
      this.triggerReload();
    }
    this.pushHudSnapshot();
  }

  private spawnTracer(
    start: THREE.Vector3,
    end: THREE.Vector3,
    color: THREE.Color,
    duration: number,
    widthScale = 1,
  ) {
    if (this.tracers.length > 160) {
      const oldest = this.tracers.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
        (oldest.mesh.material as THREE.Material).dispose();
      }
    }
    const dist = start.distanceTo(end);
    if (dist < 0.1) return;
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
    });
    const mesh = new THREE.Mesh(this.tracerGeo, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.scale.set(widthScale, dist, widthScale);
    mesh.quaternion.setFromUnitVectors(
      _v2.set(0, 1, 0),
      _v3.copy(end).sub(start).normalize(),
    );
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: duration, maxLife: duration });
  }

  private spawnWindBladeWave(
    start: THREE.Vector3,
    dir: THREE.Vector3,
    color: THREE.Color,
  ) {
    if (this.windBlades.length > 18) {
      const oldest = this.windBlades.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
        (oldest.mesh.material as THREE.Material).dispose();
      }
    }
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.windBladeGeo, mat);
    mesh.position.copy(start).addScaledVector(dir, 1.1);
    const lookTarget = mesh.position.clone().add(dir);
    mesh.lookAt(lookTarget);
    mesh.rotateX(Math.PI / 2);
    mesh.rotateZ(-Math.PI * 0.46 + (Math.random() - 0.5) * 0.45);
    this.scene.add(mesh);
    this.windBlades.push({
      mesh,
      pos: mesh.position.clone(),
      vel: dir.clone().normalize().multiplyScalar(86),
      life: 1.6,
      maxLife: 1.6,
    });
  }

  private spawnCrimsonBlackLightning(start: THREE.Vector3, end: THREE.Vector3, sendFx = true) {
    const crimson = new THREE.Color(0xdc2626);
    const darkCore = new THREE.Color(0x0a0104);
    const segments = 5;
    const points: THREE.Vector3[] = [start.clone()];
    for (let s = 1; s < segments; s++) {
      const t = s / segments;
      const pt = start.clone().lerp(end, t);
      pt.x += (Math.random() - 0.5) * 1.15;
      pt.y += (Math.random() - 0.5) * 0.85;
      pt.z += (Math.random() - 0.5) * 1.15;
      points.push(pt);
    }
    points.push(end.clone());

    for (let s = 0; s < segments; s++) {
      this.spawnTracer(points[s], points[s + 1], crimson, 0.28, 2.5);
      this.spawnTracer(points[s], points[s + 1], darkCore, 0.3, 1.3);
    }
    if (sendFx && this.isMultiplayer) {
      this.mpClient?.sendImmediate({
        type: 'combat:fx',
        kind: 'lightning',
        startX: start.x,
        startY: start.y,
        startZ: start.z,
        endX: end.x,
        endY: end.y,
        endZ: end.z,
        colorHex: '#dc2626',
      });
    }
  }

  private spawnFallingCrimsonLightning(targetPos: THREE.Vector3, sendFx = true) {
    const crimson = new THREE.Color(0xdc2626);
    const darkCore = new THREE.Color(0x070103);
    const emberRed = new THREE.Color(0xef4444);

    // Tall jagged sky-fall bolt crashing down from above onto the strike point
    const skyStart = new THREE.Vector3(
      targetPos.x + (Math.random() - 0.5) * 3.0,
      targetPos.y + 23.0,
      targetPos.z + (Math.random() - 0.5) * 3.0,
    );
    const segs = 7;
    const pts: THREE.Vector3[] = [skyStart];
    for (let s = 1; s < segs; s++) {
      const t = s / segs;
      const taper = Math.sin(t * Math.PI);
      const pt = skyStart.clone().lerp(targetPos, t);
      pt.x += (Math.random() - 0.5) * 2.4 * taper;
      pt.z += (Math.random() - 0.5) * 2.4 * taper;
      pts.push(pt);
    }
    pts.push(targetPos.clone());

    for (let s = 0; s < segs; s++) {
      this.spawnTracer(pts[s], pts[s + 1], crimson, 0.36, 3.0);
      this.spawnTracer(pts[s], pts[s + 1], darkCore, 0.38, 1.55);
    }

    // Two jagged forked side-branches splitting off mid-drop
    for (let b = 0; b < 2; b++) {
      const originIdx = 2 + b * 2;
      const forkStart = pts[originIdx];
      const forkMid = forkStart.clone().add(
        new THREE.Vector3((Math.random() - 0.5) * 2.6, -2.8, (Math.random() - 0.5) * 2.6),
      );
      const forkEnd = forkMid.clone().add(
        new THREE.Vector3((Math.random() - 0.5) * 2.8, -3.2, (Math.random() - 0.5) * 2.8),
      );
      this.spawnTracer(forkStart, forkMid, crimson, 0.28, 1.7);
      this.spawnTracer(forkStart, forkMid, darkCore, 0.28, 0.9);
      this.spawnTracer(forkMid, forkEnd, emberRed, 0.24, 1.3);
    }

    this.spawnShockwave(targetPos, 3.1, crimson);
    this.spawnShockwave(targetPos, 1.9, new THREE.Color(0x1f0409));
    this.spawnParticles(targetPos, 12, emberRed, 9.0);
    this.spawnParticles(targetPos, 8, darkCore, 7.2);
    soundEngine.playCrimsonThunder();

    if (sendFx && this.isMultiplayer) {
      this.mpClient?.sendImmediate({
        type: 'combat:fx',
        kind: 'crimson_drop',
        startX: targetPos.x,
        startY: targetPos.y,
        startZ: targetPos.z,
        colorHex: '#dc2626',
      });
    }
  }

  private triggerCrimsonChainCascade(
    sourceEnemy: EnemyEntity | null,
    originPoint: THREE.Vector3,
    chainDmg: number,
    attackerId: number,
    attackerTeam: number,
  ) {
    const visited = new Set<number>();
    if (sourceEnemy) visited.add(sourceEnemy.id);
    this.pendingCrimsonChains.push({
      delay: 0.085,
      fromPos: originPoint.clone(),
      dmg: chainDmg,
      attackerId,
      attackerTeam,
      visited,
      hopsLeft: 4,
    });
  }

  private spawnShockwave(pos: THREE.Vector3, radius: number, color: THREE.Color) {
    if (this.shockwaves.length > 24) {
      const oldest = this.shockwaves.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
        (oldest.mesh.material as THREE.Material).dispose();
      }
    }
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.55,
      wireframe: true,
    });
    const mesh = new THREE.Mesh(this.shockGeo, mat);
    mesh.position.copy(pos);
    mesh.scale.setScalar(0.3);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, life: 0.34, maxLife: 0.34, maxRadius: radius });
  }

  private spawnPurpleFeetAura(feetPos: THREE.Vector3) {
    if (this.purpleAuras.length > 18) {
      const oldest = this.purpleAuras.shift();
      if (oldest) {
        this.scene.remove(oldest.group);
        (oldest.pool.material as THREE.Material).dispose();
        (oldest.pillar.material as THREE.Material).dispose();
        (oldest.ring.material as THREE.Material).dispose();
        for (const t of oldest.tendrils) {
          (t.material as THREE.Material).dispose();
        }
      }
    }
    const group = new THREE.Group();
    group.position.set(feetPos.x, feetPos.y + 0.025, feetPos.z);

    // 1. Dark abyssal shadow pool spreading beneath feet
    const poolMat = new THREE.MeshBasicMaterial({
      color: 0x0b0214,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const pool = new THREE.Mesh(this.auraPoolGeo, poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.015;
    pool.scale.setScalar(0.35);

    // 2. Ominous arcane ring slowly rotating on the ground
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x9333ea,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.auraRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.035;
    ring.scale.setScalar(0.45);

    // 3. Dark smoky miasma shroud rising from the floor
    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0x3b0764,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const pillar = new THREE.Mesh(this.auraPillarGeo, pillarMat);
    pillar.position.y = 0.1;
    pillar.scale.set(0.65, 0.12, 0.65);

    // 4. Six sinuous shadow-claw tendrils creeping upward out of the ground
    const tendrils: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const isDark = i % 2 === 0;
      const tMat = new THREE.MeshBasicMaterial({
        color: isDark ? 0x2e0249 : 0xa855f7,
        transparent: true,
        opacity: isDark ? 0.9 : 0.84,
        depthWrite: false,
      });
      const tendril = new THREE.Mesh(this.auraTendrilGeo, tMat);
      tendril.rotation.y = (i / 6) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      tendril.position.y = -0.3;
      tendril.scale.set(0.65, 0.1, 0.65);
      tendrils.push(tendril);
      group.add(tendril);
    }

    group.add(pool, ring, pillar);
    this.scene.add(group);
    this.purpleAuras.push({ group, pool, pillar, ring, tendrils, life: 0.85, maxLife: 0.85 });

    // Ground-creeping dark shadow & toxic purple miasma particles
    const voidPurple = new THREE.Color(0x4c1d95);
    const brightAmethyst = new THREE.Color(0xc084fc);
    for (let k = 0; k < 20; k++) {
      const ang = (k / 20) * Math.PI * 2 + Math.random() * 0.35;
      const isGroundCrawl = k < 12;
      const rad = isGroundCrawl ? 0.5 + Math.random() * 1.15 : 0.25 + Math.random() * 0.7;
      const pt = new THREE.Vector3(
        feetPos.x + Math.cos(ang) * rad,
        feetPos.y + (isGroundCrawl ? 0.06 + Math.random() * 0.18 : 0.25 + Math.random() * 0.55),
        feetPos.z + Math.sin(ang) * rad,
      );
      this.spawnParticles(pt, 1, k % 3 === 0 ? voidPurple : brightAmethyst, isGroundCrawl ? 3.2 : 5.4);
    }
  }

  private spawnParticles(pos: THREE.Vector3, count: number, color: THREE.Color, speed: number) {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.pos.copy(pos);
      p.vel.set(
        (Math.random() - 0.5) * 2,
        Math.random() * 1.4 + 0.2,
        (Math.random() - 0.5) * 2,
      ).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      p.maxLife = 0.25 + Math.random() * 0.35;
      p.life = p.maxLife;
      p.size = 0.65 + Math.random() * 0.9;
      p.color.copy(color);
      p.gravity = 12;
      spawned++;
    }
  }

  private applySplashDamage(
    center: THREE.Vector3,
    radius: number,
    baseDmg: number,
    special: WeaponDef['special'],
    attackerId = 0,
    attackerTeam = 1,
    blockByWalls = false,
  ) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.isDead || e.invulnTimer > 0) continue;
      if (!this.isHostile(attackerId, attackerTeam, e.id, e.team)) continue;
      _v3.set(e.pos.x, e.pos.y + e.rig.height * 0.5, e.pos.z);
      const dist = _v3.distanceTo(center);
      if (dist <= radius + e.rig.hitRadius) {
        const pushDir = _v4.copy(_v3).sub(center);
        const dirLen = pushDir.length();
        if (dirLen > 0.001) {
          pushDir.divideScalar(dirLen);
        } else {
          pushDir.set(0, 1, 0);
        }
        if (blockByWalls && dirLen > 0.2) {
          _raycaster.set(center, pushDir);
          _raycaster.far = dirLen;
          const wallBlock = _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
          if (wallBlock.length > 0 && wallBlock[0].distance < dirLen - 0.1) {
            continue;
          }
        }
        const falloff = Math.max(0.28, 1 - dist / (radius + 1.5));
        const dmg = Math.round(baseDmg * falloff);
        this.damageEnemy(e, dmg, false, _v3, pushDir, special, attackerId, attackerTeam);
        if (special === 'burn') {
          e.burnTimer = 3.0;
          e.burnOwnerId = attackerId;
          e.burnOwnerTeam = attackerTeam;
        }
      }
    }

    // Check splash damage against Player if attacker is hostile
    if (
      attackerId !== 0 &&
      this.playerRespawnTimer <= 0 &&
      this.playerInvulnTimer <= 0 &&
      this.isHostile(attackerId, attackerTeam, 0, 1)
    ) {
      _v3.set(this.playerPos.x, this.playerPos.y + 1.1, this.playerPos.z);
      const distP = _v3.distanceTo(center);
      if (distP <= radius + 0.8) {
        let blocked = false;
        if (blockByWalls && distP > 0.2) {
          _v4.copy(_v3).sub(center).divideScalar(distP);
          _raycaster.set(center, _v4);
          _raycaster.far = distP;
          const wallBlock = _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
          if (wallBlock.length > 0 && wallBlock[0].distance < distP - 0.1) {
            blocked = true;
          }
        }
        if (!blocked) {
          const falloff = Math.max(0.25, 1 - distP / (radius + 1.2));
          const dmgP = Math.max(4, Math.round(baseDmg * 0.55 * falloff));
          if (this.takePlayerDamage(dmgP, attackerId, attackerTeam, false, false, center)) {
            if (special === 'burn') {
              this.applyPlayerBurn(2.4, 10, attackerId, attackerTeam);
            }
          }
        }
      }
    }
  }

  private damageEnemy(
    enemy: EnemyEntity,
    amount: number,
    isCrit: boolean,
    hitPoint: THREE.Vector3,
    pushDir: THREE.Vector3,
    special: WeaponDef['special'],
    attackerId = 0,
    attackerTeam = 1,
    burnDpsOverride?: number,
  ) {
    if (enemy.isDead || enemy.hp <= 0 || enemy.invulnTimer > 0) return;

    enemy.lastAttackerId = attackerId;
    enemy.lastAttackerTeam = attackerTeam;
    enemy.lastDamagedAt = performance.now();

    const isPlayerWeaponHit = attackerId === 0 && !this.mpDamageWeaponOverride;
    if (isPlayerWeaponHit && this.bloodlustTimer > 0) {
      amount = Math.round(amount * 1.28);
    }
    if (isPlayerWeaponHit && this.cyanSpiritsBuffTimer > 0) {
      amount = Math.round(amount * 1.2);
    }
    if (isPlayerWeaponHit && this.phantomAmbushActive) {
      this.phantomAmbushActive = false;
      amount = Math.round(amount * 1.45);
      this.statusTip = '👻 光学迷彩奇襲：ダメージ+45%！';
      this.statusTipTimer = 1.2;
    }

    if (this.isMultiplayer) {
      if (attackerId !== 0 || !enemy.netId) return;

      // Optimistically detect frontal guard shield deflection on remote MP actors
      let blockedByRemoteGuard = false;
      if (enemy.netGuarding) {
        const dx = this.playerPos.x - enemy.pos.x;
        const dz = this.playerPos.z - enemy.pos.z;
        const len = Math.hypot(dx, dz);
        const ry = enemy.rig.root.rotation.y;
        const fwdX = Math.sin(ry);
        const fwdZ = Math.cos(ry);
        const dot = len < 0.35 ? 1.0 : (dx / len) * fwdX + (dz / len) * fwdZ;
        if (dot >= 0.2) {
          blockedByRemoteGuard = true;
        }
      }

      if (blockedByRemoteGuard) {
        soundEngine.playGuardBlock();
        this.spawnParticles(hitPoint, 8, new THREE.Color(0x38bdf8), 7);
      } else {
        enemy.hitFlashTimer = 0.1;
        _v4.copy(hitPoint).project(this.camera);
        if (_v4.z < 1) {
          const sx = _v4.x * 0.5 + 0.5;
          const sy = -_v4.y * 0.5 + 0.5;
          this.callbacks.onDamageNumber({
            id: this.nextDmgId++,
            value: amount,
            crit: isCrit,
            x: THREE.MathUtils.clamp(sx, 0.08, 0.92),
            y: THREE.MathUtils.clamp(sy, 0.08, 0.88),
            age: 0,
          });
        }
        this.hitmarkerKind = isCrit ? 'crit' : 'normal';
        this.hitmarkerTimer = 0.16;
        soundEngine.playHitmarker(isCrit, false);
        if (attackerId === 0 && this.bloodlustTimer > 0) {
          const leech = Math.max(1, Math.round(amount * 0.25));
          this.hp = Math.min(this.maxHp, this.hp + leech);
          this.healFlash = Math.max(this.healFlash, 0.24);
          this.mpHealAccumHp += leech;
        }
        if (special === 'crimson_lightning') {
          _v2.set(enemy.pos.x, enemy.pos.y + enemy.rig.height * 0.65, enemy.pos.z);
          this.spawnParticles(_v2, 8, new THREE.Color(0xdc2626), 6.5);
          this.spawnParticles(_v2, 5, new THREE.Color(0x0a0104), 5.0);
        }
        if (special === 'fatal_disaster') {
          enemy.fatalBombStacks = (enemy.fatalBombStacks ?? 0) + 1;
          this.attachFatalBombMarker(enemy);
          this.mpFatalBombCount += 1;
        }
      }

      const rolledSensDown =
        special === 'sens_down' || special === 'deadly_access'
          ? 4.5
          : special === 'prototype_spring' && Math.random() < 0.33
          ? 4.2
          : undefined;

      this.mpClient?.sendImmediate({
        type: 'combat:attack',
        targetId: enemy.netId,
        damage: amount,
        isHeadshot: isCrit,
        weaponId: this.mpDamageWeaponOverride || this.getActiveWeapon().id,
        special,
        pushX: pushDir.x,
        pushZ: pushDir.z,
        burnDps: special === 'burn' ? (burnDpsOverride ?? 18) : undefined,
        sensDownSec: rolledSensDown,
        atkWeakApplied: this.playerWeakTimer > 0,
        atkWeakFactor: this.playerWeakTimer > 0 ? this.playerWeakMult : undefined,
      });
      return;
    }

    enemy.hp -= amount;
    enemy.hitFlashTimer = 0.1;

    if (special === 'knockback' || special === 'lunge' || special === 'cyan_nova') {
      enemy.vel.x += pushDir.x * 7.5;
      enemy.vel.z += pushDir.z * 7.5;
    }

    if (special === 'cyan_nova') {
      const s = getStatusAilmentScale(enemy.armorBonuses, 'slow');
      if (s > 0) enemy.slowTimer = Math.max(enemy.slowTimer, 3.0 * s);
    }
    if (special === 'cyan_frost') {
      const s = getStatusAilmentScale(enemy.armorBonuses, 'slow');
      if (s > 0) enemy.slowTimer = Math.max(enemy.slowTimer, 2.4 * s);
    }
    if (special === 'cyan_echo') {
      const s = getStatusAilmentScale(enemy.armorBonuses, 'slow');
      if (s > 0) enemy.slowTimer = Math.max(enemy.slowTimer, 1.8 * s);
    }

    if (special === 'deadly_access') {
      const sSlow = getStatusAilmentScale(enemy.armorBonuses, 'slow');
      const sSens = getStatusAilmentScale(enemy.armorBonuses, 'sensDown');
      if (sSlow > 0) enemy.slowTimer = Math.max(enemy.slowTimer, 4.5 * sSlow);
      if (sSens > 0) enemy.sensDownTimer = Math.max(enemy.sensDownTimer, 4.5 * sSens);
      _v2.set(enemy.pos.x, enemy.pos.y + enemy.rig.height * 0.72, enemy.pos.z);
      this.spawnParticles(_v2, 6, new THREE.Color(0x2563eb), 5.0);
    }

    if (special === 'fatal_disaster') {
      enemy.fatalBombStacks = (enemy.fatalBombStacks ?? 0) + 1;
      enemy.fatalBombDmg = Math.max(
        150,
        Math.round(230 * this.armorBonuses.damageMult * (this.overdriveTimer > 0 ? 1.35 : 1.0)),
      );
      this.attachFatalBombMarker(enemy);
      _v2.set(enemy.pos.x, enemy.pos.y + enemy.rig.height * 0.65, enemy.pos.z);
      this.spawnParticles(_v2, 7, new THREE.Color(0x2563eb), 5.5);
    }

    if (special === 'prototype_spring' && Math.random() < 0.33) {
      const s = getStatusAilmentScale(enemy.armorBonuses, 'sensDown');
      if (s > 0) enemy.sensDownTimer = Math.max(enemy.sensDownTimer, 4.2 * s);
      _v2.set(enemy.pos.x, enemy.pos.y + enemy.rig.height * 0.85, enemy.pos.z);
      this.spawnParticles(_v2, 8, new THREE.Color(0x7b68ee), 5);
    }

    if (special === 'crimson_lightning') {
      const attackerHasSakuraSet =
        attackerId === 0 && this.getWeaponSetBonuses().sakuraResist;
      const rawScale = getStatusAilmentScale(enemy.armorBonuses, 'electrify');
      const effScale = attackerHasSakuraSet ? Math.max(0.5, rawScale) : rawScale;
      if (effScale > 0) {
        const electrifyDur = Math.max(0.2, 4.0 * effScale);
        enemy.electrifiedWeaponId = enemy.weapon.id;
        enemy.electrifiedTimer = Math.max(enemy.electrifiedTimer, electrifyDur);
        enemy.isWindingUp = false;
        enemy.burstLeft = 0;
        if (enemy.rig.telegraphLine) enemy.rig.telegraphLine.visible = false;
        _v2.set(enemy.pos.x, enemy.pos.y + enemy.rig.height * 0.65, enemy.pos.z);
        this.spawnParticles(_v2, 8, new THREE.Color(0xdc2626), 6.5);
        this.spawnParticles(_v2, 5, new THREE.Color(0x0a0104), 5.0);
      }
    }

    if (special === 'burn') {
      const s = getStatusAilmentScale(enemy.armorBonuses, 'burn');
      if (s > 0) {
        const rawDur = burnDpsOverride && burnDpsOverride > 20 ? 3.5 : 2.6;
        enemy.burnTimer = Math.max(enemy.burnTimer, rawDur * s);
        enemy.burnDps = Math.max(1, (burnDpsOverride ?? 18) * s);
        enemy.burnOwnerId = attackerId;
        enemy.burnOwnerTeam = attackerTeam;
      }
    }

    if (special === 'slow_bleed') {
      const sSlow = getStatusAilmentScale(enemy.armorBonuses, 'slow');
      const sBleed = getStatusAilmentScale(enemy.armorBonuses, 'bleed');
      if (sSlow > 0) enemy.slowTimer = Math.max(enemy.slowTimer, 3.8 * sSlow);
      if (sBleed > 0) {
        enemy.bleedTimer = Math.max(enemy.bleedTimer, 4.0 * sBleed);
        enemy.bleedDps = Math.max(1, 26 * sBleed);
        enemy.bleedOwnerId = attackerId;
        enemy.bleedOwnerTeam = attackerTeam;
      }
      _v2.set(enemy.pos.x, enemy.pos.y + enemy.rig.height * 0.6, enemy.pos.z);
      this.spawnParticles(_v2, 7, new THREE.Color(0xe11d48), 5);
    }

    if (special === 'prototype_dlxxxvi') {
      const s = getStatusAilmentScale(enemy.armorBonuses, 'slow');
      if (s > 0) enemy.slowTimer = Math.max(enemy.slowTimer, 4.2 * s);
      _v2.set(enemy.pos.x, enemy.pos.y + enemy.rig.height * 0.6, enemy.pos.z);
      this.spawnParticles(_v2, 7, new THREE.Color(0x7b68ee), 5);
    }

    if (special === 'blind_nojump') {
      const sBlind = getStatusAilmentScale(enemy.armorBonuses, 'blind');
      const sNoJump = getStatusAilmentScale(enemy.armorBonuses, 'noJump');
      if (sBlind > 0) enemy.blindTimer = Math.max(enemy.blindTimer, 3.0 * sBlind);
      if (sNoJump > 0) enemy.noJumpTimer = Math.max(enemy.noJumpTimer, 4.5 * sNoJump);
      _v2.set(enemy.pos.x, enemy.pos.y + enemy.rig.height * 0.85, enemy.pos.z);
      this.spawnParticles(_v2, 7, new THREE.Color(0xdc2626), 4.5);
    }

    const killed = enemy.hp <= 0;

    if (attackerId === 0) {
      // Project hitPoint to screen coordinates for floating damage indicator
      _v4.copy(hitPoint).project(this.camera);
      if (_v4.z < 1) {
        const sx = _v4.x * 0.5 + 0.5;
        const sy = -_v4.y * 0.5 + 0.5;
        this.callbacks.onDamageNumber({
          id: this.nextDmgId++,
          value: amount,
          crit: isCrit,
          x: THREE.MathUtils.clamp(sx, 0.08, 0.92),
          y: THREE.MathUtils.clamp(sy, 0.08, 0.88),
          age: 0,
        });
      }

      this.hitmarkerKind = killed ? 'kill' : isCrit ? 'crit' : 'normal';
      this.hitmarkerTimer = 0.16;
      soundEngine.playHitmarker(isCrit, killed);
      if (this.bloodlustTimer > 0) {
        const leech = Math.max(1, Math.round(amount * 0.25));
        this.hp = Math.min(this.maxHp, this.hp + leech);
        this.healFlash = Math.max(this.healFlash, 0.24);
      }

      if (this.getWeaponSetBonuses().fatalError && this.fatalErrorProcCooldown <= 0) {
        const heldRank = this.getActiveWeapon().rank;
        if (enemy.weapon.rank > heldRank) {
          this.fatalErrorProcCooldown = 0.16;
          const hpHeal = Math.max(20, Math.round(this.maxHp * 0.24));
          const shHeal = Math.max(18, Math.round(this.maxShield * 0.36));
          this.hp = Math.min(this.maxHp, this.hp + hpHeal);
          this.shield = Math.min(this.maxShield, this.shield + shHeal);
          this.fatalDamageCutTimer = Math.max(this.fatalDamageCutTimer, 4.5);
          this.healFlash = Math.max(this.healFlash, 0.36);
          this.statusTip = `致命的なエラー発動：HP+${hpHeal} / 盾+${shHeal} & ダメージカットシールド(4.5s)`;
          this.statusTipTimer = 1.6;
        }
      }
    }

    if (killed) {
      this.handleEnemyKilled(enemy, attackerId, attackerTeam, isCrit);
    }
  }

  private handleEnemyKilled(
    enemy: EnemyEntity,
    attackerId = 0,
    attackerTeam = 1,
    isCrit = false,
  ) {
    if (enemy.isDead) return;

    const deathPos = new THREE.Vector3(
      enemy.pos.x,
      enemy.pos.y + enemy.rig.height * 0.5,
      enemy.pos.z,
    );
    this.spawnParticles(deathPos, 18, new THREE.Color(0xf59e0b), 9.5);

    const isTimedMatch = this.activeGameMode !== 'wave';
    const basePts = isTimedMatch
      ? 100 + (isCrit ? 25 : 0)
      : enemy.archetype === 'juggernaut'
      ? 350
      : enemy.archetype === 'sniper'
      ? 200
      : enemy.archetype === 'trooper'
      ? 140
      : 100;

    // Award killer points
    if (attackerId === 0) {
      this.kills += 1;
      this.combo += 1;
      this.comboTimer = 4.2;
      let pts = isTimedMatch
        ? basePts + Math.min(this.combo - 1, 5) * 15
        : Math.round(basePts * (1 + Math.min(this.combo, 10) * 0.1));
      if (this.activeGameMode === 'free_for_all' && this.getActiveWeapon().special === 'naginata_curse') {
        pts = Math.round(pts * 1.2);
      }
      this.score += pts;
      if (this.activeGameMode === 'team_5v5') {
        this.team1Score += pts;
      }
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.024);

      if (this.getWeaponSetBonuses().cyanSpirits) {
        this.hp = Math.min(this.maxHp, this.hp + 30);
        this.shield = Math.min(this.maxShield, this.shield + 50);
        this.healFlash = Math.max(this.healFlash, 0.35);
        this.cyanSpiritsBuffTimer = 6.0;
        this.statusTip = '《シアン・スピリッツ》蒼精覚醒：HP+30 / シールド+50 & 速度+25% / 攻撃+20% (6s)';
        this.statusTipTimer = 1.8;
      }

      if (this.getActiveWeapon().special === 'kill_stealth') {
        this.playerStealthTimer = 3.0;
        soundEngine.playCloak();
        this.statusTip = 'バードストライク：ステルス透明化 (3.0s)';
        this.statusTipTimer = 1.6;
        for (const b of this.enemies) {
          b.isWindingUp = false;
          b.burstLeft = 0;
          if (b.rig.telegraphLine) b.rig.telegraphLine.visible = false;
        }
      }
    } else {
      const killerBot = this.enemies.find((b) => b.id === attackerId);
      if (killerBot) {
        const botPts =
          this.activeGameMode === 'free_for_all' && killerBot.weapon.special === 'naginata_curse'
            ? Math.round(basePts * 1.2)
            : basePts;
        killerBot.kills += 1;
        killerBot.score += botPts;
        if (this.activeGameMode === 'team_5v5') {
          if (attackerTeam === 1) this.team1Score += botPts;
          else if (attackerTeam === 2) this.team2Score += botPts;
        }
      }
    }

    if (isTimedMatch) {
      // Mark bot dead and schedule respawn in 2.6s
      enemy.deaths += 1;
      enemy.isDead = true;
      enemy.respawnTimer = 2.6;
      enemy.isWindingUp = false;
      enemy.burnTimer = 0;
      enemy.bleedTimer = 0;
      enemy.slowTimer = 0;
      enemy.stunTimer = 0;
      enemy.blindTimer = 0;
      enemy.softBlindTimer = 0;
      enemy.noJumpTimer = 0;
      enemy.sensDownTimer = 0;
      enemy.atkWeakTimer = 0;
      enemy.atkWeakMult = 1;
      enemy.electrifiedTimer = 0;
      enemy.electrifiedWeaponId = null;
      enemy.fatalBombStacks = 0;
      if (enemy.fatalBombMarker) enemy.fatalBombMarker.visible = false;
      enemy.rig.root.visible = false;
      if (enemy.rig.telegraphLine) enemy.rig.telegraphLine.visible = false;
    } else {
      const idx = this.enemies.indexOf(enemy);
      if (idx !== -1) this.enemies.splice(idx, 1);
      this.scene.remove(enemy.rig.root);
      enemy.rig.dispose();

      // Check wave completion
      if (this.enemies.length === 0 && this.pendingSpawns.length === 0) {
        soundEngine.playWaveClear();
        this.betweenWaveTimer = 3.2;
        this.waveBanner = `WAVE ${this.wave} クリア！ 次のウェーブ準備中...`;
        this.waveBannerTimer = 3.0;
        this.shield = Math.min(this.maxShield, this.shield + 25);
      }
    }
  }

  private buildFirstPersonGuardShield() {
    const group = new THREE.Group();

    // Translucent curved arc facing forward (-Z in camera space)
    const panelGeo = new THREE.CylinderGeometry(
      0.72,
      0.72,
      0.66,
      18,
      1,
      true,
      -Math.PI * 0.28,
      Math.PI * 0.56,
    );
    const panelMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const panel = new THREE.Mesh(panelGeo, panelMat);
    panel.rotation.y = Math.PI;
    panel.position.set(0, -0.08, 0.06);

    const frameGeo = new THREE.CylinderGeometry(
      0.724,
      0.724,
      0.665,
      12,
      2,
      true,
      -Math.PI * 0.28,
      Math.PI * 0.56,
    );
    const frameMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      wireframe: true,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.rotation.y = Math.PI;
    frame.position.copy(panel.position);

    group.add(panel, frame);
    group.visible = false;
    this.camera.add(group);
    this.guardShieldGroup = group;
    this.guardPanelMat = panelMat;
    this.guardFrameMat = frameMat;
  }

  private tryGuard() {
    if (this.phase !== 'playing' || this.playerRespawnTimer > 0) return;
    if (this.guardTimer > 0 || this.guardCooldown > 0) return;
    soundEngine.unlock();
    this.guardTimer = 1.5 + (this.getWeaponSetBonuses().prototypeResonance ? 1.0 : 0);
    this.guardBlockedCount = 0;
    this.guardBlockFlash = 0.45;
    this.weaponChargeTime = 0;
    this.wasFiringHeld = false;
    this.deadlyAccessAutoFiring = false;
    this.grappleTimer = 0;
    this.grappleExtendTimer = 0;
    this.grappleTargetEnemy = null;
    this.stopContinuousPrototypeLaser();
    soundEngine.playGuardStart();
    if (this.guardShieldGroup) {
      this.guardShieldGroup.visible = true;
    }
    if (this.isMultiplayer && this.mpClient) {
      this.mpClient.sendImmediate({ type: 'player:guard' });
    }
    this.pushHudSnapshot();
  }

  private onFrontalGuardBlocked(attackerPos?: THREE.Vector3, blockedAmount = 0, attackerId = -1) {
    this.guardTimer = Math.min(12.0, this.guardTimer + 0.5);
    this.guardBlockedCount += 1;
    this.guardBlockFlash = 1.0;
    this.cameraShake = Math.min(0.12, this.cameraShake + 0.03);
    soundEngine.playGuardBlock();

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const sparkPos = _v1.set(
      this.playerPos.x + fwdX * 1.15,
      this.playerPos.y + 1.32,
      this.playerPos.z + fwdZ * 1.15,
    );
    if (attackerPos) {
      _v2.copy(attackerPos).sub(this.playerPos);
      _v2.y = 0;
      if (_v2.lengthSq() > 0.01) {
        _v2.normalize();
        sparkPos.set(
          this.playerPos.x + _v2.x * 1.1,
          this.playerPos.y + 1.32,
          this.playerPos.z + _v2.z * 1.1,
        );
      }
    }
    this.spawnParticles(sparkPos, 9, new THREE.Color(0x38bdf8), 7.5);

    if (
      !this.isMultiplayer &&
      this.getWeaponSetBonuses().prototypeResonance &&
      blockedAmount > 0 &&
      attackerId > 0
    ) {
      const attackerBot = this.enemies.find((b) => b.id === attackerId && !b.isDead);
      if (attackerBot) {
        const reflectDmg = Math.max(1, Math.round(blockedAmount));
        const targetPt = new THREE.Vector3(
          attackerBot.pos.x,
          attackerBot.pos.y + attackerBot.rig.height * 0.55,
          attackerBot.pos.z,
        );
        const reflectDir = targetPt.clone().sub(sparkPos).normalize();
        this.spawnTracer(sparkPos, targetPt, new THREE.Color(0x7b68ee), 0.16, 1.45);
        this.spawnParticles(targetPt, 8, new THREE.Color(0x7b68ee), 6.5);
        this.damageEnemy(attackerBot, reflectDmg, false, targetPt, reflectDir, 'none', 0, 1);
        this.statusTip = `🛡️ プロトタイプ反射：${reflectDmg} ダメージ返還！`;
        this.statusTipTimer = 1.1;
      }
    }
  }

  private tickGuardTimers(dt: number) {
    if (this.guardBlockFlash > 0) {
      this.guardBlockFlash = Math.max(0, this.guardBlockFlash - dt * 3.4);
    }
    if (this.guardTimer > 0) {
      this.guardTimer = Math.max(0, this.guardTimer - dt);
      if (this.guardTimer <= 0) {
        this.guardCooldown = 4.0;
        this.guardBlockedCount = 0;
      }
    } else if (this.guardCooldown > 0) {
      this.guardCooldown = Math.max(0, this.guardCooldown - dt);
    }

    if (this.guardShieldGroup) {
      const visible = this.phase === 'playing' && this.playerRespawnTimer <= 0 && this.guardTimer > 0;
      this.guardShieldGroup.visible = visible;
      if (visible && this.guardPanelMat && this.guardFrameMat) {
        const pulse = Math.sin(performance.now() * 0.012) * 0.025;
        this.guardPanelMat.opacity = 0.08 + pulse + this.guardBlockFlash * 0.22;
        this.guardFrameMat.opacity = 0.28 + pulse * 1.5 + this.guardBlockFlash * 0.52;
      }
    }
  }

  private takePlayerDamage(
    amount: number,
    attackerId = -1,
    attackerTeam = 2,
    isHeadshot = false,
    isBurnTick = false,
    attackerPos?: THREE.Vector3,
  ): boolean {
    if (this.phase !== 'playing' || this.playerRespawnTimer > 0 || this.playerInvulnTimer > 0) {
      return false;
    }

    // Active Frontal Guard: nullify incoming attacks from front arc & extend duration by +0.5s
    if (!isBurnTick && this.guardTimer > 0 && attackerPos) {
      const dx = attackerPos.x - this.playerPos.x;
      const dz = attackerPos.z - this.playerPos.z;
      const horizLen = Math.hypot(dx, dz);
      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const dot = horizLen < 0.35 ? 1.0 : (dx / horizLen) * fwdX + (dz / horizLen) * fwdZ;
      if (dot >= 0.2) {
        this.onFrontalGuardBlocked(attackerPos, amount, attackerId);
        return false;
      }
    }

    let finalAmount = amount;
    if (this.orbitShieldTimer > 0 && !isBurnTick) {
      finalAmount = Math.max(1, Math.round(finalAmount * (1 - this.orbitShieldDmgReduction)));
    }
    if (this.fatalDamageCutTimer > 0) {
      finalAmount = Math.max(1, Math.round(finalAmount * 0.6));
    }

    this.shieldRegenDelay = 3.6;
    if (attackerId > 0) {
      this.lastPlayerDamagerId = attackerId;
      this.lastPlayerDamagerTeam = attackerTeam;
      this.lastPlayerDamagerAt = performance.now();
    }
    if (isBurnTick) {
      this.damageFlash = Math.max(this.damageFlash, 0.25);
    } else {
      this.damageFlash = isHeadshot ? 0.78 : 0.55;
      this.cameraShake = Math.min(0.24, this.cameraShake + (isHeadshot ? 0.16 : 0.11));
      soundEngine.playDamage();
    }
    if (isHeadshot) {
      this.statusTip = '⚠ 頭部被弾！ (1.5x ダメージ)';
      this.statusTipTimer = 1.4;
    }

    let rem = finalAmount;
    if (this.shield > 0) {
      const absorb = Math.min(this.shield, rem);
      this.shield -= absorb;
      rem -= absorb;
    }
    this.hp = Math.max(0, this.hp - rem);
    if (this.hp <= 0) {
      const canDlxxxviRevive = this.isDlxxxviEquipped() && this.dlxxxviReviveCooldown <= 0;
      this.combo = 0;
      this.playerBurnTimer = 0;
      this.playerBurnTick = 0;
      this.playerSlowTimer = 0;
      this.playerBleedTimer = 0;
      this.playerBleedTick = 0;
      this.playerBlindTimer = 0;
      this.playerSoftBlindTimer = 0;
      this.playerNoJumpTimer = 0;
      this.playerSensDownTimer = 0;
      this.playerWeakTimer = 0;
      this.playerWeakMult = 1;
      this.cyanSpiritsBuffTimer = 0;
      this.sakuraAntiAssistTimer = 0;
      this.fatalDamageCutTimer = 0;
      this.deadlyAccessAutoFiring = false;
      this.grappleTimer = 0;
      this.grappleExtendTimer = 0;
      this.grappleTargetEnemy = null;
      this.guardTimer = 0;
      this.guardCooldown = 0;
      this.guardBlockFlash = 0;
      this.guardBlockedCount = 0;
      if (this.guardShieldGroup) this.guardShieldGroup.visible = false;
      this.clearPlayerElectrified();

      if (canDlxxxviRevive) {
        this.dlxxxviRevivePending = true;
        this.dlxxxviReviveCooldown = 44.0;
        this.playerRespawnTimer = 3.0;
        this.isScoped = false;
        this.mouseDownLeft = false;
        this.touchFireActive = false;
        this.weaponChargeTime = 0;
        this.wasFiringHeld = false;
        this.stopContinuousPrototypeLaser();
        const vm = this.viewModels[this.activeSlot];
        if (vm) vm.root.visible = false;
        this.spawnShockwave(this.playerPos, 4.5, new THREE.Color(0x7b68ee));
        this.spawnParticles(this.playerPos, 18, new THREE.Color(0x7b68ee), 8);
        this.spawnParticles(this.playerPos, 10, new THREE.Color(0xe2e8f0), 6);
        this.statusTip = 'プロトタイプ・DLXXXVI：相手への得点無効 · 3秒後にその場で復活！';
        this.statusTipTimer = 3.0;
        this.pushHudSnapshot();
        return true;
      }

      this.deaths += 1;

      // Credit killer bot if killed by one
      if (attackerId > 0) {
        const killerBot = this.enemies.find((b) => b.id === attackerId);
        if (killerBot) {
          killerBot.kills += 1;
          killerBot.score += 100;
          if (this.activeGameMode === 'team_5v5') {
            if (attackerTeam === 1) this.team1Score += 100;
            else if (attackerTeam === 2) this.team2Score += 100;
          }
        }
      }

      if (this.activeGameMode === 'wave') {
        this.unlockPointer();
        this.setPhase('gameover');
        this.callbacks.onGameOver(this.buildMatchResult('gameover'));
      } else {
        // Respawn in 2.5s for Team 5v5 and Free For All
        this.playerRespawnTimer = 2.5;
        this.isScoped = false;
        this.mouseDownLeft = false;
        this.touchFireActive = false;
        const vm = this.viewModels[this.activeSlot];
        if (vm) vm.root.visible = false;
        this.spawnParticles(this.playerPos, 16, new THREE.Color(0x38bdf8), 8);
        this.pushHudSnapshot();
      }
    }
    return true;
  }

  private handleSoloPlayerVoidFall() {
    if (this.phase !== 'playing' || this.playerRespawnTimer > 0) return;
    this.damageFlash = 0.85;
    this.cameraShake = 0.22;
    soundEngine.playDamage();
    this.combo = 0;
    this.playerBurnTimer = 0;
    this.playerBurnTick = 0;
    this.playerSlowTimer = 0;
    this.playerBleedTimer = 0;
    this.playerBleedTick = 0;
    this.playerBlindTimer = 0;
    this.playerSoftBlindTimer = 0;
    this.playerNoJumpTimer = 0;
    this.playerSensDownTimer = 0;
    this.playerWeakTimer = 0;
    this.playerWeakMult = 1;
    this.cyanSpiritsBuffTimer = 0;
    this.sakuraAntiAssistTimer = 0;
    this.fatalDamageCutTimer = 0;
    this.deadlyAccessAutoFiring = false;
    this.grappleTimer = 0;
    this.grappleExtendTimer = 0;
    this.grappleTargetEnemy = null;
    this.guardTimer = 0;
    this.guardCooldown = 0;
    this.guardBlockFlash = 0;
    this.guardBlockedCount = 0;
    if (this.guardShieldGroup) this.guardShieldGroup.visible = false;
    this.clearPlayerElectrified();
    this.isScoped = false;
    this.mouseDownLeft = false;
    this.touchFireActive = false;
    this.weaponChargeTime = 0;
    this.wasFiringHeld = false;
    this.stopContinuousPrototypeLaser();

    const canDlxxxviRevive = this.isDlxxxviEquipped() && this.dlxxxviReviveCooldown <= 0;
    if (canDlxxxviRevive) {
      this.dlxxxviRevivePending = true;
      this.dlxxxviVoidFallRevive = true;
      this.dlxxxviReviveCooldown = 44.0;
      this.playerRespawnTimer = 3.0;
      const vm = this.viewModels[this.activeSlot];
      if (vm) vm.root.visible = false;
      this.statusTip = 'プロトタイプ・DLXXXVI：奈落落下を無効化 · 3秒後に安全地点へ復活！';
      this.statusTipTimer = 3.0;
      this.pushHudSnapshot();
      return;
    }

    this.deaths += 1;
    if (this.lastPlayerDamagerId > 0 && performance.now() - this.lastPlayerDamagerAt < 6000) {
      const killerBot = this.enemies.find((b) => b.id === this.lastPlayerDamagerId);
      if (killerBot) {
        killerBot.kills += 1;
        killerBot.score += 100;
        if (this.activeGameMode === 'team_5v5') {
          if (this.lastPlayerDamagerTeam === 1) this.team1Score += 100;
          else if (this.lastPlayerDamagerTeam === 2) this.team2Score += 100;
        }
      }
    }

    if (this.activeGameMode === 'wave') {
      this.unlockPointer();
      this.setPhase('gameover');
      this.callbacks.onGameOver(this.buildMatchResult('gameover'));
    } else {
      this.playerRespawnTimer = 2.5;
      const vm = this.viewModels[this.activeSlot];
      if (vm) vm.root.visible = false;
      this.statusTip = '⚠ 奈落へ落下した！ リスポーン待機中...';
      this.statusTipTimer = 2.4;
      this.pushHudSnapshot();
    }
  }

  private orientationTimer: number | null = null;

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onOrientationChange);
    window.visualViewport?.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    const dom = this.renderer.domElement;
    dom.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onContextMenu = (e: MouseEvent) => e.preventDefault();

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private onOrientationChange = () => {
    this.onResize();
    if (this.orientationTimer !== null) {
      window.clearTimeout(this.orientationTimer);
    }
    this.orientationTimer = window.setTimeout(() => {
      this.orientationTimer = null;
      this.onResize();
    }, 150);
  };

  private onResize = () => {
    if (this.disposed) return;
    const vw = window.visualViewport?.width ?? window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const w = Math.max(1, this.container.clientWidth || vw);
    const h = Math.max(1, this.container.clientHeight || vh);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onBlur = () => {
    this.keys = {};
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.touchFireActive = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.fallbackDragLook = false;
    this.triggerReleased = true;
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.pointerLocked && this.phase === 'playing' && !this.shouldUseTouchControls()) {
      this.statusTip = 'クリックで照準ロック（Escで解除 / Tabで武器変更）';
      this.statusTipTimer = 3.5;
    }
    this.pushHudSnapshot();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.keys[e.code] = true;

    if (this.phase === 'playing') {
      if (e.code === 'Digit1') this.equipSlot(1);
      else if (e.code === 'Digit2') this.equipSlot(2);
      else if (e.code === 'Digit3') this.equipSlot(3);
      else if (e.code === 'Digit4') this.equipSlot(4);
      else if (e.code === 'Digit5') this.equipSlot(5);
      else if (e.code === 'Digit6') this.equipSlot(6);
      else if (e.code === 'KeyR') this.triggerReload();
      else if (e.code === 'KeyQ') this.triggerGadget(1);
      else if (e.code === 'KeyE') this.triggerGadget(2);
      else if (e.code === 'KeyF') this.tryGuard();
      else if (e.code === 'KeyX' && !e.repeat) this.triggerDetonateFatalBombs();
      else if (e.code === 'Space' && !e.repeat) this.jumpBufferTimer = 0.14;
      else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.tryDash();
      else if (e.code === 'Tab' || e.code === 'KeyB') {
        e.preventDefault();
        this.openArmory();
      } else if (e.code === 'KeyP') {
        this.pauseGame();
      }
    } else if (this.phase === 'armory') {
      if (e.code === 'Tab' || e.code === 'KeyB' || e.code === 'Escape') {
        e.preventDefault();
        this.closeArmoryAndResume();
      }
    } else if (this.phase === 'paused') {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        this.resumeGame();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private onWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing') return;
    const dir = e.deltaY > 0 ? 1 : -1;
    let next = this.activeSlot + dir;
    if (next < 1) next = 6;
    if (next > 6) next = 1;
    this.equipSlot(next as WeaponSlotId);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    if (this.shouldUseTouchControls()) return;
    soundEngine.unlock();
    if (!this.pointerLocked) {
      this.requestLock();
      this.fallbackDragLook = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
    if (e.button === 0) {
      this.mouseDownLeft = true;
      this.tryFire();
    } else if (e.button === 2) {
      this.mouseDownRight = true;
      this.isScoped = true;
      const w = this.getActiveWeapon();
      const vm = this.viewModels[this.activeSlot];
      if (vm && (w.slot === 6 || w.special === 'naginata_curse')) vm.root.visible = false;
      this.pushHudSnapshot();
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseDownLeft = false;
      this.triggerReleased = true;
      this.fallbackDragLook = false;
    } else if (e.button === 2) {
      this.mouseDownRight = false;
      this.isScoped = false;
      const vm = this.viewModels[this.activeSlot];
      if (vm && this.phase === 'playing') vm.root.visible = true;
      this.pushHudSnapshot();
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    if (Math.abs(e.movementX) > 0 || Math.abs(e.movementY) > 0) {
      this.recentLookTimer = 0.25;
    }
    const baseSens = 0.0022 * this.settings.lookSensitivity;
    const adsMult = this.isScoped ? this.settings.adsSensitivity : 1.0;
    const debuffSensMult =
      this.playerSensDownTimer > 0 ? 1 - (1 - 0.22) * this.getStatusScale('sensDown') : 1.0;
    const sens = baseSens * adsMult * this.getAimFrictionScale() * debuffSensMult;
    const ySign = this.settings.invertY ? -1 : 1;

    if (this.pointerLocked) {
      this.yaw -= e.movementX * sens;
      this.pitch -= e.movementY * sens * ySign;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.46, 1.46);
    } else if (this.fallbackDragLook) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.yaw -= dx * sens * 1.3;
      this.pitch -= dy * sens * 1.3 * ySign;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.46, 1.46);
    }
  };

  private tryDash() {
    if (this.dashCooldown > 0 || this.phase !== 'playing') return;
    this.dashCooldown = this.getWeaponSetBonuses().cyanSpirits ? 1.35 : 2.2;
    this.dashTimer = 0.16;

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let mx = 0;
    let mz = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) {
      mx += fwdX;
      mz += fwdZ;
    }
    if (this.keys['KeyS'] || this.keys['ArrowDown']) {
      mx -= fwdX;
      mz -= fwdZ;
    }
    if (this.keys['KeyD'] || this.keys['ArrowRight']) {
      mx += rightX;
      mz += rightZ;
    }
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) {
      mx -= rightX;
      mz -= rightZ;
    }
    if (Math.abs(this.touchMoveX) > 0.05 || Math.abs(this.touchMoveY) > 0.05) {
      mx += fwdX * this.touchMoveY + rightX * this.touchMoveX;
      mz += fwdZ * this.touchMoveY + rightZ * this.touchMoveX;
    }

    if (mx === 0 && mz === 0) {
      mx = fwdX;
      mz = fwdZ;
    }
    this.dashDir.set(mx, 0, mz).normalize();
    soundEngine.playSwitch();
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;

      // FPS counter
      this.fpsAccum += rawDt;
      this.fpsFrames++;
      if (this.fpsAccum >= 0.45) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }

      const dt = Math.min(rawDt, 0.05);
      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number) {
    // Title screen atmospheric orbit pan
    if (this.phase === 'title') {
      this.titleOrbitAngle += dt * 0.14;
      const r = 36;
      this.camera.position.set(
        Math.cos(this.titleOrbitAngle) * r,
        15.5 + Math.sin(this.titleOrbitAngle * 0.7) * 2.5,
        Math.sin(this.titleOrbitAngle) * r,
      );
      this.camera.lookAt(0, 2.2, 0);
      this.animateArenaProps(dt);
      return;
    }

    if (this.phase !== 'playing') {
      if (
        this.isMultiplayer &&
        (this.phase === 'paused' || this.phase === 'armory' || this.phase === 'shop')
      ) {
        if (this.playerStealthTimer > 0) this.playerStealthTimer = Math.max(0, this.playerStealthTimer - dt);
        if (this.playerBlindTimer > 0) this.playerBlindTimer = Math.max(0, this.playerBlindTimer - dt);
        if (this.playerSoftBlindTimer > 0) this.playerSoftBlindTimer = Math.max(0, this.playerSoftBlindTimer - dt);
        if (this.blinkSpeedTimer > 0) this.blinkSpeedTimer = Math.max(0, this.blinkSpeedTimer - dt);
        if (this.bloodlustTimer > 0) this.bloodlustTimer = Math.max(0, this.bloodlustTimer - dt);
        if (this.phantomSpeedTimer > 0) this.phantomSpeedTimer = Math.max(0, this.phantomSpeedTimer - dt);
        if (this.playerSlowTimer > 0) this.playerSlowTimer = Math.max(0, this.playerSlowTimer - dt);
        if (this.playerNoJumpTimer > 0) this.playerNoJumpTimer = Math.max(0, this.playerNoJumpTimer - dt);
        if (this.playerBleedTimer > 0) this.playerBleedTimer = Math.max(0, this.playerBleedTimer - dt);
        if (this.playerSensDownTimer > 0) this.playerSensDownTimer = Math.max(0, this.playerSensDownTimer - dt);
        if (this.playerWeakTimer > 0) {
          this.playerWeakTimer = Math.max(0, this.playerWeakTimer - dt);
          if (this.playerWeakTimer <= 0) this.playerWeakMult = 1;
        }
        if (this.cyanSpiritsBuffTimer > 0) {
          this.cyanSpiritsBuffTimer = Math.max(0, this.cyanSpiritsBuffTimer - dt);
        }
        if (this.sakuraAntiAssistTimer > 0) {
          this.sakuraAntiAssistTimer = Math.max(0, this.sakuraAntiAssistTimer - dt);
        }
        if (this.fatalDamageCutTimer > 0) {
          this.fatalDamageCutTimer = Math.max(0, this.fatalDamageCutTimer - dt);
        }
        if (this.fatalErrorProcCooldown > 0) {
          this.fatalErrorProcCooldown = Math.max(0, this.fatalErrorProcCooldown - dt);
        }
        if (this.dlxxxviReviveCooldown > 0 && this.playerRespawnTimer <= 0) {
          this.dlxxxviReviveCooldown = Math.max(0, this.dlxxxviReviveCooldown - dt);
        }
        if (this.playerInvulnTimer > 0) this.playerInvulnTimer = Math.max(0, this.playerInvulnTimer - dt);
        if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
        this.tickGuardTimers(dt);

        this.animateArenaProps(dt);
        this.updateGadgets(dt);
        this.updateEnemies(dt);
        this.updateProjectiles(dt);
        this.updateVortexes(dt);
        this.updateTracersAndShockwaves(dt);
        this.updateParticles(dt);

        this.mpStateTimer += dt;
        if (this.mpStateTimer >= 0.2) {
          this.mpStateTimer = 0;
          this.sendMpPlayerState();
        }
        this.hudThrottle += dt;
        if (this.hudThrottle >= 0.1) {
          this.hudThrottle = 0;
          this.pushHudSnapshot();
        }
      }
      return;
    }

    // 3-minute timer for Team 5v5 & Free For All
    if (this.activeGameMode !== 'wave') {
      this.matchTimeRemaining = Math.max(0, this.matchTimeRemaining - dt);
      if (!this.isMultiplayer && this.matchTimeRemaining <= 0) {
        this.finishTimedMatch();
        return;
      }
    }

    // Hitstop freeze frame for heavy impact feel
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    this.animateArenaProps(dt);

    // Handle Player respawn countdown vs live play
    if (this.playerRespawnTimer > 0) {
      this.stopContinuousPrototypeLaser();
      if (this.isMultiplayer) {
        this.playerRespawnTimer = Math.max(0.05, this.playerRespawnTimer - dt);
      } else {
        this.playerRespawnTimer -= dt;
        if (this.playerRespawnTimer <= 0) {
          this.respawnPlayer();
        }
      }
      this.assistCloseness = 0;
    } else {
      if (this.dlxxxviReviveCooldown > 0) {
        this.dlxxxviReviveCooldown = Math.max(0, this.dlxxxviReviveCooldown - dt);
      }
      if (this.blinkSpeedTimer > 0) this.blinkSpeedTimer = Math.max(0, this.blinkSpeedTimer - dt);
      if (this.bloodlustTimer > 0) this.bloodlustTimer = Math.max(0, this.bloodlustTimer - dt);
      if (this.phantomSpeedTimer > 0) this.phantomSpeedTimer = Math.max(0, this.phantomSpeedTimer - dt);
      if (this.playerInvulnTimer > 0) this.playerInvulnTimer = Math.max(0, this.playerInvulnTimer - dt);
      if (this.recentLookTimer > 0) this.recentLookTimer = Math.max(0, this.recentLookTimer - dt);
      this.updateAimAssist(dt);
      this.updatePlayer(dt);
      this.updateWeapons(dt);
    }

    if (this.isMultiplayer) {
      this.mpStateTimer += dt;
      if (this.mpStateTimer >= 0.05) {
        this.mpStateTimer = 0;
        this.sendMpPlayerState();
      }
      this.mpHealTimer += dt;
      if (this.mpHealTimer >= 0.25) {
        this.mpHealTimer = 0;
        if (this.mpHealAccumHp > 0.4 || this.mpHealAccumShield > 0.4) {
          this.mpClient?.sendImmediate({
            type: 'player:heal',
            hpDelta: this.mpHealAccumHp,
            shieldDelta: this.mpHealAccumShield,
          });
          this.mpHealAccumHp = 0;
          this.mpHealAccumShield = 0;
        }
      }
    }

    if (this.activeGameMode === 'wave' && !this.isMultiplayer) {
      this.updateWaveSpawning(dt);
    }
    this.updateGadgets(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateVortexes(dt);
    this.updateTracersAndShockwaves(dt);
    this.updateParticles(dt);
    this.updatePickups(dt);

    // Decay HUD feedback timers
    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer -= dt;
      if (this.hitmarkerTimer <= 0) this.hitmarkerKind = 'none';
    }
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 1.9);
    if (this.healFlash > 0) this.healFlash = Math.max(0, this.healFlash - dt * 1.9);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer -= dt;
      if (this.waveBannerTimer <= 0) this.waveBanner = null;
    }
    if (this.statusTipTimer > 0) {
      this.statusTipTimer -= dt;
      if (this.statusTipTimer <= 0) this.statusTip = null;
    }

    // Throttled HUD snapshot push (~20Hz)
    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.05) {
      this.hudThrottle = 0;
      this.pushHudSnapshot();
    }
  }

  private respawnPlayer() {
    const isSelfRevive = this.dlxxxviRevivePending;
    const wasVoidRevive = this.dlxxxviVoidFallRevive;
    this.dlxxxviRevivePending = false;
    this.dlxxxviVoidFallRevive = false;
    this.mpVoidFallSent = false;
    this.playerRespawnTimer = 0;
    this.playerInvulnTimer = isSelfRevive ? 3.0 : 1.6;
    if (!isSelfRevive || wasVoidRevive) {
      const sp = this.pickSafeSpawnPoint(1, 0);
      this.playerPos.copy(sp);
    }
    this.playerVel.set(0, 0, 0);
    this.hp = this.maxHp;
    this.shield = this.maxShield;
    this.dashCooldown = 0;
    this.guardTimer = 0;
    this.guardCooldown = 0;
    this.guardBlockFlash = 0;
    this.guardBlockedCount = 0;
    if (this.guardShieldGroup) this.guardShieldGroup.visible = false;
    this.playerStealthTimer = 0;
    this.playerBlindTimer = 0;
    this.playerSoftBlindTimer = 0;
    this.airJumpsLeft = this.armorBonuses.doubleJump ? 1 : 0;
    this.blinkSpeedTimer = 0;
    this.bloodlustTimer = 0;
    this.phantomSpeedTimer = 0;
    this.phantomAmbushActive = false;
    this.playerSlowTimer = 0;
    this.playerBleedTimer = 0;
    this.playerBleedTick = 0;
    this.playerNoJumpTimer = 0;
    this.playerSensDownTimer = 0;
    this.playerWeakTimer = 0;
    this.playerWeakMult = 1;
    this.cyanSpiritsBuffTimer = 0;
    this.sakuraAntiAssistTimer = 0;
    this.fatalDamageCutTimer = 0;
    this.deadlyAccessAutoFiring = false;
    this.grappleTimer = 0;
    this.grappleExtendTimer = 0;
    this.grappleTargetEnemy = null;
    this.clearPlayerElectrified();
    this.slotFireCooldowns = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
    this.crowDashTimer = 0;
    this.crowDashPulseTimer = 0;
    this.weaponChargeTime = 0;
    this.wasFiringHeld = false;
    this.stopContinuousPrototypeLaser();
    this.playerBurnTimer = 0;
    this.playerBurnTick = 0;
    this.orbitShieldTimer = 0;
    this.overdriveTimer = 0;
    if (this.orbitShieldGroup) this.orbitShieldGroup.visible = false;
    ([1, 2, 3, 4, 5, 6] as WeaponSlotId[]).forEach((slot) => {
      const st = this.slotStates[slot];
      st.ammo = st.maxAmmo;
      st.reloading = false;
      st.reloadProgress = 0;
    });
    const vm = this.viewModels[this.activeSlot];
    if (vm && this.phase === 'playing') vm.root.visible = true;
    soundEngine.playPickup();
    this.healFlash = 0.35;
    if (isSelfRevive) {
      this.spawnShockwave(this.playerPos, 5.2, new THREE.Color(0x7b68ee));
      this.spawnParticles(this.playerPos, 20, new THREE.Color(0x7b68ee), 8.5);
      this.spawnParticles(this.playerPos, 12, new THREE.Color(0xe2e8f0), 6.5);
      this.statusTip = 'プロトタイプ・DLXXXVI：その場に復活完了！3秒無敵 (CT 44s)';
      this.statusTipTimer = 2.6;
    }
    this.pushHudSnapshot();
  }

  private buildScoreboard(): { entries: ScoreboardEntry[]; playerRank: number } {
    const activeW = this.getActiveWeapon();
    const entries: ScoreboardEntry[] = [
      {
        id: this.isMultiplayer ? this.localPlayerId : 0,
        name: this.isMultiplayer ? this.localPlayerName : 'あなた (PLAYER)',
        team: this.localPlayerTeam,
        isPlayer: true,
        isBot: false,
        kills: this.kills,
        deaths: this.deaths,
        score: this.score,
        weaponName: activeW.jpName,
        isDead: this.playerRespawnTimer > 0,
      },
      ...this.enemies.map((e) => ({
        id: e.netId ?? e.id,
        name: e.name,
        team: e.team,
        isPlayer: false,
        isBot: this.isMultiplayer ? !e.isRemotePlayer : true,
        kills: e.kills,
        deaths: e.deaths,
        score: e.score,
        weaponName: e.weapon.jpName,
        isDead: e.isDead,
      })),
    ];

    entries.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.kills !== a.kills) return b.kills - a.kills;
      return a.deaths - b.deaths;
    });

    const playerRank = entries.findIndex((e) => e.isPlayer) + 1;
    return { entries, playerRank };
  }

  private buildMatchResult(outcome: MatchResultStats['outcome']): MatchResultStats {
    const { entries, playerRank } = this.buildScoreboard();
    return {
      gameMode: this.activeGameMode,
      stageId: this.arena?.stageId ?? this.settings.stageId ?? 'standard',
      isMultiplayer: this.isMultiplayer,
      roomCode: this.isMultiplayer ? this.mpRoomCode : undefined,
      localTeam: this.localPlayerTeam,
      wave: this.wave,
      score: this.score,
      kills: this.kills,
      deaths: this.deaths,
      playerRank,
      team1Score: this.team1Score,
      team2Score: this.team2Score,
      outcome,
      scoreboard: entries,
      duelBotLevel: this.duelInfo?.botLevel,
      duelMimicStyle: this.duelInfo?.mimicStyle,
    };
  }

  private finishTimedMatch() {
    this.unlockPointer();
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.touchFireActive = false;
    this.isScoped = false;

    const { playerRank } = this.buildScoreboard();
    let outcome: MatchResultStats['outcome'] = 'victory';
    if (this.activeGameMode === 'team_5v5' || this.activeGameMode === 'duel') {
      if (this.team1Score > this.team2Score) outcome = 'victory';
      else if (this.team1Score < this.team2Score) outcome = 'defeat';
      else outcome = 'draw';
    } else {
      outcome = playerRank === 1 ? 'victory' : 'defeat';
    }

    soundEngine.playWaveClear();
    this.setPhase('gameover');
    this.callbacks.onGameOver(this.buildMatchResult(outcome));
  }

  private animateArenaProps(dt: number) {
    const t = performance.now() * 0.002;
    for (let i = 0; i < this.arena.jumpPads.length; i++) {
      const jp = this.arena.jumpPads[i];
      jp.ringMesh.position.y = 0.28 + Math.sin(t * 2.2 + i) * 0.08;
    }
    for (let i = 0; i < this.pickups.length; i++) {
      const pk = this.pickups[i];
      if (pk.mesh.visible) {
        pk.mesh.rotation.y += dt * 1.8;
        pk.mesh.position.y = pk.pos.y + Math.sin(t * 1.8 + i) * 0.14;
      }
    }
  }

  private updateAimAssist(dt: number) {
    const activeW = this.getActiveWeapon();
    const isStrongSniperAssist =
      activeW.special === 'checkmate' || activeW.special === 'prototype_dlxxxvi';
    const isCrowNightmare = activeW.special === 'atk_weaken_33';
    const isSakuraAssist =
      activeW.archetype === 'kurozakura_saisei' || activeW.archetype === 'kakuzakura_hakai';
    const isCyanAssist = activeW.special === 'cyan_echo';
    const hasBuiltinAssist = isStrongSniperAssist || isCrowNightmare || isSakuraAssist || isCyanAssist;
    if (!this.settings.aimAssist && !hasBuiltinAssist) {
      this.assistCloseness = 0;
      this.assistTargetReduced = false;
      return;
    }

    // Eye origin & current view forward from yaw/pitch
    _v1.set(this.playerPos.x, this.playerPos.y + 1.65, this.playerPos.z);
    const cosP = Math.cos(this.pitch);
    _v2.set(-Math.sin(this.yaw) * cosP, Math.sin(this.pitch), -Math.cos(this.yaw) * cosP).normalize();

    const isNaginataSniper = activeW.special === 'naginata_curse';
    const maxDist = isStrongSniperAssist
      ? 185
      : isNaginataSniper
      ? 175
      : isCrowNightmare
      ? 115
      : isSakuraAssist || isCyanAssist
      ? activeW.archetype === 'kurozakura_saisei' || isCyanAssist
        ? 125
        : 85
      : Math.min(Math.max(activeW.range, 32), 110);
    const maxAngle = isStrongSniperAssist
      ? this.isScoped
        ? 0.24
        : 0.34
      : isCrowNightmare
      ? this.isScoped
        ? 0.22
        : 0.31
      : isSakuraAssist || isCyanAssist
      ? this.isScoped
        ? 0.18
        : 0.25
      : this.isScoped
      ? 0.14
      : 0.22;
    const minDot = Math.cos(maxAngle);
    const aimHeightRatio = isStrongSniperAssist ? 0.74 : isCrowNightmare ? 0.68 : isSakuraAssist || isCyanAssist ? 0.66 : 0.62;

    let bestDot = minDot;
    let hasTarget = false;
    let bestTarget: EnemyEntity | null = null;

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.isDead || e.invulnTimer > 0 || e.netAntiAimAssist || !this.isHostile(0, 1, e.id, e.team)) continue;

      // Aim toward upper torso (higher lock-on for Checkmate, DLXXXVI & Crow Nightmare)
      _v3.set(e.pos.x, e.pos.y + e.rig.height * aimHeightRatio, e.pos.z);
      _dir.copy(_v3).sub(_v1);
      const dist = _dir.length();
      if (dist < 1.4 || dist > maxDist) continue;
      _dir.divideScalar(dist);

      const dot = _dir.dot(_v2);
      if (dot <= bestDot) continue;

      // Ignore targets occluded by walls
      _raycaster.set(_v1, _dir);
      _raycaster.far = dist - 0.35;
      if (_raycaster.intersectObjects(this.arena.obstacleMeshes, false).length > 0) continue;

      bestDot = dot;
      _v4.copy(_v3);
      hasTarget = true;
      bestTarget = e;
    }

    if (!hasTarget) {
      this.assistCloseness = THREE.MathUtils.damp(this.assistCloseness, 0, 16, dt);
      this.assistTargetReduced = false;
      return;
    }

    this.assistTargetReduced = Boolean(bestTarget?.netCrowAssistReduce);
    const angle = Math.acos(THREE.MathUtils.clamp(bestDot, -1, 1));
    const closeness = THREE.MathUtils.clamp(1 - angle / maxAngle, 0, 1);
    this.assistCloseness = THREE.MathUtils.damp(this.assistCloseness, closeness, 16, dt);

    // Actively assist during normal combat engagement
    const isEngaging =
      hasBuiltinAssist ||
      this.recentLookTimer > 0 ||
      this.mouseDownLeft ||
      this.touchFireActive ||
      this.isScoped ||
      Math.hypot(this.playerVel.x, this.playerVel.z) > 0.8;

    if (isEngaging && angle > 0.002) {
      const dx = _v4.x - _v1.x;
      const dy = _v4.y - _v1.y;
      const dz = _v4.z - _v1.z;
      const desiredYaw = Math.atan2(-dx, -dz);
      const desiredPitch = Math.atan2(dy, Math.hypot(dx, dz));

      let yawDiff = desiredYaw - this.yaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      const pitchDiff = desiredPitch - this.pitch;

      const crowReduceMult = this.assistTargetReduced ? 0.2 : 1.0;
      const strength = isStrongSniperAssist
        ? Math.max(1.15, this.settings.aimAssistStrength * 1.65)
        : isCrowNightmare
        ? Math.max(1.05, this.settings.aimAssistStrength * 1.45)
        : isSakuraAssist || isCyanAssist
        ? Math.max(0.95, this.settings.aimAssistStrength * 1.25)
        : this.settings.aimAssistStrength;
      const curve = closeness * (1.35 - closeness * 0.35);
      const maxYawStep = (isStrongSniperAssist ? 1.65 : isCrowNightmare ? 1.35 : isSakuraAssist || isCyanAssist ? 1.12 : 0.65) * strength * crowReduceMult * dt;
      const maxPitchStep = (isStrongSniperAssist ? 1.2 : isCrowNightmare ? 1.0 : isSakuraAssist || isCyanAssist ? 0.82 : 0.45) * strength * crowReduceMult * dt;
      const yawRate = isStrongSniperAssist ? 13.5 : isCrowNightmare ? 11.2 : isSakuraAssist || isCyanAssist ? 9.4 : 7.5;
      const pitchRate = isStrongSniperAssist ? 11.5 : isCrowNightmare ? 9.2 : isSakuraAssist || isCyanAssist ? 7.6 : 6.2;

      this.yaw += THREE.MathUtils.clamp(
        yawDiff * Math.min(1, dt * yawRate * strength * curve) * crowReduceMult,
        -maxYawStep,
        maxYawStep,
      );
      this.pitch = THREE.MathUtils.clamp(
        this.pitch +
          THREE.MathUtils.clamp(
            pitchDiff * Math.min(1, dt * pitchRate * strength * curve) * crowReduceMult,
            -maxPitchStep,
            maxPitchStep,
          ),
        -1.46,
        1.46,
      );
    }
  }

  private updatePlayer(dt: number) {
    const activeW = this.getActiveWeapon();

    if (!this.isMultiplayer) {
      // Shield regen (authoritative on server in MP)
      if (this.shieldRegenDelay > 0) {
        this.shieldRegenDelay -= dt;
      } else if (this.shield < this.maxShield) {
        this.shield = Math.min(this.maxShield, this.shield + dt * 12);
      }

      // Player burn slip DoT
      if (this.playerBurnTimer > 0) {
        this.playerBurnTimer -= dt;
        this.playerBurnTick += dt;
        if (this.playerBurnTick >= 0.4) {
          this.playerBurnTick = 0;
          const burnDmg = Math.max(1, Math.round(this.playerBurnDps * 0.4));
          this.takePlayerDamage(burnDmg, this.playerBurnOwnerId, this.playerBurnOwnerTeam, false, true);
        }
      }
    }

    if (this.playerBleedTimer > 0) {
      this.playerBleedTimer = Math.max(0, this.playerBleedTimer - dt);
      if (!this.isMultiplayer) {
        this.playerBleedTick += dt;
        if (this.playerBleedTick >= 0.4) {
          this.playerBleedTick -= 0.4;
          const bleedDmg = Math.max(1, Math.round(this.playerBleedDps * 0.4));
          this.takePlayerDamage(bleedDmg, this.playerBleedOwnerId, this.playerBleedOwnerTeam, false, true);
        }
      }
    }

    if (this.playerStealthTimer > 0) {
      this.playerStealthTimer = Math.max(0, this.playerStealthTimer - dt);
    }
    if (this.playerBlindTimer > 0) {
      this.playerBlindTimer = Math.max(0, this.playerBlindTimer - dt);
    }
    if (this.playerSoftBlindTimer > 0) {
      this.playerSoftBlindTimer = Math.max(0, this.playerSoftBlindTimer - dt);
    }
    if (this.playerSlowTimer > 0) {
      this.playerSlowTimer = Math.max(0, this.playerSlowTimer - dt);
    }
    if (this.playerNoJumpTimer > 0) {
      this.playerNoJumpTimer = Math.max(0, this.playerNoJumpTimer - dt);
    }
    if (this.playerSensDownTimer > 0) {
      this.playerSensDownTimer = Math.max(0, this.playerSensDownTimer - dt);
    }
    if (this.playerWeakTimer > 0) {
      this.playerWeakTimer = Math.max(0, this.playerWeakTimer - dt);
      if (this.playerWeakTimer <= 0) this.playerWeakMult = 1;
    }
    if (this.cyanSpiritsBuffTimer > 0) {
      this.cyanSpiritsBuffTimer = Math.max(0, this.cyanSpiritsBuffTimer - dt);
    }
    if (this.sakuraAntiAssistTimer > 0) {
      this.sakuraAntiAssistTimer = Math.max(0, this.sakuraAntiAssistTimer - dt);
    }
    if (this.fatalDamageCutTimer > 0) {
      this.fatalDamageCutTimer = Math.max(0, this.fatalDamageCutTimer - dt);
    }
    if (this.fatalErrorProcCooldown > 0) {
      this.fatalErrorProcCooldown = Math.max(0, this.fatalErrorProcCooldown - dt);
    }
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.tickGuardTimers(dt);

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let moveX = 0;
    let moveZ = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) {
      moveX += fwdX;
      moveZ += fwdZ;
    }
    if (this.keys['KeyS'] || this.keys['ArrowDown']) {
      moveX -= fwdX;
      moveZ -= fwdZ;
    }
    if (this.keys['KeyD'] || this.keys['ArrowRight']) {
      moveX += rightX;
      moveZ += rightZ;
    }
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) {
      moveX -= rightX;
      moveZ -= rightZ;
    }
    if (Math.abs(this.touchMoveX) > 0.05 || Math.abs(this.touchMoveY) > 0.05) {
      moveX += fwdX * this.touchMoveY + rightX * this.touchMoveX;
      moveZ += fwdZ * this.touchMoveY + rightZ * this.touchMoveX;
    }

    const adsSpeedMult = this.isScoped
      ? activeW.special === 'shotgun_lifesteal'
        ? 0.36
        : 0.65
      : 1.0;
    const guardPenalty = this.getWeaponSetBonuses().fatalError ? 0.58 * 0.5 : 0.58;
    const guardSpeedMult = this.guardTimer > 0 ? 1 - guardPenalty : 1.0;
    const slowSpeedMult =
      this.playerSlowTimer > 0 ? 1 - (1 - 0.48) * this.getStatusScale('slow') : 1.0;
    const crowSpeedMult = this.cyanSpiritsBuffTimer > 0 ? 1.25 : 1.0;
    const gadgetSpeedMult =
      (this.blinkSpeedTimer > 0 ? 1.4 : 1.0) *
      (this.bloodlustTimer > 0 ? 1.28 : 1.0) *
      (this.phantomSpeedTimer > 0 ? 1.25 : 1.0);
    const baseSpeed =
      10.6 *
      activeW.moveSpeedMult *
      this.armorBonuses.moveSpeedMult *
      adsSpeedMult *
      guardSpeedMult *
      slowSpeedMult *
      crowSpeedMult *
      gadgetSpeedMult;

    if (
      (this.grappleTimer > 0 || this.grappleExtendTimer > 0) &&
      (activeW.special !== 'prototype_kq_h4ru' || this.guardTimer > 0)
    ) {
      this.grappleTimer = 0;
      this.grappleExtendTimer = 0;
      this.grappleTargetEnemy = null;
      this.grappleStallTimer = 0;
    }
    if (this.grappleExtendTimer > 0) {
      this.grappleExtendTimer = Math.max(0, this.grappleExtendTimer - dt);
      const extProg = 1 - this.grappleExtendTimer / Math.max(0.01, this.grappleExtendDuration);
      this.getMuzzleWorldPos(_v2);
      _v3.copy(_v2).lerp(this.grappleTargetPos, Math.max(0.2, extProg));
      this.spawnTracer(_v2, _v3, new THREE.Color(0x7b68ee), 0.05, 1.55);
      this.spawnTracer(_v2, _v3, new THREE.Color(0xe2e8f0), 0.04, 0.75);
      if (this.grappleExtendTimer <= 0) {
        this.grappleTimer = 1.55;
        this.grappleBeamRefresh = 0;
        this.grappleStallTimer = 0;
        const pinkCol = new THREE.Color(0x7b68ee);
        const silverCol = new THREE.Color(0xe2e8f0);
        this.spawnShockwave(this.grappleTargetPos, 2.2, pinkCol);
        this.spawnParticles(this.grappleTargetPos, 12, pinkCol, 7.5);
        this.spawnParticles(this.grappleTargetPos, 6, silverCol, 6.0);
        this.statusTip = 'KQ:H4R_U · 射程限界アンカーへ高速移動！';
        this.statusTipTimer = 0.9;
        if (this.isMultiplayer) {
          this.mpClient?.sendImmediate({
            type: 'combat:fx',
            kind: 'tracer',
            startX: _v2.x,
            startY: _v2.y,
            startZ: _v2.z,
            endX: this.grappleTargetPos.x,
            endY: this.grappleTargetPos.y,
            endZ: this.grappleTargetPos.z,
            colorHex: '#7b68ee',
            widthScale: 1.7,
            duration: 0.24,
          });
          this.mpClient?.sendImmediate({
            type: 'combat:fx',
            kind: 'shockwave',
            startX: this.grappleTargetPos.x,
            startY: this.grappleTargetPos.y,
            startZ: this.grappleTargetPos.z,
            colorHex: '#7b68ee',
            radius: 2.2,
          });
        }
      }
    }
    if (this.grappleTimer > 0 && this.jumpBufferTimer > 0 && this.playerNoJumpTimer <= 0) {
      this.grappleTimer = 0;
      this.grappleTargetEnemy = null;
      this.grappleStallTimer = 0;
      this.playerVel.y = Math.max(this.playerVel.y, 10.5 * this.armorBonuses.jumpMult);
      this.isGrounded = false;
      this.jumpBufferTimer = 0;
    }

    if (this.grappleTimer > 0) {
      this.grappleTimer = Math.max(0, this.grappleTimer - dt);
      if (this.grappleTargetEnemy) {
        if (this.grappleTargetEnemy.isDead) {
          this.grappleTimer = 0;
          this.grappleTargetEnemy = null;
          this.grappleStallTimer = 0;
        } else {
          this.grappleTargetPos.set(
            this.grappleTargetEnemy.pos.x,
            this.grappleTargetEnemy.pos.y + 0.35,
            this.grappleTargetEnemy.pos.z,
          );
        }
      }
    }

    if (this.grappleTimer > 0) {
      _v1.copy(this.grappleTargetPos).sub(this.playerPos);
      const dist = _v1.length();

      this.grappleBeamRefresh -= dt;
      if (this.grappleBeamRefresh <= 0) {
        this.grappleBeamRefresh = 0.055;
        this.getMuzzleWorldPos(_v2);
        if (this.grappleTargetEnemy) {
          _v3.set(
            this.grappleTargetEnemy.pos.x,
            this.grappleTargetEnemy.pos.y + this.grappleTargetEnemy.rig.height * 0.55,
            this.grappleTargetEnemy.pos.z,
          );
        } else {
          _v3.copy(this.grappleTargetPos);
        }
        this.spawnTracer(_v2, _v3, new THREE.Color(0x7b68ee), 0.08, 1.35);
      }

      if (dist <= 1.35 || this.grappleTimer <= 0) {
        if (this.grappleIsEnemyRush && dist <= 2.35) {
          this.spawnShockwave(this.grappleTargetPos, 2.2, new THREE.Color(0x7b68ee));
          this.spawnParticles(this.grappleTargetPos, 10, new THREE.Color(0x7b68ee), 7.5);
        } else if (!this.grappleIsEnemyRush) {
          const nearCeiling = this.playerPos.y >= this.arena.ceilingY - 2.4;
          this.playerVel.y = nearCeiling ? 0 : Math.max(3.2, this.playerVel.y * 0.35);
          this.playerVel.x *= 0.45;
          this.playerVel.z *= 0.45;
        }
        this.grappleTimer = 0;
        this.grappleTargetEnemy = null;
        this.grappleStallTimer = 0;
      } else {
        const pullSpeed = this.grappleSpeed * slowSpeedMult * crowSpeedMult;
        this.playerVel.copy(_v1).divideScalar(dist).multiplyScalar(pullSpeed);
        this.isGrounded = false;
      }
    } else if (this.crowDashTimer > 0) {
      this.crowDashTimer = Math.max(0, this.crowDashTimer - dt);
      this.playerVel
        .copy(this.crowDashDir)
        .multiplyScalar(
          this.crowDashSpeed * this.armorBonuses.moveSpeedMult * guardSpeedMult * slowSpeedMult * crowSpeedMult,
        );
      this.crowDashPulseTimer -= dt;
      if (this.crowDashPulseTimer <= 0 && activeW.special === 'dual_crow_charge' && this.guardTimer <= 0) {
        this.crowDashPulseTimer = 0.095;
        this.performMeleeAttack(activeW, true, this.crowDashDamageMult * 0.72);
      }
    } else if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.playerVel.x =
        this.dashDir.x * 26 * this.armorBonuses.moveSpeedMult * guardSpeedMult * slowSpeedMult * crowSpeedMult;
      this.playerVel.z =
        this.dashDir.z * 26 * this.armorBonuses.moveSpeedMult * guardSpeedMult * slowSpeedMult * crowSpeedMult;
    } else {
      const len = Math.hypot(moveX, moveZ);
      const targetVx = len > 0.01 ? (moveX / len) * baseSpeed : 0;
      const targetVz = len > 0.01 ? (moveZ / len) * baseSpeed : 0;
      const accel = this.isGrounded ? 16 : 6;
      this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, targetVx, accel, dt);
      this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, targetVz, accel, dt);
    }

    // Coyote time & jump buffer
    if (this.isGrounded) this.coyoteTimer = 0.12;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    if (this.jumpBufferTimer > 0) {
      if (this.playerNoJumpTimer > 0) {
        this.jumpBufferTimer = 0;
      } else {
        this.jumpBufferTimer -= dt;
        if (this.coyoteTimer > 0) {
          this.playerVel.y = 9.4 * this.armorBonuses.jumpMult;
          this.isGrounded = false;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
        } else if (this.armorBonuses.doubleJump && this.airJumpsLeft > 0) {
          this.airJumpsLeft -= 1;
          this.playerVel.y = Math.max(
            9.6 * this.armorBonuses.jumpMult,
            this.playerVel.y * 0.25 + 9.4 * this.armorBonuses.jumpMult,
          );
          this.isGrounded = false;
          this.jumpBufferTimer = 0;
          soundEngine.playJumpPad();
          const feet = new THREE.Vector3(this.playerPos.x, this.playerPos.y + 0.12, this.playerPos.z);
          this.spawnShockwave(feet, 1.6, new THREE.Color(0x38bdf8));
          this.spawnParticles(feet, 10, new THREE.Color(0x7dd3fc), 6);
        }
      }
    }

    // Gravity (paused during crow charge dash and grapple flight)
    if (this.crowDashTimer <= 0 && this.grappleTimer <= 0) {
      this.playerVel.y -= 24.5 * dt;
    }

    // Step Y up before horizontal wall checks when grappling upward onto ledges
    const grapplePreMovedY = this.grappleTimer > 0 && this.playerVel.y > 0;
    if (grapplePreMovedY) {
      this.playerPos.y += this.playerVel.y * dt;
    }

    // Horizontal movement with sliding AABB collision
    const playerRadius = 0.62;
    const prevX = this.playerPos.x;
    const prevZ = this.playerPos.z;
    const nextX = this.playerPos.x + this.playerVel.x * dt;
    let grappleWallBlocked = false;
    if (!this.hitsAnyWall(nextX, this.playerPos.z, this.playerPos.y, playerRadius)) {
      this.playerPos.x = nextX;
    } else {
      this.playerVel.x = 0;
      grappleWallBlocked = true;
    }

    const nextZ = this.playerPos.z + this.playerVel.z * dt;
    if (!this.hitsAnyWall(this.playerPos.x, nextZ, this.playerPos.y, playerRadius)) {
      this.playerPos.z = nextZ;
    } else {
      this.playerVel.z = 0;
      grappleWallBlocked = true;
    }

    if (this.grappleTimer > 0) {
      const movedHoriz = Math.hypot(this.playerPos.x - prevX, this.playerPos.z - prevZ);
      if (grappleWallBlocked && movedHoriz < 0.025 && Math.abs(this.playerVel.y) < 1.8) {
        this.grappleStallTimer += dt;
        if (this.grappleStallTimer > 0.14) {
          this.grappleTimer = 0;
          this.grappleTargetEnemy = null;
          this.grappleStallTimer = 0;
          this.playerVel.y = Math.max(3.2, this.playerVel.y * 0.35);
        }
      } else {
        this.grappleStallTimer = 0;
      }
    }

    // Arena boundary clamp
    const distSq = this.playerPos.x * this.playerPos.x + this.playerPos.z * this.playerPos.z;
    const maxR = this.arena.arenaRadius - 1.0;
    if (distSq > maxR * maxR) {
      const d = Math.sqrt(distSq);
      this.playerPos.x = (this.playerPos.x / d) * maxR;
      this.playerPos.z = (this.playerPos.z / d) * maxR;
    }

    // Vertical movement & floor clamping
    if (!grapplePreMovedY) {
      this.playerPos.y += this.playerVel.y * dt;
    }
    const floorY = this.arena.getFloorHeight(
      this.playerPos.x,
      this.playerPos.z,
      this.playerPos.y,
    );
    if (this.playerPos.y <= floorY) {
      this.playerPos.y = floorY;
      this.playerVel.y = 0;
      this.isGrounded = true;
      this.airJumpsLeft = this.armorBonuses.doubleJump ? 1 : 0;
    } else {
      this.isGrounded = false;
    }

    // Jump pads
    for (let i = 0; i < this.arena.jumpPads.length; i++) {
      const jp = this.arena.jumpPads[i];
      const dx = this.playerPos.x - jp.x;
      const dz = this.playerPos.z - jp.z;
      if (dx * dx + dz * dz < jp.radius * jp.radius && Math.abs(this.playerPos.y - jp.y) < 1.0) {
        this.playerVel.y = jp.boostY;
        this.isGrounded = false;
        this.airJumpsLeft = this.armorBonuses.doubleJump ? 1 : 0;
        soundEngine.playJumpPad();
      }
    }

    // Ceiling headroom clamp
    const maxFootY = this.arena.ceilingY - 1.95;
    if (this.playerPos.y > maxFootY) {
      this.playerPos.y = maxFootY;
      if (this.playerVel.y > 0) this.playerVel.y = 0;
    }

    // Aerial void fall hazard check
    if (
      this.arena.voidFallY !== null &&
      this.playerPos.y < this.arena.voidFallY &&
      this.playerRespawnTimer <= 0
    ) {
      if (this.isMultiplayer) {
        if (!this.mpVoidFallSent) {
          this.mpVoidFallSent = true;
          this.playerRespawnTimer = 2.5;
          this.damageFlash = 0.85;
          soundEngine.playDamage();
          this.statusTip = '⚠ 奈落へ落下した！';
          this.statusTipTimer = 2.2;
          this.mpClient?.sendImmediate({ type: 'player:fall_void' });
          this.pushHudSnapshot();
        }
      } else {
        this.handleSoloPlayerVoidFall();
      }
    }

    // Smooth camera FOV damping (ADS / Dash / Grapple widening)
    const targetFov = this.isScoped
      ? activeW.zoomFov
      : this.dashTimer > 0 || this.crowDashTimer > 0 || this.grappleTimer > 0
      ? 88
      : 75;
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 14, dt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Recoil & camera shake damping
    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 14, dt);
    this.cameraShake = THREE.MathUtils.damp(this.cameraShake, 0, 16, dt);

    const shakeX = (Math.random() - 0.5) * this.cameraShake * 0.45;
    const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.45;

    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (this.isGrounded && horizSpeed > 1.2) {
      this.weaponBobTime += dt * horizSpeed * 1.15;
    }

    const eyeHeight = 1.65 + (this.isGrounded ? Math.sin(this.weaponBobTime) * 0.032 : 0);
    this.camera.position.set(
      this.playerPos.x + shakeX,
      this.playerPos.y + eyeHeight + shakeY,
      this.playerPos.z,
    );
    this.camera.rotation.set(
      THREE.MathUtils.clamp(this.pitch + this.recoilPitch, -1.48, 1.48),
      this.yaw,
      0,
      'YXZ',
    );
  }

  private hitsAnyWall(x: number, z: number, footY: number, radius: number): boolean {
    for (let i = 0; i < this.arena.colliders.length; i++) {
      const c = this.arena.colliders[i];
      if (footY >= c.topY - 0.45) continue;
      if (footY + 1.75 <= c.minY) continue;
      if (
        x + radius > c.minX &&
        x - radius < c.maxX &&
        z + radius > c.minZ &&
        z - radius < c.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  private clearPlayerElectrified() {
    ([1, 2, 3, 4, 5, 6] as WeaponSlotId[]).forEach((slot) => {
      this.electrifiedSlotTimers[slot] = 0;
    });
    this.electrifyJamNoticeCooldown = 0;
  }

  private inflictPlayerElectrify(
    duration: number,
    weaponId?: string,
    applyResist = true,
    pierceImmune = false,
  ) {
    const rawScale = this.getStatusScale('electrify');
    const effScale = pierceImmune ? Math.max(0.5, rawScale) : rawScale;
    if (applyResist && effScale <= 0) return;
    const effectiveDuration = Math.max(
      0.2,
      duration * (applyResist ? effScale : 1),
    );
    let targetSlot: WeaponSlotId = this.activeSlot;
    if (weaponId) {
      const matched = ([1, 2, 3, 4, 5, 6] as WeaponSlotId[]).find(
        (s) => this.loadout[s] === weaponId,
      );
      if (matched) targetSlot = matched;
    }
    this.electrifiedSlotTimers[targetSlot] = Math.max(
      this.electrifiedSlotTimers[targetSlot],
      effectiveDuration,
    );
    const targetW = WEAPON_BY_ID[this.loadout[targetSlot]] ?? this.getActiveWeapon();
    if (targetSlot === this.activeSlot) {
      this.stopContinuousPrototypeLaser();
      this.weaponChargeTime = 0;
      this.wasFiringHeld = false;
      this.deadlyAccessAutoFiring = false;
      soundEngine.playElectrifiedJam();
    }
    const piercedNote =
      pierceImmune && this.armorBonuses.statusReductions.electrify > 0
        ? '（帯電軽減貫通！）'
        : '';
    this.statusTip = `⚡ 《帯電》付与${piercedNote}！${targetW.jpName}が${effectiveDuration.toFixed(1)}秒間撃てない！`;
    this.statusTipTimer = 1.6;
    this.pushHudSnapshot();
  }

  private notifyElectrifiedJam(w: WeaponDef) {
    if (this.electrifyJamNoticeCooldown > 0) return;
    this.electrifyJamNoticeCooldown = 0.28;
    soundEngine.playElectrifiedJam();
    this.statusTip = `⚡ 《帯電》中：${w.jpName}は撃てません！`;
    this.statusTipTimer = 1.0;
    this.pushHudSnapshot();
  }

  private updateWeapons(dt: number) {
    if (this.electrifyJamNoticeCooldown > 0) {
      this.electrifyJamNoticeCooldown = Math.max(0, this.electrifyJamNoticeCooldown - dt);
    }
    ([1, 2, 3, 4, 5, 6] as WeaponSlotId[]).forEach((slot) => {
      if (this.slotFireCooldowns[slot] > 0) {
        this.slotFireCooldowns[slot] = Math.max(0, this.slotFireCooldowns[slot] - dt);
      }
      if (this.electrifiedSlotTimers[slot] > 0) {
        this.electrifiedSlotTimers[slot] = Math.max(0, this.electrifiedSlotTimers[slot] - dt);
      }
    });

    const w = this.getActiveWeapon();
    const st = this.slotStates[this.activeSlot];

    if (st.reloading) {
      const prevProg = Math.min(1, st.reloadProgress);
      const cyanReloadMult = this.getWeaponSetBonuses().cyanSpirits ? 1.45 : 1.0;
      const odReloadMult =
        (this.overdriveTimer > 0 ? 1.35 : 1.0) *
        (this.bloodlustTimer > 0 ? 1.3 : 1.0) *
        cyanReloadMult;
      st.reloadProgress +=
        (dt * this.armorBonuses.reloadSpeedMult * odReloadMult) / Math.max(0.1, w.reloadTime);
      if (w.special === 'lethal_drone') {
        const nextProg = Math.min(1, st.reloadProgress);
        const progDelta = Math.max(0, nextProg - prevProg);
        if (progDelta > 0) {
          const hpGain = this.maxHp * 0.8 * progDelta;
          const shGain = this.maxShield * 0.8 * progDelta;
          this.hp = Math.min(this.maxHp, this.hp + hpGain);
          this.shield = Math.min(this.maxShield, this.shield + shGain);
          this.healFlash = Math.max(this.healFlash, 0.22);
          if (this.isMultiplayer) {
            this.mpHealAccumHp += hpGain;
            this.mpHealAccumShield += shGain;
          }
        }
      }
      if (st.reloadProgress >= 1) {
        st.reloading = false;
        st.reloadProgress = 0;
        st.ammo = st.maxAmmo;
        this.triggerSakuraReloadAntiAssist();
      }
    }

    const isSlotElectrified = this.electrifiedSlotTimers[this.activeSlot] > 0;
    const wantsFire = this.mouseDownLeft || this.touchFireActive;
    if (isSlotElectrified) {
      this.stopContinuousPrototypeLaser();
      this.weaponChargeTime = 0;
      this.wasFiringHeld = false;
      this.deadlyAccessAutoFiring = false;
      if (wantsFire && this.guardTimer <= 0) {
        this.notifyElectrifiedJam(w);
      }
    }
    if (w.special !== 'deadly_access' || st.reloading || st.ammo <= 0 || this.guardTimer > 0) {
      this.deadlyAccessAutoFiring = false;
    }
    const firingHeld = wantsFire && this.guardTimer <= 0 && !isSlotElectrified;
    if (w.special === 'charge_dash') {
      if (firingHeld) {
        if (!st.reloading && this.fireCooldown <= 0) {
          this.weaponChargeTime = Math.min(1.0, this.weaponChargeTime + dt * 1.8);
        }
      } else if (this.wasFiringHeld && this.weaponChargeTime > 0.2) {
        this.triggerChargeDashAttack(w, this.weaponChargeTime);
        this.weaponChargeTime = 0;
      } else if (this.wasFiringHeld && this.weaponChargeTime > 0 && this.fireCooldown <= 0) {
        // Quick tap for charge_dash shoots normal shot
        this.triggerChargeDashAttack(w, 0.1);
        this.weaponChargeTime = 0;
      } else {
        this.weaponChargeTime = 0;
      }
      this.wasFiringHeld = firingHeld;
    } else if (w.special === 'dual_crow_charge') {
      if (firingHeld) {
        if (!st.reloading && this.fireCooldown <= 0) {
          this.weaponChargeTime = Math.min(1.0, this.weaponChargeTime + dt * 1.35);
        }
      } else if (this.wasFiringHeld) {
        if (this.weaponChargeTime >= 0.2) {
          this.triggerCrowChargeDash(w, this.weaponChargeTime);
        } else if (this.weaponChargeTime > 0 && this.fireCooldown <= 0) {
          if (st.reloading) {
            this.weaponChargeTime = 0;
            return;
          }
          if (w.magSize > 0 && st.ammo <= 0) {
            this.triggerReload();
            this.weaponChargeTime = 0;
            return;
          }
          if (w.magSize > 0) {
            st.ammo -= 1;
          }
          this.fireCooldown = 1 / Math.max(0.2, w.fireRate);
          this.recoilOffset = Math.min(0.18, this.recoilOffset + w.recoilKick * 2.2);
          soundEngine.playShoot(w.category, w.archetype);
          this.performMeleeAttack(w, true, 1.0);
          if (w.magSize > 0 && st.ammo <= 0) {
            this.triggerReload();
          }
          this.pushHudSnapshot();
        }
        this.weaponChargeTime = 0;
      } else {
        this.weaponChargeTime = 0;
      }
      this.wasFiringHeld = firingHeld;
    } else if (w.special === 'prototype_spring') {
      if (firingHeld) {
        if (!st.reloading) {
          if (w.magSize > 0 && st.ammo <= 0) {
            this.stopContinuousPrototypeLaser();
            this.triggerReload();
          } else if (this.protoLaserActive) {
            this.weaponChargeTime = Math.min(1.0, this.weaponChargeTime + dt * 0.55);
            this.updateContinuousPrototypeLaser(w, dt);
          } else if (this.fireCooldown <= 0) {
            this.weaponChargeTime = Math.min(1.0, this.weaponChargeTime + dt * 1.65);
            if (this.weaponChargeTime >= 0.35) {
              this.startContinuousPrototypeLaser(w);
            }
          }
        } else {
          this.stopContinuousPrototypeLaser();
          this.weaponChargeTime = 0;
        }
      } else if (this.wasFiringHeld) {
        if (this.protoLaserActive) {
          this.stopContinuousPrototypeLaser();
          this.fireCooldown = 0.22;
        } else if (!st.reloading && this.fireCooldown <= 0 && st.ammo > 0 && this.weaponChargeTime > 0) {
          this.triggerPrototypeSpringOrbs(w);
        }
        this.weaponChargeTime = 0;
      } else {
        this.stopContinuousPrototypeLaser();
        this.weaponChargeTime = 0;
      }
      this.wasFiringHeld = firingHeld;
    } else {
      this.weaponChargeTime = 0;
      this.wasFiringHeld = firingHeld;
      const autoDumpActive = w.special === 'deadly_access' && this.deadlyAccessAutoFiring && !isSlotElectrified && this.guardTimer <= 0;
      if ((firingHeld || autoDumpActive) && (w.fireMode === 'auto' || w.fireMode === 'melee')) {
        this.tryFire();
      }
    }

    const vm = this.viewModels[this.activeSlot];
    if (vm) {
      const hideInScope = this.isScoped && (w.slot === 6 || w.special === 'naginata_curse');
      vm.root.visible = this.phase === 'playing' && !hideInScope;
      vm.setStealthOpacity?.(
        this.playerStealthTimer > 0 ? 0.36 : this.isReloadStealthActive() ? 0.26 : 1.0,
      );

      this.recoilOffset = THREE.MathUtils.damp(this.recoilOffset, 0, 16, dt);
      this.recoilLeft = THREE.MathUtils.damp(this.recoilLeft, 0, 22, dt);
      this.recoilRight = THREE.MathUtils.damp(this.recoilRight, 0, 22, dt);
      const bobX = Math.cos(this.weaponBobTime * 0.5) * 0.012;
      const bobY = Math.abs(Math.sin(this.weaponBobTime)) * 0.014;
      const isSengaStance = this.isScoped && w.special === 'shotgun_lifesteal';
      const isDualGun = Boolean(vm.leftGun && vm.rightGun);
      const adsX = isSengaStance ? 0.09 : isDualGun ? 0.27 : this.isScoped ? 0.04 : 0.27;
      const adsY = isSengaStance ? -0.18 : isDualGun ? (this.isScoped ? -0.19 : -0.24) : this.isScoped ? -0.17 : -0.24;

      this.weaponMount.position.x = THREE.MathUtils.damp(this.weaponMount.position.x, adsX + bobX, 16, dt);
      this.weaponMount.position.y = THREE.MathUtils.damp(this.weaponMount.position.y, adsY - bobY, 16, dt);
      this.weaponMount.position.z = -0.42 + this.recoilOffset;

      let targetRx = this.recoilOffset * 1.4;
      let targetRy = 0;
      let targetRz = isSengaStance ? 0.22 : 0;

      if (st.reloading) {
        targetRx = -0.55;
        targetRz = 0.35;
      }

      if (vm.leftGun && vm.rightGun) {
        const isProtoStance =
          w.special === 'prototype_spring' && (this.protoLaserActive || this.weaponChargeTime > 0.02);
        const lTargetX = isProtoStance ? -0.46 : this.isScoped ? -0.36 : -0.54;
        const rTargetX = isProtoStance ? -0.08 : this.isScoped ? -0.14 : 0;
        const lTilt = isProtoStance ? -0.08 : this.isScoped ? -0.07 : 0.02;
        const rTilt = isProtoStance ? 0.08 : this.isScoped ? 0.07 : -0.02;
        const dualZ = isProtoStance ? -0.07 : -0.03;

        vm.leftGun.position.x = THREE.MathUtils.damp(vm.leftGun.position.x, lTargetX, 16, dt);
        vm.leftGun.position.y = THREE.MathUtils.damp(vm.leftGun.position.y, 0.075 + this.recoilLeft * 0.22, 24, dt);
        vm.leftGun.position.z = dualZ + this.recoilLeft * 0.92;
        vm.leftGun.rotation.x = THREE.MathUtils.damp(vm.leftGun.rotation.x, this.recoilLeft * 2.6, 26, dt);
        vm.leftGun.rotation.z = THREE.MathUtils.damp(vm.leftGun.rotation.z, lTilt, 16, dt);

        vm.rightGun.position.x = THREE.MathUtils.damp(vm.rightGun.position.x, rTargetX, 16, dt);
        vm.rightGun.position.y = THREE.MathUtils.damp(vm.rightGun.position.y, 0.075 + this.recoilRight * 0.22, 24, dt);
        vm.rightGun.position.z = dualZ + this.recoilRight * 0.92;
        vm.rightGun.rotation.x = THREE.MathUtils.damp(vm.rightGun.rotation.x, this.recoilRight * 2.6, 26, dt);
        vm.rightGun.rotation.z = THREE.MathUtils.damp(vm.rightGun.rotation.z, rTilt, 16, dt);
      } else if (vm.leftBlade && vm.rightBlade) {
        // Dual-blades crow-wing stance & cross-slash animation
        let lRx = 0;
        let lRy = 0;
        let lRz = 0;
        let lX = -0.54;
        let lZ = 0;
        let rRx = 0;
        let rRy = 0;
        let rRz = 0;
        let rX = 0;
        let rZ = 0;

        if (w.special === 'dual_crow_charge' && this.weaponChargeTime > 0.02) {
          const c = this.weaponChargeTime;
          lX = -0.54 - c * 0.09;
          rX = c * 0.09;
          lZ = c * 0.14;
          rZ = c * 0.14;
          lRx = -c * 0.45;
          rRx = -c * 0.45;
          lRz = c * 0.35;
          rRz = -c * 0.35;
        }

        if (this.meleeAnimTimer > 0 || this.crowDashTimer > 0) {
          if (this.meleeAnimTimer > 0) this.meleeAnimTimer -= dt;
          const p =
            this.crowDashTimer > 0
              ? (performance.now() * 0.012) % 1
              : 1 - Math.max(0, this.meleeAnimTimer) / 0.28;
          const swing = Math.sin(p * Math.PI);
          lRx = -swing * 1.15;
          rRx = -swing * 1.15;
          lRy = -swing * 0.85;
          rRy = swing * 0.85;
          lRz = -swing * 0.55;
          rRz = swing * 0.55;
          lX = -0.54 + swing * 0.22;
          rX = -swing * 0.22;
          lZ = -swing * 0.22;
          rZ = -swing * 0.22;
        }

        vm.leftBlade.position.x = THREE.MathUtils.damp(vm.leftBlade.position.x, lX, 22, dt);
        vm.leftBlade.position.z = THREE.MathUtils.damp(vm.leftBlade.position.z, lZ, 22, dt);
        vm.leftBlade.rotation.x = THREE.MathUtils.damp(vm.leftBlade.rotation.x, lRx, 22, dt);
        vm.leftBlade.rotation.y = THREE.MathUtils.damp(vm.leftBlade.rotation.y, lRy, 22, dt);
        vm.leftBlade.rotation.z = THREE.MathUtils.damp(vm.leftBlade.rotation.z, lRz, 22, dt);

        vm.rightBlade.position.x = THREE.MathUtils.damp(vm.rightBlade.position.x, rX, 22, dt);
        vm.rightBlade.position.z = THREE.MathUtils.damp(vm.rightBlade.position.z, rZ, 22, dt);
        vm.rightBlade.rotation.x = THREE.MathUtils.damp(vm.rightBlade.rotation.x, rRx, 22, dt);
        vm.rightBlade.rotation.y = THREE.MathUtils.damp(vm.rightBlade.rotation.y, rRy, 22, dt);
        vm.rightBlade.rotation.z = THREE.MathUtils.damp(vm.rightBlade.rotation.z, rRz, 22, dt);
      } else if (this.meleeAnimTimer > 0) {
        this.meleeAnimTimer -= dt;
        const p = 1 - this.meleeAnimTimer / 0.24;
        const swing = Math.sin(p * Math.PI);
        targetRx = -swing * 1.15;
        targetRy = swing * 0.95;
        targetRz = swing * 0.55;
        this.weaponMount.position.x = 0.27 - swing * 0.32;
        this.weaponMount.position.z = -0.42 - swing * 0.22;
      }

      vm.root.rotation.x = THREE.MathUtils.damp(vm.root.rotation.x, targetRx, 20, dt);
      vm.root.rotation.y = THREE.MathUtils.damp(vm.root.rotation.y, targetRy, 20, dt);
      vm.root.rotation.z = THREE.MathUtils.damp(vm.root.rotation.z, targetRz, 20, dt);

      if (vm.spinner || vm.spinnerLeft) {
        const spinRate = this.protoLaserActive ? 28 : firingHeld ? 22 : 1.5;
        if (vm.spinner) vm.spinner.rotation.z += dt * spinRate;
        if (vm.spinnerLeft) vm.spinnerLeft.rotation.z -= dt * spinRate;
      }

      if (this.muzzleFlashTimer > 0) {
        this.muzzleFlashTimer -= dt;
        if (vm.muzzleFlashLeft) {
          const showLeft = this.muzzleFlashSide === 'left';
          vm.muzzleFlashLeft.visible = showLeft;
          vm.muzzleFlash.visible = !showLeft;
          if (showLeft) vm.muzzleFlashLeft.rotation.z += dt * 40;
          else vm.muzzleFlash.rotation.z += dt * 40;
        } else {
          vm.muzzleFlash.visible = true;
          vm.muzzleFlash.rotation.z += dt * 40;
        }
      } else {
        vm.muzzleFlash.visible = false;
        if (vm.muzzleFlashLeft) vm.muzzleFlashLeft.visible = false;
      }
    }
  }

  private updateWaveSpawning(dt: number) {
    if (this.betweenWaveTimer > 0) {
      this.betweenWaveTimer -= dt;
      if (this.betweenWaveTimer <= 0) {
        this.startWave(this.wave + 1);
      }
      return;
    }

    if (this.pendingSpawns.length > 0 && this.enemies.length < 14) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const nextType = this.pendingSpawns.shift()!;
        this.spawnEnemy(nextType);
        this.spawnTimer = Math.max(0.45, 1.3 - this.wave * 0.06);
      }
    }
  }

  private findBotTarget(bot: EnemyEntity): {
    isPlayer: boolean;
    botRef: EnemyEntity | null;
    pos: THREE.Vector3;
    dist: number;
  } | null {
    let bestDist = Infinity;
    let bestIsPlayer = false;
    let bestBot: EnemyEntity | null = null;
    const bestPos = new THREE.Vector3();

    if (
      this.playerRespawnTimer <= 0 &&
      !this.isPlayerStealthActive() &&
      this.isHostile(bot.id, bot.team, 0, 1)
    ) {
      const d = Math.hypot(this.playerPos.x - bot.pos.x, this.playerPos.z - bot.pos.z);
      if (d < bestDist) {
        bestDist = d;
        bestIsPlayer = true;
        bestBot = null;
        bestPos.set(this.playerPos.x, this.playerPos.y + 1.15, this.playerPos.z);
      }
    }

    for (const other of this.enemies) {
      if (other.isDead || other.id === bot.id) continue;
      if (!this.isHostile(bot.id, bot.team, other.id, other.team)) continue;
      const d = Math.hypot(other.pos.x - bot.pos.x, other.pos.z - bot.pos.z);
      if (d < bestDist) {
        bestDist = d;
        bestIsPlayer = false;
        bestBot = other;
        bestPos.set(other.pos.x, other.pos.y + other.rig.height * 0.58, other.pos.z);
      }
    }

    if (!Number.isFinite(bestDist)) return null;
    return { isPlayer: bestIsPlayer, botRef: bestBot, pos: bestPos, dist: bestDist };
  }

  private updateEnemies(dt: number) {
    if (this.isMultiplayer) {
      for (const e of this.enemies) {
        let moveDist = 0;
        if (e.netTargetPos) {
          moveDist = e.pos.distanceTo(e.netTargetPos);
          if (moveDist > 14) {
            e.pos.copy(e.netTargetPos);
          } else {
            e.pos.lerp(e.netTargetPos, Math.min(1, dt * 18));
          }
        }
        const horizSpeed = dt > 0.001 ? Math.min(20, moveDist / Math.max(dt, 0.016)) : 0;
        let walkBobY = 0;
        if (!e.isDead && horizSpeed > 0.45) {
          e.walkPhase = (e.walkPhase ?? 0) + dt * Math.min(14, horizSpeed * 1.45);
          walkBobY = Math.abs(Math.sin(e.walkPhase)) * 0.065;
        } else {
          e.walkPhase = 0;
        }
        e.rig.root.position.set(e.pos.x, e.pos.y + walkBobY, e.pos.z);

        if (e.netTargetYaw !== undefined && Number.isFinite(e.netTargetYaw)) {
          let diff = e.netTargetYaw - e.rig.root.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          e.rig.root.rotation.y += diff * Math.min(1, dt * 18);
        }
        if (e.hitFlashTimer > 0) {
          e.hitFlashTimer -= dt;
          e.rig.armorMat.emissive.setHex(e.hitFlashTimer > 0 ? 0xffffff : 0x000000);
          e.rig.armorMat.emissiveIntensity = e.hitFlashTimer > 0 ? 0.65 : 0;
        }
        const canSeeStealth = this.getWeaponSetBonuses().crowMomentum;
        const hiddenByStealth = Boolean(e.netStealth) && !e.isAlly && !canSeeStealth;
        const isPseudo = Boolean(e.netPseudoStealth);
        const shouldShow = !e.isDead && !hiddenByStealth;
        e.rig.root.visible = shouldShow;
        e.rig.setStealthOpacity(
          e.netStealth
            ? e.isAlly
              ? 0.36
              : canSeeStealth
              ? 0.58
              : 1.0
            : isPseudo
            ? e.isAlly
              ? 0.42
              : canSeeStealth
              ? 0.72
              : 0.18
            : 1.0,
        );
        e.rig.guardShield.visible = shouldShow && Boolean(e.netGuarding);
        if (shouldShow && e.netElectrified && Math.random() < dt * 7) {
          _v1.set(
            e.pos.x + (Math.random() - 0.5) * 0.65,
            e.pos.y + e.rig.height * 0.6 + (Math.random() - 0.5) * 0.35,
            e.pos.z + (Math.random() - 0.5) * 0.65,
          );
          this.spawnParticles(_v1, 1, new THREE.Color(0xdc2626), 3.6);
        }
        if (e.nameplate) {
          e.nameplate.sprite.visible = shouldShow && (canSeeStealth || !isPseudo || e.isAlly);
        }
        if (e.fatalBombMarker) {
          const showBomb = shouldShow && (e.fatalBombStacks ?? 0) > 0;
          e.fatalBombMarker.visible = showBomb;
          if (showBomb) {
            const pulse = 1 + Math.sin(performance.now() * 0.018) * 0.24;
            e.fatalBombMarker.scale.setScalar(pulse);
            e.fatalBombMarker.rotation.y += dt * 4.5;
          }
        }
      }
      return;
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];

      // Handle bot respawn in timed modes
      if (e.isDead) {
        e.respawnTimer -= dt;
        if (e.respawnTimer <= 0) {
          e.isDead = false;
          e.hp = e.maxHp;
          e.invulnTimer = 1.2;
          e.sensDownTimer = 0;
          e.softBlindTimer = 0;
          e.atkWeakTimer = 0;
          e.atkWeakMult = 1;
          e.electrifiedTimer = 0;
          e.electrifiedWeaponId = null;
          e.fatalBombStacks = 0;
          if (e.fatalBombMarker) e.fatalBombMarker.visible = false;
          e.vel.set(0, 0, 0);
          e.pos.copy(this.pickSafeSpawnPoint(e.team, e.id));
          e.weapon = this.pickRandomBotWeapon();
          e.rig.gunMat.emissive.set(e.weapon.accentColor);
          e.rig.setWeaponVisual(e.weapon.archetype);
          e.weaponSwitchTimer = 6 + Math.random() * 7;
          e.fireCooldown = 0.6 + Math.random() * 0.6;
          e.rig.root.position.copy(e.pos);
          e.rig.root.visible = true;
        }
        continue;
      }

      if (e.invulnTimer > 0) e.invulnTimer = Math.max(0, e.invulnTimer - dt);
      if (e.sensDownTimer > 0) e.sensDownTimer = Math.max(0, e.sensDownTimer - dt);
      if (e.softBlindTimer > 0) {
        e.softBlindTimer = Math.max(0, e.softBlindTimer - dt);
        if (Math.random() < 0.28) {
          _v1.set(e.pos.x, e.pos.y + e.rig.height * 0.85, e.pos.z);
          this.spawnParticles(_v1, 1, new THREE.Color(0x7b68ee), 2.8);
        }
      }
      if (e.atkWeakTimer > 0) {
        e.atkWeakTimer = Math.max(0, e.atkWeakTimer - dt);
        if (e.atkWeakTimer <= 0) e.atkWeakMult = 1;
      }
      if (e.electrifiedTimer > 0) {
        e.electrifiedTimer = Math.max(0, e.electrifiedTimer - dt);
        if (e.electrifiedTimer <= 0) e.electrifiedWeaponId = null;
      }

      // Random player-like weapon switching!
      e.weaponSwitchTimer -= dt;
      if (e.weaponSwitchTimer <= 0) {
        e.weaponSwitchTimer = 6.5 + Math.random() * 7.5;
        e.weapon = this.pickRandomBotWeapon();
        e.rig.gunMat.emissive.set(e.weapon.accentColor);
        e.rig.setWeaponVisual(e.weapon.archetype);
        e.burstLeft = 0;
        if (e.rig.telegraphLine) e.rig.telegraphLine.visible = false;
      }

      // Hit flash recovery
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        e.rig.armorMat.emissive.setHex(e.hitFlashTimer > 0 ? 0xffffff : 0x000000);
        e.rig.armorMat.emissiveIntensity = e.hitFlashTimer > 0 ? 0.65 : 0;
      }

      // Burn DoT
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.hp -= dt * e.burnDps;
        if (Math.random() < 0.28) {
          _v1.set(e.pos.x, e.pos.y + 1.0, e.pos.z);
          this.spawnParticles(_v1, 1, new THREE.Color(0xfb7185), 3);
        }
        if (e.hp <= 0) {
          this.handleEnemyKilled(e, e.burnOwnerId, e.burnOwnerTeam, false);
          continue;
        }
      }

      // Bleed DoT
      if (e.bleedTimer > 0) {
        e.bleedTimer -= dt;
        e.hp -= dt * e.bleedDps;
        if (Math.random() < 0.34) {
          _v1.set(e.pos.x, e.pos.y + 0.95, e.pos.z);
          this.spawnParticles(_v1, 1, new THREE.Color(0xe11d48), 3.4);
        }
        if (e.hp <= 0) {
          this.handleEnemyKilled(e, e.bleedOwnerId, e.bleedOwnerTeam, false);
          continue;
        }
      }

      if (e.noJumpTimer > 0) {
        e.noJumpTimer = Math.max(0, e.noJumpTimer - dt);
      }

      if (e.fatalBombMarker) {
        const showBomb = !e.isDead && (e.fatalBombStacks ?? 0) > 0;
        e.fatalBombMarker.visible = showBomb;
        if (showBomb) {
          const pulse = 1 + Math.sin(performance.now() * 0.018) * 0.24;
          e.fatalBombMarker.scale.setScalar(pulse);
          e.fatalBombMarker.rotation.y += dt * 4.5;
        }
      }

      if (e.slowTimer > 0) {
        e.slowTimer -= dt;
        e.rig.armorMat.color.setHex(e.bleedTimer > 0 ? 0x9f1239 : 0x38bdf8);
      } else {
        e.rig.armorMat.color.setHex(
          e.archetype === 'juggernaut'
            ? 0x27272a
            : e.archetype === 'sniper'
            ? 0x1e1b4b
            : 0x1e293b,
        );
      }

      if (e.stunTimer > 0) {
        e.stunTimer -= dt;
        e.rig.root.position.copy(e.pos);
        continue;
      }

      if (e.blindTimer > 0) {
        e.blindTimer = Math.max(0, e.blindTimer - dt);
        e.isWindingUp = false;
        e.burstLeft = 0;
        if (e.rig.telegraphLine) e.rig.telegraphLine.visible = false;
        e.rig.root.rotation.y += dt * 4.5;
        e.pos.x += Math.sin(e.rig.root.rotation.y) * e.speed * 0.35 * dt;
        e.pos.z += Math.cos(e.rig.root.rotation.y) * e.speed * 0.35 * dt;
        if (Math.random() < 0.35) {
          _v1.set(e.pos.x, e.pos.y + e.rig.height * 0.85, e.pos.z);
          this.spawnParticles(_v1, 1, new THREE.Color(0x4ade80), 3.5);
        }
        e.rig.root.position.copy(e.pos);
        continue;
      }

      const target = this.findBotTarget(e);
      if (!target) {
        e.isWindingUp = false;
        e.burstLeft = 0;
        if (e.rig.telegraphLine) e.rig.telegraphLine.visible = false;
        e.rig.root.position.copy(e.pos);
        continue;
      }

      const toTargetX = target.pos.x - e.pos.x;
      const toTargetZ = target.pos.z - e.pos.z;
      const horizDist = Math.hypot(toTargetX, toTargetZ);

      const targetYaw = Math.atan2(toTargetX, toTargetZ);
      if (e.sensDownTimer > 0) {
        let yawDiff = targetYaw - e.rig.root.rotation.y;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        e.rig.root.rotation.y += THREE.MathUtils.clamp(yawDiff, -1.2 * dt, 1.2 * dt);
      } else {
        e.rig.root.rotation.y = targetYaw;
      }

      const slowFactor = e.slowTimer > 0 ? 0.45 : 1.0;
      const w = e.weapon;
      const preferredDist =
        w.special === 'crimson_lightning'
          ? 12.0
          : w.special === 'naginata_curse'
          ? 22.0
          : w.category === 'melee'
          ? 2.6
          : w.archetype === 'flamethrower' || w.archetype === 'shotgun' || w.archetype === 'tesla'
          ? 10.5
          : w.category === 'sniper'
          ? 26.0
          : 16.5;

      e.strafeTimer -= dt;
      if (e.strafeTimer <= 0) {
        e.strafeSign *= -1;
        e.strafeTimer = 1.4 + Math.random() * 2.0;
      }

      if (horizDist > 0.1) {
        const nx = toTargetX / horizDist;
        const nz = toTargetZ / horizDist;
        const px = -nz * e.strafeSign;
        const pz = nx * e.strafeSign;

        let moveX = 0;
        let moveZ = 0;
        if (horizDist > preferredDist + 2) {
          moveX += nx;
          moveZ += nz;
        } else if (horizDist < preferredDist - 3 && (w.category === 'sniper' || w.special === 'naginata_curse')) {
          moveX -= nx * 0.8;
          moveZ -= nz * 0.8;
        }
        moveX += px * 0.55;
        moveZ += pz * 0.55;

        const mLen = Math.hypot(moveX, moveZ) || 1;
        const spd = e.speed * w.moveSpeedMult * e.armorBonuses.moveSpeedMult * slowFactor;
        e.vel.x = THREE.MathUtils.damp(e.vel.x, (moveX / mLen) * spd, 8, dt);
        e.vel.z = THREE.MathUtils.damp(e.vel.z, (moveZ / mLen) * spd, 8, dt);
      }

      // Gravity & movement + edge avoidance on void stages + tactical jump
      e.vel.y -= 22 * dt;
      const spdRef = Math.max(4, e.speed * w.moveSpeedMult * e.armorBonuses.moveSpeedMult);
      const isKnockedFast = e.vel.x * e.vel.x + e.vel.z * e.vel.z > spdRef * spdRef * 1.9;
      const nextX = e.pos.x + e.vel.x * dt;
      if (!this.hitsAnyWall(nextX, e.pos.z, e.pos.y, e.rig.hitRadius)) {
        if (
          this.arena.hasSolidGround ||
          isKnockedFast ||
          this.arena.getFloorHeight(nextX, e.pos.z, e.pos.y + 1.8) > -100
        ) {
          e.pos.x = nextX;
        } else {
          e.vel.x = -e.vel.x * 0.4;
        }
      }
      const nextZ = e.pos.z + e.vel.z * dt;
      if (!this.hitsAnyWall(e.pos.x, nextZ, e.pos.y, e.rig.hitRadius)) {
        if (
          this.arena.hasSolidGround ||
          isKnockedFast ||
          this.arena.getFloorHeight(e.pos.x, nextZ, e.pos.y + 1.8) > -100
        ) {
          e.pos.z = nextZ;
        } else {
          e.vel.z = -e.vel.z * 0.4;
        }
      }

      e.pos.y += e.vel.y * dt;
      const floorY = this.arena.getFloorHeight(e.pos.x, e.pos.z, e.pos.y);
      if (e.pos.y <= floorY) {
        e.pos.y = floorY;
        e.vel.y = 0;
        if (e.noJumpTimer <= 0 && Math.random() < dt * 0.22 * e.armorBonuses.jumpMult) {
          e.vel.y = 7.4 * e.armorBonuses.jumpMult;
        }
      }

      // Bot jump pads
      for (let jpi = 0; jpi < this.arena.jumpPads.length; jpi++) {
        const jp = this.arena.jumpPads[jpi];
        const jdx = e.pos.x - jp.x;
        const jdz = e.pos.z - jp.z;
        if (jdx * jdx + jdz * jdz < jp.radius * jp.radius && Math.abs(e.pos.y - jp.y) < 1.0) {
          e.vel.y = jp.boostY;
        }
      }

      const maxEnemyY = this.arena.ceilingY - 2.1;
      if (e.pos.y > maxEnemyY) {
        e.pos.y = maxEnemyY;
        if (e.vel.y > 0) e.vel.y = 0;
      }

      // Bot aerial void fall death (credits recent attacker within 6s)
      if (this.arena.voidFallY !== null && e.pos.y < this.arena.voidFallY) {
        const recentCredit =
          e.lastDamagedAt !== undefined && performance.now() - e.lastDamagedAt < 6000;
        const creditId = recentCredit ? e.lastAttackerId ?? -1 : -1;
        const creditTeam = recentCredit ? e.lastAttackerTeam ?? 2 : 2;
        this.handleEnemyKilled(e, creditId, creditTeam, false);
        continue;
      }

      const rSq = e.pos.x * e.pos.x + e.pos.z * e.pos.z;
      if (rSq > (this.arena.arenaRadius - 1.5) ** 2) {
        const d = Math.sqrt(rSq);
        e.pos.x = (e.pos.x / d) * (this.arena.arenaRadius - 1.5);
        e.pos.z = (e.pos.z / d) * (this.arena.arenaRadius - 1.5);
      }

      e.rig.root.position.copy(e.pos);

      // Attack with current equipped player-style weapon (disabled while 《帯電》 seals that weapon)
      const isBotElectrified =
        e.electrifiedTimer > 0 && e.electrifiedWeaponId === e.weapon.id;
      if (isBotElectrified) {
        e.isWindingUp = false;
        e.burstLeft = 0;
        e.rig.visorMat.emissiveIntensity = 1.4;
        if (e.rig.telegraphLine) e.rig.telegraphLine.visible = false;
        if (Math.random() < dt * 8) {
          _v1.set(
            e.pos.x + (Math.random() - 0.5) * 0.65,
            e.pos.y + e.rig.height * 0.6 + (Math.random() - 0.5) * 0.35,
            e.pos.z + (Math.random() - 0.5) * 0.65,
          );
          this.spawnParticles(_v1, 1, new THREE.Color(0xdc2626), 3.6);
        }
        continue;
      }

      const effectiveRange = w.special === 'naginata_curse' ? 68 : Math.min(w.range, 56);
      if (e.isWindingUp) {
        e.windupTimer -= dt;
        e.rig.visorMat.emissiveIntensity = 3.0;
        if (e.rig.telegraphLine) {
          const showTel =
            w.category === 'sniper' ||
            w.special === 'naginata_curse' ||
            w.special === 'prototype_spring';
          e.rig.telegraphLine.visible = showTel;
          if (showTel) {
            (e.rig.telegraphLine.material as THREE.LineBasicMaterial).color.set(
              w.special === 'prototype_spring' ? 0x7b68ee : w.accentColor,
            );
          }
        }
        if (e.windupTimer <= 0) {
          e.isWindingUp = false;
          e.rig.visorMat.emissiveIntensity = 1.4;
          if (e.rig.telegraphLine) e.rig.telegraphLine.visible = false;
          this.fireBotWeapon(e, target.pos);
          // Burst fire for auto weapons, single cooldown for semi/heavy/sniper
          if (w.fireMode === 'auto' && e.burstLeft <= 0) {
            e.burstLeft = w.archetype === 'flamethrower' ? 4 : 3;
          }
          if (e.burstLeft > 0) {
            e.burstLeft--;
            e.fireCooldown = Math.max(0.14, 1 / Math.min(w.fireRate, 6.5));
          } else {
            const baseCd =
              w.category === 'sniper' || w.special === 'naginata_curse'
                ? 1.85 + Math.random() * 0.55
                : w.category === 'heavy'
                ? 1.5 + Math.random() * 0.6
                : 0.75 + Math.random() * 0.7;
            e.fireCooldown = baseCd / e.armorBonuses.reloadSpeedMult;
          }
        }
      } else {
        e.fireCooldown -= dt * slowFactor * e.armorBonuses.reloadSpeedMult;
        if (e.fireCooldown <= 0 && target.dist <= effectiveRange + 2) {
          if (e.burstLeft > 0) {
            // Continue auto burst directly without long windup
            this.fireBotWeapon(e, target.pos);
            e.burstLeft--;
            e.fireCooldown =
              e.burstLeft > 0
                ? Math.max(0.14, 1 / Math.min(w.fireRate, 6.5))
                : (0.85 + Math.random() * 0.75) / e.armorBonuses.reloadSpeedMult;
          } else {
            // Check line of sight before winding up (bypassed for wall_pierce / wind_infinite_slash / crimson_lightning)
              if (
                w.special === 'wall_pierce' ||
                w.special === 'wind_infinite_slash' ||
                w.special === 'crimson_lightning'
              ) {
                e.isWindingUp = true;
                e.windupTimer = 0.34;
              } else {
                _v1.set(e.pos.x, e.pos.y + e.rig.height * 0.65, e.pos.z);
                _dir.copy(target.pos).sub(_v1);
                const distToT = _dir.length();
                _dir.normalize();
                _raycaster.set(_v1, _dir);
                _raycaster.far = distToT;
                const blocked = _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
                if (blocked.length === 0) {
                  e.isWindingUp = true;
                  e.windupTimer =
                    w.category === 'sniper' || w.special === 'naginata_curse'
                      ? 0.62
                      : w.special === 'prototype_spring'
                      ? 0.44
                      : 0.28;
                } else {
                  e.fireCooldown = 0.35;
                }
              }
          }
        }
      }
    }
  }

  private halvePlayerAmmo() {
    const resistScale = this.getStatusScale('halveAmmo');
    if (resistScale <= 0) return;
    let changed = false;
    const keepRatio = 1 - 0.5 * resistScale;
    ([1, 2, 3, 4, 5, 6] as WeaponSlotId[]).forEach((slot) => {
      const st = this.slotStates[slot];
      if (st.maxAmmo > 0 && st.ammo > 0) {
        st.ammo = Math.floor(st.ammo * keepRatio);
        changed = true;
      }
    });
    if (changed) {
      this.statusTip = '⚠ 夢よと変わる世の中に：弾薬半減！';
      this.statusTipTimer = 1.6;
      this.pushHudSnapshot();
    }
  }

  private fireBotWeapon(e: EnemyEntity, targetPos: THREE.Vector3) {
    const w = e.weapon;
    const dmgMult = e.armorBonuses.damageMult * (e.atkWeakTimer > 0 ? e.atkWeakMult : 1.0);
    const origin = new THREE.Vector3(e.pos.x, e.pos.y + e.rig.height * 0.65, e.pos.z);
    const baseDir = _v1.copy(targetPos).sub(origin).normalize();
    const hostileAimedAtPlayer =
      this.isHostile(e.id, e.team, 0, 1) &&
      Math.hypot(targetPos.x - this.playerPos.x, targetPos.z - this.playerPos.z) < 0.9;
    if (hostileAimedAtPlayer && this.isSakuraAntiAssistActive()) {
      baseDir.x += (Math.random() - 0.5) * 0.14;
      baseDir.y += (Math.random() - 0.5) * 0.06;
      baseDir.z += (Math.random() - 0.5) * 0.14;
      baseDir.normalize();
    } else if (hostileAimedAtPlayer && this.getWeaponSetBonuses().crowMomentum) {
      baseDir.x += (Math.random() - 0.5) * 0.1;
      baseDir.y += (Math.random() - 0.5) * 0.045;
      baseDir.z += (Math.random() - 0.5) * 0.1;
      baseDir.normalize();
    }
    const color = new THREE.Color(w.accentColor);

    // 1. Melee Weapon (including Kuroikazuchi ranged crimson-black lightning)
    if (w.delivery === 'melee') {
      if (w.special === 'lunge') {
        e.vel.x += baseDir.x * 10;
        e.vel.z += baseDir.z * 10;
      }
      const isBotWindInf = w.special === 'wind_infinite_slash';
      const isBotCrimson = w.special === 'crimson_lightning';
      const meleeReach = isBotWindInf
        ? 6.0
        : w.special === 'naginata_curse'
        ? 8.0
        : isBotCrimson
        ? 5.2
        : w.range;
      _raycaster.set(origin, baseDir);
      _raycaster.far = meleeReach;
      const botWallHits = isBotWindInf || isBotCrimson ? [] : _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
      const botWallDist = botWallHits.length > 0 ? botWallHits[0].distance : meleeReach;
      const swingCenterDist = Math.min(meleeReach * 0.55, Math.max(0.3, botWallDist - 0.15));
      const swingCenter = origin.clone().addScaledVector(baseDir, swingCenterDist);
      const botMinDot =
        w.special === 'dual_crow_charge'
          ? -2
          : isBotWindInf
          ? 0.15
          : w.special === 'naginata_curse'
          ? 0.42
          : 0.68;

      if (
        this.playerRespawnTimer <= 0 &&
        !this.isPlayerStealthActive() &&
        this.isHostile(e.id, e.team, 0, 1)
      ) {
        _v2.set(this.playerPos.x, this.playerPos.y + 1.15, this.playerPos.z);
        const distP = origin.distanceTo(_v2);
        if (distP <= meleeReach + 0.85) {
          _v4.copy(_v2).sub(origin).normalize();
          if (_v4.dot(baseDir) > botMinDot) {
            let occluded = false;
            if (!isBotWindInf && !isBotCrimson) {
              _raycaster.set(origin, _v4);
              _raycaster.far = distP;
              const losP = _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
              occluded = losP.length > 0 && losP[0].distance < distP - 0.12;
            }
            if (!occluded) {
              if (this.takePlayerDamage(Math.max(10, Math.round(w.damage * 0.32 * dmgMult)), e.id, e.team, false, false, e.pos)) {
                if (w.special === 'naginata_curse') {
                  this.spawnPurpleFeetAura(this.playerPos);
                  this.halvePlayerAmmo();
                }
                if (w.special === 'crimson_lightning') {
                  this.inflictPlayerElectrify(4.0);
                }
              }
            }
          }
        }
      }

      for (const other of this.enemies) {
        if (other.isDead || !this.isHostile(e.id, e.team, other.id, other.team)) continue;
        _v2.set(other.pos.x, other.pos.y + other.rig.height * 0.5, other.pos.z);
        const distO = origin.distanceTo(_v2);
        if (distO <= meleeReach + other.rig.hitRadius) {
          _v4.copy(_v2).sub(origin).normalize();
          if (_v4.dot(baseDir) > botMinDot) {
            if (!isBotWindInf && !isBotCrimson) {
              _raycaster.set(origin, _v4);
              _raycaster.far = distO;
              const losO = _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
              if (losO.length > 0 && losO[0].distance < distO - 0.12) {
                continue;
              }
            }
            this.damageEnemy(
              other,
              Math.max(15, Math.round(w.damage * 0.52 * dmgMult)),
              false,
              _v2,
              baseDir,
              w.special,
              e.id,
              e.team,
            );
            if (w.special === 'stun') other.stunTimer = 1.4;
            if (w.special === 'naginata_curse') {
              this.spawnPurpleFeetAura(other.pos);
              other.burstLeft = 0;
              other.fireCooldown = Math.max(other.fireCooldown, 0.95);
            }
          }
        }
      }

      if (isBotWindInf) {
        _dir.copy(baseDir);
        _dir.x += (Math.random() - 0.5) * 0.05;
        _dir.y += (Math.random() - 0.5) * 0.03;
        _dir.z += (Math.random() - 0.5) * 0.05;
        _dir.normalize();
        const windCol = new THREE.Color(w.accentColor);
        this.spawnWindBladeWave(origin, _dir, windCol);
        const endPt = origin.clone().addScaledVector(_dir, 140);
        this.spawnTracer(origin, endPt, windCol, 0.22, 1.8);
        if (
          this.playerRespawnTimer <= 0 &&
          this.playerInvulnTimer <= 0 &&
          !this.isPlayerStealthActive() &&
          this.isHostile(e.id, e.team, 0, 1)
        ) {
          _v3.set(this.playerPos.x, this.playerPos.y + 1.15, this.playerPos.z);
          const toP = _v4.copy(_v3).sub(origin);
          const proj = toP.dot(_dir);
          if (proj > 0) {
            const perpSq = toP.lengthSq() - proj * proj;
            if (perpSq < 0.85 * 0.85) {
              this.takePlayerDamage(Math.max(10, Math.round(w.damage * 0.25 * dmgMult)), e.id, e.team, false, false, e.pos);
            }
          }
        }
        return;
      }

      if (isBotCrimson) {
        _dir.copy(baseDir);
        _dir.x += (Math.random() - 0.5) * 0.05;
        _dir.y += (Math.random() - 0.5) * 0.035;
        _dir.z += (Math.random() - 0.5) * 0.05;
        _dir.normalize();
        _raycaster.set(origin, _dir);
        _raycaster.far = w.range;
        const wallHits = _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
        const focalDist = wallHits.length > 0 ? wallHits[0].distance : Math.min(w.range, 34);
        let endPoint = origin.clone().addScaledVector(_dir, focalDist);

        // Pierce straight through walls to strike hostiles
        let playerHitDist = Infinity;
        if (
          this.playerRespawnTimer <= 0 &&
          this.playerInvulnTimer <= 0 &&
          !this.isPlayerStealthActive() &&
          this.isHostile(e.id, e.team, 0, 1)
        ) {
          _v3.set(this.playerPos.x, this.playerPos.y + 1.15, this.playerPos.z);
          const toP = _v4.copy(_v3).sub(origin);
          const proj = toP.dot(_dir);
          if (proj > 0 && proj <= w.range) {
            const perpSq = toP.lengthSq() - proj * proj;
            if (perpSq < 0.85 * 0.85) playerHitDist = proj;
          }
        }

        const hitMeshes: THREE.Object3D[] = [];
        for (const other of this.enemies) {
          if (other.isDead || other.id === e.id || !this.isHostile(e.id, e.team, other.id, other.team)) continue;
          other.rig.headMesh.userData.enemyRef = other;
          other.rig.bodyMesh.userData.enemyRef = other;
          hitMeshes.push(other.rig.headMesh, other.rig.bodyMesh);
        }
        const enemyHits = _raycaster.intersectObjects(hitMeshes, false);
        const firstEnemyHitDist = enemyHits.length > 0 ? enemyHits[0].distance : Infinity;
        let hitTargetEnemy: EnemyEntity | null = null;

        if (playerHitDist < firstEnemyHitDist) {
          endPoint = origin.clone().addScaledVector(_dir, playerHitDist);
          const hitY = origin.y + _dir.y * playerHitDist;
          const isHead = hitY >= this.playerPos.y + 1.36;
          const baseP = Math.max(10, Math.round(w.damage * 0.22 * dmgMult));
          if (this.takePlayerDamage(Math.round(baseP * (isHead ? 1.5 : 1)), e.id, e.team, isHead, false, e.pos)) {
            this.inflictPlayerElectrify(4.0);
          }
        } else if (enemyHits.length > 0) {
          const hit = enemyHits[0];
          const targetBot = hit.object.userData.enemyRef as EnemyEntity | undefined;
          if (targetBot && !targetBot.isDead) {
            hitTargetEnemy = targetBot;
            const isHead = hit.object.userData.hitPart === 'head';
            const bDmg = Math.round(w.damage * 0.45 * dmgMult * (isHead ? 1.5 : 1));
            this.damageEnemy(targetBot, bDmg, isHead, hit.point, _dir, 'crimson_lightning', e.id, e.team);
            endPoint = hit.point.clone();
          }
        }

        this.spawnCrimsonBlackLightning(origin, endPoint, false);
        this.spawnFallingCrimsonLightning(endPoint, false);
        this.triggerCrimsonChainCascade(
          hitTargetEnemy,
          endPoint,
          Math.max(8, Math.round(w.damage * 0.22 * dmgMult)),
          e.id,
          e.team,
        );
        return;
      }

      if (w.special === 'naginata_curse') {
        _dir.copy(baseDir);
        const spread =
          0.024 + (e.sensDownTimer > 0 ? 0.12 : 0) + (e.softBlindTimer > 0 ? 0.085 : 0);
        _dir.x += (Math.random() - 0.5) * spread;
        _dir.y += (Math.random() - 0.5) * spread * 0.75;
        _dir.z += (Math.random() - 0.5) * spread;
        _dir.normalize();

        _raycaster.set(origin, _dir);
        _raycaster.far = w.range;
        const wallHits = _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
        const wallDist = wallHits.length > 0 ? wallHits[0].distance : w.range;
        let endPoint = origin.clone().addScaledVector(_dir, Math.min(wallDist, 200));

        let playerHitDist = Infinity;
        if (
          this.playerRespawnTimer <= 0 &&
          this.playerInvulnTimer <= 0 &&
          !this.isPlayerStealthActive() &&
          this.isHostile(e.id, e.team, 0, 1)
        ) {
          _v3.set(this.playerPos.x, this.playerPos.y + 1.15, this.playerPos.z);
          const toP = _v4.copy(_v3).sub(origin);
          const proj = toP.dot(_dir);
          if (proj > 0 && proj < wallDist) {
            const perpSq = toP.lengthSq() - proj * proj;
            if (perpSq < 0.72 * 0.72) playerHitDist = proj;
          }
        }

        const hitMeshes: THREE.Object3D[] = [];
        for (const other of this.enemies) {
          if (other.isDead || other.id === e.id || !this.isHostile(e.id, e.team, other.id, other.team)) {
            continue;
          }
          other.rig.headMesh.userData.enemyRef = other;
          other.rig.bodyMesh.userData.enemyRef = other;
          hitMeshes.push(other.rig.headMesh, other.rig.bodyMesh);
        }
        const enemyHits = _raycaster.intersectObjects(hitMeshes, false);
        const firstEnemyHitDist =
          enemyHits.length > 0 && enemyHits[0].distance <= wallDist ? enemyHits[0].distance : Infinity;

        if (playerHitDist < firstEnemyHitDist) {
          endPoint = origin.clone().addScaledVector(_dir, playerHitDist);
          const hitY = origin.y + _dir.y * playerHitDist;
          const isHead = hitY >= this.playerPos.y + 1.36;
          const baseP = Math.max(12, Math.round(w.damage * 0.22 * dmgMult));
          if (this.takePlayerDamage(Math.round(baseP * (isHead ? 1.5 : 1)), e.id, e.team, isHead, false, e.pos)) {
            this.spawnPurpleFeetAura(this.playerPos);
            this.halvePlayerAmmo();
            this.spawnParticles(endPoint, 10, color, 7);
          }
        } else if (enemyHits.length > 0 && firstEnemyHitDist <= wallDist) {
          const hit = enemyHits[0];
          const targetBot = hit.object.userData.enemyRef as EnemyEntity | undefined;
          if (targetBot && !targetBot.isDead) {
            const isHead = hit.object.userData.hitPart === 'head';
            const bDmg = Math.round(w.damage * 0.52 * dmgMult * (isHead ? 1.5 : 1));
            this.damageEnemy(targetBot, bDmg, isHead, hit.point, _dir, w.special, e.id, e.team);
            this.spawnPurpleFeetAura(targetBot.pos);
            targetBot.burstLeft = 0;
            targetBot.fireCooldown = Math.max(targetBot.fireCooldown, 0.95);
            this.spawnParticles(hit.point, 10, color, 7);
            endPoint = hit.point.clone();
          }
        }

        this.spawnTracer(origin, endPoint, color, 0.22, 1.55);
        return;
      }

      if (w.explosionRadius > 0) {
        this.spawnShockwave(swingCenter, w.explosionRadius, color);
        this.spawnParticles(swingCenter, 10, color, 7);
        this.applySplashDamage(swingCenter, w.explosionRadius, w.damage * 0.35 * dmgMult, 'knockback', e.id, e.team, true);
      }
      return;
    }

    // 2. Hitscan / Beam Weapon (SMG, AR, Shotgun, Sniper, Tesla, Cryo, Railgun, Exterminate, Soul)
    if (w.delivery === 'hitscan' || w.delivery === 'beam') {
      const hitMeshes: THREE.Object3D[] = [];
      for (const other of this.enemies) {
        if (other.isDead || other.id === e.id || !this.isHostile(e.id, e.team, other.id, other.team)) {
          continue;
        }
        other.rig.headMesh.userData.enemyRef = other;
        other.rig.bodyMesh.userData.enemyRef = other;
        hitMeshes.push(other.rig.headMesh, other.rig.bodyMesh);
      }

      const aimSpread =
        w.spread +
        0.028 +
        (e.sensDownTimer > 0 ? 0.12 : 0) +
        (e.softBlindTimer > 0 ? 0.085 : 0);
      const burnDpsOverride = w.archetype === 'soul_sniper' ? Math.round(28 * dmgMult) : undefined;
      const widthScale =
        w.archetype === 'exterminate_laser'
          ? 2.8
          : w.archetype === 'railgun'
          ? 2.0
          : w.archetype === 'inori_kouka'
          ? 1.75
          : w.archetype === 'anima_ghostwriter'
          ? 1.45
          : w.archetype === 'sloth_creature'
          ? 1.35
          : 1.0;

      for (let p = 0; p < w.pellets; p++) {
        _dir.copy(baseDir);
        _dir.x += (Math.random() - 0.5) * aimSpread * 2;
        _dir.y += (Math.random() - 0.5) * aimSpread * 2;
        _dir.z += (Math.random() - 0.5) * aimSpread * 2;
        _dir.normalize();

        _raycaster.set(origin, _dir);
        _raycaster.far = w.range;

        const worldHits = _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
        let wallDist =
          w.special === 'wall_pierce'
            ? w.range
            : worldHits.length > 0
            ? worldHits[0].distance
            : w.range;

        // Forward Deployable Shields intercept hostile bot hitscan/beams
        let hitShield: DeployShieldEntity | null = null;
        if (this.deployShields.length > 0 && this.isHostile(e.id, e.team, 0, 1)) {
          const shieldMeshes: THREE.Mesh[] = [];
          for (const ds of this.deployShields) {
            ds.shieldMesh.userData.shieldRef = ds;
            shieldMeshes.push(ds.shieldMesh);
          }
          const shHits = _raycaster.intersectObjects(shieldMeshes, false);
          if (shHits.length > 0 && shHits[0].distance < wallDist) {
            wallDist = shHits[0].distance;
            hitShield = shHits[0].object.userData.shieldRef as DeployShieldEntity;
          }
        }

        let endPoint = _v2.copy(origin).addScaledVector(_dir, wallDist);

        // Check ray hit vs Player (cylinder/sphere approximation + head height check)
        let playerHitDist = Infinity;
        if (
          this.playerRespawnTimer <= 0 &&
          this.playerInvulnTimer <= 0 &&
          !this.isPlayerStealthActive() &&
          this.isHostile(e.id, e.team, 0, 1)
        ) {
          _v3.set(this.playerPos.x, this.playerPos.y + 1.15, this.playerPos.z);
          const toP = _v4.copy(_v3).sub(origin);
          const proj = toP.dot(_dir);
          if (proj > 0 && proj < wallDist) {
            const perpSq = toP.lengthSq() - proj * proj;
            if (perpSq < 0.78 * 0.78) {
              playerHitDist = proj;
            }
          }
        }

        const enemyHits = _raycaster.intersectObjects(hitMeshes, false);
        const firstEnemyHitDist =
          enemyHits.length > 0 && enemyHits[0].distance <= wallDist
            ? enemyHits[0].distance
            : Infinity;

        if (hitShield && wallDist < playerHitDist && wallDist < firstEnemyHitDist) {
          const shDmg = Math.max(4, Math.round(w.damage * 0.45 * dmgMult));
          this.damageDeployShield(hitShield, shDmg, endPoint);
        }

        if (playerHitDist < firstEnemyHitDist) {
          endPoint = origin.clone().addScaledVector(_dir, playerHitDist);
          const hitY = origin.y + _dir.y * playerHitDist;
          const isHead = hitY >= this.playerPos.y + 1.36;
          const baseP = Math.min(62, Math.max(4, Math.round(w.damage * 0.32 * dmgMult)));
          const pDmg = Math.round(baseP * (isHead ? 1.5 : 1));
          if (this.takePlayerDamage(pDmg, e.id, e.team, isHead, false, e.pos)) {
            if (w.special === 'burn') {
              this.applyPlayerBurn(2.6, w.archetype === 'soul_sniper' ? 14 : 10, e.id, e.team);
            }
            if (w.special === 'wind_blind') {
              this.applyPlayerBlind(2.4);
            }
            if (w.special === 'slow_bleed') {
              this.applyPlayerSlow(3.4);
              this.applyPlayerBleed(4.0, 16, e.id, e.team);
            }
            if (w.special === 'prototype_dlxxxvi') {
              this.applyPlayerSlow(3.5);
            }
            if (w.special === 'blind_nojump') {
              this.applyPlayerBlind(2.4);
              this.applyPlayerNoJump(4.2);
            }
            if (w.special === 'sens_down' || w.special === 'deadly_access') {
              this.applyPlayerSensDown(4.5);
            }
            if (w.special === 'deadly_access') {
              this.applyPlayerSlow(4.2);
            }
            if (w.special === 'atk_halve' || w.special === 'atk_weaken_33') {
              const wMult = w.special === 'atk_weaken_33' ? 0.67 : 0.5;
              this.applyPlayerWeak(5.0, wMult);
            }
            if (w.special === 'shotgun_lifesteal') {
              e.hp = Math.min(e.maxHp, e.hp + 4);
            }
            this.spawnParticles(endPoint, 6, color, 5);
            if (w.special === 'chain') {
              this.triggerChainLightning(null, endPoint, Math.round(w.damage * 0.38 * dmgMult), color, e.id, e.team);
            }
            if (w.special === 'cyan_frost') {
              this.applyPlayerSlow(2.4);
            }
            if (w.special === 'cyan_echo') {
              this.applyPlayerSlow(1.8);
              this.triggerChainLightning(
                null,
                endPoint,
                Math.round(w.damage * 0.34 * dmgMult),
                color,
                e.id,
                e.team,
                1,
                1.8,
              );
            }
            if (w.special === 'cyan_nova') {
              this.applyPlayerSlow(3.0);
            }
          }
        } else if (enemyHits.length > 0 && firstEnemyHitDist <= wallDist) {
          const hitEnemiesSeen = new Set<number>();
          let pierced = 0;
          for (const hit of enemyHits) {
            if (hit.distance > wallDist) break;
            const targetBot = hit.object.userData.enemyRef as EnemyEntity | undefined;
            if (!targetBot || targetBot.isDead || hitEnemiesSeen.has(targetBot.id)) continue;
            hitEnemiesSeen.add(targetBot.id);

            const isHead = hit.object.userData.hitPart === 'head';
            const bDmg = Math.max(6, Math.round(w.damage * 0.52 * dmgMult * (isHead ? 1.5 : 1)));
            this.damageEnemy(
              targetBot,
              bDmg,
              isHead,
              hit.point,
              _dir,
              w.special,
              e.id,
              e.team,
              burnDpsOverride,
            );
            this.spawnParticles(hit.point, 5, color, 5);
            if (w.special === 'chain') {
              this.triggerChainLightning(
                targetBot,
                hit.point,
                Math.round(w.damage * 0.4 * dmgMult),
                color,
                e.id,
                e.team,
              );
            }
            if (w.special === 'cryo') targetBot.slowTimer = 2.6;
            if (w.special === 'cyan_frost') {
              targetBot.slowTimer = Math.max(targetBot.slowTimer, 2.4);
            }
            if (w.special === 'cyan_echo') {
              targetBot.slowTimer = Math.max(targetBot.slowTimer, 1.8);
              this.triggerChainLightning(
                targetBot,
                hit.point,
                Math.round(w.damage * 0.32 * dmgMult),
                color,
                e.id,
                e.team,
                1,
                1.8,
              );
            }
            if (w.special === 'cyan_nova') {
              targetBot.slowTimer = Math.max(targetBot.slowTimer, 3.0);
            }
            if (w.special === 'prototype_dlxxxvi') {
              targetBot.slowTimer = Math.max(targetBot.slowTimer, 4.2);
            }
            if (w.special === 'deadly_access') {
              targetBot.slowTimer = Math.max(targetBot.slowTimer, 4.5);
              targetBot.sensDownTimer = Math.max(targetBot.sensDownTimer, 4.5);
            }
            if (w.special === 'wind_blind') targetBot.blindTimer = 3.0;
            if (w.special === 'sens_down') targetBot.sensDownTimer = 4.5;
            if (w.special === 'atk_halve' || w.special === 'atk_weaken_33') {
              const wMult = w.special === 'atk_weaken_33' ? 0.67 : 0.5;
              targetBot.atkWeakTimer = Math.max(targetBot.atkWeakTimer, 5.0);
              targetBot.atkWeakMult = Math.min(targetBot.atkWeakMult, wMult);
            }
            if (w.special === 'shotgun_lifesteal') e.hp = Math.min(e.maxHp, e.hp + 4);
            endPoint = hit.point.clone();
            pierced++;
            if (w.special === 'cyan_echo') {
              if (pierced >= 2) break;
            } else if (w.special !== 'pierce' || pierced >= 3) break;
          }
        }

        if (w.explosionRadius > 0) {
          this.spawnShockwave(endPoint, w.explosionRadius, color);
          this.applySplashDamage(
            endPoint,
            w.explosionRadius,
            w.damage * 0.35 * dmgMult,
            w.special === 'cyan_nova' ? 'cyan_nova' : 'knockback',
            e.id,
            e.team,
          );
        }

        this.spawnTracer(
          origin,
          endPoint,
          color,
          w.archetype === 'exterminate_laser' ? 0.25 : w.archetype === 'inori_kouka' ? 0.14 : w.category === 'sniper' ? 0.2 : 0.08,
          widthScale,
        );
      }
      return;
    }

    // 3. Projectile Weapon (Grenade Launcher, Flamethrower, RPG, Mortar, Disc Launcher, Vortex Cannon, Prototype Spring)
    const isProtoSpring = w.special === 'prototype_spring';
    if (isProtoSpring && Math.random() < 0.42) {
      // Bot uses charged 3-way thick violet laser burst
      const hitMeshes: THREE.Object3D[] = [];
      for (const other of this.enemies) {
        if (other.isDead || other.id === e.id || !this.isHostile(e.id, e.team, other.id, other.team)) continue;
        other.rig.headMesh.userData.enemyRef = other;
        other.rig.bodyMesh.userData.enemyRef = other;
        hitMeshes.push(other.rig.headMesh, other.rig.bodyMesh);
      }
      const botRight = new THREE.Vector3().crossVectors(baseDir, _up).normalize();
      if (botRight.lengthSq() < 0.001) botRight.set(1, 0, 0);
      const beamCol = new THREE.Color(0x7b68ee);
      for (const yawAngle of [-0.38, 0, 0.38]) {
        _dir
          .copy(baseDir)
          .multiplyScalar(Math.cos(yawAngle))
          .addScaledVector(botRight, Math.sin(yawAngle))
          .normalize();
        _raycaster.set(origin, _dir);
        _raycaster.far = w.range;
        const wallHits = _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
        const wallDist = wallHits.length > 0 ? wallHits[0].distance : w.range;
        let endPoint = origin.clone().addScaledVector(_dir, wallDist);

        let playerHitDist = Infinity;
        if (
          this.playerRespawnTimer <= 0 &&
          this.playerInvulnTimer <= 0 &&
          !this.isPlayerStealthActive() &&
          this.isHostile(e.id, e.team, 0, 1)
        ) {
          _v3.set(this.playerPos.x, this.playerPos.y + 1.15, this.playerPos.z);
          const toP = _v4.copy(_v3).sub(origin);
          const proj = toP.dot(_dir);
          if (proj > 0 && proj < wallDist && toP.lengthSq() - proj * proj < 0.78 * 0.78) {
            playerHitDist = proj;
          }
        }
        const enemyHits = _raycaster.intersectObjects(hitMeshes, false);
        const firstEnemyHitDist =
          enemyHits.length > 0 && enemyHits[0].distance <= wallDist ? enemyHits[0].distance : Infinity;
        if (playerHitDist < firstEnemyHitDist) {
          endPoint = origin.clone().addScaledVector(_dir, playerHitDist);
          const pDmg = Math.max(10, Math.round(28 * dmgMult));
          if (this.takePlayerDamage(pDmg, e.id, e.team, false, false, e.pos)) {
            e.hp = Math.min(e.maxHp, e.hp + 8);
            if (Math.random() < 0.33) {
              this.applyPlayerSensDown(4.2);
            }
          }
        } else if (enemyHits.length > 0 && firstEnemyHitDist <= wallDist) {
          const hit = enemyHits[0];
          const targetBot = hit.object.userData.enemyRef as EnemyEntity | undefined;
          if (targetBot && !targetBot.isDead) {
            this.damageEnemy(
              targetBot,
              Math.round(52 * dmgMult),
              false,
              hit.point,
              _dir,
              'prototype_spring',
              e.id,
              e.team,
            );
            e.hp = Math.min(e.maxHp, e.hp + 8);
            endPoint = hit.point.clone();
          }
        }
        this.spawnTracer(origin, endPoint, beamCol, 0.36, 4.5);
        this.spawnTracer(origin, endPoint, new THREE.Color(0xe6e2ff), 0.34, 1.9);
      }
      this.spawnShockwave(origin, 1.4, beamCol);
      return;
    }

    const isDisc = w.archetype === 'disc_launcher';
    const isVortex = w.special === 'vortex';
    const isFlame = w.archetype === 'flamethrower';
    const isLethalDrone = w.special === 'lethal_drone';
    const pelletCount = isProtoSpring ? 5 : w.pellets;

    for (let p = 0; p < pelletCount; p++) {
      _dir.copy(baseDir);
      if (w.gravityScale > 0) {
        // Compensate slightly upward for lobbed weapons like Grenade Launcher & Mortar
        const dist = origin.distanceTo(targetPos);
        _dir.y += Math.min(0.45, dist * 0.008 * w.gravityScale);
      }
      _dir.x += (Math.random() - 0.5) * (w.spread + 0.025) * 2;
      _dir.y += (Math.random() - 0.5) * (w.spread + 0.02) * 2;
      _dir.z += (Math.random() - 0.5) * (w.spread + 0.025) * 2;
      _dir.normalize();

      const sc = isProtoSpring
        ? 1.55
        : isLethalDrone
        ? 1.35
        : isFlame
        ? 1.45
        : isVortex
        ? 1.65
        : w.archetype === 'mortar'
        ? 1.55
        : 1.25;
      const mesh = this.createProjectileVisual(color, {
        scale: sc,
        isDisc,
        isVortex,
        isFlame,
        isHoming: isProtoSpring || isLethalDrone,
        isMissile: isLethalDrone,
        isDrone: isLethalDrone,
      });
      mesh.position.copy(origin).addScaledVector(_dir, 0.55);
      this.scene.add(mesh);

      this.projectiles.push({
        active: true,
        ownerId: e.id,
        ownerTeam: e.team,
        mesh,
        pos: mesh.position.clone(),
        vel: _dir.clone().multiplyScalar(Math.max(22, w.projectileSpeed)),
        gravityScale: w.gravityScale,
        damage: isProtoSpring
          ? Math.max(8, Math.round(14 * dmgMult))
          : Math.min(105, Math.max(8, Math.round(w.damage * 0.45 * dmgMult))),
        explosionRadius: w.explosionRadius,
        special: w.special,
        bouncesLeft: w.special === 'ricochet' ? 3 : 0,
        life: isFlame ? 0.68 : 3.4,
        color,
        isVortex,
        isFlame,
        isHoming: isProtoSpring || isLethalDrone,
        homingTurnRate: isLethalDrone ? 4.8 : isProtoSpring ? 3.8 : 0,
        isMissile: isLethalDrone,
        isDrone: isLethalDrone,
        trailAccum: 0,
        prevTrailPos: mesh.position.clone(),
      });
    }
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.detonateProjectile(p, i);
        continue;
      }

      if (p.gravityScale > 0) {
        p.vel.y -= 16 * p.gravityScale * dt;
      }

      // Smooth homing steering toward closest hostile target (or synced MP targetNetId)
      if (p.isHoming) {
        const speed = p.vel.length();
        if (speed > 0.1) {
          _dir.copy(p.vel).divideScalar(speed);
          let bestScore = Infinity;
          let foundTarget = false;

          if (p.visualOnly && p.targetNetId) {
            if (p.targetNetId === this.localPlayerId && this.playerRespawnTimer <= 0) {
              _v2.set(this.playerPos.x, this.playerPos.y + 1.15, this.playerPos.z);
              _v4.copy(_v2).sub(p.pos);
              if (_v4.lengthSq() > 0.06) {
                _v4.normalize();
                foundTarget = true;
              }
            } else {
              const targetNet = this.enemies.find((e) => e.netId === p.targetNetId && !e.isDead);
              if (targetNet) {
                _v2.set(targetNet.pos.x, targetNet.pos.y + targetNet.rig.height * 0.56, targetNet.pos.z);
                _v4.copy(_v2).sub(p.pos);
                if (_v4.lengthSq() > 0.06) {
                  _v4.normalize();
                  foundTarget = true;
                }
              }
            }
          }

          if (!foundTarget) {
            for (const e of this.enemies) {
              if (e.isDead || e.invulnTimer > 0) continue;
              if (p.visualOnly) {
                if (e.netId && p.senderNetId && e.netId === p.senderNetId) continue;
                if (this.activeGameMode !== 'free_for_all' && e.team === p.ownerTeam) continue;
              } else if (!this.isHostile(p.ownerId, p.ownerTeam, e.id, e.team)) {
                continue;
              }
              if (
                e.netStealth &&
                !e.isAlly &&
                !(p.ownerId === 0 && !p.visualOnly && this.getWeaponSetBonuses().crowMomentum)
              ) {
                continue;
              }
              _v2.set(e.pos.x, e.pos.y + e.rig.height * 0.56, e.pos.z);
              _v3.copy(_v2).sub(p.pos);
              const dist = _v3.length();
              if (dist > 68 || dist < 0.25) continue;
              _v3.divideScalar(dist);
              const dot = _v3.dot(_dir);
              if (dot < -0.25 && dist > 18) continue;
              const score = dist - dot * 14;
              if (score < bestScore) {
                bestScore = score;
                _v4.copy(_v3);
                foundTarget = true;
              }
            }

            const hostileToLocal = p.visualOnly
              ? this.activeGameMode === 'free_for_all' || p.ownerTeam !== this.localPlayerTeam
              : this.isHostile(p.ownerId, p.ownerTeam, 0, 1);

            if (
              p.ownerId !== 0 &&
              this.playerRespawnTimer <= 0 &&
              this.playerInvulnTimer <= 0 &&
              !this.isPlayerStealthActive() &&
              hostileToLocal
            ) {
              _v2.set(this.playerPos.x, this.playerPos.y + 1.15, this.playerPos.z);
              _v3.copy(_v2).sub(p.pos);
              const distP = _v3.length();
              if (distP > 0.25 && distP <= 68) {
                _v3.divideScalar(distP);
                const dotP = _v3.dot(_dir);
                if (dotP >= -0.25 || distP <= 18) {
                  const scoreP = distP - dotP * 14;
                  if (scoreP < bestScore) {
                    bestScore = scoreP;
                    _v4.copy(_v3);
                    foundTarget = true;
                  }
                }
              }
            }
          }

          if (foundTarget) {
            const steer = Math.min(1, (p.homingTurnRate ?? 5.5) * dt);
            _dir.lerp(_v4, steer).normalize();
            p.vel.copy(_dir).multiplyScalar(speed);
          }
        }
      }

      const stepLen = p.vel.length() * dt;
      _dir.copy(p.vel).normalize();
      _raycaster.set(p.pos, _dir);
      _raycaster.far = stepLen + 0.35;

      const wallHits = _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
      if (wallHits.length > 0) {
        const hit = wallHits[0];
        if (p.bouncesLeft > 0 && hit.face) {
          p.bouncesLeft--;
          _normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
          p.vel.reflect(_normal);
          p.pos.copy(hit.point).addScaledVector(_normal, 0.2);
          p.mesh.position.copy(p.pos);
          this.spawnParticles(hit.point, 5, p.color, 5);
          continue;
        } else {
          p.pos.copy(hit.point);
          this.detonateProjectile(p, i);
          continue;
        }
      }

      // Check hostile projectiles against Forward Deployable Shields
      if (
        !p.visualOnly &&
        this.deployShields.length > 0 &&
        p.ownerId !== 0 &&
        this.isHostile(p.ownerId, p.ownerTeam, 0, 1)
      ) {
        const shieldMeshes: THREE.Mesh[] = [];
        for (const ds of this.deployShields) {
          ds.shieldMesh.userData.shieldRef = ds;
          shieldMeshes.push(ds.shieldMesh);
        }
        const shHits = _raycaster.intersectObjects(shieldMeshes, false);
        if (shHits.length > 0) {
          const ds = shHits[0].object.userData.shieldRef as DeployShieldEntity;
          this.damageDeployShield(ds, Math.max(8, Math.round(p.damage * 0.8)), shHits[0].point);
          this.spawnParticles(shHits[0].point, 8, new THREE.Color(ds.def.accentColor), 6);
          this.removeProjectile(i);
          continue;
        }
      }

      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      if (p.mesh.userData.spinRing) {
        const ring = p.mesh.userData.spinRing as THREE.Object3D;
        ring.rotation.y += dt * 9;
        ring.rotation.x += dt * 5;
      }
      if ((p.isMissile || p.isDrone) && stepLen > 0.001) {
        p.mesh.lookAt(_v1.copy(p.pos).add(_dir));
      }

      if (!p.isFlame) {
        const trailInterval = p.isHoming || p.isMissile || p.isDrone ? 0.018 : 0.028;
        p.trailAccum = (p.trailAccum ?? 0) + dt;
        if (p.trailAccum >= trailInterval) {
          p.trailAccum = 0;
          if (p.prevTrailPos) {
            const trailDur = p.isHoming || p.isMissile || p.isDrone ? 0.36 : 0.24;
            const trailWidth = p.isDrone ? 1.95 : p.isHoming ? 2.1 : p.isMissile ? 1.85 : p.isVortex ? 2.3 : 1.5;
            this.spawnTracer(p.prevTrailPos, p.pos, p.color, trailDur, trailWidth);
            p.prevTrailPos.copy(p.pos);
          } else {
            p.prevTrailPos = p.pos.clone();
          }
          if (p.isHoming || p.isMissile || p.isDrone) {
            this.spawnParticles(
              p.pos,
              1,
              p.isDrone
                ? new THREE.Color(0x60a5fa)
                : p.special === 'prototype_spring'
                ? new THREE.Color(0xb4a7fa)
                : p.color,
              1.6,
            );
          }
        }
      }

      if (p.visualOnly) {
        // Check visual proximity contact so remote visual projectiles cleanly pop on arrival
        let visualHit = false;
        const hostileToLocal = this.activeGameMode === 'free_for_all' || p.ownerTeam !== this.localPlayerTeam;
        if (hostileToLocal && this.playerRespawnTimer <= 0) {
          _v1.set(this.playerPos.x, this.playerPos.y + 1.15, this.playerPos.z);
          if (_v1.distanceTo(p.pos) < (p.isFlame ? 1.05 : 0.85)) {
            visualHit = true;
          }
        }
        if (!visualHit) {
          for (const e of this.enemies) {
            if (e.isDead || (e.netId && p.senderNetId && e.netId === p.senderNetId)) continue;
            if (this.activeGameMode !== 'free_for_all' && e.team === p.ownerTeam) continue;
            _v1.set(e.pos.x, e.pos.y + e.rig.height * 0.5, e.pos.z);
            if (_v1.distanceTo(p.pos) < e.rig.hitRadius + (p.isFlame ? 0.7 : 0.45)) {
              visualHit = true;
              break;
            }
          }
        }
        if (visualHit) {
          this.detonateProjectile(p, i);
        }
        continue;
      }

      // Check collision against hostile Bots
      let hitBot: EnemyEntity | null = null;
      for (const e of this.enemies) {
        if (e.isDead || e.invulnTimer > 0) continue;
        if (!this.isHostile(p.ownerId, p.ownerTeam, e.id, e.team)) continue;
        _v1.set(e.pos.x, e.pos.y + e.rig.height * 0.5, e.pos.z);
        if (_v1.distanceTo(p.pos) < e.rig.hitRadius + (p.isFlame ? 0.75 : p.isHoming ? 0.55 : 0.38)) {
          hitBot = e;
          break;
        }
      }

      if (hitBot) {
        if (p.explosionRadius > 0 || p.isVortex) {
          this.detonateProjectile(p, i);
        } else {
          const isHead = p.pos.y >= hitBot.pos.y + hitBot.rig.height * 0.74;
          const dmg = Math.round(p.damage * (isHead ? 1.5 : 1));
          this.mpDamageWeaponOverride = p.weaponId ?? '';
          this.damageEnemy(hitBot, dmg, isHead, p.pos, _dir, p.special, p.ownerId, p.ownerTeam);
          this.mpDamageWeaponOverride = '';
          if (p.special === 'prototype_spring' && p.ownerId === 0) {
            this.healPlayerFromPrototypeSpring(3, 3, false);
          }
          this.spawnParticles(p.pos, isHead ? 12 : 8, p.color, 6);
          this.removeProjectile(i);
        }
        continue;
      }

      // Check collision against Player if projectile is hostile to player
      if (
        p.ownerId !== 0 &&
        this.playerRespawnTimer <= 0 &&
        this.playerInvulnTimer <= 0 &&
        this.isHostile(p.ownerId, p.ownerTeam, 0, 1)
      ) {
        _v1.set(this.playerPos.x, this.playerPos.y + 1.15, this.playerPos.z);
        if (_v1.distanceTo(p.pos) < (p.isFlame ? 1.1 : 0.85)) {
          if (p.explosionRadius > 0 || p.isVortex) {
            this.detonateProjectile(p, i);
          } else {
            const isHead = p.pos.y >= this.playerPos.y + 1.36;
            const baseP = Math.min(45, Math.max(6, Math.round(p.damage * 0.72)));
            _v2.copy(p.pos).addScaledVector(_dir, -0.6);
            if (this.takePlayerDamage(Math.round(baseP * (isHead ? 1.5 : 1)), p.ownerId, p.ownerTeam, isHead, false, _v2)) {
              this.spawnParticles(p.pos, 7, p.color, 5);
              if (p.special === 'prototype_spring' && Math.random() < 0.33) {
                this.applyPlayerSensDown(4.2);
              }
            }
            this.removeProjectile(i);
          }
          continue;
        }
      }
    }
  }

  private detonateProjectile(p: ProjectileEntity, index: number) {
    if (p.visualOnly) {
      if (p.explosionRadius > 0 || p.isVortex) {
        this.spawnShockwave(p.pos, Math.min(8, p.explosionRadius || 3), p.color);
        this.spawnParticles(p.pos, p.isFlame ? 5 : 12, p.color, p.isFlame ? 4 : 8);
      } else {
        this.spawnParticles(p.pos, 6, p.color, 5);
      }
      this.removeProjectile(index);
      return;
    }

    if (p.isVortex) {
      this.spawnVortex(
        p.pos,
        p.damage,
        p.explosionRadius,
        p.color,
        p.ownerId,
        p.ownerTeam,
        p.weaponId
          ? { duration: 4.2, weaponId: p.weaponId, pullStrength: 68, tickDmg: 24 }
          : undefined,
      );
      if (this.isMultiplayer && p.ownerId === 0) {
        this.mpClient?.sendImmediate({
          type: 'combat:fx',
          kind: 'shockwave',
          startX: p.pos.x,
          startY: Math.max(1.2, p.pos.y),
          startZ: p.pos.z,
          colorHex: `#${p.color.getHexString()}`,
          radius: p.explosionRadius,
        });
      }
      this.removeProjectile(index);
      return;
    }

    if (p.explosionRadius > 0) {
      this.spawnShockwave(p.pos, p.explosionRadius, p.color);
      this.spawnParticles(p.pos, p.isFlame ? 6 : 18, p.color, p.isFlame ? 4 : 10);
      if (p.ownerId === 0 && !p.isFlame) {
        soundEngine.playExplosion(p.explosionRadius / 8);
        this.cameraShake = Math.min(0.2, this.cameraShake + 0.08);
      }
      if (this.isMultiplayer && p.ownerId === 0) {
        this.mpClient?.sendImmediate({
          type: 'combat:fx',
          kind: 'shockwave',
          startX: p.pos.x,
          startY: p.pos.y,
          startZ: p.pos.z,
          colorHex: `#${p.color.getHexString()}`,
          radius: p.explosionRadius,
        });
      }
      this.mpDamageWeaponOverride = p.weaponId ?? '';
      this.applySplashDamage(p.pos, p.explosionRadius, p.damage, p.special, p.ownerId, p.ownerTeam);
      this.mpDamageWeaponOverride = '';
    } else {
      this.spawnParticles(p.pos, 6, p.color, 5);
    }
    this.removeProjectile(index);
  }

  private removeProjectile(index: number) {
    const p = this.projectiles[index];
    this.scene.remove(p.mesh);
    this.disposeProjectileMesh(p.mesh);
    this.projectiles.splice(index, 1);
  }

  private spawnVortex(
    pos: THREE.Vector3,
    damage: number,
    radius: number,
    color: THREE.Color,
    ownerId: number,
    ownerTeam: number,
    opts?: { duration?: number; weaponId?: string; pullStrength?: number; tickDmg?: number },
  ) {
    const duration = opts?.duration ?? 1.9;
    const geo = new THREE.OctahedronGeometry(opts?.weaponId ? 1.25 : 0.9, 1);
    const mat = new THREE.MeshBasicMaterial({
      color,
      wireframe: true,
      transparent: true,
      opacity: 0.9,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    mesh.position.y = Math.max(1.2, pos.y);
    this.scene.add(mesh);
    soundEngine.playExplosion(0.7);
    this.vortexes.push({
      ownerId,
      ownerTeam,
      pos: mesh.position.clone(),
      timer: duration,
      maxTime: duration,
      damage,
      radius,
      color: color.clone(),
      mesh,
      weaponId: opts?.weaponId,
      pullStrength: opts?.pullStrength ?? 42,
      tickDmg: opts?.tickDmg,
      tickTimer: opts?.tickDmg ? 0.45 : undefined,
    });
  }

  private updateVortexes(dt: number) {
    for (let i = this.vortexes.length - 1; i >= 0; i--) {
      const v = this.vortexes[i];
      v.timer -= dt;
      v.mesh.rotation.y += dt * 7;
      v.mesh.rotation.x += dt * 4;
      const pulse = 1 + Math.sin(v.timer * 14) * 0.2;
      v.mesh.scale.setScalar(pulse);
      if (Math.random() < 0.35) {
        const ang = Math.random() * Math.PI * 2;
        const ringPt = new THREE.Vector3(
          v.pos.x + Math.cos(ang) * (v.radius * 0.45),
          v.pos.y + (Math.random() - 0.5) * 1.4,
          v.pos.z + Math.sin(ang) * (v.radius * 0.45),
        );
        this.spawnParticles(ringPt, 1, v.color, 2.5);
      }

      // Pull nearby hostile bots inward
      const pull = v.pullStrength ?? 42;
      for (const e of this.enemies) {
        if (e.isDead || !this.isHostile(v.ownerId, v.ownerTeam, e.id, e.team)) continue;
        _v1.copy(v.pos).sub(e.pos);
        _v1.y = 0;
        const d = _v1.length();
        if (d < v.radius && d > 0.5) {
          _v1.normalize();
          e.vel.x += _v1.x * pull * dt;
          e.vel.z += _v1.z * pull * dt;
        }
      }

      // Pull hostile player slightly inward
      if (
        v.ownerId !== 0 &&
        this.playerRespawnTimer <= 0 &&
        this.isHostile(v.ownerId, v.ownerTeam, 0, 1)
      ) {
        _v1.copy(v.pos).sub(this.playerPos);
        _v1.y = 0;
        const dP = _v1.length();
        if (dP < v.radius && dP > 0.8) {
          _v1.normalize();
          this.playerVel.x += _v1.x * 16 * dt;
          this.playerVel.z += _v1.z * 16 * dt;
        }
      }

      if (v.tickDmg && v.tickDmg > 0 && v.tickTimer !== undefined) {
        v.tickTimer -= dt;
        if (v.tickTimer <= 0) {
          v.tickTimer = 0.55;
          this.mpDamageWeaponOverride = v.weaponId ?? '';
          this.applySplashDamage(v.pos, v.radius * 0.82, v.tickDmg, 'none', v.ownerId, v.ownerTeam, true);
          this.mpDamageWeaponOverride = '';
        }
      }

      if (v.timer <= 0) {
        this.spawnShockwave(v.pos, v.radius, v.color);
        this.spawnParticles(v.pos, 24, v.color, 12);
        soundEngine.playExplosion(1.2);
        this.mpDamageWeaponOverride = v.weaponId ?? '';
        this.applySplashDamage(v.pos, v.radius, v.damage, 'knockback', v.ownerId, v.ownerTeam);
        this.mpDamageWeaponOverride = '';
        this.scene.remove(v.mesh);
        v.mesh.geometry.dispose();
        (v.mesh.material as THREE.Material).dispose();
        this.vortexes.splice(i, 1);
      }
    }
  }

  private updateTracersAndShockwaves(dt: number) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        (t.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = (t.life / t.maxLife) * 0.9;
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      } else {
        const prog = 1 - s.life / s.maxLife;
        s.mesh.scale.setScalar(0.4 + prog * s.maxRadius);
        (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - prog) * 0.55;
      }
    }

    for (let i = this.windBlades.length - 1; i >= 0; i--) {
      const wb = this.windBlades[i];
      wb.life -= dt;
      if (wb.life <= 0) {
        this.scene.remove(wb.mesh);
        (wb.mesh.material as THREE.Material).dispose();
        this.windBlades.splice(i, 1);
      } else {
        wb.pos.addScaledVector(wb.vel, dt);
        wb.mesh.position.copy(wb.pos);
        const prog = 1 - wb.life / wb.maxLife;
        const spreadScale = 1 + prog * 2.4;
        wb.mesh.scale.set(spreadScale, spreadScale, 1 + prog * 0.5);
        (wb.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - prog) * 0.92);
      }
    }

    for (let i = this.purpleAuras.length - 1; i >= 0; i--) {
      const aura = this.purpleAuras[i];
      aura.life -= dt;
      if (aura.life <= 0) {
        this.scene.remove(aura.group);
        (aura.pool.material as THREE.Material).dispose();
        (aura.pillar.material as THREE.Material).dispose();
        (aura.ring.material as THREE.Material).dispose();
        for (const t of aura.tendrils) {
          (t.material as THREE.Material).dispose();
        }
        this.purpleAuras.splice(i, 1);
      } else {
        const prog = 1 - aura.life / aura.maxLife;
        const crawl = Math.min(1, prog / 0.32);
        const easeCrawl = 1 - (1 - crawl) * (1 - crawl) * (1 - crawl);
        const fade = prog < 0.55 ? 1 : Math.max(0, 1 - (prog - 0.55) / 0.45);

        aura.pool.scale.setScalar(0.35 + easeCrawl * 0.95 + prog * 0.25);
        (aura.pool.material as THREE.MeshBasicMaterial).opacity = fade * 0.88;

        aura.ring.scale.setScalar(0.45 + easeCrawl * 0.95 + prog * 0.3);
        aura.ring.rotation.z += dt * 2.8;
        (aura.ring.material as THREE.MeshBasicMaterial).opacity = fade * 0.84;

        aura.pillar.scale.set(
          0.65 + prog * 0.65,
          0.12 + easeCrawl * 0.95 + prog * 0.2,
          0.65 + prog * 0.65,
        );
        aura.pillar.position.y = 0.1 + easeCrawl * 0.85;
        aura.pillar.rotation.y -= dt * 3.1;
        (aura.pillar.material as THREE.MeshBasicMaterial).opacity = fade * 0.62;

        const spread = 0.65 + easeCrawl * 0.55;
        for (let idx = 0; idx < aura.tendrils.length; idx++) {
          const tendril = aura.tendrils[idx];
          tendril.position.y = -0.3 + easeCrawl * 0.34;
          tendril.scale.set(spread, 0.1 + easeCrawl * 1.12, spread);
          tendril.rotation.y += dt * (idx % 2 === 0 ? 1.8 : -1.5);
          (tendril.material as THREE.MeshBasicMaterial).opacity =
            fade * (idx % 2 === 0 ? 0.9 : 0.84);
        }
      }
    }

    // Staggered crimson-black falling lightning chain cascade
    for (let i = this.pendingCrimsonChains.length - 1; i >= 0; i--) {
      const chain = this.pendingCrimsonChains[i];
      chain.delay -= dt;
      if (chain.delay > 0) continue;
      this.pendingCrimsonChains.splice(i, 1);
      if (chain.hopsLeft <= 0) continue;

      let best: EnemyEntity | null = null;
      let bestDist = 18.5;

      for (const cand of this.enemies) {
        if (cand.isDead || cand.hp <= 0 || cand.invulnTimer > 0 || chain.visited.has(cand.id)) {
          continue;
        }
        if (!this.isHostile(chain.attackerId, chain.attackerTeam, cand.id, cand.team)) continue;
        _v2.set(cand.pos.x, cand.pos.y + cand.rig.height * 0.55, cand.pos.z);
        const d = chain.fromPos.distanceTo(_v2);
        if (d < bestDist) {
          bestDist = d;
          best = cand;
        }
      }

      // Hostile bots can also chain crimson sky-thunder onto player
      let chainToPlayer = false;
      if (
        chain.attackerId !== 0 &&
        !chain.visited.has(0) &&
        this.playerRespawnTimer <= 0 &&
        this.playerInvulnTimer <= 0 &&
        this.isHostile(chain.attackerId, chain.attackerTeam, 0, 1)
      ) {
        _v2.set(this.playerPos.x, this.playerPos.y + 1.15, this.playerPos.z);
        const dP = chain.fromPos.distanceTo(_v2);
        if (dP < bestDist) {
          bestDist = dP;
          chainToPlayer = true;
        }
      }

      if (chainToPlayer) {
        chain.visited.add(0);
        const pPos = new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.15, this.playerPos.z);
        this.spawnCrimsonBlackLightning(chain.fromPos, pPos, chain.attackerId === 0);
        this.spawnFallingCrimsonLightning(pPos, chain.attackerId === 0);
        if (
          this.takePlayerDamage(
            Math.max(4, Math.round(chain.dmg * 0.48)),
            chain.attackerId,
            chain.attackerTeam,
            false,
            false,
            chain.fromPos,
          )
        ) {
          this.inflictPlayerElectrify(4.0);
        }
        if (chain.hopsLeft > 1) {
          this.pendingCrimsonChains.push({
            delay: 0.085,
            fromPos: pPos,
            dmg: Math.max(4, Math.round(chain.dmg * 0.88)),
            attackerId: chain.attackerId,
            attackerTeam: chain.attackerTeam,
            visited: chain.visited,
            hopsLeft: chain.hopsLeft - 1,
          });
        }
        continue;
      }

      if (!best) continue;
      chain.visited.add(best.id);
      const targetPos = new THREE.Vector3(
        best.pos.x,
        best.pos.y + best.rig.height * 0.55,
        best.pos.z,
      );
      const sendMpFx = chain.attackerId === 0;
      this.spawnCrimsonBlackLightning(chain.fromPos, targetPos, sendMpFx);
      this.spawnFallingCrimsonLightning(targetPos, sendMpFx);
      if (!this.isMultiplayer || chain.attackerId === 0) {
        this.damageEnemy(
          best,
          chain.dmg,
          false,
          targetPos,
          _dir,
          'crimson_lightning',
          chain.attackerId,
          chain.attackerTeam,
        );
      }
      if (chain.hopsLeft > 1) {
        this.pendingCrimsonChains.push({
          delay: 0.085,
          fromPos: targetPos,
          dmg: Math.max(6, Math.round(chain.dmg * 0.88)),
          attackerId: chain.attackerId,
          attackerTeam: chain.attackerTeam,
          visited: chain.visited,
          hopsLeft: chain.hopsLeft - 1,
        });
      }
    }
  }

  private updateParticles(dt: number) {
    let anyActive = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyActive = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      const s = p.size * (p.life / p.maxLife);
      _dummy.position.copy(p.pos);
      _dummy.rotation.set(p.life * 6, p.life * 4, 0);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (anyActive) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private activateGadgetEffect(def: GadgetDef) {
    switch (def.category) {
      case 'turret':
        this.spawnTurret(def);
        break;
      case 'orbit_shield':
        this.activateOrbitShield(def);
        break;
      case 'deploy_shield':
        this.spawnDeployShield(def);
        break;
      case 'homing_missile':
        this.launchHomingMissiles(def);
        break;
      case 'mine':
        this.throwMine(def);
        break;
      case 'beacon':
        this.spawnBeacon(def);
        break;
      case 'blink_step':
        this.activateBlinkStep(def);
        break;
      case 'gravity_vortex':
        this.launchSingularityBomb(def);
        break;
      case 'emp_pulse':
        this.activateEmpPulse(def);
        break;
      case 'vampiric_stim':
        this.activateBloodlustStim(def);
        break;
      case 'phantom_cloak':
        this.activatePhantomCloak(def);
        break;
    }
  }

  private activateBlinkStep(def: GadgetDef) {
    const startPos = this.playerPos.clone();
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const maxDist = Math.max(8, def.hp || 14);
    let bestX = this.playerPos.x;
    let bestZ = this.playerPos.z;
    const maxR = this.arena.arenaRadius - 1.2;

    for (let d = 0.5; d <= maxDist; d += 0.5) {
      const tx = this.playerPos.x + fwdX * d;
      const tz = this.playerPos.z + fwdZ * d;
      if (tx * tx + tz * tz > maxR * maxR) break;
      if (this.hitsAnyWall(tx, tz, this.playerPos.y + 0.2, 0.65)) break;
      bestX = tx;
      bestZ = tz;
    }

    const floorY = this.arena.getFloorHeight(bestX, bestZ, this.playerPos.y + 0.5);
    this.playerPos.set(bestX, Math.max(this.playerPos.y, floorY), bestZ);
    this.playerVel.x = fwdX * 14;
    this.playerVel.z = fwdZ * 14;
    this.playerVel.y = Math.max(0, this.playerVel.y);
    this.playerInvulnTimer = Math.max(this.playerInvulnTimer, 0.85);
    this.blinkSpeedTimer = Math.max(this.blinkSpeedTimer, def.duration);

    const accent = new THREE.Color(def.accentColor);
    const originMid = startPos.clone().setY(startPos.y + 1.0);
    const destMid = this.playerPos.clone().setY(this.playerPos.y + 1.0);
    this.spawnTracer(originMid, destMid, accent, 0.25, 2.2);
    this.spawnShockwave(originMid, 2.4, accent);
    this.spawnShockwave(destMid, def.radius, accent);
    this.spawnParticles(destMid, 16, accent, 8.5);
    soundEngine.playCrowDash();

    if (this.isMultiplayer) {
      this.mpClient?.sendImmediate({
        type: 'combat:fx',
        kind: 'tracer',
        startX: originMid.x,
        startY: originMid.y,
        startZ: originMid.z,
        endX: destMid.x,
        endY: destMid.y,
        endZ: destMid.z,
        colorHex: def.accentColor,
        widthScale: 2.2,
        duration: 0.25,
      });
      this.mpClient?.sendImmediate({
        type: 'combat:fx',
        kind: 'shockwave',
        startX: destMid.x,
        startY: destMid.y,
        startZ: destMid.z,
        colorHex: def.accentColor,
        radius: def.radius,
      });
    }

    this.mpDamageWeaponOverride = def.id;
    this.applySplashDamage(destMid, def.radius, def.damage, 'knockback', 0, 1, true);
    this.mpDamageWeaponOverride = '';
  }

  private launchSingularityBomb(def: GadgetDef) {
    const camForward = new THREE.Vector3();
    this.camera.getWorldDirection(camForward);
    const startPos = this.camera.position.clone().addScaledVector(camForward, 0.85);
    const accent = new THREE.Color(def.accentColor);

    const mesh = this.createProjectileVisual(accent, {
      scale: 2.2,
      isVortex: true,
    });
    mesh.position.copy(startPos);
    this.scene.add(mesh);
    soundEngine.playMissileLaunch();

    const vel = camForward.clone().multiplyScalar(28);
    this.projectiles.push({
      active: true,
      ownerId: 0,
      ownerTeam: 1,
      mesh,
      pos: startPos,
      vel,
      gravityScale: 0.25,
      damage: def.damage,
      explosionRadius: def.radius,
      special: 'vortex',
      bouncesLeft: 0,
      life: 1.4,
      color: accent,
      isVortex: true,
      isFlame: false,
      weaponId: def.id,
      trailAccum: 0,
      prevTrailPos: startPos.clone(),
    });

    if (this.isMultiplayer) {
      this.mpClient?.sendImmediate({
        type: 'combat:fx',
        kind: 'projectile',
        startX: startPos.x,
        startY: startPos.y,
        startZ: startPos.z,
        vx: vel.x,
        vy: vel.y,
        vz: vel.z,
        gravityScale: 0.25,
        isVortex: true,
        team: this.localPlayerTeam,
        colorHex: def.accentColor,
        radius: def.radius,
        widthScale: 2.2,
        duration: 1.4,
      });
    }
  }

  private activateEmpPulse(def: GadgetDef) {
    const center = new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.1, this.playerPos.z);
    const accent = new THREE.Color(def.accentColor);

    this.spawnShockwave(center, def.radius, accent);
    this.spawnParticles(center, 26, accent, 12);
    soundEngine.playExplosion(1.1);
    this.cameraShake = Math.min(0.16, this.cameraShake + 0.05);

    if (this.isMultiplayer) {
      this.mpClient?.sendImmediate({
        type: 'combat:fx',
        kind: 'shockwave',
        startX: center.x,
        startY: center.y,
        startZ: center.z,
        colorHex: def.accentColor,
        radius: def.radius,
      });
    }

    // Purge hostile projectiles within EMP dome
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (p.ownerId !== 0 && this.isHostile(p.ownerId, p.ownerTeam, 0, 1)) {
        if (p.pos.distanceTo(center) <= def.radius) {
          this.spawnParticles(p.pos, 4, accent, 4);
          this.removeProjectile(i);
        }
      }
    }

    this.mpDamageWeaponOverride = def.id;
    this.applySplashDamage(center, def.radius, def.damage, 'crimson_lightning', 0, 1, true);
    this.mpDamageWeaponOverride = '';

    if (!this.isMultiplayer) {
      for (const e of this.enemies) {
        if (e.isDead || !this.isHostile(0, 1, e.id, e.team)) continue;
        if (e.pos.distanceTo(center) <= def.radius + e.rig.hitRadius) {
          e.stunTimer = Math.max(e.stunTimer, 2.6);
          const sWeak = getStatusAilmentScale(e.armorBonuses, 'atkWeak');
          if (sWeak > 0) {
            e.atkWeakTimer = Math.max(e.atkWeakTimer, 4.5 * sWeak);
            e.atkWeakMult = Math.min(e.atkWeakMult, 1 - 0.5 * sWeak);
          }
        }
      }
    }
  }

  private activateBloodlustStim(def: GadgetDef) {
    const hpHeal = def.hp || 55;
    const shieldHeal = 35;
    this.hp = Math.min(this.maxHp, this.hp + hpHeal);
    this.shield = Math.min(this.maxShield, this.shield + shieldHeal);
    this.healFlash = 0.55;
    if (this.isMultiplayer) {
      this.mpHealAccumHp += hpHeal;
      this.mpHealAccumShield += shieldHeal;
    }

    const st = this.slotStates[this.activeSlot];
    if (st && st.maxAmmo > 0) {
      st.ammo = st.maxAmmo;
      st.reloading = false;
      st.reloadProgress = 0;
      this.triggerSakuraReloadAntiAssist();
    }

    this.bloodlustTimer = Math.max(this.bloodlustTimer, def.duration);
    const center = new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.0, this.playerPos.z);
    const accent = new THREE.Color(def.accentColor);
    this.spawnShockwave(center, 2.8, accent);
    this.spawnParticles(center, 18, accent, 7.5);
    soundEngine.playPickup();
  }

  private activatePhantomCloak(def: GadgetDef) {
    const shieldHeal = def.hp || 25;
    this.shield = Math.min(this.maxShield, this.shield + shieldHeal);
    this.healFlash = Math.max(this.healFlash, 0.35);
    if (this.isMultiplayer) {
      this.mpHealAccumShield += shieldHeal;
    }

    this.playerStealthTimer = Math.max(this.playerStealthTimer, def.duration);
    this.phantomSpeedTimer = Math.max(this.phantomSpeedTimer, def.duration);
    this.phantomAmbushActive = true;

    for (const b of this.enemies) {
      b.isWindingUp = false;
      b.burstLeft = 0;
      if (b.rig.telegraphLine) b.rig.telegraphLine.visible = false;
    }

    const center = new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.0, this.playerPos.z);
    this.spawnParticles(center, 16, new THREE.Color(def.accentColor), 6.5);
    soundEngine.playCloak();
  }

  private buildTurretVisual(
    def: GadgetDef,
    pos: THREE.Vector3,
    yaw: number,
    isHostileRemote: boolean,
  ): {
    group: THREE.Group;
    headGroup: THREE.Group;
    muzzlePoint: THREE.Object3D;
    aimLaser: THREE.Mesh;
    beaconCrystal: THREE.Mesh;
    accent: THREE.Color;
  } {
    const accent = new THREE.Color(isHostileRemote ? '#ef4444' : def.accentColor);
    const primary = new THREE.Color(def.primaryColor);

    const group = new THREE.Group();
    group.position.copy(pos);

    const baseMat = new THREE.MeshStandardMaterial({
      color: primary,
      metalness: 0.72,
      roughness: 0.3,
    });
    const glowMat = new THREE.MeshStandardMaterial({
      color: accent,
      emissive: accent,
      emissiveIntensity: 2.0,
      metalness: 0.4,
      roughness: 0.2,
    });

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 0.45, 8), baseMat);
    pedestal.position.y = 0.22;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.55, 8), baseMat);
    stem.position.y = 0.65;

    const headGroup = new THREE.Group();
    headGroup.position.y = 1.0;
    headGroup.rotation.y = yaw;

    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.38, 0.72), baseMat);
    const coreEye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), glowMat);
    coreEye.position.set(0, 0.04, 0.36);

    const isHeavy = def.id === 'turret_overlord';
    if (isHeavy) {
      const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.68, 8), baseMat);
      b1.rotation.x = Math.PI / 2;
      b1.position.set(-0.16, -0.02, 0.45);
      const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.68, 8), baseMat);
      b2.rotation.x = Math.PI / 2;
      b2.position.set(0.16, -0.02, 0.45);
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.12, 0.42), glowMat);
      crest.position.set(0, 0.24, -0.04);
      headGroup.add(b1, b2, crest);
    } else {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.62, 8), baseMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, -0.02, 0.44);
      headGroup.add(barrel);
    }

    const muzzlePoint = new THREE.Object3D();
    muzzlePoint.position.set(0, 0, 0.8);

    // Visible targeting laser sight extending forward from barrel
    const aimLaserGeo = new THREE.CylinderGeometry(0.018, 0.018, 1, 6);
    aimLaserGeo.translate(0, 0.5, 0);
    aimLaserGeo.rotateX(Math.PI / 2);
    const aimLaser = new THREE.Mesh(
      aimLaserGeo,
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      }),
    );
    aimLaser.position.copy(muzzlePoint.position);
    aimLaser.scale.set(1, 1, 14);
    aimLaser.visible = false;

    headGroup.add(housing, coreEye, muzzlePoint, aimLaser);

    // Floating holographic diamond above turret so it's readable over low cover
    const beaconCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.2, 0),
      new THREE.MeshBasicMaterial({ color: accent, wireframe: true }),
    );
    beaconCrystal.position.y = 1.62;

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.86, 24),
      new THREE.MeshBasicMaterial({ color: accent, side: THREE.DoubleSide, transparent: true, opacity: 0.78 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;

    group.add(pedestal, stem, headGroup, beaconCrystal, ring);
    return { group, headGroup, muzzlePoint, aimLaser, beaconCrystal, accent };
  }

  private spawnTurret(def: GadgetDef) {
    if (this.turrets.length >= 2) {
      const oldest = this.turrets.shift();
      if (oldest) {
        if (this.isMultiplayer && oldest.entityId) {
          this.mpClient?.sendImmediate({
            type: 'combat:fx',
            kind: 'gadget_remove',
            startX: oldest.pos.x,
            startY: oldest.pos.y,
            startZ: oldest.pos.z,
            entityId: oldest.entityId,
            colorHex: def.accentColor,
          });
        }
        this.scene.remove(oldest.group);
        this.disposeObjectTree(oldest.group);
      }
    }

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    let spawnX = this.playerPos.x + fwdX * 1.8;
    let spawnZ = this.playerPos.z + fwdZ * 1.8;
    if (this.hitsAnyWall(spawnX, spawnZ, this.playerPos.y, 0.55)) {
      spawnX = this.playerPos.x;
      spawnZ = this.playerPos.z;
    }
    const floorY = this.arena.getFloorHeight(spawnX, spawnZ, this.playerPos.y + 0.5);
    const pos = new THREE.Vector3(spawnX, floorY, spawnZ);
    const visual = this.buildTurretVisual(def, pos, this.yaw, false);
    this.scene.add(visual.group);
    soundEngine.playGadgetDeploy();
    this.spawnParticles(pos.clone().setY(pos.y + 0.8), 14, visual.accent, 6);

    const entityId = `${this.localPlayerId}_turret_${this.nextGadgetNetId++}`;
    this.turrets.push({
      entityId,
      def,
      group: visual.group,
      headGroup: visual.headGroup,
      muzzlePoint: visual.muzzlePoint,
      aimLaser: visual.aimLaser,
      beaconCrystal: visual.beaconCrystal,
      pos,
      life: def.duration,
      fireCooldown: 0.25,
      color: visual.accent,
    });

    if (this.isMultiplayer) {
      this.mpClient?.sendImmediate({
        type: 'combat:fx',
        kind: 'turret_spawn',
        entityId,
        defId: def.id,
        startX: pos.x,
        startY: pos.y,
        startZ: pos.z,
        yaw: this.yaw,
        team: this.localPlayerTeam,
        primaryHex: def.primaryColor,
        colorHex: def.accentColor,
        duration: def.duration,
      });
    }
  }

  private activateOrbitShield(def: GadgetDef) {
    const isReflector = def.id === 'orbit_reflector';
    this.orbitShieldTimer = def.duration;
    this.orbitShieldDmgReduction = isReflector ? 0.7 : 0.45;
    this.orbitShieldRegenPerSec = isReflector ? 14 : 7;
    this.orbitShieldPulseTimer = 1.3;
    this.orbitShieldPulseDmg = def.damage;
    this.orbitShieldPulseRadius = def.radius;

    this.shield = Math.min(this.maxShield, this.shield + def.hp);
    this.healFlash = 0.4;
    soundEngine.playShieldActivate();

    if (this.orbitShieldGroup) {
      this.scene.remove(this.orbitShieldGroup);
      this.disposeObjectTree(this.orbitShieldGroup);
      this.orbitShieldGroup = null;
    }

    const group = new THREE.Group();
    const accent = new THREE.Color(def.accentColor);
    const plateMat = new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
    });
    const plateCount = isReflector ? 4 : 3;
    for (let i = 0; i < plateCount; i++) {
      const ang = (i / plateCount) * Math.PI * 2;
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.05, 0.06), plateMat.clone());
      plate.position.set(Math.sin(ang) * 1.15, 0, Math.cos(ang) * 1.15);
      plate.rotation.y = ang;
      group.add(plate);
    }
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.035, 6, 28),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.85 }),
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = -0.35;
    group.add(halo);

    group.position.set(this.playerPos.x, this.playerPos.y + 1.05, this.playerPos.z);
    this.scene.add(group);
    this.orbitShieldGroup = group;
  }

  private spawnDeployShield(def: GadgetDef) {
    if (this.deployShields.length >= 2) {
      const oldest = this.deployShields.shift();
      if (oldest) {
        if (this.isMultiplayer && oldest.entityId) {
          this.mpClient?.sendImmediate({
            type: 'combat:fx',
            kind: 'gadget_remove',
            startX: oldest.pos.x,
            startY: oldest.pos.y,
            startZ: oldest.pos.z,
            entityId: oldest.entityId,
            colorHex: def.accentColor,
          });
        }
        this.scene.remove(oldest.group);
        this.disposeObjectTree(oldest.group);
      }
    }

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    let dist = 2.8;
    if (this.hitsAnyWall(this.playerPos.x + fwdX * dist, this.playerPos.z + fwdZ * dist, this.playerPos.y, 0.5)) {
      dist = 1.4;
    }
    const sx = this.playerPos.x + fwdX * dist;
    const sz = this.playerPos.z + fwdZ * dist;
    const floorY = this.arena.getFloorHeight(sx, sz, this.playerPos.y + 0.5);
    const pos = new THREE.Vector3(sx, floorY, sz);
    const accent = new THREE.Color(def.accentColor);
    const width = def.radius;
    const height = 2.45;

    const group = new THREE.Group();
    group.position.copy(pos);
    group.rotation.y = this.yaw;

    const baseEmitter = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.16, 0.32),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(def.primaryColor), metalness: 0.7, roughness: 0.3 }),
    );
    baseEmitter.position.y = 0.08;

    const shieldMesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, 0.14),
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
      }),
    );
    shieldMesh.position.y = height * 0.5 + 0.1;

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.08, height + 0.08, 0.16),
      new THREE.MeshBasicMaterial({ color: accent, wireframe: true, transparent: true, opacity: 0.75 }),
    );
    frame.position.copy(shieldMesh.position);

    group.add(baseEmitter, shieldMesh, frame);
    this.scene.add(group);
    soundEngine.playShieldActivate();
    this.spawnParticles(pos.clone().setY(pos.y + 1.2), 14, accent, 5);

    const entityId = `${this.localPlayerId}_shield_${this.nextGadgetNetId++}`;
    this.deployShields.push({
      entityId,
      def,
      group,
      shieldMesh,
      pos,
      hp: def.hp,
      maxHp: def.hp,
      life: def.duration,
      healsNearby: def.id === 'wall_fortress',
      healRadius: 4.5,
    });

    if (this.isMultiplayer) {
      this.mpClient?.sendImmediate({
        type: 'combat:fx',
        kind: 'gadget_spawn',
        entityId,
        defId: def.id,
        startX: pos.x,
        startY: pos.y,
        startZ: pos.z,
        yaw: this.yaw,
        team: this.localPlayerTeam,
        primaryHex: def.primaryColor,
        colorHex: def.accentColor,
        radius: def.radius,
        duration: def.duration,
      });
    }
  }

  private damageDeployShield(ds: DeployShieldEntity, dmg: number, hitPoint: THREE.Vector3) {
    ds.hp -= dmg;
    this.spawnParticles(hitPoint, 5, new THREE.Color(ds.def.accentColor), 5);
    const ratio = Math.max(0.15, ds.hp / ds.maxHp);
    (ds.shieldMesh.material as THREE.MeshBasicMaterial).opacity = 0.16 + ratio * 0.32;
    if (ds.hp <= 0) {
      const idx = this.deployShields.indexOf(ds);
      if (idx !== -1) {
        this.spawnShockwave(ds.pos.clone().setY(ds.pos.y + 1.1), 2.5, new THREE.Color(ds.def.accentColor));
        this.scene.remove(ds.group);
        this.disposeObjectTree(ds.group);
        this.deployShields.splice(idx, 1);
      }
    }
  }

  private launchHomingMissiles(def: GadgetDef) {
    const count = def.hp > 1 ? def.hp : 1;
    const camForward = new THREE.Vector3();
    this.camera.getWorldDirection(camForward);
    const camRight = new THREE.Vector3().crossVectors(camForward, new THREE.Vector3(0, 1, 0)).normalize();
    const accent = new THREE.Color(def.accentColor);

    // Collect candidate targets ranked by proximity to crosshair & distance
    const candidates: { id: number; netId?: string; score: number }[] = [];
    for (const e of this.enemies) {
      if (e.isDead || e.invulnTimer > 0 || !this.isHostile(0, 1, e.id, e.team)) continue;
      _v1.set(e.pos.x, e.pos.y + e.rig.height * 0.55, e.pos.z).sub(this.camera.position);
      const dist = _v1.length();
      if (dist > 95) continue;
      const dot = _v1.normalize().dot(camForward);
      candidates.push({ id: e.id, netId: e.netId, score: dot * 2.2 - dist * 0.015 });
    }
    candidates.sort((a, b) => b.score - a.score);

    soundEngine.playMissileLaunch();

    for (let i = 0; i < count; i++) {
      const group = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.11, 0.58, 8),
        new THREE.MeshStandardMaterial({ color: new THREE.Color(def.primaryColor), metalness: 0.7, roughness: 0.3 }),
      );
      body.rotation.x = Math.PI / 2;
      const nose = new THREE.Mesh(
        new THREE.ConeGeometry(0.095, 0.24, 8),
        new THREE.MeshBasicMaterial({ color: accent }),
      );
      nose.rotation.x = Math.PI / 2;
      nose.position.z = 0.4;
      const exhaust = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 8, 8),
        new THREE.MeshBasicMaterial({
          color: accent,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      exhaust.position.z = -0.32;
      group.add(body, nose, exhaust);

      const spreadIdx = count === 1 ? 0 : i - (count - 1) * 0.5;
      const launchDir = camForward
        .clone()
        .addScaledVector(camRight, spreadIdx * 0.22)
        .add(new THREE.Vector3(0, count > 1 ? 0.28 : 0.1, 0))
        .normalize();

      const startPos = this.camera.position
        .clone()
        .addScaledVector(camForward, 0.85)
        .addScaledVector(camRight, spreadIdx * 0.28)
        .add(new THREE.Vector3(0, 0.15, 0));

      group.position.copy(startPos);
      this.scene.add(group);

      const picked = candidates.length > 0 ? candidates[i % candidates.length] : null;
      const targetId = picked ? picked.id : null;
      const speed = count > 1 ? 30 : 34;
      const vel = launchDir.multiplyScalar(speed);
      const turnRate = count > 1 ? 5.6 : 6.4;

      this.homingMissiles.push({
        def,
        group,
        pos: startPos,
        vel,
        targetId,
        life: 4.5,
        speed,
        turnRate,
        damage: def.damage,
        radius: def.radius,
        color: accent,
        trailAccum: 0,
        prevTrailPos: startPos.clone(),
      });

      if (this.isMultiplayer) {
        this.mpClient?.sendImmediate({
          type: 'combat:fx',
          kind: 'projectile',
          startX: startPos.x,
          startY: startPos.y,
          startZ: startPos.z,
          vx: vel.x,
          vy: vel.y,
          vz: vel.z,
          gravityScale: 0,
          homing: true,
          homingTurnRate: turnRate,
          isMissile: true,
          targetNetId: picked?.netId,
          team: this.localPlayerTeam,
          colorHex: def.accentColor,
          radius: def.radius,
          widthScale: 1.4,
          duration: 4.5,
        });
      }
    }
  }

  private throwMine(def: GadgetDef) {
    if (this.mines.length >= 3) {
      const oldest = this.mines.shift();
      if (oldest) {
        if (this.isMultiplayer && oldest.entityId) {
          this.mpClient?.sendImmediate({
            type: 'combat:fx',
            kind: 'gadget_remove',
            startX: oldest.pos.x,
            startY: oldest.pos.y,
            startZ: oldest.pos.z,
            entityId: oldest.entityId,
            colorHex: def.accentColor,
          });
        }
        this.scene.remove(oldest.group);
        this.disposeObjectTree(oldest.group);
      }
    }

    const camForward = new THREE.Vector3();
    this.camera.getWorldDirection(camForward);
    const startPos = this.camera.position.clone().addScaledVector(camForward, 0.7);
    const accent = new THREE.Color(def.accentColor);

    const group = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.38, 0.16, 12),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(def.primaryColor), metalness: 0.75, roughness: 0.3 }),
    );
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      new THREE.MeshBasicMaterial({ color: accent }),
    );
    beacon.position.y = 0.1;
    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.56, 20),
      new THREE.MeshBasicMaterial({ color: accent, side: THREE.DoubleSide, transparent: true, opacity: 0.65 }),
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.03;

    group.add(base, beacon, ringMesh);
    group.position.copy(startPos);
    this.scene.add(group);
    soundEngine.playGadgetDeploy();

    const vel = camForward.clone().multiplyScalar(13);
    vel.y += 3.2;

    const entityId = `${this.localPlayerId}_mine_${this.nextGadgetNetId++}`;
    this.mines.push({
      entityId,
      def,
      group,
      ringMesh,
      pos: startPos,
      vel,
      grounded: false,
      life: def.duration,
      armTimer: 0.45,
      damage: def.damage,
      radius: def.radius,
      isCryoEmp: def.id === 'mine_cryo_emp',
      color: accent,
    });
  }

  private spawnBeacon(def: GadgetDef) {
    if (this.beacons.length >= 2) {
      const oldest = this.beacons.shift();
      if (oldest) {
        if (this.isMultiplayer && oldest.entityId) {
          this.mpClient?.sendImmediate({
            type: 'combat:fx',
            kind: 'gadget_remove',
            startX: oldest.pos.x,
            startY: oldest.pos.y,
            startZ: oldest.pos.z,
            entityId: oldest.entityId,
            colorHex: def.accentColor,
          });
        }
        this.scene.remove(oldest.group);
        this.disposeObjectTree(oldest.group);
      }
    }

    const floorY = this.arena.getFloorHeight(this.playerPos.x, this.playerPos.z, this.playerPos.y + 0.5);
    const pos = new THREE.Vector3(this.playerPos.x, floorY, this.playerPos.z);
    const accent = new THREE.Color(def.accentColor);

    const group = new THREE.Group();
    group.position.copy(pos);

    const pylon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.28, 0.9, 8),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(def.primaryColor), metalness: 0.7, roughness: 0.3 }),
    );
    pylon.position.y = 0.45;

    const coreMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 0),
      new THREE.MeshBasicMaterial({ color: accent, wireframe: true }),
    );
    coreMesh.position.y = 1.2;

    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(def.radius - 0.18, def.radius, 36),
      new THREE.MeshBasicMaterial({ color: accent, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }),
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.05;

    group.add(pylon, coreMesh, ringMesh);
    this.scene.add(group);
    soundEngine.playGadgetDeploy();
    this.spawnParticles(pos.clone().setY(pos.y + 1.0), 14, accent, 5);

    const entityId = `${this.localPlayerId}_beacon_${this.nextGadgetNetId++}`;
    const isOverdrive = def.id === 'beacon_overdrive';
    this.beacons.push({
      entityId,
      def,
      group,
      ringMesh,
      coreMesh,
      pos,
      life: def.duration,
      radius: def.radius,
      hpPerSec: isOverdrive ? 24 : 18,
      shieldPerSec: isOverdrive ? 20 : 15,
      isOverdrive,
      color: accent,
    });

    if (this.isMultiplayer) {
      this.mpClient?.sendImmediate({
        type: 'combat:fx',
        kind: 'gadget_spawn',
        entityId,
        defId: def.id,
        startX: pos.x,
        startY: pos.y,
        startZ: pos.z,
        team: this.localPlayerTeam,
        primaryHex: def.primaryColor,
        colorHex: def.accentColor,
        radius: def.radius,
        duration: def.duration,
      });
    }
  }

  private updateGadgets(dt: number) {
    // 1. Tick slot cooldowns & active durations
    ([1, 2] as GadgetSlotId[]).forEach((slot) => {
      if (this.gadgetCooldowns[slot] > 0) {
        this.gadgetCooldowns[slot] = Math.max(0, this.gadgetCooldowns[slot] - dt);
      }
      if (this.gadgetActives[slot] > 0) {
        this.gadgetActives[slot] = Math.max(0, this.gadgetActives[slot] - dt);
      }
    });

    // 2. Orbiting / Tracking Shield around Player
    if (this.orbitShieldTimer > 0 && this.playerRespawnTimer <= 0) {
      this.orbitShieldTimer = Math.max(0, this.orbitShieldTimer - dt);
      const regen = this.orbitShieldRegenPerSec * dt;
      this.shield = Math.min(this.maxShield, this.shield + regen);
      if (this.isMultiplayer) this.mpHealAccumShield += regen;
      if (this.orbitShieldGroup) {
        this.orbitShieldGroup.visible = true;
        this.orbitShieldGroup.position.set(this.playerPos.x, this.playerPos.y + 1.05, this.playerPos.z);
        this.orbitShieldGroup.rotation.y += dt * 2.8;
      }
      if (this.orbitShieldPulseDmg > 0) {
        this.orbitShieldPulseTimer -= dt;
        if (this.orbitShieldPulseTimer <= 0) {
          this.orbitShieldPulseTimer = 1.5;
          const center = new THREE.Vector3(this.playerPos.x, this.playerPos.y + 1.0, this.playerPos.z);
          this.spawnShockwave(center, this.orbitShieldPulseRadius, new THREE.Color(0xc084fc));
          this.mpDamageWeaponOverride = 'orbit_reflector';
          this.applySplashDamage(center, this.orbitShieldPulseRadius, this.orbitShieldPulseDmg, 'knockback', 0, 1, true);
          this.mpDamageWeaponOverride = '';
        }
      }
      if (this.orbitShieldTimer <= 0 && this.orbitShieldGroup) {
        this.scene.remove(this.orbitShieldGroup);
        this.disposeObjectTree(this.orbitShieldGroup);
        this.orbitShieldGroup = null;
      }
    } else if (this.orbitShieldGroup && this.orbitShieldTimer <= 0) {
      this.scene.remove(this.orbitShieldGroup);
      this.disposeObjectTree(this.orbitShieldGroup);
      this.orbitShieldGroup = null;
    }

    // 3. Deployable Turrets
    for (let i = this.turrets.length - 1; i >= 0; i--) {
      const t = this.turrets[i];
      t.life -= dt;
      t.beaconCrystal.rotation.y += dt * 3.0;
      t.beaconCrystal.position.y = 1.62 + Math.sin(performance.now() * 0.005 + i) * 0.09;
      if (t.life <= 0) {
        if (this.isMultiplayer && t.entityId) {
          this.mpClient?.sendImmediate({
            type: 'combat:fx',
            kind: 'gadget_remove',
            startX: t.pos.x,
            startY: t.pos.y,
            startZ: t.pos.z,
            entityId: t.entityId,
            colorHex: t.def.accentColor,
          });
        }
        this.spawnParticles(t.pos.clone().setY(t.pos.y + 0.8), 10, t.color, 5);
        this.scene.remove(t.group);
        this.disposeObjectTree(t.group);
        this.turrets.splice(i, 1);
        continue;
      }

      // Acquire nearest hostile enemy within range & LoS
      let bestTarget: EnemyEntity | null = null;
      let bestDist = t.def.radius;
      const headOrigin = new THREE.Vector3(t.pos.x, t.pos.y + 1.0, t.pos.z);

      for (const e of this.enemies) {
        if (e.isDead || e.invulnTimer > 0 || !this.isHostile(0, 1, e.id, e.team)) continue;
        if (e.netStealth && !e.isAlly && !this.getWeaponSetBonuses().crowMomentum) continue;
        _v1.set(e.pos.x, e.pos.y + e.rig.height * 0.55, e.pos.z);
        const d = headOrigin.distanceTo(_v1);
        if (d < bestDist) {
          _dir.copy(_v1).sub(headOrigin).divideScalar(d);
          _raycaster.set(headOrigin, _dir);
          _raycaster.far = d;
          const blocked = _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
          if (blocked.length === 0) {
            bestDist = d;
            bestTarget = e;
          }
        }
      }

      if (bestTarget) {
        const dx = bestTarget.pos.x - t.pos.x;
        const dz = bestTarget.pos.z - t.pos.z;
        t.headGroup.rotation.y = Math.atan2(dx, dz);
        t.aimLaser.visible = true;
        t.aimLaser.scale.set(1, 1, Math.max(1, bestDist - 0.8));

        t.fireCooldown -= dt;
        if (t.fireCooldown <= 0) {
          const isHeavy = t.def.id === 'turret_overlord';
          t.fireCooldown = isHeavy ? 0.18 : 0.28;
          const muzzleWorld = new THREE.Vector3();
          t.muzzlePoint.getWorldPosition(muzzleWorld);
          const targetPt = new THREE.Vector3(
            bestTarget.pos.x,
            bestTarget.pos.y + bestTarget.rig.height * 0.55,
            bestTarget.pos.z,
          );
          const shotDir = targetPt.clone().sub(muzzleWorld).normalize();
          const boltSpeed = isHeavy ? 54 : 48;
          const boltScale = isHeavy ? 1.45 : 1.25;
          const boltMesh = this.createProjectileVisual(t.color, {
            scale: boltScale,
          });
          boltMesh.position.copy(muzzleWorld);
          this.scene.add(boltMesh);

          const boltVel = shotDir.clone().multiplyScalar(boltSpeed);
          this.projectiles.push({
            active: true,
            ownerId: 0,
            ownerTeam: 1,
            mesh: boltMesh,
            pos: muzzleWorld.clone(),
            vel: boltVel,
            gravityScale: 0,
            damage: t.def.damage,
            explosionRadius: 0,
            special: 'none',
            bouncesLeft: 0,
            life: Math.min(2.2, (t.def.radius + 8) / boltSpeed),
            color: t.color,
            isVortex: false,
            isFlame: false,
            trailAccum: 0,
            prevTrailPos: muzzleWorld.clone(),
            weaponId: t.def.id,
          });

          this.spawnTracer(muzzleWorld, muzzleWorld.clone().addScaledVector(shotDir, 1.4), t.color, 0.14, isHeavy ? 2.1 : 1.7);
          this.spawnParticles(muzzleWorld, 4, t.color, 5);
          soundEngine.playTurretShot();

          if (this.isMultiplayer) {
            this.mpClient?.sendImmediate({
              type: 'combat:fx',
              kind: 'projectile',
              startX: muzzleWorld.x,
              startY: muzzleWorld.y,
              startZ: muzzleWorld.z,
              vx: boltVel.x,
              vy: boltVel.y,
              vz: boltVel.z,
              gravityScale: 0,
              team: this.localPlayerTeam,
              colorHex: t.def.accentColor,
              widthScale: boltScale,
              duration: Math.min(2.2, (t.def.radius + 8) / boltSpeed),
            });
          }
        }
      } else {
        t.aimLaser.visible = false;
        t.headGroup.rotation.y += dt * 1.1;
      }
    }

    // 3b. Replicated Remote Turrets & Gadgets (Multiplayer visibility)
    for (let i = this.remoteTurrets.length - 1; i >= 0; i--) {
      const rt = this.remoteTurrets[i];
      rt.life -= dt;
      rt.beaconCrystal.rotation.y += dt * 3.0;
      rt.beaconCrystal.position.y = 1.62 + Math.sin(performance.now() * 0.005 + i) * 0.09;
      if (rt.life <= 0) {
        this.scene.remove(rt.group);
        this.disposeObjectTree(rt.group);
        this.remoteTurrets.splice(i, 1);
        continue;
      }

      const headOrigin = _v2.set(rt.pos.x, rt.pos.y + 1.0, rt.pos.z);
      let bestDist = rt.def.radius;
      let aimX = 0;
      let aimZ = 0;
      let hasAim = false;

      if (
        this.playerRespawnTimer <= 0 &&
        !this.isPlayerStealthActive() &&
        (this.activeGameMode === 'free_for_all' || rt.ownerTeam !== this.localPlayerTeam)
      ) {
        const dP = headOrigin.distanceTo(_v1.set(this.playerPos.x, this.playerPos.y + 1.15, this.playerPos.z));
        if (dP < bestDist) {
          bestDist = dP;
          aimX = this.playerPos.x - rt.pos.x;
          aimZ = this.playerPos.z - rt.pos.z;
          hasAim = true;
        }
      }
      for (const e of this.enemies) {
        if (e.isDead || (e.netId && e.netId === rt.senderId)) continue;
        if (this.activeGameMode !== 'free_for_all' && e.team === rt.ownerTeam) continue;
        const dE = headOrigin.distanceTo(_v1.set(e.pos.x, e.pos.y + e.rig.height * 0.55, e.pos.z));
        if (dE < bestDist) {
          bestDist = dE;
          aimX = e.pos.x - rt.pos.x;
          aimZ = e.pos.z - rt.pos.z;
          hasAim = true;
        }
      }
      if (hasAim) {
        rt.headGroup.rotation.y = Math.atan2(aimX, aimZ);
        rt.aimLaser.visible = true;
        rt.aimLaser.scale.set(1, 1, Math.max(1, bestDist - 0.8));
      } else {
        rt.aimLaser.visible = false;
        rt.headGroup.rotation.y += dt * 1.1;
      }
    }

    for (let i = this.remoteGadgets.length - 1; i >= 0; i--) {
      const rg = this.remoteGadgets[i];
      rg.life -= dt;
      if (rg.life <= 0) {
        this.scene.remove(rg.group);
        this.disposeObjectTree(rg.group);
        this.remoteGadgets.splice(i, 1);
        continue;
      }
      if (rg.kind === 'beacon' && rg.coreMesh && rg.ringMesh) {
        rg.coreMesh.rotation.y += dt * 3.2;
        rg.coreMesh.position.y = 1.2 + Math.sin(performance.now() * 0.005) * 0.14;
        rg.ringMesh.rotation.z += dt * 0.6;
      } else if (rg.kind === 'mine' && rg.ringMesh) {
        const pulse = 1 + Math.sin(performance.now() * 0.01) * 0.14;
        rg.ringMesh.scale.setScalar(pulse);
      }
    }

    // 4. Forward Deployable Shields
    for (let i = this.deployShields.length - 1; i >= 0; i--) {
      const ds = this.deployShields[i];
      ds.life -= dt;
      if (ds.life <= 0) {
        this.scene.remove(ds.group);
        this.disposeObjectTree(ds.group);
        this.deployShields.splice(i, 1);
        continue;
      }
      if (ds.healsNearby && this.playerRespawnTimer <= 0) {
        const distP = Math.hypot(this.playerPos.x - ds.pos.x, this.playerPos.z - ds.pos.z);
        if (distP <= ds.healRadius) {
          this.hp = Math.min(this.maxHp, this.hp + 12 * dt);
          if (this.isMultiplayer) this.mpHealAccumHp += 12 * dt;
        }
      }
    }

    // 5. Homing Missiles
    for (let i = this.homingMissiles.length - 1; i >= 0; i--) {
      const m = this.homingMissiles[i];
      m.life -= dt;
      if (m.life <= 0) {
        this.detonateHomingMissile(m, i);
        continue;
      }

      // Find or re-acquire hostile target
      let target: EnemyEntity | undefined =
        m.targetId !== null ? this.enemies.find((e) => e.id === m.targetId && !e.isDead) : undefined;
      if (!target) {
        let bestD = 75;
        for (const e of this.enemies) {
          if (e.isDead || !this.isHostile(0, 1, e.id, e.team)) continue;
          const d = m.pos.distanceTo(e.pos);
          if (d < bestD) {
            bestD = d;
            target = e;
          }
        }
        m.targetId = target ? target.id : null;
      }

      if (target) {
        _v1.set(target.pos.x, target.pos.y + target.rig.height * 0.55, target.pos.z);
        const desiredDir = _v1.sub(m.pos).normalize();
        const currDir = m.vel.clone().normalize();
        currDir.lerp(desiredDir, Math.min(1, dt * m.turnRate)).normalize();
        m.vel.copy(currDir).multiplyScalar(m.speed);
      }

      const stepLen = m.vel.length() * dt;
      _dir.copy(m.vel).normalize();
      _raycaster.set(m.pos, _dir);
      _raycaster.far = stepLen + 0.4;
      const wallHits = _raycaster.intersectObjects(this.arena.obstacleMeshes, false);
      if (wallHits.length > 0) {
        m.pos.copy(wallHits[0].point);
        this.detonateHomingMissile(m, i);
        continue;
      }

      m.pos.addScaledVector(m.vel, dt);
      m.group.position.copy(m.pos);
      m.group.lookAt(m.pos.clone().add(_dir));
      m.trailAccum = (m.trailAccum ?? 0) + dt;
      if (m.trailAccum >= 0.022) {
        m.trailAccum = 0;
        if (m.prevTrailPos) {
          this.spawnTracer(m.prevTrailPos, m.pos, m.color, 0.34, 1.85);
          m.prevTrailPos.copy(m.pos);
        } else {
          m.prevTrailPos = m.pos.clone();
        }
        this.spawnParticles(m.pos, 1, m.color, 2.5);
      }

      // Proximity detonation check against hostile bots
      let hitEnemy = false;
      for (const e of this.enemies) {
        if (e.isDead || e.invulnTimer > 0 || !this.isHostile(0, 1, e.id, e.team)) continue;
        _v1.set(e.pos.x, e.pos.y + e.rig.height * 0.5, e.pos.z);
        if (_v1.distanceTo(m.pos) <= e.rig.hitRadius + 0.9) {
          hitEnemy = true;
          break;
        }
      }
      if (hitEnemy) {
        this.detonateHomingMissile(m, i);
      }
    }

    // 6. Proximity Mines
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const mine = this.mines[i];
      mine.life -= dt;
      if (mine.life <= 0) {
        if (this.isMultiplayer && mine.entityId) {
          this.mpClient?.sendImmediate({
            type: 'combat:fx',
            kind: 'gadget_remove',
            startX: mine.pos.x,
            startY: mine.pos.y,
            startZ: mine.pos.z,
            entityId: mine.entityId,
            colorHex: mine.def.accentColor,
          });
        }
        this.scene.remove(mine.group);
        this.disposeObjectTree(mine.group);
        this.mines.splice(i, 1);
        continue;
      }

      if (!mine.grounded) {
        mine.vel.y -= 22 * dt;
        const nx = mine.pos.x + mine.vel.x * dt;
        const nz = mine.pos.z + mine.vel.z * dt;
        if (!this.hitsAnyWall(nx, mine.pos.z, mine.pos.y, 0.35)) mine.pos.x = nx;
        else mine.vel.x *= -0.3;
        if (!this.hitsAnyWall(mine.pos.x, nz, mine.pos.y, 0.35)) mine.pos.z = nz;
        else mine.vel.z *= -0.3;

        mine.pos.y += mine.vel.y * dt;
        const fy = this.arena.getFloorHeight(mine.pos.x, mine.pos.z, mine.pos.y + 0.3);
        if (mine.pos.y <= fy + 0.08) {
          mine.pos.y = fy + 0.08;
          mine.vel.set(0, 0, 0);
          mine.grounded = true;
          if (this.isMultiplayer && mine.entityId) {
            this.mpClient?.sendImmediate({
              type: 'combat:fx',
              kind: 'gadget_spawn',
              entityId: mine.entityId,
              defId: mine.def.id,
              startX: mine.pos.x,
              startY: mine.pos.y,
              startZ: mine.pos.z,
              team: this.localPlayerTeam,
              primaryHex: mine.def.primaryColor,
              colorHex: mine.def.accentColor,
              radius: mine.radius,
              duration: mine.life,
            });
          }
        }
        mine.group.position.copy(mine.pos);
      }

      if (mine.armTimer > 0) {
        mine.armTimer -= dt;
        continue;
      }

      const pulse = 1 + Math.sin(performance.now() * 0.01) * 0.12;
      mine.ringMesh.scale.setScalar(pulse);

      // Trigger when any hostile bot enters 2.6m proximity
      let triggered = false;
      for (const e of this.enemies) {
        if (e.isDead || e.invulnTimer > 0 || !this.isHostile(0, 1, e.id, e.team)) continue;
        const d = Math.hypot(e.pos.x - mine.pos.x, e.pos.z - mine.pos.z);
        if (d < 2.6 && Math.abs(e.pos.y - mine.pos.y) < 2.2) {
          triggered = true;
          break;
        }
      }

      if (triggered) {
        this.spawnShockwave(mine.pos, mine.radius, mine.color);
        this.spawnParticles(mine.pos, 22, mine.color, 11);
        soundEngine.playExplosion(1.1);
        if (this.isMultiplayer) {
          this.mpClient?.sendImmediate({
            type: 'combat:fx',
            kind: 'shockwave',
            startX: mine.pos.x,
            startY: mine.pos.y,
            startZ: mine.pos.z,
            colorHex: mine.def.accentColor,
            radius: mine.radius,
          });
          if (mine.entityId) {
            this.mpClient?.sendImmediate({
              type: 'combat:fx',
              kind: 'gadget_remove',
              startX: mine.pos.x,
              startY: mine.pos.y,
              startZ: mine.pos.z,
              entityId: mine.entityId,
              colorHex: mine.def.accentColor,
            });
          }
        }
        this.mpDamageWeaponOverride = mine.def.id;
        this.applySplashDamage(mine.pos, mine.radius, mine.damage, 'knockback', 0, 1, true);
        this.mpDamageWeaponOverride = '';
        if (mine.isCryoEmp) {
          for (const e of this.enemies) {
            if (e.isDead || !this.isHostile(0, 1, e.id, e.team)) continue;
            if (e.pos.distanceTo(mine.pos) <= mine.radius + e.rig.hitRadius) {
              e.stunTimer = Math.max(e.stunTimer, 2.8);
              const sSlow = getStatusAilmentScale(e.armorBonuses, 'slow');
              if (sSlow > 0) e.slowTimer = Math.max(e.slowTimer, 4.0 * sSlow);
            }
          }
        }
        this.scene.remove(mine.group);
        this.disposeObjectTree(mine.group);
        this.mines.splice(i, 1);
      }
    }

    // 7. Tactical Field Beacons
    let overdriveActive = false;
    for (let i = this.beacons.length - 1; i >= 0; i--) {
      const b = this.beacons[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.scene.remove(b.group);
        this.disposeObjectTree(b.group);
        this.beacons.splice(i, 1);
        continue;
      }

      b.coreMesh.rotation.y += dt * 3.2;
      b.coreMesh.position.y = 1.2 + Math.sin(performance.now() * 0.005) * 0.14;
      b.ringMesh.rotation.z += dt * 0.6;

      if (this.playerRespawnTimer <= 0) {
        const d = Math.hypot(this.playerPos.x - b.pos.x, this.playerPos.z - b.pos.z);
        if (d <= b.radius && Math.abs(this.playerPos.y - b.pos.y) < 3.5) {
          this.hp = Math.min(this.maxHp, this.hp + b.hpPerSec * dt);
          this.shield = Math.min(this.maxShield, this.shield + b.shieldPerSec * dt);
          if (this.isMultiplayer) {
            this.mpHealAccumHp += b.hpPerSec * dt;
            this.mpHealAccumShield += b.shieldPerSec * dt;
          }
          if (b.isOverdrive) {
            overdriveActive = true;
          }
        }
      }
    }
    this.overdriveTimer = overdriveActive ? 0.25 : Math.max(0, this.overdriveTimer - dt);
  }

  private detonateHomingMissile(m: HomingMissileEntity, index: number) {
    this.spawnShockwave(m.pos, m.radius, m.color);
    this.spawnParticles(m.pos, 20, m.color, 10);
    soundEngine.playExplosion(m.radius / 5);
    this.cameraShake = Math.min(0.18, this.cameraShake + 0.06);
    if (this.isMultiplayer) {
      this.mpClient?.sendImmediate({
        type: 'combat:fx',
        kind: 'shockwave',
        startX: m.pos.x,
        startY: m.pos.y,
        startZ: m.pos.z,
        colorHex: m.def.accentColor,
        radius: m.radius,
      });
    }
    this.mpDamageWeaponOverride = m.def.id;
    this.applySplashDamage(m.pos, m.radius, m.damage, 'knockback', 0, 1);
    this.mpDamageWeaponOverride = '';
    this.scene.remove(m.group);
    this.disposeObjectTree(m.group);
    this.homingMissiles.splice(index, 1);
  }

  private updatePickups(dt: number) {
    for (const pk of this.pickups) {
      if (pk.cooldown > 0) {
        pk.cooldown -= dt;
        pk.mesh.visible = pk.cooldown <= 0;
        continue;
      }
      if (this.playerRespawnTimer > 0) continue;
      const dx = this.playerPos.x - pk.pos.x;
      const dz = this.playerPos.z - pk.pos.z;
      const dy = Math.abs(this.playerPos.y + 0.8 - pk.pos.y);
      if (dx * dx + dz * dz < 2.25 && dy < 1.8) {
        if (pk.kind === 'health' && (this.hp < this.maxHp || this.shield < this.maxShield)) {
          this.hp = Math.min(this.maxHp, this.hp + 40);
          this.shield = Math.min(this.maxShield, this.shield + 25);
          if (this.isMultiplayer) {
            this.mpHealAccumHp += 40;
            this.mpHealAccumShield += 25;
          }
          this.healFlash = 0.45;
          pk.cooldown = 14;
          pk.mesh.visible = false;
          soundEngine.playPickup();
        } else if (pk.kind === 'ammo') {
          ([1, 2, 3, 4, 5, 6] as WeaponSlotId[]).forEach((slot) => {
            const st = this.slotStates[slot];
            st.ammo = st.maxAmmo;
            st.reloading = false;
            st.reloadProgress = 0;
          });
          this.statusTip = '全6枠のマガジンを即時補充！';
          this.statusTipTimer = 2.0;
          pk.cooldown = 12;
          pk.mesh.visible = false;
          soundEngine.playPickup();
        }
      }
    }
  }

  private pushHudSnapshot() {
    const activeW = this.getActiveWeapon();
    const clonedSlots = {} as Record<WeaponSlotId, SlotAmmoState>;
    ([1, 2, 3, 4, 5, 6] as WeaponSlotId[]).forEach((s) => {
      clonedSlots[s] = { ...this.slotStates[s] };
    });

    const { entries, playerRank } =
      this.activeGameMode !== 'wave'
        ? this.buildScoreboard()
        : { entries: [], playerRank: 1 };

    this.callbacks.onHudUpdate({
      hp: Math.ceil(this.hp),
      maxHp: this.maxHp,
      shield: Math.ceil(this.shield),
      maxShield: this.maxShield,
      dashReady: this.dashCooldown <= 0,
      dashCooldownRatio:
        1 - Math.min(1, this.dashCooldown / (this.getWeaponSetBonuses().cyanSpirits ? 1.35 : 2.2)),
      guardActive: this.guardTimer > 0,
      guardReady: this.guardTimer <= 0 && this.guardCooldown <= 0,
      guardRemaining: this.guardTimer,
      guardCooldownRemaining: this.guardCooldown,
      guardCooldownRatio: this.guardTimer > 0 ? 1 : 1 - Math.min(1, this.guardCooldown / 4.0),
      guardBlockFlash: this.guardBlockFlash,
      guardBlockedCount: this.guardBlockedCount,
      activeSlot: this.activeSlot,
      slotStates: clonedSlots,
      gameMode: this.activeGameMode,
      stageId: this.arena?.stageId ?? this.settings.stageId ?? 'standard',
      isMultiplayer: this.isMultiplayer,
      localTeam: this.localPlayerTeam,
      roomCode: this.isMultiplayer ? this.mpRoomCode : undefined,
      wave: this.wave,
      matchTimeRemaining: this.matchTimeRemaining,
      respawnTimer: this.playerRespawnTimer,
      team1Score: this.team1Score,
      team2Score: this.team2Score,
      playerRank,
      scoreboard: entries,
      enemiesRemaining: this.enemies.filter((e) => !e.isDead && this.isHostile(0, 1, e.id, e.team)).length + this.pendingSpawns.length,
      score: this.score,
      kills: this.kills,
      deaths: this.deaths,
      combo: this.combo,
      fps: this.currentFps,
      isScoped: this.isScoped,
      pointerLocked: this.pointerLocked,
      hitmarkerKind: this.hitmarkerKind,
      spreadNorm: Math.min(1, activeW.spread * 16 + this.recoilOffset * 3),
      waveBanner: this.waveBanner,
      damageFlash: this.damageFlash,
      healFlash: this.healFlash,
      statusTip: this.statusTip,
      weaponChargeRatio:
        activeW.special === 'charge_dash' ||
        activeW.special === 'dual_crow_charge' ||
        activeW.special === 'prototype_spring'
          ? this.weaponChargeTime
          : 0,
      stealthTimer: this.playerStealthTimer,
      pseudoStealthActive: this.isReloadStealthActive(),
      gadgetStates: {
        1: {
          gadgetId: this.gadgetLoadout[1] ?? null,
          cooldownRemaining: this.gadgetCooldowns[1],
          cooldownTotal: this.gadgetLoadout[1]
            ? GADGET_BY_ID[this.gadgetLoadout[1]]?.cooldown ?? 1
            : 1,
          activeRemaining: this.gadgetActives[1],
        },
        2: {
          gadgetId: this.gadgetLoadout[2] ?? null,
          cooldownRemaining: this.gadgetCooldowns[2],
          cooldownTotal: this.gadgetLoadout[2]
            ? GADGET_BY_ID[this.gadgetLoadout[2]]?.cooldown ?? 1
            : 1,
          activeRemaining: this.gadgetActives[2],
        },
      },
      orbitShieldTimer: this.orbitShieldTimer,
      overdriveTimer: this.overdriveTimer,
      blindTimer: this.playerBlindTimer,
      sensDownTimer: this.playerSensDownTimer,
      weakenedTimer: this.playerWeakTimer,
      weakenedPct: this.playerWeakTimer > 0 ? Math.round((1 - this.playerWeakMult) * 100) : 0,
      electrifiedActiveTimer: this.electrifiedSlotTimers[this.activeSlot],
      electrifiedSlots: { ...this.electrifiedSlotTimers },
      slowTimer: this.playerSlowTimer,
      bleedTimer: this.playerBleedTimer,
      noJumpTimer: this.playerNoJumpTimer,
      sakuraSetEquipped: this.getWeaponSetBonuses().sakuraResist,
      sakuraAntiAssistTimer: this.sakuraAntiAssistTimer,
      crowSetEquipped: this.getWeaponSetBonuses().crowMomentum,
      dlxxxviEquipped: this.isDlxxxviEquipped(),
      dlxxxviReviveCooldown: this.dlxxxviReviveCooldown,
      dlxxxviRevivePending: this.dlxxxviRevivePending,
      softBlindTimer: this.playerSoftBlindTimer,
      prototypeSetEquipped: this.getWeaponSetBonuses().prototypeResonance,
      cyanSpiritsEquipped: this.getWeaponSetBonuses().cyanSpirits,
      cyanSpiritsBuffTimer: this.cyanSpiritsBuffTimer,
      fatalErrorEquipped: this.getWeaponSetBonuses().fatalError,
      fatalDamageCutTimer: this.fatalDamageCutTimer,
      fatalBombCount: this.getFatalBombCount(),
      deadlyAccessBurstActive: this.deadlyAccessAutoFiring,
      statusImmunities: this.armorBonuses.statusImmunities,
      maxStatusResistPct: Math.max(
        0,
        ...Object.values(this.armorBonuses.statusReductions).filter((v) => v < 100),
      ),
      doubleJumpEnabled: this.armorBonuses.doubleJump,
      bloodlustTimer: this.bloodlustTimer,
      blinkSpeedTimer: this.blinkSpeedTimer,
      phantomAmbushActive: this.phantomAmbushActive,
      duelInfo: this.duelInfo,
    });
  }

  private sendMpPlayerState() {
    if (!this.isMultiplayer || !this.mpClient) return;
    const x = Number.isFinite(this.playerPos.x) ? this.playerPos.x : 0;
    const y = Number.isFinite(this.playerPos.y) ? this.playerPos.y : 0;
    const z = Number.isFinite(this.playerPos.z) ? this.playerPos.z : 26;
    const yaw = Number.isFinite(this.yaw) ? this.yaw : 0;
    const pitch = Number.isFinite(this.pitch) ? this.pitch : 0;
    this.mpClient.sendImmediate({
      type: 'player:state',
      x,
      y,
      z,
      yaw,
      pitch,
      weaponId: this.getActiveWeapon().id,
      armorLoadout: this.armorLoadout,
      stealth: this.isPlayerStealthActive(),
      pseudoStealth: false,
      reloadStealth: this.isReloadStealthActive(),
      orbitShield: this.playerRespawnTimer <= 0 && this.orbitShieldTimer > 0,
      guarding: this.playerRespawnTimer <= 0 && this.guardTimer > 0,
      antiAimAssist: this.isSakuraAntiAssistActive(),
      loadoutIds: Object.values(this.loadout),
    });
  }

  public isCurrentlyInMultiplayerMatch(): boolean {
    return this.isMultiplayer && this.phase !== 'title' && this.phase !== 'gameover';
  }

  public isInMultiplayerRoom(roomCode: string, playerId: string): boolean {
    return (
      this.isMultiplayer &&
      this.mpRoomCode === roomCode &&
      this.localPlayerId === playerId &&
      this.phase !== 'title' &&
      this.phase !== 'gameover'
    );
  }

  public resyncMultiplayerMatch(opts: {
    client: MultiplayerClient;
    localPlayerId: string;
    localPlayerName: string;
    localTeam: number;
    roomCode: string;
    mode: MpGameMode;
    stageId?: ArenaStageId;
    durationSec: number;
    spawn: { x: number; y: number; z: number; yaw: number };
    actors: MpNetActorState[];
    duelInfo?: MpDuelInfo;
  }) {
    if (!this.isInMultiplayerRoom(opts.roomCode, opts.localPlayerId)) {
      this.startMultiplayerMatch(opts);
      return;
    }
    this.setStage(opts.stageId ?? 'standard');
    this.mpClient = opts.client;
    this.localPlayerName = opts.localPlayerName;
    this.localPlayerTeam = opts.localTeam;
    this.activeGameMode = opts.mode;
    this.duelInfo = opts.duelInfo;

    if (!this.mpUnsub) {
      this.mpUnsub = opts.client.subscribe((msg) => this.handleMpMessage(msg));
    }

    const me = opts.actors.find((a) => a.id === opts.localPlayerId);
    if (me) {
      if (me.isDead && this.playerRespawnTimer <= 0) {
        this.playerRespawnTimer = 1.5;
      } else if (!me.isDead && this.playerRespawnTimer > 0) {
        this.playerRespawnTimer = 0;
        this.dlxxxviRevivePending = false;
        this.dlxxxviVoidFallRevive = false;
        this.mpVoidFallSent = false;
        this.playerSoftBlindTimer = 0;
        this.grappleTimer = 0;
        this.grappleExtendTimer = 0;
        this.grappleTargetEnemy = null;
        this.playerPos.set(opts.spawn.x, opts.spawn.y, opts.spawn.z);
        this.playerVel.set(0, 0, 0);
        this.yaw = opts.spawn.yaw;
        const vm = this.viewModels[this.activeSlot];
        if (vm && this.phase === 'playing') vm.root.visible = true;
      }
    }

    this.syncMultiplayerActors(opts.actors);
    this.sendMpPlayerState();
    this.pushHudSnapshot();
  }

  public startMultiplayerMatch(opts: {
    client: MultiplayerClient;
    localPlayerId: string;
    localPlayerName: string;
    localTeam: number;
    roomCode: string;
    mode: MpGameMode;
    stageId?: ArenaStageId;
    durationSec: number;
    spawn: { x: number; y: number; z: number; yaw: number };
    actors: MpNetActorState[];
    duelInfo?: MpDuelInfo;
  }) {
    soundEngine.unlock();
    this.stopMultiplayerMatch();
    this.clearCombatEntities();

    this.setStage(opts.stageId ?? 'standard');
    this.isMultiplayer = true;
    this.mpVoidFallSent = false;
    this.dlxxxviVoidFallRevive = false;
    this.mpClient = opts.client;
    this.localPlayerId = opts.localPlayerId;
    this.localPlayerName = opts.localPlayerName;
    this.localPlayerTeam = opts.localTeam;
    this.mpRoomCode = opts.roomCode;
    this.activeGameMode = opts.mode;
    this.duelInfo = opts.duelInfo;

    this.playerPos.set(opts.spawn.x, opts.spawn.y, opts.spawn.z);
    this.playerVel.set(0, 0, 0);
    this.yaw = opts.spawn.yaw;
    this.pitch = 0;
    this.hp = this.maxHp;
    this.shield = this.maxShield;
    this.dashCooldown = 0;
    this.guardTimer = 0;
    this.guardCooldown = 0;
    this.guardBlockFlash = 0;
    this.guardBlockedCount = 0;
    if (this.guardShieldGroup) this.guardShieldGroup.visible = false;
    this.playerStealthTimer = 0;
    this.playerBlindTimer = 0;
    this.playerSoftBlindTimer = 0;
    this.playerSlowTimer = 0;
    this.playerBleedTimer = 0;
    this.playerBleedTick = 0;
    this.playerNoJumpTimer = 0;
    this.playerSensDownTimer = 0;
    this.playerWeakTimer = 0;
    this.playerWeakMult = 1;
    this.cyanSpiritsBuffTimer = 0;
    this.sakuraAntiAssistTimer = 0;
    this.airJumpsLeft = this.armorBonuses.doubleJump ? 1 : 0;
    this.blinkSpeedTimer = 0;
    this.bloodlustTimer = 0;
    this.phantomSpeedTimer = 0;
    this.phantomAmbushActive = false;
    this.grappleTimer = 0;
    this.grappleExtendTimer = 0;
    this.grappleTargetEnemy = null;
    this.grappleStallTimer = 0;
    this.clearPlayerElectrified();
    this.slotFireCooldowns = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
    this.crowDashTimer = 0;
    this.crowDashPulseTimer = 0;
    this.weaponChargeTime = 0;
    this.wasFiringHeld = false;
    this.playerBurnTimer = 0;
    this.playerBurnTick = 0;
    this.dlxxxviReviveCooldown = 0;
    this.dlxxxviRevivePending = false;
    this.matchTimeRemaining = opts.durationSec;
    this.playerRespawnTimer = 0;
    this.playerInvulnTimer = 1.6;
    this.team1Score = 0;
    this.team2Score = 0;
    this.score = 0;
    this.kills = 0;
    this.deaths = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.damageFlash = 0;
    this.healFlash = 0;
    this.gadgetCooldowns = { 1: 0, 2: 0 };
    this.gadgetActives = { 1: 0, 2: 0 };
    this.orbitShieldTimer = 0;
    this.overdriveTimer = 0;
    this.mpStateTimer = 0;
    this.mpHealAccumHp = 0;
    this.mpHealAccumShield = 0;
    this.slotStates = this.createInitialSlotStates();
    this.equipSlot(1, false);

    this.waveBanner =
      opts.mode === 'duel'
        ? `ルーム ${opts.roomCode} · 1v1 適応デュエル`
        : opts.mode === 'team_5v5'
        ? `ルーム ${opts.roomCode} · チーム戦 (${opts.localTeam === 1 ? 'BLUE' : 'RED'})`
        : `ルーム ${opts.roomCode} · デスマッチ`;
    this.waveBannerTimer = 3.2;

    this.syncMultiplayerActors(opts.actors);
    this.mpUnsub = opts.client.subscribe((msg) => this.handleMpMessage(msg));
    this.setPhase('playing');
    this.sendMpPlayerState();
    this.requestLock();
  }

  public stopMultiplayerMatch() {
    if (this.mpUnsub) {
      this.mpUnsub();
      this.mpUnsub = null;
    }
    this.mpClient = null;
    this.isMultiplayer = false;
    this.mpRoomCode = '';
    this.duelInfo = undefined;
  }

  private syncMultiplayerActors(actors: MpNetActorState[]) {
    const incomingIds = new Set<string>();

    for (const a of actors) {
      if (a.id === this.localPlayerId) {
        this.hp = a.hp;
        this.maxHp = a.maxHp;
        this.shield = a.shield;
        this.maxShield = a.maxShield;
        this.kills = a.kills;
        this.deaths = a.deaths;
        this.score = a.score;
        this.cyanSpiritsBuffTimer = a.cyanSpiritsBuffTimer ?? 0;
        this.fatalDamageCutTimer = a.fatalDamageCutTimer ?? 0;
        this.mpFatalBombCount = a.fatalBombCount ?? 0;
        if (this.mpFatalBombCount <= 0) {
          for (const en of this.enemies) {
            en.fatalBombStacks = 0;
            if (en.fatalBombMarker) en.fatalBombMarker.visible = false;
          }
        }
        continue;
      }

      const ax = Number.isFinite(a.x) ? a.x : 0;
      const ay = Number.isFinite(a.y) ? a.y : 0;
      const az = Number.isFinite(a.z) ? a.z : 26;
      const ayaw = Number.isFinite(a.yaw) ? a.yaw : 0;
      const targetRotY = a.isBot ? ayaw : ayaw + Math.PI;
      const labelName = a.isDisconnected ? `${a.name}[切]` : a.name;

      incomingIds.add(a.id);
      let existing = this.enemies.find((e) => e.netId === a.id);

      const isTeamColored = this.activeGameMode === 'team_5v5' || this.activeGameMode === 'duel';
      const isAlly = isTeamColored && a.team === this.localPlayerTeam;
      const accentHex = isTeamColored
        ? a.team === 1
          ? '#38bdf8'
          : '#ef4444'
        : a.isBot
        ? '#fb923c'
        : '#facc15';

      if (!existing) {
        const armorLoadout = a.armorLoadout ?? {};
        const rig = buildEnemyRig(a.archetype, this.textures.contactShadow, armorLoadout);
        if (isTeamColored) {
          const hex = a.team === 1 ? 0x38bdf8 : 0xef4444;
          rig.visorMat.color.setHex(hex);
          rig.visorMat.emissive.setHex(a.team === 1 ? 0x0284c7 : 0xdc2626);
        } else {
          const ffaHex = FFA_COLORS[(a.team + 3) % FFA_COLORS.length];
          rig.visorMat.color.setHex(ffaHex);
          rig.visorMat.emissive.setHex(ffaHex);
        }

        const weapon = WEAPON_BY_ID[a.weaponId] ?? WEAPONS[0];
        rig.gunMat.emissive.set(weapon.accentColor);
        rig.setWeaponVisual(weapon.archetype);

        const nameplate = createActorNameplate(labelName, accentHex, a.isBot);
        nameplate.sprite.position.set(0, rig.height + 0.65, 0);
        rig.root.add(nameplate.sprite);

        const pos = new THREE.Vector3(ax, ay, az);
        rig.root.position.copy(pos);
        rig.root.rotation.y = targetRotY;
        const canSeeStealth = this.getWeaponSetBonuses().crowMomentum;
        const hiddenByStealth = Boolean(a.stealth) && !isAlly && !canSeeStealth;
        const isPseudo = Boolean(a.pseudoStealth) && !a.isDead;
        const shouldShow = !a.isDead && !hiddenByStealth;
        rig.root.visible = shouldShow;
        rig.setStealthOpacity(
          a.stealth
            ? isAlly
              ? 0.36
              : canSeeStealth
              ? 0.58
              : 1.0
            : isPseudo
            ? isAlly
              ? 0.42
              : canSeeStealth
              ? 0.72
              : 0.18
            : 1.0,
        );
        nameplate.sprite.visible = shouldShow && (canSeeStealth || !isPseudo || isAlly);
        this.scene.add(rig.root);

        existing = {
          id: this.nextEntityId++,
          netId: a.id,
          isRemotePlayer: !a.isBot,
          name: a.name,
          archetype: a.archetype,
          rig,
          pos,
          vel: new THREE.Vector3(),
          netTargetPos: new THREE.Vector3(ax, ay, az),
          netTargetYaw: targetRotY,
          netStealth: Boolean(a.stealth),
          netPseudoStealth: isPseudo,
          netOrbitShield: Boolean(a.orbitShield),
          netGuarding: Boolean(a.guarding),
          netElectrified: Boolean(a.electrified),
          netAntiAimAssist: Boolean(a.antiAimAssist),
          netCrowAssistReduce: Boolean(a.crowAssistReduce),
          netDisconnected: Boolean(a.isDisconnected),
          walkPhase: 0,
          nameplate,
          hp: a.hp,
          maxHp: a.maxHp,
          speed: 6.2,
          fireCooldown: 0,
          windupTimer: 0,
          isWindingUp: false,
          hitFlashTimer: 0,
          slowTimer: 0,
          burnTimer: 0,
          burnDps: 0,
          burnOwnerId: 0,
          burnOwnerTeam: 1,
          bleedTimer: 0,
          bleedDps: 0,
          bleedOwnerId: 0,
          bleedOwnerTeam: 1,
          stunTimer: 0,
          blindTimer: 0,
          softBlindTimer: 0,
          noJumpTimer: 0,
          sensDownTimer: 0,
          atkWeakTimer: 0,
          atkWeakMult: 1,
          electrifiedWeaponId: null,
          electrifiedTimer: 0,
          strafeSign: 1,
          strafeTimer: 1,
          team: a.team,
          isAlly,
          kills: a.kills,
          deaths: a.deaths,
          score: a.score,
          isDead: a.isDead,
          respawnTimer: 0,
          invulnTimer: a.invuln ? 0.5 : 0,
          weapon,
          weaponSwitchTimer: 0,
          burstLeft: 0,
          armorLoadout,
          armorBonuses: computeArmorBonuses(armorLoadout),
        };
        this.enemies.push(existing);
      } else {
        const wasDead = existing.isDead;
        const teamChanged = existing.team !== a.team;
        existing.name = a.name;
        existing.team = a.team;
        existing.isAlly = isAlly;
        existing.hp = a.hp;
        existing.maxHp = a.maxHp;
        existing.isDead = a.isDead;
        existing.invulnTimer = a.invuln ? 0.4 : 0;
        existing.kills = a.kills;
        existing.deaths = a.deaths;
        existing.score = a.score;
        existing.netStealth = a.isDead ? false : Boolean(a.stealth);
        existing.netPseudoStealth = a.isDead ? false : Boolean(a.pseudoStealth);
        existing.netOrbitShield = Boolean(a.orbitShield);
        existing.netGuarding = a.isDead ? false : Boolean(a.guarding);
        existing.netElectrified = a.isDead ? false : Boolean(a.electrified);
        existing.netAntiAimAssist = a.isDead ? false : Boolean(a.antiAimAssist);
        existing.netCrowAssistReduce = a.isDead ? false : Boolean(a.crowAssistReduce);
        existing.netDisconnected = Boolean(a.isDisconnected);
        if (a.isDead) {
          existing.fatalBombStacks = 0;
          if (existing.fatalBombMarker) existing.fatalBombMarker.visible = false;
        }

        if (teamChanged) {
          if (isTeamColored) {
            const hex = a.team === 1 ? 0x38bdf8 : 0xef4444;
            existing.rig.visorMat.color.setHex(hex);
            existing.rig.visorMat.emissive.setHex(a.team === 1 ? 0x0284c7 : 0xdc2626);
          } else {
            const ffaHex = FFA_COLORS[(a.team + 3) % FFA_COLORS.length];
            existing.rig.visorMat.color.setHex(ffaHex);
            existing.rig.visorMat.emissive.setHex(ffaHex);
          }
        }

        if (!existing.netTargetPos) {
          existing.netTargetPos = new THREE.Vector3(ax, ay, az);
        } else {
          existing.netTargetPos.set(ax, ay, az);
        }
        const jumpDistSq =
          (existing.pos.x - ax) ** 2 + (existing.pos.y - ay) ** 2 + (existing.pos.z - az) ** 2;
        if (wasDead !== a.isDead || jumpDistSq > 14 * 14) {
          existing.pos.set(ax, ay, az);
          existing.rig.root.position.set(ax, ay, az);
          existing.rig.root.rotation.y = targetRotY;
          existing.hitFlashTimer = 0;
          existing.rig.armorMat.emissive.setHex(0x000000);
          existing.rig.armorMat.emissiveIntensity = 0;
        }
        existing.netTargetYaw = targetRotY;

        if (existing.weapon.id !== a.weaponId && WEAPON_BY_ID[a.weaponId]) {
          existing.weapon = WEAPON_BY_ID[a.weaponId];
          existing.rig.gunMat.emissive.set(existing.weapon.accentColor);
          existing.rig.setWeaponVisual(existing.weapon.archetype);
        }
        const canSeeStealth = this.getWeaponSetBonuses().crowMomentum;
        const hiddenByStealth = existing.netStealth && !isAlly && !canSeeStealth;
        const isPseudo = Boolean(existing.netPseudoStealth);
        const shouldShow = !a.isDead && !hiddenByStealth;
        existing.rig.root.visible = shouldShow;
        existing.rig.setStealthOpacity(
          existing.netStealth
            ? isAlly
              ? 0.36
              : canSeeStealth
              ? 0.58
              : 1.0
            : isPseudo
            ? isAlly
              ? 0.42
              : canSeeStealth
              ? 0.72
              : 0.18
            : 1.0,
        );
        existing.rig.guardShield.visible = shouldShow && Boolean(existing.netGuarding);
        if (existing.nameplate) {
          existing.nameplate.sprite.visible = shouldShow && (canSeeStealth || !isPseudo || isAlly);
          existing.nameplate.update(
            labelName,
            a.maxHp > 0 ? a.hp / a.maxHp : 0,
            accentHex,
            a.isBot,
          );
        }
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.netId && !incomingIds.has(e.netId)) {
        e.nameplate?.dispose();
        this.scene.remove(e.rig.root);
        e.rig.dispose();
        this.enemies.splice(i, 1);
      }
    }
  }

  private handleMpMessage(msg: MpServerMsg) {
    if (!this.isMultiplayer) return;

    if (msg.type === 'match:tick') {
      this.matchTimeRemaining = msg.matchTimeRemaining;
      this.team1Score = msg.team1Score;
      this.team2Score = msg.team2Score;
      if (msg.duelInfo) {
        const prevLv = this.duelInfo?.botLevel ?? 1;
        this.duelInfo = msg.duelInfo;
        if (msg.duelInfo.botLevel > prevLv) {
          this.statusTip = `⚔ DUEL BOT 適応 Lv.${msg.duelInfo.botLevel}：${msg.duelInfo.mimicStyle}を学習！`;
          this.statusTipTimer = 2.4;
        }
      }
      this.syncMultiplayerActors(msg.actors);
      return;
    }

    if (msg.type === 'match:you_damaged') {
      this.hp = msg.hp;
      this.shield = msg.shield;
      this.damageFlash = msg.isHeadshot ? 0.78 : msg.isBurn ? 0.25 : 0.55;
      if (!msg.isBurn) {
        this.cameraShake = Math.min(0.24, this.cameraShake + (msg.isHeadshot ? 0.16 : 0.11));
        soundEngine.playDamage();
      }
      if (msg.isHeadshot) {
        this.statusTip = `⚠ ${msg.attackerName} から頭部被弾！`;
        this.statusTipTimer = 1.3;
      }
      if (msg.pushX && msg.pushZ) {
        this.playerVel.x += msg.pushX * 5.5;
        this.playerVel.z += msg.pushZ * 5.5;
      }
      if (msg.blindSec && msg.blindSec > 0 && this.getStatusScale('blind') > 0) {
        this.playerBlindTimer = Math.max(this.playerBlindTimer, msg.blindSec);
      }
      if (msg.slowSec && msg.slowSec > 0 && this.getStatusScale('slow') > 0) {
        this.playerSlowTimer = Math.max(this.playerSlowTimer, msg.slowSec);
      }
      if (msg.bleedDps && msg.bleedDps > 0 && this.getStatusScale('bleed') > 0) {
        this.playerBleedTimer = Math.max(this.playerBleedTimer, msg.bleedSec ?? 4.0);
        this.playerBleedDps = Math.max(this.playerBleedDps, msg.bleedDps);
      }
      if (msg.noJumpSec && msg.noJumpSec > 0 && this.getStatusScale('noJump') > 0) {
        this.playerNoJumpTimer = Math.max(this.playerNoJumpTimer, msg.noJumpSec);
      }
      if (msg.sensDownSec && msg.sensDownSec > 0 && this.getStatusScale('sensDown') > 0) {
        this.playerSensDownTimer = Math.max(this.playerSensDownTimer, msg.sensDownSec);
      }
      if (msg.atkWeakSec && msg.atkWeakSec > 0 && this.getStatusScale('atkWeak') > 0) {
        this.playerWeakTimer = Math.max(this.playerWeakTimer, msg.atkWeakSec);
        this.playerWeakMult = Math.min(this.playerWeakMult, msg.atkWeakFactor ?? 0.5);
      }
      if (msg.halveAmmo) {
        this.halvePlayerAmmo();
      }
      if (
        msg.electrifySec &&
        msg.electrifySec > 0 &&
        (this.getStatusScale('electrify') > 0 || msg.electrifyPierceImmune)
      ) {
        this.inflictPlayerElectrify(
          msg.electrifySec,
          msg.electrifyWeaponId,
          false,
          Boolean(msg.electrifyPierceImmune),
        );
      }
      return;
    }

    if (msg.type === 'match:guard_blocked') {
      this.guardTimer = msg.guardRemaining;
      this.guardBlockedCount += 1;
      this.guardBlockFlash = 1.0;
      this.cameraShake = Math.min(0.12, this.cameraShake + 0.03);
      soundEngine.playGuardBlock();
      const atkPos = new THREE.Vector3(msg.attackerX, this.playerPos.y + 1.2, msg.attackerZ);
      _v2.copy(atkPos).sub(this.playerPos);
      _v2.y = 0;
      if (_v2.lengthSq() > 0.01) _v2.normalize();
      else _v2.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const sparkPos = new THREE.Vector3(
        this.playerPos.x + _v2.x * 1.1,
        this.playerPos.y + 1.32,
        this.playerPos.z + _v2.z * 1.1,
      );
      this.spawnParticles(sparkPos, 9, new THREE.Color(0x38bdf8), 7.5);
      if (msg.reflectDamage && msg.reflectDamage > 0) {
        this.spawnTracer(sparkPos, atkPos, new THREE.Color(0x7b68ee), 0.16, 1.45);
        this.hitmarkerKind = 'normal';
        this.hitmarkerTimer = 0.16;
        soundEngine.playHitmarker(false, false);
        this.statusTip = `🛡️ プロトタイプ反射：${msg.reflectDamage} ダメージ返還！`;
        this.statusTipTimer = 1.1;
      }
      this.pushHudSnapshot();
      return;
    }

    if (msg.type === 'match:you_killed') {
      this.playerRespawnTimer = msg.respawnTimer;
      this.dlxxxviRevivePending = Boolean(msg.isDlxxxviRevive);
      if (msg.reviveCooldown !== undefined) {
        this.dlxxxviReviveCooldown = msg.reviveCooldown;
      }
      this.isScoped = false;
      this.mouseDownLeft = false;
      this.touchFireActive = false;
      this.guardTimer = 0;
      this.guardCooldown = 0;
      this.guardBlockFlash = 0;
      this.guardBlockedCount = 0;
      if (this.guardShieldGroup) this.guardShieldGroup.visible = false;
      this.playerStealthTimer = 0;
      this.stopContinuousPrototypeLaser();
      this.playerBlindTimer = 0;
      this.playerSoftBlindTimer = 0;
      this.playerSlowTimer = 0;
      this.playerBleedTimer = 0;
      this.playerBleedTick = 0;
      this.playerNoJumpTimer = 0;
      this.playerSensDownTimer = 0;
      this.playerWeakTimer = 0;
      this.playerWeakMult = 1;
      this.cyanSpiritsBuffTimer = 0;
      this.sakuraAntiAssistTimer = 0;
      this.fatalDamageCutTimer = 0;
      this.deadlyAccessAutoFiring = false;
      this.blinkSpeedTimer = 0;
      this.bloodlustTimer = 0;
      this.phantomSpeedTimer = 0;
      this.phantomAmbushActive = false;
      this.grappleTimer = 0;
      this.grappleExtendTimer = 0;
      this.grappleTargetEnemy = null;
      this.grappleStallTimer = 0;
      this.clearPlayerElectrified();
      this.orbitShieldTimer = 0;
      this.overdriveTimer = 0;
      if (this.orbitShieldGroup) this.orbitShieldGroup.visible = false;
      const vm = this.viewModels[this.activeSlot];
      if (vm) vm.root.visible = false;
      if (this.dlxxxviRevivePending) {
        this.spawnShockwave(this.playerPos, 4.5, new THREE.Color(0x7b68ee));
        this.spawnParticles(this.playerPos, 18, new THREE.Color(0x7b68ee), 8);
        this.spawnParticles(this.playerPos, 10, new THREE.Color(0xe2e8f0), 6);
        this.statusTip = 'プロトタイプ・DLXXXVI：相手への得点無効 · 3秒後にその場で復活！';
        this.statusTipTimer = 3.0;
      } else {
        this.spawnParticles(this.playerPos, 16, new THREE.Color(0x38bdf8), 8);
        this.statusTip = `${msg.killerName} に撃破された！`;
        this.statusTipTimer = 2.2;
      }
      this.pushHudSnapshot();
      return;
    }

    if (msg.type === 'match:soft_blind') {
      if (this.playerRespawnTimer <= 0) {
        this.playerSoftBlindTimer = Math.max(this.playerSoftBlindTimer, msg.duration);
        this.statusTip = `プロトタイプ残響：${msg.victimName} 撃破のピンク靄で視界不良 (${msg.duration.toFixed(1)}s)`;
        this.statusTipTimer = 2.0;
        this.pushHudSnapshot();
      }
      return;
    }

    if (msg.type === 'match:you_respawn') {
      const wasSelfRevive = Boolean(msg.isDlxxxviRevive);
      this.dlxxxviRevivePending = false;
      this.dlxxxviVoidFallRevive = false;
      this.mpVoidFallSent = false;
      if (msg.reviveCooldown !== undefined) {
        this.dlxxxviReviveCooldown = msg.reviveCooldown;
      }
      this.playerRespawnTimer = 0;
      this.playerInvulnTimer = wasSelfRevive ? 3.0 : 1.6;
      this.guardTimer = 0;
      this.guardCooldown = 0;
      this.guardBlockFlash = 0;
      this.guardBlockedCount = 0;
      if (this.guardShieldGroup) this.guardShieldGroup.visible = false;
      this.playerStealthTimer = 0;
      this.playerBlindTimer = 0;
      this.playerSoftBlindTimer = 0;
      this.playerSlowTimer = 0;
      this.playerBleedTimer = 0;
      this.playerBleedTick = 0;
      this.playerNoJumpTimer = 0;
      this.playerSensDownTimer = 0;
      this.playerWeakTimer = 0;
      this.playerWeakMult = 1;
      this.cyanSpiritsBuffTimer = 0;
      this.sakuraAntiAssistTimer = 0;
      this.fatalDamageCutTimer = 0;
      this.deadlyAccessAutoFiring = false;
      this.airJumpsLeft = this.armorBonuses.doubleJump ? 1 : 0;
      this.blinkSpeedTimer = 0;
      this.bloodlustTimer = 0;
      this.phantomSpeedTimer = 0;
      this.phantomAmbushActive = false;
      this.grappleTimer = 0;
      this.grappleExtendTimer = 0;
      this.grappleTargetEnemy = null;
      this.grappleStallTimer = 0;
      this.clearPlayerElectrified();
      this.slotFireCooldowns = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
      this.playerPos.set(msg.x, msg.y, msg.z);
      this.playerVel.set(0, 0, 0);
      this.yaw = msg.yaw;
      this.hp = msg.hp;
      this.maxHp = msg.maxHp;
      this.shield = msg.shield;
      this.maxShield = msg.maxShield;
      ([1, 2, 3, 4, 5, 6] as WeaponSlotId[]).forEach((slot) => {
        const st = this.slotStates[slot];
        st.ammo = st.maxAmmo;
        st.reloading = false;
        st.reloadProgress = 0;
      });
      const vm = this.viewModels[this.activeSlot];
      if (vm && this.phase === 'playing') vm.root.visible = true;
      soundEngine.playPickup();
      this.healFlash = 0.35;
      if (wasSelfRevive) {
        this.spawnShockwave(this.playerPos, 5.2, new THREE.Color(0x7b68ee));
        this.spawnParticles(this.playerPos, 20, new THREE.Color(0x7b68ee), 8.5);
        this.spawnParticles(this.playerPos, 12, new THREE.Color(0xe2e8f0), 6.5);
        this.statusTip = 'プロトタイプ・DLXXXVI：その場に復活完了！3秒無敵 (CT 44s)';
        this.statusTipTimer = 2.6;
      }
      this.sendMpPlayerState();
      this.pushHudSnapshot();
      return;
    }

    if (msg.type === 'match:hit_confirm') {
      if (msg.blocked) {
        soundEngine.playGuardBlock();
        this.statusTip = '🛡 正面ガードに防がれた！';
        this.statusTipTimer = 0.9;
        return;
      }
      if (msg.fatalErrorTriggered) {
        this.fatalDamageCutTimer = Math.max(this.fatalDamageCutTimer, msg.fatalDamageCutSec ?? 4.5);
        this.healFlash = Math.max(this.healFlash, 0.36);
        this.statusTip = `致命的なエラー発動：HP+${msg.fatalHealHp ?? 0} / 盾+${msg.fatalHealShield ?? 0} & ダメージカットシールド(4.5s)`;
        this.statusTipTimer = 1.6;
      }
      if (msg.killed) {
        this.combo += 1;
        this.comboTimer = 4.2;
        this.hitmarkerKind = 'kill';
        this.hitmarkerTimer = 0.22;
        soundEngine.playHitmarker(msg.isHeadshot, true);
        if (this.getActiveWeapon().special === 'kill_stealth') {
          this.playerStealthTimer = 3.0;
          soundEngine.playCloak();
          this.statusTip = 'バードストライク：ステルス透明化 (3.0s)';
          this.statusTipTimer = 1.6;
        }
        if (this.getWeaponSetBonuses().cyanSpirits) {
          this.cyanSpiritsBuffTimer = 6.0;
          this.healFlash = Math.max(this.healFlash, 0.35);
          this.statusTip = '《シアン・スピリッツ》蒼精覚醒：HP+30 / シールド+50 & 速度+25% / 攻撃+20% (6s)';
          this.statusTipTimer = 1.8;
        }
      }
      return;
    }

    if (msg.type === 'match:fx') {
      this.handleRemoteMpFx(msg.fx);
      return;
    }

    if (msg.type === 'match:ended') {
      this.team1Score = msg.team1Score;
      this.team2Score = msg.team2Score;
      if (msg.duelInfo) {
        this.duelInfo = msg.duelInfo;
      }
      this.syncMultiplayerActors(msg.actors);
      this.unlockPointer();
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.touchFireActive = false;
      this.isScoped = false;
      this.stopContinuousPrototypeLaser();

      const { playerRank } = this.buildScoreboard();
      let outcome: MatchResultStats['outcome'] = 'victory';
      if (this.activeGameMode === 'team_5v5' || this.activeGameMode === 'duel') {
        const myScore = this.localPlayerTeam === 1 ? this.team1Score : this.team2Score;
        const oppScore = this.localPlayerTeam === 1 ? this.team2Score : this.team1Score;
        outcome = myScore > oppScore ? 'victory' : myScore < oppScore ? 'defeat' : 'draw';
      } else {
        outcome = playerRank === 1 ? 'victory' : 'defeat';
      }

      const result = this.buildMatchResult(outcome);
      this.stopMultiplayerMatch();
      soundEngine.playWaveClear();
      this.setPhase('gameover');
      this.callbacks.onGameOver(result);
    }
  }

  public dispose() {
    this.disposed = true;
    this.stopMultiplayerMatch();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    if (this.orientationTimer !== null) {
      window.clearTimeout(this.orientationTimer);
    }

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onOrientationChange);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('wheel', this.onWheel);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    const dom = this.renderer.domElement;
    dom.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('webglcontextlost', this.onContextLost);

    this.clearCombatEntities();

    ([1, 2, 3, 4, 5, 6] as WeaponSlotId[]).forEach((slot) => {
      this.viewModels[slot]?.dispose();
    });

    if (this.guardShieldGroup) {
      this.camera.remove(this.guardShieldGroup);
      this.disposeObjectTree(this.guardShieldGroup);
      this.guardShieldGroup = null;
      this.guardPanelMat = null;
      this.guardFrameMat = null;
    }

    for (const beam of this.protoBeamMeshes) {
      this.scene.remove(beam.outer, beam.inner);
      (beam.outer.material as THREE.Material).dispose();
      (beam.inner.material as THREE.Material).dispose();
    }
    this.protoBeamMeshes = [];

    this.arena.dispose();
    this.projCoreGeo.dispose();
    this.projSphereGeo.dispose();
    this.projHaloGeo.dispose();
    this.projRingGeo.dispose();
    this.projDiscGeo.dispose();
    this.projDiscHaloGeo.dispose();
    this.projMissileBodyGeo.dispose();
    this.projMissileNoseGeo.dispose();
    this.projDroneHullGeo.dispose();
    this.projDroneSpineGeo.dispose();
    this.projDroneWingGeo.dispose();
    this.projDroneWingTipGeo.dispose();
    this.projDroneFinGeo.dispose();
    this.projDroneNacelleGeo.dispose();
    this.projDroneSensorGeo.dispose();
    this.tracerGeo.dispose();
    this.shockGeo.dispose();
    this.windBladeGeo.dispose();
    this.auraPillarGeo.dispose();
    this.auraRingGeo.dispose();
    this.auraPoolGeo.dispose();
    this.auraTendrilGeo.dispose();
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.textures.arenaFloor.dispose();
    this.textures.metalCrate.dispose();
    this.textures.rockCliff.dispose();
    this.textures.voxelWeaponPattern.dispose();
    this.textures.contactShadow.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }

  private handleRemoteMpFx(fx: MpFxEvent) {
    const color = new THREE.Color(fx.colorHex || '#38bdf8');
    const start = new THREE.Vector3(fx.startX, fx.startY, fx.startZ);

    if (fx.kind === 'feet_aura') {
      this.spawnPurpleFeetAura(start);
      return;
    }
    if (fx.kind === 'crimson_drop') {
      this.spawnFallingCrimsonLightning(start, false);
      return;
    }
    if (fx.kind === 'shockwave') {
      this.spawnShockwave(start, fx.radius ?? 3, color);
      this.spawnParticles(start, 10, color, 7);
      return;
    }
    if (fx.kind === 'lightning' && fx.endX !== undefined && fx.endY !== undefined && fx.endZ !== undefined) {
      this.spawnCrimsonBlackLightning(start, new THREE.Vector3(fx.endX, fx.endY, fx.endZ), false);
      return;
    }
    if (fx.kind === 'projectile') {
      if (this.projectiles.length > 160) {
        this.removeProjectile(0);
      }
      const vx = fx.vx ?? 0;
      const vy = fx.vy ?? 0;
      const vz = fx.vz ?? 0;
      const scale = fx.widthScale ?? (fx.homing ? 1.55 : 1.3);
      const mesh = this.createProjectileVisual(color, {
        scale,
        isDisc: fx.isDisc,
        isVortex: fx.isVortex,
        isFlame: fx.isFlame,
        isHoming: fx.homing,
        isMissile: fx.isMissile,
        isDrone: fx.isDrone,
      });
      mesh.position.copy(start);
      this.scene.add(mesh);

      this.projectiles.push({
        active: true,
        ownerId: -1,
        ownerTeam: fx.team ?? 2,
        mesh,
        pos: start.clone(),
        vel: new THREE.Vector3(vx, vy, vz),
        gravityScale: fx.gravityScale ?? 0,
        damage: 0,
        explosionRadius: fx.radius ?? 0,
        special: fx.homing && !fx.isMissile ? 'prototype_spring' : 'none',
        bouncesLeft: 0,
        life: fx.duration ?? 3.4,
        color,
        isVortex: Boolean(fx.isVortex),
        isFlame: Boolean(fx.isFlame),
        isHoming: Boolean(fx.homing),
        homingTurnRate: fx.homingTurnRate ?? 5.0,
        trailAccum: 0,
        prevTrailPos: start.clone(),
        visualOnly: true,
        targetNetId: fx.targetNetId,
        senderNetId: fx.senderId,
        isMissile: Boolean(fx.isMissile),
        isDrone: Boolean(fx.isDrone),
      });
      return;
    }
    if (fx.kind === 'turret_spawn') {
      const def = fx.defId ? GADGET_BY_ID[fx.defId] : undefined;
      if (!def) return;
      const entityId = fx.entityId ?? `${fx.senderId}_turret_${Date.now()}`;
      if (this.remoteTurrets.some((rt) => rt.entityId === entityId)) return;
      const ownerTeam = fx.team ?? 2;
      const isHostileRemote =
        this.activeGameMode === 'free_for_all' || ownerTeam !== this.localPlayerTeam;
      const visual = this.buildTurretVisual(def, start, fx.yaw ?? 0, isHostileRemote);
      this.scene.add(visual.group);
      this.spawnParticles(start.clone().setY(start.y + 0.8), 12, visual.accent, 5.5);
      this.remoteTurrets.push({
        entityId,
        senderId: fx.senderId,
        ownerTeam,
        def,
        group: visual.group,
        headGroup: visual.headGroup,
        muzzlePoint: visual.muzzlePoint,
        aimLaser: visual.aimLaser,
        beaconCrystal: visual.beaconCrystal,
        pos: start.clone(),
        life: fx.duration ?? def.duration,
        color: visual.accent,
      });
      return;
    }
    if (fx.kind === 'gadget_spawn') {
      const def = fx.defId ? GADGET_BY_ID[fx.defId] : undefined;
      if (!def) return;
      const entityId = fx.entityId ?? `${fx.senderId}_gadget_${Date.now()}`;
      if (this.remoteGadgets.some((rg) => rg.entityId === entityId)) return;
      const ownerTeam = fx.team ?? 2;
      const isHostileRemote =
        this.activeGameMode === 'free_for_all' || ownerTeam !== this.localPlayerTeam;
      const accent = new THREE.Color(isHostileRemote && def.category !== 'beacon' ? '#ef4444' : def.accentColor);
      const primary = new THREE.Color(def.primaryColor);

      if (def.category === 'deploy_shield') {
        const width = fx.radius ?? def.radius;
        const height = 2.45;
        const group = new THREE.Group();
        group.position.copy(start);
        group.rotation.y = fx.yaw ?? 0;
        const baseEmitter = new THREE.Mesh(
          new THREE.BoxGeometry(width, 0.16, 0.32),
          new THREE.MeshStandardMaterial({ color: primary, metalness: 0.7, roughness: 0.3 }),
        );
        baseEmitter.position.y = 0.08;
        const shieldMesh = new THREE.Mesh(
          new THREE.BoxGeometry(width, height, 0.14),
          new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.36, side: THREE.DoubleSide }),
        );
        shieldMesh.position.y = height * 0.5 + 0.1;
        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(width + 0.08, height + 0.08, 0.16),
          new THREE.MeshBasicMaterial({ color: accent, wireframe: true, transparent: true, opacity: 0.78 }),
        );
        frame.position.copy(shieldMesh.position);
        group.add(baseEmitter, shieldMesh, frame);
        this.scene.add(group);
        this.remoteGadgets.push({
          entityId,
          senderId: fx.senderId,
          kind: 'deploy_shield',
          group,
          pos: start.clone(),
          life: fx.duration ?? def.duration,
        });
      } else if (def.category === 'mine') {
        const group = new THREE.Group();
        group.position.copy(start);
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.38, 0.16, 12),
          new THREE.MeshStandardMaterial({ color: primary, metalness: 0.75, roughness: 0.3 }),
        );
        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 8, 8),
          new THREE.MeshBasicMaterial({ color: accent }),
        );
        beacon.position.y = 0.12;
        const ringMesh = new THREE.Mesh(
          new THREE.RingGeometry(0.45, 0.58, 20),
          new THREE.MeshBasicMaterial({ color: accent, side: THREE.DoubleSide, transparent: true, opacity: 0.72 }),
        );
        ringMesh.rotation.x = -Math.PI / 2;
        ringMesh.position.y = 0.03;
        group.add(base, beacon, ringMesh);
        this.scene.add(group);
        this.remoteGadgets.push({
          entityId,
          senderId: fx.senderId,
          kind: 'mine',
          group,
          ringMesh,
          pos: start.clone(),
          life: fx.duration ?? def.duration,
        });
      } else if (def.category === 'beacon') {
        const radius = fx.radius ?? def.radius;
        const group = new THREE.Group();
        group.position.copy(start);
        const pylon = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.28, 0.9, 8),
          new THREE.MeshStandardMaterial({ color: primary, metalness: 0.7, roughness: 0.3 }),
        );
        pylon.position.y = 0.45;
        const coreMesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.26, 0),
          new THREE.MeshBasicMaterial({ color: accent, wireframe: true }),
        );
        coreMesh.position.y = 1.2;
        const ringMesh = new THREE.Mesh(
          new THREE.RingGeometry(radius - 0.18, radius, 36),
          new THREE.MeshBasicMaterial({ color: accent, side: THREE.DoubleSide, transparent: true, opacity: 0.52 }),
        );
        ringMesh.rotation.x = -Math.PI / 2;
        ringMesh.position.y = 0.05;
        group.add(pylon, coreMesh, ringMesh);
        this.scene.add(group);
        this.remoteGadgets.push({
          entityId,
          senderId: fx.senderId,
          kind: 'beacon',
          group,
          ringMesh,
          coreMesh,
          pos: start.clone(),
          life: fx.duration ?? def.duration,
        });
      }
      return;
    }
    if (fx.kind === 'gadget_remove' && fx.entityId) {
      for (let i = this.remoteTurrets.length - 1; i >= 0; i--) {
        if (this.remoteTurrets[i].entityId === fx.entityId) {
          this.scene.remove(this.remoteTurrets[i].group);
          this.disposeObjectTree(this.remoteTurrets[i].group);
          this.remoteTurrets.splice(i, 1);
        }
      }
      for (let i = this.remoteGadgets.length - 1; i >= 0; i--) {
        if (this.remoteGadgets[i].entityId === fx.entityId) {
          this.scene.remove(this.remoteGadgets[i].group);
          this.disposeObjectTree(this.remoteGadgets[i].group);
          this.remoteGadgets.splice(i, 1);
        }
      }
      return;
    }
    if (fx.endX !== undefined && fx.endY !== undefined && fx.endZ !== undefined) {
      const end = new THREE.Vector3(fx.endX, fx.endY, fx.endZ);
      const wScale = fx.widthScale ?? 1.0;
      const dur = fx.duration ?? 0.09;
      this.spawnTracer(start, end, color, dur, wScale);
      if (wScale >= 3.0) {
        this.spawnTracer(start, end, new THREE.Color(0xf3e8ff), Math.max(0.08, dur * 0.9), wScale * 0.42);
      }
    }
  }
}
