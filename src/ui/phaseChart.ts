import { DEG_TO_RAD } from '../biomechanics/limits.ts';
import type { GaitParams } from '../biomechanics/types.ts';

/**
 * Renders a crisp inline SVG showing Tip 6 cascading phase timing offsets
 * across Shoulder (cyan), Elbow (emerald), and Wrist (amber) over one gait cycle,
 * with a live vertical playhead synced to the current animation phase.
 */
export function renderArmPhaseSVG(params: GaitParams, currentPhase: number): string {
  const width = 320;
  const height = 84;
  const padX = 8;
  const padY = 10;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;
  const midY = padY + plotH * 0.5;

  const samples = 48;
  const buildPath = (lagDeg: number, scale: number) => {
    const lagRad = lagDeg * DEG_TO_RAD;
    const pts: string[] = [];
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const x = padX + u * plotW;
      const val = -Math.cos(Math.PI * 2 * u - lagRad) * scale;
      const y = midY - val * (plotH * 0.44);
      pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ');
  };

  const shoulderPath = buildPath(0, 1.0);
  const elbowPath = buildPath(params.elbowLagDeg, 0.78);
  const wristPath = buildPath(params.wristLagDeg, 0.56);
  const playX = padX + currentPhase * plotW;

  return `<svg viewBox="0 0 ${width} ${height}" class="phase-svg" role="img" aria-label="Shoulder, elbow, and wrist timing phase offsets">
    <line x1="${padX}" y1="${midY}" x2="${width - padX}" y2="${midY}" stroke="rgba(255,255,255,0.09)" stroke-dasharray="3 3" />
    <path d="${shoulderPath}" fill="none" stroke="#38bdf8" stroke-width="2" />
    <path d="${elbowPath}" fill="none" stroke="#22c55e" stroke-width="1.8" />
    <path d="${wristPath}" fill="none" stroke="#f59e0b" stroke-width="1.6" stroke-dasharray="4 2" />
    <line x1="${playX.toFixed(1)}" y1="4" x2="${playX.toFixed(1)}" y2="${height - 4}" stroke="#eef0f3" stroke-width="1.3" opacity="0.85" />
    <circle cx="${playX.toFixed(1)}" cy="${midY}" r="2.8" fill="#eef0f3" />
  </svg>`;
}
