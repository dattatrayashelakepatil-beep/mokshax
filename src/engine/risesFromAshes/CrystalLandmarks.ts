import * as THREE from 'three'
import { CRYSTAL_LANDMARKS, type CrystalLandmarkDef } from './risesFromAshesLogic'
import { loadSharedCrystalGltf } from '../sharedCrystalAsset'

interface CrystalLandmarkInstance {
  def: CrystalLandmarkDef
  root: THREE.Group
  crystalPivot: THREE.Group
  shellGroup: THREE.Group
  innerTextPivot: THREE.Group
  nameMat: THREE.MeshBasicMaterial
  themeMat: THREE.MeshBasicMaterial
  crystalMaterial: THREE.MeshStandardMaterial
  fresnelMaterial: THREE.ShaderMaterial
  coreAshMat: THREE.ShaderMaterial
  lightColumnMesh: THREE.Mesh
  lightColumnMat: THREE.ShaderMaterial
  silhouetteGroup: THREE.Group
  comebackShards: THREE.Mesh[]
  particleMat: THREE.ShaderMaterial
  discovered: boolean
  discoverAnim: number
  nearbyBlend: number
  baseY: number
}

// Pre-allocated zero-GC scratch colors & vectors
const _colAmberBase = new THREE.Color('#c47126')
const _colAmberLit = new THREE.Color('#e69c3c')
const _colEmissiveBase = new THREE.Color('#5a2206')
const _colEmissiveLit = new THREE.Color('#d98726')
const _tmpWorldPos = new THREE.Vector3()
const _tmpCamPos = new THREE.Vector3()

/**
 * Draws champagne-gold text onto a transparent high-DPI canvas using the website's own Cinzel serif font
 * so performer names appear suspended cleanly within the mineral crystal volume.
 */
function createInnerTextTexture(
  lines: readonly string[],
  isTheme: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = isTheme ? 192 : 384
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    const fontWeight = isTheme ? 500 : 600
    const baseSize = isTheme ? 44 : lines.length > 1 ? 68 : 78
    const maxW = canvas.width * 0.84

    // Fit widest line cleanly within ~84% of canvas width using Cinzel
    let fontSize = baseSize
    ctx.font = `${fontWeight} ${fontSize}px "Cinzel", Georgia, serif`
    for (const line of lines) {
      while (ctx.measureText(line).width > maxW && fontSize > 26) {
        fontSize -= 2
        ctx.font = `${fontWeight} ${fontSize}px "Cinzel", Georgia, serif`
      }
    }

    const lineSpacing = fontSize * 1.24
    const startY = canvas.height * 0.5 - ((lines.length - 1) * lineSpacing) * 0.5

    for (let i = 0; i < lines.length; i++) {
      const y = startY + i * lineSpacing
      // Subtle obsidian legibility feather without neon halo or dark outline border
      ctx.shadowColor = 'rgba(8, 6, 4, 0.86)'
      ctx.shadowBlur = isTheme ? 5 : 6
      ctx.fillStyle = isTheme ? '#FFF0D6' : '#FFF0D6'
      ctx.fillText(lines[i], canvas.width * 0.5, y)
    }
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

export class CrystalLandmarks {
  public readonly group = new THREE.Group()

  private readonly instances = new Map<string, CrystalLandmarkInstance>()
  private readonly geometries: THREE.BufferGeometry[] = []
  private readonly materials: THREE.Material[] = []
  private readonly textures: THREE.Texture[] = []
  private readonly loadedGeometries: THREE.BufferGeometry[] = []
  private readonly loadAbortController = new AbortController()
  private readonly isMobileQuality: boolean
  private crystalReadyPromise: Promise<void> = Promise.resolve()
  private disposed = false

  private readonly sharedAccentLight: THREE.PointLight | null
  private readonly sharedLightTargetColor = new THREE.Color('#ffaa44')

  constructor(isMobileQuality = false, sharedAccentLight: THREE.PointLight | null = null) {
    this.isMobileQuality = isMobileQuality
    this.sharedAccentLight = sharedAccentLight
    this.group.name = 'RisesFromAshes_CrystalLandmarks'
    const buildPromise = this.buildLandmarksProgressively()
    this.crystalReadyPromise = Promise.all([buildPromise, this.loadCrystalAsset()]).then(() => undefined)
    this.refreshFontsWhenReady()
  }

  public whenReady(): Promise<void> {
    return this.crystalReadyPromise
  }

  private refreshFontsWhenReady(): void {
    if (typeof document === 'undefined' || !document.fonts?.ready) return
    if (
      typeof document.fonts.check === 'function' &&
      document.fonts.check("600 64px 'Cinzel'") &&
      document.fonts.check("400 38px 'Cinzel'")
    ) {
      return
    }
    const loadDisplay = document.fonts.load
      ? Promise.all([
          document.fonts.load("600 64px 'Cinzel'"),
          document.fonts.load("400 38px 'Cinzel'"),
        ]).catch(() => undefined)
      : Promise.resolve()
    void Promise.all([document.fonts.ready, loadDisplay]).then(async () => {
      if (this.disposed) return
      let idx = 0
      for (const inst of this.instances.values()) {
        if (this.disposed) return
        const oldNameTex = inst.nameMat.map
        const oldThemeTex = inst.themeMat.map
        const nextNameTex = createInnerTextTexture(inst.def.displayLines, false)
        const nextThemeTex = createInnerTextTexture([inst.def.theme], true)
        this.textures.push(nextNameTex, nextThemeTex)
        inst.nameMat.map = nextNameTex
        inst.nameMat.needsUpdate = true
        inst.themeMat.map = nextThemeTex
        inst.themeMat.needsUpdate = true
        oldNameTex?.dispose()
        oldThemeTex?.dispose()
        idx++
        if (idx % 2 === 0 && typeof window !== 'undefined' && window.requestAnimationFrame) {
          await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
        }
      }
    })
  }

  private async buildLandmarksProgressively(): Promise<void> {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#1b1613',
      roughness: 0.9,
      metalness: 0.12,
    })
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: '#8f6938',
      roughness: 0.34,
      metalness: 0.76,
      emissive: '#2c1908',
      emissiveIntensity: 0.3,
    })
    const kintsugiGoldMat = new THREE.MeshStandardMaterial({
      color: '#f2b857',
      roughness: 0.25,
      metalness: 0.85,
      emissive: '#d68b24',
      emissiveIntensity: 0.65,
    })
    this.materials.push(stoneMat, bronzeMat, kintsugiGoldMat)

    const lowerBaseGeo = new THREE.CylinderGeometry(3.8, 4.6, 1.4, 8)
    const upperBaseGeo = new THREE.CylinderGeometry(2.6, 3.2, 1.15, 8)
    const collarGeo = new THREE.TorusGeometry(2.45, 0.14, 10, 32)
    collarGeo.rotateX(Math.PI / 2)
    const fallbackCrystalGeo = new THREE.OctahedronGeometry(2.65, 1)
    fallbackCrystalGeo.scale(0.72, 1.42, 0.72)
    const namePlaneGeo = new THREE.PlaneGeometry(2.75, 1.38)
    const themePlaneGeo = new THREE.PlaneGeometry(2.45, 0.62)
    const lightColumnGeo = new THREE.CylinderGeometry(0.18, 0.75, 58, 12, 1, true)
    this.geometries.push(
      lowerBaseGeo,
      upperBaseGeo,
      collarGeo,
      fallbackCrystalGeo,
      namePlaneGeo,
      themePlaneGeo,
      lightColumnGeo
    )

    for (let i = 0; i < CRYSTAL_LANDMARKS.length; i++) {
      const def = CRYSTAL_LANDMARKS[i]
      const root = new THREE.Group()
      root.position.set(def.position[0], 0, def.position[2])

      // 1. Stepped octagonal sanctuary pedestal
      const pedestalHeight = Math.max(2.6, def.position[1] - 4.4)
      const pillarGeo = new THREE.CylinderGeometry(1.9, 2.8, pedestalHeight, 8)
      this.geometries.push(pillarGeo)

      const lowerBase = new THREE.Mesh(lowerBaseGeo, stoneMat)
      lowerBase.position.y = 0.7
      root.add(lowerBase)

      const pillar = new THREE.Mesh(pillarGeo, stoneMat)
      pillar.position.y = pedestalHeight * 0.5 + 0.5
      root.add(pillar)

      const upperBase = new THREE.Mesh(upperBaseGeo, stoneMat)
      upperBase.position.y = pedestalHeight + 0.45
      root.add(upperBase)

      const bronzeCollar = new THREE.Mesh(collarGeo, bronzeMat)
      bronzeCollar.position.y = pedestalHeight + 1.08
      root.add(bronzeCollar)

      // 2. Thin vertical amber light column rising above undiscovered crystal (fades out on discovery)
      const lightColumnMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uVisibility: { value: 1.0 },
          uColor: { value: new THREE.Color(def.accentHex) },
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
          uniform float uVisibility;
          uniform vec3 uColor;
          varying vec2 vUv;
          void main() {
            float fade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.08, vUv.y);
            float shimmer = 0.8 + 0.2 * sin(vUv.y * 14.0 - uTime * 2.2);
            float alpha = fade * shimmer * uVisibility * 0.24;
            if (alpha < 0.005) discard;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
      })
      this.materials.push(lightColumnMat)
      const lightColumnMesh = new THREE.Mesh(lightColumnGeo, lightColumnMat)
      lightColumnMesh.position.y = def.position[1] + 29
      lightColumnMesh.renderOrder = 2
      root.add(lightColumnMesh)

      // 3. Exact 6 distinct crystal landmark silhouettes
      const silhouetteGroup = new THREE.Group()
      silhouetteGroup.position.y = def.position[1]
      const comebackShards = this.buildSilhouetteArchitecture(
        def,
        silhouetteGroup,
        bronzeMat,
        stoneMat,
        kintsugiGoldMat
      )
      root.add(silhouetteGroup)

      // 4. Translucent smoky amber mineral-glass material (MeshStandardMaterial + Fresnel rim avoids clearcoat/IOR overhead)
      const crystalMaterial = new THREE.MeshStandardMaterial({
        color: '#b86824',
        emissive: '#381504',
        emissiveIntensity: 0.16,
        roughness: 0.12,
        metalness: 0.14,
        envMapIntensity: 1.45,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
        side: THREE.FrontSide,
      })
      this.materials.push(crystalMaterial)

      // Restrained champagne-gold grazing specular facet edge highlight (subtle rim catchlight, never neon bloom)
      const fresnelMaterial = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
        uniforms: {
          uColor: { value: new THREE.Color('#E8C98D') },
          uIntensity: { value: 0.16 },
        },
        vertexShader: /* glsl */ `
          varying vec3 vNormalW;
          varying vec3 vViewDir;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vNormalW = normalize(mat3(modelMatrix) * normal);
            vViewDir = normalize(cameraPosition - wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform float uIntensity;
          varying vec3 vNormalW;
          varying vec3 vViewDir;
          void main() {
            float fresnel = pow(1.0 - max(dot(normalize(vNormalW), normalize(vViewDir)), 0.0), 3.4);
            gl_FragColor = vec4(uColor, fresnel * uIntensity);
          }
        `,
      })
      this.materials.push(fresnelMaterial)

      const crystalPivot = new THREE.Group()
      crystalPivot.position.y = def.position[1]

      const shellGroup = new THREE.Group()
      const fallbackShell = new THREE.Mesh(fallbackCrystalGeo, crystalMaterial)
      fallbackShell.name = 'fallback-crystal'
      fallbackShell.renderOrder = 6
      const fallbackRim = new THREE.Mesh(fallbackCrystalGeo, fresnelMaterial)
      fallbackRim.name = 'fallback-crystal-rim'
      fallbackRim.scale.setScalar(1.012)
      fallbackRim.renderOrder = 8
      shellGroup.add(fallbackShell, fallbackRim)
      crystalPivot.add(shellGroup)

      // 5. Inner swirling golden ash core inside crystal (converges into letters on E)
      const coreAshMat = this.buildInnerAshCore(def, crystalPivot)

      // 6. Camera-facing glowing gold Name + smaller Theme sealed INSIDE the crystal center
      const innerTextPivot = new THREE.Group()
      const nameTex = createInnerTextTexture(def.displayLines, false)
      const themeTex = createInnerTextTexture([def.theme], true)
      this.textures.push(nameTex, themeTex)

      const nameMat = new THREE.MeshBasicMaterial({
        map: nameTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: true,
        side: THREE.FrontSide,
      })
      const themeMat = new THREE.MeshBasicMaterial({
        map: themeTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: true,
        side: THREE.FrontSide,
      })
      this.materials.push(nameMat, themeMat)

      const nameMesh = new THREE.Mesh(namePlaneGeo, nameMat)
      nameMesh.position.y = 0.25
      nameMesh.renderOrder = 7

      const themeMesh = new THREE.Mesh(themePlaneGeo, themeMat)
      themeMesh.position.y = -0.48
      themeMesh.renderOrder = 7

      innerTextPivot.add(nameMesh, themeMesh)
      crystalPivot.add(innerTextPivot)

      root.add(crystalPivot)

      // 7. Local landmark accent light is handled by a single pre-allocated shared PointLight
      // on RisesFromAshesWorld.root so adding/culling crystals never changes scene lightsHash.

      // 8. Distinct per-crystal exterior orbital particle behavior
      const particleMat = this.buildCrystalParticles(def, i, root)

      this.group.add(root)
      this.instances.set(def.id, {
        def,
        root,
        crystalPivot,
        shellGroup,
        innerTextPivot,
        nameMat,
        themeMat,
        crystalMaterial,
        fresnelMaterial,
        coreAshMat,
        lightColumnMesh,
        lightColumnMat,
        silhouetteGroup,
        comebackShards,
        particleMat,
        discovered: false,
        discoverAnim: 0,
        nearbyBlend: 0,
        baseY: def.position[1],
      })

      if (i % 2 === 1 && i < CRYSTAL_LANDMARKS.length - 1 && typeof window !== 'undefined' && window.requestAnimationFrame) {
        await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
        if (this.disposed) return
      }
    }
  }

  private buildInnerAshCore(def: CrystalLandmarkDef, parent: THREE.Group): THREE.ShaderMaterial {
    const count = this.isMobileQuality ? 38 : 85
    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array(count * 3)
    const seed = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const ang = i * 2.39996
      const r = 0.35 + ((i * 29) % 100) / 100 * 0.95
      pos[i * 3] = Math.cos(ang) * r
      pos[i * 3 + 1] = (((i * 41) % 100) / 100 - 0.5) * 2.4
      pos[i * 3 + 2] = Math.sin(ang) * r
      seed[i * 3] = ang
      seed[i * 3 + 1] = r
      seed[i * 3 + 2] = ((i * 73) % 100) / 100
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3))
    this.geometries.push(geo)

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uDiscover: { value: 0 },
        uColor: { value: new THREE.Color(def.accentHex) },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        uniform float uTime;
        uniform float uDiscover;
        uniform float uPixelRatio;
        varying float vAlpha;
        void main() {
          // Swirls softly inside crystal before E; gathers inward into the glowing letters on E
          float ang = aSeed.x + uTime * (1.2 + aSeed.z * 0.8 + uDiscover * 2.4);
          float gather = smoothstep(0.0, 0.55, uDiscover);
          float r = mix(aSeed.y, aSeed.y * 0.22, gather);
          vec3 p = vec3(
            cos(ang) * r,
            mix(position.y, position.y * 0.35, gather) + sin(uTime * 1.5 + aSeed.x) * 0.14,
            sin(ang) * r
          );
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((15.0 * uPixelRatio) / max(-mv.z, 1.0), 1.8, 9.0);
          // Fade swirling ash gently down once the glowing gold letters finish assembling
          vAlpha = mix(0.68, 0.22, smoothstep(0.45, 0.95, uDiscover));
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float soft = smoothstep(0.5, 0.04, d);
          gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.92, 0.68), 0.45), soft * vAlpha);
        }
      `,
    })
    this.materials.push(mat)

    const pts = new THREE.Points(geo, mat)
    pts.renderOrder = 4
    parent.add(pts)
    return mat
  }

  private buildSilhouetteArchitecture(
    def: CrystalLandmarkDef,
    parent: THREE.Group,
    bronzeMat: THREE.Material,
    stoneMat: THREE.Material,
    kintsugiGoldMat: THREE.Material
  ): THREE.Mesh[] {
    const comebackShards: THREE.Mesh[] = []

    // Grounded basal obsidian & kintsugi mineral shard splinters seated naturally around the crystal plinth
    // (No artificial spinning halo rings or wireframe cages)
    if (def.silhouette === 'comeback') {
      const fragGeo = new THREE.OctahedronGeometry(0.42, 0)
      fragGeo.scale(0.55, 1.75, 0.55)
      this.geometries.push(fragGeo)
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2
        const frag = new THREE.Mesh(fragGeo, kintsugiGoldMat)
        frag.userData = {
          angle: ang,
          restRadius: 2.35,
          apartRadius: 3.65,
          apartY: -2.2 + ((i % 3) - 1) * 0.55,
          restY: -2.65 + ((i % 2) - 0.5) * 0.3,
        }
        frag.position.set(Math.cos(ang) * 3.65, frag.userData.apartY, Math.sin(ang) * 3.65)
        parent.add(frag)
        comebackShards.push(frag)
      }
      return comebackShards
    }

    const shardGeo = new THREE.ConeGeometry(0.32, 2.2, 5)
    this.geometries.push(shardGeo)
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + def.index * 0.45
      const sh = new THREE.Mesh(shardGeo, i % 2 === 0 ? stoneMat : bronzeMat)
      sh.position.set(Math.cos(ang) * 2.15, -2.55 + (i % 2) * 0.25, Math.sin(ang) * 2.15)
      sh.rotation.z = -Math.cos(ang) * 0.28
      sh.rotation.x = Math.sin(ang) * 0.28
      parent.add(sh)
    }
    return comebackShards
  }

  private buildCrystalParticles(
    def: CrystalLandmarkDef,
    styleIndex: number,
    parent: THREE.Group
  ): THREE.ShaderMaterial {
    const count = this.isMobileQuality ? 38 : 90
    const geo = new THREE.BufferGeometry()
    const positions = new Float32Array(count * 3)
    const attrs = new Float32Array(count * 3)

    for (let i = 0; i < count; i++) {
      const i3 = i * 3
      const angle = (i / count) * Math.PI * 2
      const r = 2.8 + (i % 7) * 0.36
      positions[i3] = Math.cos(angle) * r
      positions[i3 + 1] = ((i % 13) / 13 - 0.5) * 5.4
      positions[i3 + 2] = Math.sin(angle) * r

      attrs[i3] = angle
      attrs[i3 + 1] = r
      attrs[i3 + 2] = ((i * 37) % 100) / 100
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('aOrbit', new THREE.BufferAttribute(attrs, 3))
    this.geometries.push(geo)

    const accent = new THREE.Color(def.accentHex)
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uStyle: { value: styleIndex },
        uDiscover: { value: 0 },
        uNearby: { value: 0 },
        uColor: { value: accent },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aOrbit;
        uniform float uTime;
        uniform float uStyle;
        uniform float uDiscover;
        uniform float uNearby;
        uniform float uPixelRatio;
        varying float vAlpha;

        void main() {
          float ang = aOrbit.x + uTime * (0.45 + aOrbit.z * 0.45 + uDiscover * 0.35);
          float rad = aOrbit.y * (1.0 + uNearby * 0.14 + uDiscover * 0.18);
          vec3 p = position;

          if (uStyle < 0.5) {
            // Reinvention: orbiting spiral that reverses direction periodically
            float rev = sin(uTime * 0.45) * 2.4;
            float a = aOrbit.x + rev + aOrbit.z * 3.14;
            p.x = cos(a) * rad * 0.92;
            p.z = sin(a) * rad * 0.92;
            p.y = mod(position.y + uTime * 0.8 + aOrbit.z * 4.0, 6.5) - 3.25;
          } else if (uStyle < 1.5) {
            // Creativity: rhythmic expanding ripple rings
            float ripple = fract(uTime * 0.35 + aOrbit.z);
            float rr = 1.8 + ripple * 4.4;
            p.x = cos(ang) * rr;
            p.z = sin(ang) * rr;
            p.y = sin(ripple * 6.28318) * 0.65 - 1.2;
          } else if (uStyle < 2.5) {
            // Courage: steady upward light sparks
            p.x = cos(ang * 0.5) * (1.2 + aOrbit.z * 2.0);
            p.z = sin(ang * 0.5) * (1.2 + aOrbit.z * 2.0);
            p.y = mod(position.y + uTime * 1.55 + aOrbit.z * 6.0, 8.2) - 2.6;
          } else if (uStyle < 3.5) {
            // Compassion: slow soft floating embers
            float pulse = 0.88 + 0.18 * sin(uTime * 0.9 + aOrbit.z * 6.28);
            p.x = cos(ang * 0.45) * rad * pulse;
            p.z = sin(ang * 0.45) * rad * pulse;
            p.y = sin(aOrbit.x * 1.5 + uTime * 0.5) * 2.2;
          } else if (uStyle < 4.5) {
            // Resilience: slow strong golden pulse
            float beat = 0.82 + 0.32 * pow(0.5 + 0.5 * sin(uTime * 1.6), 3.0);
            p.x = cos(ang * 0.5) * rad * beat;
            p.z = sin(ang * 0.5) * rad * beat;
            p.y = position.y * beat;
          } else {
            // Comeback: draws tightly inward upon discovery
            float pull = mix(1.25, 0.85, uDiscover);
            p.x = cos(ang) * rad * pull;
            p.z = sin(ang) * rad * pull;
            p.y = sin(ang * 2.0 + uTime) * 1.4;
          }

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float sz = (15.0 + aOrbit.z * 11.0) * (1.0 + uNearby * 0.25 + uDiscover * 0.38);
          gl_PointSize = clamp((sz * uPixelRatio) / max(-mv.z, 1.0), 1.6, 9.0);
          vAlpha = 0.42 + uNearby * 0.25 + uDiscover * 0.3;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uDiscover;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float soft = smoothstep(0.5, 0.04, d);
          vec3 col = mix(uColor, vec3(1.0, 0.91, 0.68), uDiscover * 0.65);
          gl_FragColor = vec4(col, soft * vAlpha);
        }
      `,
    })
    this.materials.push(mat)

    const points = new THREE.Points(geo, mat)
    points.position.y = def.position[1]
    points.renderOrder = 3
    parent.add(points)
    return mat
  }

  private loadCrystalAsset(): Promise<void> {
    return loadSharedCrystalGltf(this.loadAbortController.signal)
      .then((gltf) => {
        if (this.disposed) {
          gltf.scene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              ;(obj as THREE.Mesh).geometry?.dispose()
            }
          })
          return
        }

        const sourceBox = new THREE.Box3().setFromObject(gltf.scene)
        const sourceSize = new THREE.Vector3()
        const sourceCenter = new THREE.Vector3()
        sourceBox.getSize(sourceSize)
        sourceBox.getCenter(sourceCenter)
        const maxDim = Math.max(sourceSize.x, sourceSize.y, sourceSize.z, 0.001)
        // Frame full multi-spire silhouette (~6.2 world units tall) cleanly with top headroom on reveal
        const normScale = 6.2 / maxDim

        let outerGeo: THREE.BufferGeometry | null = null
        let innerGeo: THREE.BufferGeometry | null = null
        let sharedAlbedo: THREE.Texture | null = null
        let sharedNormal: THREE.Texture | null = null
        let sharedRoughness: THREE.Texture | null = null
        const clonedParts: Array<{ geo: THREE.BufferGeometry; vol: number; name: string }> = []
        const tmpBox = new THREE.Box3()
        const tmpSz = new THREE.Vector3()

        gltf.scene.updateMatrixWorld(true)
        gltf.scene.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh
            const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as
              | THREE.MeshStandardMaterial
              | undefined
            if (mat) {
              if (!sharedAlbedo && mat.map) {
                sharedAlbedo = mat.map
                sharedAlbedo.colorSpace = THREE.SRGBColorSpace
                this.textures.push(sharedAlbedo)
              }
              if (!sharedNormal && mat.normalMap) {
                sharedNormal = mat.normalMap
                this.textures.push(sharedNormal)
              }
              if (!sharedRoughness && mat.roughnessMap) {
                sharedRoughness = mat.roughnessMap
                this.textures.push(sharedRoughness)
              }
            }

            if (mesh.geometry) {
              const cloned = mesh.geometry.clone()
              cloned.applyMatrix4(mesh.matrixWorld)
              cloned.translate(-sourceCenter.x, -sourceCenter.y, -sourceCenter.z)
              cloned.scale(normScale, normScale, normScale)
              cloned.computeBoundingBox()
              if (cloned.boundingBox) {
                tmpBox.copy(cloned.boundingBox)
                tmpBox.getSize(tmpSz)
                clonedParts.push({ geo: cloned, vol: tmpSz.x * tmpSz.y * tmpSz.z, name: mesh.name })
              } else {
                cloned.dispose()
              }
            }
          }
        })

        clonedParts.sort((a, b) => b.vol - a.vol)
        if (clonedParts.length >= 1) {
          outerGeo = clonedParts[0].geo
          this.loadedGeometries.push(outerGeo)
        }
        if (clonedParts.length >= 2) {
          innerGeo = clonedParts[1].geo
          this.loadedGeometries.push(innerGeo)
        }
        for (let k = 2; k < clonedParts.length; k++) {
          clonedParts[k].geo.dispose()
        }

        if (!outerGeo) return

        // Internal smoky champagne-gold mineral inclusion material shared across landmarks
        const innerInclusionMat = innerGeo
          ? new THREE.MeshStandardMaterial({
              color: '#d99642',
              emissive: '#6e320b',
              emissiveIntensity: 0.24,
              map: sharedAlbedo,
              normalMap: sharedNormal,
              normalScale: new THREE.Vector2(0.28, 0.28),
              roughness: 0.22,
              metalness: 0.14,
              transparent: true,
              opacity: 0.34,
              depthWrite: false,
              side: THREE.FrontSide,
            })
          : null
        if (innerInclusionMat) {
          this.materials.push(innerInclusionMat)
        }

        this.instances.forEach((inst) => {
          const fallback = inst.shellGroup.getObjectByName('fallback-crystal')
          if (fallback) inst.shellGroup.remove(fallback)
          const fallbackRim = inst.shellGroup.getObjectByName('fallback-crystal-rim')
          if (fallbackRim) inst.shellGroup.remove(fallbackRim)

          if (sharedAlbedo) inst.crystalMaterial.map = sharedAlbedo
          if (sharedNormal) {
            inst.crystalMaterial.normalMap = sharedNormal
            inst.crystalMaterial.normalScale.set(0.36, 0.36)
          }
          if (sharedRoughness) inst.crystalMaterial.roughnessMap = sharedRoughness
          inst.crystalMaterial.needsUpdate = true

          if (innerGeo && innerInclusionMat) {
            const innerMesh = new THREE.Mesh(innerGeo, innerInclusionMat)
            innerMesh.renderOrder = 5
            inst.shellGroup.add(innerMesh)
          }

          const shellMesh = new THREE.Mesh(outerGeo as THREE.BufferGeometry, inst.crystalMaterial)
          shellMesh.renderOrder = 6
          const rimMesh = new THREE.Mesh(outerGeo as THREE.BufferGeometry, inst.fresnelMaterial)
          rimMesh.scale.setScalar(1.008)
          rimMesh.renderOrder = 8
          inst.shellGroup.add(shellMesh, rimMesh)
        })
      })
      .catch(() => {
        // Fallback faceted crystal meshes remain mounted seamlessly on abort or offline load failure.
      })
  }

  public discoverCrystal(id: string, instant = false): void {
    const inst = this.instances.get(id)
    if (!inst) return
    inst.discovered = true
    if (instant) {
      inst.discoverAnim = 1
    }
  }

  public update(
    time: number,
    dt: number,
    nearbyCrystalId: string | null,
    cameraPos: THREE.Vector3
  ): void {
    const blendRate = 1 - Math.exp(-dt * 4.5)
    _tmpCamPos.copy(cameraPos)

    let closestInst: CrystalLandmarkInstance | null = null
    let closestDistSq = Infinity

    this.instances.forEach((inst) => {
      const targetNearby = inst.def.id === nearbyCrystalId && !inst.discovered ? 1 : 0
      inst.nearbyBlend += (targetNearby - inst.nearbyBlend) * blendRate

      if (inst.discovered && inst.discoverAnim < 1) {
        inst.discoverAnim = Math.min(1, inst.discoverAnim + dt * 0.42)
      }

      const dAnim = inst.discoverAnim
      const hover = Math.sin(time * 1.1 + inst.def.index * 1.3) * 0.36
      inst.crystalPivot.position.y = inst.baseY + hover

      // Outer glass crystal shell rotates slowly while inner 3D text turns independently to face camera
      inst.shellGroup.rotation.y =
        time * (0.24 + inst.nearbyBlend * 0.2 + dAnim * 0.14) + inst.def.index
      inst.silhouetteGroup.rotation.y = -time * (0.14 + dAnim * 0.18) + inst.def.index * 0.6

      // Keep inner glowing gold name & theme facing camera (never mirrored or edge-on!)
      inst.innerTextPivot.getWorldPosition(_tmpWorldPos)
      inst.innerTextPivot.lookAt(_tmpCamPos)

      const distSq = _tmpWorldPos.distanceToSquared(_tmpCamPos)
      if (distSq < closestDistSq) {
        closestDistSq = distSq
        closestInst = inst
      }

      // Smooth smoky amber glass clearing & subtle champagne-gold edge reflection on discovery
      inst.crystalMaterial.opacity = 0.54 - dAnim * 0.30
      inst.crystalMaterial.emissiveIntensity = 0.22 + inst.nearbyBlend * 0.34 + dAnim * 0.28
      inst.crystalMaterial.color.copy(_colAmberBase).lerp(_colAmberLit, Math.min(1, dAnim + inst.nearbyBlend * 0.38))
      inst.crystalMaterial.emissive.copy(_colEmissiveBase).lerp(_colEmissiveLit, Math.min(1, dAnim + inst.nearbyBlend * 0.38))
      inst.fresnelMaterial.uniforms.uIntensity.value = 0.22 + inst.nearbyBlend * 0.28 + dAnim * 0.22

      // Inner ash core converges into letters -> Name fades in first -> Theme fades in last
      inst.coreAshMat.uniforms.uTime.value = time
      inst.coreAshMat.uniforms.uDiscover.value = dAnim

      const nameAlpha = dAnim <= 0.12 ? 0 : Math.min(1, (dAnim - 0.12) / 0.52)
      const themeAlpha = dAnim <= 0.55 ? 0 : Math.min(1, (dAnim - 0.55) / 0.4)
      inst.nameMat.opacity = nameAlpha
      inst.themeMat.opacity = themeAlpha

      // Undiscovered vertical light column fades cleanly once discovered
      const beamVis = 1.0 - Math.min(1, dAnim * 1.6)
      inst.lightColumnMesh.visible = beamVis > 0.01
      inst.lightColumnMat.uniforms.uTime.value = time
      inst.lightColumnMat.uniforms.uVisibility.value = beamVis

      // Comeback crystal (index 6): broken fragments reassemble cleanly around the crystal on discovery
      if (inst.comebackShards.length > 0) {
        const reassemble = dAnim * dAnim * (3 - 2 * dAnim)
        for (let s = 0; s < inst.comebackShards.length; s++) {
          const frag = inst.comebackShards[s]
          const ud = frag.userData as {
            angle: number
            restRadius: number
            apartRadius: number
            apartY: number
            restY: number
          }
          const r = ud.apartRadius + (ud.restRadius - ud.apartRadius) * reassemble
          const y = ud.apartY + (ud.restY - ud.apartY) * reassemble
          frag.position.set(Math.cos(ud.angle) * r, y, Math.sin(ud.angle) * r)
          frag.rotation.y = ud.angle + time * 0.35
          frag.rotation.z = (1 - reassemble) * 0.65
        }
      }

      inst.particleMat.uniforms.uTime.value = time
      inst.particleMat.uniforms.uDiscover.value = dAnim
      inst.particleMat.uniforms.uNearby.value = inst.nearbyBlend
    })

    if (this.sharedAccentLight) {
      const activeInst = closestInst as CrystalLandmarkInstance | null
      if (activeInst && closestDistSq < 56 * 56) {
        const distFade = Math.max(0, 1 - Math.sqrt(closestDistSq) / 56)
        this.sharedAccentLight.position.set(
          activeInst.def.position[0],
          activeInst.def.position[1] + 0.4,
          activeInst.def.position[2]
        )
        this.sharedLightTargetColor.set(activeInst.def.accentHex)
        this.sharedAccentLight.color.lerp(this.sharedLightTargetColor, 0.2)
        this.sharedAccentLight.intensity =
          (1.6 + activeInst.nearbyBlend * 1.6 + activeInst.discoverAnim * 2.4) * distFade
      } else {
        this.sharedAccentLight.intensity = 0
      }
    }
  }

  public dispose(): void {
    this.disposed = true
    this.loadAbortController.abort()
    for (const g of this.geometries) g.dispose()
    for (const g of this.loadedGeometries) g.dispose()
    for (const m of this.materials) m.dispose()
    for (const t of this.textures) t.dispose()
    this.instances.clear()
    this.group.clear()
  }
}
