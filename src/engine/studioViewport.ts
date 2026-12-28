import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { MannequinRig, type RigOverlayOptions } from './mannequinRig.ts';
import type { LoadedCustomRig } from './glbRetargeter.ts';
import type { EvaluatedPose } from '../biomechanics/types.ts';

export type ViewportMode = 'split' | 'single';
export type CameraPreset = 'three-quarter' | 'front' | 'side' | 'back' | 'top' | 'hands';

interface StudioSceneBundle {
  scene: THREE.Scene;
  rig: MannequinRig;
  floorTexture: THREE.CanvasTexture;
}

/**
 * Creates a crisp calibrated biomechanics treadmill texture (1.0 m major meter lines,
 * 0.25 m minor ticks, forward travel lane) so planted foot locking vs foot sliding
 * is immediately verifiable by eye.
 */
function createCalibratedFloorTexture(accentHex: string): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Matte graphite studio cyclorama surface
  ctx.fillStyle = '#181a1f';
  ctx.fillRect(0, 0, size, size);

  // Subtle micro-grain texture (avoids flat plastic look)
  ctx.fillStyle = 'rgba(255,255,255,0.015)';
  for (let i = 0; i < 420; i++) {
    const x = (i * 197) % size;
    const y = (i * 313) % size;
    ctx.fillRect(x, y, 2, 2);
  }

  // Minor 0.25 m ticks
  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const p = (size / 4) * i;
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
  }

  // Major 1.0 m precision meter border
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);

  // Centerline gauge tick
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.28;
  ctx.fillRect(size * 0.5 - 2, 0, 4, size);
  ctx.globalAlpha = 0.55;
  ctx.fillRect(size * 0.5 - 18, 0, 36, 4);
  ctx.globalAlpha = 1;

  // Meter calibration stamp
  ctx.fillStyle = 'rgba(226,232,240,0.34)';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText('1.00m', 14, 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.anisotropy = 8;
  return tex;
}

function buildStudioScene(mode: 'naive' | 'biomechanical'): StudioSceneBundle {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x121418);
  scene.fog = new THREE.Fog(0x121418, 7.5, 16.5);

  // Studio 3-point lighting
  const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e2028, 0.72);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.95);
  keyLight.position.set(2.8, 5.2, 3.6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 14;
  const d = 2.4;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(
    mode === 'biomechanical' ? 0x38bdf8 : 0xf97316,
    0.85,
  );
  rimLight.position.set(-3.2, 3.0, -3.4);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.45);
  fillLight.position.set(-2.5, 1.8, 2.2);
  scene.add(fillLight);

  // Calibrated 14 m x 14 m treadmill floor (1 tile = exact 1.00 m!)
  const floorTexture = createCalibratedFloorTexture(mode === 'biomechanical' ? '#22c55e' : '#ef4444');
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTexture,
    roughness: 0.88,
    metalness: 0.08,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), floorMat);
  floor.rotation.x = -Math.PI * 0.5;
  floor.receiveShadow = true;
  scene.add(floor);

  const rig = new MannequinRig(mode);
  scene.add(rig.group);

  return { scene, rig, floorTexture };
}

/**
 * Dual-Scene WebGL Renderer powering Split Compare (Left = Bad Prompt vs Right = Proper Setup)
 * and Single Studio modes with synchronized OrbitControls and camera presets.
 */
export class StudioViewport {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly naiveBundle: StudioSceneBundle;
  readonly properBundle: StudioSceneBundle;

  private viewportMode: ViewportMode = 'split';
  private customRig: LoadedCustomRig | null = null;
  private floorScrollM = 0;

  // Smooth camera preset interpolation
  private targetCamPos: THREE.Vector3 | null = null;
  private targetLookAt: THREE.Vector3 | null = null;
  private readonly container: HTMLElement;

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setScissorTest(true);

    this.container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.08, 40);
    this.camera.position.set(2.35, 1.55, 2.55);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.target.set(0, 0.92, 0);
    this.controls.minDistance = 0.55;
    this.controls.maxDistance = 8.5;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.addEventListener('start', () => {
      this.targetCamPos = null;
      this.targetLookAt = null;
    });

    this.naiveBundle = buildStudioScene('naive');
    this.properBundle = buildStudioScene('biomechanical');

    this.resize();
  }

  setViewportMode(mode: ViewportMode): void {
    this.viewportMode = mode;
    this.clearTrails();
  }

  getViewportMode(): ViewportMode {
    return this.viewportMode;
  }

  setCameraPreset(preset: CameraPreset): void {
    const presets: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
      'three-quarter': { pos: [2.35, 1.55, 2.55], target: [0, 0.92, 0] },
      front: { pos: [0.02, 1.18, 3.25], target: [0, 0.92, 0] },
      side: { pos: [3.25, 1.02, 0.02], target: [0, 0.9, 0] },
      back: { pos: [-0.02, 1.18, -3.25], target: [0, 0.92, 0] },
      top: { pos: [0.01, 3.85, 0.45], target: [0, 0.85, 0] },
      hands: { pos: [1.18, 1.06, 0.85], target: [0.16, 0.96, 0.05] },
    };
    const p = presets[preset];
    this.targetCamPos = new THREE.Vector3(...p.pos);
    this.targetLookAt = new THREE.Vector3(...p.target);
  }

  attachCustomRig(rig: LoadedCustomRig | null): void {
    if (this.customRig) {
      this.properBundle.scene.remove(this.customRig.root);
      this.customRig.dispose();
      this.customRig = null;
    }
    this.customRig = rig;
    if (rig) {
      this.properBundle.scene.add(rig.root);
      this.properBundle.rig.setVisible(false);
    } else {
      this.properBundle.rig.setVisible(true);
    }
  }

  getExportRoot(): THREE.Object3D {
    return this.customRig ? this.customRig.root : this.properBundle.rig.bones.root;
  }

  clearTrails(): void {
    this.naiveBundle.rig.clearTrails();
    this.properBundle.rig.clearTrails();
  }

  resize(): void {
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    this.renderer.setSize(w, h, false);
  }

  /**
   * Updates both rigs, scrolls the calibrated treadmill floor by exact physical distance
   * `forwardSpeedMps * dt`, and renders Split or Single viewports.
   */
  renderFrame(
    naivePose: EvaluatedPose,
    properPose: EvaluatedPose,
    overlays: RigOverlayOptions,
    dtSec: number,
    isPlaying: boolean,
  ): void {
    // Smooth camera preset transition
    if (this.targetCamPos && this.targetLookAt) {
      this.camera.position.lerp(this.targetCamPos, 0.14);
      this.controls.target.lerp(this.targetLookAt, 0.14);
      if (
        this.camera.position.distanceTo(this.targetCamPos) < 0.015 &&
        this.controls.target.distanceTo(this.targetLookAt) < 0.015
      ) {
        this.targetCamPos = null;
        this.targetLookAt = null;
      }
    }
    this.controls.update();

    // Advance treadmill floor by exact distance traveled (1 texture repeat = 1.00 m!)
    if (isPlaying && dtSec > 0) {
      this.floorScrollM = (this.floorScrollM + properPose.forwardSpeedMps * dtSec) % 1000;
      this.naiveBundle.floorTexture.offset.y = this.floorScrollM;
      this.properBundle.floorTexture.offset.y = this.floorScrollM;
    }

    // Apply poses
    this.properBundle.rig.applyPose(properPose, overlays, isPlaying);
    if (this.customRig) {
      this.customRig.applyPose(properPose);
      this.customRig.setVisualOverlays(overlays.showClayMode, overlays.showSkeleton);
    }
    if (this.viewportMode === 'split') {
      this.naiveBundle.rig.applyPose(naivePose, overlays, isPlaying);
    }

    const canvas = this.renderer.domElement;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width <= 0 || height <= 0) return;

    if (this.viewportMode === 'split') {
      const halfW = Math.floor(width * 0.5);
      const rightW = width - halfW;

      this.camera.aspect = halfW / height;
      this.camera.updateProjectionMatrix();

      // LEFT: Bad Prompt (Naive FK)
      this.renderer.setViewport(0, 0, halfW, height);
      this.renderer.setScissor(0, 0, halfW, height);
      this.renderer.render(this.naiveBundle.scene, this.camera);

      // RIGHT: Proper Biomechanical Setup (7-Tip Pipeline)
      this.camera.aspect = rightW / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setViewport(halfW, 0, rightW, height);
      this.renderer.setScissor(halfW, 0, rightW, height);
      this.renderer.render(this.properBundle.scene, this.camera);
    } else {
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setViewport(0, 0, width, height);
      this.renderer.setScissor(0, 0, width, height);
      this.renderer.render(this.properBundle.scene, this.camera);
    }
  }
}
