import type { AnatomicalLimits, BiomechanicsPreset, GaitPresetId } from './types.ts';

export const DEFAULT_ANATOMICAL_LIMITS: AnatomicalLimits = {
  enabled: true,
  elbowFlexion: { min: 2, max: 142 },
  wristFlexion: { min: -65, max: 70 },
  wristDeviation: { min: -20, max: 32 },
  forearmPronation: { min: -75, max: 80 },
  kneeFlexion: { min: 2, max: 138 },
  anklePitch: { min: -38, max: 52 },
  hipFlexion: { min: -28, max: 118 },
  spineYaw: { min: -32, max: 32 },
  neckYaw: { min: -60, max: 60 },
};

export function cloneLimits(limits: AnatomicalLimits): AnatomicalLimits {
  return {
    enabled: limits.enabled,
    elbowFlexion: { ...limits.elbowFlexion },
    wristFlexion: { ...limits.wristFlexion },
    wristDeviation: { ...limits.wristDeviation },
    forearmPronation: { ...limits.forearmPronation },
    kneeFlexion: { ...limits.kneeFlexion },
    anklePitch: { ...limits.anklePitch },
    hipFlexion: { ...limits.hipFlexion },
    spineYaw: { ...limits.spineYaw },
    neckYaw: { ...limits.neckYaw },
  };
}

export const BIOMECHANICS_PRESETS: BiomechanicsPreset[] = [
  {
    id: 'natural-walk',
    name: 'Natural Human Walk',
    category: 'Walk',
    summary: 'Inverted-pendulum gait at 112 SPM with 62% stance duty factor and double-support overlap.',
    biomechanicsBrief: {
      mechanicsModel:
        'Inverted pendulum: Center of Mass (CoM) rises to its apex during mid-stance (25% / 75%) and drops to its trough during double-support heel strike (0% / 50%), exchanging potential and kinetic energy.',
      gaitPhases:
        'Heel strike (0–10%) → Flat foot loading (10–35%) → Mid-stance vault (35–48%) → Heel-off push (48–62%) → Hip-driven FK swing recovery (62–100%). Double support occupies ~24% of the cycle.',
      spinalCoupling:
        'Pelvis rotates ~8° forward toward the swinging leg while the thoracic ribcage counter-rotates in opposite phase to cancel whole-body angular momentum. Head stabilizes horizontal gaze.',
      armChainNotes:
        'Arms act as passive-coupled pendulums opposing ipsilateral legs. Elbow lags shoulder by ~28° and flexes slightly more on forward swing; wrist trails by ~54° within ±20° radial/ulnar deviation.',
      typicalFailureMode:
        'Naive AI prompts generate pure FK sinusoids causing 500+ mm/s foot skating, locked hips/chest, backwards elbow hyperextension, and snapping loop seams.',
    },
    params: {
      cadenceSpm: 112,
      strideLengthM: 1.38,
      torsoLeanDeg: 4.5,
      dutyFactor: 0.62,
      verticalBounceCm: 4.4,
      stepWidthCm: 17,
      footClearanceCm: 7.5,
      pelvisHeightOffsetCm: -3.0,
      asymmetry: 0,
      useFootPlantIK: true,
      ikSoftExtension: 0.65,
      pelvisYawDeg: 8.5,
      pelvisObliquityDeg: 4.2,
      pelvisSwayCm: 2.6,
      torsoCounterRotationRatio: 1.05,
      headStabilizationGain: 0.88,
      armSwingDeg: 24,
      elbowBaseFlexionDeg: 18,
      elbowLagDeg: 28,
      wristLagDeg: 54,
      wristFollowThroughDeg: 12,
      handCurl: 0.72,
      limits: cloneLimits(DEFAULT_ANATOMICAL_LIMITS),
    },
  },
  {
    id: 'power-walk',
    name: 'Brisk Power Walk',
    category: 'Walk',
    summary: 'High-cadence purposeful walk (134 SPM) with stronger pelvic drive and brisk elbow flexion.',
    biomechanicsBrief: {
      mechanicsModel:
        'Accelerated inverted pendulum approaching the walk-to-run Froude transition (~0.5). Shorter double-support window (12%) demands crisp heel-strike roll and faster hip flexor swing recovery.',
      gaitPhases:
        'Duty factor drops to 56%. Stance knee accepts impact with ~14° flexion before rapid plantarflexion push-off at terminal stance.',
      spinalCoupling:
        'Higher stride velocity increases pelvis axial rotation (~12°) and crisp thoracic counter-twist (~13°) to neutralize ground reaction yaw torque.',
      armChainNotes:
        'Higher baseline elbow flexion (42°) shortens arm moment of inertia to match faster 134 SPM cadence; wrist maintains neutral radial/ulnar lock with ~48° phase follow-through.',
      typicalFailureMode:
        'Unclamped rigs swing elbows straight back into hyperextension and over-extend stance knees into violent IK snaps.',
    },
    params: {
      cadenceSpm: 134,
      strideLengthM: 1.56,
      torsoLeanDeg: 7.5,
      dutyFactor: 0.56,
      verticalBounceCm: 5.2,
      stepWidthCm: 15.5,
      footClearanceCm: 9.5,
      pelvisHeightOffsetCm: -4.2,
      asymmetry: 0,
      useFootPlantIK: true,
      ikSoftExtension: 0.72,
      pelvisYawDeg: 11.5,
      pelvisObliquityDeg: 5.0,
      pelvisSwayCm: 2.1,
      torsoCounterRotationRatio: 1.12,
      headStabilizationGain: 0.9,
      armSwingDeg: 34,
      elbowBaseFlexionDeg: 42,
      elbowLagDeg: 24,
      wristLagDeg: 48,
      wristFollowThroughDeg: 10,
      handCurl: 0.82,
      limits: cloneLimits(DEFAULT_ANATOMICAL_LIMITS),
    },
  },
  {
    id: 'athletic-jog',
    name: 'Athletic Jog',
    category: 'Run',
    summary: 'Spring-mass running gait (168 SPM) with 38% stance duty factor and true airborne flight phase.',
    biomechanicsBrief: {
      mechanicsModel:
        'Spring-mass running model: inverted compared to walking! CoM hits its LOWEST point at mid-stance (absorbing impact in knee/ankle springs) and reaches its PEAK during airborne flight phases.',
      gaitPhases:
        'Duty factor 38% (< 50%) creates two flight windows per cycle. Mid-foot strike beneath CoM minimizes braking impulse; swing leg folds knee to ~85° to reduce hip swing inertia.',
      spinalCoupling:
        'Forward sagittal lean (~11°) aligns ground reaction force through the CoM. Thoracic counter-rotation stays compact and responsive while head stays rock-steady.',
      armChainNotes:
        'Elbows flex near 82° for compact high-frequency pump; shoulder-to-elbow-to-wrist lag tightens (20° / 42°) so hands remain controlled without flailing.',
      typicalFailureMode:
        'Bad prompts use walking CoM phase (bouncing up on mid-stance instead of compressing), causing moon-bounce float and severe foot sliding during stance.',
    },
    params: {
      cadenceSpm: 168,
      strideLengthM: 2.08,
      torsoLeanDeg: 11.5,
      dutyFactor: 0.38,
      verticalBounceCm: 8.5,
      stepWidthCm: 12.5,
      footClearanceCm: 19.0,
      pelvisHeightOffsetCm: -7.0,
      asymmetry: 0,
      useFootPlantIK: true,
      ikSoftExtension: 0.75,
      pelvisYawDeg: 10.5,
      pelvisObliquityDeg: 4.5,
      pelvisSwayCm: 1.5,
      torsoCounterRotationRatio: 1.15,
      headStabilizationGain: 0.92,
      armSwingDeg: 42,
      elbowBaseFlexionDeg: 82,
      elbowLagDeg: 20,
      wristLagDeg: 42,
      wristFollowThroughDeg: 9,
      handCurl: 0.9,
      limits: cloneLimits(DEFAULT_ANATOMICAL_LIMITS),
    },
  },
  {
    id: 'sprint',
    name: 'Explosive Sprint',
    category: 'Run',
    summary: 'High-power sprint (194 SPM, 2.9m stride) with 27% forefoot ground contact and aggressive lean.',
    biomechanicsBrief: {
      mechanicsModel:
        'High-stiffness spring-mass drive: brief forefoot contact (27% duty factor) followed by long ballistic flight. High knee drive (+80° hip flexion) maximizes vertical ground reaction impulse.',
      gaitPhases:
        'Rapid forefoot strike → stiff elastic compression → explosive triple extension (hip, knee, ankle) → high-heel recovery swing (knee flexion ~118°).',
      spinalCoupling:
        'Pronounced 18° forward torso lean shifts CoM ahead of base of support. Strong upper-body counter-torque offsets massive hip extension forces.',
      armChainNotes:
        'Powerful cheek-to-hip shoulder drive (58°) with ~92° elbow bend, subtle extension at rear sweep, and tight wrist stabilization preventing lateral hand whip.',
      typicalFailureMode:
        'Without anatomical clamping and soft knee IK, sprint animations violently snap knees backward at push-off and twist wrists past 60°.',
    },
    params: {
      cadenceSpm: 194,
      strideLengthM: 2.9,
      torsoLeanDeg: 18.0,
      dutyFactor: 0.27,
      verticalBounceCm: 9.8,
      stepWidthCm: 10.0,
      footClearanceCm: 28.0,
      pelvisHeightOffsetCm: -9.0,
      asymmetry: 0,
      useFootPlantIK: true,
      ikSoftExtension: 0.82,
      pelvisYawDeg: 13.0,
      pelvisObliquityDeg: 4.8,
      pelvisSwayCm: 1.1,
      torsoCounterRotationRatio: 1.2,
      headStabilizationGain: 0.93,
      armSwingDeg: 56,
      elbowBaseFlexionDeg: 92,
      elbowLagDeg: 18,
      wristLagDeg: 36,
      wristFollowThroughDeg: 8,
      handCurl: 0.6,
      limits: cloneLimits(DEFAULT_ANATOMICAL_LIMITS),
    },
  },
  {
    id: 'stealth-crouch',
    name: 'Stealth Crouch Walk',
    category: 'Stylized / Clinical',
    summary: 'Low-CoM tactical creep (86 SPM) with deeply flexed knees, damped bounce, and controlled hands.',
    biomechanicsBrief: {
      mechanicsModel:
        'Compliant-leg flat-trajectory gait: pelvis drops 17 cm and knees remain continuously flexed (25°–75°) to absorb footfall impact and keep head elevation nearly flat.',
      gaitPhases:
        'Extended 66% duty factor maximizes continuous balance control. Soft toe-to-heel / flat-foot placement reduces impulse noise; slow controlled FK swing keeps foot low.',
      spinalCoupling:
        '19° forward thoracic lean brings shoulders over toes while neck extends upward (head stabilization 95%) to maintain a locked horizontal sightline.',
      armChainNotes:
        'Compact elbows (~62° flexion) held ready for balance; low swing amplitude with slow, damped wrist follow-through.',
      typicalFailureMode:
        'Unconstrained AI rigs dip crouched knees into the floor or allow pelvis bounce to bob the head up and down like a normal walk.',
    },
    params: {
      cadenceSpm: 86,
      strideLengthM: 1.02,
      torsoLeanDeg: 19.0,
      dutyFactor: 0.66,
      verticalBounceCm: 1.6,
      stepWidthCm: 21.0,
      footClearanceCm: 6.5,
      pelvisHeightOffsetCm: -12.5,
      asymmetry: 0,
      useFootPlantIK: true,
      ikSoftExtension: 0.5,
      pelvisYawDeg: 10.0,
      pelvisObliquityDeg: 3.0,
      pelvisSwayCm: 3.4,
      torsoCounterRotationRatio: 0.9,
      headStabilizationGain: 0.95,
      armSwingDeg: 16,
      elbowBaseFlexionDeg: 62,
      elbowLagDeg: 32,
      wristLagDeg: 58,
      wristFollowThroughDeg: 9,
      handCurl: 0.68,
      limits: cloneLimits(DEFAULT_ANATOMICAL_LIMITS),
    },
  },
  {
    id: 'heavy-limp',
    name: 'Injured / Heavy Limp',
    category: 'Stylized / Clinical',
    summary: 'Antalgic asymmetric gait (78 SPM) shifting load rapidly off the guarded right leg.',
    biomechanicsBrief: {
      mechanicsModel:
        'Antalgic asymmetric pendulum: stance duration and CoM drop become uneven between left (strong) and right (guarded) sides to unload weight quickly.',
      gaitPhases:
        'Left foot bears prolonged stance while right leg exhibits truncated swing and careful guarded placement; lateral pelvis sway intensifies to shift CoM over the healthy hip.',
      spinalCoupling:
        'Exaggerated pelvic obliquity (9.5°) and lateral trunk compensation lean over the weight-bearing hip; head still stabilizes horizontal gaze.',
      armChainNotes:
        'Outward compensatory arm balance with slower heavy pendulum lag (36° elbow, 64° wrist) to counter asymmetric trunk momentum.',
      typicalFailureMode:
        'Asymmetric prompts frequently break loop continuity at frame 0/100% and cause the guarded foot to hover or sink underground.',
    },
    params: {
      cadenceSpm: 78,
      strideLengthM: 0.92,
      torsoLeanDeg: 9.0,
      dutyFactor: 0.65,
      verticalBounceCm: 6.2,
      stepWidthCm: 22.0,
      footClearanceCm: 6.0,
      pelvisHeightOffsetCm: -7.5,
      asymmetry: 0.42,
      useFootPlantIK: true,
      ikSoftExtension: 0.65,
      pelvisYawDeg: 9.5,
      pelvisObliquityDeg: 9.5,
      pelvisSwayCm: 4.8,
      torsoCounterRotationRatio: 0.85,
      headStabilizationGain: 0.84,
      armSwingDeg: 22,
      elbowBaseFlexionDeg: 30,
      elbowLagDeg: 36,
      wristLagDeg: 64,
      wristFollowThroughDeg: 14,
      handCurl: 0.78,
      limits: cloneLimits(DEFAULT_ANATOMICAL_LIMITS),
    },
  },
  {
    id: 'swagger-strut',
    name: 'Confident Swagger Strut',
    category: 'Stylized / Clinical',
    summary: 'Stylized upright strut (100 SPM) with slight rearward poise, bold counter-twist, and loose wrist follow-through.',
    biomechanicsBrief: {
      mechanicsModel:
        'Stylized upright inverted pendulum with -2° chest-up poise, bold pelvic yaw (14°), and narrow catwalk step width (12 cm) creating crisp hip obliquity.',
      gaitPhases:
        'Deliberate 62% stance with smooth heel-to-toe roll and confident unhurried swing clearance.',
      spinalCoupling:
        'Amplified pelvis–ribcage counter-rotation (1.2x) gives unmistakable shoulder roll while 92% head stabilization maintains cool, steady eye contact.',
      armChainNotes:
        'Relaxed low elbows (14°) with generous cascading follow-through (34° elbow lag, 62° wrist lag) clamped safely inside wrist ROM limits so hands look fluid, never broken.',
      typicalFailureMode:
        'Stylized prompts easily exceed wrist ulnar/radial deviation limits and create rubbery broken hands when follow-through is unclamped.',
    },
    params: {
      cadenceSpm: 100,
      strideLengthM: 1.44,
      torsoLeanDeg: -1.5,
      dutyFactor: 0.62,
      verticalBounceCm: 4.8,
      stepWidthCm: 12.5,
      footClearanceCm: 8.5,
      pelvisHeightOffsetCm: -4.2,
      asymmetry: 0,
      useFootPlantIK: true,
      ikSoftExtension: 0.65,
      pelvisYawDeg: 14.0,
      pelvisObliquityDeg: 6.8,
      pelvisSwayCm: 3.2,
      torsoCounterRotationRatio: 1.22,
      headStabilizationGain: 0.92,
      armSwingDeg: 30,
      elbowBaseFlexionDeg: 14,
      elbowLagDeg: 34,
      wristLagDeg: 62,
      wristFollowThroughDeg: 18,
      handCurl: 0.65,
      limits: cloneLimits(DEFAULT_ANATOMICAL_LIMITS),
    },
  },
];

export function getPresetById(id: GaitPresetId): BiomechanicsPreset {
  return BIOMECHANICS_PRESETS.find((p) => p.id === id) ?? BIOMECHANICS_PRESETS[0];
}

export function clonePresetParams(preset: BiomechanicsPreset): BiomechanicsPreset['params'] {
  return {
    ...preset.params,
    limits: cloneLimits(preset.params.limits),
  };
}
