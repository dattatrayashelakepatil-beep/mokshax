import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { RotateCcw } from 'lucide-react'
import { devicePerformanceManager } from '../engine/DevicePerformanceManager'
import {
  hasCompletedAwakeningVisit,
  markAwakeningVisitCompleted,
  resolveLoaderVisualStrategy,
} from '../engine/loadingMediaPolicy'
import { soundEngine } from '../engine/SoundEngine'
import type { EngineLoadState } from '../engine/types'
import { MokshaButton } from './ui/MokshaButton'

interface CinematicLoaderProps {
  loadState: EngineLoadState
  onRetry: () => void
  onDismissFallback: () => void
  /** Optional override for reduced-motion verification mode */
  forceReducedMotion?: boolean
  /** Notifies engine when the opaque loader covers the canvas so asset load has full GPU/CPU priority */
  onOpaqueChange?: (opaque: boolean) => void
  /** Highlights openworld sanctuary/crystal milestones when entering Rises From The Ashes */
  isOpenworld?: boolean
}

// 14 deterministic, ultra-lightweight ash specks (strictly < 20 animated DOM nodes total)
const ASH_SPECKS: ReadonlyArray<{
  left: string
  top: string
  size: number
  dx: string
  dur: string
  delay: string
  warm: boolean
}> = [
  { left: '14%', top: '62%', size: 2, dx: '14px', dur: '7.2s', delay: '0s', warm: false },
  { left: '24%', top: '74%', size: 2, dx: '-10px', dur: '8.4s', delay: '-2.1s', warm: false },
  { left: '34%', top: '54%', size: 2, dx: '12px', dur: '6.8s', delay: '-4.0s', warm: true },
  { left: '43%', top: '68%', size: 3, dx: '-8px', dur: '7.6s', delay: '-1.3s', warm: true },
  { left: '52%', top: '58%', size: 2, dx: '10px', dur: '6.4s', delay: '-3.2s', warm: true },
  { left: '61%', top: '70%', size: 2, dx: '-12px', dur: '8.1s', delay: '-0.8s', warm: true },
  { left: '72%', top: '56%', size: 2, dx: '15px', dur: '7.4s', delay: '-2.7s', warm: false },
  { left: '84%', top: '66%', size: 2, dx: '-14px', dur: '8.8s', delay: '-5.1s', warm: false },
  { left: '19%', top: '42%', size: 2, dx: '11px', dur: '7.9s', delay: '-1.9s', warm: false },
  { left: '38%', top: '38%', size: 2, dx: '-9px', dur: '7.1s', delay: '-4.6s', warm: true },
  { left: '58%', top: '40%', size: 2, dx: '9px', dur: '6.9s', delay: '-2.4s', warm: true },
  { left: '77%', top: '44%', size: 2, dx: '-11px', dur: '8.2s', delay: '-3.8s', warm: false },
  { left: '48%', top: '78%', size: 2, dx: '8px', dur: '7.5s', delay: '-0.5s', warm: true },
  { left: '66%', top: '80%', size: 2, dx: '-10px', dur: '8.6s', delay: '-4.2s', warm: false },
]

function formatSubtleStage(stage: string, phase: EngineLoadState['phase']): string {
  if (phase === 'error') return 'Connection interrupted'
  if (phase === 'void' || phase === 'energy') return 'Preparing the world'
  if (phase === 'reconstruct') return 'Awakening the Phoenix'
  if (phase === 'ignite' || phase === 'ready') return 'Opening the passage'
  return stage || 'Preparing the world'
}

/**
 * THE AWAKENING — Ultra-Lightweight CSS-Only "Ashes to Ember" Loading Screen.
 *
 * Zero Three.js, zero WebGL, zero Canvas 2D, zero JS animation loops, zero blur
 * or box-shadow animations, and strictly <= 15 animated DOM nodes using only
 * CSS transform and opacity so PhoenixEngine has full CPU/GPU priority.
 */
export function CinematicLoader({
  loadState,
  onRetry,
  onDismissFallback,
  forceReducedMotion = false,
  onOpaqueChange,
}: CinematicLoaderProps) {
  const [systemReducedMotion, setSystemReducedMotion] = useState(() => {
    if (typeof window === 'undefined') return false
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })
  const reducedMotion = forceReducedMotion || systemReducedMotion

  const [tier, setTier] = useState(() => devicePerformanceManager.getProfile().tier)
  const [isRepeatVisit] = useState(() => hasCompletedAwakeningVisit())
  const [tabHidden, setTabHidden] = useState(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false
  )

  const capabilities = useMemo(() => devicePerformanceManager.getCapabilities(), [])
  const strategy = useMemo(
    () =>
      resolveLoaderVisualStrategy({
        tier,
        reducedMotion,
        saveData: capabilities.saveData,
        isRepeatVisit,
      }),
    [tier, reducedMotion, capabilities.saveData, isRepeatVisit]
  )

  const [exiting, setExiting] = useState(false)
  const [unmounted, setUnmounted] = useState(false)
  const climaxTriggeredRef = useRef(false)

  // Keep tier in sync with DevicePerformanceManager
  useEffect(() => {
    return devicePerformanceManager.subscribe((profile) => {
      setTier(profile.tier)
    })
  }, [])

  // Pause decorative CSS animations automatically when browser tab is hidden
  useEffect(() => {
    const onVis = () => setTabHidden(document.visibilityState === 'hidden')
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  // Track OS prefers-reduced-motion changes
  useEffect(() => {
    if (forceReducedMotion) return undefined
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setSystemReducedMotion(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [forceReducedMotion])

  // Notify parent when opaque loader covers the viewport
  useEffect(() => {
    onOpaqueChange?.(!exiting && !unmounted)
  }, [exiting, unmounted, onOpaqueChange])

  // Transition immediately when real assets & shaders are ready (zero artificial delay)
  useEffect(() => {
    if (!loadState.ready || climaxTriggeredRef.current || unmounted) return undefined
    climaxTriggeredRef.current = true
    markAwakeningVisitCompleted()
    soundEngine.playAwakeningClimax()
    setExiting(true)

    const unmountTimer = window.setTimeout(() => {
      setUnmounted(true)
    }, strategy.transitionMs)

    return () => window.clearTimeout(unmountTimer)
  }, [loadState.ready, strategy.transitionMs, unmounted])

  if (unmounted) return null

  const subtleStage = formatSubtleStage(loadState.stage, loadState.phase)
  const visibleAsh = strategy.ashCount > 0 ? ASH_SPECKS.slice(0, strategy.ashCount) : []

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="MOKSHA X — The 10th Edition"
      data-loader-mode={strategy.mode}
      data-loader-exiting={exiting ? 'true' : 'false'}
      style={{ transitionDuration: `${strategy.transitionMs}ms` }}
      className={`fixed inset-0 z-[100] flex flex-col justify-between overflow-hidden bg-[#080604] px-5 sm:px-8 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] select-none transition-opacity ease-out ${
        tabHidden ? 'moksha-loader-paused' : ''
      } ${exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
    >
      {/* LAYER 1: Sparse CSS-only drifting ash specks (0..14 nodes, transform + opacity only) */}
      {visibleAsh.length > 0 && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {visibleAsh.map((speck, idx) => (
            <span
              key={idx}
              className={`moksha-ash-anim absolute rounded-full ${
                speck.warm ? 'bg-[#E8C98D]' : 'bg-[#B6A28E]'
              }`}
              style={
                {
                  left: speck.left,
                  top: speck.top,
                  width: `${speck.size}px`,
                  height: `${speck.size}px`,
                  '--ash-dx': speck.dx,
                  '--ash-dur': speck.dur,
                  '--ash-delay': speck.delay,
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* LAYER 2: Single central glowing amber ember (static radial gradient + transform/opacity pulse) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <div
          className="relative flex items-center justify-center"
          style={{ transform: 'translateY(-6%)' }}
        >
          <div
            className={`h-44 w-44 rounded-full ${
              strategy.emberPulse ? 'moksha-ember-anim' : 'opacity-75'
            }`}
            style={{
              background:
                'radial-gradient(circle, rgba(255,240,214,0.22) 0%, rgba(240,120,34,0.16) 24%, rgba(8,6,4,0) 68%)',
            }}
          />
          <span className="absolute h-2 w-2 rounded-full bg-[#FFF0D6]" />
        </div>
      </div>

      {/* TOP BAR: Discreet Skip option */}
      <header className="relative z-10 flex items-center justify-end">
        <button
          type="button"
          onClick={() => {
            markAwakeningVisitCompleted()
            onDismissFallback()
          }}
          className="pointer-events-auto rounded-full border border-[#E8C98D]/25 bg-[#080604] px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-[#E8C98D]/85 transition-colors duration-200 hover:border-[#E8C98D]/60 hover:text-[#FFF0D6] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8C98D]"
        >
          Skip
        </button>
      </header>

      {/* BOTTOM MINIMAL IDENTITY & GENUINE STAGE READOUT */}
      <footer className="relative z-10 mx-auto flex w-full max-w-xl flex-col items-center text-center pb-3 sm:pb-6">
        <h1 className="font-display text-2xl sm:text-4xl tracking-[0.28em] text-[#E8C98D]">
          MOKSHA X
        </h1>
        <p className="mt-1.5 font-display text-[11px] sm:text-xs tracking-[0.34em] text-[#FFF0D6]/80">
          THE 10TH EDITION
        </p>

        {/* Subtle genuine stage readout (no fake percentages or spinners) */}
        <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.2em] text-[#D8C5A5]/80 max-w-[260px] sm:max-w-none truncate">
          {subtleStage}
        </p>

        {/* Preserved error recovery & retry */}
        {loadState.error && !loadState.ready && (
          <div className="mt-5 flex flex-col items-center gap-3">
            <p className="max-w-sm text-sm text-[#E9E1CC]">{loadState.error}</p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <MokshaButton
                variant="primary"
                size="md"
                onClick={onRetry}
                className="uppercase tracking-[0.1em]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry Awakening</span>
              </MokshaButton>
              <MokshaButton
                variant="secondary"
                size="md"
                onClick={() => {
                  markAwakeningVisitCompleted()
                  onDismissFallback()
                }}
                className="uppercase tracking-[0.1em]"
              >
                Enter Experience
              </MokshaButton>
            </div>
          </div>
        )}
      </footer>
    </div>
  )
}
