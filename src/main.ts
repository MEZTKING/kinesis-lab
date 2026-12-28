import './style.css';
import {
  BIOMECHANICS_PRESETS,
  clonePresetParams,
  getPresetById,
} from './biomechanics/presets.ts';
import { JOINT_LIMIT_DESCRIPTORS } from './biomechanics/limits.ts';
import { computeCycleMetrics, evaluateLocomotionPose } from './biomechanics/locomotionSolver.ts';
import { runAutomatedQAAudit } from './biomechanics/qaAuditor.ts';
import type {
  AnatomicalLimits,
  BiomechanicsPreset,
  EvaluatedPose,
  GaitParams,
  GaitPresetId,
  QAAuditReport,
} from './biomechanics/types.ts';
import type { RigOverlayOptions } from './engine/mannequinRig.ts';
import { loadAndRetargetGLB } from './engine/glbRetargeter.ts';
import { StudioViewport, type CameraPreset } from './engine/studioViewport.ts';
import { compileBiomechanicalAIPrompt, type TargetPlatform } from './export/promptCompiler.ts';
import {
  exportAnimatedGLB,
  exportBlenderPythonScript,
  exportKeyframesJSON,
  exportQAReportMarkdown,
} from './export/exporters.ts';
import { renderArmPhaseSVG } from './ui/phaseChart.ts';

interface SliderConfig<K extends keyof GaitParams> {
  key: K;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  format?: (v: number) => string;
}

class KinesisStudioApp {
  private preset: BiomechanicsPreset = BIOMECHANICS_PRESETS[0];
  private params: GaitParams = clonePresetParams(this.preset);
  private overlays: RigOverlayOptions = {
    showFootContacts: true,
    showComPlumb: true,
    showTrails: false,
    showSkeleton: false,
    showViolationGlow: true,
  };

  private viewport: StudioViewport;
  private isPlaying = true;
  private playbackSpeed = 1.0;
  private phase = 0;
  private lastTimestamp = performance.now();
  private uiTickAccum = 0;

  private properAudit: QAAuditReport;
  private naiveAudit: QAAuditReport;
  private promptPlatform: TargetPlatform = 'generic-ai';
  private toastTimer: number | null = null;

  constructor() {
    const mount = document.getElementById('canvas-mount')!;
    this.viewport = new StudioViewport(mount);

    this.properAudit = runAutomatedQAAudit(this.params, 'biomechanical');
    this.naiveAudit = runAutomatedQAAudit(this.params, 'naive');

    this.initPresetDropdown();
    this.buildSliders();
    this.buildLimitsPanel();
    this.bindControls();
    this.bindDragAndDrop();

    this.renderResearchBrief();
    this.renderDerivedMetrics();
    this.renderGaitPhaseTracks();
    this.renderQAAudit();
    this.refreshPromptOutput();

    window.addEventListener('resize', () => this.viewport.resize());
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        e.preventDefault();
        this.togglePlayback();
      }
    });

    requestAnimationFrame((ts) => this.loop(ts));
  }

  private initPresetDropdown(): void {
    const select = document.getElementById('preset-select') as HTMLSelectElement;
    select.innerHTML = BIOMECHANICS_PRESETS.map(
      (p) => `<option value="${p.id}">${p.category} · ${p.name}</option>`,
    ).join('');
    select.value = this.preset.id;
    select.addEventListener('change', () => {
      this.applyPreset(select.value as GaitPresetId);
    });
  }

  private applyPreset(id: GaitPresetId): void {
    this.preset = getPresetById(id);
    this.params = clonePresetParams(this.preset);
    this.viewport.clearTrails();
    this.syncAllInputsFromParams();
    this.renderResearchBrief();
    this.onParamsChanged();
    this.showToast(`Loaded preset: ${this.preset.name}`);
  }

  private buildSliders(): void {
    const gaitConfigs: Array<SliderConfig<keyof GaitParams>> = [
      { key: 'cadenceSpm', label: 'Cadence', min: 60, max: 215, step: 1, unit: ' SPM' },
      { key: 'strideLengthM', label: 'Stride Length', min: 0.6, max: 3.2, step: 0.02, unit: ' m', format: (v) => v.toFixed(2) },
      { key: 'torsoLeanDeg', label: 'Torso Forward Lean', min: -5, max: 26, step: 0.5, unit: '°', format: (v) => v.toFixed(1) },
      { key: 'dutyFactor', label: 'Stance Duty Factor', min: 0.24, max: 0.68, step: 0.01, unit: '%', format: (v) => (v * 100).toFixed(0) },
      { key: 'verticalBounceCm', label: 'Vertical CoM Bounce', min: 0.5, max: 12, step: 0.2, unit: ' cm', format: (v) => v.toFixed(1) },
      { key: 'stepWidthCm', label: 'Step Width', min: 8, max: 28, step: 0.5, unit: ' cm', format: (v) => v.toFixed(1) },
      { key: 'footClearanceCm', label: 'Swing Foot Clearance', min: 3, max: 32, step: 0.5, unit: ' cm', format: (v) => v.toFixed(1) },
      { key: 'pelvisHeightOffsetCm', label: 'Pelvis Crouch Offset', min: -16, max: 2, step: 0.5, unit: ' cm', format: (v) => v.toFixed(1) },
    ];

    const ikConfigs: Array<SliderConfig<keyof GaitParams>> = [
      { key: 'ikSoftExtension', label: 'IK Soft-Knee Damping', min: 0, max: 1, step: 0.05, unit: '%', format: (v) => (v * 100).toFixed(0) },
    ];

    const spineConfigs: Array<SliderConfig<keyof GaitParams>> = [
      { key: 'pelvisYawDeg', label: 'Pelvis Axial Yaw', min: 0, max: 20, step: 0.5, unit: '°', format: (v) => v.toFixed(1) },
      { key: 'pelvisObliquityDeg', label: 'Pelvis Obliquity (Hip Drop)', min: 0, max: 12, step: 0.2, unit: '°', format: (v) => v.toFixed(1) },
      { key: 'pelvisSwayCm', label: 'Lateral CoM Sway', min: 0, max: 6, step: 0.2, unit: ' cm', format: (v) => v.toFixed(1) },
      { key: 'torsoCounterRotationRatio', label: 'Thoracic Counter-Rotation', min: 0, max: 1.5, step: 0.05, unit: '×', format: (v) => v.toFixed(2) },
      { key: 'headStabilizationGain', label: 'Head Gaze Stabilization', min: 0, max: 1, step: 0.02, unit: '%', format: (v) => (v * 100).toFixed(0) },
    ];

    const armConfigs: Array<SliderConfig<keyof GaitParams>> = [
      { key: 'armSwingDeg', label: 'Shoulder Swing Amplitude', min: 0, max: 64, step: 1, unit: '°' },
      { key: 'elbowBaseFlexionDeg', label: 'Elbow Base Flexion', min: 2, max: 110, step: 1, unit: '°' },
      { key: 'elbowLagDeg', label: 'Elbow Timing Offset (Lag)', min: 0, max: 65, step: 1, unit: '°' },
      { key: 'wristLagDeg', label: 'Wrist Timing Offset (Lag)', min: 0, max: 95, step: 1, unit: '°' },
      { key: 'wristFollowThroughDeg', label: 'Wrist Follow-Through', min: 0, max: 35, step: 1, unit: '°' },
      { key: 'handCurl', label: 'Natural Finger Curl', min: 0, max: 1, step: 0.02, unit: '%', format: (v) => (v * 100).toFixed(0) },
    ];

    this.mountSliders(document.getElementById('gait-sliders')!, gaitConfigs);
    this.mountSliders(document.getElementById('ik-sliders')!, ikConfigs);
    this.mountSliders(document.getElementById('spine-sliders')!, spineConfigs);
    this.mountSliders(document.getElementById('arm-sliders')!, armConfigs);
  }

  private mountSliders(container: HTMLElement, configs: Array<SliderConfig<keyof GaitParams>>): void {
    container.innerHTML = '';
    for (const cfg of configs) {
      const val = Number(this.params[cfg.key]);
      const fmt = cfg.format ?? ((v: number) => `${v.toFixed(0)}`);
      const row = document.createElement('div');
      row.className = 'slider-field';
      row.innerHTML = `
        <div class="slider-meta">
          <label for="slider-${cfg.key}">${cfg.label}</label>
          <span id="val-${cfg.key}" class="slider-val">${fmt(val)}${cfg.unit}</span>
        </div>
        <input
          id="slider-${cfg.key}"
          class="studio-range"
          type="range"
          min="${cfg.min}"
          max="${cfg.max}"
          step="${cfg.step}"
          value="${val}"
          data-param="${cfg.key}"
        />
      `;
      const input = row.querySelector('input')!;
      const out = row.querySelector('.slider-val')!;
      input.addEventListener('input', () => {
        const next = Number(input.value);
        (this.params[cfg.key] as number) = next;
        out.textContent = `${fmt(next)}${cfg.unit}`;
        this.onParamsChanged();
      });
      container.appendChild(row);
    }
  }

  private buildLimitsPanel(): void {
    const container = document.getElementById('limits-list')!;
    container.innerHTML = '';

    for (const desc of JOINT_LIMIT_DESCRIPTORS) {
      const lim = this.params.limits[desc.key];
      const card = document.createElement('div');
      card.className = 'limit-card';
      card.id = `limit-card-${desc.key}`;
      card.innerHTML = `
        <div class="limit-head">
          <strong>${desc.label}</strong>
          <span id="limit-live-${desc.key}" class="limit-live mono">0.0°</span>
        </div>
        <div class="limit-note">${desc.anatomyNote}</div>
        <div class="rom-bar">
          <div id="rom-safe-${desc.key}" class="rom-safe-zone"></div>
          <div id="rom-marker-${desc.key}" class="rom-marker"></div>
        </div>
        <div class="limit-inputs">
          <label class="limit-input-pair">
            <span>Min (${desc.unit})</span>
            <input id="limit-min-${desc.key}" class="limit-num" type="number" min="${desc.sliderMin}" max="${desc.sliderMax}" step="1" value="${lim.min}" />
          </label>
          <label class="limit-input-pair">
            <span>Max (${desc.unit})</span>
            <input id="limit-max-${desc.key}" class="limit-num" type="number" min="${desc.sliderMin}" max="${desc.sliderMax}" step="1" value="${lim.max}" />
          </label>
        </div>
      `;

      const minEl = card.querySelector(`#limit-min-${desc.key}`) as HTMLInputElement;
      const maxEl = card.querySelector(`#limit-max-${desc.key}`) as HTMLInputElement;

      const handleUpdate = () => {
        const minVal = Number(minEl.value);
        const maxVal = Number(maxEl.value);
        if (Number.isFinite(minVal) && Number.isFinite(maxVal) && minVal < maxVal) {
          this.params.limits[desc.key].min = minVal;
          this.params.limits[desc.key].max = maxVal;
          this.onParamsChanged();
        }
      };
      minEl.addEventListener('change', handleUpdate);
      maxEl.addEventListener('change', handleUpdate);
      container.appendChild(card);
    }
  }

  private syncAllInputsFromParams(): void {
    document.querySelectorAll<HTMLInputElement>('input[data-param]').forEach((el) => {
      const key = el.dataset.param as keyof GaitParams;
      const val = Number(this.params[key]);
      el.value = String(val);
      const valSpan = document.getElementById(`val-${key}`);
      if (valSpan) {
        const unit = valSpan.textContent?.replace(/[-0-9.]+/, '') ?? '';
        const formatted =
          key === 'dutyFactor' || key === 'ikSoftExtension' || key === 'headStabilizationGain' || key === 'handCurl'
            ? (val * 100).toFixed(0)
            : key === 'strideLengthM' || key === 'torsoCounterRotationRatio'
              ? val.toFixed(2)
              : ['torsoLeanDeg', 'verticalBounceCm', 'stepWidthCm', 'footClearanceCm', 'pelvisHeightOffsetCm', 'pelvisYawDeg', 'pelvisObliquityDeg', 'pelvisSwayCm'].includes(key)
                ? val.toFixed(1)
                : val.toFixed(0);
        valSpan.textContent = `${formatted}${unit}`;
      }
    });

    (document.getElementById('ctrl-use-ik') as HTMLInputElement).checked = this.params.useFootPlantIK;
    (document.getElementById('ctrl-limits-enabled') as HTMLInputElement).checked = this.params.limits.enabled;

    for (const desc of JOINT_LIMIT_DESCRIPTORS) {
      const lim = this.params.limits[desc.key];
      const minEl = document.getElementById(`limit-min-${desc.key}`) as HTMLInputElement | null;
      const maxEl = document.getElementById(`limit-max-${desc.key}`) as HTMLInputElement | null;
      if (minEl) minEl.value = String(lim.min);
      if (maxEl) maxEl.value = String(lim.max);
    }
  }

  private bindControls(): void {
    // Viewport Mode (Split vs Single)
    const btnSplit = document.getElementById('btn-mode-split')!;
    const btnSingle = document.getElementById('btn-mode-single')!;
    const stage = document.getElementById('viewport-stage')!;
    const divider = document.getElementById('split-divider')!;
    const hudLeft = document.getElementById('hud-left')!;
    const hudRightLabel = document.getElementById('hud-right-label')!;

    const setMode = (mode: 'split' | 'single') => {
      this.viewport.setViewportMode(mode);
      btnSplit.classList.toggle('active', mode === 'split');
      btnSingle.classList.toggle('active', mode === 'single');
      stage.classList.toggle('single-mode', mode === 'single');
      divider.classList.toggle('hidden', mode === 'single');
      hudLeft.classList.toggle('hidden', mode === 'single');
      hudRightLabel.textContent =
        mode === 'split'
          ? 'RIGHT · PROPER SETUP (7-TIP PIPELINE)'
          : 'STUDIO · BIOMECHANICAL RIG (7-TIP PIPELINE)';
    };
    btnSplit.addEventListener('click', () => setMode('split'));
    btnSingle.addEventListener('click', () => setMode('single'));

    // Camera presets
    document.querySelectorAll<HTMLButtonElement>('.cam-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.cam-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.viewport.setCameraPreset(btn.dataset.cam as CameraPreset);
      });
    });

    // Overlays
    const bindChip = (id: string, key: keyof RigOverlayOptions) => {
      const btn = document.getElementById(id)!;
      btn.addEventListener('click', () => {
        this.overlays[key] = !this.overlays[key];
        btn.classList.toggle('active', this.overlays[key]);
        if (key === 'showTrails' && !this.overlays[key]) {
          this.viewport.clearTrails();
        }
      });
    };
    bindChip('toggle-contacts', 'showFootContacts');
    bindChip('toggle-com', 'showComPlumb');
    bindChip('toggle-trails', 'showTrails');
    bindChip('toggle-skeleton', 'showSkeleton');

    // Inspector Tabs
    const switchTab = (tabId: string) => {
      document.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
        const active = btn.dataset.tab === tabId;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll<HTMLElement>('.inspector-panel').forEach((panel) => {
        panel.classList.toggle('active', panel.id === `panel-${tabId}`);
      });
    };
    document.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab!));
    });
    document.getElementById('btn-quick-export')!.addEventListener('click', () => {
      switchTab('export');
      this.refreshPromptOutput();
    });

    // Core Switches
    document.getElementById('ctrl-use-ik')!.addEventListener('change', (e) => {
      this.params.useFootPlantIK = (e.target as HTMLInputElement).checked;
      this.onParamsChanged();
    });
    document.getElementById('ctrl-limits-enabled')!.addEventListener('change', (e) => {
      this.params.limits.enabled = (e.target as HTMLInputElement).checked;
      this.onParamsChanged();
    });
    document.getElementById('btn-reset-preset')!.addEventListener('click', () => {
      this.applyPreset(this.preset.id);
    });
    document.getElementById('btn-rerun-qa')!.addEventListener('click', () => {
      this.onParamsChanged();
      this.showToast(`QA Audit complete: Proper ${this.properAudit.score}/100 vs Naive ${this.naiveAudit.score}/100`);
    });

    // Transport Controls
    document.getElementById('btn-play-pause')!.addEventListener('click', () => this.togglePlayback());
    document.getElementById('btn-step-back')!.addEventListener('click', () => {
      this.setPlaying(false);
      this.phase = (this.phase - 1 / 60 + 1) % 1;
      this.syncScrubberUI();
    });
    document.getElementById('btn-step-fwd')!.addEventListener('click', () => {
      this.setPlaying(false);
      this.phase = (this.phase + 1 / 60) % 1;
      this.syncScrubberUI();
    });
    document.querySelectorAll<HTMLButtonElement>('.speed-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.speed-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.playbackSpeed = Number(btn.dataset.speed);
      });
    });

    const scrubber = document.getElementById('phase-scrubber') as HTMLInputElement;
    scrubber.addEventListener('input', () => {
      this.setPlaying(false);
      this.phase = Number(scrubber.value) / 1000;
      this.syncScrubberUI();
    });

    // GLB Import
    const fileInput = document.getElementById('glb-file-input') as HTMLInputElement;
    document.getElementById('btn-import-glb')!.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (file) void this.handleGLBFile(file);
      fileInput.value = '';
    });
    document.getElementById('btn-clear-glb')!.addEventListener('click', () => {
      this.viewport.attachCustomRig(null);
      document.getElementById('btn-clear-glb')!.classList.add('hidden');
      document.getElementById('custom-rig-banner')!.classList.add('hidden');
      this.showToast('Restored built-in biomechanical mannequin rig');
    });

    // Prompt Compiler & Exports
    const platformSelect = document.getElementById('prompt-platform') as HTMLSelectElement;
    platformSelect.addEventListener('change', () => {
      this.promptPlatform = platformSelect.value as TargetPlatform;
      this.refreshPromptOutput();
    });
    document.getElementById('btn-copy-prompt')!.addEventListener('click', async () => {
      const txt = (document.getElementById('ai-prompt-output') as HTMLTextAreaElement).value;
      try {
        await navigator.clipboard.writeText(txt);
        this.showToast('Copied 7-Tip Biomechanical AI Prompt to clipboard');
      } catch {
        this.showToast('Select and copy the prompt text from the box');
      }
    });

    document.getElementById('btn-export-glb')!.addEventListener('click', async () => {
      try {
        await exportAnimatedGLB(this.viewport.getExportRoot(), this.preset, this.params);
        this.showToast(`Exported kinesis-${this.preset.id}-biomechanical.glb`);
      } catch (err) {
        this.showToast(`GLB export failed: ${(err as Error).message}`);
      }
    });
    document.getElementById('btn-export-json')!.addEventListener('click', () => {
      exportKeyframesJSON(this.preset, this.params, this.properAudit);
      this.showToast(`Exported kinesis-${this.preset.id}-spec.json`);
    });
    document.getElementById('btn-export-blender')!.addEventListener('click', () => {
      exportBlenderPythonScript(this.preset, this.params);
      this.showToast(`Exported kinesis-${this.preset.id}-blender.py`);
    });
    document.getElementById('btn-export-qa-md')!.addEventListener('click', () => {
      exportQAReportMarkdown(this.preset, this.params);
      this.showToast(`Exported kinesis-${this.preset.id}-qa-report.md`);
    });
  }

  private bindDragAndDrop(): void {
    const stage = document.getElementById('viewport-stage')!;
    const overlay = document.getElementById('dropzone-overlay')!;
    let dragDepth = 0;

    stage.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragDepth++;
      overlay.classList.remove('hidden');
    });
    stage.addEventListener('dragover', (e) => e.preventDefault());
    stage.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) overlay.classList.add('hidden');
    });
    stage.addEventListener('drop', (e) => {
      e.preventDefault();
      dragDepth = 0;
      overlay.classList.add('hidden');
      const file = e.dataTransfer?.files?.[0];
      if (file && /\.(glb|gltf)$/i.test(file.name)) {
        void this.handleGLBFile(file);
      } else if (file) {
        this.showToast('Please drop a .glb or .gltf 3D model file');
      }
    });
  }

  private async handleGLBFile(file: File): Promise<void> {
    try {
      this.showToast(`Loading & retargeting ${file.name}...`);
      const rig = await loadAndRetargetGLB(file);
      this.viewport.attachCustomRig(rig);
      document.getElementById('btn-clear-glb')!.classList.remove('hidden');
      const banner = document.getElementById('custom-rig-banner')!;
      banner.classList.remove('hidden');
      document.getElementById('custom-rig-name')!.textContent = `Custom Rig: ${rig.fileName}`;
      document.getElementById('custom-rig-bones')!.textContent = `${rig.mappedCount}/17 bones mapped`;
      this.showToast(`Retargeted ${rig.fileName} (${rig.mappedCount} humanoid bones matched)`);
    } catch (err) {
      this.showToast(`Failed to load GLB: ${(err as Error).message}`);
    }
  }

  private togglePlayback(): void {
    this.setPlaying(!this.isPlaying);
  }

  private setPlaying(playing: boolean): void {
    this.isPlaying = playing;
    document.getElementById('btn-play-pause')!.textContent = playing ? 'Pause' : 'Play';
  }

  private onParamsChanged(): void {
    this.properAudit = runAutomatedQAAudit(this.params, 'biomechanical');
    this.naiveAudit = runAutomatedQAAudit(this.params, 'naive');
    this.renderDerivedMetrics();
    this.renderGaitPhaseTracks();
    this.renderQAAudit();
    this.refreshPromptOutput();
  }

  private renderResearchBrief(): void {
    const b = this.preset.biomechanicsBrief;
    document.getElementById('research-brief-body')!.innerHTML = `
      <div class="brief-item"><strong>Mechanics Model</strong>${b.mechanicsModel}</div>
      <div class="brief-item"><strong>Gait Phase Schedule</strong>${b.gaitPhases}</div>
      <div class="brief-item"><strong>Spinal &amp; Head Coupling</strong>${b.spinalCoupling}</div>
      <div class="brief-item"><strong>Arm Kinetic Chain</strong>${b.armChainNotes}</div>
      <div class="brief-item warning-note"><strong>Why Bad Prompts Fail</strong>${b.typicalFailureMode}</div>
    `;
  }

  private renderDerivedMetrics(): void {
    const { cycleDurationS, forwardSpeedMps, isRunningGait } = computeCycleMetrics(this.params);
    const kmh = forwardSpeedMps * 3.6;

    document.getElementById('gait-derived-bar')!.innerHTML = `
      <div class="metric-cell"><span>Speed</span><strong>${forwardSpeedMps.toFixed(2)} m/s</strong></div>
      <div class="metric-cell"><span>Cycle T</span><strong>${cycleDurationS.toFixed(2)} s</strong></div>
      <div class="metric-cell"><span>Regime</span><strong>${isRunningGait ? 'Flight Run' : 'Double Supp'}</strong></div>
    `;

    document.getElementById('hud-proper-telemetry')!.textContent =
      `${forwardSpeedMps.toFixed(2)} m/s (${kmh.toFixed(1)} km/h) · ${this.params.cadenceSpm} SPM · Duty ${(this.params.dutyFactor * 100).toFixed(0)}% · ${
        this.params.useFootPlantIK ? 'IK Stance Lock' : 'Pure FK (No IK)'
      }`;
  }

  private renderGaitPhaseTracks(): void {
    const dutyPct = Math.round(this.params.dutyFactor * 100);
    const swingPct = 100 - dutyPct;

    // Left Foot: Stance [0, dutyPct], Swing [dutyPct, 100]
    document.getElementById('track-left-foot')!.innerHTML = `
      <div class="phase-seg stance" style="left:0%;width:${dutyPct}%">${this.params.useFootPlantIK ? 'IK STANCE' : 'FK STANCE'} (${dutyPct}%)</div>
      <div class="phase-seg swing" style="left:${dutyPct}%;width:${swingPct}%">FK SWING (${swingPct}%)</div>
    `;

    // Right Foot shifted by 50%: Stance wraps around [50, 50 + dutyPct]
    const rStart = 50;
    const rEnd = rStart + dutyPct;
    let rightHtml = '';
    if (rEnd <= 100) {
      rightHtml = `
        <div class="phase-seg swing" style="left:0%;width:${rStart}%">FK SWING</div>
        <div class="phase-seg stance" style="left:${rStart}%;width:${dutyPct}%">${this.params.useFootPlantIK ? 'IK STANCE' : 'FK STANCE'}</div>
        <div class="phase-seg swing" style="left:${rEnd}%;width:${100 - rEnd}%"></div>
      `;
    } else {
      const wrapW = rEnd - 100;
      const midSwingW = rStart - wrapW;
      rightHtml = `
        <div class="phase-seg stance" style="left:0%;width:${wrapW}%">IK</div>
        <div class="phase-seg swing" style="left:${wrapW}%;width:${midSwingW}%">FK SWING (${swingPct}%)</div>
        <div class="phase-seg stance" style="left:${rStart}%;width:${100 - rStart}%">${this.params.useFootPlantIK ? 'IK STANCE' : 'FK STANCE'}</div>
      `;
    }
    document.getElementById('track-right-foot')!.innerHTML = rightHtml;

    // QA Markers on Timeline
    const markerWrap = document.getElementById('timeline-qa-markers')!;
    markerWrap.innerHTML = '';
    for (const flag of this.properAudit.timelineFlags) {
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = `qa-marker-pin ${flag.severity}`;
      pin.style.left = `${(flag.phase * 100).toFixed(2)}%`;
      pin.title = `${flag.label} — click to jump to frame`;
      pin.addEventListener('click', () => {
        this.setPlaying(false);
        this.phase = flag.phase;
        this.syncScrubberUI();
        this.showToast(`Jumped to ${(flag.phase * 100).toFixed(1)}%: ${flag.label}`);
      });
      markerWrap.appendChild(pin);
    }
  }

  private renderQAAudit(): void {
    const p = this.properAudit;
    const n = this.naiveAudit;

    const hudProperScore = document.getElementById('hud-proper-score')!;
    hudProperScore.textContent = `${p.score}/100`;
    hudProperScore.className = `hud-score ${p.overallStatus}`;

    const hudProperDot = document.getElementById('hud-proper-dot')!;
    hudProperDot.className = `hud-dot ${p.overallStatus}`;

    const hudNaiveScore = document.getElementById('hud-naive-score')!;
    hudNaiveScore.textContent = `${n.score}/100`;
    hudNaiveScore.className = `hud-score ${n.overallStatus}`;

    const naiveFails = n.checks.filter((c) => c.status !== 'pass').length;
    document.getElementById('hud-naive-tags')!.textContent =
      `${naiveFails}/5 QA fails · Slide ${n.metrics.maxFootSlideMms.toFixed(0)} mm/s · ${n.metrics.romViolationCount} ROM breaches`;

    const tabBadge = document.getElementById('tab-qa-badge')!;
    tabBadge.textContent = String(p.score);
    tabBadge.className = `tab-badge ${p.overallStatus}`;

    document.getElementById('qa-naive-score-big')!.textContent = `${n.score} / 100`;
    document.getElementById('qa-proper-score-big')!.textContent = `${p.score} / 100`;

    const list = document.getElementById('qa-checks-list')!;
    list.innerHTML = '';
    for (const check of p.checks) {
      const card = document.createElement('div');
      card.className = `qa-check-card ${check.status}`;
      card.innerHTML = `
        <div class="qa-check-top">
          <span class="qa-check-title">${check.title}</span>
          <span class="qa-pill ${check.status}">${check.status}</span>
        </div>
        <div class="qa-check-nums mono">
          <span>Measured: <strong>${check.valueLabel}</strong></span>
          <span>Target: ${check.thresholdLabel}</span>
        </div>
        <div class="qa-check-detail">${check.detail}</div>
      `;
      if (check.worstPhase !== null) {
        const jumpBtn = document.createElement('button');
        jumpBtn.type = 'button';
        jumpBtn.className = 'qa-jump-btn';
        jumpBtn.textContent = `Inspect frame @ ${(check.worstPhase * 100).toFixed(0)}%`;
        jumpBtn.addEventListener('click', () => {
          this.setPlaying(false);
          this.phase = check.worstPhase!;
          this.syncScrubberUI();
        });
        card.appendChild(jumpBtn);
      }
      list.appendChild(card);
    }
  }

  private refreshPromptOutput(): void {
    const out = document.getElementById('ai-prompt-output') as HTMLTextAreaElement;
    out.value = compileBiomechanicalAIPrompt(
      this.preset,
      this.params,
      this.properAudit,
      this.promptPlatform,
    );
  }

  private updateLiveROMGauges(pose: EvaluatedPose): void {
    const lookup: Record<Exclude<keyof AnatomicalLimits, 'enabled'>, number> = {
      elbowFlexion: pose.armPhaseTelemetry.leftElbowDeg,
      wristFlexion: pose.armPhaseTelemetry.leftWristFlexDeg,
      wristDeviation: pose.armPhaseTelemetry.leftWristDevDeg,
      forearmPronation: (pose.leftForearmTwistRad * 180) / Math.PI,
      kneeFlexion: (pose.leftKneeFlexRad * 180) / Math.PI,
      anklePitch: (pose.leftAnkleRot.x * 180) / Math.PI,
      hipFlexion: (-pose.leftHipRot.x * 180) / Math.PI,
      spineYaw: ((pose.spineRot.y + pose.chestRot.y) * 180) / Math.PI,
      neckYaw: ((pose.neckRot.y + pose.headRot.y) * 180) / Math.PI,
    };

    for (const desc of JOINT_LIMIT_DESCRIPTORS) {
      const lim = this.params.limits[desc.key];
      const angle = lookup[desc.key];
      const span = desc.sliderMax - desc.sliderMin;
      const toPct = (v: number) => Math.max(0, Math.min(100, ((v - desc.sliderMin) / span) * 100));

      const breached = angle < lim.min - 0.2 || angle > lim.max + 0.2;
      const card = document.getElementById(`limit-card-${desc.key}`);
      const liveEl = document.getElementById(`limit-live-${desc.key}`);
      const safeEl = document.getElementById(`rom-safe-${desc.key}`);
      const markerEl = document.getElementById(`rom-marker-${desc.key}`);

      if (card) card.classList.toggle('breached', breached);
      if (liveEl) {
        liveEl.textContent = `${angle.toFixed(1)}°`;
        liveEl.classList.toggle('breach', breached);
      }
      if (safeEl) {
        const leftPct = toPct(lim.min);
        const rightPct = toPct(lim.max);
        safeEl.style.left = `${leftPct}%`;
        safeEl.style.width = `${Math.max(1, rightPct - leftPct)}%`;
      }
      if (markerEl) {
        markerEl.style.left = `${toPct(angle)}%`;
        markerEl.classList.toggle('breach', breached);
      }
    }
  }

  private syncScrubberUI(): void {
    const scrubber = document.getElementById('phase-scrubber') as HTMLInputElement;
    scrubber.value = String(Math.round(this.phase * 1000));
    const pct = this.phase * 100;
    document.getElementById('phase-percent')!.textContent = `${pct.toFixed(1).padStart(5, '0')}%`;
    document.getElementById('phase-frame')!.textContent = `F${String(Math.round(this.phase * 60) % 60).padStart(2, '0')} / 60`;
    const playhead = document.getElementById('timeline-playhead')!;
    playhead.style.left = `calc(60px + (100% - 60px) * ${this.phase.toFixed(4)})`;
  }

  private showToast(message: string): void {
    const el = document.getElementById('toast')!;
    el.textContent = message;
    el.classList.remove('hidden');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.add('hidden'), 3200);
  }

  private loop(now: number): void {
    requestAnimationFrame((ts) => this.loop(ts));

    const dtSec = Math.min(0.05, Math.max(0, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;

    const { cycleDurationS } = computeCycleMetrics(this.params);
    const scaledDt = this.isPlaying ? dtSec * this.playbackSpeed : 0;
    if (this.isPlaying) {
      this.phase = (this.phase + scaledDt / cycleDurationS) % 1;
    }

    const properPose = evaluateLocomotionPose(this.phase, this.params, 'biomechanical');
    const naivePose = evaluateLocomotionPose(this.phase, this.params, 'naive');

    this.viewport.renderFrame(naivePose, properPose, this.overlays, scaledDt, this.isPlaying);

    // Throttle DOM telemetry updates to ~24 Hz for silky smooth 60 fps WebGL rendering
    this.uiTickAccum += dtSec;
    if (this.uiTickAccum >= 0.04 || !this.isPlaying) {
      this.uiTickAccum = 0;
      this.syncScrubberUI();
      this.updateLiveROMGauges(properPose);
      const chartMount = document.getElementById('arm-phase-chart');
      if (chartMount) {
        chartMount.innerHTML = renderArmPhaseSVG(this.params, this.phase);
      }
    }
  }
}

new KinesisStudioApp();
