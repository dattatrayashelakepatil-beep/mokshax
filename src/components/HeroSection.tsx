import { ArrowDown } from 'lucide-react'
import type { FestivalConfigData } from '../config/festivalData'
import { soundEngine } from '../engine/SoundEngine'
import { MokshaButton } from './ui/MokshaButton'

interface HeroSectionProps {
  festival: FestivalConfigData
  onExploreClick: () => void
  onRegisterClick: () => void
}

export function HeroSection({ festival, onExploreClick, onRegisterClick }: HeroSectionProps) {
  const dateSummary = festival.dates.isConfirmed
    ? `${festival.dates.dayDisplay} ${festival.dates.monthDisplay} ${festival.dates.yearTarget}`
    : `${festival.dates.yearTarget} · Dates TBA`

  return (
    <section
      id="hero"
      data-scene="hero"
      className="relative min-h-[100svh] flex flex-col justify-end pt-20 sm:pt-24 pb-[max(4.75rem,env(safe-area-inset-bottom))] sm:pb-12 px-5 sm:px-8 lg:px-14"
    >
      {/* Subtle lower-sky legibility gradient preserving the soaring 3D Phoenix */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[52%]"
        style={{
          background:
            'linear-gradient(to top, rgba(8, 6, 4, 0.92) 0%, rgba(8, 6, 4, 0.56) 54%, transparent 100%)',
        }}
      />

      {/* Lower-Middle Editorial Composition beneath the Phoenix focal point */}
      <div className="container-editorial flex-1 flex flex-col justify-end items-center relative z-10 pb-2 sm:pb-4">
        <div className="h-[36svh] sm:h-[42svh] lg:h-[46svh] shrink-0" aria-hidden="true" />

        <div className="flex flex-col items-center text-center">
          <h1
            className="type-hero text-[#FFF0D6] whitespace-nowrap hero-stagger"
            style={{
              textShadow: '0 4px 28px rgba(8, 6, 4, 0.9), 0 0 18px rgba(232, 201, 141, 0.16)',
            }}
          >
            MOKSHA <span className="text-gold">{festival.edition.roman}</span>
          </h1>

          <p className="mt-2.5 sm:mt-3 font-body text-xs sm:text-sm uppercase tracking-[0.24em] text-[#FFF0D6]/85 hero-stagger">
            {festival.edition.tagline}
          </p>

          <p className="mt-3 font-body text-xs sm:text-sm text-[#D8C5A5] tracking-[0.04em] hero-stagger">
            NIT Agartala&apos;s cultural festival · {dateSummary}
          </p>

          {/* Two Clear Actions: GET PASSES & EXPLORE ARENAS */}
          <div className="mt-6 sm:mt-7 flex flex-wrap items-center justify-center gap-3.5 hero-stagger">
            <MokshaButton
              variant="primary"
              size="md"
              onClick={() => {
                soundEngine.playUiCue('cta')
                onRegisterClick()
              }}
              className="uppercase tracking-[0.14em] px-6"
            >
              Get Passes
            </MokshaButton>
            <MokshaButton
              variant="secondary"
              size="md"
              onClick={() => {
                soundEngine.playUiCue('cta')
                onExploreClick()
              }}
              className="uppercase tracking-[0.12em] px-5"
            >
              Explore Arenas
            </MokshaButton>
          </div>
        </div>
      </div>

      {/* Discreet Lower-Right Scroll Indicator */}
      <button
        type="button"
        onClick={() => {
          soundEngine.playUiCue('cta')
          onExploreClick()
        }}
        aria-label="Scroll down"
        className="moksha-btn-icon absolute bottom-[max(4.5rem,env(safe-area-inset-bottom))] sm:bottom-[max(4.75rem,env(safe-area-inset-bottom))] right-5 sm:right-8 lg:right-12 z-20 h-11 w-11 min-h-[44px] min-w-[44px] rounded-[10px]"
      >
        <ArrowDown className="w-4 h-4 text-[#E8C98D]" aria-hidden="true" />
      </button>
    </section>
  )
}
