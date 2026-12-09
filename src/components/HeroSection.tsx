import { ArrowDown } from 'lucide-react'
import type { FestivalConfigData } from '../config/festivalData'
import { soundEngine } from '../engine/SoundEngine'

interface HeroSectionProps {
  festival: FestivalConfigData
  onExploreClick: () => void
  onRegisterClick: () => void
}

function TicketPassIcon() {
  return (
    <svg
      width="32"
      height="22"
      viewBox="0 0 32 22"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_2px_6px_rgba(240,120,34,0.35)]"
    >
      <defs>
        <linearGradient id="mokshaTicketGold" x1="2" y1="2" x2="30" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF0D6" />
          <stop offset="45%" stopColor="#E8C98D" />
          <stop offset="100%" stopColor="#B8863B" />
        </linearGradient>
      </defs>
      <path
        d="M3.5 3.5C3.5 2.67 4.17 2 5 2H27C27.83 2 28.5 2.67 28.5 3.5V8.1C27.12 8.32 26.06 9.52 26.06 11C26.06 12.48 27.12 13.68 28.5 13.9V18.5C28.5 19.33 27.83 20 27 20H5C4.17 20 3.5 19.33 3.5 18.5V13.9C4.88 13.68 5.94 12.48 5.94 11C5.94 9.52 4.88 8.32 3.5 8.1V3.5Z"
        fill="url(#mokshaTicketGold)"
        stroke="#FFF0D6"
        strokeOpacity="0.45"
        strokeWidth="0.9"
      />
      <line
        x1="21.2"
        y1="4.5"
        x2="21.2"
        y2="17.5"
        stroke="#080604"
        strokeOpacity="0.48"
        strokeWidth="1.1"
        strokeDasharray="2 2"
      />
      <rect x="8.2" y="7.5" width="9.5" height="7" rx="1" stroke="#080604" strokeOpacity="0.48" strokeWidth="1" />
    </svg>
  )
}

export function HeroSection({ festival, onExploreClick, onRegisterClick }: HeroSectionProps) {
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
            A DECADE OF CULTURE.
          </p>

          {/* Compact 3D Ticket-Inspired Passes Control */}
          <div className="mt-6 sm:mt-7 hero-stagger">
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiCue('cta')
                onRegisterClick()
              }}
              aria-label="Open passes"
              className="moksha-ticket-btn"
            >
              <TicketPassIcon />
            </button>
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
