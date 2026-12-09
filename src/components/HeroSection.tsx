import { ArrowDown, ArrowUpRight } from 'lucide-react'
import type { FestivalConfigData } from '../config/festivalData'
import { soundEngine } from '../engine/SoundEngine'
import { MokshaButton } from './ui/MokshaButton'

interface HeroSectionProps {
  festival: FestivalConfigData
  onExploreClick: () => void
  onRegisterClick: () => void
}

export function HeroSection({ festival, onExploreClick, onRegisterClick }: HeroSectionProps) {
  return (
    <section
      id="hero"
      data-scene="hero"
      className="relative min-h-[100svh] flex flex-col justify-between pt-20 sm:pt-24 pb-[max(4.5rem,env(safe-area-inset-bottom))] sm:pb-7 px-5 sm:px-8 lg:px-14"
    >
      {/* Smooth Deep Obsidian bottom legibility gradient across all viewports */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%]"
        style={{
          background:
            'linear-gradient(to top, rgba(8, 6, 4, 0.94) 0%, rgba(8, 6, 4, 0.68) 54%, transparent 100%)',
        }}
      />

      {/* Main Responsive Stage Composition — synchronized with upper-sky 3D Phoenix framing */}
      <div className="container-editorial flex-1 flex flex-col justify-end items-center gap-4 relative z-10 pb-2 sm:pb-4">
        {/* Dedicated upper sky canvas kept completely open for the soaring 3D Phoenix */}
        <div className="h-[34svh] sm:h-[40svh] lg:h-[44svh] shrink-0" aria-hidden="true" />

        {/* Editorial Festival Display Block — Cinzel + Manrope UI + IBM Plex Mono */}
        <div className="flex flex-col items-center text-center">
          <p className="type-meta text-[#D8C5A5] mb-3 sm:mb-4 hero-stagger">
            NIT Agartala · <span className="text-[#E8C98D]">{festival.dates.yearTarget}</span>
          </p>

          <h1 className="type-hero text-[#FFF0D6] whitespace-nowrap hero-stagger">
            MOKSHA <span className="text-gold">{festival.edition.roman}</span>
          </h1>

          <p className="mt-3 sm:mt-4 type-subheading text-[#FFF0D6]/90 max-w-[34ch] text-balance hero-stagger font-normal">
            A decade of culture.
          </p>

          {/* Primary Action + Scroll Down Symbol */}
          <div className="mt-7 sm:mt-9 w-full sm:w-auto flex flex-col sm:flex-row items-center justify-center gap-3.5 sm:gap-5 hero-stagger">
            <MokshaButton
              variant="primary"
              size="lg"
              onClick={() => {
                soundEngine.playUiCue('cta')
                onRegisterClick()
              }}
              className="w-full sm:w-auto whitespace-nowrap"
            >
              <span>Passes</span>
              <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </MokshaButton>

            <MokshaButton
              variant="icon"
              size="lg"
              onClick={() => {
                soundEngine.playUiCue('cta')
                onExploreClick()
              }}
              aria-label="Scroll down"
              className="shrink-0"
            >
              <ArrowDown className="w-4 h-4 shrink-0" aria-hidden="true" />
            </MokshaButton>
          </div>
        </div>
      </div>
    </section>
  )
}
