import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  createBakeryChalkboardTexture,
  createBrushedBrassTexture,
  createCheckerTileTexture,
  createDoughShadowDecalTexture,
  createFlourRingDecalTexture,
  createGlowHaloTexture,
  createLaceDoilyTexture,
  createLiveDoughMaterial,
  createMarbleFlourTexture,
  createOvenHeatShimmerMaterial,
  createPatisserieBoxTexture,
  createPlasterTexture,
  createTriplanarBrickMaterial,
  createWarmBakeryEnvironment,
  createWoodTexture,
  type LiveDoughUniforms,
} from './OvenBakeShader';
import { BakeryParticles } from './BakeryParticles';
import type { BranchDef, DecorSelection, OvenDeckState, ShowcaseItem, StationUpgradeId, ThemeMode } from '../game/types';
import type { PeelActionPayload } from '../game/GameController';
import { RECIPE_MAP } from '../data/recipes';
import { CAFE_DRINK_MAP, DECOR_ITEMS } from '../data/v2Content';

export type DoughShapeKey = 'boule' | 'baguette' | 'croissant' | 'tart' | 'cake';
export type CameraFocusMode = 'overview' | 'counter' | 'oven' | 'showcase';
type LitMat = THREE.MeshStandardMaterial | THREE.MeshLambertMaterial | THREE.MeshPhongMaterial;

export interface SceneCallbacks {
  onDoughDragProgress: (delta: number, worldPos: THREE.Vector3, dragVec: { dx: number; dy: number }) => void;
  onOvenDeckTap: (deckIndex: number) => void;
  onShowcaseTap: () => void;
  onDeliveryVanTap: () => void;
  onSlideToOvenGesture: () => void;
}

interface OvenBakeVisual {
  deckIndex: number;
  mesh: THREE.Mesh;
  uniforms: LiveDoughUniforms;
  slotPos: THREE.Vector3;
  shapeKey: DoughShapeKey;
}

interface PopAnim {
  obj: THREE.Object3D;
  age: number;
  duration: number;
  baseScale: number;
}

interface BoxWrapFlight {
  pastryMesh: THREE.Object3D;
  startPos: THREE.Vector3;
  boxPos: THREE.Vector3;
  age: number;
  duration: number;
  isVan: boolean;
  vanDepart: boolean;
  lidSnapped: boolean;
}

interface PeelTransferAnim {
  kind: 'push' | 'pull';
  deckIndex: number;
  recipeId: string;
  scoreQuality: number;
  showcaseUid?: string;
  targetSlotIndex?: number;
  glazed: boolean;
  burned: boolean;
  age: number;
  duration: number;
  scooped: boolean;
  deposited: boolean;
  flightMesh: THREE.Object3D | null;
  flightStartPos: THREE.Vector3;
  flightEndPos: THREE.Vector3;
  steamAccum: number;
}

interface CounterDoughDropAnim {
  age: number;
  duration: number;
  startPos: THREE.Vector3;
}

/** Maps any of the 60 halal recipes to its matching sculpted Blender 4.5 raw dough shape */
export function getDoughShapeForRecipe(recipeId: string): DoughShapeKey {
  const r = RECIPE_MAP[recipeId];
  if (!r) return 'boule';
  if (
    recipeId.includes('baguette') ||
    recipeId.includes('ciabatta') ||
    recipeId.includes('epi') ||
    recipeId.includes('focaccia') ||
    recipeId.includes('eclair') ||
    recipeId.includes('biscotti') ||
    recipeId.includes('financier')
  ) {
    return 'baguette';
  }
  if (
    r.tier === 2 ||
    recipeId.includes('croissant') ||
    recipeId.includes('rugelach') ||
    recipeId.includes('danish') ||
    recipeId.includes('turnover') ||
    recipeId.includes('baklava')
  ) {
    return 'croissant';
  }
  if (
    r.tier === 4 ||
    recipeId.includes('tart') ||
    recipeId.includes('galette') ||
    recipeId.includes('kunafa') ||
    recipeId.includes('maamoul') ||
    recipeId.includes('manakish') ||
    recipeId.includes('flatbread') ||
    recipeId.includes('pithivier')
  ) {
    return 'tart';
  }
  if (r.tier === 5 || r.tier === 6 || recipeId.includes('cake') || recipeId.includes('panettone') || recipeId.includes('canele')) {
    return 'cake';
  }
  return 'boule';
}

/**
 * Flagship Portrait 9:16 Three.js WebGL2 Artisan Bakery Diorama Engine (Visual #1 Edition).
 * Features:
 *  - World-space triplanar firebrick masonry + arched oven mouth soot darkening
 *  - Custom Warm Bakery Studio PMREM IBL (soft brushed antique brass, zero cold chrome glare)
 *  - Selective additive glow halos strictly on oven hearth embers & Dark Mode lanterns
 *  - 5 sculpted Blender 4.5 raw dough shapes + animated 3D Baker's Scoring Lame + flour ring decal
 *  - 5 distinct 3D architectural hero prop kits per Franchise Branch
 *  - 3D animated pastry-to-ribbon-box -> Express Delivery Van drive-off sequence
 *  - Smooth cinematic micro-camera framing & dynamic Dawn -> Noon -> Golden Hour sun sweep
 */
export class BakeryScene {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private particles: BakeryParticles;
  private callbacks: SceneCallbacks;

  private elapsed = 0;
  private disposed = false;
  private paused = true; // Starts paused behind Dual Splash Screens so splashes play at pure 60 FPS!
  private readonly isMobile: boolean;
  private shadowRefreshPending = true;
  private shadowCooldown = 0;
  private readonly _desiredPos = new THREE.Vector3();
  private readonly _desiredTarget = new THREE.Vector3();
  private readonly _projVec = new THREE.Vector3();
  private sharedTrayGeom = new THREE.CylinderGeometry(0.145, 0.135, 0.014, 14);
  private sharedDoilyGeom = new THREE.PlaneGeometry(0.24, 0.24);
  private sharedDoilyMat!: THREE.MeshBasicMaterial;

  // Lighting & Dynamic Sun Sweep rig
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private hearthLight: THREE.PointLight;
  private lanternLights: THREE.PointLight[] = [];
  private lanternHalos: THREE.Sprite[] = [];
  private ovenGlowHalo: THREE.Sprite | null = null;
  private sunbeams: THREE.Mesh[] = [];
  private dayProgress = 0.0; // 0 (Dawn) -> 0.5 (Morning Rush) -> 1.0 (Golden Hour)

  // Cinematic Micro-Camera state
  private baseCamPos = new THREE.Vector3(0.36, 3.82, 5.55);
  private baseCamTarget = new THREE.Vector3(0.24, 1.00, -0.04);
  private camCurPos = new THREE.Vector3(0.36, 3.82, 5.55);
  private camCurTarget = new THREE.Vector3(0.24, 1.00, -0.04);
  private camFocusMode: CameraFocusMode = 'overview';
  private camFocusHoldTimer = 0;

  // Loaded Blender scene nodes
  private dioramaRoot: THREE.Group | null = null;
  private rawDoughGeoms = new Map<DoughShapeKey, THREE.BufferGeometry>();
  private pastryTemplates = new Map<string, THREE.Object3D>();
  private bakedLightmap: THREE.Texture | null = null;
  private bakedAoMap: THREE.Texture | null = null;

  // Named interactive / upgradeable Blender station refs
  private peelNode: THREE.Object3D | null = null;
  private mixerHookNode: THREE.Object3D | null = null;
  private ovenDeckNodes: (THREE.Object3D | null)[] = [null, null, null];
  private prooferNode: THREE.Object3D | null = null;
  private glazeSprayerNode: THREE.Object3D | null = null;
  private boxingChuteNode: THREE.Object3D | null = null;
  private deliveryVanNode: THREE.Object3D | null = null;
  private vanHeadlightMats: LitMat[] = [];
  private emberBedMesh: THREE.Mesh | null = null;
  private lanternGlowMats: LitMat[] = [];

  // Branch skinnable materials + Decor Customizer refs + 5 distinct 3D branch hero prop kits!
  private wallMats: LitMat[] = [];
  private floorMats: LitMat[] = [];
  private trimMats: LitMat[] = [];
  private awningMats: LitMat[] = [];
  private brassMats: LitMat[] = [];
  private marbleMats: LitMat[] = [];
  private branchPropGroups: THREE.Group[] = [];

  // v2.0 3D Visual & Station Additions
  private heatShimmerUniforms: { uTime: { value: number } } | null = null;
  private emberLogMats: LitMat[] = [];
  private streetLampLight: THREE.PointLight | null = null;
  private streetLampHalo: THREE.Sprite | null = null;
  private skyCloudsGroup = new THREE.Group();
  private skyStarsGroup = new THREE.Group();
  private doughToppingsGroup = new THREE.Group();
  private doughToppingMeshes: THREE.Mesh[] = [];
  private doughToppingMat = new THREE.MeshLambertMaterial({ color: '#68AD44' });
  private clockworkPressGroup = new THREE.Group();
  private clockworkArm: THREE.Object3D | null = null;
  private clockworkActive = false;
  private peelRailGroup = new THREE.Group();
  private espressoBarGroup = new THREE.Group();
  private espressoCupLiquid: THREE.Mesh | null = null;
  private espressoBrewing = false;
  private espressoReady = false;
  private laceDoilyTex: THREE.CanvasTexture;
  private trayBrassMat = new THREE.MeshPhongMaterial({ color: '#DFAF4B', specular: '#FFF0B8', shininess: 68 });
  private chimneySteamTick = 0;
  private cafeSteamTick = 0;

  // Interactive Foreground Hero Dough + Flour Ring Decal + 3D Baker's Scoring Lame
  private counterDoughMesh: THREE.Mesh | null = null;
  private counterDoughUniforms: LiveDoughUniforms | null = null;
  private counterDoughShape: DoughShapeKey = 'boule';
  private counterDoughBasePos = new THREE.Vector3(0.0, 0.968, 1.18);
  private counterSquishTarget = 0;
  private bakerLameGroup: THREE.Group;
  private lameActiveTimer = 0;
  private lameTargetPos = new THREE.Vector3(0.22, 1.18, 1.18);

  // Interactive 3D Animated Ribbon-Wrap Bakery Box cleanly centered on walnut packing table!
  private wrapBoxGroup: THREE.Group;
  private wrapBoxLidPivot: THREE.Group;
  private wrapBoxRibbon: THREE.Group;
  private wrapBoxRestPos = new THREE.Vector3(1.42, 0.916, 1.26);
  private wrapBoxSlideTimer = 0;
  private activeFlights: BoxWrapFlight[] = [];
  private counterDoughShadow!: THREE.Mesh;

  // Physical Wooden Peel Payload + Dough Drop + Station Diegetic Beacon Rig
  private peelPayloadAnchor = new THREE.Group();
  private peelDoughMesh: THREE.Mesh | null = null;
  private peelDoughUniforms: LiveDoughUniforms | null = null;
  private peelDoughShape: DoughShapeKey = 'boule';
  private peelBakedNode: THREE.Object3D | null = null;
  private peelTransfer: PeelTransferAnim | null = null;
  private arrivingOvenDecks = new Set<number>();
  private pendingShowcaseUids = new Set<string>();
  private counterDropAnim: CounterDoughDropAnim | null = null;
  private counterDoughLockedEmpty = false;
  private holdMarbleEmptyFlag = false;
  private lastCounterVisible = true;
  private stationBeaconRing!: THREE.Mesh;
  private stationBeaconMat!: THREE.MeshBasicMaterial;
  private activeGuideStage: 1 | 2 | 3 | 4 = 1;
  private readonly _tmpV1 = new THREE.Vector3();
  private readonly _tmpV2 = new THREE.Vector3();
  private readonly _tmpV3 = new THREE.Vector3();

  // Up to 4 live baking loaves inside the stone oven decks
  private ovenVisuals: OvenBakeVisual[] = [];

  // Visible 3D pastries on the gleaming glass showcase (up to 18 sculpted pastries + 3★ Mastery Glint!)
  private showcaseGroup = new THREE.Group();
  private showcaseMeshes = new Map<string, THREE.Object3D>();
  private showcaseMasteredPositions: THREE.Vector3[] = [];
  private popAnims: PopAnim[] = [];

  // Animation states
  private peelRestPos = new THREE.Vector3(-0.42, 0.98, -0.18);
  private glazeSweepTimer = 0;
  private vanTargetZ = 0.58;
  private vanPresent = false;
  private vanDepartTimer = 0;
  private mixerSpeed = 0.4;
  private rushActive = false;
  private ovenSweetReady = false;
  private currentTheme: ThemeMode = 'light';
  private currentBranch: BranchDef | null = null;

  // Touch & 1-Finger gesture tracking
  private activePointerId: number | null = null;
  private pointerDownPos = new THREE.Vector2();
  private lastPointerPos = new THREE.Vector2();
  private isDraggingDough = false;
  private dragDistanceAccum = 0;
  private raycaster = new THREE.Raycaster();
  private doughHitPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.968);
  private steamTick = 0;
  private emberTick = 0;
  private shimmerTick = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: SceneCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    // 1. WebGL2 Renderer — Crisp Native Anti-Aliased Resolution (4x on-chip Mali MSAA + 1.85 DPR -> ZERO jaggies at 50-60 FPS!)
    this.isMobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    // Crisp 4x hardware MSAA + 1.5 DPR (540x1200 on 720p Redmi 17) = ZERO jaggies at ~50 FPS!
    const dprCap = this.isMobile ? 1.5 : 2.0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    // On-demand baked soft shadow map (renders ONLY when static/showcase geometry changes -> 0ms/frame gameplay cost!)
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    // 2. Scene — Mobile uses warm Phong speculars + Cycles Baked GI Lightmap/AO instead of heavy PMREM cubemap fetches
    this.scene = new THREE.Scene();
    if (!this.isMobile) {
      this.scene.environment = createWarmBakeryEnvironment(this.renderer);
      this.scene.environmentIntensity = 0.58;
    }
    this.scene.background = new THREE.Color('#F7E8CE');
    this.scene.fog = new THREE.Fog('#F7E8CE', 13.0, 26.0);

    this.camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.2, 42);
    this.updateCameraForAspect();
    this.camCurPos.copy(this.baseCamPos);
    this.camCurTarget.copy(this.baseCamTarget);
    this.camera.position.copy(this.camCurPos);
    this.camera.lookAt(this.camCurTarget);

    // 3. Studio Flagship Lighting Rig (Warm golden sun + honey-oak bounce + zero-cost 1024px baked soft shadows!)
    this.hemiLight = new THREE.HemisphereLight('#FFF8EB', '#A56A3C', 0.94);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#FFE6B5', 2.24);
    this.sunLight.position.set(-4.8, 5.8, 3.2);
    this.sunLight.castShadow = true;
    // shadowMap.autoUpdate=false renders shadows ONCE on startup/branch change -> 1024px shadows cost 0ms/frame in gameplay!
    const shadowRes = 1024;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.near = 1.0;
    this.sunLight.shadow.camera.far = 16.0;
    const d = 4.2;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0009;
    this.scene.add(this.sunLight);

    // Position warm hearth light just in front-above the brick arch so rising loaves inside the oven are richly sculpted & readable!
    this.hearthLight = new THREE.PointLight('#FF8B38', 2.45, 4.6, 1.55);
    this.hearthLight.position.set(-0.42, 1.48, -0.82);
    this.scene.add(this.hearthLight);

    // Rich warm amber fire glow tucked BEHIND the baking loaf (z=-1.60) so the loaf silhouettes crisply with ZERO whitewash!
    const emberHaloTex = createGlowHaloTexture('#FFB452', '#D94B0E');
    this.ovenGlowHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: emberHaloTex,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.ovenGlowHalo.position.set(-0.42, 1.18, -1.60);
    this.ovenGlowHalo.scale.set(1.12, 0.66, 1);
    this.scene.add(this.ovenGlowHalo);

    const lanternHaloTex = createGlowHaloTexture('#FFF2C4', '#FFA838');
    const lanternPositions: [number, number, number][] = [
      [-0.42, 2.48, 0.55],
      [1.30, 2.45, 0.35],
      [-1.45, 2.50, -0.35],
    ];
    // Single central warm lantern PointLight (active in Dark Mode, warms both marble dough & showcase!)
    const centralLantern = new THREE.PointLight('#FFBD63', 0.0, 6.8, 1.35);
    centralLantern.position.set(0.08, 2.25, 0.95);
    this.scene.add(centralLantern);
    this.lanternLights.push(centralLantern);

    for (const [x, y, z] of lanternPositions) {
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: lanternHaloTex,
          transparent: true,
          opacity: 0.14,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.position.set(x, y + 0.08, z);
      halo.scale.set(0.62, 0.62, 1);
      this.scene.add(halo);
      this.lanternHalos.push(halo);
    }

    // 4. Diagonal Morning Window Sunbeams
    this.createWindowSunbeams();

    // 5. Flour Dusting Ring + Dynamic Contact Shadow (hides cleanly when wooden peel lifts dough off marble!)
    const flourRingMat = new THREE.MeshBasicMaterial({
      map: createFlourRingDecalTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.88,
    });
    const flourRing = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.76), flourRingMat);
    flourRing.rotation.x = -Math.PI / 2;
    flourRing.position.set(0.0, 0.964, 1.18);
    this.scene.add(flourRing);

    this.counterDoughShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.56),
      new THREE.MeshBasicMaterial({
        map: createDoughShadowDecalTexture(),
        transparent: true,
        depthWrite: false,
        opacity: 0.92,
      })
    );
    this.counterDoughShadow.rotation.x = -Math.PI / 2;
    this.counterDoughShadow.position.set(0.0, 0.965, 1.18);
    this.scene.add(this.counterDoughShadow);

    // 6. Animated 3D Baker's Scoring Lame Tool (glides along player's 1-finger stroke!)
    this.bakerLameGroup = this.buildBakerLameTool();
    this.bakerLameGroup.visible = false;
    this.scene.add(this.bakerLameGroup);

    // 7. Interactive 3D Animated Ribbon-Wrap Bakery Box cleanly perched on front-right walnut packing table
    const { group, lidPivot, ribbon } = this.buildAnimatedWrapBox();
    this.wrapBoxGroup = group;
    this.wrapBoxLidPivot = lidPivot;
    this.wrapBoxRibbon = ribbon;
    this.wrapBoxGroup.position.copy(this.wrapBoxRestPos);
    this.wrapBoxGroup.rotation.y = -0.24;
    this.wrapBoxGroup.scale.setScalar(1.12);
    this.scene.add(this.wrapBoxGroup);

    // 7b. Diegetic 3D Station Beacon Ring (guides player's eyes right onto the active 3D station!)
    this.stationBeaconMat = new THREE.MeshBasicMaterial({
      color: '#FFE066',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.stationBeaconRing = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.275, 28), this.stationBeaconMat);
    this.stationBeaconRing.rotation.x = -Math.PI / 2;
    this.stationBeaconRing.position.set(0.0, 0.974, 1.18);
    this.stationBeaconRing.renderOrder = 5;
    this.scene.add(this.stationBeaconRing);

    // 8. Build 5 Distinct 3D Branch Architectural Hero Prop Kits + v2.0 Visual & Station Kits!
    this.laceDoilyTex = createLaceDoilyTexture();
    this.sharedDoilyMat = new THREE.MeshBasicMaterial({
      map: this.laceDoilyTex,
      transparent: true,
      depthWrite: false,
    });
    this.buildBranchArchitecturalKits();
    this.buildOvenInteriorAndHeatShimmer();
    this.buildOutsideStreetBackdrop();
    this.buildDoughLiveToppings();
    this.buildV2MechanicalAndCafeStations();

    // 9. Pooled Particle System (mobile-budgeted) + Showcase container
    this.particles = new BakeryParticles(this.scene, this.isMobile);
    this.scene.add(this.showcaseGroup);

    this.bindEvents();
  }

  private buildBakerLameTool(): THREE.Group {
    const g = new THREE.Group();
    const handleMat = new THREE.MeshStandardMaterial({ color: '#9C6231', roughness: 0.44 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#DFAD48', metalness: 0.84, roughness: 0.34 });
    const bladeMat = new THREE.MeshStandardMaterial({ color: '#E8EDF2', metalness: 0.92, roughness: 0.16 });

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.019, 0.24, 12), handleMat);
    handle.position.set(0, 0.15, 0);
    g.add(handle);

    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.016, 0.032, 12), brassMat);
    ferrule.position.set(0, 0.025, 0);
    g.add(ferrule);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.036, 0.004), bladeMat);
    blade.position.set(0, -0.01, 0);
    blade.rotation.y = 0.22;
    g.add(blade);

    g.rotation.set(0.32, 0.4, -0.45);
    return g;
  }

  private buildAnimatedWrapBox(): { group: THREE.Group; lidPivot: THREE.Group; ribbon: THREE.Group } {
    const group = new THREE.Group();
    const lidTex = createPatisserieBoxTexture();
    const boxSideMat = new THREE.MeshLambertMaterial({ color: '#F4E3C5' });
    const boxLidTopMat = new THREE.MeshPhongMaterial({ map: lidTex, color: '#FFFFFF', specular: '#FFF5DF', shininess: 22 });
    const trimMat = new THREE.MeshLambertMaterial({ color: '#B46229' });
    const innerMat = new THREE.MeshLambertMaterial({ color: '#D7B98D' });
    const ribbonMat = new THREE.MeshPhongMaterial({ color: '#E4AE36', specular: '#FFF0AC', shininess: 48 });

    // Artisanal buttercream patisserie box base with warm caramel baker's trim stripe
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.36), boxSideMat);
    base.position.y = 0.055;
    base.castShadow = true;
    group.add(base);

    const trimBand = new THREE.Mesh(new THREE.BoxGeometry(0.368, 0.022, 0.368), trimMat);
    trimBand.position.y = 0.036;
    group.add(trimBand);

    const liner = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.014, 0.32), innerMat);
    liner.position.y = 0.108;
    group.add(liner);

    // Hinged lid pivoting from the back edge — displays stamped "CRUST & CRUMB · HALAL ARTISAN" emblem cleanly both open & closed!
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.112, -0.18);
    const lidMats = [trimMat, trimMat, boxLidTopMat, boxLidTopMat, trimMat, trimMat];
    const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(0.372, 0.024, 0.372), lidMats);
    lidMesh.position.set(0, 0.012, 0.18);
    lidMesh.castShadow = true;
    lidPivot.add(lidMesh);
    lidPivot.rotation.x = -1.68; // Resting open displaying the stamped bakery lid waiting for fresh golden pastry!
    group.add(lidPivot);

    // Golden satin ribbon cross + bow (pops visible when lid snaps shut!)
    const ribbon = new THREE.Group();
    const stripA = new THREE.Mesh(new THREE.BoxGeometry(0.382, 0.145, 0.048), ribbonMat);
    stripA.position.y = 0.072;
    const stripB = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.145, 0.382), ribbonMat);
    stripB.position.y = 0.072;
    const bowL = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.014, 8, 16), ribbonMat);
    bowL.position.set(-0.04, 0.168, 0);
    bowL.rotation.set(0.3, 0.4, 0.45);
    const bowR = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.014, 8, 16), ribbonMat);
    bowR.position.set(0.04, 0.168, 0);
    bowR.rotation.set(0.3, -0.4, -0.45);
    ribbon.add(stripA, stripB, bowL, bowR);
    ribbon.visible = false;
    group.add(ribbon);

    return { group, lidPivot, ribbon };
  }

  /** Builds 5 distinct 3D architectural hero prop sets that physically swap per Franchise Branch! */
  private buildBranchArchitecturalKits(): void {
    const brassMat = new THREE.MeshPhongMaterial({ color: '#DFAF4B', specular: '#FFF0B8', shininess: 64 });
    const cedarMat = new THREE.MeshLambertMaterial({ color: '#6E4224' });
    const coastalMat = new THREE.MeshLambertMaterial({ color: '#46708D' });
    const oliveLeafMat = new THREE.MeshLambertMaterial({ color: '#557845' });
    const clayUrnMat = new THREE.MeshLambertMaterial({ color: '#B8623B' });
    const wheatMat = new THREE.MeshLambertMaterial({ color: '#E3B85B' });
    const marbleColMat = new THREE.MeshLambertMaterial({ color: '#F7F1E8' });

    // Branch 0: Sunlit Village Oven — Golden wheat sheaves mounted beside brick chimney
    const g0 = new THREE.Group();
    for (const sx of [-1.25, 0.42]) {
      const sheaf = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, 0.58, 10), wheatMat);
      sheaf.position.set(sx, 2.25, -2.18);
      sheaf.rotation.z = sx < 0 ? 0.18 : -0.18;
      g0.add(sheaf);
    }

    // Branch 1: Harbor Patisserie — Coastal blue wooden arched shutters & brass maritime wall sconces
    const g1 = new THREE.Group();
    for (const sz of [-0.95, 0.88]) {
      const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.68, 0.44), coastalMat);
      shutter.position.set(-2.16, 1.92, sz);
      shutter.castShadow = true;
      g1.add(shutter);
    }
    for (const bx of [-1.28, 0.52]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), brassMat);
      lamp.position.set(bx, 2.38, -2.16);
      g1.add(lamp);
    }

    // Branch 2: Alpine Timber Bakery — Heavy carved cedar diagonal timber trusses & stone mantle shelf
    const g2 = new THREE.Group();
    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.15, 0.16), cedarMat);
      strut.position.set(side * 1.85, 2.75, -1.65);
      strut.rotation.z = side * 0.58;
      strut.castShadow = true;
      g2.add(strut);
    }
    const mantle = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.14, 0.34), cedarMat);
    mantle.position.set(-0.42, 2.26, -1.96);
    g2.add(mantle);

    // Branch 3: Courtyard Boulangerie — Potted sunlit olive trees in clay urns & arched terracotta frieze
    const g3 = new THREE.Group();
    for (const [tx, tz] of [[-1.95, -1.85], [1.95, -1.85]]) {
      const urn = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.36, 14), clayUrnMat);
      urn.position.set(tx, 0.18, tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.85, 8), cedarMat);
      trunk.position.set(tx, 0.72, tz);
      const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 1), oliveLeafMat);
      canopy.position.set(tx, 1.24, tz);
      canopy.castShadow = true;
      g3.add(urn, trunk, canopy);
    }

    // Branch 4: Grand Conservatory Flagship — Ornate wrought-brass skylight arches & fluted Carrara columns
    const g4 = new THREE.Group();
    for (const az of [-1.45, -0.25, 0.95]) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.042, 10, 32, Math.PI), brassMat);
      arch.position.set(0, 2.25, az);
      g4.add(arch);
    }
    for (const [cx, cz] of [[-2.12, -2.05], [2.12, -2.05]]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 3.2, 14), marbleColMat);
      col.position.set(cx, 1.6, cz);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.34), brassMat);
      cap.position.set(cx, 3.16, cz);
      g4.add(col, cap);
    }

    this.branchPropGroups = [g0, g1, g2, g3, g4];
    this.branchPropGroups.forEach((grp, i) => {
      grp.visible = i === 0;
      this.scene.add(grp);
    });
  }

  /** Glowing charred oak ember logs & animated GLSL heat-shimmer inside the brick stone oven vault */
  private buildOvenInteriorAndHeatShimmer(): void {
    const logGroup = new THREE.Group();
    const charMat = new THREE.MeshLambertMaterial({
      color: '#2A160D',
      emissive: '#FF4E0A',
      emissiveIntensity: 1.9,
    });
    this.emberLogMats.push(charMat);

    const logSpecs: [number, number, number, number][] = [
      [-0.64, 1.05, -1.66, 0.38],
      [-0.42, 1.07, -1.72, -0.18],
      [-0.20, 1.05, -1.65, -0.42],
      [-0.44, 1.13, -1.74, 0.65],
    ];
    for (const [lx, ly, lz, ry] of logSpecs) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.44, 10), charMat);
      log.position.set(lx, ly, lz);
      log.rotation.set(Math.PI / 2, 0, ry);
      logGroup.add(log);
    }
    this.scene.add(logGroup);

    // Subtle rising heat-shimmer plane directly across the glowing brick oven arch opening
    const shimmer = createOvenHeatShimmerMaterial();
    this.heatShimmerUniforms = shimmer.uniforms;
    const shimmerQuad = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.68), shimmer.material);
    shimmerQuad.position.set(-0.42, 1.32, -0.94);
    shimmerQuad.renderOrder = 6;
    this.scene.add(shimmerQuad);
  }

  /** Charming sunlit neighborhood street backdrop, antique streetlamp, clouds & Dark Mode stars */
  private buildOutsideStreetBackdrop(): void {
    const streetGroup = new THREE.Group();
    const stoneMat = new THREE.MeshLambertMaterial({ color: '#D6C4A8' });
    const shrubMat = new THREE.MeshLambertMaterial({ color: '#45733B' });
    const ironMat = new THREE.MeshLambertMaterial({ color: '#272628' });
    const bulbMat = new THREE.MeshLambertMaterial({ color: '#FFE8B0', emissive: '#FFBE55', emissiveIntensity: 1.4 });

    // Distant neighborhood bakery cornice wall & warm tiled roof eaves outside left arched window
    const neighborWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.8, 5.4), stoneMat);
    neighborWall.position.set(-4.6, 1.8, -0.2);
    streetGroup.add(neighborWall);

    // Potted cobblestone street planter outside express drive-thru lane
    const planter = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.55), stoneMat);
    planter.position.set(3.25, 0.16, -1.85);
    const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 1), shrubMat);
    shrub.position.set(3.25, 0.54, -1.85);
    streetGroup.add(planter, shrub);

    // Antique wrought-iron bakery streetlamp outside right window (lights up warmly in Dark Mode!)
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.052, 2.75, 10), ironMat);
    pole.position.set(3.15, 1.35, -1.25);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), bulbMat);
    globe.position.set(3.15, 2.78, -1.25);
    streetGroup.add(pole, globe);

    // Zero-cost warm streetlamp glow halo (eliminates extra PointLight shader loop on mobile!)
    this.streetLampLight = null;

    this.streetLampHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createGlowHaloTexture('#FFF2C2', '#FFA838'),
        transparent: true,
        opacity: 0.15,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.streetLampHalo.position.set(3.15, 2.78, -1.25);
    this.streetLampHalo.scale.set(0.82, 0.82, 1);
    streetGroup.add(this.streetLampHalo);

    this.scene.add(streetGroup);

    // Soft drifting morning clouds (visible in Light Mode)
    const cloudMat = new THREE.MeshBasicMaterial({ color: '#FFFBF2', transparent: true, opacity: 0.72 });
    for (let i = 0; i < 4; i++) {
      const cGrp = new THREE.Group();
      for (const [cx, cy, cr] of [[-0.3, 0, 0.28], [0, 0.08, 0.36], [0.34, -0.02, 0.26]]) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(cr, 10, 8), cloudMat);
        puff.position.set(cx, cy, 0);
        cGrp.add(puff);
      }
      cGrp.position.set(-3.2 + i * 2.2, 4.2 + (i % 2) * 0.4, -4.6);
      this.skyCloudsGroup.add(cGrp);
    }
    this.scene.add(this.skyCloudsGroup);

    // Subtle twinkling twilight stars (visible in Dark Mode)
    const starMat = new THREE.MeshBasicMaterial({ color: '#FFF2C8' });
    for (let i = 0; i < 24; i++) {
      const star = new THREE.Mesh(new THREE.SphereGeometry(0.024 + (i % 3) * 0.008, 6, 5), starMat);
      star.position.set(-4.2 + ((i * 1.37) % 8.4), 3.1 + ((i * 0.63) % 2.4), -4.5);
      this.skyStarsGroup.add(star);
    }
    this.skyStarsGroup.visible = false;
    this.scene.add(this.skyStarsGroup);
  }

  /** Builds 12 dynamic 3D micro-garnish toppings that pop directly onto marble dough as player crafts! */
  private buildDoughLiveToppings(): void {
    this.doughToppingsGroup.position.copy(this.counterDoughBasePos);
    const geom = new THREE.DodecahedronGeometry(0.017, 0);
    for (let i = 0; i < 12; i++) {
      const th = i * 2.39996;
      const r = 0.03 + (i / 12) * 0.115;
      const m = new THREE.Mesh(geom, this.doughToppingMat);
      m.position.set(Math.cos(th) * r, 0.145 - r * 0.22, Math.sin(th) * r);
      m.scale.set(1.25, 0.62, 0.9);
      m.rotation.set(i * 0.5, th, i * 0.3);
      m.visible = false;
      this.doughToppingsGroup.add(m);
      this.doughToppingMeshes.push(m);
    }
    this.scene.add(this.doughToppingsGroup);
  }

  /** Builds v2.5 3D Halal Brushed-Brass Espresso Bar, Clockwork Press, Peel Rail & European Patisserie Wall Details! */
  private buildV2MechanicalAndCafeStations(): void {
    const brushedTex = createBrushedBrassTexture();
    const brassMat = new THREE.MeshPhongMaterial({
      map: brushedTex,
      color: '#E5BC68',
      specular: '#EBD193',
      shininess: 36,
    });
    const copperMat = new THREE.MeshPhongMaterial({ color: '#C96A3B', specular: '#FFD0A6', shininess: 48 });
    const walnutMat = new THREE.MeshLambertMaterial({ color: '#5A341B' });
    const oakMat = new THREE.MeshLambertMaterial({ color: '#9E6230' });
    const cupMat = new THREE.MeshLambertMaterial({ color: '#FAF4E8' });
    const liqMat = new THREE.MeshLambertMaterial({ color: '#B88332' });
    this.trayBrassMat.map = brushedTex;
    this.trayBrassMat.color.set('#E5BC68');
    this.trayBrassMat.specular.set('#EBD193');
    this.trayBrassMat.shininess = 36;
    this.trayBrassMat.needsUpdate = true;
    this.brassMats.push(brassMat, this.trayBrassMat);

    // 1. Halal Brushed-Brass & Copper Espresso & Tea Pairing Bar perched cleanly on the right counter edge
    this.espressoBarGroup.position.set(1.86, 0.91, 0.80);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.28), brassMat);
    body.position.y = 0.17;
    body.castShadow = true;
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.105, 0.14, 16), copperMat);
    dome.position.set(0, 0.39, -0.02);
    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.015, 14), cupMat);
    gauge.rotation.x = Math.PI / 2;
    gauge.position.set(0.07, 0.26, 0.142);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 10), walnutMat);
    handle.position.set(-0.08, 0.20, 0.16);
    handle.rotation.x = Math.PI / 2;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.036, 0.075, 16), cupMat);
    cup.position.set(0, 0.045, 0.11);
    this.espressoCupLiquid = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.012, 14), liqMat);
    this.espressoCupLiquid.position.set(0, 0.078, 0.11);
    this.espressoBarGroup.add(body, dome, gauge, handle, cup, this.espressoCupLiquid);
    this.scene.add(this.espressoBarGroup);

    // 1b. European Patisserie Hero Wall Details (Chalkboard Menu, Wainscoting Trim, Copper Pans & Cast-Iron Oven Rivets!)
    const heroDecor = new THREE.Group();

    // Framed Matte Slate Chalkboard Bakery Menu mounted cleanly on the sunlit back wall!
    const chalkFrame = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.86, 0.05), walnutMat);
    chalkFrame.position.set(0.92, 2.38, -2.14);
    chalkFrame.castShadow = true;
    const chalkFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.24, 0.75),
      new THREE.MeshLambertMaterial({ map: createBakeryChalkboardTexture() })
    );
    chalkFace.position.set(0.92, 2.38, -2.112);
    heroDecor.add(chalkFrame, chalkFace);

    // Honey-Oak Back Wall Wainscoting Chair Rail
    const wainscotRail = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.08, 0.06), oakMat);
    wainscotRail.position.set(0.15, 1.56, -2.14);
    heroDecor.add(wainscotRail);

    // 9 Embossed Antique-Brass Rivet Studs hugging the curved black iron brick oven arch!
    const rivetGeom = new THREE.SphereGeometry(0.022, 8, 6);
    for (let i = 0; i < 9; i++) {
      const a = 0.14 + (i / 8) * (Math.PI - 0.28);
      const rivet = new THREE.Mesh(rivetGeom, brassMat);
      rivet.position.set(-0.42 + Math.cos(a) * 0.54, 1.04 + Math.sin(a) * 0.50, -0.885);
      heroDecor.add(rivet);
    }

    // Two Hanging Burnished Copper Saucepans mounted cleanly beneath the upper wall shelf
    for (const px of [0.58, 0.94]) {
      const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.095, 0.042, 14), copperMat);
      pan.rotation.x = Math.PI / 2;
      pan.position.set(px, 1.82, -2.04);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.18, 8), walnutMat);
      stem.position.set(px, 1.98, -2.04);
      heroDecor.add(pan, stem);
    }

    // Rustic Ceramic Baguette Crock with 3 Warm Golden Mini Baguettes beside left counter corner
    const crockMat = new THREE.MeshPhongMaterial({ color: '#E9DFC8', specular: '#FFFDF6', shininess: 32 });
    const bagMat = new THREE.MeshLambertMaterial({ color: '#C67A34' });
    const crock = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.26, 14), crockMat);
    crock.position.set(-1.04, 1.09, 0.98);
    crock.castShadow = true;
    heroDecor.add(crock);
    for (const [bx, bz, rz] of [[-0.03, 0.02, 0.14], [0.035, -0.01, -0.12], [0.0, 0.0, 0.02]]) {
      const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.28, 6, 10), bagMat);
      bag.position.set(-1.04 + bx, 1.29, 0.98 + bz);
      bag.rotation.z = rz;
      heroDecor.add(bag);
    }

    this.scene.add(heroDecor);

    // 2. Clockwork Brass Dough Press (pure vintage mechanical lever arm, zero characters!)
    this.clockworkPressGroup.position.set(-0.84, 0.96, 1.18);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.44, 14), brassMat);
    post.position.y = 0.22;
    const gear = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 8, 18), brassMat);
    gear.position.set(0, 0.36, 0);
    const armPivot = new THREE.Group();
    armPivot.position.set(0, 0.38, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.034, 0.045), walnutMat);
    arm.position.set(0.28, 0, 0);
    const stampHead = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.032, 18), brassMat);
    stampHead.position.set(0.54, -0.04, 0);
    armPivot.add(arm, stampHead);
    this.clockworkArm = armPivot;
    this.clockworkPressGroup.add(post, gear, armPivot);
    this.clockworkPressGroup.visible = false;
    this.scene.add(this.clockworkPressGroup);

    // 3. Mechanical Brass Peel Rail Guides
    for (const rx of [-0.64, -0.20]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.022, 1.42), brassMat);
      rail.position.set(rx, 0.955, -0.14);
      this.peelRailGroup.add(rail);
    }
    this.peelRailGroup.visible = false;
    this.scene.add(this.peelRailGroup);
  }

  private createWindowSunbeams(): void {
    const beamCanvas = document.createElement('canvas');
    beamCanvas.width = 64;
    beamCanvas.height = 256;
    const ctx = beamCanvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, 'rgba(255, 236, 185, 0.0)');
    grad.addColorStop(0.22, 'rgba(255, 234, 178, 0.25)');
    grad.addColorStop(0.70, 'rgba(255, 224, 158, 0.09)');
    grad.addColorStop(1.0, 'rgba(255, 220, 148, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);

    const tex = new THREE.CanvasTexture(beamCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const configs = [
      { pos: [-1.15, 1.75, 0.35], rot: [0.18, 0.32, -0.68], scale: [1.18, 3.5, 1] },
      { pos: [-0.85, 1.65, -0.35], rot: [0.12, 0.28, -0.65], scale: [0.98, 3.3, 1] },
    ];
    for (const c of configs) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      mesh.position.set(c.pos[0], c.pos[1], c.pos[2]);
      mesh.rotation.set(c.rot[0], c.rot[1], c.rot[2]);
      mesh.scale.set(c.scale[0], c.scale[1], c.scale[2]);
      mesh.renderOrder = 4;
      this.scene.add(mesh);
      this.sunbeams.push(mesh);
    }
  }

  private updateCameraForAspect(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;

    // Portrait 9:16 mobile framing — frames ALL 4 physical baking stations clearly at once:
    // Brick Oven (upper-left), Marble Prep Slab (lower-center), Glass Showcase TOP Shelf (mid-right), & Open Cream Box (lower-right)!
    if (aspect < 0.72) {
      this.camera.fov = 52;
      this.baseCamPos.set(0.56, 3.92, 6.08);
      this.baseCamTarget.set(0.36, 1.05, 0.04);
    } else if (aspect < 1.1) {
      this.camera.fov = 45;
      this.baseCamPos.set(0.46, 3.68, 5.45);
      this.baseCamTarget.set(0.30, 1.06, 0.00);
    } else {
      this.camera.fov = 39;
      this.baseCamPos.set(0.48, 3.50, 5.25);
      this.baseCamTarget.set(0.28, 1.08, -0.06);
    }
    this.camera.updateProjectionMatrix();
  }

  /** Cinematic micro-camera framing glides smoothly toward active bakery station! */
  public setCameraFocus(mode: CameraFocusMode, holdSeconds = 2.0): void {
    this.camFocusMode = mode;
    this.camFocusHoldTimer = holdSeconds;
  }

  /** Sweeps window sunlight angle & golden warmth from Dawn (0) -> Noon (0.5) -> Golden Hour (1.0) */
  public setDayProgress(progress01: number): void {
    this.dayProgress = Math.max(0, Math.min(1, progress01));
    if (this.currentTheme !== 'light') return;

    const p = this.dayProgress;
    // Sweep sun across the left arched bakery window through the day
    this.sunLight.position.set(
      THREE.MathUtils.lerp(-5.2, -3.6, p),
      THREE.MathUtils.lerp(6.4, 3.8, p),
      THREE.MathUtils.lerp(3.8, 1.4, p)
    );

    const dawnCol = new THREE.Color('#FFF1D4');
    const noonCol = new THREE.Color('#FFE5AE');
    const goldenCol = new THREE.Color('#FFB969');
    const sunCol = p < 0.5 ? dawnCol.clone().lerp(noonCol, p * 2) : noonCol.clone().lerp(goldenCol, (p - 0.5) * 2);
    this.sunLight.color.copy(sunCol);

    // Subtle sunbeam angle shift
    this.sunbeams.forEach((b, i) => {
      b.rotation.z = THREE.MathUtils.lerp(-0.56, -0.84, p) + i * 0.03;
      const m = b.material as THREE.MeshBasicMaterial;
      m.color.copy(sunCol);
    });
  }

  public async loadAssets(): Promise<void> {
    const loader = new GLTFLoader();
    const texLoader = new THREE.TextureLoader();

    const [lmTex, aoTex, dioramaGltf, rawDoughsGltf, pastriesGltf] = await Promise.all([
      texLoader.loadAsync('./assets/textures/bakery_lightmap.png').catch(() => null),
      texLoader.loadAsync('./assets/textures/bakery_ao.png').catch(() => null),
      loader.loadAsync('./assets/models/bakery_diorama.glb'),
      loader.loadAsync('./assets/models/raw_dough_shapes.glb'),
      loader.loadAsync('./assets/models/pastries_pack.glb'),
    ]);

    if (lmTex) {
      lmTex.flipY = false;
      lmTex.colorSpace = THREE.SRGBColorSpace;
      this.bakedLightmap = lmTex;
    }
    if (aoTex) {
      aoTex.flipY = false;
      this.bakedAoMap = aoTex;
    }

    // 1. Mount Blender 4.5 Bakery Diorama + Anti-Aliased Brick Masonry + Anisotropic 512px Tactile PBR/Phong Maps
    this.dioramaRoot = dioramaGltf.scene;
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const marbleTex = createMarbleFlourTexture();
    const brushedBrassTex = createBrushedBrassTexture();
    const checkerTex = createCheckerTileTexture('#E3CBA8', '#AC5C38');
    const oakSet = createWoodTexture('#B5743E', '#75431C', '#D49A5E', 3.5, 3.5, 512);
    const walnutSet = createWoodTexture('#62391E', '#3B1E0D', '#85512D', 3.5, 3.5, 512);
    const ashSet = createWoodTexture('#D6A76C', '#9E713D', '#EBC48D', 3.0, 3.0, 512);
    const plasterTex = createPlasterTexture('#F3E6D0', '#D4BEA0');
    const hearthTex = createPlasterTexture('#7E6B5B', '#4F4035');
    const cobbleTex = createPlasterTexture('#9C9184', '#6E6458');
    [marbleTex, brushedBrassTex, checkerTex, oakSet.map, walnutSet.map, ashSet.map, plasterTex, hearthTex, cobbleTex].forEach((t) => {
      t.anisotropy = maxAniso;
    });
    const triplanarBrickMat = createTriplanarBrickMaterial(this.bakedAoMap, this.bakedLightmap);

    this.dioramaRoot.traverse((obj) => {
      const n = obj.name;
      if (n === 'Wooden_Peel') this.peelNode = obj;
      if (n === 'Dough_Mixer_Hook') this.mixerHookNode = obj;
      if (n === 'Oven_Deck_2') this.ovenDeckNodes[0] = obj;
      if (n === 'Oven_Deck_3') this.ovenDeckNodes[1] = obj;
      if (n === 'Oven_Deck_4') this.ovenDeckNodes[2] = obj;
      if (n === 'Proofing_Cabinet') this.prooferNode = obj;
      if (n === 'Glaze_Sprayer') this.glazeSprayerNode = obj;
      if (n === 'Boxing_Chute') this.boxingChuteNode = obj;
      if (n === 'Delivery_Van') this.deliveryVanNode = obj;

      if (!(obj instanceof THREE.Mesh)) return;
      // Only key structural hero volumes cast shadows; walls/floors/small jars receive baked AO + lightmap!
      const skipShadowCast =
        n.includes('Wall') ||
        n.includes('Floor') ||
        n.includes('Ceiling') ||
        n.includes('Cobble') ||
        n.includes('Glass') ||
        n.includes('Ember') ||
        n.includes('Jar') ||
        n.includes('Bottle');
      obj.castShadow = !skipShadowCast;
      obj.receiveShadow = !n.includes('Glass') && !n.includes('Ember');

      if (n.includes('Oven_Ember_Bed')) {
        this.emberBedMesh = obj;
      }

      const isArray = Array.isArray(obj.material);
      const mats = isArray ? (obj.material as THREE.Material[]) : [obj.material as THREE.Material];
      const hasUv1 = Boolean(obj.geometry.attributes.uv1);

      const isBoxingChute =
        n.includes('Boxing_Chute') ||
        (obj.parent?.name?.includes('Boxing_Chute') ?? false) ||
        (obj.parent?.parent?.name?.includes('Boxing_Chute') ?? false);

      const updatedMats = mats.map((rawMat) => {
        if (!(rawMat instanceof THREE.MeshStandardMaterial)) return rawMat;
        const mName = rawMat.name || '';

        // Hide ONLY the static dummy boxes glued onto Station_Boxing_Chute (checks parent & child split meshes!)
        if (isBoxingChute && (mName.includes('Mat_Pastry_Box') || mName.includes('Mat_Gold_Ribbon'))) {
          obj.visible = false;
          return new THREE.MeshBasicMaterial({ visible: false });
        }

        // Upgrade Brick Stone Oven to ultra-fast World-Space Lambert Masonry + Soot Arch shader!
        if (mName.includes('Mat_Oven_Brick')) {
          return triplanarBrickMat;
        }

        const aoProps =
          hasUv1 && this.bakedAoMap && !mName.includes('Glass') && !mName.includes('Ember') && !mName.includes('Lantern')
            ? {
                aoMap: this.bakedAoMap,
                aoMapIntensity: 0.66,
                lightMap: this.bakedLightmap || undefined,
                lightMapIntensity: this.bakedLightmap ? 0.34 : 0.0,
              }
            : {};

        // On mobile (Mali-G52), use rich Phong speculars + Cycles Baked GI Lightmap/AO (zero PMREM cubemap stall!)
        if (this.isMobile) {
          const makeLambert = (opts: THREE.MeshLambertMaterialParameters) =>
            new THREE.MeshLambertMaterial({ ...aoProps, ...opts });
          const makePhong = (opts: THREE.MeshPhongMaterialParameters) =>
            new THREE.MeshPhongMaterial({ ...aoProps, ...opts });

          if (mName.includes('Mat_Marble_Flour')) {
            const m = makePhong({ map: marbleTex, color: '#FFFFFF', specular: '#FFF7EA', shininess: 48 });
            this.marbleMats.push(m);
            return m;
          }
          if (mName.includes('Mat_Floor_Tiles')) {
            const m = makePhong({ map: checkerTex, color: '#FFFFFF', specular: '#6E4B30', shininess: 22 });
            this.floorMats.push(m);
            return m;
          }
          if (mName.includes('Mat_Wall_Plaster')) {
            const m = makeLambert({ map: plasterTex, color: '#F3E6D0' });
            this.wallMats.push(m);
            return m;
          }
          if (mName.includes('Mat_Honey_Oak')) {
            const m = makePhong({ map: oakSet.map, color: '#FFFFFF', specular: '#5A3A1E', shininess: 20 });
            this.trimMats.push(m);
            return m;
          }
          if (mName.includes('Mat_Dark_Walnut')) {
            const m = makePhong({ map: walnutSet.map, color: '#FFFFFF', specular: '#52341D', shininess: 24 });
            this.trimMats.push(m);
            return m;
          }
          if (mName.includes('Mat_Peel_Ash')) {
            return makePhong({ map: ashSet.map, color: '#FFFFFF', specular: '#6B4E2E', shininess: 18 });
          }
          if (mName.includes('Mat_Antique_Brass')) {
            const m = makePhong({ map: brushedBrassTex, color: '#E5BC68', specular: '#EBD193', shininess: 36 });
            this.brassMats.push(m);
            return m;
          }
          if (mName.includes('Mat_Burnished_Copper')) {
            return makePhong({ map: brushedBrassTex, color: '#CC7146', specular: '#F5C496', shininess: 46 });
          }
          if (mName.includes('Mat_Cast_Iron')) {
            return makePhong({ color: '#36302E', specular: '#94867A', shininess: 30 });
          }
          if (mName.includes('Mat_Brushed_Steel')) {
            return makePhong({ color: '#CFD5DC', specular: '#FFFFFF', shininess: 80 });
          }
          if (mName.includes('Mat_Cream_Enamel')) {
            return makePhong({ color: '#F5E8D0', specular: '#FFF8EA', shininess: 48 });
          }
          if (mName.includes('Mat_Hearth_Stone')) {
            return makeLambert({ map: hearthTex, color: '#FFFFFF' });
          }
          if (mName.includes('Mat_Flour_Linen')) {
            return makeLambert({ color: '#DECBB0' });
          }
          if (mName.includes('Mat_Pastry_Box')) {
            return makeLambert({ color: '#FAF2E3' });
          }
          if (mName.includes('Mat_Gold_Ribbon')) {
            return makePhong({ color: '#EBB73B', specular: '#FFF4B8', shininess: 60 });
          }
          if (mName.includes('Mat_Rosemary_Herb')) {
            return makeLambert({ color: '#3E7334' });
          }
          if (mName.includes('Mat_Van_Cream')) {
            return makePhong({ color: '#F5E6CB', specular: '#FFF8EA', shininess: 44 });
          }
          if (mName.includes('Mat_Van_Sage')) {
            return makePhong({ color: '#5A7F63', specular: '#D4EAD8', shininess: 40 });
          }
          if (mName.includes('Mat_Tire_Rubber')) {
            return makeLambert({ color: '#232328' });
          }
          if (mName.includes('Mat_Street_Cobble')) {
            return makeLambert({ map: cobbleTex, color: '#FFFFFF' });
          }
          if (mName.includes('Mat_Terracotta_Awning')) {
            const m = makeLambert({ color: '#C44F31' });
            this.awningMats.push(m);
            return m;
          }
          if (mName.includes('Mat_Showcase_Glass')) {
            obj.castShadow = false;
            return new THREE.MeshBasicMaterial({
              color: '#F2FCFF',
              transparent: true,
              opacity: obj.name.includes('Top') ? 0.11 : 0.16,
              depthWrite: false,
            });
          }
          if (mName.includes('Mat_Oven_Embers')) {
            return new THREE.MeshLambertMaterial({ color: '#CC4210', emissive: '#D84B10', emissiveIntensity: 1.15 });
          }
          if (mName.includes('Mat_Lantern_Glow')) {
            const m = new THREE.MeshLambertMaterial({ color: '#FFE6AD', emissive: '#FFC15E', emissiveIntensity: 1.2 });
            this.lanternGlowMats.push(m);
            if (n.includes('Van')) this.vanHeadlightMats.push(m);
            return m;
          }
          return makeLambert({ color: rawMat.color.clone() });
        }

        if (hasUv1 && this.bakedAoMap && !mName.includes('Glass') && !mName.includes('Ember') && !mName.includes('Lantern')) {
          rawMat.aoMap = this.bakedAoMap;
          rawMat.aoMapIntensity = 0.48;
          if (this.bakedLightmap) {
            rawMat.lightMap = this.bakedLightmap;
            rawMat.lightMapIntensity = 0.24;
          }
        }

        if (mName.includes('Mat_Marble_Flour')) {
          rawMat.map = marbleTex;
          rawMat.roughness = 0.28;
          rawMat.metalness = 0.0;
          rawMat.envMapIntensity = 0.22;
          rawMat.color.set('#FFFFFF');
          this.marbleMats.push(rawMat);
        } else if (mName.includes('Mat_Floor_Tiles')) {
          rawMat.map = checkerTex;
          rawMat.roughness = 0.44;
          rawMat.metalness = 0.0;
          rawMat.envMapIntensity = 0.0;
          rawMat.color.set('#FFFFFF');
          this.floorMats.push(rawMat);
        } else if (mName.includes('Mat_Wall_Plaster')) {
          rawMat.map = plasterTex;
          rawMat.roughness = 0.86;
          rawMat.envMapIntensity = 0.0;
          rawMat.color.set('#F3E6D0');
          this.wallMats.push(rawMat);
        } else if (mName.includes('Mat_Honey_Oak')) {
          rawMat.map = oakSet.map;
          if (!this.isMobile) {
            rawMat.bumpMap = oakSet.bumpMap;
            rawMat.bumpScale = 0.012;
          }
          rawMat.roughness = 0.48;
          rawMat.metalness = 0.0;
          rawMat.envMapIntensity = 0.0;
          rawMat.color.set('#FFFFFF');
          this.trimMats.push(rawMat);
        } else if (mName.includes('Mat_Dark_Walnut')) {
          rawMat.map = walnutSet.map;
          if (!this.isMobile) {
            rawMat.bumpMap = walnutSet.bumpMap;
            rawMat.bumpScale = 0.01;
          }
          rawMat.roughness = 0.42;
          rawMat.metalness = 0.0;
          rawMat.envMapIntensity = 0.0;
          rawMat.color.set('#FFFFFF');
          this.trimMats.push(rawMat);
        } else if (mName.includes('Mat_Peel_Ash')) {
          rawMat.map = ashSet.map;
          rawMat.roughness = 0.46;
          rawMat.envMapIntensity = 0.0;
          rawMat.color.set('#FFFFFF');
        } else if (mName.includes('Mat_Antique_Brass')) {
          rawMat.map = brushedBrassTex;
          rawMat.color.set('#E5BC68');
          rawMat.metalness = 0.62;
          rawMat.roughness = 0.42;
          rawMat.envMapIntensity = 0.42;
          this.brassMats.push(rawMat);
        } else if (mName.includes('Mat_Burnished_Copper')) {
          rawMat.map = brushedBrassTex;
          rawMat.color.set('#CC7146');
          rawMat.metalness = 0.68;
          rawMat.roughness = 0.36;
          rawMat.envMapIntensity = 0.48;
        } else if (mName.includes('Mat_Cast_Iron')) {
          rawMat.color.set('#36302E');
          rawMat.metalness = 0.66;
          rawMat.roughness = 0.48;
          rawMat.envMapIntensity = 0.34;
        } else if (mName.includes('Mat_Brushed_Steel')) {
          rawMat.color.set('#D6DBE0');
          rawMat.metalness = 0.88;
          rawMat.roughness = 0.26;
          rawMat.envMapIntensity = 0.65;
        } else if (mName.includes('Mat_Cream_Enamel')) {
          rawMat.color.set('#F5E8D0');
          rawMat.roughness = 0.26;
          rawMat.metalness = 0.04;
          rawMat.envMapIntensity = 0.18;
        } else if (mName.includes('Mat_Hearth_Stone')) {
          rawMat.map = hearthTex;
          rawMat.roughness = 0.86;
          rawMat.envMapIntensity = 0.0;
          rawMat.color.set('#FFFFFF');
        } else if (mName.includes('Mat_Flour_Linen')) {
          rawMat.color.set('#DECBB0');
          rawMat.roughness = 0.90;
          rawMat.envMapIntensity = 0.0;
        } else if (mName.includes('Mat_Pastry_Box')) {
          rawMat.color.set('#FAF2E3');
          rawMat.roughness = 0.65;
          rawMat.envMapIntensity = 0.0;
        } else if (mName.includes('Mat_Gold_Ribbon')) {
          rawMat.color.set('#EBB73B');
          rawMat.metalness = 0.42;
          rawMat.roughness = 0.30;
          rawMat.envMapIntensity = 0.45;
        } else if (mName.includes('Mat_Rosemary_Herb')) {
          rawMat.color.set('#3E7334');
          rawMat.roughness = 0.72;
          rawMat.envMapIntensity = 0.0;
        } else if (mName.includes('Mat_Van_Cream')) {
          rawMat.color.set('#F5E6CB');
          rawMat.roughness = 0.28;
          rawMat.envMapIntensity = 0.20;
        } else if (mName.includes('Mat_Van_Sage')) {
          rawMat.color.set('#5A7F63');
          rawMat.roughness = 0.32;
          rawMat.envMapIntensity = 0.20;
        } else if (mName.includes('Mat_Tire_Rubber')) {
          rawMat.color.set('#232328');
          rawMat.roughness = 0.85;
          rawMat.envMapIntensity = 0.0;
        } else if (mName.includes('Mat_Street_Cobble')) {
          rawMat.map = cobbleTex;
          rawMat.roughness = 0.85;
          rawMat.envMapIntensity = 0.0;
          rawMat.color.set('#FFFFFF');
        } else if (mName.includes('Mat_Terracotta_Awning')) {
          rawMat.color.set('#C44F31');
          rawMat.roughness = 0.76;
          rawMat.envMapIntensity = 0.0;
          this.awningMats.push(rawMat);
        } else if (mName.includes('Mat_Showcase_Glass')) {
          // Crystal-clear slanted patisserie glass so all pastries & brass trays stay vividly visible!
          rawMat.color.set('#F2FCFF');
          rawMat.transparent = true;
          rawMat.opacity = obj.name.includes('Top') ? 0.12 : 0.18;
          rawMat.roughness = 0.05;
          rawMat.metalness = 0.04;
          rawMat.depthWrite = false;
          obj.castShadow = false;
        } else if (mName.includes('Mat_Oven_Embers')) {
          rawMat.color.set('#CC4210');
          rawMat.emissive.set('#D84B10');
          rawMat.emissiveIntensity = 1.15;
        } else if (mName.includes('Mat_Lantern_Glow')) {
          rawMat.color.set('#FFE6AD');
          rawMat.emissive.set('#FFC15E');
          rawMat.emissiveIntensity = 1.2;
          this.lanternGlowMats.push(rawMat);
          if (n.includes('Van')) this.vanHeadlightMats.push(rawMat);
        }
        rawMat.needsUpdate = true;
        return rawMat;
      });

      obj.material = isArray ? updatedMats : updatedMats[0];
    });

    if (this.peelNode) {
      this.peelRestPos.copy(this.peelNode.position);
      // Attach physical payload anchor dead-center on top of the flat ash-wood peel paddle blade!
      this.peelPayloadAnchor.position.set(0, 0.032, -0.20);
      this.peelNode.add(this.peelPayloadAnchor);
    }
    this.scene.add(this.dioramaRoot);

    // 2. Cache ALL 5 Sculpted Blender 4.5 Raw Dough Shapes!
    rawDoughsGltf.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.name.startsWith('dough_')) {
        const key = obj.name.replace('dough_', '') as DoughShapeKey;
        this.rawDoughGeoms.set(key, obj.geometry);
      }
    });

    const defaultGeom = this.rawDoughGeoms.get('boule') || Array.from(this.rawDoughGeoms.values())[0];
    if (defaultGeom) {
      const { material, uniforms } = createLiveDoughMaterial('#C47433', '#F5E7C6');
      this.counterDoughUniforms = uniforms;
      this.counterDoughMesh = new THREE.Mesh(defaultGeom, material);
      this.counterDoughMesh.position.copy(this.counterDoughBasePos);
      this.counterDoughMesh.scale.setScalar(1.18);
      this.counterDoughMesh.castShadow = true;
      this.counterDoughMesh.receiveShadow = true;
      this.scene.add(this.counterDoughMesh);

      // Dedicated dough mesh riding ON TOP of the Wooden Peel paddle during Marble -> Oven transfer!
      const peelRes = createLiveDoughMaterial('#C47433', '#F5E7C6');
      this.peelDoughUniforms = peelRes.uniforms;
      this.peelDoughMesh = new THREE.Mesh(defaultGeom, peelRes.material);
      this.peelDoughMesh.scale.setScalar(1.16);
      this.peelDoughMesh.visible = false;
      this.peelDoughMesh.castShadow = true;
      this.peelPayloadAnchor.add(this.peelDoughMesh);

      // Place Deck 0 cleanly near the FRONT of the lit hearth arch (z=-1.12) in front of the glowing amber logs so baking & browning are 100% visible!
      const deckPositions = [
        new THREE.Vector3(-0.42, 1.04, -1.12),
        new THREE.Vector3(-0.42, 1.40, -1.14),
        new THREE.Vector3(-1.54, 1.16, -1.16),
        new THREE.Vector3(0.70, 1.16, -1.16),
      ];
      for (let i = 0; i < 4; i++) {
        const res = createLiveDoughMaterial('#C47433', '#F5E7C6');
        res.uniforms.uOvenHeat.value = 1.0;
        const m = new THREE.Mesh(defaultGeom, res.material);
        m.position.copy(deckPositions[i]);
        m.scale.setScalar(1.24);
        m.visible = false;
        m.castShadow = false;
        m.receiveShadow = false; // Prevents harsh outdoor sun shadow from slicing the baking loaf in half inside the brick oven!
        this.scene.add(m);
        this.ovenVisuals.push({
          deckIndex: i,
          mesh: m,
          uniforms: res.uniforms,
          slotPos: deckPositions[i],
          shapeKey: 'boule',
        });
      }
    }

    // 3. Cache ALL 80 sculpted Blender 4.5 Halal Pastry 3D Meshes (glazed Phong sheen on mobile!)
    pastriesGltf.scene.traverse((obj) => {
      if (obj.name.startsWith('pastry_')) {
        const recipeId = obj.name.replace('pastry_', '');
        obj.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.castShadow = !this.isMobile;
            child.receiveShadow = true;
            const isArr = Array.isArray(child.material);
            const mats = isArr ? (child.material as THREE.Material[]) : [child.material as THREE.Material];
            const mapped = mats.map((m) => {
              if (m instanceof THREE.MeshStandardMaterial) {
                // Deepen & enrich baked crust tones so pulled golden pastries look deliciously toasted caramel-brown vs raw pale dough!
                const bakedCol = m.color.clone();
                const hsl = { h: 0, s: 0, l: 0 };
                bakedCol.getHSL(hsl);
                if (hsl.l > 0.32 && hsl.l < 0.88 && hsl.s > 0.10) {
                  bakedCol.setHSL(hsl.h, Math.min(1, hsl.s * 1.28), Math.max(0.22, hsl.l * 0.74));
                }
                if (this.isMobile) {
                  return new THREE.MeshPhongMaterial({
                    color: bakedCol,
                    map: m.map,
                    specular: new THREE.Color('#FFE0A0'),
                    shininess: 32,
                  });
                }
                m.color.copy(bakedCol);
                m.roughness = Math.max(m.roughness, 0.38);
                m.envMapIntensity = 0.28;
                m.needsUpdate = true;
              }
              return m;
            });
            child.material = isArr ? mapped : mapped[0];
          }
        });
        this.pastryTemplates.set(recipeId, obj);
      }
    });

    if (this.currentBranch) this.applyBranchSkin(this.currentBranch);
    this.setTheme(this.currentTheme);
    this.requestShadowRefresh();
    // Force full synchronous WebGL shader link & initial frame render BEHIND opaque Splash 1/2
    // so the sculpted dough boule is 100% rendered with ZERO async shader pop-in on Frame 1!
    this.renderer.compile(this.scene, this.camera);
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }

  public requestShadowRefresh(): void {
    this.shadowRefreshPending = true;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  /** Renders a single frame immediately (used for pre-warming shaders once behind Splash 1) */
  public renderFrame(dt: number): void {
    if (this.disposed || this.paused) return;
    this.elapsed += dt;
    this.updateAnimations(dt);
    if (this.shadowCooldown > 0) this.shadowCooldown = Math.max(0, this.shadowCooldown - dt);
    if (this.shadowRefreshPending && this.shadowCooldown === 0) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowRefreshPending = false;
      this.shadowCooldown = 0.45;
    }
    this.renderer.render(this.scene, this.camera);
  }

  public setTheme(theme: ThemeMode): void {
    this.currentTheme = theme;
    const branch = this.currentBranch;
    if (theme === 'light') {
      this.scene.background = new THREE.Color('#F7E8CE');
      if (this.scene.fog instanceof THREE.Fog) this.scene.fog.color.set('#F7E8CE');
      this.scene.environmentIntensity = 0.58;
      this.renderer.toneMappingExposure = 1.02;
      this.hemiLight.color.set('#FFF8EB');
      this.hemiLight.groundColor.set('#A56A3C');
      this.hemiLight.intensity = 0.94;
      this.sunLight.intensity = 2.24;
      this.hearthLight.intensity = 2.9;
      this.lanternLights.forEach((l) => (l.intensity = 0.0));
      this.lanternGlowMats.forEach((m) => (m.emissiveIntensity = 0.85));
      this.lanternHalos.forEach((h) => ((h.material as THREE.SpriteMaterial).opacity = 0.12));
      if (this.ovenGlowHalo) (this.ovenGlowHalo.material as THREE.SpriteMaterial).opacity = 0.34;
      if (this.streetLampLight) this.streetLampLight.intensity = 0.0;
      if (this.streetLampHalo) (this.streetLampHalo.material as THREE.SpriteMaterial).opacity = 0.10;
      this.skyCloudsGroup.visible = true;
      this.skyStarsGroup.visible = false;
      this.sunbeams.forEach((b) => (b.visible = true));
      if (branch) this.wallMats.forEach((m) => m.color.set(branch.wallColorLight));
      this.setDayProgress(this.dayProgress);
    } else {
      this.scene.background = new THREE.Color('#181A27');
      if (this.scene.fog instanceof THREE.Fog) this.scene.fog.color.set('#181A27');
      this.scene.environmentIntensity = 0.24;
      this.renderer.toneMappingExposure = 1.04;
      this.hemiLight.color.set('#847C98');
      this.hemiLight.groundColor.set('#623D22');
      this.hemiLight.intensity = 0.54;
      this.sunLight.color.set('#96A4CE');
      this.sunLight.intensity = 0.56;
      this.hearthLight.intensity = 4.2;
      this.lanternLights.forEach((l) => (l.intensity = 3.6));
      this.lanternGlowMats.forEach((m) => (m.emissiveIntensity = 3.4));
      this.lanternHalos.forEach((h) => ((h.material as THREE.SpriteMaterial).opacity = 0.68));
      if (this.ovenGlowHalo) (this.ovenGlowHalo.material as THREE.SpriteMaterial).opacity = 0.54;
      if (this.streetLampLight) this.streetLampLight.intensity = 2.2;
      if (this.streetLampHalo) (this.streetLampHalo.material as THREE.SpriteMaterial).opacity = 0.72;
      this.skyCloudsGroup.visible = false;
      this.skyStarsGroup.visible = true;
      this.sunbeams.forEach((b) => (b.visible = false));
      if (branch) this.wallMats.forEach((m) => m.color.set(branch.wallColorDark));
    }
  }

  public applyBranchSkin(branch: BranchDef): void {
    this.currentBranch = branch;
    const wallHex = this.currentTheme === 'light' ? branch.wallColorLight : branch.wallColorDark;
    this.wallMats.forEach((m) => m.color.set(wallHex));
    this.awningMats.forEach((m) => m.color.set(branch.awningColor));
    if (this.currentTheme === 'light') {
      this.sunLight.color.set(branch.sunColorLight);
    }
    const newChecker = createCheckerTileTexture(branch.floorTileA, branch.floorTileB);
    this.floorMats.forEach((m) => {
      if (m.map) m.map.dispose();
      m.map = newChecker;
      m.needsUpdate = true;
    });
    // Swap distinct 3D architectural hero prop kit for this branch!
    this.branchPropGroups.forEach((grp, idx) => {
      grp.visible = idx === branch.index;
    });
  }

  /** Applies live Workshop Interior Decor Cosmetics (Metalware, Floor Tiles, Countertop Slab, Awning) */
  public applyWorkshopDecor(decor: DecorSelection): void {
    const metalDef = DECOR_ITEMS.find((d) => d.id === decor.metalware);
    if (metalDef) {
      this.brassMats.forEach((m) => m.color.set(metalDef.previewHex));
    }
    const floorDef = DECOR_ITEMS.find((d) => d.id === decor.floor);
    if (floorDef && floorDef.id !== 'floor_terracotta') {
      const tex = createCheckerTileTexture(floorDef.secondaryHex || '#F0E9DC', floorDef.previewHex);
      this.floorMats.forEach((m) => {
        if (m.map) m.map.dispose();
        m.map = tex;
        m.needsUpdate = true;
      });
    } else if (this.currentBranch) {
      const tex = createCheckerTileTexture(this.currentBranch.floorTileA, this.currentBranch.floorTileB);
      this.floorMats.forEach((m) => {
        if (m.map) m.map.dispose();
        m.map = tex;
        m.needsUpdate = true;
      });
    }
    const counterDef = DECOR_ITEMS.find((d) => d.id === decor.counter);
    if (counterDef) {
      this.marbleMats.forEach((m) => m.color.set(counterDef.previewHex));
    }
    const awningDef = DECOR_ITEMS.find((d) => d.id === decor.awning);
    if (awningDef && awningDef.id !== 'awning_terracotta') {
      this.awningMats.forEach((m) => m.color.set(awningDef.previewHex));
    } else if (this.currentBranch) {
      this.awningMats.forEach((m) => m.color.set(this.currentBranch!.awningColor));
    }
  }

  /** Exposes real Blender 4.5 sculpted 3D pastry template for the 360° Pastry Turntable Inspector */
  public getPastryTemplate(recipeId: string): THREE.Object3D | null {
    return this.pastryTemplates.get(recipeId) || this.pastryTemplates.get('country_sourdough') || null;
  }

  public syncCafeBarState(drinkId: string, brewing: boolean, ready: boolean): void {
    this.espressoBrewing = brewing;
    this.espressoReady = ready;
    const drink = CAFE_DRINK_MAP[drinkId];
    if (
      drink &&
      this.espressoCupLiquid &&
      (this.espressoCupLiquid.material instanceof THREE.MeshStandardMaterial ||
        this.espressoCupLiquid.material instanceof THREE.MeshLambertMaterial)
    ) {
      this.espressoCupLiquid.material.color.set(drink.liquidHex);
      this.espressoCupLiquid.visible = brewing || ready;
    }
  }

  public syncUpgrades(upgrades: Record<StationUpgradeId, number>): void {
    const decks = Math.min(4, 1 + Math.floor(upgrades.stone_oven / 2));
    if (this.ovenDeckNodes[0]) this.ovenDeckNodes[0].visible = decks >= 2;
    if (this.ovenDeckNodes[1]) this.ovenDeckNodes[1].visible = decks >= 3;
    if (this.ovenDeckNodes[2]) this.ovenDeckNodes[2].visible = decks >= 4;
    if (this.prooferNode) this.prooferNode.visible = upgrades.proofing_cabinet >= 1;
    if (this.glazeSprayerNode) this.glazeSprayerNode.visible = upgrades.glaze_sprayer >= 1;
    if (this.boxingChuteNode) this.boxingChuteNode.visible = true;
    this.clockworkPressGroup.visible = upgrades.clockwork_press >= 1;
    this.clockworkActive = upgrades.clockwork_press >= 1;
    this.peelRailGroup.visible = upgrades.peel_rail >= 1;
    this.mixerSpeed = 0.6 + upgrades.dough_mixer * 1.15;
  }

  public setRushMode(active: boolean): void {
    this.rushActive = active;
  }

  public setOvenSweetGlow(ready: boolean): void {
    this.ovenSweetReady = ready;
  }

  public setVanPresent(present: boolean): void {
    this.vanPresent = present;
    if (this.vanDepartTimer <= 0) {
      this.vanTargetZ = present ? 0.58 : 4.2;
    }
  }

  public setActiveGuideStage(stage: 1 | 2 | 3 | 4): void {
    this.activeGuideStage = stage;
  }

  /** Drops a fresh raw dough ball physically from the left Dough Mixer onto the flour-dusted marble slab! */
  public spawnFreshCounterDough(): void {
    this.counterDoughLockedEmpty = false;
    this.counterDropAnim = {
      age: 0,
      duration: 0.36,
      startPos: new THREE.Vector3(-1.38, 1.38, 0.68),
    };
  }

  /** Places baked pastries right ON TOP of the gleaming brass showcase display counter first (y=1.485 -> 100% UNOBSTRUCTED in 9:16!) */
  private getShowcaseSlotPosition(idx: number, out = new THREE.Vector3()): THREE.Vector3 {
    const shelfHeights = [1.485, 1.245, 0.975]; // Top golden showcase display counter FIRST -> crystal clear & zero roof occlusion!
    const colXs = [1.08, 1.38, 1.68];
    const rowZs = [0.48, 0.18];
    const shelf = Math.min(2, Math.floor(idx / 6));
    const slot = idx % 6;
    const row = Math.floor(slot / 3);
    const col = slot % 3;
    return out.set(colXs[col], shelfHeights[shelf], rowZs[row]);
  }

  /** Updates foreground Hero Dough shape (5 distinct Blender dough meshes!), physical shaping transform & empty-marble state */
  public syncCounterDough(recipeId: string, shapeProgress: number, holdEmpty = false): void {
    this.holdMarbleEmptyFlag = holdEmpty;
    if (!this.counterDoughMesh || !this.counterDoughUniforms) return;

    const shouldShow = !this.counterDoughLockedEmpty && !holdEmpty;
    // Detect transition from empty -> visible (e.g. right after first tutorial loaf served!) to trigger physical drop from Dough Mixer!
    if (shouldShow && !this.lastCounterVisible && !this.counterDropAnim) {
      this.spawnFreshCounterDough();
    }
    this.lastCounterVisible = shouldShow;
    this.counterDoughMesh.visible = shouldShow;
    this.counterDoughShadow.visible = shouldShow && !this.counterDropAnim;
    this.doughToppingsGroup.visible = shouldShow;

    const targetShape = getDoughShapeForRecipe(recipeId);
    if (targetShape !== this.counterDoughShape) {
      const geom = this.rawDoughGeoms.get(targetShape);
      if (geom) {
        this.counterDoughMesh.geometry = geom;
        this.counterDoughShape = targetShape;
      }
    }

    const recipe = RECIPE_MAP[recipeId];
    if (recipe) {
      this.counterDoughUniforms.uCrustTint.value.set(recipe.crustHex);
      this.counterDoughUniforms.uAccentTint.value.set(recipe.glazeHex);
      this.doughToppingMat.color.set(recipe.glazeHex);
      const hsl = { h: 0, s: 0, l: 0 };
      this.doughToppingMat.color.getHSL(hsl);
      if (hsl.l > 0.76) {
        this.doughToppingMat.color.set('#C48A3F');
      }
    }

    const p = Math.max(0, Math.min(1, shapeProgress));
    this.counterDoughUniforms.uScoreDepth.value = p;
    this.counterDoughUniforms.uBakeProgress.value = 0.0;
    this.counterDoughUniforms.uGlazeAmount.value = 0.0;
    this.counterDoughUniforms.uSteamCrust.value = 0.0;
    this.counterDoughUniforms.uOvenHeat.value = 0.0;

    // Tactile physical form change as dough is shaped & scored (soft flat mound -> plump scored loaf!)
    if (!this.counterDropAnim) {
      this.counterDoughMesh.position.copy(this.counterDoughBasePos);
      const sxz = 1.18 * (1.06 - p * 0.06);
      const sy = 1.18 * (0.84 + p * 0.24);
      this.counterDoughMesh.scale.set(sxz, sy, sxz);
      this.doughToppingsGroup.position.copy(this.counterDoughBasePos);
    }

    // Progressively pop real 3D micro-garnish toppings onto marble dough as player drags!
    const visibleToppings = shouldShow ? Math.floor(p * this.doughToppingMeshes.length) : 0;
    for (let i = 0; i < this.doughToppingMeshes.length; i++) {
      this.doughToppingMeshes[i].visible = i < visibleToppings;
    }
  }

  /** Updates all 4 live oven baking decks with matching raw dough shapes, Maillard browning & Steam Crust sheen! */
  public syncOvenDecks(decks: OvenDeckState[]): void {
    for (let i = 0; i < this.ovenVisuals.length; i++) {
      const vis = this.ovenVisuals[i];
      const st = decks[i];
      // Stay hidden until the Wooden Peel physically deposits the dough onto the brick hearth stone!
      if (!st || st.state === 'empty' || !st.recipeId || this.arrivingOvenDecks.has(i)) {
        vis.mesh.visible = false;
        continue;
      }
      vis.mesh.visible = true;
      const shape = getDoughShapeForRecipe(st.recipeId);
      if (shape !== vis.shapeKey) {
        const g = this.rawDoughGeoms.get(shape);
        if (g) {
          vis.mesh.geometry = g;
          vis.shapeKey = shape;
        }
      }
      const recipe = RECIPE_MAP[st.recipeId];
      if (recipe) {
        vis.uniforms.uCrustTint.value.set(recipe.crustHex);
        vis.uniforms.uAccentTint.value.set(recipe.glazeHex);
      }
      vis.uniforms.uBakeProgress.value = st.progress;
      vis.uniforms.uScoreDepth.value = st.scoreQuality;
      vis.uniforms.uSteamCrust.value = st.steamed ? 1.0 : 0.0;
      vis.uniforms.uOvenHeat.value = st.state === 'burned' ? 0.15 : 0.72;
      vis.uniforms.uGlazeAmount.value = st.progress >= st.sweetStart && st.progress <= st.sweetEnd ? 0.85 : 0.0;
      // Generous, unmistakable loaf silhouette right inside the lit front hearth arch!
      const baseDeckScale = i === 0 ? 1.24 : 1.02;
      const proofScale = st.proofed ? baseDeckScale * 1.14 : baseDeckScale;
      vis.mesh.scale.setScalar(proofScale);
    }
  }

  /** Syncs real Blender 4.5 sculpted 3D pastries onto gleaming TOP-FIRST glass showcase tiers! */
  public syncShowcase(items: ShowcaseItem[]): void {
    const activeIds = new Set(items.map((it) => it.uid));
    for (const [uid, mesh] of this.showcaseMeshes.entries()) {
      if (!activeIds.has(uid)) {
        this.showcaseGroup.remove(mesh);
        this.showcaseMeshes.delete(uid);
      }
    }

    this.showcaseMasteredPositions = [];
    items.slice(0, 18).forEach((item, idx) => {
      // Wait for the steaming golden pastry to physically arc off the wooden peel onto the showcase before revealing!
      if (this.pendingShowcaseUids.has(item.uid)) return;

      const pos = this.getShowcaseSlotPosition(idx, this._tmpV1);

      if (item.masteryShimmer) {
        this.showcaseMasteredPositions.push(new THREE.Vector3(pos.x, pos.y + 0.09, pos.z));
      }

      let mesh = this.showcaseMeshes.get(item.uid);
      if (!mesh) {
        const tpl = this.pastryTemplates.get(item.recipeId) || this.pastryTemplates.get('country_sourdough');
        if (!tpl) return;
        const trayWrap = new THREE.Group();
        const brassTray = new THREE.Mesh(this.sharedTrayGeom, this.trayBrassMat);
        brassTray.position.y = 0.007;
        const doily = new THREE.Mesh(this.sharedDoilyGeom, this.sharedDoilyMat);
        doily.rotation.x = -Math.PI / 2;
        doily.position.y = 0.015;
        const pastryClone = tpl.clone(true);
        pastryClone.position.y = 0.016;
        pastryClone.traverse((ch) => {
          if (ch instanceof THREE.Mesh) {
            ch.castShadow = false;
          }
        });
        trayWrap.add(brassTray, doily, pastryClone);

        trayWrap.position.copy(pos);
        trayWrap.rotation.y = (idx * 0.7) % (Math.PI * 2);
        trayWrap.scale.setScalar(0.01);
        this.showcaseGroup.add(trayWrap);
        this.showcaseMeshes.set(item.uid, trayWrap);
        this.popAnims.push({ obj: trayWrap, age: 0, duration: 0.36, baseScale: 1.18 });
        this.requestShadowRefresh();
      } else {
        mesh.position.lerp(pos, 0.25);
      }
    });
  }

  /** Launches animated 3D pastry arc from its EXACT glass showcase tray -> open cream box -> lid snap + ribbon bow -> Delivery Window! */
  public triggerOrderBoxWrap(recipeId: string, servedUid: string, isVan: boolean, vanDeparting: boolean): void {
    this.setCameraFocus('showcase', 1.8);
    // Capture the EXACT world position of the served pastry on the glass showcase BEFORE syncShowcase removes it!
    const existingMesh = this.showcaseMeshes.get(servedUid);
    const startPos = existingMesh
      ? existingMesh.position.clone().add(new THREE.Vector3(0, 0.05, 0))
      : this.getShowcaseSlotPosition(0).add(new THREE.Vector3(0, 0.05, 0));

    // If the pastry was still mid-air on a fast tap, immediately finish peel transfer cleanly!
    if (this.pendingShowcaseUids.has(servedUid)) {
      this.finishActivePeelTransferImmediately();
    }

    const tpl = this.pastryTemplates.get(recipeId) || this.pastryTemplates.get('country_sourdough');
    if (tpl) {
      const flying = tpl.clone(true);
      flying.scale.setScalar(1.18);
      flying.position.copy(startPos);
      this.scene.add(flying);
      this.activeFlights.push({
        pastryMesh: flying,
        startPos,
        boxPos: this.wrapBoxRestPos.clone().add(new THREE.Vector3(0, 0.08, 0)),
        age: 0,
        duration: 0.44,
        isVan,
        vanDepart: vanDeparting,
        lidSnapped: false,
      });
    } else {
      this.triggerOrderConfetti(isVan);
    }
  }

  public triggerOvenSteamBurst(): void {
    this.setCameraFocus('oven', 1.5);
    const mouth = new THREE.Vector3(-0.42, 1.24, -1.02);
    this.particles.emitSteamCurl(mouth, 18);
    this.particles.emitGlazeSparkle(mouth, 12);
  }

  private finishActivePeelTransferImmediately(): void {
    if (!this.peelTransfer) return;
    const prev = this.peelTransfer;
    if (prev.kind === 'push') {
      this.arrivingOvenDecks.delete(prev.deckIndex);
      if (this.peelDoughMesh) this.peelDoughMesh.visible = false;
      this.counterDoughLockedEmpty = false;
    } else {
      if (prev.showcaseUid) this.pendingShowcaseUids.delete(prev.showcaseUid);
      if (this.peelBakedNode) {
        this.peelPayloadAnchor.remove(this.peelBakedNode);
        this.peelBakedNode = null;
      }
      if (prev.flightMesh) {
        this.scene.remove(prev.flightMesh);
        prev.flightMesh = null;
      }
    }
    if (this.peelNode) {
      this.peelNode.position.copy(this.peelRestPos);
      this.peelNode.rotation.set(0, 0, 0);
    }
    this.peelTransfer = null;
  }

  /**
   * Executes the full physical 3D Wooden Baker's Peel transfer:
   *  - 'push': Marble Slab -> Wooden Peel scoops YOUR dough (leaving marble EMPTY!) -> slides INTO Brick Oven -> deposits on hearth!
   *  - 'pull': Brick Oven -> Wooden Peel pulls OUT steaming golden sculpted pastry -> arcs directly onto TOP Glass Showcase tray!
   */
  public playPeelTransfer(payload: PeelActionPayload): void {
    this.finishActivePeelTransferImmediately();

    const deckIdx = Math.max(0, Math.min(3, payload.deckIndex));
    if (payload.dir === 'push') {
      this.arrivingOvenDecks.add(deckIdx);
      this.setCameraFocus('oven', 2.4);
      this.peelTransfer = {
        kind: 'push',
        deckIndex: deckIdx,
        recipeId: payload.recipeId,
        scoreQuality: payload.scoreQuality ?? 0.9,
        glazed: false,
        burned: false,
        age: 0,
        duration: 0.90,
        scooped: false,
        deposited: false,
        flightMesh: null,
        flightStartPos: new THREE.Vector3(),
        flightEndPos: new THREE.Vector3(),
        steamAccum: 0,
      };
    } else {
      if (payload.showcaseUid && !payload.burned) {
        this.pendingShowcaseUids.add(payload.showcaseUid);
      }
      this.setCameraFocus(payload.burned ? 'oven' : 'showcase', 2.2);
      if (payload.glazed) {
        this.glazeSweepTimer = 0.85;
      }
      const endSlot = this.getShowcaseSlotPosition(payload.showcaseSlotIndex ?? 0);
      this.peelTransfer = {
        kind: 'pull',
        deckIndex: deckIdx,
        recipeId: payload.recipeId,
        scoreQuality: 1.0,
        showcaseUid: payload.showcaseUid,
        targetSlotIndex: payload.showcaseSlotIndex ?? 0,
        glazed: Boolean(payload.glazed),
        burned: Boolean(payload.burned),
        age: 0,
        duration: 0.95,
        scooped: false,
        deposited: false,
        flightMesh: null,
        flightStartPos: new THREE.Vector3(),
        flightEndPos: endSlot.add(new THREE.Vector3(0, 0.02, 0)),
        steamAccum: 0,
      };
    }
  }

  public triggerFlourPuff(worldPos?: THREE.Vector3, isDrizzleOrPipe = false): void {
    this.counterSquishTarget = 1.0;
    this.setCameraFocus('counter', 1.4);
    const pos = worldPos || this.counterDoughBasePos;
    if (isDrizzleOrPipe) {
      this.particles.emitGlazeSparkle(pos, 10);
    } else {
      this.particles.emitFlourPuff(pos, 14);
    }
    // Glide 3D Baker's Scoring Lame along touch point
    this.lameTargetPos.set(
      THREE.MathUtils.clamp(pos.x, -0.35, 0.35),
      1.18,
      THREE.MathUtils.clamp(pos.z, 0.88, 1.48)
    );
    this.lameActiveTimer = 0.45;
  }

  public triggerOrderConfetti(isVan: boolean): void {
    const pos = isVan ? new THREE.Vector3(2.15, 1.25, 0.65) : new THREE.Vector3(1.24, 1.15, 1.18);
    this.particles.emitWheatConfetti(pos, 26);
  }

  public projectToScreen(worldPos: THREE.Vector3): { x: number; y: number } {
    this._projVec.copy(worldPos).project(this.camera);
    return {
      x: (this._projVec.x * 0.5 + 0.5) * window.innerWidth,
      y: (-this._projVec.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  /** Projects each active 3D oven deck badge cleanly ABOVE the black brick arch keystone (ZERO loaf occlusion!) */
  public getOvenDeckScreenPositions(): { deckIndex: number; x: number; y: number }[] {
    const out: { deckIndex: number; x: number; y: number }[] = [];
    for (const ov of this.ovenVisuals) {
      if (!ov.mesh.visible) continue;
      this._projVec.set(ov.slotPos.x, ov.slotPos.y + 0.72, ov.slotPos.z + 0.12).project(this.camera);
      out.push({
        deckIndex: ov.deckIndex,
        x: (this._projVec.x * 0.5 + 0.5) * window.innerWidth,
        y: (-this._projVec.y * 0.5 + 0.5) * window.innerHeight,
      });
    }
    return out;
  }

  public getCounterScreenAnchor(): { x: number; y: number } {
    return this.projectToScreen(new THREE.Vector3(0.0, 1.18, 1.18));
  }

  public getOvenScreenAnchor(): { x: number; y: number } {
    return this.projectToScreen(new THREE.Vector3(-0.42, 1.66, -1.06));
  }

  public getShowcaseScreenAnchor(): { x: number; y: number } {
    return this.projectToScreen(new THREE.Vector3(1.14, 1.54, 0.48));
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
    window.addEventListener('blur', this.onPointerCancel);
  }

  private onResize = (): void => {
    if (this.disposed) return;
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.updateCameraForAspect();
  };

  private getNdc(ev: PointerEvent): THREE.Vector2 {
    const rect = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(
      ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
    );
  }

  private onPointerDown = (ev: PointerEvent): void => {
    if (this.activePointerId !== null) return;
    this.activePointerId = ev.pointerId;
    try {
      this.canvas.setPointerCapture(ev.pointerId);
    } catch {
      // ignore
    }
    this.pointerDownPos.set(ev.clientX, ev.clientY);
    this.lastPointerPos.set(ev.clientX, ev.clientY);
    this.dragDistanceAccum = 0;

    const ndc = this.getNdc(ev);
    this.raycaster.setFromCamera(ndc, this.camera);

    const hitPt = new THREE.Vector3();
    if (this.counterDoughMesh?.visible && this.raycaster.ray.intersectPlane(this.doughHitPlane, hitPt)) {
      if (Math.abs(hitPt.x) < 0.92 && hitPt.z > 0.50 && hitPt.z < 2.05) {
        this.isDraggingDough = true;
        this.callbacks.onDoughDragProgress(0.14, hitPt, { dx: 0, dy: 0 });
        return;
      }
    }
    this.isDraggingDough = false;
  };

  private onPointerMove = (ev: PointerEvent): void => {
    if (ev.pointerId !== this.activePointerId) return;
    const dx = ev.clientX - this.lastPointerPos.x;
    const dy = ev.clientY - this.lastPointerPos.y;
    this.lastPointerPos.set(ev.clientX, ev.clientY);
    const stepDist = Math.hypot(dx, dy);
    this.dragDistanceAccum += stepDist;

    if (this.isDraggingDough && stepDist > 2) {
      const ndc = this.getNdc(ev);
      this.raycaster.setFromCamera(ndc, this.camera);
      const hitPt = new THREE.Vector3();
      this.raycaster.ray.intersectPlane(this.doughHitPlane, hitPt);
      this.callbacks.onDoughDragProgress(stepDist * 0.0058, hitPt, { dx, dy });

      // Flick upward slides shaped dough cleanly onto Wooden Peel -> Brick Stone Oven!
      const totalDy = this.pointerDownPos.y - ev.clientY;
      if (totalDy > 50) {
        this.callbacks.onSlideToOvenGesture();
      }
    }
  };

  private onPointerUp = (ev: PointerEvent): void => {
    if (ev.pointerId !== this.activePointerId) return;
    const wasTap = this.dragDistanceAccum < 18;
    const wasDough = this.isDraggingDough;
    this.releasePointer(ev.pointerId);

    if (!wasTap) return;

    const ndc = this.getNdc(ev);
    this.raycaster.setFromCamera(ndc, this.camera);

    for (const ov of this.ovenVisuals) {
      if (!ov.mesh.visible) continue;
      if (this.raycaster.intersectObject(ov.mesh, true).length > 0) {
        this.callbacks.onOvenDeckTap(ov.deckIndex);
        return;
      }
    }

    const pt = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.1), pt)) {
      if (pt.z < -0.45 && pt.x > -1.8 && pt.x < 1.0) {
        this.callbacks.onOvenDeckTap(-1);
        return;
      }
      if (pt.x > 2.25) {
        this.callbacks.onDeliveryVanTap();
        return;
      }
      // Tapping ANYWHERE on the Glass Showcase pastries OR the Open Cream Bakery Box wraps & serves!
      if (pt.x > 0.72 && pt.z > -0.55 && pt.z < 1.85) {
        this.callbacks.onShowcaseTap();
        return;
      }
      if (wasDough) {
        this.callbacks.onSlideToOvenGesture();
      }
    }
  };

  private onPointerCancel = (): void => {
    if (this.activePointerId !== null) this.releasePointer(this.activePointerId);
  };

  private releasePointer(pointerId: number): void {
    try {
      if (this.canvas.hasPointerCapture(pointerId)) {
        this.canvas.releasePointerCapture(pointerId);
      }
    } catch {
      // ignore
    }
    this.activePointerId = null;
    this.isDraggingDough = false;
  }

  private updateAnimations(dt: number): void {
    // 1. Cinematic Micro-Camera Framing (zero per-frame Vector3 heap allocations!)
    if (this.camFocusHoldTimer > 0) {
      this.camFocusHoldTimer = Math.max(0, this.camFocusHoldTimer - dt);
      if (this.camFocusHoldTimer === 0) this.camFocusMode = 'overview';
    }
    this._desiredPos.copy(this.baseCamPos);
    this._desiredTarget.copy(this.baseCamTarget);
    if (this.camFocusMode === 'counter') {
      this._desiredPos.x -= 0.18;
      this._desiredPos.y -= 0.18;
      this._desiredPos.z -= 0.32;
      this._desiredTarget.x -= 0.16;
      this._desiredTarget.y -= 0.06;
      this._desiredTarget.z += 0.34;
    } else if (this.camFocusMode === 'oven') {
      this._desiredPos.x -= 0.28;
      this._desiredPos.y -= 0.10;
      this._desiredPos.z -= 0.38;
      this._desiredTarget.x -= 0.34;
      this._desiredTarget.y += 0.14;
      this._desiredTarget.z -= 0.42;
    } else if (this.camFocusMode === 'showcase') {
      this._desiredPos.x += 0.36;
      this._desiredPos.y -= 0.06;
      this._desiredPos.z -= 0.22;
      this._desiredTarget.x += 0.42;
      this._desiredTarget.y += 0.04;
      this._desiredTarget.z += 0.16;
    }
    // Gentle ambient breathing motion
    this._desiredPos.x += Math.sin(this.elapsed * 0.45) * 0.025;
    const camLerp = Math.min(1, dt * 3.2);
    this.camCurPos.lerp(this._desiredPos, camLerp);
    this.camCurTarget.lerp(this._desiredTarget, camLerp);
    this.camera.position.copy(this.camCurPos);
    this.camera.lookAt(this.camCurTarget);

    // 2. Hero dough physical drop-from-mixer + squish recovery + 3D Baker's Scoring Lame glide
    if (this.counterDropAnim && this.counterDoughMesh && this.counterDoughMesh.visible) {
      this.counterDropAnim.age += dt;
      const t = Math.min(1, this.counterDropAnim.age / this.counterDropAnim.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      this._tmpV1.lerpVectors(this.counterDropAnim.startPos, this.counterDoughBasePos, ease);
      this._tmpV1.y += Math.sin(t * Math.PI) * 0.42;
      this.counterDoughMesh.position.copy(this._tmpV1);
      this.doughToppingsGroup.position.copy(this._tmpV1);
      const pop = 0.65 + 0.53 * ease;
      this.counterDoughMesh.scale.set(pop, pop * 0.88, pop);
      if (t >= 1) {
        this.counterDropAnim = null;
        this.counterDoughMesh.position.copy(this.counterDoughBasePos);
        this.counterSquishTarget = 0.85;
        this.particles.emitFlourPuff(this.counterDoughBasePos, 10);
      }
    }

    this.counterSquishTarget = Math.max(0, this.counterSquishTarget - dt * 5.2);
    if (this.counterDoughUniforms) {
      this.counterDoughUniforms.uSquish.value = THREE.MathUtils.lerp(
        this.counterDoughUniforms.uSquish.value,
        this.counterSquishTarget,
        Math.min(1, dt * 16)
      );
      this.counterDoughUniforms.uTime.value = this.elapsed;
    }

    // 2b. Diegetic 3D Station Beacon Ring smoothly highlights whichever physical station needs action!
    const pulse = 1.0 + Math.sin(this.elapsed * 6.0) * 0.11;
    if (this.activeGuideStage === 4 && this.showcaseMeshes.size > 0) {
      const firstMesh = this.showcaseMeshes.values().next().value as THREE.Object3D | undefined;
      if (firstMesh) {
        this.stationBeaconRing.visible = true;
        this.stationBeaconRing.position.set(firstMesh.position.x, firstMesh.position.y + 0.012, firstMesh.position.z);
        this.stationBeaconMat.color.set('#62E06B');
        this.stationBeaconMat.opacity = 0.88;
        this.stationBeaconRing.scale.setScalar(0.95 * pulse);
      } else {
        this.stationBeaconRing.visible = false;
      }
    } else if (this.activeGuideStage === 3 && this.ovenSweetReady) {
      this.stationBeaconRing.visible = true;
      this.stationBeaconRing.position.set(-0.42, 1.045, -1.12);
      this.stationBeaconMat.color.set('#FFE66B');
      this.stationBeaconMat.opacity = 0.92;
      this.stationBeaconRing.scale.setScalar(1.22 * pulse);
    } else if (this.activeGuideStage === 1 && this.counterDoughMesh?.visible) {
      this.stationBeaconRing.visible = true;
      this.stationBeaconRing.position.set(0.0, 0.974, 1.18);
      this.stationBeaconMat.color.set('#FFE066');
      this.stationBeaconMat.opacity = 0.72;
      this.stationBeaconRing.scale.setScalar(1.15 * pulse);
    } else {
      this.stationBeaconRing.visible = false;
    }

    if (this.lameActiveTimer > 0) {
      this.lameActiveTimer = Math.max(0, this.lameActiveTimer - dt);
      this.bakerLameGroup.visible = true;
      this.bakerLameGroup.position.lerp(this.lameTargetPos, Math.min(1, dt * 18));
      this.bakerLameGroup.rotation.z = -0.45 + Math.sin(this.elapsed * 24) * 0.12;
    } else {
      this.bakerLameGroup.visible = false;
    }

    // 3. Breathing brick-oven hearth ember light & radiant gold pull-now cue (ZERO whitewash!)
    const hearthPulse = 1.0 + Math.sin(this.elapsed * (this.ovenSweetReady ? 9.0 : 4.8)) * (this.ovenSweetReady ? 0.14 : 0.08);
    const baseHearth = this.currentTheme === 'dark' ? 3.8 : 2.35;
    this.hearthLight.color.set(this.ovenSweetReady ? '#FFD24C' : '#FF8B38');
    this.hearthLight.intensity = baseHearth * hearthPulse * (this.ovenSweetReady ? 1.32 : this.rushActive ? 1.18 : 1.0);
    if (
      this.emberBedMesh &&
      (this.emberBedMesh.material instanceof THREE.MeshStandardMaterial ||
        this.emberBedMesh.material instanceof THREE.MeshLambertMaterial)
    ) {
      this.emberBedMesh.material.emissiveIntensity = (this.ovenSweetReady ? 1.65 : 1.15) * hearthPulse;
    }
    if (this.ovenGlowHalo) {
      const s = (this.ovenSweetReady ? 1.18 : this.rushActive ? 1.10 : 1.0) * (0.95 + hearthPulse * 0.06);
      this.ovenGlowHalo.scale.set(1.12 * s, 0.66 * s, 1);
    }
    if (this.heatShimmerUniforms) {
      this.heatShimmerUniforms.uTime.value = this.elapsed;
    }
    this.emberLogMats.forEach((m) => (m.emissiveIntensity = 1.25 * hearthPulse));

    // Clockwork Brass Dough Press gentle rhythmic oscillation when unlocked
    if (this.clockworkActive && this.clockworkArm) {
      this.clockworkArm.rotation.z = -0.14 + Math.sin(this.elapsed * 3.8) * 0.16;
    }

    // Gentle outside morning clouds drift + brick chimney & Espresso Bar steam curls
    if (this.skyCloudsGroup.visible) {
      this.skyCloudsGroup.children.forEach((c, idx) => {
        c.position.x += dt * (0.08 + idx * 0.02);
        if (c.position.x > 4.6) c.position.x = -4.6;
      });
    }
    this.chimneySteamTick += dt;
    if (this.chimneySteamTick > 0.9) {
      this.chimneySteamTick = 0;
      this.particles.emitSteamCurl(new THREE.Vector3(-0.42, 3.25, -1.60), 2);
    }
    this.cafeSteamTick += dt;
    if (this.cafeSteamTick > 0.55 && (this.espressoBrewing || this.espressoReady)) {
      this.cafeSteamTick = 0;
      this.particles.emitSteamCurl(new THREE.Vector3(1.86, 1.04, 0.90), this.espressoBrewing ? 4 : 2);
    }

    // Ambient oven embers, showcase steam, and 3★ Mastery Signature Butter-Glaze Shimmer!
    this.emberTick += dt;
    if (this.emberTick > 0.28) {
      this.emberTick = 0;
      this.particles.emitOvenEmber(new THREE.Vector3(-0.42, 1.04, -1.36));
    }
    this.steamTick += dt;
    if (this.steamTick > 0.65 && this.showcaseMeshes.size > 0) {
      this.steamTick = 0;
      this.particles.emitSteamCurl(new THREE.Vector3(1.42, 1.05, 0.35), 2);
    }
    this.shimmerTick += dt;
    if (this.shimmerTick > 0.85 && this.showcaseMasteredPositions.length > 0) {
      this.shimmerTick = 0;
      const mp = this.showcaseMasteredPositions[Math.floor(Math.random() * this.showcaseMasteredPositions.length)];
      this.particles.emitGlazeSparkle(mp, 3);
    }

    // 4. Spin spiral planetary dough mixer hook
    if (this.mixerHookNode) {
      this.mixerHookNode.rotation.y += dt * this.mixerSpeed * (this.rushActive ? 1.5 : 1.0);
    }

    // 5. TRUE PHYSICAL WOODEN BAKER'S PEEL TRANSFER CHOREOGRAPHY!
    //    - 'push': Scoops YOUR dough off marble slab (marble goes EMPTY!) -> carries it visibly INTO Brick Oven -> deposits on hearth!
    //    - 'pull': Slides INTO Brick Oven -> pulls OUT steaming golden sculpted pastry -> arcs directly onto TOP Glass Showcase tray!
    if (this.peelNode && this.peelTransfer) {
      const tr = this.peelTransfer;
      tr.age += dt;
      const u = Math.min(1, tr.age / tr.duration);
      const deckPos = this.ovenVisuals[tr.deckIndex]?.slotPos || new THREE.Vector3(-0.42, 1.04, -1.12);
      const ovenPeelPos = this._tmpV1.set(deckPos.x, deckPos.y + 0.015, deckPos.z + 0.20);

      if (tr.kind === 'push') {
        const marblePeelPos = this._tmpV2.set(0.0, 0.96, 1.38);
        if (u < 0.26) {
          // Phase A: Wooden Peel slides forward-right onto Marble Slab underneath your scored dough!
          const t1 = u / 0.26;
          const e1 = t1 * t1 * (3 - 2 * t1);
          this.peelNode.position.lerpVectors(this.peelRestPos, marblePeelPos, e1);
          this.peelNode.rotation.set(0, -0.22 * e1, 0);
          if (u >= 0.20 && !tr.scooped) {
            tr.scooped = true;
            this.counterDoughLockedEmpty = true;
            if (this.counterDoughMesh) this.counterDoughMesh.visible = false;
            this.counterDoughShadow.visible = false;
            this.doughToppingsGroup.visible = false;
            if (this.peelDoughMesh && this.peelDoughUniforms) {
              const shp = getDoughShapeForRecipe(tr.recipeId);
              if (shp !== this.peelDoughShape) {
                const g = this.rawDoughGeoms.get(shp);
                if (g) {
                  this.peelDoughMesh.geometry = g;
                  this.peelDoughShape = shp;
                }
              }
              const rec = RECIPE_MAP[tr.recipeId];
              if (rec) {
                this.peelDoughUniforms.uCrustTint.value.set(rec.crustHex);
                this.peelDoughUniforms.uAccentTint.value.set(rec.glazeHex);
              }
              this.peelDoughUniforms.uScoreDepth.value = tr.scoreQuality;
              this.peelDoughUniforms.uBakeProgress.value = 0.0;
              this.peelDoughMesh.visible = true;
            }
            this.particles.emitFlourPuff(this.counterDoughBasePos, 12);
          }
        } else if (u < 0.72) {
          // Phase B: Wooden Peel LIFTS & CARRIES YOUR SCORED DOUGH straight into the Brick Stone Oven!
          const t2 = (u - 0.26) / 0.46;
          const e2 = t2 * t2 * (3 - 2 * t2);
          this.peelNode.position.lerpVectors(marblePeelPos, ovenPeelPos, e2);
          this.peelNode.position.y += Math.sin(e2 * Math.PI) * 0.17;
          this.peelNode.rotation.set(Math.sin(e2 * Math.PI) * 0.07, -0.22 * (1 - e2), 0);
        } else {
          // Phase C: Peel dips gently to deposit dough onto hearth stone, then withdraws cleanly to rest!
          if (!tr.deposited) {
            tr.deposited = true;
            if (this.peelDoughMesh) this.peelDoughMesh.visible = false;
            this.arrivingOvenDecks.delete(tr.deckIndex);
            this.particles.emitFlourPuff(deckPos, 8);
            this.particles.emitSteamCurl(deckPos, 6);
          }
          const t3 = (u - 0.72) / 0.28;
          const e3 = t3 * t3 * (3 - 2 * t3);
          this.peelNode.position.lerpVectors(ovenPeelPos, this.peelRestPos, e3);
          this.peelNode.rotation.set(-0.14 * (1 - e3), 0, 0);
        }

        if (u >= 1) {
          this.peelNode.position.copy(this.peelRestPos);
          this.peelNode.rotation.set(0, 0, 0);
          this.peelTransfer = null;
          this.counterDoughLockedEmpty = false;
          // In normal play (not holding marble empty for tutorial), drop fresh dough visibly from left Dough Mixer!
          if (!this.holdMarbleEmptyFlag) {
            this.spawnFreshCounterDough();
          }
        }
      } else {
        // PULL: Brick Oven -> Wooden Peel pulls OUT steaming golden sculpted pastry -> arcs onto TOP Glass Showcase tray!
        const pullOutPos = this._tmpV2.set(0.08, 1.20, 0.16);
        if (u < 0.22) {
          const t1 = u / 0.22;
          const e1 = t1 * t1 * (3 - 2 * t1);
          this.peelNode.position.lerpVectors(this.peelRestPos, ovenPeelPos, e1);
          this.peelNode.rotation.set(0, 0, 0);
        } else if (u < 0.56) {
          if (!tr.scooped) {
            tr.scooped = true;
            if (tr.burned) {
              const charMesh = new THREE.Mesh(
                this.rawDoughGeoms.get(getDoughShapeForRecipe(tr.recipeId)) || this.rawDoughGeoms.get('boule')!,
                new THREE.MeshLambertMaterial({ color: '#1F1510' })
              );
              charMesh.scale.setScalar(1.05);
              this.peelBakedNode = charMesh;
            } else {
              const tpl = this.pastryTemplates.get(tr.recipeId) || this.pastryTemplates.get('country_sourdough');
              if (tpl) {
                const clone = tpl.clone(true);
                clone.scale.setScalar(1.16);
                this.peelBakedNode = clone;
              }
            }
            if (this.peelBakedNode) this.peelPayloadAnchor.add(this.peelBakedNode);
            this.particles.emitSteamCurl(deckPos, 14);
            if (tr.glazed) this.particles.emitGlazeSparkle(deckPos, 16);
          }
          const t2 = (u - 0.22) / 0.34;
          const e2 = t2 * t2 * (3 - 2 * t2);
          this.peelNode.position.lerpVectors(ovenPeelPos, pullOutPos, e2);
          this.peelNode.position.y += Math.sin(e2 * Math.PI) * 0.09;
          this.peelNode.rotation.set(0, -0.34 * e2, 0);

          // Live trailing steam & golden butter sparkle off the hot golden bread as it exits the oven!
          tr.steamAccum += dt;
          if (tr.steamAccum > 0.08 && this.peelBakedNode) {
            tr.steamAccum = 0;
            this.peelBakedNode.getWorldPosition(this._tmpV3);
            this.particles.emitSteamCurl(this._tmpV3, 3);
            if (tr.glazed) this.particles.emitGlazeSparkle(this._tmpV3, 4);
          }
        } else {
          if (!tr.deposited) {
            tr.deposited = true;
            if (this.peelBakedNode) {
              this.peelBakedNode.getWorldPosition(tr.flightStartPos);
              this.peelPayloadAnchor.remove(this.peelBakedNode);
              this.peelBakedNode.position.copy(tr.flightStartPos);
              this.scene.add(this.peelBakedNode);
              tr.flightMesh = this.peelBakedNode;
              this.peelBakedNode = null;
              if (tr.burned) {
                tr.flightEndPos.set(-1.35, 0.55, 0.25);
              }
            }
          }
          const t3 = (u - 0.56) / 0.44;
          const e3 = t3 * t3 * (3 - 2 * t3);
          this.peelNode.position.lerpVectors(pullOutPos, this.peelRestPos, e3);
          this.peelNode.rotation.set(0, -0.34 * (1 - e3), 0);

          if (tr.flightMesh) {
            tr.flightMesh.position.lerpVectors(tr.flightStartPos, tr.flightEndPos, e3);
            tr.flightMesh.position.y += Math.sin(e3 * Math.PI) * (tr.burned ? 0.28 : 0.44);
            tr.flightMesh.rotation.y += dt * (tr.burned ? 6.5 : 3.2);
          }
        }

        if (u >= 1) {
          if (tr.flightMesh) {
            this.scene.remove(tr.flightMesh);
            tr.flightMesh = null;
          }
          if (tr.showcaseUid) {
            this.pendingShowcaseUids.delete(tr.showcaseUid);
            this.particles.emitSteamCurl(tr.flightEndPos, 10);
            if (tr.glazed) this.particles.emitGlazeSparkle(tr.flightEndPos, 14);
          }
          this.peelNode.position.copy(this.peelRestPos);
          this.peelNode.rotation.set(0, 0, 0);
          this.peelTransfer = null;
        }
      }
    }

    // 6. Animate Butter-Glaze Sprayer sweep
    if (this.glazeSprayerNode && this.glazeSweepTimer > 0) {
      this.glazeSweepTimer = Math.max(0, this.glazeSweepTimer - dt);
      this.glazeSprayerNode.rotation.y = Math.sin(this.glazeSweepTimer * 12) * 0.26;
    }

    // 7. Animate 3D Pastry-to-Ribbon-Box Flights & Box Lid Snap -> Delivery Window Slide!
    for (let i = this.activeFlights.length - 1; i >= 0; i--) {
      const fl = this.activeFlights[i];
      fl.age += dt;
      const t = Math.min(1, fl.age / fl.duration);
      const pos = fl.startPos.clone().lerp(fl.boxPos, t);
      pos.y += Math.sin(t * Math.PI) * 0.62;
      fl.pastryMesh.position.copy(pos);
      fl.pastryMesh.rotation.y += dt * 7.0;

      if (t >= 1) {
        this.scene.remove(fl.pastryMesh);
        this.wrapBoxSlideTimer = 0.85;
        this.wrapBoxLidPivot.rotation.x = 0; // Snap lid closed!
        this.wrapBoxRibbon.visible = true; // Pop golden satin ribbon bow!
        this.triggerOrderConfetti(fl.isVan);
        if (fl.vanDepart) {
          this.vanDepartTimer = 1.65;
        }
        this.activeFlights.splice(i, 1);
      }
    }

    if (this.wrapBoxSlideTimer > 0) {
      this.wrapBoxSlideTimer = Math.max(0, this.wrapBoxSlideTimer - dt);
      const prog = 1 - this.wrapBoxSlideTimer / 0.85;
      // Slide wrapped ribbon box smoothly toward pass-through window, then reset open!
      const slideX = Math.sin(Math.min(1, prog * 1.35) * Math.PI) * 0.72;
      this.wrapBoxGroup.position.set(this.wrapBoxRestPos.x + slideX, this.wrapBoxRestPos.y, this.wrapBoxRestPos.z - slideX * 0.35);
      if (this.wrapBoxSlideTimer === 0) {
        this.wrapBoxGroup.position.copy(this.wrapBoxRestPos);
        this.wrapBoxLidPivot.rotation.x = -1.65;
        this.wrapBoxRibbon.visible = false;
      }
    }

    // 8. Animate Vintage Artisan Delivery Van (flashes headlights & drives off when Van Order finishes!)
    if (this.deliveryVanNode) {
      if (this.vanDepartTimer > 0) {
        this.vanDepartTimer = Math.max(0, this.vanDepartTimer - dt);
        this.vanTargetZ = -3.8; // Roll forward down cobblestone street!
        const flash = Math.sin(this.elapsed * 26) > 0 ? 4.8 : 1.2;
        this.vanHeadlightMats.forEach((m) => (m.emissiveIntensity = flash));
        if (this.vanDepartTimer === 0) {
          this.deliveryVanNode.position.z = 4.4;
          this.vanTargetZ = this.vanPresent ? 0.58 : 4.2;
          this.vanHeadlightMats.forEach((m) => (m.emissiveIntensity = 1.2));
        }
      }
      this.deliveryVanNode.position.z = THREE.MathUtils.lerp(
        this.deliveryVanNode.position.z,
        this.vanTargetZ,
        Math.min(1, dt * 3.6)
      );
      if (this.vanPresent && this.vanDepartTimer <= 0) {
        this.deliveryVanNode.position.y = Math.sin(this.elapsed * 7.5) * 0.008;
      }
    }

    // 9. Squash-and-stretch pop animations on freshly stacked 3D showcase pastries
    for (let i = this.popAnims.length - 1; i >= 0; i--) {
      const anim = this.popAnims[i];
      anim.age += dt;
      const t = Math.min(1, anim.age / anim.duration);
      const ease = 1 - Math.pow(1 - t, 3) * Math.cos(t * Math.PI * 2.2);
      const squashY = 1 + Math.sin(t * Math.PI * 2) * 0.22 * (1 - t);
      const squashXZ = 1 / Math.sqrt(Math.max(0.5, squashY));
      anim.obj.scale.set(
        anim.baseScale * ease * squashXZ,
        anim.baseScale * ease * squashY,
        anim.baseScale * ease * squashXZ
      );
      if (t >= 1) {
        anim.obj.scale.setScalar(anim.baseScale);
        this.popAnims.splice(i, 1);
      }
    }

    // 10. Sunbeam glow pulse
    this.sunbeams.forEach((b, i) => {
      const m = b.material as THREE.MeshBasicMaterial;
      m.opacity = (this.rushActive ? 0.80 : 0.46) + Math.sin(this.elapsed * 1.4 + i) * 0.06;
    });

    this.particles.update(dt, this.elapsed, this.rushActive);
  }

  public dispose(): void {
    this.disposed = true;
    window.removeEventListener('resize', this.onResize);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    window.removeEventListener('blur', this.onPointerCancel);
    this.renderer.dispose();
  }
}
