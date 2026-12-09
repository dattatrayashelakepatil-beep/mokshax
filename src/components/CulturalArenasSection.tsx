import { useState } from 'react'
import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { CULTURAL_ARENAS } from '../config/festivalData'
import { soundEngine } from '../engine/SoundEngine'
import { MokshaButton } from './ui/MokshaButton'

interface CulturalArenasSectionProps {
  onRegisterClick?: () => void
}

export function CulturalArenasSection({ onRegisterClick }: CulturalArenasSectionProps) {
  const [activeId, setActiveId] = useState<string>(CULTURAL_ARENAS[0].id)
  const activeArena = CULTURAL_ARENAS.find((a) => a.id === activeId) || CULTURAL_ARENAS[0]

  return (
    <section
      id="arenas"
      data-scene="arenas"
      className="relative section-shell"
    >
      <div className="container-editorial xl:pr-14">
        {/* Asymmetric Two-Column Festival Programme Composition (no SaaS grids) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">
          {/* Left Sticky Stage Dossier */}
          <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-8" data-reveal="up">
            <div>
              <p className="type-meta text-[#E8C98D] mb-4">Programme</p>
              <h2 className="type-section text-[#FFF0D6] text-balance">
                Six <span className="text-gold">stages.</span>
              </h2>
            </div>

            {/* Active Arena Editorial Dossier — desktop only; mobile uses the accordion as the single source */}
            <div className="hidden lg:block pt-6 border-t border-[#A98743]/25 space-y-4">
              <div className="flex items-baseline justify-between gap-4">
                <span className="type-meta text-[#E8C98D]">{activeArena.tag}</span>
                <span className="type-meta text-[#D8C5A5]">Schedule TBA</span>
              </div>

              <h3 className="font-display text-2xl sm:text-3xl font-medium text-[#FFF0D6] leading-tight">
                {activeArena.title}
              </h3>

              <p className="type-body text-[#D8C5A5] max-w-[38ch]">
                {activeArena.summary}
              </p>

              <dl className="grid grid-cols-2 gap-4 pt-3 border-t border-[#FFF0D6]/[0.06]">
                <div>
                  <dt className="type-meta text-[#D8C5A5]/70">Setting</dt>
                  <dd className="mt-1 font-body text-sm text-[#FFF0D6]">{activeArena.venue}</dd>
                </div>
                <div>
                  <dt className="type-meta text-[#D8C5A5]/70">Format</dt>
                  <dd className="mt-1 font-body text-sm text-[#FFF0D6]">{activeArena.format}</dd>
                </div>
              </dl>

              {onRegisterClick && (
                <div className="pt-2">
                  <MokshaButton
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      soundEngine.playUiCue('cta')
                      onRegisterClick()
                    }}
                    className="whitespace-nowrap"
                  >
                    <span>Passes</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#E8C98D]" />
                  </MokshaButton>
                </div>
              )}
            </div>
          </div>

          {/* Right Editorial Typographic Stage Directory */}
          <div className="lg:col-span-7 border-t border-[#A98743]/22" data-reveal="up">
            {CULTURAL_ARENAS.map((arena) => {
              const isActive = arena.id === activeArena.id
              return (
                <article
                  key={arena.id}
                  className={`border-b border-[#A98743]/22 transition-colors duration-150 ${
                    isActive
                      ? 'bg-[#15100C]/85 border-l-2 border-l-[#E8C98D]'
                      : 'hover:bg-[#15100C]/45 border-l-2 border-l-transparent'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isActive}
                    onMouseEnter={() => setActiveId(arena.id)}
                    onFocus={() => setActiveId(arena.id)}
                    onClick={() => setActiveId(arena.id)}
                    className="group w-full text-left py-6 sm:py-7 px-3 sm:px-5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8C98D] focus-visible:ring-inset"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
                      <h3
                        className={`font-display text-xl sm:text-2xl font-medium transition-colors ${
                          isActive ? 'text-[#E8C98D]' : 'text-[#FFF0D6] group-hover:text-[#E8C98D]'
                        }`}
                      >
                        {arena.title}
                      </h3>
                      <span className="inline-flex items-center gap-2 type-meta text-[#D8C5A5]/80 shrink-0">
                        <span>{arena.tag}</span>
                        <ChevronDown
                          aria-hidden="true"
                          className={`w-4 h-4 text-[#E8C98D] transition-transform duration-200 lg:hidden ${
                            isActive ? 'rotate-180' : ''
                          }`}
                        />
                      </span>
                    </div>
                  </button>

                  {isActive && (
                    <div className="px-3 sm:px-5 pb-5 space-y-3 lg:hidden">
                      <p className="type-body text-[#D8C5A5]">{arena.summary}</p>
                      <p className="type-meta text-[#E8C98D]">
                        {arena.venue} · {arena.format}
                      </p>
                      {onRegisterClick && (
                        <MokshaButton
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            soundEngine.playUiCue('cta')
                            onRegisterClick()
                          }}
                          className="whitespace-nowrap"
                        >
                          <span>Passes</span>
                          <ArrowUpRight className="w-3.5 h-3.5 text-[#E8C98D]" />
                        </MokshaButton>
                      )}
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
