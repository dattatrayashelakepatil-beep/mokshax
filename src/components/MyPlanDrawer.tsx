import { useEffect, useRef } from 'react'
import { Bookmark, Trash2, X } from 'lucide-react'
import type { MyPlanItem, PlanItemKind } from '../config/myPlan'
import { MokshaButton } from './ui/MokshaButton'

interface MyPlanDrawerProps {
  open: boolean
  items: MyPlanItem[]
  onClose: () => void
  onRemove: (id: string) => void
  onClearAll: () => void
  onNavigate: (sectionId: string) => void
  onOpenChange?: (open: boolean) => void
}

const KIND_LABELS: Record<PlanItemKind, string> = {
  artist: 'Artist',
  arena: 'Arena',
  competition: 'Competition',
  schedule: 'Schedule',
}

export function MyPlanDrawer({
  open,
  items,
  onClose,
  onRemove,
  onClearAll,
  onNavigate,
  onOpenChange,
}: MyPlanDrawerProps) {
  const panelRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    onOpenChange?.(open)
  }, [open, onOpenChange])

  useEffect(() => {
    if (!open) return undefined
    const timer = window.requestAnimationFrame(() => {
      panelRef.current?.querySelector<HTMLElement>('button')?.focus()
    })
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.cancelAnimationFrame(timer)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[130] flex justify-end bg-[#08080A]/80 backdrop-blur-[4px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      data-testid="my-plan-drawer"
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="my-plan-title"
        className="relative h-full w-full max-w-md bg-[#101014] border-l border-white/[0.09] flex flex-col"
      >
        <div className="flex items-center justify-between gap-4 px-6 py-5 border-b border-white/[0.09]">
          <div className="flex items-center gap-2.5">
            <Bookmark className="w-4 h-4 text-[#E6A93C]" aria-hidden="true" />
            <h2 id="my-plan-title" className="font-display text-lg font-medium text-[#FFF0D6]">
              My Plan
            </h2>
            <span className="type-meta text-[#E8C98D] tabular-nums">({items.length})</span>
          </div>

          <MokshaButton
            variant="icon"
            size="sm"
            onClick={onClose}
            aria-label="Close My Plan"
          >
            <X className="w-4 h-4" />
          </MokshaButton>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          {items.length === 0 ? (
            <div className="py-12 space-y-4">
              <p className="font-body text-sm text-[#D8C5A5] leading-relaxed">
                Save arenas, artists, or schedule events to build your personal MOKSHA X plan. Saved items stay on this device.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-2">
                <MokshaButton
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    onClose()
                    onNavigate('arenas')
                  }}
                >
                  Explore Arenas
                </MokshaButton>
                <MokshaButton
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    onClose()
                    onNavigate('schedule')
                  }}
                >
                  View Schedule
                </MokshaButton>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-white/[0.09]">
              {items.map((item) => (
                <li key={item.id} className="py-4 flex items-start justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onNavigate(item.sectionId)
                    }}
                    className="text-left min-w-0 flex-1 cursor-pointer group"
                  >
                    <p className="type-meta text-[#E6A93C]">
                      {KIND_LABELS[item.kind]}
                      {item.time ? ` · ${item.time}` : ''}
                    </p>
                    <p className="mt-1 font-display text-base font-medium text-[#FFF0D6] group-hover:text-[#E8C98D] transition-colors truncate">
                      {item.title}
                    </p>
                    <p className="mt-0.5 font-body text-xs text-[#D8C5A5] truncate">
                      {item.subtitle}
                      {item.venue ? ` · ${item.venue}` : ''}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onRemove(item.id)}
                    aria-label={`Remove ${item.title} from My Plan`}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-[#D8C5A5]/75 hover:text-[#FFF0D6] hover:bg-white/[0.05] transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="px-6 py-4 border-t border-white/[0.09] flex items-center justify-between gap-4">
            <span className="type-meta text-[#D8C5A5]/75">Saved locally</span>
            <button
              type="button"
              onClick={onClearAll}
              className="type-meta text-[#E8C98D] hover:text-[#FFF0D6] transition-colors cursor-pointer min-h-[44px] px-2"
            >
              Clear All
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
