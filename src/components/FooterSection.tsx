import { useEffect, useState } from 'react'
import { ArrowUp } from 'lucide-react'
import type { FestivalConfigData } from '../config/festivalData'
import { CHAPTER_INDEX_ITEMS } from '../config/chapters'
import { devicePerformanceManager } from '../engine/DevicePerformanceManager'
import type { QualityPreference, QualityTier } from '../engine/types'
import { MokshaButton, MokshaLinkButton } from './ui/MokshaButton'

const QUALITY_OPTIONS: readonly { id: QualityPreference; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'high', label: 'High' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'performance', label: 'Performance' },
]

interface FooterSectionProps {
  festival: FestivalConfigData
  onNavigate: (id: string) => void
}

export function FooterSection({ festival, onNavigate }: FooterSectionProps) {
  const [qualityPref, setQualityPref] = useState<QualityPreference>(() =>
    devicePerformanceManager.getPreference()
  )
  const [activeTier, setActiveTier] = useState<QualityTier>(() =>
    devicePerformanceManager.getTier()
  )

  useEffect(() => {
    return devicePerformanceManager.subscribe((profile, telemetry) => {
      setQualityPref(telemetry.preference)
      setActiveTier(profile.tier)
    })
  }, [])

  const handleSelectQuality = (pref: QualityPreference) => {
    const nextProfile = devicePerformanceManager.setPreference(pref)
    setQualityPref(pref)
    setActiveTier(nextProfile.tier)
  }
  return (
    <footer
      id="footer"
      data-scene="footer"
      className="relative pt-16 sm:pt-20 pb-16 sm:pb-12 px-5 sm:px-8 lg:px-14 xl:px-24 bg-[#080604] border-t border-[#A98743]/18 safe-bottom"
    >
      <div className="container-editorial">
        {/* Top Wordmark + Return-to-Top Control */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-8">
          <h2 className="type-section tracking-[0.06em] text-[#FFF0D6] leading-none">
            MOKSHA <span className="text-gold">{festival.edition.roman}</span>
          </h2>

          <MokshaButton
            variant="secondary"
            size="sm"
            onClick={() => onNavigate('hero')}
            className="self-start sm:self-auto uppercase whitespace-nowrap"
          >
            <span>Top</span>
            <ArrowUp className="w-3.5 h-3.5 text-[#FFC15A]" />
          </MokshaButton>
        </div>

        {/* Structured Institutional Colophon Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 py-10">
          {/* Identity & Stewardship */}
          <div className="sm:col-span-2 lg:col-span-4 space-y-3">
            <p className="type-meta text-[#E8C98D]">
              Stewardship
            </p>
            <p className="type-body text-[#D8C5A5] max-w-[32ch]">
              Gymkhana &amp; Board of Cultural Committee, NIT Agartala.
            </p>
          </div>

          {/* Programme Chapters */}
          <div className="lg:col-span-4 space-y-3">
            <p className="type-meta text-[#E8C98D]">
              Chapters
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 font-body text-xs sm:text-sm text-[#D8C5A5]">
              {CHAPTER_INDEX_ITEMS.slice(0, 8).map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className="hover:text-[#FFF0D6] transition-colors cursor-pointer py-1 text-left inline-flex items-baseline gap-2"
                  >
                    <span className="type-meta text-[#E8C98D]/75 w-10 shrink-0">
                      {item.roman}
                    </span>
                    <span>{item.shortLabel}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Venue, Contact & Official Links */}
          <div className="lg:col-span-4 space-y-3">
            <p className="type-meta text-[#E8C98D]">
              Contact
            </p>
            <p className="font-body text-xs sm:text-sm text-[#D8C5A5]">
              <a
                href={`mailto:${festival.links.contactEmail}`}
                className="font-semibold text-[#FFF0D6] hover:text-[#E8C98D] hover:underline transition-colors break-all"
              >
                {festival.links.contactEmail}
              </a>
            </p>
            <p className="font-body text-xs sm:text-sm text-[#D8C5A5]/85 leading-relaxed">
              National Institute of Technology Agartala
              <br />
              Jirania, Agartala, Tripura — 799046, India
            </p>
            <div className="flex flex-wrap gap-x-5 gap-y-1 pt-2 type-meta">
              <MokshaLinkButton
                href={festival.links.instagram}
                target="_blank"
                rel="noreferrer"
                variant="text"
                size="sm"
              >
                Instagram
              </MokshaLinkButton>
              <MokshaLinkButton
                href={festival.links.youtube}
                target="_blank"
                rel="noreferrer"
                variant="text"
                size="sm"
              >
                YouTube
              </MokshaLinkButton>
              <MokshaLinkButton
                href={festival.links.facebook}
                target="_blank"
                rel="noreferrer"
                variant="text"
                size="sm"
              >
                Facebook
              </MokshaLinkButton>
              <MokshaLinkButton
                href={festival.links.officialWebsite}
                target="_blank"
                rel="noreferrer"
                variant="text"
                size="sm"
              >
                nita.ac.in
              </MokshaLinkButton>
            </div>
          </div>
        </div>

        {/* Quiet Legal & Creator Colophon + Discreet Quality Control */}
        <div className="pt-8 pb-20 sm:pb-4 sm:pr-36 flex flex-col gap-4 border-t border-[#A98743]/12">
          <div className="flex flex-wrap items-center justify-center sm:justify-between gap-3">
            <div
              role="group"
              aria-label="Graphics quality"
              className="inline-flex flex-wrap items-center gap-1.5"
            >
              <span className="type-meta text-[#D8C5A5]/65 mr-1">
                Visuals{qualityPref === 'auto' ? ` (${activeTier})` : ''}:
              </span>
              {QUALITY_OPTIONS.map((opt) => {
                const selected = qualityPref === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleSelectQuality(opt.id)}
                    className={`px-2 py-0.5 rounded text-[11px] tracking-[0.06em] uppercase transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#E8C98D]/16 text-[#FFF0D6] border border-[#E8C98D]/45'
                        : 'text-[#D8C5A5]/70 hover:text-[#FFF0D6] border border-transparent'
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>

            <p className="type-meta text-[#D8C5A5]">
              Created by Shivraj &amp; Swaraj
            </p>
          </div>

          <p className="type-meta text-[#D8C5A5]/80 text-center sm:text-left">
            &copy; {festival.dates.yearTarget} MOKSHA X · GYMKHANA, NIT AGARTALA.
          </p>
        </div>
      </div>
    </footer>
  )
}
