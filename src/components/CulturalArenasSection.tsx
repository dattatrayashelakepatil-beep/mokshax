import { useEffect, useState } from 'react'
import { ArrowUpRight, Bookmark, X } from 'lucide-react'
import { CULTURAL_ARENAS, type CulturalArenaItem } from '../config/festivalData'
import type { MyPlanItem } from '../config/myPlan'
import { soundEngine } from '../engine/SoundEngine'
import { MokshaButton } from './ui/MokshaButton'

interface CulturalArenasSectionProps {
  onRegisterClick?: () => void
  isSaved: (id: string) => boolean
  onTogglePlan: (item: MyPlanItem) => void
}

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI'] as const

export function CulturalArenasSection({
  onRegisterClick,
  isSaved,
  onTogglePlan,
}: CulturalArenasSectionProps) {
  const [drawerArena, setDrawerArena] = useState<CulturalArenaItem | null>(null)

  useEffect(() => {
    if (!drawerArena) return undefined
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerArena(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [drawerArena])

  return (
    <section
      id="arenas"
      data-scene="arenas"
      className="relative section-shell scroll-mt-20"
    >
      <div className="container-editorial space-y-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-white/[0.09]">
          <h2 className="type-section text-[#FFF0D6] text-balance">
            Six <span className="text-gold">Arenas</span>
          </h2>
          <p className="type-meta text-[#D8C5A5]/80">Select any arena for details</p>
        </div>

        {/* Alternating Asymmetric Editorial Arena Presentations (No Rounded Card Grid) */}
        <div className="divide-y divide-white/[0.09] border-b border-white/[0.09]">
          {CULTURAL_ARENAS.map((arena, idx) => {
            const roman = ROMAN_NUMERALS[idx] ?? arena.index
            const isEven = idx % 2 === 1
            const saved = isSaved(`arena-${arena.id}`)

            return (
              <article
                key={arena.id}
                className="py-8 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center"
              >
                {/* Alternating Index + Title */}
                <div
                  className={`lg:col-span-6 flex items-baseline gap-5 sm:gap-7 ${
                    isEven ? 'lg:order-2 lg:pl-8' : ''
                  }`}
                >
                  <span className="font-display text-2xl sm:text-3xl text-[#E6A93C] w-10 shrink-0">
                    {roman}
                  </span>
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setDrawerArena(arena)}
                      className="text-left group cursor-pointer"
                    >
                      <h3 className="font-display text-2xl sm:text-3xl font-medium text-[#FFF0D6] group-hover:text-[#E8C98D] transition-colors">
                        {arena.title}
                      </h3>
                    </button>
                    <p className="mt-1.5 type-meta text-[#D8C5A5]/75">{arena.tag}</p>
                  </div>
                </div>

                {/* Alternating Summary + Minimal Controls */}
                <div
                  className={`lg:col-span-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    isEven ? 'lg:order-1' : ''
                  }`}
                >
                  <p className="font-body text-sm sm:text-base text-[#D8C5A5] max-w-[40ch]">
                    {arena.summary}
                  </p>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onTogglePlan({
                          id: `arena-${arena.id}`,
                          kind: 'arena',
                          title: arena.title,
                          subtitle: arena.tag,
                          venue: arena.venue,
                          sectionId: 'arenas',
                        })
                      }
                      aria-pressed={saved}
                      aria-label={saved ? `Remove ${arena.title} from My Plan` : `Save ${arena.title} to My Plan`}
                      className={`inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-md border transition-colors cursor-pointer ${
                        saved
                          ? 'border-[#E6A93C] text-[#E6A93C] bg-[#E6A93C]/10'
                          : 'border-white/[0.09] text-[#D8C5A5] hover:text-[#FFF0D6]'
                      }`}
                    >
                      <Bookmark className={`w-4 h-4 ${saved ? 'fill-[#E6A93C]' : ''}`} aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setDrawerArena(arena)}
                      aria-label={`Inspect ${arena.title} details`}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-md border border-white/[0.09] type-meta text-[#FFF0D6] hover:border-[#E6A93C] hover:text-[#E8C98D] transition-colors cursor-pointer"
                    >
                      <span>Details</span>
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      </div>

      {/* Clean Arena Detail Drawer */}
      {drawerArena && (
        <div
          className="fixed inset-0 z-[130] flex justify-end bg-[#08080A]/82 backdrop-blur-[4px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDrawerArena(null)
          }}
          data-testid="arena-detail-drawer"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="arena-drawer-title"
            className="relative h-full w-full max-w-lg bg-[#101014] border-l border-white/[0.09] p-6 sm:p-9 flex flex-col justify-between overflow-y-auto"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-4 pb-5 border-b border-white/[0.09]">
                <span className="type-meta text-[#E6A93C]">{drawerArena.tag}</span>
                <MokshaButton
                  variant="icon"
                  size="sm"
                  onClick={() => setDrawerArena(null)}
                  aria-label="Close arena details"
                >
                  <X className="w-4 h-4" />
                </MokshaButton>
              </div>

              <div className="space-y-3">
                <h3
                  id="arena-drawer-title"
                  className="font-display text-3xl font-medium text-[#FFF0D6]"
                >
                  {drawerArena.title}
                </h3>
                <p className="font-body text-base text-[#D8C5A5] leading-relaxed">
                  {drawerArena.summary}
                </p>
              </div>

              <dl className="divide-y divide-white/[0.09] border-y border-white/[0.09]">
                <div className="py-4 flex justify-between gap-4">
                  <dt className="type-meta text-[#D8C5A5]/70">Venue</dt>
                  <dd className="font-body text-sm text-[#FFF0D6] text-right">{drawerArena.venue}</dd>
                </div>
                <div className="py-4 flex justify-between gap-4">
                  <dt className="type-meta text-[#D8C5A5]/70">Format</dt>
                  <dd className="font-body text-sm text-[#FFF0D6] text-right">{drawerArena.format}</dd>
                </div>
                <div className="py-4 flex justify-between gap-4">
                  <dt className="type-meta text-[#D8C5A5]/70">Schedule &amp; Competitions</dt>
                  <dd className="font-body text-sm text-[#E8C98D] text-right">Official roster TBA</dd>
                </div>
              </dl>
            </div>

            <div className="pt-6 border-t border-white/[0.09] flex flex-wrap items-center justify-between gap-3">
              <MokshaButton
                variant="secondary"
                size="md"
                onClick={() =>
                  onTogglePlan({
                    id: `arena-${drawerArena.id}`,
                    kind: 'arena',
                    title: drawerArena.title,
                    subtitle: drawerArena.tag,
                    venue: drawerArena.venue,
                    sectionId: 'arenas',
                  })
                }
              >
                <Bookmark
                  className={`w-4 h-4 ${isSaved(`arena-${drawerArena.id}`) ? 'fill-[#E6A93C] text-[#E6A93C]' : ''}`}
                  aria-hidden="true"
                />
                <span>{isSaved(`arena-${drawerArena.id}`) ? 'Saved to Plan' : 'Save to Plan'}</span>
              </MokshaButton>

              {onRegisterClick && (
                <MokshaButton
                  variant="primary"
                  size="md"
                  onClick={() => {
                    setDrawerArena(null)
                    soundEngine.playUiCue('cta')
                    onRegisterClick()
                  }}
                  className="uppercase"
                >
                  <span>Passes</span>
                  <ArrowUpRight className="w-4 h-4" />
                </MokshaButton>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
