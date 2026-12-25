import * as THREE from 'three';

export interface LiveDoughUniforms {
  uBakeProgress: { value: number };
  uScoreDepth: { value: number };
  uGlazeAmount: { value: number };
  uOvenHeat: { value: number };
  uSquish: { value: number };
  uCrustTint: { value: THREE.Color };
  uTime: { value: number };
}

/**
 * Real-Time Tactile Oven Rise & Maillard Browning PBR Shader.
 * Extends MeshStandardMaterial via onBeforeCompile so the live dough receives
 * real-time directional sunlight, soft shadows, oven hearth lights, and specular butter-glaze!
 *
 * Uses Blender-exported vertex colors (COLOR_0):
 *   R = domeHeight [0..1]
 *   G = baker's diagonal score slash groove [0..1]
 *   B = flour shoulder dust weight [0..1]
 */
export function createLiveDoughMaterial(crustHex = '#C47433'): {
  material: THREE.MeshStandardMaterial;
  uniforms: LiveDoughUniforms;
} {
  const uniforms: LiveDoughUniforms = {
    uBakeProgress: { value: 0.0 },
    uScoreDepth: { value: 0.0 },
    uGlazeAmount: { value: 0.0 },
    uOvenHeat: { value: 0.0 },
    uSquish: { value: 0.0 },
    uCrustTint: { value: new THREE.Color(crustHex) },
    uTime: { value: 0.0 },
  };

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.0,
    vertexColors: true,
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBakeProgress = uniforms.uBakeProgress;
    shader.uniforms.uScoreDepth = uniforms.uScoreDepth;
    shader.uniforms.uGlazeAmount = uniforms.uGlazeAmount;
    shader.uniforms.uOvenHeat = uniforms.uOvenHeat;
    shader.uniforms.uSquish = uniforms.uSquish;
    shader.uniforms.uCrustTint = uniforms.uCrustTint;
    shader.uniforms.uTime = uniforms.uTime;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uBakeProgress;
        uniform float uScoreDepth;
        uniform float uSquish;
        uniform float uTime;
        varying vec3 vDoughMeta;
        varying vec3 vLocalPos;
        `
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 meta = vec3(0.5, 0.0, 0.4);
        #ifdef USE_COLOR
          meta = color.rgb;
        #endif
        vDoughMeta = meta;

        float domeH = meta.r;
        float slashMask = meta.g;

        // 1. Live Oven Spring Expansion (raw pale dough visibly puffs upward & outward!)
        float risePhase = smoothstep(0.05, 0.92, uBakeProgress);
        float swell = 1.0 + risePhase * 0.16;
        transformed.x *= swell;
        transformed.z *= swell;
        transformed.y *= (1.0 + risePhase * 0.34 * (0.35 + 0.65 * domeH));

        // 2. Finger-Scored Slashes Carve Inward & Open into Crisp Baker's Ears during baking
        float groove = slashMask * uScoreDepth;
        float earLift = smoothstep(0.32, 0.88, uBakeProgress) * uScoreDepth;
        transformed.y -= groove * (0.022 - earLift * 0.012);
        // Subtle outward bloom along scored seam
        vec2 horiz = normalize(transformed.xz + vec2(0.0001));
        transformed.xz += horiz * (slashMask * earLift * 0.014);

        // 3. Tactile 1-Finger Knead Squash-and-Stretch
        float sq = uSquish;
        transformed.y *= (1.0 - sq * 0.24);
        transformed.xz *= (1.0 + sq * 0.16);

        // Micro organic bread-crust undulation
        float blister = sin(transformed.x * 42.0 + transformed.z * 38.0) * 0.0022 * risePhase;
        transformed += objectNormal * blister;

        vLocalPos = transformed;
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uBakeProgress;
        uniform float uScoreDepth;
        uniform float uGlazeAmount;
        uniform float uOvenHeat;
        uniform vec3 uCrustTint;
        varying vec3 vDoughMeta;
        varying vec3 vLocalPos;

        float doughHash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float doughNoise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(doughHash(i + vec3(0,0,0)), doughHash(i + vec3(1,0,0)), f.x),
                mix(doughHash(i + vec3(0,1,0)), doughHash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(doughHash(i + vec3(0,0,1)), doughHash(i + vec3(1,0,1)), f.x),
                mix(doughHash(i + vec3(0,1,1)), doughHash(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }
        `
      )
      .replace(
        '#include <color_fragment>',
        `
        float domeH = vDoughMeta.r;
        float slashMask = vDoughMeta.g * uScoreDepth;
        float flourShoulder = vDoughMeta.b;

        float grain = doughNoise(vLocalPos * 26.0) * 0.65 + doughNoise(vLocalPos * 62.0) * 0.35;

        // Physical Maillard Browning Curve:
        // Pale raw dough -> warm honey cream -> rich golden-brown crust -> dark charred overbake
        vec3 colRaw = vec3(0.95, 0.89, 0.74);
        vec3 colHoney = vec3(0.88, 0.66, 0.35);
        vec3 colGolden = mix(vec3(0.76, 0.43, 0.16), uCrustTint, 0.55);
        vec3 colCharred = vec3(0.14, 0.08, 0.05);

        float crownHeat = clamp(uBakeProgress * (0.76 + 0.34 * domeH + (grain - 0.5) * 0.14), 0.0, 1.5);

        vec3 crustCol = mix(colRaw, colHoney, smoothstep(0.08, 0.55, crownHeat));
        crustCol = mix(crustCol, colGolden, smoothstep(0.50, 0.96, crownHeat));
        crustCol = mix(crustCol, colCharred, smoothstep(1.06, 1.38, crownHeat));

        // Open scored baker's slash reveals lighter golden toasted inner crumb
        vec3 innerCrumb = mix(vec3(0.97, 0.91, 0.76), vec3(0.88, 0.69, 0.38), smoothstep(0.45, 1.05, uBakeProgress));
        crustCol = mix(crustCol, innerCrumb, smoothstep(0.18, 0.72, slashMask));

        // Authentic artisan flour dusting on crust shoulders (fades slightly if charred)
        float flourMask = flourShoulder * smoothstep(0.36, 0.78, grain) * (1.0 - smoothstep(1.08, 1.32, uBakeProgress));
        crustCol = mix(crustCol, vec3(0.98, 0.95, 0.88), flourMask * 0.42);

        diffuseColor.rgb = crustCol;
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float bakeGloss = smoothstep(0.65, 0.98, uBakeProgress) * (1.0 - smoothstep(1.08, 1.30, uBakeProgress));
        float glazeBoost = uGlazeAmount * 0.36;
        roughnessFactor = clamp(0.84 - bakeGloss * 0.34 - glazeBoost + vDoughMeta.b * 0.12, 0.18, 0.92);
        `
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        // Warm amber brick-oven ember subsurface sheen while baking inside the hearth
        float rimGlow = uOvenHeat * (0.35 + 0.65 * (1.0 - vDoughMeta.r)) * 0.22;
        totalEmissiveRadiance += vec3(1.0, 0.42, 0.10) * rimGlow;
        `
      );
  };

  material.customProgramCacheKey = () => 'f7_live_oven_dough_v1';
  return { material, uniforms };
}

/**
 * Generates crisp procedural canvas PBR textures (horizontal firebrick masonry, Carrara marble + flour,
 * honey-oak grain, checkerboard terracotta/limestone floor) for tactile close-up crispness on Android WebGL2!
 */
export function createBrickTextureSet(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const cMap = document.createElement('canvas');
  cMap.width = size;
  cMap.height = size;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  // Warm cream mortar base
  ctx.fillStyle = '#D5C6AE';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#303030';
  bCtx.fillRect(0, 0, size, size);

  const rows = 10;
  const cols = 4;
  const rowH = size / rows;
  const colW = size / cols;
  const mortar = 5;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset + mortar * 0.5;
      const y = r * rowH + mortar * 0.5;
      const w = colW - mortar;
      const h = rowH - mortar;

      const shade = ((r * 7 + c * 13) & 7) / 7;
      const red = Math.round(158 + shade * 34);
      const grn = Math.round(74 + shade * 20);
      const blu = Math.round(44 + shade * 14);
      ctx.fillStyle = `rgb(${red},${grn},${blu})`;
      ctx.fillRect(x, y, w, h);

      // Subtle fired clay warmth highlight along top edge
      ctx.fillStyle = 'rgba(255, 224, 185, 0.14)';
      ctx.fillRect(x, y, w, 4);
      ctx.fillStyle = 'rgba(42, 18, 10, 0.18)';
      ctx.fillRect(x, y + h - 4, w, 4);

      bCtx.fillStyle = `rgb(${Math.round(195 + shade * 45)},${Math.round(195 + shade * 45)},${Math.round(195 + shade * 45)})`;
      bCtx.fillRect(x, y, w, h);
    }
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(5.5, 5.5);

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(5.5, 5.5);

  return { map, bumpMap };
}

/** Rich warm artisan wood grain canvas texture (Honey Oak, Dark Walnut, or Ash) */
export function createWoodTexture(
  baseHex: string,
  grainHex: string,
  highlightHex: string,
  repeatX = 3.5,
  repeatY = 3.5
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const cMap = document.createElement('canvas');
  cMap.width = size;
  cMap.height = size;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 64; i++) {
    const y = (i / 64) * size;
    const h = 3 + (i % 5) * 2.2;
    ctx.fillStyle = i % 3 === 0 ? grainHex : highlightHex;
    ctx.globalAlpha = i % 3 === 0 ? 0.24 : 0.14;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 32) {
      const wave = Math.sin(x * 0.015 + i * 0.9) * 5.5;
      ctx.lineTo(x, y + wave);
    }
    ctx.lineTo(size, y + h);
    ctx.lineTo(0, y + h);
    ctx.closePath();
    ctx.fill();

    bCtx.fillStyle = i % 3 === 0 ? '#686868' : '#969696';
    bCtx.fillRect(0, y, size, h * 0.7);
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

/** Warm artisan stucco plaster / hearth stone texture */
export function createPlasterTexture(baseHex: string, speckHex: string): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = speckHex;
  for (let i = 0; i < 480; i++) {
    const x = (i * 73) % size;
    const y = (i * 137) % size;
    ctx.globalAlpha = 0.04 + (i % 5) * 0.015;
    ctx.fillRect(x, y, 6 + (i % 8), 6 + ((i * 3) % 8));
  }
  ctx.globalAlpha = 1.0;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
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
      // Warm grout bevel
      ctx.strokeStyle = 'rgba(72, 46, 28, 0.20)';
      ctx.lineWidth = 4;
      ctx.strokeRect(x * step + 2, y * step + 2, step - 4, step - 4);
      // Soft stoneware specular variation
      ctx.fillStyle = 'rgba(255, 248, 232, 0.08)';
      ctx.fillRect(x * step + 6, y * step + 6, step - 12, step * 0.25);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4.5, 4.5);
  return tex;
}

export function createMarbleFlourTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F6F0E6';
  ctx.fillRect(0, 0, size, size);

  // Soft Carrara marble veins
  ctx.strokeStyle = 'rgba(150, 140, 128, 0.22)';
  for (let i = 0; i < 16; i++) {
    ctx.lineWidth = 1.5 + (i % 3) * 1.4;
    ctx.beginPath();
    let y = (i / 16) * size;
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 32) {
      y += Math.sin(x * 0.018 + i * 1.3) * 14;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Organic fine pastry flour dusting in the center workspace
  const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, 22, size * 0.5, size * 0.5, 210);
  grad.addColorStop(0, 'rgba(255, 252, 244, 0.72)');
  grad.addColorStop(0.55, 'rgba(255, 250, 238, 0.26)');
  grad.addColorStop(1, 'rgba(255, 250, 238, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
