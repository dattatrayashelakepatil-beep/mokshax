import { forwardRef, useImperativeHandle, useRef } from 'react'

export interface OdometerReelHandle {
  setProgress: (progress: number) => void
}

interface DigitReelProps {
  chars: string[]
  initialProgress?: number
  className?: string
  glyphClassName?: string
}

/**
 * Mechanical odometer drum driven imperatively via DOM transform (zero React re-renders).
 * Gradient text classes are applied per-glyph to prevent WebKit/Blink compositing blanking.
 */
export const OdometerReel = forwardRef<OdometerReelHandle, DigitReelProps>(
  function OdometerReel({ chars, initialProgress = 0, className = '', glyphClassName = '' }, ref) {
    const trackRef = useRef<HTMLSpanElement | null>(null)
    const count = Math.max(chars.length, 1)
    const maxIndex = Math.max(count - 1, 1)

    const initialClamped = Math.max(0, Math.min(1, initialProgress))
    const initialOffset = -(initialClamped * maxIndex * 100) / count

    useImperativeHandle(
      ref,
      () => ({
        setProgress(progress: number) {
          const el = trackRef.current
          if (!el) return
          const clamped = Math.max(0, Math.min(1, progress))
          const offsetPercent = -(clamped * maxIndex * 100) / count
          el.style.transform = `translate3d(0, ${offsetPercent}%, 0)`
        },
      }),
      [count, maxIndex]
    )

    return (
      <span
        className={`relative inline-block overflow-hidden align-top leading-none select-none lining-nums tabular-nums ${className}`}
        style={{ height: '1.12em' }}
      >
        <span
          ref={trackRef}
          className="flex flex-col will-change-transform"
          style={{
            transform: `translate3d(0, ${initialOffset}%, 0)`,
          }}
        >
          {chars.map((ch, idx) => (
            <span
              key={`${ch}-${idx}`}
              className={`flex items-center justify-center shrink-0 ${glyphClassName}`}
              style={{ height: '1.12em' }}
            >
              {ch}
            </span>
          ))}
        </span>
      </span>
    )
  }
)

export interface EditionDateOdometerHandle {
  setProgress: (progress: number) => void
}

interface EditionDateOdometerProps {
  dayDisplay: string
  monthDisplay: string
  yearTarget: string
  isConfirmed: boolean
}

export const EditionDateOdometer = forwardRef<EditionDateOdometerHandle, EditionDateOdometerProps>(
  function EditionDateOdometer({ dayDisplay, monthDisplay, yearTarget, isConfirmed }, ref) {
    const yearChars = yearTarget.padStart(4, '2').slice(0, 4).split('')

    const d0Ref = useRef<OdometerReelHandle | null>(null)
    const d1Ref = useRef<OdometerReelHandle | null>(null)
    const romanRef = useRef<OdometerReelHandle | null>(null)
    const dayRef = useRef<OdometerReelHandle | null>(null)
    const monthRef = useRef<OdometerReelHandle | null>(null)
    const y2Ref = useRef<OdometerReelHandle | null>(null)
    const y3Ref = useRef<OdometerReelHandle | null>(null)

    useImperativeHandle(ref, () => ({
      setProgress(rawProgress: number) {
        const p = Math.max(0, Math.min(1, rawProgress))
        const editionProgress = Math.min(1, p * 1.15)
        const d0 = Math.min(1, Math.max(0, editionProgress * 1.2))
        const d1 = Math.min(1, Math.max(0, (editionProgress - 0.12) * 1.25))
        const yThird = Math.min(1, Math.max(0, p * 1.15))
        const yLast = Math.min(1, Math.max(0, (p - 0.15) * 1.3))

        d0Ref.current?.setProgress(d0)
        d1Ref.current?.setProgress(d1)
        romanRef.current?.setProgress(d1)
        dayRef.current?.setProgress(yLast)
        monthRef.current?.setProgress(yThird)
        y2Ref.current?.setProgress(yThird)
        y3Ref.current?.setProgress(yLast)
      },
    }))

    return (
      <div className="relative py-12 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-end">
          {/* Left: Scroll-Controlled Edition Counter -> X */}
          <div className="lg:col-span-6 flex flex-col gap-3">
            <p className="type-meta text-[#E8C98D]">Edition</p>

            <div className="flex items-baseline gap-3 sm:gap-5 flex-wrap pt-1">
              <div className="type-major text-[#FFF0D6] flex items-center">
                <OdometerReel
                  ref={d0Ref}
                  chars={['0', '0', '0', '1']}
                  className="min-w-[0.72em]"
                />
                <OdometerReel
                  ref={d1Ref}
                  chars={['1', '5', '8', '9', '0']}
                  className="min-w-[0.72em]"
                />
              </div>

              <span className="text-[#E8C98D]/55 font-display font-medium text-2xl sm:text-4xl select-none">
                /
              </span>

              <div className="type-major text-[#E8C98D] flex items-center">
                <OdometerReel
                  ref={romanRef}
                  chars={['I', 'V', 'VIII', 'IX', 'X']}
                  className="min-w-[1.28em]"
                />
              </div>
            </div>
          </div>

          {/* Right: Mechanical Date Odometer */}
          <div className="lg:col-span-6 pt-8 lg:pt-0 lg:pl-8 flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-end gap-2 type-meta">
              <span className="text-[#E8C98D]">
                {isConfirmed ? 'Confirmed' : 'TBA'}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-2.5 sm:gap-4 type-section pt-1">
              <span className="text-[#FFF0D6]">
                <OdometerReel
                  ref={dayRef}
                  chars={['00', '••', dayDisplay]}
                  className="min-w-[2.4em]"
                />
              </span>

              <span className="text-[#E8C98D]/55 select-none" aria-hidden="true">
                /
              </span>

              <span className="text-[#D8C5A5]">
                <OdometerReel
                  ref={monthRef}
                  chars={['---', 'MON', isConfirmed ? monthDisplay : 'TBA']}
                  className="min-w-[2.4em]"
                />
              </span>

              <span className="text-[#E8C98D]/55 select-none" aria-hidden="true">
                /
              </span>

              <span className="text-[#FFF0D6] inline-flex items-center">
                <OdometerReel
                  chars={['2', yearChars[0]]}
                  initialProgress={1}
                  className="min-w-[0.72em]"
                />
                <OdometerReel
                  chars={['0', yearChars[1]]}
                  initialProgress={1}
                  className="min-w-[0.72em]"
                />
                <OdometerReel
                  ref={y2Ref}
                  chars={['1', '2', yearChars[2]]}
                  className="min-w-[0.72em]"
                />
                <OdometerReel
                  ref={y3Ref}
                  chars={['4', '5', yearChars[3]]}
                  className="min-w-[0.72em]"
                  glyphClassName="text-[#E8C98D]"
                />
              </span>
            </div>
          </div>
        </div>
      </div>
    )
  }
)
