import { describe, expect, it } from 'vitest';
import { BUILTIN_TECHNIQUES, CATEGORY_LABELS } from '../hub/builtinTechniques.ts';
import { TechniqueStore } from '../hub/techniqueStore.ts';
import { extractTechniquesFromMarkdown, inferCategory, parseGitHubRepoInput } from '../hub/githubFetcher.ts';
import { resolveTechniqueShowcase, resolveTechniqueThumbnail } from '../hub/thumbnails.ts';
import { buildProceduralTreeGeometry, cloneTreePreset, TREE_PRESETS } from '../engine/treeLabEngine.ts';
import { compileBiomechanicalAIPrompt } from '../export/promptCompiler.ts';
import { clonePresetParams, getPresetById } from '../biomechanics/presets.ts';
import { runAutomatedQAAudit } from '../biomechanics/qaAuditor.ts';

describe('Technique Hub Registry & Store', () => {
  it('ships with all 101 reputable industry & open-source playbooks across 14 disciplines with unique IDs', () => {
    const store = new TechniqueStore();
    const list = store.getAll();
    expect(list.length).toBe(101);

    // Ensure unique IDs and complete playbooks across every built-in technique
    const ids = new Set(list.map((t) => t.id));
    expect(ids.size).toBe(101);
    for (const t of list) {
      expect(t.principles.length, `${t.id} principles`).toBeGreaterThanOrEqual(3);
      expect(t.stages.length, `${t.id} stages`).toBeGreaterThanOrEqual(2);
      expect(t.qaChecklist.length, `${t.id} qaChecklist`).toBeGreaterThanOrEqual(3);
      expect(CATEGORY_LABELS[t.category], `${t.id} category label`).toBeTruthy();
    }

    // Ensure every discipline category is populated
    const categories = Object.keys(CATEGORY_LABELS);
    expect(categories.length).toBe(14);
    for (const cat of categories) {
      expect(list.filter((t) => t.category === cat).length, `category ${cat}`).toBeGreaterThanOrEqual(3);
    }

    // Core 3D & biomechanics playbooks
    expect(list.some((t) => t.id === 'biomech-7-tip-locomotion')).toBe(true);
    expect(list.some((t) => t.id === 'industry-sculpt-retopo-bake')).toBe(true);
    expect(list.some((t) => t.id === 'industry-cloth-pattern-sim')).toBe(true);
    expect(list.some((t) => t.id === 'gh-tencent-hunyuan3d-2')).toBe(true);
    expect(list.some((t) => t.id === 'gh-microsoft-trellis')).toBe(true);
    expect(list.some((t) => t.id === 'gh-vast-unirig')).toBe(true);
    expect(list.some((t) => t.id === 'gh-el4cteo-blender-skills')).toBe(true);
    expect(list.some((t) => t.id === 'gh-ahujasid-mcp-for-blender')).toBe(true);

    // Cross-discipline digital & game-dev playbooks
    expect(list.some((t) => t.id === 'gh-pbakaus-impeccable')).toBe(true);
    expect(list.some((t) => t.id === 'gh-nextlevelbuilder-ui-ux-pro-max')).toBe(true);
    expect(list.some((t) => t.id === 'gh-ahujasid-ableton-mcp')).toBe(true);
    expect(list.some((t) => t.id === 'gh-inkle-ink')).toBe(true);
    expect(list.some((t) => t.id === 'gh-blader-humanizer')).toBe(true);
    expect(list.some((t) => t.id === 'gh-gokayfem-shader-skills')).toBe(true);
    expect(list.some((t) => t.id === 'gh-awesome-gamedev-agent-skills')).toBe(true);
    expect(list.some((t) => t.id === 'gh-acly-krita-ai-diffusion')).toBe(true);
    expect(list.some((t) => t.id === 'gh-remotion-dev-skills')).toBe(true);
    expect(list.some((t) => t.id === 'gh-artemnovitckii-animation-skills')).toBe(true);
    expect(list.some((t) => t.id === 'gh-effekseer-vfx')).toBe(true);
    expect(list.some((t) => t.id === 'gh-obra-superpowers')).toBe(true);
    expect(list.some((t) => t.id === 'treelab-interactive-studio')).toBe(true);
    expect(list.some((t) => t.id === 'gh-ex3d-treelab')).toBe(true);
    expect(list.some((t) => t.id === 'gh-dgreenheck-ez-tree')).toBe(true);

    const char3d = list.find((t) => t.id === 'cheshiremew-character-3d');
    expect(char3d).toBeDefined();
    expect(char3d?.sourceUrl).toBe('https://github.com/CheshireMew/character-3d');
    expect(char3d?.studioDefaults.visualStyle).toBe('clay');
  });

  it('supports adding custom techniques, hiding/restoring built-ins, and JSON round-trip', () => {
    const store = new TechniqueStore();
    const custom = store.upsert({
      ...BUILTIN_TECHNIQUES[1],
      id: 'custom-hard-surface-mech',
      name: 'Hard-Surface Mech Modeling',
      isBuiltIn: false,
    });
    expect(store.getById(custom.id)?.name).toBe('Hard-Surface Mech Modeling');

    expect(store.removeOrHide('cheshiremew-character-3d')).toBe('hidden');
    expect(store.getAll().some((t) => t.id === 'cheshiremew-character-3d')).toBe(false);

    store.restoreAllBuiltIns();
    expect(store.getAll().some((t) => t.id === 'cheshiremew-character-3d')).toBe(true);

    const exported = store.exportJSON();
    const fresh = new TechniqueStore();
    const count = fresh.importJSON(exported);
    expect(count).toBeGreaterThanOrEqual(5);
  });

  it('parses GitHub URLs and extracts workflow stages & rules from README markdown', () => {
    expect(parseGitHubRepoInput('https://github.com/CheshireMew/character-3d')).toEqual({
      owner: 'CheshireMew',
      repo: 'character-3d',
      canonicalUrl: 'https://github.com/CheshireMew/character-3d',
    });
    expect(parseGitHubRepoInput('CheshireMew/character-3d')).toEqual({
      owner: 'CheshireMew',
      repo: 'character-3d',
      canonicalUrl: 'https://github.com/CheshireMew/character-3d',
    });
    expect(parseGitHubRepoInput('not a repo')).toBeNull();

    const sampleMd = `
## Prepare Reference Views
- Lock a single primary front view and derive consistent side and back turnarounds.
## Clay Proportions Check
- Verify head-to-body ratio and silhouette in untextured gray clay before materials.
    `;
    const extracted = extractTechniquesFromMarkdown(sampleMd);
    expect(extracted.principles.length).toBe(2);
    expect(extracted.stages.length).toBe(2);
  });

  it('injects active modeling technique rules into the compiled AI specification prompt', () => {
    const preset = getPresetById('natural-walk');
    const params = clonePresetParams(preset);
    const audit = runAutomatedQAAudit(params, 'biomechanical');
    const char3d = BUILTIN_TECHNIQUES.find((t) => t.id === 'cheshiremew-character-3d')!;

    const prompt = compileBiomechanicalAIPrompt(preset, params, audit, 'blender', char3d);
    expect(prompt).toContain('ACTIVE MODELING / WORKFLOW TECHNIQUE');
    expect(prompt).toContain('CheshireMew/character-3d');
    expect(prompt).toContain('npx skills add CheshireMew/character-3d');
    expect(prompt).toContain('BIOMECHANICAL LOCOMOTION SPECIFICATION');

    const uiTech = BUILTIN_TECHNIQUES.find((t) => t.id === 'gh-pbakaus-impeccable')!;
    const uiPrompt = compileBiomechanicalAIPrompt(preset, params, audit, 'generic-ai', uiTech);
    expect(uiPrompt).toContain('ACTIVE UI / UX & HUD PLAYBOOK');
    expect(uiPrompt).toContain('pbakaus/impeccable');
  });

  it('auto-classifies imported GitHub repos across all creative & game-dev disciplines', () => {
    expect(inferCategory('Figma context MCP for UI/UX design systems')).toBe('ui-ux');
    expect(inferCategory('Ableton Live MCP for music and foley SFX')).toBe('sound-audio');
    expect(inferCategory('Inkle interactive narrative and branching dialogue')).toBe('story-narrative');
    expect(inferCategory('Procedural GLSL shader skills and PBR textures')).toBe('textures-shaders');
    expect(inferCategory('Godot 4 MCP game loop and level editor')).toBe('game-design');
    expect(inferCategory('Aseprite pixel art sprite sheet MCP')).toBe('art-illustration');
    expect(inferCategory('Remotion programmatic video and DaVinci Resolve')).toBe('video-cinematics');
    expect(inferCategory('Effekseer particle VFX and glTF-Transform pipeline')).toBe('vfx-pipeline');
    expect(inferCategory('TreeLab procedural trees and foliage generator')).toBe('trees-foliage');
  });

  it('builds deterministic game-ready 3D procedural trees across all 6 TreeLab species', () => {
    expect(TREE_PRESETS.length).toBe(6);
    for (const preset of TREE_PRESETS) {
      const a = buildProceduralTreeGeometry(cloneTreePreset(preset.id));
      const b = buildProceduralTreeGeometry(cloneTreePreset(preset.id));
      expect(a.stats.branchCount, preset.id).toBeGreaterThanOrEqual(5);
      expect(a.stats.triangleCount, preset.id).toBeGreaterThan(200);
      expect(a.stats.drawCalls, preset.id).toBe(2);
      expect(a.stats.heightM, preset.id).toBeGreaterThan(1.5);
      // Deterministic same-seed output
      expect(a.stats.triangleCount).toBe(b.stats.triangleCount);
      expect(a.stats.branchCount).toBe(b.stats.branchCount);
    }
  });

  it('resolves README showcase galleries, custom GitHub banners, OpenGraph fallback, and explicit URLs', () => {
    const char3d = BUILTIN_TECHNIQUES.find((t) => t.id === 'cheshiremew-character-3d')!;
    const charGallery = resolveTechniqueShowcase(char3d);
    expect(charGallery.length).toBe(4);
    expect(charGallery.map((g) => g.label)).toEqual(['2D Ref Art', '3D Front', '3D Side', '3D Back']);
    expect(resolveTechniqueThumbnail(char3d)).toContain('CheshireMew/character-3d/HEAD/assets/readme/nyxie-art.png');

    const remotion = BUILTIN_TECHNIQUES.find((t) => t.id === 'gh-remotion-dev-remotion')!;
    expect(resolveTechniqueThumbnail(remotion)).toContain('repository-images.githubusercontent.com');

    const inkle = BUILTIN_TECHNIQUES.find((t) => t.id === 'gh-inkle-ink')!;
    expect(resolveTechniqueThumbnail(inkle)).toBe('https://opengraph.githubassets.com/1/inkle/ink');

    const industry = BUILTIN_TECHNIQUES.find((t) => t.id === 'industry-sculpt-retopo-bake')!;
    expect(resolveTechniqueThumbnail(industry)).toBeNull();

    expect(
      resolveTechniqueThumbnail({
        thumbnailUrl: 'https://example.com/thumb.png',
        sourceUrl: 'https://github.com/CheshireMew/character-3d',
      }),
    ).toBe('https://example.com/thumb.png');
  });
});
