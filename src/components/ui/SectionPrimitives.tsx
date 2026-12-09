import type { ReactNode } from 'react'
import type { SceneId } from '../../engine/types'
import { CHAPTER_INDEX_ITEMS } from '../../config/chapters'

interface ChapterHeaderProps {
  index: string
  kicker?: string
  title: ReactNode
  subtitle?: string
  aside?: ReactNode
  align?: 'split' | 'center' | 'left'
  className?: string
}

/**
 * Standardised editorial chapter header built on the MOKSHA X Royal Gold & Ivory identity:
 * - Metadata index & kicker: Manrope (#E8C98D Champagne Gold + #D8C5A5 Muted Champagne)
 * - Section heading: Cinzel (#FFF0D6 Warm Ivory + #E8C98D Champagne Gold)
 * - Subtitle & aside: Manrope (#D8C5A5 Muted Champagne)
 */
export function ChapterHeader({
  kicker,
  title,
  subtitle,
  aside,
  align = 'split',
  className = '',
}: ChapterHeaderProps) {
  if (align === 'center') {
    return (
      <header className={`text-center max-w-3xl mx-auto ${className}`}>
        {kicker && <p className="type-meta text-[#E8C98D] mb-4">{kicker}</p>}
        <h2 className="type-section text-[#FFF0D6] text-balance">{title}</h2>
        {subtitle && (
          <p className="mt-4 type-body text-[#D8C5A5] max-w-2xl mx-auto">
            {subtitle}
          </p>
        )}
      </header>
    )
  }

  if (align === 'left') {
    return (
      <header className={`max-w-3xl ${className}`}>
        {kicker && <p className="type-meta text-[#E8C98D] mb-4">{kicker}</p>}
        <h2 className="type-section text-[#FFF0D6] text-balance">{title}</h2>
        {subtitle && (
          <p className="mt-3 type-meta text-[#D8C5A5]">{subtitle}</p>
        )}
      </header>
    )
  }

  return (
    <header
      className={`grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-end ${className}`}
      data-reveal="up"
    >
      <div className="lg:col-span-7 xl:col-span-8">
        {kicker && <p className="type-meta text-[#E8C98D] mb-4">{kicker}</p>}
        <h2 className="type-section text-[#FFF0D6] text-balance">{title}</h2>
        {subtitle && (
          <p className="mt-3 type-body text-[#D8C5A5]">{subtitle}</p>
        )}
      </div>

      {aside && (
        <div className="lg:col-span-5 xl:col-span-4 lg:pb-1">
          <p className="type-body text-[#D8C5A5] max-w-[40ch]">
            {aside}
          </p>
        </div>
      )}
    </header>
  )
}

export function SectionDivider({ subtle = false }: { subtle?: boolean }) {
  return (
    <div className="container-editorial px-5 sm:px-8 lg:px-14" aria-hidden="true">
      <div className={subtle ? 'hairline-subtle' : 'hairline-gold'} />
    </div>
  )
}

interface ChapterRailProps {
  activeScene: SceneId
  onNavigate: (id: string) => void
}

/**
 * Desktop vertical chapter progress rail using Muted Champagne defaults and Champagne Gold active states.
 */
export function ChapterRail({ activeScene, onNavigate }: ChapterRailProps) {
  return (
    <aside
      aria-label="Chapter progress"
      className="hidden xl:flex fixed right-6 top-1/2 -translate-y-1/2 z-30 flex-col items-end gap-2.5 select-none"
    >
      {CHAPTER_INDEX_ITEMS.map((item) => {
        const isActive = activeScene === item.id
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            aria-label={`Jump to chapter ${item.roman}: ${item.fullLabel}`}
            aria-current={isActive ? 'true' : undefined}
            className="group flex items-center gap-2.5 py-1 cursor-pointer focus-visible:outline-none"
          >
            <span
              className={`type-meta transition-all duration-300 ${
                isActive
                  ? 'opacity-100 translate-x-0 text-[#FFF0D6]'
                  : 'opacity-0 translate-x-1.5 text-[#D8C5A5]/70 group-hover:opacity-100 group-hover:translate-x-0'
              }`}
            >
              {item.shortLabel}
            </span>
            <span
              className={`type-meta transition-colors ${
                isActive ? 'text-[#E8C98D]' : 'text-[#D8C5A5]/70 group-hover:text-[#FFF0D6]'
              }`}
            >
              {item.roman}
            </span>
            <span
              aria-hidden="true"
              className={`h-[1.5px] transition-all duration-300 ${
                isActive
                  ? 'w-7 bg-[#E8C98D]'
                  : 'w-2.5 bg-[#A98743]/45 group-hover:w-5 group-hover:bg-[#E8C98D]/80'
              }`}
            />
          </button>
        )
      })}
    </aside>
  )
}
