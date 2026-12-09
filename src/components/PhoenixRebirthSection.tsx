import { forwardRef, useImperativeHandle, useRef } from 'react'
import { MokshaButton } from './ui/MokshaButton'

export interface PhoenixRebirthHandle {
  setProgress: (progress: number) => void
}

interface PhoenixRebirthSectionProps {
  onReplayAssembly?: () => void
}

export const PhoenixRebirthSection = forwardRef<PhoenixRebirthHandle, PhoenixRebirthSectionProps>(
  function PhoenixRebirthSection({ onReplayAssembly }, ref) {
    const headingRef = useRef<HTMLHeadingElement | null>(null)

    useImperativeHandle(ref, () => ({
      setProgress(rawProgress: number) {
        const p = Math.max(0, Math.min(1, rawProgress))

        if (headingRef.current) {
          headingRef.current.style.opacity = (0.62 + p * 0.38).toFixed(3)
        }
      },
    }))

    return (
      <section
        id="rebirth"
        data-scene="rebirth"
        className="relative min-h-[135svh] sm:min-h-[148svh] lg:min-h-[164svh] flex flex-col justify-between py-16 sm:py-20 px-5 sm:px-8 lg:px-14"
      >
        {/* Top-pinned minimalist cinema title card — leaves center sky open for the soaring 3D Phoenix */}
        <div className="sticky top-20 sm:top-24 z-10 max-w-3xl mx-auto w-full text-center pointer-events-none px-4 py-2">
          <p
            className="type-meta text-[#E8C98D] mb-2.5"
            style={{ textShadow: '0 2px 12px rgba(8, 6, 4, 0.96)' }}
          >
            X
          </p>

          <h2
            ref={headingRef}
            className="type-major text-[#FFF0D6] text-balance"
            style={{
              opacity: 0.4,
              textShadow: '0 2px 24px rgba(8, 6, 4, 0.96), 0 0 12px rgba(8, 6, 4, 0.88)',
            }}
          >
            The Phoenix <span className="text-gold">returns.</span>
          </h2>
        </div>

        {/* Interactive GPU Particle Assembly Replay — anchored cleanly below the soaring Phoenix */}
        <div className="relative z-10 max-w-xl mx-auto text-center pt-16 pb-4">
          {onReplayAssembly && (
            <MokshaButton
              variant="secondary"
              size="md"
              onClick={onReplayAssembly}
              className="pointer-events-auto uppercase tracking-[0.1em]"
            >
              <span>Replay</span>
            </MokshaButton>
          )}
        </div>
      </section>
    )
  }
)
