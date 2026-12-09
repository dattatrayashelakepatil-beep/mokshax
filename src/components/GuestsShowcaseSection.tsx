import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, X } from 'lucide-react'
import {
  buildLegacyArchiveEntries,
  DEFAULT_FEATURED_GUEST_ID,
  resolveSelectedIndex,
  stepArchiveIndex,
  type LegacyArchiveEntry,
} from '../config/legacyArchiveLogic'
import { MokshaButton } from './ui/MokshaButton'

interface GuestsShowcaseSectionProps {
  onModalOpenChange?: (open: boolean) => void
}

interface ArchivalPlateMediaProps {
  entry: LegacyArchiveEntry
  featured?: boolean
  monograph?: boolean
}

function ArchivalPlateMedia({ entry, featured = false, monograph = false }: ArchivalPlateMediaProps) {
  if (!entry.profile.imageUrl) return null

  return (
    <div
      className="legacy-print-mat relative w-full overflow-hidden rounded-[4px]"
      style={{ aspectRatio: monograph ? entry.aspectRatioCss : '4 / 5' }}
    >
      <img
        src={entry.profile.imageUrl}
        alt={`${entry.profile.name} — ${entry.editionTitle}`}
        loading={featured || monograph ? 'eager' : 'lazy'}
        decoding="async"
        className="h-full w-full object-cover transition-transform duration-500 ease-out"
        style={{
          objectPosition: entry.focalPoint,
          filter: entry.imageFilter,
        }}
      />

      {/* Restrained dark-room obsidian perimeter vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 84% 80% at 50% 42%, transparent 52%, rgba(8, 6, 4, 0.56) 100%)',
        }}
      />
    </div>
  )
}

export function GuestsShowcaseSection({ onModalOpenChange }: GuestsShowcaseSectionProps) {
  const authenticEntries = useMemo(
    () =>
      buildLegacyArchiveEntries().filter(
        (entry) => entry.hasAuthenticPhoto && Boolean(entry.profile.imageUrl)
      ),
    []
  )

  const [selectedId, setSelectedId] = useState<string>(DEFAULT_FEATURED_GUEST_ID)
  const [monographOpen, setMonographOpen] = useState(false)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)

  const activeIndex = useMemo(
    () => resolveSelectedIndex(authenticEntries, selectedId),
    [authenticEntries, selectedId]
  )

  const activeEntry = authenticEntries[activeIndex] ?? authenticEntries[0]

  const selectEntryByIndex = useCallback(
    (nextIndex: number) => {
      const target = authenticEntries[nextIndex]
      if (target) setSelectedId(target.profile.id)
    },
    [authenticEntries]
  )

  const handleStep = useCallback(
    (delta: -1 | 1) => {
      const nextIndex = stepArchiveIndex(activeIndex, authenticEntries.length, delta)
      selectEntryByIndex(nextIndex)
    },
    [activeIndex, authenticEntries.length, selectEntryByIndex]
  )

  const handleTouchStart = useCallback((e: TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0]
    if (!touch) return
    touchStartRef.current = { x: touch.clientX, y: touch.clientY }
  }, [])

  const handleTouchEnd = useCallback(
    (e: TouchEvent<HTMLDivElement>) => {
      const start = touchStartRef.current
      touchStartRef.current = null
      const touch = e.changedTouches[0]
      if (!start || !touch) return
      const dx = touch.clientX - start.x
      const dy = touch.clientY - start.y
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        handleStep(dx < 0 ? 1 : -1)
      }
    },
    [handleStep]
  )

  useEffect(() => {
    onModalOpenChange?.(monographOpen)
    return () => {
      if (monographOpen) onModalOpenChange?.(false)
    }
  }, [monographOpen, onModalOpenChange])

  useEffect(() => {
    if (!monographOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMonographOpen(false)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        handleStep(1)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        handleStep(-1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [monographOpen, handleStep])

  if (!activeEntry) return null

  return (
    <section
      id="guests"
      data-scene="guests"
      aria-labelledby="legacy-archive-heading"
      className="relative overflow-x-clip py-24 sm:py-28 lg:py-36 scroll-mt-20"
      style={{
        background:
          'linear-gradient(to bottom, transparent 0%, rgba(8, 6, 4, 0.94) 10%, rgba(8, 6, 4, 0.96) 90%, transparent 100%)',
      }}
    >
      <div className="relative z-10 container-editorial px-5 sm:px-8 lg:px-14">
        {/* Restrained 2026 Lineup Status Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-10 sm:pb-12 mb-10 sm:mb-12 border-b border-[#A98743]/22">
          <h2
            id="legacy-archive-heading"
            className="type-section text-[#FFF0D6]"
          >
            Artists
          </h2>
          <p className="type-meta text-[#E8C98D]">
            2026 Lineup · To be announced
          </p>
        </div>

        {/* Curated Visual Exhibition Composition — Large Archival Portrait + Editorial Selection */}
        <div
          className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start"
          onKeyDown={(e) => {
            if (monographOpen) return
            if (e.key === 'ArrowRight') {
              e.preventDefault()
              handleStep(1)
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault()
              handleStep(-1)
            }
          }}
        >
          {/* Left: Selected Featured Archival Portrait Plate */}
          <div
            className="lg:col-span-5"
            data-reveal="up"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            <button
              type="button"
              onClick={() => setMonographOpen(true)}
              aria-label={`Inspect ${activeEntry.profile.name} monograph`}
              className="group block w-full max-w-[440px] mx-auto lg:mx-0 text-left cursor-pointer border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-[#E8C98D] focus-visible:outline-offset-4"
            >
              <div className="legacy-print-plate is-featured p-3 sm:p-4 rounded-[4px]">
                <ArchivalPlateMedia entry={activeEntry} featured />
                <div className="mt-3.5 px-1 flex items-baseline justify-between gap-3">
                  <span className="font-display text-lg font-medium text-[#FFF0D6]">
                    {activeEntry.profile.name}
                  </span>
                  <span className="type-meta text-[#E8C98D] shrink-0">
                    {activeEntry.yearDisplay}
                  </span>
                </div>
              </div>
            </button>
          </div>

          {/* Right: Curatorial Exhibition Notes & Asymmetric Portrait Selector */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-10" data-reveal="up">
            <div className="space-y-6">
              <p className="type-meta text-[#D8C5A5]/80">Past Editions</p>

              {/* Selected Guest Dossier (verified archive fields only) */}
              <div className="pt-5 border-t border-[#A98743]/24 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 type-meta">
                  <span className="text-[#E8C98D]">
                    {activeEntry.editionTitle} · {activeEntry.yearDisplay}
                  </span>
                </div>

                <div>
                  <h3 className="font-display text-3xl sm:text-4xl font-medium text-[#FFF0D6] leading-[1.1]">
                    {activeEntry.profile.name}
                  </h3>
                  <p className="mt-1.5 type-meta text-[#D8C5A5]">
                    {activeEntry.categoryLabel} · {activeEntry.profile.eventAssociation}
                  </p>
                </div>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <MokshaButton
                    variant="icon"
                    size="sm"
                    onClick={() => handleStep(-1)}
                    aria-label="Previous guest"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  </MokshaButton>
                  <MokshaButton
                    variant="icon"
                    size="sm"
                    onClick={() => handleStep(1)}
                    aria-label="Next guest"
                  >
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </MokshaButton>
                  <MokshaButton
                    variant="icon"
                    size="sm"
                    onClick={() => setMonographOpen(true)}
                    aria-label="Expand portrait"
                  >
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </MokshaButton>
                  <span className="type-meta text-[#D8C5A5]/65 ml-auto tabular-nums">
                    {activeIndex + 1} / {authenticEntries.length}
                  </span>
                </div>
              </div>
            </div>

            {/* Staggered Authentic Portrait Contact Sheet (No Decorative Numbers, No Placeholders) */}
            <div className="pt-6 border-t border-[#A98743]/18">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 sm:gap-3.5 items-start">
                {authenticEntries.map((entry, idx) => {
                  const isSelected = entry.profile.id === activeEntry.profile.id
                  const staggerOffset = idx % 2 === 1 ? 'md:translate-y-2' : ''
                  return (
                    <button
                      key={entry.profile.id}
                      type="button"
                      onClick={() => setSelectedId(entry.profile.id)}
                      aria-current={isSelected ? 'true' : undefined}
                      aria-label={`Select ${entry.profile.name}`}
                      className={`group text-left cursor-pointer border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-[#E8C98D] focus-visible:outline-offset-2 ${staggerOffset}`}
                    >
                      <div
                        className={`relative overflow-hidden rounded-[3px] aspect-[4/5] bg-[#15100C] transition-opacity duration-200 ${
                          isSelected
                            ? 'ring-1 ring-[#E8C98D] opacity-100'
                            : 'opacity-55 group-hover:opacity-90'
                        }`}
                      >
                        <img
                          src={entry.profile.imageUrl}
                          alt={entry.profile.name}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                          style={{
                            objectPosition: entry.focalPoint,
                            filter: entry.imageFilter,
                          }}
                        />
                      </div>
                      <p
                        className={`mt-1.5 font-body text-[11px] leading-snug transition-colors ${
                          isSelected ? 'text-[#E8C98D] font-medium' : 'text-[#D8C5A5]/75'
                        }`}
                      >
                        {entry.profile.name}
                      </p>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Expanded Archival Monograph Modal */}
      {monographOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="monograph-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#080604]/92 p-4 sm:p-6 lg:p-10 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMonographOpen(false)
          }}
        >
          <div className="relative my-auto w-full max-w-4xl rounded-[4px] border border-[#A98743]/28 bg-[#15100C] p-5 sm:p-8 lg:p-10">
            <div className="flex items-center justify-between gap-4 pb-5 border-b border-[#FFF0D6]/[0.08]">
              <span className="type-meta text-[#E8C98D]">
                Past Edition
              </span>

              <MokshaButton
                variant="icon"
                size="sm"
                aria-label="Close portrait view"
                onClick={() => setMonographOpen(false)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </MokshaButton>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-7 md:grid-cols-12 md:items-center">
              <div className="md:col-span-5">
                <div className="legacy-print-plate is-featured p-3 rounded-[4px]">
                  <ArchivalPlateMedia entry={activeEntry} featured monograph />
                </div>
              </div>

              <div className="md:col-span-7 flex flex-col justify-between gap-8">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-3 type-meta">
                    <span className="text-[#E8C98D]">
                      {activeEntry.editionTitle} · {activeEntry.yearDisplay}
                    </span>
                    <span aria-hidden="true" className="text-[#A98743]/50">·</span>
                    <span className="text-[#D8C5A5]">{activeEntry.statusLabel}</span>
                  </div>
                  <h3
                    id="monograph-title"
                    className="font-display text-3xl sm:text-4xl font-medium text-[#FFF0D6] leading-[1.08]"
                  >
                    {activeEntry.profile.name}
                  </h3>
                  <p className="type-meta text-[#D8C5A5]">
                    {activeEntry.categoryLabel} · {activeEntry.profile.eventAssociation}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#FFF0D6]/[0.08] pt-5">
                  <span className="type-meta tabular-nums text-[#D8C5A5]/70">
                    {activeIndex + 1} / {authenticEntries.length}
                  </span>

                  <div className="flex items-center gap-2.5">
                    <MokshaButton
                      variant="icon"
                      size="sm"
                      onClick={() => handleStep(-1)}
                      disabled={authenticEntries.length <= 1}
                      aria-label="Previous guest"
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    </MokshaButton>
                    <MokshaButton
                      variant="icon"
                      size="sm"
                      onClick={() => handleStep(1)}
                      disabled={authenticEntries.length <= 1}
                      aria-label="Next guest"
                    >
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </MokshaButton>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
