import * as THREE from 'three';

export interface TwoBoneIKInput {
  hipWorldPos: THREE.Vector3;
  ankleTargetWorldPos: THREE.Vector3;
  thighLength: number;
  shinLength: number;
  poleWorldDir: THREE.Vector3;
  pelvisWorldQuat: THREE.Quaternion;
  softExtension: number; // 0..1 smooth knee damping near max reach
  minKneeFlexRad: number;
  maxKneeFlexRad: number;
}

export interface TwoBoneIKResult {
  hipLocalQuat: THREE.Quaternion;
  thighWorldQuat: THREE.Quaternion;
  shinWorldQuat: THREE.Quaternion;
  kneeFlexRad: number;
  kneeWorldPos: THREE.Vector3;
  solvedAnkleWorldPos: THREE.Vector3;
  reachRatio: number;
}

const _toTarget = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _bendDir = new THREE.Vector3();
const _yAxis = new THREE.Vector3();
const _xAxis = new THREE.Vector3();
const _zAxis = new THREE.Vector3();
const _basis = new THREE.Matrix4();
const _kneeRot = new THREE.Quaternion();
const _xUnit = new THREE.Vector3(1, 0, 0);

/**
 * Tip 4 — Analytical 2-Bone IK Solver with Pole-Vector Knee Alignment
 * and C1 Soft-Extension Damping (prevents knee-lock velocity snaps).
 */
export function solveTwoBoneLegIK(input: TwoBoneIKInput): TwoBoneIKResult {
  const {
    hipWorldPos,
    ankleTargetWorldPos,
    thighLength: L1,
    shinLength: L2,
    poleWorldDir,
    pelvisWorldQuat,
    softExtension,
    minKneeFlexRad,
    maxKneeFlexRad,
  } = input;

  _toTarget.subVectors(ankleTargetWorldPos, hipWorldPos);
  const rawDist = Math.max(0.05, _toTarget.length());
  _dir.copy(_toTarget).divideScalar(rawDist);

  // Respect anatomical knee flexion limits in reach space
  const minDist = Math.sqrt(
    Math.max(
      0.01,
      L1 * L1 + L2 * L2 + 2 * L1 * L2 * Math.cos(Math.min(Math.PI - 0.05, maxKneeFlexRad)),
    ),
  );
  const maxAnatomicalDist = Math.sqrt(
    L1 * L1 + L2 * L2 + 2 * L1 * L2 * Math.cos(Math.max(0.02, minKneeFlexRad)),
  );

  // Soft asymptotic knee-damping envelope near full extension (< ~15 deg bend) to eliminate IK knee-pop spikes
  const softFactor = THREE.MathUtils.clamp(softExtension, 0, 1);
  const hardCeiling = maxAnatomicalDist * (0.9992 - 0.0015 * softFactor);
  const softStart = hardCeiling * (0.996 - 0.011 * softFactor);

  let solvedDist = rawDist;
  if (softFactor > 0.01 && rawDist > softStart) {
    const headroom = Math.max(0.001, hardCeiling - softStart);
    solvedDist = softStart + headroom * Math.tanh((rawDist - softStart) / headroom);
  }
  solvedDist = THREE.MathUtils.clamp(solvedDist, minDist, hardCeiling);

  // Law of cosines for hip offset and knee flexion
  const cosHipOffset = THREE.MathUtils.clamp(
    (L1 * L1 + solvedDist * solvedDist - L2 * L2) / (2 * L1 * solvedDist),
    -1,
    1,
  );
  const hipOffsetAngle = Math.acos(cosHipOffset);

  const cosInterior = THREE.MathUtils.clamp(
    (L1 * L1 + L2 * L2 - solvedDist * solvedDist) / (2 * L1 * L2),
    -1,
    1,
  );
  const kneeFlexRad = THREE.MathUtils.clamp(
    Math.PI - Math.acos(cosInterior),
    minKneeFlexRad,
    maxKneeFlexRad,
  );

  // Orthonormalize pole vector against hip->ankle axis so knee tracks forward cleanly
  _bendDir.copy(poleWorldDir).addScaledVector(_dir, -poleWorldDir.dot(_dir));
  if (_bendDir.lengthSq() < 1e-6) {
    _bendDir.set(0, 0, 1).addScaledVector(_dir, -_dir.z);
  }
  _bendDir.normalize();

  // World-space knee and solved ankle positions
  const kneeWorldPos = new THREE.Vector3()
    .copy(hipWorldPos)
    .addScaledVector(_dir, L1 * Math.cos(hipOffsetAngle))
    .addScaledVector(_bendDir, L1 * Math.sin(hipOffsetAngle));

  const solvedAnkleWorldPos = new THREE.Vector3()
    .copy(hipWorldPos)
    .addScaledVector(_dir, solvedDist);

  // Build exact right-handed world basis for the thigh:
  //   local -Y points along hip -> knee
  //   local +Z points toward forward knee pole plane
  //   local +X = (+Y) x (+Z), so rotating shin by +kneeFlexRad around local +X bends knee backward
  _yAxis.subVectors(hipWorldPos, kneeWorldPos).normalize();
  _xAxis.crossVectors(_yAxis, _bendDir).normalize();
  _zAxis.crossVectors(_xAxis, _yAxis).normalize();

  _basis.makeBasis(_xAxis, _yAxis, _zAxis);
  const thighWorldQuat = new THREE.Quaternion().setFromRotationMatrix(_basis);

  _kneeRot.setFromAxisAngle(_xUnit, kneeFlexRad);
  const shinWorldQuat = thighWorldQuat.clone().multiply(_kneeRot);

  const hipLocalQuat = pelvisWorldQuat.clone().invert().multiply(thighWorldQuat);

  return {
    hipLocalQuat,
    thighWorldQuat,
    shinWorldQuat,
    kneeFlexRad,
    kneeWorldPos,
    solvedAnkleWorldPos,
    reachRatio: rawDist / (L1 + L2),
  };
}
