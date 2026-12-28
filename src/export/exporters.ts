import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { computeCycleMetrics, evaluateLocomotionPose } from '../biomechanics/locomotionSolver.ts';
import { runAutomatedQAAudit } from '../biomechanics/qaAuditor.ts';
import type { BiomechanicsPreset, GaitParams, QAAuditReport } from '../biomechanics/types.ts';
import type { TreeParams } from '../engine/treeLabEngine.ts';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Bakes a seamlessly looping Three.js AnimationClip from the biomechanical solver
 * onto the canonical mannequin skeleton (Hips, Spine, Spine2, Neck, Head, Legs, Arms).
 */
export function buildBiomechanicalAnimationClip(
  preset: BiomechanicsPreset,
  params: GaitParams,
  fps = 60,
): THREE.AnimationClip {
  const { cycleDurationS } = computeCycleMetrics(params);
  const frameCount = Math.max(24, Math.round(cycleDurationS * fps));
  const times: number[] = [];

  const hipsPos: number[] = [];
  const boneNames = [
    'Hips',
    'Spine',
    'Spine2',
    'Neck',
    'Head',
    'LeftUpLeg',
    'LeftLeg',
    'LeftFoot',
    'RightUpLeg',
    'RightLeg',
    'RightFoot',
    'LeftArm',
    'LeftForeArm',
    'LeftForeArmTwist',
    'LeftHand',
    'RightArm',
    'RightForeArm',
    'RightForeArmTwist',
    'RightHand',
  ] as const;

  const quatBuffers: Record<string, number[]> = {};
  for (const name of boneNames) {
    quatBuffers[name] = [];
  }

  const tmpQ = new THREE.Quaternion();
  const tmpE = new THREE.Euler(0, 0, 0, 'YXZ');

  // Include frame i = frameCount wrapped cleanly to phase = 0 for exact C0 loop closure
  for (let i = 0; i <= frameCount; i++) {
    const phase = i === frameCount ? 0 : i / frameCount;
    const t = (i / frameCount) * cycleDurationS;
    times.push(t);

    const p = evaluateLocomotionPose(phase, params, 'biomechanical');
    hipsPos.push(p.pelvisPos.x, p.pelvisPos.y, p.pelvisPos.z);

    const pushEuler = (name: string, euler: THREE.Euler) => {
      tmpQ.setFromEuler(euler);
      quatBuffers[name].push(tmpQ.x, tmpQ.y, tmpQ.z, tmpQ.w);
    };

    pushEuler('Hips', p.pelvisRot);
    pushEuler('Spine', p.spineRot);
    pushEuler('Spine2', p.chestRot);
    pushEuler('Neck', p.neckRot);
    pushEuler('Head', p.headRot);

    pushEuler('LeftUpLeg', p.leftHipRot);
    pushEuler('LeftLeg', tmpE.set(p.leftKneeFlexRad, 0, 0, 'YXZ'));
    pushEuler('LeftFoot', p.leftAnkleRot);

    pushEuler('RightUpLeg', p.rightHipRot);
    pushEuler('RightLeg', tmpE.set(p.rightKneeFlexRad, 0, 0, 'YXZ'));
    pushEuler('RightFoot', p.rightAnkleRot);

    pushEuler('LeftArm', p.leftShoulderRot);
    pushEuler('LeftForeArm', tmpE.set(-p.leftElbowFlexRad, 0, 0, 'YXZ'));
    pushEuler('LeftForeArmTwist', tmpE.set(0, p.leftForearmTwistRad, 0, 'YXZ'));
    pushEuler('LeftHand', p.leftWristRot);

    pushEuler('RightArm', p.rightShoulderRot);
    pushEuler('RightForeArm', tmpE.set(-p.rightElbowFlexRad, 0, 0, 'YXZ'));
    pushEuler('RightForeArmTwist', tmpE.set(0, p.rightForearmTwistRad, 0, 'YXZ'));
    pushEuler('RightHand', p.rightWristRot);
  }

  const tracks: THREE.KeyframeTrack[] = [
    new THREE.VectorKeyframeTrack('Hips.position', times, hipsPos),
  ];
  for (const name of boneNames) {
    tracks.push(new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, quatBuffers[name]));
  }

  return new THREE.AnimationClip(`Kinesis_${preset.id}`, cycleDurationS, tracks);
}

/**
 * Exports the articulated 3D rig with the baked biomechanical AnimationClip as a binary .glb file.
 */
export async function exportAnimatedGLB(
  exportRoot: THREE.Object3D,
  preset: BiomechanicsPreset,
  params: GaitParams,
): Promise<void> {
  const clip = buildBiomechanicalAnimationClip(preset, params, 60);
  const exporter = new GLTFExporter();

  const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      exportRoot,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          const enc = new TextEncoder().encode(JSON.stringify(result));
          resolve(enc.buffer);
        }
      },
      (err) => reject(err),
      { binary: true, animations: [clip] },
    );
  });

  const blob = new Blob([arrayBuffer], { type: 'model/gltf-binary' });
  triggerDownload(blob, `kinesis-${preset.id}-biomechanical.glb`);
}

/**
 * Exports a procedurally generated 3D tree from TreeLab as a clean 2-draw-call binary .glb
 * (Bark mesh + vertex-colored Foliage mesh, standing grounded on y = 0 in meters).
 */
export async function exportTreeGLB(treeGroup: THREE.Group, params: TreeParams): Promise<void> {
  const exporter = new GLTFExporter();
  const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      treeGroup,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          const enc = new TextEncoder().encode(JSON.stringify(result));
          resolve(enc.buffer);
        }
      },
      (err) => reject(err),
      { binary: true },
    );
  });

  const blob = new Blob([arrayBuffer], { type: 'model/gltf-binary' });
  triggerDownload(blob, `treelab-${params.species}-seed${params.seed}.glb`);
}

/**
 * Exports full biomechanical parameters, QA audit report, and 60-frame sampled keyframes as JSON.
 */
export function exportKeyframesJSON(
  preset: BiomechanicsPreset,
  params: GaitParams,
  audit: QAAuditReport,
): void {
  const { cycleDurationS, forwardSpeedMps } = computeCycleMetrics(params);
  const samples = 60;
  const frames = [];

  for (let i = 0; i < samples; i++) {
    const phase = i / samples;
    const p = evaluateLocomotionPose(phase, params, 'biomechanical');
    frames.push({
      frame: i,
      phase: Number(phase.toFixed(4)),
      timeSec: Number((phase * cycleDurationS).toFixed(4)),
      pelvisPos: [Number(p.pelvisPos.x.toFixed(4)), Number(p.pelvisPos.y.toFixed(4)), Number(p.pelvisPos.z.toFixed(4))],
      pelvisRotRad: [Number(p.pelvisRot.x.toFixed(4)), Number(p.pelvisRot.y.toFixed(4)), Number(p.pelvisRot.z.toFixed(4))],
      spineRotRad: [Number(p.spineRot.x.toFixed(4)), Number(p.spineRot.y.toFixed(4)), Number(p.spineRot.z.toFixed(4))],
      chestRotRad: [Number(p.chestRot.x.toFixed(4)), Number(p.chestRot.y.toFixed(4)), Number(p.chestRot.z.toFixed(4))],
      headRotRad: [Number(p.headRot.x.toFixed(4)), Number(p.headRot.y.toFixed(4)), Number(p.headRot.z.toFixed(4))],
      leftLeg: {
        isStance: p.leftFoot.isStance,
        ikWeight: Number(p.leftFoot.ikWeight.toFixed(3)),
        hipRotRad: [Number(p.leftHipRot.x.toFixed(4)), Number(p.leftHipRot.y.toFixed(4)), Number(p.leftHipRot.z.toFixed(4))],
        kneeFlexRad: Number(p.leftKneeFlexRad.toFixed(4)),
        ankleRotRad: [Number(p.leftAnkleRot.x.toFixed(4)), Number(p.leftAnkleRot.y.toFixed(4)), Number(p.leftAnkleRot.z.toFixed(4))],
      },
      rightLeg: {
        isStance: p.rightFoot.isStance,
        ikWeight: Number(p.rightFoot.ikWeight.toFixed(3)),
        hipRotRad: [Number(p.rightHipRot.x.toFixed(4)), Number(p.rightHipRot.y.toFixed(4)), Number(p.rightHipRot.z.toFixed(4))],
        kneeFlexRad: Number(p.rightKneeFlexRad.toFixed(4)),
        ankleRotRad: [Number(p.rightAnkleRot.x.toFixed(4)), Number(p.rightAnkleRot.y.toFixed(4)), Number(p.rightAnkleRot.z.toFixed(4))],
      },
      leftArm: {
        shoulderRotRad: [Number(p.leftShoulderRot.x.toFixed(4)), Number(p.leftShoulderRot.y.toFixed(4)), Number(p.leftShoulderRot.z.toFixed(4))],
        elbowFlexRad: Number(p.leftElbowFlexRad.toFixed(4)),
        wristRotRad: [Number(p.leftWristRot.x.toFixed(4)), Number(p.leftWristRot.y.toFixed(4)), Number(p.leftWristRot.z.toFixed(4))],
      },
      rightArm: {
        shoulderRotRad: [Number(p.rightShoulderRot.x.toFixed(4)), Number(p.rightShoulderRot.y.toFixed(4)), Number(p.rightShoulderRot.z.toFixed(4))],
        elbowFlexRad: Number(p.rightElbowFlexRad.toFixed(4)),
        wristRotRad: [Number(p.rightWristRot.x.toFixed(4)), Number(p.rightWristRot.y.toFixed(4)), Number(p.rightWristRot.z.toFixed(4))],
      },
    });
  }

  const payload = {
    generator: 'Kinesis Lab — 3D Biomechanical Animation Studio',
    preset: preset.id,
    cycleDurationS,
    forwardSpeedMps,
    biomechanicsBrief: preset.biomechanicsBrief,
    params,
    qaAudit: {
      score: audit.score,
      overallStatus: audit.overallStatus,
      metrics: audit.metrics,
      checks: audit.checks,
    },
    frames,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `kinesis-${preset.id}-spec.json`);
}

/**
 * Generates a Blender 4.x Python (bpy) script that configures Tip 3 anatomical
 * LIMIT_ROTATION constraints and bakes the verified biomechanical locomotion loop.
 */
export function exportBlenderPythonScript(preset: BiomechanicsPreset, params: GaitParams): void {
  const { cycleDurationS } = computeCycleMetrics(params);
  const fps = 30;
  const totalFrames = Math.max(16, Math.round(cycleDurationS * fps));
  const lim = params.limits;

  const keyframes: string[] = [];
  for (let f = 0; f <= totalFrames; f++) {
    const phase = f === totalFrames ? 0 : f / totalFrames;
    const p = evaluateLocomotionPose(phase, params, 'biomechanical');
    keyframes.push(
      `    (${f + 1}, (${p.pelvisPos.x.toFixed(4)}, ${p.pelvisPos.y.toFixed(4)}, ${p.pelvisPos.z.toFixed(4)}), ` +
        `(${p.pelvisRot.x.toFixed(4)}, ${p.pelvisRot.y.toFixed(4)}, ${p.pelvisRot.z.toFixed(4)}), ` +
        `(${p.chestRot.x.toFixed(4)}, ${p.chestRot.y.toFixed(4)}, ${p.chestRot.z.toFixed(4)}), ` +
        `(${p.headRot.x.toFixed(4)}, ${p.headRot.y.toFixed(4)}, ${p.headRot.z.toFixed(4)}), ` +
        `(${p.leftHipRot.x.toFixed(4)}, ${p.leftKneeFlexRad.toFixed(4)}, ${p.rightHipRot.x.toFixed(4)}, ${p.rightKneeFlexRad.toFixed(4)}), ` +
        `(${p.leftShoulderRot.x.toFixed(4)}, ${p.leftElbowFlexRad.toFixed(4)}, ${p.leftWristRot.x.toFixed(4)}, ${p.leftWristRot.z.toFixed(4)}), ` +
        `(${p.rightShoulderRot.x.toFixed(4)}, ${p.rightElbowFlexRad.toFixed(4)}, ${p.rightWristRot.x.toFixed(4)}, ${p.rightWristRot.z.toFixed(4)}))`,
    );
  }

  const py = `"""
Kinesis Lab — Biomechanical Animation Rig & Keyframe Script for Blender 4.x
Preset: ${preset.name} (${params.cadenceSpm} SPM, ${params.strideLengthM}m stride, ${(params.dutyFactor * 100).toFixed(0)}% duty factor)
Applies Tip 3 anatomical LIMIT_ROTATION constraints and bakes verified loop keyframes.
Usage: Select your humanoid Armature in Blender and run this script from the Scripting workspace.
"""
import bpy
import math

ARMATURE = bpy.context.active_object
if not ARMATURE or ARMATURE.type != 'ARMATURE':
    raise RuntimeError("Select a humanoid Armature object before running Kinesis Lab script.")

bpy.context.scene.render.fps = ${fps}
bpy.context.scene.frame_start = 1
bpy.context.scene.frame_end = ${totalFrames}

# Tip 3: Apply physiological LIMIT_ROTATION constraints to prevent broken wrists/elbows/knees
ANATOMICAL_LIMITS = {
    "LeftForeArm":  {"use_limit_x": True, "min_x": math.radians(${-lim.elbowFlexion.max}), "max_x": math.radians(${-lim.elbowFlexion.min})},
    "RightForeArm": {"use_limit_x": True, "min_x": math.radians(${-lim.elbowFlexion.max}), "max_x": math.radians(${-lim.elbowFlexion.min})},
    "LeftHand":     {"use_limit_x": True, "min_x": math.radians(${-lim.wristFlexion.max}), "max_x": math.radians(${-lim.wristFlexion.min}),
                     "use_limit_z": True, "min_z": math.radians(${lim.wristDeviation.min}), "max_z": math.radians(${lim.wristDeviation.max})},
    "RightHand":    {"use_limit_x": True, "min_x": math.radians(${-lim.wristFlexion.max}), "max_x": math.radians(${-lim.wristFlexion.min}),
                     "use_limit_z": True, "min_z": math.radians(${-lim.wristDeviation.max}), "max_z": math.radians(${-lim.wristDeviation.min})},
    "LeftLeg":      {"use_limit_x": True, "min_x": math.radians(${lim.kneeFlexion.min}), "max_x": math.radians(${lim.kneeFlexion.max})},
    "RightLeg":     {"use_limit_x": True, "min_x": math.radians(${lim.kneeFlexion.min}), "max_x": math.radians(${lim.kneeFlexion.max})},
}

def find_bone(name):
    for cand in (name, f"mixamorig:{name}", name.lower()):
        if cand in ARMATURE.pose.bones:
            return ARMATURE.pose.bones[cand]
    return None

for bone_name, cfg in ANATOMICAL_LIMITS.items():
    pb = find_bone(bone_name)
    if not pb:
        continue
    con = pb.constraints.new(type='LIMIT_ROTATION')
    con.name = "Kinesis_ROM_Limit"
    con.owner_space = 'LOCAL'
    con.use_transform_limit = True
    for k, v in cfg.items():
        setattr(con, k, v)

# Baked periodic frames: (frame, pelvis_pos, pelvis_rot, chest_rot, head_rot, legs, l_arm, r_arm)
FRAMES = [
${keyframes.join(',\n')}
]

for frame, p_pos, p_rot, c_rot, h_rot, legs, la, ra in FRAMES:
    bpy.context.scene.frame_set(frame)
    hips = find_bone("Hips")
    if hips:
        hips.rotation_mode = 'YXZ'
        hips.rotation_euler = p_rot
        hips.keyframe_insert(data_path="rotation_euler", frame=frame)
    for bname, rot in [
        ("Spine2", c_rot), ("Head", h_rot),
        ("LeftUpLeg", (legs[0], 0, 0)), ("LeftLeg", (legs[1], 0, 0)),
        ("RightUpLeg", (legs[2], 0, 0)), ("RightLeg", (legs[3], 0, 0)),
        ("LeftArm", (la[0], 0, 0)), ("LeftForeArm", (-la[1], 0, 0)), ("LeftHand", (la[2], 0, la[3])),
        ("RightArm", (ra[0], 0, 0)), ("RightForeArm", (-ra[1], 0, 0)), ("RightHand", (ra[2], 0, ra[3])),
    ]:
        pb = find_bone(bname)
        if pb:
            pb.rotation_mode = 'YXZ'
            pb.rotation_euler = rot
            pb.keyframe_insert(data_path="rotation_euler", frame=frame)

print("Kinesis Lab: Applied anatomical constraints & baked ${totalFrames} looping frames for ${preset.name}.")
`;

  const blob = new Blob([py], { type: 'text/x-python' });
  triggerDownload(blob, `kinesis-${preset.id}-blender.py`);
}

/**
 * Exports a side-by-side Naive vs Proper Biomechanical QA Audit Report in Markdown.
 */
export function exportQAReportMarkdown(preset: BiomechanicsPreset, params: GaitParams): void {
  const proper = runAutomatedQAAudit(params, 'biomechanical');
  const naive = runAutomatedQAAudit(params, 'naive');

  const rows = proper.checks
    .map((pc, i) => {
      const nc = naive.checks[i];
      return `| ${pc.title} | ${nc.status.toUpperCase()} (${nc.valueLabel}) | **${pc.status.toUpperCase()}** (${pc.valueLabel}) | ${pc.thresholdLabel} |`;
    })
    .join('\n');

  const md = `# Kinesis Lab — Automated Biomechanical QA Report
**Movement Preset:** ${preset.name}  
**Cadence:** ${params.cadenceSpm} SPM | **Stride:** ${params.strideLengthM} m | **Duty Factor:** ${(params.dutyFactor * 100).toFixed(0)}%

## Overall QA Comparison
- **Left (Naive / Bad Prompt):** \`${naive.score} / 100\` (${naive.overallStatus.toUpperCase()})
- **Right (7-Tip Biomechanical Setup):** \`${proper.score} / 100\` (${proper.overallStatus.toUpperCase()})

| QA Check | Naive Prompt Baseline | Proper Biomechanical Setup | Pass Threshold |
| :--- | :--- | :--- | :--- |
${rows}

## Diagnostics Notes
${proper.checks.map((c) => `- **${c.title}:** ${c.detail}`).join('\n')}
`;

  const blob = new Blob([md], { type: 'text/markdown' });
  triggerDownload(blob, `kinesis-${preset.id}-qa-report.md`);
}
