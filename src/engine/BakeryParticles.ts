import * as THREE from 'three';

interface ParticleItem {
  active: boolean;
  kind: 'flour' | 'steam' | 'sparkle' | 'confetti' | 'ember';
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  size: number;
  color: THREE.Color;
}

function makeSoftCircleSprite(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.45, 'rgba(255,252,242,0.68)');
  g.addColorStop(1, 'rgba(255,248,235,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Pooled Zero-GC WebGL2 Particle System for:
 *  - Sunlit floating flour dust motes catching diagonal window sunbeams
 *  - Translucent curling steam rising off freshly pulled loaves
 *  - Soft flour puff clouds on 1-finger dough shaping/scoring
 *  - Golden butter-glaze sparkles & ribbon-wrap golden wheat confetti
 */
export class BakeryParticles {
  private readonly maxCount: number;
  private pool: ParticleItem[] = [];
  private positions: Float32Array;
  private colors: Float32Array;
  private sizes: Float32Array;
  private geometry: THREE.BufferGeometry;
  public points: THREE.Points;

  // Ambient floating sunlit flour dust motes (always gently drifting)
  private motesGeometry: THREE.BufferGeometry;
  public motesPoints: THREE.Points;
  private moteCount: number;
  private motePhases: Float32Array;
  private moteFrame = 0;

  constructor(scene: THREE.Scene, isMobile = false) {
    this.maxCount = isMobile ? 120 : 220;
    this.moteCount = isMobile ? 28 : 56;
    const sprite = makeSoftCircleSprite();

    // 1. Pooled interactive VFX particles
    this.positions = new Float32Array(this.maxCount * 3);
    this.colors = new Float32Array(this.maxCount * 3);
    this.sizes = new Float32Array(this.maxCount);

    for (let i = 0; i < this.maxCount; i++) {
      this.pool.push({
        active: false,
        kind: 'flour',
        pos: new THREE.Vector3(0, -50, 0),
        vel: new THREE.Vector3(),
        age: 0,
        life: 1,
        size: 0.1,
        color: new THREE.Color(1, 1, 1),
      });
      this.positions[i * 3 + 1] = -50;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setAttribute('size', new THREE.BufferAttribute(this.sizes, 1));

    const mat = new THREE.PointsMaterial({
      size: 0.24,
      map: sprite,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      vertexColors: true,
      blending: THREE.NormalBlending,
      sizeAttenuation: true,
    });

    this.points = new THREE.Points(this.geometry, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);

    // 2. Ambient diagonal-sunbeam floating flour motes
    const motePos = new Float32Array(this.moteCount * 3);
    this.motePhases = new Float32Array(this.moteCount);
    for (let i = 0; i < this.moteCount; i++) {
      motePos[i * 3] = -2.1 + Math.random() * 4.2;
      motePos[i * 3 + 1] = 0.75 + Math.random() * 2.1;
      motePos[i * 3 + 2] = -1.6 + Math.random() * 3.2;
      this.motePhases[i] = Math.random() * Math.PI * 2;
    }
    this.motesGeometry = new THREE.BufferGeometry();
    this.motesGeometry.setAttribute('position', new THREE.BufferAttribute(motePos, 3));

    const moteMat = new THREE.PointsMaterial({
      size: 0.085,
      map: sprite,
      color: 0xfff0c8,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.motesPoints = new THREE.Points(this.motesGeometry, moteMat);
    this.motesPoints.frustumCulled = false;
    scene.add(this.motesPoints);
  }

  private spawn(
    kind: ParticleItem['kind'],
    origin: THREE.Vector3,
    vel: THREE.Vector3,
    life: number,
    size: number,
    colorHex: number
  ): void {
    const slot = this.pool.find((p) => !p.active);
    if (!slot) return;
    slot.active = true;
    slot.kind = kind;
    slot.pos.copy(origin);
    slot.vel.copy(vel);
    slot.age = 0;
    slot.life = life;
    slot.size = size;
    slot.color.setHex(colorHex);
  }

  /** Soft cream-white flour cloud puff when shaping & scoring dough on marble slab */
  public emitFlourPuff(origin: THREE.Vector3, count = 14): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.25 + Math.random() * 0.55;
      this.spawn(
        'flour',
        new THREE.Vector3(
          origin.x + (Math.random() - 0.5) * 0.22,
          origin.y + 0.06 + Math.random() * 0.06,
          origin.z + (Math.random() - 0.5) * 0.22
        ),
        new THREE.Vector3(Math.cos(ang) * spd, 0.35 + Math.random() * 0.5, Math.sin(ang) * spd),
        0.55 + Math.random() * 0.35,
        0.22,
        0xfcf6e8
      );
    }
  }

  /** Crisp translucent steam curls rising from hot baked loaves */
  public emitSteamCurl(origin: THREE.Vector3, count = 5): void {
    for (let i = 0; i < count; i++) {
      this.spawn(
        'steam',
        new THREE.Vector3(
          origin.x + (Math.random() - 0.5) * 0.16,
          origin.y + 0.10,
          origin.z + (Math.random() - 0.5) * 0.16
        ),
        new THREE.Vector3((Math.random() - 0.5) * 0.10, 0.42 + Math.random() * 0.28, (Math.random() - 0.5) * 0.10),
        1.15 + Math.random() * 0.55,
        0.30,
        0xfff9ee
      );
    }
  }

  /** Golden butter-glaze sparkle sweep */
  public emitGlazeSparkle(origin: THREE.Vector3, count = 18): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.4 + Math.random() * 0.7;
      this.spawn(
        'sparkle',
        new THREE.Vector3(
          origin.x + (Math.random() - 0.5) * 0.24,
          origin.y + 0.14,
          origin.z + (Math.random() - 0.5) * 0.24
        ),
        new THREE.Vector3(Math.cos(ang) * spd, 0.65 + Math.random() * 0.6, Math.sin(ang) * spd),
        0.65 + Math.random() * 0.35,
        0.20,
        i % 2 === 0 ? 0xffd75e : 0xfff5c0
      );
    }
  }

  /** Ribbon-tie golden wheat spark confetti on order dispatch */
  public emitWheatConfetti(origin: THREE.Vector3, count = 24): void {
    const palette = [0xffcf48, 0xf2a52b, 0xffe999, 0xfff7dc];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.55 + Math.random() * 1.05;
      this.spawn(
        'confetti',
        origin.clone().add(new THREE.Vector3(0, 0.2, 0)),
        new THREE.Vector3(Math.cos(ang) * spd, 1.15 + Math.random() * 0.85, Math.sin(ang) * spd),
        0.85 + Math.random() * 0.45,
        0.22,
        palette[i % palette.length]
      );
    }
  }

  /** Warm amber embers shimmering inside brick oven */
  public emitOvenEmber(origin: THREE.Vector3): void {
    this.spawn(
      'ember',
      new THREE.Vector3(
        origin.x + (Math.random() - 0.5) * 0.75,
        origin.y + 0.04,
        origin.z + (Math.random() - 0.5) * 0.45
      ),
      new THREE.Vector3((Math.random() - 0.5) * 0.14, 0.32 + Math.random() * 0.3, (Math.random() - 0.5) * 0.14),
      0.7 + Math.random() * 0.5,
      0.14,
      Math.random() > 0.4 ? 0xff7b29 : 0xffbe42
    );
  }

  public update(dt: number, elapsed: number, rushActive: boolean): void {
    // 1. Update pooled VFX
    let dirty = false;
    for (let i = 0; i < this.maxCount; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      dirty = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        this.positions[i * 3 + 1] = -50;
        continue;
      }

      const t = p.age / p.life;
      if (p.kind === 'flour') {
        p.vel.multiplyScalar(1 - Math.min(0.95, dt * 3.2));
        p.vel.y -= dt * 0.45;
      } else if (p.kind === 'steam') {
        p.pos.x += Math.sin(elapsed * 2.4 + i) * dt * 0.18;
      } else if (p.kind === 'confetti') {
        p.vel.y -= dt * 2.4;
        p.vel.multiplyScalar(1 - dt * 1.1);
      } else if (p.kind === 'sparkle') {
        p.vel.y -= dt * 0.9;
      }

      p.pos.addScaledVector(p.vel, dt);
      this.positions[i * 3] = p.pos.x;
      this.positions[i * 3 + 1] = p.pos.y;
      this.positions[i * 3 + 2] = p.pos.z;

      const fade = 1.0 - t * t;
      this.colors[i * 3] = p.color.r * fade;
      this.colors[i * 3 + 1] = p.color.g * fade;
      this.colors[i * 3 + 2] = p.color.b * fade;
      this.sizes[i] = p.size * (p.kind === 'steam' ? 1.0 + t * 0.8 : fade);
    }

    if (dirty) {
      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.attributes.color.needsUpdate = true;
    }

    // 2. Update sunlit floating flour dust motes (throttle buffer upload every 2nd frame for smooth mobile FPS)
    this.moteFrame++;
    if (this.moteFrame % 2 === 0) {
      const mAttr = this.motesGeometry.attributes.position as THREE.BufferAttribute;
      const arr = mAttr.array as Float32Array;
      const speedMul = (rushActive ? 1.85 : 1.0) * 2.0;
      for (let i = 0; i < this.moteCount; i++) {
        const ph = this.motePhases[i];
        arr[i * 3] += Math.sin(elapsed * 0.42 + ph) * dt * 0.08 * speedMul;
        arr[i * 3 + 1] += dt * (0.045 + 0.03 * Math.cos(ph)) * speedMul;
        arr[i * 3 + 2] += Math.cos(elapsed * 0.35 + ph * 1.4) * dt * 0.06 * speedMul;
        if (arr[i * 3 + 1] > 2.95) {
          arr[i * 3 + 1] = 0.72;
          arr[i * 3] = -2.0 + Math.random() * 4.0;
        }
      }
      mAttr.needsUpdate = true;
      const moteMat = this.motesPoints.material as THREE.PointsMaterial;
      moteMat.color.setHex(rushActive ? 0xffd561 : 0xfff0c8);
      moteMat.opacity = rushActive ? 0.72 : 0.42;
    }
  }
}
