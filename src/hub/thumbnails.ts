import { parseGitHubRepoInput } from './githubFetcher.ts';
import type { TechniqueDefinition } from './types.ts';

/**
 * Verified custom GitHub social preview banners (usesCustomOpenGraphImage = true).
 * Repositories without a custom banner automatically fall back to GitHub's official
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
 * Resolves the display thumbnail URL for a technique if one is available:
 * 1. Explicit user/custom `thumbnailUrl`
 * 2. Verified custom GitHub OpenGraph banner (for repos with custom artwork)
 * 3. GitHub's official OpenGraph repository preview card for any GitHub `sourceUrl`
 * 4. `null` for non-repo entries without a thumbnail
 */
export function resolveTechniqueThumbnail(
  tech: Pick<TechniqueDefinition, 'thumbnailUrl' | 'sourceUrl'>,
): string | null {
  if (tech.thumbnailUrl && tech.thumbnailUrl.trim()) {
    return tech.thumbnailUrl.trim();
  }
  if (!tech.sourceUrl) return null;

  const parsed = parseGitHubRepoInput(tech.sourceUrl);
  if (!parsed) return null;

  const key = `${parsed.owner}/${parsed.repo}`.toLowerCase();
  if (CUSTOM_GITHUB_OG_THUMBNAILS[key]) {
    return CUSTOM_GITHUB_OG_THUMBNAILS[key];
  }

  return `https://opengraph.githubassets.com/1/${parsed.owner}/${parsed.repo}`;
}
