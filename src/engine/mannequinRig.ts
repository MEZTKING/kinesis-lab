import * as THREE from 'three';
import { RIG_DIMENSIONS } from './rigDimensions.ts';
import type { EvaluatedPose, SolverMode } from '../biomechanics/types.ts';

export interface RigOverlayOptions {
  showFootContacts: boolean;
  showComPlumb: boolean;
  showTrails: boolean;
  showSkeleton: boolean;
  showClayMode: boolean;
  showViolationGlow: boolean;
}

export interface BoneHierarchy {
  root: THREE.Group;
  pelvis: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  rightAnkle: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  leftForearm: THREE.Group;
  leftWrist: THREE.Group;
  leftFingers: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  rightForearm: THREE.Group;
  rightWrist: THREE.Group;
  rightFingers: THREE.Group;
}

const TRAIL_POINTS = 54;

/**
 * Precision sculpted 3D anatomical humanoid mannequin with live biomechanical overlays:
 * - Articulated pelvis, ribcage, head with gaze horizon, thighs, shins, heel/toe feet,
 *   and hands with thumb + curling fingers so wrist deviation and follow-through are crystal clear.
 * - Live ground contact IK rings, CoM plumb laser, motion trails, clay silhouette mode, and joint-limit breach glow.
 */
export class MannequinRig {
  readonly group: THREE.Group;
  readonly bones: BoneHierarchy;
  readonly overlayGroup: THREE.Group;
  readonly mode: SolverMode;

  private readonly jointMeshes: Map<string, THREE.Mesh> = new Map();
  private readonly defaultJointMat: THREE.MeshStandardMaterial;
  private readonly breachJointMat: THREE.MeshStandardMaterial;
  private readonly clayMat: THREE.MeshStandardMaterial;
  private readonly bodyMeshes: Array<{ mesh: THREE.Mesh; baseMat: THREE.Material }> = [];
  private readonly skeletonGroup: THREE.Group;

  // Overlays
  private readonly leftFootRing: THREE.Mesh;
  private readonly rightFootRing: THREE.Mesh;
  private readonly leftRingMat: THREE.MeshBasicMaterial;
  private readonly rightRingMat: THREE.MeshBasicMaterial;
  private readonly comLine: THREE.Line;
  private readonly comDisc: THREE.Mesh;
  private readonly gazeLine: THREE.Line;

  // Motion trails (Left/Right Ankles, Left Wrist, Head)
  private readonly trailGroup: THREE.Group;
  private readonly trails: Record<
    'leftAnkle' | 'rightAnkle' | 'leftWrist' | 'head',
    { line: THREE.Line; positions: Float32Array; count: number }
  >;

  constructor(mode: SolverMode) {
    this.mode = mode;
    this.group = new THREE.Group();
    this.group.name = mode === 'biomechanical' ? 'KinesisProperRig' : 'KinesisNaiveRig';

    this.overlayGroup = new THREE.Group();
    this.group.add(this.overlayGroup);

    const dims = RIG_DIMENSIONS;
    const isProper = mode === 'biomechanical';

    // Studio industrial mannequin materials (warm satin graphite + machined titanium joints)
    const primaryArmorMat = new THREE.MeshStandardMaterial({
      color: isProper ? 0xd8dde5 : 0x9aa0aa,
      roughness: 0.42,
      metalness: 0.14,
    });
    const secondaryMat = new THREE.MeshStandardMaterial({
      color: isProper ? 0x2c323c : 0x363438,
      roughness: 0.56,
      metalness: 0.25,
    });
    const accentTrimMat = new THREE.MeshStandardMaterial({
      color: isProper ? 0x22c55e : 0xef4444,
      emissive: isProper ? 0x0a381c : 0x3b1111,
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.2,
    });
    const handMat = new THREE.MeshStandardMaterial({
      color: isProper ? 0xe5e9f0 : 0xcbd0d8,
      roughness: 0.46,
      metalness: 0.1,
    });

    this.defaultJointMat = new THREE.MeshStandardMaterial({
      color: isProper ? 0x4b5563 : 0x52525b,
      roughness: 0.32,
      metalness: 0.65,
    });
    this.breachJointMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.9,
      roughness: 0.28,
      metalness: 0.35,
    });
    this.clayMat = new THREE.MeshStandardMaterial({
      color: 0xc2c6cc,
      roughness: 0.84,
      metalness: 0.02,
    });

    // Helper for casting/receiving shadows
    const makeMesh = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      name: string,
      isJoint = false,
    ): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.name = name;
      m.castShadow = true;
      m.receiveShadow = true;
      if (isJoint) {
        this.jointMeshes.set(name, m);
      } else {
        this.bodyMeshes.push({ mesh: m, baseMat: mat });
      }
      return m;
    };

    // -----------------------------------------------------------------------
    // Build Hierarchical Skeleton (Standard Mixamo-compatible bone tree)
    // -----------------------------------------------------------------------
    const root = new THREE.Group();
    root.name = 'Root';
    this.group.add(root);

    const pelvis = new THREE.Group();
    pelvis.name = 'Hips';
    root.add(pelvis);

    // Pelvis block + iliac crest band
    const pelvisGeo = new THREE.BoxGeometry(0.24, 0.12, 0.16);
    const pelvisMesh = makeMesh(pelvisGeo, secondaryMat, 'PelvisMesh');
    pelvisMesh.position.set(0, 0.01, 0);
    pelvis.add(pelvisMesh);

    const beltMesh = makeMesh(new THREE.BoxGeometry(0.252, 0.022, 0.168), accentTrimMat, 'PelvisBelt');
    beltMesh.position.set(0, 0.055, 0);
    pelvis.add(beltMesh);

    // Spine
    const spine = new THREE.Group();
    spine.name = 'Spine';
    spine.position.set(0, 0.06, 0);
    pelvis.add(spine);

    const abdomenMesh = makeMesh(
      new THREE.CylinderGeometry(0.118, 0.105, dims.spineLength, 16),
      secondaryMat,
      'AbdomenMesh',
    );
    abdomenMesh.scale.set(1.08, 1, 0.78);
    abdomenMesh.position.set(0, dims.spineLength * 0.5, 0);
    spine.add(abdomenMesh);

    // Chest / Ribcage
    const chest = new THREE.Group();
    chest.name = 'Spine2';
    chest.position.set(0, dims.spineLength, 0);
    spine.add(chest);

    const torsoMesh = makeMesh(
      new THREE.CylinderGeometry(0.155, 0.118, dims.chestLength, 18),
      primaryArmorMat,
      'ChestMesh',
    );
    torsoMesh.scale.set(1.16, 1, 0.76);
    torsoMesh.position.set(0, dims.chestLength * 0.5, 0);
    chest.add(torsoMesh);

    // Chest sternum directional chevron so thoracic counter-rotation is visually unmistakable
    const sternumBar = makeMesh(new THREE.BoxGeometry(0.05, 0.11, 0.025), accentTrimMat, 'SternumAccent');
    sternumBar.position.set(0, dims.chestLength * 0.56, 0.112);
    chest.add(sternumBar);

    const clavicleBar = makeMesh(
      new THREE.CapsuleGeometry(0.032, dims.shoulderHalfWidth * 1.7, 6, 12),
      secondaryMat,
      'ClavicleMesh',
    );
    clavicleBar.rotation.z = Math.PI * 0.5;
    clavicleBar.position.set(0, dims.chestLength - 0.02, 0);
    chest.add(clavicleBar);

    // Neck & Head
    const neck = new THREE.Group();
    neck.name = 'Neck';
    neck.position.set(0, dims.chestLength, 0);
    chest.add(neck);

    const neckMesh = makeMesh(
      new THREE.CylinderGeometry(0.045, 0.052, dims.neckLength, 12),
      secondaryMat,
      'NeckMesh',
    );
    neckMesh.position.set(0, dims.neckLength * 0.5, 0);
    neck.add(neckMesh);

    const head = new THREE.Group();
    head.name = 'Head';
    head.position.set(0, dims.neckLength, 0);
    neck.add(head);

    const craniumMesh = makeMesh(
      new THREE.SphereGeometry(dims.headRadius, 20, 16),
      primaryArmorMat,
      'CraniumMesh',
    );
    craniumMesh.scale.set(0.88, 1.08, 0.98);
    craniumMesh.position.set(0, dims.headRadius * 0.95, 0.008);
    head.add(craniumMesh);

    // Sculpted visor bar to make head stabilization & gaze horizon immediately legible
    const visorMesh = makeMesh(new THREE.BoxGeometry(0.14, 0.036, 0.045), accentTrimMat, 'VisorMesh');
    visorMesh.position.set(0, dims.headRadius * 1.0, dims.headRadius * 0.85);
    head.add(visorMesh);

    // Subtle gaze horizon ray extending from visor
    const gazeGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, dims.headRadius * 1.0, dims.headRadius * 1.05),
      new THREE.Vector3(0, dims.headRadius * 1.0, dims.headRadius * 1.05 + 0.42),
    ]);
    this.gazeLine = new THREE.Line(
      gazeGeo,
      new THREE.LineBasicMaterial({
        color: isProper ? 0x38bdf8 : 0xf97316,
        transparent: true,
        opacity: 0.65,
      }),
    );
    head.add(this.gazeLine);

    // -----------------------------------------------------------------------
    // Build Legs (Hip -> Knee -> Ankle -> Sculpted Foot with Heel & Toe)
    // -----------------------------------------------------------------------
    const buildLeg = (side: 'Left' | 'Right', sign: number) => {
      const tag = side === 'Left' ? 'L' : 'R';
      const hip = new THREE.Group();
      hip.name = `${side}UpLeg`;
      hip.position.set(sign * dims.hipHalfWidth, -0.02, 0);
      pelvis.add(hip);

      hip.add(makeMesh(new THREE.SphereGeometry(0.056, 14, 12), this.defaultJointMat, `${tag} Hip`, true));

      const thighMesh = makeMesh(
        new THREE.CapsuleGeometry(0.058, dims.thighLength - 0.11, 8, 14),
        primaryArmorMat,
        `${side}ThighMesh`,
      );
      thighMesh.position.set(0, -dims.thighLength * 0.5, 0);
      hip.add(thighMesh);

      const knee = new THREE.Group();
      knee.name = `${side}Leg`;
      knee.position.set(0, -dims.thighLength, 0);
      hip.add(knee);

      knee.add(makeMesh(new THREE.SphereGeometry(0.048, 14, 12), this.defaultJointMat, `${tag} Knee`, true));
      // Kneecap orientation fin
      const patella = makeMesh(new THREE.BoxGeometry(0.042, 0.048, 0.024), secondaryMat, `${side}Patella`);
      patella.position.set(0, 0, 0.045);
      knee.add(patella);

      const shinMesh = makeMesh(
        new THREE.CapsuleGeometry(0.045, dims.shinLength - 0.09, 8, 14),
        primaryArmorMat,
        `${side}ShinMesh`,
      );
      shinMesh.position.set(0, -dims.shinLength * 0.5, 0);
      knee.add(shinMesh);

      const ankle = new THREE.Group();
      ankle.name = `${side}Foot`;
      ankle.position.set(0, -dims.shinLength, 0);
      knee.add(ankle);

      ankle.add(makeMesh(new THREE.SphereGeometry(0.036, 12, 10), this.defaultJointMat, `${tag} Ankle`, true));

      // Sculpted sole + heel + forefoot shoe block positioned so bottom sits strictly at y = -dims.ankleHeight
      const soleHeight = 0.032;
      const footMain = makeMesh(
        new THREE.BoxGeometry(0.088, soleHeight, dims.footLength * 0.78),
        secondaryMat,
        `${side}FootSole`,
      );
      footMain.position.set(0, -dims.ankleHeight + soleHeight * 0.5, 0.042);
      ankle.add(footMain);

      const footUpper = makeMesh(
        new THREE.BoxGeometry(0.078, dims.ankleHeight - soleHeight, dims.footLength * 0.55),
        primaryArmorMat,
        `${side}FootUpper`,
      );
      footUpper.position.set(0, -dims.ankleHeight * 0.45, 0.02);
      ankle.add(footUpper);

      const toeCap = makeMesh(
        new THREE.BoxGeometry(0.084, 0.026, 0.068),
        accentTrimMat,
        `${side}ToeCap`,
      );
      toeCap.position.set(0, -dims.ankleHeight + 0.013, dims.toeBallOffset + 0.015);
      ankle.add(toeCap);

      return { hip, knee, ankle };
    };

    const leftLeg = buildLeg('Left', 1);
    const rightLeg = buildLeg('Right', -1);

    // -----------------------------------------------------------------------
    // Build Arms (Shoulder -> Elbow -> Forearm Twist -> Wrist -> Hand + Fingers)
    // -----------------------------------------------------------------------
    const buildArm = (side: 'Left' | 'Right', sign: number) => {
      const tag = side === 'Left' ? 'L' : 'R';
      const shoulder = new THREE.Group();
      shoulder.name = `${side}Arm`;
      shoulder.position.set(sign * dims.shoulderHalfWidth, dims.chestLength - 0.025, 0);
      chest.add(shoulder);

      shoulder.add(
        makeMesh(new THREE.SphereGeometry(0.048, 14, 12), this.defaultJointMat, `${tag} Shoulder`, true),
      );

      const upperArmMesh = makeMesh(
        new THREE.CapsuleGeometry(0.041, dims.upperArmLength - 0.08, 8, 12),
        primaryArmorMat,
        `${side}UpperArmMesh`,
      );
      upperArmMesh.position.set(0, -dims.upperArmLength * 0.5, 0);
      shoulder.add(upperArmMesh);

      const elbow = new THREE.Group();
      elbow.name = `${side}ForeArm`;
      elbow.position.set(0, -dims.upperArmLength, 0);
      shoulder.add(elbow);

      elbow.add(makeMesh(new THREE.SphereGeometry(0.036, 12, 10), this.defaultJointMat, `${tag} Elbow`, true));

      const forearm = new THREE.Group();
      forearm.name = `${side}ForeArmTwist`;
      elbow.add(forearm);

      const forearmMesh = makeMesh(
        new THREE.CapsuleGeometry(0.034, dims.forearmLength - 0.07, 8, 12),
        primaryArmorMat,
        `${side}ForeArmMesh`,
      );
      forearmMesh.position.set(0, -dims.forearmLength * 0.5, 0);
      forearm.add(forearmMesh);

      const wrist = new THREE.Group();
      wrist.name = `${side}Hand`;
      wrist.position.set(0, -dims.forearmLength, 0);
      forearm.add(wrist);

      wrist.add(makeMesh(new THREE.SphereGeometry(0.026, 12, 10), this.defaultJointMat, `${tag} Wrist`, true));

      // Articulated palm (thin laterally, wider front-to-back so palms face inward toward thighs!)
      const palm = makeMesh(new THREE.BoxGeometry(0.026, 0.085, 0.078), handMat, `${side}Palm`);
      palm.position.set(0, -0.048, 0.004);
      wrist.add(palm);

      // Thumb angled naturally forward/inward so wrist twist/deviation is immediately readable
      const thumb = makeMesh(new THREE.CapsuleGeometry(0.009, 0.042, 4, 8), handMat, `${side}Thumb`);
      thumb.position.set(-sign * 0.008, -0.052, 0.046);
      thumb.rotation.x = -0.45;
      wrist.add(thumb);

      // Articulated finger group that curls naturally in Proper mode vs stiff paddle in Naive mode
      const fingers = new THREE.Group();
      fingers.name = `${side}Fingers`;
      fingers.position.set(0, -0.09, 0.004);
      wrist.add(fingers);

      for (let i = 0; i < 4; i++) {
        const zOff = -0.027 + i * 0.018;
        const len = i === 1 || i === 2 ? 0.068 : 0.056;
        const finger = makeMesh(
          new THREE.CapsuleGeometry(0.0072, len, 4, 8),
          handMat,
          `${side}Finger${i}`,
        );
        finger.position.set(0, -len * 0.55, zOff);
        fingers.add(finger);
      }

      return { shoulder, elbow, forearm, wrist, fingers };
    };

    const leftArm = buildArm('Left', 1);
    const rightArm = buildArm('Right', -1);

    this.bones = {
      root,
      pelvis,
      spine,
      chest,
      neck,
      head,
      leftHip: leftLeg.hip,
      leftKnee: leftLeg.knee,
      leftAnkle: leftLeg.ankle,
      rightHip: rightLeg.hip,
      rightKnee: rightLeg.knee,
      rightAnkle: rightLeg.ankle,
      leftShoulder: leftArm.shoulder,
      leftElbow: leftArm.elbow,
      leftForearm: leftArm.forearm,
      leftWrist: leftArm.wrist,
      leftFingers: leftArm.fingers,
      rightShoulder: rightArm.shoulder,
      rightElbow: rightArm.elbow,
      rightForearm: rightArm.forearm,
      rightWrist: rightArm.wrist,
      rightFingers: rightArm.fingers,
    };

    // -----------------------------------------------------------------------
    // Biomechanical Visual Overlays
    // -----------------------------------------------------------------------
    this.leftRingMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    this.rightRingMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const ringGeo = new THREE.RingGeometry(0.085, 0.125, 28);
    ringGeo.rotateX(-Math.PI * 0.5);

    this.leftFootRing = new THREE.Mesh(ringGeo, this.leftRingMat);
    this.rightFootRing = new THREE.Mesh(ringGeo, this.rightRingMat);
    this.overlayGroup.add(this.leftFootRing, this.rightFootRing);

    // CoM Plumb laser
    const comLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.9, 0),
      new THREE.Vector3(0, 0.005, 0),
    ]);
    this.comLine = new THREE.Line(
      comLineGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 }),
    );
    this.comDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.055, 20).rotateX(-Math.PI * 0.5),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 }),
    );
    this.comDisc.position.y = 0.005;
    this.overlayGroup.add(this.comLine, this.comDisc);

    // Skeleton bone lines overlay
    this.skeletonGroup = new THREE.Group();
    this.skeletonGroup.visible = false;
    this.overlayGroup.add(this.skeletonGroup);

    // Motion trails
    this.trailGroup = new THREE.Group();
    this.overlayGroup.add(this.trailGroup);

    const createTrail = (color: number) => {
      const positions = new Float32Array(TRAIL_POINTS * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setDrawRange(0, 0);
      const line = new THREE.Line(
        geo,
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.75 }),
      );
      line.frustumCulled = false;
      this.trailGroup.add(line);
      return { line, positions, count: 0 };
    };

    this.trails = {
      leftAnkle: createTrail(isProper ? 0x22c55e : 0xef4444),
      rightAnkle: createTrail(isProper ? 0x38bdf8 : 0xf97316),
      leftWrist: createTrail(0xf59e0b),
      head: createTrail(0xe2e8f0),
    };
  }

  setVisible(visible: boolean): void {
    this.bones.root.visible = visible;
  }

  clearTrails(): void {
    for (const t of Object.values(this.trails)) {
      t.count = 0;
      t.line.geometry.setDrawRange(0, 0);
    }
  }

  /**
   * Applies an evaluated biomechanical (or naive) pose to the articulated 3D hierarchy
   * and refreshes all diagnostic overlays.
   */
  applyPose(pose: EvaluatedPose, overlays: RigOverlayOptions, recordTrail: boolean): void {
    const b = this.bones;

    b.pelvis.position.copy(pose.pelvisPos);
    b.pelvis.rotation.copy(pose.pelvisRot);

    b.spine.rotation.copy(pose.spineRot);
    b.chest.rotation.copy(pose.chestRot);
    b.neck.rotation.copy(pose.neckRot);
    b.head.rotation.copy(pose.headRot);

    // Legs
    b.leftHip.rotation.copy(pose.leftHipRot);
    b.leftKnee.rotation.set(pose.leftKneeFlexRad, 0, 0, 'YXZ');
    b.leftAnkle.rotation.copy(pose.leftAnkleRot);

    b.rightHip.rotation.copy(pose.rightHipRot);
    b.rightKnee.rotation.set(pose.rightKneeFlexRad, 0, 0, 'YXZ');
    b.rightAnkle.rotation.copy(pose.rightAnkleRot);

    // Arms (negative X bends elbow forward; Y rotates forearm pronation/supination)
    b.leftShoulder.rotation.copy(pose.leftShoulderRot);
    b.leftElbow.rotation.set(-pose.leftElbowFlexRad, 0, 0, 'YXZ');
    b.leftForearm.rotation.set(0, pose.leftForearmTwistRad, 0, 'YXZ');
    b.leftWrist.rotation.copy(pose.leftWristRot);
    b.leftFingers.rotation.set(0, 0, -pose.handCurl * 0.72);

    b.rightShoulder.rotation.copy(pose.rightShoulderRot);
    b.rightElbow.rotation.set(-pose.rightElbowFlexRad, 0, 0, 'YXZ');
    b.rightForearm.rotation.set(0, pose.rightForearmTwistRad, 0, 'YXZ');
    b.rightWrist.rotation.copy(pose.rightWristRot);
    b.rightFingers.rotation.set(0, 0, pose.handCurl * 0.72);

    // Update world matrices for accurate trail & overlay placement
    this.group.updateMatrixWorld(true);

    // -----------------------------------------------------------------------
    // Joint ROM Violation Glow (Tip 3)
    // -----------------------------------------------------------------------
    const breachedJoints = new Set<string>();
    if (overlays.showViolationGlow) {
      for (const ev of pose.clampEvents) {
        const outOfRange = ev.clampedDeg < ev.minDeg - 0.15 || ev.clampedDeg > ev.maxDeg + 0.15;
        if (outOfRange) {
          breachedJoints.add(ev.joint);
        }
      }
    }
    for (const [jointName, mesh] of this.jointMeshes.entries()) {
      if (breachedJoints.has(jointName)) {
        mesh.material = this.breachJointMat;
      } else {
        mesh.material = overlays.showClayMode ? this.clayMat : this.defaultJointMat;
      }
    }

    // -----------------------------------------------------------------------
    // Foot Contact IK Rings (Tip 4)
    // -----------------------------------------------------------------------
    this.leftFootRing.visible = overlays.showFootContacts;
    this.rightFootRing.visible = overlays.showFootContacts;
    if (overlays.showFootContacts) {
      this.updateFootRing(this.leftFootRing, this.leftRingMat, pose.leftFoot);
      this.updateFootRing(this.rightFootRing, this.rightRingMat, pose.rightFoot);
    }

    // -----------------------------------------------------------------------
    // CoM Plumb Line & Gaze Ray (Tip 5)
    // -----------------------------------------------------------------------
    this.comLine.visible = overlays.showComPlumb;
    this.comDisc.visible = overlays.showComPlumb;
    this.gazeLine.visible = overlays.showComPlumb;
    if (overlays.showComPlumb) {
      const posAttr = this.comLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      posAttr.setXYZ(0, pose.pelvisPos.x, pose.pelvisPos.y, pose.pelvisPos.z);
      posAttr.setXYZ(1, pose.pelvisPos.x, 0.006, pose.pelvisPos.z);
      posAttr.needsUpdate = true;
      this.comDisc.position.set(pose.pelvisPos.x, 0.006, pose.pelvisPos.z);
    }

    // -----------------------------------------------------------------------
    // Clay Silhouette Check & X-Ray Skeleton Mode
    // -----------------------------------------------------------------------
    for (const entry of this.bodyMeshes) {
      entry.mesh.visible = !overlays.showSkeleton;
      entry.mesh.material = overlays.showClayMode ? this.clayMat : entry.baseMat;
    }
    this.skeletonGroup.visible = overlays.showSkeleton;
    if (overlays.showSkeleton) {
      this.rebuildSkeletonLines();
    }

    // -----------------------------------------------------------------------
    // Motion Trails
    // -----------------------------------------------------------------------
    this.trailGroup.visible = overlays.showTrails;
    if (overlays.showTrails && recordTrail) {
      const tmp = new THREE.Vector3();
      this.pushTrailPoint(this.trails.leftAnkle, b.leftAnkle.getWorldPosition(tmp));
      this.pushTrailPoint(this.trails.rightAnkle, b.rightAnkle.getWorldPosition(tmp));
      this.pushTrailPoint(this.trails.leftWrist, b.leftWrist.getWorldPosition(tmp));
      this.pushTrailPoint(this.trails.head, b.head.getWorldPosition(tmp));
    }
  }

  private updateFootRing(
    ring: THREE.Mesh,
    mat: THREE.MeshBasicMaterial,
    foot: EvaluatedPose['leftFoot'],
  ): void {
    ring.position.set(foot.contactWorldPos.x, 0.006, foot.contactWorldPos.z);
    if (foot.groundClearanceM < -0.008) {
      mat.color.setHex(0xef4444); // Ground penetration crimson
      mat.opacity = 0.92;
      ring.scale.setScalar(1.18);
    } else if (foot.isStance && foot.ikWeight > 0.5) {
      mat.color.setHex(0x22c55e); // Locked IK stance emerald
      mat.opacity = 0.9;
      ring.scale.setScalar(1.0);
    } else if (foot.isStance) {
      mat.color.setHex(0xef4444); // Ungrounded sliding stance
      mat.opacity = 0.72;
      ring.scale.setScalar(0.95);
    } else {
      mat.color.setHex(0xf59e0b); // FK swing projection amber
      mat.opacity = 0.32;
      ring.scale.setScalar(0.75);
    }
  }

  private pushTrailPoint(
    trail: { line: THREE.Line; positions: Float32Array; count: number },
    worldPos: THREE.Vector3,
  ): void {
    const arr = trail.positions;
    if (trail.count < TRAIL_POINTS) {
      const idx = trail.count * 3;
      arr[idx] = worldPos.x;
      arr[idx + 1] = worldPos.y;
      arr[idx + 2] = worldPos.z;
      trail.count++;
    } else {
      arr.copyWithin(0, 3);
      const idx = (TRAIL_POINTS - 1) * 3;
      arr[idx] = worldPos.x;
      arr[idx + 1] = worldPos.y;
      arr[idx + 2] = worldPos.z;
    }
    const attr = trail.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    trail.line.geometry.setDrawRange(0, trail.count);
  }

  private rebuildSkeletonLines(): void {
    while (this.skeletonGroup.children.length > 0) {
      const c = this.skeletonGroup.children.pop()!;
      if (c instanceof THREE.LineSegments) {
        c.geometry.dispose();
        (c.material as THREE.Material).dispose();
      }
    }
    const b = this.bones;
    const pairs: Array<[THREE.Object3D, THREE.Object3D]> = [
      [b.pelvis, b.spine],
      [b.spine, b.chest],
      [b.chest, b.neck],
      [b.neck, b.head],
      [b.pelvis, b.leftHip],
      [b.leftHip, b.leftKnee],
      [b.leftKnee, b.leftAnkle],
      [b.pelvis, b.rightHip],
      [b.rightHip, b.rightKnee],
      [b.rightKnee, b.rightAnkle],
      [b.chest, b.leftShoulder],
      [b.leftShoulder, b.leftElbow],
      [b.leftElbow, b.leftWrist],
      [b.chest, b.rightShoulder],
      [b.rightShoulder, b.rightElbow],
      [b.rightElbow, b.rightWrist],
    ];
    const pts: number[] = [];
    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    for (const [a, d] of pairs) {
      a.getWorldPosition(vA);
      d.getWorldPosition(vB);
      pts.push(vA.x, vA.y, vA.z, vB.x, vB.y, vB.z);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const lines = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color: this.mode === 'biomechanical' ? 0x38bdf8 : 0xf97316 }),
    );
    this.skeletonGroup.add(lines);
  }
}
