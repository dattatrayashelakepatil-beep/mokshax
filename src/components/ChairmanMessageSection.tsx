import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { FestivalConfigData } from '../config/festivalData'

interface ChairmanMessageSectionProps {
  festival: FestivalConfigData
}

interface VisitItem {
  id: string
  title: string
  body: string
}

export function ChairmanMessageSection({ festival }: ChairmanMessageSectionProps) {
  const [openId, setOpenId] = useState<string | null>('venue')
  const { chairman } = festival

  const scheduleText = festival.dates.isConfirmed
    ? `${festival.dates.dayDisplay} ${festival.dates.monthDisplay} ${festival.dates.yearTarget} · Stage timings will be published ahead of the festival.`
    : festival.dates.note

  const visitItems: VisitItem[] = [
    {
      id: 'venue',
      title: 'Venue & Directions',
      body: 'National Institute of Technology Agartala, Jirania, Tripura — 799046. Located roughly 20 km east of Agartala city and Maharaja Bir Bikram (MBB) Airport via NH-8.',
    },
    {
      id: 'schedule',
      title: 'Schedule',
      body: scheduleText,
    },
    {
      id: 'entry',
      title: 'Entry & Passes',
      body: festival.links.registerUrl.startsWith('#')
        ? 'Passes and registration details will open soon on official MOKSHA X channels.'
        : 'Passes are open through the official registration portal.',
    },
    {
      id: 'guidelines',
      title: 'Visitor Instructions',
      body: 'Carry a valid institute or government photo ID for campus entry. Follow Board of Cultural Committee and campus security guidelines at all venues.',
    },
    {
      id: 'chairman-note',
      title: 'From the Chairman',
      body: `${chairman.draftMessage.join(' ')} — ${chairman.signatureText}`,
    },
  ]

  return (
    <section
      id="chairman"
      data-scene="chairman"
      className="relative section-shell scroll-mt-20"
    >
      <div className="container-editorial max-w-6xl">
        <div className="relative">
          {/* Feather-edged scrim keeping text legible over the live Phoenix sky */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-6 -inset-y-10"
            style={{
              background:
                'radial-gradient(85% 95% at 52% 44%, rgba(8, 6, 4, 0.93) 0%, rgba(8, 6, 4, 0.78) 58%, rgba(8, 6, 4, 0) 100%)',
            }}
          />

          <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">
            {/* Left: Heading + Essential Venue & Contact */}
            <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-6" data-reveal="up">
              <h2 className="type-section text-[#FFF0D6] text-balance">
                Plan your <span className="text-gold">visit.</span>
              </h2>

              <div className="space-y-3 pt-2">
                <p className="font-body text-sm text-[#D8C5A5] leading-relaxed">
                  NIT Agartala, Jirania, Tripura — 799046
                </p>
                <p className="font-body text-sm">
                  <a
                    href={`mailto:${festival.links.contactEmail}`}
                    className="text-[#E8C98D] hover:text-[#FFF0D6] hover:underline transition-colors"
                  >
                    {festival.links.contactEmail}
                  </a>
                </p>
              </div>
            </div>

            {/* Right: Compact Expandable Practical Visitor Information */}
            <div className="lg:col-span-7 border-t border-[#A98743]/22" data-reveal="up">
              {visitItems.map((item) => {
                const isOpen = openId === item.id
                return (
                  <div
                    key={item.id}
                    className="border-b border-[#A98743]/22"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenId(isOpen ? null : item.id)}
                      className="w-full flex items-center justify-between gap-4 py-5 px-2 text-left cursor-pointer min-h-[56px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8C98D] focus-visible:ring-inset"
                    >
                      <span
                        className={`font-display text-lg sm:text-xl font-medium transition-colors ${
                          isOpen ? 'text-[#E8C98D]' : 'text-[#FFF0D6] hover:text-[#E8C98D]'
                        }`}
                      >
                        {item.title}
                      </span>
                      <ChevronDown
                        aria-hidden="true"
                        className={`w-4 h-4 shrink-0 text-[#E8C98D] transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {isOpen && (
                      <div className="px-2 pb-5">
                        <p className="type-body text-[#D8C5A5] max-w-[54ch] leading-relaxed">
                          {item.body}
                        </p>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
