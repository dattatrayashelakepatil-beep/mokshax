import type { QualityTier } from './types'

export type LoaderVisualMode = 'css-rich' | 'css-balanced' | 'css-static'

export interface LoaderVisualPolicyInput {
  tier: QualityTier
  reducedMotion: boolean
  saveData: boolean
  isRepeatVisit: boolean
}

export interface LoaderVisualStrategy {
  mode: LoaderVisualMode
  /** Number of lightweight CSS-animated ash specks (strictly < 20 total animated DOM nodes) */
  ashCount: number
  emberPulse: boolean
  /** Cross-fade exit duration in ms once assets/shaders are ready */
  transitionMs: number
}

export const AWAKENING_VISIT_STORAGE_KEY = 'moksha:awakening-visited:v1'

/**
 * Resolves the ultra-lightweight CSS-only Ashes-to-Ember loading strategy.
 * Zero Canvas 2D, zero WebGL, zero JS requestAnimationFrame loops, and zero
 * artificial minimum loading delays.
 */
export function resolveLoaderVisualStrategy(
  input: LoaderVisualPolicyInput
): LoaderVisualStrategy {
  if (input.reducedMotion || input.saveData) {
    return {
      mode: 'css-static',
      ashCount: 0,
      emberPulse: false,
      transitionMs: input.reducedMotion ? 150 : 240,
    }
  }

  if (input.isRepeatVisit) {
    return {
      mode: 'css-static',
      ashCount: 0,
      emberPulse: false,
      transitionMs: 180,
    }
  }

  if (input.tier === 'performance') {
    return {
      mode: 'css-static',
      ashCount: 0,
      emberPulse: false,
      transitionMs: 260,
    }
  }

  if (input.tier === 'balanced') {
    return {
      mode: 'css-balanced',
      ashCount: 6,
      emberPulse: true,
      transitionMs: 360,
    }
  }

  // Ultra / High
  return {
    mode: 'css-rich',
    ashCount: 14,
    emberPulse: true,
    transitionMs: 420,
  }
}

export function hasCompletedAwakeningVisit(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.sessionStorage.getItem(AWAKENING_VISIT_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function markAwakeningVisitCompleted(): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(AWAKENING_VISIT_STORAGE_KEY, '1')
  } catch {
    // Ignore private browsing / storage quota errors
  }
}
