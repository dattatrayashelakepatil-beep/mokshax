import type { QualityTier, ViewportTier } from './types'
export type { QualityTier, ViewportTier }

export interface QualityAdaptationInput {
  fps: number
  currentTier: QualityTier
  lowFpsStrikes: number
  highFpsStreak: number
  isSoftwareGl: boolean
}

export interface QualityAdaptationResult {
  nextTier: QualityTier
  changed: boolean
  lowFpsStrikes: number
  highFpsStreak: number
}

/**
 * Pure DPR cap resolver: preserves crisp HiDPI presentation while capping
 * GPU fragment fill-rate so desktop, tablet, and mobile maintain smooth frame pacing.
 */
export function resolveDprCap(
  tier: QualityTier,
  viewportTier: ViewportTier,
  isSoftwareGl: boolean
): number {
  if (isSoftwareGl) return 1.0
  if (tier === 'performance') return 1.0
  if (tier === 'balanced') {
    return viewportTier === 'mobile' ? 1.15 : 1.25
  }
  if (tier === 'ultra') {
    return viewportTier === 'desktop' ? 1.75 : viewportTier === 'tablet' ? 1.5 : 1.35
  }
  return viewportTier === 'desktop' ? 1.5 : viewportTier === 'tablet' ? 1.35 : 1.25
}

/**
 * Hysteresis-guarded adaptive quality tier controller.
 * Steps down promptly after sustained low FPS (< 42 FPS) and only steps back up
 * after prolonged 55+ FPS stability so quality never oscillates.
 */
export function computeAdaptiveQualityStep(
  input: QualityAdaptationInput
): QualityAdaptationResult {
  if (input.isSoftwareGl) {
    return {
      nextTier: 'performance',
      changed: input.currentTier !== 'performance',
      lowFpsStrikes: 0,
      highFpsStreak: 0,
    }
  }

  let { lowFpsStrikes, highFpsStreak } = input
  let nextTier: QualityTier = input.currentTier

  if (input.fps < 42) {
    lowFpsStrikes += 1
    highFpsStreak = 0
    if (lowFpsStrikes >= 2) {
      lowFpsStrikes = 0
      if (input.currentTier === 'ultra') {
        nextTier = 'high'
      } else if (input.currentTier === 'high') {
        nextTier = 'balanced'
      } else if (input.currentTier === 'balanced') {
        nextTier = 'performance'
      }
    }
  } else if (input.fps >= 55) {
    highFpsStreak += 1
    lowFpsStrikes = 0
    if (highFpsStreak >= 5) {
      highFpsStreak = 0
      if (input.currentTier === 'performance') {
        nextTier = 'balanced'
      } else if (input.currentTier === 'balanced') {
        nextTier = 'high'
      } else if (input.currentTier === 'high') {
        nextTier = 'ultra'
      }
    }
  } else {
    lowFpsStrikes = Math.max(0, lowFpsStrikes - 1)
    highFpsStreak = 0
  }

  return {
    nextTier,
    changed: nextTier !== input.currentTier,
    lowFpsStrikes,
    highFpsStreak,
  }
}

/**
 * Detects large discontinuities in bone anchor positions (e.g. Skip Intro or instant
 * section navigation) so 3D flame ribbons re-seed cleanly instead of kinking across the viewport.
 */
export function shouldResetRibbonStream(headJumpDistSq: number, phoenixScale: number): boolean {
  const safeScale = Math.max(0.35, phoenixScale)
  const maxStep = 1.15 * safeScale
  return headJumpDistSq > maxStep * maxStep
}

/**
 * Determines whether the Phoenix Fire VFX system can enter GPU zero-upload sleep
 * when the Phoenix is dissolved and all world-space sparks have naturally expired.
 */
export function shouldFireSystemSleep(
  phoenixVisibleNow: boolean,
  activeTrailCount: number,
  buffersAlreadyZeroed: boolean
): { skipDynamicUpdates: boolean; needsFinalZeroPass: boolean } {
  if (phoenixVisibleNow || activeTrailCount > 0) {
    return { skipDynamicUpdates: false, needsFinalZeroPass: false }
  }
  if (!buffersAlreadyZeroed) {
    return { skipDynamicUpdates: false, needsFinalZeroPass: true }
  }
  return { skipDynamicUpdates: true, needsFinalZeroPass: false }
}
