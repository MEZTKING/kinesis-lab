import type { CameraPreset, ViewportMode } from '../engine/studioViewport.ts';
import type { GaitPresetId } from '../biomechanics/types.ts';

export type TechniqueCategory =
  | 'character-modeling'
  | 'animation'
  | 'ai-skills-mcp'
  | 'mesh-refinement'
  | 'rigging-topology'
  | 'ui-ux'
  | 'sound-audio'
  | 'story-narrative'
  | 'textures-shaders'
  | 'game-design'
  | 'art-illustration'
  | 'video-cinematics'
  | 'vfx-pipeline'
  | 'trees-foliage';

export type ViewportVisualStyle = 'shaded' | 'clay' | 'xray';

export interface TechniqueStage {
  title: string;
  action: string;
  passCriteria: string;
}

export interface TechniqueDefinition {
  id: string;
  name: string;
  subtitle: string;
  category: TechniqueCategory;
  sourceLabel: string;
  sourceUrl?: string;
  thumbnailUrl?: string;
  installCommand?: string;
  summary: string;
  tags: string[];
  /** Core rules injected into the Studio checklist and AI Prompt Compiler */
  principles: string[];
  /** Ordered production stages (e.g., character-3d's 7-stage modeling workflow) */
  stages: TechniqueStage[];
  /** Automated or manual gate checks before advancing */
  qaChecklist: string[];
  /** Preferred Studio defaults when launching this technique */
  studioDefaults: {
    viewportMode: ViewportMode;
    cameraPreset: CameraPreset;
    visualStyle: ViewportVisualStyle;
    gaitPreset: GaitPresetId;
    startPaused: boolean;
    enableArtOverlayHint: boolean;
  };
  isBuiltIn: boolean;
  hidden?: boolean;
  createdAt: string;
}

export interface TechniqueLibraryExport {
  schema: 'kinesis-lab-techniques-v1';
  exportedAt: string;
  techniques: TechniqueDefinition[];
}
