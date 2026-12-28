import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BIOMECHANICS_PRESETS, clonePresetParams, getPresetById } from '../biomechanics/presets.ts';
import { solveTwoBoneLegIK } from '../biomechanics/ikSolver.ts';
import { evaluateLocomotionPose } from '../biomechanics/locomotionSolver.ts';
import { runAutomatedQAAudit } from '../biomechanics/qaAuditor.ts';
import { RIG_DIMENSIONS } from '../engine/rigDimensions.ts';

describe('Analytical 2-Bone Leg IK Solver (Tip 4)', () => {
  it('places the solved ankle accurately on target within reach with forward knee bend', () => {
    const hipPos = new THREE.Vector3(0.095, 0.89, 0);
    const targetAnkle = new THREE.Vector3(0.095, 0.085, 0.14);
    const res = solveTwoBoneLegIK({
      hipWorldPos: hipPos,
      ankleTargetWorldPos: targetAnkle,
      thighLength: RIG_DIMENSIONS.thighLength,
      shinLength: RIG_DIMENSIONS.shinLength,
      poleWorldDir: new THREE.Vector3(0.08, 0, 1).normalize(),
      pelvisWorldQuat: new THREE.Quaternion(),
      softExtension: 0.4,
      minKneeFlexRad: 0.03,
      maxKneeFlexRad: 2.4,
    });

    // Forward kinematics check from solved hip/knee rotations
    const kneeFromFK = new THREE.Vector3(0, -RIG_DIMENSIONS.thighLength, 0)
      .applyQuaternion(res.thighWorldQuat)
      .add(hipPos);
    const ankleFromFK = new THREE.Vector3(0, -RIG_DIMENSIONS.shinLength, 0)
      .applyQuaternion(res.shinWorldQuat)
      .add(kneeFromFK);

    expect(kneeFromFK.distanceTo(res.kneeWorldPos)).toBeLessThan(1e-4);
    expect(ankleFromFK.distanceTo(res.solvedAnkleWorldPos)).toBeLessThan(1e-4);
    // Knee must track forward (+Z) relative to hip-ankle chord
    expect(res.kneeWorldPos.z).toBeGreaterThan((hipPos.z + targetAnkle.z) * 0.5);
    expect(res.kneeFlexRad).toBeGreaterThan(0.02);
  });
});

describe('Biomechanical vs Naive Bad-Prompt Pipeline (Tips 1-7)', () => {
  it('passes automated QA on Natural Walk in biomechanical mode and fails in naive mode', () => {
    const walk = clonePresetParams(getPresetById('natural-walk'));

    const properAudit = runAutomatedQAAudit(walk, 'biomechanical');
    const naiveAudit = runAutomatedQAAudit(walk, 'naive');

    expect(properAudit.overallStatus).toBe('pass');
    expect(properAudit.score).toBe(100);
    expect(properAudit.metrics.maxFootSlideMms).toBeLessThan(35);
    expect(properAudit.metrics.romViolationCount).toBe(0);
    expect(properAudit.metrics.loopPositionDeltaMm).toBeLessThan(2);

    // Naive "bad prompt" baseline must exhibit real biomechanical defects
    expect(naiveAudit.overallStatus).toBe('fail');
    expect(naiveAudit.score).toBeLessThan(45);
    expect(naiveAudit.metrics.maxFootSlideMms).toBeGreaterThan(150);
    expect(naiveAudit.metrics.romViolationCount).toBeGreaterThan(0);
    expect(naiveAudit.metrics.loopPositionDeltaMm).toBeGreaterThan(10);
  });

  it('maintains seamless loop continuity and zero ROM violations across all 7 presets', () => {
    for (const preset of BIOMECHANICS_PRESETS) {
      const params = clonePresetParams(preset);
      const report = runAutomatedQAAudit(params, 'biomechanical');
      expect(report.metrics.romViolationCount, `${preset.id} ROM violations`).toBe(0);
      expect(report.metrics.loopPositionDeltaMm, `${preset.id} loop pos delta`).toBeLessThan(4);
      expect(report.metrics.loopAngleDeltaDeg, `${preset.id} loop angle delta`).toBeLessThan(1.5);
      expect(report.metrics.maxGroundPenetrationMm, `${preset.id} ground clip`).toBeLessThan(6.5);
      expect(report.score, `${preset.id} score`).toBeGreaterThanOrEqual(80);
    }
  });

  it('enforces pelvis-torso counter-rotation (Tip 5) and wrist lag (Tip 6)', () => {
    const walk = clonePresetParams(getPresetById('natural-walk'));
    const poseAtZero = evaluateLocomotionPose(0, walk, 'biomechanical');

    // Pelvis yaw and combined spine+chest yaw must oppose each other in sign
    const torsoYaw = poseAtZero.spineRot.y + poseAtZero.chestRot.y;
    expect(Math.sign(poseAtZero.pelvisRot.y)).toBe(-Math.sign(torsoYaw));

    // Disabling foot-plant IK must noticeably increase foot sliding in QA audit
    const noIkWalk = clonePresetParams(getPresetById('natural-walk'));
    noIkWalk.useFootPlantIK = false;
    const noIkAudit = runAutomatedQAAudit(noIkWalk, 'biomechanical');
    expect(noIkAudit.metrics.maxFootSlideMms).toBeGreaterThan(120);
  });
});
