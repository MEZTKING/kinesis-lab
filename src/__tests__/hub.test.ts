import { describe, expect, it } from 'vitest';
import { BUILTIN_TECHNIQUES } from '../hub/builtinTechniques.ts';
import { TechniqueStore } from '../hub/techniqueStore.ts';
import { extractTechniquesFromMarkdown, parseGitHubRepoInput } from '../hub/githubFetcher.ts';
import { compileBiomechanicalAIPrompt } from '../export/promptCompiler.ts';
import { clonePresetParams, getPresetById } from '../biomechanics/presets.ts';
import { runAutomatedQAAudit } from '../biomechanics/qaAuditor.ts';

describe('Technique Hub Registry & Store', () => {
  it('ships with 7-Tip Biomechanical Locomotion and CheshireMew/character-3d built-ins', () => {
    const store = new TechniqueStore();
    const list = store.getAll();
    expect(list.length).toBeGreaterThanOrEqual(4);
    expect(list.some((t) => t.id === 'biomech-7-tip-locomotion')).toBe(true);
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
  });
});
