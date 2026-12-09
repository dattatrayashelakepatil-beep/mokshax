import { useMemo, useState } from 'react'
import { Bookmark, Search } from 'lucide-react'
import { CULTURAL_ARENAS, type FestivalConfigData } from '../config/festivalData'
import type { MyPlanItem } from '../config/myPlan'

export interface ScheduleEventItem {
  id: string
  day: string
  time: string
  title: string
  arenaId: string
  arenaName: string
  type: 'Concert' | 'Competition' | 'Showcase' | 'Session'
  performer?: string
}

/**
 * Populated only from confirmed official schedule data.
 * Remains empty while MOKSHA X dates & timings are TBA.
 */
export const CONFIRMED_SCHEDULE_EVENTS: ScheduleEventItem[] = []

interface ScheduleSectionProps {
  festival: FestivalConfigData
  isSaved: (id: string) => boolean
  onTogglePlan: (item: MyPlanItem) => void
}

export function ScheduleSection({
  festival,
  isSaved,
  onTogglePlan,
}: ScheduleSectionProps) {
  const days = useMemo(
    () => Array.from(new Set(CONFIRMED_SCHEDULE_EVENTS.map((e) => e.day))),
    []
  )
  const [selectedDay, setSelectedDay] = useState<string>('all')
  const [selectedArena, setSelectedArena] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [savedOnly, setSavedOnly] = useState<boolean>(false)

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return CONFIRMED_SCHEDULE_EVENTS.filter((ev) => {
      if (selectedDay !== 'all' && ev.day !== selectedDay) return false
      if (selectedArena !== 'all' && ev.arenaId !== selectedArena) return false
      if (savedOnly && !isSaved(ev.id)) return false
      if (q) {
        const haystack = `${ev.title} ${ev.arenaName} ${ev.type} ${ev.performer ?? ''}`.toLowerCase()
        if (!haystack.includes(q)) return false
      }
      return true
    })
  }, [selectedDay, selectedArena, savedOnly, searchQuery, isSaved])

  return (
    <section
      id="schedule"
      data-scene="partners"
      className="relative section-shell scroll-mt-20"
    >
      <div className="container-editorial space-y-10">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-white/[0.09]">
          <h2 className="type-section text-[#FFF0D6]">
            Festival <span className="text-gold">Schedule</span>
          </h2>
          <p className="type-meta text-[#E6A93C]">
            {festival.dates.isConfirmed
              ? `${festival.dates.dayDisplay} ${festival.dates.monthDisplay} ${festival.dates.yearTarget}`
              : 'Dates & Timings TBA'}
          </p>
        </div>

        {/* Functional Controls: Day Filter, Arena Filter, Search & My Schedule Toggle */}
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Search */}
            <div className="relative flex-1 max-w-md">
              <Search
                className="w-4 h-4 text-[#D8C5A5]/65 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search events, performers, or arenas..."
                aria-label="Search festival schedule"
                className="w-full min-h-[44px] pl-10 pr-4 rounded-md bg-[#101014] border border-white/[0.09] text-sm font-body text-[#FFF0D6] placeholder:text-[#D8C5A5]/50 focus:outline-none focus:border-[#E6A93C]"
              />
            </div>

            {/* Day Navigation + My Schedule Toggle */}
            <div className="flex flex-wrap items-center gap-2">
              {days.length > 0 && (
                <div role="group" aria-label="Filter by day" className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedDay('all')}
                    className={`min-h-[44px] px-3.5 rounded-md type-meta transition-colors cursor-pointer border ${
                      selectedDay === 'all'
                        ? 'bg-[#E85D1A]/20 border-[#E85D1A] text-[#FFF0D6]'
                        : 'border-white/[0.09] text-[#D8C5A5] hover:text-[#FFF0D6]'
                    }`}
                  >
                    All Days
                  </button>
                  {days.map((day) => (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setSelectedDay(day)}
                      className={`min-h-[44px] px-3.5 rounded-md type-meta transition-colors cursor-pointer border ${
                        selectedDay === day
                          ? 'bg-[#E85D1A]/20 border-[#E85D1A] text-[#FFF0D6]'
                          : 'border-white/[0.09] text-[#D8C5A5] hover:text-[#FFF0D6]'
                      }`}
                    >
                      {day}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                aria-pressed={savedOnly}
                onClick={() => setSavedOnly((v) => !v)}
                className={`inline-flex items-center gap-2 min-h-[44px] px-4 rounded-md type-meta transition-colors cursor-pointer border ${
                  savedOnly
                    ? 'bg-[#E6A93C]/20 border-[#E6A93C] text-[#FFF0D6]'
                    : 'border-white/[0.09] text-[#D8C5A5] hover:text-[#FFF0D6]'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                <span>My Schedule</span>
              </button>
            </div>
          </div>

          {/* Arena Filters */}
          <div role="group" aria-label="Filter by arena" className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedArena('all')}
              className={`min-h-[40px] px-3.5 rounded-md font-body text-xs transition-colors cursor-pointer border ${
                selectedArena === 'all'
                  ? 'border-[#E6A93C] text-[#E6A93C] bg-[#E6A93C]/10'
                  : 'border-white/[0.09] text-[#D8C5A5]/80 hover:text-[#FFF0D6]'
              }`}
            >
              All Arenas
            </button>
            {CULTURAL_ARENAS.map((arena) => (
              <button
                key={arena.id}
                type="button"
                onClick={() => setSelectedArena(arena.id)}
                className={`min-h-[40px] px-3.5 rounded-md font-body text-xs transition-colors cursor-pointer border ${
                  selectedArena === arena.id
                    ? 'border-[#E6A93C] text-[#E6A93C] bg-[#E6A93C]/10'
                    : 'border-white/[0.09] text-[#D8C5A5]/80 hover:text-[#FFF0D6]'
                }`}
              >
                {arena.title}
              </button>
            ))}
          </div>
        </div>

        {/* Chronological Event Timeline or Honest Announcement State */}
        {filteredEvents.length > 0 ? (
          <div className="divide-y divide-white/[0.09] border-y border-white/[0.09]">
            {filteredEvents.map((ev) => {
              const saved = isSaved(ev.id)
              return (
                <div
                  key={ev.id}
                  className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-8 min-w-0">
                    <span className="type-meta text-[#E6A93C] w-28 shrink-0 tabular-nums">
                      {ev.day} · {ev.time}
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-display text-lg sm:text-xl font-medium text-[#FFF0D6] truncate">
                        {ev.title}
                      </h3>
                      <p className="mt-0.5 font-body text-xs text-[#D8C5A5]">
                        {ev.arenaName} · {ev.type}
                        {ev.performer ? ` · ${ev.performer}` : ''}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onTogglePlan({
                        id: ev.id,
                        kind: 'schedule',
                        title: ev.title,
                        subtitle: `${ev.arenaName} · ${ev.type}`,
                        time: `${ev.day} · ${ev.time}`,
                        sectionId: 'schedule',
                      })
                    }
                    aria-pressed={saved}
                    aria-label={saved ? `Remove ${ev.title} from My Plan` : `Save ${ev.title} to My Plan`}
                    className={`inline-flex items-center gap-2 min-h-[44px] px-4 rounded-md type-meta transition-colors cursor-pointer border shrink-0 ${
                      saved
                        ? 'border-[#E6A93C] text-[#E6A93C] bg-[#E6A93C]/10'
                        : 'border-white/[0.09] text-[#D8C5A5] hover:text-[#FFF0D6]'
                    }`}
                  >
                    <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-[#E6A93C]' : ''}`} aria-hidden="true" />
                    <span>{saved ? 'Saved' : 'Save'}</span>
                  </button>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="py-12 border-y border-white/[0.09] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <p className="font-display text-xl text-[#FFF0D6]">
                {CONFIRMED_SCHEDULE_EVENTS.length === 0
                  ? 'Official schedule to be announced.'
                  : 'No events match your current filters.'}
              </p>
              <p className="font-body text-sm text-[#D8C5A5] max-w-[56ch]">
                {CONFIRMED_SCHEDULE_EVENTS.length === 0
                  ? 'Confirmed stage timings, competitions, and Pro-Nite slots will appear here once published by Gymkhana & BCC, NIT Agartala.'
                  : 'Try clearing your search or switching arena and day filters.'}
              </p>
            </div>

            {(searchQuery || selectedArena !== 'all' || selectedDay !== 'all' || savedOnly) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setSelectedArena('all')
                  setSelectedDay('all')
                  setSavedOnly(false)
                }}
                className="min-h-[44px] px-4 rounded-md border border-white/[0.09] type-meta text-[#E8C98D] hover:text-[#FFF0D6] cursor-pointer shrink-0"
              >
                Reset Filters
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
