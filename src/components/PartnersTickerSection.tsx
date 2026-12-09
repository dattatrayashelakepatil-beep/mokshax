import { ArrowUpRight } from 'lucide-react'
import { SPONSOR_PLACEHOLDERS, type FestivalConfigData, type SponsorItem } from '../config/festivalData'
import { ChapterHeader } from './ui/SectionPrimitives'
import { MokshaLinkButton } from './ui/MokshaButton'

interface PartnersTickerSectionProps {
  festival: FestivalConfigData
}

function PartnerWordmark({ item }: { item: SponsorItem }) {
  return (
    <div className="group inline-flex items-center gap-8 sm:gap-12 px-4 sm:px-6 py-5 shrink-0 cursor-default select-none">
      <div className="flex flex-col">
        {item.logoUrl ? (
          <img
            src={item.logoUrl}
            alt={item.name}
            loading="lazy"
            className="h-8 sm:h-10 w-auto object-contain"
          />
        ) : (
          <span className="font-display text-lg sm:text-xl font-medium tracking-[0.06em] text-[#FFF0D6]/90 group-hover:text-[#FFF0D6] transition-colors duration-150 whitespace-nowrap">
            {item.name}
          </span>
        )}
        <span className="type-meta text-[#D8C5A5] group-hover:text-[#E8C98D] transition-colors duration-150 whitespace-nowrap mt-1">
          {item.tier}
        </span>
      </div>

      <span aria-hidden="true" className="h-7 w-px bg-[#A98743]/38 shrink-0" />
    </div>
  )
}

export function PartnersTickerSection({ festival }: PartnersTickerSectionProps) {
  const rowA = [...SPONSOR_PLACEHOLDERS, ...SPONSOR_PLACEHOLDERS]

  return (
    <section
      id="partners"
      data-scene="partners"
      className="relative section-shell overflow-hidden"
    >
      <div className="container-editorial mb-10 sm:mb-12">
        <ChapterHeader
          index="05"
          title={
            <>
              Our <span className="text-gold">sponsors.</span>
            </>
          }
        />
      </div>

      {/* Rotating Sponsor Tiers Ribbon (wraps cleanly as a grid when reduced motion is preferred) */}
      <div className="relative py-2 ticker-wrapper overflow-hidden border-y border-[#A98743]/20">
        <div
          className="ticker-track-left"
          style={{ '--ticker-duration': '52s' } as React.CSSProperties}
        >
          {rowA.map((item, idx) => (
            <PartnerWordmark key={`a-${item.id}-${idx}`} item={item} />
          ))}
        </div>
      </div>

      {/* Direct Sponsorship Enquiry Bar */}
      <div className="container-editorial mt-8 sm:mt-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 xl:pr-20">
        <p className="type-body text-[#D8C5A5] max-w-[46ch]">
          Partner with Moksha X.
        </p>
        <MokshaLinkButton
          href={`mailto:${festival.links.contactEmail}?subject=MOKSHA%20X%20Sponsorship%20Enquiry`}
          variant="secondary"
          size="md"
          className="w-full sm:w-auto whitespace-nowrap"
        >
          <span>Contact</span>
          <ArrowUpRight className="w-4 h-4 text-[#E8C98D]" />
        </MokshaLinkButton>
      </div>
    </section>
  )
}
