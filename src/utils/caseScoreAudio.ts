export const DUCK_VOLUME_RATIO = 0.22;
export const DUCK_RAMP_MS = 320;
export const DEFAULT_BASE_VOLUME = 0.45;

export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_BASE_VOLUME;
  return Math.min(1, Math.max(0, Math.round(value * 1000) / 1000));
}

export function computeEffectiveGain(
  baseVolume: number,
  isDucked: boolean,
  isMuted: boolean
): number {
  if (isMuted) return 0;
  const clamped = clampVolume(baseVolume);
  const scaled = isDucked ? clamped * DUCK_VOLUME_RATIO : clamped;
  return Math.round(scaled * 1000) / 1000;
}
