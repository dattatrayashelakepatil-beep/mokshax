import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react'
import type { PhoenixEngine } from '../engine/PhoenixEngine'
import type { RisesFromAshesSnapshot } from '../engine/risesFromAshes/RisesFromAshesWorld'
import {
  ASHES_CHECKPOINT_STORAGE_KEY,
  ASHES_SESSION_STORAGE_KEY,
  CRYSTAL_LANDMARKS,
  type RisesFromAshesState,
} from '../engine/risesFromAshes/risesFromAshesLogic'
import {
  hasSavedAshesCheckpoint,
  isAshesDebugModeEnabled,
  isTouchPrimaryDevice,
} from '../engine/risesFromAshes/checkEligibility'
import { computeOpeningSwipeDelta } from '../engine/risesFromAshes/touchControlsLogic'
import { soundEngine } from '../engine/SoundEngine'
import { RollingBrandLogo } from './Navbar'
import { RisesFromAshesTouchControls } from './RisesFromAshesTouchControls'

interface RisesFromAshesIntroProps {
  engineRef: MutableRefObject<PhoenixEngine | null>
  active: boolean
  onComplete: (fromPortal?: boolean) => void
}

const INITIAL_SNAPSHOT: RisesFromAshesSnapshot = {
  state: 'INTRO_DARKNESS',
  paused: false,
  scrollProgress: 0,
  discoveredIds: [],
  discoveredCount: 0,
  totalCrystals: CRYSTAL_LANDMARKS.length,
  nearbyCrystalId: null,
  activeReveal: null,
  tunnelUnlocked: false,
  tunnelProgress: 0,
  autopilotActive: false,
  checkpointReached: false,
  checkpointToastVisible: false,
  controlsCardVisible: false,
  nearestCrystalHintAngle: null,
  portalLightVeil: 0,
  phoenixPosition: [0, 11.2, 5.5],
  phoenixSpeed: 0,
}

function getOpeningStageCopy(
  state: RisesFromAshesState,
  isTouchMode: boolean
): {
  eyebrow: string
  title: string
  hint: string
} | null {
  switch (state) {
    case 'INTRO_DARKNESS':
      return {
        eyebrow: 'MOKSHA X · PRELUDE',
        title: 'RISES FROM THE ASHES',
        hint: isTouchMode ? 'Swipe up to awaken the embers' : 'Scroll to awaken the embers',
      }
    case 'RUINED_CITY':
      return {
        eyebrow: 'I · THE SILENT RUINS',
        title: 'FROM BROKEN STONE',
        hint: isTouchMode ? 'Swipe up to continue · down to reverse' : 'Continue scrolling',
      }
    case 'ASH_ASCENSION':
      return {
        eyebrow: 'II · ASH ASCENSION',
        title: 'THE EMBERS STIR',
        hint: isTouchMode ? 'Swipe up to continue · down to reverse' : 'Continue scrolling',
      }
    case 'PHOENIX_FORMATION':
      return {
        eyebrow: 'III · CONVERGENCE',
        title: 'REBORN IN FLAME',
        hint: isTouchMode ? 'Swipe up to continue · down to reverse' : 'Continue scrolling',
      }
    case 'PHOENIX_RISE':
      return {
        eyebrow: 'IV · ASCENSION',
        title: 'TAKE FLIGHT',
        hint: isTouchMode
          ? 'Swipe up to take control of the Phoenix'
          : 'Scroll to take control of the Phoenix',
      }
    default:
      return null
  }
}

export function RisesFromAshesIntro({
  engineRef,
  active,
  onComplete,
}: RisesFromAshesIntroProps) {
  const [snapshot, setSnapshot] = useState<RisesFromAshesSnapshot>(INITIAL_SNAPSHOT)
  const [liveAnnouncement, setLiveAnnouncement] = useState('')
  const [showPauseControls, setShowPauseControls] = useState(false)
  const [soundEnabled, setSoundEnabled] = useState(() => soundEngine.isEnabled())
  const [isTouchMode, setIsTouchMode] = useState(() => isTouchPrimaryDevice())
  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  )
  const [landscapeHintDismissed, setLandscapeHintDismissed] = useState(false)
  const [debugStats, setDebugStats] = useState({ fps: 60, drawCalls: 0, triangles: 0, pixelRatio: 1 })
  const debugMode = import.meta.env.DEV && isAshesDebugModeEnabled()

  const scrollProgressRef = useRef(0)
  const completedRef = useRef(false)
  const onCompleteRef = useRef(onComplete)
  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  useEffect(() => {
    return soundEngine.subscribe(() => {
      setSoundEnabled(soundEngine.isEnabled())
    })
  }, [])

  // Detect live touch interaction or viewport orientation changes dynamically
  useEffect(() => {
    if (!active) return undefined

    const updateOrientation = () => {
      setIsPortrait(window.innerHeight > window.innerWidth)
      if (isTouchPrimaryDevice()) {
        setIsTouchMode(true)
      }
    }

    const onPointerDownDetect = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        setIsTouchMode(true)
      }
    }

    updateOrientation()
    window.addEventListener('resize', updateOrientation)
    window.addEventListener('orientationchange', updateOrientation)
    window.addEventListener('pointerdown', onPointerDownDetect, { passive: true })
    return () => {
      window.removeEventListener('resize', updateOrientation)
      window.removeEventListener('orientationchange', updateOrientation)
      window.removeEventListener('pointerdown', onPointerDownDetect)
    }
  }, [active])

  // Block scroll, zoom, pull-to-refresh, text selection & long-press menus strictly while intro is open
  useEffect(() => {
    if (!active) return undefined

    const html = document.documentElement
    const body = document.body

    const prevHtmlOverscroll = html.style.overscrollBehavior
    const prevHtmlTouchAction = html.style.touchAction
    const prevBodyOverscroll = body.style.overscrollBehavior
    const prevBodyTouchAction = body.style.touchAction
    const prevBodyUserSelect = body.style.userSelect
    const prevBodyWebkitSelect = body.style.getPropertyValue('-webkit-user-select')
    const prevBodyCallout = body.style.getPropertyValue('-webkit-touch-callout')

    html.style.overscrollBehavior = 'none'
    html.style.touchAction = 'none'
    body.style.overscrollBehavior = 'none'
    body.style.touchAction = 'none'
    body.style.userSelect = 'none'
    body.style.setProperty('-webkit-user-select', 'none')
    body.style.setProperty('-webkit-touch-callout', 'none')

    const preventTouchMove = (e: TouchEvent) => {
      // Block browser scroll, pull-to-refresh, and pinch-zoom during the 3D intro
      if (e.cancelable) {
        e.preventDefault()
      }
    }
    const preventGesture = (e: Event) => {
      e.preventDefault()
    }
    const preventContextMenu = (e: MouseEvent) => {
      e.preventDefault()
    }

    document.addEventListener('touchmove', preventTouchMove, { passive: false })
    document.addEventListener('gesturestart', preventGesture, { passive: false })
    document.addEventListener('gesturechange', preventGesture, { passive: false })
    document.addEventListener('contextmenu', preventContextMenu)

    return () => {
      html.style.overscrollBehavior = prevHtmlOverscroll
      html.style.touchAction = prevHtmlTouchAction
      body.style.overscrollBehavior = prevBodyOverscroll
      body.style.touchAction = prevBodyTouchAction
      body.style.userSelect = prevBodyUserSelect
      if (prevBodyWebkitSelect) {
        body.style.setProperty('-webkit-user-select', prevBodyWebkitSelect)
      } else {
        body.style.removeProperty('-webkit-user-select')
      }
      if (prevBodyCallout) {
        body.style.setProperty('-webkit-touch-callout', prevBodyCallout)
      } else {
        body.style.removeProperty('-webkit-touch-callout')
      }
      document.removeEventListener('touchmove', preventTouchMove)
      document.removeEventListener('gesturestart', preventGesture)
      document.removeEventListener('gesturechange', preventGesture)
      document.removeEventListener('contextmenu', preventContextMenu)
    }
  }, [active])

  const finishIntro = useCallback(
    (isSkip: boolean) => {
      if (completedRef.current) return
      completedRef.current = true
      try {
        window.sessionStorage.setItem(ASHES_SESSION_STORAGE_KEY, '1')
        window.sessionStorage.removeItem(ASHES_CHECKPOINT_STORAGE_KEY)
      } catch {
        // Ignore storage failures in restricted contexts
      }
      if (isSkip) {
        soundEngine.playUiCue('chapter')
      } else {
        soundEngine.playFinalGoldenResolution()
      }
      engineRef.current?.stopRisesFromAshesIntro()
      onCompleteRef.current(!isSkip)
    },
    [engineRef]
  )

  // Attach RisesFromAshesWorld to live PhoenixEngine instance once mounted
  useEffect(() => {
    if (!active) return undefined

    completedRef.current = false
    scrollProgressRef.current = 0
    const resumeCheckpoint = hasSavedAshesCheckpoint()

    let attachedEngine: PhoenixEngine | null = null
    let pollId = 0

    const attach = () => {
      const eng = engineRef.current
      if (!eng) {
        pollId = window.requestAnimationFrame(attach)
        return
      }
      attachedEngine = eng
      eng.startRisesFromAshesIntro({
        startAtCheckpoint: resumeCheckpoint,
        isMobileQuality: isTouchPrimaryDevice(),
        onSnapshot: (next) => {
          setSnapshot(next)
        },
        onCrystalDiscovered: (crystal, count) => {
          soundEngine.playCrystalRevealComplete()
          setLiveAnnouncement(
            `Discovered ${crystal.celebrityName}, ${crystal.theme}. ${count} of ${CRYSTAL_LANDMARKS.length} crystals discovered.`
          )
        },
        onAllDiscovered: () => {
          soundEngine.playFormationCompleteResonance()
          setLiveAnnouncement(
            'All six crystals discovered. The Golden Passage gateway is now open to the north.'
          )
        },
        onCheckpointReached: () => {
          soundEngine.playFormationCompleteResonance()
          setLiveAnnouncement('Checkpoint reached at the Golden Passage gateway.')
        },
        onPortalComplete: () => {
          finishIntro(false)
        },
        onPerformanceFallback: () => {
          finishIntro(true)
        },
      })
    }

    attach()

    return () => {
      window.cancelAnimationFrame(pollId)
      if (attachedEngine) {
        attachedEngine.stopRisesFromAshesIntro()
      }
      delete document.body.dataset.ashesState
      delete document.body.dataset.ashesDiscovered
    }
  }, [active, engineRef, finishIntro])

  // Expose lightweight data attributes on body for deterministic inspection
  useEffect(() => {
    if (!active) return
    document.body.dataset.ashesState = snapshot.state
    document.body.dataset.ashesDiscovered = String(snapshot.discoveredCount)
  }, [active, snapshot.state, snapshot.discoveredCount])

  // Poll live GPU stats only when DEV ?debug=1 panel is active
  useEffect(() => {
    if (!active || !debugMode) return undefined
    const id = window.setInterval(() => {
      const stats = engineRef.current?.getRisesFromAshesPerfStats()
      if (stats) setDebugStats(stats)
    }, 350)
    return () => window.clearInterval(id)
  }, [active, debugMode, engineRef])

  // Reversible opening wheel, keyboard, and touch-swipe progression through states 1..5 into FREE_FLIGHT
  useEffect(() => {
    if (!active || snapshot.paused) return undefined

    const isOpening =
      snapshot.state === 'INTRO_DARKNESS' ||
      snapshot.state === 'RUINED_CITY' ||
      snapshot.state === 'ASH_ASCENSION' ||
      snapshot.state === 'PHOENIX_FORMATION' ||
      snapshot.state === 'PHOENIX_RISE'

    if (!isOpening) return undefined

    const applyDelta = (delta: number) => {
      const next = Math.max(0, Math.min(1, scrollProgressRef.current + delta))
      scrollProgressRef.current = next
      engineRef.current?.setRisesFromAshesScroll(next)
      if (next >= 0.995) {
        engineRef.current?.enterRisesFromAshesFlight()
      }
    }

    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      // Extended ~42% desktop/laptop scroll range so Establishing, Approach, Close-up & Reveal breathe naturally
      const mag = Math.min(0.038, Math.max(0.0095, Math.abs(e.deltaY) * 0.00029))
      applyDelta(Math.sign(e.deltaY) * mag)
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowDown' || e.code === 'PageDown' || e.code === 'Space' || e.code === 'KeyW') {
        e.preventDefault()
        applyDelta(e.code === 'PageDown' ? 0.10 : 0.058)
      } else if (e.code === 'ArrowUp' || e.code === 'PageUp' || e.code === 'KeyS') {
        e.preventDefault()
        applyDelta(e.code === 'PageUp' ? -0.10 : -0.058)
      }
    }

    // Touch swipe up advances opening sequence; swipe down reverses smoothly
    let swipePointerId: number | null = null
    let lastSwipeY = 0

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' && !isTouchMode) return
      if (e.target instanceof Element && e.target.closest('button, a')) return
      if (swipePointerId !== null) return
      swipePointerId = e.pointerId
      lastSwipeY = e.clientY
    }

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerId !== swipePointerId) return
      const deltaY = e.clientY - lastSwipeY
      if (Math.abs(deltaY) < 2) return
      lastSwipeY = e.clientY
      applyDelta(computeOpeningSwipeDelta(deltaY, window.innerHeight))
    }

    const onPointerEnd = (e: PointerEvent) => {
      if (e.pointerId === swipePointerId) {
        swipePointerId = null
      }
    }

    window.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerEnd)
    window.addEventListener('pointercancel', onPointerEnd)
    return () => {
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerEnd)
      window.removeEventListener('pointercancel', onPointerEnd)
    }
  }, [active, engineRef, snapshot.state, snapshot.paused, isTouchMode])

  const handleTouchJoystick = useCallback(
    (thrust: number, brake: number, turn: number) => {
      engineRef.current?.setRisesFromAshesTouchJoystick(thrust, brake, turn)
    },
    [engineRef]
  )

  const handleTouchAscend = useCallback(
    (pressed: boolean) => {
      engineRef.current?.setRisesFromAshesTouchAscend(pressed)
    },
    [engineRef]
  )

  const handleTouchDescend = useCallback(
    (pressed: boolean) => {
      engineRef.current?.setRisesFromAshesTouchDescend(pressed)
    },
    [engineRef]
  )

  const handleTouchDiscover = useCallback(() => {
    engineRef.current?.triggerRisesFromAshesInteract()
  }, [engineRef])

  const handleTouchReleaseAll = useCallback(() => {
    engineRef.current?.clearRisesFromAshesTouchInputs()
  }, [engineRef])

  if (!active) return null

  const openingCopy = getOpeningStageCopy(snapshot.state, isTouchMode)
  const isFlightHudVisible =
    snapshot.state === 'FREE_FLIGHT' ||
    snapshot.state === 'CRYSTAL_NEARBY' ||
    snapshot.state === 'CRYSTAL_REVEAL' ||
    snapshot.state === 'ALL_DISCOVERED' ||
    snapshot.state === 'TUNNEL_APPROACH' ||
    snapshot.state === 'TUNNEL_MANUAL'

  const isTunnelPhase =
    snapshot.state === 'TUNNEL_MANUAL' ||
    snapshot.state === 'TUNNEL_AUTOPILOT' ||
    snapshot.state === 'PORTAL_TRANSITION'

  const showTouchControlsLayer =
    isTouchMode &&
    !openingCopy &&
    (isFlightHudVisible || snapshot.state === 'TUNNEL_AUTOPILOT' || snapshot.state === 'PORTAL_TRANSITION')

  const touchControlsFadedOut =
    snapshot.autopilotActive ||
    snapshot.state === 'TUNNEL_AUTOPILOT' ||
    snapshot.state === 'PORTAL_TRANSITION' ||
    snapshot.state === 'WEBSITE_REVEAL' ||
    snapshot.state === 'INTRO_COMPLETE'

  const formattedCount = String(snapshot.discoveredCount).padStart(2, '0')
  const formattedTotal = String(snapshot.totalCrystals).padStart(2, '0')

  // Compute subtle screen-edge indicator position when player hasn't discovered a crystal in 20s
  let hintIndicatorStyle: { left: string; top: string; transform: string } | null = null
  if (
    snapshot.nearestCrystalHintAngle !== null &&
    !snapshot.paused &&
    !snapshot.activeReveal &&
    isFlightHudVisible
  ) {
    const ang = snapshot.nearestCrystalHintAngle
    const sinA = Math.sin(ang)
    const cosA = Math.cos(ang)
    const xPct = Math.max(8, Math.min(92, 50 - sinA * 42))
    const yPct = cosA >= 0 ? 15 : 85
    const rotDeg = (-ang * 180) / Math.PI
    hintIndicatorStyle = {
      left: `${xPct.toFixed(1)}%`,
      top: `${yPct}%`,
      transform: `translate(-50%, -50%) rotate(${rotDeg.toFixed(1)}deg)`,
    }
  }

  return (
    <div
      data-testid="rises-from-ashes-hud"
      data-ashes-state={snapshot.state}
      data-touch-mode={isTouchMode ? 'true' : 'false'}
      className="fixed inset-0 z-30 pointer-events-none select-none text-[#FFF0D6]"
    >
      {/* Screen-reader polite status announcer for discoveries, checkpoints & unlocks */}
      <div role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      {/* Top Editorial Chrome (safe-area aware): Skip Intro is first focusable DOM control */}
      <header
        className="fixed top-0 left-0 right-0 z-40 flex items-start justify-between gap-2"
        style={{
          paddingTop: 'max(14px, calc(env(safe-area-inset-top) + 10px))',
          paddingLeft: 'max(14px, calc(env(safe-area-inset-left) + 12px))',
          paddingRight: 'max(14px, calc(env(safe-area-inset-right) + 12px))',
        }}
      >
        <div className="order-2 flex shrink-0 items-center gap-2 sm:gap-4 pointer-events-auto">
          <button
            type="button"
            data-testid="skip-ashes-intro"
            onClick={(e) => {
              e.currentTarget.blur()
              finishIntro(true)
            }}
            className={`moksha-btn-secondary order-3 shrink-0 whitespace-nowrap uppercase ${
              isTouchMode
                ? 'min-h-[56px] px-3.5 sm:px-4 text-[10px] sm:text-[11px] tracking-[0.14em] sm:tracking-[0.18em]'
                : 'h-8 px-3.5 text-[11px] tracking-[0.16em]'
            }`}
            aria-label="Skip intro"
          >
            Skip
          </button>

          {/* Touch Pause Button at top (>= 56px target, opens Resume / Skip Intro / Mute menu) */}
          {isTouchMode && (
            <button
              type="button"
              data-testid="touch-pause-btn"
              aria-label="Pause intro"
              onClick={(e) => {
                e.currentTarget.blur()
                engineRef.current?.setRisesFromAshesPaused(!snapshot.paused)
              }}
              className="moksha-btn-icon order-2 shrink-0 min-h-[56px] min-w-[56px]"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" />
                <rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" />
              </svg>
            </button>
          )}

          {!openingCopy && !(isTouchMode && isPortrait) && (
            <div
              data-testid="ashes-discovery-counter"
              className={`order-1 flex shrink-0 items-center whitespace-nowrap border border-[#A98743]/40 bg-[#0d0907]/85 ${
                isTouchMode ? 'min-h-[40px] gap-2 px-3' : 'gap-2.5 px-3.5 py-1.5'
              }`}
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#e6cc93]" />
              <span className="font-mono text-[11px] tracking-[0.18em] sm:tracking-[0.22em] text-[#e6cc93]">
                {formattedCount} / {formattedTotal}
                {!isTouchMode ? ' DISCOVERED' : ''}
              </span>
            </div>
          )}
        </div>

        <div className="order-1 flex min-w-0 flex-col items-start gap-2 pointer-events-auto">
          <RollingBrandLogo />
          {!openingCopy && isTouchMode && isPortrait && (
            <div
              data-testid="ashes-discovery-counter"
              className="flex shrink-0 items-center gap-2 whitespace-nowrap border border-[#A98743]/40 bg-[#0d0907]/85 px-3 py-1.5"
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#e6cc93]" />
              <span className="font-mono text-[11px] tracking-[0.18em] text-[#e6cc93]">
                {formattedCount} / {formattedTotal} CRYSTALS
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Non-blocking portrait landscape suggestion on touch devices (still fully playable in portrait) */}
      {isTouchMode && isPortrait && !landscapeHintDismissed && !snapshot.paused && (
        <div
          data-testid="portrait-rotate-hint"
          className="fixed inset-x-0 z-30 flex justify-center px-4"
          style={{
            top: openingCopy
              ? 'max(82px, calc(env(safe-area-inset-top) + 76px))'
              : 'max(106px, calc(env(safe-area-inset-top) + 100px))',
          }}
        >
          <div className="pointer-events-auto flex items-center gap-2.5 border border-[#e6cc93]/35 bg-[#0c0806]/85 px-3 py-1.5 text-[10px] tracking-[0.12em] text-[#e6cc93]/90">
            <span className="uppercase">Rotate to landscape for widest view</span>
            <button
              type="button"
              aria-label="Dismiss rotate suggestion"
              onClick={() => setLandscapeHintDismissed(true)}
              className="moksha-btn-icon min-h-[44px] min-w-[44px] shrink-0 px-1.5 text-[12px]"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* Opening Scroll / Swipe Narrative Whisper (States 1-5) */}
      {openingCopy && !snapshot.paused && (
        <div
          className="fixed inset-x-0 flex flex-col items-center text-center px-6"
          style={{
            bottom: isTouchMode
              ? 'max(48px, calc(env(safe-area-inset-bottom) + 38px))'
              : '3.5rem',
          }}
        >
          <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#e6cc93]/80 mb-2.5">
            {openingCopy.eyebrow}
          </p>
          <h1
            className="text-4xl sm:text-6xl font-medium tracking-[0.04em] text-[#FFF0D6]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {openingCopy.title}
          </h1>
          <p className="mt-3 font-sans text-xs tracking-[0.14em] uppercase text-[#e6cc93]/80">
            {openingCopy.hint}
          </p>
        </div>
      )}

      {/* Initial Flight Controls Card (strictly touch instructions on touch devices; keyboard on desktop) */}
      {snapshot.controlsCardVisible && !snapshot.activeReveal && !snapshot.paused && (
        <div
          data-testid="flight-controls-card"
          className={`fixed inset-x-0 flex justify-center px-6 ${
            isTouchMode
              ? isPortrait && !landscapeHintDismissed
                ? 'top-40'
                : 'top-20 sm:top-24'
              : 'bottom-24'
          }`}
        >
          <div className="rounded-[4px] border border-[#A98743]/35 bg-[#15100C]/92 px-5 py-3.5 sm:px-6 sm:py-4 text-center">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#E8C98D] mb-2">
              {isTouchMode ? 'Touch Flight Controls' : 'Flight Controls'}
            </p>
            {isTouchMode ? (
              <div className="flex flex-wrap justify-center items-center gap-x-4 gap-y-1.5 text-[11px] tracking-[0.06em] text-[#FFF0D6]">
                <span>
                  <strong className="text-[#E8C98D]">Left Thumb</strong> Fly &amp; Steer
                </span>
                <span>
                  <strong className="text-[#E8C98D]">Up / Down</strong> Altitude
                </span>
                <span>
                  <strong className="text-[#E8C98D]">Discover</strong> Near Crystals
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap justify-center items-center gap-x-5 gap-y-2 text-[11px] tracking-[0.06em] text-[#FFF0D6]">
                <span>
                  <strong className="font-mono text-[#E8C98D]">W / S</strong> Thrust · Hover
                </span>
                <span>
                  <strong className="font-mono text-[#E8C98D]">A / D</strong> Steer
                </span>
                <span>
                  <strong className="font-mono text-[#E8C98D]">Space / Shift · C</strong> Altitude
                </span>
                <span>
                  <strong className="font-mono text-[#E8C98D]">E</strong> Discover
                </span>
                <span>
                  <strong className="font-mono text-[#E8C98D]">Esc</strong> Pause
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Desktop-Only Keyboard Crystal Prompt (touch devices show the dedicated Discover button) */}
      {!isTouchMode &&
        snapshot.state === 'CRYSTAL_NEARBY' &&
        snapshot.nearbyCrystalId &&
        !snapshot.paused && (
          <div
            data-testid="crystal-interact-prompt"
            className="fixed inset-x-0 bottom-24 flex justify-center px-6"
          >
            <div className="rounded-[4px] border border-[#A98743]/45 bg-[#15100C]/92 px-6 py-2.5 text-center">
              <span className="text-xs font-medium tracking-[0.12em] text-[#FFF0D6]">
                Press{' '}
                <kbd className="mx-1 inline-block rounded-[3px] border border-[#A98743]/70 px-2 py-0.5 text-[#E8C98D] font-mono">
                  E
                </kbd>{' '}
                to discover
              </span>
            </div>
          </div>
        )}

      {/* Crystal Reveal Whisper (touch devices show touch copy; desktop keeps keyboard copy) */}
      {snapshot.activeReveal && !snapshot.paused && (
        <div
          data-testid="crystal-reveal-3d-hint"
          className={`fixed inset-x-0 flex justify-center px-6 ${
            isTouchMode ? 'top-24' : 'bottom-14'
          }`}
        >
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#e6cc93]/85 bg-[#0c0806]/78 border border-[#e6cc93]/25 px-4 py-1.5 text-center">
            {isTouchMode
              ? `RELIC 0${snapshot.activeReveal.index} AWAKENED`
              : `RELIC 0${snapshot.activeReveal.index} AWAKENED · PRESS E OR ESC TO RESUME FLIGHT`}
          </p>
        </div>
      )}

      {/* Brief Editorial Toast when crossing the open Tunnel Checkpoint Gateway */}
      {snapshot.checkpointToastVisible && !snapshot.paused && (
        <div
          data-testid="checkpoint-reached-toast"
          className="fixed inset-x-0 top-24 flex justify-center px-6"
        >
          <div className="rounded-[4px] border border-[#A98743]/50 bg-[#15100C]/94 px-6 py-2.5 text-center">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#E8C98D]">
              Checkpoint Reached
            </p>
          </div>
        </div>
      )}

      {/* Tunnel Unlocked Guidance Banner (when all 6 crystals discovered) */}
      {(snapshot.state === 'ALL_DISCOVERED' || snapshot.state === 'TUNNEL_APPROACH') &&
        !snapshot.activeReveal &&
        !snapshot.checkpointToastVisible &&
        !snapshot.paused && (
          <div
            data-testid="tunnel-unlocked-banner"
            className="fixed inset-x-0 top-24 flex justify-center px-6"
          >
            <div className="border border-[#f2b35e]/55 bg-[#0d0907]/88 px-6 py-3 text-center">
              <p className="text-[11px] uppercase tracking-[0.3em] text-[#f2b35e]">
                THE GOLDEN PASSAGE IS OPEN
              </p>
              <p className="mt-1 text-xs tracking-[0.16em] text-[#FFF0D6]/85">
                Fly north through the illuminated stone gateway
              </p>
            </div>
          </div>
        )}

      {/* Subtle 20s Screen-Edge Directional Chevron toward nearest undiscovered crystal */}
      {hintIndicatorStyle && (
        <div
          data-testid="crystal-direction-hint"
          aria-hidden="true"
          className="fixed z-20 pointer-events-none flex flex-col items-center opacity-80"
          style={hintIndicatorStyle}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 3L20 18L12 14.5L4 18L12 3Z"
              stroke="#ffd27d"
              strokeWidth="1.5"
              fill="rgba(242, 163, 58, 0.35)"
            />
          </svg>
        </div>
      )}

      {/* Tunnel Flight & Autopilot Progress Hairline */}
      {isTunnelPhase && !snapshot.paused && (
        <div
          className="fixed inset-x-0 flex flex-col items-center px-6 pointer-events-none"
          style={{
            bottom: isTouchMode
              ? 'max(28px, calc(env(safe-area-inset-bottom) + 20px))'
              : '3.5rem',
          }}
        >
          <div className="rounded-[4px] border border-[#A98743]/35 bg-[#080604]/82 px-5 py-2.5 flex flex-col items-center">
            <p className="text-[11px] uppercase tracking-[0.32em] text-[#f2b35e] mb-2">
              {snapshot.state === 'PORTAL_TRANSITION'
                ? 'CROSSING THE THRESHOLD'
                : snapshot.autopilotActive
                  ? 'GUIDED BY THE FLAME'
                  : 'THE GOLDEN PASSAGE'}
            </p>
            <div className="w-44 sm:w-52 h-[2px] bg-[#e6cc93]/20 overflow-hidden">
              <div
                className="h-full bg-[#ffd382] transition-[width] duration-100"
                style={{ width: `${Math.round(snapshot.tunnelProgress * 100)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Desktop-Only Compact Bottom-Right Keyboard Legend */}
      {!isTouchMode && isFlightHudVisible && !snapshot.controlsCardVisible && !snapshot.paused && (
        <aside
          aria-label="Flight controls"
          className="fixed right-6 lg:right-10 bottom-6 border border-[#e6cc93]/25 bg-[#0b0806]/82 px-3.5 py-2 text-[10px] tracking-[0.18em] text-[#e6cc93]/80"
        >
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 uppercase">
            <span>
              <strong className="font-mono text-[#FFF0D6]">WASD</strong> Fly
            </span>
            <span>
              <strong className="font-mono text-[#FFF0D6]">Space/C</strong> Altitude
            </span>
            <span>
              <strong className="font-mono text-[#FFF0D6]">E</strong> Discover
            </span>
            <span>
              <strong className="font-mono text-[#FFF0D6]">Esc</strong> Pause
            </span>
          </div>
        </aside>
      )}

      {/* Multi-Touch Virtual Joystick & Right-Thumb Flight Buttons (Phones & Tablets) */}
      {showTouchControlsLayer && (
        <RisesFromAshesTouchControls
          controlsActive={isFlightHudVisible && !snapshot.activeReveal}
          fadedOut={touchControlsFadedOut}
          paused={snapshot.paused}
          showDiscover={
            snapshot.state === 'CRYSTAL_NEARBY' && Boolean(snapshot.nearbyCrystalId)
          }
          showDismissReveal={Boolean(snapshot.activeReveal)}
          onJoystickChange={handleTouchJoystick}
          onAscendChange={handleTouchAscend}
          onDescendChange={handleTouchDescend}
          onDiscoverPress={handleTouchDiscover}
          onReleaseAll={handleTouchReleaseAll}
        />
      )}

      {/* Subtle Creative Tribute Disclaimer (hidden during active portrait touch flight so it never collides with bottom touch controls) */}
      {!(isTouchMode && isPortrait && showTouchControlsLayer && !touchControlsFadedOut && !snapshot.paused) && (
        <p
          data-testid="intro-tribute-disclaimer"
          className="fixed inset-x-0 text-center text-[11px] sm:text-[10px] tracking-[0.14em] text-[#e6cc93]/48 pointer-events-none px-4"
          style={{
            bottom: 'max(8px, env(safe-area-inset-bottom))',
            paddingLeft: 'max(4.75rem, calc(env(safe-area-inset-left) + 4.5rem))',
            paddingRight: 'max(4.75rem, calc(env(safe-area-inset-right) + 4.5rem))',
          }}
        >
          Symbolic creative tribute. No affiliation or endorsement implied.
        </p>
      )}

      {/* Editorial Pause Menu (Esc, Top Pause button, or tab/app switch) */}
      {snapshot.paused && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Flight paused"
          data-testid="ashes-pause-menu"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#080604]/85 pointer-events-auto px-6"
        >
          <div className="w-full max-w-sm rounded-[4px] border border-[#A98743]/35 bg-[#15100C] p-6 sm:p-7 text-center">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#E8C98D]">
              Rises From The Ashes
            </p>
            <h2
              className="mt-2 text-3xl font-medium tracking-[0.06em] text-[#FFF0D6]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Paused
            </h2>
            <div className="mx-auto my-4 h-px w-14 bg-[#e6cc93]/35" />

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                data-testid="pause-resume-btn"
                onClick={(e) => {
                  e.currentTarget.blur()
                  engineRef.current?.setRisesFromAshesPaused(false)
                }}
                className={`moksha-btn-primary w-full px-4 text-xs uppercase tracking-[0.18em] ${
                  isTouchMode ? 'min-h-[56px]' : 'h-9'
                }`}
              >
                Resume
              </button>

              {snapshot.checkpointReached && (
                <button
                  type="button"
                  data-testid="pause-checkpoint-btn"
                  onClick={(e) => {
                    e.currentTarget.blur()
                    engineRef.current?.jumpRisesFromAshesToCheckpoint()
                  }}
                  className={`moksha-btn-secondary w-full px-4 text-xs uppercase tracking-[0.16em] text-[#E8C98D] ${
                    isTouchMode ? 'min-h-[56px]' : 'h-9'
                  }`}
                >
                  Checkpoint
                </button>
              )}

              <button
                type="button"
                data-testid="pause-controls-btn"
                onClick={(e) => {
                  e.currentTarget.blur()
                  setShowPauseControls((v) => !v)
                }}
                className={`moksha-btn-secondary w-full px-4 text-xs uppercase tracking-[0.16em] ${
                  showPauseControls ? 'is-active' : ''
                } ${isTouchMode ? 'min-h-[56px]' : 'h-9'}`}
              >
                {showPauseControls ? 'Hide' : 'Controls'}
              </button>

              {showPauseControls && (
                <div className="rounded-[2px] bg-[#080604] px-4 py-3 text-left text-[11px] leading-relaxed tracking-[0.08em] text-[#e6cc93]/85">
                  {isTouchMode ? (
                    <>
                      <p>
                        <strong className="text-[#FFF0D6]">Left Thumb</strong> — Push up to fly, pull down to brake, left/right to turn
                      </p>
                      <p>
                        <strong className="text-[#FFF0D6]">Up / Down</strong> — Hold to ascend or descend
                      </p>
                      <p>
                        <strong className="text-[#FFF0D6]">Discover</strong> — Tap when near a crystal to reveal its story
                      </p>
                      <p>
                        <strong className="text-[#FFF0D6]">Opening</strong> — Swipe up to advance, swipe down to reverse
                      </p>
                    </>
                  ) : (
                    <>
                      <p>
                        <strong className="font-mono text-[#FFF0D6]">W / S</strong> — Thrust forward / Brake to hover
                      </p>
                      <p>
                        <strong className="font-mono text-[#FFF0D6]">A / D</strong> — Turn left / right
                      </p>
                      <p>
                        <strong className="font-mono text-[#FFF0D6]">Space / Shift or C</strong> — Ascend / Descend
                      </p>
                      <p>
                        <strong className="font-mono text-[#FFF0D6]">E</strong> — Discover nearby crystal
                      </p>
                      <p>
                        <strong className="font-mono text-[#FFF0D6]">Esc</strong> — Pause / Resume
                      </p>
                    </>
                  )}
                </div>
              )}

              <button
                type="button"
                data-testid="pause-sound-btn"
                onClick={(e) => {
                  e.currentTarget.blur()
                  void soundEngine.toggle()
                }}
                className={`moksha-btn-secondary w-full px-4 text-xs uppercase tracking-[0.16em] ${
                  isTouchMode ? 'min-h-[56px]' : 'h-9'
                }`}
              >
                {soundEnabled ? 'Sound Off' : 'Sound On'}
              </button>

              <button
                type="button"
                data-testid="pause-skip-btn"
                onClick={(e) => {
                  e.currentTarget.blur()
                  finishIntro(true)
                }}
                className={`moksha-btn-secondary w-full px-4 text-xs uppercase tracking-[0.16em] ${
                  isTouchMode ? 'min-h-[56px]' : 'h-9'
                }`}
              >
                Skip
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Development-Only ?debug=1 Diagnostics & State-Jump Panel (stripped in production build) */}
      {debugMode && (
        <aside
          data-testid="ashes-debug-panel"
          className="fixed left-4 top-20 z-40 w-64 border border-[#e6cc93]/40 bg-[#090705]/92 p-3 font-mono text-[10px] text-[#e6cc93] pointer-events-auto"
        >
          <div className="flex items-center justify-between border-b border-[#e6cc93]/25 pb-1.5 mb-2">
            <span className="font-semibold tracking-[0.18em] text-[#ffd484]">DEV DEBUG</span>
            <span>
              {debugStats.fps} FPS · {debugStats.drawCalls} DC
            </span>
          </div>
          <div className="space-y-0.5 text-[#FFF0D6]/85 mb-2.5">
            <div>STATE: {snapshot.state}</div>
            <div>
              TRIS: {debugStats.triangles.toLocaleString()} · DPR: {debugStats.pixelRatio.toFixed(2)}
            </div>
            <div>
              POS: [{snapshot.phoenixPosition.join(', ')}] · SPD: {snapshot.phoenixSpeed}
            </div>
            <div>
              CRYSTALS: {snapshot.discoveredCount}/{snapshot.totalCrystals} · CP:{' '}
              {snapshot.checkpointReached ? 'YES' : 'NO'}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              data-testid="debug-discover-next"
              onClick={(e) => {
                e.currentTarget.blur()
                engineRef.current?.debugRisesFromAshesDiscoverNext()
              }}
              className="cursor-pointer border border-[#e6cc93]/40 bg-[#1a120b] px-2 py-1 text-left hover:border-[#ffd484]"
            >
              + Discover Next
            </button>
            <button
              type="button"
              data-testid="debug-jump-checkpoint"
              onClick={(e) => {
                e.currentTarget.blur()
                engineRef.current?.jumpRisesFromAshesToCheckpoint()
              }}
              className="cursor-pointer border border-[#e6cc93]/40 bg-[#1a120b] px-2 py-1 text-left hover:border-[#ffd484]"
            >
              Checkpoint Gate
            </button>
            <button
              type="button"
              data-testid="debug-jump-darkness"
              onClick={(e) => {
                e.currentTarget.blur()
                engineRef.current?.debugRisesFromAshesJumpState('INTRO_DARKNESS')
              }}
              className="cursor-pointer border border-[#e6cc93]/25 px-2 py-1 text-left hover:border-[#e6cc93]"
            >
              01 Darkness
            </button>
            <button
              type="button"
              data-testid="debug-jump-flight"
              onClick={(e) => {
                e.currentTarget.blur()
                engineRef.current?.debugRisesFromAshesJumpState('FREE_FLIGHT')
              }}
              className="cursor-pointer border border-[#e6cc93]/25 px-2 py-1 text-left hover:border-[#e6cc93]"
            >
              02 Free Flight
            </button>
            <button
              type="button"
              data-testid="debug-jump-tunnel"
              onClick={(e) => {
                e.currentTarget.blur()
                engineRef.current?.debugRisesFromAshesJumpState('TUNNEL_MANUAL')
              }}
              className="cursor-pointer border border-[#e6cc93]/25 px-2 py-1 text-left hover:border-[#e6cc93]"
            >
              03 Tunnel
            </button>
            <button
              type="button"
              data-testid="debug-jump-autopilot"
              onClick={(e) => {
                e.currentTarget.blur()
                engineRef.current?.debugRisesFromAshesJumpState('TUNNEL_AUTOPILOT')
              }}
              className="cursor-pointer border border-[#e6cc93]/25 px-2 py-1 text-left hover:border-[#e6cc93]"
            >
              04 Autopilot
            </button>
          </div>
        </aside>
      )}

      {/* Golden Portal Light Veil Transition Overlay */}
      {snapshot.portalLightVeil > 0.005 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none"
          style={{
            opacity: snapshot.portalLightVeil,
            background:
              'radial-gradient(circle at 50% 50%, rgba(255, 244, 214, 1) 0%, rgba(246, 189, 98, 0.96) 55%, rgba(28, 16, 8, 0.92) 100%)',
          }}
        />
      )}
    </div>
  )
}
