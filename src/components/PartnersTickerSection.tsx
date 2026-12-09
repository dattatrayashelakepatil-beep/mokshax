import { ArrowUpRight } from 'lucide-react'
import { SPONSOR_PLACEHOLDERS, type FestivalConfigData } from '../config/festivalData'
import { MokshaLinkButton } from './ui/MokshaButton'

interface PartnersTickerSectionProps {
  festival: FestivalConfigData
}

export function PartnersTickerSection({ festival }: PartnersTickerSectionProps) {
  const confirmedSponsors = SPONSOR_PLACEHOLDERS.filter(
    (item) => !item.isPlaceholder && Boolean(item.logoUrl)
  )

  return (
    <section
      id="partners"
      data-scene="partners"
      className="relative py-16 sm:py-24 px-5 sm:px-8 lg:px-14"
    >
      <div className="container-editorial">
        {confirmedSponsors.length > 0 && (
          <div className="mb-12 flex flex-wrap items-center gap-10 sm:gap-14 pb-10 border-b border-[#A98743]/20">
            {confirmedSponsors.map((item) => (
              <div key={item.id} className="flex flex-col gap-2">
                <img
                  src={item.logoUrl}
                  alt={item.name}
                  loading="lazy"
                  className="h-9 sm:h-11 w-auto object-contain"
                />
                <span className="type-meta text-[#D8C5A5]">{item.tier}</span>
              </div>
            ))}
          </div>
        )}

        {/* Minimal Partnership Enquiry */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl sm:text-3xl font-medium text-[#FFF0D6]">
              Partners
            </h2>
            <p className="type-body text-[#D8C5A5]">
              Partner with Moksha X.
            </p>
          </div>
          <MokshaLinkButton
            href={`mailto:${festival.links.contactEmail}?subject=MOKSHA%20X%20Sponsorship%20Enquiry`}
            variant="secondary"
            size="md"
            className="w-full sm:w-auto whitespace-nowrap uppercase"
          >
            <span>Contact</span>
            <ArrowUpRight className="w-4 h-4 text-[#E8C98D]" />
          </MokshaLinkButton>
        </div>
      </div>
    </section>
  )
}
