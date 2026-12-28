import * as THREE from 'three';
import { evaluateLocomotionPose } from './locomotionSolver.ts';
import { RAD_TO_DEG } from './limits.ts';
import type {
  EvaluatedPose,
  GaitParams,
  QAAuditReport,
  QACheckResult,
  QAStatus,
  SolverMode,
} from './types.ts';

const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();

function eulerAngularDistanceDeg(a: THREE.Euler, b: THREE.Euler): number {
  _qA.setFromEuler(a);
  _qB.setFromEuler(b);
  return _qA.angleTo(_qB) * RAD_TO_DEG;
}

/**
 * Tip 7 — Automated Biomechanical QA & Diagnostics Engine
 * Samples a full locomotion cycle and verifies:
 *  1. Foot sliding velocity during stance ground contact (mm/s)
 *  2. Joint snapping / angular velocity spikes across limbs (deg/s)
 *  3. Anatomical ROM limit compliance (elbows, wrists, knees, ankles, spine)
 *  4. Animation loop continuity (C0 & C1 seam delta between t = 0 and t = 1)
 *  5. Ground penetration (sole/heel/toe clipping beneath y = 0)
 */
export function runAutomatedQAAudit(
  params: GaitParams,
  mode: SolverMode = 'biomechanical',
  sampleCount = 72,
): QAAuditReport {
  const poses: EvaluatedPose[] = [];
  for (let i = 0; i < sampleCount; i++) {
    poses.push(evaluateLocomotionPose(i / sampleCount, params, mode));
  }
  const endPose = evaluateLocomotionPose(1.0 - 1e-6, params, mode);
  const dt = poses[0].cycleDurationS / sampleCount;
  const speed = poses[0].forwardSpeedMps;

  // -------------------------------------------------------------------------
  // 1) Foot Sliding Audit (world-space horizontal velocity during mid-stance)
  // -------------------------------------------------------------------------
  let maxFootSlideMms = 0;
  let slideSqSum = 0;
  let slideSamples = 0;
  let worstSlidePhase: number | null = null;

  for (let i = 0; i < sampleCount; i++) {
    const curr = poses[i];
    const next = poses[(i + 1) % sampleCount];

    const checkFoot = (
      fCurr: EvaluatedPose['leftFoot'],
      fNext: EvaluatedPose['leftFoot'],
      phase: number,
    ) => {
      // Evaluate core stance contact window where foot is planted on the ground
      const inCoreStance =
        fCurr.isStance &&
        fNext.isStance &&
        fCurr.phase > 0.05 &&
        fCurr.phase < params.dutyFactor - 0.05 &&
        fCurr.groundClearanceM < 0.025;
      if (!inCoreStance) return;

      // Measure horizontal world velocity of the SAME grounded landmark (heel vs ball) across dt
      const useHeel = fCurr.heelWorldPos.y <= fCurr.ballWorldPos.y;
      const pCurr = useHeel ? fCurr.heelWorldPos : fCurr.ballWorldPos;
      const pNext = useHeel ? fNext.heelWorldPos : fNext.ballWorldPos;

      // In world space, ground advances by +speed * dt relative to treadmill frame
      const worldDx = pNext.x - pCurr.x;
      const worldDz = pNext.z - pCurr.z + speed * dt;
      const slideVelMms = (Math.hypot(worldDx, worldDz) / dt) * 1000;

      slideSqSum += slideVelMms * slideVelMms;
      slideSamples++;
      if (slideVelMms > maxFootSlideMms) {
        maxFootSlideMms = slideVelMms;
        worstSlidePhase = phase;
      }
    };

    checkFoot(curr.leftFoot, next.leftFoot, curr.phase);
    checkFoot(curr.rightFoot, next.rightFoot, curr.phase);
  }
  const rmsFootSlideMms = slideSamples > 0 ? Math.sqrt(slideSqSum / slideSamples) : 0;

  // -------------------------------------------------------------------------
  // 2) Joint Snapping / Angular Velocity Spike Audit
  // -------------------------------------------------------------------------
  let maxJointSnapDegPerSec = 0;
  let worstSnapJoint = 'None';
  let worstSnapPhase: number | null = null;

  const jointsToTrack: Array<{
    name: string;
    angleDelta: (a: EvaluatedPose, b: EvaluatedPose) => number;
  }> = [
    { name: 'L Hip', angleDelta: (a, b) => eulerAngularDistanceDeg(a.leftHipRot, b.leftHipRot) },
    { name: 'R Hip', angleDelta: (a, b) => eulerAngularDistanceDeg(a.rightHipRot, b.rightHipRot) },
    { name: 'L Knee', angleDelta: (a, b) => Math.abs(a.leftKneeFlexRad - b.leftKneeFlexRad) * RAD_TO_DEG },
    { name: 'R Knee', angleDelta: (a, b) => Math.abs(a.rightKneeFlexRad - b.rightKneeFlexRad) * RAD_TO_DEG },
    { name: 'L Elbow', angleDelta: (a, b) => Math.abs(a.leftElbowFlexRad - b.leftElbowFlexRad) * RAD_TO_DEG },
    { name: 'R Elbow', angleDelta: (a, b) => Math.abs(a.rightElbowFlexRad - b.rightElbowFlexRad) * RAD_TO_DEG },
    { name: 'L Wrist', angleDelta: (a, b) => eulerAngularDistanceDeg(a.leftWristRot, b.leftWristRot) },
    { name: 'R Wrist', angleDelta: (a, b) => eulerAngularDistanceDeg(a.rightWristRot, b.rightWristRot) },
  ];

  // Track angular velocity AND angular jerk spikes across frames (including loop boundary!)
  for (let i = 0; i < sampleCount; i++) {
    const prev = poses[(i - 1 + sampleCount) % sampleCount];
    const curr = poses[i];
    const next = poses[(i + 1) % sampleCount];

    for (const j of jointsToTrack) {
      const velCurr = j.angleDelta(curr, next) / dt;
      const velPrev = j.angleDelta(prev, curr) / dt;
      // Scale threshold mildly by cadence so fast sprints don't false-positive on normal high-speed swing
      const cadenceNorm = 112 / Math.max(80, params.cadenceSpm);
      const effectiveSnap = Math.max(velCurr, Math.abs(velCurr - velPrev) * 1.4) * cadenceNorm;

      if (effectiveSnap > maxJointSnapDegPerSec) {
        maxJointSnapDegPerSec = effectiveSnap;
        worstSnapJoint = j.name;
        worstSnapPhase = curr.phase;
      }
    }
  }

  // -------------------------------------------------------------------------
  // 3) Anatomical Limit Compliance Audit (Tip 3 verification)
  // -------------------------------------------------------------------------
  let romViolationCount = 0;
  let worstExcessDeg = 0;
  let worstRomViolation = 'All joints within physiological ROM';
  let worstRomPhase: number | null = null;

  for (const p of poses) {
    for (const ev of p.clampEvents) {
      // Violation = the ACTUAL applied (clampedDeg) angle is still outside anatomical limits
      const actualOut = ev.clampedDeg < ev.minDeg - 0.1 || ev.clampedDeg > ev.maxDeg + 0.1;
      if (actualOut) {
        romViolationCount++;
        const excess = Math.max(ev.minDeg - ev.clampedDeg, ev.clampedDeg - ev.maxDeg);
        if (excess > worstExcessDeg) {
          worstExcessDeg = excess;
          worstRomViolation = `${ev.joint} ${ev.axis}: ${ev.clampedDeg.toFixed(1)}° (limit ${ev.minDeg}°..${ev.maxDeg}°)`;
          worstRomPhase = p.phase;
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // 4) Animation Loop Continuity Audit (frame 0 vs frame 1.0 seam)
  // -------------------------------------------------------------------------
  const startPose = poses[0];
  const loopPositionDeltaMm =
    Math.max(
      startPose.pelvisPos.distanceTo(endPose.pelvisPos),
      startPose.leftFoot.ankleWorldPos.distanceTo(endPose.leftFoot.ankleWorldPos),
      startPose.rightFoot.ankleWorldPos.distanceTo(endPose.rightFoot.ankleWorldPos),
    ) * 1000;

  const loopAngleDeltaDeg = Math.max(
    eulerAngularDistanceDeg(startPose.pelvisRot, endPose.pelvisRot),
    eulerAngularDistanceDeg(startPose.leftHipRot, endPose.leftHipRot),
    eulerAngularDistanceDeg(startPose.rightHipRot, endPose.rightHipRot),
    eulerAngularDistanceDeg(startPose.leftShoulderRot, endPose.leftShoulderRot),
    eulerAngularDistanceDeg(startPose.leftWristRot, endPose.leftWristRot),
    Math.abs(startPose.leftKneeFlexRad - endPose.leftKneeFlexRad) * RAD_TO_DEG,
  );

  // -------------------------------------------------------------------------
  // 5) Ground Penetration Audit (sole dipping below y = 0)
  // -------------------------------------------------------------------------
  let maxGroundPenetrationMm = 0;
  let worstPenPhase: number | null = null;
  for (const p of poses) {
    const minClear = Math.min(p.leftFoot.groundClearanceM, p.rightFoot.groundClearanceM);
    if (minClear < 0) {
      const penMm = -minClear * 1000;
      if (penMm > maxGroundPenetrationMm) {
        maxGroundPenetrationMm = penMm;
        worstPenPhase = p.phase;
      }
    }
  }

  // -------------------------------------------------------------------------
  // Build Structured Check Cards & Timeline Flags
  // -------------------------------------------------------------------------
  const footSlideStatus: QAStatus =
    maxFootSlideMms <= 35 ? 'pass' : maxFootSlideMms <= 120 ? 'warn' : 'fail';
  const jointSnapStatus: QAStatus =
    maxJointSnapDegPerSec <= 520 ? 'pass' : maxJointSnapDegPerSec <= 860 ? 'warn' : 'fail';
  const romStatus: QAStatus =
    romViolationCount === 0 ? 'pass' : worstExcessDeg <= 8 ? 'warn' : 'fail';
  const loopStatus: QAStatus =
    loopPositionDeltaMm <= 4.0 && loopAngleDeltaDeg <= 1.5
      ? 'pass'
      : loopPositionDeltaMm <= 18.0 && loopAngleDeltaDeg <= 6.0
        ? 'warn'
        : 'fail';
  const groundStatus: QAStatus =
    maxGroundPenetrationMm <= 6.0 ? 'pass' : maxGroundPenetrationMm <= 18.0 ? 'warn' : 'fail';

  const checks: QACheckResult[] = [
    {
      id: 'foot-slide',
      title: 'Foot Sliding (Stance Lock)',
      status: footSlideStatus,
      valueLabel: `${maxFootSlideMms.toFixed(1)} mm/s`,
      thresholdLabel: '≤ 35 mm/s',
      detail:
        footSlideStatus === 'pass'
          ? `RMS stance slip ${rmsFootSlideMms.toFixed(1)} mm/s — foot contact locked to ground plane.`
          : `Peak stance slip ${maxFootSlideMms.toFixed(0)} mm/s (RMS ${rmsFootSlideMms.toFixed(0)} mm/s) — enable Foot-Plant IK or lower stride.`,
      worstPhase: footSlideStatus === 'pass' ? null : worstSlidePhase,
    },
    {
      id: 'joint-snap',
      title: 'Joint Snapping & Jerk',
      status: jointSnapStatus,
      valueLabel: `${maxJointSnapDegPerSec.toFixed(0)} °/s`,
      thresholdLabel: '≤ 520 °/s',
      detail:
        jointSnapStatus === 'pass'
          ? `Smooth angular transitions across all chains (peak ${worstSnapJoint}).`
          : `Velocity spike on ${worstSnapJoint} (${maxJointSnapDegPerSec.toFixed(0)} °/s) — increase IK soft-knee damping or fix seam.`,
      worstPhase: jointSnapStatus === 'pass' ? null : worstSnapPhase,
    },
    {
      id: 'anatomical-limits',
      title: 'Anatomical ROM Compliance',
      status: romStatus,
      valueLabel: romViolationCount === 0 ? '0 violations' : `${romViolationCount} breaches`,
      thresholdLabel: '0 breaches',
      detail: worstRomViolation,
      worstPhase: romStatus === 'pass' ? null : worstRomPhase,
    },
    {
      id: 'loop-continuity',
      title: 'Loop Seam Continuity',
      status: loopStatus,
      valueLabel: `${loopPositionDeltaMm.toFixed(1)} mm / ${loopAngleDeltaDeg.toFixed(1)}°`,
      thresholdLabel: '≤ 4 mm / 1.5°',
      detail:
        loopStatus === 'pass'
          ? 'Exact periodic C0/C1 continuity between frame 0% and 100%.'
          : `Visible loop hitch at cycle wrap (${loopPositionDeltaMm.toFixed(1)} mm, ${loopAngleDeltaDeg.toFixed(1)}° jump).`,
      worstPhase: loopStatus === 'pass' ? null : 0.99,
    },
    {
      id: 'ground-penetration',
      title: 'Ground Plane Clearance',
      status: groundStatus,
      valueLabel: maxGroundPenetrationMm < 0.5 ? '0.0 mm' : `-${maxGroundPenetrationMm.toFixed(1)} mm`,
      thresholdLabel: '≤ 6 mm clip',
      detail:
        groundStatus === 'pass'
          ? 'Heel and toe ball clear the y = 0 studio plane cleanly.'
          : `Foot mesh dips ${maxGroundPenetrationMm.toFixed(1)} mm beneath y = 0 ground plane.`,
      worstPhase: groundStatus === 'pass' ? null : worstPenPhase,
    },
  ];

  const timelineFlags: QAAuditReport['timelineFlags'] = [];
  for (const c of checks) {
    if (c.status !== 'pass' && c.worstPhase !== null) {
      timelineFlags.push({
        phase: c.worstPhase,
        severity: c.status,
        checkId: c.id,
        label: `${c.title}: ${c.valueLabel}`,
      });
    }
  }

  const penalty = checks.reduce(
    (sum, c) => sum + (c.status === 'fail' ? 20 : c.status === 'warn' ? 9 : 0),
    0,
  );
  const score = Math.max(0, 100 - penalty);
  const overallStatus: QAStatus = checks.some((c) => c.status === 'fail')
    ? 'fail'
    : checks.some((c) => c.status === 'warn')
      ? 'warn'
      : 'pass';

  return {
    mode,
    overallStatus,
    score,
    sampleCount,
    checks,
    timelineFlags,
    metrics: {
      maxFootSlideMms,
      rmsFootSlideMms,
      maxJointSnapDegPerSec,
      worstSnapJoint,
      romViolationCount,
      worstRomViolation,
      loopPositionDeltaMm,
      loopAngleDeltaDeg,
      maxGroundPenetrationMm,
    },
  };
}
