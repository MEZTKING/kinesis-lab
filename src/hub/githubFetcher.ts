import type { TechniqueCategory, TechniqueStage } from './types.ts';

export interface ParsedGitHubRepo {
  owner: string;
  repo: string;
  canonicalUrl: string;
}

export interface ImportedGitHubDraft {
  name: string;
  subtitle: string;
  category: TechniqueCategory;
  sourceLabel: string;
  sourceUrl: string;
  thumbnailUrl: string;
  installCommand: string;
  summary: string;
  tags: string[];
  principles: string[];
  stages: TechniqueStage[];
  qaChecklist: string[];
}

/**
 * Parses GitHub URLs or `owner/repo` shorthand into normalized owner/repo fields.
 */
export function parseGitHubRepoInput(input: string): ParsedGitHubRepo | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git|\/.*)?$/,
  );
  if (urlMatch) {
    const [, owner, repo] = urlMatch;
    return { owner, repo, canonicalUrl: `https://github.com/${owner}/${repo}` };
  }

  const shortMatch = trimmed.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  if (shortMatch) {
    const [, owner, repo] = shortMatch;
    return { owner, repo, canonicalUrl: `https://github.com/${owner}/${repo}` };
  }

  return null;
}

/**
 * Extracts bullet points and markdown headings from a repository README so users can
 * import any public GitHub 3D modeling/animation technique repo into the Hub in 1 click.
 */
export function extractTechniquesFromMarkdown(markdown: string): {
  principles: string[];
  stages: TechniqueStage[];
  qaChecklist: string[];
} {
  const lines = markdown.split(/\r?\n/);
  const principles: string[] = [];
  const headings: string[] = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    const headingMatch = line.match(/^#{2,3}\s+(.+)$/);
    if (headingMatch) {
      const cleanH = headingMatch[1].replace(/[`*_[\]()#]/g, '').trim();
      if (cleanH.length >= 4 && cleanH.length <= 72 && !/license|star history|table of contents/i.test(cleanH)) {
        headings.push(cleanH);
      }
      continue;
    }

    const bulletMatch = line.match(/^(?:[-*]|\d+[.)])\s+(.+)$/);
    if (bulletMatch) {
      const cleaned = bulletMatch[1]
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[*_`]/g, '')
        .trim();
      if (cleaned.length >= 18 && cleaned.length <= 220 && principles.length < 7) {
        principles.push(cleaned);
      }
    }
  }

  const stages: TechniqueStage[] = headings.slice(0, 5).map((h, i) => ({
    title: `${i + 1}. ${h}`,
    action: `Follow the "${h}" guidance defined in the imported repository.`,
    passCriteria: `Verified against repository specification for ${h}.`,
  }));

  const qaChecklist =
    principles.slice(0, 4).map((p) => (p.length > 90 ? `${p.slice(0, 87)}...` : p));

  return { principles, stages, qaChecklist };
}

export function inferCategory(text: string): TechniqueCategory {
  const lower = text.toLowerCase();
  if (/treelab|ez-tree|tree-gen|modular_tree|treesketchnet|foliage|botanical|procedural tree|sapling/.test(lower)) {
    return 'trees-foliage';
  }
  if (/ui\/?ux|figma|frontend[- ]design|design system|antislop|impeccable|tailwind|hud\b/.test(lower)) {
    return 'ui-ux';
  }
  if (/ableton|reaper|audio|sound|foley|sfx|music|tts\b|speech|elevenlabs|tone\.js|mmaudio|daw\b/.test(lower)) {
    return 'sound-audio';
  }
  if (/narrative|dialogue|storytelling|humanizer|inkle|yarnspinner|twine|screenplay|quest|writing/.test(lower)) {
    return 'story-narrative';
  }
  if (/shader|glsl|wgsl|pbr|material[- ]maker|armorpaint|xatlas|uv unwrap|opencolorio|aces|texture/.test(lower)) {
    return 'textures-shaders';
  }
  if (/unity|godot|unreal|gamedev|game[- ]dev|game[- ]loop|ldtk|tiled|wavefunctioncollapse|level editor|playtest/.test(lower)) {
    return 'game-design';
  }
  if (/krita|aseprite|pixel[- ]art|sprite|comfyui|concept art|illustration|controlnet/.test(lower)) {
    return 'art-illustration';
  }
  if (/remotion|davinci|ffmpeg|manim|motion[- ]canvas|video|cinematic|ltx-video|wan2|storyboard/.test(lower)) {
    return 'video-cinematics';
  }
  if (/effekseer|vfx|particle|meshoptimizer|gltf-transform|playwright|superpowers|get-shit-done/.test(lower)) {
    return 'vfx-pipeline';
  }
  if (/\bblender\b.*\bmcp\b|blender[- ]skills|3d[- ]skills/.test(lower)) {
    return 'ai-skills-mcp';
  }
  if (/walk|run|gait|locomotion|keyframe|animation|ik\b|motion|mocap|lip[- ]sync|rive|spine|liveportrait/.test(lower)) {
    return 'animation';
  }
  if (/retopo|hunyuan|trellis|meshy|tripo|cleanup|decimat|bake/.test(lower)) {
    return 'mesh-refinement';
  }
  if (/rig|armature|skinning|weight|topology|bones|puppeteer|unirig/.test(lower)) {
    return 'rigging-topology';
  }
  if (/\bmcp\b|agent[- ]skills|claude code|codex|skill\.md/.test(lower)) {
    return 'ai-skills-mcp';
  }
  return 'character-modeling';
}

/**
 * Fetches metadata + README from GitHub's public REST API to pre-populate the
 * "Add Technique" form in the Hub.
 */
export async function fetchGitHubTechniqueDraft(repoInput: string): Promise<ImportedGitHubDraft> {
  const parsed = parseGitHubRepoInput(repoInput);
  if (!parsed) {
    throw new Error('Enter a valid GitHub URL (e.g. https://github.com/CheshireMew/character-3d) or owner/repo.');
  }

  const repoRes = await fetch(`https://api.github.com/repos/${parsed.owner}/${parsed.repo}`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!repoRes.ok) {
    throw new Error(`GitHub API returned HTTP ${repoRes.status} for ${parsed.owner}/${parsed.repo}.`);
  }
  const repoData = (await repoRes.json()) as {
    name?: string;
    full_name?: string;
    description?: string;
    topics?: string[];
    language?: string;
  };

  let readmeText = '';
  for (const candidate of ['README.en.md', 'README.md']) {
    const r = await fetch(
      `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/contents/${candidate}`,
      { headers: { Accept: 'application/vnd.github.raw+json' } },
    );
    if (r.ok) {
      readmeText = await r.text();
      break;
    }
  }

  const extracted = extractTechniquesFromMarkdown(readmeText);
  const combinedText = `${repoData.name ?? ''} ${repoData.description ?? ''} ${readmeText.slice(0, 1200)}`;
  const category = inferCategory(combinedText);

  const tags = [
    ...(Array.isArray(repoData.topics) ? repoData.topics.slice(0, 4) : []),
    ...(repoData.language ? [repoData.language] : []),
    'GitHub Import',
  ].slice(0, 5);

  const displayName = (repoData.name ?? parsed.repo)
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return {
    name: displayName,
    subtitle: `Imported from ${parsed.owner}/${parsed.repo}`,
    category,
    sourceLabel: `${parsed.owner}/${parsed.repo}`,
    sourceUrl: parsed.canonicalUrl,
    thumbnailUrl: `https://opengraph.githubassets.com/1/${parsed.owner}/${parsed.repo}`,
    installCommand: `npx skills add ${parsed.owner}/${parsed.repo}`,
    summary:
      repoData.description?.trim() ||
      `Imported 3D modeling & animation technique from ${parsed.owner}/${parsed.repo}.`,
    tags,
    principles:
      extracted.principles.length > 0
        ? extracted.principles
        : [`Apply the workflow documented in ${parsed.canonicalUrl}.`],
    stages: extracted.stages,
    qaChecklist:
      extracted.qaChecklist.length > 0
        ? extracted.qaChecklist
        : ['Verify multi-angle visual alignment against reference artwork', 'Verify clean export and playback'],
  };
}
