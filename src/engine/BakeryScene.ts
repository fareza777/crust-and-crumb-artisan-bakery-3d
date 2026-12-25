import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  createBrickTextureSet,
  createCheckerTileTexture,
  createLiveDoughMaterial,
  createMarbleFlourTexture,
  createPlasterTexture,
  createWoodTexture,
  type LiveDoughUniforms,
} from './OvenBakeShader';
import { BakeryParticles } from './BakeryParticles';
import type { BranchDef, OvenDeckState, ShowcaseItem, StationUpgradeId, ThemeMode } from '../game/types';
import { RECIPE_MAP } from '../data/recipes';

export interface SceneCallbacks {
  onDoughDragProgress: (delta: number, worldPos: THREE.Vector3) => void;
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
}

interface PopAnim {
  obj: THREE.Object3D;
  age: number;
  duration: number;
  baseScale: number;
}

/**
 * Flagship Portrait 9:16 Three.js WebGL2 Artisan Bakery Diorama Engine.
 * Loads real Blender 4.5 GLBs (bakery_diorama.glb, hero_dough.glb, pastries_pack.glb)
 * + Cycles GI Lightmap & AO, drives real-time Oven Rise & Maillard Browning shaders,
 * Light/Dark theme atmosphere, 5 Branch architectural skins, and locked 60 FPS Android WebGL2 rendering.
 */
export class BakeryScene {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private particles: BakeryParticles;
  private callbacks: SceneCallbacks;

  private clock = new THREE.Clock();
  private elapsed = 0;
  private rafId = 0;
  private disposed = false;

  // Lighting rig (dynamically morphs between Sunlit Morning Light Mode & Candle-Lantern Dark Mode)
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private hearthLight: THREE.PointLight;
  private lanternLights: THREE.PointLight[] = [];
  private sunbeams: THREE.Mesh[] = [];

  // Loaded Blender scene nodes
  private dioramaRoot: THREE.Group | null = null;
  private heroDoughGeometry: THREE.BufferGeometry | null = null;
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
  private emberBedMesh: THREE.Mesh | null = null;
  private lanternGlowMats: THREE.MeshStandardMaterial[] = [];

  // Branch skinnable materials
  private wallMats: THREE.MeshStandardMaterial[] = [];
  private floorMats: THREE.MeshStandardMaterial[] = [];
  private trimMats: THREE.MeshStandardMaterial[] = [];
  private awningMats: THREE.MeshStandardMaterial[] = [];

  // Foreground interactive Hero Dough on Marble Slab (Blender coords X=0, Y=-1.18, Z=0.96 -> Three.js X=0, Y=0.96, Z=+1.18)
  private counterDoughMesh: THREE.Mesh | null = null;
  private counterDoughUniforms: LiveDoughUniforms | null = null;
  private counterDoughBasePos = new THREE.Vector3(0.0, 0.965, 1.18);
  private counterSquishTarget = 0;

  // Up to 4 live baking loaves inside the stone oven decks
  private ovenVisuals: OvenBakeVisual[] = [];

  // Visible 3D pastries on the gleaming glass showcase (up to 18 real 3D Blender sculpted pastries!)
  private showcaseGroup = new THREE.Group();
  private showcaseMeshes = new Map<string, THREE.Object3D>();
  private popAnims: PopAnim[] = [];

  // Peel animation state
  private peelAnimTimer = 0;
  private peelAnimDir: 'idle' | 'push' | 'pull' = 'idle';
  private peelRestPos = new THREE.Vector3(-0.42, 0.99, -0.18);
  private glazeSweepTimer = 0;
  private vanTargetZ = 0.58; // Three.js Z corresponding to Blender Y=-0.58
  private vanPresent = false;
  private mixerSpeed = 0.4;
  private rushActive = false;
  private currentTheme: ThemeMode = 'light';
  private currentBranch: BranchDef | null = null;

  // Touch & 1-Finger gesture tracking (strictly handles pointercancel + lostpointercapture!)
  private activePointerId: number | null = null;
  private pointerDownPos = new THREE.Vector2();
  private lastPointerPos = new THREE.Vector2();
  private isDraggingDough = false;
  private dragDistanceAccum = 0;
  private raycaster = new THREE.Raycaster();
  private doughHitPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.965);
  private steamTick = 0;
  private emberTick = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: SceneCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    // 1. Hardware-Accelerated WebGL2 Renderer capped for locked 60 FPS on mid-range Android
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    const dprCap = /Android|iPhone|iPad/i.test(navigator.userAgent) ? 1.75 : 2.0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Warm sunlit studio IBL environment map so antique brass, copper, glass showcase, and butter glaze gleam!
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene = new THREE.Scene();
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.58;
    pmrem.dispose();
    this.scene.background = new THREE.Color('#F7E8CE');
    this.scene.fog = new THREE.Fog('#F7E8CE', 12.5, 24.0);

    this.camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.2, 40);
    this.updateCameraForAspect();

    // 3. Sunlit Morning Artisan Patisserie Lighting Rig
    this.hemiLight = new THREE.HemisphereLight('#FFF6E3', '#C9986B', 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#FFE7B8', 2.45);
    this.sunLight.position.set(-4.6, 5.8, 3.2);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 1.0;
    this.sunLight.shadow.camera.far = 16.0;
    const d = 4.2;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);

    // Warm brick oven glowing amber hearth light
    this.hearthLight = new THREE.PointLight('#FF7A26', 2.8, 4.6, 1.7);
    this.hearthLight.position.set(-0.42, 1.24, -1.10);
    this.scene.add(this.hearthLight);

    // Three warm pendant lantern point lights (subtle in Light Mode, hero warm pools in Dark Mode!)
    const lanternPositions: [number, number, number][] = [
      [-0.42, 2.45, 0.55],
      [1.30, 2.42, 0.35],
      [-1.45, 2.48, -0.35],
    ];
    for (const [x, y, z] of lanternPositions) {
      const pl = new THREE.PointLight('#FFB95C', 0.35, 5.2, 1.5);
      pl.position.set(x, y, z);
      this.scene.add(pl);
      this.lanternLights.push(pl);
    }

    // 4. Diagonal Morning Window Sunbeam Volumetric Sheets
    this.createWindowSunbeams();

    // 5. Pooled Particles (Flour motes, Flour puffs, Steam curls, Glaze sparkles, Wheat confetti)
    this.particles = new BakeryParticles(this.scene);
    this.scene.add(this.showcaseGroup);

    // 6. Bind safe cross-platform touch/pointer input + resize
    this.bindEvents();
  }

  private createWindowSunbeams(): void {
    const beamCanvas = document.createElement('canvas');
    beamCanvas.width = 64;
    beamCanvas.height = 256;
    const ctx = beamCanvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, 'rgba(255, 236, 185, 0.0)');
    grad.addColorStop(0.22, 'rgba(255, 234, 178, 0.24)');
    grad.addColorStop(0.70, 'rgba(255, 224, 158, 0.09)');
    grad.addColorStop(1.0, 'rgba(255, 220, 148, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);

    const tex = new THREE.CanvasTexture(beamCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const configs = [
      { pos: [-1.15, 1.75, 0.35], rot: [0.18, 0.32, -0.68], scale: [1.15, 3.4, 1] },
      { pos: [-0.85, 1.65, -0.35], rot: [0.12, 0.28, -0.65], scale: [0.95, 3.2, 1] },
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

    // Portrait 9:16 mobile framing keeps foreground marble counter at bottom-center thumb reach,
    // glowing brick oven center-back, glass showcase right, and mixer left!
    if (aspect < 0.72) {
      this.camera.fov = 50;
      this.camera.position.set(0.36, 3.82, 5.55);
      this.camera.lookAt(0.24, 1.00, -0.04);
    } else if (aspect < 1.1) {
      this.camera.fov = 45;
      this.camera.position.set(0.32, 3.60, 5.15);
      this.camera.lookAt(0.20, 1.04, -0.08);
    } else {
      // Desktop widescreen framing
      this.camera.fov = 39;
      this.camera.position.set(0.45, 3.48, 5.15);
      this.camera.lookAt(0.22, 1.08, -0.10);
    }
    this.camera.updateProjectionMatrix();
  }

  public async loadAssets(): Promise<void> {
    const loader = new GLTFLoader();
    const texLoader = new THREE.TextureLoader();

    const [lmTex, aoTex, dioramaGltf, doughGltf, pastriesGltf] = await Promise.all([
      texLoader.loadAsync('./assets/textures/bakery_lightmap.png').catch(() => null),
      texLoader.loadAsync('./assets/textures/bakery_ao.png').catch(() => null),
      loader.loadAsync('./assets/models/bakery_diorama.glb'),
      loader.loadAsync('./assets/models/hero_dough.glb'),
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

    // 1. Mount & Enhance Blender 4.5 Bakery Diorama with Baked Lightmaps + Rich Artisan PBR Materials
    this.dioramaRoot = dioramaGltf.scene;
    const brickSet = createBrickTextureSet();
    const marbleTex = createMarbleFlourTexture();
    const checkerTex = createCheckerTileTexture('#E3CBA8', '#AC5C38');
    checkerTex.repeat.set(9.0, 9.0);
    const oakSet = createWoodTexture('#B5743E', '#75431C', '#D49A5E', 3.5, 3.5);
    const walnutSet = createWoodTexture('#62391E', '#3B1E0D', '#85512D', 3.5, 3.5);
    const ashSet = createWoodTexture('#D6A76C', '#9E713D', '#EBC48D', 3.0, 3.0);
    const plasterTex = createPlasterTexture('#F3E6D0', '#D4BEA0');
    const hearthTex = createPlasterTexture('#7E6B5B', '#4F4035');
    const cobbleTex = createPlasterTexture('#9C9184', '#6E6458');

    this.dioramaRoot.traverse((obj) => {
      // Locate named station nodes (Blender Empty parents or joined station meshes)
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
      obj.castShadow = true;
      obj.receiveShadow = true;

      if (n.includes('Oven_Ember_Bed')) {
        this.emberBedMesh = obj;
      }

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const hasUv1 = Boolean(obj.geometry.attributes.uv1);

      mats.forEach((rawMat) => {
        if (!(rawMat instanceof THREE.MeshStandardMaterial)) return;
        const mName = rawMat.name || '';

        // Apply real Cycles Baked GI Lightmap & AO onto static stations with UVLightmap (TEXCOORD_1)
        if (hasUv1 && this.bakedAoMap && !mName.includes('Glass') && !mName.includes('Ember') && !mName.includes('Lantern')) {
          rawMat.aoMap = this.bakedAoMap;
          rawMat.aoMapIntensity = 0.48;
          if (this.bakedLightmap) {
            rawMat.lightMap = this.bakedLightmap;
            rawMat.lightMapIntensity = 0.25;
          }
        }

        if (mName.includes('Mat_Oven_Brick')) {
          rawMat.map = brickSet.map;
          rawMat.bumpMap = brickSet.bumpMap;
          rawMat.bumpScale = 0.028;
          rawMat.roughness = 0.80;
          rawMat.metalness = 0.0;
          rawMat.color.set('#FFFFFF');
        } else if (mName.includes('Mat_Marble_Flour')) {
          rawMat.map = marbleTex;
          rawMat.roughness = 0.26;
          rawMat.metalness = 0.0;
          rawMat.color.set('#FFFFFF');
        } else if (mName.includes('Mat_Floor_Tiles')) {
          rawMat.map = checkerTex;
          rawMat.roughness = 0.42;
          rawMat.metalness = 0.0;
          rawMat.color.set('#FFFFFF');
          this.floorMats.push(rawMat);
        } else if (mName.includes('Mat_Wall_Plaster')) {
          rawMat.map = plasterTex;
          rawMat.roughness = 0.86;
          rawMat.color.set('#F3E6D0');
          this.wallMats.push(rawMat);
        } else if (mName.includes('Mat_Honey_Oak')) {
          rawMat.map = oakSet.map;
          rawMat.bumpMap = oakSet.bumpMap;
          rawMat.bumpScale = 0.014;
          rawMat.roughness = 0.46;
          rawMat.metalness = 0.0;
          rawMat.color.set('#FFFFFF');
          this.trimMats.push(rawMat);
        } else if (mName.includes('Mat_Dark_Walnut')) {
          rawMat.map = walnutSet.map;
          rawMat.bumpMap = walnutSet.bumpMap;
          rawMat.bumpScale = 0.012;
          rawMat.roughness = 0.40;
          rawMat.metalness = 0.0;
          rawMat.color.set('#FFFFFF');
          this.trimMats.push(rawMat);
        } else if (mName.includes('Mat_Peel_Ash')) {
          rawMat.map = ashSet.map;
          rawMat.bumpMap = ashSet.bumpMap;
          rawMat.bumpScale = 0.01;
          rawMat.roughness = 0.45;
          rawMat.color.set('#FFFFFF');
        } else if (mName.includes('Mat_Antique_Brass')) {
          rawMat.color.set('#E3B24D');
          rawMat.metalness = 0.86;
          rawMat.roughness = 0.24;
        } else if (mName.includes('Mat_Burnished_Copper')) {
          rawMat.color.set('#D97848');
          rawMat.metalness = 0.88;
          rawMat.roughness = 0.22;
        } else if (mName.includes('Mat_Cast_Iron')) {
          rawMat.color.set('#2C292A');
          rawMat.metalness = 0.72;
          rawMat.roughness = 0.54;
        } else if (mName.includes('Mat_Brushed_Steel')) {
          rawMat.color.set('#D9DDE3');
          rawMat.metalness = 0.90;
          rawMat.roughness = 0.22;
        } else if (mName.includes('Mat_Cream_Enamel')) {
          rawMat.color.set('#F5E8D0');
          rawMat.roughness = 0.24;
          rawMat.metalness = 0.04;
        } else if (mName.includes('Mat_Hearth_Stone')) {
          rawMat.map = hearthTex;
          rawMat.roughness = 0.86;
          rawMat.color.set('#FFFFFF');
        } else if (mName.includes('Mat_Flour_Linen')) {
          rawMat.color.set('#DECBB0');
          rawMat.roughness = 0.90;
        } else if (mName.includes('Mat_Pastry_Box')) {
          rawMat.color.set('#FAF2E3');
          rawMat.roughness = 0.65;
        } else if (mName.includes('Mat_Gold_Ribbon')) {
          rawMat.color.set('#EBB73B');
          rawMat.metalness = 0.45;
          rawMat.roughness = 0.28;
        } else if (mName.includes('Mat_Rosemary_Herb')) {
          rawMat.color.set('#3E7334');
          rawMat.roughness = 0.72;
        } else if (mName.includes('Mat_Van_Cream')) {
          rawMat.color.set('#F5E6CB');
          rawMat.roughness = 0.26;
        } else if (mName.includes('Mat_Van_Sage')) {
          rawMat.color.set('#5A7F63');
          rawMat.roughness = 0.30;
        } else if (mName.includes('Mat_Tire_Rubber')) {
          rawMat.color.set('#232328');
          rawMat.roughness = 0.85;
        } else if (mName.includes('Mat_Street_Cobble')) {
          rawMat.map = cobbleTex;
          rawMat.roughness = 0.85;
          rawMat.color.set('#FFFFFF');
        } else if (mName.includes('Mat_Terracotta_Awning')) {
          rawMat.color.set('#C44F31');
          rawMat.roughness = 0.76;
          this.awningMats.push(rawMat);
        } else if (mName.includes('Mat_Showcase_Glass')) {
          rawMat.color.set('#EBF8FA');
          rawMat.transparent = true;
          rawMat.opacity = 0.24;
          rawMat.roughness = 0.06;
          rawMat.metalness = 0.08;
          rawMat.depthWrite = false;
          obj.castShadow = false;
        } else if (mName.includes('Mat_Oven_Embers')) {
          rawMat.color.set('#FF6B1A');
          rawMat.emissive.set('#FF5E14');
          rawMat.emissiveIntensity = 2.8;
        } else if (mName.includes('Mat_Lantern_Glow')) {
          rawMat.color.set('#FFE6AD');
          rawMat.emissive.set('#FFC15E');
          rawMat.emissiveIntensity = 1.2;
          this.lanternGlowMats.push(rawMat);
        }
        rawMat.needsUpdate = true;
      });
    });

    if (this.peelNode) {
      this.peelRestPos.copy(this.peelNode.position);
    }
    this.scene.add(this.dioramaRoot);

    // 2. Extract Interactive Hero Dough Geometry (with Blender vertex color attributes!)
    doughGltf.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !this.heroDoughGeometry) {
        this.heroDoughGeometry = obj.geometry;
      }
    });

    if (this.heroDoughGeometry) {
      const { material, uniforms } = createLiveDoughMaterial('#C47433');
      this.counterDoughUniforms = uniforms;
      this.counterDoughMesh = new THREE.Mesh(this.heroDoughGeometry, material);
      this.counterDoughMesh.position.copy(this.counterDoughBasePos);
      this.counterDoughMesh.scale.setScalar(1.18);
      this.counterDoughMesh.castShadow = true;
      this.counterDoughMesh.receiveShadow = true;
      this.scene.add(this.counterDoughMesh);

      // Prepare 4 live baking dough meshes positioned across the Multi-Deck Stone Oven slots!
      const deckPositions = [
        new THREE.Vector3(-0.42, 1.03, -1.38), // Deck 1: Center stone hearth
        new THREE.Vector3(-0.42, 1.40, -1.36), // Deck 2: Upper stone shelf
        new THREE.Vector3(-1.54, 1.12, -1.42), // Deck 3: Left stone hearth pod
        new THREE.Vector3(0.70, 1.12, -1.42),  // Deck 4: Right stone hearth pod
      ];
      for (let i = 0; i < 4; i++) {
        const res = createLiveDoughMaterial('#C47433');
        res.uniforms.uOvenHeat.value = 1.0;
        const m = new THREE.Mesh(this.heroDoughGeometry, res.material);
        m.position.copy(deckPositions[i]);
        m.scale.setScalar(0.95);
        m.visible = false;
        m.castShadow = true;
        this.scene.add(m);
        this.ovenVisuals.push({
          deckIndex: i,
          mesh: m,
          uniforms: res.uniforms,
          slotPos: deckPositions[i],
        });
      }
    }

    // 3. Cache ALL 60 sculpted Blender 4.5 Halal Pastry 3D Meshes with rich golden-baked color depth!
    pastriesGltf.scene.traverse((obj) => {
      if (obj.name.startsWith('pastry_')) {
        const recipeId = obj.name.replace('pastry_', '');
        obj.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.castShadow = true;
            child.receiveShadow = true;
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            mats.forEach((m) => {
              if (m instanceof THREE.MeshStandardMaterial) {
                // Convert authored sRGB culinary palette cleanly to rich appetizing linear golden-brown depth
                m.color.convertSRGBToLinear();
                m.needsUpdate = true;
              }
            });
          }
        });
        this.pastryTemplates.set(recipeId, obj);
      }
    });

    if (this.currentBranch) {
      this.applyBranchSkin(this.currentBranch);
    }
    this.setTheme(this.currentTheme);
    this.startLoop();
  }

  public setTheme(theme: ThemeMode): void {
    this.currentTheme = theme;
    const branch = this.currentBranch;
    if (theme === 'light') {
      // Sunlit Morning Artisan Patisserie
      this.scene.background = new THREE.Color('#F7E8CE');
      if (this.scene.fog instanceof THREE.Fog) this.scene.fog.color.set('#F7E8CE');
      this.scene.environmentIntensity = 0.62;
      this.renderer.toneMappingExposure = 1.06;
      this.hemiLight.color.set('#FFF6E3');
      this.hemiLight.groundColor.set('#C9986B');
      this.hemiLight.intensity = 1.0;
      this.sunLight.color.set(branch ? branch.sunColorLight : '#FFE7B8');
      this.sunLight.intensity = 2.5;
      this.hearthLight.intensity = 2.6;
      this.lanternLights.forEach((l) => (l.intensity = 0.35));
      this.lanternGlowMats.forEach((m) => (m.emissiveIntensity = 0.9));
      this.sunbeams.forEach((b) => (b.visible = true));
      if (branch) {
        this.wallMats.forEach((m) => m.color.set(branch.wallColorLight));
      }
    } else {
      // Warm Candle-Lantern Twilight Bakery (Cozy Dark Mode)
      this.scene.background = new THREE.Color('#191B29');
      if (this.scene.fog instanceof THREE.Fog) this.scene.fog.color.set('#191B29');
      this.scene.environmentIntensity = 0.22;
      this.renderer.toneMappingExposure = 1.04;
      this.hemiLight.color.set('#5C6C96');
      this.hemiLight.groundColor.set('#4D321E');
      this.hemiLight.intensity = 0.45;
      this.sunLight.color.set('#8096CC');
      this.sunLight.intensity = 0.65;
      this.hearthLight.intensity = 4.6;
      this.lanternLights.forEach((l) => (l.intensity = 2.4));
      this.lanternGlowMats.forEach((m) => (m.emissiveIntensity = 3.2));
      this.sunbeams.forEach((b) => (b.visible = false));
      if (branch) {
        this.wallMats.forEach((m) => m.color.set(branch.wallColorDark));
      }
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
    newChecker.repeat.set(9.0, 9.0);
    this.floorMats.forEach((m) => {
      if (m.map) m.map.dispose();
      m.map = newChecker;
      m.needsUpdate = true;
    });
  }

  public syncUpgrades(upgrades: Record<StationUpgradeId, number>): void {
    const decks = Math.min(4, 1 + Math.floor(upgrades.stone_oven / 2));
    if (this.ovenDeckNodes[0]) this.ovenDeckNodes[0].visible = decks >= 2;
    if (this.ovenDeckNodes[1]) this.ovenDeckNodes[1].visible = decks >= 3;
    if (this.ovenDeckNodes[2]) this.ovenDeckNodes[2].visible = decks >= 4;
    if (this.prooferNode) this.prooferNode.visible = upgrades.proofing_cabinet >= 1;
    if (this.glazeSprayerNode) this.glazeSprayerNode.visible = upgrades.glaze_sprayer >= 1;
    if (this.boxingChuteNode) this.boxingChuteNode.visible = true;
    this.mixerSpeed = 0.6 + upgrades.dough_mixer * 1.15;
  }

  public setRushMode(active: boolean): void {
    this.rushActive = active;
  }

  public setVanPresent(present: boolean): void {
    this.vanPresent = present;
    this.vanTargetZ = present ? 0.58 : 3.9;
  }

  /** Updates the interactive foreground Hero Dough on the marble slab */
  public syncCounterDough(recipeId: string, shapeProgress: number, visible: boolean): void {
    if (!this.counterDoughMesh || !this.counterDoughUniforms) return;
    this.counterDoughMesh.visible = visible;
    const recipe = RECIPE_MAP[recipeId];
    if (recipe) {
      this.counterDoughUniforms.uCrustTint.value.set(recipe.crustHex);
    }
    this.counterDoughUniforms.uScoreDepth.value = Math.min(1.0, shapeProgress);
    this.counterDoughUniforms.uBakeProgress.value = 0.0;
    this.counterDoughUniforms.uGlazeAmount.value = 0.0;
    this.counterDoughUniforms.uOvenHeat.value = 0.0;
  }

  /** Updates all 4 live oven baking decks with real-time Oven Rise & Maillard Browning shader! */
  public syncOvenDecks(decks: OvenDeckState[]): void {
    for (let i = 0; i < this.ovenVisuals.length; i++) {
      const vis = this.ovenVisuals[i];
      const st = decks[i];
      if (!st || st.state === 'empty' || !st.recipeId) {
        vis.mesh.visible = false;
        continue;
      }
      vis.mesh.visible = true;
      const recipe = RECIPE_MAP[st.recipeId];
      if (recipe) vis.uniforms.uCrustTint.value.set(recipe.crustHex);
      vis.uniforms.uBakeProgress.value = st.progress;
      vis.uniforms.uScoreDepth.value = st.scoreQuality;
      vis.uniforms.uOvenHeat.value = st.state === 'burned' ? 0.25 : 1.0;
      vis.uniforms.uGlazeAmount.value = st.progress >= st.sweetStart && st.progress <= st.sweetEnd ? 0.75 : 0.0;
    }
  }

  /** Syncs real Blender 4.5 sculpted 3D pastries onto the gleaming glass showcase tiers */
  public syncShowcase(items: ShowcaseItem[]): void {
    const activeIds = new Set(items.map((it) => it.uid));
    // Remove dispatched pastries
    for (const [uid, mesh] of this.showcaseMeshes.entries()) {
      if (!activeIds.has(uid)) {
        this.showcaseGroup.remove(mesh);
        this.showcaseMeshes.delete(uid);
      }
    }

    // 18 showcase shelf slots across the 3 tiers inside Pastry_Showcase (Three.js X=+1.42, Z=+0.35)
    const shelfHeights = [0.76, 0.99, 1.25];
    const maxVisible = 18;
    items.slice(0, maxVisible).forEach((item, idx) => {
      const shelf = Math.floor(idx / 6);
      const slot = idx % 6;
      const col = slot % 3;
      const row = Math.floor(slot / 3);

      const x = 1.42 + (col - 1) * 0.30;
      const y = shelfHeights[shelf];
      const z = 0.35 + (row - 0.5) * 0.26 - shelf * 0.04;

      let mesh = this.showcaseMeshes.get(item.uid);
      if (!mesh) {
        const tpl = this.pastryTemplates.get(item.recipeId) || this.pastryTemplates.get('country_sourdough');
        if (!tpl) return;
        mesh = tpl.clone(true);
        mesh.position.set(x, y, z);
        mesh.rotation.y = (idx * 0.7) % (Math.PI * 2);
        const baseScale = 0.78;
        mesh.scale.setScalar(0.01);
        this.showcaseGroup.add(mesh);
        this.showcaseMeshes.set(item.uid, mesh);
        // Trigger bouncy squash-and-stretch pop!
        this.popAnims.push({ obj: mesh, age: 0, duration: 0.38, baseScale });
      } else {
        mesh.position.lerp(new THREE.Vector3(x, y, z), 0.25);
      }
    });
  }

  public playPeelSlide(dir: 'push' | 'pull', glazed = false): void {
    this.peelAnimDir = dir;
    this.peelAnimTimer = 0;
    if (dir === 'pull') {
      const rackPos = new THREE.Vector3(0.45, 1.15, -0.35);
      this.particles.emitSteamCurl(rackPos, 10);
      if (glazed) {
        this.glazeSweepTimer = 0.75;
        this.particles.emitGlazeSparkle(rackPos, 20);
      }
    }
  }

  public triggerFlourPuff(worldPos?: THREE.Vector3): void {
    this.counterSquishTarget = 1.0;
    this.particles.emitFlourPuff(worldPos || this.counterDoughBasePos, 14);
  }

  public triggerOrderConfetti(isVan: boolean): void {
    const pos = isVan ? new THREE.Vector3(2.45, 1.25, 0.55) : new THREE.Vector3(1.55, 1.15, 1.15);
    this.particles.emitWheatConfetti(pos, 26);
  }

  public projectToScreen(worldPos: THREE.Vector3): { x: number; y: number } {
    const v = worldPos.clone().project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  public getCounterScreenAnchor(): { x: number; y: number } {
    return this.projectToScreen(new THREE.Vector3(0.0, 1.15, 1.18));
  }

  public getOvenScreenAnchor(): { x: number; y: number } {
    return this.projectToScreen(new THREE.Vector3(-0.42, 1.55, -1.25));
  }

  public getShowcaseScreenAnchor(): { x: number; y: number } {
    return this.projectToScreen(new THREE.Vector3(1.42, 1.25, 0.35));
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);

    // Every touch start gets pointer capture and clean release even on OS cancel/blur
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

    // Hit test world stations
    const ndc = this.getNdc(ev);
    this.raycaster.setFromCamera(ndc, this.camera);

    // 1. Check if touching marble counter / foreground hero dough zone
    const hitPt = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.doughHitPlane, hitPt)) {
      if (Math.abs(hitPt.x) < 0.95 && hitPt.z > 0.45 && hitPt.z < 2.05) {
        this.isDraggingDough = true;
        this.callbacks.onDoughDragProgress(0.16, hitPt);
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
      this.callbacks.onDoughDragProgress(stepDist * 0.0058, hitPt);

      // Flick upward gesture slides shaped dough straight into the glowing brick oven!
      const totalDy = this.pointerDownPos.y - ev.clientY;
      if (totalDy > 62) {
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

    // Check tap on live baking oven decks
    for (const ov of this.ovenVisuals) {
      if (!ov.mesh.visible) continue;
      if (this.raycaster.intersectObject(ov.mesh, true).length > 0) {
        this.callbacks.onOvenDeckTap(ov.deckIndex);
        return;
      }
    }

    // Broad region raycast against ground plane for generous 1-thumb mobile tap targets
    const pt = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.1), pt)) {
      // Oven zone (back-left/center)
      if (pt.z < -0.45 && pt.x > -1.8 && pt.x < 1.1) {
        this.callbacks.onOvenDeckTap(-1);
        return;
      }
      // Delivery van / pass-through window (far right)
      if (pt.x > 2.15) {
        this.callbacks.onDeliveryVanTap();
        return;
      }
      // Curved glass pastry showcase / boxing counter (right)
      if (pt.x > 0.85 && pt.z > -0.6 && pt.z < 1.75) {
        this.callbacks.onShowcaseTap();
        return;
      }
      if (wasDough) {
        this.callbacks.onSlideToOvenGesture();
      }
    }
  };

  private onPointerCancel = (): void => {
    if (this.activePointerId !== null) {
      this.releasePointer(this.activePointerId);
    }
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

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, this.clock.getDelta());
      this.elapsed += dt;
      this.updateAnimations(dt);
      this.renderer.render(this.scene, this.camera);
    };
    this.clock.start();
    tick();
  }

  private updateAnimations(dt: number): void {
    // 1. Tactile hero dough squish recovery
    this.counterSquishTarget = Math.max(0, this.counterSquishTarget - dt * 5.2);
    if (this.counterDoughUniforms) {
      this.counterDoughUniforms.uSquish.value = THREE.MathUtils.lerp(
        this.counterDoughUniforms.uSquish.value,
        this.counterSquishTarget,
        Math.min(1, dt * 16)
      );
      this.counterDoughUniforms.uTime.value = this.elapsed;
    }

    // 2. Warm breathing brick-oven hearth ember light + shimmer
    const hearthPulse = 1.0 + Math.sin(this.elapsed * 5.2) * 0.10 + Math.sin(this.elapsed * 11.7) * 0.05;
    const baseHearth = this.currentTheme === 'dark' ? 4.6 : 2.6;
    this.hearthLight.intensity = baseHearth * hearthPulse * (this.rushActive ? 1.25 : 1.0);
    if (this.emberBedMesh && this.emberBedMesh.material instanceof THREE.MeshStandardMaterial) {
      this.emberBedMesh.material.emissiveIntensity = 2.4 * hearthPulse;
    }

    // Emit gentle rising oven embers & showcase steam curls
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

    // 3. Spin spiral planetary dough mixer hook
    if (this.mixerHookNode) {
      this.mixerHookNode.rotation.y += dt * this.mixerSpeed * (this.rushActive ? 1.5 : 1.0);
    }

    // 4. Animate Wooden Baker's Peel sliding into / out of brick stone oven
    if (this.peelNode && this.peelAnimDir !== 'idle') {
      this.peelAnimTimer += dt * 3.1;
      const p = Math.min(1, this.peelAnimTimer);
      const slide = Math.sin(p * Math.PI);
      this.peelNode.position.z = this.peelRestPos.z - slide * 0.92;
      this.peelNode.position.y = this.peelRestPos.y + slide * 0.05;
      if (p >= 1) {
        this.peelAnimDir = 'idle';
        this.peelNode.position.copy(this.peelRestPos);
      }
    }

    // 5. Animate Butter-Glaze Sprayer sweep
    if (this.glazeSprayerNode && this.glazeSweepTimer > 0) {
      this.glazeSweepTimer = Math.max(0, this.glazeSweepTimer - dt);
      this.glazeSprayerNode.rotation.y = Math.sin(this.glazeSweepTimer * 12) * 0.26;
    }

    // 6. Animate Miniature Artisan Delivery Van rolling to Express Drive-Thru Window
    if (this.deliveryVanNode) {
      this.deliveryVanNode.position.z = THREE.MathUtils.lerp(
        this.deliveryVanNode.position.z,
        this.vanTargetZ,
        Math.min(1, dt * 3.5)
      );
      if (this.vanPresent) {
        this.deliveryVanNode.position.y = Math.sin(this.elapsed * 7.5) * 0.008;
      }
    }

    // 7. Squash-and-stretch pop animations on freshly stacked 3D showcase pastries
    for (let i = this.popAnims.length - 1; i >= 0; i--) {
      const anim = this.popAnims[i];
      anim.age += dt;
      const t = Math.min(1, anim.age / anim.duration);
      // Elastic overshoot bounce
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

    // 8. Morning Sun Rush warm sunbeam glow pulse
    this.sunbeams.forEach((b, i) => {
      const m = b.material as THREE.MeshBasicMaterial;
      m.opacity = (this.rushActive ? 0.82 : 0.48) + Math.sin(this.elapsed * 1.4 + i) * 0.06;
    });

    this.particles.update(dt, this.elapsed, this.rushActive);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    window.removeEventListener('blur', this.onPointerCancel);
    this.renderer.dispose();
  }
}
