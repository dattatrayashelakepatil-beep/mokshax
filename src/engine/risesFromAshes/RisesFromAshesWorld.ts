import * as THREE from 'three'
import {
  ASHES_CHECKPOINT_STORAGE_KEY,
  CRYSTAL_LANDMARKS,
  TUNNEL_CONSTANTS,
  clamp01,
  computeChaseCameraTarget,
  computeTunnelSplineProgress,
  constrainToTunnelCylinder,
  createCheckpointFlightKinematics,
  createInitialPhoenixFlightKinematics,
  distance3D,
  evaluateOpeningCameraCurve,
  evaluateScrollIntroStage,
  findNearbyUndiscoveredCrystal,
  findNearestUndiscoveredCrystalGlobal,
  isTunnelUnlocked,
  lerp,
  sampleTunnelWaypoint,
  smoothstep,
  stepFreeFlightKinematics,
  type CrystalLandmarkDef,
  type FlightInputState,
  type PhoenixFlightKinematics,
  type RisesFromAshesState,
} from './risesFromAshesLogic'
import { RuinedCityEnvironment } from './RuinedCityEnvironment'
import { CrystalLandmarks } from './CrystalLandmarks'
import { TunnelAndPortal } from './TunnelAndPortal'

export interface RisesFromAshesSnapshot {
  state: RisesFromAshesState
  paused: boolean
  scrollProgress: number
  discoveredIds: string[]
  discoveredCount: number
  totalCrystals: number
  nearbyCrystalId: string | null
  activeReveal: {
    id: string
    celebrityName: string
    theme: string
    index: number
  } | null
  tunnelUnlocked: boolean
  tunnelProgress: number
  autopilotActive: boolean
  checkpointReached: boolean
  checkpointToastVisible: boolean
  controlsCardVisible: boolean
  nearestCrystalHintAngle: number | null
  portalLightVeil: number
  phoenixPosition: [number, number, number]
  phoenixSpeed: number
}

export interface RisesFromAshesFrameOutput {
  state: RisesFromAshesState
  phoenixPosition: THREE.Vector3
  phoenixQuaternion: THREE.Quaternion
  phoenixScale: number
  phoenixOpacity: number
  ashDissolve: number
  assemblyProgress: number
  assemblyHandoff: number
  assemblyVisibility: number
  wingClipMode: 'Glide' | 'Call' | 'Fly'
  useWingSpreadClip: boolean
  wingBeatRate: number
  fireIntensity: number
  cameraPosition: THREE.Vector3
  cameraLookAt: THREE.Vector3
  cameraFov: number
  awakenGlow: number
  fogDensity: number
  fogColor: THREE.Color
  portalLightVeil: number
}

export interface RisesFromAshesCallbacks {
  startAtCheckpoint?: boolean
  isSoftwareGl?: boolean
  isMobileQuality?: boolean
  onSnapshot?: (snapshot: RisesFromAshesSnapshot) => void
  onCrystalDiscovered?: (crystal: CrystalLandmarkDef, discoveredCount: number) => void
  onAllDiscovered?: () => void
  onCheckpointReached?: () => void
  onPortalComplete?: () => void
}

export class RisesFromAshesWorld {
  public readonly root = new THREE.Group()

  private readonly city: RuinedCityEnvironment
  private readonly crystals: CrystalLandmarks
  private readonly sharedCrystalLight: THREE.PointLight
  private readonly sharedPortalLight: THREE.PointLight
  private tunnel: TunnelAndPortal | null = null
  private disposed = false
  private tunnelMountTimer: number | null = null
  private readonly callbacks: RisesFromAshesCallbacks
  private readonly debugCollisionsEnabled: boolean
  private debugPhoenixSphere: THREE.LineSegments | null = null
  private readonly debugGeos: THREE.BufferGeometry[] = []
  private readonly debugMats: THREE.Material[] = []
  private lastLoggedCollisionId: string | null = null

  private state: RisesFromAshesState = 'INTRO_DARKNESS'
  private paused = false
  private visibilityAwayStartedAt = 0
  private visibilityAwayArmed = false
  private scrollTarget = 0
  private scrollSmooth = 0
  private kinematics: PhoenixFlightKinematics = createInitialPhoenixFlightKinematics()
  private readonly discoveredIds = new Set<string>()
  private nearbyCrystal: CrystalLandmarkDef | null = null
  private activeReveal: CrystalLandmarkDef | null = null
  private revealTimer = 0
  private allDiscoveredBannerTimer = 0
  private checkpointReached = false
  private checkpointToastTimer = 0
  private controlsCardVisible = false
  private hasMovedInFlight = false
  private secondsSinceLastDiscovery = 0
  private nearestCrystalHintAngle: number | null = null
  private boundaryProximity = 0

  // Smooth velocity-matched autopilot curve state (latched strictly at geometric t >= 0.5)
  private autopilotBlend = 0
  private autopilotT = 0.5
  private readonly autopilotStartPos = new THREE.Vector3()
  private readonly autopilotStartVel = new THREE.Vector3()
  private tunnelProgress = 0
  private portalProgress = 0
  private portalLightVeil = 0
  private introCompletedNotified = false

  private readonly input: FlightInputState = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    ascend: false,
    descend: false,
    interactPressed: false,
  }

  private readonly touchInput = {
    thrust: 0,
    brake: 0,
    turn: 0,
    ascend: false,
    descend: false,
  }

  private readonly combinedInput: FlightInputState = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    ascend: false,
    descend: false,
    interactPressed: false,
    analogThrust: 0,
    analogBrake: 0,
    analogTurn: 0,
  }

  // Reusable zero-allocation math scratch objects
  private readonly camPos = new THREE.Vector3(0, 5.6, 32.0)
  private readonly camLook = new THREE.Vector3(0, 3.4, 4.5)
  private readonly desiredCamPos = new THREE.Vector3()
  private readonly desiredCamLook = new THREE.Vector3()
  private readonly phoenixPos = new THREE.Vector3(0, 8.8, 5.4)
  private readonly phoenixQuat = new THREE.Quaternion()
  private readonly basisMat = new THREE.Matrix4()
  private readonly vFwd = new THREE.Vector3(0, 0, -1)
  private readonly vRight = new THREE.Vector3(1, 0, 0)
  private readonly vUp = new THREE.Vector3(0, 1, 0)
  private readonly worldUp = new THREE.Vector3(0, 1, 0)
  private readonly bankQuat = new THREE.Quaternion()
  private readonly zAxis = new THREE.Vector3(0, 0, 1)
  private readonly fogColor = new THREE.Color('#100c09')
  private readonly fogDark = new THREE.Color('#100c09')
  private readonly fogWarm = new THREE.Color('#1d130b')
  private readonly fogPortal = new THREE.Color('#2a1a0d')

  private lastSnapshotTime = -1
  private lastEmittedState: RisesFromAshesState | null = null
  private lastEmittedNearbyId: string | null = null
  private lastEmittedDiscoveredCount = -1
  private lastEmittedRevealId: string | null = null
  private lastEmittedPaused = false
  private lastEmittedCheckpointToast = false

  private readonly frameOut: RisesFromAshesFrameOutput

  constructor(callbacks: RisesFromAshesCallbacks = {}) {
    this.callbacks = callbacks
    this.root.name = 'RisesFromAshes_WorldRoot'

    const isMobileQuality = Boolean(callbacks.isMobileQuality || callbacks.isSoftwareGl)
    // Pre-allocate constant PointLights on root at boot so late crystal/tunnel mounting
    // never alters scene lightsHash or triggers full-scene MeshStandardMaterial recompiles.
    this.sharedCrystalLight = new THREE.PointLight('#ffaa44', 0, 36, 1.6)
    this.sharedPortalLight = new THREE.PointLight('#ffbe5c', 0, 90, 1.35)
    this.root.add(this.sharedCrystalLight, this.sharedPortalLight)

    this.city = new RuinedCityEnvironment(Boolean(callbacks.isSoftwareGl), isMobileQuality)
    this.crystals = new CrystalLandmarks(isMobileQuality, this.sharedCrystalLight)
    this.crystals.group.visible = Boolean(callbacks.startAtCheckpoint)

    this.root.add(this.city.group)
    this.root.add(this.crystals.group)
    if (callbacks.startAtCheckpoint) {
      this.ensureTunnel(isMobileQuality)
    } else if (typeof window !== 'undefined') {
      this.tunnelMountTimer = window.setTimeout(() => {
        this.tunnelMountTimer = null
        if (!this.disposed) this.ensureTunnel(isMobileQuality)
      }, 2600)
    }

    this.frameOut = {
      state: this.state,
      phoenixPosition: this.phoenixPos,
      phoenixQuaternion: this.phoenixQuat,
      phoenixScale: 1.04,
      phoenixOpacity: 0,
      ashDissolve: 1.0,
      assemblyProgress: 0,
      assemblyHandoff: 0,
      assemblyVisibility: 0,
      wingClipMode: 'Glide',
      useWingSpreadClip: false,
      wingBeatRate: 0.12,
      fireIntensity: 0,
      cameraPosition: this.camPos,
      cameraLookAt: this.camLook,
      cameraFov: 50,
      awakenGlow: 0,
      fogDensity: 0.0124,
      fogColor: this.fogColor,
      portalLightVeil: 0,
    }

    if (callbacks.startAtCheckpoint) {
      this.jumpToCheckpoint(false)
    }

    this.bindInputListeners()
    this.debugCollisionsEnabled =
      Boolean(import.meta.env.DEV) &&
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('debugCollisions') === '1'
    if (this.debugCollisionsEnabled) {
      this.initDebugCollisions()
    }
    this.emitSnapshot(true)
  }

  private ensureTunnel(isMobileQuality?: boolean): TunnelAndPortal {
    if (!this.tunnel) {
      const mobile = isMobileQuality ?? Boolean(this.callbacks.isMobileQuality || this.callbacks.isSoftwareGl)
      this.tunnel = new TunnelAndPortal(mobile, this.sharedPortalLight)
      this.tunnel.setDiscoveredCount(this.discoveredIds.size, this.checkpointReached)
      this.root.add(this.tunnel.group)
    }
    return this.tunnel
  }

  private crystalRevealCursor = 0

  public setProgressiveStage(stage: number): void {
    if (stage === 1) {
      this.city.revealNextSecondary()
    } else if (stage === 2) {
      this.city.revealNextSecondary()
      this.city.revealNextLegacyRuin()
    } else if (stage >= 3) {
      this.city.revealNextSecondary()
      this.city.revealNextLegacyRuin()
      this.crystals.group.visible = true
      const children = this.crystals.group.children
      if (this.crystalRevealCursor === 0 && children.length > 0) {
        for (const c of children) c.visible = false
      }
      if (this.crystalRevealCursor < children.length) {
        children[this.crystalRevealCursor].visible = true
        this.crystalRevealCursor++
      }
    }
  }

  public whenAssetsReady(onMilestone?: (milestone: 'ruins' | 'crystals') => void): Promise<void> {
    return Promise.all([
      this.city.whenReady().then(() => {
        onMilestone?.('ruins')
      }),
      this.crystals.whenReady().then(() => {
        onMilestone?.('crystals')
      }),
    ]).then(() => undefined)
  }

  private releaseAllKeys(): void {
    this.input.forward = false
    this.input.backward = false
    this.input.left = false
    this.input.right = false
    this.input.ascend = false
    this.input.descend = false
    this.input.interactPressed = false
    this.clearTouchInputs()
  }

  public clearTouchInputs(): void {
    this.touchInput.thrust = 0
    this.touchInput.brake = 0
    this.touchInput.turn = 0
    this.touchInput.ascend = false
    this.touchInput.descend = false
  }

  private dismissControlsCardOnMove(): void {
    if (!this.controlsCardVisible) return
    this.hasMovedInFlight = true
    this.controlsCardVisible = false
    this.emitSnapshot(true)
  }

  public setTouchJoystick(thrust: number, brake: number, turn: number): void {
    if (this.paused || !this.isFlightControlledState()) {
      this.touchInput.thrust = 0
      this.touchInput.brake = 0
      this.touchInput.turn = 0
      return
    }
    this.touchInput.thrust = clamp01(thrust)
    this.touchInput.brake = clamp01(brake)
    this.touchInput.turn = Math.max(-1, Math.min(1, turn))
    if (this.touchInput.thrust > 0.02 || this.touchInput.brake > 0.02 || Math.abs(this.touchInput.turn) > 0.02) {
      this.dismissControlsCardOnMove()
    }
  }

  public setTouchAscend(pressed: boolean): void {
    if (this.paused || !this.isFlightControlledState()) {
      this.touchInput.ascend = false
      return
    }
    this.touchInput.ascend = pressed
    if (pressed) this.dismissControlsCardOnMove()
  }

  public setTouchDescend(pressed: boolean): void {
    if (this.paused || !this.isFlightControlledState()) {
      this.touchInput.descend = false
      return
    }
    this.touchInput.descend = pressed
    if (pressed) this.dismissControlsCardOnMove()
  }

  public triggerTouchInteract(): void {
    if (this.paused) return
    if (this.activeReveal) {
      this.dismissActiveReveal()
      return
    }
    if (this.isFlightControlledState()) {
      this.input.interactPressed = true
    }
  }

  private resolveCombinedInput(): FlightInputState {
    this.combinedInput.forward = this.input.forward
    this.combinedInput.backward = this.input.backward
    this.combinedInput.left = this.input.left
    this.combinedInput.right = this.input.right
    this.combinedInput.ascend = this.input.ascend || this.touchInput.ascend
    this.combinedInput.descend = this.input.descend || this.touchInput.descend
    this.combinedInput.interactPressed = this.input.interactPressed
    this.combinedInput.analogThrust = this.touchInput.thrust
    this.combinedInput.analogBrake = this.touchInput.brake
    this.combinedInput.analogTurn = this.touchInput.turn
    return this.combinedInput
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const code = e.code

    if (code === 'Escape' && !e.repeat) {
      e.preventDefault()
      if (this.activeReveal) {
        this.dismissActiveReveal()
      } else {
        this.setPaused(!this.paused)
      }
      return
    }

    if (this.paused) return

    // Dismiss crystal reveal early on E if already viewing a reveal
    if (code === 'KeyE' && !e.repeat && this.activeReveal) {
      e.preventDefault()
      this.dismissActiveReveal()
      return
    }

    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      if (this.isFlightControlledState()) {
        e.preventDefault()
      }
    }

    if (code === 'KeyW' || code === 'ArrowUp') this.input.forward = true
    else if (code === 'KeyS' || code === 'ArrowDown') this.input.backward = true
    else if (code === 'KeyA' || code === 'ArrowLeft') this.input.left = true
    else if (code === 'KeyD' || code === 'ArrowRight') this.input.right = true
    else if (code === 'Space') this.input.ascend = true
    else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyC') {
      this.input.descend = true
    } else if (code === 'KeyE' && !e.repeat) {
      this.input.interactPressed = true
    }

    // Fade initial flight controls hint card smoothly on first intentional movement key
    if (
      this.controlsCardVisible &&
      (code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space' ||
        code === 'ShiftLeft' ||
        code === 'ShiftRight' ||
        code === 'KeyC')
    ) {
      this.hasMovedInFlight = true
      this.controlsCardVisible = false
      this.emitSnapshot(true)
    }
  }

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    const code = e.code
    if (code === 'KeyW' || code === 'ArrowUp') this.input.forward = false
    else if (code === 'KeyS' || code === 'ArrowDown') this.input.backward = false
    else if (code === 'KeyA' || code === 'ArrowLeft') this.input.left = false
    else if (code === 'KeyD' || code === 'ArrowRight') this.input.right = false
    else if (code === 'Space') this.input.ascend = false
    else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyC') {
      this.input.descend = false
    }
  }

  private readonly onWindowBlur = (): void => {
    this.releaseAllKeys()
  }

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) {
      this.releaseAllKeys()
      // Do not raise the pause dialog for a brief tab switch. The renderer
      // already stops on document.hidden, so no state advances meanwhile.
      if (!this.paused && this.state !== 'INTRO_COMPLETE') {
        this.visibilityAwayStartedAt = performance.now()
        this.visibilityAwayArmed = true
      }
      return
    }

    if (!this.visibilityAwayArmed) return
    const awayMs = performance.now() - this.visibilityAwayStartedAt
    this.visibilityAwayArmed = false
    // Only a genuinely long absence deserves the editorial pause card.
    if (awayMs > 15000 && !this.paused && this.state !== 'INTRO_COMPLETE') {
      this.setPaused(true)
    }
  }

  private readonly onPageHide = (): void => {
    this.releaseAllKeys()
  }

  private bindInputListeners(): void {
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.onWindowBlur)
    window.addEventListener('pagehide', this.onPageHide)
    document.addEventListener('visibilitychange', this.onVisibilityChange)
  }

  private isOpeningScrollState(): boolean {
    return (
      this.state === 'INTRO_DARKNESS' ||
      this.state === 'RUINED_CITY' ||
      this.state === 'ASH_ASCENSION' ||
      this.state === 'PHOENIX_FORMATION' ||
      this.state === 'PHOENIX_RISE'
    )
  }

  private isFlightControlledState(): boolean {
    return (
      this.state === 'FREE_FLIGHT' ||
      this.state === 'CRYSTAL_NEARBY' ||
      this.state === 'CRYSTAL_REVEAL' ||
      this.state === 'ALL_DISCOVERED' ||
      this.state === 'TUNNEL_APPROACH' ||
      this.state === 'TUNNEL_MANUAL'
    )
  }

  public setPaused(nextPaused: boolean): void {
    if (this.paused === nextPaused) return
    this.paused = nextPaused
    if (nextPaused) {
      this.releaseAllKeys()
    }
    this.emitSnapshot(true)
  }

  public setScrollProgress(p: number): void {
    if (this.paused || !this.isOpeningScrollState()) return
    this.scrollTarget = clamp01(p)
  }

  public enterFreeFlight(): void {
    if (!this.isOpeningScrollState()) return
    this.scrollTarget = 1
    this.scrollSmooth = 1
    this.kinematics = createInitialPhoenixFlightKinematics()
    const chase = computeChaseCameraTarget(this.kinematics, 0)
    this.camPos.set(chase.position.x, chase.position.y, chase.position.z)
    this.camLook.set(chase.lookAt.x, chase.lookAt.y, chase.lookAt.z)
    this.state = 'FREE_FLIGHT'
    this.controlsCardVisible = !this.hasMovedInFlight
    this.secondsSinceLastDiscovery = 0
    this.emitSnapshot(true)
  }

  public jumpToCheckpoint(showToast = false): void {
    for (const c of CRYSTAL_LANDMARKS) {
      this.discoveredIds.add(c.id)
      this.crystals.discoverCrystal(c.id, true)
    }
    this.ensureTunnel().setDiscoveredCount(CRYSTAL_LANDMARKS.length, true)
    this.checkpointReached = true
    this.checkpointToastTimer = showToast ? 3.0 : 0
    this.activeReveal = null
    this.nearbyCrystal = null
    this.scrollTarget = 1
    this.scrollSmooth = 1
    this.tunnelProgress = 0
    this.portalProgress = 0
    this.portalLightVeil = 0
    this.kinematics = createCheckpointFlightKinematics()
    this.phoenixPos.set(this.kinematics.x, this.kinematics.y, this.kinematics.z)
    const chase = computeChaseCameraTarget(this.kinematics, 0)
    this.camPos.set(chase.position.x, chase.position.y, chase.position.z)
    this.camLook.set(chase.lookAt.x, chase.lookAt.y, chase.lookAt.z)
    this.state = 'TUNNEL_APPROACH'
    this.paused = false
    this.controlsCardVisible = false
    this.emitSnapshot(true)
  }

  public debugDiscoverNext(): void {
    if (!import.meta.env.DEV) return
    for (const c of CRYSTAL_LANDMARKS) {
      if (!this.discoveredIds.has(c.id)) {
        if (this.isOpeningScrollState()) {
          this.enterFreeFlight()
        }
        this.kinematics.x = c.position[0]
        this.kinematics.y = c.position[1]
        this.kinematics.z = c.position[2] + 10.5
        this.kinematics.vx = 0
        this.kinematics.vy = 0
        this.kinematics.vz = 0
        this.kinematics.yaw = 0
        this.phoenixPos.set(c.position[0] + 4.4, c.position[1] - 1.1, c.position[2] + 9.2)
        this.camPos.set(c.position[0], c.position[1] + 0.45, c.position[2] + 7.8)
        this.camLook.set(c.position[0], c.position[1] + 0.1, c.position[2])
        this.discoverCrystal(c, true)
        return
      }
    }
  }

  public debugJumpToState(target: 'INTRO_DARKNESS' | 'FREE_FLIGHT' | 'TUNNEL_APPROACH' | 'TUNNEL_MANUAL' | 'TUNNEL_AUTOPILOT' | 'PORTAL_TRANSITION'): void {
    if (!import.meta.env.DEV) return
    this.paused = false
    this.activeReveal = null
    if (target === 'INTRO_DARKNESS') {
      this.scrollTarget = 0
      this.scrollSmooth = 0
      this.state = 'INTRO_DARKNESS'
      const c0 = evaluateOpeningCameraCurve(0)
      this.camPos.set(c0.position.x, c0.position.y, c0.position.z)
      this.camLook.set(c0.lookAt.x, c0.lookAt.y, c0.lookAt.z)
    } else if (target === 'FREE_FLIGHT') {
      this.scrollTarget = 1
      this.scrollSmooth = 1
      this.kinematics = createInitialPhoenixFlightKinematics()
      const chase = computeChaseCameraTarget(this.kinematics, 0)
      this.camPos.set(chase.position.x, chase.position.y, chase.position.z)
      this.camLook.set(chase.lookAt.x, chase.lookAt.y, chase.lookAt.z)
      this.state = 'FREE_FLIGHT'
    } else if (target === 'TUNNEL_APPROACH') {
      this.jumpToCheckpoint(false)
    } else if (target === 'TUNNEL_MANUAL') {
      this.jumpToCheckpoint(false)
      const pt = sampleTunnelWaypoint(0.12).point
      this.kinematics.x = pt.x
      this.kinematics.y = pt.y
      this.kinematics.z = pt.z
      this.tunnelProgress = 0.12
      this.state = 'TUNNEL_MANUAL'
    } else if (target === 'TUNNEL_AUTOPILOT') {
      this.jumpToCheckpoint(false)
      const s = sampleTunnelWaypoint(0.52)
      this.phoenixPos.set(s.point.x, s.point.y, s.point.z)
      this.autopilotStartPos.copy(this.phoenixPos)
      this.autopilotStartVel.set(s.tangent.x * 16, s.tangent.y * 16, s.tangent.z * 16)
      this.autopilotT = 0.52
      this.autopilotBlend = 0
      this.tunnelProgress = 0.52
      this.state = 'TUNNEL_AUTOPILOT'
    } else if (target === 'PORTAL_TRANSITION') {
      this.jumpToCheckpoint(false)
      const s = sampleTunnelWaypoint(0.92)
      this.phoenixPos.set(s.point.x, s.point.y, s.point.z)
      this.portalProgress = 0
      this.tunnelProgress = 0.92
      this.state = 'PORTAL_TRANSITION'
    }
    this.emitSnapshot(true)
  }

  private dismissActiveReveal(): void {
    if (!this.activeReveal) return
    this.activeReveal = null
    this.revealTimer = 0
    if (this.state === 'CRYSTAL_REVEAL') {
      this.state = isTunnelUnlocked(this.discoveredIds.size) ? 'TUNNEL_APPROACH' : 'FREE_FLIGHT'
    }
    this.emitSnapshot(true)
  }

  /**
   * Orient phoenix_v2.glb so local +Z points along `fwd` (beak forward)
   * with roll banking around local +Z.
   */
  private setPhoenixOrientationFromForward(
    fx: number,
    fy: number,
    fz: number,
    bankRad: number
  ): void {
    this.vFwd.set(fx, fy, fz)
    if (this.vFwd.lengthSq() < 1e-6) this.vFwd.set(0, 0, -1)
    else this.vFwd.normalize()

    this.vRight.crossVectors(this.worldUp, this.vFwd)
    if (this.vRight.lengthSq() < 1e-5) this.vRight.set(1, 0, 0)
    else this.vRight.normalize()

    this.vUp.crossVectors(this.vFwd, this.vRight).normalize()
    this.basisMat.makeBasis(this.vRight, this.vUp, this.vFwd)
    this.phoenixQuat.setFromRotationMatrix(this.basisMat)

    if (Math.abs(bankRad) > 1e-4) {
      this.bankQuat.setFromAxisAngle(this.zAxis, bankRad)
      this.phoenixQuat.multiply(this.bankQuat)
    }
  }

  public update(dtRaw: number, elapsedTime: number): RisesFromAshesFrameOutput {
    if (this.paused) {
      return this.frameOut
    }

    const dt = Math.min(Math.max(dtRaw, 0.001), 0.05)

    // Tick active crystal reveal (~4.2s; Phoenix hovers while camera faces sealed 3D crystal name)
    if (this.activeReveal) {
      this.revealTimer -= dt
      if (this.revealTimer <= 0) {
        this.dismissActiveReveal()
      }
    }

    if (this.allDiscoveredBannerTimer > 0) {
      this.allDiscoveredBannerTimer -= dt
      if (this.allDiscoveredBannerTimer <= 0 && this.state === 'ALL_DISCOVERED') {
        this.state = 'TUNNEL_APPROACH'
      }
    }

    if (this.checkpointToastTimer > 0) {
      this.checkpointToastTimer = Math.max(0, this.checkpointToastTimer - dt)
    }

    let cityVisibility = 1
    let ashAscension = 1
    let formationProgress = 1
    let renewalWarmth = 1
    let freeFlightFactor = 0
    let phoenixScale = 1.04
    let phoenixOpacity = 1
    let ashDissolve = 0
    let assemblyProgress = 1
    let assemblyHandoff = 1
    let assemblyVisibility = 0
    let wingClipMode: 'Glide' | 'Call' | 'Fly' = 'Fly'
    let useWingSpreadClip = false
    let wingBeatRate = 1.0
    let fireIntensity = 0.72
    let cameraFov = 50
    let fogDensity = 0.0076

    if (this.isOpeningScrollState()) {
      // Smooth damped scroll progress so both forward and backward scrolling stay silky and reversible
      this.scrollSmooth += (this.scrollTarget - this.scrollSmooth) * (1 - Math.exp(-dt * 5.2))
      const stage = evaluateScrollIntroStage(this.scrollSmooth)
      this.state = stage.state
      cityVisibility = stage.cityVisibility
      ashAscension = stage.ashAscension
      formationProgress = stage.formationProgress
      renewalWarmth = stage.renewalWarmth
      assemblyProgress = stage.assemblyProgress
      assemblyHandoff = stage.assemblyHandoff
      assemblyVisibility = stage.assemblyVisibility
      ashDissolve = stage.ashDissolve

      // Exact continuous climb from formation height (y=8.8) -> exact Free Flight spawn (0, 16.0, 6.0)
      const riseEase = smoothstep(0, 1, stage.riseProgress)
      const riseY = lerp(8.8, 16.0, riseEase)
      const riseZ = lerp(5.4, 6.0, riseEase)
      // Gentle hover breath fades cleanly to 0 at riseEase=1 so handoff to Free Flight has zero offset
      const climbLiftArc = Math.sin(riseEase * Math.PI) * 0.16
      this.phoenixPos.set(0, riseY + climbLiftArc, riseZ)
      // Gentle upward pitch during climb that levels to exact pitch=0 at riseEase=1 (matches Free Flight spawn)
      this.setPhoenixOrientationFromForward(0, Math.sin(riseEase * Math.PI) * 0.14, -1, 0)

      phoenixOpacity = 1.0 - ashDissolve
      // Keep scale constant during particle convergence so sampled surface particles & mesh match 1:1;
      // scale gently only during climb
      phoenixScale = lerp(0.92, 1.04, riseEase)
      // Start in exact 'Glide' pose while particles solidify onto its vertices, then build gently into 'Fly' lift-off
      wingClipMode = stage.riseProgress > 0.18 ? 'Fly' : 'Glide'
      useWingSpreadClip = false
      wingBeatRate =
        stage.riseProgress > 0.18
          ? lerp(0.62, 0.96, smoothstep(0.18, 1.0, stage.riseProgress))
          : lerp(0.06, 0.44, smoothstep(0.54, 0.80, this.scrollSmooth))
      fireIntensity = stage.formationProgress * 0.65 + stage.riseProgress * 0.25

      // ONE continuous smooth camera curve ending at exact Free Flight chase camera pose
      const camCurve = evaluateOpeningCameraCurve(this.scrollSmooth)
      this.desiredCamPos.set(camCurve.position.x, camCurve.position.y, camCurve.position.z)
      this.desiredCamLook.set(camCurve.lookAt.x, camCurve.lookAt.y, camCurve.lookAt.z)

      const camSmooth = 1 - Math.exp(-dt * 6.2)
      this.camPos.lerp(this.desiredCamPos, camSmooth)
      this.camLook.lerp(this.desiredCamLook, camSmooth)

      fogDensity = lerp(0.0096, 0.0076, stage.renewalWarmth)
      this.fogColor.copy(this.fogDark).lerp(this.fogWarm, stage.renewalWarmth)

      if (stage.readyForFlight) {
        this.enterFreeFlight()
      }
    } else if (this.activeReveal) {
      // Crystal Reveal Moment: Phoenix hovers steadily while camera eases to face the glowing 3D crystal name!
      freeFlightFactor = 1
      this.boundaryProximity = 0
      const cPos = this.activeReveal.position

      // Smoothly bring Phoenix into a calm hover slightly beside/below camera facing the crystal
      const dx = this.kinematics.x - cPos[0]
      const dz = this.kinematics.z - cPos[2]
      const len = Math.hypot(dx, dz) || 1
      const dirX = dx / len
      const dirZ = dz / len

      const hoverBob = Math.sin(elapsedTime * 2.2) * 0.14
      this.kinematics.vx *= Math.exp(-dt * 6.0)
      this.kinematics.vy *= Math.exp(-dt * 6.0)
      this.kinematics.vz *= Math.exp(-dt * 6.0)
      this.kinematics.speed = 0

      this.phoenixPos.set(
        lerp(this.phoenixPos.x, cPos[0] + dirX * 9.5 + -dirZ * 3.8, 1 - Math.exp(-dt * 3.2)),
        lerp(this.phoenixPos.y, cPos[1] - 1.2 + hoverBob, 1 - Math.exp(-dt * 3.2)),
        lerp(this.phoenixPos.z, cPos[2] + dirZ * 9.5 + dirX * 3.8, 1 - Math.exp(-dt * 3.2))
      )
      this.setPhoenixOrientationFromForward(
        cPos[0] - this.phoenixPos.x,
        (cPos[1] - this.phoenixPos.y) * 0.4,
        cPos[2] - this.phoenixPos.z,
        0
      )

      // Camera eases cleanly right in front of the crystal so the inner sealed gold text fills focus
      this.desiredCamPos.set(cPos[0] + dirX * 7.8, cPos[1] + 0.45, cPos[2] + dirZ * 7.8)
      this.desiredCamLook.set(cPos[0], cPos[1] + 0.1, cPos[2])
      const camLerp = 1 - Math.exp(-dt * 6.5)
      this.camPos.lerp(this.desiredCamPos, camLerp)
      this.camLook.lerp(this.desiredCamLook, camLerp)
      if (this.city.getEnvMode() === 'hybrid') {
        this.applyHybridCameraSafeEnvelope(dt)
      }

      wingBeatRate = 0.88
      fireIntensity = 0.68
      cameraFov = 46
      fogDensity = 0.0068
      this.fogColor.copy(this.fogWarm)
    } else if (
      this.state === 'FREE_FLIGHT' ||
      this.state === 'CRYSTAL_NEARBY' ||
      this.state === 'ALL_DISCOVERED' ||
      this.state === 'TUNNEL_APPROACH'
    ) {
      freeFlightFactor = 1
      const unlocked = isTunnelUnlocked(this.discoveredIds.size)
      const activeInput = this.resolveCombinedInput()
      const activeObstacles = this.city.getActiveObstacles()
      const isHybrid = this.city.getEnvMode() === 'hybrid'
      const hybridBounds = isHybrid ? { boundaryRadius: 60, softTurnRadius: 52 } : undefined
      const stepRes = stepFreeFlightKinematics(
        this.kinematics,
        activeInput,
        dt,
        activeObstacles,
        unlocked,
        hybridBounds
      )
      this.kinematics = stepRes.kinematics
      this.boundaryProximity = stepRes.boundaryProximity
      if (stepRes.collided && stepRes.collidedObjectId) {
        if ((import.meta.env.DEV || this.debugCollisionsEnabled) && this.lastLoggedCollisionId !== stepRes.collidedObjectId) {
          this.lastLoggedCollisionId = stepRes.collidedObjectId
          const [ox, oy, oz] = stepRes.collidedObjectPos ?? [0, 0, 0]
          console.info(
            `[CollisionDebug] Flight blocked by "${stepRes.collidedObjectId}" at (${ox}, ${oy}, ${oz}) while Phoenix at (${this.kinematics.x.toFixed(1)}, ${this.kinematics.y.toFixed(1)}, ${this.kinematics.z.toFixed(1)})`
          )
        }
      } else {
        this.lastLoggedCollisionId = null
      }

      // Gently turn away from locked tunnel gate until all 6 sockets are lit
      if (!unlocked && this.kinematics.z < TUNNEL_CONSTANTS.entrancePos[2] + 7.5 && Math.abs(this.kinematics.x) < 16) {
        this.kinematics.z = TUNNEL_CONSTANTS.entrancePos[2] + 7.5
        this.kinematics.vz = Math.max(0, this.kinematics.vz)
        this.kinematics.yaw += (this.kinematics.x >= 0 ? -1 : 1) * 1.1 * dt
      }

      // Gentle vertical hover bob when stationary (zero drift, zero sinking!)
      const isHovering = this.kinematics.speed < 0.75
      const hoverBob = isHovering ? Math.sin(elapsedTime * 2.2) * 0.16 : 0
      this.phoenixPos.set(this.kinematics.x, this.kinematics.y + hoverBob, this.kinematics.z)

      const cosP = Math.cos(this.kinematics.pitch)
      this.setPhoenixOrientationFromForward(
        -Math.sin(this.kinematics.yaw) * cosP,
        Math.sin(this.kinematics.pitch),
        -Math.cos(this.kinematics.yaw) * cosP,
        -this.kinematics.bank
      )

      const speedNorm = clamp01(this.kinematics.speed / 18.0)
      wingBeatRate = 0.92 + speedNorm * 0.48 + (activeInput.ascend ? 0.22 : 0)
      fireIntensity = 0.62 + speedNorm * 0.35
      cameraFov = lerp(50, 56, speedNorm)

      // Check undiscovered crystal proximity using 4W/5W hysteresis
      const nearbyHit = findNearbyUndiscoveredCrystal(
        { x: this.kinematics.x, y: this.kinematics.y, z: this.kinematics.z },
        this.discoveredIds,
        this.nearbyCrystal?.id ?? null
      )
      this.nearbyCrystal = nearbyHit ? nearbyHit.crystal : null

      // Subtle screen-edge guidance toward nearest undiscovered crystal after 20s without discovery
      if (!unlocked) {
        this.secondsSinceLastDiscovery += dt
        if (this.secondsSinceLastDiscovery >= 20) {
          const nearest = findNearestUndiscoveredCrystalGlobal(
            { x: this.kinematics.x, y: this.kinematics.y, z: this.kinematics.z },
            this.discoveredIds
          )
          if (nearest) {
            const toX = nearest.crystal.position[0] - this.kinematics.x
            const toZ = nearest.crystal.position[2] - this.kinematics.z
            const worldAng = Math.atan2(-toX, -toZ)
            let relAng = worldAng - this.kinematics.yaw
            while (relAng > Math.PI) relAng -= Math.PI * 2
            while (relAng < -Math.PI) relAng += Math.PI * 2
            this.nearestCrystalHintAngle = relAng
          }
        } else {
          this.nearestCrystalHintAngle = null
        }
      } else {
        this.nearestCrystalHintAngle = null
      }

      if (this.nearbyCrystal && this.input.interactPressed) {
        this.discoverCrystal(this.nearbyCrystal)
      } else if (this.allDiscoveredBannerTimer <= 0) {
        if (this.nearbyCrystal) {
          this.state = 'CRYSTAL_NEARBY'
        } else if (unlocked) {
          this.state = 'TUNNEL_APPROACH'
        } else {
          this.state = 'FREE_FLIGHT'
        }
      }

      // Entering the unlocked decorative Tunnel Entrance Gateway saves session checkpoint & starts TUNNEL_MANUAL
      if (unlocked) {
        const distToEntrance = distance3D(
          { x: this.kinematics.x, y: this.kinematics.y, z: this.kinematics.z },
          TUNNEL_CONSTANTS.entrancePos
        )
        if (
          distToEntrance <= TUNNEL_CONSTANTS.entranceTriggerRadius &&
          this.kinematics.z <= TUNNEL_CONSTANTS.entrancePos[2] + 3.0
        ) {
          this.state = 'TUNNEL_MANUAL'
          this.tunnelProgress = 0.02
          if (!this.checkpointReached) {
            this.checkpointReached = true
            this.checkpointToastTimer = 3.2
            try {
              window.sessionStorage.setItem(ASHES_CHECKPOINT_STORAGE_KEY, '1')
            } catch {
              // Ignore storage restrictions
            }
            this.callbacks.onCheckpointReached?.()
          }
        }
      }

      const chase = computeChaseCameraTarget(this.kinematics, speedNorm, activeObstacles)
      this.desiredCamPos.set(chase.position.x, chase.position.y, chase.position.z)
      this.desiredCamLook.set(chase.lookAt.x, chase.lookAt.y, chase.lookAt.z)
      const camLerp = 1 - Math.exp(-dt * 7.2)
      this.camPos.lerp(this.desiredCamPos, camLerp)
      this.camLook.lerp(this.desiredCamLook, camLerp)
      if (isHybrid) {
        this.applyHybridCameraSafeEnvelope(dt)
      }

      fogDensity = 0.0076
      this.fogColor.copy(this.fogWarm)
    } else if (this.state === 'TUNNEL_MANUAL') {
      freeFlightFactor = 1
      this.boundaryProximity = 0
      const activeInput = this.resolveCombinedInput()
      const stepRes = stepFreeFlightKinematics(this.kinematics, activeInput, dt, [], true)
      const sample = computeTunnelSplineProgress({
        x: stepRes.kinematics.x,
        y: stepRes.kinematics.y,
        z: stepRes.kinematics.z,
      })
      this.kinematics = constrainToTunnelCylinder(stepRes.kinematics, sample)
      this.tunnelProgress = sample.t

      const isHovering = this.kinematics.speed < 0.75
      const hoverBob = isHovering ? Math.sin(elapsedTime * 2.2) * 0.14 : 0
      this.phoenixPos.set(this.kinematics.x, this.kinematics.y + hoverBob, this.kinematics.z)

      const cosP = Math.cos(this.kinematics.pitch)
      this.setPhoenixOrientationFromForward(
        -Math.sin(this.kinematics.yaw) * cosP,
        Math.sin(this.kinematics.pitch),
        -Math.cos(this.kinematics.yaw) * cosP,
        -this.kinematics.bank
      )

      const speedNorm = clamp01(this.kinematics.speed / 18.0)
      wingBeatRate = 0.96 + speedNorm * 0.52
      fireIntensity = 0.85 + this.tunnelProgress * 0.35
      cameraFov = lerp(52, 58, this.tunnelProgress)

      const chase = computeChaseCameraTarget(this.kinematics, speedNorm, [], false)
      this.desiredCamPos.set(chase.position.x, chase.position.y, chase.position.z)
      this.desiredCamLook.set(chase.lookAt.x, chase.lookAt.y, chase.lookAt.z)
      const camLerp = 1 - Math.exp(-dt * 6.5)
      this.camPos.lerp(this.desiredCamPos, camLerp)
      this.camLook.lerp(this.desiredCamLook, camLerp)
      if (this.city.getEnvMode() === 'hybrid') {
        this.applyHybridCameraSafeEnvelope(dt)
      }

      fogDensity = lerp(0.0076, 0.0052, this.tunnelProgress)
      this.fogColor.copy(this.fogWarm).lerp(this.fogPortal, this.tunnelProgress)

      // Strict geometric midpoint trigger (t >= 0.5, NEVER timer-based, latches permanently)
      if (sample.t >= TUNNEL_CONSTANTS.autopilotThresholdT) {
        this.state = 'TUNNEL_AUTOPILOT'
        this.releaseAllKeys()
        this.autopilotT = sample.t
        this.autopilotBlend = 0
        this.autopilotStartPos.copy(this.phoenixPos)
        // Smoothly accelerate if player was slow or hovering right at halfway
        const forwardSpd = Math.max(10.0, this.kinematics.speed)
        this.autopilotStartVel.set(
          sample.tangent.x * forwardSpd,
          sample.tangent.y * forwardSpd,
          sample.tangent.z * forwardSpd
        )
      } else if (this.kinematics.z > TUNNEL_CONSTANTS.entrancePos[2] + 8.0) {
        // Flying back out before halfway cleanly returns to open flight without losing discoveries
        this.state = 'TUNNEL_APPROACH'
        this.tunnelProgress = 0
      }
    } else if (this.state === 'TUNNEL_AUTOPILOT') {
      freeFlightFactor = 1
      this.boundaryProximity = 0
      // Smooth velocity-matched blend over ~1.5s from exact entry point into centerline autopilot
      this.autopilotBlend = Math.min(1, this.autopilotBlend + dt / 1.5)
      const blendSmooth = smoothstep(0, 1, this.autopilotBlend)
      const splineSpeed = lerp(0.1, 0.165, blendSmooth)
      this.autopilotT = Math.min(1, this.autopilotT + splineSpeed * dt)
      this.tunnelProgress = this.autopilotT

      const targetSample = sampleTunnelWaypoint(this.autopilotT)
      const pull = 1 - Math.exp(-dt * lerp(2.2, 7.2, blendSmooth))
      this.phoenixPos.x = lerp(this.phoenixPos.x, targetSample.point.x, pull)
      this.phoenixPos.y = lerp(this.phoenixPos.y, targetSample.point.y, pull)
      this.phoenixPos.z = lerp(this.phoenixPos.z, targetSample.point.z, pull)

      this.kinematics.x = this.phoenixPos.x
      this.kinematics.y = this.phoenixPos.y
      this.kinematics.z = this.phoenixPos.z

      const targetYaw = Math.atan2(-targetSample.tangent.x, -targetSample.tangent.z)
      const targetPitch = Math.asin(Math.max(-0.9, Math.min(0.9, targetSample.tangent.y)))
      this.kinematics.yaw = lerp(this.kinematics.yaw, targetYaw, pull)
      this.kinematics.pitch = lerp(this.kinematics.pitch, targetPitch, pull)
      this.kinematics.bank = lerp(this.kinematics.bank, (targetYaw - this.kinematics.yaw) * 1.4, pull)

      const cosP = Math.cos(this.kinematics.pitch)
      this.setPhoenixOrientationFromForward(
        -Math.sin(this.kinematics.yaw) * cosP,
        Math.sin(this.kinematics.pitch),
        -Math.cos(this.kinematics.yaw) * cosP,
        -this.kinematics.bank
      )

      const lookAhead = sampleTunnelWaypoint(Math.min(1, this.autopilotT + 0.07))
      this.desiredCamPos.set(
        this.phoenixPos.x - targetSample.tangent.x * 9.2,
        this.phoenixPos.y + 2.3,
        this.phoenixPos.z - targetSample.tangent.z * 9.2
      )
      this.desiredCamLook.set(lookAhead.point.x, lookAhead.point.y + 0.35, lookAhead.point.z)
      const camLerp = 1 - Math.exp(-dt * lerp(2.4, 5.4, blendSmooth))
      this.camPos.lerp(this.desiredCamPos, camLerp)
      this.camLook.lerp(this.desiredCamLook, camLerp)

      wingBeatRate = 1.25
      fireIntensity = 1.05
      cameraFov = lerp(58, 64, (this.autopilotT - 0.5) * 2)
      fogDensity = 0.0048
      this.fogColor.copy(this.fogPortal)

      if (this.autopilotT >= TUNNEL_CONSTANTS.portalApproachT) {
        this.state = 'PORTAL_TRANSITION'
        this.portalProgress = 0
      }
    } else if (this.state === 'PORTAL_TRANSITION') {
      freeFlightFactor = 1
      this.boundaryProximity = 0
      this.portalProgress = Math.min(1, this.portalProgress + dt * 0.45)
      const pp = smoothstep(0, 1, this.portalProgress)

      const exitSample = sampleTunnelWaypoint(1)
      this.phoenixPos.set(
        lerp(this.phoenixPos.x, exitSample.point.x, 1 - Math.exp(-dt * 5.0)),
        lerp(this.phoenixPos.y, exitSample.point.y + 0.4, 1 - Math.exp(-dt * 5.0)),
        lerp(exitSample.point.z + 14, exitSample.point.z - 12, pp)
      )
      this.setPhoenixOrientationFromForward(0, 0.06, -1, 0)

      useWingSpreadClip = true
      wingBeatRate = 0.85
      fireIntensity = 1.35
      cameraFov = lerp(64, 72, pp)
      // Gradual warm light fill during the final dive into the portal; peak veil triggers seamless Hero reveal
      this.portalLightVeil = smoothstep(0.48, 0.96, this.portalProgress)

      this.desiredCamPos.set(
        exitSample.point.x,
        exitSample.point.y + 1.8,
        this.phoenixPos.z + lerp(9.5, 4.2, pp)
      )
      this.desiredCamLook.set(exitSample.point.x, exitSample.point.y + 0.4, exitSample.point.z - 18)
      this.camPos.lerp(this.desiredCamPos, 1 - Math.exp(-dt * 6.0))
      this.camLook.lerp(this.desiredCamLook, 1 - Math.exp(-dt * 6.0))

      fogDensity = 0.004
      this.fogColor.copy(this.fogPortal)

      if (this.portalProgress >= 1) {
        this.state = 'INTRO_COMPLETE'
        this.portalLightVeil = 1
        if (!this.introCompletedNotified) {
          this.introCompletedNotified = true
          this.emitSnapshot(true)
          this.callbacks.onPortalComplete?.()
        }
      }
    }

    this.input.interactPressed = false

    // Update 3D sub-worlds (passing live camera position for camera-facing inner crystal text!)
    this.city.update(elapsedTime, {
      cityVisibility,
      ashAscension,
      formationProgress,
      renewalWarmth,
      freeFlightFactor,
      boundaryProximity: this.boundaryProximity,
      cameraPos: this.camPos,
    })
    this.crystals.update(elapsedTime, dt, this.nearbyCrystal?.id ?? null, this.camPos)
    this.tunnel?.update(elapsedTime, dt, this.tunnelProgress)
    if (this.debugPhoenixSphere) {
      this.debugPhoenixSphere.position.copy(this.phoenixPos)
    }

    this.frameOut.state = this.state
    this.frameOut.phoenixScale = phoenixScale
    this.frameOut.phoenixOpacity = phoenixOpacity
    this.frameOut.ashDissolve = ashDissolve
    this.frameOut.assemblyProgress = assemblyProgress
    this.frameOut.assemblyHandoff = assemblyHandoff
    this.frameOut.assemblyVisibility = assemblyVisibility
    this.frameOut.wingClipMode = useWingSpreadClip ? 'Call' : wingClipMode
    this.frameOut.useWingSpreadClip = useWingSpreadClip
    this.frameOut.wingBeatRate = wingBeatRate
    this.frameOut.fireIntensity = fireIntensity
    this.frameOut.cameraFov = cameraFov
    this.frameOut.awakenGlow = renewalWarmth
    this.frameOut.fogDensity = fogDensity
    this.frameOut.portalLightVeil = this.portalLightVeil

    this.emitSnapshot(false, elapsedTime)
    return this.frameOut
  }

  private discoverCrystal(crystal: CrystalLandmarkDef, instantAnim = false): void {
    if (this.discoveredIds.has(crystal.id)) return
    this.discoveredIds.add(crystal.id)
    this.crystals.discoverCrystal(crystal.id, instantAnim)
    this.ensureTunnel().setDiscoveredCount(this.discoveredIds.size)
    this.activeReveal = crystal
    this.revealTimer = 5.0
    this.nearbyCrystal = null
    this.controlsCardVisible = false
    this.secondsSinceLastDiscovery = 0
    this.nearestCrystalHintAngle = null

    this.callbacks.onCrystalDiscovered?.(crystal, this.discoveredIds.size)

    if (isTunnelUnlocked(this.discoveredIds.size)) {
      this.state = 'ALL_DISCOVERED'
      this.allDiscoveredBannerTimer = 5.4
      this.callbacks.onAllDiscovered?.()
    } else {
      this.state = 'CRYSTAL_REVEAL'
    }

    this.emitSnapshot(true)
  }

  public getTelemetry(): RisesFromAshesSnapshot {
    return {
      state: this.state,
      paused: this.paused,
      scrollProgress: this.scrollSmooth,
      discoveredIds: Array.from(this.discoveredIds),
      discoveredCount: this.discoveredIds.size,
      totalCrystals: CRYSTAL_LANDMARKS.length,
      nearbyCrystalId: this.nearbyCrystal?.id ?? null,
      activeReveal: this.activeReveal
        ? {
            id: this.activeReveal.id,
            celebrityName: this.activeReveal.celebrityName,
            theme: this.activeReveal.theme,
            index: this.activeReveal.index,
          }
        : null,
      tunnelUnlocked: isTunnelUnlocked(this.discoveredIds.size),
      tunnelProgress: this.tunnelProgress,
      autopilotActive:
        this.state === 'TUNNEL_AUTOPILOT' || this.state === 'PORTAL_TRANSITION',
      checkpointReached: this.checkpointReached,
      checkpointToastVisible: this.checkpointToastTimer > 0,
      controlsCardVisible: this.controlsCardVisible,
      nearestCrystalHintAngle: this.nearestCrystalHintAngle,
      portalLightVeil: this.portalLightVeil,
      phoenixPosition: [
        Number(this.phoenixPos.x.toFixed(2)),
        Number(this.phoenixPos.y.toFixed(2)),
        Number(this.phoenixPos.z.toFixed(2)),
      ],
      phoenixSpeed: Number(this.kinematics.speed.toFixed(2)),
    }
  }

  private emitSnapshot(force: boolean, elapsedTime = 0): void {
    if (!this.callbacks.onSnapshot) return
    const nearbyId = this.nearbyCrystal?.id ?? null
    const revealId = this.activeReveal?.id ?? null
    const toastVis = this.checkpointToastTimer > 0
    const stateChanged =
      this.state !== this.lastEmittedState ||
      nearbyId !== this.lastEmittedNearbyId ||
      this.discoveredIds.size !== this.lastEmittedDiscoveredCount ||
      revealId !== this.lastEmittedRevealId ||
      this.paused !== this.lastEmittedPaused ||
      toastVis !== this.lastEmittedCheckpointToast

    if (!force && !stateChanged && elapsedTime - this.lastSnapshotTime < 0.1) {
      return
    }

    this.lastSnapshotTime = elapsedTime
    this.lastEmittedState = this.state
    this.lastEmittedNearbyId = nearbyId
    this.lastEmittedDiscoveredCount = this.discoveredIds.size
    this.lastEmittedRevealId = revealId
    this.lastEmittedPaused = this.paused
    this.lastEmittedCheckpointToast = toastVis
    this.callbacks.onSnapshot(this.getTelemetry())
  }

  private applyHybridCameraSafeEnvelope(dt: number): void {
    // Invisible viewing envelope: keeps camera inside the 3D basin (r <= 58m, y in [4.2, 34])
    // so visitors never fly behind 2.5D midground cards (64-76m) or above the 360 skyline.
    const inNorthCorridor = this.camPos.z < -52 && Math.abs(this.camPos.x) < 18
    const pull = 1 - Math.exp(-dt * 10.0)
    if (!inNorthCorridor) {
      const r = Math.hypot(this.camPos.x, this.camPos.z)
      const maxCamR = 58.0
      if (r > maxCamR) {
        const s = maxCamR / r
        this.camPos.x = lerp(this.camPos.x, this.camPos.x * s, pull)
        this.camPos.z = lerp(this.camPos.z, this.camPos.z * s, pull)
      }
    }
    if (this.camPos.y < 4.2) this.camPos.y = lerp(this.camPos.y, 4.2, pull)
    else if (this.camPos.y > 34.0) this.camPos.y = lerp(this.camPos.y, 34.0, pull)
  }

  private initDebugCollisions(): void {
    const grp = new THREE.Group()
    grp.name = 'RisesFromAshes_DebugCollisions'

    const boxMat = new THREE.LineBasicMaterial({ color: '#ff3b30' })
    const crystalMat = new THREE.LineBasicMaterial({ color: '#ffaa00' })
    const phoenixMat = new THREE.LineBasicMaterial({ color: '#00e5ff' })
    const softRingMat = new THREE.LineBasicMaterial({ color: '#34c759' })
    const camRingMat = new THREE.LineBasicMaterial({ color: '#ffd60a' })
    this.debugMats.push(boxMat, crystalMat, phoenixMat, softRingMat, camRingMat)

    for (const b of this.city.getActiveObstacles()) {
      const boxGeo = new THREE.BoxGeometry(b.halfWidth * 2, b.height, b.halfDepth * 2)
      const edges = new THREE.EdgesGeometry(boxGeo)
      boxGeo.dispose()
      this.debugGeos.push(edges)
      const wire = new THREE.LineSegments(edges, boxMat)
      wire.position.set(b.x, b.height * 0.5, b.z)
      wire.rotation.y = b.rotationY
      wire.name = `DebugCollision_${b.id}`
      grp.add(wire)
    }

    const pSphereGeo = new THREE.SphereGeometry(2.1, 12, 8)
    const pEdges = new THREE.EdgesGeometry(pSphereGeo)
    pSphereGeo.dispose()
    this.debugGeos.push(pEdges)
    this.debugPhoenixSphere = new THREE.LineSegments(pEdges, phoenixMat)
    grp.add(this.debugPhoenixSphere)

    for (const c of CRYSTAL_LANDMARKS) {
      const cGeo = new THREE.SphereGeometry(c.discoverRadius, 14, 8)
      const cEdges = new THREE.EdgesGeometry(cGeo)
      cGeo.dispose()
      this.debugGeos.push(cEdges)
      const cWire = new THREE.LineSegments(cEdges, crystalMat)
      cWire.position.set(c.position[0], c.position[1], c.position[2])
      grp.add(cWire)
    }

    const makeRing = (radius: number, y: number, mat: THREE.LineBasicMaterial) => {
      const pts: THREE.Vector3[] = []
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2
        pts.push(new THREE.Vector3(Math.cos(a) * radius, y, Math.sin(a) * radius))
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts)
      this.debugGeos.push(g)
      return new THREE.Line(g, mat)
    }
    const isHybrid = this.city.getEnvMode() === 'hybrid'
    grp.add(makeRing(isHybrid ? 52 : 74, 1.0, softRingMat))
    grp.add(makeRing(isHybrid ? 60 : 88, 1.0, boxMat))
    if (isHybrid) {
      grp.add(makeRing(58, 4.2, camRingMat))
    }

    this.root.add(grp)
  }

  public dispose(): void {
    this.disposed = true
    if (this.tunnelMountTimer !== null) {
      window.clearTimeout(this.tunnelMountTimer)
      this.tunnelMountTimer = null
    }
    this.releaseAllKeys()
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onWindowBlur)
    window.removeEventListener('pagehide', this.onPageHide)
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    for (const g of this.debugGeos) g.dispose()
    for (const m of this.debugMats) m.dispose()
    this.debugGeos.length = 0
    this.debugMats.length = 0
    this.debugPhoenixSphere = null
    this.city.dispose()
    this.crystals.dispose()
    this.tunnel?.dispose()
    this.tunnel = null
    this.root.clear()
  }
}
