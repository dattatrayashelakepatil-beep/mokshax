import * as THREE from 'three'
import { devicePerformanceManager } from '../DevicePerformanceManager'

export type RuinedEnvMode = 'original' | 'hybrid'

export const ENV_MODE_STORAGE_KEY = 'moksha_env_mode'

export function resolveRuinedEnvMode(): RuinedEnvMode {
  if (typeof window === 'undefined') return 'original'
  try {
    const param = new URLSearchParams(window.location.search).get('envMode')
    if (param === 'hybrid' || param === 'original') return param
    const saved = window.localStorage?.getItem(ENV_MODE_STORAGE_KEY)
    if (saved === 'hybrid' || saved === 'original') return saved
  } catch {
    // ignore storage errors
  }
  return 'original'
}

const RUIN_CARD_VERTEX = /* glsl */ `
  uniform vec2 uParallax;
  uniform float uParallaxStrength;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vViewDist;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    // Subtle depth-scaled horizontal parallax without detaching grounded base
    float heightFactor = smoothstep(0.0, 1.0, uv.y);
    wp.x += uParallax.x * uParallaxStrength * (0.35 + 0.65 * heightFactor);
    wp.z += uParallax.y * uParallaxStrength * (0.35 + 0.65 * heightFactor);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vec4 mvPos = viewMatrix * wp;
    vViewDist = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`

const RUIN_CARD_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uRenewal;
  uniform float uVisibility;
  uniform float uEmberGlow;
  uniform float uFogDensity;
  uniform vec3 uFogColor;
  uniform float uGroundFade;
  uniform float uIsSkyline;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vViewDist;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    if (tex.a < 0.03) discard;

    // Ground-contact blend & soft horizontal edge feathering so 2.5D cutouts never show rectangular borders
    float baseBlend = uGroundFade > 0.0 ? smoothstep(0.0, uGroundFade, vUv.y) : 1.0;
    float sideFade = uIsSkyline > 0.5 ? 1.0 : (smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x));
    float skyTopFade = uIsSkyline > 0.5 ? smoothstep(1.0, 0.72, vUv.y) : 1.0;

    // Grazing-angle dissolve: if camera approaches an oblique/edge-on angle, soften into haze instead of exposing a flat edge
    float angleFade = 1.0;
    if (uIsSkyline < 0.5) {
      vec3 viewDir = normalize(cameraPosition - vWorldPos);
      float facing = abs(dot(viewDir, normalize(vWorldNormal)));
      angleFade = smoothstep(0.16, 0.42, facing);
    }

    float alpha = tex.a * uVisibility * baseBlend * sideFade * skyTopFade * angleFade;
    if (alpha < 0.02) discard;

    // Grade to MOKSHA obsidian / burnt-orange / molten-gold palette
    vec3 col = tex.rgb;
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 warmTint = mix(vec3(0.72, 0.52, 0.38), vec3(1.08, 0.82, 0.54), uRenewal);
    col = mix(vec3(lum) * warmTint, col * warmTint, 0.78);

    // Subtle warm ember rim lift on sunlit/upper edges
    float emberPulse = 0.85 + 0.15 * sin(uTime * 1.4 + vWorldPos.x * 0.08 + vWorldPos.z * 0.08);
    float fireZone = smoothstep(0.55, 0.08, vUv.y) * uEmberGlow * emberPulse;
    col += vec3(0.26, 0.08, 0.015) * fireZone * (1.0 - uIsSkyline * 0.5);

    // Atmospheric distance fog matching RisesFromAshesWorld
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vViewDist * vViewDist);
    float maxFog = uIsSkyline > 0.5 ? 0.36 : 0.88;
    if (uIsSkyline > 0.5) {
      col *= 1.32;
    }
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, maxFog));

    gl_FragColor = vec4(col, alpha);
  }
`

const SMOKE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying float vViewDist;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vec4 mvPos = viewMatrix * wp;
    vViewDist = -mvPos.z;
    gl_Position = projectionMatrix * mvPos;
  }
`

const SMOKE_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uRenewal;
  uniform float uPhase;
  uniform vec3 uFogColor;
  varying vec2 vUv;
  varying float vViewDist;

  void main() {
    vec2 uv = vUv;
    uv.x += sin(uTime * 0.08 + uPhase) * 0.03;
    vec4 tex = texture2D(uMap, uv);
    if (tex.a < 0.015) discard;

    float edgeFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x) *
                     smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
    float distFade = smoothstep(18.0, 36.0, vViewDist) * smoothstep(170.0, 110.0, vViewDist);
    float alpha = tex.a * uOpacity * edgeFade * distFade;
    if (alpha < 0.01) discard;

    vec3 col = mix(tex.rgb * vec3(0.88, 0.72, 0.58), tex.rgb * vec3(1.08, 0.84, 0.62), uRenewal);
    col = mix(col, uFogColor, 0.25);
    gl_FragColor = vec4(col, alpha);
  }
`

interface RuinCardPlacement {
  textureKey: 'midground' | 'column' | 'arch' | 'stairs' | 'entablature'
  x: number
  y: number
  z: number
  width: number
  height: number
  rotY: number
  parallaxStrength: number
  groundFade: number
  minTier?: 'performance' | 'balanced' | 'high'
}

const HYBRID_RUIN_PLACEMENTS: readonly RuinCardPlacement[] = [
  // Midground Cathedrals (64m - 76m radius) — placed outside the 58m camera-safe basin & oriented inward toward (0,0)
  { textureKey: 'midground', x: -56, y: 16.0, z: -42, width: 46, height: 32, rotY: 0.92, parallaxStrength: 0.22, groundFade: 0.09 },
  { textureKey: 'midground', x: 56, y: 16.5, z: -42, width: 46, height: 33, rotY: -0.92, parallaxStrength: 0.22, groundFade: 0.09 },
  { textureKey: 'midground', x: -68, y: 15.5, z: 14, width: 44, height: 30, rotY: 1.77, parallaxStrength: 0.20, groundFade: 0.09 },
  { textureKey: 'midground', x: 68, y: 15.5, z: 16, width: 44, height: 30, rotY: -1.80, parallaxStrength: 0.20, groundFade: 0.09 },
  { textureKey: 'midground', x: -42, y: 15.0, z: 58, width: 42, height: 29, rotY: 2.51, parallaxStrength: 0.18, groundFade: 0.09, minTier: 'balanced' },
  { textureKey: 'midground', x: 42, y: 15.0, z: 58, width: 42, height: 29, rotY: -2.51, parallaxStrength: 0.18, groundFade: 0.09, minTier: 'balanced' },

  // Separated Foreground Debris Structures (44m - 58m outer perimeter) — frames the 3D basin without entering fly-around zones
  { textureKey: 'column', x: -42, y: 5.0, z: -26, width: 12.5, height: 11.5, rotY: 1.01, parallaxStrength: 0.34, groundFade: 0.08 },
  { textureKey: 'arch', x: 44, y: 6.0, z: -24, width: 13.0, height: 12.0, rotY: -1.07, parallaxStrength: 0.34, groundFade: 0.08 },
  { textureKey: 'stairs', x: -46, y: 4.8, z: 24, width: 12.5, height: 11.2, rotY: 2.05, parallaxStrength: 0.32, groundFade: 0.08 },
  { textureKey: 'entablature', x: 46, y: 5.8, z: 26, width: 12.0, height: 12.6, rotY: -2.08, parallaxStrength: 0.32, groundFade: 0.08 },
  { textureKey: 'arch', x: -24, y: 5.8, z: -60, width: 13.5, height: 12.4, rotY: 0.38, parallaxStrength: 0.28, groundFade: 0.08, minTier: 'balanced' },
  { textureKey: 'entablature', x: 24, y: 5.8, z: -60, width: 13.0, height: 13.5, rotY: -0.38, parallaxStrength: 0.28, groundFade: 0.08, minTier: 'balanced' },
  { textureKey: 'column', x: 52, y: 5.2, z: -2, width: 12.0, height: 11.2, rotY: -1.53, parallaxStrength: 0.30, groundFade: 0.08, minTier: 'high' },
  { textureKey: 'stairs', x: -52, y: 5.0, z: -4, width: 12.5, height: 11.2, rotY: 1.49, parallaxStrength: 0.30, groundFade: 0.08, minTier: 'high' },
]

interface SmokeLayerDef {
  x: number
  y: number
  z: number
  w: number
  h: number
  rotY: number
  phase: number
}

const SMOKE_LAYERS: readonly SmokeLayerDef[] = [
  { x: -26, y: 7.5, z: -34, w: 46, h: 21, rotY: 0.22, phase: 0.4 },
  { x: 28, y: 8.5, z: -36, w: 48, h: 22, rotY: -0.24, phase: 1.7 },
  { x: 0, y: 10.5, z: -68, w: 66, h: 28, rotY: 0.0, phase: 2.9 },
  { x: -42, y: 11.0, z: 8, w: 52, h: 24, rotY: 1.25, phase: 3.8 },
  { x: 42, y: 11.0, z: 10, w: 52, h: 24, rotY: -1.25, phase: 4.6 },
  { x: 0, y: 9.0, z: 46, w: 56, h: 24, rotY: 3.14, phase: 5.5 },
]

export class Hybrid25DEnvironment {
  public readonly group = new THREE.Group()

  private readonly geometries: THREE.BufferGeometry[] = []
  private readonly materials: THREE.ShaderMaterial[] = []
  private readonly textures: THREE.Texture[] = []
  private readonly ruinMaterials: THREE.ShaderMaterial[] = []
  private readonly smokeMaterials: THREE.ShaderMaterial[] = []
  private readonly parallaxVec = new THREE.Vector2(0, 0)
  private readonly fogColor = new THREE.Color('#100c09')
  private readonly fogDark = new THREE.Color('#100c09')
  private readonly fogWarm = new THREE.Color('#1d130b')
  private readonly groundShaderUniforms: {
    uGroundTex: { value: THREE.Texture | null }
    uHasGroundTex: { value: number }
  }
  private groundTexture: THREE.Texture | null = null
  private readyPromise: Promise<void>
  private disposed = false

  constructor(
    groundShaderUniforms: {
      uGroundTex: { value: THREE.Texture | null }
      uHasGroundTex: { value: number }
    },
    isLowBudget: boolean
  ) {
    this.groundShaderUniforms = groundShaderUniforms
    this.group.name = 'RisesFromAshes_Hybrid25D'
    this.readyPromise = this.initAssets(isLowBudget)
  }

  private async initAssets(isLowBudget: boolean): Promise<void> {
    const loader = new THREE.TextureLoader()
    const profile = devicePerformanceManager.getProfile()
    const maxAniso = Math.min(4, profile.anisotropyCap)

    const loadTex = (url: string, repeat = false): Promise<THREE.Texture | null> =>
      new Promise((resolve) => {
        loader.load(
          url,
          (tex) => {
            if (this.disposed) {
              tex.dispose()
              resolve(null)
              return
            }
            tex.colorSpace = THREE.SRGBColorSpace
            tex.generateMipmaps = true
            tex.minFilter = THREE.LinearMipmapLinearFilter
            tex.magFilter = THREE.LinearFilter
            tex.anisotropy = maxAniso
            if (repeat) {
              tex.wrapS = THREE.RepeatWrapping
              tex.wrapT = THREE.RepeatWrapping
            } else {
              tex.wrapS = THREE.ClampToEdgeWrapping
              tex.wrapT = THREE.ClampToEdgeWrapping
            }
            tex.needsUpdate = true
            this.textures.push(tex)
            resolve(tex)
          },
          undefined,
          () => resolve(null)
        )
      })

    // Phase A: Ground + Distant Skyline + Midground (essential spatial horizon)
    const [groundTex, skylineTex, midgroundTex] = await Promise.all([
      loadTex('/assets/world/2.5d/ash_ground.webp', true),
      loadTex('/assets/world/2.5d/distant_city.webp', true),
      loadTex('/assets/world/2.5d/midground_ruins.webp', false),
    ])
    if (this.disposed) return

    if (groundTex) {
      this.groundTexture = groundTex
      this.groundShaderUniforms.uGroundTex.value = groundTex
      this.groundShaderUniforms.uHasGroundTex.value = 1.0
    }

    if (skylineTex) {
      // 360-degree panoramic horizon ring so turning/banking never shows plane edges or gaps
      skylineTex.repeat.set(3, 1)
      const skyGeo = new THREE.CylinderGeometry(148, 154, 42, 48, 1, true)
      skyGeo.scale(-1, 1, 1)
      this.geometries.push(skyGeo)

      const skyMat = this.createRuinCardMaterial(skylineTex, 0.08, 0.0, 1.0)
      skyMat.depthWrite = false
      const skyMesh = new THREE.Mesh(skyGeo, skyMat)
      skyMesh.position.y = 18.0
      skyMesh.renderOrder = 0
      this.group.add(skyMesh)
    }

    // Phase B: Foreground separated debris + atmospheric smoke layers
    const [colTex, archTex, stairsTex, entabTex, smokeTex] = await Promise.all([
      loadTex('/assets/world/2.5d/debris_column.webp', false),
      loadTex('/assets/world/2.5d/debris_arch.webp', false),
      loadTex('/assets/world/2.5d/debris_stairs.webp', false),
      loadTex('/assets/world/2.5d/debris_entablature.webp', false),
      loadTex('/assets/world/2.5d/atmospheric_layers.webp', false),
    ])
    if (this.disposed) return

    const texMap: Record<RuinCardPlacement['textureKey'], THREE.Texture | null> = {
      midground: midgroundTex,
      column: colTex,
      arch: archTex,
      stairs: stairsTex,
      entablature: entabTex,
    }

    const tierRank = isLowBudget || profile.tier === 'performance' ? 0 : profile.tier === 'balanced' ? 1 : 2
    const unitPlane = new THREE.PlaneGeometry(1, 1)
    this.geometries.push(unitPlane)

    for (const p of HYBRID_RUIN_PLACEMENTS) {
      const reqRank = p.minTier === 'high' ? 2 : p.minTier === 'balanced' ? 1 : 0
      if (tierRank < reqRank) continue
      const tex = texMap[p.textureKey]
      if (!tex) continue

      const mat = this.createRuinCardMaterial(tex, p.parallaxStrength, p.groundFade, 0.0)
      const mesh = new THREE.Mesh(unitPlane, mat)
      mesh.position.set(p.x, p.y, p.z)
      mesh.scale.set(p.width, p.height, 1)
      mesh.rotation.y = p.rotY
      mesh.renderOrder = 1
      this.group.add(mesh)
    }

    if (smokeTex) {
      const smokeBudget = tierRank === 0 ? 3 : tierRank === 1 ? 5 : SMOKE_LAYERS.length
      for (let i = 0; i < smokeBudget; i++) {
        const s = SMOKE_LAYERS[i]
        const sMat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: {
            uMap: { value: smokeTex },
            uTime: { value: 0 },
            uOpacity: { value: 0.24 },
            uRenewal: { value: 0 },
            uPhase: { value: s.phase },
            uFogColor: { value: this.fogColor },
          },
          vertexShader: SMOKE_VERTEX,
          fragmentShader: SMOKE_FRAGMENT,
        })
        this.materials.push(sMat)
        this.smokeMaterials.push(sMat)
        const sMesh = new THREE.Mesh(unitPlane, sMat)
        sMesh.position.set(s.x, s.y, s.z)
        sMesh.scale.set(s.w, s.h, 1)
        sMesh.rotation.y = s.rotY
        sMesh.renderOrder = 2
        this.group.add(sMesh)
      }
    }
  }

  private createRuinCardMaterial(
    tex: THREE.Texture,
    parallaxStrength: number,
    groundFade: number,
    isSkyline: number
  ): THREE.ShaderMaterial {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: isSkyline < 0.5,
      side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: tex },
        uTime: { value: 0 },
        uRenewal: { value: 0 },
        uVisibility: { value: 0.92 },
        uEmberGlow: { value: 0.35 },
        uFogDensity: { value: 0.0115 },
        uFogColor: { value: this.fogColor },
        uParallax: { value: this.parallaxVec },
        uParallaxStrength: { value: parallaxStrength },
        uGroundFade: { value: groundFade },
        uIsSkyline: { value: isSkyline },
      },
      vertexShader: RUIN_CARD_VERTEX,
      fragmentShader: RUIN_CARD_FRAGMENT,
    })
    this.materials.push(mat)
    this.ruinMaterials.push(mat)
    return mat
  }

  public whenReady(): Promise<void> {
    return this.readyPromise
  }

  public update(params: {
    time: number
    cityVisibility: number
    ashAscension: number
    formationProgress: number
    renewalWarmth: number
    cameraPos: THREE.Vector3
  }): void {
    const { time, cityVisibility, ashAscension, formationProgress, renewalWarmth, cameraPos } = params

    // Subtle bounded camera-relative parallax vector (clamped so planes never drift off-base)
    this.parallaxVec.set(
      THREE.MathUtils.clamp(-cameraPos.x * 0.04, -3.0, 3.0),
      THREE.MathUtils.clamp(-cameraPos.z * 0.03, -2.5, 2.5)
    )
    this.fogColor.copy(this.fogDark).lerp(this.fogWarm, renewalWarmth * 0.85)
    const emberGlow = 0.25 + ashAscension * 0.45 + formationProgress * 0.4 + renewalWarmth * 0.25
    const vis = 0.45 + cityVisibility * 0.55

    for (let i = 0; i < this.ruinMaterials.length; i++) {
      const u = this.ruinMaterials[i].uniforms
      u.uTime.value = time
      u.uRenewal.value = renewalWarmth
      u.uVisibility.value = vis
      u.uEmberGlow.value = emberGlow
    }

    const smokeOp = 0.14 + cityVisibility * 0.14
    for (let i = 0; i < this.smokeMaterials.length; i++) {
      const u = this.smokeMaterials[i].uniforms
      u.uTime.value = time
      u.uOpacity.value = smokeOp
      u.uRenewal.value = renewalWarmth
    }
  }

  public dispose(): void {
    this.disposed = true
    this.groundShaderUniforms.uGroundTex.value = null
    this.groundShaderUniforms.uHasGroundTex.value = 0.0
    if (this.groundTexture) {
      this.groundTexture.dispose()
      this.groundTexture = null
    }
    for (const g of this.geometries) g.dispose()
    for (const m of this.materials) m.dispose()
    for (const t of this.textures) t.dispose()
    this.ruinMaterials.length = 0
    this.smokeMaterials.length = 0
    this.group.clear()
  }
}
