import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import {
  HYBRID_3D_OBSTACLES,
  RUINED_BUILDING_OBSTACLES,
  TUNNEL_CONSTANTS,
  WORLD_BOUNDS,
  type BuildingArchetype,
  type BuildingObstacleDef,
} from './risesFromAshesLogic'
import { Hybrid25DEnvironment, resolveRuinedEnvMode, type RuinedEnvMode } from './Hybrid25DEnvironment'

function seededRandom(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/**
 * Generates a lightweight procedural weathered concrete, masonry, soot & crack CanvasTexture
 * once on startup (zero network cost, crisp architectural texture without plain flat boxes).
 */
function createWeatheredRuinTexture(variant: 'concrete' | 'brick'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const rng = seededRandom(variant === 'concrete' ? 44109 : 88217)
    ctx.fillStyle = variant === 'concrete' ? '#241e19' : '#261c17'
    ctx.fillRect(0, 0, 256, 256)

    // Masonry / concrete panel joints
    if (variant === 'brick') {
      ctx.strokeStyle = 'rgba(10, 8, 7, 0.55)'
      ctx.lineWidth = 1.5
      for (let y = 0; y < 256; y += 16) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(256, y)
        ctx.stroke()
        const offset = (y / 16) % 2 === 0 ? 0 : 16
        for (let x = offset; x < 256; x += 32) {
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x, y + 16)
          ctx.stroke()
        }
      }
    } else {
      ctx.strokeStyle = 'rgba(12, 9, 8, 0.4)'
      ctx.lineWidth = 2
      for (let y = 0; y < 256; y += 48) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(256, y)
        ctx.stroke()
      }
    }

    // Soot streaks & weathered patches
    for (let i = 0; i < 65; i++) {
      const gx = rng() * 256
      const gy = rng() * 256
      const r = 10 + rng() * 34
      const grad = ctx.createRadialGradient(gx, gy, 1, gx, gy, r)
      const isDark = rng() > 0.35
      grad.addColorStop(0, isDark ? 'rgba(8, 6, 5, 0.38)' : 'rgba(66, 55, 45, 0.22)')
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = grad
      ctx.fillRect(gx - r, gy - r, r * 2, r * 2)
    }

    // Vertical soot staining from broken rooflines
    const topSoot = ctx.createLinearGradient(0, 0, 0, 120)
    topSoot.addColorStop(0, 'rgba(5, 4, 4, 0.62)')
    topSoot.addColorStop(1, 'rgba(5, 4, 4, 0)')
    ctx.fillStyle = topSoot
    ctx.fillRect(0, 0, 256, 120)

    // Jagged fracture cracks
    ctx.strokeStyle = 'rgba(6, 5, 4, 0.72)'
    ctx.lineWidth = 1.4
    for (let c = 0; c < 12; c++) {
      let cx = rng() * 256
      let cy = rng() * 256
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      for (let seg = 0; seg < 6; seg++) {
        cx += (rng() - 0.5) * 26
        cy += (rng() - 0.35) * 24
        ctx.lineTo(cx, cy)
      }
      ctx.stroke()
    }
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(2, 3)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export class RuinedCityEnvironment {
  public readonly group = new THREE.Group()

  private readonly groundMat: THREE.ShaderMaterial
  private readonly ashMat: THREE.ShaderMaterial
  private readonly smokeMat: THREE.ShaderMaterial
  private readonly boundaryCurtainMat: THREE.ShaderMaterial
  private readonly cityAmbient: THREE.HemisphereLight
  private readonly ruinMoonLight: THREE.DirectionalLight
  private readonly renewalSunLight: THREE.DirectionalLight
  private readonly centralEmberLight: THREE.PointLight
  private readonly interiorEmberLights: THREE.PointLight[] = []
  private readonly legacyRuinGroup = new THREE.Group()
  private readonly secondaryEffectsGroup = new THREE.Group()
  private readonly blenderKitGroup = new THREE.Group()
  private legacyRevealCursor = 0
  private secondaryRevealCursor = 0
  private blenderKitRevealAllowed = false
  private attachQueue: Promise<void> = Promise.resolve()
  private readonly groundMesh: THREE.Mesh
  private readonly emberKitMaterials: THREE.MeshStandardMaterial[] = []
  private readonly rubblePlacements: THREE.Matrix4[] = []
  private kitReadyPromise: Promise<void> = Promise.resolve()
  private readonly envMode: RuinedEnvMode
  private hybrid25d: Hybrid25DEnvironment | null = null
  private disposed = false

  private readonly geometries: THREE.BufferGeometry[] = []
  private readonly materials: THREE.Material[] = []
  private readonly textures: THREE.Texture[] = []

  constructor(isSoftwareGl = false, isMobileQuality = false) {
    this.envMode = resolveRuinedEnvMode()
    this.group.name = 'RisesFromAshes_RuinedCity'
    this.legacyRuinGroup.name = 'RisesFromAshes_LegacyFallbackRuins'
    this.legacyRuinGroup.visible = false
    this.secondaryEffectsGroup.name = 'RisesFromAshes_SecondaryEffects'
    this.secondaryEffectsGroup.visible = false
    this.blenderKitGroup.name = 'RisesFromAshes_BlenderKitRuins'
    this.blenderKitGroup.visible = false
    this.group.add(this.legacyRuinGroup, this.secondaryEffectsGroup, this.blenderKitGroup)
    const rng = seededRandom(108941)
    const lowBudget = isSoftwareGl || isMobileQuality

    // 1. Scarred obsidian ground with smoldering ember fissures
    const groundSegs = lowBudget ? 28 : 48
    const groundGeo = new THREE.PlaneGeometry(360, 360, groundSegs, groundSegs)
    groundGeo.rotateX(-Math.PI / 2)
    const posAttr = groundGeo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < posAttr.count; i++) {
      const gx = posAttr.getX(i)
      const gz = posAttr.getZ(i)
      const dist = Math.hypot(gx, gz)
      const basin = Math.min(1, dist / 95)
      const undulation =
        Math.sin(gx * 0.055) * Math.cos(gz * 0.055) * 0.65 +
        Math.sin(gx * 0.14 + gz * 0.09) * 0.28
      const corridorFlat = gz < -48 && Math.abs(gx) < 20 ? 0.15 : 1.0
      const edgeRise = Math.pow(Math.max(0, basin - 0.64), 2) * 14.0 * corridorFlat
      posAttr.setY(i, undulation * Math.min(1, dist / 24) * corridorFlat + edgeRise)
    }
    groundGeo.computeVertexNormals()
    this.geometries.push(groundGeo)

    this.groundMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uEmberGlow: { value: 0.24 },
        uRenewal: { value: 0.0 },
        uGroundTex: { value: null },
        uHasGroundTex: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uEmberGlow;
        uniform float uRenewal;
        uniform sampler2D uGroundTex;
        uniform float uHasGroundTex;
        varying vec3 vWorldPos;
        varying vec3 vNormal;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          vec2 uv = vWorldPos.xz * 0.075;
          float n1 = noise(uv);
          float n2 = noise(uv * 2.6 + vec2(3.1, -1.7));
          float cracks = abs(n1 - 0.5) * 2.0;
          float fissure = smoothstep(0.06, 0.0, cracks) * smoothstep(90.0, 14.0, length(vWorldPos.xz));

          vec3 darkBasalt = vec3(0.06, 0.048, 0.04);
          vec3 ashDust = vec3(0.125, 0.102, 0.086);
          vec3 baseCol = mix(darkBasalt, ashDust, n2 * 0.65);

          if (uHasGroundTex > 0.5) {
            vec3 texCol = texture2D(uGroundTex, vWorldPos.xz * 0.055).rgb;
            baseCol = mix(texCol * 0.58, baseCol, 0.22);
          }

          vec3 sunDir = normalize(vec3(0.35, 0.72, -0.55));
          float diff = max(dot(normalize(vNormal), sunDir), 0.0);
          baseCol += vec3(0.14, 0.085, 0.04) * diff * (0.24 + uRenewal * 0.76);

          float pulse = 0.72 + 0.28 * sin(uTime * 1.45 + vWorldPos.x * 0.25 + vWorldPos.z * 0.22);
          vec3 emberCol = mix(vec3(0.78, 0.24, 0.04), vec3(1.0, 0.58, 0.16), uRenewal);
          baseCol += emberCol * fissure * uEmberGlow * pulse * 1.1;

          float distFade = smoothstep(148.0, 42.0, length(vWorldPos.xz));
          vec3 horizonCol = mix(vec3(0.062, 0.047, 0.036), vec3(0.115, 0.076, 0.046), uRenewal);
          vec3 finalCol = mix(horizonCol, baseCol, distFade);

          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
    })
    this.materials.push(this.groundMat)

    this.groundMesh = new THREE.Mesh(groundGeo, this.groundMat)
    this.group.add(this.groundMesh)

    // 2. Shared textured architectural materials (concrete, charred brick, steel girders, dark window voids)
    const concreteTex = createWeatheredRuinTexture('concrete')
    const brickTex = createWeatheredRuinTexture('brick')
    this.textures.push(concreteTex, brickTex)

    const concreteMat = new THREE.MeshStandardMaterial({
      color: '#463b33',
      map: concreteTex,
      roughness: 0.92,
      metalness: 0.06,
    })
    const brickMat = new THREE.MeshStandardMaterial({
      color: '#3c2e26',
      map: brickTex,
      roughness: 0.94,
      metalness: 0.05,
    })
    const charredMat = new THREE.MeshStandardMaterial({
      color: '#1b1612',
      roughness: 0.96,
      metalness: 0.08,
    })
    const windowVoidMat = new THREE.MeshStandardMaterial({
      color: '#070605',
      roughness: 0.98,
      metalness: 0.0,
    })
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#2e2018',
      roughness: 0.72,
      metalness: 0.62,
    })
    const emberCoreMat = new THREE.MeshBasicMaterial({
      color: '#ff7d24',
      transparent: true,
      opacity: 0.68,
    })
    this.materials.push(concreteMat, brickMat, charredMat, windowVoidMat, steelMat, emberCoreMat)

    // Shared unit primitive geometries (minimizes draw calls & memory)
    const unitBox = new THREE.BoxGeometry(1, 1, 1)
    const unitCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 10)
    const domeGeo = new THREE.SphereGeometry(1, 18, 12, 0, Math.PI * 1.45, 0, Math.PI * 0.56)
    const archGeo = new THREE.TorusGeometry(1, 0.24, 8, 16, Math.PI)
    const rebarGeo = new THREE.CylinderGeometry(0.06, 0.06, 1, 5)
    const rubbleGeo = new THREE.DodecahedronGeometry(1, 0)
    this.geometries.push(unitBox, unitCyl, domeGeo, archGeo, rebarGeo, rubbleGeo)

    // 3. Layer 1 — Detailed Modular Ruins (all 6 Distinct Archetypes batched into shared InstancedMeshes!)
    const buckets: Record<string, THREE.Matrix4[]> = {
      concreteBox: [],
      brickBox: [],
      charredBox: [],
      windowVoidBox: [],
      steelBox: [],
      concreteCyl: [],
      brickCyl: [],
      rebar: [],
      arch: [],
      dome: [],
      rubbleCharred: [],
      emberCore: [],
    }
    // Rely on centralEmberLight + OW_EmberFissure emissive materials rather than extra PointLights
    // so MeshStandardMaterial shaders stay compact and share one constant light count.
    const maxInteriorLights = 0
    for (let i = 0; i < RUINED_BUILDING_OBSTACLES.length; i++) {
      const b = RUINED_BUILDING_OBSTACLES[i]
      this.collectModularRuinInstances(b, rng, buckets, maxInteriorLights)
    }

    const bucketDefs: Array<[keyof typeof buckets, THREE.BufferGeometry, THREE.Material]> = [
      ['concreteBox', unitBox, concreteMat],
      ['brickBox', unitBox, brickMat],
      ['charredBox', unitBox, charredMat],
      ['windowVoidBox', unitBox, windowVoidMat],
      ['steelBox', unitBox, steelMat],
      ['concreteCyl', unitCyl, concreteMat],
      ['brickCyl', unitCyl, brickMat],
      ['rebar', rebarGeo, steelMat],
      ['arch', archGeo, concreteMat],
      ['dome', domeGeo, concreteMat],
      ['rubbleCharred', rubbleGeo, charredMat],
      ['emberCore', rubbleGeo, emberCoreMat],
    ]
    for (const [key, geo, mat] of bucketDefs) {
      const matrices = buckets[key]
      if (matrices.length === 0) continue
      const inst = new THREE.InstancedMesh(geo, mat, matrices.length)
      for (let i = 0; i < matrices.length; i++) {
        inst.setMatrixAt(i, matrices[i])
      }
      inst.instanceMatrix.needsUpdate = true
      inst.visible = false
      this.legacyRuinGroup.add(inst)
    }

    // 4. Layer 2 — Medium-Detail Mid-Ring Ruined Blocks + Fixed Boundary Perimeter Wall (InstancedMesh)
    const dummy = new THREE.Object3D()
    const wallSegments = lowBudget ? 28 : 44
    const boundaryWallInst = new THREE.InstancedMesh(unitBox, charredMat, wallSegments)
    for (let i = 0; i < wallSegments; i++) {
      const angle = (i / wallSegments) * Math.PI * 2
      const nx = Math.sin(angle)
      const nz = -Math.cos(angle)
      // Leave clean opening around the North Tunnel Gateway (z < -75, |x| < 16)
      if (nz < -0.92 && Math.abs(nx) < 0.24) {
        dummy.position.set(0, -30, 0)
        dummy.scale.set(0.01, 0.01, 0.01)
        dummy.updateMatrix()
        boundaryWallInst.setMatrixAt(i, dummy.matrix)
        continue
      }
      const r = WORLD_BOUNDS.boundaryRadius + 2.2
      const h = 6.5 + rng() * 11.5
      const w = 11.5 + rng() * 4.0
      const d = 2.6 + rng() * 1.8
      dummy.position.set(nx * r, h * 0.5 - 0.8, nz * r)
      dummy.rotation.set((rng() - 0.5) * 0.08, -angle, (rng() - 0.5) * 0.12)
      dummy.scale.set(w, h, d)
      dummy.updateMatrix()
      boundaryWallInst.setMatrixAt(i, dummy.matrix)
    }
    boundaryWallInst.instanceMatrix.needsUpdate = true
    if (this.envMode === 'original') {
      this.group.add(boundaryWallInst)
    }

    // 5. Visible Amber Ash Curtain around the fixed world boundary (fades in smoothly as player approaches)
    const curtainGeo = new THREE.CylinderGeometry(
      WORLD_BOUNDS.boundaryRadius + 0.5,
      WORLD_BOUNDS.boundaryRadius + 0.5,
      54,
      48,
      1,
      true
    )
    this.geometries.push(curtainGeo)
    this.boundaryCurtainMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uProximity: { value: 0.12 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uProximity;
        varying vec2 vUv;
        varying vec3 vWorldPos;

        void main() {
          // Leave clean opening at North tunnel gateway (z < -70 and |x| < 16)
          if (vWorldPos.z < -68.0 && abs(vWorldPos.x) < 16.5) discard;

          float drift = 0.5 + 0.5 * sin(vUv.x * 64.0 + uTime * 0.65 + sin(vUv.y * 14.0 - uTime * 1.1));
          float wisps = 0.5 + 0.5 * sin(vUv.x * 28.0 - uTime * 0.4 + vUv.y * 9.0);
          float verticalFade = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.2, vUv.y);
          float alpha = verticalFade * (0.28 + drift * wisps * 0.72) * (0.045 + uProximity * 0.36);
          vec3 col = mix(vec3(0.45, 0.24, 0.08), vec3(0.98, 0.64, 0.22), drift);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    })
    this.materials.push(this.boundaryCurtainMat)
    const curtainMesh = new THREE.Mesh(curtainGeo, this.boundaryCurtainMat)
    curtainMesh.position.y = 25
    curtainMesh.renderOrder = 3
    curtainMesh.visible = false
    this.secondaryEffectsGroup.add(curtainMesh)

    // 6. Layer 3 — Distant Skyline Silhouettes (InstancedMesh, low poly, simpler on mobile)
    const skylineCount = lowBudget ? 16 : 34
    const skylineInst = new THREE.InstancedMesh(unitBox, charredMat, skylineCount)
    for (let i = 0; i < skylineCount; i++) {
      const angle = (i / skylineCount) * Math.PI * 2 + (rng() - 0.5) * 0.14
      const nx = Math.sin(angle)
      const nz = -Math.cos(angle)
      if (nz < -0.78 && Math.abs(nx) < 0.32) {
        dummy.scale.set(0.01, 0.01, 0.01)
        dummy.position.set(0, -30, 0)
        dummy.updateMatrix()
        skylineInst.setMatrixAt(i, dummy.matrix)
        continue
      }
      const radius = 108 + rng() * 44
      const h = 28 + rng() * 52
      const w = 10 + rng() * 16
      const d = 9 + rng() * 14
      dummy.position.set(nx * radius, h * 0.5 - 2.0, nz * radius)
      dummy.rotation.set((rng() - 0.5) * 0.05, rng() * Math.PI, (rng() - 0.5) * 0.05)
      dummy.scale.set(w, h, d)
      dummy.updateMatrix()
      skylineInst.setMatrixAt(i, dummy.matrix)
    }
    skylineInst.instanceMatrix.needsUpdate = true
    skylineInst.visible = false
    if (this.envMode === 'original') {
      this.secondaryEffectsGroup.add(skylineInst)
    }

    // 7. Scattered Street & Base Rubble Debris (InstancedMesh)
    const rubbleCount = lowBudget ? 78 : 190
    const rubbleMat = new THREE.MeshStandardMaterial({
      color: '#1b1612',
      roughness: 0.95,
      metalness: 0.05,
    })
    this.materials.push(rubbleMat)
    const rubbleInst = new THREE.InstancedMesh(rubbleGeo, rubbleMat, rubbleCount)
    for (let i = 0; i < rubbleCount; i++) {
      let rx: number
      let rz: number
      if (i < 72) {
        // Cluster rubble naturally around modular building bases
        const b = RUINED_BUILDING_OBSTACLES[i % RUINED_BUILDING_OBSTACLES.length]
        const ang = rng() * Math.PI * 2
        const offset = Math.max(b.halfWidth, b.halfDepth) + 1.0 + rng() * 3.8
        rx = b.x + Math.cos(ang) * offset
        rz = b.z + Math.sin(ang) * offset
      } else {
        const angle = rng() * Math.PI * 2
        const dist = 8 + rng() * 76
        rx = Math.cos(angle) * dist
        rz = Math.sin(angle) * dist
      }
      if (Math.hypot(rx, rz - 4) < 7.5) {
        rx += 12
        rz += 10
      }
      dummy.position.set(rx, 0.25 + rng() * 0.85, rz)
      dummy.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI)
      dummy.scale.set(0.6 + rng() * 2.2, 0.35 + rng() * 1.1, 0.55 + rng() * 1.9)
      dummy.updateMatrix()
      this.rubblePlacements.push(dummy.matrix.clone())
      rubbleInst.setMatrixAt(i, dummy.matrix)
    }
    rubbleInst.instanceMatrix.needsUpdate = true
    rubbleInst.visible = false
    this.legacyRuinGroup.add(rubbleInst)

    if (this.envMode === 'hybrid') {
      skylineInst.visible = false
      rubbleInst.visible = false
      this.hybrid25d = new Hybrid25DEnvironment(
        {
          uGroundTex: this.groundMat.uniforms.uGroundTex as { value: THREE.Texture | null },
          uHasGroundTex: this.groundMat.uniforms.uHasGroundTex as { value: number },
        },
        lowBudget
      )
      this.group.add(this.hybrid25d.group)
      this.kitReadyPromise = Promise.all([
        this.hybrid25d.whenReady(),
        this.loadHybrid3DStructures(),
      ]).then(() => undefined)
    } else {
      // Progressive enhancement: swap primitive ruins for sculpted Blender obsidian-gold architecture
      this.kitReadyPromise = this.loadBlenderRuinKit(lowBudget)
      // Lazy non-blocking ruined farmhouse & broken house outskirts (zero landing-page delay)
      void this.loadRuinedHousesKit(lowBudget)
      // Lazy non-blocking sculpted destroyed ground floor
      void this.loadDestroyedGround()
    }

    // 8. Soft Atmospheric Smoke Haze Layers (renderOrder = 1, depthWrite = false)
    const smokeGeo = new THREE.PlaneGeometry(58, 22)
    this.geometries.push(smokeGeo)
    this.smokeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uRenewal: { value: 0 },
        uOpacity: { value: 0.14 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uRenewal;
        uniform float uOpacity;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        void main() {
          vec2 uv = vUv;
          float n = vnoise(uv * vec2(3.6, 2.2) + vec2(uTime * 0.045, -uTime * 0.025));
          float n2 = vnoise(uv * vec2(7.0, 4.5) - vec2(uTime * 0.03, uTime * 0.04));
          float wisp = n * 0.65 + n2 * 0.35;
          float edgeX = smoothstep(0.0, 0.25, uv.x) * smoothstep(1.0, 0.75, uv.x);
          float edgeY = smoothstep(0.0, 0.3, uv.y) * smoothstep(1.0, 0.65, uv.y);
          float alpha = wisp * edgeX * edgeY * uOpacity;
          vec3 col = mix(vec3(0.09, 0.075, 0.068), vec3(0.24, 0.15, 0.085), uRenewal);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    })
    this.materials.push(this.smokeMat)

    const smokeSpots: Array<[number, number, number, number]> = lowBudget
      ? [
          [-28, 9, -22, 0.3],
          [30, 10, -24, -0.35],
          [0, 11, TUNNEL_CONSTANTS.entrancePos[2] + 12, 0.05],
        ]
      : [
          [-28, 9, -22, 0.3],
          [30, 10, -24, -0.35],
          [0, 8, -42, 0.0],
          [-34, 9, 18, 0.7],
          [32, 9, 20, -0.75],
          [0, 11, TUNNEL_CONSTANTS.entrancePos[2] + 12, 0.05],
        ]
    if (this.envMode === 'original') {
      for (const [sx, sy, sz, rotY] of smokeSpots) {
        const plane = new THREE.Mesh(smokeGeo, this.smokeMat)
        plane.position.set(sx, sy, sz)
        plane.rotation.y = rotY
        plane.renderOrder = 1
        plane.visible = false
        this.secondaryEffectsGroup.add(plane)
      }
    }

    // 9. Sparse Ambient Ruined-City Dust Motes (subtle atmospheric depth only — ONE unified GPU
    //    system in PhoenixParticleAssembly handles 100% of the ground-rubble Ash-to-Phoenix sequence)
    const ashCount = lowBudget ? 360 : 1200
    const ashGeo = new THREE.BufferGeometry()
    const basePositions = new Float32Array(ashCount * 3)
    const seeds = new Float32Array(ashCount * 3)

    for (let i = 0; i < ashCount; i++) {
      const i3 = i * 3
      const angle = rng() * Math.PI * 2
      const radius = 14 + Math.pow(rng(), 0.8) * 68
      basePositions[i3] = Math.cos(angle) * radius
      basePositions[i3 + 1] = 1.2 + rng() * 24.0
      basePositions[i3 + 2] = Math.sin(angle) * radius - 4

      seeds[i3] = rng()
      seeds[i3 + 1] = 0.35 + rng() * 0.85
      seeds[i3 + 2] = rng()
    }

    ashGeo.setAttribute('position', new THREE.BufferAttribute(basePositions, 3))
    ashGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3))
    this.geometries.push(ashGeo)

    this.ashMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uAshAscension: { value: 0 },
        uFormation: { value: 0 },
        uFreeFlight: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, lowBudget ? 1.25 : 1.5) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        uniform float uTime;
        uniform float uAshAscension;
        uniform float uFormation;
        uniform float uFreeFlight;
        uniform float uPixelRatio;
        varying float vHeat;
        varying float vAlpha;

        void main() {
          vec3 p = position;
          float phase = aSeed.x * 6.28318;
          float spd = aSeed.y;

          p.y = mod(p.y + uTime * (0.35 + uAshAscension * 0.55) * spd, 28.0) + 0.6;
          p.x += cos(uTime * 0.25 * spd + phase) * 1.4;
          p.z += sin(uTime * 0.22 * spd + phase) * 1.4;

          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float baseSize = mix(8.0, 14.0, aSeed.z);
          gl_PointSize = clamp((baseSize * uPixelRatio) / max(-mvPosition.z, 1.0), 1.2, 5.5);

          vHeat = clamp(aSeed.z * 0.45 + uFormation * 0.35 + uFreeFlight * 0.25, 0.0, 1.0);
          vAlpha = mix(0.18, 0.42, clamp(uAshAscension * 0.5 + uFreeFlight * 0.5, 0.0, 1.0));
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vHeat;
        varying float vAlpha;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c);
          if (d > 0.5) discard;
          float soft = smoothstep(0.5, 0.06, d);
          vec3 coolAsh = vec3(0.42, 0.39, 0.37);
          vec3 amberEmber = vec3(0.95, 0.50, 0.14);
          vec3 col = mix(coolAsh, amberEmber, smoothstep(0.25, 0.85, vHeat));
          gl_FragColor = vec4(col, soft * vAlpha);
        }
      `,
    })
    this.materials.push(this.ashMat)

    const ashPoints = new THREE.Points(ashGeo, this.ashMat)
    ashPoints.frustumCulled = false
    ashPoints.renderOrder = 2
    this.group.add(ashPoints)

    // 10. Atmospheric Ruined-City Lighting Rig
    this.cityAmbient = new THREE.HemisphereLight('#322923', '#0b0807', 0.44)
    this.group.add(this.cityAmbient)

    this.ruinMoonLight = new THREE.DirectionalLight('#7d6e65', 0.68)
    this.ruinMoonLight.position.set(-45, 58, 35)
    this.group.add(this.ruinMoonLight)

    this.renewalSunLight = new THREE.DirectionalLight('#f4b468', 0.0)
    this.renewalSunLight.position.set(36, 48, -60)
    this.group.add(this.renewalSunLight)

    this.centralEmberLight = new THREE.PointLight('#ff7622', 0.58, 55, 1.6)
    this.centralEmberLight.position.set(0, 7.5, 5)
    this.group.add(this.centralEmberLight)
  }

  private collectModularRuinInstances(
    b: BuildingObstacleDef,
    rng: () => number,
    buckets: Record<string, THREE.Matrix4[]>,
    maxInteriorLights: number
  ): void {
    const parentMat = new THREE.Matrix4()
    const parentPos = new THREE.Vector3(b.x, 0, b.z)
    const parentQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.rotationY)
    const unitScale = new THREE.Vector3(1, 1, 1)
    parentMat.compose(parentPos, parentQuat, unitScale)

    const localObj = new THREE.Object3D()
    const pushPart = (
      bucket: keyof typeof buckets,
      px: number,
      py: number,
      pz: number,
      sx: number,
      sy: number,
      sz: number,
      rx = 0,
      ry = 0,
      rz = 0
    ) => {
      localObj.position.set(px, py, pz)
      localObj.rotation.set(rx, ry, rz)
      localObj.scale.set(sx, sy, sz)
      localObj.updateMatrix()
      const worldMat = new THREE.Matrix4().multiplyMatrices(parentMat, localObj.matrix)
      buckets[bucket].push(worldMat)
    }

    const w = b.halfWidth * 2
    const d = b.halfDepth * 2
    const h = b.height

    // Stepped charred masonry plinth shared by all archetypes
    pushPart('charredBox', 0, 1.1, 0, w + 1.0, 2.2, d + 1.0)

    switch (b.archetype) {
      case 'collapsed_tower': {
        const lowerH = h * 0.68
        pushPart('concreteBox', 0, lowerH * 0.5, 0, w * 0.96, lowerH, d * 0.96)

        // Exposed floor ledges & recessed window bays
        const floors = Math.max(3, Math.floor(lowerH / 3.8))
        for (let f = 1; f < floors; f++) {
          const fy = f * 3.6
          pushPart('charredBox', 0, fy, 0, w + 0.35, 0.36, d + 0.35)
          pushPart('windowVoidBox', 0, fy + 1.3, 0, w * 0.66, 1.65, d + 0.08)
          pushPart('windowVoidBox', 0, fy + 1.3, 0, w + 0.08, 1.65, d * 0.6)
        }

        // Jagged sheared upper crown spires + tilted collapsed roof slab
        for (let c = 0; c < 4; c++) {
          const cw = w * (0.28 + rng() * 0.28)
          const cd = d * (0.28 + rng() * 0.28)
          const ch = h * (0.14 + rng() * 0.26)
          pushPart(
            c % 2 === 0 ? 'concreteBox' : 'brickBox',
            (rng() - 0.5) * (w - cw),
            lowerH + ch * 0.45,
            (rng() - 0.5) * (d - cd),
            cw,
            ch,
            cd
          )
        }

        pushPart('charredBox', 0.6, lowerH + 0.7, -0.4, w * 0.72, 0.55, d * 0.65, 0.32, 0.15, -0.48)

        for (let r = 0; r < 6; r++) {
          const rodH = 2.0 + rng() * 2.8
          pushPart(
            'rebar',
            (rng() - 0.5) * w * 0.7,
            lowerH + rodH * 0.4,
            (rng() - 0.5) * d * 0.7,
            1,
            rodH,
            1,
            (rng() - 0.5) * 0.45,
            0,
            (rng() - 0.5) * 0.45
          )
        }
        break
      }

      case 'broken_apartment': {
        const mainH = h * 0.8
        pushPart('brickBox', 0, mainH * 0.5, -d * 0.32, w, mainH, d * 0.35)
        pushPart('brickBox', -w * 0.33, mainH * 0.46, 0, w * 0.34, mainH * 0.92, d)
        pushPart('concreteBox', w * 0.33, mainH * 0.38, 0, w * 0.34, mainH * 0.76, d)

        const floors = Math.max(3, Math.floor(mainH / 3.6))
        for (let f = 1; f <= floors; f++) {
          const fy = f * 3.4
          if (fy > mainH - 1.2) break
          pushPart('concreteBox', 0, fy, 0, w * 0.94, 0.42, d * 0.82)
          pushPart('windowVoidBox', -w * 0.33, fy + 1.2, 0, w * 0.24, 1.5, d + 0.1)
        }
        break
      }

      case 'shattered_dome': {
        const radius = Math.min(b.halfWidth, b.halfDepth)
        const baseH = h * 0.52
        pushPart('concreteCyl', 0, baseH * 0.5, 0, radius * 1.9, baseH, radius * 1.9)

        for (let p = 0; p < 8; p++) {
          const ang = (p / 8) * Math.PI * 2
          const colH = baseH + (p % 3 === 0 ? 1.8 : 3.2)
          pushPart(
            'brickCyl',
            Math.cos(ang) * (radius * 0.96),
            colH * 0.5,
            Math.sin(ang) * (radius * 0.96),
            0.95,
            colH,
            0.95
          )
        }

        const ds = radius * 0.98
        pushPart('dome', 0, baseH, 0, ds, ds, ds, 0, rng() * Math.PI, 0.12)
        break
      }

      case 'arched_hall': {
        const wallH = h * 0.72
        for (const side of [-1, 1]) {
          for (let bay = -1; bay <= 1; bay++) {
            pushPart(
              'brickBox',
              side * (b.halfWidth - 1.1),
              wallH * 0.5,
              bay * (b.halfDepth * 0.72),
              1.75,
              wallH,
              1.75
            )
          }
          for (let a = 0; a < 2; a++) {
            const as = b.halfDepth * 0.36
            pushPart(
              'arch',
              side * (b.halfWidth - 1.1),
              wallH - 1.5,
              (a === 0 ? -1 : 1) * (b.halfDepth * 0.36),
              as,
              as,
              as,
              0,
              Math.PI * 0.5,
              0
            )
          }
        }
        pushPart('charredBox', 0, wallH + 0.8, -b.halfDepth * 0.45, w * 0.92, 1.2, 2.2, 0, 0, -0.09)
        break
      }

      case 'skeletal_frame': {
        pushPart('concreteBox', -w * 0.2, h * 0.41, -d * 0.16, w * 0.38, h * 0.82, d * 0.42)

        const colsX = [-b.halfWidth + 0.5, 0, b.halfWidth - 0.5]
        const colsZ = [-b.halfDepth + 0.5, b.halfDepth - 0.5]
        for (const cx of colsX) {
          for (const cz of colsZ) {
            const colH = h * (0.76 + rng() * 0.24)
            pushPart('steelBox', cx, colH * 0.5, cz, 0.48, colH, 0.48)
          }
        }
        const stories = Math.max(4, Math.floor(h / 4.4))
        for (let s = 1; s < stories; s++) {
          const sy = s * 4.2
          pushPart('steelBox', 0, sy, b.halfDepth - 0.5, w, 0.36, 0.36)
          pushPart('steelBox', b.halfWidth - 0.5, sy, 0, 0.36, 0.36, d)
        }
        break
      }

      case 'half_wall': {
        const wallH = h * 0.88
        pushPart('brickBox', -w * 0.2, wallH * 0.5, 0, w * 0.58, wallH, d * 0.72)
        pushPart('concreteBox', w * 0.26, wallH * 0.29, 0, w * 0.46, wallH * 0.58, d * 0.68)
        pushPart('windowVoidBox', -w * 0.2, wallH * 0.48, 0, w * 0.28, wallH * 0.35, d * 0.8)

        for (let r = 0; r < 3; r++) {
          pushPart(
            'rubbleCharred',
            (rng() - 0.5) * w,
            0.6,
            d * 0.55 + rng() * 1.4,
            1.2 + rng(),
            0.8 + rng() * 0.8,
            1.1 + rng()
          )
        }
        break
      }
    }

    // Subtle interior amber ruin glow on select landmarks (dynamic PointLights capped to pooled budget)
    if (b.hasInteriorGlow) {
      pushPart('emberCore', 0, 2.4, 0, 1.2, 0.65, 1.2)
      if (this.interiorEmberLights.length < maxInteriorLights) {
        const emberLight = new THREE.PointLight('#ff7c24', 1.35, 24, 1.8)
        emberLight.position.set(b.x, 4.2, b.z)
        this.group.add(emberLight)
        this.interiorEmberLights.push(emberLight)
      }
    }
  }

  public getEnvMode(): RuinedEnvMode {
    return this.envMode
  }

  public getActiveObstacles(): readonly BuildingObstacleDef[] {
    return this.envMode === 'hybrid' ? HYBRID_3D_OBSTACLES : RUINED_BUILDING_OBSTACLES
  }

  public setLegacyRuinsVisible(visible: boolean): void {
    if (this.envMode === 'hybrid') return
    if (visible) this.blenderKitRevealAllowed = true
    this.legacyRuinGroup.visible = visible
    if (visible) {
      for (const child of this.legacyRuinGroup.children) child.visible = true
      this.legacyRevealCursor = this.legacyRuinGroup.children.length
    }
  }

  public revealNextSecondary(): boolean {
    this.secondaryEffectsGroup.visible = true
    const children = this.secondaryEffectsGroup.children
    if (this.secondaryRevealCursor >= children.length) return true
    children[this.secondaryRevealCursor].visible = true
    this.secondaryRevealCursor++
    return this.secondaryRevealCursor >= children.length
  }

  public revealNextLegacyRuin(): boolean {
    if (this.envMode === 'hybrid') return true
    this.blenderKitRevealAllowed = true
    if (this.blenderKitGroup.visible) return true
    this.legacyRuinGroup.visible = true
    const children = this.legacyRuinGroup.children
    if (this.legacyRevealCursor >= children.length) return true
    children[this.legacyRevealCursor].visible = true
    this.legacyRevealCursor++
    return this.legacyRevealCursor >= children.length
  }

  public whenReady(): Promise<void> {
    return this.kitReadyPromise
  }

  public update(
    time: number,
    params: {
      cityVisibility: number
      ashAscension: number
      formationProgress: number
      renewalWarmth: number
      freeFlightFactor: number
      boundaryProximity: number
      cameraPos?: THREE.Vector3
    }
  ): void {
    const {
      cityVisibility,
      ashAscension,
      formationProgress,
      renewalWarmth,
      freeFlightFactor,
      boundaryProximity,
      cameraPos,
    } = params

    if (this.hybrid25d && cameraPos) {
      this.hybrid25d.update({
        time,
        cityVisibility,
        ashAscension,
        formationProgress,
        renewalWarmth,
        cameraPos,
      })
    }

    this.groundMat.uniforms.uTime.value = time
    this.groundMat.uniforms.uEmberGlow.value = 0.24 + ashAscension * 0.46 + formationProgress * 0.42
    this.groundMat.uniforms.uRenewal.value = renewalWarmth

    this.ashMat.uniforms.uTime.value = time
    this.ashMat.uniforms.uAshAscension.value = ashAscension
    this.ashMat.uniforms.uFormation.value = formationProgress
    this.ashMat.uniforms.uFreeFlight.value = freeFlightFactor

    this.smokeMat.uniforms.uTime.value = time
    this.smokeMat.uniforms.uRenewal.value = renewalWarmth
    this.smokeMat.uniforms.uOpacity.value = 0.14 + cityVisibility * 0.1

    this.boundaryCurtainMat.uniforms.uTime.value = time
    this.boundaryCurtainMat.uniforms.uProximity.value = boundaryProximity

    this.cityAmbient.intensity = 0.44 + cityVisibility * 0.24 + renewalWarmth * 0.34
    this.ruinMoonLight.intensity = 0.68 + cityVisibility * 0.36
    this.renewalSunLight.intensity = renewalWarmth * 1.15
    this.centralEmberLight.intensity =
      0.58 + ashAscension * 1.35 + formationProgress * 2.1 - freeFlightFactor * 0.75

    for (let i = 0; i < this.interiorEmberLights.length; i++) {
      const flicker = 0.78 + 0.22 * Math.sin(time * (2.6 + i * 0.7) + i * 2.1)
      this.interiorEmberLights[i].intensity = (0.75 + cityVisibility * 0.9) * flicker
    }

    if (this.emberKitMaterials.length > 0) {
      const emberPulse = 1.35 + 0.22 * Math.sin(time * 2.2) + ashAscension * 0.65 + renewalWarmth * 0.75
      for (const m of this.emberKitMaterials) {
        m.emissiveIntensity = emberPulse
      }
    }
  }

  private async loadHybrid3DStructures(): Promise<void> {
    const dracoLoader = new DRACOLoader()
    const gltfLoader = new GLTFLoader()
    gltfLoader.setDRACOLoader(dracoLoader)

    try {
      const gltf = await gltfLoader.loadAsync('/assets/world/moksha_ruins_kit.glb')
      dracoLoader.dispose()
      if (this.disposed) return

      const archetypeToKit: Record<BuildingArchetype, string> = {
        collapsed_tower: 'Ruin_Tower',
        arched_hall: 'Ruin_TempleHall',
        shattered_dome: 'Ruin_RotundaDome',
        broken_apartment: 'Ruin_Monolith',
        skeletal_frame: 'Ruin_IronSpire',
        half_wall: 'Ruin_HalfWall',
      }

      const d = new THREE.Object3D()
      const subMatrix = new THREE.Matrix4()
      const stagedMeshes: THREE.Object3D[] = []

      for (const b of HYBRID_3D_OBSTACLES) {
        const kitName = archetypeToKit[b.archetype]
        const rootNode = gltf.scene.getObjectByName(kitName)
        if (!rootNode) continue

        d.position.set(b.x, 0, b.z)
        d.rotation.set(0, b.rotationY, 0)
        d.scale.set(b.halfWidth * 2, b.height, b.halfDepth * 2)
        d.updateMatrix()

        rootNode.updateMatrixWorld(true)
        rootNode.traverse((child) => {
          if (!(child as THREE.Mesh).isMesh) return
          const mesh = child as THREE.Mesh
          const geo = mesh.geometry
          this.geometries.push(geo)

          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
          const primaryMat = mats[0]
          if (!primaryMat) return
          this.materials.push(primaryMat)
          if (primaryMat instanceof THREE.MeshStandardMaterial && primaryMat.name.includes('OW_EmberFissure')) {
            this.emberKitMaterials.push(primaryMat)
          }

          const inst = new THREE.InstancedMesh(geo, primaryMat, 1)
          subMatrix.multiplyMatrices(d.matrix, mesh.matrix)
          inst.setMatrixAt(0, subMatrix)
          inst.instanceMatrix.needsUpdate = true
          stagedMeshes.push(inst)
        })
      }

      this.blenderKitGroup.visible = true
      await this.attachObjectsProgressively(stagedMeshes, 1)
    } catch (err) {
      dracoLoader.dispose()
      console.warn('[RuinedCityEnvironment] Hybrid 3D ruins kit unavailable:', err)
    }
  }

  private async loadBlenderRuinKit(lowBudget: boolean): Promise<void> {
    const dracoLoader = new DRACOLoader()
    const gltfLoader = new GLTFLoader()
    gltfLoader.setDRACOLoader(dracoLoader)

    try {
      const gltf = await gltfLoader.loadAsync('/assets/world/moksha_ruins_kit.glb')
      dracoLoader.dispose()
      if (this.disposed) return
      if (typeof window !== 'undefined' && window.requestAnimationFrame) {
        await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
        if (this.disposed) return
      }

      const archetypeToKit: Record<BuildingArchetype, string> = {
        collapsed_tower: 'Ruin_Tower',
        arched_hall: 'Ruin_TempleHall',
        shattered_dome: 'Ruin_RotundaDome',
        broken_apartment: 'Ruin_Monolith',
        skeletal_frame: 'Ruin_IronSpire',
        half_wall: 'Ruin_HalfWall',
      }

      const placementsByKit = new Map<string, THREE.Matrix4[]>()
      const addPlacement = (kitName: string, m: THREE.Matrix4) => {
        let list = placementsByKit.get(kitName)
        if (!list) {
          list = []
          placementsByKit.set(kitName, list)
        }
        list.push(m)
      }

      const d = new THREE.Object3D()
      for (const b of RUINED_BUILDING_OBSTACLES) {
        d.position.set(b.x, 0, b.z)
        d.rotation.set(0, b.rotationY, 0)
        d.scale.set(b.halfWidth * 2, b.height, b.halfDepth * 2)
        d.updateMatrix()
        addPlacement(archetypeToKit[b.archetype], d.matrix.clone())
      }

      // Ceremonial obsidian-gold Phoenix Braziers flanking the plaza & North Tunnel approach
      const brazierSpots: ReadonlyArray<readonly [number, number]> = lowBudget
        ? [
            [-9.5, -26],
            [9.5, -26],
            [-11.5, -60],
            [11.5, -60],
          ]
        : [
            [-9.5, -24],
            [9.5, -24],
            [-10.5, -44],
            [10.5, -44],
            [-11.5, -62],
            [11.5, -62],
          ]
      for (const [bx, bz] of brazierSpots) {
        d.position.set(bx, 0, bz)
        d.rotation.set(0, bx < 0 ? 0.35 : -0.35, 0)
        d.scale.set(2.5, 4.2, 2.5)
        d.updateMatrix()
        addPlacement('Prop_PhoenixBrazier', d.matrix.clone())
      }

      for (const rm of this.rubblePlacements) {
        addPlacement('Prop_BasaltRock', rm)
      }

      const subMatrix = new THREE.Matrix4()
      const stagedMeshes: THREE.Object3D[] = []
      for (const [kitName, worldMatrices] of placementsByKit.entries()) {
        const rootNode = gltf.scene.getObjectByName(kitName)
        if (!rootNode || worldMatrices.length === 0) continue

        rootNode.updateMatrixWorld(true)
        rootNode.traverse((child) => {
          if (!(child as THREE.Mesh).isMesh) return
          const mesh = child as THREE.Mesh
          const geo = mesh.geometry
          this.geometries.push(geo)

          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
          const primaryMat = mats[0]
          if (!primaryMat) return
          this.materials.push(primaryMat)
          if (primaryMat instanceof THREE.MeshStandardMaterial && primaryMat.name.includes('OW_EmberFissure')) {
            this.emberKitMaterials.push(primaryMat)
          }

          const inst = new THREE.InstancedMesh(geo, primaryMat, worldMatrices.length)
          for (let i = 0; i < worldMatrices.length; i++) {
            subMatrix.multiplyMatrices(worldMatrices[i], mesh.matrix)
            inst.setMatrixAt(i, subMatrix)
          }
          inst.instanceMatrix.needsUpdate = true
          stagedMeshes.push(inst)
        })
      }

      this.legacyRuinGroup.visible = false
      while (!this.blenderKitRevealAllowed && !this.disposed) {
        await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
      }
      if (this.disposed) return
      this.blenderKitGroup.visible = true
      await this.attachObjectsProgressively(stagedMeshes, 1)
    } catch (err) {
      dracoLoader.dispose()
      console.warn('[RuinedCityEnvironment] Blender ruins kit unavailable, keeping procedural ruins:', err)
    }
  }

  private async loadRuinedHousesKit(lowBudget: boolean): Promise<void> {
    const dracoLoader = new DRACOLoader()
    const gltfLoader = new GLTFLoader()
    gltfLoader.setDRACOLoader(dracoLoader)

    try {
      const gltf = await gltfLoader.loadAsync('/assets/world/moksha_ruined_houses.glb')
      dracoLoader.dispose()
      if (this.disposed) return
      if (typeof window !== 'undefined' && window.requestAnimationFrame) {
        await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
        if (this.disposed) return
      }

      const brokenHouseSpots: ReadonlyArray<{ x: number; z: number; rotY: number; scale: number }> = lowBudget
        ? [
            { x: -24, z: -4, rotY: 0.42, scale: 1.75 },
            { x: 24, z: 10, rotY: -0.38, scale: 1.7 },
          ]
        : [
            { x: -24, z: -4, rotY: 0.42, scale: 1.75 },
            { x: 24, z: 10, rotY: -0.38, scale: 1.7 },
            { x: -26, z: -34, rotY: 0.25, scale: 1.8 },
          ]

      const farmhouseSpots: ReadonlyArray<{ x: number; z: number; rotY: number; scale: number }> = lowBudget
        ? [
            { x: 24, z: -34, rotY: -0.32, scale: 1.8 },
            { x: -32, z: 16, rotY: 0.52, scale: 1.75 },
          ]
        : [
            { x: 24, z: -34, rotY: -0.32, scale: 1.8 },
            { x: -32, z: 16, rotY: 0.52, scale: 1.75 },
            { x: 30, z: -4, rotY: -0.55, scale: 1.7 },
          ]

      const placementsByNode: Array<{
        nodeName: string
        spots: ReadonlyArray<{ x: number; z: number; rotY: number; scale: number }>
      }> = [
        { nodeName: 'RuinedBrokenHouse', spots: brokenHouseSpots },
        { nodeName: 'RuinedFarmhouse', spots: farmhouseSpots },
      ]

      const dummy = new THREE.Object3D()
      const subMatrix = new THREE.Matrix4()
      const stagedHouses: THREE.Object3D[] = []

      for (const { nodeName, spots } of placementsByNode) {
        const rootNode = gltf.scene.getObjectByName(nodeName)
        if (!rootNode || spots.length === 0) continue

        const worldMatrices: THREE.Matrix4[] = []
        for (const s of spots) {
          // Sink slightly (-0.18) so foundations sit naturally into uneven ash terrain
          dummy.position.set(s.x, -0.18, s.z)
          dummy.rotation.set(0, s.rotY, 0)
          dummy.scale.setScalar(s.scale)
          dummy.updateMatrix()
          worldMatrices.push(dummy.matrix.clone())
        }

        // Convert Blender Z-up local mesh matrix cleanly if exporter baked or unbaked
        rootNode.updateMatrixWorld(true)
        rootNode.traverse((child) => {
          if (!(child as THREE.Mesh).isMesh) return
          const mesh = child as THREE.Mesh
          const geo = mesh.geometry
          this.geometries.push(geo)

          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
          const primaryMat = mats[0]
          if (!primaryMat) return
          this.materials.push(primaryMat)
          if (primaryMat instanceof THREE.MeshStandardMaterial && primaryMat.map) {
            this.textures.push(primaryMat.map)
          }

          const inst = new THREE.InstancedMesh(geo, primaryMat, worldMatrices.length)
          for (let i = 0; i < worldMatrices.length; i++) {
            subMatrix.multiplyMatrices(worldMatrices[i], mesh.matrix)
            inst.setMatrixAt(i, subMatrix)
          }
          inst.instanceMatrix.needsUpdate = true
          stagedHouses.push(inst)
        })
      }

      await this.attachObjectsProgressively(stagedHouses, 1)
    } catch (err) {
      dracoLoader.dispose()
      console.warn('[RuinedCityEnvironment] Ruined houses GLB unavailable:', err)
    }
  }

  private async attachObjectsProgressively(
    objects: readonly THREE.Object3D[],
    batchSize = 1
  ): Promise<void> {
    if (objects.length === 0 || this.disposed) return
    const run = async () => {
      for (let i = 0; i < objects.length; i += batchSize) {
        if (this.disposed) return
        const end = Math.min(objects.length, i + batchSize)
        for (let j = i; j < end; j++) {
          this.blenderKitGroup.add(objects[j])
        }
        if (typeof window !== 'undefined' && window.requestAnimationFrame) {
          await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
        }
      }
    }
    this.attachQueue = this.attachQueue.then(run, run)
    return this.attachQueue
  }

  private async loadDestroyedGround(): Promise<void> {
    const dracoLoader = new DRACOLoader()
    const gltfLoader = new GLTFLoader()
    gltfLoader.setDRACOLoader(dracoLoader)

    try {
      const gltf = await gltfLoader.loadAsync('/assets/world/moksha_destroyed_ground.glb')
      dracoLoader.dispose()
      if (this.disposed) return

      const root = gltf.scene
      root.scale.set(2.45, 0.36, 2.45)
      root.position.set(0, 0.02, 0)

      root.traverse((child) => {
        if (!(child as THREE.Mesh).isMesh) return
        const mesh = child as THREE.Mesh
        this.geometries.push(mesh.geometry)
        mesh.castShadow = false
        mesh.receiveShadow = false

        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const mat of mats) {
          this.materials.push(mat)
          if (mat instanceof THREE.MeshStandardMaterial) {
            mat.side = THREE.FrontSide
            mat.polygonOffset = true
            mat.polygonOffsetFactor = -1
            mat.polygonOffsetUnits = -1
            if (mat.map) {
              mat.map.colorSpace = THREE.SRGBColorSpace
              this.textures.push(mat.map)
            }
            // Grade the surveyed ash terrain into the ember-night palette:
            // warm charcoal rather than bright grey, so the gate reads as the
            // brightest landmark instead of the ground.
            mat.color.set('#8f7a66')
            mat.roughness = 1.0
            mat.metalness = 0.0
            mat.needsUpdate = true
          }
        }
      })

      // Keep procedural ember-fissure ground tucked slightly underneath so far-distance horizon stays seamless
      this.groundMesh.position.y = -0.35
      await this.attachObjectsProgressively([root], 1)
    } catch (err) {
      dracoLoader.dispose()
      console.warn('[RuinedCityEnvironment] Destroyed ground GLB unavailable, keeping procedural floor:', err)
    }
  }

  public dispose(): void {
    this.disposed = true
    this.hybrid25d?.dispose()
    this.hybrid25d = null
    for (const g of this.geometries) g.dispose()
    for (const m of this.materials) m.dispose()
    for (const t of this.textures) t.dispose()
    this.emberKitMaterials.length = 0
    this.rubblePlacements.length = 0
    this.interiorEmberLights.length = 0
    this.group.clear()
  }
}
