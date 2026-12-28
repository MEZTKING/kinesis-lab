/**
 * Anthropometric skeleton dimensions for the 1.76 m reference humanoid rig.
 * Coordinate convention (right-handed, Y-up):
 *   +Y = Up (ground contact plane at y = 0.0)
 *   +Z = Forward (character faces & travels along +Z)
 *   +X = Character Left (right-hand rule: +Y x +Z = +X)
 */
export interface RigDimensions {
  readonly totalHeight: number;
  readonly pelvisRestHeight: number;
  readonly hipHalfWidth: number;
  readonly thighLength: number;
  readonly shinLength: number;
  readonly ankleHeight: number;
  readonly footLength: number;
  readonly heelOffset: number;
  readonly toeBallOffset: number;
  readonly spineLength: number;
  readonly chestLength: number;
  readonly neckLength: number;
  readonly headRadius: number;
  readonly shoulderHalfWidth: number;
  readonly upperArmLength: number;
  readonly forearmLength: number;
  readonly handLength: number;
}

export const RIG_DIMENSIONS: RigDimensions = {
  totalHeight: 1.76,
  pelvisRestHeight: 0.94,
  hipHalfWidth: 0.095,
  thighLength: 0.455,
  shinLength: 0.445,
  ankleHeight: 0.082,
  footLength: 0.24,
  heelOffset: 0.055,
  toeBallOffset: 0.145,
  spineLength: 0.22,
  chestLength: 0.24,
  neckLength: 0.085,
  headRadius: 0.105,
  shoulderHalfWidth: 0.205,
  upperArmLength: 0.30,
  forearmLength: 0.26,
  handLength: 0.175,
} as const;

export const MAX_LEG_REACH = RIG_DIMENSIONS.thighLength + RIG_DIMENSIONS.shinLength;
