import type { TechniqueDefinition } from './types.ts';
import { INDUSTRY_TECHNIQUES } from './industryTechniques.ts';
import { OPENSOURCE_TECHNIQUES } from './openSourceTechniques.ts';
import { CREATIVE_DISCIPLINE_TECHNIQUES } from './creativeDisciplineTechniques.ts';
import { GAMEDEV_ANIMATION_TECHNIQUES } from './gameDevAnimationTechniques.ts';
import { TREE_FOLIAGE_TECHNIQUES } from './treeFoliageTechniques.ts';

const CORE_STUDIO_TECHNIQUES: TechniqueDefinition[] = [
  {
    id: 'biomech-7-tip-locomotion',
    name: '7-Tip Biomechanical Locomotion',
    subtitle: 'Hybrid IK/FK Rigging, Anatomical ROM & Automated QA',
    category: 'animation',
    sourceLabel: '@maxt3chno · AI 3D Animation Setup',
    sourceUrl: 'https://x.com/maxt3chno/status/2137178032917930148',
    summary:
      'Replaces naive AI keyframe sine waves with biomechanics research briefs, physical gait parameters, physiological joint clamps, analytical 2-bone foot-plant IK, spinal counter-rotation, cascading arm follow-through, and automated QA verification.',
    tags: ['Locomotion', '2-Bone IK', 'ROM Limits', 'Automated QA', 'Split Compare'],
    principles: [
      'Research locomotion biomechanics (inverted pendulum walk vs. spring-mass run) before generating keyframes.',
      'Define explicit gait parameters: cadence (SPM), stride length (m), torso forward lean, and stance duty factor.',
      'Enforce strict anatomical joint limits for elbow flexion, wrist radial/ulnar deviation, and knee hinge ROM.',
      'Use analytical 2-bone IK for zero-slide foot planting during stance and hip-driven FK for leg recovery swing.',
      'Couple pelvis axial yaw with opposing thoracic counter-rotation and vestibulo-ocular head gaze stabilization.',
      'Add cascading phase offsets from shoulder -> elbow -> wrist for natural pendulum follow-through.',
      'Run automated full-cycle checks for foot sliding, joint snapping, ROM breaches, and C0/C1 loop continuity.',
    ],
    stages: [
      {
        title: '1. Biomechanics Research Brief',
        action: 'Select inverted-pendulum walk or spring-mass run dynamics and map stance/swing timing.',
        passCriteria: 'CoM height phase and double-support/flight intervals match target gait regime.',
      },
      {
        title: '2. Calibrate Gait & ROM Envelope',
        action: 'Set cadence, stride length, forward lean, and physiological joint limits before solving.',
        passCriteria: 'Zero backward elbow/knee hyperextension and wrist deviation within [-20°, +32°].',
      },
      {
        title: '3. Solve Hybrid IK/FK & Coupling',
        action: 'Lock stance feet on y = 0 via 2-bone IK, blend into FK swing, add spine counter-twist and arm lag.',
        passCriteria: 'Planted heel/sole/ball stays locked to the 1.00 m calibrated floor with smooth transitions.',
      },
      {
        title: '4. Automated QA Gate & Export',
        action: 'Audit 72 cycle samples for foot slide, angular jerk, ground clip, and 0%–100% loop seam.',
        passCriteria: 'All 5 automated checks PASS (score >= 90/100) before baking .glb / Blender .py.',
      },
    ],
    qaChecklist: [
      'Core stance foot sliding velocity <= 35 mm/s',
      'Normalized joint angular snap <= 520 °/s (zero IK knee pop)',
      'Zero anatomical ROM breaches on wrists, elbows, knees, ankles',
      'Seamless C0/C1 loop seam (<= 4 mm pos / <= 1.5° angle)',
      'Zero ground plane penetration beneath y = 0',
    ],
    studioDefaults: {
      viewportMode: 'split',
      cameraPreset: 'three-quarter',
      visualStyle: 'shaded',
      gaitPreset: 'natural-walk',
      startPaused: false,
      enableArtOverlayHint: false,
    },
    isBuiltIn: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'cheshiremew-character-3d',
    name: 'Illustration-to-Blender Character 3D',
    subtitle: 'Reference Turnarounds, Part-Layered Modeling & Likeness Alignment',
    category: 'character-modeling',
    sourceLabel: 'CheshireMew/character-3d',
    sourceUrl: 'https://github.com/CheshireMew/character-3d',
    installCommand: 'npx skills add CheshireMew/character-3d',
    summary:
      'Structured AI-assisted Blender character modeling workflow: align against 2D illustration turnarounds (front/side/back), build from scratch or refine part-separated AI 3D meshes (e.g., Hunyuan 3D), verify untextured clay silhouette first, and iterate non-destructively with inspect -> patch -> compare.',
    tags: ['Blender', 'Turnaround', 'Clay Check', 'Part Separation', 'Likeness Overlay'],
    principles: [
      'Lock a single primary front illustration and derive consistent front, side, back, and 3/4 turnaround references—explicitly flagging inferred details.',
      'Choose Route A (build from scratch / base mesh library) or Route B (AI 3D generation like Hunyuan 3D -> split hair, body, garments, and accessories into editable parts -> refine).',
      'Verify proportions, head-to-body ratio, and silhouette in untextured clay gray mode across front, side, and back views BEFORE applying shaders or rigging.',
      'Overlay original illustration linework directly onto same-camera renders to pinpoint gaze, bangs, contour, and placement drift.',
      'Model hair (cap -> primary bangs -> back strands) and garments in physically ordered layers with clean thickness and zero clipping.',
      'Iterate non-destructively: inspect shared materials/objects first, patch into a new candidate version, and compare side-by-side at identical camera, frame, and lighting.',
      'Never use motion tests to mask failing static likeness; pass full static multi-angle review before binding skeleton, blink/speech shapes, and cloth motion.',
    ],
    stages: [
      {
        title: '1. Reference Views & Modeling Guide',
        action: 'Collect front/side/back artwork, mark distinctive traits (eye gaze, hair partings, garment layers), and choose Route A (scratch) or Route B (AI-gen refine).',
        passCriteria: 'All hidden/inferred regions flagged; layer order and attachment points documented.',
      },
      {
        title: '2. Proportions & Clay Silhouette Blockout',
        action: 'Establish body volumes, head-to-body ratio, and rough hair/garment silhouettes in untextured clay gray.',
        passCriteria: 'Character is recognizable at thumbnail scale; front, side, and back proportions agree.',
      },
      {
        title: '3. Head, Gaze & Hair Parting Refinement',
        action: 'Sculpt bare head, iris/eyelid coverage, hair cap, and separated strand groups matched against same-angle linework.',
        passCriteria: 'Front expression matches artwork; side/back volumes hold without flat pancake gaps.',
      },
      {
        title: '4. Layered Garments, Accessories & Materials',
        action: 'Build outfits in wearable layers with clean hem thickness, separate swappable props, and illustration-faithful colors/UVs.',
        passCriteria: 'Zero z-fighting, floating trim, plastic specular washout, or back-view holes.',
      },
      {
        title: '5. Static Multi-Angle Review Gate',
        action: 'Re-open saved candidate from disk and verify front, side, back, and weakest oblique angles with artwork overlay.',
        passCriteria: 'No obvious distortion from the weakest angle; all parts integrated cleanly.',
      },
      {
        title: '6. Rigging, Expressions & Motion Stress Test',
        action: 'Bind skeleton, test blinks/visemes, and run Kinesis Lab biomechanical locomotion to catch skinning pinch and garment/hair clipping.',
        passCriteria: 'Joints deform cleanly under walk/jog cycles with zero foot slide or mesh poke-through.',
      },
    ],
    qaChecklist: [
      'Front, side, and back clay silhouettes align with reference turnaround',
      'Artwork overlay check confirms eye gaze, iris cover, and bangs parting',
      'Hair, body, garments, and accessories remain cleanly separated & editable',
      'Zero back-face holes, floating accessories, or plastic specular artifacts',
      'Static multi-angle review passed before starting rigging/locomotion tests',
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
    createdAt: '2026-01-02T00:00:00.000Z',
  },
  {
    id: 'ai-mesh-cleanup-retopo',
    name: 'AI Mesh Cleanup & Retopology Pipeline',
    subtitle: 'Hunyuan / Meshy / Tripo Raw Export -> Production Rigged Character',
    category: 'mesh-refinement',
    sourceLabel: 'Hybrid AI-Gen Refinement Workflow',
    summary:
      'Turns raw single-shell AI 3D generator exports into animation-ready characters by separating fused fingers/hair/garments, rebuilding clean quad loops around elbows, knees, and wrists, baking high-to-low normal maps, and validating weight painting.',
    tags: ['Hunyuan 3D', 'Retopology', 'Quad Loops', 'Baking', 'GLB Ready'],
    principles: [
      'Split raw fused AI meshes immediately into logical sub-meshes (head, hair, torso, hands, garments, shoes) before touching topology.',
      'Reconstruct separated fingers and clean thumb opposition so hands never deform like mittens.',
      'Place 3+ concentric quad edge loops around shoulders, elbows, wrists, hips, knees, and ankles for crease-free skinning.',
      'Smooth jagged AI clothing hems and clean blotchy hair clumps without altering the approved silhouette.',
      'Bake surface detail from the high-poly AI sculpt onto clean UV-unwrapped low-poly topology before rigging.',
      'Stress-test every major joint across its full anatomical ROM using the Kinesis Lab biomechanical solver.',
    ],
    stages: [
      {
        title: '1. Audit Raw AI Export',
        action: 'Check scale (1.76 m Y-up), face orientation, non-manifold edges, and fused limb/hair regions.',
        passCriteria: 'Mesh normalized to meters, standing on y = 0, facing +Z.',
      },
      {
        title: '2. Part Separation & Hand Rescue',
        action: 'Cut apart hair, clothes, props, and fused fingers; rebuild clean palm & thumb pivot geometry.',
        passCriteria: 'All parts individually selectable; 5 distinct articulated digits per hand.',
      },
      {
        title: '3. Deformation-Ready Quad Retopology',
        action: 'Lay clean edge flow around eyes/mouth and triple edge loops on knees, elbows, wrists, and shoulders.',
        passCriteria: 'All-quad deformation zones; target real-time triangle budget met.',
      },
      {
        title: '4. UV Unwrap, Baking & Rig Stress Test',
        action: 'Bake diffuse/normal/roughness maps, auto-weight skeleton, and verify deformation under live gait cycles.',
        passCriteria: 'Zero candy-wrapper forearm twist, zero armpit collapse, zero shoe clipping.',
      },
    ],
    qaChecklist: [
      'Scale normalized to real-world meters standing cleanly on y = 0',
      'Triple deformation edge loops verified at shoulders, elbows, wrists, knees',
      'Fingers separated with anatomical thumb angle and clean palm topology',
      'Zero non-manifold vertices, inverted normals, or UV seam bleeding',
      'Weight-paint stress test passes Natural Walk and Athletic Jog without pinching',
    ],
    studioDefaults: {
      viewportMode: 'single',
      cameraPreset: 'three-quarter',
      visualStyle: 'xray',
      gaitPreset: 'power-walk',
      startPaused: false,
      enableArtOverlayHint: false,
    },
    isBuiltIn: true,
    createdAt: '2026-01-03T00:00:00.000Z',
  },
  {
    id: 'stylized-secondary-motion',
    name: 'Stylized Character & Secondary Physics Rig',
    subtitle: 'Clean Silhouettes, Expressive Posing & Hair/Cloth Clearance',
    category: 'rigging-topology',
    sourceLabel: 'Stylized Production Pipeline',
    summary:
      'Focused on stylized / anime 3D characters where silhouette readability, exaggerated swagger/crouch posing, custom face normals, and non-clipping hair/cape secondary chains matter as much as grounded footwork.',
    tags: ['Stylized', 'Secondary Motion', 'Silhouette', 'Cloth Clearance'],
    principles: [
      'Evaluate silhouette readability from 3/4 and side profiles at small viewport scale before detailing.',
      'Transfer smooth spherical normals to stylized faces to prevent harsh nose/cheek shading artifacts under motion.',
      'Keep primary locomotion strictly grounded with 2-bone IK even when upper-body styling is exaggerated.',
      'Use conservative joint ROM caps on stylized thin wrists/ankles to prevent rubber-hose breaks.',
      'Test cape, skirt, and long hair collision envelopes across Sprint and Stealth Crouch extremes.',
    ],
    stages: [
      {
        title: '1. Stylized Silhouette & Proportion Pass',
        action: 'Verify stylized head-to-body ratio and bold gesture lines in clay view.',
        passCriteria: 'Readable silhouette at 150px preview height from all 4 cardinal angles.',
      },
      {
        title: '2. Grounded Base Locomotion',
        action: 'Apply exaggerated pelvic yaw/counter-rotation while keeping stance feet locked via IK.',
        passCriteria: 'Zero foot sliding despite bold stylized swagger or sprint lean.',
      },
      {
        title: '3. Secondary Chain Timing',
        action: 'Offset hair, cape, and wrist chains by 35°–65° behind torso momentum.',
        passCriteria: 'Fluid follow-through with zero chest/shoulder mesh intersection.',
      },
    ],
    qaChecklist: [
      'Silhouette reads cleanly across Front, Side, Back, and 3/4 angles',
      'Stylized exaggeration preserves strict wrist and knee ROM bounds',
      'Stance feet remain locked during swagger and crouch extremes',
      'Secondary hair/garment clearance verified across full gait cycle',
    ],
    studioDefaults: {
      viewportMode: 'split',
      cameraPreset: 'three-quarter',
      visualStyle: 'shaded',
      gaitPreset: 'swagger-strut',
      startPaused: false,
      enableArtOverlayHint: false,
    },
    isBuiltIn: true,
    createdAt: '2026-01-04T00:00:00.000Z',
  },
];

export const BUILTIN_TECHNIQUES: TechniqueDefinition[] = [
  ...CORE_STUDIO_TECHNIQUES,
  ...INDUSTRY_TECHNIQUES,
  ...OPENSOURCE_TECHNIQUES,
  ...CREATIVE_DISCIPLINE_TECHNIQUES,
  ...GAMEDEV_ANIMATION_TECHNIQUES,
  ...TREE_FOLIAGE_TECHNIQUES,
];

export const CATEGORY_LABELS: Record<TechniqueDefinition['category'], string> = {
  'character-modeling': '3D Modeling',
  'trees-foliage': 'Trees & Foliage',
  animation: 'Animation Design',
  'ai-skills-mcp': '3D Skills & MCP',
  'mesh-refinement': 'AI 3D Gen & Cleanup',
  'rigging-topology': 'Rigging & Topology',
  'ui-ux': 'UI / UX & HUD',
  'sound-audio': 'Sound & Audio',
  'story-narrative': 'Story & Narrative',
  'textures-shaders': 'Textures & Shaders',
  'game-design': 'Game Loop & Design',
  'art-illustration': 'Art & Concept',
  'video-cinematics': 'Video & Cinematics',
  'vfx-pipeline': 'VFX, Assets & QA',
};
