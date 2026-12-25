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
 * Real-Time Tactile Oven Rise & Maillard Browning PBR Shader.
 * Supports all 5 Blender 4.5 raw dough shapes (boule, baguette, croissant, tart, cake),
 * Steam Vent blister sheen, and recipe-specific cream/glaze accent color in scored/piped zones!
 */
export function createLiveDoughMaterial(crustHex = '#C47433', accentHex = '#F5E7C6'): {
  material: THREE.MeshStandardMaterial;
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
        transformed.y -= groove * (0.020 - earLift * 0.015);
        vec2 horiz = normalize(transformed.xz + vec2(0.0001));
        transformed.xz += horiz * (slashMask * earLift * 0.015);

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

        float grain = doughNoise(vLocalPos * 26.0) * 0.65 + doughNoise(vLocalPos * 64.0) * 0.35;

        // Physical Maillard Browning Curve
        vec3 colRaw = vec3(0.95, 0.89, 0.74);
        vec3 colHoney = vec3(0.88, 0.66, 0.34);
        vec3 colGolden = mix(vec3(0.76, 0.43, 0.16), uCrustTint, 0.58);
        vec3 colCharred = vec3(0.13, 0.07, 0.04);

        float crownHeat = clamp(uBakeProgress * (0.76 + 0.34 * domeH + (grain - 0.5) * 0.14), 0.0, 1.5);

        vec3 crustCol = mix(colRaw, colHoney, smoothstep(0.08, 0.55, crownHeat));
        crustCol = mix(crustCol, colGolden, smoothstep(0.50, 0.96, crownHeat));
        crustCol = mix(crustCol, colCharred, smoothstep(1.06, 1.38, crownHeat));

        // Open scored slash / piped swirl reveals deeper crease shadow on raw dough & toasted crumb/accent while baking!
        vec3 rawCreaseShadow = mix(vec3(0.76, 0.66, 0.50), uAccentTint, 0.45);
        vec3 innerCrumb = mix(rawCreaseShadow, vec3(0.90, 0.68, 0.34), smoothstep(0.28, 0.95, uBakeProgress));
        crustCol = mix(crustCol, innerCrumb, smoothstep(0.14, 0.68, slashMask));

        // Artisan flour dusting on crust shoulders
        float flourMask = flourShoulder * smoothstep(0.36, 0.78, grain) * (1.0 - smoothstep(1.08, 1.32, uBakeProgress));
        crustCol = mix(crustCol, vec3(0.98, 0.95, 0.88), flourMask * 0.40);

        diffuseColor.rgb = crustCol;
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float bakeGloss = smoothstep(0.62, 0.98, uBakeProgress) * (1.0 - smoothstep(1.08, 1.30, uBakeProgress));
        float glazeBoost = uGlazeAmount * 0.36 + uSteamCrust * 0.16;
        roughnessFactor = clamp(0.84 - bakeGloss * 0.34 - glazeBoost + vDoughMeta.b * 0.10, 0.16, 0.92);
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

  material.customProgramCacheKey = () => 'f7_live_oven_dough_v2';
  return { material, uniforms };
}

/**
 * World-Space Triplanar Horizontal Firebrick Masonry PBR Material!
 * Zero UV stretching on curved brick oven arches & vaults, crisp staggered cream mortar,
 * warm clay brick variation, mortar depth shading, and wood-fire soot darkening above the oven mouth!
 */
export function createTriplanarBrickMaterial(
  aoMap: THREE.Texture | null,
  lightMap: THREE.Texture | null
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.82,
    metalness: 0.0,
    aoMap: aoMap || undefined,
    aoMapIntensity: aoMap ? 0.46 : 0.0,
    lightMap: lightMap || undefined,
    lightMapIntensity: lightMap ? 0.22 : 0.0,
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
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        // Returns vec3(brickMask, brickShade, edgeBevel)
        vec3 evalBrickCourse(vec2 uv) {
          vec2 scaled = vec2(uv.x * 5.2, uv.y * 12.2);
          float row = floor(scaled.y);
          float shift = mod(row, 2.0) * 0.5;
          vec2 cell = vec2(floor(scaled.x + shift), row);
          vec2 f = fract(vec2(scaled.x + shift, scaled.y));

          float mx = 0.065;
          float my = 0.125;
          float bx = smoothstep(0.0, mx, f.x) * smoothstep(0.0, mx, 1.0 - f.x);
          float by = smoothstep(0.0, my, f.y) * smoothstep(0.0, my, 1.0 - f.y);
          float mask = bx * by;

          float shade = brickHash(cell);
          float micro = brickHash(floor(uv * 95.0)) * 0.08;
          // Top edge warm catchlight vs bottom edge shadow
          float bevel = mix(0.86, 1.12, smoothstep(0.15, 0.85, f.y));
          return vec3(mask, clamp(shade + micro, 0.0, 1.0), bevel);
        }
        `
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 wn = abs(normalize(vBrickWorldNormal));
        // Blend front/back (XY), side (ZY), and top (XZ) courses cleanly with world-Y horizontal rows!
        vec3 bXY = evalBrickCourse(vBrickWorldPos.xy);
        vec3 bZY = evalBrickCourse(vBrickWorldPos.zy);
        vec3 bXZ = evalBrickCourse(vBrickWorldPos.xz * vec2(1.0, 0.48));

        vec3 weights = pow(wn, vec3(6.0));
        weights /= max(0.0001, weights.x + weights.y + weights.z);

        float brickMask = bXY.x * weights.z + bZY.x * weights.x + bXZ.x * weights.y;
        float brickTone = bXY.y * weights.z + bZY.y * weights.x + bXZ.y * weights.y;
        float brickBevel = bXY.z * weights.z + bZY.z * weights.x + bXZ.z * weights.y;

        // Warm artisan fired terracotta brick palette + cream lime mortar
        vec3 colClayLight = vec3(0.66, 0.28, 0.14);
        vec3 colClayDeep  = vec3(0.41, 0.16, 0.08);
        vec3 colClayWarm  = vec3(0.56, 0.25, 0.12);
        vec3 brickCol = mix(colClayDeep, colClayLight, brickTone);
        brickCol = mix(brickCol, colClayWarm, 0.3) * brickBevel;

        vec3 mortarCol = vec3(0.76, 0.69, 0.58) * (0.92 + 0.08 * brickTone);
        vec3 finalCol = mix(mortarCol, brickCol, brickMask);

        // Authentic wood-fire soot darkening right above the arched oven mouth (X=-0.42, Y=1.56..1.92, Z=-0.92)
        float dx = (vBrickWorldPos.x - (-0.42)) / 0.58;
        float dy = (vBrickWorldPos.y - 1.66) / 0.32;
        float dz = (vBrickWorldPos.z - (-0.90)) / 0.36;
        float sootDist = sqrt(dx * dx + dy * dy + dz * dz);
        float soot = (1.0 - smoothstep(0.25, 1.15, sootDist)) * 0.44;
        finalCol *= (1.0 - soot);

        diffuseColor.rgb = finalCol;
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = 0.84;
        `
      );
  };

  mat.customProgramCacheKey = () => 'f7_triplanar_oven_brick_v1';
  return mat;
}

/**
 * Custom Warm Artisan Patisserie PMREM Environment Map.
 * Eliminates harsh cold white chrome reflections on brass cooling racks & showcase rails,
 * wrapping every metallic surface in soft golden morning bounce & warm terracotta wood reflections!
 */
export function createWarmBakeryEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#E8CCA4');

  // Warm honey-cream ceiling bounce dome
  const ceil = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFF0CC').multiplyScalar(1.35), side: THREE.DoubleSide })
  );
  ceil.position.set(0, 6, 0);
  ceil.rotation.x = Math.PI / 2;
  envScene.add(ceil);

  // Left sunlit arched window softbox
  const winBox = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 5),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFE4AD').multiplyScalar(2.1), side: THREE.DoubleSide })
  );
  winBox.position.set(-7, 2.5, 1);
  winBox.rotation.y = Math.PI / 2;
  envScene.add(winBox);

  // Warm terracotta & oak floor bounce
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#8A502D'), side: THREE.DoubleSide })
  );
  floor.position.set(0, -4, 0);
  floor.rotation.x = -Math.PI / 2;
  envScene.add(floor);

  // Warm oven ember accent panel in back
  const hearthPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 3),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#FF9340').multiplyScalar(1.4), side: THREE.DoubleSide })
  );
  hearthPanel.position.set(-1, 1.5, -7);
  envScene.add(hearthPanel);

  // Warm oak right wall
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

  // Outer delicate flour dust ring
  const flour = ctx.createRadialGradient(cx, cy, 42, cx, cy, 118);
  flour.addColorStop(0.0, 'rgba(255, 252, 244, 0.0)');
  flour.addColorStop(0.45, 'rgba(255, 251, 240, 0.72)');
  flour.addColorStop(0.76, 'rgba(255, 249, 236, 0.35)');
  flour.addColorStop(1.0, 'rgba(255, 249, 236, 0.0)');
  ctx.fillStyle = flour;
  ctx.fillRect(0, 0, size, size);

  // Fine scattered flour specks
  for (let i = 0; i < 160; i++) {
    const ang = (i * 2.39996) % (Math.PI * 2);
    const rad = 46 + ((i * 37) % 68);
    ctx.fillStyle = `rgba(255, 252, 245, ${0.25 + (i % 4) * 0.14})`;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, 1.2 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft warm contact AO shadow directly underneath dough base
  const ao = ctx.createRadialGradient(cx, cy, 8, cx, cy, 62);
  ao.addColorStop(0.0, 'rgba(64, 40, 22, 0.42)');
  ao.addColorStop(0.65, 'rgba(64, 40, 22, 0.18)');
  ao.addColorStop(1.0, 'rgba(64, 40, 22, 0.0)');
  ctx.fillStyle = ao;
  ctx.beginPath();
  ctx.arc(cx, cy, 64, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Selective additive warm glow halo sprite for oven embers & Dark Mode brass lantern bulbs */
export function createGlowHaloTexture(innerHex = '#FFE3A0', outerHex = '#FF7B22'): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0.0, innerHex);
  g.addColorStop(0.35, outerHex + '88');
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
      ctx.strokeStyle = 'rgba(72, 46, 28, 0.22)';
      ctx.lineWidth = 4;
      ctx.strokeRect(x * step + 2, y * step + 2, step - 4, step - 4);
      ctx.fillStyle = 'rgba(255, 248, 232, 0.08)';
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

  ctx.fillStyle = '#F6F0E6';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(150, 140, 128, 0.24)';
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
        float w2 = cos(vUv.y * 26.0 - uTime * 6.5 - vUv.x * 11.0);
        float ribbon = smoothstep(0.35, 1.0, (w1 * 0.5 + w2 * 0.5) * 0.5 + 0.5);
        float edgeX = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
        float edgeY = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
        float alpha = ribbon * edgeX * edgeY * 0.16;
        gl_FragColor = vec4(1.0, 0.72, 0.34, alpha);
      }
    `,
  });
  return { material, uniforms };
}

/** Creates a crisp scalloped white lace doily + warm marble canvas for showcase pastry trays */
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
  ctx.strokeStyle = 'rgba(205, 175, 130, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
