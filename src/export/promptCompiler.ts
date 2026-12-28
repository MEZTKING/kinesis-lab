import { computeCycleMetrics } from '../biomechanics/locomotionSolver.ts';
import type { BiomechanicsPreset, GaitParams, QAAuditReport } from '../biomechanics/types.ts';
import type { TechniqueDefinition } from '../hub/types.ts';
import { CATEGORY_LABELS } from '../hub/builtinTechniques.ts';

export type TargetPlatform = 'threejs' | 'blender' | 'unity-unreal' | 'generic-ai';

/**
 * Compiles the active Hub Technique (e.g., CheshireMew/character-3d, 7-Tip Biomechanical
 * Locomotion, or any user-added custom technique) together with calibrated locomotion
 * parameters and QA gates into a copy-ready AI Specification Prompt.
 */
export function compileBiomechanicalAIPrompt(
  preset: BiomechanicsPreset,
  params: GaitParams,
  audit: QAAuditReport,
  platform: TargetPlatform = 'generic-ai',
  activeTechnique?: TechniqueDefinition,
): string {
  const { cycleDurationS, forwardSpeedMps, isRunningGait } = computeCycleMetrics(params);
  const lim = params.limits;

  const platformLine: Record<TargetPlatform, string> = {
    'generic-ai': 'Target Output: Engine-agnostic 3D character modeling & skeletal animation pipeline.',
    threejs: 'Target Output: TypeScript + Three.js AnimationClip (QuaternionKeyframeTrack + VectorKeyframeTrack, Y-up, +Z forward).',
    blender: 'Target Output: Blender 4.x Python (bpy) editable character project, bone LIMIT_ROTATION constraints, Foot IK pole targets, and cyclic F-curves.',
    'unity-unreal': 'Target Output: Humanoid Rig / Control Rig locomotion graph (Unity Humanoid Avatar or Unreal Control Rig).',
  };

  const is3DOrAnimationCategory =
    !activeTechnique ||
    activeTechnique.category === 'character-modeling' ||
    activeTechnique.category === 'animation' ||
    activeTechnique.category === 'ai-skills-mcp' ||
    activeTechnique.category === 'mesh-refinement' ||
    activeTechnique.category === 'rigging-topology';

  const techniqueHeader = is3DOrAnimationCategory
    ? `## ACTIVE MODELING / WORKFLOW TECHNIQUE — ${activeTechnique?.name.toUpperCase()}`
    : `## ACTIVE ${CATEGORY_LABELS[activeTechnique.category].toUpperCase()} PLAYBOOK — ${activeTechnique.name.toUpperCase()}`;

  const techniqueSection =
    activeTechnique && activeTechnique.id !== 'biomech-7-tip-locomotion'
      ? `${techniqueHeader}
- Discipline: ${CATEGORY_LABELS[activeTechnique.category]}
- Source: ${activeTechnique.sourceLabel}${activeTechnique.sourceUrl ? ` (${activeTechnique.sourceUrl})` : ''}${
          activeTechnique.installCommand ? `\n- Skill / Tool Install: \`${activeTechnique.installCommand}\`` : ''
        }
- Overview: ${activeTechnique.summary}

### Core Craft & Anti-Slop Principles
${activeTechnique.principles.map((p, idx) => `${idx + 1}. ${p}`).join('\n')}

### Ordered Production Stages
${activeTechnique.stages
  .map((s) => `- **${s.title}**: ${s.action} _(Pass gate: ${s.passCriteria})_`)
  .join('\n')}

### Mandatory QA Acceptance Gates
${activeTechnique.qaChecklist.map((q) => `- [ ] ${q}`).join('\n')}

---

`
      : '';

  const docTitle = is3DOrAnimationCategory
    ? '# KINESIS LAB — 3D CHARACTER & BIOMECHANICAL ANIMATION SPECIFICATION'
    : `# KINESIS LAB — ${CATEGORY_LABELS[activeTechnique.category].toUpperCase()} & STUDIO SPECIFICATION`;

  return `${docTitle}
${platformLine[platform]}
${techniqueSection}## BIOMECHANICAL LOCOMOTION SPECIFICATION — ${preset.name.toUpperCase()}
Do NOT generate naive unconstrained FK sine waves. Implement all 7 biomechanical constraints below before writing keyframes:

### 1. Locomotion Biomechanics Research Brief
- Mechanics Model: ${preset.biomechanicsBrief.mechanicsModel}
- Gait Phase Schedule: ${preset.biomechanicsBrief.gaitPhases}
- Spinal Coupling: ${preset.biomechanicsBrief.spinalCoupling}
- Upper-Body Kinetic Chain: ${preset.biomechanicsBrief.armChainNotes}

### 2. Calibrated Gait Parameters
- Gait Class: ${isRunningGait ? 'Spring-Mass Running Gait (Flight Phase Active)' : 'Inverted-Pendulum Walking Gait (Double Support Active)'}
- Cadence: ${params.cadenceSpm.toFixed(0)} steps/min (Full cycle T = ${cycleDurationS.toFixed(3)} s)
- Stride Length: ${params.strideLengthM.toFixed(2)} m (Forward speed v = ${forwardSpeedMps.toFixed(2)} m/s / ${(forwardSpeedMps * 3.6).toFixed(1)} km/h)
- Stance Duty Factor: ${(params.dutyFactor * 100).toFixed(0)}% stance / ${((1 - params.dutyFactor) * 100).toFixed(0)}% swing
- Torso Forward Lean: ${params.torsoLeanDeg.toFixed(1)}°
- Vertical CoM Excursion: ${params.verticalBounceCm.toFixed(1)} cm (pelvis offset ${params.pelvisHeightOffsetCm.toFixed(1)} cm)
- Step Width (Base of Support): ${params.stepWidthCm.toFixed(1)} cm | Swing Foot Clearance: ${params.footClearanceCm.toFixed(1)} cm

### 3. Strict Anatomical Joint Limits (Hard ROM Clamps)
Apply physiological Range-of-Motion limits BEFORE baking keyframes to prevent broken hands & backward snaps:
- Elbow Flexion: [${lim.elbowFlexion.min}°, ${lim.elbowFlexion.max}°] (strictly >= 0°; zero hyperextension)
- Wrist Flexion / Extension: [${lim.wristFlexion.min}°, ${lim.wristFlexion.max}°]
- Wrist Radial / Ulnar Deviation: [${lim.wristDeviation.min}°, ${lim.wristDeviation.max}°] (critical hand-integrity clamp)
- Forearm Pronation / Supination: [${lim.forearmPronation.min}°, ${lim.forearmPronation.max}°]
- Knee Flexion (Hinge): [${lim.kneeFlexion.min}°, ${lim.kneeFlexion.max}°] (strictly >= 0°; zero backward snap)
- Ankle Dorsi / Plantarflexion: [${lim.anklePitch.min}°, ${lim.anklePitch.max}°]
- Hip Sagittal Flexion / Extension: [${lim.hipFlexion.min}°, ${lim.hipFlexion.max}°]
- Thoracic Axial Twist: [${lim.spineYaw.min}°, ${lim.spineYaw.max}°] | Neck Yaw: [${lim.neckYaw.min}°, ${lim.neckYaw.max}°]

### 4. Hybrid Foot-Planting IK + Hip-Driven FK Leg Recovery
- Stance Phase (u in [0, ${params.dutyFactor.toFixed(2)}]): Lock planted foot contact point (heel -> flat sole -> forefoot ball pivot) on y = 0 using analytical 2-bone IK with forward knee pole vector and soft-extension damping (${(params.ikSoftExtension * 100).toFixed(0)}%). World horizontal velocity of planted foot MUST equal 0 mm/s (treadmill velocity = -${forwardSpeedMps.toFixed(2)} m/s).
- Swing Phase (u in (${params.dutyFactor.toFixed(2)}, 1)): Blend smoothly (C2 quintic) into hip-driven FK leg recovery with inertial knee fold and ankle dorsiflexion clearance.

### 5. Pelvis–Torso Counter-Rotation & Head Stabilization
- Pelvis Axial Yaw: ±${params.pelvisYawDeg.toFixed(1)}° (leading hip advances with swinging leg)
- Pelvis Obliquity (Hip Drop): ±${params.pelvisObliquityDeg.toFixed(1)}° | Lateral CoM Sway: ±${params.pelvisSwayCm.toFixed(1)} cm
- Thoracic Counter-Rotation Ratio: ${params.torsoCounterRotationRatio.toFixed(2)}x opposing pelvis yaw across Spine + Chest
- Head Stabilization (Vestibulo-Ocular Gain): ${(params.headStabilizationGain * 100).toFixed(0)}% counter-compensation on Neck + Head to preserve horizontal gaze.

### 6. Cascading Arm Follow-Through Timing Offsets
- Shoulder Swing Amplitude: ±${params.armSwingDeg.toFixed(1)}° (180° out of phase with ipsilateral leg)
- Baseline Elbow Flexion: ${params.elbowBaseFlexionDeg.toFixed(0)}° with +${params.elbowLagDeg.toFixed(0)}° phase lag behind shoulder
- Wrist Secondary Follow-Through: ±${params.wristFollowThroughDeg.toFixed(0)}° with +${params.wristLagDeg.toFixed(0)}° phase lag behind shoulder
- Hand Posture: Natural relaxed finger curl (${(params.handCurl * 100).toFixed(0)}%), palms oriented gently inward.

### 7. Mandatory Automated Verification Checks (Reject & Re-Solve on Fail)
Run a 60+ sample full-cycle validation harness and require ALL checks to pass:
1. Foot Sliding (Core Stance): <= 35 mm/s max world slip (Current Lab Score: ${audit.metrics.maxFootSlideMms.toFixed(1)} mm/s)
2. Joint Snapping / Jerk: <= 520 deg/s normalized angular velocity spike (Current: ${audit.metrics.maxJointSnapDegPerSec.toFixed(0)} deg/s)
3. Anatomical ROM Audit: 0 joint limit violations across all frames (Current: ${audit.metrics.romViolationCount})
4. Loop Continuity: Frame 0% vs 100% delta <= 4 mm position & <= 1.5° orientation (Current: ${audit.metrics.loopPositionDeltaMm.toFixed(1)} mm / ${audit.metrics.loopAngleDeltaDeg.toFixed(1)}°)
5. Ground Clearance: <= 6 mm penetration below y = 0 (Current: ${audit.metrics.maxGroundPenetrationMm.toFixed(1)} mm)
`;
}
