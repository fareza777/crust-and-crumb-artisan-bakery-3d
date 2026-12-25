import * as THREE from 'three';
import { createWarmBakeryEnvironment } from './OvenBakeShader';

/**
 * Interactive 360-Degree 3D Pastry Studio Turntable Viewer!
 * Mounts inside the Artisan Ledger Inspect Modal and renders the real sculpted Blender 4.5 3D pastry
 * perched on a rotating fluted antique-brass & Carrara marble pedestal under sunlit studio lighting.
 */
export class PastryTurntable {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pivot = new THREE.Group();
  private rafId = 0;
  private disposed = false;
  private dragging = false;
  private lastX = 0;
  private rotVel = 0.65;
  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, pastryTemplate: THREE.Object3D | null) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(canvas.clientWidth || 280, canvas.clientHeight || 220, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene = new THREE.Scene();
    this.scene.environment = createWarmBakeryEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.68;

    this.camera = new THREE.PerspectiveCamera(34, (canvas.clientWidth || 280) / (canvas.clientHeight || 220), 0.05, 10);
    this.camera.position.set(0, 0.34, 0.62);
    this.camera.lookAt(0, 0.08, 0);

    const hemi = new THREE.HemisphereLight('#FFF8E8', '#B88454', 1.1);
    const key = new THREE.DirectionalLight('#FFE8BC', 2.4);
    key.position.set(-1.2, 2.2, 1.6);
    const rim = new THREE.DirectionalLight('#FFD28A', 1.1);
    rim.position.set(1.4, 1.0, -1.2);
    this.scene.add(hemi, key, rim);

    // Fluted antique brass & marble bakery turntable pedestal + soft ambient contact shadow
    const brassMat = new THREE.MeshStandardMaterial({ color: '#DFAF4B', metalness: 0.84, roughness: 0.34 });
    const marbleMat = new THREE.MeshStandardMaterial({ color: '#FAF4E8', roughness: 0.28 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.032, 32), brassMat);
    base.position.y = -0.018;
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.012, 32), marbleMat);
    plate.position.y = 0.002;
    const contactCanvas = document.createElement('canvas');
    contactCanvas.width = 128;
    contactCanvas.height = 128;
    const cctx = contactCanvas.getContext('2d')!;
    const grad = cctx.createRadialGradient(64, 64, 10, 64, 64, 60);
    grad.addColorStop(0, 'rgba(65, 34, 12, 0.42)');
    grad.addColorStop(0.65, 'rgba(65, 34, 12, 0.16)');
    grad.addColorStop(1, 'rgba(65, 34, 12, 0.0)');
    cctx.fillStyle = grad;
    cctx.fillRect(0, 0, 128, 128);
    const contactTex = new THREE.CanvasTexture(contactCanvas);
    const contactDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.24),
      new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false })
    );
    contactDisc.rotation.x = -Math.PI / 2;
    contactDisc.position.y = 0.009;
    this.pivot.add(base, plate, contactDisc);

    if (pastryTemplate) {
      const clone = pastryTemplate.clone(true);
      clone.position.set(0, 0.012, 0);
      clone.scale.setScalar(1.08);
      this.pivot.add(clone);
    }

    this.scene.add(this.pivot);
    this.bindDrag();

    let prev = performance.now();
    const loop = (now: number) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      if (!this.dragging) {
        this.pivot.rotation.y += dt * this.rotVel;
        this.rotVel = THREE.MathUtils.lerp(this.rotVel, 0.65, dt * 2.0);
      }
      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private onDown = (e: PointerEvent) => {
    this.dragging = true;
    this.lastX = e.clientX;
    try { this.canvas.setPointerCapture(e.pointerId); } catch {}
  };

  private onMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastX;
    this.lastX = e.clientX;
    this.pivot.rotation.y += dx * 0.015;
    this.rotVel = dx * 0.18;
  };

  private onUp = () => {
    this.dragging = false;
  };

  private bindDrag(): void {
    this.canvas.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.canvas.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
    this.renderer.dispose();
  }
}
