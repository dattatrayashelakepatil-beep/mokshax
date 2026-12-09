export type RisesFromAshesState =
  | 'INTRO_DARKNESS'
  | 'RUINED_CITY'
  | 'ASH_ASCENSION'
  | 'PHOENIX_FORMATION'
  | 'PHOENIX_RISE'
  | 'FREE_FLIGHT'
  | 'CRYSTAL_NEARBY'
  | 'CRYSTAL_REVEAL'
  | 'ALL_DISCOVERED'
  | 'TUNNEL_APPROACH'
  | 'TUNNEL_MANUAL'
  | 'TUNNEL_AUTOPILOT'
  | 'PORTAL_TRANSITION'
  | 'WEBSITE_REVEAL'
  | 'INTRO_COMPLETE'

export type CrystalSilhouetteStyle =
  | 'reinvention'
  | 'creativity'
  | 'courage'
  | 'compassion'
  | 'resilience'
  | 'comeback'

export type BuildingArchetype =
  | 'collapsed_tower'
  | 'broken_apartment'
  | 'shattered_dome'
  | 'arched_hall'
  | 'skeletal_frame'
  | 'half_wall'

export interface Vec3Tuple {
  x: number
  y: number
  z: number
}

export interface CrystalLandmarkDef {
  id: string
  celebrityName: string
  displayLines: readonly string[]
  theme: string
  index: number
  silhouette: CrystalSilhouetteStyle
  position: [number, number, number]
  accentHex: string
  discoverRadius: number
  hideRadius: number
}

export interface BuildingObstacleDef {
  id: string
  archetype: BuildingArchetype
  x: number
  z: number
  halfWidth: number
  halfDepth: number
  height: number
  rotationY: number
  hasInteriorGlow?: boolean
}

export interface FlightInputState {
  forward: boolean
  backward: boolean
  left: boolean
  right: boolean
  ascend: boolean
  descend: boolean
  interactPressed: boolean
  /** Optional analog forward throttle [0..1] from virtual joystick */
  analogThrust?: number
  /** Optional analog brake [0..1] from virtual joystick */
  analogBrake?: number
  /** Optional analog turn [-1 right .. +1 left] from virtual joystick */
  analogTurn?: number
}

export interface PhoenixFlightKinematics {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  yaw: number
  pitch: number
  bank: number
  speed: number
}

export interface FlightStepResult {
  kinematics: PhoenixFlightKinematics
  collided: boolean
  collidedObjectId: string | null
  collidedObjectPos: [number, number, number] | null
  clampedBoundary: boolean
  boundaryProximity: number
}

export interface TunnelSplineSample {
  t: number
  distanceToCenterline: number
  closestPoint: Vec3Tuple
  tangent: Vec3Tuple
}

export const ASHES_SESSION_STORAGE_KEY = 'moksha_x_ashes_intro_done'
export const ASHES_CHECKPOINT_STORAGE_KEY = 'moksha_x_ashes_checkpoint'

/**
 * Single authoritative tuning table (W ≈ 3.6 world units = Phoenix wingspan).
 */
export const FLIGHT_CONFIG = {
  wingspanW: 3.6,
  cruiseSpeed: 18.0, // ~5 W/s
  accelRate: 12.5, // reaches cruise in ~1.45s
  brakeRate: 24.0,
  hoverDampingRate: 3.6, // eases to hover in ~1s when W/S released
  verticalSpeed: 11.5,
  verticalDampingRate: 4.5,
  yawRateRad: (70 * Math.PI) / 180, // 70 deg/s
  maxBankRad: (35 * Math.PI) / 180, // 35 deg max bank
  maxPitchRad: (25 * Math.PI) / 180, // 25 deg max pitch
  crystalShowRadius: 14.4, // 4 W
  crystalHideRadius: 18.0, // 5 W (hysteresis prevents prompt flicker)
} as const

export const WORLD_BOUNDS = {
  boundaryRadius: 88,
  softTurnRadius: 74,
  minY: 3.6,
  maxY: 44,
} as const

export const TUNNEL_CONSTANTS = {
  entrancePos: [0, 14.5, -72] as const,
  entranceTriggerRadius: 12.0,
  tunnelRadius: 10.5, // inner diameter >= 6 W (21 units)
  autopilotThresholdT: 0.5,
  portalApproachT: 0.89,
  portalExitT: 0.992,
  portalPlaneZ: -268,
} as const

/**
 * Curved monumental spline running northward out of the ruined basin
 * to the luminous golden portal gateway.
 */
export const TUNNEL_WAYPOINTS: readonly [number, number, number][] = [
  [0, 14.5, -72],
  [-8, 15.5, -108],
  [-15, 17.5, -148],
  [2, 19.5, -190],
  [12, 21.5, -230],
  [0, 23.0, -268],
]

/**
 * Exact 6 Crystal Landmarks — text-only symbolic creative tribute.
 * Names stay hidden inside each 3D crystal until the user presses E inside discoverRadius.
 */
export const CRYSTAL_LANDMARKS: readonly CrystalLandmarkDef[] = [
  {
    id: 'crystal-1',
    celebrityName: 'SHAH RUKH KHAN',
    displayLines: ['SHAH RUKH', 'KHAN'],
    theme: 'REINVENTION',
    index: 1,
    silhouette: 'reinvention',
    position: [-19, 10.2, -13],
    accentHex: '#F2A33A',
    discoverRadius: FLIGHT_CONFIG.crystalShowRadius,
    hideRadius: FLIGHT_CONFIG.crystalHideRadius,
  },
  {
    id: 'crystal-2',
    celebrityName: 'A. R. RAHMAN',
    displayLines: ['A. R.', 'RAHMAN'],
    theme: 'CREATIVITY',
    index: 2,
    silhouette: 'creativity',
    position: [31, 16.8, -19],
    accentHex: '#E8C98D',
    discoverRadius: FLIGHT_CONFIG.crystalShowRadius,
    hideRadius: FLIGHT_CONFIG.crystalHideRadius,
  },
  {
    id: 'crystal-3',
    celebrityName: 'MALALA YOUSAFZAI',
    displayLines: ['MALALA', 'YOUSAFZAI'],
    theme: 'COURAGE',
    index: 3,
    silhouette: 'courage',
    position: [-44, 19.5, -42],
    accentHex: '#FFC15A',
    discoverRadius: FLIGHT_CONFIG.crystalShowRadius,
    hideRadius: FLIGHT_CONFIG.crystalHideRadius,
  },
  {
    id: 'crystal-4',
    celebrityName: 'ANGELINA JOLIE',
    displayLines: ['ANGELINA', 'JOLIE'],
    theme: 'COMPASSION',
    index: 4,
    silhouette: 'compassion',
    position: [22, 9.6, -48],
    accentHex: '#E6B873',
    discoverRadius: FLIGHT_CONFIG.crystalShowRadius,
    hideRadius: FLIGHT_CONFIG.crystalHideRadius,
  },
  {
    id: 'crystal-5',
    celebrityName: 'KEANU REEVES',
    displayLines: ['KEANU', 'REEVES'],
    theme: 'RESILIENCE',
    index: 5,
    silhouette: 'resilience',
    position: [-34, 13.8, 30],
    accentHex: '#D97B29',
    discoverRadius: FLIGHT_CONFIG.crystalShowRadius,
    hideRadius: FLIGHT_CONFIG.crystalHideRadius,
  },
  {
    id: 'crystal-6',
    celebrityName: 'ROBERT DOWNEY JR.',
    displayLines: ['ROBERT', 'DOWNEY JR.'],
    theme: 'COMEBACK',
    index: 6,
    silhouette: 'comeback',
    position: [24, 18.2, 20],
    accentHex: '#FFD07B',
    discoverRadius: FLIGHT_CONFIG.crystalShowRadius,
    hideRadius: FLIGHT_CONFIG.crystalHideRadius,
  },
] as const

/**
 * Genuine 3D ruined architectural landmarks used in Hybrid 2.5D mode (max 3 structures).
 * Collision volumes closely match the visible GLB silhouettes; 2.5D image layers have zero collision.
 */
export const HYBRID_3D_OBSTACLES: readonly BuildingObstacleDef[] = [
  { id: 'hybrid-arch-nw', archetype: 'arched_hall', x: -24, z: -28, halfWidth: 4.5, halfDepth: 4.2, height: 18, rotationY: 0.58 },
  { id: 'hybrid-tower-ne', archetype: 'collapsed_tower', x: 34, z: -38, halfWidth: 4.2, halfDepth: 4.2, height: 26, rotationY: -0.45, hasInteriorGlow: true },
  { id: 'hybrid-rotunda-sw', archetype: 'shattered_dome', x: -28, z: 22, halfWidth: 4.8, halfDepth: 4.8, height: 15, rotationY: 0.92, hasInteriorGlow: true },
] as const

/**
 * Authoritative modular ruined building collision volumes shared identically by
 * 3D mesh placement (`RuinedCityEnvironment`) and flight physics (`stepFreeFlightKinematics`).
 * Covers all 6 distinct architectural ruin archetypes.
 */
export const RUINED_BUILDING_OBSTACLES: readonly BuildingObstacleDef[] = [
  { id: 'tower-nw', archetype: 'collapsed_tower', x: -38, z: -26, halfWidth: 5.2, halfDepth: 5.2, height: 27, rotationY: 0.14, hasInteriorGlow: true },
  { id: 'apt-ne', archetype: 'broken_apartment', x: 38, z: -28, halfWidth: 6.2, halfDepth: 4.8, height: 23, rotationY: -0.22 },
  { id: 'steel-west', archetype: 'skeletal_frame', x: -50, z: 6, halfWidth: 5.6, halfDepth: 5.2, height: 30, rotationY: 0.08 },
  { id: 'dome-east', archetype: 'shattered_dome', x: 48, z: 8, halfWidth: 6.4, halfDepth: 6.4, height: 24, rotationY: -0.11, hasInteriorGlow: true },
  { id: 'hall-sw', archetype: 'arched_hall', x: -36, z: 36, halfWidth: 6.4, halfDepth: 5.0, height: 21, rotationY: 0.25 },
  { id: 'tower-se', archetype: 'collapsed_tower', x: 38, z: 36, halfWidth: 5.4, halfDepth: 5.4, height: 25, rotationY: -0.18, hasInteriorGlow: true },
  { id: 'gate-left', archetype: 'arched_hall', x: -18, z: -52, halfWidth: 4.6, halfDepth: 4.8, height: 24, rotationY: 0.06 },
  { id: 'gate-right', archetype: 'arched_hall', x: 18, z: -52, halfWidth: 4.6, halfDepth: 4.8, height: 24, rotationY: -0.06 },
  { id: 'wall-mid-w', archetype: 'half_wall', x: -16, z: 6, halfWidth: 4.4, halfDepth: 2.2, height: 11.5, rotationY: 0.34 },
  { id: 'wall-mid-e', archetype: 'half_wall', x: 16, z: -6, halfWidth: 4.4, halfDepth: 2.4, height: 12.2, rotationY: -0.28 },
  { id: 'apt-south-w', archetype: 'broken_apartment', x: -14, z: 50, halfWidth: 5.4, halfDepth: 4.2, height: 19, rotationY: 0.1 },
  { id: 'steel-south-e', archetype: 'skeletal_frame', x: 15, z: 51, halfWidth: 5.0, halfDepth: 4.4, height: 18, rotationY: -0.1 },
] as const

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(edge1 - edge0, 1e-6))
  return t * t * (3 - 2 * t)
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export interface IntroEligibilityInput {
  innerWidth: number
  hasFinePointer: boolean
  hasHover?: boolean
  hasTouch?: boolean
  prefersReducedMotion: boolean
  saveData?: boolean
  isLowEndDevice?: boolean
  skipQueryParam: boolean
  forceQueryParam?: boolean
  hasDirectHash?: boolean
  sessionAlreadyCompleted: boolean
  webglAvailable: boolean
}

/**
 * Cross-device interactive 3D intro eligibility (desktop, tablets, and phones):
 * - Always bypasses to website if WebGL is unavailable, reduced motion is preferred,
 *   data saver is enabled, or the device is too slow/low-end.
 * - `?intro=0`, `?skipJourney=1`, direct `#anchor` links, or returning session skips cleanly.
 * - `?intro=1` / `?replayAshes=1` replays whenever WebGL is available and accessibility/data-saver allow it.
 */
export function shouldEnableRisesFromAshesIntro(input: IntroEligibilityInput): boolean {
  if (!input.webglAvailable) return false
  if (input.skipQueryParam) return false
  if (input.prefersReducedMotion) return false
  if (input.saveData) return false
  if (input.isLowEndDevice) return false
  if (input.forceQueryParam) return true
  if (input.hasDirectHash) return false
  if (input.sessionAlreadyCompleted) return false
  return true
}

/**
 * Maps normalized virtual scroll progress [0..1] across the 5 overlapping opening narrative stages:
 * 0.00-0.10 DARKNESS -> 0.10-0.30 RUINED_CITY -> 0.30-0.55 ASH_ASCENSION
 * -> 0.55-0.75 PHOENIX_FORMATION -> 0.75-1.00 PHOENIX_RISE.
 *
 * All curves overlap smoothly and reverse identically when scrolling backward:
 * - Unified GPU particles begin lifting off ground rubble early (0.06 -> 0.76)
 * - Phoenix model materializes via noise dissolve + ember edge right as particles settle (0.48 -> 0.80)
 * - Surface particles fade out spatially while ~15% linger as trailing climb embers (0.50 -> 0.98)
 * - Gentle lift-off climbs smoothly into the exact Free Flight spawn position (0.68 -> 1.00)
 */
export function evaluateScrollIntroStage(scrollProgress: number): {
  state: RisesFromAshesState
  cityVisibility: number
  ashAscension: number
  formationProgress: number
  assemblyProgress: number
  assemblyHandoff: number
  assemblyVisibility: number
  ashDissolve: number
  riseProgress: number
  renewalWarmth: number
  readyForFlight: boolean
} {
  const p = clamp01(scrollProgress)
  let state: RisesFromAshesState = 'INTRO_DARKNESS'
  if (p >= 0.75) state = 'PHOENIX_RISE'
  else if (p >= 0.55) state = 'PHOENIX_FORMATION'
  else if (p >= 0.30) state = 'ASH_ASCENSION'
  else if (p >= 0.10) state = 'RUINED_CITY'

  const cityVisibility = 0.16 + smoothstep(0.05, 0.28, p) * 0.84
  const ashAscension = smoothstep(0.18, 0.58, p)
  const formationProgress = smoothstep(0.42, 0.76, p)
  // ONE continuous GPU particle system progress from ground rubble (0.0) -> Phoenix surface (1.0)
  const assemblyProgress = smoothstep(0.06, 0.76, p)
  // Spatial dissolve handoff: surface particles fade out as Phoenix solidifies, trailing embers linger through climb
  const assemblyHandoff = smoothstep(0.50, 0.98, p)
  const assemblyVisibility = (0.76 + smoothstep(0.0, 0.20, p) * 0.24) * (1.0 - smoothstep(0.94, 0.995, p))
  // Noise burn-dissolve threshold on Phoenix GLB: 1.0 = unformed/hidden -> 0.0 = fully solid
  const ashDissolve = 1.0 - smoothstep(0.48, 0.80, p)
  const riseProgress = smoothstep(0.68, 0.992, p)
  const renewalWarmth = smoothstep(0.58, 0.98, p)

  return {
    state,
    cityVisibility,
    ashAscension,
    formationProgress,
    assemblyProgress,
    assemblyHandoff,
    assemblyVisibility,
    ashDissolve,
    riseProgress,
    renewalWarmth,
    readyForFlight: p >= 0.992,
  }
}

interface OpeningCamKeyframe {
  p: number
  pos: [number, number, number]
  look: [number, number, number]
}

const OPENING_CAMERA_KEYFRAMES: readonly OpeningCamKeyframe[] = [
  // Shot 1 — Wide establishing vista of the ruined world
  { p: 0.0, pos: [0.0, 6.2, 34.0], look: [0.0, 4.0, -4.0] },
  { p: 0.22, pos: [-4.8, 7.6, 26.0], look: [0.0, 6.4, 4.5] },
  // Shot 2 — Smooth cinematic approach as particles begin gathering
  { p: 0.42, pos: [4.8, 9.2, 13.8], look: [0.0, 8.7, 5.4] },
  // Shot 3a — Three-quarter front-side Phoenix close-up (face, crest, eyes & converging wings)
  { p: 0.56, pos: [4.6, 9.5, 1.6], look: [0.0, 8.9, 5.4] },
  // Shot 3b — Three-quarter sweep around left wing as plumage solidifies & lifts
  { p: 0.72, pos: [-4.8, 10.8, 9.4], look: [0.0, 9.8, 5.4] },
  // Shot 4 — Full-wingspan formation reveal into exact Free Flight chase pose
  { p: 0.88, pos: [-1.4, 15.8, 13.4], look: [0.0, 14.2, 1.2] },
  { p: 1.0, pos: [0.0, 18.15, 12.8], look: [0.0, 16.25, -4.0] },
]

function catmullRomScalar(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t
  const t3 = t2 * t
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  )
}

/**
 * Evaluates a C1-smooth 4-shot cinematic camera choreography from initial ruined-city darkness (p = 0)
 * through approach, 3/4 Phoenix formation close-up, and full-wingspan reveal right into the exact
 * Free Flight chase camera pose at p = 1.0 (pos: (0, 18.15, 12.8), lookAt: (0, 16.25, -4.0)).
 */
export function evaluateOpeningCameraCurve(scrollProgress: number): {
  position: Vec3Tuple
  lookAt: Vec3Tuple
} {
  const p = clamp01(scrollProgress)
  const kfs = OPENING_CAMERA_KEYFRAMES
  if (p <= 0) {
    return {
      position: { x: kfs[0].pos[0], y: kfs[0].pos[1], z: kfs[0].pos[2] },
      lookAt: { x: kfs[0].look[0], y: kfs[0].look[1], z: kfs[0].look[2] },
    }
  }
  if (p >= 1) {
    const last = kfs[kfs.length - 1]
    return {
      position: { x: last.pos[0], y: last.pos[1], z: last.pos[2] },
      lookAt: { x: last.look[0], y: last.look[1], z: last.look[2] },
    }
  }

  let seg = 0
  for (let i = 0; i < kfs.length - 1; i++) {
    if (p >= kfs[i].p && p <= kfs[i + 1].p) {
      seg = i
      break
    }
  }

  const k0 = kfs[Math.max(0, seg - 1)]
  const k1 = kfs[seg]
  const k2 = kfs[seg + 1]
  const k3 = kfs[Math.min(kfs.length - 1, seg + 2)]
  const localT = clamp01((p - k1.p) / Math.max(k2.p - k1.p, 1e-6))

  return {
    position: {
      x: catmullRomScalar(k0.pos[0], k1.pos[0], k2.pos[0], k3.pos[0], localT),
      y: catmullRomScalar(k0.pos[1], k1.pos[1], k2.pos[1], k3.pos[1], localT),
      z: catmullRomScalar(k0.pos[2], k1.pos[2], k2.pos[2], k3.pos[2], localT),
    },
    lookAt: {
      x: catmullRomScalar(k0.look[0], k1.look[0], k2.look[0], k3.look[0], localT),
      y: catmullRomScalar(k0.look[1], k1.look[1], k2.look[1], k3.look[1], localT),
      z: catmullRomScalar(k0.look[2], k1.look[2], k2.look[2], k3.look[2], localT),
    },
  }
}

export function createInitialPhoenixFlightKinematics(): PhoenixFlightKinematics {
  // Spawn hovering poised above the central ruined plaza facing north toward the basin
  return {
    x: 0,
    y: 16.0,
    z: 6,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0, // yaw = 0 -> forward vector (0, 0, -1) facing North
    pitch: 0,
    bank: 0,
    speed: 0,
  }
}

export function createCheckpointFlightKinematics(): PhoenixFlightKinematics {
  // Restart poised facing the unlocked decorative Tunnel Entrance Gateway with full arch, braziers & 6 lit sockets in view
  return {
    x: 0,
    y: TUNNEL_CONSTANTS.entrancePos[1] + 0.5,
    z: TUNNEL_CONSTANTS.entrancePos[2] + 32,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    bank: 0,
    speed: 0,
  }
}

/**
 * Advances Phoenix free-flight kinematics:
 * - True hover when idle (W/S released -> horizontal speed eases smoothly to 0 in ~1s; zero drift/sink)
 * - S brakes down to 0 hover (never flies backward)
 * - W accelerates smoothly along local forward orientation
 * - A/D turn smoothly even while hovering in place, banking up to 35 deg when moving
 * - Space / Shift(C) control vertical altitude with smooth damping back to 0 when released
 * - Fixed world boundary slides & turns Phoenix gently inward without sticking or bouncing
 * - Building AABB collision slides cleanly without trapping
 */
export function stepFreeFlightKinematics(
  prev: PhoenixFlightKinematics,
  input: FlightInputState,
  dtRaw: number,
  obstacles: readonly BuildingObstacleDef[] = RUINED_BUILDING_OBSTACLES,
  allowNorthTunnelExit = false,
  worldBoundsOverride?: { boundaryRadius: number; softTurnRadius: number }
): FlightStepResult {
  const dt = Math.min(Math.max(dtRaw, 0.0001), 0.05)

  const digitalTurn = (input.left ? 1 : 0) - (input.right ? 1 : 0)
  const analogTurn = Math.max(-1, Math.min(1, input.analogTurn ?? 0))
  const turnInput = Math.max(-1, Math.min(1, digitalTurn + analogTurn))
  const verticalInput = (input.ascend ? 1 : 0) - (input.descend ? 1 : 0)

  // Local yaw turning (works identically both while flying and while hovering in place)
  let nextYaw = prev.yaw + turnInput * FLIGHT_CONFIG.yawRateRad * dt

  // Compute current horizontal forward speed scalar along heading (never negative / never reverse)
  const prevFwdX = -Math.sin(prev.yaw)
  const prevFwdZ = -Math.cos(prev.yaw)
  const currentForwardSpeed = Math.max(0, prev.vx * prevFwdX + prev.vz * prevFwdZ)

  const thrustLevel = input.forward ? 1 : clamp01(input.analogThrust ?? 0)
  const brakeLevel = input.backward ? 1 : clamp01(input.analogBrake ?? 0)

  let nextForwardSpeed = currentForwardSpeed
  if (brakeLevel > 0.001) {
    // S or joystick pull-down brakes cleanly down to a 0 hover; never flies backward
    nextForwardSpeed = Math.max(0, currentForwardSpeed - FLIGHT_CONFIG.brakeRate * brakeLevel * dt)
  } else if (thrustLevel > 0.001) {
    // Analog joystick targets proportional speed; full push or W reaches full cruiseSpeed
    const targetSpeed = FLIGHT_CONFIG.cruiseSpeed * thrustLevel
    if (currentForwardSpeed <= targetSpeed) {
      nextForwardSpeed = Math.min(
        targetSpeed,
        currentForwardSpeed + FLIGHT_CONFIG.accelRate * (0.45 + 0.55 * thrustLevel) * dt
      )
    } else {
      // Easing thumb partway back gently decelerates toward the new analog target speed
      nextForwardSpeed = lerp(
        currentForwardSpeed,
        targetSpeed,
        1 - Math.exp(-dt * FLIGHT_CONFIG.hoverDampingRate)
      )
    }
  } else {
    // Idle hover: smoothly damp horizontal speed to 0 within ~1 second
    nextForwardSpeed = currentForwardSpeed * Math.exp(-dt * FLIGHT_CONFIG.hoverDampingRate)
    if (nextForwardSpeed < 0.04) nextForwardSpeed = 0
  }

  const speedFactor = clamp01(nextForwardSpeed / FLIGHT_CONFIG.cruiseSpeed)
  const targetBank = turnInput * FLIGHT_CONFIG.maxBankRad * (0.25 + 0.75 * speedFactor)
  const nextBank = lerp(prev.bank, targetBank, 1 - Math.exp(-dt * 6.8))

  const targetPitch = verticalInput * FLIGHT_CONFIG.maxPitchRad
  const nextPitch = lerp(prev.pitch, targetPitch, 1 - Math.exp(-dt * 5.8))

  // Local forward horizontal unit vector from nextYaw (authoritative forward velocity; zero lateral drift)
  const fwdX = -Math.sin(nextYaw)
  const fwdZ = -Math.cos(nextYaw)

  let vx = fwdX * nextForwardSpeed
  let vz = fwdZ * nextForwardSpeed

  // Vertical altitude velocity: climbs/descends on Space/Shift(C), eases strictly to 0 hover on release (never sinks)
  const desiredVy = verticalInput * FLIGHT_CONFIG.verticalSpeed
  const vertBlend = 1 - Math.exp(-dt * (verticalInput !== 0 ? 6.5 : FLIGHT_CONFIG.verticalDampingRate))
  let vy = lerp(prev.vy, desiredVy, vertBlend)
  if (verticalInput === 0 && Math.abs(vy) < 0.04) vy = 0

  let x = prev.x + vx * dt
  let y = prev.y + vy * dt
  let z = prev.z + vz * dt

  // Building AABB collision pushback & tangential slide
  let collided = false
  let collidedObjectId: string | null = null
  let collidedObjectPos: [number, number, number] | null = null
  const bodyRadius = 2.1
  for (let i = 0; i < obstacles.length; i++) {
    const b = obstacles[i]
    if (y > b.height + 1.8) continue
    const dx = x - b.x
    const dz = z - b.z
    const c = Math.cos(-b.rotationY)
    const s = Math.sin(-b.rotationY)
    const lx = dx * c - dz * s
    const lz = dx * s + dz * c

    const ex = b.halfWidth + bodyRadius
    const ez = b.halfDepth + bodyRadius
    if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
      collided = true
      collidedObjectId = b.id
      collidedObjectPos = [b.x, 0, b.z]
      const penX = ex - Math.abs(lx)
      const penZ = ez - Math.abs(lz)
      const roofDelta = b.height + 1.8 - y

      if (roofDelta > 0 && roofDelta < Math.min(penX, penZ) && y > b.height - 1.5) {
        y = b.height + 1.9
        vy = Math.max(vy, 0)
      } else {
        let pushLx = 0
        let pushLz = 0
        if (penX < penZ) {
          pushLx = lx >= 0 ? penX : -penX
        } else {
          pushLz = lz >= 0 ? penZ : -penZ
        }
        const cw = Math.cos(b.rotationY)
        const sw = Math.sin(b.rotationY)
        const pushWx = pushLx * cw - pushLz * sw
        const pushWz = pushLx * sw + pushLz * cw
        x += pushWx
        z += pushWz

        // Pure tangential sliding along wall normal (no jittery bounce)
        const normLen = Math.hypot(pushWx, pushWz) || 1
        const nx = pushWx / normLen
        const nz = pushWz / normLen
        const vn = vx * nx + vz * nz
        if (vn < 0) {
          vx -= vn * nx
          vz -= vn * nz
        }
      }
    }
  }

  // Floor & ceiling fixed bounds
  let clampedBoundary = false
  if (y < WORLD_BOUNDS.minY) {
    y = WORLD_BOUNDS.minY
    vy = Math.max(0, vy)
    clampedBoundary = true
  } else if (y > WORLD_BOUNDS.maxY) {
    y = WORLD_BOUNDS.maxY
    vy = Math.min(0, vy)
    clampedBoundary = true
  }

  // Fixed circular world boundary with smooth tangential sliding & gentle inward yaw curve
  const activeBoundaryRadius = worldBoundsOverride?.boundaryRadius ?? WORLD_BOUNDS.boundaryRadius
  const activeSoftTurnRadius = worldBoundsOverride?.softTurnRadius ?? WORLD_BOUNDS.softTurnRadius
  let boundaryProximity = 0
  const inUnlockedTunnelMouth = allowNorthTunnelExit && z < -60 && Math.abs(x) < 16
  if (!inUnlockedTunnelMouth) {
    const radial = Math.hypot(x, z)
    boundaryProximity = clamp01(
      (radial - (activeSoftTurnRadius - 6)) /
        (activeBoundaryRadius - (activeSoftTurnRadius - 6))
    )
    if (radial > activeSoftTurnRadius) {
      const nx = x / radial
      const nz = z / radial
      const overflow = clamp01(
        (radial - activeSoftTurnRadius) /
          (activeBoundaryRadius - activeSoftTurnRadius)
      )

      // Gentle steering curve back inward when heading outward near the ash curtain
      const headingOutward = fwdX * nx + fwdZ * nz
      if (headingOutward > 0 && nextForwardSpeed > 0.5) {
        const crossY = fwdX * -nz - fwdZ * -nx
        const turnSign = crossY >= 0 ? 1 : -1
        nextYaw += turnSign * overflow * 1.35 * dt
      }

      if (radial >= activeBoundaryRadius) {
        x = nx * activeBoundaryRadius
        z = nz * activeBoundaryRadius
        const vOut = vx * nx + vz * nz
        if (vOut > 0) {
          vx -= vOut * nx
          vz -= vOut * nz
        }
        clampedBoundary = true
      }
    }
  }

  return {
    kinematics: {
      x,
      y,
      z,
      vx,
      vy,
      vz,
      yaw: nextYaw,
      pitch: nextPitch,
      bank: nextBank,
      speed: Math.hypot(vx, vy, vz),
    },
    collided,
    collidedObjectId,
    collidedObjectPos,
    clampedBoundary,
    boundaryProximity,
  }
}

/**
 * Finds the nearest undiscovered crystal within interaction radius using hysteresis
 * (4 W to show, 5 W to hide when already active) to prevent prompt flicker.
 */
export function findNearbyUndiscoveredCrystal(
  pos: Vec3Tuple,
  discoveredIds: ReadonlySet<string>,
  currentNearbyId: string | null = null,
  landmarks: readonly CrystalLandmarkDef[] = CRYSTAL_LANDMARKS
): { crystal: CrystalLandmarkDef; distance: number } | null {
  let best: { crystal: CrystalLandmarkDef; distance: number } | null = null
  for (let i = 0; i < landmarks.length; i++) {
    const c = landmarks[i]
    if (discoveredIds.has(c.id)) continue
    const dx = pos.x - c.position[0]
    const dy = pos.y - c.position[1]
    const dz = pos.z - c.position[2]
    const dist = Math.hypot(dx, dy, dz)
    const threshold = c.id === currentNearbyId ? c.hideRadius : c.discoverRadius
    if (dist <= threshold && (!best || dist < best.distance)) {
      best = { crystal: c, distance: dist }
    }
  }
  return best
}

/**
 * Finds the nearest undiscovered crystal anywhere in the world (for the subtle 20s guidance indicator).
 */
export function findNearestUndiscoveredCrystalGlobal(
  pos: Vec3Tuple,
  discoveredIds: ReadonlySet<string>,
  landmarks: readonly CrystalLandmarkDef[] = CRYSTAL_LANDMARKS
): { crystal: CrystalLandmarkDef; distance: number } | null {
  let best: { crystal: CrystalLandmarkDef; distance: number } | null = null
  for (let i = 0; i < landmarks.length; i++) {
    const c = landmarks[i]
    if (discoveredIds.has(c.id)) continue
    const dist = Math.hypot(
      pos.x - c.position[0],
      pos.y - c.position[1],
      pos.z - c.position[2]
    )
    if (!best || dist < best.distance) {
      best = { crystal: c, distance: dist }
    }
  }
  return best
}

/**
 * Samples the Catmull-Rom tunnel centerline at t in [0..1].
 */
export function sampleTunnelWaypoint(
  tRaw: number,
  waypoints: readonly [number, number, number][] = TUNNEL_WAYPOINTS
): { point: Vec3Tuple; tangent: Vec3Tuple } {
  const t = clamp01(tRaw)
  const segCount = waypoints.length - 1
  const scaled = t * segCount
  const idx = Math.min(segCount - 1, Math.floor(scaled))
  const localT = scaled - idx

  const p0 = waypoints[Math.max(0, idx - 1)]
  const p1 = waypoints[idx]
  const p2 = waypoints[Math.min(segCount, idx + 1)]
  const p3 = waypoints[Math.min(segCount, idx + 2)]

  const t2 = localT * localT
  const t3 = t2 * localT

  const catmull = (a: number, b: number, c: number, d: number) =>
    0.5 *
    (2 * b +
      (-a + c) * localT +
      (2 * a - 5 * b + 4 * c - d) * t2 +
      (-a + 3 * b - 3 * c + d) * t3)

  const catmullDeriv = (a: number, b: number, c: number, d: number) =>
    0.5 *
    ((-a + c) +
      2 * (2 * a - 5 * b + 4 * c - d) * localT +
      3 * (-a + 3 * b - 3 * c + d) * t2)

  const px = catmull(p0[0], p1[0], p2[0], p3[0])
  const py = catmull(p0[1], p1[1], p2[1], p3[1])
  const pz = catmull(p0[2], p1[2], p2[2], p3[2])

  const tx = catmullDeriv(p0[0], p1[0], p2[0], p3[0])
  const ty = catmullDeriv(p0[1], p1[1], p2[1], p3[1])
  const tz = catmullDeriv(p0[2], p1[2], p2[2], p3[2])
  const tLen = Math.hypot(tx, ty, tz) || 1

  return {
    point: { x: px, y: py, z: pz },
    tangent: { x: tx / tLen, y: ty / tLen, z: tz / tLen },
  }
}

/**
 * Computes true geometric progress `t` [0..1] along the curved tunnel spline
 * by projecting the Phoenix position onto sampled curve segments (NEVER timer-based).
 */
export function computeTunnelSplineProgress(
  pos: Vec3Tuple,
  waypoints: readonly [number, number, number][] = TUNNEL_WAYPOINTS,
  samples = 48
): TunnelSplineSample {
  let bestT = 0
  let bestDistSq = Infinity
  let bestPoint: Vec3Tuple = { x: waypoints[0][0], y: waypoints[0][1], z: waypoints[0][2] }
  let bestTangent: Vec3Tuple = { x: 0, y: 0, z: -1 }

  let prevSample = sampleTunnelWaypoint(0, waypoints)
  for (let i = 1; i <= samples; i++) {
    const tEnd = i / samples
    const tStart = (i - 1) / samples
    const currSample = sampleTunnelWaypoint(tEnd, waypoints)

    const ax = prevSample.point.x
    const ay = prevSample.point.y
    const az = prevSample.point.z
    const bx = currSample.point.x
    const by = currSample.point.y
    const bz = currSample.point.z

    const abx = bx - ax
    const aby = by - ay
    const abz = bz - az
    const abLenSq = abx * abx + aby * aby + abz * abz || 1e-6

    const apx = pos.x - ax
    const apy = pos.y - ay
    const apz = pos.z - az

    const segProj = clamp01((apx * abx + apy * aby + apz * abz) / abLenSq)
    const cx = ax + abx * segProj
    const cy = ay + aby * segProj
    const cz = az + abz * segProj

    const dx = pos.x - cx
    const dy = pos.y - cy
    const dz = pos.z - cz
    const distSq = dx * dx + dy * dy + dz * dz

    if (distSq < bestDistSq) {
      bestDistSq = distSq
      bestT = lerp(tStart, tEnd, segProj)
      bestPoint = { x: cx, y: cy, z: cz }
      bestTangent = segProj < 0.5 ? prevSample.tangent : currSample.tangent
    }

    prevSample = currSample
  }

  return {
    t: clamp01(bestT),
    distanceToCenterline: Math.sqrt(bestDistSq),
    closestPoint: bestPoint,
    tangent: bestTangent,
  }
}

/**
 * Constrain Phoenix smoothly inside the curved tunnel cylinder during TUNNEL_MANUAL (t < 0.5).
 */
export function constrainToTunnelCylinder(
  k: PhoenixFlightKinematics,
  sample: TunnelSplineSample,
  maxRadius = TUNNEL_CONSTANTS.tunnelRadius - 2.0
): PhoenixFlightKinematics {
  if (sample.distanceToCenterline <= maxRadius) return k
  const dx = k.x - sample.closestPoint.x
  const dy = k.y - sample.closestPoint.y
  const dz = k.z - sample.closestPoint.z
  const d = Math.hypot(dx, dy, dz) || 1
  const nx = dx / d
  const ny = dy / d
  const nz = dz / d

  const clampedX = sample.closestPoint.x + nx * maxRadius
  const clampedY = sample.closestPoint.y + ny * maxRadius
  const clampedZ = sample.closestPoint.z + nz * maxRadius

  const vDotN = k.vx * nx + k.vy * ny + k.vz * nz
  let vx = k.vx
  let vy = k.vy
  let vz = k.vz
  if (vDotN > 0) {
    vx -= vDotN * nx
    vy -= vDotN * ny
    vz -= vDotN * nz
  }

  return {
    ...k,
    x: clampedX,
    y: clampedY,
    z: clampedZ,
    vx,
    vy,
    vz,
    speed: Math.hypot(vx, vy, vz),
  }
}

/**
 * Computes damped third-person chase camera position with building obstacle pull-in,
 * floor/ceiling clamp, and fixed world boundary containment so camera never clips outside.
 */
export function computeChaseCameraTarget(
  phoenix: PhoenixFlightKinematics,
  speedNorm: number,
  obstacles: readonly BuildingObstacleDef[] = RUINED_BUILDING_OBSTACLES,
  enforceOuterBoundary = true
): { position: Vec3Tuple; lookAt: Vec3Tuple } {
  const cosP = Math.cos(phoenix.pitch)
  const fwdX = -Math.sin(phoenix.yaw) * cosP
  const fwdY = Math.sin(phoenix.pitch)
  const fwdZ = -Math.cos(phoenix.yaw) * cosP

  const followDist = 6.8 + clamp01(speedNorm) * 1.6
  const camHeight = 2.15 - phoenix.pitch * 1.1

  let camX = phoenix.x - fwdX * followDist
  let camY = Math.min(WORLD_BOUNDS.maxY - 0.8, Math.max(2.6, phoenix.y + camHeight - fwdY * 1.6))
  let camZ = phoenix.z - fwdZ * followDist

  // Never let camera cross the fixed world boundary wall
  if (enforceOuterBoundary) {
    const camRad = Math.hypot(camX, camZ)
    const maxCamRad = WORLD_BOUNDS.boundaryRadius - 1.4
    if (camRad > maxCamRad) {
      const s = maxCamRad / camRad
      camX *= s
      camZ *= s
    }
  }

  for (let step = 1; step <= 4; step++) {
    const frac = step / 4
    const sx = lerp(phoenix.x, camX, frac)
    const sy = lerp(phoenix.y, camY, frac)
    const sz = lerp(phoenix.z, camZ, frac)
    let hit = false
    for (let i = 0; i < obstacles.length; i++) {
      const b = obstacles[i]
      if (sy > b.height + 1.2) continue
      const dx = sx - b.x
      const dz = sz - b.z
      const c = Math.cos(-b.rotationY)
      const s = Math.sin(-b.rotationY)
      const lx = dx * c - dz * s
      const lz = dx * s + dz * c
      if (Math.abs(lx) < b.halfWidth + 1.1 && Math.abs(lz) < b.halfDepth + 1.1) {
        hit = true
        break
      }
    }
    if (hit) {
      const safeFrac = Math.max(0.36, (step - 0.6) / 4)
      camX = lerp(phoenix.x, camX, safeFrac)
      camY = Math.max(phoenix.y + 1.5, lerp(phoenix.y, camY, safeFrac))
      camZ = lerp(phoenix.z, camZ, safeFrac)
      break
    }
  }

  return {
    position: { x: camX, y: camY, z: camZ },
    lookAt: {
      x: phoenix.x + fwdX * 10.0,
      y: phoenix.y + 0.25 + fwdY * 4.5,
      z: phoenix.z + fwdZ * 10.0,
    },
  }
}

export function isTunnelUnlocked(discoveredCount: number, totalCount = CRYSTAL_LANDMARKS.length): boolean {
  return discoveredCount >= totalCount
}

export function distance3D(a: Vec3Tuple, b: readonly [number, number, number]): number {
  return Math.hypot(a.x - b[0], a.y - b[1], a.z - b[2])
}
