import * as THREE from 'three';

export type TreeSpeciesId = 'oak' | 'pine' | 'birch' | 'sakura' | 'willow' | 'bonsai';
export type BarkStyle = 'oak' | 'pine' | 'birch' | 'sakura' | 'dark';
export type FoliageStyle = 'broadleaf' | 'conifer' | 'blossom' | 'weeping' | 'bare';

export interface TreeParams {
  species: TreeSpeciesId;
  seed: number;
  heightM: number;
  trunkRadiusM: number;
  rootFlare: number;
  branchLevels: number;
  branchDensity: number;
  branchAngleDeg: number;
  gnarliness: number;
  phototropism: number;
  foliageDensity: number;
  leafSizeM: number;
  windStrength: number;
  barkStyle: BarkStyle;
  foliageStyle: FoliageStyle;
  foliageColorBase: string;
  foliageColorTip: string;
}

export interface TreePreset {
  id: TreeSpeciesId;
  name: string;
  tagline: string;
  params: TreeParams;
}

export interface TreeStats {
  branchCount: number;
  leafClusterCount: number;
  triangleCount: number;
  drawCalls: number;
  heightM: number;
  canopySpreadM: number;
}

export const TREE_PRESETS: TreePreset[] = [
  {
    id: 'oak',
    name: 'Ancient Oak',
    tagline: 'Broad deciduous crown · Buttress flare · Layered broadleaf canopy',
    params: {
      species: 'oak',
      seed: 1042,
      heightM: 5.8,
      trunkRadiusM: 0.34,
      rootFlare: 0.65,
      branchLevels: 3,
      branchDensity: 4,
      branchAngleDeg: 44,
      gnarliness: 0.32,
      phototropism: 0.35,
      foliageDensity: 1.0,
      leafSizeM: 0.44,
      windStrength: 0.45,
      barkStyle: 'oak',
      foliageStyle: 'broadleaf',
      foliageColorBase: '#264f2c',
      foliageColorTip: '#689f38',
    },
  },
  {
    id: 'pine',
    name: 'Alpine Pine',
    tagline: 'Tapered conifer spire · Whorled tiers · Evergreen needle fans',
    params: {
      species: 'pine',
      seed: 2077,
      heightM: 7.4,
      trunkRadiusM: 0.24,
      rootFlare: 0.42,
      branchLevels: 2,
      branchDensity: 6,
      branchAngleDeg: 68,
      gnarliness: 0.12,
      phototropism: 0.12,
      foliageDensity: 1.15,
      leafSizeM: 0.48,
      windStrength: 0.3,
      barkStyle: 'pine',
      foliageStyle: 'conifer',
      foliageColorBase: '#183a2c',
      foliageColorTip: '#3b734e',
    },
  },
  {
    id: 'birch',
    name: 'Silver Birch',
    tagline: 'Papery white lenticel bark · Slender ascending limbs · Airy crown',
    params: {
      species: 'birch',
      seed: 3318,
      heightM: 6.4,
      trunkRadiusM: 0.18,
      rootFlare: 0.3,
      branchLevels: 3,
      branchDensity: 4,
      branchAngleDeg: 34,
      gnarliness: 0.2,
      phototropism: 0.58,
      foliageDensity: 0.88,
      leafSizeM: 0.36,
      windStrength: 0.65,
      barkStyle: 'birch',
      foliageStyle: 'broadleaf',
      foliageColorBase: '#457630',
      foliageColorTip: '#a3c94b',
    },
  },
  {
    id: 'sakura',
    name: 'Sakura Blossom',
    tagline: 'Sculpted sweeping boughs · Sunlit pink & cream cherry petals',
    params: {
      species: 'sakura',
      seed: 4821,
      heightM: 4.9,
      trunkRadiusM: 0.27,
      rootFlare: 0.55,
      branchLevels: 3,
      branchDensity: 4,
      branchAngleDeg: 48,
      gnarliness: 0.42,
      phototropism: 0.28,
      foliageDensity: 1.15,
      leafSizeM: 0.42,
      windStrength: 0.55,
      barkStyle: 'sakura',
      foliageStyle: 'blossom',
      foliageColorBase: '#d6789b',
      foliageColorTip: '#ffe3ef',
    },
  },
  {
    id: 'willow',
    name: 'Weeping Willow',
    tagline: 'Wide arching limbs · Cascading draped foliage curtains',
    params: {
      species: 'willow',
      seed: 5519,
      heightM: 5.6,
      trunkRadiusM: 0.36,
      rootFlare: 0.72,
      branchLevels: 3,
      branchDensity: 4,
      branchAngleDeg: 52,
      gnarliness: 0.36,
      phototropism: -0.25,
      foliageDensity: 1.1,
      leafSizeM: 0.5,
      windStrength: 0.75,
      barkStyle: 'oak',
      foliageStyle: 'weeping',
      foliageColorBase: '#3a6632',
      foliageColorTip: '#89b449',
    },
  },
  {
    id: 'bonsai',
    name: 'Sculpted Bonsai',
    tagline: 'High gnarliness · Dramatic exposed wood · Asymmetric foliage pads',
    params: {
      species: 'bonsai',
      seed: 7741,
      heightM: 3.4,
      trunkRadiusM: 0.29,
      rootFlare: 0.85,
      branchLevels: 3,
      branchDensity: 3,
      branchAngleDeg: 56,
      gnarliness: 0.68,
      phototropism: 0.15,
      foliageDensity: 0.85,
      leafSizeM: 0.34,
      windStrength: 0.22,
      barkStyle: 'dark',
      foliageStyle: 'broadleaf',
      foliageColorBase: '#1f4d36',
      foliageColorTip: '#519259',
    },
  },
];

export function cloneTreePreset(id: TreeSpeciesId): TreeParams {
  const found = TREE_PRESETS.find((p) => p.id === id) ?? TREE_PRESETS[0];
  return { ...found.params };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createProceduralBarkTexture(style: BarkStyle): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const palettes: Record<BarkStyle, { base: string; ridge: string; groove: string; horizontal?: boolean }> = {
    oak: { base: '#4a3a2e', ridge: '#645243', groove: '#2b2018' },
    pine: { base: '#593b2c', ridge: '#7a523c', groove: '#301d15' },
    birch: { base: '#d9d6cf', ridge: '#edeae3', groove: '#2a2725', horizontal: true },
    sakura: { base: '#463338', ridge: '#63484f', groove: '#261a1d', horizontal: true },
    dark: { base: '#3d332d', ridge: '#594b42', groove: '#1e1815' },
  };
  const pal = palettes[style];

  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, w, h);

  const rand = mulberry32(style.charCodeAt(0) * 9973);

  if (pal.horizontal) {
    // Birch / Cherry horizontal lenticel bands
    for (let i = 0; i < 240; i++) {
      const y = rand() * h;
      const x = rand() * w;
      const len = 10 + rand() * 44;
      const thick = 1 + rand() * (style === 'birch' ? 3.2 : 2.2);
      ctx.fillStyle = rand() > 0.35 ? pal.groove : pal.ridge;
      ctx.globalAlpha = 0.35 + rand() * 0.45;
      ctx.fillRect(x, y, len, thick);
      if (x + len > w) ctx.fillRect(x - w, y, len, thick);
    }
    if (style === 'birch') {
      for (let i = 0; i < 22; i++) {
        ctx.fillStyle = '#1f1c1a';
        ctx.globalAlpha = 0.72;
        ctx.fillRect(rand() * w, rand() * h, 14 + rand() * 30, 3 + rand() * 5);
      }
    }
  } else {
    // Vertical fissured ridges & grooves
    for (let i = 0; i < 180; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = 28 + rand() * 90;
      const thick = 2 + rand() * 5.5;
      ctx.fillStyle = rand() > 0.48 ? pal.groove : pal.ridge;
      ctx.globalAlpha = 0.32 + rand() * 0.45;
      ctx.fillRect(x, y, thick, len);
      if (y + len > h) ctx.fillRect(x, y - h, thick, len);
    }
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

interface GeomBuilder {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
}

function createBuilder(): GeomBuilder {
  return { positions: [], normals: [], uvs: [], colors: [], indices: [] };
}

function finalizeGeometry(b: GeomBuilder, withVertexColors: boolean): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(b.positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(b.normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(b.uvs, 2));
  if (withVertexColors && b.colors.length > 0) {
    geom.setAttribute('color', new THREE.Float32BufferAttribute(b.colors, 3));
  }
  geom.setIndex(b.indices);
  return geom;
}

/**
 * Pure procedural geometry generator for botanical 3D trees.
 * Builds a single merged Bark mesh (with tapered roots, gnarl, and clean bark UVs)
 * and a single merged Foliage mesh (with sunlit vertex color gradients and outward canopy normals)
 * so the resulting tree renders in 2 draw calls and exports cleanly as a game-ready .GLB.
 */
export function buildProceduralTreeGeometry(params: TreeParams): {
  barkGeometry: THREE.BufferGeometry;
  foliageGeometry: THREE.BufferGeometry;
  skeletonPositions: Float32Array;
  stats: TreeStats;
} {
  const rand = mulberry32(Math.max(1, Math.round(params.seed)));
  const bark = createBuilder();
  const foliage = createBuilder();
  const skelLines: number[] = [];

  const leafAnchors: Array<{ pos: THREE.Vector3; dir: THREE.Vector3; radius: number }> = [];
  let branchCount = 0;

  const upVec = new THREE.Vector3(0, 1, 0);

  const appendBranchTube = (
    points: THREE.Vector3[],
    radii: number[],
    radialSegments: number,
    isTrunk: boolean,
  ) => {
    branchCount++;
    const baseVertex = bark.positions.length / 3;
    const ringStride = radialSegments + 1;

    // Parallel-transport frame along the branch spine
    const tangent = new THREE.Vector3().subVectors(points[1], points[0]).normalize();
    let normal = new THREE.Vector3(1, 0, 0);
    if (Math.abs(tangent.dot(normal)) > 0.9) {
      normal.set(0, 0, 1);
    }
    normal.sub(tangent.clone().multiplyScalar(normal.dot(tangent))).normalize();
    const binormal = new THREE.Vector3().crossVectors(tangent, normal).normalize();

    let accumLen = 0;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (i > 0) {
        accumLen += p.distanceTo(points[i - 1]);
        skelLines.push(points[i - 1].x, points[i - 1].y, points[i - 1].z, p.x, p.y, p.z);
      }
      const curTan =
        i < points.length - 1
          ? new THREE.Vector3().subVectors(points[i + 1], p).normalize()
          : new THREE.Vector3().subVectors(p, points[i - 1]).normalize();

      // Re-orthogonalize frame cleanly
      normal.sub(curTan.clone().multiplyScalar(normal.dot(curTan)));
      if (normal.lengthSq() < 1e-5) {
        normal.set(1, 0, 0).sub(curTan.clone().multiplyScalar(curTan.x));
      }
      normal.normalize();
      binormal.crossVectors(curTan, normal).normalize();

      const t = i / (points.length - 1);
      const baseR = radii[i];

      for (let s = 0; s <= radialSegments; s++) {
        const u = s / radialSegments;
        const theta = u * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        // Basal buttress root flare near ground on trunk
        let r = baseR;
        if (isTrunk && t < 0.24 && params.rootFlare > 0.01) {
          const flareEnv = Math.pow(1 - t / 0.24, 2.0);
          const buttress = 1 + 0.22 * Math.sin(theta * 5 + 0.4) + 0.14 * Math.cos(theta * 3 - 0.8);
          r *= 1 + params.rootFlare * 0.95 * flareEnv * buttress;
        }

        const dirX = normal.x * cosT + binormal.x * sinT;
        const dirY = normal.y * cosT + binormal.y * sinT;
        const dirZ = normal.z * cosT + binormal.z * sinT;

        bark.positions.push(p.x + dirX * r, p.y + dirY * r, p.z + dirZ * r);
        bark.normals.push(dirX, dirY, dirZ);
        bark.uvs.push(u * Math.max(1, Math.round(baseR * 6)), accumLen * 1.35);
      }
    }

    for (let i = 0; i < points.length - 1; i++) {
      for (let s = 0; s < radialSegments; s++) {
        const a = baseVertex + i * ringStride + s;
        const b = baseVertex + (i + 1) * ringStride + s;
        const c = baseVertex + (i + 1) * ringStride + (s + 1);
        const d = baseVertex + i * ringStride + (s + 1);
        bark.indices.push(a, d, b, b, d, c);
      }
    }
  };

  const growBranch = (
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    length: number,
    startRadius: number,
    level: number,
    maxLevel: number,
  ) => {
    const isTrunk = level === 0;
    const isConifer = params.foliageStyle === 'conifer';
    const steps = isTrunk ? 10 : Math.max(4, 7 - level * 2);
    const stepLen = length / steps;

    const points: THREE.Vector3[] = [origin.clone()];
    const radii: number[] = [startRadius];

    const curPos = origin.clone();
    const curDir = direction.clone().normalize();
    const gnarl = params.gnarliness * (isTrunk ? 0.55 : 0.95);

    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      // Organic gnarliness wobble
      curDir.x += (rand() - 0.5) * gnarl * 0.65;
      curDir.z += (rand() - 0.5) * gnarl * 0.65;
      curDir.y += (rand() - 0.5) * gnarl * 0.35;

      // Phototropism (upward sun reach) or willow droop
      if (!isTrunk) {
        const tropismForce =
          params.foliageStyle === 'weeping' && level >= 2
            ? -0.22 * t
            : params.phototropism * 0.16 * (1 - 0.3 * t);
        curDir.addScaledVector(upVec, tropismForce);
      } else if (params.species === 'bonsai') {
        curDir.x += Math.sin(t * Math.PI * 1.4) * 0.18;
      }

      curDir.normalize();
      curPos.addScaledVector(curDir, stepLen);
      points.push(curPos.clone());

      const endTaper = isTrunk ? (isConifer ? 0.08 : 0.36) : 0.24;
      const r = THREE.MathUtils.lerp(startRadius, startRadius * endTaper, Math.pow(t, 0.85));
      radii.push(Math.max(0.012, r));
    }

    const radialSegs = isTrunk ? 10 : level === 1 ? 7 : 5;
    appendBranchTube(points, radii, radialSegs, isTrunk);

    // Register foliage anchor clusters near terminal/outer branches
    const isTerminal = level >= maxLevel || (isConifer && level >= 1);
    if (isTerminal && params.foliageStyle !== 'bare') {
      const startIdx = isConifer ? 1 : Math.floor(points.length * 0.45);
      for (let i = startIdx; i < points.length; i++) {
        const segDir = new THREE.Vector3()
          .subVectors(points[i], points[Math.max(0, i - 1)])
          .normalize();
        leafAnchors.push({
          pos: points[i].clone(),
          dir: segDir,
          radius: radii[i],
        });
      }
    }

    if (level >= maxLevel) return;

    // Spawn child branches
    const angleRad = THREE.MathUtils.degToRad(params.branchAngleDeg);
    if (isConifer && isTrunk) {
      // Conifer whorled branch tiers from 25% up to 94% of trunk height
      const tiers = Math.max(4, Math.round(params.branchDensity * 1.6));
      for (let tier = 0; tier < tiers; tier++) {
        const frac = THREE.MathUtils.lerp(0.24, 0.94, tier / Math.max(1, tiers - 1));
        const idx = Math.min(points.length - 1, Math.max(1, Math.round(frac * (points.length - 1))));
        const spawnPos = points[idx];
        const perWhorl = Math.max(3, Math.round(5 - frac * 2));
        const baseAzimuth = tier * 1.15 + rand() * 0.5;
        for (let b = 0; b < perWhorl; b++) {
          const az = baseAzimuth + (b / perWhorl) * Math.PI * 2 + (rand() - 0.5) * 0.3;
          const coneScale = 1.0 - frac * 0.78;
          const childLen = length * (0.36 * coneScale + 0.06) * (0.85 + rand() * 0.3);
          const childRadius = Math.max(0.018, radii[idx] * 0.52);
          const spread = Math.sin(angleRad);
          const droop = Math.cos(angleRad) - 0.25 * coneScale;
          const childDir = new THREE.Vector3(Math.cos(az) * spread, droop, Math.sin(az) * spread).normalize();
          growBranch(spawnPos, childDir, childLen, childRadius, level + 1, maxLevel);
        }
      }
      // Crown tip foliage anchor
      leafAnchors.push({
        pos: points[points.length - 1].clone(),
        dir: upVec.clone(),
        radius: radii[radii.length - 1],
      });
      return;
    }

    // Deciduous / Sakura / Willow / Bonsai branching along upper portion of parent
    const childCount = Math.max(
      2,
      Math.round(params.branchDensity * (isTrunk ? 1.25 : level === 1 ? 0.95 : 0.75)),
    );
    const goldenAngle = 2.39996323;
    const baseAz = rand() * Math.PI * 2;

    for (let c = 0; c < childCount; c++) {
      const spanStart = isTrunk ? 0.42 : 0.32;
      const frac = THREE.MathUtils.lerp(spanStart, 0.96, (c + 0.35 * rand()) / Math.max(1, childCount));
      const idx = Math.min(points.length - 1, Math.max(1, Math.round(frac * (points.length - 1))));
      const spawnPos = points[idx];
      const parentTan = new THREE.Vector3()
        .subVectors(points[idx], points[Math.max(0, idx - 1)])
        .normalize();

      const az = baseAz + c * goldenAngle + (rand() - 0.5) * 0.4;
      const pitch = angleRad * (0.78 + rand() * 0.44);

      // Rotate away from parent tangent
      const side = new THREE.Vector3(Math.cos(az), 0, Math.sin(az));
      const childDir = parentTan
        .clone()
        .multiplyScalar(Math.cos(pitch))
        .addScaledVector(side, Math.sin(pitch))
        .normalize();

      const lenFactor = (isTrunk ? 0.62 : 0.68) * (1.05 - 0.28 * frac) * (0.85 + rand() * 0.3);
      const childLen = Math.max(0.35, length * lenFactor);
      const childRadius = Math.max(0.015, radii[idx] * 0.64);
      growBranch(spawnPos, childDir, childLen, childRadius, level + 1, maxLevel);
    }
  };

  // Start root trunk at origin (0, 0, 0)
  const initialLean = new THREE.Vector3(
    (rand() - 0.5) * params.gnarliness * 0.25,
    1.0,
    (rand() - 0.5) * params.gnarliness * 0.25,
  ).normalize();

  growBranch(
    new THREE.Vector3(0, 0, 0),
    initialLean,
    params.heightM * (params.foliageStyle === 'conifer' ? 0.96 : 0.58),
    params.trunkRadiusM,
    0,
    Math.min(3, Math.max(1, Math.round(params.branchLevels))),
  );

  // Compute crown centroid for spherical foliage normal transfer (eliminates harsh faceted leaf shadows)
  const crownCenter = new THREE.Vector3(0, params.heightM * 0.65, 0);
  if (leafAnchors.length > 0) {
    crownCenter.set(0, 0, 0);
    for (const a of leafAnchors) crownCenter.add(a.pos);
    crownCenter.divideScalar(leafAnchors.length);
  }

  const baseColor = new THREE.Color(params.foliageColorBase);
  const tipColor = new THREE.Color(params.foliageColorTip);
  const tmpColor = new THREE.Color();
  const tmpVec = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler();

  let leafClusterCount = 0;

  // Add crossed botanical leaf/needle/blossom clusters around every anchor
  if (params.foliageStyle !== 'bare' && params.foliageDensity > 0.01) {
    const clustersPerAnchor = Math.max(1, Math.round(params.foliageDensity * (params.foliageStyle === 'conifer' ? 3.2 : 2.6)));
    const s = params.leafSizeM;

    const addDiamondCard = (
      center: THREE.Vector3,
      quat: THREE.Quaternion,
      width: number,
      height: number,
      color: THREE.Color,
    ) => {
      const vBase = foliage.positions.length / 3;
      // 6-vertex organic leaf diamond / sprig silhouette (soft botanical outline, zero boxy squares)
      const localPts = [
        [0, -height * 0.45, 0],
        [-width * 0.5, -height * 0.05, width * 0.12],
        [-width * 0.36, height * 0.35, -width * 0.06],
        [0, height * 0.58, 0.04 * width],
        [width * 0.36, height * 0.35, -width * 0.06],
        [width * 0.5, -height * 0.05, width * 0.12],
      ];
      const uvs = [
        [0.5, 0],
        [0.0, 0.35],
        [0.15, 0.75],
        [0.5, 1.0],
        [0.85, 0.75],
        [1.0, 0.35],
      ];

      // Outward spherical canopy normal blended with upward sky bounce
      const norm = tmpVec.subVectors(center, crownCenter);
      if (norm.lengthSq() < 1e-4) norm.set(0, 1, 0);
      norm.normalize().lerp(upVec, 0.35).normalize();

      for (let i = 0; i < localPts.length; i++) {
        const pt = new THREE.Vector3(localPts[i][0], localPts[i][1], localPts[i][2])
          .applyQuaternion(quat)
          .add(center);
        foliage.positions.push(pt.x, pt.y, pt.z);
        foliage.normals.push(norm.x, norm.y, norm.z);
        foliage.uvs.push(uvs[i][0], uvs[i][1]);
        foliage.colors.push(color.r, color.g, color.b);
      }

      // 4 front-facing + 4 back-facing triangles sharing the SAME outward spherical canopy normal
      // (using FrontSide prevents WebGL DoubleSide from inverting vertex normals on back faces!)
      foliage.indices.push(
        vBase + 0, vBase + 1, vBase + 2,
        vBase + 0, vBase + 2, vBase + 3,
        vBase + 0, vBase + 3, vBase + 4,
        vBase + 0, vBase + 4, vBase + 5,
        vBase + 0, vBase + 2, vBase + 1,
        vBase + 0, vBase + 3, vBase + 2,
        vBase + 0, vBase + 4, vBase + 3,
        vBase + 0, vBase + 5, vBase + 4,
      );
    };

    for (const anchor of leafAnchors) {
      for (let k = 0; k < clustersPerAnchor; k++) {
        leafClusterCount++;
        const spreadR = s * (params.foliageStyle === 'weeping' ? 0.7 : 0.85);
        const offset = new THREE.Vector3(
          (rand() - 0.5) * spreadR * 2,
          (rand() - 0.45) * spreadR * 1.4,
          (rand() - 0.5) * spreadR * 2,
        );
        const clusterPos = anchor.pos.clone().add(offset);

        // Height + outward radial sunlight gradient
        const sunMix = THREE.MathUtils.clamp(
          (clusterPos.y - crownCenter.y * 0.45) / Math.max(1.2, params.heightM * 0.65) +
            (rand() - 0.5) * 0.28,
          0,
          1,
        );
        tmpColor.copy(baseColor).lerp(tipColor, sunMix);

        if (params.foliageStyle === 'weeping') {
          // Draped vertical curtains hanging downward from arching willow limbs
          const strands = 3;
          for (let st = 0; st < strands; st++) {
            const hangLen = s * (1.8 + rand() * 1.6);
            const dropPos = clusterPos.clone().add(
              new THREE.Vector3((rand() - 0.5) * s * 0.7, -hangLen * 0.42, (rand() - 0.5) * s * 0.7),
            );
            tmpEuler.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
            tmpQuat.setFromEuler(tmpEuler);
            addDiamondCard(dropPos, tmpQuat, s * 0.42, hangLen, tmpColor);
          }
        } else if (params.foliageStyle === 'conifer') {
          // Layered evergreen needle fans tilted gently downward
          for (let p = 0; p < 3; p++) {
            tmpEuler.set(0.35 + (rand() - 0.5) * 0.4, rand() * Math.PI * 2, (rand() - 0.5) * 0.35);
            tmpQuat.setFromEuler(tmpEuler);
            const scaleVar = 0.8 + rand() * 0.45;
            addDiamondCard(clusterPos, tmpQuat, s * 0.85 * scaleVar, s * 1.25 * scaleVar, tmpColor);
          }
        } else {
          // Broadleaf & Blossom: 3 crossed botanical cards per cluster for lush 360-degree volume
          const scaleVar = (0.75 + rand() * 0.5) * (params.foliageStyle === 'blossom' ? 0.92 : 1.0);
          for (let p = 0; p < 3; p++) {
            tmpEuler.set(
              (rand() - 0.5) * 1.15,
              (p * Math.PI) / 3 + rand() * 0.5,
              (rand() - 0.5) * 1.15,
            );
            tmpQuat.setFromEuler(tmpEuler);
            addDiamondCard(clusterPos, tmpQuat, s * scaleVar, s * 1.15 * scaleVar, tmpColor);
          }
        }
      }
    }
  }

  const barkGeometry = finalizeGeometry(bark, false);
  const foliageGeometry = finalizeGeometry(foliage, true);

  // Measure actual bounding box for accurate live telemetry
  barkGeometry.computeBoundingBox();
  foliageGeometry.computeBoundingBox();
  const fullBox = new THREE.Box3();
  if (barkGeometry.boundingBox) fullBox.union(barkGeometry.boundingBox);
  if (foliageGeometry.boundingBox && foliage.positions.length > 0) fullBox.union(foliageGeometry.boundingBox);
  const boxSize = new THREE.Vector3();
  fullBox.getSize(boxSize);

  const barkTris = bark.indices.length / 3;
  const foliageTris = foliage.indices.length / 3;

  return {
    barkGeometry,
    foliageGeometry,
    skeletonPositions: new Float32Array(skelLines),
    stats: {
      branchCount,
      leafClusterCount,
      triangleCount: Math.round(barkTris + foliageTris),
      drawCalls: foliageTris > 0 ? 2 : 1,
      heightM: Number(boxSize.y.toFixed(2)),
      canopySpreadM: Number(Math.max(boxSize.x, boxSize.z).toFixed(2)),
    },
  };
}

/**
 * Interactive Three.js TreeLab rig that plugs directly into Kinesis Lab's StudioViewport:
 * supports real-time parameter regeneration, gentle wind sway, Clay Silhouette mode,
 * X-Ray Branch Skeleton mode, and 1-click .GLB export.
 */
export class TreeLabStageObject {
  readonly group = new THREE.Group();
  private barkMesh: THREE.Mesh;
  private foliageMesh: THREE.Mesh;
  private skeletonLines: THREE.LineSegments;

  private barkMaterial: THREE.MeshStandardMaterial;
  private foliageMaterial: THREE.MeshStandardMaterial;
  private clayMaterial: THREE.MeshStandardMaterial;
  private xrayBarkMaterial: THREE.MeshStandardMaterial;
  private xrayFoliageMaterial: THREE.MeshStandardMaterial;
  private barkTextureCache = new Map<BarkStyle, THREE.CanvasTexture>();

  private currentParams: TreeParams;
  private currentStats: TreeStats;
  private windTime = 0;

  constructor(initialParams: TreeParams) {
    this.group.name = 'TreeLab_ProceduralTree';
    this.currentParams = { ...initialParams };

    this.barkMaterial = new THREE.MeshStandardMaterial({
      map: this.getBarkTexture(initialParams.barkStyle),
      roughness: 0.9,
      metalness: 0.02,
    });

    this.foliageMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.0,
      side: THREE.FrontSide,
    });

    this.clayMaterial = new THREE.MeshStandardMaterial({
      color: 0xcbd2db,
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.FrontSide,
    });

    this.xrayBarkMaterial = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.6,
      wireframe: true,
    });

    this.xrayFoliageMaterial = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const built = buildProceduralTreeGeometry(initialParams);
    this.currentStats = built.stats;

    this.barkMesh = new THREE.Mesh(built.barkGeometry, this.barkMaterial);
    this.barkMesh.name = 'TreeLab_Bark';
    this.barkMesh.castShadow = true;
    this.barkMesh.receiveShadow = true;

    this.foliageMesh = new THREE.Mesh(built.foliageGeometry, this.foliageMaterial);
    this.foliageMesh.name = 'TreeLab_Foliage';
    this.foliageMesh.castShadow = true;
    this.foliageMesh.receiveShadow = false;

    const skelGeom = new THREE.BufferGeometry();
    skelGeom.setAttribute('position', new THREE.BufferAttribute(built.skeletonPositions, 3));
    this.skeletonLines = new THREE.LineSegments(
      skelGeom,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, depthTest: false, transparent: true, opacity: 0.9 }),
    );
    this.skeletonLines.name = 'TreeLab_BranchSkeleton';
    this.skeletonLines.visible = false;

    this.group.add(this.barkMesh, this.foliageMesh, this.skeletonLines);
  }

  private getBarkTexture(style: BarkStyle): THREE.CanvasTexture {
    let tex = this.barkTextureCache.get(style);
    if (!tex) {
      tex = createProceduralBarkTexture(style);
      this.barkTextureCache.set(style, tex);
    }
    return tex;
  }

  rebuild(params: TreeParams): TreeStats {
    this.currentParams = { ...params };
    this.barkMaterial.map = this.getBarkTexture(params.barkStyle);
    this.barkMaterial.needsUpdate = true;

    const built = buildProceduralTreeGeometry(params);
    this.currentStats = built.stats;

    this.barkMesh.geometry.dispose();
    this.barkMesh.geometry = built.barkGeometry;

    this.foliageMesh.geometry.dispose();
    this.foliageMesh.geometry = built.foliageGeometry;
    this.foliageMesh.visible = built.foliageGeometry.index !== null && built.foliageGeometry.index.count > 0;

    this.skeletonLines.geometry.dispose();
    const skelGeom = new THREE.BufferGeometry();
    skelGeom.setAttribute('position', new THREE.BufferAttribute(built.skeletonPositions, 3));
    this.skeletonLines.geometry = skelGeom;

    return this.currentStats;
  }

  getStats(): TreeStats {
    return this.currentStats;
  }

  getExportGroup(): THREE.Group {
    const exportGroup = new THREE.Group();
    exportGroup.name = `TreeLab_${this.currentParams.species}_seed${this.currentParams.seed}`;

    const barkClone = new THREE.Mesh(this.barkMesh.geometry, this.barkMaterial);
    barkClone.name = 'Bark';
    exportGroup.add(barkClone);

    if (this.foliageMesh.visible) {
      const foliageClone = new THREE.Mesh(this.foliageMesh.geometry, this.foliageMaterial);
      foliageClone.name = 'Foliage';
      exportGroup.add(foliageClone);
    }
    return exportGroup;
  }

  setVisualOverlays(clayMode: boolean, xraySkeleton: boolean): void {
    if (xraySkeleton) {
      this.barkMesh.material = this.xrayBarkMaterial;
      this.foliageMesh.material = this.xrayFoliageMaterial;
      this.skeletonLines.visible = true;
    } else if (clayMode) {
      this.barkMesh.material = this.clayMaterial;
      this.foliageMesh.material = this.clayMaterial;
      this.skeletonLines.visible = false;
    } else {
      this.barkMesh.material = this.barkMaterial;
      this.foliageMesh.material = this.foliageMaterial;
      this.skeletonLines.visible = false;
    }
  }

  updateWind(dtSec: number, isPlaying: boolean): void {
    if (isPlaying && this.currentParams.windStrength > 0.005) {
      this.windTime += dtSec;
      const w = this.currentParams.windStrength;
      const gust = Math.sin(this.windTime * 1.45) * 0.65 + Math.sin(this.windTime * 3.1) * 0.35;
      this.group.rotation.z = gust * 0.022 * w;
      this.group.rotation.x = Math.cos(this.windTime * 1.1) * 0.014 * w;
      this.foliageMesh.rotation.z = Math.sin(this.windTime * 2.3) * 0.016 * w;
    } else if (!isPlaying) {
      this.group.rotation.set(0, 0, 0);
      this.foliageMesh.rotation.set(0, 0, 0);
    }
  }

  dispose(): void {
    this.barkMesh.geometry.dispose();
    this.foliageMesh.geometry.dispose();
    this.skeletonLines.geometry.dispose();
    this.barkMaterial.dispose();
    this.foliageMaterial.dispose();
    this.clayMaterial.dispose();
    this.xrayBarkMaterial.dispose();
    this.xrayFoliageMaterial.dispose();
    for (const tex of this.barkTextureCache.values()) {
      tex.dispose();
    }
  }
}
