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
  dispose: () => void;
}

const _deltaQuat = new THREE.Quaternion();
const _deltaEuler = new THREE.Euler();

/**
 * Loads a user-provided .glb / .gltf rigged character, normalizes it to 1.76 m studio scale
 * standing at y = 0, auto-detects Mixamo / VRM / Unreal / standard humanoid bones,
 * and retargets our real-time biomechanical pose onto it.
 */
export async function loadAndRetargetGLB(file: File): Promise<LoadedCustomRig> {
  const url = URL.createObjectURL(file);
  const loader = new GLTFLoader();

  try {
    const gltf = await loader.loadAsync(url);
    const wrapper = new THREE.Group();
    wrapper.name = `CustomRig_${file.name}`;
    const model = gltf.scene;
    wrapper.add(model);

    model.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    // Normalize bounding box height to RIG_DIMENSIONS.totalHeight (1.76m) and place feet on y = 0
    wrapper.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const safeHeight = Math.max(0.05, size.y);
    const scale = RIG_DIMENSIONS.totalHeight / safeHeight;
    model.scale.setScalar(scale);
    model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    wrapper.updateMatrixWorld(true);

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
        // Fallback: gently animate whole wrapper if model has no recognized skeleton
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
      model.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
    };

    return {
      fileName: file.name,
      root: wrapper,
      boneMap,
      restQuats,
      restHipsPos,
      mappedCount,
      applyPose,
      dispose,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
