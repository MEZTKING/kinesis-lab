import { BUILTIN_TECHNIQUES } from './builtinTechniques.ts';
import type { TechniqueDefinition, TechniqueLibraryExport } from './types.ts';

const STORAGE_KEY = 'kinesis-lab.techniques.v1';

function cloneTechnique(t: TechniqueDefinition): TechniqueDefinition {
  return {
    ...t,
    tags: [...t.tags],
    principles: [...t.principles],
    stages: t.stages.map((s) => ({ ...s })),
    qaChecklist: [...t.qaChecklist],
    studioDefaults: { ...t.studioDefaults },
  };
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Persistent registry for built-in and user-added 3D modeling & animation techniques.
 * Users can add custom techniques, hide built-in techniques they dislike, edit any entry,
 * or export/import their full technique library as JSON.
 */
export class TechniqueStore {
  private items: TechniqueDefinition[] = [];

  constructor() {
    this.load();
  }

  private load(): void {
    const defaults = BUILTIN_TECHNIQUES.map(cloneTechnique);
    const storage = getStorage();
    if (!storage) {
      this.items = defaults;
      return;
    }

    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) {
        this.items = defaults;
        return;
      }
      const parsed = JSON.parse(raw) as TechniqueDefinition[];
      if (!Array.isArray(parsed) || parsed.length === 0) {
        this.items = defaults;
        return;
      }

      // Preserve user edits/custom entries while ensuring any newly shipped built-ins appear
      const byId = new Map<string, TechniqueDefinition>();
      for (const def of defaults) {
        byId.set(def.id, def);
      }
      for (const saved of parsed) {
        if (saved && typeof saved.id === 'string' && typeof saved.name === 'string') {
          byId.set(saved.id, cloneTechnique(saved));
        }
      }
      this.items = Array.from(byId.values());
    } catch {
      this.items = defaults;
    }
  }

  private persist(): void {
    const storage = getStorage();
    if (!storage) return;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(this.items));
    } catch {
      // Ignore storage quota issues gracefully
    }
  }

  getAll(includeHidden = false): TechniqueDefinition[] {
    return this.items.filter((t) => includeHidden || !t.hidden).map(cloneTechnique);
  }

  getById(id: string): TechniqueDefinition | undefined {
    const found = this.items.find((t) => t.id === id);
    return found ? cloneTechnique(found) : undefined;
  }

  upsert(tech: TechniqueDefinition): TechniqueDefinition {
    const clean = cloneTechnique(tech);
    const idx = this.items.findIndex((t) => t.id === clean.id);
    if (idx >= 0) {
      this.items[idx] = clean;
    } else {
      this.items.unshift(clean);
    }
    this.persist();
    return cloneTechnique(clean);
  }

  /**
   * Deletes custom techniques permanently; hides built-in techniques so users can swap them
   * out if they dislike one and restore them later if needed.
   */
  removeOrHide(id: string): 'deleted' | 'hidden' | 'not-found' {
    const idx = this.items.findIndex((t) => t.id === id);
    if (idx < 0) return 'not-found';
    if (this.items[idx].isBuiltIn) {
      this.items[idx] = { ...this.items[idx], hidden: true };
      this.persist();
      return 'hidden';
    }
    this.items.splice(idx, 1);
    this.persist();
    return 'deleted';
  }

  restoreAllBuiltIns(): void {
    const customOnly = this.items.filter((t) => !t.isBuiltIn);
    this.items = [...BUILTIN_TECHNIQUES.map(cloneTechnique), ...customOnly];
    this.persist();
  }

  exportJSON(): string {
    const payload: TechniqueLibraryExport = {
      schema: 'kinesis-lab-techniques-v1',
      exportedAt: new Date().toISOString(),
      techniques: this.items.map(cloneTechnique),
    };
    return JSON.stringify(payload, null, 2);
  }

  importJSON(rawJson: string): number {
    const parsed = JSON.parse(rawJson) as Partial<TechniqueLibraryExport> | TechniqueDefinition[];
    const list = Array.isArray(parsed) ? parsed : parsed.techniques;
    if (!Array.isArray(list)) {
      throw new Error('Invalid technique library JSON: expected a techniques array.');
    }
    let imported = 0;
    for (const item of list) {
      if (!item || typeof item.name !== 'string' || !item.name.trim()) continue;
      const id =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : `custom-${Date.now()}-${imported}`;
      this.upsert({
        id,
        name: item.name.trim(),
        subtitle: item.subtitle?.trim() || 'Imported 3D Technique',
        category: item.category || 'character-modeling',
        sourceLabel: item.sourceLabel?.trim() || 'Imported JSON',
        sourceUrl: item.sourceUrl?.trim() || undefined,
        thumbnailUrl: item.thumbnailUrl?.trim() || undefined,
        installCommand: item.installCommand?.trim() || undefined,
        summary: item.summary?.trim() || 'Imported custom modeling/animation workflow.',
        tags: Array.isArray(item.tags) ? item.tags.filter(Boolean) : ['Custom'],
        principles: Array.isArray(item.principles) ? item.principles.filter(Boolean) : [],
        stages: Array.isArray(item.stages) ? item.stages : [],
        qaChecklist: Array.isArray(item.qaChecklist) ? item.qaChecklist.filter(Boolean) : [],
        studioDefaults: item.studioDefaults ?? {
          viewportMode: 'single',
          cameraPreset: 'three-quarter',
          visualStyle: 'clay',
          gaitPreset: 'natural-walk',
          startPaused: true,
          enableArtOverlayHint: true,
        },
        isBuiltIn: false,
        createdAt: item.createdAt || new Date().toISOString(),
      });
      imported++;
    }
    return imported;
  }
}
