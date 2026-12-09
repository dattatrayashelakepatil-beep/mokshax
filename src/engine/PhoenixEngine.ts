import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import {
  createCosmicDustMaterial,
  createCosmicSkyMaterial,
  createEmberParticlesMaterial,
  createReactiveNebulaParticlesMaterial,
  createStarfieldMaterial,
} from './shaders/cosmosShaders'
import { injectBurnDissolveIntoMaterial, SIMPLEX_NOISE_3D_GLSL } from './shaders/burnDissolveShader'
import { PhoenixFireEffects, type FireProfileState } from './shaders/phoenixFireEffects'
import {
  PhoenixParticleAssembly,
  evaluatePhoenixReturnsFormation,
} from './shaders/phoenixParticleAssembly'
import { PhoenixPortalTunnel } from './shaders/phoenixPortalTunnel'
import { CosmicPointerDistortion } from './CosmicPointerDistortion'
import { DevPerfMonitor } from './DevPerfMonitor'
import {
  FLIGHT_SPEED_MULTIPLIER,
  PhoenixFlightController,
  type FlightFrameOutput,
  type FlightRigBones,
} from './PhoenixFlightController'
import {
  attachPhoenixAnatomyUpgrade,
  type PhoenixAnatomyUpgradeHandle,
} from './phoenixAnatomyUpgrade'
import { createProceduralPhoenix, type ProceduralPhoenixHandle } from './proceduralPhoenix'
import { devicePerformanceManager } from './DevicePerformanceManager'
import { getComposition, resolveViewportTier } from './sceneCompositions'
import {
  projectSpatialCardsToViewport,
  sampleFlightTimeline,
  type FlightSample,
  type ProjectedSpatialCard,
} from './CinematicFlightTimeline'
import { MultidimensionalRealms } from './MultidimensionalRealms'
import { AshboundEmberRelics, type CrystalRevealStroke } from './AshboundEmberRelics'
import {
  GoldenFeatherTransition,
  computeFeatherToPhoenixTimeline,
  computePhoenixToFeatherTimeline,
  type FeatherPhaseId,
  type FeatherToPhoenixTimelineSample,
} from './GoldenFeatherTransition'
import {
  RisesFromAshesWorld,
  type RisesFromAshesCallbacks,
  type RisesFromAshesSnapshot,
} from './risesFromAshes/RisesFromAshesWorld'
import type {
  EngineLoadState,
  PhoenixAssetConfig,
  PhoenixEngineDiagnostics,
  QualityTier,
  SceneComposition,
  SceneId,
  ViewportTier,
} from './types'

export interface AudioTelemetryFrame {
  fireIntensity: number
  wingEnergy: number
  wingBeatTrigger: number
  ignitionTrigger: number
  sceneId: SceneId
  activeClip: string | null
  isVisible: boolean
  introProgress?: number
  inIntroZone?: boolean
  journeyProgress?: number
  inJourneyZone?: boolean
  speedNorm?: number
  tunnelSpeedFactor?: number
  cameraRoll?: number
  finalLightProgress?: number
  featherProgress?: number
  featherPhase?: FeatherPhaseId
}

export { isWebGLAvailable } from './webglSupport'

function createMediaOverlayMaterial(lumaThreshold: number, lumaSoftness: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'MokshaMediaOverlay',
    transparent: true,
    depthWrite: false,
    uniforms: {
      uMap: { value: null },
      uDissolve: { value: 0 },
      uTime: { value: 0 },
      uLumaThreshold: { value: lumaThreshold },
      uLumaSoftness: { value: lumaSoftness },
      uHasMap: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vLocalPos;
      void main() {
        vUv = uv;
        vLocalPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vLocalPos;

      uniform sampler2D uMap;
      uniform float uDissolve;
      uniform float uTime;
      uniform float uLumaThreshold;
      uniform float uLumaSoftness;
      uniform float uHasMap;

      ${SIMPLEX_NOISE_3D_GLSL}

      void main() {
        if (uHasMap < 0.5) discard;
        vec4 tex = texture2D(uMap, vUv);
        float luma = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
        float keyAlpha = smoothstep(uLumaThreshold, uLumaThreshold + uLumaSoftness, luma);
        float alpha = min(tex.a, keyAlpha);

        vec3 col = tex.rgb;
        if (uDissolve > 0.002) {
          float n = snoise3D(vec3(vUv * 4.5, uTime * 0.2)) * 0.5 + 0.5;
          float edgeDist = length(vUv - 0.5) * 1.65;
          float score = n * 0.6 + (1.0 - edgeDist) * 0.52;
          float threshold = uDissolve * 1.15;
          if (score < threshold) discard;
          float band = threshold + 0.14 - score;
          if (band > 0.0) {
            col = mix(col, vec3(2.2, 0.85, 0.15), clamp(band / 0.14, 0.0, 1.0));
          }
        }

        if (alpha < 0.02) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
}

interface SecondaryRigBones extends FlightRigBones {
  root: THREE.Object3D | null
}

export interface ScrollEngineState {
  globalProgress?: number
  heroExitProgress?: number
  rebirthProgress?: number
  inRebirthZone?: boolean
  introProgress?: number
  inIntroZone?: boolean
  journeyProgress?: number
  inJourneyZone?: boolean
  featherProgress?: number
  featherBridgeIndex?: number
}

// Module-scope scratch math objects (zero per-frame GC allocations)
const _axisX = new THREE.Vector3(1, 0, 0)
const _axisZ = new THREE.Vector3(0, 0, 1)
const _qDeltaA = new THREE.Quaternion()
const _qDeltaB = new THREE.Quaternion()
const _qJourneyTarget = new THREE.Quaternion()
const _qJourneyTilt = new THREE.Quaternion()
const _qHeroTarget = new THREE.Quaternion()
const _eJourneyTilt = new THREE.Euler(0, 0, 0, 'XYZ')
const _eHeroTarget = new THREE.Euler(0, 0, 0, 'XYZ')
const _projPos = new THREE.Vector3()
const _phoenixWorldPos = new THREE.Vector3()
const _prevPhoenixWorldPos = new THREE.Vector3()
const _phoenixWorldVel = new THREE.Vector3()
const _combinedFireVel = new THREE.Vector3()
const _featherWorldMomentum = new THREE.Vector3()
const _tunnelHemiColor = new THREE.Color('#c9581a')
const _heroHemiColor = new THREE.Color('#7c3a14')

export class PhoenixEngine {
  private canvas: HTMLCanvasElement
  private config: PhoenixAssetConfig
  private renderer!: THREE.WebGLRenderer
  private scene!: THREE.Scene
  private camera!: THREE.PerspectiveCamera
  private composer: EffectComposer | null = null
  private bloomPass: UnrealBloomPass | null = null

  private skyGeo: THREE.PlaneGeometry | null = null
  private skyMat!: THREE.ShaderMaterial
  private starGeo: THREE.BufferGeometry | null = null
  private starMat!: THREE.ShaderMaterial
  private dustGeo: THREE.BufferGeometry | null = null
  private dustMat!: THREE.ShaderMaterial
  private reactiveGeo: THREE.BufferGeometry | null = null
  private reactiveMat!: THREE.ShaderMaterial
  private emberGeo: THREE.BufferGeometry | null = null
  private emberMat!: THREE.ShaderMaterial

  private proceduralHandle: ProceduralPhoenixHandle | null = null
  private anatomyHandle: PhoenixAnatomyUpgradeHandle | null = null
  private envRenderTarget: THREE.WebGLRenderTarget | null = null
  private gltfGroup: THREE.Group | null = null
  private gltfModelRoot: THREE.Object3D | null = null
  private gltfBaseOffset = new THREE.Vector3()
  private gltfBones: SecondaryRigBones | null = null
  private gltfMixer: THREE.AnimationMixer | null = null
  private gltfActions = new Map<string, THREE.AnimationAction>()
  private gltfActiveClip: string | null = null
  private gltfClipOverride: string | null = null
  private gltfLoadMs = 0
  private gltfBurnUniforms = {
    uDissolve: { value: 0 },
    uDissolveMode: { value: 0 },
    uAwakenGlow: { value: 1 },
    uEntryEnergy: { value: 0 },
    uTime: { value: 0 },
    uFireIntensity: { value: 0.78 },
    uWingEnergy: { value: 0 },
    uChestCenter: { value: new THREE.Vector3(0, 0.656, 0.057) },
  }

  private fireEffects: PhoenixFireEffects | null = null
  private particleAssembly: PhoenixParticleAssembly | null = null
  private portalTunnel: PhoenixPortalTunnel | null = null
  private realms: MultidimensionalRealms | null = null
  private emberRelics: AshboundEmberRelics | null = null
  private goldenFeather: GoldenFeatherTransition | null = null
  private cosmicDistortion: CosmicPointerDistortion
  private flightController: PhoenixFlightController
  private lastFlightFrame: FlightFrameOutput | null = null
  private assemblyReplayTimer = -1
  private assemblyReplayBurstFired = false
  private introAwakenBurstFired = false
  private activeModelUrl = ''
  private lastFireState: FireProfileState | null = null
  private skyMesh: THREE.Mesh | null = null
  private cosmicPointsGroup: THREE.Group | null = null
  private hemiLight: THREE.HemisphereLight | null = null
  private keyLight: THREE.DirectionalLight | null = null
  private facialCatchlight: THREE.DirectionalLight | null = null
  private rimLight: THREE.DirectionalLight | null = null
  private warmFillLight: THREE.DirectionalLight | null = null
  private shaftRimLight: THREE.DirectionalLight | null = null
  private smoothShaftLight = 0
  private coreFireLight: THREE.PointLight | null = null
  private ashesWorld: RisesFromAshesWorld | null = null
  private ashesIntroActive = false
  private ashesMobileQuality = false
  private ashesIntroElapsed = 0
  private ashesRenderedFrames = 0
  private ashesSlowFpsStreak = 0
  private ashesContextLostExit: (() => void) | null = null
  private phoenixAssetLoaded = false
  private openworldRuinsReady = false
  private openworldCrystalsReady = false
  private deferredEnvTimer: number | null = null
  private deferredFeatherTimer: number | null = null
  private readonly ashesFog = new THREE.FogExp2('#090706', 0.0155)
  private tmpChestWorld = new THREE.Vector3()
  private hasPrevPhoenixPos = false
  private prevPortalCrossed = false
  private prevInJourneyZone = false
  private journeyPoseBlend = 0

  private mediaMesh: THREE.Mesh | null = null
  private mediaGeo: THREE.PlaneGeometry | null = null
  private mediaMat: THREE.ShaderMaterial | null = null
  private videoEl: HTMLVideoElement | null = null
  private videoTex: THREE.VideoTexture | null = null
  private sequenceCache = new Map<number, THREE.Texture>()
  private sequencePending = new Set<number>()
  private sequenceLoader = new THREE.TextureLoader()
  private lastSequenceFrame = -1

  private activeSceneId: SceneId = 'hero'
  private currentComp: SceneComposition
  private desiredComp: SceneComposition
  private scrollProgress = 0
  private heroExitProgress = 0
  private rebirthProgress = 0
  private inRebirthZone = false
  private introProgress = 1
  private inIntroZone = false
  private journeyProgress = 0
  private inJourneyZone = false
  private featherProgress = 0
  private featherBridgeIndex = 0
  private currentJourneySample: FlightSample | null = null
  private currentJourneyQuat = new THREE.Quaternion()
  private currentCameraRoll = 0
  private journeyQuatInitialized = false
  private projectedCardsBuffer: ProjectedSpatialCard[] = []
  private prevScrollProgress = 0
  private scrollVelocity = 0

  private viewportTier: ViewportTier
  private qualityTier: QualityTier = 'high'
  private isSoftwareGl = false
  private prefersReducedMotion = false
  private bloomSupported = false
  private bloomActive = false
  private currentDprCap = 1.5
  private unsubscribePerfManager: (() => void) | null = null
  private starMaxCount = 0
  private dustMaxCount = 0
  private reactiveMaxCount = 0
  private emberMaxCount = 0
  private resizeDebounceId = 0

  private perfMonitor: DevPerfMonitor
  private readonly audioTelemetryFrame: AudioTelemetryFrame = {
    fireIntensity: 0,
    wingEnergy: 0,
    wingBeatTrigger: 0,
    ignitionTrigger: 0,
    sceneId: 'hero',
    activeClip: null,
    isVisible: true,
    introProgress: 1,
    inIntroZone: false,
  }

  private isPaused = false
  private isDisposed = false
  private rafId = 0
  private timerId = 0
  private resizeObserver: ResizeObserver | null = null
  private lastFrameTimeMs = performance.now()
  private elapsedTime = 0
  private frameCounter = 0
  private fpsWindowStart = performance.now()
  private fpsEstimate = 60
  private assetStatus: 'ready' | 'loading' | 'fallback' = 'loading'
  private onFallback: () => void
  private onDiagnostics?: (diag: PhoenixEngineDiagnostics) => void
  private onAudioTelemetry?: (frame: AudioTelemetryFrame) => void
  private onLoadProgress?: (state: EngineLoadState) => void
  private onSpatialCardsUpdate?: (
    cards: readonly ProjectedSpatialCard[],
    journeyProgress: number,
    inJourneyZone: boolean
  ) => void

  constructor(
    canvas: HTMLCanvasElement,
    config: PhoenixAssetConfig,
    onFallback: () => void,
    onDiagnostics?: (diag: PhoenixEngineDiagnostics) => void,
    onAudioTelemetry?: (frame: AudioTelemetryFrame) => void,
    onLoadProgress?: (state: EngineLoadState) => void,
    onSpatialCardsUpdate?: (
      cards: readonly ProjectedSpatialCard[],
      journeyProgress: number,
      inJourneyZone: boolean
    ) => void
  ) {
    this.canvas = canvas
    this.config = config
    this.onFallback = onFallback
    this.onDiagnostics = onDiagnostics
    this.onAudioTelemetry = onAudioTelemetry
    this.onLoadProgress = onLoadProgress
    this.onSpatialCardsUpdate = onSpatialCardsUpdate
    this.viewportTier = resolveViewportTier(window.innerWidth, window.innerHeight)
    this.prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    devicePerformanceManager.updateViewport(window.innerWidth, window.innerHeight)
    const initialProfile = devicePerformanceManager.getProfile()
    this.qualityTier = initialProfile.tier
    this.currentDprCap = initialProfile.dprCap
    this.unsubscribePerfManager = devicePerformanceManager.subscribe((profile) => {
      if (!this.isDisposed && this.renderer) {
        this.applyQualityTier(profile.tier, true)
        this.emitDiagnostics()
      }
    })
    this.perfMonitor = new DevPerfMonitor()
    this.cosmicDistortion = new CosmicPointerDistortion(
      this.viewportTier,
      this.prefersReducedMotion
    )
    this.flightController = new PhoenixFlightController(
      this.viewportTier,
      this.prefersReducedMotion
    )

    // Rises From The Ashes intro is managed explicitly via startRisesFromAshesIntro();
    // default baseline engine starts cleanly in Hero composition when bypassed or completed.
    this.inJourneyZone = false
    this.journeyProgress = 1
    this.inIntroZone = false
    this.introProgress = 1

    const initAspect = window.innerWidth / Math.max(window.innerHeight, 1)
    const initComp = getComposition('hero', this.viewportTier, initAspect)
    this.currentComp = this.cloneComp(initComp)
    this.desiredComp = this.cloneComp(initComp)
    if (this.inJourneyZone) {
      const sample = sampleFlightTimeline(0, this.viewportTier, initAspect)
      this.currentJourneySample = sample
      this.currentComp.phoenixPos = [...sample.phoenixPos]
      this.currentComp.phoenixScale = sample.phoenixScale
      this.currentComp.cameraPos = [...sample.cameraPos]
      this.currentComp.cameraLookAt = [...sample.cameraLookAt]
      this.currentComp.cameraFov = sample.cameraFov
      this.currentComp.dissolve = 0
      this.currentComp.universeBrightness = sample.universeBrightness
      this.currentComp.solarIntensity = sample.solarIntensity
      this.currentComp.emberIntensity = sample.emberIntensity
      this.currentJourneyQuat.set(...sample.phoenixQuat)
      this.journeyQuatInitialized = true
    }

    if (!window.WebGLRenderingContext) {
      this.assetStatus = 'fallback'
      this.emitLoadProgress({
        progress: 100,
        stage: 'Preparing the experience',
        phase: 'ready',
        ready: true,
        error: null,
        usedFallback: true,
      })
      this.onFallback()
      return
    }

    try {
      this.emitLoadProgress({
        progress: 6,
        stage: 'Awakening the cosmos',
        phase: 'void',
        ready: false,
        error: null,
      })
      this.initRenderer()
      this.initCosmos()
      this.emitLoadProgress({
        progress: 14,
        stage: 'Gathering celestial energy',
        phase: 'energy',
        ready: false,
        error: null,
      })
      void this.initAssetMode()
      this.bindEvents()
      this.startLoop()
    } catch (err) {
      console.warn('[PhoenixEngine] WebGL initialization failed, activating static fallback:', err)
      this.assetStatus = 'fallback'
      this.emitLoadProgress({
        progress: 100,
        stage: 'Preparing the experience',
        phase: 'ready',
        ready: true,
        error: null,
        usedFallback: true,
      })
      this.onFallback()
      return
    }

    if (import.meta.env.DEV) {
      ;(window as unknown as { __MOKSHA_PHOENIX__?: PhoenixEngine }).__MOKSHA_PHOENIX__ = this
    }
  }

  private emitLoadProgress(state: EngineLoadState): void {
    if (this.isDisposed) return
    this.onLoadProgress?.(state)
  }

  private cloneComp(src: SceneComposition): SceneComposition {
    return {
      ...src,
      phoenixPos: [...src.phoenixPos] as [number, number, number],
      phoenixRot: [...src.phoenixRot] as [number, number, number],
      cameraPos: [...src.cameraPos] as [number, number, number],
      cameraLookAt: [...src.cameraLookAt] as [number, number, number],
    }
  }

  private get isMobile(): boolean {
    return this.viewportTier === 'mobile'
  }

  private get isTouchDevice(): boolean {
    if (typeof window === 'undefined') return false
    return (
      window.matchMedia('(pointer: coarse)').matches ||
      (navigator.maxTouchPoints ?? 0) > 0 && window.innerWidth <= 1024
    )
  }

  private initRenderer(): void {
    const bootProfile = devicePerformanceManager.getProfile()
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: bootProfile.antialias,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    })
    // Allow KHR_parallel_shader_compile / compileAsync to run non-blockingly in production
    // instead of stalling the main thread on synchronous getProgramInfoLog / LINK_STATUS checks.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV

    const gl = this.renderer.getContext()
    devicePerformanceManager.syncGlContext(gl)
    const syncedProfile = devicePerformanceManager.getProfile()
    this.isSoftwareGl = devicePerformanceManager.getCapabilities().isSoftwareGl
    this.qualityTier = syncedProfile.tier
    this.currentDprCap = syncedProfile.dprCap

    const w = window.innerWidth
    const h = Math.max(window.innerHeight, 1)
    const dpr = Math.min(window.devicePixelRatio || 1, this.currentDprCap)
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w, h, false)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.08

    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(this.currentComp.cameraFov, w / h, 0.1, 260)
    this.camera.position.set(...this.currentComp.cameraPos)
    this.camera.lookAt(...this.currentComp.cameraLookAt)

    // Legacy Journey systems (MultidimensionalRealms, AshboundEmberRelics) are no longer
    // mounted on startup since the active App uses RisesFromAshesWorld + Hero/Rebirth.
    // GoldenFeatherTransition and RoomEnvironment PMREM IBL are deferred until after initial
    // Phoenix readiness so cold-cache D3D11 shader compilation never freezes boot.

    // Cinematic 6-point lighting rig calibrated for warm Orange/Amber tunnel -> Deep Obsidian/Amber Hero handoff
    // + dedicated soft Facial Key Catchlight so raptor skull, hooked beak & glowing eyes stay razor-crisp
    const hemiLight = new THREE.HemisphereLight(
      this.inJourneyZone ? '#c9581a' : '#7c3a14',
      '#241007',
      0.86
    )
    this.hemiLight = hemiLight
    const keyLight = new THREE.DirectionalLight('#f6d79c', 2.55)
    keyLight.position.set(4.5, 5.8, 5.0)
    this.keyLight = keyLight

    const facialCatchlight = new THREE.DirectionalLight('#fff0d6', 1.12)
    facialCatchlight.position.set(1.1, 2.3, 6.4)
    this.facialCatchlight = facialCatchlight

    const rimLight = new THREE.DirectionalLight('#f2a33a', 1.65)
    rimLight.position.set(-5.2, 1.4, -4.6)
    this.rimLight = rimLight

    const warmFill = new THREE.DirectionalLight('#f07822', 1.28)
    warmFill.position.set(0.2, -3.6, 3.8)
    this.warmFillLight = warmFill

    const coreFire = new THREE.PointLight('#ff842d', 1.65, 11.0, 1.55)
    coreFire.position.set(0, 0, 1.0)
    this.coreFireLight = coreFire

    // Dynamic volumetric light-shaft rim & frontal light: bathes Phoenix in warm orange/amber/gold light
    const shaftRim = new THREE.DirectionalLight('#ffbe66', 0.0)
    shaftRim.position.set(4.0, 7.0, 3.0)
    this.shaftRimLight = shaftRim

    this.scene.add(hemiLight, keyLight, facialCatchlight, rimLight, warmFill, coreFire, shaftRim)

    const supportsFloatTarget = Boolean(
      gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
    )
    this.bloomSupported = !this.isSoftwareGl && supportsFloatTarget
    this.bloomActive = this.bloomSupported && syncedProfile.bloomEnabled

    this.canvas.addEventListener('webglcontextlost', this.handleContextLost)
  }

  private ensureComposer(): EffectComposer | null {
    if (this.composer) return this.composer
    if (!this.bloomSupported || this.isDisposed || !this.renderer) return null
    try {
      const profile = devicePerformanceManager.getProfile()
      const w = window.innerWidth
      const h = Math.max(window.innerHeight, 1)
      const dpr = Math.min(window.devicePixelRatio || 1, this.currentDprCap)
      const composer = new EffectComposer(this.renderer)
      composer.setPixelRatio(dpr)
      composer.setSize(w, h)
      composer.addPass(new RenderPass(this.scene, this.camera))

      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(
          Math.max(1, Math.floor(w / profile.bloomDiv)),
          Math.max(1, Math.floor(h / profile.bloomDiv))
        ),
        profile.bloomStrength,
        0.48,
        0.92
      )
      composer.addPass(bloomPass)
      composer.addPass(new OutputPass())

      this.composer = composer
      this.bloomPass = bloomPass
      return composer
    } catch (err) {
      console.warn('[PhoenixEngine] Bloom composer unavailable, using direct renderer:', err)
      this.composer = null
      this.bloomPass = null
      this.bloomSupported = false
      this.bloomActive = false
      return null
    }
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault()
    if (this.ashesIntroActive) {
      const exitCb = this.ashesContextLostExit
      this.stopRisesFromAshesIntro()
      exitCb?.()
    }
    this.pause()
    this.assetStatus = 'fallback'
    this.onFallback()
  }

  private initCosmos(): void {
    const w = window.innerWidth
    const h = Math.max(window.innerHeight, 1)

    // Layer 1 & 4: Obsidian/Indigo/Violet/Crimson/Gold Fluid Interactive Nebula + Aurora + Phoenix Scattering
    this.skyMat = createCosmicSkyMaterial(
      this.isMobile || this.isSoftwareGl,
      this.cosmicDistortion.uniformTrailPos,
      this.cosmicDistortion.uniformTrailVel
    )
    this.skyMat.uniforms.uResolution.value.set(w, h)
    this.skyGeo = new THREE.PlaneGeometry(2, 2)
    const skyMesh = new THREE.Mesh(this.skyGeo, this.skyMat)
    skyMesh.frustumCulled = false
    skyMesh.renderOrder = -10
    skyMesh.matrixAutoUpdate = false
    skyMesh.updateMatrix()
    this.skyMesh = skyMesh
    this.scene.add(skyMesh)

    this.cosmicPointsGroup = new THREE.Group()
    this.cosmicPointsGroup.name = 'MokshaCosmicPoints'
    this.scene.add(this.cosmicPointsGroup)

    // Layer 2: Multi-Depth Twinkling Starfield (3 depth bands)
    const starCount = this.isMobile ? 460 : this.viewportTier === 'tablet' ? 760 : 1150
    this.starMaxCount = starCount
    this.starGeo = new THREE.BufferGeometry()
    const starPos = new Float32Array(starCount * 3)
    const starSize = new Float32Array(starCount)
    const starPhase = new Float32Array(starCount)
    const starTint = new Float32Array(starCount)

    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 30
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 24
      starPos[i * 3 + 2] = -3.0 - Math.random() * 14
      starSize[i] = 0.6 + Math.random() * 2.15
      starPhase[i] = Math.random()
      starTint[i] = Math.random()
    }

    this.starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3))
    this.starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1))
    this.starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1))
    this.starGeo.setAttribute('aTint', new THREE.BufferAttribute(starTint, 1))

    this.starMat = createStarfieldMaterial()
    this.starMat.uniforms.uPixelRatio.value = this.renderer.getPixelRatio()
    const stars = new THREE.Points(this.starGeo, this.starMat)
    stars.frustumCulled = false
    stars.matrixAutoUpdate = false
    stars.updateMatrix()
    this.cosmicPointsGroup.add(stars)

    // Layer 3: Drifting 3D Cosmic Dust & Energy Fragments approaching through Z-depth
    const dustCount = this.isMobile ? 75 : this.viewportTier === 'tablet' ? 130 : 210
    this.dustMaxCount = dustCount
    this.dustGeo = new THREE.BufferGeometry()
    const dustPos = new Float32Array(dustCount * 3)
    const dustSeed = new Float32Array(dustCount)
    const dustSize = new Float32Array(dustCount)
    const dustSpeed = new Float32Array(dustCount)

    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 16
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 11
      dustPos[i * 3 + 2] = -12.0 + Math.random() * 16.0
      dustSeed[i] = Math.random()
      dustSize[i] = 1.0 + Math.random() * 2.4
      dustSpeed[i] = 0.35 + Math.random() * 0.9
    }

    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3))
    this.dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeed, 1))
    this.dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dustSize, 1))
    this.dustGeo.setAttribute('aSpeed', new THREE.BufferAttribute(dustSpeed, 1))

    this.dustMat = createCosmicDustMaterial()
    this.dustMat.uniforms.uPixelRatio.value = this.renderer.getPixelRatio()
    const dust = new THREE.Points(this.dustGeo, this.dustMat)
    dust.frustumCulled = false
    dust.matrixAutoUpdate = false
    dust.updateMatrix()
    this.cosmicPointsGroup.add(dust)

    // Layer 3B: Interactive Cosmic Swirl Energy Particles (bend, brighten & trail around cursor + Phoenix)
    const reactiveCount = this.isMobile ? 85 : this.viewportTier === 'tablet' ? 150 : 250
    this.reactiveMaxCount = reactiveCount
    this.reactiveGeo = new THREE.BufferGeometry()
    const reactPos = new Float32Array(reactiveCount * 3)
    const reactSeed = new Float32Array(reactiveCount)
    const reactSize = new Float32Array(reactiveCount)
    const reactOrbitSpeed = new Float32Array(reactiveCount)

    for (let i = 0; i < reactiveCount; i++) {
      reactPos[i * 3] = (Math.random() - 0.5) * 15.5
      reactPos[i * 3 + 1] = (Math.random() - 0.5) * 9.5
      reactPos[i * 3 + 2] = -5.2 + Math.random() * 6.4
      reactSeed[i] = Math.random()
      reactSize[i] = 1.05 + Math.random() * 2.2
      reactOrbitSpeed[i] = 0.35 + Math.random() * 0.85
    }

    this.reactiveGeo.setAttribute('position', new THREE.BufferAttribute(reactPos, 3))
    this.reactiveGeo.setAttribute('aSeed', new THREE.BufferAttribute(reactSeed, 1))
    this.reactiveGeo.setAttribute('aSize', new THREE.BufferAttribute(reactSize, 1))
    this.reactiveGeo.setAttribute('aOrbitSpeed', new THREE.BufferAttribute(reactOrbitSpeed, 1))

    this.reactiveMat = createReactiveNebulaParticlesMaterial()
    this.reactiveMat.uniforms.uPixelRatio.value = this.renderer.getPixelRatio()
    const reactivePoints = new THREE.Points(this.reactiveGeo, this.reactiveMat)
    reactivePoints.frustumCulled = false
    reactivePoints.matrixAutoUpdate = false
    reactivePoints.updateMatrix()
    this.cosmicPointsGroup.add(reactivePoints)

    // Layer 5: Rising Phoenix Ember Field
    const emberCount = this.isMobile ? 64 : this.viewportTier === 'tablet' ? 110 : 165
    this.emberMaxCount = emberCount
    this.emberGeo = new THREE.BufferGeometry()
    const emberPos = new Float32Array(emberCount * 3)
    const emberSeed = new Float32Array(emberCount)
    const emberSize = new Float32Array(emberCount)
    const emberSpeed = new Float32Array(emberCount)

    for (let i = 0; i < emberCount; i++) {
      emberPos[i * 3] = (Math.random() - 0.5) * 3.8
      emberPos[i * 3 + 1] = (Math.random() - 0.5) * 2.8
      emberPos[i * 3 + 2] = (Math.random() - 0.5) * 1.8
      emberSeed[i] = Math.random()
      emberSize[i] = 1.15 + Math.random() * 2.4
      emberSpeed[i] = 0.42 + Math.random() * 0.9
    }

    this.emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3))
    this.emberGeo.setAttribute('aSeed', new THREE.BufferAttribute(emberSeed, 1))
    this.emberGeo.setAttribute('aSize', new THREE.BufferAttribute(emberSize, 1))
    this.emberGeo.setAttribute('aSpeed', new THREE.BufferAttribute(emberSpeed, 1))

    this.emberMat = createEmberParticlesMaterial()
    this.emberMat.uniforms.uPixelRatio.value = this.renderer.getPixelRatio()
    const embers = new THREE.Points(this.emberGeo, this.emberMat)
    embers.frustumCulled = false
    embers.matrixAutoUpdate = false
    embers.updateMatrix()
    this.cosmicPointsGroup.add(embers)

    // Synchronize initial 3-tier quality draw ranges & shader uniforms
    this.applyQualityTier(this.qualityTier, false)

    const gl = this.renderer.getContext()
    const ptRange = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array | null
    const maxPt = ptRange && ptRange.length > 1 ? Math.min(ptRange[1], 116) : 96

    this.fireEffects = new PhoenixFireEffects(
      this.scene,
      this.renderer.getPixelRatio(),
      this.viewportTier,
      maxPt
    )
    if (typeof window !== 'undefined' && window.location.search.includes('fire=0')) {
      this.fireEffects.setEnabled(false)
    }

    // Scene 5 & 6 Warp-Speed Fire Tunnel (zero draw-call cost outside intro passage)
    this.portalTunnel = new PhoenixPortalTunnel(this.isMobile, this.prefersReducedMotion)
    this.portalTunnel.setAspect(this.camera.aspect)
    this.scene.add(this.portalTunnel.mesh)
  }

  private async initAssetMode(): Promise<void> {
    const mode = this.config.mode

    if (mode === 'gltf') {
      const primaryUrl = this.config.gltf.url
      const okPrimary = await this.loadGltfPhoenix(primaryUrl, false)
      if (this.isDisposed) return
      if (okPrimary) {
        this.phoenixAssetLoaded = true
        this.finishAssetReady(false)
        return
      }

      // Bulletproof fallback 1: fall back to preserved backup GLB if upgraded GLB fails
      const backupUrl = this.config.gltf.fallbackUrl
      if (backupUrl && backupUrl !== primaryUrl && !this.isDisposed) {
        console.warn('[PhoenixEngine] Primary Phoenix GLB unavailable, loading backup GLB:', backupUrl)
        this.emitLoadProgress({
          progress: 32,
          stage: 'Gathering celestial energy',
          phase: 'energy',
          ready: false,
          error: null,
        })
        const okBackup = await this.loadGltfPhoenix(backupUrl, true)
        if (okBackup) {
          this.phoenixAssetLoaded = true
          this.finishAssetReady(true)
          return
        }
      }
      console.warn('[PhoenixEngine] GLTF assets unavailable, falling back to procedural 3D phoenix.')
    } else if (mode === 'video') {
      const ok = await this.loadVideoPhoenix()
      if (ok) {
        this.phoenixAssetLoaded = true
        this.finishAssetReady(false)
        return
      }
      console.warn('[PhoenixEngine] Video asset unavailable, falling back to procedural 3D phoenix.')
    } else if (mode === 'sequence') {
      const ok = await this.loadSequencePhoenix()
      if (ok) {
        this.phoenixAssetLoaded = true
        this.finishAssetReady(false)
        return
      }
      console.warn('[PhoenixEngine] Sequence frames unavailable, falling back to procedural 3D phoenix.')
    }

    if (this.isDisposed) return
    this.proceduralHandle = createProceduralPhoenix(this.isMobile)
    this.scene.add(this.proceduralHandle.group)
    this.phoenixAssetLoaded = true
    this.finishAssetReady(true)
  }

  private ensureGoldenFeather(): GoldenFeatherTransition {
    if (!this.goldenFeather) {
      this.goldenFeather = new GoldenFeatherTransition(this.viewportTier, this.qualityTier)
      this.goldenFeather.setPixelRatio(this.renderer?.getPixelRatio() || 1)
      this.goldenFeather.group.visible = !this.ashesIntroActive
      this.scene.add(this.goldenFeather.group)
    }
    return this.goldenFeather
  }

  private ensureEnvIbl(): void {
    if (this.isDisposed || !this.renderer || this.envRenderTarget) return
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer)
      const roomEnv = new RoomEnvironment()
      this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04)
      this.scene.environment = this.envRenderTarget.texture
      this.scene.environmentIntensity = this.ashesIntroActive ? 0.12 : 0.92
      roomEnv.dispose()
      pmrem.dispose()
    } catch (err) {
      console.warn('[PhoenixEngine] RoomEnvironment IBL skipped:', err)
    }
  }

  private scheduleDeferredEnhancements(): void {
    if (this.isDisposed || typeof window === 'undefined' || this.ashesIntroActive) return
    if (!this.envRenderTarget && this.deferredEnvTimer === null) {
      this.deferredEnvTimer = window.setTimeout(() => {
        this.deferredEnvTimer = null
        this.ensureEnvIbl()
      }, 450)
    }
    if (!this.goldenFeather && this.deferredFeatherTimer === null) {
      this.deferredFeatherTimer = window.setTimeout(() => {
        this.deferredFeatherTimer = null
        if (this.isDisposed || this.isSoftwareGl) return
        const feather = this.ensureGoldenFeather()
        const rendererAny = this.renderer as THREE.WebGLRenderer & {
          compileAsync?: (scene: THREE.Object3D, camera: THREE.Camera) => Promise<void>
        }
        if (typeof rendererAny.compileAsync === 'function') {
          const prevVis = feather.group.visible
          feather.group.visible = true
          void rendererAny.compileAsync(feather.group, this.camera).finally(() => {
            if (!this.isDisposed) feather.group.visible = prevVis
          })
        }
      }, 2500)
    }
  }

  private finishAssetReady(usedFallback: boolean): void {
    this.assetStatus = 'ready'
    this.emitLoadProgress({
      progress: 100,
      stage: this.ashesIntroActive ? 'Entering the Ashes Realm' : 'Preparing the experience',
      phase: 'ready',
      ready: true,
      error: null,
      ...(usedFallback ? { usedFallback: true } : {}),
    })
    this.emitDiagnostics()
    this.scheduleDeferredEnhancements()
  }

  private syncOpenworldLoadProgress(usedFallback: boolean): void {
    if (this.isDisposed || !this.ashesIntroActive) return
    if (this.openworldRuinsReady && this.openworldCrystalsReady) {
      this.finishAssetReady(usedFallback)
      return
    }
    const stage = !this.openworldRuinsReady && !this.openworldCrystalsReady
      ? 'Sculpting the sunken sanctuaries'
      : this.openworldRuinsReady
        ? 'Crystallizing the six embers'
        : 'Raising the ancient pillars'
    const progress = !this.openworldRuinsReady && !this.openworldCrystalsReady
      ? 72
      : this.openworldRuinsReady
        ? 84
        : 88
    this.emitLoadProgress({
      progress,
      stage,
      phase: progress >= 84 ? 'ignite' : 'reconstruct',
      ready: false,
      error: null,
      ...(usedFallback ? { usedFallback: true } : {}),
    })
  }

  private nextFrame(): Promise<void> {
    if (this.isDisposed || typeof window === 'undefined' || !window.requestAnimationFrame) {
      return Promise.resolve()
    }
    return new Promise((resolve) => window.requestAnimationFrame(() => resolve()))
  }

  private async loadGltfPhoenix(url: string, isLegacyBackup: boolean): Promise<boolean> {
    const t0 = performance.now()
    const manager = new THREE.LoadingManager()
    let lastReportedPct = 14

    manager.onProgress = (_itemUrl, itemsLoaded, itemsTotal) => {
      if (itemsTotal > 0) {
        const pct = Math.min(78, Math.round(14 + (itemsLoaded / itemsTotal) * 62))
        if (pct > lastReportedPct) {
          lastReportedPct = pct
          this.emitLoadProgress({
            progress: pct,
            stage: pct < 48 ? 'Gathering celestial energy' : 'Reconstructing the Phoenix',
            phase: pct < 48 ? 'energy' : 'reconstruct',
            ready: false,
            error: null,
          })
        }
      }
    }

    const dracoLoader = new DRACOLoader(manager)
    const gltfLoader = new GLTFLoader(manager)
    gltfLoader.setDRACOLoader(dracoLoader)

    try {
      const gltf = await gltfLoader.loadAsync(url, (evt) => {
        if (evt.lengthComputable && evt.total > 0) {
          const ratio = Math.min(1, evt.loaded / evt.total)
          const pct = Math.min(78, Math.round(14 + ratio * 64))
          if (pct > lastReportedPct) {
            lastReportedPct = pct
            this.emitLoadProgress({
              progress: pct,
              stage: pct < 48 ? 'Gathering celestial energy' : 'Reconstructing the Phoenix',
              phase: pct < 48 ? 'energy' : 'reconstruct',
              ready: false,
              error: null,
            })
          }
        }
      })
      dracoLoader.dispose()
      if (this.isDisposed) return false

      this.gltfLoadMs = Math.round(performance.now() - t0)
      this.activeModelUrl = url

      const wrapper = new THREE.Group()
      const modelRoot = gltf.scene
      modelRoot.rotation.set(...(this.config.gltf.rotation || [0, 0, 0]))
      modelRoot.updateMatrixWorld(true)

      const chestBone = modelRoot.getObjectByName('Chest')
      if (chestBone) {
        const chestPos = new THREE.Vector3()
        chestBone.getWorldPosition(chestPos)
        this.gltfBurnUniforms.uChestCenter.value.copy(chestPos)
        this.gltfBaseOffset.set(
          -chestPos.x + (this.config.gltf.offset?.[0] || 0),
          -chestPos.y + (this.config.gltf.offset?.[1] || 0),
          -chestPos.z + (this.config.gltf.offset?.[2] || 0)
        )
        modelRoot.position.copy(this.gltfBaseOffset)
      } else {
        const box = new THREE.Box3().setFromObject(modelRoot)
        const ctr = box.getCenter(new THREE.Vector3())
        this.gltfBurnUniforms.uChestCenter.value.copy(ctr)
        this.gltfBaseOffset.set(-ctr.x, -ctr.y, -ctr.z)
        modelRoot.position.copy(this.gltfBaseOffset)
      }

      const findList = (names: string[]) =>
        names
          .map((n) => modelRoot.getObjectByName(n))
          .filter((o): o is THREE.Object3D => Boolean(o))

      const headBone = modelRoot.getObjectByName('Head') || null
      const neck2Bone = modelRoot.getObjectByName('Neck2') || null
      const neck1Bone = modelRoot.getObjectByName('Neck1') || null

      this.gltfBones = {
        root: modelRoot.getObjectByName('Root') || null,
        chest: chestBone || null,
        head: headBone,
        neck2: neck2Bone,
        neck1: neck1Bone,
        wingArmL: modelRoot.getObjectByName('Wing_Arm_L') || null,
        wingArmR: modelRoot.getObjectByName('Wing_Arm_R') || null,
        primariesL: findList(['Prim1_L', 'Prim2_L', 'Prim3_L', 'Prim4_L', 'Prim5_L']),
        primariesR: findList(['Prim1_R', 'Prim2_R', 'Prim3_R', 'Prim4_R', 'Prim5_R']),
        tailRibbons: findList(['Tail_Ribbon_1', 'Tail_Ribbon_2', 'Tail_Ribbon_3']),
        tailLeft: findList(['Tail_L1', 'Tail_L2', 'Tail_L3']),
        tailRight: findList(['Tail_R1', 'Tail_R2', 'Tail_R3']),
        chestRestQuat: chestBone ? chestBone.quaternion.clone() : new THREE.Quaternion(),
        neck1RestQuat: neck1Bone ? neck1Bone.quaternion.clone() : new THREE.Quaternion(),
        neck2RestQuat: neck2Bone ? neck2Bone.quaternion.clone() : new THREE.Quaternion(),
        headRestQuat: headBone ? headBone.quaternion.clone() : new THREE.Quaternion(),
      }

      const maxAniso = Math.min(
        this.renderer.capabilities.getMaxAnisotropy(),
        devicePerformanceManager.getProfile().anisotropyCap
      )
      let hasBakedImperialCrest = false

      modelRoot.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh
          mesh.frustumCulled = false
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
          mats.forEach((m) => {
            if (!m) return
            if (m.name === 'MKX_Imperial_Crest') hasBakedImperialCrest = true
            const std = m as THREE.MeshStandardMaterial
            if (std.map) std.map.anisotropy = maxAniso
            if (std.normalMap) std.normalMap.anisotropy = maxAniso
            injectBurnDissolveIntoMaterial(m, this.gltfBurnUniforms, 2.55)
          })
        }
      })

      // Only attach procedural crest/hackles overlay when loading the legacy backup phoenix.glb;
      // phoenix-moksha-x.glb already contains baked & bone-skinned 3D crest, wing plumes & tail streamers.
      if (isLegacyBackup || !hasBakedImperialCrest) {
        this.anatomyHandle = attachPhoenixAnatomyUpgrade(
          modelRoot,
          this.gltfBurnUniforms,
          this.isMobile
        )
      }

      this.emitLoadProgress({
        progress: 84,
        stage: 'Reconstructing the Phoenix',
        phase: 'reconstruct',
        ready: false,
        error: null,
      })

      // Yield one frame after GLTF traversal before sampling thousands of Phoenix surface triangles
      await this.nextFrame()
      if (this.isDisposed) return false

      // Build GPU Surface-Sampled Particle Assembly from the actual loaded Phoenix triangles
      const gl = this.renderer.getContext()
      const ptRange = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array | null
      const maxPt = ptRange && ptRange.length > 1 ? Math.min(ptRange[1], 116) : 96
      this.particleAssembly = new PhoenixParticleAssembly(
        modelRoot,
        this.gltfBaseOffset,
        this.gltfBurnUniforms.uChestCenter.value,
        this.viewportTier,
        this.renderer.getPixelRatio(),
        maxPt
      )

      wrapper.add(modelRoot)
      wrapper.add(this.particleAssembly.points)
      this.gltfModelRoot = modelRoot
      this.gltfGroup = wrapper

      if (this.config.gltf.useAnimationClip && gltf.animations.length > 0) {
        this.gltfMixer = new THREE.AnimationMixer(modelRoot)
        this.gltfActions.clear()
        for (const clip of gltf.animations) {
          const action = this.gltfMixer.clipAction(clip)
          action.setLoop(THREE.LoopRepeat, Infinity)
          this.gltfActions.set(clip.name, action)
        }

        // Evaluate stable Glide assembly pose once and synchronize particle surface destinations
        // directly to the skinned pose so the particle silhouette matches the live Phoenix identically!
        const glideAction = this.gltfActions.get('Glide')
        if (glideAction) {
          glideAction.reset().play()
          this.gltfMixer.update(0.08)
          modelRoot.updateMatrixWorld(true)
          if (this.gltfBones?.root) {
            const rootOffsetY = this.gltfBones.root.position.y - 0.056
            modelRoot.position.set(
              this.gltfBaseOffset.x,
              this.gltfBaseOffset.y - rootOffsetY * 0.85,
              this.gltfBaseOffset.z
            )
            this.particleAssembly.points.position.copy(modelRoot.position)
          }
          this.particleAssembly.syncToCurrentPose(modelRoot, this.gltfBurnUniforms.uChestCenter.value)
          glideAction.stop()
        }

        const initialClip =
          gltf.animations[this.config.gltf.clipIndex || 0]?.name ||
          (this.gltfActions.has('Fly') ? 'Fly' : gltf.animations[0].name)
        const desired = this.resolveTargetClipName()
        const startName = this.gltfActions.has(desired) ? desired : initialClip
        const startAction = this.gltfActions.get(startName)
        if (startAction) {
          startAction.reset().play()
          this.gltfActiveClip = startName
        }
      }

      this.scene.add(this.gltfGroup)
      this.fireEffects?.bindToPhoenix(modelRoot)

      this.emitLoadProgress({
        progress: 93,
        stage: 'Igniting the feathers',
        phase: 'ignite',
        ready: false,
        error: null,
      })

      // Let the first visible frame compile only the active Phoenix shaders naturally
      // instead of blocking readiness with synchronous WebGLUniforms/compileAsync queries.

      if (import.meta.env.DEV) {
        console.info(
          `[PhoenixEngine] Loaded ${url} in ${this.gltfLoadMs}ms (${gltf.animations.length} clips, ${this.particleAssembly.getParticleCount()} assembly particles)`
        )
      }

      return true
    } catch (err) {
      dracoLoader.dispose()
      console.warn(`[PhoenixEngine] GLTF load failed for ${url}:`, err)
      return false
    }
  }

  private resolveTargetClipName(): string {
    if (this.gltfClipOverride && this.gltfActions.has(this.gltfClipOverride)) {
      return this.gltfClipOverride
    }
    if (this.inJourneyZone && this.currentJourneySample) {
      const desired = this.currentJourneySample.wingClip
      if (this.gltfActions.has(desired)) return desired
      return 'Fly'
    }
    if (this.inIntroZone && this.introProgress < 0.96) {
      // Stable poised Glide during assembly -> majestic Call/wing-open awakening -> sweeping Fly into portal
      if (this.introProgress < 0.44) return 'Glide'
      if (this.introProgress < 0.62) return this.gltfActions.has('Call') ? 'Call' : 'Fly'
      return 'Fly'
    }
    if (this.inRebirthZone || this.activeSceneId === 'rebirth') {
      if (this.rebirthProgress < 0.44) return 'Call'
      return 'Fly'
    }
    if (this.activeSceneId === 'hero') {
      if (this.heroExitProgress > 0.35) return 'Glide'
      return this.lastFlightFrame?.preferredClip || 'Fly'
    }
    if (this.activeSceneId === 'excited' || this.activeSceneId === 'chairman') {
      return 'Glide'
    }
    return 'Glide'
  }

  /**
   * CRITICAL ANIMATION FIX:
   * - Never mutates Euler `bone.rotation.* += ...` after `AnimationMixer.update(dt)`!
   *   (Three.js `AnimationMixer` updates `bone.quaternion` directly via `fromArray` without firing
   *   `_onChangeCallback`, so Euler `+=` accumulated frame-over-frame and rolled the Head upside-down
   *   and twisted the tail fan sideways!)
   * - Applies 100% bounded, non-accumulating relative quaternion deltas directly onto `bone.quaternion`.
   * - Projects model-vertical UP into `Head` & `Neck2` local space so head gaze has ZERO roll/twist,
   *   with hard mathematical angle clamping so uncontrolled rotation is impossible.
   */
  private syncGltfAnimation(dt: number, elapsed: number, comp: SceneComposition): void {
    if (!this.gltfMixer || this.gltfActions.size === 0) return

    const desiredName = this.resolveTargetClipName()
    const targetName = this.gltfActions.has(desiredName)
      ? desiredName
      : this.gltfActions.keys().next().value

    if (targetName && targetName !== this.gltfActiveClip) {
      const nextAction = this.gltfActions.get(targetName)
      const prevAction = this.gltfActiveClip ? this.gltfActions.get(this.gltfActiveClip) : null
      if (nextAction) {
        // Cleanly stop any stale inactive clips so no competing tracks linger
        this.gltfActions.forEach((act, name) => {
          if (name !== targetName && name !== this.gltfActiveClip) {
            act.stop()
          }
        })
        nextAction.enabled = true
        nextAction.reset()
        nextAction.setEffectiveWeight(1)
        nextAction.play()
        if (prevAction && prevAction !== nextAction) {
          prevAction.crossFadeTo(nextAction, 0.72, true)
        }
        this.gltfActiveClip = targetName
      }
    }

    const activeAction = this.gltfActiveClip ? this.gltfActions.get(this.gltfActiveClip) : null
    if (activeAction) {
      const motionMul = this.prefersReducedMotion ? 0.35 : 1.0
      const scrollBoost = Math.min(0.42, this.scrollVelocity * 12.0)
      const flightBoost = this.lastFlightFrame?.wingBeatBoost ?? 0
      const journeyWingMul =
        this.inJourneyZone && this.currentJourneySample
          ? this.currentJourneySample.wingSpeedScale
          : 1.0
      let speedScale =
        (this.gltfActiveClip === 'Fly'
          ? (0.78 + Math.min(0.36, comp.wingBeatSpeed * 0.12)) * journeyWingMul +
            scrollBoost +
            flightBoost
          : 0.86 * journeyWingMul + scrollBoost * 0.35) * motionMul

      // During scroll-driven particle assembly handoff, hold poised silhouette steady then ease into living flight
      if (this.inJourneyZone && this.journeyProgress < 0.34) {
        const wakeScale = THREE.MathUtils.lerp(
          0.12,
          1.0,
          THREE.MathUtils.smoothstep(this.journeyProgress, 0.22, 0.33)
        )
        speedScale *= wakeScale
      } else if (this.inIntroZone && this.introProgress < 0.56) {
        const wakeScale = THREE.MathUtils.lerp(
          0.16,
          1.0,
          THREE.MathUtils.smoothstep(this.introProgress, 0.3, 0.54)
        )
        speedScale *= wakeScale
      }
      activeAction.setEffectiveTimeScale(speedScale)
    }

    this.gltfMixer.update(dt)

    // Normalize Root.y across aerial (Fly/Glide ~0.38) vs Call (~0.056) clips -> zero vertical pop
    if (this.gltfBones?.root && this.gltfModelRoot) {
      const rootOffsetY = this.gltfBones.root.position.y - 0.056
      this.gltfModelRoot.position.set(
        this.gltfBaseOffset.x,
        this.gltfBaseOffset.y - rootOffsetY * 0.85,
        this.gltfBaseOffset.z
      )
      this.particleAssembly?.points.position.copy(this.gltfModelRoot.position)
    }

    // Pure quaternion-space secondary motion (NEVER touches Euler bone.rotation -> zero accumulation!)
    if (this.gltfBones && !this.prefersReducedMotion) {
      const b = this.gltfBones
      const energy = this.gltfActiveClip === 'Fly' ? 1.0 : this.gltfActiveClip === 'Call' ? 0.72 : 0.55

      // 1. Flowing aerodynamic sine wave along tail ribbons & side plumes (pure quaternion multiply)
      b.tailRibbons.forEach((bone, i) => {
        const phase = elapsed * (2.5 + energy * 1.1) - i * 0.85
        const amp = (0.075 + i * 0.055) * (0.68 + energy * 0.45)
        _qDeltaA.setFromAxisAngle(_axisX, Math.sin(phase) * amp)
        _qDeltaB.setFromAxisAngle(_axisZ, Math.cos(phase * 0.75 + 0.5) * amp * 0.55)
        bone.quaternion.multiply(_qDeltaA).multiply(_qDeltaB).normalize()
      })
      b.tailLeft.forEach((bone, i) => {
        const phase = elapsed * 2.2 - i * 0.72 + 0.4
        const amp = (0.05 + i * 0.038) * (0.65 + energy * 0.4)
        _qDeltaA.setFromAxisAngle(_axisX, Math.sin(phase) * amp)
        _qDeltaB.setFromAxisAngle(_axisZ, Math.cos(phase * 0.78) * amp * 0.4)
        bone.quaternion.multiply(_qDeltaA).multiply(_qDeltaB).normalize()
      })
      b.tailRight.forEach((bone, i) => {
        const phase = elapsed * 2.2 - i * 0.72 + 1.05
        const amp = (0.05 + i * 0.038) * (0.65 + energy * 0.4)
        _qDeltaA.setFromAxisAngle(_axisX, Math.sin(phase) * amp)
        _qDeltaB.setFromAxisAngle(_axisZ, -Math.cos(phase * 0.78) * amp * 0.4)
        bone.quaternion.multiply(_qDeltaA).multiply(_qDeltaB).normalize()
      })

      // 2. Subtle aerodynamic flutter on outer primary feathers during Glide/Fly
      const flutterAmp = this.gltfActiveClip === 'Glide' ? 0.048 : 0.022
      b.primariesL.forEach((bone, i) => {
        const tWave = Math.sin(elapsed * 4.4 - i * 0.45) * flutterAmp * (0.4 + i * 0.16)
        _qDeltaA.setFromAxisAngle(_axisZ, tWave)
        bone.quaternion.multiply(_qDeltaA).normalize()
      })
      b.primariesR.forEach((bone, i) => {
        const tWave = Math.sin(elapsed * 4.4 - i * 0.45 + 0.25) * flutterAmp * (0.4 + i * 0.16)
        _qDeltaA.setFromAxisAngle(_axisZ, -tWave)
        bone.quaternion.multiply(_qDeltaA).normalize()
      })

      // 3. Connect sceneComposition.wingSpread cleanly to shoulder posture in quaternion space
      const spreadDelta = THREE.MathUtils.clamp((comp.wingSpread - 1.0) * 0.15, -0.09, 0.1)
      if (b.wingArmL && Math.abs(spreadDelta) > 0.001) {
        _qDeltaA.setFromAxisAngle(_axisZ, spreadDelta)
        b.wingArmL.quaternion.multiply(_qDeltaA).normalize()
      }
      if (b.wingArmR && Math.abs(spreadDelta) > 0.001) {
        _qDeltaA.setFromAxisAngle(_axisZ, -spreadDelta)
        b.wingArmR.quaternion.multiply(_qDeltaA).normalize()
      }

      // 4. Living 3D Flight Kinematics (Head -> Neck2 -> Neck1 -> Chest + Wings + Tail)
      // Strictly roll-free parent-space vertical projection + hard angle clamps -> zero head-spin glitches!
      if (this.gltfModelRoot) {
        this.flightController.applyToSkeleton(b, this.gltfModelRoot)
      }
    }
  }

  public setFireEnabled(enabled: boolean): void {
    this.fireEffects?.setEnabled(enabled)
    if (!enabled) {
      this.gltfBurnUniforms.uFireIntensity.value = 0
      this.gltfBurnUniforms.uWingEnergy.value = 0
    }
  }

  public triggerTakeoffBurst(strength = 1.0): void {
    this.fireEffects?.triggerTakeoffBurst(strength)
  }

  /**
   * Plays the GPU Surface-Sampled Particle Assembly sequence on demand (e.g., from Rebirth Replay button)
   * without disrupting scroll position or active skeletal animations.
   */
  public triggerParticleAssemblyReplay(): void {
    if (!this.particleAssembly) return
    this.assemblyReplayTimer = 0
    this.assemblyReplayBurstFired = false
  }

  public setClipOverride(clipName: string | null): void {
    this.gltfClipOverride = clipName
  }

  public setRelicReveal(cardId: string, ratio: number, stroke?: CrystalRevealStroke): void {
    this.emberRelics?.setRelicReveal(cardId, ratio, stroke)
  }

  public startRisesFromAshesIntro(
    callbacks: RisesFromAshesCallbacks & { onPerformanceFallback?: () => void } = {}
  ): void {
    if (this.isDisposed) return
    if (this.ashesWorld) {
      this.scene.remove(this.ashesWorld.root)
      this.ashesWorld.dispose()
      this.ashesWorld = null
    }
    this.ashesContextLostExit = callbacks.onPortalComplete ?? null
    const profile = devicePerformanceManager.getProfile()
    this.ashesMobileQuality = Boolean(
      callbacks.isMobileQuality ??
        (this.isMobile ||
          this.isTouchDevice ||
          profile.tier === 'balanced' ||
          profile.tier === 'performance')
    )
    this.ashesIntroElapsed = 0
    this.ashesRenderedFrames = 0
    this.ashesSlowFpsStreak = 0

    // Enforce profile pixel ratio ceiling while intro is running
    if (this.renderer) {
      const introDpr = Math.min(
        window.devicePixelRatio || 1,
        this.ashesMobileQuality ? Math.min(profile.dprCap, 1.25) : profile.dprCap
      )
      this.renderer.setPixelRatio(introDpr)
    }

    this.ashesWorld = new RisesFromAshesWorld({
      ...callbacks,
      isSoftwareGl: this.isSoftwareGl,
      isMobileQuality: this.ashesMobileQuality,
    })
    this.openworldRuinsReady = false
    this.openworldCrystalsReady = false
    void this.ashesWorld
      .whenAssetsReady((milestone) => {
        if (this.isDisposed) return
        if (milestone === 'ruins') this.openworldRuinsReady = true
        if (milestone === 'crystals') this.openworldCrystalsReady = true
        if (this.phoenixAssetLoaded) {
          this.syncOpenworldLoadProgress(false)
        }
      })
      .then(() => {
        if (this.isDisposed) return
        this.openworldRuinsReady = true
        this.openworldCrystalsReady = true
        if (this.phoenixAssetLoaded) {
          this.syncOpenworldLoadProgress(false)
        }
      })
    this.scene.add(this.ashesWorld.root)
    this.ashesIntroActive = true
    this.inJourneyZone = false
    this.journeyProgress = 1

    if (this.skyMesh) this.skyMesh.visible = false
    if (this.cosmicPointsGroup) this.cosmicPointsGroup.visible = false
    if (this.realms) this.realms.group.visible = false
    if (this.emberRelics) this.emberRelics.group.visible = false
    if (this.goldenFeather) this.goldenFeather.group.visible = false
    if (this.portalTunnel) this.portalTunnel.mesh.visible = false

    this.scene.fog = this.ashesFog
    this.scene.background = this.ashesFog.color
    this.camera.near = 0.35
    this.camera.far = 420
    this.camera.updateProjectionMatrix()
    this.gltfClipOverride = null
  }

  public setRisesFromAshesScroll(progress: number): void {
    this.ashesWorld?.setScrollProgress(progress)
  }

  public enterRisesFromAshesFlight(): void {
    this.ashesWorld?.enterFreeFlight()
  }

  public setRisesFromAshesPaused(paused: boolean): void {
    this.ashesWorld?.setPaused(paused)
  }

  public setRisesFromAshesTouchJoystick(thrust: number, brake: number, turn: number): void {
    this.ashesWorld?.setTouchJoystick(thrust, brake, turn)
  }

  public setRisesFromAshesTouchAscend(pressed: boolean): void {
    this.ashesWorld?.setTouchAscend(pressed)
  }

  public setRisesFromAshesTouchDescend(pressed: boolean): void {
    this.ashesWorld?.setTouchDescend(pressed)
  }

  public triggerRisesFromAshesInteract(): void {
    this.ashesWorld?.triggerTouchInteract()
  }

  public clearRisesFromAshesTouchInputs(): void {
    this.ashesWorld?.clearTouchInputs()
  }

  public jumpRisesFromAshesToCheckpoint(): void {
    this.ashesWorld?.jumpToCheckpoint(false)
  }

  public debugRisesFromAshesDiscoverNext(): void {
    if (!import.meta.env.DEV) return
    this.ashesWorld?.debugDiscoverNext()
  }

  public debugRisesFromAshesJumpState(
    target:
      | 'INTRO_DARKNESS'
      | 'FREE_FLIGHT'
      | 'TUNNEL_APPROACH'
      | 'TUNNEL_MANUAL'
      | 'TUNNEL_AUTOPILOT'
      | 'PORTAL_TRANSITION'
  ): void {
    if (!import.meta.env.DEV) return
    this.ashesWorld?.debugJumpToState(target)
  }

  public getRisesFromAshesPerfStats(): {
    fps: number
    drawCalls: number
    triangles: number
    pixelRatio: number
  } {
    return {
      fps: this.fpsEstimate,
      drawCalls: this.renderer?.info.render.calls ?? 0,
      triangles: this.renderer?.info.render.triangles ?? 0,
      pixelRatio: this.renderer?.getPixelRatio() ?? 1,
    }
  }

  public getRisesFromAshesTelemetry(): RisesFromAshesSnapshot | null {
    return this.ashesWorld?.getTelemetry() ?? null
  }

  public stopRisesFromAshesIntro(): void {
    if (!this.ashesIntroActive && !this.ashesWorld) return
    this.ashesIntroActive = false
    this.ashesMobileQuality = false
    this.ashesIntroElapsed = 0
    this.ashesRenderedFrames = 0
    this.ashesSlowFpsStreak = 0
    this.ashesContextLostExit = null
    if (this.ashesWorld) {
      this.scene.remove(this.ashesWorld.root)
      this.ashesWorld.dispose()
      this.ashesWorld = null
    }

    // Restore exact original Hero studio scene, lights, fog, sky, and camera
    this.ensureEnvIbl()
    this.scene.fog = null
    this.scene.background = null
    this.scene.environmentIntensity = 0.92
    if (this.hemiLight) {
      this.hemiLight.color.copy(_heroHemiColor)
      this.hemiLight.intensity = 0.86
    }
    if (this.keyLight) this.keyLight.intensity = 2.55
    if (this.facialCatchlight) this.facialCatchlight.intensity = 1.12
    if (this.rimLight) this.rimLight.intensity = 1.65
    if (this.warmFillLight) this.warmFillLight.intensity = 1.28
    if (this.coreFireLight) {
      this.coreFireLight.position.set(0, 0, 1.0)
      this.coreFireLight.intensity = 1.65
    }
    if (this.shaftRimLight) this.shaftRimLight.intensity = 0

    if (this.skyMesh) this.skyMesh.visible = true
    if (this.cosmicPointsGroup) this.cosmicPointsGroup.visible = true
    this.ensureGoldenFeather().group.visible = true

    this.inJourneyZone = false
    this.journeyProgress = 1
    this.gltfClipOverride = null
    this.activeSceneId = 'hero'

    const heroComp = getComposition('hero', this.viewportTier)
    this.currentComp = {
      ...heroComp,
      phoenixPos: [...heroComp.phoenixPos],
      phoenixRot: [...heroComp.phoenixRot],
      cameraPos: [...heroComp.cameraPos],
      cameraLookAt: [...heroComp.cameraLookAt],
    }
    this.desiredComp = {
      ...heroComp,
      phoenixPos: [...heroComp.phoenixPos],
      phoenixRot: [...heroComp.phoenixRot],
      cameraPos: [...heroComp.cameraPos],
      cameraLookAt: [...heroComp.cameraLookAt],
    }

    this.camera.near = 0.1
    this.camera.far = 260
    this.camera.fov = heroComp.cameraFov
    this.camera.position.set(...heroComp.cameraPos)
    this.camera.lookAt(...heroComp.cameraLookAt)
    this.camera.updateProjectionMatrix()

    if (this.gltfGroup) {
      this.gltfGroup.visible = true
      this.gltfGroup.position.set(...heroComp.phoenixPos)
      this.gltfGroup.rotation.set(...heroComp.phoenixRot)
      this.gltfGroup.scale.setScalar(heroComp.phoenixScale * (this.config.gltf.scale || 1))
    }
    if (this.gltfModelRoot) {
      this.gltfModelRoot.visible = true
    }
    this.gltfBurnUniforms.uDissolve.value = 0
    this.gltfBurnUniforms.uAwakenGlow.value = 1
    this.particleAssembly?.update(this.elapsedTime, 1, 0, 1, 0)
  }

  public getDiagnosticsSnapshot() {
    return {
      mode: this.config.mode,
      assetStatus: this.assetStatus,
      activeScene: this.activeSceneId,
      activeClip: this.gltfActiveClip,
      activeModelUrl: this.activeModelUrl,
      assemblyParticles: this.particleAssembly?.getParticleCount() ?? 0,
      clips: Array.from(this.gltfActions.keys()),
      loadMs: this.gltfLoadMs,
      fps: this.fpsEstimate,
      qualityTier: this.qualityTier,
      flightSpeedMultiplier: FLIGHT_SPEED_MULTIPLIER,
      perf: { ...this.perfMonitor.snapshot },
      renderCalls: this.renderer.info.render.calls,
      renderTriangles: this.renderer.info.render.triangles,
      textures: this.renderer.info.memory.textures,
      geometries: this.renderer.info.memory.geometries,
      isMobile: this.isMobile,
      viewportTier: this.viewportTier,
      bloomActive: this.bloomActive,
      isSoftwareGl: this.isSoftwareGl,
      scrollProgress: this.scrollProgress,
      rebirthProgress: this.rebirthProgress,
      featherProgress: this.featherProgress,
      featherBridgeIndex: this.featherBridgeIndex,
      featherPhase: this.goldenFeather?.getLastSample().phase ?? 'idle',
      fireEnabled: this.fireEffects?.isEnabled() ?? false,
      fire: this.lastFireState,
    }
  }

  private loadVideoPhoenix(): Promise<boolean> {
    return new Promise((resolve) => {
      const videoUrl =
        this.isMobile && this.config.video.mobileUrl
          ? this.config.video.mobileUrl
          : this.config.video.url

      const video = document.createElement('video')
      video.src = videoUrl
      video.muted = true
      video.playsInline = true
      video.preload = 'auto'
      video.crossOrigin = 'anonymous'

      const timeout = window.setTimeout(() => resolve(false), 4500)

      video.addEventListener('loadedmetadata', () => {
        window.clearTimeout(timeout)
        if (this.isDisposed) {
          resolve(false)
          return
        }
        this.videoEl = video
        this.videoTex = new THREE.VideoTexture(video)
        this.videoTex.colorSpace = THREE.SRGBColorSpace
        this.videoTex.minFilter = THREE.LinearFilter
        this.videoTex.magFilter = THREE.LinearFilter

        const aspect = video.videoWidth / Math.max(video.videoHeight, 1)
        this.mediaGeo = new THREE.PlaneGeometry(3.6 * aspect, 3.6)
        this.mediaMat = createMediaOverlayMaterial(
          this.config.video.lumaKeyThreshold ?? 0.08,
          this.config.video.lumaKeySoftness ?? 0.14
        )
        this.mediaMat.uniforms.uMap.value = this.videoTex
        this.mediaMat.uniforms.uHasMap.value = 1

        this.mediaMesh = new THREE.Mesh(this.mediaGeo, this.mediaMat)
        this.mediaMesh.scale.setScalar(this.config.video.scale || 1)
        this.scene.add(this.mediaMesh)
        resolve(true)
      })

      video.addEventListener('error', () => {
        window.clearTimeout(timeout)
        resolve(false)
      })
    })
  }

  private getSequenceFrameUrl(frameNum: number): string {
    const padded = String(frameNum).padStart(this.config.sequence.padLength || 4, '0')
    return this.config.sequence.framePattern.replace('{index}', padded)
  }

  private async loadSequencePhoenix(): Promise<boolean> {
    const firstUrl = this.getSequenceFrameUrl(this.config.sequence.startIndex || 1)
    try {
      const firstTex = await new Promise<THREE.Texture>((res, rej) => {
        this.sequenceLoader.load(firstUrl, res, undefined, rej)
      })
      if (this.isDisposed) {
        firstTex.dispose()
        return false
      }
      firstTex.colorSpace = THREE.SRGBColorSpace
      this.sequenceCache.set(this.config.sequence.startIndex || 1, firstTex)

      const img = firstTex.image as HTMLImageElement | undefined
      const aspect = img && img.height ? img.width / img.height : 16 / 9
      this.mediaGeo = new THREE.PlaneGeometry(3.6 * aspect, 3.6)
      this.mediaMat = createMediaOverlayMaterial(
        this.config.sequence.lumaKeyThreshold ?? 0.06,
        0.12
      )
      this.mediaMat.uniforms.uMap.value = firstTex
      this.mediaMat.uniforms.uHasMap.value = 1

      this.mediaMesh = new THREE.Mesh(this.mediaGeo, this.mediaMat)
      this.mediaMesh.scale.setScalar(this.config.sequence.scale || 1)
      this.scene.add(this.mediaMesh)
      return true
    } catch {
      return false
    }
  }

  private preloadSequenceWindow(centerFrame: number): void {
    const start = this.config.sequence.startIndex || 1
    const max = start + this.config.sequence.frameCount - 1
    for (let offset = -4; offset <= 8; offset++) {
      const f = Math.min(max, Math.max(start, centerFrame + offset))
      if (!this.sequenceCache.has(f) && !this.sequencePending.has(f)) {
        this.sequencePending.add(f)
        this.sequenceLoader.load(
          this.getSequenceFrameUrl(f),
          (tex) => {
            if (this.isDisposed) {
              tex.dispose()
              return
            }
            tex.colorSpace = THREE.SRGBColorSpace
            this.sequenceCache.set(f, tex)
            this.sequencePending.delete(f)
            if (this.sequenceCache.size > 45) {
              const oldest = this.sequenceCache.keys().next().value
              if (oldest !== undefined && oldest !== this.lastSequenceFrame) {
                this.sequenceCache.get(oldest)?.dispose()
                this.sequenceCache.delete(oldest)
              }
            }
          },
          undefined,
          () => this.sequencePending.delete(f)
        )
      }
    }
  }

  public setScene(sceneId: SceneId): void {
    if (this.activeSceneId === sceneId) return
    this.activeSceneId = sceneId
    this.emitDiagnostics()
  }

  public setScrollState(state: ScrollEngineState): void {
    if (state.globalProgress !== undefined) {
      const next = THREE.MathUtils.clamp(state.globalProgress, 0, 1)
      this.scrollVelocity = Math.min(0.2, Math.abs(next - this.prevScrollProgress))
      this.prevScrollProgress = next
      this.scrollProgress = next
    }
    if (state.heroExitProgress !== undefined) {
      this.heroExitProgress = THREE.MathUtils.clamp(state.heroExitProgress, 0, 1)
    }
    if (state.rebirthProgress !== undefined) {
      this.rebirthProgress = THREE.MathUtils.clamp(state.rebirthProgress, 0, 1)
    }
    if (state.inRebirthZone !== undefined) {
      this.inRebirthZone = state.inRebirthZone
    }
    if (state.introProgress !== undefined) {
      this.introProgress = THREE.MathUtils.clamp(state.introProgress, 0, 1)
      if (this.introProgress < 0.3) {
        this.introAwakenBurstFired = false
      }
    }
    if (state.inIntroZone !== undefined) {
      this.inIntroZone = state.inIntroZone
    }
    if (state.journeyProgress !== undefined) {
      this.journeyProgress = THREE.MathUtils.clamp(state.journeyProgress, 0, 1)
    }
    if (state.inJourneyZone !== undefined) {
      this.inJourneyZone = state.inJourneyZone
    }
    if (state.featherProgress !== undefined) {
      this.featherProgress = THREE.MathUtils.clamp(state.featherProgress, 0, 1)
    }
    if (state.featherBridgeIndex !== undefined) {
      this.featherBridgeIndex = state.featherBridgeIndex
    }
  }

  public setScrollProgress(globalProgress: number, rebirthProgress = 0): void {
    this.setScrollState({ globalProgress, rebirthProgress })
  }

  private computeDesiredComposition(): void {
    const liveAspect =
      this.camera?.aspect || window.innerWidth / Math.max(window.innerHeight, 1)
    const base = getComposition(this.activeSceneId, this.viewportTier, liveAspect)
    const dst = this.desiredComp

    for (let i = 0; i < 3; i++) {
      dst.phoenixPos[i] = base.phoenixPos[i]
      dst.phoenixRot[i] = base.phoenixRot[i]
      dst.cameraPos[i] = base.cameraPos[i]
      dst.cameraLookAt[i] = base.cameraLookAt[i]
    }
    dst.phoenixScale = base.phoenixScale
    dst.cameraFov = base.cameraFov
    dst.wingBeatAmp = base.wingBeatAmp
    dst.wingBeatSpeed = base.wingBeatSpeed
    dst.wingSpread = base.wingSpread
    dst.dissolve = base.dissolve
    dst.universeBrightness = base.universeBrightness
    dst.solarIntensity = base.solarIntensity
    dst.planetOffsetY = base.planetOffsetY
    dst.planetIntensity = base.planetIntensity
    dst.emberIntensity = base.emberIntensity
    dst.emberGather = base.emberGather
    dst.minHalfWidth = base.minHalfWidth

    // MASTER 6-CHAPTER SCROLL-DRIVEN 3D PHOENIX FLIGHT JOURNEY (0.0 -> 1.0)
    if (this.inJourneyZone) {
      const sample = sampleFlightTimeline(this.journeyProgress, this.viewportTier, liveAspect)
      this.currentJourneySample = sample
      for (let i = 0; i < 3; i++) {
        dst.phoenixPos[i] = sample.phoenixPos[i]
        dst.cameraPos[i] = sample.cameraPos[i]
        dst.cameraLookAt[i] = sample.cameraLookAt[i]
      }
      dst.phoenixScale = sample.phoenixScale
      dst.cameraFov = sample.cameraFov
      dst.dissolve = 0.0
      dst.wingSpread = 1.02
      dst.wingBeatSpeed = 2.0 * sample.wingSpeedScale
      dst.universeBrightness = sample.universeBrightness
      dst.solarIntensity = sample.solarIntensity
      dst.emberIntensity = sample.emberIntensity
      dst.emberGather = 0.08
      dst.planetIntensity = 0.34 + sample.realmWeights.finalExpanse * 0.48
      dst.planetOffsetY = -1.08 + sample.realmWeights.finalExpanse * 0.24
      dst.minHalfWidth = undefined
      return
    }

    // 6-SCENE SCROLL-CONTROLLED CINEMATIC PHOENIX INTRODUCTION (0.0 -> 1.0)
    // Physically coherent camera path: Distant Cosmos -> Particle Assembly -> Awakening ->
    // Smooth Camera Approach -> Luminous Wing-Passage Portal Entry -> Seamless Hero Reveal!
    if (this.inIntroZone && this.introProgress < 0.995) {
      const hero = getComposition('hero', this.viewportTier, liveAspect)
      const p = this.introProgress
      const isMob = this.viewportTier === 'mobile'
      const isTab = this.viewportTier === 'tablet'

      const baseScale = hero.phoenixScale
      const farZ = hero.cameraPos[2] + 4.4
      const assembleZ = hero.cameraPos[2] + 1.65
      const wakeZ = hero.cameraPos[2] + 0.15
      const approachZ = Math.max(2.9, hero.cameraPos[2] - 3.1)
      const portalZ = isMob ? 2.25 : 1.75

      if (p < 0.885) {
        // Scenes 1..5: Centered majestic Phoenix with true 3D camera dolly path into the open-wing aperture
        const t12 = THREE.MathUtils.smoothstep(p, 0.0, 0.42)
        const t23 = THREE.MathUtils.smoothstep(p, 0.42, 0.58)
        const t34 = THREE.MathUtils.smoothstep(p, 0.56, 0.76)
        const t45 = THREE.MathUtils.smoothstep(p, 0.74, 0.885)

        let camZ = THREE.MathUtils.lerp(farZ, assembleZ, t12)
        camZ = THREE.MathUtils.lerp(camZ, wakeZ, t23)
        camZ = THREE.MathUtils.lerp(camZ, approachZ, t34)
        camZ = THREE.MathUtils.lerp(camZ, portalZ, t45)

        const camX = Math.sin(p * Math.PI * 1.15) * (isMob ? 0.12 : 0.34) * (1.0 - t45)
        const camY = THREE.MathUtils.lerp(0.14, 0.06, t12) + t34 * 0.08 - t45 * 0.14
        const fovBase = hero.cameraFov - 2.0
        const camFov = fovBase + t34 * 7.5 + t45 * 13.5

        // During Scene 5, Phoenix lifts gently & spreads wings so camera travels through the luminous chest-wing gateway
        const phoenixY = hero.phoenixPos[1] * 0.4 + t23 * 0.06 + t45 * 0.34
        const phoenixYaw = THREE.MathUtils.lerp(0.32, 0.06, t34) * (1.0 - t45)
        const phoenixPitch = THREE.MathUtils.lerp(-0.06, -0.14, t23) + t45 * 0.18
        const phoenixRoll = THREE.MathUtils.lerp(-0.06, 0.0, t34)

        dst.phoenixPos[0] = 0.0
        dst.phoenixPos[1] = phoenixY
        dst.phoenixPos[2] = 0.0
        dst.phoenixRot[0] = phoenixPitch
        dst.phoenixRot[1] = phoenixYaw
        dst.phoenixRot[2] = phoenixRoll
        dst.phoenixScale = baseScale
        dst.cameraPos[0] = camX
        dst.cameraPos[1] = camY
        dst.cameraPos[2] = camZ
        dst.cameraLookAt[0] = 0.0
        dst.cameraLookAt[1] = phoenixY + 0.06 - t45 * 0.18
        dst.cameraLookAt[2] = 0.0
        dst.cameraFov = camFov
        dst.wingBeatAmp = 0.45 + t23 * 0.38 + t45 * 0.25
        dst.wingBeatSpeed = 1.4 + t23 * 0.8 + t45 * 0.55
        dst.wingSpread = 0.92 + t23 * 0.24 + t45 * 0.18
        dst.universeBrightness = 0.62 + t12 * 0.24 + t23 * 0.22 + t45 * 0.36
        dst.solarIntensity = 0.16 + t12 * 0.26 + t23 * 0.36 + t45 * 0.52
        dst.planetOffsetY = -1.42 + t34 * 0.26 + t45 * 0.24
        dst.planetIntensity = 0.18 + t12 * 0.16 + t34 * 0.28 + t45 * 0.18
        dst.emberIntensity = 0.48 + t12 * 0.32 + t23 * 0.35 + t45 * 0.65
        dst.emberGather = (1.0 - t23) * 0.78
        dst.minHalfWidth = p < 0.56 ? (isMob ? 1.85 : isTab ? 2.45 : 3.25) : undefined
      } else {
        // Scene 6 (0.885 -> 1.0): Emerge seamlessly out of the fiery portal into the exact MOKSHA X Hero composition
        const tReveal = THREE.MathUtils.smoothstep(p, 0.885, 0.992)
        for (let i = 0; i < 3; i++) {
          dst.phoenixPos[i] = hero.phoenixPos[i]
          dst.phoenixRot[i] = hero.phoenixRot[i]
          dst.cameraLookAt[i] = hero.cameraLookAt[i]
        }
        dst.phoenixScale = hero.phoenixScale
        dst.cameraPos[0] = hero.cameraPos[0]
        dst.cameraPos[1] = hero.cameraPos[1]
        dst.cameraPos[2] = THREE.MathUtils.lerp(hero.cameraPos[2] - 0.85, hero.cameraPos[2], tReveal)
        dst.cameraFov = THREE.MathUtils.lerp(hero.cameraFov + 9.0, hero.cameraFov, tReveal)
        dst.wingBeatAmp = hero.wingBeatAmp
        dst.wingBeatSpeed = hero.wingBeatSpeed
        dst.wingSpread = hero.wingSpread
        dst.universeBrightness = THREE.MathUtils.lerp(1.24, hero.universeBrightness, tReveal)
        dst.solarIntensity = THREE.MathUtils.lerp(1.05, hero.solarIntensity, tReveal)
        dst.planetOffsetY = hero.planetOffsetY
        dst.planetIntensity = hero.planetIntensity
        dst.emberIntensity = THREE.MathUtils.lerp(1.32, hero.emberIntensity, tReveal)
        dst.emberGather = hero.emberGather
        dst.minHalfWidth = hero.minHalfWidth
      }
      return
    }

    if (this.activeSceneId === 'hero' && this.heroExitProgress > 0.15) {
      const burnT = THREE.MathUtils.smoothstep(this.heroExitProgress, 0.18, 0.96)
      dst.dissolve = Math.max(dst.dissolve, burnT)
      dst.emberIntensity = base.emberIntensity + Math.sin(burnT * Math.PI) * 0.72
      dst.solarIntensity = base.solarIntensity * (1.0 - burnT * 0.42)
    }

    if (this.activeSceneId === 'rebirth' || (this.inRebirthZone && this.activeSceneId === 'legacy')) {
      const target = getComposition('rebirth', this.viewportTier, liveAspect)
      const p = this.rebirthProgress
      const easeOut = 1 - Math.pow(1 - p, 2.2)

      dst.phoenixPos[0] = target.phoenixPos[0]
      dst.phoenixPos[1] = target.phoenixPos[1] - (1.0 - easeOut) * 0.32
      dst.phoenixPos[2] = target.phoenixPos[2]
      dst.phoenixRot[0] = target.phoenixRot[0]
      dst.phoenixRot[1] = target.phoenixRot[1]
      dst.phoenixRot[2] = target.phoenixRot[2]
      dst.phoenixScale = target.phoenixScale * (0.9 + 0.1 * easeOut)
      dst.dissolve = Math.max(0, 1.0 - easeOut * 1.14)
      dst.universeBrightness = 0.92 + easeOut * (target.universeBrightness - 0.92)
      dst.solarIntensity = 0.36 + easeOut * (target.solarIntensity - 0.36)
      dst.emberIntensity = 0.5 + Math.sin(p * Math.PI) * 0.9
      dst.emberGather = Math.max(0.15, (1.0 - p) * 0.85)
      dst.wingSpread = 0.76 + easeOut * (target.wingSpread - 0.76)
      const startCamZ = target.cameraPos[2] + 0.95
      dst.cameraPos[0] = target.cameraPos[0]
      dst.cameraPos[1] = target.cameraPos[1]
      dst.cameraPos[2] = startCamZ - easeOut * (startCamZ - target.cameraPos[2])
      dst.cameraLookAt[0] = target.cameraLookAt[0]
      dst.cameraLookAt[1] = target.cameraLookAt[1]
      dst.cameraLookAt[2] = target.cameraLookAt[2]
      dst.cameraFov = target.cameraFov
      dst.minHalfWidth = target.minHalfWidth
    }

    // Aspect-aware horizontal frustum guard so wingtips never clip
    if (dst.minHalfWidth && dst.dissolve < 0.95) {
      const aspect = liveAspect
      const tanHalfV = Math.tan(THREE.MathUtils.degToRad(dst.cameraFov * 0.5))
      const currentDist = Math.max(1.0, dst.cameraPos[2] - dst.phoenixPos[2])
      const visibleHalfW = currentDist * tanHalfV * aspect
      if (visibleHalfW < dst.minHalfWidth) {
        const neededDist = dst.minHalfWidth / Math.max(tanHalfV * aspect, 0.08)
        const extraZ = Math.min(neededDist - currentDist, this.isMobile ? 2.6 : 1.8)
        dst.cameraPos[2] += Math.max(0, extraZ)
      }
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize, { passive: true })
    window.addEventListener('orientationchange', this.handleResize, { passive: true })
    document.addEventListener('visibilitychange', this.handleVisibilityChange)
    if (typeof ResizeObserver !== 'undefined') {
      const targetEl = this.canvas.parentElement || this.canvas
      this.resizeObserver = new ResizeObserver(() => {
        if (!this.isDisposed) {
          this.handleResize()
        }
      })
      this.resizeObserver.observe(targetEl)
    }
  }

  private handleResize = (): void => {
    window.clearTimeout(this.resizeDebounceId)
    this.resizeDebounceId = window.setTimeout(() => {
      if (this.isDisposed) return
      this.applyResizeNow()
    }, 50)
  }

  private applyResizeNow(): void {
    const w = window.innerWidth
    const h = Math.max(window.innerHeight, 1)
    const nextTier = resolveViewportTier(w, h)
    const tierChanged = nextTier !== this.viewportTier
    this.viewportTier = nextTier
    devicePerformanceManager.updateViewport(w, h)
    this.cosmicDistortion.setViewport(w, h, nextTier)
    this.flightController.setViewportTier(nextTier)

    const profile = devicePerformanceManager.getProfile()
    this.currentDprCap = profile.dprCap
    const dpr = Math.min(window.devicePixelRatio || 1, this.currentDprCap)
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()

    // Immediately recalculate responsive camera framing for the new aspect ratio
    // and snap currentComp to desiredComp so resizing/orientation changes never lag or jump
    this.computeDesiredComposition()
    for (let i = 0; i < 3; i++) {
      this.currentComp.phoenixPos[i] = this.desiredComp.phoenixPos[i]
      this.currentComp.cameraPos[i] = this.desiredComp.cameraPos[i]
      this.currentComp.cameraLookAt[i] = this.desiredComp.cameraLookAt[i]
    }
    this.currentComp.phoenixScale = this.desiredComp.phoenixScale
    this.currentComp.cameraFov = this.desiredComp.cameraFov
    this.camera.fov = this.currentComp.cameraFov
    this.camera.updateProjectionMatrix()

    if (this.composer) {
      this.composer.setPixelRatio(dpr)
      this.composer.setSize(w, h)
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(
        Math.max(1, Math.floor(w / profile.bloomDiv)),
        Math.max(1, Math.floor(h / profile.bloomDiv))
      )
      this.bloomPass.strength = profile.bloomStrength
    }

    this.skyMat.uniforms.uResolution.value.set(w, h)
    this.starMat.uniforms.uPixelRatio.value = dpr
    this.dustMat.uniforms.uPixelRatio.value = dpr
    this.reactiveMat.uniforms.uPixelRatio.value = dpr
    this.emberMat.uniforms.uPixelRatio.value = dpr
    this.fireEffects?.setViewportTier(this.viewportTier, dpr)
    this.particleAssembly?.setPixelRatio(dpr)
    this.portalTunnel?.setAspect(w / h)
    this.realms?.setPixelRatio(dpr)
    this.goldenFeather?.setPixelRatio(dpr)

    if (tierChanged) {
      this.emitDiagnostics()
    }
  }

  /**
   * Gradual 3-Tier Adaptive Rendering Quality System (high -> balanced -> performance).
   * Adjusts particle drawRanges (zero allocation), nebula shader octaves/slots, bloom
   * resolution, fire spawn density, and DPR ceiling while ALWAYS preserving the full
   * 3D Phoenix model, skeletal animation, and signature wing/tail fire effects.
   */
  private applyQualityTier(tier: QualityTier, updateRendererTargets = true): void {
    const profile = devicePerformanceManager.getProfile()
    this.qualityTier = profile.tier
    this.currentDprCap = profile.dprCap

    this.skyMat.uniforms.uNebulaQuality.value = profile.nebulaQuality
    this.starGeo?.setDrawRange(0, Math.round(this.starMaxCount * profile.starRatio))
    this.dustGeo?.setDrawRange(0, Math.round(this.dustMaxCount * profile.dustRatio))
    this.reactiveGeo?.setDrawRange(0, Math.round(this.reactiveMaxCount * profile.reactiveRatio))
    this.emberGeo?.setDrawRange(0, Math.round(this.emberMaxCount * profile.emberRatio))
    this.fireEffects?.setQualityScale(profile.fireScale)
    this.particleAssembly?.setQualityScale(profile.assemblyScale)
    this.realms?.setQualityScale(profile.fireScale)

    // Keep secondary lights visible=true across all quality tiers so switching profiles
    // never alters scene lightsHash or forces a full-scene MeshStandardMaterial recompile.
    if (!profile.secondaryLightsEnabled) {
      if (this.facialCatchlight) this.facialCatchlight.intensity = 0
      if (this.warmFillLight) this.warmFillLight.intensity = 0
      if (this.shaftRimLight) this.shaftRimLight.intensity = 0
    }

    this.bloomActive = this.bloomSupported && profile.bloomEnabled

    if (updateRendererTargets) {
      const w = window.innerWidth
      const h = Math.max(window.innerHeight, 1)
      const dpr = Math.min(window.devicePixelRatio || 1, this.currentDprCap)
      if (Math.abs(this.renderer.getPixelRatio() - dpr) > 0.02) {
        this.renderer.setPixelRatio(dpr)
        this.renderer.setSize(w, h, false)
        this.composer?.setPixelRatio(dpr)
        this.composer?.setSize(w, h)
      }
      if (this.bloomPass) {
        this.bloomPass.resolution.set(
          Math.max(1, Math.floor(w / profile.bloomDiv)),
          Math.max(1, Math.floor(h / profile.bloomDiv))
        )
        this.bloomPass.strength = profile.bloomStrength
      }
      this.starMat.uniforms.uPixelRatio.value = dpr
      this.dustMat.uniforms.uPixelRatio.value = dpr
      this.reactiveMat.uniforms.uPixelRatio.value = dpr
      this.emberMat.uniforms.uPixelRatio.value = dpr
      this.fireEffects?.setPixelRatio(dpr)
      this.particleAssembly?.setPixelRatio(dpr)
      this.realms?.setPixelRatio(dpr)
      this.goldenFeather?.setPixelRatio(dpr)
    }
    void tier
  }

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.pause()
    } else {
      this.resume()
    }
  }

  public pause(): void {
    this.isPaused = true
  }

  private consumeFrameDelta(): number {
    const now = performance.now()
    const dt = Math.max(0, (now - this.lastFrameTimeMs) / 1000)
    this.lastFrameTimeMs = now
    return dt
  }

  public resume(): void {
    if (!this.isPaused) return
    this.isPaused = false
    this.lastFrameTimeMs = performance.now()
    this.perfMonitor.resetClock()
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gl.flush()
      const poll = () => {
        if (this.isDisposed) {
          if (sync) gl.deleteSync(sync)
          return
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS)
        if (state === gl.UNSIGNALED) {
          this.timerId = window.setTimeout(poll, 5)
        } else {
          if (sync) gl.deleteSync(sync)
          this.timerId = window.setTimeout(cb, 80)
        }
      }
      this.timerId = window.setTimeout(poll, 5)
    } else {
      this.timerId = window.setTimeout(cb, 100)
    }
  }

  private adaptQualityForFps(fps: number, nowMs: number): void {
    devicePerformanceManager.evaluateWindowFps(fps, nowMs, document.hidden)
  }

  private startLoop(): void {
    const tick = () => {
      if (this.isDisposed) return

      if (!this.isPaused && this.assetStatus !== 'loading') {
        const dt = Math.min(this.consumeFrameDelta(), 0.05)
        this.elapsedTime += dt
        const t = this.elapsedTime

        if (this.ashesIntroActive && this.ashesWorld) {
          // Pace secondary shader/mesh reveals by elapsed time & frame count so the
          // CSS CinematicLoader finishes fading out cleanly and never freezes on cold boot.
          let progStage = 0
          if (this.ashesIntroElapsed > 0.45 && this.ashesRenderedFrames % 2 === 0) {
            progStage = this.ashesIntroElapsed > 1.1 ? 3 : this.ashesIntroElapsed > 0.75 ? 2 : 1
          }
          if (progStage > 0) {
            this.ashesWorld.setProgressiveStage(progStage)
          }
          const frame = this.ashesWorld.update(dt, t)

          this.ashesFog.color.copy(frame.fogColor)
          this.ashesFog.density = frame.fogDensity
          this.scene.background = this.ashesFog.color

          // Modulate Hero studio lights from dark ruined darkness -> warm golden renewal
          this.scene.environmentIntensity = THREE.MathUtils.lerp(0.12, 0.68, frame.awakenGlow)
          if (this.hemiLight) {
            this.hemiLight.intensity = THREE.MathUtils.lerp(0.1, 0.52, frame.awakenGlow)
          }
          if (this.keyLight) {
            this.keyLight.intensity = THREE.MathUtils.lerp(0.22, 1.75, frame.awakenGlow)
          }
          if (this.facialCatchlight) {
            this.facialCatchlight.intensity = THREE.MathUtils.lerp(0.08, 0.72, frame.awakenGlow)
          }
          if (this.rimLight) {
            this.rimLight.intensity = THREE.MathUtils.lerp(0.18, 1.32, frame.awakenGlow)
          }
          if (this.warmFillLight) {
            this.warmFillLight.intensity = THREE.MathUtils.lerp(0.12, 0.92, frame.awakenGlow)
          }
          if (this.coreFireLight) {
            this.coreFireLight.position.copy(frame.phoenixPosition)
            this.coreFireLight.intensity = 0.25 + frame.fireIntensity * 2.1
          }

          // Camera tracking from RisesFromAshesWorld
          this.camera.position.copy(frame.cameraPosition)
          if (Math.abs(this.camera.fov - frame.cameraFov) > 0.05) {
            this.camera.fov = frame.cameraFov
            this.camera.updateProjectionMatrix()
          }
          this.camera.lookAt(frame.cameraLookAt)
          this.camera.updateMatrixWorld()

          // Sync real Phoenix GLB (or procedural fallback) + ONE unified Mode 2 GPU Ash-to-Phoenix system
          const dissolve = frame.ashDissolve
          const showParticles = frame.assemblyVisibility > 0.008 && frame.assemblyHandoff < 0.995
          const meshVisible = dissolve < 0.992

          if (this.gltfGroup) {
            const effectiveScale = frame.phoenixScale * (this.config.gltf.scale || 1)
            this.gltfGroup.visible = meshVisible || showParticles
            this.gltfGroup.position.copy(frame.phoenixPosition)
            this.gltfGroup.quaternion.copy(frame.phoenixQuaternion)
            this.gltfGroup.scale.setScalar(effectiveScale)
            this.gltfGroup.updateMatrixWorld(true)

            if (this.gltfModelRoot) {
              this.gltfModelRoot.visible = meshVisible
            }

            // Noise dissolve with glowing orange-gold ember edge (never an opacity pop!)
            this.gltfBurnUniforms.uDissolve.value = dissolve
            this.gltfBurnUniforms.uDissolveMode.value = 1.0
            this.gltfBurnUniforms.uAwakenGlow.value = 0.25 + frame.awakenGlow * 0.9
            this.gltfBurnUniforms.uEntryEnergy.value = frame.portalLightVeil * 0.65
            this.gltfBurnUniforms.uTime.value = t
            this.gltfBurnUniforms.uFireIntensity.value = frame.fireIntensity
            this.gltfBurnUniforms.uWingEnergy.value = frame.fireIntensity * 0.72

            // Ground rubble anchor in gltfGroup local space so particles stay rooted in the floor rubble
            const groundYOffset =
              -(frame.phoenixPosition.y / Math.max(effectiveScale, 0.1)) - this.gltfBaseOffset.y
            this.particleAssembly?.update(
              t,
              frame.assemblyProgress,
              frame.assemblyVisibility,
              frame.assemblyHandoff,
              2.0,
              groundYOffset
            )

            // Smooth skeletal transition: 'Glide' formation pose -> gentle 'Fly' lift-off -> 'Call' at portal
            if (this.gltfMixer && this.gltfActions.size > 0) {
              const requestedClip = frame.wingClipMode
              const desiredClip = this.gltfActions.has(requestedClip)
                ? requestedClip
                : this.gltfActions.has('Fly')
                  ? 'Fly'
                  : 'Glide'

              if (desiredClip && desiredClip !== this.gltfActiveClip) {
                const nextAction = this.gltfActions.get(desiredClip)
                const prevAction = this.gltfActiveClip
                  ? this.gltfActions.get(this.gltfActiveClip)
                  : null
                if (nextAction) {
                  nextAction.enabled = true
                  nextAction.reset()
                  nextAction.setEffectiveWeight(1)
                  nextAction.play()
                  if (prevAction && prevAction !== nextAction) {
                    prevAction.crossFadeTo(nextAction, 0.72, true)
                  }
                  this.gltfActiveClip = desiredClip
                }
              }

              const activeAction = this.gltfActiveClip
                ? this.gltfActions.get(this.gltfActiveClip)
                : null
              activeAction?.setEffectiveTimeScale(frame.wingBeatRate)
              this.gltfMixer.update(dt)

              if (this.gltfBones?.root && this.gltfModelRoot) {
                const rootOffsetY = this.gltfBones.root.position.y - 0.056
                this.gltfModelRoot.position.set(
                  this.gltfBaseOffset.x,
                  this.gltfBaseOffset.y - rootOffsetY * 0.85,
                  this.gltfBaseOffset.z
                )
                this.particleAssembly?.points.position.copy(this.gltfModelRoot.position)
              }
            }

            if (this.fireEffects && (frame.fireIntensity > 0.005 || this.ashesIntroElapsed > 0.55)) {
              _combinedFireVel.set(0, 0.25, -0.8)
              this.fireEffects.update(
                dt,
                t,
                this.gltfGroup,
                this.camera,
                'hero',
                this.gltfActiveClip,
                dissolve,
                frame.assemblyProgress,
                frame.fireIntensity,
                _combinedFireVel
              )
            }
          } else if (this.proceduralHandle) {
            const g = this.proceduralHandle.group
            g.visible = meshVisible
            g.position.copy(frame.phoenixPosition)
            g.quaternion.copy(frame.phoenixQuaternion)
            g.scale.setScalar(frame.phoenixScale)
            this.proceduralHandle.update({
              time: t,
              wingBeatAmp: 0.72,
              wingBeatSpeed: frame.wingBeatRate * 2.2,
              wingSpread: frame.useWingSpreadClip ? 1.25 : 1.0,
              dissolve,
              solarIntensity: frame.awakenGlow,
            })
          }

          // Keep Ashes Intro on direct ACESFilmicToneMapping + emissive/additive shaders without
          // EffectComposer/UnrealBloomPass so mid-intro Bloom compilation never freezes frames.
          this.renderer.render(this.scene, this.camera)

          this.ashesRenderedFrames++
          this.ashesIntroElapsed += dt
          this.frameCounter++
          const now = performance.now()
          if (now - this.fpsWindowStart > 1000) {
            this.fpsEstimate = Math.round((this.frameCounter * 1000) / (now - this.fpsWindowStart))
            this.frameCounter = 0
            this.fpsWindowStart = now
            this.adaptQualityForFps(this.fpsEstimate, now)

            // Gracefully step down rendering load if real hardware sustains <20 fps after warmup
            // instead of aborting the user's 3D intro unexpectedly.
            if (
              !this.isSoftwareGl &&
              !document.hidden &&
              this.ashesIntroElapsed > 3.5 &&
              this.fpsEstimate > 0 &&
              this.fpsEstimate < 20
            ) {
              this.ashesSlowFpsStreak++
              if (this.ashesSlowFpsStreak >= 3) {
                this.ashesSlowFpsStreak = 0
                this.bloomActive = false
                if (this.qualityTier !== 'performance') {
                  this.applyQualityTier('performance', true)
                }
                if (this.renderer && this.renderer.getPixelRatio() > 1) {
                  this.renderer.setPixelRatio(1)
                }
              }
            } else {
              this.ashesSlowFpsStreak = 0
            }
          }

          if (this.isSoftwareGl) {
            this.afterDraw(tick)
          } else {
            this.rafId = requestAnimationFrame(tick)
          }
          return
        }

        this.computeDesiredComposition()

        const c = this.currentComp
        const dst = this.desiredComp
        const dxCam = dst.cameraPos[0] - c.cameraPos[0]
        const dyCam = dst.cameraPos[1] - c.cameraPos[1]
        const dzCam = dst.cameraPos[2] - c.cameraPos[2]
        const camJumpDistSq = dxCam * dxCam + dyCam * dyCam + dzCam * dzCam

        const lerpRate = this.inJourneyZone
          ? 10.5
          : this.inIntroZone && this.introProgress < 0.995
            ? 7.6
            : 4.6
        const portalNow = Boolean(this.inJourneyZone && this.currentJourneySample?.portalCrossed)
        const portalThresholdFlipped = this.inJourneyZone && portalNow !== this.prevPortalCrossed
        this.prevPortalCrossed = portalNow
        const journeyZoneFlipped = this.inJourneyZone !== this.prevInJourneyZone
        this.prevInJourneyZone = this.inJourneyZone

        let lerpAmt = 1.0 - Math.exp(-dt * lerpRate)
        if (portalThresholdFlipped || journeyZoneFlipped || camJumpDistSq > 576.0) {
          // Hidden behind Phase 4 light veil, Skip Journey exit, or chapter jump >24 units: snap cleanly with zero tunnel bleed
          lerpAmt = 1.0
        } else if (this.inJourneyZone && camJumpDistSq > 100.0) {
          // Medium fast scrub (>10 world units): accelerate convergence smoothly
          lerpAmt = Math.min(1.0, lerpAmt * 2.8)
        }
        for (let i = 0; i < 3; i++) {
          c.phoenixPos[i] = THREE.MathUtils.lerp(c.phoenixPos[i], dst.phoenixPos[i], lerpAmt)
          c.phoenixRot[i] = THREE.MathUtils.lerp(c.phoenixRot[i], dst.phoenixRot[i], lerpAmt)
          c.cameraPos[i] = THREE.MathUtils.lerp(c.cameraPos[i], dst.cameraPos[i], lerpAmt)
          c.cameraLookAt[i] = THREE.MathUtils.lerp(c.cameraLookAt[i], dst.cameraLookAt[i], lerpAmt)
        }
        c.phoenixScale = THREE.MathUtils.lerp(c.phoenixScale, dst.phoenixScale, lerpAmt)
        c.cameraFov = THREE.MathUtils.lerp(c.cameraFov, dst.cameraFov, lerpAmt)
        c.wingBeatAmp = THREE.MathUtils.lerp(c.wingBeatAmp, dst.wingBeatAmp, lerpAmt)
        c.wingBeatSpeed = THREE.MathUtils.lerp(c.wingBeatSpeed, dst.wingBeatSpeed, lerpAmt)
        c.wingSpread = THREE.MathUtils.lerp(c.wingSpread, dst.wingSpread, lerpAmt)
        c.dissolve = THREE.MathUtils.lerp(c.dissolve, dst.dissolve, lerpAmt)
        c.universeBrightness = THREE.MathUtils.lerp(c.universeBrightness, dst.universeBrightness, lerpAmt)
        c.solarIntensity = THREE.MathUtils.lerp(c.solarIntensity, dst.solarIntensity, lerpAmt)
        c.planetOffsetY = THREE.MathUtils.lerp(c.planetOffsetY, dst.planetOffsetY, lerpAmt)
        c.planetIntensity = THREE.MathUtils.lerp(c.planetIntensity, dst.planetIntensity, lerpAmt)
        c.emberIntensity = THREE.MathUtils.lerp(c.emberIntensity, dst.emberIntensity, lerpAmt)
        c.emberGather = THREE.MathUtils.lerp(c.emberGather, dst.emberGather, lerpAmt)

        // Smooth deterministic spline quaternion & seamless Final Expanse -> Hero handoff blend
        const targetPoseBlend = this.inJourneyZone ? 1.0 : 0.0
        this.journeyPoseBlend = journeyZoneFlipped
          ? targetPoseBlend
          : THREE.MathUtils.lerp(
              this.journeyPoseBlend,
              targetPoseBlend,
              1.0 - Math.exp(-dt * (this.inJourneyZone ? 7.5 : 4.2))
            )

        if (this.inJourneyZone && this.currentJourneySample) {
          _qJourneyTarget.set(...this.currentJourneySample.phoenixQuat)
          if (!this.journeyQuatInitialized) {
            this.currentJourneyQuat.copy(_qJourneyTarget)
            this.journeyQuatInitialized = true
            this.journeyPoseBlend = 1.0
          } else {
            this.currentJourneyQuat.slerp(_qJourneyTarget, lerpAmt)
          }
          this.currentCameraRoll = THREE.MathUtils.lerp(
            this.currentCameraRoll,
            this.prefersReducedMotion ? 0 : this.currentJourneySample.cameraRoll,
            lerpAmt
          )
        } else {
          this.currentCameraRoll = THREE.MathUtils.lerp(this.currentCameraRoll, 0, lerpAmt)
        }

        // Update camera first so raycasted 3D cursor flight, Ember Relic projection & nebula use live view-projection
        const prevPtrX = this.lastFlightFrame?.smoothPointerX ?? 0
        const prevPtrY = this.lastFlightFrame?.smoothPointerY ?? 0
        const parallaxScale = this.viewportTier === 'desktop' ? 1.0 : 0.45
        const introCameraLock = this.inIntroZone && this.introProgress < 0.94
        const camDrift = this.prefersReducedMotion ? 0 : introCameraLock ? 0.35 : this.inJourneyZone ? 0.45 : 1
        this.camera.position.set(
          c.cameraPos[0] + prevPtrX * (introCameraLock ? 0.05 : this.inJourneyZone ? 0.16 : 0.14) * parallaxScale + Math.sin(t * 0.28) * 0.08 * camDrift,
          c.cameraPos[1] + prevPtrY * (introCameraLock ? 0.03 : this.inJourneyZone ? 0.10 : 0.08) * parallaxScale + Math.cos(t * 0.22) * 0.05 * camDrift,
          c.cameraPos[2] + Math.sin(t * 0.19) * 0.06 * camDrift
        )
        if (Math.abs(this.camera.fov - c.cameraFov) > 0.04) {
          this.camera.fov = c.cameraFov
          this.camera.updateProjectionMatrix()
        }
        this.camera.lookAt(c.cameraLookAt[0], c.cameraLookAt[1], c.cameraLookAt[2])
        if (Math.abs(this.currentCameraRoll) > 0.0005) {
          this.camera.rotateZ(this.currentCameraRoll)
        }
        this.camera.updateMatrixWorld()

        // Project world-space Ashbound Ember Relics directly from live Three.js camera matrix (zero React re-renders!)
        if (this.onSpatialCardsUpdate) {
          projectSpatialCardsToViewport(
            this.camera,
            this.journeyProgress,
            window.innerWidth,
            Math.max(window.innerHeight, 1),
            this.inJourneyZone,
            this.projectedCardsBuffer,
            t
          )
          this.onSpatialCardsUpdate(
            this.projectedCardsBuffer,
            this.journeyProgress,
            this.inJourneyZone
          )
        }

        // Update 3D World-Space Authoritative crystal.glb Relics with unified orange-gold tunnel light & responsive aspect
        this.emberRelics?.update(
          dt,
          t,
          this.journeyProgress,
          this.inJourneyZone && !portalNow,
          this.smoothShaftLight,
          this.camera.aspect
        )

        // Two distinct, independent Phoenix formations:
        // 1. Homepage (this.inJourneyZone): Pure Particles-to-Phoenix (NO Golden Feather).
        // 2. Phoenix Returns (#rebirth / isRebirthSection & Replay Assembly): Seamless Feather-to-Phoenix transformation.
        const isRebirthSection =
          !this.inJourneyZone &&
          (this.activeSceneId === 'rebirth' ||
            (this.inRebirthZone && this.activeSceneId === 'legacy'))

        const isReplayActive = this.assemblyReplayTimer >= 0
        const replayDuration = 4.2
        if (isReplayActive) {
          this.assemblyReplayTimer += dt
        }
        const replayNorm = isReplayActive
          ? Math.min(1, this.assemblyReplayTimer / replayDuration)
          : 0

        let rebirthFeatherToPhoenix: FeatherToPhoenixTimelineSample | null = null
        let heroPhoenixToFeather: FeatherToPhoenixTimelineSample | null = null
        if (isReplayActive) {
          rebirthFeatherToPhoenix = computeFeatherToPhoenixTimeline(replayNorm)
        } else if (isRebirthSection) {
          rebirthFeatherToPhoenix = computeFeatherToPhoenixTimeline(this.rebirthProgress / 0.92)
        } else if (
          !this.inJourneyZone &&
          ((this.activeSceneId === 'hero' && this.heroExitProgress > 0.05) ||
            (this.activeSceneId === 'universe' &&
              this.featherBridgeIndex === 0 &&
              this.featherProgress > 0.005))
        ) {
          const heroMorphNorm = THREE.MathUtils.clamp(
            Math.max(0, (this.heroExitProgress - 0.05) / 0.95) * 0.56 +
              (this.featherBridgeIndex === 0 ? this.featherProgress * 0.44 : 0),
            0,
            1
          )
          if (heroMorphNorm > 0.005) {
            heroPhoenixToFeather = computePhoenixToFeatherTimeline(heroMorphNorm)
          }
        }

        const activeMorphTimeline = rebirthFeatherToPhoenix ?? heroPhoenixToFeather
        const allowFeatherBridge =
          !this.inJourneyZone &&
          !isRebirthSection &&
          !isReplayActive &&
          !heroPhoenixToFeather &&
          this.activeSceneId !== 'hero'

        const featherSample = activeMorphTimeline
          ? this.goldenFeather?.updateInFeatherToPhoenixMode(
              t,
              this.camera,
              activeMorphTimeline,
              heroPhoenixToFeather ? 0 : 3,
              this.prefersReducedMotion
            )
          : this.goldenFeather?.update(
              t,
              this.camera,
              allowFeatherBridge ? this.featherProgress : 0,
              this.featherBridgeIndex,
              this.prefersReducedMotion
            )

        // 1. Advance 3D Raycast-Driven Phoenix Flight Controller (restored original choreography)
        const journeySecondaryWeight =
          this.inJourneyZone && this.currentJourneySample
            ? this.currentJourneySample.cursorSecondaryWeight
            : 0
        const flight = this.flightController.update(
          dt,
          t,
          this.camera,
          this.activeSceneId,
          this.heroExitProgress,
          c.phoenixPos,
          c.dissolve < 0.96 && !introCameraLock,
          journeySecondaryWeight
        )
        this.lastFlightFrame = flight

        // Compute true live 3D world position of the soaring Phoenix (restored natural buoyancy)
        const hoverAmp = this.prefersReducedMotion ? 0.012 : 0.056
        const hoverBob = Math.sin(t * 1.55) * hoverAmp
        const ambientBank = Math.sin(t * 0.85) * (this.prefersReducedMotion ? 0.008 : 0.030)
        const glideDriftX =
          Math.cos(t * 0.62) * (this.prefersReducedMotion ? 0.0 : 0.04 * (1.0 - flight.flightThrust * 0.65))

        _phoenixWorldPos.set(
          c.phoenixPos[0] + glideDriftX + flight.posOffset.x,
          c.phoenixPos[1] + hoverBob + flight.posOffset.y,
          c.phoenixPos[2] + flight.posOffset.z
        )

        // Compute real 3D world velocity along spline for organic ribbon & spark trajectory tracking
        if (this.hasPrevPhoenixPos && dt > 0.0005) {
          _phoenixWorldVel
            .subVectors(_phoenixWorldPos, _prevPhoenixWorldPos)
            .divideScalar(dt)
          const velMag = _phoenixWorldVel.length()
          if (velMag > 28) {
            // Reset jump spikes cleanly during skip/chapter jumps
            _phoenixWorldVel.set(0, 0, 0)
          }
        } else {
          _phoenixWorldVel.set(0, 0, 0)
          this.hasPrevPhoenixPos = true
        }
        _prevPhoenixWorldPos.copy(_phoenixWorldPos)

        // Update Multidimensional 3-Layer Parallax Orange, Amber & Gold Phoenix Tunnel + Golden Opening
        let targetShaftLight = 0
        const sample = this.inJourneyZone ? this.currentJourneySample : null
        const finalLightProg = sample ? sample.finalLightProgress : 0
        const tunnelSpeedFac = sample ? sample.tunnelSpeedFactor : 1
        const tunnelExitFade = sample ? sample.tunnelExitFade : 0
        const tunnelExitStretch = sample ? sample.tunnelExitStretch : 0
        const exitLightVeil = sample ? sample.exitLightVeil : 0
        const heroEnvBlend = sample ? sample.heroEnvironmentBlend : 1.0

        if (this.realms && sample) {
          const realmLight = this.realms.update(
            t,
            sample.realmWeights,
            this.inJourneyZone,
            _phoenixWorldPos,
            this.journeyProgress,
            finalLightProg,
            tunnelSpeedFac,
            this.camera,
            tunnelExitFade,
            tunnelExitStretch
          )
          targetShaftLight = realmLight.shaftIntensity
          if (this.shaftRimLight && targetShaftLight > 0.01) {
            this.shaftRimLight.position.set(
              _phoenixWorldPos.x + realmLight.shaftDirection.x * 12.0,
              _phoenixWorldPos.y + realmLight.shaftDirection.y * 12.0,
              _phoenixWorldPos.z + realmLight.shaftDirection.z * 12.0
            )
          }
        } else if (this.realms) {
          this.realms.group.visible = false
        }

        // Smooth, controlled warm orange-amber frontal & rim illumination (preserves feather detail!)
        this.smoothShaftLight = THREE.MathUtils.lerp(
          this.smoothShaftLight,
          targetShaftLight,
          1.0 - Math.exp(-dt * 4.5)
        )
        if (this.shaftRimLight) {
          this.shaftRimLight.intensity = Math.min(
            1.75,
            this.smoothShaftLight * 1.22 + finalLightProg * tunnelExitFade * 0.62
          )
        }
        if (this.hemiLight) {
          this.hemiLight.color.lerpColors(_tunnelHemiColor, _heroHemiColor, heroEnvBlend)
        }
        // Controlled exposure swell during Phase 4 atmospheric transition — NEVER clips Phoenix to flat white!
        this.renderer.toneMappingExposure = 1.08 + exitLightVeil * 0.14

        // 2. Advance Interactive Cosmic Nebula Fluid Distortion (cursor wake + independent Phoenix flight wake)
        const effectiveFlightSpeed = this.inJourneyZone
          ? Math.max(flight.speed, _phoenixWorldVel.length() * 0.28)
          : flight.speed
        const cosmic = this.cosmicDistortion.update(
          dt,
          this.camera,
          this.activeSceneId,
          c.dissolve < 0.96 ? _phoenixWorldPos : undefined,
          effectiveFlightSpeed
        )

        // Project live soaring Phoenix into NDC so cosmic nebula scatters dynamic fire light around its path
        _projPos.copy(_phoenixWorldPos).project(this.camera)
        this.skyMat.uniforms.uPhoenixScreenPos.value.set(_projPos.x, _projPos.y)
        this.skyMat.uniforms.uTime.value = t
        this.skyMat.uniforms.uMouse.value.set(flight.smoothPointerX, flight.smoothPointerY)
        this.skyMat.uniforms.uScroll.value = this.inJourneyZone ? this.journeyProgress : this.scrollProgress
        this.skyMat.uniforms.uUniverseBrightness.value = c.universeBrightness
        this.skyMat.uniforms.uSolarIntensity.value = c.solarIntensity
        this.skyMat.uniforms.uPlanetOffsetY.value = c.planetOffsetY
        const tunnelHorizonFade =
          this.inJourneyZone && sample
            ? Math.max(
                heroEnvBlend,
                1 -
                  THREE.MathUtils.clamp(
                    (sample.realmWeights.formation * 0.95 +
                      sample.realmWeights.emberCorridor +
                      sample.realmWeights.spatialPassage +
                      finalLightProg * tunnelExitFade) *
                      1.35,
                    0,
                    1
                  )
              )
            : 1.0
        this.skyMat.uniforms.uPlanetIntensity.value = c.planetIntensity * tunnelHorizonFade
        this.skyMat.uniforms.uDistortIntensity.value = cosmic.sectionIntensity
        this.skyMat.uniforms.uMaxDistortStrength.value = cosmic.maxDistortStrength
        // 0.0 (Obsidian, Charcoal & Burnt Orange) inside Phoenix tunnel -> 1.0 (Midnight Forest) emerging into Hero!
        this.skyMat.uniforms.uForestAtmosphere.value = heroEnvBlend
        this.skyMat.uniforms.uGoldenExpanse.value =
          this.inJourneyZone && sample
            ? Math.max(sample.realmWeights.finalExpanse * (1 - heroEnvBlend * 0.65), finalLightProg * tunnelExitFade * 0.72)
            : 0.0
        this.skyMat.uniforms.uSpatialPassage.value =
          this.inJourneyZone && sample ? sample.realmWeights.spatialPassage * tunnelExitFade : 0.0

        // Combine spline flight velocity (during scroll journey) + cursor flight velocity (in Hero)
        if (this.inJourneyZone) {
          _combinedFireVel.copy(_phoenixWorldVel).multiplyScalar(0.32).addScaledVector(flight.velocity, 0.4)
        } else {
          _combinedFireVel.copy(flight.velocity)
        }

        // Update reactive cosmic particle layers (Stars, 3D Cosmic Dust & Swirl Energy Particles)
        this.starMat.uniforms.uTime.value = t
        this.starMat.uniforms.uScroll.value = this.scrollProgress
        this.starMat.uniforms.uBrightness.value = c.universeBrightness
        this.starMat.uniforms.uCursorWorld.value.copy(cosmic.cursorWorld)
        this.starMat.uniforms.uCursorVel.value.copy(cosmic.cursorWorldVel)
        this.starMat.uniforms.uCursorEnergy.value = cosmic.energy

        this.dustMat.uniforms.uTime.value = t
        this.dustMat.uniforms.uScroll.value = this.scrollProgress
        this.dustMat.uniforms.uBrightness.value = c.universeBrightness
        this.dustMat.uniforms.uCursorWorld.value.copy(cosmic.cursorWorld)
        this.dustMat.uniforms.uCursorVel.value.copy(cosmic.cursorWorldVel)
        this.dustMat.uniforms.uCursorEnergy.value = cosmic.energy
        this.dustMat.uniforms.uPhoenixWorld.value.copy(_phoenixWorldPos)
        this.dustMat.uniforms.uPhoenixVel.value.copy(_combinedFireVel)

        this.reactiveMat.uniforms.uTime.value = t
        this.reactiveMat.uniforms.uBrightness.value = c.universeBrightness
        this.reactiveMat.uniforms.uCursorWorld.value.copy(cosmic.cursorWorld)
        this.reactiveMat.uniforms.uCursorVel.value.copy(cosmic.cursorWorldVel)
        this.reactiveMat.uniforms.uCursorEnergy.value = cosmic.energy
        this.reactiveMat.uniforms.uPhoenixWorld.value.copy(_phoenixWorldPos)
        this.reactiveMat.uniforms.uPhoenixVel.value.copy(_combinedFireVel)

        this.emberMat.uniforms.uTime.value = t
        this.emberMat.uniforms.uEmberIntensity.value =
          c.emberIntensity + flight.flightThrust * 0.28 + cosmic.energy * 0.12
        this.emberMat.uniforms.uGatherFactor.value = c.emberGather
        this.emberMat.uniforms.uOrigin.value.copy(_phoenixWorldPos)

        // Compute smooth Hero Euler target quaternion so exiting Final Expanse -> Hero NEVER snaps!
        _eHeroTarget.set(
          c.phoenixRot[0] + flight.bodyPitch,
          c.phoenixRot[1] + flight.bodyYaw,
          c.phoenixRot[2] + ambientBank + flight.bodyBankRoll,
          'XYZ'
        )
        _qHeroTarget.setFromEuler(_eHeroTarget)

        if (this.proceduralHandle) {
          const g = this.proceduralHandle.group
          g.position.copy(_phoenixWorldPos)
          if (this.journeyPoseBlend > 0.005) {
            _eJourneyTilt.set(flight.bodyPitch * 0.45, flight.bodyYaw * 0.45, ambientBank + flight.bodyBankRoll * 0.45)
            _qJourneyTilt.setFromEuler(_eJourneyTilt)
            g.quaternion.copy(this.currentJourneyQuat).multiply(_qJourneyTilt).normalize()
            if (this.journeyPoseBlend < 0.995) {
              g.quaternion.slerp(_qHeroTarget, 1.0 - this.journeyPoseBlend)
            }
          } else {
            g.quaternion.copy(_qHeroTarget)
          }
          g.scale.setScalar(c.phoenixScale)
          this.proceduralHandle.update({
            time: t,
            wingBeatAmp: c.wingBeatAmp + flight.flightThrust * 0.16,
            wingBeatSpeed: c.wingBeatSpeed + flight.wingBeatBoost * 2.2,
            wingSpread: c.wingSpread,
            dissolve: c.dissolve,
            solarIntensity: c.solarIntensity,
          })
          this.skyMat.uniforms.uFireScatter.value = (1.0 - c.dissolve) * 0.72
        } else if (this.gltfGroup) {
          // True 3D flight position + spline quaternion orientation + seamless Hero slerp handoff
          this.gltfGroup.position.copy(_phoenixWorldPos)
          if (this.journeyPoseBlend > 0.005) {
            _eJourneyTilt.set(
              flight.bodyPitch * 0.42,
              flight.bodyYaw * 0.42,
              ambientBank + flight.bodyBankRoll * 0.42
            )
            _qJourneyTilt.setFromEuler(_eJourneyTilt)
            this.gltfGroup.quaternion
              .copy(this.currentJourneyQuat)
              .multiply(_qJourneyTilt)
              .normalize()
            if (this.journeyPoseBlend < 0.995) {
              this.gltfGroup.quaternion.slerp(_qHeroTarget, 1.0 - this.journeyPoseBlend)
            }
          } else {
            this.gltfGroup.quaternion.copy(_qHeroTarget)
          }
          const effectiveScale = c.phoenixScale * (this.config.gltf.scale || 1)
          this.gltfGroup.scale.setScalar(effectiveScale)

          // Two independent Phoenix transformation systems:
          // - Homepage (this.inJourneyZone): Mode 0 (Particles-to-Phoenix, featherMode = 0.0)
          // - Phoenix Returns (#rebirth & Replay Assembly): Mode 1 (Feather-to-Phoenix, featherMode = 1.0)
          let effectiveDissolve = c.dissolve
          let dissolveMode = 0.0
          let awakenGlow = 1.0
          let entryEnergy = 0.0
          let assemblyProgress = 1.0
          let assemblyVisibility = 0.0
          let assemblyHandoff = 1.0
          let featherMode = 0.0
          let portalIntensity = 0.0
          let portalPhase = 0.0

          if (this.inJourneyZone) {
            const p = this.journeyProgress
            featherMode = 0.0
            // Homepage Opening (Chapters I–II, p in [0.00, 0.315]):
            // Pure Particles-to-Phoenix transformation (`evaluatePhoenixReturnsFormation`, featherMode = 0.0).
            if (p < 0.32) {
              const formation = evaluatePhoenixReturnsFormation(p / 0.30)
              assemblyProgress = formation.assemblyProgress
              assemblyHandoff = formation.assemblyHandoff
              assemblyVisibility = formation.assemblyVisibility
              effectiveDissolve = formation.effectiveDissolve
              dissolveMode = formation.dissolveMode
            } else {
              assemblyProgress = 1.0
              assemblyVisibility = 0.0
              assemblyHandoff = 1.0
              effectiveDissolve = 0.0
              dissolveMode = p < 0.42 ? 1.0 : 0.0
            }

            // Awakening ignition (0.24..0.36) + controlled warm orange/gold rim highlights (Phase 2–3)
            const wakeGlow = THREE.MathUtils.smoothstep(p, 0.22, 0.36) * 0.85
            const lightApproachGlow =
              THREE.MathUtils.smoothstep(p, 0.80, 0.93) *
              (1.0 - THREE.MathUtils.smoothstep(p, 0.94, 0.985)) *
              0.28
            awakenGlow = Math.min(
              0.88,
              wakeGlow * (1.0 - THREE.MathUtils.smoothstep(p, 0.40, 0.55) * 0.35) + lightApproachGlow
            )
            entryEnergy =
              THREE.MathUtils.smoothstep(p, 0.84, 0.932) *
              (1.0 - THREE.MathUtils.smoothstep(p, 0.94, 0.985)) *
              0.22

            if (p >= 0.31 && p < 0.48 && !this.introAwakenBurstFired) {
              this.introAwakenBurstFired = true
              this.fireEffects?.triggerTakeoffBurst(0.96)
            } else if (p < 0.22 && this.introAwakenBurstFired) {
              this.introAwakenBurstFired = false
            }
          } else if (this.inIntroZone && this.introProgress < 0.995) {
            const p = this.introProgress
            featherMode = 0.0
            assemblyProgress = 0.04 + THREE.MathUtils.smoothstep(p, 0.0, 0.42) * 0.96
            assemblyHandoff = THREE.MathUtils.smoothstep(p, 0.34, 0.54)
            assemblyVisibility = 1.0 - THREE.MathUtils.smoothstep(p, 0.48, 0.58)
            dissolveMode = 1.0

            const emergeDissolve = 1.0 - THREE.MathUtils.smoothstep(p, 0.28, 0.46)
            const portalCrossFade =
              THREE.MathUtils.smoothstep(p, 0.825, 0.885) *
              (1.0 - THREE.MathUtils.smoothstep(p, 0.89, 0.945))
            effectiveDissolve = Math.max(emergeDissolve, portalCrossFade)

            awakenGlow = THREE.MathUtils.smoothstep(p, 0.4, 0.58) * 1.15
            if (p >= 0.46 && p < 0.64 && !this.introAwakenBurstFired) {
              this.introAwakenBurstFired = true
              this.fireEffects?.triggerTakeoffBurst(0.92)
            }

            entryEnergy =
              THREE.MathUtils.smoothstep(p, 0.72, 0.86) *
              (1.0 - THREE.MathUtils.smoothstep(p, 0.89, 0.96))
            portalPhase = THREE.MathUtils.clamp((p - 0.7) / 0.29, 0, 1)
            portalIntensity =
              THREE.MathUtils.smoothstep(p, 0.71, 0.855) *
              (1.0 - THREE.MathUtils.smoothstep(p, 0.885, 0.99))
          } else if (activeMorphTimeline) {
            // Mode 1: Both Hero Phoenix -> Golden Feather disintegration AND #rebirth Feather -> Phoenix assembly
            featherMode = 1.0
            assemblyProgress = activeMorphTimeline.particleFlowProgress
            assemblyHandoff = activeMorphTimeline.particleHandoff
            assemblyVisibility = activeMorphTimeline.particleVisibility
            dissolveMode = heroPhoenixToFeather ? 0.0 : 2.0
            effectiveDissolve = activeMorphTimeline.phoenixMeshDissolve
            awakenGlow = heroPhoenixToFeather
              ? Math.max(0.28, 1.0 - activeMorphTimeline.progress * 0.6) + activeMorphTimeline.goldenRimLight * 0.45
              : 0.35 + activeMorphTimeline.goldenRimLight * 0.85

            if (this.goldenFeather && this.particleAssembly) {
              this.particleAssembly.syncFeatherTransform(
                this.goldenFeather.getFeatherPivotMatrixWorld(),
                this.goldenFeather.getFeatherWorldMomentum(_featherWorldMomentum)
              )
            }

            if (isReplayActive) {
              if (replayNorm >= 0.68 && !this.assemblyReplayBurstFired) {
                this.assemblyReplayBurstFired = true
                this.fireEffects?.triggerTakeoffBurst(1.08)
              }
              if (this.assemblyReplayTimer >= replayDuration) {
                this.assemblyReplayTimer = -1
              }
            }
          }

          if (allowFeatherBridge && featherSample && featherSample.active) {
            const featherFocusDissolve = THREE.MathUtils.smoothstep(featherSample.opacity, 0.05, 0.28)
            effectiveDissolve = Math.max(effectiveDissolve, featherFocusDissolve)
          }

          const meshVisible = effectiveDissolve < 0.985
          const particlesVisible = assemblyVisibility > 0.008 && assemblyHandoff < 0.995
          const groupVisible = meshVisible || particlesVisible

          this.gltfGroup.visible = groupVisible
          if (this.gltfModelRoot) {
            this.gltfModelRoot.visible = meshVisible
          }
          this.gltfBurnUniforms.uDissolve.value = effectiveDissolve
          this.gltfBurnUniforms.uDissolveMode.value = dissolveMode
          this.gltfBurnUniforms.uAwakenGlow.value = awakenGlow
          this.gltfBurnUniforms.uEntryEnergy.value = entryEnergy
          this.gltfBurnUniforms.uTime.value = t

          if (particlesVisible) {
            this.particleAssembly?.update(
              t,
              assemblyProgress,
              assemblyVisibility,
              assemblyHandoff,
              featherMode
            )
          } else if (this.particleAssembly) {
            this.particleAssembly.points.visible = false
          }
          if (portalIntensity > 0.01) {
            this.portalTunnel?.update(t, portalIntensity, portalPhase)
          } else if (this.portalTunnel) {
            this.portalTunnel.mesh.visible = false
          }

          if (meshVisible) {
            this.syncGltfAnimation(dt, t, c)
          }

          if (this.fireEffects) {
            const journeyThrustBoost =
              this.inJourneyZone && this.currentJourneySample
                ? this.currentJourneySample.speedNorm * 0.55
                : 0
            const fireState = this.fireEffects.update(
              dt,
              t,
              this.gltfGroup,
              this.camera,
              this.activeSceneId,
              this.gltfActiveClip,
              effectiveDissolve,
              this.inIntroZone ? this.introProgress : this.rebirthProgress,
              Math.min(1.0, flight.flightThrust + entryEnergy * 0.65 + journeyThrustBoost),
              _combinedFireVel
            )
            this.lastFireState = fireState
            const introFireScale =
              this.inIntroZone && this.introProgress < 0.94
                ? 0.2 + THREE.MathUtils.smoothstep(this.introProgress, 0.38, 0.62) * 0.85 + entryEnergy * 0.55
                : 1.0
            this.gltfBurnUniforms.uFireIntensity.value = fireState.fireIntensity * introFireScale
            this.gltfBurnUniforms.uWingEnergy.value = fireState.wingEnergy + entryEnergy * 0.45
            this.skyMat.uniforms.uFireScatter.value = meshVisible
              ? fireState.fireIntensity * introFireScale * (1.0 - effectiveDissolve) * 0.92 + portalIntensity * 0.6
              : particlesVisible
                ? 0.52 * assemblyVisibility
                : 0.15 + portalIntensity * 0.75

            if (this.warmFillLight) {
              this.warmFillLight.intensity =
                1.05 + fireState.fireIntensity * 0.6 + fireState.takeoffBurst * 0.85 + entryEnergy * 1.15
            }
            if (this.coreFireLight) {
              if (this.gltfBones?.chest) {
                this.gltfBones.chest.getWorldPosition(this.tmpChestWorld)
                this.coreFireLight.position.set(
                  this.tmpChestWorld.x,
                  this.tmpChestWorld.y - 0.12,
                  this.tmpChestWorld.z + 0.95
                )
              }
              const flicker = 0.9 + 0.1 * Math.sin(t * 10.4)
              this.coreFireLight.intensity = meshVisible
                ? (1.35 + fireState.fireIntensity * 1.45 + fireState.takeoffBurst * 1.65 + entryEnergy * 2.2) *
                  flicker *
                  (1.0 - effectiveDissolve)
                : particlesVisible
                  ? 1.9 * assemblyVisibility
                  : portalIntensity * 2.8
            }

            if (this.onAudioTelemetry) {
              const af = this.audioTelemetryFrame
              af.fireIntensity = fireState.fireIntensity * introFireScale + portalIntensity * 0.5
              af.wingEnergy = fireState.wingEnergy
              af.wingBeatTrigger = this.inIntroZone && this.introProgress < 0.44 ? 0 : fireState.wingBeatTrigger
              af.ignitionTrigger = fireState.ignitionTrigger
              af.sceneId = this.activeSceneId
              af.activeClip = this.gltfActiveClip
              af.isVisible = meshVisible || particlesVisible || portalIntensity > 0.05
              af.introProgress = this.introProgress
              af.inIntroZone = this.inIntroZone
              af.journeyProgress = this.journeyProgress
              af.inJourneyZone = this.inJourneyZone
              af.speedNorm = sample?.speedNorm ?? 0.35
              af.tunnelSpeedFactor = sample?.tunnelSpeedFactor ?? 1.0
              af.cameraRoll = this.currentCameraRoll
              af.finalLightProgress = sample?.finalLightProgress ?? 0
              af.featherProgress = this.featherProgress
              af.featherPhase = featherSample?.phase ?? 'idle'
              this.onAudioTelemetry(af)
            }
          }
          this.scrollVelocity *= Math.exp(-dt * 8.0)
        } else if (this.mediaMesh && this.mediaMat) {
          this.mediaMesh.position.set(c.phoenixPos[0], c.phoenixPos[1], c.phoenixPos[2])
          this.mediaMesh.scale.setScalar(c.phoenixScale)
          this.mediaMesh.visible = c.dissolve < 0.985
          this.mediaMat.uniforms.uDissolve.value = c.dissolve
          this.mediaMat.uniforms.uTime.value = t

          if (this.videoEl && this.videoEl.duration > 0) {
            const desired = this.scrollProgress * (this.videoEl.duration - 0.05)
            if (Math.abs(this.videoEl.currentTime - desired) > 0.03) {
              this.videoEl.currentTime = desired
            }
          } else if (this.config.mode === 'sequence') {
            const start = this.config.sequence.startIndex || 1
            const count = Math.max(this.config.sequence.frameCount, 1)
            const targetFrame = start + Math.round(this.scrollProgress * (count - 1))
            if (targetFrame !== this.lastSequenceFrame) {
              this.lastSequenceFrame = targetFrame
              this.preloadSequenceWindow(targetFrame)
              const tex = this.sequenceCache.get(targetFrame)
              if (tex) {
                this.mediaMat.uniforms.uMap.value = tex
              }
            }
          }
        }

        const needsBloom =
          this.bloomActive &&
          Boolean(
            this.gltfGroup?.visible ||
              this.mediaMesh?.visible ||
              (featherSample && featherSample.active)
          )

        const composer = needsBloom ? this.ensureComposer() : null
        if (composer) {
          try {
            composer.render()
          } catch (err) {
            console.warn('[PhoenixEngine] Composer render failed, falling back to direct pass:', err)
            this.bloomActive = false
            this.renderer.render(this.scene, this.camera)
          }
        } else {
          this.renderer.render(this.scene, this.camera)
        }

        this.frameCounter++
        const now = performance.now()
        const perfSnapshot = this.perfMonitor.recordFrame(
          now,
          this.qualityTier,
          this.renderer.getPixelRatio(),
          this.bloomActive,
          this.renderer.info.render.calls,
          this.renderer.info.render.triangles,
          flight.state,
          flight.speed
        )
        devicePerformanceManager.recordFrameTime(perfSnapshot.frameTimeMs)
        const inCriticalTransition = Boolean(
          this.ashesIntroActive ||
            featherSample?.active ||
            (this.inIntroZone && this.introProgress > 0.05 && this.introProgress < 0.96)
        )
        devicePerformanceManager.setTransitionLock(inCriticalTransition, now)

        if (now - this.fpsWindowStart > 1000) {
          this.fpsEstimate = Math.round((this.frameCounter * 1000) / (now - this.fpsWindowStart))
          this.frameCounter = 0
          this.fpsWindowStart = now
          this.adaptQualityForFps(this.fpsEstimate, now)
        }
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick)
      } else {
        this.rafId = requestAnimationFrame(tick)
      }
    }

    this.rafId = requestAnimationFrame(tick)
  }

  private emitDiagnostics(): void {
    const telemetry = devicePerformanceManager.getTelemetry()
    this.onDiagnostics?.({
      mode: this.config.mode,
      webglAvailable: true,
      isMobile: this.isMobile,
      viewportTier: this.viewportTier,
      qualityTier: this.qualityTier,
      qualityPreference: telemetry.preference,
      fpsEstimate: this.fpsEstimate,
      avgFrameTimeMs: this.perfMonitor.snapshot.avgFrameTimeMs,
      onePercentLowFps: telemetry.onePercentLowFps,
      assetStatus: this.assetStatus,
      activeScene: this.activeSceneId,
      activeModelUrl: this.activeModelUrl,
      assemblyParticles: this.particleAssembly?.getParticleCount() ?? 0,
    })
  }

  public dispose(): void {
    this.isDisposed = true
    this.unsubscribePerfManager?.()
    this.unsubscribePerfManager = null
    cancelAnimationFrame(this.rafId)
    window.clearTimeout(this.timerId)
    window.clearTimeout(this.resizeDebounceId)
    if (this.deferredEnvTimer !== null) {
      window.clearTimeout(this.deferredEnvTimer)
      this.deferredEnvTimer = null
    }
    if (this.deferredFeatherTimer !== null) {
      window.clearTimeout(this.deferredFeatherTimer)
      this.deferredFeatherTimer = null
    }
    window.removeEventListener('resize', this.handleResize)
    window.removeEventListener('orientationchange', this.handleResize)
    document.removeEventListener('visibilitychange', this.handleVisibilityChange)
    this.resizeObserver?.disconnect()
    this.resizeObserver = null
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost)

    this.ashesWorld?.dispose()
    this.ashesWorld = null
    this.perfMonitor.dispose()
    this.cosmicDistortion.dispose()
    this.flightController.dispose()
    this.particleAssembly?.dispose()
    this.portalTunnel?.dispose()
    this.realms?.dispose()
    this.emberRelics?.dispose()
    this.goldenFeather?.dispose()
    this.anatomyHandle?.dispose()
    this.proceduralHandle?.dispose()
    if (this.gltfModelRoot) {
      this.gltfModelRoot.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh
          m.geometry?.dispose()
          const mats = Array.isArray(m.material) ? m.material : [m.material]
          mats.forEach((mat) => {
            if (mat && 'dispose' in mat) {
              const std = mat as THREE.MeshStandardMaterial
              std.map?.dispose()
              std.normalMap?.dispose()
              std.roughnessMap?.dispose()
              std.metalnessMap?.dispose()
              std.emissiveMap?.dispose()
              std.dispose()
            }
          })
        }
      })
    }
    this.gltfMixer?.stopAllAction()
    this.fireEffects?.dispose()
    this.envRenderTarget?.dispose()
    this.skyGeo?.dispose()
    this.skyMat?.dispose()
    this.starGeo?.dispose()
    this.starMat?.dispose()
    this.dustGeo?.dispose()
    this.dustMat?.dispose()
    this.reactiveGeo?.dispose()
    this.reactiveMat?.dispose()
    this.emberGeo?.dispose()
    this.emberMat?.dispose()
    this.mediaGeo?.dispose()
    this.mediaMat?.dispose()
    this.videoTex?.dispose()
    this.sequenceCache.forEach((tex) => tex.dispose())
    this.bloomPass?.dispose()
    this.composer?.dispose()
    this.renderer?.dispose()

    if (import.meta.env.DEV) {
      delete (window as unknown as { __MOKSHA_PHOENIX__?: PhoenixEngine }).__MOKSHA_PHOENIX__
    }
  }
}
