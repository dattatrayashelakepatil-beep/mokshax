import { useEffect, useState, type CSSProperties } from 'react'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import type { FestivalConfigData } from '../config/festivalData'
import type { SceneId } from '../engine/types'
import { soundEngine } from '../engine/SoundEngine'
import { MokshaButton } from './ui/MokshaButton'

interface NavbarProps {
  festival: FestivalConfigData
  activeScene: SceneId
  onNavigate: (targetId: string) => void
  onMenuOpenChange?: (open: boolean) => void
  onRegisterClick?: () => void
}

const DESKTOP_QUICK_LINKS: { id: SceneId; label: string }[] = [
  { id: 'arenas', label: 'Arenas' },
  { id: 'guests', label: 'Artists' },
  { id: 'chairman', label: 'Visit' },
]

const MOBILE_MENU_LINKS: { id: SceneId; label: string }[] = [
  { id: 'arenas', label: 'Arenas' },
  { id: 'guests', label: 'Artists' },
  { id: 'chairman', label: 'Visit' },
  { id: 'universe', label: 'Decade' },
]

const ROLLING_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
const ROLLING_TRANSITION = `transform 0.65s ${ROLLING_EASE}, opacity 0.65s ${ROLLING_EASE}`

export function RollingBrandLogo({ roman = 'X' }: { roman?: string }) {
  const [step, setStep] = useState<{ active: number; exiting: number | null }>({
    active: 0,
    exiting: null,
  })
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (paused) return undefined
    const timer = window.setInterval(() => {
      setStep((prev) => ({
        active: (prev.active + 1) % 2,
        exiting: prev.active,
      }))
    }, 3600)
    return () => window.clearInterval(timer)
  }, [paused])

  const getLayerStyle = (index: number): CSSProperties => {
    const isActive = step.active === index
    const isExiting = step.exiting === index
    if (isActive) {
      return {
        transform: 'translateY(0%)',
        opacity: 1,
        transition: ROLLING_TRANSITION,
      }
    }
    if (isExiting) {
      return {
        transform: 'translateY(-100%)',
        opacity: 0,
        transition: ROLLING_TRANSITION,
      }
    }
    return {
      transform: 'translateY(100%)',
      opacity: 0,
      transition: 'none',
    }
  }

  return (
    <span
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      data-rolling-logo="true"
      data-active-index={step.active}
      className="relative inline-flex items-center h-10 md:h-12 min-w-[116px] sm:min-w-[172px] overflow-hidden text-[#E8C98D] select-none"
    >
      <span className="sr-only">MOKSHA {roman}</span>

      {/* State 0: Cinzel Serif */}
      <span
        aria-hidden="true"
        data-logo-state="0"
        style={{
          ...getLayerStyle(0),
          fontFamily: 'var(--font-display)',
        }}
        className="absolute inset-0 flex items-center gap-1.5 text-lg sm:text-xl font-semibold tracking-[0.08em] text-[#E8C98D] whitespace-nowrap leading-none"
      >
        <span>MOKSHA</span>
        <span className="text-[#FFF0D6] leading-none">{roman}</span>
      </span>

      {/* State 1: Devanagari Script paired cleanly with Cinzel Roman numeral */}
      <span
        aria-hidden="true"
        data-logo-state="1"
        style={getLayerStyle(1)}
        className="absolute inset-0 flex items-center gap-2 text-lg sm:text-xl text-[#E8C98D] whitespace-nowrap leading-none"
      >
        <span
          style={{ fontFamily: 'var(--font-sans)' }}
          className="font-medium tracking-[0.02em] text-[#E8C98D] leading-none"
        >
          मोक्ष
        </span>
        <span
          style={{ fontFamily: 'var(--font-display)' }}
          className="font-semibold text-[#FFF0D6] leading-none"
        >
          {roman}
        </span>
      </span>
    </span>
  )
}

export function Navbar({
  festival,
  activeScene,
  onNavigate,
  onMenuOpenChange,
  onRegisterClick,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [soundEnabled, setSoundEnabled] = useState(() => soundEngine.isEnabled())

  useEffect(() => {
    return soundEngine.subscribe(() => {
      setSoundEnabled(soundEngine.isEnabled())
    })
  }, [])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    onMenuOpenChange?.(menuOpen)
  }, [menuOpen, onMenuOpenChange])

  useEffect(() => {
    if (!menuOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [menuOpen])

  const handleLink = (id: string) => {
    onMenuOpenChange?.(false)
    setMenuOpen(false)
    onNavigate(id)
  }

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-40 safe-top pointer-events-none px-3 sm:px-6 flex justify-center">
        <div
          className={`pointer-events-auto mt-3 sm:mt-5 w-full lg:w-[75vw] max-w-[1100px] min-h-[52px] sm:min-h-[56px] rounded-[14px] px-3.5 sm:px-6 flex items-center justify-between gap-3 sm:gap-6 border transition-all duration-300 backdrop-blur-[8px] ${
            scrolled
              ? 'bg-[#080604]/88 border-[#E8C98D]/36 shadow-[inset_0_1px_0_rgba(255,240,214,0.1),0_12px_30px_rgba(0,0,0,0.56)]'
              : 'bg-[#0a0705]/72 border-[#E8C98D]/24 shadow-[inset_0_1px_0_rgba(255,240,214,0.08),0_10px_26px_rgba(0,0,0,0.46)]'
          }`}
        >
          {/* Left: MOKSHA X Wordmark */}
          <button
            type="button"
            onClick={() => handleLink('hero')}
            aria-label={`MOKSHA ${festival.edition.roman} — Return to top`}
            className="text-left shrink-0 cursor-pointer min-h-[44px] inline-flex items-center"
          >
            <RollingBrandLogo roman={festival.edition.roman} />
          </button>

          {/* Center: Single-Line Desktop Navigation */}
          <nav
            aria-label="Primary chapters"
            className="hidden lg:flex items-center justify-center gap-8 text-xs font-medium uppercase tracking-[0.14em]"
          >
            {DESKTOP_QUICK_LINKS.map((item) => {
              const isActive = activeScene === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleLink(item.id)}
                  aria-current={isActive ? 'location' : undefined}
                  className={`whitespace-nowrap shrink-0 py-2 transition-colors duration-150 cursor-pointer relative ${
                    isActive ? 'text-[#FFF0D6] font-semibold' : 'text-[#D8C5A5]/90 hover:text-[#FFF0D6]'
                  }`}
                >
                  {item.label}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 bottom-0 h-px bg-[#E8C98D] transition-opacity duration-150 ${
                      isActive ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                </button>
              )
            })}
          </nav>

          {/* Right: Passes CTA + Compact Icon-Only Sound Control (+ Mobile Menu Trigger) */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {onRegisterClick && (
              <MokshaButton
                variant="primary"
                size="sm"
                onClick={() => {
                  soundEngine.playUiCue('cta')
                  onRegisterClick()
                }}
                className="uppercase tracking-[0.12em] text-[11px] sm:text-xs px-3.5 sm:px-4 min-h-[44px] sm:min-h-[40px]"
              >
                Passes
              </MokshaButton>
            )}

            <button
              type="button"
              onClick={() => void soundEngine.toggle()}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? 'Sound On — click to mute' : 'Sound Off — click to enable sound'}
              data-nav-audio-control="true"
              data-sound-state={soundEnabled ? 'on' : 'off'}
              className={`moksha-btn-icon h-11 w-11 min-h-[44px] min-w-[44px] rounded-[10px] border transition-colors ${
                soundEnabled
                  ? 'border-[#E8C98D]/45 bg-[#1b120b] text-[#E8C98D]'
                  : 'border-[#E8C98D]/22 bg-[#120c08]/90 text-[#D8C5A5]'
              }`}
            >
              <span className="flex h-3.5 w-4 items-end justify-center gap-[2px]" aria-hidden="true">
                <span
                  className={`w-[2px] rounded-full transition-all duration-300 ${
                    soundEnabled ? 'audio-bar-1 bg-[#E8C98D] h-full' : 'bg-[#D8C5A5]/60 h-[5px]'
                  }`}
                />
                <span
                  className={`w-[2px] rounded-full transition-all duration-300 ${
                    soundEnabled ? 'audio-bar-2 bg-[#FFF0D6] h-full' : 'bg-[#D8C5A5]/60 h-[8px]'
                  }`}
                />
                <span
                  className={`w-[2px] rounded-full transition-all duration-300 ${
                    soundEnabled ? 'audio-bar-3 bg-[#E8C98D] h-full' : 'bg-[#D8C5A5]/60 h-[5px]'
                  }`}
                />
              </span>
            </button>

            <MokshaButton
              variant="icon"
              size="sm"
              onClick={() => setMenuOpen(true)}
              className="lg:hidden h-11 w-11 min-h-[44px] min-w-[44px] rounded-[10px]"
              aria-label="Open full chapter index"
              aria-expanded={menuOpen}
            >
              <Menu className="w-4 h-4 shrink-0 text-[#E8C98D]" aria-hidden="true" />
            </MokshaButton>
          </div>
        </div>
      </header>

      {/* Full-Screen Editorial Chapter Index Overlay */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#080604] flex flex-col justify-between p-5 sm:p-10 lg:p-12 overflow-y-auto safe-top safe-bottom"
          role="dialog"
          aria-modal="true"
          aria-label="Festival chapter index"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMenuOpen(false)
          }}
        >
          <div className="relative z-10 flex items-center justify-between max-w-6xl mx-auto w-full gap-4 pb-4 border-b border-[#A98743]/35">
            <span className="font-display text-xl sm:text-2xl font-medium tracking-[0.12em] text-[#FFF0D6] whitespace-nowrap">
              MOKSHA <span className="text-gold">{festival.edition.roman}</span>
            </span>
            <MokshaButton
              variant="icon"
              size="sm"
              onClick={() => setMenuOpen(false)}
              className="shrink-0"
              aria-label="Close chapter index"
            >
              <X className="w-4 h-4 text-[#FFC15A]" aria-hidden="true" />
            </MokshaButton>
          </div>

          <nav className="relative z-10 max-w-2xl mx-auto w-full my-auto py-8">
            <div className="divide-y divide-[#A98743]/22 border-y border-[#A98743]/22">
              {MOBILE_MENU_LINKS.map((item) => {
                const isActive = activeScene === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleLink(item.id)}
                    aria-current={isActive ? 'location' : undefined}
                    className="group w-full flex items-center justify-between gap-4 py-5 text-left transition-colors cursor-pointer min-h-[56px]"
                  >
                    <span
                      className={`type-subheading transition-colors duration-150 ${
                        isActive
                          ? 'text-[#E8C98D]'
                          : 'text-[#FFF0D6] group-hover:text-[#E8C98D]'
                      }`}
                    >
                      {item.label}
                    </span>
                    <ArrowUpRight className="w-4 h-4 shrink-0 text-[#E8C98D]/80" aria-hidden="true" />
                  </button>
                )
              })}
              {onRegisterClick && (
                <button
                  type="button"
                  onClick={() => {
                    onMenuOpenChange?.(false)
                    setMenuOpen(false)
                    soundEngine.playUiCue('cta')
                    onRegisterClick()
                  }}
                  className="group w-full flex items-center justify-between gap-4 py-5 text-left transition-colors cursor-pointer min-h-[56px]"
                >
                  <span className="type-subheading text-[#FFC15A]">Passes</span>
                  <ArrowUpRight className="w-4 h-4 shrink-0 text-[#FFC15A]" aria-hidden="true" />
                </button>
              )}
            </div>
          </nav>

          <div className="relative z-10 max-w-6xl mx-auto w-full flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 type-meta text-[#D8C5A5] pt-5 border-t border-[#A98743]/35">
            <span>NIT Agartala</span>
            <a
              href={`mailto:${festival.links.contactEmail}`}
              className="text-[#FFF0D6] hover:text-[#E8C98D] transition-colors"
            >
              {festival.links.contactEmail}
            </a>
          </div>
        </div>
      )}
    </>
  )
}
