import * as THREE from 'three';
import { RIG_DIMENSIONS, MAX_LEG_REACH } from '../engine/rigDimensions.ts';
import { applyAnatomicalLimit, DEG_TO_RAD, RAD_TO_DEG } from './limits.ts';
import { solveTwoBoneLegIK } from './ikSolver.ts';
import type {
  EvaluatedPose,
  FootState,
  GaitParams,
  LimitClampEvent,
  Side,
  SolverMode,
} from './types.ts';

const TWO_PI = Math.PI * 2;

function wrap01(v: number): number {
  const m = v % 1;
  return m < 0 ? m + 1 : m;
}

function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Smooth periodic window that equals 1 inside [a, b] and transitions cleanly with
 * C2 continuity over blend width `w` on both sides, wrapping seamlessly across 0/1.
 */
function stanceIKWeight(u: number, dutyFactor: number): number {
  const w = 0.055;
  if (u <= dutyFactor) {
    // Fade in quickly right after heel strike, hold 1.0 through stance, fade out at toe-off
    const fadeIn = smootherstep(0, w * 0.45, u);
    const fadeOut = 1 - smootherstep(dutyFactor - w * 0.55, dutyFactor + w * 0.45, u);
    return Math.min(fadeIn, fadeOut);
  }
  // Fade out tail after toe-off or pre-blend right before heel strike
  if (u < dutyFactor + w * 0.45) {
    return 1 - smootherstep(dutyFactor - w * 0.55, dutyFactor + w * 0.45, u);
  }
  if (u > 1 - w * 0.45) {
    return smootherstep(1 - w * 0.45, 1 + w * 0.45, u) * 0.35;
  }
  return 0;
}

export function computeCycleMetrics(params: GaitParams): {
  cycleDurationS: number;
  forwardSpeedMps: number;
  isRunningGait: boolean;
} {
  const cycleDurationS = 120 / Math.max(30, params.cadenceSpm);
  const forwardSpeedMps = params.strideLengthM / cycleDurationS;
  const isRunningGait = params.dutyFactor < 0.5;
  return { cycleDurationS, forwardSpeedMps, isRunningGait };
}

/**
 * Evaluates a full biomechanical pose (mode = 'biomechanical') OR an intentionally
 * naive "bad AI prompt" pose (mode = 'naive') at normalized gait cycle phase t in [0, 1).
 */
export function evaluateLocomotionPose(
  rawPhase: number,
  params: GaitParams,
  mode: SolverMode = 'biomechanical',
): EvaluatedPose {
  const phase = wrap01(rawPhase);
  if (mode === 'naive') {
    return evaluateNaiveBadPromptPose(phase, params);
  }
  return evaluateBiomechanicalPose(phase, params);
}

/**
 * ============================================================================
 * PROPER BIOMECHANICAL PIPELINE (ALL 7 TIPS)
 * ============================================================================
 */
function evaluateBiomechanicalPose(phase: number, params: GaitParams): EvaluatedPose {
  const clampEvents: LimitClampEvent[] = [];
  const { cycleDurationS, forwardSpeedMps, isRunningGait } = computeCycleMetrics(params);
  const enforceLimits = params.limits.enabled;
  const dims = RIG_DIMENSIONS;

  const theta = TWO_PI * phase;
  const asym = THREE.MathUtils.clamp(params.asymmetry, 0, 0.7);

  // -------------------------------------------------------------------------
  // TIP 2 & TIP 1: Center-of-Mass / Pelvis Dynamics
  // Walk (inverted pendulum): highest at mid-stance (phase ~ 0.25, 0.75), lowest at heel strike (0, 0.5)
  // Run (spring-mass): lowest at mid-stance (absorbing impact), highest during flight phase
  // -------------------------------------------------------------------------
  const bounceAmpM = (params.verticalBounceCm * 0.01) * 0.5;
  const verticalWave = isRunningGait
    ? Math.cos(2 * theta - 0.55) // peak during flight, trough during mid-stance
    : -Math.cos(2 * theta); // trough at double-support (0, 0.5), peak at mid-stance (0.25, 0.75)

  // Slight antalgic drop during injured/limp preset
  const limpDrop = asym * 0.032 * Math.sin(theta - 0.3);

  // Ensure pelvis height leaves real geometric slack at heel-strike & toe-off
  // In walking (inverted pendulum), CoM naturally sits at its trough (-bounceAmpM) during max leg reach!
  const footZBias = 0.01 + params.torsoLeanDeg * 0.001;
  const maxStanceReachHoriz =
    0.5 * params.strideLengthM * params.dutyFactor + Math.abs(footZBias) + 0.025;
  const usableLegLen = MAX_LEG_REACH * (0.988 - 0.012 * params.ikSoftExtension);
  const clampedHoriz = Math.min(maxStanceReachHoriz, usableLegLen * 0.56);
  const maxVerticalSpan = Math.sqrt(Math.max(0.12, usableLegLen * usableLegLen - clampedHoriz * clampedHoriz));
  const troughBonus = isRunningGait ? 0 : bounceAmpM;
  const maxReachPelvisY = dims.ankleHeight + 0.02 + maxVerticalSpan + troughBonus;
  const basePelvisY = Math.min(
    dims.pelvisRestHeight + params.pelvisHeightOffsetCm * 0.01,
    maxReachPelvisY,
  );
  const pelvisY = Math.max(0.62, basePelvisY + bounceAmpM * verticalWave - limpDrop);

  // Lateral CoM sway toward the stance leg (left stance around phase 0.25 -> +X, right stance ~0.75 -> -X)
  const swayAmpM = params.pelvisSwayCm * 0.01;
  const pelvisX = swayAmpM * Math.sin(theta) + asym * 0.025 * (0.5 + 0.5 * Math.sin(theta));
  const pelvisZ = 0; // Treadmill reference frame; ground translates backward at -forwardSpeedMps

  // -------------------------------------------------------------------------
  // TIP 5: Pelvis–Torso Counter-Rotation & Head Stabilization
  // At phase 0 (Left heel strike), left hip is forward -> pelvis rotates -Y (left forward)
  // -------------------------------------------------------------------------
  const pelvisYawDeg = -params.pelvisYawDeg * Math.cos(theta);
  // Pelvic obliquity (Trendelenburg drop toward swing leg):
  // Left stance (phase ~ 0.25): right hip drops slightly -> +Z roll tilts left side up / right side down
  const pelvisRollDeg = params.pelvisObliquityDeg * Math.sin(theta) + asym * 5.0 * Math.sin(theta);
  const pelvisPitchDeg = params.torsoLeanDeg * 0.22 + 1.4 * Math.sin(2 * theta);

  const pelvisPos = new THREE.Vector3(pelvisX, pelvisY, pelvisZ);
  const pelvisRot = new THREE.Euler(
    pelvisPitchDeg * DEG_TO_RAD,
    pelvisYawDeg * DEG_TO_RAD,
    pelvisRollDeg * DEG_TO_RAD,
    'YXZ',
  );
  const pelvisWorldQuat = new THREE.Quaternion().setFromEuler(pelvisRot);

  // Thoracic counter-rotation opposing pelvis axial yaw
  const rawTotalCounterYawDeg = -pelvisYawDeg * (1 + params.torsoCounterRotationRatio * 0.85);
  const clampedCounterYawDeg = applyAnatomicalLimit(
    'Spine',
    'Axial Twist',
    rawTotalCounterYawDeg,
    params.limits.spineYaw,
    enforceLimits,
    clampEvents,
  );

  // Split forward lean and counter-twist smoothly across lower spine (45%) & upper chest (55%)
  const spineForwardDeg = params.torsoLeanDeg * 0.35;
  const chestForwardDeg = params.torsoLeanDeg * 0.43 + 1.1 * Math.cos(2 * theta);
  const torsoCounterRollDeg = -pelvisRollDeg * 0.72;

  const spineRot = new THREE.Euler(
    spineForwardDeg * DEG_TO_RAD,
    clampedCounterYawDeg * 0.45 * DEG_TO_RAD,
    torsoCounterRollDeg * 0.48 * DEG_TO_RAD,
    'YXZ',
  );
  const chestRot = new THREE.Euler(
    chestForwardDeg * DEG_TO_RAD,
    clampedCounterYawDeg * 0.55 * DEG_TO_RAD,
    torsoCounterRollDeg * 0.52 * DEG_TO_RAD,
    'YXZ',
  );

  // Head stabilization (vestibulo-ocular reflex): counters cumulative torso yaw, roll & pitch
  const accumTorsoYawDeg = pelvisYawDeg + clampedCounterYawDeg;
  const accumTorsoPitchDeg = pelvisPitchDeg + spineForwardDeg + chestForwardDeg;
  const accumTorsoRollDeg = pelvisRollDeg + torsoCounterRollDeg;
  const stab = THREE.MathUtils.clamp(params.headStabilizationGain, 0, 1);

  const rawHeadCounterYawDeg = -accumTorsoYawDeg * stab;
  const clampedNeckYawDeg = applyAnatomicalLimit(
    'Neck',
    'Axial Yaw',
    rawHeadCounterYawDeg,
    params.limits.neckYaw,
    enforceLimits,
    clampEvents,
  );
  const headCounterPitchDeg = -accumTorsoPitchDeg * (stab * 0.86);
  const headCounterRollDeg = -accumTorsoRollDeg * (stab * 0.92);

  const neckRot = new THREE.Euler(
    headCounterPitchDeg * 0.45 * DEG_TO_RAD,
    clampedNeckYawDeg * 0.45 * DEG_TO_RAD,
    headCounterRollDeg * 0.45 * DEG_TO_RAD,
    'YXZ',
  );
  const headRot = new THREE.Euler(
    headCounterPitchDeg * 0.55 * DEG_TO_RAD,
    clampedNeckYawDeg * 0.55 * DEG_TO_RAD,
    headCounterRollDeg * 0.55 * DEG_TO_RAD,
    'YXZ',
  );

  // -------------------------------------------------------------------------
  // TIP 4: Hybrid Foot-Planting IK (Stance) + Hip-Driven FK (Swing Recovery)
  // -------------------------------------------------------------------------
  const leftLeg = solveHybridLeg({
    side: 'left',
    localPhase: phase,
    pelvisPos,
    pelvisWorldQuat,
    params,
    forwardSpeedMps,
    cycleDurationS,
    clampEvents,
  });

  const rightLeg = solveHybridLeg({
    side: 'right',
    localPhase: wrap01(phase + 0.5),
    pelvisPos,
    pelvisWorldQuat,
    params,
    forwardSpeedMps,
    cycleDurationS,
    clampEvents,
  });

  // -------------------------------------------------------------------------
  // TIP 6 + TIP 3: Cascading Arm Follow-Through (Shoulder -> Elbow -> Wrist)
  // Strictly clamped within anatomical limits (eliminates broken hands!)
  // -------------------------------------------------------------------------
  const leftArm = solveBiomechArm('left', phase, params, clampEvents);
  const rightArm = solveBiomechArm('right', wrap01(phase + 0.5), params, clampEvents);

  return {
    phase,
    mode: 'biomechanical',
    forwardSpeedMps,
    cycleDurationS,
    pelvisPos,
    pelvisRot,
    spineRot,
    chestRot,
    neckRot,
    headRot,
    leftFoot: leftLeg.footState,
    rightFoot: rightLeg.footState,
    leftHipRot: leftLeg.hipRot,
    leftKneeFlexRad: leftLeg.kneeFlexRad,
    leftAnkleRot: leftLeg.ankleRot,
    rightHipRot: rightLeg.hipRot,
    rightKneeFlexRad: rightLeg.kneeFlexRad,
    rightAnkleRot: rightLeg.ankleRot,
    leftShoulderRot: leftArm.shoulderRot,
    leftElbowFlexRad: leftArm.elbowFlexRad,
    leftForearmTwistRad: leftArm.forearmTwistRad,
    leftWristRot: leftArm.wristRot,
    rightShoulderRot: rightArm.shoulderRot,
    rightElbowFlexRad: rightArm.elbowFlexRad,
    rightForearmTwistRad: rightArm.forearmTwistRad,
    rightWristRot: rightArm.wristRot,
    handCurl: params.handCurl,
    fingerSplay: 0.08,
    clampEvents,
    armPhaseTelemetry: {
      leftShoulderDeg: leftArm.shoulderPitchDeg,
      leftElbowDeg: leftArm.elbowFlexDeg,
      leftWristFlexDeg: leftArm.wristFlexDeg,
      leftWristDevDeg: leftArm.wristDevDeg,
    },
  };
}

interface HybridLegInput {
  side: Side;
  localPhase: number;
  pelvisPos: THREE.Vector3;
  pelvisWorldQuat: THREE.Quaternion;
  params: GaitParams;
  forwardSpeedMps: number;
  cycleDurationS: number;
  clampEvents: LimitClampEvent[];
}

interface SolvedLegOutput {
  hipRot: THREE.Euler;
  kneeFlexRad: number;
  ankleRot: THREE.Euler;
  footState: FootState;
}

function solveHybridLeg(input: HybridLegInput): SolvedLegOutput {
  const {
    side,
    localPhase: u,
    pelvisPos,
    pelvisWorldQuat,
    params,
    clampEvents,
  } = input;

  const dims = RIG_DIMENSIONS;
  const sideSign = side === 'left' ? 1 : -1;
  const enforceLimits = params.limits.enabled;

  // Guarded right-side asymmetry for injured/limp gait
  const asym = THREE.MathUtils.clamp(params.asymmetry, 0, 0.7);
  const dutyFactor = THREE.MathUtils.clamp(
    side === 'right' ? params.dutyFactor - asym * 0.12 : params.dutyFactor + asym * 0.05,
    0.22,
    0.76,
  );
  const strideScale = side === 'right' ? 1 - asym * 0.25 : 1;

  // World hip joint position
  const hipOffsetLocal = new THREE.Vector3(sideSign * dims.hipHalfWidth, -0.02, 0);
  const hipWorldPos = hipOffsetLocal.clone().applyQuaternion(pelvisWorldQuat).add(pelvisPos);

  // Stance ground contact sweep:
  // In treadmill space, planted foot MUST move at exact -v so world foot velocity = 0 mm/s!
  const stanceSweepM = params.strideLengthM * dutyFactor * strideScale;
  const halfSweep = stanceSweepM * 0.5;
  const footX = sideSign * Math.max(0.05, (params.stepWidthCm * 0.01) * 0.5);
  const footZBias = 0.015 + params.torsoLeanDeg * 0.0014;

  const isStance = u <= dutyFactor;
  const s = isStance ? u / dutyFactor : 0; // Stance progress [0, 1]
  const w = !isStance ? (u - dutyFactor) / Math.max(0.05, 1 - dutyFactor) : 0; // Swing progress [0, 1]

  // -------------------------------------------------------------------------
  // 1) Foot Contact & Ankle Target Trajectory (for Stance IK)
  // -------------------------------------------------------------------------
  let contactZ: number;
  let footPitchDeg: number;
  let ankleWorldTarget: THREE.Vector3;
  let contactWorldPos: THREE.Vector3;

  const heelStrikePitch = params.dutyFactor < 0.42 ? -6 : -14; // Mid-foot strike for run, heel strike for walk
  const toeOffPitch = params.dutyFactor < 0.42 ? 32 : 28;

  if (isStance) {
    // Exact linear constant-velocity ground progression: dz/du = -stanceSweepM / dutyFactor = -strideLength
    // Therefore dz/dt = -strideLength / T = -forwardSpeedMps => ZERO world-space foot sliding!
    contactZ = halfSweep - s * stanceSweepM + footZBias;

    // Anatomically accurate stance rocker:
    // Heel-strike rocker (0..14%) -> Flat foot mid-stance -> Forefoot heel-off rocker
    // In crouched postures, humans naturally transition onto the ball of the foot earlier to stay inside ankle ROM
    const crouchFactor = THREE.MathUtils.clamp((-params.pelvisHeightOffsetCm - 4) / 14, 0, 1);
    const heelOffStart = THREE.MathUtils.lerp(0.46, 0.24, crouchFactor);
    const effectiveToeOff = toeOffPitch + crouchFactor * 12;

    if (s < 0.14) {
      const k = smootherstep(0, 0.14, s);
      footPitchDeg = heelStrikePitch * (1 - k);
    } else if (s > heelOffStart) {
      const k = smootherstep(heelOffStart, 1.0, s);
      footPitchDeg = effectiveToeOff * k;
    } else {
      footPitchDeg = 0;
    }

    const p = footPitchDeg * DEG_TO_RAD;
    // Exact rigid-body pivot kinematics so the active contact point (heel / sole / toe ball)
    // remains locked at y = 0.000 m and moves horizontally at exact -forwardSpeedMps.
    if (p < 0) {
      // Heel pivot: heelWorld = ankle + Rx(p)*(0, -h, -heelOffset) = (footX, 0, z_heel)
      const zHeel = contactZ - dims.heelOffset;
      const ankleY = dims.ankleHeight * Math.cos(p) - dims.heelOffset * Math.sin(p);
      const ankleZ = zHeel + dims.ankleHeight * Math.sin(p) + dims.heelOffset * Math.cos(p);
      ankleWorldTarget = new THREE.Vector3(footX, ankleY, ankleZ);
    } else if (p > 0) {
      // Ball-of-foot pivot: ballWorld = ankle + Rx(p)*(0, -h, +toeBallOffset) = (footX, 0, z_ball)
      const zBall = contactZ + dims.toeBallOffset;
      const ankleY = dims.ankleHeight * Math.cos(p) + dims.toeBallOffset * Math.sin(p);
      const ankleZ = zBall + dims.ankleHeight * Math.sin(p) - dims.toeBallOffset * Math.cos(p);
      ankleWorldTarget = new THREE.Vector3(footX, ankleY, ankleZ);
    } else {
      ankleWorldTarget = new THREE.Vector3(footX, dims.ankleHeight, contactZ);
    }
    contactWorldPos = new THREE.Vector3(footX, 0, contactZ);
  } else {
    // Smooth periodic swing trajectory target matching stance boundary positions & velocities
    const swingEase = smootherstep(0, 1, w);
    const zStart = -halfSweep + footZBias;
    const zEnd = halfSweep + footZBias;
    contactZ = THREE.MathUtils.lerp(zStart, zEnd, swingEase);

    const clearanceM = (params.footClearanceCm * 0.01) * (side === 'right' ? 1 - asym * 0.35 : 1);
    const liftArc = Math.sin(Math.PI * w);
    const liftY = clearanceM * Math.pow(liftArc, 1.08);

    // Smooth pitch transition from toeOffPitch -> dorsiflexion mid-swing -> heelStrikePitch at landing
    if (w < 0.35) {
      footPitchDeg = THREE.MathUtils.lerp(toeOffPitch, -8, smootherstep(0, 0.35, w));
    } else if (w < 0.75) {
      footPitchDeg = THREE.MathUtils.lerp(-8, -11, smootherstep(0.35, 0.75, w));
    } else {
      footPitchDeg = THREE.MathUtils.lerp(-11, heelStrikePitch, smootherstep(0.75, 1.0, w));
    }

    const p = footPitchDeg * DEG_TO_RAD;
    let baseAnkleY: number;
    let baseAnkleZ: number;
    if (p < 0) {
      const zHeel = contactZ - dims.heelOffset;
      baseAnkleY = dims.ankleHeight * Math.cos(p) - dims.heelOffset * Math.sin(p);
      baseAnkleZ = zHeel + dims.ankleHeight * Math.sin(p) + dims.heelOffset * Math.cos(p);
    } else {
      const zBall = contactZ + dims.toeBallOffset;
      baseAnkleY = dims.ankleHeight * Math.cos(p) + dims.toeBallOffset * Math.sin(p);
      baseAnkleZ = zBall + dims.ankleHeight * Math.sin(p) - dims.toeBallOffset * Math.cos(p);
    }

    ankleWorldTarget = new THREE.Vector3(footX, baseAnkleY + liftY, baseAnkleZ);
    contactWorldPos = new THREE.Vector3(footX, Math.max(0, liftY), contactZ);
  }

  // -------------------------------------------------------------------------
  // 2) Solve Stance Analytical 2-Bone IK (Tip 4)
  // -------------------------------------------------------------------------
  const minKneeRad = (enforceLimits ? Math.max(0.5, params.limits.kneeFlexion.min) : 0.5) * DEG_TO_RAD;
  const maxKneeRad = (enforceLimits ? params.limits.kneeFlexion.max : 155) * DEG_TO_RAD;

  // Pole direction points slightly outward (~5 deg) in pelvis forward plane for natural knee tracking
  const poleWorldDir = new THREE.Vector3(sideSign * 0.09, 0.04, 1.0)
    .normalize()
    .applyQuaternion(pelvisWorldQuat);

  const ikResult = solveTwoBoneLegIK({
    hipWorldPos,
    ankleTargetWorldPos: ankleWorldTarget,
    thighLength: dims.thighLength,
    shinLength: dims.shinLength,
    poleWorldDir,
    pelvisWorldQuat,
    softExtension: params.ikSoftExtension,
    minKneeFlexRad: minKneeRad,
    maxKneeFlexRad: maxKneeRad,
  });

  // -------------------------------------------------------------------------
  // 3) Solve Hip-Driven FK Leg Recovery (Tip 4 — active during Swing)
  // -------------------------------------------------------------------------
  // Compute natural hip-driven swing flexion & passive inertial knee bend
  const swingProgress = isStance ? (s > 0.5 ? 0 : 1) : w;
  const hipSwingAmpDeg = THREE.MathUtils.clamp(
    18 + params.strideLengthM * 14 + (params.dutyFactor < 0.45 ? 14 : 0),
    14,
    72,
  );
  // Hip sweeps smoothly from extension (-hipSwingAmpDeg * 0.65) to flexion (+hipSwingAmpDeg)
  const fkHipFlexRawDeg = THREE.MathUtils.lerp(
    -hipSwingAmpDeg * 0.62,
    hipSwingAmpDeg * 0.92,
    smootherstep(0, 1, swingProgress),
  );
  const fkHipFlexDeg = applyAnatomicalLimit(
    `${side === 'left' ? 'L' : 'R'} Hip`,
    'Flexion',
    fkHipFlexRawDeg,
    params.limits.hipFlexion,
    enforceLimits,
    clampEvents,
  );

  // Passive inertial knee fold peaks around w = 0.42 during leg recovery
  const kneePeakDeg = THREE.MathUtils.clamp(
    42 + params.footClearanceCm * 2.1 + (params.dutyFactor < 0.45 ? 26 : 0),
    35,
    125,
  );
  const fkKneeRawDeg =
    10 + kneePeakDeg * Math.pow(Math.sin(Math.PI * Math.pow(swingProgress, 0.85)), 1.35);
  const fkKneeDeg = applyAnatomicalLimit(
    `${side === 'left' ? 'L' : 'R'} Knee`,
    'Flexion',
    fkKneeRawDeg,
    params.limits.kneeFlexion,
    enforceLimits,
    clampEvents,
  );

  const fkHipQuat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(-fkHipFlexDeg * DEG_TO_RAD, 0, sideSign * -0.025, 'YXZ'),
  );
  const fkKneeRad = fkKneeDeg * DEG_TO_RAD;

  // -------------------------------------------------------------------------
  // 4) Smooth C2 Hybrid IK <-> FK Blend
  // -------------------------------------------------------------------------
  // When Foot-Plant IK is enabled:
  //   - During stance (ikWeight -> 1.0): 100% locked to ground via analytical 2-bone IK
  //   - During mid-swing (ikWeight -> 0): blends smoothly with hip-driven FK recovery while
  //     keeping boundary poses continuous with the IK endpoints so loop & transitions never snap!
  let ikWeight = 0;
  let finalHipQuat: THREE.Quaternion;
  let finalKneeFlexRad: number;

  if (params.useFootPlantIK) {
    ikWeight = stanceIKWeight(u, dutyFactor);
    // During mid-swing, blend 40% hip-driven FK character with the swing IK envelope
    // so recovery has genuine hip-driven swing momentum without losing boundary continuity
    const fkInfluence = (1 - ikWeight) * (isStance ? 0 : Math.sin(Math.PI * w) * 0.42);
    finalHipQuat = ikResult.hipLocalQuat.clone().slerp(fkHipQuat, fkInfluence);
    finalKneeFlexRad = THREE.MathUtils.lerp(ikResult.kneeFlexRad, fkKneeRad, fkInfluence);
  } else {
    // Pure FK mode (when user intentionally disables Tip 4 IK to compare!)
    ikWeight = 0;
    const pureFkPhase = TWO_PI * u;
    const pureHipDeg = applyAnatomicalLimit(
      `${side === 'left' ? 'L' : 'R'} Hip`,
      'Flexion',
      hipSwingAmpDeg * 0.78 * Math.cos(pureFkPhase),
      params.limits.hipFlexion,
      enforceLimits,
      clampEvents,
    );
    const pureKneeDeg = applyAnatomicalLimit(
      `${side === 'left' ? 'L' : 'R'} Knee`,
      'Flexion',
      24 + 26 * Math.max(0, -Math.sin(pureFkPhase - 0.35)),
      params.limits.kneeFlexion,
      enforceLimits,
      clampEvents,
    );
    finalHipQuat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(-pureHipDeg * DEG_TO_RAD, 0, 0, 'YXZ'),
    );
    finalKneeFlexRad = pureKneeDeg * DEG_TO_RAD;
  }

  // Clamp final knee angle and record telemetry
  const finalKneeDeg = applyAnatomicalLimit(
    `${side === 'left' ? 'L' : 'R'} Knee`,
    'Flexion',
    finalKneeFlexRad * RAD_TO_DEG,
    params.limits.kneeFlexion,
    enforceLimits,
    clampEvents,
  );
  finalKneeFlexRad = finalKneeDeg * DEG_TO_RAD;

  // Reconstruct exact world knee & ankle positions from final local rotations (truthful FK verification!)
  const thighWorldQuat = pelvisWorldQuat.clone().multiply(finalHipQuat);
  const kneeWorldPos = new THREE.Vector3(0, -dims.thighLength, 0)
    .applyQuaternion(thighWorldQuat)
    .add(hipWorldPos);

  const kneeLocalQuat = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(1, 0, 0),
    finalKneeFlexRad,
  );
  const shinWorldQuat = thighWorldQuat.clone().multiply(kneeLocalQuat);
  const actualAnkleWorldPos = new THREE.Vector3(0, -dims.shinLength, 0)
    .applyQuaternion(shinWorldQuat)
    .add(kneeWorldPos);

  // Compute local ankle orientation to achieve desired world foot pitch, clamped within ankle ROM
  const desiredFootWorldQuat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(footPitchDeg * DEG_TO_RAD, sideSign * 0.05, 0, 'YXZ'),
  );
  const rawAnkleLocalQuat = shinWorldQuat.clone().invert().multiply(desiredFootWorldQuat);
  const rawAnkleEuler = new THREE.Euler().setFromQuaternion(rawAnkleLocalQuat, 'YXZ');

  const clampedAnklePitchDeg = applyAnatomicalLimit(
    `${side === 'left' ? 'L' : 'R'} Ankle`,
    'Pitch',
    rawAnkleEuler.x * RAD_TO_DEG,
    params.limits.anklePitch,
    enforceLimits,
    clampEvents,
  );
  const ankleRot = new THREE.Euler(
    clampedAnklePitchDeg * DEG_TO_RAD,
    THREE.MathUtils.clamp(rawAnkleEuler.y, -0.25, 0.25),
    THREE.MathUtils.clamp(rawAnkleEuler.z, -0.22, 0.22),
    'YXZ',
  );

  // Recompute exact lowest point on foot sole (heel vs toe ball) for ground penetration & foot slide QA
  let finalFootWorldQuat = shinWorldQuat
    .clone()
    .multiply(new THREE.Quaternion().setFromEuler(ankleRot));
  let heelWorld = new THREE.Vector3(0, -dims.ankleHeight, -dims.heelOffset)
    .applyQuaternion(finalFootWorldQuat)
    .add(actualAnkleWorldPos);
  let ballWorld = new THREE.Vector3(0, -dims.ankleHeight, dims.toeBallOffset)
    .applyQuaternion(finalFootWorldQuat)
    .add(actualAnkleWorldPos);

  let groundClearanceM = Math.min(heelWorld.y, ballWorld.y);

  // 1-pass ground-plane projection: if ankle ROM clamp or low-pelvis FK swing dips the sole
  // below y = 0, lift the ankle cleanly above the floor plane so feet never penetrate ground.
  if (params.useFootPlantIK && groundClearanceM < -0.001) {
    const liftedTarget = actualAnkleWorldPos.clone();
    liftedTarget.y += -groundClearanceM + 0.001;
    const projIk = solveTwoBoneLegIK({
      hipWorldPos,
      ankleTargetWorldPos: liftedTarget,
      thighLength: dims.thighLength,
      shinLength: dims.shinLength,
      poleWorldDir,
      pelvisWorldQuat,
      softExtension: params.ikSoftExtension,
      minKneeFlexRad: minKneeRad,
      maxKneeFlexRad: maxKneeRad,
    });
    finalHipQuat = projIk.hipLocalQuat;
    finalKneeFlexRad =
      applyAnatomicalLimit(
        `${side === 'left' ? 'L' : 'R'} Knee`,
        'Flexion',
        projIk.kneeFlexRad * RAD_TO_DEG,
        params.limits.kneeFlexion,
        enforceLimits,
        clampEvents,
      ) * DEG_TO_RAD;

    const projThighQ = pelvisWorldQuat.clone().multiply(finalHipQuat);
    kneeWorldPos.set(0, -dims.thighLength, 0).applyQuaternion(projThighQ).add(hipWorldPos);
    const projShinQ = projThighQ
      .clone()
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), finalKneeFlexRad));
    actualAnkleWorldPos.set(0, -dims.shinLength, 0).applyQuaternion(projShinQ).add(kneeWorldPos);

    const projRawAnkleQ = projShinQ.clone().invert().multiply(desiredFootWorldQuat);
    const projRawAnkleE = new THREE.Euler().setFromQuaternion(projRawAnkleQ, 'YXZ');
    const projAnklePitch = applyAnatomicalLimit(
      `${side === 'left' ? 'L' : 'R'} Ankle`,
      'Pitch',
      projRawAnkleE.x * RAD_TO_DEG,
      params.limits.anklePitch,
      enforceLimits,
      clampEvents,
    );
    ankleRot.set(
      projAnklePitch * DEG_TO_RAD,
      THREE.MathUtils.clamp(projRawAnkleE.y, -0.25, 0.25),
      THREE.MathUtils.clamp(projRawAnkleE.z, -0.22, 0.22),
      'YXZ',
    );
    finalFootWorldQuat = projShinQ.clone().multiply(new THREE.Quaternion().setFromEuler(ankleRot));
    heelWorld = new THREE.Vector3(0, -dims.ankleHeight, -dims.heelOffset)
      .applyQuaternion(finalFootWorldQuat)
      .add(actualAnkleWorldPos);
    ballWorld = new THREE.Vector3(0, -dims.ankleHeight, dims.toeBallOffset)
      .applyQuaternion(finalFootWorldQuat)
      .add(actualAnkleWorldPos);
    groundClearanceM = Math.min(heelWorld.y, ballWorld.y);
  }
  const activeContactPoint = isStance
    ? heelWorld.y <= ballWorld.y
      ? heelWorld.clone()
      : ballWorld.clone()
    : contactWorldPos.set(actualAnkleWorldPos.x, groundClearanceM, actualAnkleWorldPos.z);

  const hipRot = new THREE.Euler().setFromQuaternion(finalHipQuat, 'YXZ');

  return {
    hipRot,
    kneeFlexRad: finalKneeFlexRad,
    ankleRot,
    footState: {
      phase: u,
      isStance,
      ikWeight,
      ankleWorldPos: actualAnkleWorldPos,
      contactWorldPos: activeContactPoint,
      heelWorldPos: heelWorld,
      ballWorldPos: ballWorld,
      kneeWorldPos,
      hipWorldPos,
      footPitchDeg,
      groundClearanceM,
    },
  };
}

interface SolvedArmOutput {
  shoulderRot: THREE.Euler;
  elbowFlexRad: number;
  forearmTwistRad: number;
  wristRot: THREE.Euler;
  shoulderPitchDeg: number;
  elbowFlexDeg: number;
  wristFlexDeg: number;
  wristDevDeg: number;
}

/**
 * Tip 6 & Tip 3 — Cascading Arm Kinetic Chain:
 *   Shoulder (opposes ipsilateral leg) -> Elbow (lags by elbowLagDeg) -> Wrist (lags by wristLagDeg)
 *   with strict anatomical ROM clamping so hands never twist or break.
 */
function solveBiomechArm(
  side: Side,
  ipsilateralLegPhase: number,
  params: GaitParams,
  clampEvents: LimitClampEvent[],
): SolvedArmOutput {
  const sideSign = side === 'left' ? 1 : -1;
  const tag = side === 'left' ? 'L' : 'R';
  const enforce = params.limits.enabled;

  // At ipsilateral heel strike (phase = 0, leg is FORWARD), the SAME-SIDE arm is BACKWARD!
  // Remember: negative X rotation swings arm FORWARD (+Z), positive X swings arm BACKWARD (-Z).
  // So at phase = 0, shoulderPitchDeg should be NEGATIVE (backward) -> use -cos(2*pi*u) as forward swing!
  const phi = TWO_PI * ipsilateralLegPhase;
  const elbowLagRad = params.elbowLagDeg * DEG_TO_RAD;
  const wristLagRad = params.wristLagDeg * DEG_TO_RAD;

  // Forward swing wave (+1 = forward, -1 = backward)
  const shoulderForwardWave = -Math.cos(phi);
  const elbowForwardWave = -Math.cos(phi - elbowLagRad);
  const wristForwardWave = -Math.cos(phi - wristLagRad);

  const shoulderPitchDeg = params.armSwingDeg * shoulderForwardWave;
  // Natural slight arm abduction away from hips + subtle inward cross-body arc on forward swing
  const shoulderRollDeg = sideSign * (7.5 + 2.5 * Math.max(0, -shoulderForwardWave));
  const shoulderYawDeg = sideSign * (-4.5 - 6.0 * Math.max(0, shoulderForwardWave));

  // Elbow bends deeper during forward swing and extends softly (never < min limit!) on backswing
  const elbowDynamicAmp = Math.min(26, params.armSwingDeg * 0.45);
  const rawElbowFlexDeg =
    params.elbowBaseFlexionDeg + elbowDynamicAmp * (0.5 + 0.5 * elbowForwardWave);
  const elbowFlexDeg = applyAnatomicalLimit(
    `${tag} Elbow`,
    'Flexion',
    rawElbowFlexDeg,
    params.limits.elbowFlexion,
    enforce,
    clampEvents,
  );

  // Subtle natural forearm pronation (palms face comfortably inward toward thighs)
  const rawForearmTwistDeg = sideSign * (-14 + 6 * elbowForwardWave);
  const forearmTwistDeg = applyAnatomicalLimit(
    `${tag} Forearm`,
    'Pronation',
    rawForearmTwistDeg,
    params.limits.forearmPronation,
    enforce,
    clampEvents,
  );

  // Wrist secondary follow-through with phase lag behind elbow, clamped cleanly inside ROM!
  const rawWristFlexDeg = params.wristFollowThroughDeg * wristForwardWave;
  const wristFlexDeg = applyAnatomicalLimit(
    `${tag} Wrist`,
    'Flexion',
    rawWristFlexDeg,
    params.limits.wristFlexion,
    enforce,
    clampEvents,
  );

  // Gentle ulnar/radial micro-deviation (clamped tightly to prevent broken hands!)
  const rawWristDevDeg = sideSign * (4.0 + 4.5 * Math.sin(phi - wristLagRad));
  const wristDevDeg = applyAnatomicalLimit(
    `${tag} Wrist`,
    'Deviation',
    rawWristDevDeg,
    params.limits.wristDeviation,
    enforce,
    clampEvents,
  );

  // Sign convention: negative X swings hanging arm forward (+Z)
  const shoulderRot = new THREE.Euler(
    -shoulderPitchDeg * DEG_TO_RAD,
    shoulderYawDeg * DEG_TO_RAD,
    shoulderRollDeg * DEG_TO_RAD,
    'YXZ',
  );
  const wristRot = new THREE.Euler(
    -wristFlexDeg * DEG_TO_RAD,
    0,
    wristDevDeg * DEG_TO_RAD,
    'YXZ',
  );

  return {
    shoulderRot,
    elbowFlexRad: elbowFlexDeg * DEG_TO_RAD,
    forearmTwistRad: forearmTwistDeg * DEG_TO_RAD,
    wristRot,
    shoulderPitchDeg,
    elbowFlexDeg,
    wristFlexDeg,
    wristDevDeg,
  };
}

/**
 * ============================================================================
 * NAIVE "BAD PROMPT" BASELINE (LEFT VIEWPORT COMPARISON)
 * Demonstrates the exact failure modes called out in the 7 tips:
 *  - No biomechanics research (wrong CoM phase, mismatched stride/cadence)
 *  - No anatomical limits (backward hyperextended elbows, broken twisted wrists, knee snap)
 *  - Pure ungrounded FK legs (massive foot sliding + floor clipping)
 *  - Zero pelvis-torso counter-rotation & unstabilized head bobbing
 *  - Zero arm follow-through lag (robotic synchronized limbs)
 *  - Non-periodic harmonic drift causing a visible loop snap at phase 0/1
 * ============================================================================
 */
function evaluateNaiveBadPromptPose(phase: number, params: GaitParams): EvaluatedPose {
  const clampEvents: LimitClampEvent[] = [];
  const { cycleDurationS, forwardSpeedMps } = computeCycleMetrics(params);
  const dims = RIG_DIMENSIONS;

  // Non-periodic frequency drift (1.09x) creates a real loop discontinuity seam at t=0 / t=1!
  const brokenTheta = TWO_PI * (phase * 1.09);

  // Wrong vertical bounce phase + exaggerated bobbing; rigid uncoupled pelvis/torso
  const pelvisY = dims.pelvisRestHeight - 0.015 + 0.055 * Math.sin(2 * brokenTheta);
  const pelvisPos = new THREE.Vector3(0, pelvisY, 0);
  const pelvisRot = new THREE.Euler(
    (params.torsoLeanDeg * 0.4 + 4.5 * Math.sin(2 * brokenTheta)) * DEG_TO_RAD,
    3.0 * Math.sin(brokenTheta) * DEG_TO_RAD, // weak uncoupled sway
    0,
    'YXZ',
  );
  const pelvisWorldQuat = new THREE.Quaternion().setFromEuler(pelvisRot);

  // Rigid locked spine/chest (zero counter-rotation!) and unstabilized bobbing head
  const spineRot = new THREE.Euler(0.05 * Math.sin(2 * brokenTheta), 0, 0, 'YXZ');
  const chestRot = new THREE.Euler(0.06 * Math.sin(2 * brokenTheta), 0, 0, 'YXZ');
  const neckRot = new THREE.Euler(0.07 * Math.sin(2 * brokenTheta), 0, 0, 'YXZ');
  const headRot = new THREE.Euler(0.08 * Math.cos(2 * brokenTheta), 0.04 * Math.sin(brokenTheta), 0, 'YXZ');

  // Ungrounded pure-FK legs with knee hyperextension snap & ground penetration
  const solveNaiveLeg = (side: Side, offset: number): SolvedLegOutput => {
    const sideSign = side === 'left' ? 1 : -1;
    const tag = side === 'left' ? 'L' : 'R';
    const u = wrap01(phase + offset);
    const phi = TWO_PI * (u * 1.09);

    const hipSwingDeg = 32 * Math.cos(phi);
    applyAnatomicalLimit(`${tag} Hip`, 'Flexion', hipSwingDeg, params.limits.hipFlexion, false, clampEvents);

    // Classic bad-AI knee snap: dips negative (-11 deg backward hyperextension!) and snaps quickly
    const rawKneeDeg = 18 + 30 * Math.sin(phi - 0.9) - 16 * Math.pow(Math.max(0, Math.cos(phi)), 4);
    applyAnatomicalLimit(`${tag} Knee`, 'Flexion', rawKneeDeg, params.limits.kneeFlexion, false, clampEvents);

    const hipRot = new THREE.Euler(-hipSwingDeg * DEG_TO_RAD, 0, 0, 'YXZ');
    const kneeFlexRad = rawKneeDeg * DEG_TO_RAD;
    const ankleRot = new THREE.Euler((12 * Math.sin(phi)) * DEG_TO_RAD, 0, 0, 'YXZ');

    const hipWorldPos = new THREE.Vector3(sideSign * dims.hipHalfWidth, -0.02, 0)
      .applyQuaternion(pelvisWorldQuat)
      .add(pelvisPos);
    const thighWorldQuat = pelvisWorldQuat.clone().multiply(new THREE.Quaternion().setFromEuler(hipRot));
    const kneeWorldPos = new THREE.Vector3(0, -dims.thighLength, 0)
      .applyQuaternion(thighWorldQuat)
      .add(hipWorldPos);
    const shinWorldQuat = thighWorldQuat
      .clone()
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), kneeFlexRad));
    const ankleWorldPos = new THREE.Vector3(0, -dims.shinLength, 0)
      .applyQuaternion(shinWorldQuat)
      .add(kneeWorldPos);

    const footWorldQuat = shinWorldQuat.clone().multiply(new THREE.Quaternion().setFromEuler(ankleRot));
    const heelWorld = new THREE.Vector3(0, -dims.ankleHeight, -dims.heelOffset)
      .applyQuaternion(footWorldQuat)
      .add(ankleWorldPos);
    const ballWorld = new THREE.Vector3(0, -dims.ankleHeight, dims.toeBallOffset)
      .applyQuaternion(footWorldQuat)
      .add(ankleWorldPos);
    const groundClearanceM = Math.min(heelWorld.y, ballWorld.y);

    const isStance = u <= params.dutyFactor;

    return {
      hipRot,
      kneeFlexRad,
      ankleRot,
      footState: {
        phase: u,
        isStance,
        ikWeight: 0,
        ankleWorldPos,
        contactWorldPos: new THREE.Vector3(ankleWorldPos.x, groundClearanceM, ankleWorldPos.z),
        heelWorldPos: heelWorld,
        ballWorldPos: ballWorld,
        kneeWorldPos,
        hipWorldPos,
        footPitchDeg: 12 * Math.sin(phi),
        groundClearanceM,
      },
    };
  };

  const leftLeg = solveNaiveLeg('left', 0);
  const rightLeg = solveNaiveLeg('right', 0.5);

  // Broken AI arms & hands: zero timing offset, backward elbow hyperextension, severely deviated wrists!
  const solveNaiveArm = (side: Side, offset: number): SolvedArmOutput => {
    const sideSign = side === 'left' ? 1 : -1;
    const tag = side === 'left' ? 'L' : 'R';
    const u = wrap01(phase + offset);
    const phi = TWO_PI * (u * 1.09);

    const wave = -Math.cos(phi); // Zero lag across shoulder, elbow, wrist!
    const shoulderPitchDeg = (params.armSwingDeg + 8) * wave;

    // Hyperextends backwards to -16 deg during backswing!
    const elbowFlexDeg = 8 + 24 * wave;
    applyAnatomicalLimit(`${tag} Elbow`, 'Flexion', elbowFlexDeg, params.limits.elbowFlexion, false, clampEvents);

    // Twisted forearm & broken over-deviated wrists ("weak setup = broken hands")
    const forearmTwistDeg = sideSign * (95 * Math.sin(phi));
    applyAnatomicalLimit(
      `${tag} Forearm`,
      'Pronation',
      forearmTwistDeg,
      params.limits.forearmPronation,
      false,
      clampEvents,
    );

    const wristFlexDeg = 78 * wave;
    applyAnatomicalLimit(`${tag} Wrist`, 'Flexion', wristFlexDeg, params.limits.wristFlexion, false, clampEvents);

    const wristDevDeg = sideSign * (48 * Math.cos(phi * 1.5));
    applyAnatomicalLimit(`${tag} Wrist`, 'Deviation', wristDevDeg, params.limits.wristDeviation, false, clampEvents);

    return {
      shoulderRot: new THREE.Euler(-shoulderPitchDeg * DEG_TO_RAD, 0, sideSign * 0.06, 'YXZ'),
      elbowFlexRad: elbowFlexDeg * DEG_TO_RAD,
      forearmTwistRad: forearmTwistDeg * DEG_TO_RAD,
      wristRot: new THREE.Euler(-wristFlexDeg * DEG_TO_RAD, sideSign * 0.35 * Math.sin(phi), wristDevDeg * DEG_TO_RAD, 'YXZ'),
      shoulderPitchDeg,
      elbowFlexDeg,
      wristFlexDeg,
      wristDevDeg,
    };
  };

  const leftArm = solveNaiveArm('left', 0);
  const rightArm = solveNaiveArm('right', 0.5);

  return {
    phase,
    mode: 'naive',
    forwardSpeedMps,
    cycleDurationS,
    pelvisPos,
    pelvisRot,
    spineRot,
    chestRot,
    neckRot,
    headRot,
    leftFoot: leftLeg.footState,
    rightFoot: rightLeg.footState,
    leftHipRot: leftLeg.hipRot,
    leftKneeFlexRad: leftLeg.kneeFlexRad,
    leftAnkleRot: leftLeg.ankleRot,
    rightHipRot: rightLeg.hipRot,
    rightKneeFlexRad: rightLeg.kneeFlexRad,
    rightAnkleRot: rightLeg.ankleRot,
    leftShoulderRot: leftArm.shoulderRot,
    leftElbowFlexRad: leftArm.elbowFlexRad,
    leftForearmTwistRad: leftArm.forearmTwistRad,
    leftWristRot: leftArm.wristRot,
    rightShoulderRot: rightArm.shoulderRot,
    rightElbowFlexRad: rightArm.elbowFlexRad,
    rightForearmTwistRad: rightArm.forearmTwistRad,
    rightWristRot: rightArm.wristRot,
    handCurl: 0.04, // Stiff flat paddle hands
    fingerSplay: 0.32,
    clampEvents,
    armPhaseTelemetry: {
      leftShoulderDeg: leftArm.shoulderPitchDeg,
      leftElbowDeg: leftArm.elbowFlexDeg,
      leftWristFlexDeg: leftArm.wristFlexDeg,
      leftWristDevDeg: leftArm.wristDevDeg,
    },
  };
}
