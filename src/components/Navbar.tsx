import { useEffect, useState, type CSSProperties } from 'react'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import type { FestivalConfigData } from '../config/festivalData'
import type { SceneId } from '../engine/types'
import { CHAPTER_INDEX_ITEMS } from '../config/chapters'
import { soundEngine } from '../engine/SoundEngine'
import { MokshaButton, MokshaLinkButton } from './ui/MokshaButton'

interface NavbarProps {
  festival: FestivalConfigData
  activeScene: SceneId
  onNavigate: (targetId: string) => void
  onMenuOpenChange?: (open: boolean) => void
  onRegisterClick?: () => void
}

const DESKTOP_QUICK_LINKS: { id: SceneId; label: string }[] = [
  { id: 'universe', label: 'Decade' },
  { id: 'arenas', label: 'Arenas' },
  { id: 'guests', label: 'Guests' },
  { id: 'partners', label: 'Sponsors' },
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
  const [volume, setVolume] = useState(() => soundEngine.getVolume())

  useEffect(() => {
    return soundEngine.subscribe(() => {
      setSoundEnabled(soundEngine.isEnabled())
      setVolume(soundEngine.getVolume())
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
      <header
        className={`fixed inset-x-0 top-0 z-40 safe-top transition-colors duration-300 ${
          scrolled
            ? 'bg-[#080604] border-b border-[#FFF0D6]/[0.08] py-2.5 sm:py-3'
            : 'bg-[#080604]/55 py-3.5 sm:py-5'
        }`}
      >
        <div className="container-editorial px-3.5 sm:px-8 lg:px-14 flex items-center justify-between gap-2 sm:gap-8">
          {/* Left: 3-Font Rolling Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleLink('hero')}
            aria-label={`MOKSHA ${festival.edition.roman} — Return to top`}
            className="text-left shrink-0 cursor-pointer min-h-[44px] inline-flex items-center"
          >
            <RollingBrandLogo roman={festival.edition.roman} />
          </button>

          {/* Center: Single-Line Desktop Navigation (Manrope) */}
          <nav
            aria-label="Primary chapters"
            className="hidden lg:flex items-center gap-7 text-sm font-medium tracking-[0.02em]"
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
                    isActive ? 'text-[#FFF0D6] font-semibold' : 'text-[#D8C5A5] hover:text-[#FFF0D6]'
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

          {/* Right: Single Sound Control (Sound ON/OFF + Master Volume) + Register CTA + Index Trigger */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <div
              className={`moksha-control-shell h-12 ${soundEnabled ? 'gap-2 px-3' : 'w-12'}`}
              data-nav-audio-control="true"
              data-sound-state={soundEnabled ? 'on' : 'off'}
            >
              <button
                type="button"
                onClick={() => void soundEngine.toggle()}
                aria-pressed={soundEnabled}
                aria-label={soundEnabled ? 'Sound On — click to mute' : 'Sound Off — click to enable sound'}
                className="inline-flex h-full items-center justify-center text-[#EFE2CC] hover:text-[#E8C98D] transition-colors shrink-0 cursor-pointer border-0 bg-transparent"
              >
                <span className="flex h-3.5 w-4 items-end justify-center gap-[2px]" aria-hidden="true">
                  <span
                    className={`w-[2px] rounded-full transition-all duration-300 ${
                      soundEnabled ? 'audio-bar-1 bg-[#E8C98D] h-full' : 'bg-[#D8C5A5]/55 h-[5px]'
                    }`}
                  />
                  <span
                    className={`w-[2px] rounded-full transition-all duration-300 ${
                      soundEnabled ? 'audio-bar-2 bg-[#FFF0D6] h-full' : 'bg-[#D8C5A5]/55 h-[8px]'
                    }`}
                  />
                  <span
                    className={`w-[2px] rounded-full transition-all duration-300 ${
                      soundEnabled ? 'audio-bar-3 bg-[#E8C98D] h-full' : 'bg-[#D8C5A5]/55 h-[5px]'
                    }`}
                  />
                </span>
              </button>

              {soundEnabled && (
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={volume}
                  onChange={(e) => soundEngine.setVolume(Number(e.target.value))}
                  aria-label="Master volume"
                  className="h-1 w-12 sm:w-14 cursor-pointer appearance-none rounded-full bg-[#A98743]/35 accent-[#D4AC61]"
                />
              )}
            </div>

            {festival.links.registerUrl.startsWith('#') && onRegisterClick ? (
              <MokshaButton
                variant="primary"
                size="sm"
                onClick={onRegisterClick}
                className="hidden min-[380px]:inline-flex px-2.5 sm:px-3.5 whitespace-nowrap shrink-0"
              >
                <span>Register</span>
                <ArrowUpRight className="w-3 h-3 shrink-0" />
              </MokshaButton>
            ) : (
              <MokshaLinkButton
                href={festival.links.registerUrl}
                target="_blank"
                rel="noreferrer"
                variant="primary"
                size="sm"
                className="hidden min-[380px]:inline-flex px-2.5 sm:px-3.5 whitespace-nowrap shrink-0"
              >
                <span>Register</span>
                <ArrowUpRight className="w-3 h-3 shrink-0" />
              </MokshaLinkButton>
            )}

            <MokshaButton
              variant="secondary"
              size="sm"
              onClick={() => setMenuOpen(true)}
              className="w-12 sm:w-auto px-0 sm:px-3 shrink-0 whitespace-nowrap"
              aria-label="Open full chapter index"
              aria-expanded={menuOpen}
            >
              <Menu className="w-3.5 h-3.5 shrink-0 text-[#E8C98D]" />
              <span className="hidden sm:inline">Index</span>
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

          <nav className="relative z-10 max-w-6xl mx-auto w-full my-auto py-8">
            <p className="type-meta text-[#E8C98D] mb-6">
              Index
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-1">
              {CHAPTER_INDEX_ITEMS.map((item) => {
                const isActive = activeScene === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleLink(item.id)}
                    aria-current={isActive ? 'location' : undefined}
                    className={`group flex items-center justify-between gap-4 py-3.5 text-left border-b transition-colors cursor-pointer min-h-[54px] ${
                      isActive
                        ? 'border-[#E8C98D]'
                        : 'border-[#A98743]/28 hover:border-[#E8C98D]/70'
                    }`}
                  >
                    <span className="flex items-baseline gap-4 min-w-0">
                      <span className="type-meta text-[#E8C98D] w-8 shrink-0">
                        {item.roman}
                      </span>
                      <span
                        className={`type-subheading transition-all duration-200 truncate ${
                          isActive
                            ? 'text-[#E8C98D]'
                            : 'text-[#FFF0D6] group-hover:text-[#E8C98D] group-hover:translate-x-1.5'
                        }`}
                      >
                        {item.fullLabel}
                      </span>
                    </span>
                    <ArrowUpRight
                      className={`w-4 h-4 shrink-0 transition-all duration-200 ${
                        isActive
                          ? 'text-[#E8C98D] opacity-100'
                          : 'text-[#E8C98D] opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0'
                      }`}
                    />
                  </button>
                )
              })}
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
