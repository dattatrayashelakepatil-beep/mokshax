import type { QualityPreference, QualityTier, ViewportTier } from './types'

function resolveViewportTier(width: number, height: number): ViewportTier {
  if (width < 768) return 'mobile'
  const aspect = width / Math.max(height, 1)
  if (width < 1100 || aspect < 1.12) return 'tablet'
  return 'desktop'
}

export interface DeviceCapabilities {
  webglSupported: boolean
  webgl2Supported: boolean
  isSoftwareGl: boolean
  gpuRenderer: string
  maxTextureSize: number
  supportsFloatTargets: boolean
  hardwareConcurrency: number | null
  deviceMemoryGb: number | null
  devicePixelRatio: number
  viewportWidth: number
  viewportHeight: number
  viewportTier: ViewportTier
  isTouchPrimary: boolean
  prefersReducedMotion: boolean
  saveData: boolean
  effectiveConnectionType: string | null
  hardwareScore: number
}

export interface QualityProfile {
  tier: QualityTier
  dprCap: number
  antialias: boolean
  bloomEnabled: boolean
  bloomDiv: number
  bloomStrength: number
  nebulaQuality: number
  starRatio: number
  dustRatio: number
  reactiveRatio: number
  emberRatio: number
  fireScale: number
  assemblyScale: number
  crystalLightMaxDistance: number
  crystalParticlesRatio: number
  secondaryLightsEnabled: boolean
  envMapIntensityScale: number
  tunnelStreamRatio: number
  anisotropyCap: number
  awakeningDprCap: number
  awakeningParticleScale: number
  deferSecondaryAssets: boolean
}

export interface PerformanceTelemetry {
  tier: QualityTier
  preference: QualityPreference
  avgFps: number
  onePercentLowFps: number
  avgFrameTimeMs: number
  worstFrameMs: number
  hardwareScore: number
  transitionLocked: boolean
}

const STORAGE_KEY = 'moksha_quality_preference'
const TIER_ORDER: readonly QualityTier[] = ['performance', 'balanced', 'high', 'ultra']
const FRAME_WINDOW = 120
const DOWNGRADE_COOLDOWN_MS = 4000
const UPGRADE_COOLDOWN_MS = 8000

export function detectSoftwareRendererString(renderer: string): boolean {
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer)
}

function detectDiscreteHighEndGpu(renderer: string): boolean {
  return /NVIDIA|GeForce|RTX|GTX|Radeon\s*RX|Radeon\s*Pro|Apple\s*M[1-9]|Apple\s*GPU/i.test(renderer)
}

function detectIntegratedOrMobileGpu(renderer: string): boolean {
  return /Intel.*UHD|Intel.*HD\s*Graphics|Mali|PowerVR|Adreno\s*[3456]\d\d/i.test(renderer)
}

function detectMidIntegratedGpu(renderer: string): boolean {
  return /Intel.*Iris|Radeon\(TM\)\s*Graphics|AMD\s*Radeon\s*Graphics|Adreno\s*7\d\d/i.test(renderer)
}

/**
 * Pure capability scoring (0..100) using GPU, memory, CPU concurrency, texture limits,
 * and power/network preferences — never relying solely on user-agent, CPU core count,
 * or a dedicated-GPU string alone.
 */
export function scoreDeviceCapabilities(cap: Omit<DeviceCapabilities, 'hardwareScore'>): number {
  if (!cap.webglSupported || cap.isSoftwareGl) return 10

  let score = 48

  if (cap.gpuRenderer) {
    if (detectDiscreteHighEndGpu(cap.gpuRenderer)) {
      score += 24
    } else if (detectIntegratedOrMobileGpu(cap.gpuRenderer)) {
      score -= 20
    } else if (detectMidIntegratedGpu(cap.gpuRenderer)) {
      score -= 8
    }
  }

  if (cap.webgl2Supported) score += 5
  if (cap.supportsFloatTargets) score += 5
  if (cap.maxTextureSize >= 16384) score += 4
  else if (cap.maxTextureSize >= 8192) score += 2
  else if (cap.maxTextureSize > 0 && cap.maxTextureSize < 4096) score -= 18

  if (cap.hardwareConcurrency !== null) {
    if (cap.hardwareConcurrency >= 8) score += 4
    else if (cap.hardwareConcurrency <= 2) score -= 16
    else if (cap.hardwareConcurrency <= 4) score -= 8
  }

  if (cap.deviceMemoryGb !== null) {
    if (cap.deviceMemoryGb >= 8) score += 4
    else if (cap.deviceMemoryGb <= 2) score -= 22
    else if (cap.deviceMemoryGb <= 4) score -= 10
  }

  if (cap.saveData) score -= 18
  if (cap.effectiveConnectionType === '2g' || cap.effectiveConnectionType === 'slow-2g') {
    score -= 15
  }
  if (cap.prefersReducedMotion) score -= 10

  return Math.max(0, Math.min(100, Math.round(score)))
}

export function resolveInitialTierFromCapabilities(cap: DeviceCapabilities): {
  initialTier: QualityTier
  maxAutoTier: QualityTier
} {
  if (!cap.webglSupported || cap.isSoftwareGl || cap.maxTextureSize < 2048) {
    return { initialTier: 'performance', maxAutoTier: 'performance' }
  }
  if (cap.saveData || cap.prefersReducedMotion) {
    return { initialTier: 'performance', maxAutoTier: 'balanced' }
  }

  const s = cap.hardwareScore
  // Only promote to ULTRA initially when full capability score (GPU + VRAM/textures + float targets) >= 82
  if (s >= 82 && !cap.isTouchPrimary) {
    return { initialTier: 'ultra', maxAutoTier: 'ultra' }
  }
  if (s >= 68) {
    return {
      initialTier: 'high',
      maxAutoTier: s >= 78 ? 'ultra' : 'high',
    }
  }
  if (s >= 34) {
    return {
      initialTier: 'balanced',
      maxAutoTier: 'high',
    }
  }
  return {
    initialTier: 'performance',
    maxAutoTier: 'balanced',
  }
}

export function buildQualityProfile(
  tier: QualityTier,
  viewportTier: ViewportTier,
  isSoftwareGl: boolean,
  isTouchPrimary: boolean,
  prefersReducedMotion: boolean
): QualityProfile {
  const mobileLike = viewportTier === 'mobile' || isTouchPrimary

  if (isSoftwareGl || tier === 'performance') {
    return {
      tier: 'performance',
      dprCap: 1.0,
      antialias: false,
      bloomEnabled: false,
      bloomDiv: 4,
      bloomStrength: 0.16,
      nebulaQuality: 0.0,
      starRatio: 0.55,
      dustRatio: 0.45,
      reactiveRatio: 0.42,
      emberRatio: 0.58,
      fireScale: 0.58,
      assemblyScale: 0.58,
      crystalLightMaxDistance: 28,
      crystalParticlesRatio: 0.42,
      secondaryLightsEnabled: false,
      envMapIntensityScale: 0.78,
      tunnelStreamRatio: 0.44,
      anisotropyCap: 2,
      awakeningDprCap: 1.0,
      awakeningParticleScale: 0.55,
      deferSecondaryAssets: true,
    }
  }

  if (tier === 'balanced') {
    return {
      tier: 'balanced',
      dprCap: mobileLike ? 1.15 : 1.25,
      antialias: !mobileLike,
      bloomEnabled: !mobileLike && !prefersReducedMotion,
      bloomDiv: 3,
      bloomStrength: 0.24,
      nebulaQuality: 0.5,
      starRatio: 0.78,
      dustRatio: 0.72,
      reactiveRatio: 0.7,
      emberRatio: 0.8,
      fireScale: 0.78,
      assemblyScale: 0.78,
      crystalLightMaxDistance: 38,
      crystalParticlesRatio: 0.68,
      secondaryLightsEnabled: !mobileLike,
      envMapIntensityScale: 0.9,
      tunnelStreamRatio: 0.72,
      anisotropyCap: 4,
      awakeningDprCap: mobileLike ? 1.15 : 1.35,
      awakeningParticleScale: 0.78,
      deferSecondaryAssets: mobileLike,
    }
  }

  if (tier === 'high') {
    return {
      tier: 'high',
      dprCap: mobileLike ? 1.25 : viewportTier === 'tablet' ? 1.35 : 1.5,
      antialias: !mobileLike,
      bloomEnabled: !mobileLike && !prefersReducedMotion,
      bloomDiv: 2,
      bloomStrength: mobileLike ? 0.26 : 0.34,
      nebulaQuality: 1.0,
      starRatio: 0.95,
      dustRatio: 0.92,
      reactiveRatio: 0.9,
      emberRatio: 0.95,
      fireScale: 0.95,
      assemblyScale: 0.95,
      crystalLightMaxDistance: 44,
      crystalParticlesRatio: 0.9,
      secondaryLightsEnabled: true,
      envMapIntensityScale: 1.0,
      tunnelStreamRatio: 0.92,
      anisotropyCap: mobileLike ? 4 : 8,
      awakeningDprCap: mobileLike ? 1.25 : 1.5,
      awakeningParticleScale: 0.95,
      deferSecondaryAssets: false,
    }
  }

  // ULTRA — High-end hardware
  return {
    tier: 'ultra',
    dprCap: viewportTier === 'desktop' ? 1.75 : viewportTier === 'tablet' ? 1.5 : 1.35,
    antialias: true,
    bloomEnabled: !prefersReducedMotion,
    bloomDiv: 2,
    bloomStrength: 0.36,
    nebulaQuality: 1.0,
    starRatio: 1.0,
    dustRatio: 1.0,
    reactiveRatio: 1.0,
    emberRatio: 1.0,
    fireScale: 1.0,
    assemblyScale: 1.0,
    crystalLightMaxDistance: 56,
    crystalParticlesRatio: 1.0,
    secondaryLightsEnabled: true,
    envMapIntensityScale: 1.05,
    tunnelStreamRatio: 1.0,
    anisotropyCap: 8,
    awakeningDprCap: mobileLike ? 1.35 : 1.75,
    awakeningParticleScale: 1.0,
    deferSecondaryAssets: false,
  }
}

export function probeBrowserCapabilities(): DeviceCapabilities {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    const base: Omit<DeviceCapabilities, 'hardwareScore'> = {
      webglSupported: false,
      webgl2Supported: false,
      isSoftwareGl: false,
      gpuRenderer: '',
      maxTextureSize: 0,
      supportsFloatTargets: false,
      hardwareConcurrency: null,
      deviceMemoryGb: null,
      devicePixelRatio: 1,
      viewportWidth: 1280,
      viewportHeight: 720,
      viewportTier: 'desktop',
      isTouchPrimary: false,
      prefersReducedMotion: false,
      saveData: false,
      effectiveConnectionType: null,
    }
    return { ...base, hardwareScore: scoreDeviceCapabilities(base) }
  }

  const w = window.innerWidth || 1280
  const h = Math.max(window.innerHeight || 720, 1)
  const viewportTier = resolveViewportTier(w, h)
  const isTouchPrimary =
    window.matchMedia('(pointer: coarse)').matches ||
    ((navigator.maxTouchPoints ?? 0) > 0 && w <= 1024)
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const nav = navigator as Navigator & {
    deviceMemory?: number
    connection?: { saveData?: boolean; effectiveType?: string }
  }
  const hardwareConcurrency =
    typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : null
  const deviceMemoryGb = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null
  const saveData = Boolean(nav.connection?.saveData)
  const effectiveConnectionType = nav.connection?.effectiveType ?? null

  let webglSupported = false
  let webgl2Supported = false
  let gpuRenderer = ''
  let isSoftwareGl = false
  let maxTextureSize = 4096
  let supportsFloatTargets = false

  try {
    const canvas = document.createElement('canvas')
    const gl2 = canvas.getContext('webgl2') as WebGL2RenderingContext | null
    const gl = gl2 || (canvas.getContext('webgl') as WebGLRenderingContext | null)
    if (gl) {
      webglSupported = true
      webgl2Supported = Boolean(gl2)
      maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096
      supportsFloatTargets = Boolean(
        gl2 ||
          gl.getExtension('EXT_color_buffer_float') ||
          gl.getExtension('EXT_color_buffer_half_float')
      )
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER
      gpuRenderer = String(gl.getParameter(param) || '')
      isSoftwareGl = detectSoftwareRendererString(gpuRenderer)
      // Release probe context cleanly
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  } catch {
    webglSupported = false
  }

  const base: Omit<DeviceCapabilities, 'hardwareScore'> = {
    webglSupported,
    webgl2Supported,
    isSoftwareGl,
    gpuRenderer,
    maxTextureSize,
    supportsFloatTargets,
    hardwareConcurrency,
    deviceMemoryGb,
    devicePixelRatio: window.devicePixelRatio || 1,
    viewportWidth: w,
    viewportHeight: h,
    viewportTier,
    isTouchPrimary,
    prefersReducedMotion,
    saveData,
    effectiveConnectionType,
  }
  return { ...base, hardwareScore: scoreDeviceCapabilities(base) }
}

type ManagerListener = (profile: QualityProfile, telemetry: PerformanceTelemetry) => void

export class DevicePerformanceManager {
  private capabilities: DeviceCapabilities
  private preference: QualityPreference = 'auto'
  private currentTier: QualityTier
  private maxAutoTier: QualityTier
  private currentProfile: QualityProfile

  private readonly frameTimes = new Float32Array(FRAME_WINDOW)
  private frameIdx = 0
  private frameCount = 0
  private frameSum = 0
  private worstFrameMs = 0

  private lowFpsStrikes = 0
  private highFpsStreak = 0
  private severeCollapseStrikes = 0
  private lastTierChangeMs = 0
  private transitionLocked = false
  private pendingDowngradeTier: QualityTier | null = null

  private readonly listeners = new Set<ManagerListener>()

  constructor(initialCapabilities?: DeviceCapabilities) {
    this.capabilities = initialCapabilities ?? probeBrowserCapabilities()
    const { initialTier, maxAutoTier } = resolveInitialTierFromCapabilities(this.capabilities)
    this.maxAutoTier = maxAutoTier

    const saved = this.readSavedPreference()
    this.preference = saved
    this.currentTier = this.resolveEffectiveTier(saved, initialTier)
    this.currentProfile = this.computeProfile(this.currentTier)
  }

  private readSavedPreference(): QualityPreference {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return 'auto'
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (raw === 'auto' || raw === 'high' || raw === 'balanced' || raw === 'performance') {
        return raw
      }
    } catch {
      // Ignore storage restrictions
    }
    return 'auto'
  }

  private writeSavedPreference(pref: QualityPreference): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, pref)
      }
    } catch {
      // Ignore storage restrictions
    }
  }

  private resolveEffectiveTier(pref: QualityPreference, autoTier: QualityTier): QualityTier {
    if (this.capabilities.isSoftwareGl || !this.capabilities.webglSupported) {
      return 'performance'
    }
    if (pref === 'auto') return autoTier
    // Safety guard: never allow a manual setting to exceed safe ceiling on ultra-low texture hardware
    if (this.capabilities.maxTextureSize < 2048) return 'performance'
    return pref
  }

  private computeProfile(tier: QualityTier): QualityProfile {
    return buildQualityProfile(
      tier,
      this.capabilities.viewportTier,
      this.capabilities.isSoftwareGl,
      this.capabilities.isTouchPrimary,
      this.capabilities.prefersReducedMotion
    )
  }

  public getCapabilities(): Readonly<DeviceCapabilities> {
    return this.capabilities
  }

  public getPreference(): QualityPreference {
    return this.preference
  }

  public getTier(): QualityTier {
    return this.currentTier
  }

  public getProfile(): Readonly<QualityProfile> {
    return this.currentProfile
  }

  public getTelemetry(): PerformanceTelemetry {
    const count = Math.max(1, this.frameCount)
    const avgMs = this.frameCount > 0 ? this.frameSum / count : 16.67
    const avgFps = Math.round(1000 / Math.max(1, avgMs))
    let onePercentLowFps = avgFps
    if (this.frameCount >= 10) {
      const slice = Array.from(this.frameTimes.subarray(0, this.frameCount)).sort((a, b) => b - a)
      const p99Ms = slice[Math.max(0, Math.floor(slice.length * 0.01))] || avgMs
      onePercentLowFps = Math.round(1000 / Math.max(1, p99Ms))
    }

    return {
      tier: this.currentTier,
      preference: this.preference,
      avgFps,
      onePercentLowFps,
      avgFrameTimeMs: Math.round(avgMs * 10) / 10,
      worstFrameMs: Math.round(this.worstFrameMs * 10) / 10,
      hardwareScore: this.capabilities.hardwareScore,
      transitionLocked: this.transitionLocked,
    }
  }

  public setPreference(pref: QualityPreference): QualityProfile {
    this.preference = pref
    this.writeSavedPreference(pref)
    this.lowFpsStrikes = 0
    this.highFpsStreak = 0
    this.severeCollapseStrikes = 0
    this.pendingDowngradeTier = null

    const { initialTier } = resolveInitialTierFromCapabilities(this.capabilities)
    const nextTier = this.resolveEffectiveTier(pref, initialTier)
    this.applyTier(nextTier, performance.now())
    return this.currentProfile
  }

  public updateViewport(width: number, height: number): boolean {
    const nextViewportTier = resolveViewportTier(width, height)
    const changed =
      nextViewportTier !== this.capabilities.viewportTier ||
      Math.abs(width - this.capabilities.viewportWidth) > 16
    this.capabilities = {
      ...this.capabilities,
      viewportWidth: width,
      viewportHeight: Math.max(1, height),
      viewportTier: nextViewportTier,
      devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    }
    if (changed) {
      this.currentProfile = this.computeProfile(this.currentTier)
      this.notify()
    }
    return changed
  }

  public syncGlContext(gl: WebGLRenderingContext | WebGL2RenderingContext): void {
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER
      const gpuRenderer = String(gl.getParameter(param) || '')
      const isSoftwareGl = detectSoftwareRendererString(gpuRenderer)
      const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || this.capabilities.maxTextureSize
      const supportsFloatTargets = Boolean(
        gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
      )

      const updated: Omit<DeviceCapabilities, 'hardwareScore'> = {
        ...this.capabilities,
        webglSupported: true,
        gpuRenderer,
        isSoftwareGl,
        maxTextureSize,
        supportsFloatTargets,
      }
      this.capabilities = { ...updated, hardwareScore: scoreDeviceCapabilities(updated) }
      const { initialTier, maxAutoTier } = resolveInitialTierFromCapabilities(this.capabilities)
      this.maxAutoTier = maxAutoTier

      const nextTier = this.resolveEffectiveTier(this.preference, initialTier)
      if (nextTier !== this.currentTier) {
        this.applyTier(nextTier, typeof performance !== 'undefined' ? performance.now() : 0)
      }
    } catch {
      // Ignore context probe errors
    }
  }

  public setTransitionLock(locked: boolean, nowMs = typeof performance !== 'undefined' ? performance.now() : 0): void {
    this.transitionLocked = locked
    if (!locked && this.pendingDowngradeTier && this.pendingDowngradeTier !== this.currentTier) {
      const target = this.pendingDowngradeTier
      this.pendingDowngradeTier = null
      this.applyTier(target, nowMs)
    }
  }

  public recordFrameTime(frameMs: number): void {
    const clamped = Math.max(1, Math.min(250, frameMs))
    if (this.frameCount < FRAME_WINDOW) {
      this.frameTimes[this.frameIdx] = clamped
      this.frameSum += clamped
      this.frameCount++
    } else {
      this.frameSum -= this.frameTimes[this.frameIdx]
      this.frameTimes[this.frameIdx] = clamped
      this.frameSum += clamped
    }
    this.frameIdx = (this.frameIdx + 1) % FRAME_WINDOW
    if (clamped > this.worstFrameMs) {
      this.worstFrameMs = clamped
    }
  }

  public evaluateWindowFps(
    fps: number,
    nowMs = typeof performance !== 'undefined' ? performance.now() : 0,
    isHidden = typeof document !== 'undefined' ? document.hidden : false
  ): boolean {
    if (isHidden || this.capabilities.isSoftwareGl) return false

    // Safety guard even when user manually selected a high tier:
    // if frame rate collapses below 18 FPS for 4 consecutive windows, protect the device from freezing.
    if (this.preference !== 'auto') {
      if (fps < 18) {
        this.severeCollapseStrikes++
        if (this.severeCollapseStrikes >= 4 && this.currentTier !== 'performance') {
          this.severeCollapseStrikes = 0
          const lower = this.stepDownTier(this.currentTier)
          return this.requestTierChange(lower, nowMs, true)
        }
      } else {
        this.severeCollapseStrikes = 0
      }
      return false
    }

    const idx = TIER_ORDER.indexOf(this.currentTier)
    const downgradeThreshold =
      this.currentTier === 'ultra' ? 50 : this.currentTier === 'high' ? 46 : 38

    if (fps < downgradeThreshold && idx > 0) {
      this.lowFpsStrikes++
      this.highFpsStreak = 0
      if (this.lowFpsStrikes >= 2) {
        this.lowFpsStrikes = 0
        const target = TIER_ORDER[idx - 1]
        return this.requestTierChange(target, nowMs, true)
      }
      return false
    }

    const maxIdx = TIER_ORDER.indexOf(this.maxAutoTier)
    if (fps >= 56 && idx < maxIdx) {
      this.lowFpsStrikes = 0
      this.highFpsStreak++
      if (this.highFpsStreak >= 6) {
        this.highFpsStreak = 0
        const target = TIER_ORDER[idx + 1]
        return this.requestTierChange(target, nowMs, false)
      }
      return false
    }

    this.lowFpsStrikes = Math.max(0, this.lowFpsStrikes - 1)
    this.highFpsStreak = 0
    return false
  }

  private stepDownTier(tier: QualityTier): QualityTier {
    const idx = TIER_ORDER.indexOf(tier)
    return idx > 0 ? TIER_ORDER[idx - 1] : 'performance'
  }

  private requestTierChange(target: QualityTier, nowMs: number, isDowngrade: boolean): boolean {
    if (target === this.currentTier) return false

    // Never downgrade suddenly mid-transition: defer until transition completes
    if (isDowngrade && this.transitionLocked) {
      this.pendingDowngradeTier = target
      return false
    }

    const cooldown = isDowngrade ? DOWNGRADE_COOLDOWN_MS : UPGRADE_COOLDOWN_MS
    if (this.lastTierChangeMs > 0 && nowMs - this.lastTierChangeMs < cooldown) {
      return false
    }

    this.applyTier(target, nowMs)
    return true
  }

  private applyTier(tier: QualityTier, nowMs: number): void {
    const changed = tier !== this.currentTier
    this.currentTier = tier
    this.currentProfile = this.computeProfile(tier)
    this.lastTierChangeMs = nowMs
    if (changed) {
      this.notify()
    }
  }

  public subscribe(listener: ManagerListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private notify(): void {
    const telemetry = this.getTelemetry()
    this.listeners.forEach((fn) => fn(this.currentProfile, telemetry))
  }
}

export const devicePerformanceManager = new DevicePerformanceManager()
