import { VERIFIED_AND_ARCHIVE_GUESTS } from '../config/festivalData'
import { AshRevealCard, type AshPerformerEntry } from './AshRevealCard'
import { ChapterHeader } from './ui/SectionPrimitives'

const FEATURED_STAGE_IDS = [
  'yashraj',
  'nikhil-dsouza',
  'vishal-dadlani',
  'sona-mohapatra',
  'kumar-vishwas',
  'chetan-bhagat',
] as const

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI'] as const

const ASH_PERFORMER_ENTRIES: AshPerformerEntry[] = FEATURED_STAGE_IDS.reduce<AshPerformerEntry[]>(
  (acc, id, idx) => {
    const guest = VERIFIED_AND_ARCHIVE_GUESTS.find((g) => g.id === id)
    if (!guest) return acc
    acc.push({
      id: guest.id,
      roman: ROMAN_NUMERALS[idx] ?? String(idx + 1),
      indexLabel: String(idx + 1).padStart(2, '0'),
      performanceDate: guest.edition,
      performerName: guest.name,
      profession: guest.profession,
      eventAssociation: guest.eventAssociation,
    })
    return acc
  },
  []
)

export function AshesOfRebirthSection() {
  return (
    <section
      id="ashes-reveal"
      aria-label="Phoenix: Ashes of Rebirth — Interactive Artist and Performance Reveal"
      className="relative py-24 sm:py-32 px-5 sm:px-8 lg:px-14 xl:px-24"
    >
      <div className="container-editorial">
        <ChapterHeader
          index="X"
          kicker="Ashes of Rebirth"
          title={
            <>
              From ashes, the stage <span className="text-gold">awakens.</span>
            </>
          }
          aside="Sweep to reveal."
          className="mb-14 sm:mb-16"
        />

        <div
          data-testid="ashes-reveal-grid"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 sm:gap-7"
        >
          {ASH_PERFORMER_ENTRIES.map((entry) => (
            <AshRevealCard key={entry.id} entry={entry} />
          ))}
        </div>
      </div>
    </section>
  )
}
