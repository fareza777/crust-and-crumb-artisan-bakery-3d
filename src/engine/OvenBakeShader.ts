import * as THREE from 'three';

export interface LiveDoughUniforms {
  uBakeProgress: { value: number };
  uScoreDepth: { value: number };
  uGlazeAmount: { value: number };
  uSteamCrust: { value: number };
  uOvenHeat: { value: number };
  uSquish: { value: number };
  uCrustTint: { value: THREE.Color };
  uAccentTint: { value: THREE.Color };
  uTime: { value: number };
}

/**
 * Studio-Grade Tactile Oven Rise & Maillard Browning Shader (Mobile 60 FPS + Anti-Aliased!).
 * Uses MeshPhongMaterial with warm Fresnel crust rim shading, crisp organic flour speckling,
 * deep caramelized slash creases, and glossy butter-glaze highlights!
 */
export function createLiveDoughMaterial(crustHex = '#C47433', accentHex = '#F5E7C6'): {
  material: THREE.MeshPhongMaterial;
  uniforms: LiveDoughUniforms;
} {
  const uniforms: LiveDoughUniforms = {
    uBakeProgress: { value: 0.0 },
    uScoreDepth: { value: 0.0 },
    uGlazeAmount: { value: 0.0 },
    uSteamCrust: { value: 0.0 },
    uOvenHeat: { value: 0.0 },
    uSquish: { value: 0.0 },
    uCrustTint: { value: new THREE.Color(crustHex) },
    uAccentTint: { value: new THREE.Color(accentHex) },
    uTime: { value: 0.0 },
  };

  const material = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    specular: new THREE.Color('#FFF2D2'),
    shininess: 26,
    vertexColors: true,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBakeProgress = uniforms.uBakeProgress;
    shader.uniforms.uScoreDepth = uniforms.uScoreDepth;
    shader.uniforms.uGlazeAmount = uniforms.uGlazeAmount;
    shader.uniforms.uSteamCrust = uniforms.uSteamCrust;
    shader.uniforms.uOvenHeat = uniforms.uOvenHeat;
    shader.uniforms.uSquish = uniforms.uSquish;
    shader.uniforms.uCrustTint = uniforms.uCrustTint;
    shader.uniforms.uAccentTint = uniforms.uAccentTint;
    shader.uniforms.uTime = uniforms.uTime;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uBakeProgress;
        uniform float uScoreDepth;
        uniform float uSquish;
        uniform float uSteamCrust;
        uniform float uTime;
        varying vec3 vDoughMeta;
        varying vec3 vLocalPos;
        varying vec3 vViewNorm;

        float evalArtisanSlashV(vec3 p) {
          float topMask = smoothstep(0.06, 0.135, p.y);
          float r = length(p.xz);
          float radial = 1.0 - smoothstep(0.08, 0.155, r);
          float d1 = abs(p.x + p.z) * 0.7071;
          float d2 = abs(p.x - p.z) * 0.7071;
          float s1 = 1.0 - smoothstep(0.008, 0.024, d1);
          float s2 = 1.0 - smoothstep(0.008, 0.024, d2);
          return max(s1, s2) * topMask * radial;
        }
        `
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float domeH = clamp(transformed.y / 0.165, 0.0, 1.0);
        float slashMask = evalArtisanSlashV(transformed);
        float flourShoulder = smoothstep(0.32, 0.92, domeH);
        vDoughMeta = vec3(domeH, slashMask, flourShoulder);

        // 1. Live Oven Spring Expansion (extra lift when Steam Vent triggered!)
        float risePhase = smoothstep(0.05, 0.92, uBakeProgress);
        float steamLift = 1.0 + uSteamCrust * 0.12;
        float swell = 1.0 + risePhase * 0.16;
        transformed.x *= swell;
        transformed.z *= swell;
        transformed.y *= (1.0 + risePhase * 0.34 * steamLift * (0.35 + 0.65 * domeH));

        // 2. Finger-Scored Cross Slashes open into Crisp Baker's Ears during baking
        float groove = slashMask * uScoreDepth;
        float earLift = smoothstep(0.32, 0.88, uBakeProgress) * uScoreDepth;
        transformed.y -= groove * (0.020 - earLift * 0.014);
        vec2 horiz = normalize(transformed.xz + vec2(0.0001));
        transformed.xz += horiz * (slashMask * earLift * 0.012);

        // 3. Tactile 1-Finger Knead / Roll Squash-and-Stretch
        float sq = uSquish;
        transformed.y *= (1.0 - sq * 0.22);
        transformed.xz *= (1.0 + sq * 0.15);

        // Micro organic bread-crust blistering
        float blister = sin(transformed.x * 46.0 + transformed.z * 40.0) * (0.0022 + uSteamCrust * 0.0018) * risePhase;
        transformed += objectNormal * blister;

        vLocalPos = transformed;
        vViewNorm = normalize(normalMatrix * objectNormal);
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uBakeProgress;
        uniform float uScoreDepth;
        uniform float uGlazeAmount;
        uniform float uSteamCrust;
        uniform float uOvenHeat;
        uniform vec3 uCrustTint;
        uniform vec3 uAccentTint;
        varying vec3 vDoughMeta;
        varying vec3 vLocalPos;
        varying vec3 vViewNorm;

        float fastDoughGrain(vec3 p) {
          float a = sin(p.x * 36.0 + p.z * 30.0) * cos(p.y * 33.0 - p.x * 21.0);
          float b = sin(p.z * 64.0 - p.x * 52.0 + p.y * 44.0);
          return clamp(0.5 + a * 0.30 + b * 0.22, 0.0, 1.0);
        }

        float evalArtisanSlashF(vec3 p) {
          float topMask = smoothstep(0.055, 0.125, p.y);
          float r = length(p.xz);
          float radial = 1.0 - smoothstep(0.085, 0.165, r);
          float d1 = abs(p.x + p.z) * 0.7071;
          float d2 = abs(p.x - p.z) * 0.7071;
          float s1 = 1.0 - smoothstep(0.007, 0.020, d1);
          float s2 = 1.0 - smoothstep(0.007, 0.020, d2);
          return max(s1, s2) * topMask * radial;
        }
        `
      )
      .replace(
        '#include <color_fragment>',
        `
        float domeH = vDoughMeta.r;
        float slashMask = evalArtisanSlashF(vLocalPos) * uScoreDepth;
        float flourShoulder = vDoughMeta.b;

        float grain = fastDoughGrain(vLocalPos);
        float fresnel = pow(1.0 - clamp(abs(vViewNorm.z), 0.0, 1.0), 2.2);

        // Warm Velvety Buttermilk Raw Dough -> Toasted Honey -> Deep Caramelized Artisan Golden-Brown Crust!
        vec3 colRawBase = vec3(0.84, 0.71, 0.53);
        vec3 colRawTop  = vec3(0.96, 0.89, 0.75);
        vec3 colRaw = mix(colRawBase, colRawTop, 0.28 + 0.72 * domeH) * (0.94 + grain * 0.11);
        vec3 colHoney = vec3(0.72, 0.38, 0.11);
        vec3 colGolden = mix(vec3(0.46, 0.20, 0.045), uCrustTint * 0.68, 0.50);
        vec3 colCharred = vec3(0.09, 0.045, 0.02);

        float crownHeat = clamp(uBakeProgress * (0.86 + 0.30 * domeH + (grain - 0.5) * 0.16), 0.0, 1.5);

        vec3 crustCol = mix(colRaw, colHoney, smoothstep(0.08, 0.48, crownHeat));
        crustCol = mix(crustCol, colGolden, smoothstep(0.46, 0.88, crownHeat));
        crustCol = mix(crustCol, colCharred, smoothstep(1.06, 1.38, crownHeat));

        // Crisp warm crease shadow inside finger-scored slashes -> warm golden crumb ear when baked!
        vec3 rawCreaseShadow = mix(vec3(0.54, 0.39, 0.25), uAccentTint, 0.28);
        vec3 innerCrumb = mix(rawCreaseShadow, vec3(0.92, 0.64, 0.24), smoothstep(0.28, 0.88, uBakeProgress));
        crustCol = mix(crustCol, innerCrumb, smoothstep(0.08, 0.54, slashMask));

        // Subtle sunlit flour-dusted shoulders & soft warm subsurface bounce
        float flourMask = flourShoulder * smoothstep(0.46, 0.84, grain) * (1.0 - smoothstep(0.80, 1.22, uBakeProgress));
        crustCol = mix(crustCol, vec3(0.98, 0.94, 0.84), flourMask * 0.34);
        crustCol += vec3(0.09, 0.06, 0.025) * fresnel * (1.0 - smoothstep(1.05, 1.35, uBakeProgress));

        diffuseColor.rgb = crustCol;
        `
      )
      .replace(
        '#include <specularmap_fragment>',
        `#include <specularmap_fragment>
        float bakeGloss = smoothstep(0.56, 0.98, uBakeProgress) * (1.0 - smoothstep(1.08, 1.30, uBakeProgress));
        specularStrength = clamp(0.14 + bakeGloss * 0.56 + uGlazeAmount * 0.45 + uSteamCrust * 0.24, 0.06, 1.0);
        `
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float rimGlow = uOvenHeat * (0.25 + 0.75 * (1.0 - vDoughMeta.r)) * 0.08;
        totalEmissiveRadiance += vec3(0.95, 0.38, 0.06) * rimGlow;
        `
      );
  };

  material.customProgramCacheKey = () => 'f7_live_oven_dough_phong_v6_symmetric_slash';
  return { material, uniforms };
}

/**
 * Anti-Aliased World-Space Firebrick Masonry Material (fwidth-filtered mortar -> ZERO brick shimmer!).
 * Warm fired terracotta clay variation, beveled mortar catchlight, and authentic wood-fire soot above arch!
 */
export function createTriplanarBrickMaterial(
  aoMap: THREE.Texture | null,
  lightMap: THREE.Texture | null
): THREE.MeshPhongMaterial {
  const mat = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    specular: new THREE.Color('#3D2212'),
    shininess: 14,
    aoMap: aoMap || undefined,
    aoMapIntensity: aoMap ? 0.64 : 0.0,
    lightMap: lightMap || undefined,
    lightMapIntensity: lightMap ? 0.32 : 0.0,
  });

  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBrickWorldPos;
        varying vec3 vBrickWorldNormal;
        `
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 wpBrick = modelMatrix * vec4(transformed, 1.0);
        vBrickWorldPos = wpBrick.xyz;
        vBrickWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBrickWorldPos;
        varying vec3 vBrickWorldNormal;

        float brickHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        vec3 evalBrickCourse(vec2 uv) {
          vec2 scaled = vec2(uv.x * 5.2, uv.y * 12.2);
          float row = floor(scaled.y);
          float shift = mod(row, 2.0) * 0.5;
          vec2 coord = vec2(scaled.x + shift, scaled.y);
          vec2 cell = floor(coord);
          vec2 f = fract(coord);

          // Screen-space derivative anti-aliasing eliminates thin mortar shimmer on curved arches!
          vec2 fw = max(vec2(0.068, 0.125), fwidth(coord) * 1.35);
          float bx = smoothstep(0.0, fw.x, f.x) * smoothstep(0.0, fw.x, 1.0 - f.x);
          float by = smoothstep(0.0, fw.y, f.y) * smoothstep(0.0, fw.y, 1.0 - f.y);
          float mask = bx * by;
          float shade = brickHash(cell);
          float bevel = mix(0.84, 1.15, smoothstep(0.14, 0.86, f.y));
          return vec3(mask, shade, bevel);
        }
        `
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 wn = abs(vBrickWorldNormal);
        vec2 brickUv = (wn.z >= wn.x && wn.z >= wn.y)
          ? vBrickWorldPos.xy
          : (wn.x >= wn.y ? vBrickWorldPos.zy : vBrickWorldPos.xz * vec2(1.0, 0.48));
        vec3 b = evalBrickCourse(brickUv);

        vec3 colClayLight = vec3(0.74, 0.32, 0.16);
        vec3 colClayDeep  = vec3(0.38, 0.15, 0.07);
        float clayGrain = 0.93 + 0.14 * fract(sin(dot(floor(brickUv * 42.0), vec2(41.1, 289.7))) * 43758.5);
        vec3 brickCol = mix(colClayDeep, colClayLight, b.y) * b.z * clayGrain;
        vec3 mortarCol = vec3(0.78, 0.70, 0.58) * (0.90 + 0.10 * b.y);
        vec3 finalCol = mix(mortarCol, brickCol, b.x);

        vec3 sootDelta = (vBrickWorldPos - vec3(-0.42, 1.66, -0.90)) / vec3(0.62, 0.34, 0.38);
        float soot = (1.0 - smoothstep(0.22, 1.18, length(sootDelta))) * 0.52;
        finalCol *= (1.0 - soot);

        diffuseColor.rgb = finalCol;
        `
      );
  };

  mat.customProgramCacheKey = () => 'f7_triplanar_oven_brick_phong_aa_v4';
  return mat;
}

/**
 * Custom Warm Artisan Patisserie PMREM Environment Map (used on desktop & 3D Turntable Viewer).
 */
export function createWarmBakeryEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#E8CCA4');

  const ceil = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFF0CC').multiplyScalar(1.35), side: THREE.DoubleSide })
  );
  ceil.position.set(0, 6, 0);
  ceil.rotation.x = Math.PI / 2;
  envScene.add(ceil);

  const winBox = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 5),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFE4AD').multiplyScalar(2.1), side: THREE.DoubleSide })
  );
  winBox.position.set(-7, 2.5, 1);
  winBox.rotation.y = Math.PI / 2;
  envScene.add(winBox);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#8A502D'), side: THREE.DoubleSide })
  );
  floor.position.set(0, -4, 0);
  floor.rotation.x = -Math.PI / 2;
  envScene.add(floor);

  const hearthPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 3),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#FF9340').multiplyScalar(1.4), side: THREE.DoubleSide })
  );
  hearthPanel.position.set(-1, 1.5, -7);
  envScene.add(hearthPanel);

  const rightWall = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#C49562'), side: THREE.DoubleSide })
  );
  rightWall.position.set(7, 1, 0);
  rightWall.rotation.y = -Math.PI / 2;
  envScene.add(rightWall);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();
  return envTex;
}

/** Soft circular artisanal white flour dusting ring (ZERO dark blotch when dough leaves marble!) */
export function createFlourRingDecalTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const flour = ctx.createRadialGradient(cx, cy, 34, cx, cy, 118);
  flour.addColorStop(0.0, 'rgba(255, 252, 244, 0.06)');
  flour.addColorStop(0.45, 'rgba(255, 251, 240, 0.62)');
  flour.addColorStop(0.76, 'rgba(255, 249, 236, 0.28)');
  flour.addColorStop(1.0, 'rgba(255, 249, 236, 0.0)');
  ctx.fillStyle = flour;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 140; i++) {
    const ang = (i * 2.39996) % (Math.PI * 2);
    const rad = 42 + ((i * 37) % 70);
    ctx.fillStyle = `rgba(255, 252, 245, ${0.22 + (i % 4) * 0.13})`;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, 1.2 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft grounded contact AO shadow disc shown ONLY while dough is resting on the marble slab! */
export function createDoughShadowDecalTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const ao = ctx.createRadialGradient(half, half, 8, half, half, 54);
  ao.addColorStop(0.0, 'rgba(54, 28, 12, 0.44)');
  ao.addColorStop(0.58, 'rgba(54, 28, 12, 0.18)');
  ao.addColorStop(1.0, 'rgba(54, 28, 12, 0.0)');
  ctx.fillStyle = ao;
  ctx.beginPath();
  ctx.arc(half, half, 54, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Selective additive warm glow halo sprite for oven embers & brass lantern bulbs */
export function createGlowHaloTexture(innerHex = '#FFE3A0', outerHex = '#FF7B22'): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;
  const g = ctx.createRadialGradient(half, half, 2, half, half, half - 2);
  g.addColorStop(0.0, innerHex);
  g.addColorStop(0.38, outerHex + '88');
  g.addColorStop(1.0, outerHex + '00');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWoodTexture(
  baseHex: string,
  grainHex: string,
  highlightHex: string,
  repeatX = 3.5,
  repeatY = 3.5,
  texSize = 512
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = texSize;
  const cMap = document.createElement('canvas');
  cMap.width = size;
  cMap.height = size;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = 128;
  cBump.height = 128;
  const bCtx = cBump.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 128, 128);

  const bands = 78;
  for (let i = 0; i < bands; i++) {
    const y = (i / bands) * size;
    const h = 2.0 + (i % 4) * 1.9;
    ctx.fillStyle = i % 3 === 0 ? grainHex : highlightHex;
    ctx.globalAlpha = i % 3 === 0 ? 0.36 : 0.18;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 28) {
      const wave = Math.sin(x * 0.016 + i * 0.85) * 4.8 + Math.cos(x * 0.008 - i * 0.4) * 2.2;
      ctx.lineTo(x, y + wave);
    }
    ctx.lineTo(size, y + h);
    ctx.lineTo(0, y + h);
    ctx.closePath();
    ctx.fill();
  }
  // Subtle wood plank joinery bevel lines & fine timber fibers
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = grainHex;
  for (let p = 1; p < 4; p++) {
    const py = (p / 4) * size;
    ctx.fillRect(0, py, size, 2.5);
  }
  ctx.globalAlpha = 0.09;
  for (let k = 0; k < 220; k++) {
    const kx = (k * 73) % size;
    const ky = (k * 131) % size;
    ctx.fillRect(kx, ky, 18 + (k % 34), 1.2);
  }
  ctx.globalAlpha = 1.0;

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);
  return { map, bumpMap };
}

export function createPlasterTexture(baseHex: string, speckHex: string): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0.0, baseHex);
  grad.addColorStop(0.55, baseHex);
  grad.addColorStop(1.0, speckHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Soft Venetian limewash trowel strokes (organic warm Mediterranean plaster depth!)
  for (let i = 0; i < 420; i++) {
    const x = (i * 97) % size;
    const y = (i * 173) % size;
    ctx.fillStyle = i % 2 === 0 ? speckHex : '#FFFBF2';
    ctx.globalAlpha = 0.038 + (i % 5) * 0.012;
    ctx.beginPath();
    ctx.ellipse(x, y, 22 + (i % 28), 8 + (i % 12), (i % 7) * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1.0;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

/** Hand-brushed Parisian Antique Brass CanvasTexture (eliminates flat yellow plastic glare!) */
export function createBrushedBrassTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0.0, '#C58E32');
  g.addColorStop(0.35, '#DFB155');
  g.addColorStop(0.65, '#B67E26');
  g.addColorStop(1.0, '#D4A143');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Fine directional brushed metal micro-lines
  for (let i = 0; i < 240; i++) {
    const y = (i / 240) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 244, 206, 0.14)' : 'rgba(92, 54, 12, 0.16)';
    ctx.fillRect(0, y, size, 1);
  }
  // Subtle warm bronze patina border vignette
  ctx.strokeStyle = 'rgba(84, 48, 12, 0.34)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, size - 10, size - 10);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

/** Framed Matte Slate Chalkboard Bakery Menu Board (100% Halal, zero faces/animals/music) */
export function createBakeryChalkboardTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 320;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Warm charcoal chalkboard slate with subtle chalk dust haze
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, 290);
  bg.addColorStop(0.0, '#333638');
  bg.addColorStop(1.0, '#1D1F21');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Decorative double chalk border
  ctx.strokeStyle = 'rgba(246, 224, 168, 0.72)';
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 16, w - 32, h - 32);
  ctx.strokeStyle = 'rgba(246, 224, 168, 0.34)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  // Golden header calligraphy
  ctx.textAlign = 'center';
  ctx.fillStyle = '#F7D27A';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('CRUST & CRUMB', w / 2, 76);

  ctx.fillStyle = '#EFE3C8';
  ctx.font = 'italic 18px Georgia, serif';
  ctx.fillText('— ARTISAN HEARTH · 100% HALAL —', w / 2, 108);

  // Divider rule
  ctx.strokeStyle = 'rgba(247, 210, 122, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(86, 126);
  ctx.lineTo(w - 86, 126);
  ctx.stroke();

  // Menu specials rows
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFF6E0';
  ctx.font = 'bold 21px Georgia, serif';
  const rows = [
    ['Country Sourdough', 'Fresh Daily'],
    ['Golden Croissants', 'Warm Hearth'],
    ['Pistachio & Honey', 'House Craft'],
    ['Artisan Tea & Qahwa', 'Halal Bar'],
  ];
  rows.forEach(([l, r], idx) => {
    const ry = 166 + idx * 34;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFF5DC';
    ctx.fillText(l, 52, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#F2C565';
    ctx.fillText(r, w - 52, ry);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Luxury Embossed Artisan Patisserie Gift Box Lid Texture */
export function createPatisserieBoxTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#F5E5C8';
  ctx.fillRect(0, 0, size, size);

  // Delicate warm cream bakery pinstripes
  ctx.fillStyle = 'rgba(184, 124, 62, 0.12)';
  for (let x = 0; x < size; x += 16) {
    ctx.fillRect(x, 0, 5, size);
  }

  // Terracotta & antique gold border frame
  ctx.strokeStyle = '#B56328';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, size - 20, size - 20);
  ctx.strokeStyle = '#DFAA42';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, size - 40, size - 40);

  // Centered artisan bakery medallion stamp
  ctx.fillStyle = '#733D19';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#F0C45A';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#FFF3D4';
  ctx.textAlign = 'center';
  ctx.font = 'bold 18px Georgia, serif';
  ctx.fillText('CRUST', size / 2, size / 2 - 8);
  ctx.font = 'italic 15px Georgia, serif';
  ctx.fillStyle = '#F7CE68';
  ctx.fillText('& CRUMB', size / 2, size / 2 + 12);
  ctx.font = 'bold 10px Georgia, serif';
  ctx.fillStyle = '#F5E6C8';
  ctx.fillText('HALAL ARTISAN', size / 2, size / 2 + 30);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCheckerTileTexture(hexA: string, hexB: string): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cells = 4;
  const step = size / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? hexA : hexB;
      ctx.fillRect(x * step, y * step, step, step);
      ctx.strokeStyle = 'rgba(72, 46, 28, 0.26)';
      ctx.lineWidth = 4;
      ctx.strokeRect(x * step + 2, y * step + 2, step - 4, step - 4);
      ctx.fillStyle = 'rgba(255, 248, 232, 0.11)';
      ctx.fillRect(x * step + 6, y * step + 6, step - 12, step * 0.25);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9.0, 9.0);
  return tex;
}

export function createMarbleFlourTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const baseG = ctx.createLinearGradient(0, 0, size, size);
  baseG.addColorStop(0.0, '#FBF6EE');
  baseG.addColorStop(0.5, '#F4ECE0');
  baseG.addColorStop(1.0, '#EFE5D6');
  ctx.fillStyle = baseG;
  ctx.fillRect(0, 0, size, size);

  // Calacatta Gold layered warm taupe & delicate gold veining
  for (let i = 0; i < 20; i++) {
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(184, 146, 94, 0.24)' : 'rgba(130, 118, 108, 0.24)';
    ctx.lineWidth = 1.2 + (i % 4) * 1.1;
    ctx.beginPath();
    let y = (i / 20) * size;
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 22) {
      y += Math.sin(x * 0.02 + i * 1.4) * 11 + Math.cos(x * 0.011 - i) * 5;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Soft perimeter beveled edge frame + sunlit center flour veil
  ctx.strokeStyle = 'rgba(164, 148, 130, 0.26)';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, size - 8, size - 8);

  const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, 22, size * 0.5, size * 0.5, 215);
  grad.addColorStop(0, 'rgba(255, 253, 246, 0.66)');
  grad.addColorStop(0.55, 'rgba(255, 250, 238, 0.22)');
  grad.addColorStop(1, 'rgba(255, 250, 238, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Subtle rising translucent oven heat-shimmer shader quad across the glowing brick oven arch */
export function createOvenHeatShimmerMaterial(): {
  material: THREE.ShaderMaterial;
  uniforms: { uTime: { value: number } };
} {
  const uniforms = { uTime: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float w1 = sin(vUv.y * 18.0 - uTime * 4.8 + sin(vUv.x * 9.0) * 1.6);
        float ribbon = smoothstep(0.32, 1.0, w1 * 0.5 + 0.5);
        float edgeX = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
        float edgeY = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
        float alpha = ribbon * edgeX * edgeY * 0.16;
        gl_FragColor = vec4(1.0, 0.72, 0.34, alpha);
      }
    `,
  });
  return { material, uniforms };
}

/** Creates a crisp scalloped white lace doily canvas for showcase pastry trays */
export function createLaceDoilyTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = 64, cy = 64;
  ctx.fillStyle = '#FFFBF2';
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a0 = (i / 24) * Math.PI * 2;
    const a1 = ((i + 0.5) / 24) * Math.PI * 2;
    const rOut = 58, rIn = 51;
    if (i === 0) ctx.moveTo(cx + Math.cos(a0) * rOut, cy + Math.sin(a0) * rOut);
    else ctx.lineTo(cx + Math.cos(a0) * rOut, cy + Math.sin(a0) * rOut);
    ctx.lineTo(cx + Math.cos(a1) * rIn, cy + Math.sin(a1) * rIn);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(205, 175, 130, 0.58)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
