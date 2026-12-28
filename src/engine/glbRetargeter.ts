import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RIG_DIMENSIONS } from './rigDimensions.ts';
import type { EvaluatedPose } from '../biomechanics/types.ts';

export type CanonicalBoneKey =
  | 'hips'
  | 'spine'
  | 'chest'
  | 'neck'
  | 'head'
  | 'leftUpLeg'
  | 'leftLeg'
  | 'leftFoot'
  | 'rightUpLeg'
  | 'rightLeg'
  | 'rightFoot'
  | 'leftArm'
  | 'leftForeArm'
  | 'leftHand'
  | 'rightArm'
  | 'rightForeArm'
  | 'rightHand';

export interface SampleCharacterModel {
  id: string;
  label: string;
  url: string;
  facingYawRad?: number;
}

/**
 * Bundled MIT-licensed rigged humanoid .glb sample models (from Three.js examples)
 * so users can immediately inspect and animate real 3D character meshes alongside
 * the procedural biomechanical mannequin rig.
 */
export const SAMPLE_CHARACTER_MODELS: SampleCharacterModel[] = [
  { id: 'michelle', label: 'Michelle (3D Character)', url: '/models/Michelle.glb', facingYawRad: 0 },
  { id: 'xbot', label: 'Xbot (Sculpted Mech)', url: '/models/Xbot.glb', facingYawRad: 0 },
  { id: 'soldier', label: 'Soldier (Tactical 3D)', url: '/models/Soldier.glb', facingYawRad: Math.PI },
  { id: 'rpm', label: 'Avatar (Stylized 3D)', url: '/models/readyplayer.me.glb', facingYawRad: 0 },
];

const BONE_PATTERNS: Record<CanonicalBoneKey, RegExp[]> = {
  hips: [/^mixamorig:?hips$/i, /^hips$/i, /^pelvis$/i, /^root_?hips$/i],
  spine: [/^mixamorig:?spine$/i, /^spine$/i, /^spine_?0?1$/i],
  chest: [/^mixamorig:?spine2$/i, /^mixamorig:?spine1$/i, /^chest$/i, /^upper_?chest$/i, /^spine_?0?2$/i, /^spine_?0?3$/i],
  neck: [/^mixamorig:?neck$/i, /^neck$/i, /^neck_?0?1$/i],
  head: [/^mixamorig:?head$/i, /^head$/i],
  leftUpLeg: [/^mixamorig:?leftupleg$/i, /^left_?up_?leg$/i, /^thigh_?l$/i, /^l_?thigh$/i, /^leftthigh$/i],
  leftLeg: [/^mixamorig:?leftleg$/i, /^left_?leg$/i, /^calf_?l$/i, /^shin_?l$/i, /^l_?shin$/i, /^leftshin$/i],
  leftFoot: [/^mixamorig:?leftfoot$/i, /^left_?foot$/i, /^foot_?l$/i, /^l_?foot$/i],
  rightUpLeg: [/^mixamorig:?rightupleg$/i, /^right_?up_?leg$/i, /^thigh_?r$/i, /^r_?thigh$/i, /^rightthigh$/i],
  rightLeg: [/^mixamorig:?rightleg$/i, /^right_?leg$/i, /^calf_?r$/i, /^shin_?r$/i, /^r_?shin$/i, /^rightshin$/i],
  rightFoot: [/^mixamorig:?rightfoot$/i, /^right_?foot$/i, /^foot_?r$/i, /^r_?foot$/i],
  leftArm: [/^mixamorig:?leftarm$/i, /^left_?upper_?arm$/i, /^upperarm_?l$/i, /^l_?upperarm$/i, /^leftarm$/i],
  leftForeArm: [/^mixamorig:?leftforearm$/i, /^left_?lower_?arm$/i, /^lowerarm_?l$/i, /^l_?forearm$/i, /^leftforearm$/i],
  leftHand: [/^mixamorig:?lefthand$/i, /^left_?hand$/i, /^hand_?l$/i, /^l_?hand$/i],
  rightArm: [/^mixamorig:?rightarm$/i, /^right_?upper_?arm$/i, /^upperarm_?r$/i, /^r_?upperarm$/i, /^rightarm$/i],
  rightForeArm: [/^mixamorig:?rightforearm$/i, /^right_?lower_?arm$/i, /^lowerarm_?r$/i, /^r_?forearm$/i, /^rightforearm$/i],
  rightHand: [/^mixamorig:?righthand$/i, /^right_?hand$/i, /^hand_?r$/i, /^r_?hand$/i],
};

export interface LoadedCustomRig {
  fileName: string;
  root: THREE.Group;
  boneMap: Partial<Record<CanonicalBoneKey, THREE.Object3D>>;
  restQuats: Map<CanonicalBoneKey, THREE.Quaternion>;
  restHipsPos: THREE.Vector3;
  mappedCount: number;
  applyPose: (pose: EvaluatedPose) => void;
  setVisualOverlays: (clayMode: boolean, xraySkeleton: boolean) => void;
  dispose: () => void;
}

const _deltaQuat = new THREE.Quaternion();
const _deltaEuler = new THREE.Euler();

/**
 * Loads a .glb / .gltf rigged character from a URL (bundled sample or object URL),
 * normalizes it to 1.76 m studio scale standing at y = 0 facing +Z, auto-detects
 * Mixamo / VRM / Unreal / standard humanoid bones, supports Studio Clay & X-Ray modes,
 * and retargets our real-time biomechanical pose onto it.
 */
export async function loadAndRetargetGLBFromUrl(
  url: string,
  displayName: string,
  facingYawRad = 0,
): Promise<LoadedCustomRig> {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);

  const wrapper = new THREE.Group();
  wrapper.name = `CustomRig_${displayName}`;
  const orientPivot = new THREE.Group();
  orientPivot.rotation.y = facingYawRad;
  const model = gltf.scene;
  orientPivot.add(model);
  wrapper.add(orientPivot);

  const originalMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  const clayMaterial = new THREE.MeshStandardMaterial({
    color: 0xcbd2db,
    roughness: 0.78,
    metalness: 0.04,
  });
  const xrayMaterial = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.7,
    metalness: 0.05,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });

  model.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      originalMaterials.set(obj, obj.material);
    }
  });

  // Normalize bounding box height to RIG_DIMENSIONS.totalHeight (1.76m) and place feet on y = 0
  wrapper.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(orientPivot);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const safeHeight = Math.max(0.05, size.y);
  const scale = RIG_DIMENSIONS.totalHeight / safeHeight;
  orientPivot.scale.setScalar(scale);
  orientPivot.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  wrapper.updateMatrixWorld(true);

  // Optional SkeletonHelper for X-Ray view
  let skeletonHelper: THREE.SkeletonHelper | null = null;
  let hasSkinnedMesh = false;
  model.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) hasSkinnedMesh = true;
  });
  if (hasSkinnedMesh) {
    skeletonHelper = new THREE.SkeletonHelper(model);
    skeletonHelper.visible = false;
    wrapper.add(skeletonHelper);
  }

  // Discover standard humanoid bones
  const boneMap: Partial<Record<CanonicalBoneKey, THREE.Object3D>> = {};
  const restQuats = new Map<CanonicalBoneKey, THREE.Quaternion>();

  model.traverse((obj) => {
    const isBoneLike = obj instanceof THREE.Bone || obj.type === 'Bone' || obj.children.length > 0;
    if (!isBoneLike || !obj.name) return;
    const cleanName = obj.name.trim();

    for (const [key, patterns] of Object.entries(BONE_PATTERNS) as Array<
      [CanonicalBoneKey, RegExp[]]
    >) {
      if (boneMap[key]) continue;
      if (patterns.some((re) => re.test(cleanName))) {
        boneMap[key] = obj;
        restQuats.set(key, obj.quaternion.clone());
        break;
      }
    }
  });

  const restHipsPos = boneMap.hips ? boneMap.hips.position.clone() : new THREE.Vector3();
  const mappedCount = Object.keys(boneMap).length;

  let lastClay = false;
  let lastXray = false;

  const setVisualOverlays = (clayMode: boolean, xraySkeleton: boolean) => {
    if (clayMode === lastClay && xraySkeleton === lastXray) return;
    lastClay = clayMode;
    lastXray = xraySkeleton;

    for (const [mesh, origMat] of originalMaterials.entries()) {
      if (xraySkeleton) {
        mesh.material = xrayMaterial;
      } else if (clayMode) {
        mesh.material = clayMaterial;
      } else {
        mesh.material = origMat;
      }
    }
    if (skeletonHelper) {
      skeletonHelper.visible = xraySkeleton;
    }
  };

  const applyDeltaEuler = (key: CanonicalBoneKey, euler: THREE.Euler) => {
    const bone = boneMap[key];
    const rest = restQuats.get(key);
    if (!bone || !rest) return;
    _deltaQuat.setFromEuler(euler);
    bone.quaternion.copy(rest).multiply(_deltaQuat);
  };

  const applyPose = (pose: EvaluatedPose) => {
    if (boneMap.hips) {
      const yDelta = (pose.pelvisPos.y - RIG_DIMENSIONS.pelvisRestHeight) / scale;
      const xDelta = pose.pelvisPos.x / scale;
      boneMap.hips.position.set(restHipsPos.x + xDelta, restHipsPos.y + yDelta, restHipsPos.z);
      applyDeltaEuler('hips', pose.pelvisRot);
    } else {
      wrapper.position.set(pose.pelvisPos.x, pose.pelvisPos.y - RIG_DIMENSIONS.pelvisRestHeight, 0);
      wrapper.rotation.copy(pose.pelvisRot);
    }

    applyDeltaEuler('spine', pose.spineRot);
    applyDeltaEuler('chest', pose.chestRot);
    applyDeltaEuler('neck', pose.neckRot);
    applyDeltaEuler('head', pose.headRot);

    applyDeltaEuler('leftUpLeg', pose.leftHipRot);
    applyDeltaEuler('leftLeg', _deltaEuler.set(pose.leftKneeFlexRad, 0, 0, 'YXZ'));
    applyDeltaEuler('leftFoot', pose.leftAnkleRot);

    applyDeltaEuler('rightUpLeg', pose.rightHipRot);
    applyDeltaEuler('rightLeg', _deltaEuler.set(pose.rightKneeFlexRad, 0, 0, 'YXZ'));
    applyDeltaEuler('rightFoot', pose.rightAnkleRot);

    applyDeltaEuler('leftArm', pose.leftShoulderRot);
    applyDeltaEuler(
      'leftForeArm',
      _deltaEuler.set(-pose.leftElbowFlexRad, pose.leftForearmTwistRad, 0, 'YXZ'),
    );
    applyDeltaEuler('leftHand', pose.leftWristRot);

    applyDeltaEuler('rightArm', pose.rightShoulderRot);
    applyDeltaEuler(
      'rightForeArm',
      _deltaEuler.set(-pose.rightElbowFlexRad, pose.rightForearmTwistRad, 0, 'YXZ'),
    );
    applyDeltaEuler('rightHand', pose.rightWristRot);
  };

  const dispose = () => {
    clayMaterial.dispose();
    xrayMaterial.dispose();
    if (skeletonHelper) {
      skeletonHelper.dispose();
    }
    for (const [mesh, origMat] of originalMaterials.entries()) {
      mesh.geometry.dispose();
      if (Array.isArray(origMat)) {
        origMat.forEach((m) => m.dispose());
      } else {
        origMat.dispose();
      }
    }
  };

  return {
    fileName: displayName,
    root: wrapper,
    boneMap,
    restQuats,
    restHipsPos,
    mappedCount,
    applyPose,
    setVisualOverlays,
    dispose,
  };
}

/**
 * Loads a user-provided local File (.glb / .gltf) and retargets our real-time
 * biomechanical pose onto it.
 */
export async function loadAndRetargetGLB(file: File): Promise<LoadedCustomRig> {
  const url = URL.createObjectURL(file);
  try {
    return await loadAndRetargetGLBFromUrl(url, file.name, 0);
  } finally {
    URL.revokeObjectURL(url);
  }
}
