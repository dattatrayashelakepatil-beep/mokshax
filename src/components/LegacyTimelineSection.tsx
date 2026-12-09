import { useState } from 'react'

interface LegacyEditionNode {
  roman: string
  number: number
  title: string
  year: string
  milestone: string
  featuredArtist?: string
  photoUrl?: string
  focalPoint?: string
}

const DECADE_EDITIONS: LegacyEditionNode[] = [
  {
    roman: 'I',
    number: 1,
    title: 'MOKSHA I',
    year: 'Archive',
    milestone: 'Inaugural edition of NIT Agartala’s annual cultural festival.',
  },
  {
    roman: 'II',
    number: 2,
    title: 'MOKSHA II',
    year: 'Archive',
    milestone: 'Early campus edition · Archive record pending.',
  },
  {
    roman: 'III',
    number: 3,
    title: 'MOKSHA III',
    year: 'Archive',
    milestone: 'Early campus edition · Archive record pending.',
  },
  {
    roman: 'IV',
    number: 4,
    title: 'MOKSHA IV',
    year: 'Pre-2015',
    milestone: 'Featured in NIT Agartala cultural archives.',
    featuredArtist: 'Vishal Dadlani · Sona Mohapatra',
    photoUrl: '/assets/guests/vishal-dadlani.jpg',
    focalPoint: '50% 20%',
  },
  {
    roman: 'V',
    number: 5,
    title: 'MOKSHA V',
    year: 'Pre-2015',
    milestone: 'Keynote & spoken-word cultural archive.',
    featuredArtist: 'Chetan Bhagat · Dr. Kumar Vishwas',
    photoUrl: '/assets/guests/chetan-bhagat.jpg',
    focalPoint: '58% 16%',
  },
  {
    roman: 'VI',
    number: 6,
    title: 'MOKSHA VI',
    year: '2019',
    milestone: 'Pro-Nite Concert & Acoustic Headline Set.',
    featuredArtist: "Nikhil D'Souza",
    photoUrl: '/assets/guests/nikhil-dsouza.jpg',
    focalPoint: '50% 24%',
  },
  {
    roman: 'VII',
    number: 7,
    title: 'MOKSHA VII',
    year: 'Archive',
    milestone: 'Campus cultural edition · Archive record pending.',
  },
  {
    roman: 'VIII',
    number: 8,
    title: 'MOKSHA VIII',
    year: 'Archive',
    milestone: 'Campus cultural edition · Archive record pending.',
  },
  {
    roman: 'IX',
    number: 9,
    title: 'MOKSHA IX',
    year: '2025',
    milestone: 'Live hip-hop headline concert at NIT Agartala.',
    featuredArtist: 'Yashraj',
  },
  {
    roman: 'X',
    number: 10,
    title: 'MOKSHA X',
    year: '2026',
    milestone: 'The tenth edition — A Decade of Culture.',
  },
]

export function LegacyTimelineSection() {
  const [activeRoman, setActiveRoman] = useState<string>('VI')
  const active = DECADE_EDITIONS.find((e) => e.roman === activeRoman) || DECADE_EDITIONS[5]

  return (
    <section
      id="legacy"
      data-scene="legacy"
      aria-labelledby="legacy-archive-heading"
      className="relative section-shell scroll-mt-20"
    >
      <div className="container-editorial space-y-12 sm:space-y-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-white/[0.09]">
          <h2 id="legacy-archive-heading" className="type-section text-[#FFF0D6]">
            Legacy <span className="text-gold">I – X</span>
          </h2>
          <p className="type-meta text-[#E8C98D]">
            Ten editions · 2026 Lineup TBA
          </p>
        </div>

        {/* Desktop Interactive Horizontal Timeline (I -> X) */}
        <div className="hidden md:grid grid-cols-10 gap-2 border-b border-white/[0.09] pb-4">
          {DECADE_EDITIONS.map((ed) => {
            const isActive = ed.roman === active.roman
            return (
              <button
                key={ed.roman}
                type="button"
                onClick={() => setActiveRoman(ed.roman)}
                aria-current={isActive ? 'step' : undefined}
                className={`group flex flex-col items-start p-3 text-left transition-colors cursor-pointer border-b-2 ${
                  isActive
                    ? 'border-[#E85D1A] text-[#FFF0D6]'
                    : 'border-transparent text-[#D8C5A5]/65 hover:text-[#FFF0D6]'
                }`}
              >
                <span className="font-display text-xl font-medium">{ed.roman}</span>
                <span className="mt-1 type-meta text-[10px] opacity-75">{ed.year}</span>
              </button>
            )
          })}
        </div>

        {/* Mobile Accessible Vertical / Compact Selector */}
        <div className="grid grid-cols-5 gap-2 md:hidden">
          {DECADE_EDITIONS.map((ed) => {
            const isActive = ed.roman === active.roman
            return (
              <button
                key={ed.roman}
                type="button"
                onClick={() => setActiveRoman(ed.roman)}
                className={`min-h-[44px] rounded-md font-display text-base border transition-colors cursor-pointer ${
                  isActive
                    ? 'border-[#E85D1A] bg-[#E85D1A]/15 text-[#FFF0D6]'
                    : 'border-white/[0.09] text-[#D8C5A5]'
                }`}
              >
                {ed.roman}
              </button>
            )
          })}
        </div>

        {/* Selected Edition Spotlight */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center pt-2">
          <div className="lg:col-span-7 space-y-4">
            <p className="type-meta text-[#E6A93C]">
              Edition {active.roman} · {active.year}
            </p>
            <h3 className="font-display text-3xl sm:text-4xl font-medium text-[#FFF0D6]">
              {active.title}
            </h3>
            <p className="font-body text-base sm:text-lg text-[#D8C5A5] max-w-[48ch] leading-relaxed">
              {active.milestone}
            </p>
            {active.featuredArtist && (
              <p className="type-meta text-[#E8C98D] pt-1">
                Archive Spotlight: {active.featuredArtist}
              </p>
            )}
          </div>

          <div className="lg:col-span-5">
            {active.photoUrl ? (
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[4px] bg-[#101014]">
                <img
                  src={active.photoUrl}
                  alt={`${active.title} — ${active.featuredArtist ?? 'Archive'}`}
                  loading="lazy"
                  className="w-full h-full object-cover"
                  style={{ objectPosition: active.focalPoint ?? '50% 22%' }}
                />
              </div>
            ) : (
              <div className="aspect-[4/3] w-full flex items-center justify-center border border-white/[0.09] bg-[#101014]/60 px-6 text-center">
                <div className="space-y-2">
                  <span className="font-display text-5xl text-[#E6A93C]/80">{active.roman}</span>
                  <p className="type-meta text-[#D8C5A5]/70">{active.year}</p>
                </div>
              </div>
            )}
          </div>
        </div>

      </div>
    </section>
  )
}
