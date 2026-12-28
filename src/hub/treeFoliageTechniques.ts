import type { TechniqueDefinition } from './types.ts';

/**
 * Built-in Interactive TreeLab Studio workflow + verified open-source GitHub
 * procedural 3D tree, foliage, and forest modeling pipelines.
 */
export const TREE_FOLIAGE_TECHNIQUES: TechniqueDefinition[] = [
  {
    id: 'treelab-interactive-studio',
    name: 'TreeLab — Interactive 3D Procedural Tree Studio',
    subtitle: 'Built-In Botanical Generator (Oak, Pine, Birch, Sakura, Willow, Bonsai) → .GLB',
    category: 'trees-foliage',
    sourceLabel: 'Kinesis TreeLab · Live 3D Generator',
    summary:
      'Dedicated interactive 3D tree modeling workstation built directly into Kinesis Lab: craft game-ready botanical trees with tapered buttress roots, recursive boughs, spherical canopy normals, live wind sway, Clay/Skeleton QA, and 1-click 2-draw-call .GLB export.',
    tags: ['TreeLab Live', '6 Species', 'Root Flare', 'Spherical Normals', '.GLB Export'],
    principles: [
      'Establish realistic structural tapering (Leonardo da Vinci cross-section area rule) with buttress root flare planted cleanly on y = 0.',
      'Separate macro silhouette (trunk + primary boughs) from secondary limbs and outer foliage clusters before adjusting leaf density.',
      'Transfer smooth outward spherical canopy normals onto leaf cards so crowns shade as cohesive sunlit volumes instead of dark noisy triangles.',
      'Keep real-time trees strictly within 2 draw calls (1 Bark mesh + 1 vertex-colored Foliage mesh) for effortless instancing across forests.',
      'Inspect untextured Clay Silhouette and X-Ray Branch Skeleton views across 3/4, Front, Side, and Top angles before exporting .GLB.',
    ],
    stages: [
      {
        title: '1. Species Silhouette & Trunk Root Flare',
        action: 'Choose a botanical species preset (Oak, Pine, Birch, Sakura, Willow, Bonsai) and dial height, radius, gnarliness, and basal root flare.',
        passCriteria: 'Tree silhouette is unmistakably recognizable by species even with foliage hidden in X-Ray mode.',
      },
      {
        title: '2. Recursive Branching & Canopy Massing',
        action: 'Tune branch levels, density, split angle, phototropism, and leaf cluster sizing for balanced negative space.',
        passCriteria: 'Crown shows natural light gaps ("bird holes") without looking like a solid geometric sphere.',
      },
      {
        title: '3. Clay/Skeleton QA & Game-Ready .GLB Export',
        action: 'Verify triangle budget, wind sway behavior, and ground contact, then export a clean 2-draw-call .GLB asset.',
        passCriteria: 'Clean y = 0 grounding, <= 2 draw calls, and clean import into Blender/Godot/Unity/Unreal.',
      },
    ],
    qaChecklist: [
      'Trunk root flare grounded cleanly at y = 0 with zero floating gap',
      'Branch tapering and gnarliness verified cleanly in X-Ray Skeleton view',
      'Canopy silhouette verified in Matte Clay mode across 3/4, Front, and Side views',
      'Tree exports cleanly in 2 draw calls (Bark + Foliage) within triangle budget',
    ],
    studioDefaults: {
      viewportMode: 'single',
      cameraPreset: 'three-quarter',
      visualStyle: 'shaded',
      gaitPreset: 'natural-walk',
      startPaused: false,
      enableArtOverlayHint: false,
    },
    isBuiltIn: true,
    createdAt: '2026-04-09T00:00:00.000Z',
  },
  {
    id: 'gh-ex3d-treelab',
    name: 'EX3D TreeLab — High-Res Trees, Palms & Impostors',
    subtitle: 'Browser Procedural Vegetation with Octahedral Impostor LODs & Forest Instancing',
    category: 'trees-foliage',
    sourceLabel: 'EX3D/treelab · ★32',
    sourceUrl: 'https://github.com/EX3D/treelab',
    installCommand: 'git clone https://github.com/EX3D/treelab',
    summary:
      'High-resolution procedural browser vegetation engine for authoring deciduous trees, palms, and grasses with automatic octahedral billboard impostors—enabling dense real-time forests at 60+ fps.',
    tags: ['TreeLab', 'Impostors', 'Palms & Grass', 'Forest LODs', 'WebGL'],
    principles: [
      'Author hero trees with rich multi-level geometry at LOD0, then bake octahedral impostor atlases for distant forest horizons.',
      'Use instanced rendering with per-instance scale, yaw, and subtle hue variation so repeated species trees never look cloned.',
      'Match bark and leaf specular/roughness response across LOD0 geometry and distant impostor sprites to eliminate pop-in.',
      'Encode wind bend weights smoothly from root (0.0 rigid) to crown tips (1.0 sway) in vertex attributes.',
    ],
    stages: [
      {
        title: '1. Hero Species & Foliage Atlas',
        action: 'Generate high-resolution trunk, branching hierarchy, and crisp alpha-tested leaf/frond cards.',
        passCriteria: 'Clean close-up botanical silhouette and balanced foliage density.',
      },
      {
        title: '2. Impostor Baking & Forest LOD Chain',
        action: 'Bake multi-angle octahedral impostor sprites and verify seamless LOD0 -> LOD1 -> Impostor transitions.',
        passCriteria: 'Zero luminance pop or harsh silhouette jump across camera distances.',
      },
    ],
    qaChecklist: [
      'LOD0 hero mesh grounded at y = 0 with clean vertex wind weights',
      'Octahedral impostors match LOD0 color temperature and shadow density',
      'Instanced forest draws within target GPU frame budget',
    ],
    studioDefaults: {
      viewportMode: 'single',
      cameraPreset: 'three-quarter',
      visualStyle: 'shaded',
      gaitPreset: 'natural-walk',
      startPaused: false,
      enableArtOverlayHint: false,
    },
    isBuiltIn: true,
    createdAt: '2026-04-10T00:00:00.000Z',
  },
  {
    id: 'gh-studiograylake-treelab',
    name: 'Studio Gray Lake TreeLab — Stylized Low-Poly Forests',
    subtitle: 'Browser & Unity Procedural Oaks, Beeches, Birches, Pines & Ground-Conforming Roots',
    category: 'trees-foliage',
    sourceLabel: 'Studio-Gray-Lake/treelab',
    sourceUrl: 'https://github.com/Studio-Gray-Lake/treelab',
    installCommand: 'git clone https://github.com/Studio-Gray-Lake/treelab',
    summary:
      'Stylized low-poly procedural tree and forest generator (by Studio Gray Lake) focusing on readable species silhouettes (oak, beech, birch, pine, fir), wind shimmer, and terrain-hugging root placement.',
    tags: ['TreeLab', 'Low-Poly Trees', 'Stylized Forests', 'Unity / WebGL'],
    principles: [
      'Prioritize bold, readable species silhouettes (spreading oak vs. slender birch vs. tiered pine) over noisy micro-polygon leaf soup.',
      'Keep foliage polygon counts lean and shade canopies with warm sunlit top gradients and cool shaded interiors.',
      'Adapt root bases cleanly to sloped terrain so trees on hillsides never expose floating trunk edges.',
      'Layer wind shimmer, dappled shadow movement, and atmospheric mist depth to bring stylized forests alive.',
    ],
    stages: [
      {
        title: '1. Species Silhouette & Low-Poly Budget',
        action: 'Define low-poly trunk segments and stylized foliage cluster volumes per tree species.',
        passCriteria: 'Species distinct at 50 m distance with tight triangle budgets.',
      },
      {
        title: '2. Slope-Aware Placement & Wind Polish',
        action: 'Verify root extension beneath y = 0 for sloped ground and tune gentle canopy wind sway.',
        passCriteria: 'Zero floating trunks on hills; cohesive forest palette.',
      },
    ],
    qaChecklist: [
      'Each species reads distinctly in Clay Silhouette mode',
      'Root skirt extends cleanly for sloped terrain placement',
      'Low-poly triangle budget stays lean for dense forest instancing',
    ],
    studioDefaults: {
      viewportMode: 'single',
      cameraPreset: 'three-quarter',
      visualStyle: 'shaded',
      gaitPreset: 'natural-walk',
      startPaused: false,
      enableArtOverlayHint: false,
    },
    isBuiltIn: true,
    createdAt: '2026-04-11T00:00:00.000Z',
  },
  {
    id: 'gh-dgreenheck-ez-tree',
    name: 'EZ-Tree — Three.js Procedural Tree Generator',
    subtitle: 'Parametric Bark, Recursive Branches, Leaf Billboards & Direct WebGL / .GLB Export',
    category: 'trees-foliage',
    sourceLabel: 'dgreenheck/ez-tree · ★1.9k',
    sourceUrl: 'https://github.com/dgreenheck/ez-tree',
    installCommand: 'npm install @dgreenheck/ez-tree',
    summary:
      'Popular open-source Three.js procedural tree library (`@dgreenheck/ez-tree`, 1.9k+ stars) providing deterministic seeded recursive branching, deciduous & evergreen presets, bark PBR textures, leaf billboards, and glTF export.',
    tags: ['Three.js', 'EZ-Tree', 'Procedural Trees', 'npm Package', '1.9k+ Stars'],
    principles: [
      'Drive tree generation from serializable JSON parameter presets and deterministic integer seeds for repeatable level art.',
      'Control recursion depth (levels 0–3), section count, and child branch angle/start-height independently for botanical variety.',
      'Use alpha-tested leaf textures (`alphaTest: 0.5`) rather than alpha-blended transparency to avoid sorting artifacts and overdraw.',
      'Export finalized hero trees to `.glb` and optimize textures/geometry with `glTF-Transform` before shipping.',
    ],
    stages: [
      {
        title: '1. Seeded Preset & Branch Hierarchy',
        action: 'Select deciduous or evergreen base and tune trunk taper, branch force, and twist.',
        passCriteria: 'Natural organic branching flow without unnatural 90° kinks.',
      },
      {
        title: '2. Leaf Card Material & Export Audit',
        action: 'Configure alpha-tested leaf cards, shadow casting, and export `.glb` for runtime validation.',
        passCriteria: 'Crisp shadows with zero alpha-sorting flicker.',
      },
    ],
    qaChecklist: [
      'Deterministic JSON preset & seed stored alongside exported asset',
      'Alpha-tested foliage eliminates transparency sorting glitches',
      'Bark UVs tile smoothly without pinching at branch forks',
    ],
    studioDefaults: {
      viewportMode: 'single',
      cameraPreset: 'three-quarter',
      visualStyle: 'shaded',
      gaitPreset: 'natural-walk',
      startPaused: false,
      enableArtOverlayHint: false,
    },
    isBuiltIn: true,
    createdAt: '2026-04-12T00:00:00.000Z',
  },
  {
    id: 'gh-maximeherpin-modular-tree',
    name: 'Mtree — Node-Based Procedural Trees for Blender',
    subtitle: 'Modular Trunk, Branch, Gravity, Split, Leaf Scattering & Wind Vertex Colors',
    category: 'trees-foliage',
    sourceLabel: 'MaximeHerpin/modular_tree · ★1.3k',
    sourceUrl: 'https://github.com/MaximeHerpin/modular_tree',
    installCommand: 'git clone https://github.com/MaximeHerpin/modular_tree',
    summary:
      'Industry-favorite open-source Blender node-graph add-on (1.3k+ stars) for authoring high-craft procedural trees—chaining Trunk, Branch, Gravity, Split, and Twig nodes with automatic bark UVs, particle leaf scattering, and wind vertex maps.',
    tags: ['Blender Add-on', 'Node Graph', 'Mtree', 'Bark UVs', '1.3k+ Stars'],
    principles: [
      'Construct trees non-destructively via modular nodes (Trunk -> Primary Branches -> Secondary Limbs -> Twigs -> Foliage) so species iterate in seconds.',
      'Bake custom spherical normals onto scattered foliage cards in Blender using a Data Transfer modifier from a smooth canopy hull.',
      'Generate baked branch-hierarchy vertex color masks (R = trunk bend, G = branch sway, B = leaf flutter phase) for game engine wind shaders.',
      'Keep bark junction loops clean and decimate distant twig geometry cleanly for LOD1/LOD2 exports.',
    ],
    stages: [
      {
        title: '1. Modular Wood Hierarchy Graph',
        action: 'Chain Trunk, Split, Gravity, and Branch nodes in Blender Mtree to sculpt authentic wood structure.',
        passCriteria: 'Clean branch forks with continuous bark UV coordinates.',
      },
      {
        title: '2. Foliage Cards, Normal Transfer & Wind Masks',
        action: 'Scatter leaf twig cards, transfer smooth canopy normals, and bake vertex wind weights.',
        passCriteria: 'Soft cohesive shading under 3-point light and smooth engine wind animation.',
      },
    ],
    qaChecklist: [
      'Modular node graph preserved non-destructively in source .blend',
      'Smooth canopy normals transferred onto leaf cards (no dark flat undersides)',
      'Vertex wind channels (trunk / branch / leaf phase) encoded cleanly',
    ],
    studioDefaults: {
      viewportMode: 'single',
      cameraPreset: 'three-quarter',
      visualStyle: 'clay',
      gaitPreset: 'natural-walk',
      startPaused: true,
      enableArtOverlayHint: false,
    },
    isBuiltIn: true,
    createdAt: '2026-04-13T00:00:00.000Z',
  },
  {
    id: 'gh-friggog-tree-gen',
    name: 'Blender Tree-Gen — Weber-Penn Botanical Trees',
    subtitle: 'Botanical Split Ratios, Prune Envelopes & Curve-to-Mesh Tree Authoring',
    category: 'trees-foliage',
    sourceLabel: 'friggog/tree-gen · ★985',
    sourceUrl: 'https://github.com/friggog/tree-gen',
    installCommand: 'git clone https://github.com/friggog/tree-gen',
    summary:
      'Open-source Blender procedural tree generator implementing Weber & Penn botanical growth equations—supporting custom canopy prune envelopes, branch curvature profiles, and clean curve-to-mesh bark generation.',
    tags: ['Weber-Penn', 'Blender', 'Botanical Math', 'Prune Envelopes'],
    principles: [
      'Model species shape using botanical crown envelope profiles (conical, spherical, flame, weeping, cylindrical) before fine twig placement.',
      'Control stem splits, flare, and vertical attraction via physically grounded Weber-Penn ratios.',
      'Convert generated spline curves to adaptive-resolution meshes (higher radial segments on trunk, lower on twigs) to save triangles.',
    ],
    stages: [
      {
        title: '1. Crown Envelope & Weber-Penn Parameters',
        action: 'Select target crown silhouette shape and tune trunk split ratio, base flare, and downward attraction.',
        passCriteria: 'Natural organic branching profile matching botanical reference photos.',
      },
      {
        title: '2. Adaptive Mesh Conversion & Leaf Instancing',
        action: 'Convert splines to low/mid-poly tapered tubes and populate outer twig foliage cards.',
        passCriteria: 'Clean manifold bark mesh with balanced triangle density.',
      },
    ],
    qaChecklist: [
      'Crown silhouette matches reference botanical species profile',
      'Radial mesh resolution steps down cleanly from trunk to twigs',
      'No intersecting zero-thickness branch kinks at fork junctions',
    ],
    studioDefaults: {
      viewportMode: 'single',
      cameraPreset: 'three-quarter',
      visualStyle: 'xray',
      gaitPreset: 'natural-walk',
      startPaused: true,
      enableArtOverlayHint: false,
    },
    isBuiltIn: true,
    createdAt: '2026-04-14T00:00:00.000Z',
  },
  {
    id: 'gh-unibas3d-treesketchnet',
    name: 'TreeSketchNet — Sketch-to-3D Procedural Trees',
    subtitle: '2D Silhouette Sketch → Botanical Parameters → Editable 3D Tree Mesh',
    category: 'trees-foliage',
    sourceLabel: 'Unibas3D/TreeSketchNet · ★36',
    sourceUrl: 'https://github.com/Unibas3D/TreeSketchNet',
    installCommand: 'git clone https://github.com/Unibas3D/TreeSketchNet',
    summary:
      'Art-directed sketch-to-3D tree pipeline predicting procedural botanical parameters directly from rough 2D tree sketches—bridging concept art silhouettes with editable Blender/procedural tree rigs.',
    tags: ['Sketch-to-3D', 'Concept Art', 'Botanical Params', 'Blender Sapling'],
    principles: [
      'Start from a clear 2D concept silhouette sketch defining trunk lean, primary fork height, and crown volume.',
      'Translate concept art into editable procedural tree parameters rather than static uneditable triangle soup.',
      'Verify final 3D tree silhouette directly against the concept sketch using Studio Ref Art Overlay.',
    ],
    stages: [
      {
        title: '1. Concept Tree Silhouette Sketch',
        action: 'Draw trunk gesture line and major canopy mass shapes matching world art direction.',
        passCriteria: 'Distinct silhouette readable in solid black against bright sky.',
      },
      {
        title: '2. Parameter Inference & Procedural Refinement',
        action: 'Generate editable procedural tree parameters and refine branch/leaf balance in 3D.',
        passCriteria: '3D tree aligns cleanly with concept sketch from hero camera angle.',
      },
    ],
    qaChecklist: [
      '3D tree silhouette aligns cleanly with source concept sketch',
      'Parameters remain procedurally editable for biome variants',
      'Foliage distribution holds strong readability from all angles',
    ],
    studioDefaults: {
      viewportMode: 'single',
      cameraPreset: 'front',
      visualStyle: 'clay',
      gaitPreset: 'natural-walk',
      startPaused: true,
      enableArtOverlayHint: true,
    },
    isBuiltIn: true,
    createdAt: '2026-04-15T00:00:00.000Z',
  },
];
