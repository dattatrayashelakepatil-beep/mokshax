import * as THREE from 'three'
import { TUNNEL_CONSTANTS, TUNNEL_WAYPOINTS } from './risesFromAshesLogic'

const _colLockedArch = new THREE.Color('#1f1915')
const _colUnlockedArch = new THREE.Color('#c89342')
const _colSocketOff = new THREE.Color('#211914')
const _colSocketOn = new THREE.Color('#ffd37a')

export class TunnelAndPortal {
  public readonly group = new THREE.Group()
  public readonly curve: THREE.CatmullRomCurve3

  private readonly tunnelShellMat: THREE.ShaderMaterial
  private readonly entranceArchMat: THREE.MeshStandardMaterial
  private readonly kintsugiMat: THREE.MeshStandardMaterial
  private readonly socketMaterials: THREE.MeshStandardMaterial[] = []
  private readonly brazierFlameMats: THREE.ShaderMaterial[] = []
  private readonly brazierLights: THREE.PointLight[] = []
  private readonly brazierEmberMat: THREE.ShaderMaterial
  private readonly lockSealMesh: THREE.Mesh
  private readonly lockSealMat: THREE.ShaderMaterial
  private readonly beaconMesh: THREE.Mesh
  private readonly beaconMat: THREE.ShaderMaterial
  private readonly portalMesh: THREE.Mesh
  private readonly portalMat: THREE.ShaderMaterial
  private readonly sealHaloMat: THREE.ShaderMaterial
  private readonly portalLight: THREE.PointLight | null
  private readonly entranceLight: THREE.PointLight | null
  private readonly sharedPortalLight: THREE.PointLight | null
  private readonly entranceLightPos = new THREE.Vector3()
  private readonly portalLightPos = new THREE.Vector3()
  private readonly streamMat: THREE.ShaderMaterial

  private readonly geometries: THREE.BufferGeometry[] = []
  private readonly materials: THREE.Material[] = []

  private discoveredCount = 0
  private unlocked = false
  private unlockAnim = 0

  constructor(isMobileQuality = false, sharedPortalLight: THREE.PointLight | null = null) {
    this.sharedPortalLight = sharedPortalLight
    this.group.name = 'RisesFromAshes_TunnelAndPortal'

    const pts = TUNNEL_WAYPOINTS.map(([x, y, z]) => new THREE.Vector3(x, y, z))
    this.curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5)

    // 1. Boundless 3-Layer Additive Fire Wormhole (NO opaque cylinder walls or hard tube boundary)
    this.tunnelShellMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uUnlocked: { value: 0 },
        uProgress: { value: 0 },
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
        uniform float uUnlocked;
        uniform float uProgress;
        varying vec2 vUv;

        float hash11(float n) {
          return fract(sin(n * 127.1) * 43758.5453);
        }

        void main() {
          float ang = vUv.y * 6.2831853;
          float secondHalf = smoothstep(0.45, 0.96, uProgress);
          float speedBoost = 2.8 + uProgress * 8.5;

          // Dense packed light-streak grid (crisp high-contrast fire warp, zero static wall)
          float sA = pow(0.5 + 0.5 * sin(ang * 140.0 + sin(vUv.x * 18.0) * 0.25), 2.4) *
                     smoothstep(0.22, 0.94, fract(vUv.x * 7.0 - uTime * speedBoost * 0.72 + hash11(floor(vUv.y * 140.0))));
          float sB = pow(0.5 + 0.5 * sin(ang * 260.0 + 1.7), 3.0) *
                     smoothstep(0.32, 0.97, fract(vUv.x * 12.0 - uTime * speedBoost * 1.25 + hash11(floor(vUv.y * 260.0))));
          float sC = pow(0.5 + 0.5 * sin(ang * 380.0 + 3.1), 3.6) *
                     smoothstep(0.46, 0.98, fract(vUv.x * 18.0 - uTime * speedBoost * 1.85 + hash11(floor(vUv.y * 380.0))));

          // Restrained atmospheric wash on entry -> brightens eventually only in the second half (t > 0.45)
          float plasmaFlow = 0.55 + 0.45 * sin(vUv.x * 26.0 - uTime * speedBoost * 1.1 + sin(ang * 6.0) * 0.6);
          float baseVeil = (0.025 + 0.032 * plasmaFlow) * (0.28 + secondHalf * 0.95) * (0.15 + uUnlocked * 0.85);

          vec3 colCrimson   = vec3(0.478, 0.059, 0.059); // #7a0f0f
          vec3 colOrange    = vec3(1.000, 0.353, 0.039); // #ff5a0a
          vec3 colGold      = vec3(1.000, 0.714, 0.153); // #ffb627
          vec3 colWhiteGold = vec3(1.000, 0.953, 0.816); // #fff3d0

          float streakGain = mix(0.16, 0.54, secondHalf) * (0.18 + uUnlocked * 0.82);
          float streakEnergy = (sA * 0.65 + sB * 0.95 + sC * 1.15) * streakGain;
          float totalLight = baseVeil + streakEnergy;

          // Fire palette cooling from bright golden destination outward toward crimson entry
          float cool = clamp(1.0 - vUv.x, 0.0, 1.0);
          vec3 col = mix(colWhiteGold, colGold, smoothstep(0.0, 0.34, cool));
          col = mix(col, colOrange, smoothstep(0.24, 0.68, cool));
          col = mix(col, colCrimson, smoothstep(0.60, 1.0, cool));

          float endFade = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.93, vUv.x);
          // Destination beacon stays soft during first half and swells smoothly after halfway
          float farBeacon = pow(smoothstep(0.64, 1.0, vUv.x), 3.0) * secondHalf * uUnlocked * 0.42;
          vec3 finalCol = col * totalLight * endFade;
          finalCol += mix(colGold, colWhiteGold, farBeacon) * farBeacon * (0.25 + secondHalf * 0.75) * endFade;

          float alpha = clamp((totalLight * 0.48 + farBeacon * 0.36) * endFade, 0.0, 0.72);
          if (alpha < 0.005) discard;
          gl_FragColor = vec4(finalCol, alpha);
        }
      `,
    })
    this.materials.push(this.tunnelShellMat)

    // 3 tightly-nested additive wormhole shells along the actual corridor (dense light wall, no floor clipping)
    const wormholeRadii = [
      TUNNEL_CONSTANTS.tunnelRadius * 0.96,
      TUNNEL_CONSTANTS.tunnelRadius * 1.08,
      TUNNEL_CONSTANTS.tunnelRadius * 1.22,
    ]
    for (const r of wormholeRadii) {
      const layerGeo = new THREE.TubeGeometry(
        this.curve,
        isMobileQuality ? 40 : 64,
        r,
        isMobileQuality ? 14 : 20,
        false
      )
      this.geometries.push(layerGeo)
      const layerMesh = new THREE.Mesh(layerGeo, this.tunnelShellMat)
      layerMesh.renderOrder = 3
      this.group.add(layerMesh)
    }

    // 2. Entrance Stone Checkpoint Gateway at Tunnel Mouth only (no internal tunnel ribs/rings)
    const ribMat = new THREE.MeshStandardMaterial({
      color: '#1b1511',
      roughness: 0.78,
      metalness: 0.25,
    })
    this.entranceArchMat = new THREE.MeshStandardMaterial({
      color: '#1f1915',
      roughness: 0.86,
      metalness: 0.22,
      emissive: '#3a2208',
      emissiveIntensity: 0.0,
    })
    this.kintsugiMat = new THREE.MeshStandardMaterial({
      color: '#e6b255',
      roughness: 0.28,
      metalness: 0.82,
      emissive: '#b86d1c',
      emissiveIntensity: 0.35,
    })
    this.materials.push(ribMat, this.entranceArchMat, this.kintsugiMat)

    const entranceRingGeo = new THREE.TorusGeometry(TUNNEL_CONSTANTS.tunnelRadius + 1.0, 1.05, 10, 32)
    this.geometries.push(entranceRingGeo)

    const up = new THREE.Vector3(0, 1, 0)
    const lookTarget = new THREE.Vector3()
    const mouthPt = this.curve.getPointAt(0)
    const mouthTan = this.curve.getTangentAt(0)
    const mouthRing = new THREE.Mesh(entranceRingGeo, this.entranceArchMat)
    mouthRing.position.copy(mouthPt)
    lookTarget.copy(mouthPt).add(mouthTan)
    mouthRing.lookAt(lookTarget)
    this.group.add(mouthRing)

    // 3. Decorative Checkpoint Gateway at Tunnel Mouth (z = -72):
    // Broken stone arch repaired with gold kintsugi seams, 6 crystal sockets, & 2 flame braziers
    const entrancePt = this.curve.getPointAt(0)
    const entranceTan = this.curve.getTangentAt(0)
    const gateGroup = new THREE.Group()
    gateGroup.position.set(entrancePt.x, 0, entrancePt.z + 1.2)

    const stonePillarGeo = new THREE.BoxGeometry(3.4, 24.0, 3.6)
    const seamGeo = new THREE.BoxGeometry(3.55, 0.24, 3.72)
    const keystoneGeo = new THREE.BoxGeometry(5.6, 2.8, 3.4)
    const socketGeo = new THREE.OctahedronGeometry(0.92, 0)
    socketGeo.scale(0.75, 1.45, 0.75)
    const socketFrameGeo = new THREE.TorusGeometry(1.15, 0.16, 8, 16)
    const brazierBowlGeo = new THREE.CylinderGeometry(1.7, 0.85, 1.8, 8)
    const brazierPedestalGeo = new THREE.CylinderGeometry(0.95, 1.45, 5.2, 8)
    const flameGeo = new THREE.ConeGeometry(1.25, 3.4, 12, 1, true)
    this.geometries.push(
      stonePillarGeo,
      seamGeo,
      keystoneGeo,
      socketGeo,
      socketFrameGeo,
      brazierBowlGeo,
      brazierPedestalGeo,
      flameGeo
    )

    // Flanking broken stone gate pillars repaired with glowing gold kintsugi seams
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(stonePillarGeo, ribMat)
      pillar.position.set(side * 12.6, 12.0, 0)
      gateGroup.add(pillar)

      for (let s = 0; s < 3; s++) {
        const seam = new THREE.Mesh(seamGeo, this.kintsugiMat)
        seam.position.set(side * 12.6, 5.5 + s * 6.2, 0)
        seam.rotation.z = side * (0.22 - s * 0.14)
        gateGroup.add(seam)
      }

      // Sculpted flame brazier in front of each pillar
      const brazierX = side * 12.8
      const brazierZ = 4.6
      const bPed = new THREE.Mesh(brazierPedestalGeo, ribMat)
      bPed.position.set(brazierX, 2.6, brazierZ)
      gateGroup.add(bPed)

      const bBowl = new THREE.Mesh(brazierBowlGeo, this.entranceArchMat)
      bBowl.position.set(brazierX, 5.8, brazierZ)
      gateGroup.add(bBowl)

      const flameMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uPhase: { value: side > 0 ? 0.0 : 2.3 },
        },
        vertexShader: /* glsl */ `
          uniform float uTime;
          uniform float uPhase;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 p = position;
            float sway = sin(uTime * 6.0 + p.y * 2.2 + uPhase) * 0.18 * vUv.y;
            p.x += sway;
            p.z += cos(uTime * 5.2 + p.y * 1.9 + uPhase) * 0.14 * vUv.y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uPhase;
          varying vec2 vUv;
          void main() {
            float core = smoothstep(1.0, 0.05, vUv.y);
            float flicker = 0.78 + 0.22 * sin(uTime * 11.0 + vUv.y * 8.0 + uPhase);
            vec3 col = mix(vec3(0.95, 0.34, 0.05), vec3(1.0, 0.88, 0.52), core * core);
            float alpha = core * flicker * smoothstep(0.0, 0.15, vUv.y) * 0.85;
            gl_FragColor = vec4(col, alpha);
          }
        `,
      })
      this.materials.push(flameMat)
      this.brazierFlameMats.push(flameMat)

      const flame = new THREE.Mesh(flameGeo, flameMat)
      flame.position.set(brazierX, 7.9, brazierZ)
      flame.renderOrder = 4
      gateGroup.add(flame)

      if (!this.sharedPortalLight) {
        const bLight = new THREE.PointLight('#ff8c2e', 2.4, 28, 1.7)
        bLight.position.set(brazierX, 8.6, brazierZ + 0.8)
        gateGroup.add(bLight)
        this.brazierLights.push(bLight)
      }
    }

    // Broken crown keystone with gold repair seam at top of gateway arch
    const keystone = new THREE.Mesh(keystoneGeo, ribMat)
    keystone.position.set(0, entrancePt.y + TUNNEL_CONSTANTS.tunnelRadius + 1.4, 0)
    gateGroup.add(keystone)
    const crownSeam = new THREE.Mesh(seamGeo, this.kintsugiMat)
    crownSeam.scale.set(1.65, 1.0, 0.96)
    crownSeam.position.set(0, entrancePt.y + TUNNEL_CONSTANTS.tunnelRadius + 1.2, 0)
    crownSeam.rotation.z = 0.12
    gateGroup.add(crownSeam)

    // Six crystal sockets embedded symmetrically along the stone arch (1 lights per discovery!)
    const socketAngles = [
      Math.PI * 0.86,
      Math.PI * 0.72,
      Math.PI * 0.58,
      Math.PI * 0.42,
      Math.PI * 0.28,
      Math.PI * 0.14,
    ]
    const socketRadius = TUNNEL_CONSTANTS.tunnelRadius + 1.4
    for (let i = 0; i < 6; i++) {
      const ang = socketAngles[i]
      const sx = Math.cos(ang) * socketRadius
      const sy = entrancePt.y + Math.sin(ang) * socketRadius

      const sockMat = new THREE.MeshStandardMaterial({
        color: '#211914',
        emissive: '#ffd37a',
        emissiveIntensity: 0.0,
        roughness: 0.25,
        metalness: 0.3,
      })
      this.materials.push(sockMat)
      this.socketMaterials.push(sockMat)

      const frame = new THREE.Mesh(socketFrameGeo, this.kintsugiMat)
      frame.position.set(sx, sy, 1.2)
      gateGroup.add(frame)

      const gem = new THREE.Mesh(socketGeo, sockMat)
      gem.position.set(sx, sy, 1.3)
      gateGroup.add(gem)
    }

    // Drifting brazier embers rising around the decorative gate
    const bEmberCount = isMobileQuality ? 32 : 70
    const bEmberGeo = new THREE.BufferGeometry()
    const bPos = new Float32Array(bEmberCount * 3)
    const bSeed = new Float32Array(bEmberCount * 2)
    for (let i = 0; i < bEmberCount; i++) {
      const side = i % 2 === 0 ? -1 : 1
      bPos[i * 3] = side * 12.8 + (((i * 29) % 100) / 100 - 0.5) * 2.4
      bPos[i * 3 + 1] = 6.8 + ((i * 43) % 100) / 100 * 11.0
      bPos[i * 3 + 2] = 4.6 + (((i * 61) % 100) / 100 - 0.5) * 2.4
      bSeed[i * 2] = ((i * 19) % 100) / 100
      bSeed[i * 2 + 1] = 0.6 + ((i * 37) % 100) / 100
    }
    bEmberGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3))
    bEmberGeo.setAttribute('aSeed', new THREE.BufferAttribute(bSeed, 2))
    this.geometries.push(bEmberGeo)

    this.brazierEmberMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, isMobileQuality ? 1.25 : 1.5) },
      },
      vertexShader: /* glsl */ `
        attribute vec2 aSeed;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float cyc = fract(aSeed.x + uTime * 0.22 * aSeed.y);
          p.y = 6.8 + cyc * 13.0;
          p.x += sin(uTime * 2.2 + aSeed.x * 12.0) * 0.55;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp((13.0 * uPixelRatio) / max(-mv.z, 1.0), 1.6, 7.5);
          vAlpha = sin(cyc * 3.14159) * 0.82;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          gl_FragColor = vec4(1.0, 0.72, 0.28, smoothstep(0.5, 0.05, d) * vAlpha);
        }
      `,
    })
    this.materials.push(this.brazierEmberMat)
    const bEmbers = new THREE.Points(bEmberGeo, this.brazierEmberMat)
    bEmbers.renderOrder = 4
    gateGroup.add(bEmbers)

    this.group.add(gateGroup)

    // 4. Entrance Lock Seal (opaque dark stone barrier until all 6 sockets are lit)
    const lockGeo = new THREE.CircleGeometry(TUNNEL_CONSTANTS.tunnelRadius - 0.1, 36)
    this.geometries.push(lockGeo)

    this.lockSealMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uDissolve: { value: 0 },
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
        uniform float uDissolve;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          // Gate parts cleanly outward from center when unlocked!
          if (r < uDissolve * 1.05) discard;
          float ang = atan(p.y, p.x);
          float rim = smoothstep(0.84, 0.99, r);
          float openEdge = smoothstep(0.12, 0.0, abs(r - uDissolve * 1.05)) * step(0.02, uDissolve);
          float radialVein = 0.5 + 0.5 * sin(ang * 6.0 + r * 8.0 - uTime * 0.45);
          // Cooled ember fissures inside the ash-glass seal keep it reading as
          // a sealed gate rather than an empty hole.
          float fissure = pow(0.5 + 0.5 * sin(ang * 11.0 + r * 26.0 - uTime * 0.28), 14.0) *
                          smoothstep(0.12, 0.92, r);
          float charRing = smoothstep(0.96, 0.90, r) * smoothstep(0.64, 0.84, r);
          float breath = 0.82 + 0.18 * sin(uTime * 0.9 + r * 5.0);
          float alpha = (0.96 + rim * 0.03) * (1.0 - uDissolve * 0.82);
          vec3 darkSeal = vec3(0.028, 0.018, 0.012);
          vec3 ashVein = vec3(0.34, 0.14, 0.045);
          vec3 amberEdge = vec3(1.0, 0.55, 0.16);
          float innerHeat = (fissure * 0.022 + charRing * 0.03) * breath;
          float edgeGlow = rim * (0.1 + radialVein * 0.06 + uDissolve * 0.35) + openEdge * 1.1 + innerHeat;
          vec3 col = mix(darkSeal, ashVein, clamp(innerHeat * 1.6, 0.0, 1.0));
          col = mix(col, amberEdge, clamp(edgeGlow, 0.0, 1.0));
          gl_FragColor = vec4(col, max(0.0, alpha));
        }
      `,
    })
    this.materials.push(this.lockSealMat)

    this.lockSealMesh = new THREE.Mesh(lockGeo, this.lockSealMat)
    this.lockSealMesh.position.copy(entrancePt)
    lookTarget.copy(entrancePt).add(entranceTan)
    this.lockSealMesh.lookAt(lookTarget)
    this.lockSealMesh.renderOrder = 3
    this.group.add(this.lockSealMesh)

    // 4b. Soft ember corona behind the seal so the locked gate glows in the
    // ash haze instead of silhouetting as a flat black disc.
    const haloGeo = new THREE.CircleGeometry(TUNNEL_CONSTANTS.tunnelRadius + 2.4, 40)
    this.geometries.push(haloGeo)
    this.sealHaloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uFade: { value: 1 },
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
        uniform float uFade;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          float ring = exp(-pow((r - 0.84) * 7.0, 2.0));
          float breathe = 0.82 + 0.18 * sin(uTime * 0.8);
          float alpha = ring * 0.1 * breathe * uFade * smoothstep(1.0, 0.9, r);
          gl_FragColor = vec4(vec3(1.0, 0.45, 0.12), alpha);
        }
      `,
    })
    this.materials.push(this.sealHaloMat)
    const haloMesh = new THREE.Mesh(haloGeo, this.sealHaloMat)
    haloMesh.position.copy(entrancePt).addScaledVector(entranceTan, -0.12)
    haloMesh.lookAt(lookTarget)
    haloMesh.renderOrder = 2
    this.group.add(haloMesh)

    // 5. Vertical Golden Beacon above tunnel entrance (hidden until all 6 sockets lit)
    const beaconGeo = new THREE.CylinderGeometry(0.9, 3.6, 86, 20, 1, true)
    this.geometries.push(beaconGeo)
    this.beaconMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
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
        uniform float uIntensity;
        varying vec2 vUv;
        void main() {
          float verticalFade = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
          float shimmer = 0.78 + 0.22 * sin(vUv.y * 18.0 - uTime * 3.2);
          vec3 col = vec3(1.0, 0.78, 0.36);
          gl_FragColor = vec4(col, verticalFade * shimmer * uIntensity * 0.42);
        }
      `,
    })
    this.materials.push(this.beaconMat)
    this.beaconMesh = new THREE.Mesh(beaconGeo, this.beaconMat)
    this.beaconMesh.position.set(entrancePt.x, entrancePt.y + 42, entrancePt.z)
    this.beaconMesh.visible = false
    this.beaconMesh.renderOrder = 2
    this.group.add(this.beaconMesh)

    this.entranceLightPos.set(entrancePt.x, entrancePt.y + 2, entrancePt.z + 5)
    if (!this.sharedPortalLight) {
      this.entranceLight = new THREE.PointLight('#ffbe5c', 0, 56, 1.5)
      this.entranceLight.position.copy(this.entranceLightPos)
      this.group.add(this.entranceLight)
    } else {
      this.entranceLight = null
    }

    // 6. Streaming energy particles along tunnel spline (visible once unlocked)
    const streamCount = isMobileQuality ? 300 : 680
    const streamGeo = new THREE.BufferGeometry()
    const sPos = new Float32Array(streamCount * 3)
    const sParams = new Float32Array(streamCount * 3)
    const rightVec = new THREE.Vector3()
    const binormVec = new THREE.Vector3()
    for (let i = 0; i < streamCount; i++) {
      const t = i / streamCount
      const pt = this.curve.getPointAt(t)
      const tan = this.curve.getTangentAt(t)
      rightVec.crossVectors(tan, up).normalize()
      binormVec.crossVectors(rightVec, tan).normalize()
      const ang = i * 2.39996
      // Hug closely around the true tunnel corridor radius so the path ahead is unmistakable
      const rad = TUNNEL_CONSTANTS.tunnelRadius * (0.86 + ((i * 37) % 100) / 100 * 0.34)
      sPos[i * 3] = pt.x + (rightVec.x * Math.cos(ang) + binormVec.x * Math.sin(ang)) * rad
      sPos[i * 3 + 1] = pt.y + (rightVec.y * Math.cos(ang) + binormVec.y * Math.sin(ang)) * rad
      sPos[i * 3 + 2] = pt.z + (rightVec.z * Math.cos(ang) + binormVec.z * Math.sin(ang)) * rad

      sParams[i * 3] = t
      sParams[i * 3 + 1] = ((i * 53) % 100) / 100
      sParams[i * 3 + 2] = 0.6 + ((i * 19) % 100) / 100
    }
    streamGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3))
    streamGeo.setAttribute('aParam', new THREE.BufferAttribute(sParams, 3))
    this.geometries.push(streamGeo)

    this.streamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uUnlocked: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, isMobileQuality ? 1.25 : 1.5) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aParam;
        uniform float uTime;
        uniform float uUnlocked;
        uniform float uPixelRatio;
        varying float vAlpha;
        varying float vHeat;
        void main() {
          vec3 p = position;
          // Continuous wormhole stream drifting forward along the passage + gentle orbital twist
          float flowZ = fract(aParam.x + uTime * (0.18 + aParam.z * 0.24)) - aParam.x;
          p.z -= flowZ * 28.0;
          p.x += sin(uTime * 1.4 * aParam.z + aParam.x * 18.0) * 0.65;
          p.y += cos(uTime * 1.2 * aParam.z + aParam.y * 14.0) * 0.55;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float sz = (14.0 + aParam.y * 16.0) * uUnlocked;
          gl_PointSize = clamp((sz * uPixelRatio) / max(-mv.z, 1.0), 0.0, 11.0);
          vAlpha = (0.35 + 0.65 * aParam.x) * uUnlocked;
          vHeat = aParam.y;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying float vHeat;
        void main() {
          if (vAlpha <= 0.01) discard;
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float soft = pow(smoothstep(0.5, 0.04, d), 1.6);
          vec3 crimson = vec3(0.478, 0.059, 0.059);
          vec3 orange  = vec3(1.000, 0.353, 0.039);
          vec3 gold    = vec3(1.000, 0.714, 0.153);
          vec3 whiteG  = vec3(1.000, 0.953, 0.816);
          vec3 col = mix(crimson, orange, smoothstep(0.0, 0.4, vHeat));
          col = mix(col, gold, smoothstep(0.35, 0.78, vHeat));
          col = mix(col, whiteG, smoothstep(0.76, 1.0, vHeat));
          gl_FragColor = vec4(col, soft * vAlpha);
        }
      `,
    })
    this.materials.push(this.streamMat)
    const streamPoints = new THREE.Points(streamGeo, this.streamMat)
    this.group.add(streamPoints)

    // 7. Volumetric Golden Portal Gateway at tunnel exit (strictly hidden until unlocked)
    const exitPt = this.curve.getPointAt(1)
    const portalGeo = new THREE.CircleGeometry(TUNNEL_CONSTANTS.tunnelRadius + 0.5, 48)
    this.geometries.push(portalGeo)

    this.portalMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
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
        uniform float uIntensity;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          float ang = atan(p.y, p.x);
          float rays = 0.5 + 0.5 * sin(ang * 14.0 - uTime * 2.4 + r * 4.0);
          float core = exp(-r * r * 5.2);
          float softOuter = pow(smoothstep(1.0, 0.08, r), 2.1);
          vec3 innerWhiteGold = vec3(1.0, 0.953, 0.816); // #fff3d0
          vec3 midGold = vec3(1.0, 0.714, 0.153);        // #ffb627
          vec3 outerOrange = vec3(1.0, 0.353, 0.039);    // #ff5a0a
          vec3 col = mix(outerOrange, midGold, clamp(softOuter + rays * 0.2, 0.0, 1.0));
          col = mix(col, innerWhiteGold, clamp(core * 0.85, 0.0, 1.0));
          float alpha = clamp((core * 0.56 + softOuter * 0.24 + rays * softOuter * 0.12) * uIntensity, 0.0, 0.94);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    })
    this.materials.push(this.portalMat)

    this.portalMesh = new THREE.Mesh(portalGeo, this.portalMat)
    this.portalMesh.position.copy(exitPt)
    this.portalMesh.visible = false
    this.portalMesh.renderOrder = 5
    this.group.add(this.portalMesh)

    this.portalLightPos.set(exitPt.x, exitPt.y, exitPt.z + 6)
    if (!this.sharedPortalLight) {
      this.portalLight = new THREE.PointLight('#ffd888', 0, 95, 1.3)
      this.portalLight.position.copy(this.portalLightPos)
      this.group.add(this.portalLight)
    } else {
      this.portalLight = null
    }
  }

  public setDiscoveredCount(count: number, instantUnlock = false): void {
    this.discoveredCount = Math.max(0, Math.min(6, count))
    this.unlocked = this.discoveredCount >= 6
    if (this.unlocked && instantUnlock) {
      this.unlockAnim = 1
    }
  }

  public setUnlocked(isUnlocked: boolean): void {
    this.unlocked = isUnlocked
    if (isUnlocked && this.discoveredCount < 6) {
      this.discoveredCount = 6
    }
  }

  public update(time: number, dt: number, tunnelProgress: number): void {
    const targetUnlock = this.unlocked ? 1 : 0
    this.unlockAnim += (targetUnlock - this.unlockAnim) * (1 - Math.exp(-dt * 2.2))

    this.tunnelShellMat.uniforms.uTime.value = time
    this.tunnelShellMat.uniforms.uUnlocked.value = this.unlockAnim
    this.tunnelShellMat.uniforms.uProgress.value = tunnelProgress

    this.entranceArchMat.color.copy(_colLockedArch).lerp(_colUnlockedArch, this.unlockAnim)
    this.entranceArchMat.metalness = 0.22 + this.unlockAnim * 0.56
    this.entranceArchMat.roughness = 0.86 - this.unlockAnim * 0.52
    this.entranceArchMat.emissiveIntensity = this.unlockAnim * 0.55

    this.kintsugiMat.emissiveIntensity = 0.3 + (this.discoveredCount / 6) * 0.65

    // Light each of the 6 arch crystal sockets progressively as discoveries accumulate
    for (let i = 0; i < this.socketMaterials.length; i++) {
      const lit = i < this.discoveredCount
      const sm = this.socketMaterials[i]
      const targetEmissive = lit ? 1.65 : 0.0
      sm.emissiveIntensity += (targetEmissive - sm.emissiveIntensity) * (1 - Math.exp(-dt * 4.0))
      sm.color.copy(lit ? _colSocketOn : _colSocketOff)
    }

    // Flickering flame braziers & drifting embers
    for (let i = 0; i < this.brazierFlameMats.length; i++) {
      this.brazierFlameMats[i].uniforms.uTime.value = time
    }
    for (let i = 0; i < this.brazierLights.length; i++) {
      const flicker = 0.85 + 0.15 * Math.sin(time * 9.5 + i * 2.7)
      this.brazierLights[i].intensity = (2.1 + this.unlockAnim * 1.4) * flicker
    }
    this.brazierEmberMat.uniforms.uTime.value = time

    this.lockSealMat.uniforms.uTime.value = time
    this.lockSealMat.uniforms.uDissolve.value = this.unlockAnim
    this.lockSealMesh.visible = this.unlockAnim < 0.96

    this.sealHaloMat.uniforms.uTime.value = time
    this.sealHaloMat.uniforms.uFade.value = 1 - this.unlockAnim

    this.beaconMesh.visible = this.unlockAnim > 0.02
    this.beaconMat.uniforms.uTime.value = time
    this.beaconMat.uniforms.uIntensity.value = this.unlockAnim * 0.34 * (1 - tunnelProgress * 0.9)

    if (this.entranceLight) {
      this.entranceLight.intensity = this.unlockAnim * 1.55 * (1 - tunnelProgress * 0.85)
    }

    this.streamMat.uniforms.uTime.value = time
    this.streamMat.uniforms.uUnlocked.value = this.unlockAnim

    // Portal exit aperture starts soft/warm on entry and brightens gradually after passing halfway (t > 0.42)
    const lateRamp = Math.max(0, (tunnelProgress - 0.40) / 0.60)
    const easedLate = lateRamp * lateRamp * (3 - 2 * lateRamp)
    this.portalMesh.visible = this.unlockAnim > 0.04
    this.portalMat.uniforms.uTime.value = time
    this.portalMat.uniforms.uIntensity.value = this.unlockAnim * (0.20 + easedLate * 0.82)
    if (this.portalLight) {
      this.portalLight.intensity = this.unlockAnim * (0.75 + easedLate * 4.8)
    } else if (this.sharedPortalLight) {
      const blend = Math.min(1, Math.max(0, tunnelProgress * 1.4))
      this.sharedPortalLight.position.lerpVectors(this.entranceLightPos, this.portalLightPos, blend)
      this.sharedPortalLight.intensity = this.unlockAnim * (1.55 + easedLate * 4.2)
    }
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose()
    for (const m of this.materials) m.dispose()
    this.socketMaterials.length = 0
    this.brazierFlameMats.length = 0
    this.brazierLights.length = 0
    this.group.clear()
  }
}
