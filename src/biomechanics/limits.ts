import type { AngleLimitDeg, AnatomicalLimits, LimitClampEvent } from './types.ts';

export const DEG_TO_RAD = Math.PI / 180;
export const RAD_TO_DEG = 180 / Math.PI;

/**
 * Clamps a raw joint angle (in degrees) against an anatomical ROM limit
 * and records telemetry whenever a limit is exceeded (even if clamping is disabled,
 * so the QA auditor can still flag violations).
 */
export function applyAnatomicalLimit(
  joint: string,
  axis: string,
  rawDeg: number,
  limit: AngleLimitDeg,
  enforce: boolean,
  events: LimitClampEvent[],
): number {
  const exceeded = rawDeg < limit.min || rawDeg > limit.max;
  const clampedDeg = enforce ? Math.min(limit.max, Math.max(limit.min, rawDeg)) : rawDeg;

  events.push({
    joint,
    axis,
    rawDeg,
    clampedDeg,
    minDeg: limit.min,
    maxDeg: limit.max,
    exceeded,
  });

  return clampedDeg;
}

/**
 * Smooth soft-knee clamping near the outer 12% of a joint's anatomical range
 * so hitting a physiological stop feels damped rather than a sharp velocity corner.
 */
export function softClampDeg(rawDeg: number, limit: AngleLimitDeg, marginDeg = 4): number {
  const span = limit.max - limit.min;
  const effectiveMargin = Math.min(marginDeg, span * 0.2);
  if (effectiveMargin <= 0) {
    return Math.min(limit.max, Math.max(limit.min, rawDeg));
  }

  const upperSoft = limit.max - effectiveMargin;
  const lowerSoft = limit.min + effectiveMargin;

  if (rawDeg > upperSoft) {
    const excess = rawDeg - upperSoft;
    return upperSoft + effectiveMargin * Math.tanh(excess / effectiveMargin);
  }
  if (rawDeg < lowerSoft) {
    const excess = lowerSoft - rawDeg;
    return lowerSoft - effectiveMargin * Math.tanh(excess / effectiveMargin);
  }
  return rawDeg;
}

export interface JointLimitDescriptor {
  key: Exclude<keyof AnatomicalLimits, 'enabled'>;
  label: string;
  unit: string;
  anatomyNote: string;
  sliderMin: number;
  sliderMax: number;
}

export const JOINT_LIMIT_DESCRIPTORS: JointLimitDescriptor[] = [
  {
    key: 'elbowFlexion',
    label: 'Elbow Flexion',
    unit: '°',
    anatomyNote: 'Prevents backward elbow hyperextension (< 0°) during rear arm swing.',
    sliderMin: -25,
    sliderMax: 160,
  },
  {
    key: 'wristFlexion',
    label: 'Wrist Flex / Ext',
    unit: '°',
    anatomyNote: 'Keeps wrist follow-through within natural dorsal/palmar range.',
    sliderMin: -95,
    sliderMax: 95,
  },
  {
    key: 'wristDeviation',
    label: 'Wrist Radial / Ulnar',
    unit: '°',
    anatomyNote: 'Critical fix for broken AI hands: radial (-20°) / ulnar (+32°) cap.',
    sliderMin: -55,
    sliderMax: 55,
  },
  {
    key: 'forearmPronation',
    label: 'Forearm Twist',
    unit: '°',
    anatomyNote: 'Prevents candy-wrapper forearm mesh collapse.',
    sliderMin: -120,
    sliderMax: 120,
  },
  {
    key: 'kneeFlexion',
    label: 'Knee Flexion',
    unit: '°',
    anatomyNote: 'Hinge joint: strictly >= 0° to eliminate backward knee snapping.',
    sliderMin: -20,
    sliderMax: 155,
  },
  {
    key: 'anklePitch',
    label: 'Ankle Dorsi / Plantar',
    unit: '°',
    anatomyNote: 'Caps heel-strike dorsiflexion and push-off plantarflexion.',
    sliderMin: -45,
    sliderMax: 65,
  },
  {
    key: 'hipFlexion',
    label: 'Hip Flex / Ext',
    unit: '°',
    anatomyNote: 'Constrains sagittal hip swing to realistic anatomical reach.',
    sliderMin: -50,
    sliderMax: 140,
  },
  {
    key: 'spineYaw',
    label: 'Thoracic Twist',
    unit: '°',
    anatomyNote: 'Limits axial ribcage counter-rotation against the pelvis.',
    sliderMin: -60,
    sliderMax: 60,
  },
];
