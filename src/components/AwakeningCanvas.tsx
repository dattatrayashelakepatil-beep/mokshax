import { useEffect, useRef, type MutableRefObject } from 'react'
import { devicePerformanceManager } from '../engine/DevicePerformanceManager'

export interface AwakeningPointerState {
  /** Normalized cursor coordinates in [-1, 1] relative to viewport center */
  x: number
  y: number
  /** Smoothed normalized velocity */
  vx: number
  vy: number
  /** Whether pointer is actively interacting */
  active: boolean
  /** 0..1 proximity/activity boost near the central ember */
  energy: number
}

interface AwakeningCanvasProps {
  progressRef: MutableRefObject<number>
  burstRef: MutableRefObject<number>
  pointerRef: MutableRefObject<AwakeningPointerState>
  ringRadiusRef: MutableRefObject<number>
  reducedMotion: boolean
}

interface DustParticle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  alpha: number
  depth: number
  warmth: number
  twinklePhase: number
}

interface EmberSpark {
  angle: number
  radius: number
  speed: number
  drift: number
  life: number
  maxLife: number
  size: number
  hue: number
}

interface RingOrbiter {
  angle: number
  speed: number
  track: number // 0 = outer, 1 = middle, 2 = inner
  size: number
  alpha: number
  warm: boolean
  tailLen: number
}

interface FeatherParticle {
  /** 0..1 progress threshold at which this feather emerges from the ember */
  emergeAt: number
  /** Orbital parameters during Stage 3-4 */
  orbitAngle: number
  orbitSpeed: number
  orbitRadiusFactor: number
  orbitEccentricity: number
  /** Target position in normalized Phoenix silhouette coordinates (-1..1 around center) */
  targetX: number
  targetY: number
  /** Anatomical feather orientation angle (radians) at formation */
  targetAngle: number
  /** Visual dimensions */
  length: number
  width: number
  /** Color bias: 0 = deep crimson, 0.5 = ember orange, 1 = molten gold */
  heat: number
  phase: number
}

interface BurstEmber {
  angle: number
  speed: number
  size: number
  drag: number
  curve: number
  warmth: number
  delay: number
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * Generates anatomically proportioned Phoenix silhouette anchor points
 * matching the MOKSHA X mythical firebird (sweeping wings, crown crest, chest, flowing tail).
 */
function buildPhoenixFeatherTargets(count: number): FeatherParticle[] {
  const feathers: FeatherParticle[] = []

  // Allocation: ~62% sweeping wings, ~12% head/crest/neck, ~10% chest/body, ~16% flowing tail plumes
  const wingPairCount = Math.max(8, Math.floor((count * 0.62) / 2))
  const tailCount = Math.max(5, Math.floor(count * 0.16))
  const crestCount = Math.max(4, Math.floor(count * 0.12))
  const bodyCount = Math.max(3, count - wingPairCount * 2 - tailCount - crestCount)

  let idx = 0
  const pushFeather = (
    tx: number,
    ty: number,
    angle: number,
    len: number,
    wid: number,
    heat: number,
    emergeBias: number
  ) => {
    const golden = (idx * 2.3999632) % (Math.PI * 2)
    feathers.push({
      emergeAt: clamp01(0.28 + emergeBias * 0.34),
      orbitAngle: golden,
      orbitSpeed: (idx % 2 === 0 ? 1 : -1) * (0.42 + (idx % 7) * 0.065),
      orbitRadiusFactor: 0.72 + ((idx * 17) % 10) * 0.048,
      orbitEccentricity: 0.78 + ((idx * 13) % 5) * 0.07,
      targetX: tx,
      targetY: ty,
      targetAngle: angle,
      length: len,
      width: wid,
      heat,
      phase: idx * 0.73,
    })
    idx += 1
  }

  // 1. Articulated sweeping wings (left & right symmetric pairs, two layered rows)
  for (let i = 0; i < wingPairCount; i++) {
    const u = wingPairCount > 1 ? i / (wingPairCount - 1) : 0.5 // 0 = shoulder, 1 = wingtip
    const isOuterPrimary = i % 3 !== 2
    const span = 0.14 + u * 0.78
    // Majestic upward arch with slight graceful sweep down at inner covert
    const archY =
      -0.06 -
      Math.sin(u * Math.PI * 0.88) * 0.34 -
      u * u * 0.12 +
      (isOuterPrimary ? 0 : 0.085)
    const sweepBack = isOuterPrimary ? 0 : -0.055 * (1 - u * 0.4)
    const baseLen = isOuterPrimary ? 15 + u * 13 : 11 + (1 - u * 0.3) * 8
    const baseWid = isOuterPrimary ? 3.8 + (1 - u * 0.45) * 2.2 : 3.4 + (1 - u * 0.3) * 1.8
    const heat = clamp01(0.28 + u * 0.72)

    // Right wing
    const rightAngle = -0.58 - u * 0.56 + (isOuterPrimary ? 0 : 0.24)
    pushFeather(span + sweepBack, archY, rightAngle, baseLen, baseWid, heat, u * 0.85)

    // Left wing (mirrored)
    const leftAngle = Math.PI - rightAngle
    pushFeather(-(span + sweepBack), archY, leftAngle, baseLen, baseWid, heat, u * 0.85)
  }

  // 2. Crown crest plumes & streamlined head/neck
  for (let i = 0; i < crestCount; i++) {
    const u = crestCount > 1 ? i / (crestCount - 1) : 0.5
    const spread = (u - 0.5) * 0.18
    const ty = -0.44 - Math.cos((u - 0.5) * Math.PI) * 0.14
    const angle = -Math.PI * 0.5 + (u - 0.5) * 0.55
    pushFeather(spread, ty, angle, 12 + (1 - Math.abs(u - 0.5)) * 7, 3.3, 0.92, 0.25 + u * 0.4)
  }

  // 3. Streamlined chest & torso core
  for (let i = 0; i < bodyCount; i++) {
    const u = bodyCount > 1 ? i / (bodyCount - 1) : 0.5
    const side = i % 2 === 0 ? 1 : -1
    const tx = side * (0.03 + Math.sin(u * Math.PI) * 0.065)
    const ty = -0.24 + u * 0.36
    const angle = Math.PI * 0.5 + side * 0.18
    pushFeather(tx, ty, angle, 11 + u * 4, 3.6, 0.65 - u * 0.2, 0.15 + u * 0.35)
  }

  // 4. Three flowing ribbon tail plumes
  for (let i = 0; i < tailCount; i++) {
    const stream = i % 3 // 0 = center, 1 = left ribbon, 2 = right ribbon
    const u = tailCount > 3 ? Math.floor(i / 3) / Math.max(1, Math.floor((tailCount - 1) / 3)) : 0.5
    const wave =
      stream === 0
        ? Math.sin(u * Math.PI * 1.4) * 0.045
        : (stream === 1 ? -1 : 1) * (0.08 + u * 0.16 + Math.sin(u * Math.PI) * 0.05)
    const ty = 0.2 + u * 0.58
    const angle =
      Math.PI * 0.5 + (stream === 0 ? Math.cos(u * 3) * 0.12 : (stream === 1 ? 0.24 : -0.24))
    pushFeather(
      wave,
      ty,
      angle,
      14 + u * 10,
      3.1 + (1 - u * 0.45) * 1.6,
      0.35 + u * 0.62,
      0.42 + u * 0.55
    )
  }

  return feathers
}

function getFeatherColor(heat: number, alpha: number): { fill: string; spine: string } {
  // Smooth molten blend: Deep Bronze-Ember (#9A5622) -> Warm Phoenix Gold (#D97E32) -> Champagne Gold (#E4CC96)
  let r: number
  let g: number
  let b: number
  if (heat < 0.5) {
    const t = heat * 2
    r = Math.round(lerp(154, 217, t))
    g = Math.round(lerp(86, 126, t))
    b = Math.round(lerp(34, 50, t))
  } else {
    const t = (heat - 0.5) * 2
    r = Math.round(lerp(217, 228, t))
    g = Math.round(lerp(126, 204, t))
    b = Math.round(lerp(50, 150, t))
  }
  return {
    fill: `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`,
    spine: `rgba(228, 204, 150, ${(alpha * 0.82).toFixed(3)})`,
  }
}

/**
 * Lightweight 60 FPS HTML5 2D Canvas atmospheric engine for THE AWAKENING.
 * Renders the obsidian void, emerging nebulae, central molten-gold ember, sparks,
 * curved energy filaments, Celestial Ring circumference orbiters, sculpted Phoenix
 * feathers converging into formation, cursor field reaction, and completion ember burst.
 */
export function AwakeningCanvas({
  progressRef,
  burstRef,
  pointerRef,
  ringRadiusRef,
  reducedMotion,
}: AwakeningCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) return

    let width = window.innerWidth
    let height = window.innerHeight
    let isMobile = width < 640
    let isTablet = width >= 640 && width < 1024

    const configureSize = () => {
      width = window.innerWidth
      height = window.innerHeight
      isMobile = width < 640
      isTablet = width >= 640 && width < 1024
      devicePerformanceManager.updateViewport(width, height)
      const dpr = Math.min(
        window.devicePixelRatio || 1,
        devicePerformanceManager.getProfile().awakeningDprCap
      )
      canvas.width = Math.max(1, Math.floor(width * dpr))
      canvas.height = Math.max(1, Math.floor(height * dpr))
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    configureSize()

    // Adaptive entity counts by viewport tier & central DevicePerformanceManager profile
    const pScale = devicePerformanceManager.getProfile().awakeningParticleScale
    const dustCount = Math.max(18, Math.round((isMobile ? 42 : isTablet ? 72 : 112) * pScale))
    const sparkCount = Math.max(10, Math.round((isMobile ? 22 : isTablet ? 36 : 52) * pScale))
    const orbiterCount = Math.max(8, Math.round((isMobile ? 16 : isTablet ? 26 : 40) * pScale))
    const featherCount = Math.max(18, Math.round((isMobile ? 34 : isTablet ? 56 : 88) * pScale))
    const burstCount = Math.max(14, Math.round((isMobile ? 32 : isTablet ? 46 : 64) * pScale))

    const dust: DustParticle[] = Array.from({ length: dustCount }, (_, i) => ({
      x: ((i * 73.137) % 100) / 100,
      y: ((i * 41.911 + 17) % 100) / 100,
      vx: (((i * 29) % 19) - 9) * 0.000018,
      vy: -0.000025 - ((i * 13) % 11) * 0.000006,
      size: 0.7 + ((i * 7) % 10) * 0.14,
      alpha: 0.16 + ((i * 19) % 10) * 0.055,
      depth: 0.35 + ((i * 11) % 10) * 0.08,
      warmth: (i % 5) / 4,
      twinklePhase: i * 1.17,
    }))

    const sparks: EmberSpark[] = Array.from({ length: sparkCount }, (_, i) => ({
      angle: (i / sparkCount) * Math.PI * 2 + (i % 5) * 0.21,
      radius: 4 + (i % 7) * 5,
      speed: 24 + ((i * 17) % 36),
      drift: (((i * 13) % 11) - 5) * 0.24,
      life: (i % 10) / 10,
      maxLife: 1.4 + ((i * 7) % 10) * 0.22,
      size: 1.0 + (i % 4) * 0.55,
      hue: (i % 6) / 5,
    }))

    const orbiters: RingOrbiter[] = Array.from({ length: orbiterCount }, (_, i) => ({
      angle: (i / orbiterCount) * Math.PI * 2,
      speed: (i % 2 === 0 ? 1 : -1) * (0.22 + (i % 6) * 0.07),
      track: i % 3,
      size: 1.1 + (i % 4) * 0.42,
      alpha: 0.35 + (i % 5) * 0.13,
      warm: i % 4 !== 0,
      tailLen: 0.08 + (i % 5) * 0.032,
    }))

    const feathers = buildPhoenixFeatherTargets(featherCount)

    const burstEmbers: BurstEmber[] = Array.from({ length: burstCount }, (_, i) => ({
      angle: (i / burstCount) * Math.PI * 2 + (((i * 31) % 17) - 8) * 0.02,
      speed: 0.62 + ((i * 19) % 10) * 0.11,
      size: 1.5 + (i % 5) * 0.75,
      drag: 0.78 + (i % 4) * 0.06,
      curve: (((i * 11) % 9) - 4) * 0.11,
      warmth: (i % 5) / 4,
      delay: ((i * 7) % 10) * 0.018,
    }))

    let rafId = 0
    let lastTime = performance.now()
    let elapsed = 0

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
      lastTime = now
      elapsed += reducedMotion ? 0 : dt

      const p = clamp01(progressRef.current)
      const burst = clamp01(burstRef.current)
      const pointer = pointerRef.current

      // Smoothly decay pointer velocity
      pointer.vx *= 0.9
      pointer.vy *= 0.9
      const targetEnergy = pointer.active
        ? clamp01(1.0 - Math.hypot(pointer.x, pointer.y) * 0.78)
        : 0
      pointer.energy = lerp(pointer.energy, targetEnergy, Math.min(1, dt * 6))

      // Visual center slightly above exact middle so bottom editorial title breathes cleanly
      const cx = width * 0.5
      const cy = height * (isMobile ? 0.44 : 0.46)
      const ringR =
        ringRadiusRef.current > 20
          ? ringRadiusRef.current
          : Math.min(width * 0.34, height * 0.24, 196)

      // Clear with Obsidian Black cosmic void (#080706)
      ctx.globalCompositeOperation = 'source-over'
      ctx.fillStyle = '#080706'
      ctx.fillRect(0, 0, width, height)

      // Stage intensities
      const nebulaReveal = smoothstep(0.04, 0.65, p)
      const emberAwaken = smoothstep(0.05, 0.48, p)
      const ringAwaken = smoothstep(0.22, 0.76, p)
      const formationStage = smoothstep(0.5, 0.93, p)
      const revealGlow = smoothstep(0.76, 1.0, p)

      const pointerShiftX = pointer.x * (isMobile ? 10 : 24)
      const pointerShiftY = pointer.y * (isMobile ? 8 : 18)

      // ------------------------------------------------------------
      // 1. DISTANT DEEP CHARCOAL & ANTIQUE GOLD ATMOSPHERE
      // ------------------------------------------------------------
      const baseNebulaAlpha = 0.1 + nebulaReveal * 0.42 + burst * 0.12
      const nebulaLeftX = cx - ringR * 0.92 + pointerShiftX * 0.55
      const nebulaLeftY = cy - ringR * 0.34 + pointerShiftY * 0.45
      const leftGrad = ctx.createRadialGradient(
        nebulaLeftX,
        nebulaLeftY,
        ringR * 0.1,
        nebulaLeftX,
        nebulaLeftY,
        Math.max(width, height) * 0.56
      )
      leftGrad.addColorStop(0, `rgba(34, 28, 19, ${(baseNebulaAlpha * 0.72).toFixed(3)})`)
      leftGrad.addColorStop(0.45, `rgba(21, 18, 13, ${(baseNebulaAlpha * 0.45).toFixed(3)})`)
      leftGrad.addColorStop(1, 'rgba(8, 7, 6, 0)')
      ctx.fillStyle = leftGrad
      ctx.fillRect(0, 0, width, height)

      // Controlled Antique Gold aura behind the Celestial Ring
      const coreHaloR = ringR * (1.38 + revealGlow * 0.34 + pointer.energy * 0.14 + burst * 0.9)
      const orangeHaloGrad = ctx.createRadialGradient(
        cx + pointerShiftX * 0.32,
        cy + pointerShiftY * 0.32,
        ringR * 0.06,
        cx + pointerShiftX * 0.32,
        cy + pointerShiftY * 0.32,
        coreHaloR
      )
      const haloAlpha = 0.06 + emberAwaken * 0.18 + revealGlow * 0.14 + pointer.energy * 0.06
      orangeHaloGrad.addColorStop(0, `rgba(182, 141, 69, ${(haloAlpha * 0.72).toFixed(3)})`)
      orangeHaloGrad.addColorStop(0.36, `rgba(128, 100, 59, ${(haloAlpha * 0.42).toFixed(3)})`)
      orangeHaloGrad.addColorStop(0.68, `rgba(21, 18, 13, ${(haloAlpha * 0.35).toFixed(3)})`)
      orangeHaloGrad.addColorStop(1, 'rgba(8, 7, 6, 0)')
      ctx.fillStyle = orangeHaloGrad
      ctx.fillRect(0, 0, width, height)

      // Subtle interactive cursor luminescence warp
      if (pointer.active && !reducedMotion) {
        const px = cx + pointer.x * (width * 0.5)
        const py = cy + pointer.y * (height * 0.5)
        const cursorGlow = ctx.createRadialGradient(px, py, 0, px, py, ringR * 0.85)
        cursorGlow.addColorStop(0, `rgba(182, 141, 69, ${(0.065 + pointer.energy * 0.04).toFixed(3)})`)
        cursorGlow.addColorStop(0.45, 'rgba(128, 100, 59, 0.03)')
        cursorGlow.addColorStop(1, 'rgba(8, 7, 6, 0)')
        ctx.fillStyle = cursorGlow
        ctx.fillRect(0, 0, width, height)
      }

      // ------------------------------------------------------------
      // 2. DRIFTING MICRO COSMIC DUST (Champagne Gold & Warm Sand)
      // ------------------------------------------------------------
      ctx.globalCompositeOperation = 'lighter'
      for (let i = 0; i < dust.length; i++) {
        const d = dust[i]
        if (!reducedMotion) {
          d.x += d.vx * (dt * 60) + pointer.vx * 0.0022 * d.depth
          d.y += d.vy * (dt * 60) + pointer.vy * 0.0022 * d.depth
          if (d.x < -0.02) d.x += 1.04
          if (d.x > 1.02) d.x -= 1.04
          if (d.y < -0.02) d.y += 1.04
          if (d.y > 1.02) d.y -= 1.04
        }

        const dx = d.x * width + pointerShiftX * d.depth * 0.65
        const dy = d.y * height + pointerShiftY * d.depth * 0.65
        const twinkle = 0.65 + 0.35 * Math.sin(elapsed * 1.6 + d.twinklePhase)
        const alpha = d.alpha * twinkle * (0.45 + nebulaReveal * 0.55) * (1 - burst * 0.35)

        ctx.fillStyle =
          d.warmth > 0.65
            ? `rgba(182, 141, 69, ${(alpha * 0.88).toFixed(3)})`
            : d.warmth > 0.3
              ? `rgba(228, 204, 150, ${(alpha * 0.82).toFixed(3)})`
              : `rgba(190, 176, 143, ${(alpha * 0.64).toFixed(3)})`
        ctx.beginPath()
        ctx.arc(dx, dy, d.size, 0, Math.PI * 2)
        ctx.fill()
      }

      // ------------------------------------------------------------
      // 3. CENTRAL MOLTEN-GOLD EMBER & ENERGY FILAMENTS
      // ------------------------------------------------------------
      const pulse = reducedMotion ? 1 : 0.92 + 0.08 * Math.sin(elapsed * 3.1)
      const emberCoreR =
        (4.5 + emberAwaken * 12 + revealGlow * 8 + pointer.energy * 3.5) *
        pulse *
        (1 + burst * 1.45)
      const emberHaloR = emberCoreR * (4.6 + emberAwaken * 2.2)

      const emberGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, emberHaloR)
      const emberFade = clamp01(1 - burst * 0.85)
      emberGrad.addColorStop(0, `rgba(228, 204, 150, ${(0.95 * emberFade).toFixed(3)})`)
      emberGrad.addColorStop(0.22, `rgba(207, 168, 95, ${(0.72 * emberFade).toFixed(3)})`)
      emberGrad.addColorStop(0.46, `rgba(182, 141, 69, ${(0.36 * emberFade).toFixed(3)})`)
      emberGrad.addColorStop(0.74, `rgba(128, 100, 59, ${(0.12 * emberFade).toFixed(3)})`)
      emberGrad.addColorStop(1, 'rgba(8, 7, 6, 0)')
      ctx.fillStyle = emberGrad
      ctx.beginPath()
      ctx.arc(cx, cy, emberHaloR, 0, Math.PI * 2)
      ctx.fill()

      // Curved luminous golden filaments weaving around the ember (Stage 2+)
      if (emberAwaken > 0.02 && burst < 0.85) {
        const filamentCount = isMobile ? 4 : 6
        const filamentAlpha = emberAwaken * (0.28 + revealGlow * 0.22) * (1 - burst)
        ctx.lineCap = 'round'
        for (let f = 0; f < filamentCount; f++) {
          const baseAngle = (f / filamentCount) * Math.PI * 2 + elapsed * (f % 2 === 0 ? 0.52 : -0.38)
          const r1 = ringR * (0.22 + emberAwaken * 0.26 + (f % 3) * 0.09)
          const arcSpan = 0.55 + emberAwaken * 0.95
          const sx = cx + Math.cos(baseAngle) * r1 * 0.55
          const sy = cy + Math.sin(baseAngle) * r1 * 0.55
          const ex = cx + Math.cos(baseAngle + arcSpan) * r1
          const ey = cy + Math.sin(baseAngle + arcSpan) * r1
          const cpx =
            cx +
            Math.cos(baseAngle + arcSpan * 0.45) * (r1 * 1.18) +
            pointerShiftX * 0.35
          const cpy =
            cy +
            Math.sin(baseAngle + arcSpan * 0.45) * (r1 * 1.18) +
            pointerShiftY * 0.35

          const fGrad = ctx.createLinearGradient(sx, sy, ex, ey)
          fGrad.addColorStop(0, 'rgba(182, 141, 69, 0)')
          fGrad.addColorStop(0.5, `rgba(228, 204, 150, ${filamentAlpha.toFixed(3)})`)
          fGrad.addColorStop(0.82, `rgba(182, 141, 69, ${(filamentAlpha * 0.72).toFixed(3)})`)
          fGrad.addColorStop(1, 'rgba(128, 100, 59, 0)')

          ctx.strokeStyle = fGrad
          ctx.lineWidth = 1.0 + (f % 2) * 0.55
          ctx.beginPath()
          ctx.moveTo(sx, sy)
          ctx.quadraticCurveTo(cpx, cpy, ex, ey)
          ctx.stroke()
        }
      }

      // Emerging ember sparks rising & spiraling outward from core
      if (emberAwaken > 0.03 && !reducedMotion) {
        for (let i = 0; i < sparks.length; i++) {
          const s = sparks[i]
          s.life += dt / s.maxLife
          if (s.life >= 1) {
            s.life = 0
            s.angle = ((i * 2.3999) + elapsed * 1.7) % (Math.PI * 2)
            s.radius = 2 + (i % 5) * 2.2
          }
          const t = s.life
          const dist = s.radius + t * (ringR * (0.32 + emberAwaken * 0.62))
          const swirlAngle = s.angle + t * s.drift * 1.4
          const sx = cx + Math.cos(swirlAngle) * dist + pointerShiftX * t * 0.3
          const sy = cy + Math.sin(swirlAngle) * dist - t * 24 + pointerShiftY * t * 0.3
          const fade = Math.sin(t * Math.PI) * emberAwaken * (1 - burst * 0.7)
          if (fade <= 0.01) continue

          ctx.fillStyle =
            s.hue > 0.6
              ? `rgba(228, 204, 150, ${(fade * 0.85).toFixed(3)})`
              : s.hue > 0.25
                ? `rgba(182, 141, 69, ${(fade * 0.84).toFixed(3)})`
                : `rgba(217, 126, 50, ${(fade * 0.78).toFixed(3)})`
          ctx.beginPath()
          ctx.arc(sx, sy, s.size * (1 - t * 0.45), 0, Math.PI * 2)
          ctx.fill()
        }
      }

      // ------------------------------------------------------------
      // 4. CELESTIAL RING CIRCUMFERENCE PARTICLES
      // ------------------------------------------------------------
      if (ringAwaken > 0.02 && burst < 0.9) {
        const trackScales = [0.99, 0.88, 0.74]
        for (let i = 0; i < orbiters.length; i++) {
          const o = orbiters[i]
          if (!reducedMotion) {
            o.angle += o.speed * dt * (0.85 + p * 0.65)
          }
          const r = ringR * trackScales[o.track]
          const ox = cx + Math.cos(o.angle) * r
          const oy = cy + Math.sin(o.angle) * r
          const alpha = o.alpha * ringAwaken * (1 - burst * 0.9)

          // Short luminous orbital trail
          const tailAngle = o.angle - Math.sign(o.speed) * o.tailLen * (0.7 + p * 0.7)
          ctx.strokeStyle = o.warm
            ? `rgba(182, 141, 69, ${(alpha * 0.5).toFixed(3)})`
            : `rgba(228, 204, 150, ${(alpha * 0.34).toFixed(3)})`
          ctx.lineWidth = o.size * 0.75
          ctx.beginPath()
          ctx.arc(
            cx,
            cy,
            r,
            Math.min(o.angle, tailAngle),
            Math.max(o.angle, tailAngle)
          )
          ctx.stroke()

          ctx.fillStyle = o.warm
            ? `rgba(207, 168, 95, ${(alpha * 0.95).toFixed(3)})`
            : `rgba(228, 204, 150, ${(alpha * 0.85).toFixed(3)})`
          ctx.beginPath()
          ctx.arc(ox, oy, o.size, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      // ------------------------------------------------------------
      // 5. SCULPTED PHOENIX FEATHER FORMATION
      // ------------------------------------------------------------
      const phoenixScale = ringR * 0.78
      const shimmerSweepX = -1.2 + ((elapsed * 0.55) % 2.4)

      for (let i = 0; i < feathers.length; i++) {
        const f = feathers[i]
        const emergeT = reducedMotion
          ? 1
          : smoothstep(f.emergeAt, f.emergeAt + 0.18, p)
        if (emergeT <= 0.005) continue

        // Orbiting position along graceful curved path around the Celestial Ring
        const activeOrbitAngle = f.orbitAngle + elapsed * f.orbitSpeed
        const orbitR = ringR * f.orbitRadiusFactor * (0.28 + emergeT * 0.72)
        const orbitX = cx + Math.cos(activeOrbitAngle) * orbitR
        const orbitY = cy + Math.sin(activeOrbitAngle) * orbitR * f.orbitEccentricity

        // Target formation position in the Phoenix outline
        const unfoldFactor = 0.86 + revealGlow * 0.18 + burst * 0.45
        const formX = cx + f.targetX * phoenixScale * unfoldFactor
        const formY = cy + f.targetY * phoenixScale * unfoldFactor

        // Per-feather smooth convergence into Phoenix formation
        const gatherT = reducedMotion
          ? 1
          : smoothstep(0.0, 1.0, (formationStage * 1.18) - (f.emergeAt - 0.28) * 0.55)

        // Subtle interactive cursor attraction/tilt (never disrupts final reveal)
        const cursorInfluence = (1 - gatherT * 0.65) * (isMobile ? 6 : 16)
        const fx =
          lerp(orbitX, formX, gatherT) +
          pointer.x * cursorInfluence * Math.cos(f.phase) +
          (burst > 0 ? f.targetX * burst * ringR * 0.75 : 0)
        const fy =
          lerp(orbitY, formY, gatherT) +
          pointer.y * cursorInfluence * Math.sin(f.phase) +
          (burst > 0 ? f.targetY * burst * ringR * 0.55 : 0)

        // Feather rotation: tangent to orbit -> anatomical feather angle
        const tangentAngle = activeOrbitAngle + (f.orbitSpeed >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5)
        let angleDelta = f.targetAngle - tangentAngle
        while (angleDelta > Math.PI) angleDelta -= Math.PI * 2
        while (angleDelta < -Math.PI) angleDelta += Math.PI * 2
        const angle =
          tangentAngle +
          angleDelta * gatherT +
          (reducedMotion ? 0 : Math.sin(elapsed * 2.2 + f.phase) * 0.06 * (1 - gatherT * 0.5))

        // Luminous shimmer traveling across feathers near reveal
        const shimmerDist = Math.abs(f.targetX - shimmerSweepX)
        const shimmerBoost = revealGlow * Math.max(0, 1 - shimmerDist * 2.6) * 0.35

        const scaleFactor =
          (isMobile ? 0.78 : isTablet ? 0.9 : 1.0) * (0.45 + emergeT * 0.55) * (1 + burst * 0.25)
        const len = f.length * scaleFactor
        const wid = f.width * scaleFactor
        const alpha =
          clamp01((0.35 + gatherT * 0.52 + shimmerBoost) * emergeT) * clamp01(1 - burst * 0.92)
        if (alpha <= 0.01) continue

        const colors = getFeatherColor(clamp01(f.heat + shimmerBoost * 0.7 + gatherT * 0.14), alpha)

        ctx.save()
        ctx.translate(fx, fy)
        ctx.rotate(angle)

        // Sculpted feather vane silhouette
        ctx.fillStyle = colors.fill
        ctx.beginPath()
        ctx.moveTo(-len * 0.5, 0)
        ctx.quadraticCurveTo(-len * 0.06, -wid, len * 0.56, 0)
        ctx.quadraticCurveTo(-len * 0.06, wid * 0.85, -len * 0.5, 0)
        ctx.fill()

        // Luminous rachis spine
        ctx.strokeStyle = colors.spine
        ctx.lineWidth = Math.max(0.65, wid * 0.18)
        ctx.beginPath()
        ctx.moveTo(-len * 0.45, 0)
        ctx.lineTo(len * 0.48, 0)
        ctx.stroke()

        ctx.restore()
      }

      // ------------------------------------------------------------
      // 6. CONTROLLED COMPLETION ENERGY & EMBER BURST
      // ------------------------------------------------------------
      if (burst > 0.005 && !reducedMotion) {
        const waveR = ringR * (0.35 + burst * 2.95)
        const waveAlpha = Math.sin(burst * Math.PI) * 0.62

        // Radiant expanding Antique Gold shockwave ring
        ctx.strokeStyle = `rgba(207, 168, 95, ${waveAlpha.toFixed(3)})`
        ctx.lineWidth = Math.max(0.8, 3.2 * (1 - burst * 0.75))
        ctx.beginPath()
        ctx.arc(cx, cy, waveR, 0, Math.PI * 2)
        ctx.stroke()

        // Secondary Muted Bronze energy echo
        const innerWaveR = ringR * (0.22 + burst * 2.15)
        ctx.strokeStyle = `rgba(128, 100, 59, ${(waveAlpha * 0.58).toFixed(3)})`
        ctx.lineWidth = Math.max(0.6, 1.8 * (1 - burst * 0.6))
        ctx.beginPath()
        ctx.arc(cx, cy, innerWaveR, 0, Math.PI * 2)
        ctx.stroke()

        // Radial controlled gold-and-ember release
        const maxDist = Math.hypot(width, height) * 0.58
        for (let i = 0; i < burstEmbers.length; i++) {
          const be = burstEmbers[i]
          const localT = clamp01((burst - be.delay) / Math.max(0.15, 1 - be.delay))
          if (localT <= 0) continue
          const eased = 1 - Math.pow(1 - localT, 2.4)
          const dist = ringR * 0.25 + eased * maxDist * be.speed * be.drag
          const a = be.angle + localT * be.curve
          const bx = cx + Math.cos(a) * dist
          const by = cy + Math.sin(a) * dist - localT * 36
          const fade = Math.sin(localT * Math.PI) * (1 - localT * 0.35)

          ctx.fillStyle =
            be.warmth > 0.6
              ? `rgba(228, 204, 150, ${(fade * 0.9).toFixed(3)})`
              : be.warmth > 0.25
                ? `rgba(182, 141, 69, ${(fade * 0.88).toFixed(3)})`
                : `rgba(217, 126, 50, ${(fade * 0.78).toFixed(3)})`
          ctx.beginPath()
          ctx.arc(bx, by, be.size * (1 - localT * 0.45), 0, Math.PI * 2)
          ctx.fill()
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame)
      }
    }

    if (reducedMotion) {
      renderFrame(performance.now())
    } else {
      rafId = window.requestAnimationFrame(renderFrame)
    }

    const handleResize = () => {
      configureSize()
      if (reducedMotion) {
        renderFrame(performance.now())
      }
    }
    window.addEventListener('resize', handleResize, { passive: true })

    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', handleResize)
    }
  }, [progressRef, burstRef, pointerRef, ringRadiusRef, reducedMotion])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 h-full w-full"
    />
  )
}
