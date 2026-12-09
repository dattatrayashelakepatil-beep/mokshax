import { useEffect, useState } from 'react'
import { ArrowUpRight, Bookmark, Menu, Volume2, VolumeX, X } from 'lucide-react'
import type { FestivalConfigData } from '../config/festivalData'
import { soundEngine } from '../engine/SoundEngine'
import { MokshaButton } from './ui/MokshaButton'

interface NavbarProps {
  festival: FestivalConfigData
  activeSection: string
  planCount: number
  onNavigate: (id: string) => void
  onMenuOpenChange?: (open: boolean) => void
  onRegisterClick?: () => void
  onOpenPlan?: () => void
}

const NAV_LINKS: { id: string; label: string }[] = [
  { id: 'arenas', label: 'Arenas' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'legacy', label: 'Legacy' },
  { id: 'visit', label: 'Visit' },
]

export function RollingBrandLogo({ roman = 'X' }: { roman?: string }) {
  return (
    <span className="font-display text-sm sm:text-base font-medium tracking-[0.2em] text-[#FFF0D6]">
      MOKSHA <span className="text-gold">{roman}</span>
    </span>
  )
}

export function Navbar({
  festival,
  activeSection,
  planCount,
  onNavigate,
  onMenuOpenChange,
  onRegisterClick,
  onOpenPlan,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [soundEnabled, setSoundEnabled] = useState(() => soundEngine.isEnabled())

  useEffect(() => {
    return soundEngine.subscribe(() => setSoundEnabled(soundEngine.isEnabled()))
  }, [])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && menuOpen) {
        onMenuOpenChange?.(false)
        setMenuOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [menuOpen, onMenuOpenChange])

  const setMenuState = (open: boolean) => {
    onMenuOpenChange?.(open)
    setMenuOpen(open)
  }

  const handleLink = (id: string) => {
    setMenuState(false)
    onNavigate(id)
  }

  return (
    <>
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-colors duration-200 border-b ${
          scrolled
            ? 'bg-[#08080A]/88 backdrop-blur-[10px] border-white/[0.09]'
            : 'bg-[#08080A]/45 backdrop-blur-[4px] border-white/[0.06]'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 h-16 flex items-center justify-between gap-4">
          {/* Left: MOKSHA X Identity */}
          <button
            type="button"
            onClick={() => handleLink('hero')}
            aria-label="MOKSHA X — Return to top"
            className="font-display text-sm sm:text-base font-medium tracking-[0.2em] text-[#FFF0D6] hover:text-[#E8C98D] transition-colors cursor-pointer shrink-0 py-2"
          >
            MOKSHA <span className="text-gold">{festival.edition.roman}</span>
          </button>

          {/* Centre: Desktop Navigation */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-7">
            {NAV_LINKS.map((item) => {
              const isActive = activeSection === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleLink(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative py-2 font-body text-xs uppercase tracking-[0.14em] transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[#FFF0D6]'
                      : 'text-[#D8C5A5]/80 hover:text-[#FFF0D6]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-0.5 h-[1.5px] bg-[#E85D1A]"
                    />
                  )}
                </button>
              )
            })}
          </nav>

          {/* Right: My Plan + Passes + Sound + Mobile Menu */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {onOpenPlan && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiCue('cta')
                  onOpenPlan()
                }}
                aria-label={`Open My Plan (${planCount} saved)`}
                className="relative inline-flex items-center gap-1.5 min-h-[44px] px-2.5 sm:px-3 rounded-md text-[#FFF0D6] hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <Bookmark
                  className={`w-4 h-4 ${planCount > 0 ? 'text-[#E6A93C] fill-[#E6A93C]/25' : 'text-[#D8C5A5]'}`}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline font-body text-xs tracking-[0.06em] uppercase text-[#D8C5A5]">
                  My Plan
                </span>
                <span className="type-meta text-[#E6A93C] tabular-nums">{planCount}</span>
              </button>
            )}

            {onRegisterClick && (
              <MokshaButton
                variant="primary"
                size="sm"
                onClick={() => {
                  soundEngine.playUiCue('cta')
                  onRegisterClick()
                }}
                className="uppercase tracking-[0.12em] text-[11px] sm:text-xs px-3.5 sm:px-4 min-h-[40px]"
              >
                Passes
              </MokshaButton>
            )}

            <button
              type="button"
              onClick={() => void soundEngine.toggle()}
              aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
              aria-pressed={soundEnabled}
              className="hidden sm:inline-flex items-center justify-center w-11 h-11 min-w-[44px] min-h-[44px] rounded-md text-[#D8C5A5] hover:text-[#FFF0D6] hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-[#E6A93C]" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMenuState(!menuOpen)}
              aria-expanded={menuOpen}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-11 h-11 min-w-[44px] min-h-[44px] rounded-md text-[#FFF0D6] hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Navigation Drawer */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#08080A]/96 backdrop-blur-[10px] flex flex-col justify-between p-5 sm:p-8 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/[0.09]">
            <span className="font-display text-base font-medium tracking-[0.2em] text-[#FFF0D6]">
              MOKSHA <span className="text-gold">{festival.edition.roman}</span>
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void soundEngine.toggle()}
                aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
                aria-pressed={soundEnabled}
                className="inline-flex items-center justify-center w-11 h-11 min-w-[44px] min-h-[44px] rounded-md text-[#D8C5A5] hover:text-[#FFF0D6]"
              >
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-[#E6A93C]" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              <MokshaButton
                variant="icon"
                size="sm"
                onClick={() => setMenuState(false)}
                aria-label="Close navigation menu"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </MokshaButton>
            </div>
          </div>

          <nav className="my-auto py-8 divide-y divide-white/[0.09]">
            {NAV_LINKS.map((item) => {
              const isActive = activeSection === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleLink(item.id)}
                  className="w-full flex items-center justify-between py-5 text-left min-h-[56px] cursor-pointer"
                >
                  <span
                    className={`font-display text-2xl transition-colors ${
                      isActive ? 'text-[#E6A93C]' : 'text-[#FFF0D6]'
                    }`}
                  >
                    {item.label}
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-[#E8C98D]" aria-hidden="true" />
                </button>
              )
            })}
          </nav>

          <div className="pt-4 border-t border-white/[0.09] flex items-center justify-between gap-3">
            {onOpenPlan && (
              <MokshaButton
                variant="secondary"
                size="md"
                onClick={() => {
                  setMenuState(false)
                  onOpenPlan()
                }}
              >
                My Plan ({planCount})
              </MokshaButton>
            )}
            {onRegisterClick && (
              <MokshaButton
                variant="primary"
                size="md"
                onClick={() => {
                  setMenuState(false)
                  onRegisterClick()
                }}
                className="uppercase"
              >
                Get Passes
              </MokshaButton>
            )}
          </div>
        </div>
      )}
    </>
  )
}
