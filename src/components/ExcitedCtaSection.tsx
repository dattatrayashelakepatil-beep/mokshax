import { useEffect, useState } from 'react'
import { ArrowUpRight, X } from 'lucide-react'
import { CULTURAL_ARENAS, type FestivalConfigData } from '../config/festivalData'
import { soundEngine } from '../engine/SoundEngine'
import { MokshaButton, MokshaLinkButton } from './ui/MokshaButton'

interface ExcitedCtaSectionProps {
  festival: FestivalConfigData
  onModalOpenChange?: (open: boolean) => void
  onRegisterClick: () => void
}

export function ExcitedCtaSection({
  festival,
  onModalOpenChange,
  onRegisterClick,
}: ExcitedCtaSectionProps) {
  const [modalMode, setModalMode] = useState<'none' | 'events'>('none')

  useEffect(() => {
    onModalOpenChange?.(modalMode !== 'none')
  }, [modalMode, onModalOpenChange])

  useEffect(() => {
    if (modalMode === 'none') return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalMode('none')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [modalMode])

  return (
    <section
      id="excited"
      data-scene="excited"
      className="relative min-h-[100svh] flex flex-col justify-end pt-20 pb-16 sm:pb-24 lg:pb-28 px-5 sm:px-8 lg:px-14"
    >
      {/* Smooth Obsidian readability scrim preserving unobstructed upper sky for the reborn Phoenix */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[68%]"
        style={{
          background:
            'linear-gradient(to top, #080604 0%, rgba(8, 6, 4, 0.92) 50%, rgba(8, 6, 4, 0.52) 78%, transparent 100%)',
        }}
      />

      {/* Dedicated upper sky window so the reborn soaring Phoenix crowns the invitation */}
      <div className="h-[34svh] sm:h-[38svh] lg:h-[40svh] shrink-0" />

      <div className="relative z-10 container-editorial max-w-4xl text-center flex flex-col items-center">
        <h2 className="type-major text-[#FFF0D6] text-balance">
          Moksha X <span className="text-gold">is calling.</span>
        </h2>

        {/* Primary Molten Gold & Secondary Deep Charcoal 3D Action Hierarchy */}
        <div className="mt-8 w-full sm:w-auto flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-5">
          {festival.links.registerUrl.startsWith('#') ? (
            <MokshaButton
              variant="primary"
              size="lg"
              onClick={() => {
                soundEngine.playUiCue('cta')
                onRegisterClick()
              }}
              className="w-full sm:w-auto uppercase whitespace-nowrap"
            >
              <span>Register</span>
              <ArrowUpRight className="w-4 h-4 shrink-0" />
            </MokshaButton>
          ) : (
            <MokshaLinkButton
              href={festival.links.registerUrl}
              target="_blank"
              rel="noreferrer"
              variant="primary"
              size="lg"
              onClick={() => soundEngine.playUiCue('cta')}
              className="w-full sm:w-auto uppercase whitespace-nowrap"
            >
              <span>Register</span>
              <ArrowUpRight className="w-4 h-4 shrink-0" />
            </MokshaLinkButton>
          )}

          <MokshaButton
            variant="secondary"
            size="lg"
            onClick={() => {
              soundEngine.playUiCue('cta')
              setModalMode('events')
            }}
            className="w-full sm:w-auto uppercase whitespace-nowrap"
          >
            <span>Arenas</span>
            <ArrowUpRight className="w-4 h-4 text-[#FFC15A] shrink-0" />
          </MokshaButton>
        </div>
      </div>

      {/* Accessible Arenas Modal (registration uses the shared dialog) */}
      {modalMode === 'events' && (
        <div
          className="fixed inset-0 z-[130] bg-[#080604]/95 backdrop-blur-[3px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Explore Moksha X Arenas"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalMode('none')
          }}
        >
          <div className="editorial-surface max-w-xl w-full rounded-sm p-6 sm:p-9 relative my-auto">
            <MokshaButton
              variant="icon"
              size="sm"
              onClick={() => setModalMode('none')}
              aria-label="Close modal"
              className="absolute top-4 right-4"
            >
              <X className="w-4 h-4" />
            </MokshaButton>

            <div className="space-y-5 pr-8">
              <p className="type-meta text-[#E8C98D]">
                Moksha X · Arenas
              </p>
              <h3 className="type-section text-[#FFF0D6]">
                Festival Arenas
              </h3>
              <div className="divide-y divide-[#FFF0D6]/[0.06] max-h-[55vh] overflow-y-auto pr-1">
                {CULTURAL_ARENAS.map((ev) => (
                  <div key={ev.id} className="py-3.5 flex items-baseline justify-between gap-4">
                    <div className="flex items-baseline gap-3.5 min-w-0">
                      <span className="type-meta text-[#E8C98D] shrink-0 tabular-nums">
                        {ev.index}
                      </span>
                      <p className="font-display font-medium text-lg text-[#FFF0D6] truncate">
                        {ev.title}
                      </p>
                    </div>
                    <p className="type-meta text-[#D8C5A5] shrink-0 hidden sm:block">
                      {ev.tag}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
