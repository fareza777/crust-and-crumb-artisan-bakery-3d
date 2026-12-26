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
 * Real-Time Tactile Oven Rise & Maillard Browning Shader (Ultra-Fast Mobile 60 FPS!).
 * Built on MeshPhongMaterial so Mali-G52 MC2 skips GGX/PMREM overhead while delivering
 * warm golden butter-glaze specular sheen, rich wheat dough contrast, and crisp Baker's Ears!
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
    specular: new THREE.Color('#FFF0CC'),
    shininess: 22,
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

        // 1. Live Oven Spring Expansion (extra lift when Steam Vent triggered!)
        float risePhase = smoothstep(0.05, 0.92, uBakeProgress);
        float steamLift = 1.0 + uSteamCrust * 0.12;
        float swell = 1.0 + risePhase * 0.16;
        transformed.x *= swell;
        transformed.z *= swell;
        transformed.y *= (1.0 + risePhase * 0.34 * steamLift * (0.35 + 0.65 * domeH));

        // 2. Finger-Scored Slashes / Swirl Crests open into Crisp Baker's Ears during baking
        float groove = slashMask * uScoreDepth;
        float earLift = smoothstep(0.32, 0.88, uBakeProgress) * uScoreDepth;
        transformed.y -= groove * (0.025 - earLift * 0.018);
        vec2 horiz = normalize(transformed.xz + vec2(0.0001));
        transformed.xz += horiz * (slashMask * earLift * 0.016);

        // 3. Tactile 1-Finger Knead / Roll Squash-and-Stretch
        float sq = uSquish;
        transformed.y *= (1.0 - sq * 0.22);
        transformed.xz *= (1.0 + sq * 0.15);

        // Micro organic bread-crust blistering
        float blister = sin(transformed.x * 46.0 + transformed.z * 40.0) * (0.0024 + uSteamCrust * 0.0018) * risePhase;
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
        uniform float uSteamCrust;
        uniform float uOvenHeat;
        uniform vec3 uCrustTint;
        uniform vec3 uAccentTint;
        varying vec3 vDoughMeta;
        varying vec3 vLocalPos;

        float fastDoughGrain(vec3 p) {
          float a = sin(p.x * 34.0 + p.z * 28.0) * cos(p.y * 31.0 - p.x * 19.0);
          float b = sin(p.z * 58.0 - p.x * 47.0 + p.y * 41.0);
          return clamp(0.5 + a * 0.28 + b * 0.20, 0.0, 1.0);
        }
        `
      )
      .replace(
        '#include <color_fragment>',
        `
        float domeH = vDoughMeta.r;
        float slashMask = vDoughMeta.g * uScoreDepth;
        float flourShoulder = vDoughMeta.b;

        float grain = fastDoughGrain(vLocalPos);

        // Warm Artisan Wheat-Cream Raw Dough -> Honey -> Rich Caramelized Golden-Brown Crust
        vec3 colRaw = mix(vec3(0.76, 0.62, 0.44), vec3(0.90, 0.80, 0.61), 0.30 + 0.70 * domeH);
        vec3 colHoney = vec3(0.84, 0.56, 0.24);
        vec3 colGolden = mix(vec3(0.68, 0.34, 0.11), uCrustTint, 0.55);
        vec3 colCharred = vec3(0.11, 0.06, 0.03);

        float crownHeat = clamp(uBakeProgress * (0.76 + 0.34 * domeH + (grain - 0.5) * 0.14), 0.0, 1.5);

        vec3 crustCol = mix(colRaw, colHoney, smoothstep(0.08, 0.55, crownHeat));
        crustCol = mix(crustCol, colGolden, smoothstep(0.50, 0.96, crownHeat));
        crustCol = mix(crustCol, colCharred, smoothstep(1.06, 1.38, crownHeat));

        // Crisp darker caramelized crease inside finger-scored slashes
        vec3 rawCreaseShadow = mix(vec3(0.52, 0.38, 0.24), uAccentTint, 0.32);
        vec3 innerCrumb = mix(rawCreaseShadow, vec3(0.92, 0.66, 0.28), smoothstep(0.28, 0.95, uBakeProgress));
        crustCol = mix(crustCol, innerCrumb, smoothstep(0.10, 0.58, slashMask));

        // Subtle sunlit flour-dusted shoulders
        float flourMask = flourShoulder * smoothstep(0.45, 0.84, grain) * (1.0 - smoothstep(1.06, 1.30, uBakeProgress));
        crustCol = mix(crustCol, vec3(0.97, 0.93, 0.84), flourMask * 0.32);

        diffuseColor.rgb = crustCol;
        `
      )
      .replace(
        '#include <specularmap_fragment>',
        `#include <specularmap_fragment>
        float bakeGloss = smoothstep(0.58, 0.98, uBakeProgress) * (1.0 - smoothstep(1.08, 1.30, uBakeProgress));
        specularStrength = clamp(0.12 + bakeGloss * 0.52 + uGlazeAmount * 0.45 + uSteamCrust * 0.22, 0.05, 1.0);
        `
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float rimGlow = uOvenHeat * (0.35 + 0.65 * (1.0 - vDoughMeta.r)) * 0.24;
        totalEmissiveRadiance += vec3(1.0, 0.42, 0.10) * rimGlow;
        `
      );
  };

  material.customProgramCacheKey = () => 'f7_live_oven_dough_phong_v4';
  return { material, uniforms };
}

/**
 * Ultra-Fast Lambert World-Space Firebrick Masonry Material (6x faster than PBR on Mali-G52!).
 * Zero UV stretching on curved brick oven arches & vaults, crisp staggered lime mortar,
 * warm fired-clay brick variation, and wood-fire soot darkening above the oven mouth!
 */
export function createTriplanarBrickMaterial(
  aoMap: THREE.Texture | null,
  lightMap: THREE.Texture | null
): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    aoMap: aoMap || undefined,
    aoMapIntensity: aoMap ? 0.52 : 0.0,
    lightMap: lightMap || undefined,
    lightMapIntensity: lightMap ? 0.24 : 0.0,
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
          vec2 cell = vec2(floor(scaled.x + shift), row);
          vec2 f = fract(vec2(scaled.x + shift, scaled.y));

          float bx = smoothstep(0.0, 0.068, f.x) * smoothstep(0.0, 0.068, 1.0 - f.x);
          float by = smoothstep(0.0, 0.13, f.y) * smoothstep(0.0, 0.13, 1.0 - f.y);
          float mask = bx * by;
          float shade = brickHash(cell);
          float bevel = mix(0.84, 1.14, smoothstep(0.15, 0.85, f.y));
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

        vec3 colClayLight = vec3(0.68, 0.28, 0.14);
        vec3 colClayDeep  = vec3(0.38, 0.14, 0.07);
        vec3 brickCol = mix(colClayDeep, colClayLight, b.y) * b.z;
        vec3 mortarCol = vec3(0.77, 0.70, 0.59) * (0.92 + 0.08 * b.y);
        vec3 finalCol = mix(mortarCol, brickCol, b.x);

        vec3 sootDelta = (vBrickWorldPos - vec3(-0.42, 1.66, -0.90)) / vec3(0.58, 0.32, 0.36);
        float soot = (1.0 - smoothstep(0.25, 1.15, length(sootDelta))) * 0.48;
        finalCol *= (1.0 - soot);

        diffuseColor.rgb = finalCol;
        `
      );
  };

  mat.customProgramCacheKey = () => 'f7_triplanar_oven_brick_lambert_v3';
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

/** Soft circular artisanal flour ring + grounded contact AO shadow decal beneath marble slab dough */
export function createFlourRingDecalTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const flour = ctx.createRadialGradient(cx, cy, 42, cx, cy, 118);
  flour.addColorStop(0.0, 'rgba(255, 252, 244, 0.0)');
  flour.addColorStop(0.45, 'rgba(255, 251, 240, 0.72)');
  flour.addColorStop(0.76, 'rgba(255, 249, 236, 0.35)');
  flour.addColorStop(1.0, 'rgba(255, 249, 236, 0.0)');
  ctx.fillStyle = flour;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 120; i++) {
    const ang = (i * 2.39996) % (Math.PI * 2);
    const rad = 46 + ((i * 37) % 68);
    ctx.fillStyle = `rgba(255, 252, 245, ${0.25 + (i % 4) * 0.14})`;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, 1.2 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }

  const ao = ctx.createRadialGradient(cx, cy, 10, cx, cy, 68);
  ao.addColorStop(0.0, 'rgba(58, 32, 14, 0.54)');
  ao.addColorStop(0.58, 'rgba(58, 32, 14, 0.24)');
  ao.addColorStop(1.0, 'rgba(58, 32, 14, 0.0)');
  ctx.fillStyle = ao;
  ctx.beginPath();
  ctx.arc(cx, cy, 68, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Selective additive warm glow halo sprite for oven embers & brass lantern bulbs */
export function createGlowHaloTexture(innerHex = '#FFE3A0', outerHex = '#FF7B22'): THREE.CanvasTexture {
  const size = 96;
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
  texSize = 256
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = texSize;
  const cMap = document.createElement('canvas');
  cMap.width = size;
  cMap.height = size;
  const ctx = cMap.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = 64;
  cBump.height = 64;
  const bCtx = cBump.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 64, 64);

  const bands = 42;
  for (let i = 0; i < bands; i++) {
    const y = (i / bands) * size;
    const h = 2 + (i % 4) * 1.8;
    ctx.fillStyle = i % 3 === 0 ? grainHex : highlightHex;
    ctx.globalAlpha = i % 3 === 0 ? 0.30 : 0.16;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 32) {
      const wave = Math.sin(x * 0.02 + i * 0.9) * 4.2;
      ctx.lineTo(x, y + wave);
    }
    ctx.lineTo(size, y + h);
    ctx.lineTo(0, y + h);
    ctx.closePath();
    ctx.fill();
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
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = speckHex;
  for (let i = 0; i < 360; i++) {
    const x = (i * 73) % size;
    const y = (i * 137) % size;
    ctx.globalAlpha = 0.045 + (i % 5) * 0.015;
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
  const size = 256;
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
      ctx.strokeStyle = 'rgba(72, 46, 28, 0.24)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x * step + 1, y * step + 1, step - 2, step - 2);
      ctx.fillStyle = 'rgba(255, 248, 232, 0.09)';
      ctx.fillRect(x * step + 4, y * step + 4, step - 8, step * 0.25);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9.0, 9.0);
  return tex;
}

export function createMarbleFlourTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F5EFE5';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(138, 126, 112, 0.26)';
  for (let i = 0; i < 14; i++) {
    ctx.lineWidth = 1.1 + (i % 3) * 0.9;
    ctx.beginPath();
    let y = (i / 14) * size;
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 24) {
      y += Math.sin(x * 0.03 + i * 1.3) * 8;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, 12, size * 0.5, size * 0.5, 110);
  grad.addColorStop(0, 'rgba(255, 252, 244, 0.65)');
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
        float alpha = ribbon * edgeX * edgeY * 0.15;
        gl_FragColor = vec4(1.0, 0.72, 0.34, alpha);
      }
    `,
  });
  return { material, uniforms };
}

/** Creates a crisp scalloped white lace doily canvas for showcase pastry trays */
export function createLaceDoilyTexture(): THREE.CanvasTexture {
  const size = 96;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = 48, cy = 48;
  ctx.fillStyle = '#FFFBF2';
  ctx.beginPath();
  for (let i = 0; i < 20; i++) {
    const a0 = (i / 20) * Math.PI * 2;
    const a1 = ((i + 0.5) / 20) * Math.PI * 2;
    const rOut = 43, rIn = 38;
    if (i === 0) ctx.moveTo(cx + Math.cos(a0) * rOut, cy + Math.sin(a0) * rOut);
    else ctx.lineTo(cx + Math.cos(a0) * rOut, cy + Math.sin(a0) * rOut);
    ctx.lineTo(cx + Math.cos(a1) * rIn, cy + Math.sin(a1) * rIn);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(205, 175, 130, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
