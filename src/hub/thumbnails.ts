import { parseGitHubRepoInput } from './githubFetcher.ts';
import type { TechniqueDefinition } from './types.ts';

export interface ShowcaseMediaItem {
  url: string;
  label: string;
  /** True when the image works well as a 2D Reference Art Overlay in Studio */
  refOverlayReady?: boolean;
}

/**
 * Verified README showcase renders, turnarounds, before/after comparisons, and live demo media
 * extracted directly from each repository. Preferred over generic OpenGraph text cards.
 */
export const REPO_SHOWCASE_MEDIA: Record<string, ShowcaseMediaItem[]> = {
  'cheshiremew/character-3d': [
    {
      url: 'https://raw.githubusercontent.com/CheshireMew/character-3d/HEAD/assets/readme/nyxie-art.png',
      label: '2D Ref Art',
      refOverlayReady: true,
    },
    {
      url: 'https://raw.githubusercontent.com/CheshireMew/character-3d/HEAD/assets/readme/nyxie-front.png',
      label: '3D Front',
      refOverlayReady: true,
    },
    {
      url: 'https://raw.githubusercontent.com/CheshireMew/character-3d/HEAD/assets/readme/nyxie-side.png',
      label: '3D Side',
      refOverlayReady: true,
    },
    {
      url: 'https://raw.githubusercontent.com/CheshireMew/character-3d/HEAD/assets/readme/nyxie-back.png',
      label: '3D Back',
      refOverlayReady: true,
    },
  ],
  'tencent-hunyuan/hunyuan3d-2.1': [
    {
      url: 'https://raw.githubusercontent.com/Tencent-Hunyuan/Hunyuan3D-2.1/HEAD/assets/images/teaser.jpg',
      label: '3D & PBR Teaser',
    },
  ],
  'microsoft/trellis': [
    {
      url: 'https://raw.githubusercontent.com/microsoft/TRELLIS/HEAD/assets/teaser.png',
      label: 'Structured 3D Gallery',
    },
  ],
  'vast-ai-research/unirig': [
    {
      url: 'https://raw.githubusercontent.com/VAST-AI-Research/UniRig/HEAD/assets/doc/unirig_teaser.png',
      label: 'Auto-Rigging Overview',
    },
    {
      url: 'https://raw.githubusercontent.com/VAST-AI-Research/UniRig/HEAD/assets/doc/devil.gif',
      label: 'Rigged Character Demo',
    },
    {
      url: 'https://raw.githubusercontent.com/VAST-AI-Research/UniRig/HEAD/assets/doc/dragon.gif',
      label: 'Creature Rig Demo',
    },
  ],
  'seed3d/puppeteer': [
    {
      url: 'https://raw.githubusercontent.com/Seed3D/Puppeteer/HEAD/assets/puppeteer_teaser.gif',
      label: 'Auto-Rig & Motion Demo',
    },
  ],
  'el4cteo/blender-skills': [
    {
      url: 'https://raw.githubusercontent.com/EL4CTEO/blender-skills/HEAD/assets/blender-agent-skills.png',
      label: 'Blender 5.3 Pipeline',
    },
    {
      url: 'https://raw.githubusercontent.com/EL4CTEO/blender-skills/HEAD/docs/comparison/media/sonnet-preview.webp',
      label: 'Rendered Output Preview',
    },
  ],
  'ahujasid/mcp-for-blender': [
    {
      url: 'https://raw.githubusercontent.com/ahujasid/mcp-for-blender/HEAD/assets/codex-screenshot.png',
      label: 'Live Blender MCP Scene',
    },
  ],
  'arjun988/blender-skills': [
    {
      url: 'https://raw.githubusercontent.com/arjun988/blender-skills/HEAD/assets/Blender.png',
      label: '94 Specialist Skills',
    },
  ],
  'pbakaus/impeccable': [
    {
      url: 'https://github.com/pbakaus/impeccable/raw/main/docs/images/readme-with.webp',
      label: 'After Impeccable',
    },
    {
      url: 'https://github.com/pbakaus/impeccable/raw/main/docs/images/readme-without.webp',
      label: 'Before (Generic AI UI)',
    },
  ],
  'gamedev-skills/awesome-gamedev-agent-skills': [
    {
      url: 'https://raw.githubusercontent.com/gamedev-skills/awesome-gamedev-agent-skills/HEAD/docs/assets/awesome-gamedev.jpg',
      label: '82 Game Dev Skills',
    },
    {
      url: 'https://raw.githubusercontent.com/gamedev-skills/awesome-gamedev-agent-skills/HEAD/docs/assets/game-loop-concept.jpg',
      label: 'Game Loop Workflow',
    },
  ],
  'artemnovitckii/claude-animation-skills': [
    {
      url: 'https://raw.githubusercontent.com/artemnovitckii/claude-animation-skills/HEAD/docs/all-styles.gif',
      label: '16 Animation Styles',
    },
  ],
  'nolangz/pixel2motion': [
    {
      url: 'https://raw.githubusercontent.com/nolangz/pixel2motion/HEAD/docs/gifs/claude-horizon.gif',
      label: 'Animated Motion QA',
    },
    {
      url: 'https://raw.githubusercontent.com/nolangz/pixel2motion/HEAD/docs/pixels/horizon-pixel.png',
      label: 'Vector Keyframe',
    },
  ],
  'klingairesearch/liveportrait': [
    {
      url: 'https://raw.githubusercontent.com/KlingAIResearch/LivePortrait/HEAD/assets/docs/showcase2.gif',
      label: 'Portrait Expression Driving',
    },
    {
      url: 'https://raw.githubusercontent.com/KlingAIResearch/LivePortrait/HEAD/assets/docs/inference.gif',
      label: 'Gaze & Lip Retargeting',
    },
  ],
  'acly/krita-ai-diffusion': [
    {
      url: 'https://raw.githubusercontent.com/Acly/krita-ai-diffusion/HEAD/media/screenshot-video-preview.webp',
      label: 'Live Krita Painting',
    },
    {
      url: 'https://raw.githubusercontent.com/Acly/krita-ai-diffusion/HEAD/media/screenshot-regions.png',
      label: 'Regional Control',
    },
  ],
  'diivi/aseprite-mcp': [
    {
      url: 'https://raw.githubusercontent.com/diivi/aseprite-mcp/HEAD/examples/cosy_room/cosy_room.gif',
      label: 'Pixel Scene Animation',
    },
    {
      url: 'https://raw.githubusercontent.com/diivi/aseprite-mcp/HEAD/examples/swordsman/swordsman_slash.gif',
      label: 'Character Slash Cycle',
    },
    {
      url: 'https://raw.githubusercontent.com/diivi/aseprite-mcp/HEAD/examples/swordsman/opus_redraw.png',
      label: 'Sprite Art',
    },
  ],
  'gokayfem/shader-skills': [
    {
      url: 'https://github.com/gokayfem/shader-skills/releases/download/showcase-previews-v1/example-patinated-brass.webp',
      label: 'PBR Patinated Brass',
    },
    {
      url: 'https://github.com/gokayfem/shader-skills/releases/download/showcase-previews-v1/example-procedural-city.webp',
      label: 'Procedural City GLSL',
    },
    {
      url: 'https://github.com/gokayfem/shader-skills/releases/download/showcase-previews-v1/example-cloudline-forest.webp',
      label: 'Volumetric Shader',
    },
  ],
  'armory3d/armory': [
    {
      url: 'https://armory3d.com/img/git.jpg',
      label: 'Armory3D / PBR Render',
    },
  ],
  'jpcy/xatlas': [
    {
      url: 'https://user-images.githubusercontent.com/3744372/69908461-48cace80-143e-11ea-8b73-efea5a9f036e.png',
      label: 'UV Atlas Parameterization',
    },
    {
      url: 'https://user-images.githubusercontent.com/3744372/69908463-48cace80-143e-11ea-8035-b669d1a455f6.png',
      label: 'Packed UV Charts',
    },
  ],
  'mxgmn/wavefunctioncollapse': [
    {
      url: 'https://raw.githubusercontent.com/mxgmn/WaveFunctionCollapse/HEAD/images/wfc.png',
      label: 'WFC Synthesized Worlds',
    },
    {
      url: 'https://raw.githubusercontent.com/mxgmn/WaveFunctionCollapse/HEAD/images/wfc.gif',
      label: 'Constraint Collapse Demo',
    },
  ],
  'lightricks/ltx-video': [
    {
      url: 'https://raw.githubusercontent.com/Lightricks/LTX-Video/HEAD/docs/_static/ltx-video_i2v_example_00001.gif',
      label: 'Image-to-Video Sample 1',
    },
    {
      url: 'https://raw.githubusercontent.com/Lightricks/LTX-Video/HEAD/docs/_static/ltx-video_i2v_example_00002.gif',
      label: 'Image-to-Video Sample 2',
    },
  ],
  'samuelgursky/davinci-resolve-mcp': [
    {
      url: 'https://raw.githubusercontent.com/samuelgursky/davinci-resolve-mcp/main/docs/images/control-panel/01-overview.png',
      label: 'Resolve MCP Control Panel',
    },
  ],
  'ace-music/ace-step': [
    {
      url: 'https://raw.githubusercontent.com/ACE-Music/ACE-Step/HEAD/assets/rap_machine_demo.gif',
      label: 'Music Synthesis Demo',
    },
  ],
  'effekseer/effekseer': [
    {
      url: 'https://raw.githubusercontent.com/effekseer/Effekseer/HEAD/docs/Images/EpicMegaGrants_Effekseer.png',
      label: 'Effekseer Real-Time VFX',
    },
  ],
  'ex3d/treelab': [
    {
      url: 'https://raw.githubusercontent.com/EX3D/treelab/HEAD/media/film1.webp',
      label: 'Procedural Trees',
    },
    {
      url: 'https://raw.githubusercontent.com/EX3D/treelab/HEAD/media/film2.webp',
      label: 'Palms & Impostors',
    },
  ],
  'dgreenheck/ez-tree': [
    {
      url: 'https://github.com/user-attachments/assets/cb5f5edd-3e1b-453d-925f-734965126b17',
      label: 'EZ-Tree WebGL Studio',
    },
  ],
  'unibas3d/treesketchnet': [
    {
      url: 'https://raw.githubusercontent.com/Unibas3D/TreeSketchNet/HEAD/imgs/teaser_efficientnet_2.png',
      label: 'Sketch-to-3D Trees',
    },
    {
      url: 'https://raw.githubusercontent.com/Unibas3D/TreeSketchNet/HEAD/imgs/sapling_addon_1.png',
      label: 'Oak Sapling',
    },
    {
      url: 'https://raw.githubusercontent.com/Unibas3D/TreeSketchNet/HEAD/imgs/sapling_addon_2.png',
      label: 'Conifer Sapling',
    },
  ],
};

/**
 * Verified custom GitHub social preview banners (usesCustomOpenGraphImage = true).
 * Repositories without a README showcase or custom banner fall back to GitHub's official
 * 1280x640 OpenGraph card at `https://opengraph.githubassets.com/1/<owner>/<repo>`.
 */
export const CUSTOM_GITHUB_OG_THUMBNAILS: Record<string, string> = {
  'nextlevelbuilder/ui-ux-pro-max-skill':
    'https://repository-images.githubusercontent.com/1106996539/d7c84c2d-e797-405f-a868-87fb194e8432',
  'smokeeaasd/flawless-ui-ux':
    'https://repository-images.githubusercontent.com/1444413035/c0a753fc-fe8c-490e-9fe4-ac002a4e41f1',
  'elevenlabs/elevenlabs-mcp':
    'https://repository-images.githubusercontent.com/948516412/eea377e3-942f-4c4a-a519-25307976f9ee',
  'yarnspinnertool/yarnspinner':
    'https://repository-images.githubusercontent.com/43618365/c22d4780-d94c-11e9-8d9f-39f133c1e1d1',
  'nathanhoad/godot_dialogue_manager':
    'https://repository-images.githubusercontent.com/452207173/ae00bef0-e239-4c13-b0f3-7975f8ff4023',
  'blader/humanizer':
    'https://repository-images.githubusercontent.com/1136666433/96e8e1ef-3e9d-4c03-be6f-15d6fd662f6d',
  'aboudjem/humanizer-skill':
    'https://repository-images.githubusercontent.com/1174023844/56617fdf-1635-459b-968d-d837b51959a4',
  'smixs/visual-story':
    'https://repository-images.githubusercontent.com/1467516747/9f9656a0-cfc6-4665-a35b-4caa408c834a',
  'comfy-org/comfyui':
    'https://repository-images.githubusercontent.com/589831718/8894dcc0-5f53-4f3c-97f0-50d820b7779b',
  'remotion-dev/remotion':
    'https://repository-images.githubusercontent.com/274495425/970f34be-47bd-4010-9def-bc1bf7fb0669',
  'motion-canvas/motion-canvas':
    'https://repository-images.githubusercontent.com/520955562/cc460c06-142c-4559-bd70-5ed5a5a797e3',
  'rodzill4/material-maker':
    'https://repository-images.githubusercontent.com/141905920/177bc2b6-b69a-451a-81b3-bc9e1c5f46f8',
  'patriciogonzalezvivo/thebookofshaders':
    'https://repository-images.githubusercontent.com/32267301/46578c00-9a17-11eb-81ed-6719b09490c2',
  'coplaydev/unity-mcp':
    'https://repository-images.githubusercontent.com/950564038/eca80507-594c-42f0-b5b5-c1f7443ea535',
  'ivanmurzak/unity-mcp':
    'https://repository-images.githubusercontent.com/959123498/e8a8db93-70b0-4e8b-a304-6c40771fc909',
  'mapeditor/tiled':
    'https://repository-images.githubusercontent.com/1418150/c72d8901-3ead-4fda-9596-254fb9ac5977',
  'donmccurdy/gltf-transform':
    'https://repository-images.githubusercontent.com/149730090/cbba5400-930f-11ea-8bb8-092f3268a7bf',
  'mifsopo1/mifblender':
    'https://repository-images.githubusercontent.com/1451558825/1cc6712c-a351-4d93-aa73-099140e131c0',
};

/**
 * Returns the full ordered showcase media gallery for a technique (e.g., 2D art + 3D Front/Side/Back
 * renders for CheshireMew/character-3d, before/after UI for Impeccable, shader previews, etc.).
 */
export function resolveTechniqueShowcase(
  tech: Pick<TechniqueDefinition, 'thumbnailUrl' | 'sourceUrl'>,
): ShowcaseMediaItem[] {
  if (tech.thumbnailUrl && tech.thumbnailUrl.trim()) {
    return [{ url: tech.thumbnailUrl.trim(), label: 'Custom Preview', refOverlayReady: true }];
  }
  if (!tech.sourceUrl) return [];

  const parsed = parseGitHubRepoInput(tech.sourceUrl);
  if (!parsed) return [];

  const key = `${parsed.owner}/${parsed.repo}`.toLowerCase();
  if (REPO_SHOWCASE_MEDIA[key]?.length) {
    return REPO_SHOWCASE_MEDIA[key];
  }
  if (CUSTOM_GITHUB_OG_THUMBNAILS[key]) {
    return [{ url: CUSTOM_GITHUB_OG_THUMBNAILS[key], label: 'Repo Preview' }];
  }
  return [
    {
      url: `https://opengraph.githubassets.com/1/${parsed.owner}/${parsed.repo}`,
      label: 'GitHub Preview',
    },
  ];
}

/**
 * Resolves the primary display thumbnail URL for a technique if one is available:
 * 1. Explicit user/custom `thumbnailUrl`
 * 2. First verified README showcase render/demo (real 3D renders, screenshots, before/after)
 * 3. Verified custom GitHub OpenGraph banner
 * 4. GitHub's official OpenGraph repository preview card
 * 5. `null` for non-repo entries without a thumbnail
 */
export function resolveTechniqueThumbnail(
  tech: Pick<TechniqueDefinition, 'thumbnailUrl' | 'sourceUrl'>,
): string | null {
  const gallery = resolveTechniqueShowcase(tech);
  return gallery.length > 0 ? gallery[0].url : null;
}
