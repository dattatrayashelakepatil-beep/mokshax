import { useState } from 'react'
import { ArrowUpRight, ChevronDown } from 'lucide-react'
import type { FestivalConfigData } from '../config/festivalData'

interface ChairmanMessageSectionProps {
  festival: FestivalConfigData
}

type VisitTab = 'getting-here' | 'campus-stay' | 'faq'

interface FaqItem {
  id: string
  question: string
  answer: string
}

export function ChairmanMessageSection({ festival }: ChairmanMessageSectionProps) {
  const [activeTab, setActiveTab] = useState<VisitTab>('getting-here')
  const [openFaqId, setOpenFaqId] = useState<string | null>('when-where')
  const { chairman } = festival

  const scheduleText = festival.dates.isConfirmed
    ? `${festival.dates.dayDisplay} ${festival.dates.monthDisplay} ${festival.dates.yearTarget} at NIT Agartala, Jirania.`
    : 'Official dates and stage timings will be announced by Gymkhana & Board of Cultural Committee, NIT Agartala.'

  const faqItems: FaqItem[] = [
    {
      id: 'when-where',
      question: 'When and where is MOKSHA X held?',
      answer: `${scheduleText} Venue: National Institute of Technology Agartala, Jirania, Tripura — 799046.`,
    },
    {
      id: 'passes',
      question: 'How do I get passes or register for events?',
      answer: festival.links.registerUrl.startsWith('#')
        ? 'Passes and event registrations will open soon via official MOKSHA X channels.'
        : 'Passes and registrations are available through the official portal.',
    },
    {
      id: 'entry-id',
      question: 'What is required for campus entry?',
      answer: 'Carry a valid institute or government photo ID and follow Board of Cultural Committee and campus security guidelines.',
    },
    {
      id: 'chairman-note',
      question: 'Message from the Chairman, BCC',
      answer: `${chairman.draftMessage.join(' ')} — ${chairman.signatureText}`,
    },
  ]

  return (
    <section
      id="visit"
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

          <div className="relative space-y-10">
            {/* Header + 3 Primary Tabs */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-white/[0.09]">
              <div className="space-y-2">
                <h2 className="type-section text-[#FFF0D6] text-balance">
                  Plan your <span className="text-gold">visit.</span>
                </h2>
                <p className="font-body text-sm text-[#D8C5A5]">
                  NIT Agartala · Barjala, Jirania, Tripura — 799046
                </p>
              </div>

              <div role="tablist" aria-label="Plan your visit sections" className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'getting-here', label: 'Getting Here' },
                    { id: 'campus-stay', label: 'Campus & Stay' },
                    { id: 'faq', label: 'Essential FAQ' },
                  ] as const
                ).map((tab) => {
                  const selected = activeTab === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveTab(tab.id)}
                      className={`min-h-[44px] px-4 rounded-md type-meta transition-colors cursor-pointer border ${
                        selected
                          ? 'bg-[#E85D1A]/18 border-[#E85D1A] text-[#FFF0D6]'
                          : 'border-white/[0.09] text-[#D8C5A5] hover:text-[#FFF0D6]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Tab 1: Getting Here */}
            {activeTab === 'getting-here' && (
              <div role="tabpanel" className="grid grid-cols-1 md:grid-cols-3 gap-8 py-2">
                <div className="space-y-2">
                  <p className="type-meta text-[#E6A93C]">Campus</p>
                  <p className="font-display text-xl text-[#FFF0D6]">NIT Agartala</p>
                  <p className="font-body text-sm text-[#D8C5A5] leading-relaxed">
                    Barjala, Jirania, West Tripura — 799046, India.
                  </p>
                  <a
                    href="https://maps.google.com/?q=NIT+Agartala,+Jirania,+Tripura"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 pt-1 type-meta text-[#E8C98D] hover:text-[#FFF0D6]"
                  >
                    <span>Open Directions</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>

                <div className="space-y-2">
                  <p className="type-meta text-[#E6A93C]">Air &amp; Rail</p>
                  <p className="font-display text-xl text-[#FFF0D6]">Agartala Gateways</p>
                  <p className="font-body text-sm text-[#D8C5A5] leading-relaxed">
                    Connected via Maharaja Bir Bikram (MBB) Airport, Agartala and Agartala / Jirania Railway Stations.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="type-meta text-[#E6A93C]">Road &amp; Contact</p>
                  <p className="font-display text-xl text-[#FFF0D6]">NH-8 · Jirania</p>
                  <p className="font-body text-sm text-[#D8C5A5] leading-relaxed">
                    Accessible via National Highway 8 towards Jirania.
                  </p>
                  <a
                    href={`mailto:${festival.links.contactEmail}`}
                    className="inline-block pt-1 type-meta text-[#E8C98D] hover:text-[#FFF0D6]"
                  >
                    {festival.links.contactEmail}
                  </a>
                </div>
              </div>
            )}

            {/* Tab 2: Campus & Stay */}
            {activeTab === 'campus-stay' && (
              <div role="tabpanel" className="grid grid-cols-1 md:grid-cols-3 gap-8 py-2">
                <div className="space-y-2">
                  <p className="type-meta text-[#E6A93C]">Outstation Visitors</p>
                  <p className="font-display text-xl text-[#FFF0D6]">Official Notice</p>
                  <p className="font-body text-sm text-[#D8C5A5] leading-relaxed">
                    Outstation registration and campus hospitality protocols will be published by Gymkhana &amp; BCC, NIT Agartala.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="type-meta text-[#E6A93C]">Accommodation</p>
                  <p className="font-display text-xl text-[#FFF0D6]">Details TBA</p>
                  <p className="font-body text-sm text-[#D8C5A5] leading-relaxed">
                    Confirmed hostel or guest accommodation arrangements will be shared once festival registration opens.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="type-meta text-[#E6A93C]">Check-In &amp; Campus</p>
                  <p className="font-display text-xl text-[#FFF0D6]">ID Verification</p>
                  <p className="font-body text-sm text-[#D8C5A5] leading-relaxed">
                    All visitors must present a valid institute or government photo ID at campus entry gates.
                  </p>
                </div>
              </div>
            )}

            {/* Tab 3: Essential FAQ */}
            {activeTab === 'faq' && (
              <div role="tabpanel" className="divide-y divide-white/[0.09] border-y border-white/[0.09]">
                {faqItems.map((item) => {
                  const isOpen = openFaqId === item.id
                  return (
                    <div key={item.id}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                        className="w-full flex items-center justify-between gap-4 py-5 px-1 text-left cursor-pointer min-h-[56px]"
                      >
                        <span
                          className={`font-display text-lg sm:text-xl font-medium transition-colors ${
                            isOpen ? 'text-[#E8C98D]' : 'text-[#FFF0D6]'
                          }`}
                        >
                          {item.question}
                        </span>
                        <ChevronDown
                          aria-hidden="true"
                          className={`w-4 h-4 shrink-0 text-[#E8C98D] transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {isOpen && (
                        <div className="px-1 pb-5">
                          <p className="font-body text-sm sm:text-base text-[#D8C5A5] max-w-[60ch] leading-relaxed">
                            {item.answer}
                          </p>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
