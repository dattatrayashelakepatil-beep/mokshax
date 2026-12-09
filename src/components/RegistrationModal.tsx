import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import type { FestivalConfigData } from '../config/festivalData'
import { MokshaButton } from './ui/MokshaButton'

interface RegistrationModalProps {
  open: boolean
  onClose: () => void
  festival: FestivalConfigData
  onOpenChange?: (open: boolean) => void
}

/**
 * Single authoritative registration surface used by the header, hero,
 * arenas dossier and the closing invitation. Honest TBA status is preserved.
 * Focus is moved into the dialog, trapped while open, and returned on close.
 */
export function RegistrationModal({
  open,
  onClose,
  festival,
  onOpenChange,
}: RegistrationModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null)
  const restoreFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    onOpenChange?.(open)
  }, [open, onOpenChange])

  useEffect(() => {
    if (!open) return undefined

    restoreFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null

    const focusTimer = window.requestAnimationFrame(() => {
      panelRef.current?.querySelector<HTMLElement>('button')?.focus()
    })

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }
      if (e.key !== 'Tab') return

      const panel = panelRef.current
      if (!panel) return
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
      ).filter((node) => node.offsetParent !== null)

      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.cancelAnimationFrame(focusTimer)
      document.removeEventListener('keydown', onKeyDown)
      restoreFocusRef.current?.focus?.()
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center overflow-y-auto bg-[#080604]/95 p-4 backdrop-blur-[3px] sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      data-testid="registration-modal"
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="registration-modal-title"
        aria-describedby="registration-modal-status"
        className="editorial-surface relative my-auto w-full max-w-xl rounded-sm p-6 sm:p-9"
      >
        <MokshaButton
          variant="icon"
          size="sm"
          onClick={onClose}
          aria-label="Close registration dialog"
          className="absolute right-4 top-4"
        >
          <X className="h-4 w-4" />
        </MokshaButton>

        <div className="space-y-4 pr-10">
          <p className="type-meta text-[#E8C98D]">Passes · TBA</p>
          <h2 id="registration-modal-title" className="type-section text-[#FFF0D6]">
            Registrations
          </h2>
          <p
            id="registration-modal-status"
            className="max-w-[46ch] font-body text-sm leading-relaxed text-[#D8C5A5]"
          >
            Registration for MOKSHA {festival.edition.roman} opens soon. Dates, passes, and
            deadlines will be announced on official channels.
          </p>

          <dl className="grid grid-cols-1 gap-4 border-t border-[#A98743]/25 pt-4 sm:grid-cols-2">
            <div>
              <dt className="type-meta text-[#D8C5A5]/70">Status</dt>
              <dd className="mt-1 font-body text-sm font-semibold text-[#FFF0D6]">
                To be announced
              </dd>
            </div>
            <div>
              <dt className="type-meta text-[#D8C5A5]/70">Venue</dt>
              <dd className="mt-1 font-body text-sm font-semibold text-[#FFF0D6]">
                NIT Agartala, Jirania
              </dd>
            </div>
          </dl>

          <p className="font-body text-xs text-[#D8C5A5]">
            Questions:{' '}
            <a
              href={`mailto:${festival.links.contactEmail}`}
              className="font-medium text-[#E8C98D] underline-offset-4 hover:text-[#FFF0D6] hover:underline"
            >
              {festival.links.contactEmail}
            </a>
          </p>
        </div>
      </div>
    </div>
  )
}
