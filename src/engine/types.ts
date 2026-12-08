export type PhoenixAssetMode = 'procedural' | 'gltf' | 'video' | 'sequence'

export type ViewportTier = 'mobile' | 'tablet' | 'desktop'

export type QualityTier = 'ultra' | 'high' | 'balanced' | 'performance'

export type QualityPreference = 'auto' | 'high' | 'balanced' | 'performance'

export type SceneId =
  | 'hero'
  | 'universe'
  | 'arenas'
  | 'guests'
  | 'partners'
  | 'legacy'
  | 'rebirth'
  | 'chairman'
  | 'excited'
  | 'footer'

export interface SceneComposition {
  phoenixPos: [number, number, number]
  phoenixRot: [number, number, number]
  phoenixScale: number
  cameraPos: [number, number, number]
  cameraLookAt: [number, number, number]
  cameraFov: number
  wingBeatAmp: number
  wingBeatSpeed: number
  wingSpread: number
  dissolve: number
  universeBrightness: number
  solarIntensity: number
  planetOffsetY: number
  planetIntensity: number
  emberIntensity: number
  emberGather: number
  /** Minimum world-space half-width guaranteed visible at Phoenix depth so wingtips never clip */
  minHalfWidth?: number
}

export interface PhoenixAssetConfig {
  mode: PhoenixAssetMode
  fallbackImageUrl: string
  gltf: {
    url: string
    fallbackUrl?: string
    dracoDecoderPath?: string
    useAnimationClip: boolean
    clipIndex: number
    scale: number
    offset: [number, number, number]
    rotation: [number, number, number]
  }
  video: {
    url: string
    mobileUrl?: string
    lumaKeyThreshold: number
    lumaKeySoftness: number
    scale: number
  }
  sequence: {
    framePattern: string
    frameCount: number
    startIndex: number
    padLength: number
    lumaKeyThreshold: number
    scale: number
  }
}

export type LoadPhase = 'void' | 'energy' | 'reconstruct' | 'ignite' | 'ready' | 'error'

export interface EngineLoadState {
  /** Real asset progress percentage 0..100 */
  progress: number
  stage: string
  phase?: LoadPhase
  ready: boolean
  error: string | null
  usedFallback?: boolean
}

export interface PhoenixEngineDiagnostics {
  mode: PhoenixAssetMode
  webglAvailable: boolean
  isMobile: boolean
  viewportTier: ViewportTier
  qualityTier?: QualityTier
  qualityPreference?: QualityPreference
  fpsEstimate: number
  avgFrameTimeMs?: number
  onePercentLowFps?: number
  assetStatus: 'ready' | 'loading' | 'fallback'
  activeScene: SceneId
  activeModelUrl?: string
  assemblyParticles?: number
}
