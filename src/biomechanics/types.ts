import * as THREE from 'three';

export type SolverMode = 'biomechanical' | 'naive';

export type Side = 'left' | 'right';

export type GaitPresetId =
  | 'natural-walk'
  | 'power-walk'
  | 'athletic-jog'
  | 'sprint'
  | 'stealth-crouch'
  | 'heavy-limp'
  | 'swagger-strut';

export interface AngleLimitDeg {
  min: number;
  max: number;
}

/**
 * Tip 3 — Physiological Range-of-Motion (ROM) limits in degrees.
 * Prevents broken hands, hyperextended elbows/knees, and gimbal pops.
 */
export interface AnatomicalLimits {
  enabled: boolean;
  elbowFlexion: AngleLimitDeg; // 0° (straight) to 145° (flexed); < 0° is hyperextension
  wristFlexion: AngleLimitDeg; // -70° (extension) to +75° (flexion)
  wristDeviation: AngleLimitDeg; // -20° (radial) to +35° (ulnar)
  forearmPronation: AngleLimitDeg; // -80° to +85°
  kneeFlexion: AngleLimitDeg; // 0° to 140°; < 0° is backward knee snap
  anklePitch: AngleLimitDeg; // -25° (dorsiflexion) to +45° (plantarflexion)
  hipFlexion: AngleLimitDeg; // -28° (extension) to +118° (flexion)
  spineYaw: AngleLimitDeg; // -35° to +35°
  neckYaw: AngleLimitDeg; // -65° to +65°
}

/**
 * Tips 2, 4, 5, 6 — Complete locomotion parameter set.
 */
export interface GaitParams {
  // Tip 2: Gait parameters
  cadenceSpm: number; // Steps per minute (60 - 220)
  strideLengthM: number; // Full gait cycle stride length in meters (0.5 - 3.4)
  torsoLeanDeg: number; // Forward sagittal lean in degrees (-6 to +28)
  dutyFactor: number; // Stance fraction of cycle (0.24 sprint .. 0.66 walk)
  verticalBounceCm: number; // Peak-to-peak CoM vertical excursion (cm)
  stepWidthCm: number; // Lateral foot separation (cm)
  footClearanceCm: number; // Peak swing foot lift above floor (cm)
  pelvisHeightOffsetCm: number; // Crouch / posture height offset (-22 to +3 cm)
  asymmetry: number; // 0 = symmetric; >0 introduces limp/stance asymmetry

  // Tip 4: IK/FK leg architecture
  useFootPlantIK: boolean; // True = analytical 2-bone IK during stance, hip-driven FK in swing
  ikSoftExtension: number; // 0..1 knee-pop softening near full leg extension

  // Tip 5: Pelvis-torso counter-rotation & head stabilization
  pelvisYawDeg: number; // Pelvis axial twist amplitude (deg)
  pelvisObliquityDeg: number; // Hip drop / Trendelenburg roll (deg)
  pelvisSwayCm: number; // Lateral CoM shift over stance leg (cm)
  torsoCounterRotationRatio: number; // 0..1.4 ratio of thoracic yaw opposing pelvis yaw
  headStabilizationGain: number; // 0..1 vestibulo-ocular stabilization counteracting torso motion

  // Tip 6: Arm kinetic chain timing offsets
  armSwingDeg: number; // Shoulder sagittal swing amplitude (deg)
  elbowBaseFlexionDeg: number; // Baseline elbow bend during locomotion (deg)
  elbowLagDeg: number; // Phase lag of elbow behind shoulder (deg)
  wristLagDeg: number; // Phase lag of wrist behind shoulder (deg)
  wristFollowThroughDeg: number; // Wrist secondary oscillation amplitude (deg)
  handCurl: number; // 0 = rigid flat paddle, 1 = relaxed natural finger curl

  // Tip 3: Limits
  limits: AnatomicalLimits;
}

/**
 * Tip 1 — Biomechanics Research Brief attached to each movement preset.
 */
export interface BiomechanicsPreset {
  id: GaitPresetId;
  name: string;
  category: 'Walk' | 'Run' | 'Stylized / Clinical';
  summary: string;
  biomechanicsBrief: {
    mechanicsModel: string;
    gaitPhases: string;
    spinalCoupling: string;
    armChainNotes: string;
    typicalFailureMode: string;
  };
  params: GaitParams;
}

export interface JointEulerDeg {
  x: number;
  y: number;
  z: number;
}

export interface FootState {
  phase: number; // Local foot cycle phase [0, 1)
  isStance: boolean;
  ikWeight: number; // 1 = locked to ground via IK, 0 = pure hip-driven FK swing
  ankleWorldPos: THREE.Vector3;
  contactWorldPos: THREE.Vector3; // Active foot contact point in treadmill space
  heelWorldPos: THREE.Vector3;
  ballWorldPos: THREE.Vector3;
  kneeWorldPos: THREE.Vector3;
  hipWorldPos: THREE.Vector3;
  footPitchDeg: number; // World sagittal foot pitch (heel strike -> flat -> toe-off)
  groundClearanceM: number; // Minimum sole height above y = 0
}

export interface LimitClampEvent {
  joint: string;
  axis: string;
  rawDeg: number;
  clampedDeg: number;
  minDeg: number;
  maxDeg: number;
  exceeded: boolean;
}

/**
 * Evaluated full-body skeletal pose at a given normalized cycle phase t in [0, 1).
 */
export interface EvaluatedPose {
  phase: number; // Normalized cycle phase [0, 1)
  mode: SolverMode;
  forwardSpeedMps: number;
  cycleDurationS: number;

  // Root (pelvis) transform in treadmill frame (ground moves backward at -v)
  pelvisPos: THREE.Vector3;
  pelvisRot: THREE.Euler; // YXZ

  // Upper body local rotations (YXZ)
  spineRot: THREE.Euler;
  chestRot: THREE.Euler;
  neckRot: THREE.Euler;
  headRot: THREE.Euler;

  // Legs (world/local orientations + IK/FK telemetry)
  leftFoot: FootState;
  rightFoot: FootState;

  // Local bone rotations for legs (hip relative to pelvis, knee relative to thigh, ankle relative to shin)
  leftHipRot: THREE.Euler;
  leftKneeFlexRad: number;
  leftAnkleRot: THREE.Euler;
  rightHipRot: THREE.Euler;
  rightKneeFlexRad: number;
  rightAnkleRot: THREE.Euler;

  // Arms local rotations (shoulder relative to chest, elbow relative to upper arm, wrist relative to forearm)
  leftShoulderRot: THREE.Euler;
  leftElbowFlexRad: number;
  leftForearmTwistRad: number;
  leftWristRot: THREE.Euler;
  rightShoulderRot: THREE.Euler;
  rightElbowFlexRad: number;
  rightForearmTwistRad: number;
  rightWristRot: THREE.Euler;

  handCurl: number;
  fingerSplay: number;

  // Live telemetry for UI charts & ROM gauges
  clampEvents: LimitClampEvent[];
  armPhaseTelemetry: {
    leftShoulderDeg: number;
    leftElbowDeg: number;
    leftWristFlexDeg: number;
    leftWristDevDeg: number;
  };
}

export type QAStatus = 'pass' | 'warn' | 'fail';

export interface QACheckResult {
  id: 'foot-slide' | 'joint-snap' | 'anatomical-limits' | 'loop-continuity' | 'ground-penetration';
  title: string;
  status: QAStatus;
  valueLabel: string;
  thresholdLabel: string;
  detail: string;
  worstPhase: number | null; // Cycle phase [0, 1) where worst issue occurred
}

export interface QAAuditReport {
  mode: SolverMode;
  overallStatus: QAStatus;
  score: number; // 0 - 100
  sampleCount: number;
  checks: QACheckResult[];
  timelineFlags: Array<{
    phase: number;
    severity: 'warn' | 'fail';
    checkId: QACheckResult['id'];
    label: string;
  }>;
  metrics: {
    maxFootSlideMms: number;
    rmsFootSlideMms: number;
    maxJointSnapDegPerSec: number;
    worstSnapJoint: string;
    romViolationCount: number;
    worstRomViolation: string;
    loopPositionDeltaMm: number;
    loopAngleDeltaDeg: number;
    maxGroundPenetrationMm: number;
  };
}
