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
import {
  loadAndRetargetGLB,
  loadAndRetargetGLBFromUrl,
  SAMPLE_CHARACTER_MODELS,
} from './engine/glbRetargeter.ts';
import {
  cloneTreePreset,
  TREE_PRESETS,
  type BarkStyle,
  type FoliageStyle,
  type TreeParams,
  type TreeSpeciesId,
} from './engine/treeLabEngine.ts';
import { StudioViewport, type CameraPreset, type ViewportMode } from './engine/studioViewport.ts';
import { compileBiomechanicalAIPrompt, type TargetPlatform } from './export/promptCompiler.ts';
import {
  exportAnimatedGLB,
  exportBlenderPythonScript,
  exportKeyframesJSON,
  exportQAReportMarkdown,
  exportTreeGLB,
} from './export/exporters.ts';
import { renderArmPhaseSVG } from './ui/phaseChart.ts';
import { CATEGORY_LABELS } from './hub/builtinTechniques.ts';
import { TechniqueStore } from './hub/techniqueStore.ts';
import { fetchGitHubTechniqueDraft } from './hub/githubFetcher.ts';
import { resolveTechniqueShowcase } from './hub/thumbnails.ts';
import type {
  TechniqueCategory,
  TechniqueDefinition,
  TechniqueStage,
  ViewportVisualStyle,
} from './hub/types.ts';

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
  private readonly store = new TechniqueStore();
  private activeTechnique: TechniqueDefinition;
  private activeCategoryFilter: 'all' | TechniqueCategory = 'all';
  private searchQuery = '';
  private currentView: 'hub' | 'studio' = 'hub';
  private refArtObjectUrl: string | null = null;
  private activeSampleModelId = 'rig';
  private userUploadedCustomGlb = false;
  private treeParams: TreeParams = cloneTreePreset('oak');

  private preset: BiomechanicsPreset = BIOMECHANICS_PRESETS[0];
  private params: GaitParams = clonePresetParams(this.preset);
  private overlays: RigOverlayOptions = {
    showFootContacts: true,
    showComPlumb: true,
    showTrails: false,
    showSkeleton: false,
    showClayMode: false,
    showViolationGlow: true,
  };

  private viewport: StudioViewport | null = null;
  private studioInitialized = false;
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
    const initialList = this.store.getAll();
    this.activeTechnique = initialList[0];

    this.properAudit = runAutomatedQAAudit(this.params, 'biomechanical');
    this.naiveAudit = runAutomatedQAAudit(this.params, 'naive');

    this.bindHubControls();
    this.bindModalControls();
    this.renderHub();

    window.addEventListener('resize', () => this.viewport?.resize());
    window.addEventListener('keydown', (e) => {
      if (this.currentView !== 'studio') return;
      if (
        e.code === 'Space' &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)
      ) {
        e.preventDefault();
        this.togglePlayback();
      }
    });

    requestAnimationFrame((ts) => this.loop(ts));
  }

  // =========================================================================
  // TECHNIQUE HUB LANDING VIEW & MODAL
  // =========================================================================
  private bindHubControls(): void {
    document.getElementById('btn-hub-launch')!.addEventListener('click', () => {
      this.openStudioWithTechnique(this.activeTechnique);
    });

    document.getElementById('btn-hub-treelab')!.addEventListener('click', () => {
      const treeLabTech =
        this.store.getById('treelab-interactive-studio') ??
        this.store.getAll().find((t) => t.category === 'trees-foliage') ??
        this.activeTechnique;
      this.openStudioWithTechnique(treeLabTech);
    });

    document.getElementById('btn-hub-add')!.addEventListener('click', () => {
      this.openTechniqueModal(null);
    });

    document.getElementById('btn-hub-restore')!.addEventListener('click', () => {
      this.store.restoreAllBuiltIns();
      this.renderHub();
      this.showToast('Restored all built-in modeling & animation techniques');
    });

    document.getElementById('btn-hub-export-json')!.addEventListener('click', () => {
      const json = this.store.exportJSON();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'kinesis-lab-techniques.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.showToast('Exported Technique Pack (.json)');
    });

    const importInput = document.getElementById('hub-import-json-input') as HTMLInputElement;
    document.getElementById('btn-hub-import-json')!.addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', async () => {
      const file = importInput.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const count = this.store.importJSON(text);
        this.renderHub();
        this.showToast(`Imported ${count} technique${count === 1 ? '' : 's'} into Hub`);
      } catch (err) {
        this.showToast(`Import failed: ${(err as Error).message}`);
      }
      importInput.value = '';
    });

    document.querySelectorAll<HTMLButtonElement>('.filter-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-pill').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.activeCategoryFilter = btn.dataset.cat as 'all' | TechniqueCategory;
        this.renderHub();
      });
    });

    const searchInput = document.getElementById('hub-search-input') as HTMLInputElement;
    searchInput.addEventListener('input', () => {
      this.searchQuery = searchInput.value.trim().toLowerCase();
      this.renderHub();
    });
  }

  private renderHub(): void {
    const allWithHidden = this.store.getAll(true);
    const visibleAll = allWithHidden.filter((t) => !t.hidden);
    const hiddenCount = allWithHidden.length - visibleAll.length;

    document.getElementById('btn-hub-restore')!.classList.toggle('hidden', hiddenCount === 0);

    if (!visibleAll.some((t) => t.id === this.activeTechnique?.id) && visibleAll.length > 0) {
      this.activeTechnique = visibleAll[0];
    }

    const customCount = visibleAll.filter((t) => !t.isBuiltIn).length;
    document.getElementById('hub-stats')!.innerHTML = `
      <span class="hub-stat-pill">${visibleAll.length} Active</span>
      <span class="hub-stat-pill">${customCount} Custom</span>
    `;

    // Update live counts on category filter pills
    const catBaseNames: Record<string, string> = {
      all: 'All',
      ...CATEGORY_LABELS,
    };
    document.querySelectorAll<HTMLButtonElement>('.filter-pill').forEach((btn) => {
      const cat = btn.dataset.cat ?? 'all';
      const count = cat === 'all' ? visibleAll.length : visibleAll.filter((t) => t.category === cat).length;
      btn.textContent = `${catBaseNames[cat] ?? cat} (${count})`;
    });

    const filtered = visibleAll.filter((t) => {
      if (this.activeCategoryFilter !== 'all' && t.category !== this.activeCategoryFilter) {
        return false;
      }
      if (!this.searchQuery) return true;
      const hay = `${t.name} ${t.subtitle} ${t.summary} ${t.sourceLabel} ${CATEGORY_LABELS[t.category]} ${t.tags.join(' ')}`.toLowerCase();
      return hay.includes(this.searchQuery);
    });

    const grid = document.getElementById('hub-cards-grid')!;
    grid.innerHTML = '';

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="hub-empty">
          <p>No modeling or animation techniques match your filter.</p>
          <button id="btn-empty-add" class="btn-primary" type="button">+ Add Custom Technique</button>
        </div>
      `;
      document.getElementById('btn-empty-add')!.addEventListener('click', () => this.openTechniqueModal(null));
      return;
    }

    for (const tech of filtered) {
      const card = document.createElement('article');
      card.className = `tech-card ${tech.id === this.activeTechnique?.id ? 'selected' : ''}`;
      const sourceMarkup = tech.sourceUrl
        ? `<a class="tech-source-link" href="${tech.sourceUrl}" target="_blank" rel="noopener noreferrer">${this.escapeHtml(tech.sourceLabel)} ↗</a>`
        : `<span class="tech-source-link">${this.escapeHtml(tech.sourceLabel)}</span>`;
      const gallery = resolveTechniqueShowcase(tech);
      let thumbMarkup = '';
      if (gallery.length >= 2) {
        const shown = gallery.slice(0, 4);
        thumbMarkup = `
          <div class="tech-card-strip cols-${shown.length}">
            ${shown
              .map(
                (item) => `
              <figure class="strip-cell">
                <img src="${this.escapeHtml(item.url)}" alt="${this.escapeHtml(tech.name)} — ${this.escapeHtml(item.label)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" />
                <figcaption class="mono">${this.escapeHtml(item.label)}</figcaption>
              </figure>`,
              )
              .join('')}
          </div>`;
      } else if (gallery.length === 1) {
        thumbMarkup = `<div class="tech-card-thumb"><img src="${this.escapeHtml(gallery[0].url)}" alt="${this.escapeHtml(tech.name)} preview" loading="lazy" decoding="async" referrerpolicy="no-referrer" /></div>`;
      }

      card.innerHTML = `
        ${thumbMarkup}
        <div class="tech-card-top">
          <span class="tech-cat-badge ${tech.category}">${CATEGORY_LABELS[tech.category]}</span>
          ${sourceMarkup}
        </div>
        <div class="tech-card-title">
          <h3>${this.escapeHtml(tech.name)}</h3>
          <div class="tech-card-subtitle">${this.escapeHtml(tech.subtitle)}</div>
        </div>
        <p class="tech-card-summary">${this.escapeHtml(tech.summary)}</p>
        <div class="tech-card-tags">
          ${tech.tags.map((tg) => `<span class="tech-tag">${this.escapeHtml(tg)}</span>`).join('')}
        </div>
        <div class="tech-card-meta mono">
          <span>${tech.principles.length} rules</span>
          <span>${tech.stages.length} stages</span>
          <span>${tech.studioDefaults.viewportMode.toUpperCase()} · ${tech.studioDefaults.visualStyle.toUpperCase()} · ${tech.studioDefaults.cameraPreset.toUpperCase()}</span>
        </div>
        <div class="tech-card-actions">
          <button class="btn-primary btn-open-tech" type="button">Open in Studio</button>
          <button class="btn-secondary btn-edit-tech" type="button">Edit</button>
          <span class="spacer"></span>
          <button class="btn-ghost btn-remove-tech" type="button">${tech.isBuiltIn ? 'Hide' : 'Delete'}</button>
        </div>
      `;

      card.querySelectorAll<HTMLImageElement>('.tech-card-thumb img, .strip-cell img').forEach((img) => {
        img.addEventListener('error', () => {
          const cell = img.closest('.strip-cell');
          if (cell) {
            const strip = cell.parentElement;
            cell.remove();
            if (strip && strip.children.length === 0) strip.remove();
          } else {
            img.parentElement?.remove();
          }
        });
      });

      card.querySelector('.btn-open-tech')!.addEventListener('click', () => {
        this.openStudioWithTechnique(tech);
      });
      card.querySelector('.btn-edit-tech')!.addEventListener('click', () => {
        this.openTechniqueModal(tech);
      });
      card.querySelector('.btn-remove-tech')!.addEventListener('click', () => {
        const res = this.store.removeOrHide(tech.id);
        this.renderHub();
        this.showToast(
          res === 'hidden'
            ? `Hid "${tech.name}" (click Restore Hidden anytime)`
            : `Deleted custom technique "${tech.name}"`,
        );
      });

      grid.appendChild(card);
    }
  }

  private bindModalControls(): void {
    const modal = document.getElementById('technique-modal')!;
    const closeModal = () => modal.classList.add('hidden');

    document.getElementById('btn-modal-close')!.addEventListener('click', closeModal);
    document.getElementById('btn-modal-cancel')!.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });

    // 1-Click GitHub Repository Importer
    const ghStatus = document.getElementById('modal-gh-status')!;
    document.getElementById('btn-modal-fetch-gh')!.addEventListener('click', async () => {
      const urlInput = (document.getElementById('modal-gh-url') as HTMLInputElement).value;
      ghStatus.className = 'gh-status';
      ghStatus.textContent = 'Fetching repository metadata and README from GitHub...';
      ghStatus.classList.remove('hidden');

      try {
        const draft = await fetchGitHubTechniqueDraft(urlInput);
        (document.getElementById('form-tech-name') as HTMLInputElement).value = draft.name;
        (document.getElementById('form-tech-subtitle') as HTMLInputElement).value = draft.subtitle;
        (document.getElementById('form-tech-category') as HTMLSelectElement).value = draft.category;
        (document.getElementById('form-tech-source-label') as HTMLInputElement).value = draft.sourceLabel;
        (document.getElementById('form-tech-source-url') as HTMLInputElement).value = draft.sourceUrl;
        (document.getElementById('form-tech-thumb-url') as HTMLInputElement).value = draft.thumbnailUrl;
        (document.getElementById('form-tech-install') as HTMLInputElement).value = draft.installCommand;
        (document.getElementById('form-tech-summary') as HTMLTextAreaElement).value = draft.summary;
        (document.getElementById('form-tech-tags') as HTMLInputElement).value = draft.tags.join(', ');
        (document.getElementById('form-tech-principles') as HTMLTextAreaElement).value = draft.principles.join('\n');
        (document.getElementById('form-tech-stages') as HTMLTextAreaElement).value = draft.stages
          .map((s) => `${s.title} | ${s.action} | ${s.passCriteria}`)
          .join('\n');
        (document.getElementById('form-tech-qa') as HTMLTextAreaElement).value = draft.qaChecklist.join('\n');

        ghStatus.textContent = `Imported ${draft.sourceLabel} (${draft.principles.length} rules, ${draft.stages.length} stages). Review and save below.`;
      } catch (err) {
        ghStatus.className = 'gh-status error';
        ghStatus.textContent = `${(err as Error).message} You can still fill in the fields manually below.`;
      }
    });

    const saveFromForm = (launchAfter: boolean) => {
      const form = document.getElementById('technique-form') as HTMLFormElement;
      if (!form.reportValidity()) return;

      const existingId = (document.getElementById('form-tech-id') as HTMLInputElement).value.trim();
      const existing = existingId ? this.store.getById(existingId) : undefined;

      const name = (document.getElementById('form-tech-name') as HTMLInputElement).value.trim();
      const category = (document.getElementById('form-tech-category') as HTMLSelectElement).value as TechniqueCategory;
      const subtitle =
        (document.getElementById('form-tech-subtitle') as HTMLInputElement).value.trim() ||
        'Custom 3D Modeling / Animation Technique';
      const sourceLabel =
        (document.getElementById('form-tech-source-label') as HTMLInputElement).value.trim() || 'Custom Playbook';
      const sourceUrl = (document.getElementById('form-tech-source-url') as HTMLInputElement).value.trim() || undefined;
      const thumbnailUrl = (document.getElementById('form-tech-thumb-url') as HTMLInputElement).value.trim() || undefined;
      const installCommand = (document.getElementById('form-tech-install') as HTMLInputElement).value.trim() || undefined;
      const summary = (document.getElementById('form-tech-summary') as HTMLTextAreaElement).value.trim();
      const tags = (document.getElementById('form-tech-tags') as HTMLInputElement).value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const principles = (document.getElementById('form-tech-principles') as HTMLTextAreaElement).value
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);

      const stages: TechniqueStage[] = (document.getElementById('form-tech-stages') as HTMLTextAreaElement).value
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line, i) => {
          const [title, action, passCriteria] = line.split('|').map((s) => s.trim());
          return {
            title: title || `Stage ${i + 1}`,
            action: action || title || 'Execute stage task.',
            passCriteria: passCriteria || 'Visual and technical review passed.',
          };
        });

      const qaChecklist = (document.getElementById('form-tech-qa') as HTMLTextAreaElement).value
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);

      const saved = this.store.upsert({
        id: existingId || `custom-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`,
        name,
        subtitle,
        category,
        sourceLabel,
        sourceUrl,
        thumbnailUrl,
        installCommand,
        summary,
        tags: tags.length > 0 ? tags : ['Custom'],
        principles: principles.length > 0 ? principles : ['Follow documented technique rules before final export.'],
        stages:
          stages.length > 0
            ? stages
            : [{ title: '1. Static & Motion Check', action: summary, passCriteria: 'Verified across cardinal angles.' }],
        qaChecklist: qaChecklist.length > 0 ? qaChecklist : ['Multi-angle visual check passed'],
        studioDefaults: {
          viewportMode: (document.getElementById('form-def-mode') as HTMLSelectElement).value as ViewportMode,
          cameraPreset: (document.getElementById('form-def-cam') as HTMLSelectElement).value as CameraPreset,
          visualStyle: (document.getElementById('form-def-style') as HTMLSelectElement).value as ViewportVisualStyle,
          gaitPreset: existing?.studioDefaults.gaitPreset ?? 'natural-walk',
          startPaused: (document.getElementById('form-def-paused') as HTMLInputElement).checked,
          enableArtOverlayHint: category === 'character-modeling',
        },
        isBuiltIn: existing?.isBuiltIn ?? false,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      });

      this.activeTechnique = saved;
      closeModal();
      this.renderHub();
      this.showToast(`Saved technique "${saved.name}"`);

      if (launchAfter) {
        this.openStudioWithTechnique(saved);
      }
    };

    document.getElementById('technique-form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      saveFromForm(false);
    });
    document.getElementById('btn-modal-save-open')!.addEventListener('click', () => {
      saveFromForm(true);
    });
  }

  private openTechniqueModal(existing: TechniqueDefinition | null): void {
    const modal = document.getElementById('technique-modal')!;
    const title = document.getElementById('modal-title')!;
    const ghStatus = document.getElementById('modal-gh-status')!;
    ghStatus.classList.add('hidden');
    (document.getElementById('modal-gh-url') as HTMLInputElement).value = existing?.sourceUrl ?? '';

    title.textContent = existing ? `Edit Technique — ${existing.name}` : 'Add Technique or GitHub Playbook';
    (document.getElementById('form-tech-id') as HTMLInputElement).value = existing?.id ?? '';
    (document.getElementById('form-tech-name') as HTMLInputElement).value = existing?.name ?? '';
    (document.getElementById('form-tech-category') as HTMLSelectElement).value =
      existing?.category ?? 'character-modeling';
    (document.getElementById('form-tech-subtitle') as HTMLInputElement).value = existing?.subtitle ?? '';
    (document.getElementById('form-tech-tags') as HTMLInputElement).value = existing?.tags.join(', ') ?? '';
    (document.getElementById('form-tech-source-label') as HTMLInputElement).value = existing?.sourceLabel ?? '';
    (document.getElementById('form-tech-source-url') as HTMLInputElement).value = existing?.sourceUrl ?? '';
    (document.getElementById('form-tech-thumb-url') as HTMLInputElement).value = existing?.thumbnailUrl ?? '';
    (document.getElementById('form-tech-install') as HTMLInputElement).value = existing?.installCommand ?? '';
    (document.getElementById('form-tech-summary') as HTMLTextAreaElement).value = existing?.summary ?? '';
    (document.getElementById('form-def-mode') as HTMLSelectElement).value =
      existing?.studioDefaults.viewportMode ?? 'single';
    (document.getElementById('form-def-cam') as HTMLSelectElement).value =
      existing?.studioDefaults.cameraPreset ?? 'front';
    (document.getElementById('form-def-style') as HTMLSelectElement).value =
      existing?.studioDefaults.visualStyle ?? 'clay';
    (document.getElementById('form-def-paused') as HTMLInputElement).checked =
      existing?.studioDefaults.startPaused ?? true;
    (document.getElementById('form-tech-principles') as HTMLTextAreaElement).value =
      existing?.principles.join('\n') ?? '';
    (document.getElementById('form-tech-stages') as HTMLTextAreaElement).value =
      existing?.stages.map((s) => `${s.title} | ${s.action} | ${s.passCriteria}`).join('\n') ?? '';
    (document.getElementById('form-tech-qa') as HTMLTextAreaElement).value =
      existing?.qaChecklist.join('\n') ?? '';

    modal.classList.remove('hidden');
  }

  // =========================================================================
  // HUB <-> STUDIO NAVIGATION
  // =========================================================================
  private openStudioWithTechnique(tech: TechniqueDefinition): void {
    this.activeTechnique = tech;
    this.currentView = 'studio';

    document.getElementById('hub-view')!.classList.add('hidden');
    document.getElementById('studio-view')!.classList.remove('hidden');

    if (!this.studioInitialized) {
      this.initStudioOnce();
    }

    // Apply technique studio defaults cleanly
    const def = tech.studioDefaults;
    this.setViewportLayoutMode(def.viewportMode);
    this.applyPreset(def.gaitPreset, true);
    this.selectCameraPreset(def.cameraPreset);

    this.overlays.showClayMode = def.visualStyle === 'clay';
    this.overlays.showSkeleton = def.visualStyle === 'xray';
    document.getElementById('toggle-clay')!.classList.toggle('active', this.overlays.showClayMode);
    document.getElementById('toggle-skeleton')!.classList.toggle('active', this.overlays.showSkeleton);

    this.setPlaying(!def.startPaused);
    this.renderPlaybookPanel();
    this.refreshPromptOutput();

    // Open TreeLab tab for tree playbooks, Biomech tab for pure locomotion, Playbook tab for everything else
    if (tech.category === 'trees-foliage') {
      this.switchInspectorTab('treelab');
    } else if (tech.id === 'biomech-7-tip-locomotion') {
      this.switchInspectorTab('biomech');
    } else {
      this.switchInspectorTab('playbook');
    }

    // Auto-select TreeLab 3D Tree for tree playbooks, or a real 3D character .glb for modeling/cleanup playbooks
    const modelSelect = document.getElementById('studio-model-select') as HTMLSelectElement | null;
    if (tech.category === 'trees-foliage') {
      if (modelSelect) modelSelect.value = 'tree';
      void this.selectStudioCharacterModel('tree', true);
    } else if (!this.userUploadedCustomGlb) {
      const desiredModel =
        def.viewportMode === 'single' &&
        (tech.category === 'character-modeling' || tech.category === 'mesh-refinement')
          ? 'michelle'
          : 'rig';
      if (this.activeSampleModelId !== desiredModel || this.viewport?.getStageSubject() === 'tree') {
        if (modelSelect) modelSelect.value = desiredModel;
        void this.selectStudioCharacterModel(desiredModel, true);
      }
    }

    this.viewport?.resize();
    this.showToast(`Loaded "${tech.name}" in Studio`);
  }

  private returnToHub(): void {
    this.currentView = 'hub';
    document.getElementById('studio-view')!.classList.add('hidden');
    document.getElementById('hub-view')!.classList.remove('hidden');
    this.renderHub();
  }

  private initStudioOnce(): void {
    this.studioInitialized = true;
    const mount = document.getElementById('canvas-mount')!;
    this.viewport = new StudioViewport(mount);

    this.initPresetDropdown();
    this.buildSliders();
    this.buildTreeLabControls();
    this.buildLimitsPanel();
    this.bindStudioControls();
    this.bindDragAndDrop();

    this.renderResearchBrief();
    this.renderDerivedMetrics();
    this.renderGaitPhaseTracks();
    this.renderQAAudit();
    this.refreshPromptOutput();
  }

  private renderPlaybookPanel(): void {
    const t = this.activeTechnique;
    document.getElementById('studio-tech-name')!.textContent = t.name;
    document.getElementById('playbook-title')!.textContent = t.name;

    const sourceLink = t.sourceUrl
      ? `<a class="tech-source-link" href="${t.sourceUrl}" target="_blank" rel="noopener noreferrer">${this.escapeHtml(t.sourceLabel)} ↗</a>`
      : `<span>${this.escapeHtml(t.sourceLabel)}</span>`;

    const installRow = t.installCommand
      ? `<div class="playbook-install mono"><span>${this.escapeHtml(t.installCommand)}</span><button id="btn-copy-install" class="link-btn" type="button">Copy</button></div>`
      : '';

    const gallery = resolveTechniqueShowcase(t);
    let playbookMedia = '';
    if (gallery.length > 1) {
      playbookMedia = `
        <div class="playbook-gallery">
          ${gallery
            .map(
              (item, idx) => `
            <div class="pb-gallery-card">
              <div class="pb-gallery-img-wrap">
                <img src="${this.escapeHtml(item.url)}" alt="${this.escapeHtml(item.label)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" />
              </div>
              <div class="pb-gallery-foot">
                <span class="mono">${this.escapeHtml(item.label)}</span>
                <button class="link-btn btn-pb-use-ref" data-ref-idx="${idx}" type="button" title="Project this image over the 3D viewport as Reference Art Overlay">Overlay</button>
              </div>
            </div>`,
            )
            .join('')}
        </div>`;
    } else if (gallery.length === 1) {
      playbookMedia = `
        <div class="playbook-thumb">
          <img src="${this.escapeHtml(gallery[0].url)}" alt="${this.escapeHtml(t.name)} preview" loading="lazy" decoding="async" referrerpolicy="no-referrer" />
        </div>`;
    }

    const metaEl = document.getElementById('playbook-meta')!;
    metaEl.innerHTML = `
      ${playbookMedia}
      <div>${this.escapeHtml(t.summary)}</div>
      <div>Source: ${sourceLink}</div>
      ${installRow}
    `;

    metaEl.querySelectorAll<HTMLImageElement>('.playbook-thumb img, .pb-gallery-card img').forEach((img) => {
      img.addEventListener('error', () => {
        const cardEl = img.closest('.pb-gallery-card') ?? img.parentElement;
        cardEl?.remove();
      });
    });

    metaEl.querySelectorAll<HTMLButtonElement>('.btn-pb-use-ref').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = gallery[Number(btn.dataset.refIdx)];
        if (item) {
          this.loadReferenceArtUrl(item.url, `${t.name} — ${item.label}`);
        }
      });
    });

    document.getElementById('btn-copy-install')?.addEventListener('click', async () => {
      if (!t.installCommand) return;
      try {
        await navigator.clipboard.writeText(t.installCommand);
        this.showToast(`Copied: ${t.installCommand}`);
      } catch {
        this.showToast(t.installCommand);
      }
    });

    document.getElementById('playbook-principles')!.innerHTML = t.principles
      .map((p) => `<li>${this.escapeHtml(p)}</li>`)
      .join('');

    document.getElementById('playbook-stages')!.innerHTML = t.stages
      .map(
        (s) => `
      <div class="stage-item">
        <strong>${this.escapeHtml(s.title)}</strong>
        <p>${this.escapeHtml(s.action)}</p>
        <div class="stage-pass mono">Pass: ${this.escapeHtml(s.passCriteria)}</div>
      </div>`,
      )
      .join('');

    document.getElementById('playbook-checklist')!.innerHTML = t.qaChecklist
      .map(
        (item) => `
      <label class="check-item">
        <input type="checkbox" />
        <span>${this.escapeHtml(item)}</span>
      </label>`,
      )
      .join('');
  }

  // =========================================================================
  // STUDIO CONTROLS, BIOMECHANICS, LIMITS, QA & EXPORTS
  // =========================================================================
  private initPresetDropdown(): void {
    const select = document.getElementById('preset-select') as HTMLSelectElement;
    select.innerHTML = BIOMECHANICS_PRESETS.map(
      (p) => `<option value="${p.id}">${p.category} · ${p.name}</option>`,
    ).join('');
    select.value = this.preset.id;
    select.addEventListener('change', () => {
      this.applyPreset(select.value as GaitPresetId, false);
    });
  }

  private applyPreset(id: GaitPresetId, silent = false): void {
    this.preset = getPresetById(id);
    this.params = clonePresetParams(this.preset);
    const select = document.getElementById('preset-select') as HTMLSelectElement | null;
    if (select) select.value = id;
    this.viewport?.clearTrails();
    this.syncAllInputsFromParams();
    this.renderResearchBrief();
    this.onParamsChanged();
    if (!silent) {
      this.showToast(`Loaded preset: ${this.preset.name}`);
    }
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

    const ikEl = document.getElementById('ctrl-use-ik') as HTMLInputElement | null;
    if (ikEl) ikEl.checked = this.params.useFootPlantIK;
    const limEl = document.getElementById('ctrl-limits-enabled') as HTMLInputElement | null;
    if (limEl) limEl.checked = this.params.limits.enabled;

    for (const desc of JOINT_LIMIT_DESCRIPTORS) {
      const lim = this.params.limits[desc.key];
      const minEl = document.getElementById(`limit-min-${desc.key}`) as HTMLInputElement | null;
      const maxEl = document.getElementById(`limit-max-${desc.key}`) as HTMLInputElement | null;
      if (minEl) minEl.value = String(lim.min);
      if (maxEl) maxEl.value = String(lim.max);
    }
  }

  private setViewportLayoutMode(mode: ViewportMode): void {
    this.viewport?.setViewportMode(mode);
    document.getElementById('btn-mode-split')?.classList.toggle('active', mode === 'split');
    document.getElementById('btn-mode-single')?.classList.toggle('active', mode === 'single');
    document.getElementById('viewport-stage')?.classList.toggle('single-mode', mode === 'single');
    document.getElementById('split-divider')?.classList.toggle('hidden', mode === 'single');
    document.getElementById('hud-left')?.classList.toggle('hidden', mode === 'single');
    const lbl = document.getElementById('hud-right-label');
    if (lbl) {
      lbl.textContent =
        mode === 'split'
          ? 'RIGHT · PROPER SETUP (7-TIP PIPELINE)'
          : `STUDIO · ${this.activeTechnique.name.toUpperCase()}`;
    }
  }

  private selectCameraPreset(preset: CameraPreset): void {
    document.querySelectorAll<HTMLButtonElement>('.cam-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.cam === preset);
    });
    this.viewport?.setCameraPreset(preset);
  }

  private switchInspectorTab(tabId: string): void {
    document.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
      const active = btn.dataset.tab === tabId;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll<HTMLElement>('.inspector-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `panel-${tabId}`);
    });
  }

  private bindStudioControls(): void {
    document.getElementById('btn-back-hub')!.addEventListener('click', () => this.returnToHub());
    document.getElementById('btn-playbook-switch')!.addEventListener('click', () => this.returnToHub());

    document.getElementById('btn-mode-split')!.addEventListener('click', () => this.setViewportLayoutMode('split'));
    document.getElementById('btn-mode-single')!.addEventListener('click', () => this.setViewportLayoutMode('single'));

    document.querySelectorAll<HTMLButtonElement>('.cam-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.selectCameraPreset(btn.dataset.cam as CameraPreset));
    });

    const bindChip = (id: string, key: keyof RigOverlayOptions) => {
      const btn = document.getElementById(id)!;
      btn.addEventListener('click', () => {
        this.overlays[key] = !this.overlays[key];
        btn.classList.toggle('active', this.overlays[key]);
        if (key === 'showTrails' && !this.overlays[key]) {
          this.viewport?.clearTrails();
        }
      });
    };
    bindChip('toggle-clay', 'showClayMode');
    bindChip('toggle-contacts', 'showFootContacts');
    bindChip('toggle-com', 'showComPlumb');
    bindChip('toggle-trails', 'showTrails');
    bindChip('toggle-skeleton', 'showSkeleton');

    // Playbook quick buttons
    document.getElementById('btn-pb-clay')!.addEventListener('click', () => {
      this.overlays.showClayMode = !this.overlays.showClayMode;
      document.getElementById('toggle-clay')!.classList.toggle('active', this.overlays.showClayMode);
    });
    document.getElementById('btn-pb-ref')!.addEventListener('click', () => {
      (document.getElementById('ref-art-input') as HTMLInputElement).click();
    });
    document.getElementById('btn-pb-turnaround')!.addEventListener('click', () => {
      this.setPlaying(false);
      this.selectCameraPreset('front');
    });

    // Reference Artwork Overlay
    const refInput = document.getElementById('ref-art-input') as HTMLInputElement;
    document.getElementById('btn-ref-art')!.addEventListener('click', () => refInput.click());
    refInput.addEventListener('change', () => {
      const file = refInput.files?.[0];
      if (file) this.loadReferenceArtFile(file);
      refInput.value = '';
    });
    const refOpacity = document.getElementById('ref-art-opacity') as HTMLInputElement;
    refOpacity.addEventListener('input', () => {
      const pct = Number(refOpacity.value);
      (document.getElementById('ref-art-img') as HTMLImageElement).style.opacity = String(pct / 100);
      document.getElementById('ref-art-pct')!.textContent = `${pct}%`;
    });
    document.getElementById('btn-clear-ref-art')!.addEventListener('click', () => {
      if (this.refArtObjectUrl) {
        URL.revokeObjectURL(this.refArtObjectUrl);
        this.refArtObjectUrl = null;
      }
      document.getElementById('ref-art-layer')!.classList.add('hidden');
      document.getElementById('ref-art-controls')!.classList.add('hidden');
    });

    // Inspector Tabs
    document.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab!;
        this.switchInspectorTab(tab);
        if (tab === 'treelab' && this.viewport?.getStageSubject() !== 'tree') {
          const modelSelect = document.getElementById('studio-model-select') as HTMLSelectElement;
          modelSelect.value = 'tree';
          void this.selectStudioCharacterModel('tree');
        }
      });
    });
    document.getElementById('btn-quick-export')!.addEventListener('click', () => {
      this.switchInspectorTab('export');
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
      this.applyPreset(this.preset.id, false);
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

    // Sample 3D Character Model Switcher & Custom GLB Import
    const modelSelect = document.getElementById('studio-model-select') as HTMLSelectElement;
    modelSelect.addEventListener('change', () => {
      void this.selectStudioCharacterModel(modelSelect.value);
    });

    document.getElementById('btn-pb-char')?.addEventListener('click', () => {
      const nextId = modelSelect.value === 'rig' ? 'michelle' : 'rig';
      modelSelect.value = nextId;
      void this.selectStudioCharacterModel(nextId);
    });

    const fileInput = document.getElementById('glb-file-input') as HTMLInputElement;
    document.getElementById('btn-import-glb')!.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (file) void this.handleGLBFile(file);
      fileInput.value = '';
    });
    document.getElementById('btn-clear-glb')!.addEventListener('click', () => {
      modelSelect.value = 'rig';
      void this.selectStudioCharacterModel('rig');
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
        this.showToast('Copied unified Technique + Biomechanical AI Prompt');
      } catch {
        this.showToast('Select and copy the prompt text from the box');
      }
    });

    document.getElementById('btn-export-glb')!.addEventListener('click', async () => {
      if (!this.viewport) return;
      try {
        if (this.viewport.getStageSubject() === 'tree') {
          await exportTreeGLB(this.viewport.getTreeExportGroup(), this.treeParams);
          this.showToast(`Exported treelab-${this.treeParams.species}-seed${this.treeParams.seed}.glb`);
          return;
        }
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

  private loadReferenceArtFile(file: File): void {
    if (this.refArtObjectUrl) {
      URL.revokeObjectURL(this.refArtObjectUrl);
    }
    this.refArtObjectUrl = URL.createObjectURL(file);
    this.showReferenceArtOverlay(this.refArtObjectUrl, file.name);
  }

  private loadReferenceArtUrl(url: string, label: string): void {
    if (this.refArtObjectUrl) {
      URL.revokeObjectURL(this.refArtObjectUrl);
      this.refArtObjectUrl = null;
    }
    this.showReferenceArtOverlay(url, label);
  }

  private showReferenceArtOverlay(src: string, label: string): void {
    const img = document.getElementById('ref-art-img') as HTMLImageElement;
    img.referrerPolicy = 'no-referrer';
    img.src = src;
    document.getElementById('ref-art-layer')!.classList.remove('hidden');
    document.getElementById('ref-art-controls')!.classList.remove('hidden');
    this.showToast(`Loaded Reference Art overlay: ${label}`);
  }

  private async selectStudioCharacterModel(modelId: string, silent = false): Promise<void> {
    if (!this.viewport) return;
    this.userUploadedCustomGlb = false;
    this.activeSampleModelId = modelId;

    if (modelId === 'tree') {
      this.setViewportLayoutMode('single');
      this.viewport.setStageSubject('tree');
      this.rebuildTreeView();
      document.getElementById('btn-clear-glb')!.classList.add('hidden');
      document.getElementById('custom-rig-banner')!.classList.add('hidden');
      if (!silent) {
        const preset = TREE_PRESETS.find((p) => p.id === this.treeParams.species) ?? TREE_PRESETS[0];
        this.showToast(`TreeLab active: ${preset.name} (Seed #${this.treeParams.seed})`);
      }
      return;
    }

    if (this.viewport.getStageSubject() === 'tree') {
      this.viewport.setStageSubject('character');
      this.renderQAAudit();
      this.renderDerivedMetrics();
    }

    if (modelId === 'rig') {
      this.viewport.attachCustomRig(null);
      document.getElementById('btn-clear-glb')!.classList.add('hidden');
      document.getElementById('custom-rig-banner')!.classList.add('hidden');
      if (!silent) this.showToast('Switched to built-in biomechanical mannequin rig');
      return;
    }

    const sample = SAMPLE_CHARACTER_MODELS.find((m) => m.id === modelId);
    if (!sample) return;

    try {
      if (!silent) this.showToast(`Loading 3D character: ${sample.label}...`);
      const rig = await loadAndRetargetGLBFromUrl(sample.url, sample.label, sample.facingYawRad ?? 0);
      this.viewport.attachCustomRig(rig);
      rig.setVisualOverlays(this.overlays.showClayMode, this.overlays.showSkeleton);
      document.getElementById('btn-clear-glb')!.classList.remove('hidden');
      const banner = document.getElementById('custom-rig-banner')!;
      banner.classList.remove('hidden');
      document.getElementById('custom-rig-name')!.textContent = `3D Character: ${rig.fileName}`;
      document.getElementById('custom-rig-bones')!.textContent = `${rig.mappedCount}/17 bones mapped`;
      if (!silent) {
        this.showToast(`Loaded ${sample.label} (${rig.mappedCount}/17 humanoid bones retargeted)`);
      }
    } catch (err) {
      this.showToast(`Failed to load ${sample.label}: ${(err as Error).message}`);
    }
  }

  private buildTreeLabControls(): void {
    const speciesGrid = document.getElementById('tree-species-grid')!;
    speciesGrid.innerHTML = TREE_PRESETS.map(
      (p) => `
      <button class="tree-species-btn ${p.id === this.treeParams.species ? 'active' : ''}" data-species="${p.id}" type="button">
        <strong>${this.escapeHtml(p.name)}</strong>
        <span>${this.escapeHtml(p.params.foliageStyle)}</span>
      </button>`,
    ).join('');

    speciesGrid.querySelectorAll<HTMLButtonElement>('.tree-species-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sp = btn.dataset.species as TreeSpeciesId;
        this.treeParams = cloneTreePreset(sp);
        this.syncTreeLabInputs();
        this.ensureTreeLabStageActive();
        this.rebuildTreeView();
        this.showToast(`Loaded TreeLab species: ${btn.querySelector('strong')?.textContent}`);
      });
    });

    const woodSliders: Array<{
      key: keyof TreeParams;
      label: string;
      min: number;
      max: number;
      step: number;
      unit: string;
      format?: (v: number) => string;
    }> = [
      { key: 'heightM', label: 'Tree Height', min: 2.5, max: 11.0, step: 0.1, unit: ' m', format: (v) => v.toFixed(1) },
      { key: 'trunkRadiusM', label: 'Trunk Radius', min: 0.1, max: 0.6, step: 0.01, unit: ' m', format: (v) => v.toFixed(2) },
      { key: 'rootFlare', label: 'Root Buttress Flare', min: 0, max: 1.0, step: 0.05, unit: '%', format: (v) => (v * 100).toFixed(0) },
      { key: 'branchLevels', label: 'Branch Recursion Levels', min: 1, max: 3, step: 1, unit: '' },
      { key: 'branchDensity', label: 'Branch Density', min: 2, max: 7, step: 1, unit: '' },
      { key: 'branchAngleDeg', label: 'Branch Split Angle', min: 18, max: 78, step: 1, unit: '°' },
      { key: 'gnarliness', label: 'Organic Gnarliness', min: 0, max: 0.9, step: 0.02, unit: '%', format: (v) => (v * 100).toFixed(0) },
      { key: 'phototropism', label: 'Sun Phototropism / Droop', min: -0.4, max: 0.8, step: 0.05, unit: '%', format: (v) => (v * 100).toFixed(0) },
    ];

    const foliageSliders: Array<{
      key: keyof TreeParams;
      label: string;
      min: number;
      max: number;
      step: number;
      unit: string;
      format?: (v: number) => string;
    }> = [
      { key: 'foliageDensity', label: 'Foliage Cluster Density', min: 0, max: 1.6, step: 0.05, unit: '%', format: (v) => (v * 100).toFixed(0) },
      { key: 'leafSizeM', label: 'Leaf / Sprig Size', min: 0.18, max: 0.75, step: 0.02, unit: ' m', format: (v) => v.toFixed(2) },
      { key: 'windStrength', label: 'Live Wind Sway', min: 0, max: 1.0, step: 0.05, unit: '%', format: (v) => (v * 100).toFixed(0) },
    ];

    const mountTreeSliders = (container: HTMLElement, list: typeof woodSliders) => {
      container.innerHTML = '';
      for (const cfg of list) {
        const val = Number(this.treeParams[cfg.key]);
        const fmt = cfg.format ?? ((v: number) => `${v.toFixed(0)}`);
        const row = document.createElement('div');
        row.className = 'slider-field';
        row.innerHTML = `
          <div class="slider-meta">
            <label for="tree-slider-${cfg.key}">${cfg.label}</label>
            <span id="tree-val-${cfg.key}" class="slider-val">${fmt(val)}${cfg.unit}</span>
          </div>
          <input id="tree-slider-${cfg.key}" class="studio-range" type="range" min="${cfg.min}" max="${cfg.max}" step="${cfg.step}" value="${val}" />
        `;
        const input = row.querySelector('input')!;
        const labelVal = row.querySelector(`#tree-val-${cfg.key}`)!;
        input.addEventListener('input', () => {
          const next = Number(input.value);
          (this.treeParams as unknown as Record<string, number>)[cfg.key] = next;
          labelVal.textContent = `${fmt(next)}${cfg.unit}`;
          this.ensureTreeLabStageActive();
          this.rebuildTreeView();
        });
        container.appendChild(row);
      }
    };

    mountTreeSliders(document.getElementById('tree-wood-sliders')!, woodSliders);
    mountTreeSliders(document.getElementById('tree-foliage-sliders')!, foliageSliders);

    const seedInput = document.getElementById('tree-seed-input') as HTMLInputElement;
    seedInput.addEventListener('change', () => {
      const n = Math.max(1, Math.min(999999, Math.round(Number(seedInput.value) || 1)));
      this.treeParams.seed = n;
      seedInput.value = String(n);
      this.ensureTreeLabStageActive();
      this.rebuildTreeView();
    });

    document.getElementById('btn-tree-random-seed')!.addEventListener('click', () => {
      this.treeParams.seed = Math.floor(1000 + Math.random() * 98999);
      seedInput.value = String(this.treeParams.seed);
      this.ensureTreeLabStageActive();
      this.rebuildTreeView();
      this.showToast(`Generated TreeLab Seed #${this.treeParams.seed}`);
    });

    const barkSelect = document.getElementById('tree-bark-select') as HTMLSelectElement;
    barkSelect.addEventListener('change', () => {
      this.treeParams.barkStyle = barkSelect.value as BarkStyle;
      this.ensureTreeLabStageActive();
      this.rebuildTreeView();
    });

    const foliageSelect = document.getElementById('tree-foliage-select') as HTMLSelectElement;
    foliageSelect.addEventListener('change', () => {
      this.treeParams.foliageStyle = foliageSelect.value as FoliageStyle;
      this.ensureTreeLabStageActive();
      this.rebuildTreeView();
    });

    const colorBase = document.getElementById('tree-color-base') as HTMLInputElement;
    colorBase.addEventListener('input', () => {
      this.treeParams.foliageColorBase = colorBase.value;
      this.ensureTreeLabStageActive();
      this.rebuildTreeView();
    });

    const colorTip = document.getElementById('tree-color-tip') as HTMLInputElement;
    colorTip.addEventListener('input', () => {
      this.treeParams.foliageColorTip = colorTip.value;
      this.ensureTreeLabStageActive();
      this.rebuildTreeView();
    });

    document.getElementById('btn-tree-activate')!.addEventListener('click', () => {
      this.ensureTreeLabStageActive();
      this.rebuildTreeView();
    });

    document.getElementById('btn-tree-export-glb')!.addEventListener('click', async () => {
      if (!this.viewport) return;
      this.ensureTreeLabStageActive();
      try {
        await exportTreeGLB(this.viewport.getTreeExportGroup(), this.treeParams);
        this.showToast(`Exported treelab-${this.treeParams.species}-seed${this.treeParams.seed}.glb`);
      } catch (err) {
        this.showToast(`Tree GLB export failed: ${(err as Error).message}`);
      }
    });

    this.syncTreeLabInputs();
  }

  private ensureTreeLabStageActive(): void {
    if (!this.viewport || this.viewport.getStageSubject() === 'tree') return;
    const modelSelect = document.getElementById('studio-model-select') as HTMLSelectElement | null;
    if (modelSelect) modelSelect.value = 'tree';
    this.activeSampleModelId = 'tree';
    this.setViewportLayoutMode('single');
    this.viewport.setStageSubject('tree');
  }

  private syncTreeLabInputs(): void {
    document.querySelectorAll<HTMLButtonElement>('.tree-species-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.species === this.treeParams.species);
    });
    const seedInput = document.getElementById('tree-seed-input') as HTMLInputElement | null;
    if (seedInput) seedInput.value = String(this.treeParams.seed);
    const barkSelect = document.getElementById('tree-bark-select') as HTMLSelectElement | null;
    if (barkSelect) barkSelect.value = this.treeParams.barkStyle;
    const foliageSelect = document.getElementById('tree-foliage-select') as HTMLSelectElement | null;
    if (foliageSelect) foliageSelect.value = this.treeParams.foliageStyle;
    const cBase = document.getElementById('tree-color-base') as HTMLInputElement | null;
    if (cBase) cBase.value = this.treeParams.foliageColorBase;
    const cTip = document.getElementById('tree-color-tip') as HTMLInputElement | null;
    if (cTip) cTip.value = this.treeParams.foliageColorTip;

    const specs: Array<[keyof TreeParams, (v: number) => string, string]> = [
      ['heightM', (v) => v.toFixed(1), ' m'],
      ['trunkRadiusM', (v) => v.toFixed(2), ' m'],
      ['rootFlare', (v) => (v * 100).toFixed(0), '%'],
      ['branchLevels', (v) => v.toFixed(0), ''],
      ['branchDensity', (v) => v.toFixed(0), ''],
      ['branchAngleDeg', (v) => v.toFixed(0), '°'],
      ['gnarliness', (v) => (v * 100).toFixed(0), '%'],
      ['phototropism', (v) => (v * 100).toFixed(0), '%'],
      ['foliageDensity', (v) => (v * 100).toFixed(0), '%'],
      ['leafSizeM', (v) => v.toFixed(2), ' m'],
      ['windStrength', (v) => (v * 100).toFixed(0), '%'],
    ];
    for (const [key, fmt, unit] of specs) {
      const inp = document.getElementById(`tree-slider-${key}`) as HTMLInputElement | null;
      const valEl = document.getElementById(`tree-val-${key}`);
      const v = Number(this.treeParams[key]);
      if (inp) inp.value = String(v);
      if (valEl) valEl.textContent = `${fmt(v)}${unit}`;
    }
  }

  private rebuildTreeView(): void {
    if (!this.viewport) return;
    const stats = this.viewport.updateTree(this.treeParams);
    const preset = TREE_PRESETS.find((p) => p.id === this.treeParams.species) ?? TREE_PRESETS[0];

    const statsEl = document.getElementById('tree-stats-bar');
    if (statsEl) {
      statsEl.innerHTML = `
        <span><strong>${stats.heightM.toFixed(1)}m</strong> H</span>
        <span><strong>${stats.canopySpreadM.toFixed(1)}m</strong> Spread</span>
        <span><strong>${stats.branchCount}</strong> Branches</span>
        <span><strong>${stats.triangleCount.toLocaleString()}</strong> Tris</span>
        <span><strong>${stats.drawCalls}</strong> Draws</span>
      `;
    }

    if (this.viewport.getStageSubject() === 'tree') {
      document.getElementById('hud-right-label')!.textContent = `TREELAB · ${preset.name.toUpperCase()} · SEED #${this.treeParams.seed}`;
      document.getElementById('hud-proper-score')!.textContent = `${stats.drawCalls} DRAWS`;
      document.getElementById('hud-proper-telemetry')!.textContent =
        `${stats.heightM.toFixed(1)} m tall · ${stats.canopySpreadM.toFixed(1)} m crown · ${stats.branchCount} branches · ${stats.triangleCount.toLocaleString()} tris`;
    }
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
      if (!file) return;
      if (/\.(glb|gltf)$/i.test(file.name)) {
        void this.handleGLBFile(file);
      } else if (file.type.startsWith('image/')) {
        this.loadReferenceArtFile(file);
      } else {
        this.showToast('Drop a .glb/.gltf character model or PNG/JPG reference illustration');
      }
    });
  }

  private async handleGLBFile(file: File): Promise<void> {
    if (!this.viewport) return;
    try {
      this.showToast(`Loading & retargeting ${file.name}...`);
      const rig = await loadAndRetargetGLB(file);
      this.userUploadedCustomGlb = true;
      this.activeSampleModelId = 'custom';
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
    const btn = document.getElementById('btn-play-pause');
    if (btn) btn.textContent = playing ? 'Pause' : 'Play';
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
    const el = document.getElementById('research-brief-body');
    if (!el) return;
    el.innerHTML = `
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

    const bar = document.getElementById('gait-derived-bar');
    if (bar) {
      bar.innerHTML = `
        <div class="metric-cell"><span>Speed</span><strong>${forwardSpeedMps.toFixed(2)} m/s</strong></div>
        <div class="metric-cell"><span>Cycle T</span><strong>${cycleDurationS.toFixed(2)} s</strong></div>
        <div class="metric-cell"><span>Regime</span><strong>${isRunningGait ? 'Flight Run' : 'Double Supp'}</strong></div>
      `;
    }

    const hud = document.getElementById('hud-proper-telemetry');
    if (hud) {
      hud.textContent = `${forwardSpeedMps.toFixed(2)} m/s (${kmh.toFixed(1)} km/h) · ${this.params.cadenceSpm} SPM · Duty ${(this.params.dutyFactor * 100).toFixed(0)}% · ${
        this.params.useFootPlantIK ? 'IK Stance Lock' : 'Pure FK (No IK)'
      }`;
    }
  }

  private renderGaitPhaseTracks(): void {
    const dutyPct = Math.round(this.params.dutyFactor * 100);
    const swingPct = 100 - dutyPct;

    const leftEl = document.getElementById('track-left-foot');
    const rightEl = document.getElementById('track-right-foot');
    if (!leftEl || !rightEl) return;

    leftEl.innerHTML = `
      <div class="phase-seg stance" style="left:0%;width:${dutyPct}%">${this.params.useFootPlantIK ? 'IK STANCE' : 'FK STANCE'} (${dutyPct}%)</div>
      <div class="phase-seg swing" style="left:${dutyPct}%;width:${swingPct}%">FK SWING (${swingPct}%)</div>
    `;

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
    rightEl.innerHTML = rightHtml;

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

    const hudProperScore = document.getElementById('hud-proper-score');
    if (!hudProperScore) return;
    hudProperScore.textContent = `${p.score}/100`;
    hudProperScore.className = `hud-score ${p.overallStatus}`;

    document.getElementById('hud-proper-dot')!.className = `hud-dot ${p.overallStatus}`;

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
    const out = document.getElementById('ai-prompt-output') as HTMLTextAreaElement | null;
    if (!out) return;
    out.value = compileBiomechanicalAIPrompt(
      this.preset,
      this.params,
      this.properAudit,
      this.promptPlatform,
      this.activeTechnique,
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
    const scrubber = document.getElementById('phase-scrubber') as HTMLInputElement | null;
    if (!scrubber) return;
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

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private loop(now: number): void {
    requestAnimationFrame((ts) => this.loop(ts));

    const dtSec = Math.min(0.05, Math.max(0, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;

    if (this.currentView !== 'studio' || !this.viewport) return;

    const { cycleDurationS } = computeCycleMetrics(this.params);
    const scaledDt = this.isPlaying ? dtSec * this.playbackSpeed : 0;
    if (this.isPlaying) {
      this.phase = (this.phase + scaledDt / cycleDurationS) % 1;
    }

    const properPose = evaluateLocomotionPose(this.phase, this.params, 'biomechanical');
    const naivePose = evaluateLocomotionPose(this.phase, this.params, 'naive');

    this.viewport.renderFrame(naivePose, properPose, this.overlays, scaledDt, this.isPlaying);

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
