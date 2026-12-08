import * as THREE from 'three'
import { COSMIC_DISTURBANCE_SLOTS } from '../CosmicPointerDistortion'

let _sharedNoiseTex: THREE.DataTexture | null = null

function getSharedNoiseTexture(): THREE.DataTexture {
  if (_sharedNoiseTex) return _sharedNoiseTex
  const size = 256
  const data = new Uint8Array(size * size * 4)
  // Deterministic PRNG for repeatable organic nebula noise
  let s = 0x9e3779b9
  const nextByte = () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) & 255
  }
  for (let i = 0; i < data.length; i += 4) {
    data[i] = nextByte()
    data[i + 1] = nextByte()
    data[i + 2] = nextByte()
    data[i + 3] = nextByte()
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.minFilter = THREE.LinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = false
  tex.needsUpdate = true
  _sharedNoiseTex = tex
  return tex
}

const NOISE_GLSL = /* glsl */ `
uniform sampler2D uNoiseTex;

float noise2D(vec2 p) {
  return texture2D(uNoiseTex, p * 0.00390625).r;
}

float fbm(vec2 p, float quality) {
  float value = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  // 3-tier adaptive octaves using hardware-filtered noise texture: High = 3, Balanced/Perf = 2
  int octaves = quality > 0.75 ? 3 : 2;
  for (int i = 0; i < 3; i++) {
    if (i >= octaves) break;
    value += amp * noise2D(p);
    p = rot * p * 2.02;
    amp *= 0.5;
  }
  return value;
}

// Fast 2-octave FBM for organic curl-flow filaments and domain-warp base
float fbmFast(vec2 p) {
  float v = 0.55 * texture2D(uNoiseTex, p * 0.00390625).r;
  v += 0.35 * texture2D(uNoiseTex, (mat2(0.8, 0.6, -0.6, 0.8) * p * 2.08 + 1.7) * 0.00390625).g;
  return v;
}
`

function createDefaultTrailArray(isVel: boolean): THREE.Vector4[] {
  const arr: THREE.Vector4[] = []
  for (let i = 0; i < COSMIC_DISTURBANCE_SLOTS; i++) {
    arr.push(isVel ? new THREE.Vector4(0, 0, 1, 0) : new THREE.Vector4(0, 0, 0, 0.16))
  }
  return arr
}

/**
 * Layer 1 & Layer 4: Living Fluid Cosmic Nebula + Cursor-Induced Space Distortion
 *
 * Uses 2-stage domain warping, curl-noise-inspired asymmetric eddies, velocity-aligned cloud
 * stretching, and gradual disturbance expansion/decay — NEVER concentric water ripples.
 *
 * Palette calibrated strictly to MOKSHA X:
 *   Deep Obsidian (#080604), Dark Charcoal (#15100C), Burnt Orange (#A94312),
 *   Phoenix Orange (#D95C18), Amber (#F2A33A), Champagne Gold (#E8C98D).
 */
export function createCosmicSkyMaterial(
  lowPower = false,
  trailPos?: THREE.Vector4[],
  trailVel?: THREE.Vector4[]
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'MokshaCosmicSky',
    depthWrite: false,
    depthTest: false,
    uniforms: {
      uNoiseTex: { value: getSharedNoiseTexture() },
      uTime: { value: 0 },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uScroll: { value: 0 },
      uUniverseBrightness: { value: 1.0 },
      uSolarIntensity: { value: 0.45 },
      uPlanetOffsetY: { value: -0.92 },
      uPlanetIntensity: { value: 0.78 },
      uPhoenixScreenPos: { value: new THREE.Vector2(-0.22, 0.04) },
      uFireScatter: { value: 0.65 },
      uNebulaQuality: { value: lowPower ? 0.5 : 1.0 },
      uDistortIntensity: { value: 1.0 },
      uMaxDistortStrength: { value: 0.0 },
      uForestAtmosphere: { value: 1.0 },
      uGoldenExpanse: { value: 0.0 },
      uSpatialPassage: { value: 0.0 },
      uTrailPos: { value: trailPos || createDefaultTrailArray(false) },
      uTrailVel: { value: trailVel || createDefaultTrailArray(true) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.9999, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;

      uniform float uTime;
      uniform vec2 uResolution;
      uniform vec2 uMouse;
      uniform float uScroll;
      uniform float uUniverseBrightness;
      uniform float uSolarIntensity;
      uniform float uPlanetOffsetY;
      uniform float uPlanetIntensity;
      uniform vec2 uPhoenixScreenPos;
      uniform float uFireScatter;
      uniform float uNebulaQuality;
      uniform float uDistortIntensity;
      uniform float uMaxDistortStrength;
      uniform float uForestAtmosphere;
      uniform float uGoldenExpanse;
      uniform float uSpatialPassage;
      uniform vec4 uTrailPos[${COSMIC_DISTURBANCE_SLOTS}];
      uniform vec4 uTrailVel[${COSMIC_DISTURBANCE_SLOTS}];

      ${NOISE_GLSL}

      void main() {
        float aspect = uResolution.x / max(uResolution.y, 1.0);
        vec2 uv = vUv;
        vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

        // ============================================================
        // CURSOR-INDUCED & PHOENIX-WAKE SPACE DISTORTION FLOW FIELD
        // Zero-cost early-out when idle; noise hoisted OUTSIDE loop!
        // ============================================================
        vec2 flowWarp = vec2(0.0);
        float rawWakeEnv = 0.0;
        float rawShearEnv = 0.0;
        float rawPhoenixEnv = 0.0;

        if (uMaxDistortStrength > 0.004) {
          float asymField = fbmFast(p * 3.1 + vec2(uTime * 0.08, -uTime * 0.06));
          vec2 curlJitter = vec2(
            sin(asymField * 6.2831 + p.y * 4.2),
            cos(asymField * 6.2831 - p.x * 4.2)
          );

          int activeSlots = uNebulaQuality > 0.75 ? ${COSMIC_DISTURBANCE_SLOTS} : (uNebulaQuality > 0.25 ? 8 : 5);
          for (int i = 0; i < ${COSMIC_DISTURBANCE_SLOTS}; i++) {
            if (i >= activeSlots) break;
            vec4 tp = uTrailPos[i];
            float strength = tp.z * uDistortIntensity;
            if (strength < 0.008) continue;

            vec2 d = p - tp.xy;
            // Fast bounding-box reject before sqrt / exp
            float maxSpan = tp.w * 2.6;
            if (abs(d.x) > maxSpan || abs(d.y) > maxSpan) continue;

            vec4 tv = uTrailVel[i];
            float speedSq = dot(tv.xy, tv.xy);
            float speed = speedSq > 0.0004 ? sqrt(speedSq) : 0.0;
            vec2 vDir = speed > 0.02 ? tv.xy / speed : vec2(0.707, 0.707);
            vec2 vPerp = vec2(-vDir.y, vDir.x);

            float along = dot(d, vDir);
            float across = dot(d, vPerp);
            float stretch = 1.0 + min(speed * 0.52, 1.15);

            vec2 aniso = vec2(along / stretch, across * 1.18) + curlJitter * (0.042 * tp.w);
            float r2 = dot(aniso, aniso);
            float invR2 = 1.0 / max(tp.w * tp.w, 0.008);
            float env = exp(-r2 * invR2 * 2.15) * strength;

            if (env < 0.004) continue;

            vec2 swirlDir = vec2(-d.y, d.x) * tv.z;
            vec2 dragVec = -tv.xy * 0.14;
            float wakeDipole = smoothstep(-0.35, 0.35, along);
            vec2 pushPull = normalize(d + curlJitter * 0.05 + vec2(0.0001)) * mix(-0.075, 0.095, wakeDipole);

            flowWarp += (dragVec + swirlDir * 0.48 + pushPull * 0.42) * env;

            if (tv.w > 0.5) {
              rawPhoenixEnv += env;
            } else {
              rawWakeEnv += env;
              rawShearEnv += env * min(1.0, 0.35 + speed * 0.45);
            }
          }

          float warpMag = length(flowWarp);
          if (warpMag > 0.42) {
            flowWarp *= 0.42 / warpMag;
          }
        }

        // Subtle Interstellar-inspired gravitational lensing warp during Chapter V Spatial Passage
        vec2 lensWarp = vec2(0.0);
        if (uSpatialPassage > 0.01) {
          vec2 lensOrigin = vec2(0.06 * sin(uTime * 0.12), 0.04);
          vec2 toLens = p - lensOrigin;
          float rLens = length(toLens);
          float bend = (0.048 * uSpatialPassage) / (rLens * rLens + 0.18);
          vec2 tangentDir = vec2(-toLens.y, toLens.x) / max(rLens, 0.08);
          lensWarp = (toLens * 0.28 + tangentDir * 0.42) * min(bend, 0.22);
        }

        // Multi-speed parallax layers + fluid space warp + gravitational lensing
        vec2 parallaxFar = uMouse * 0.018 + vec2(0.0, -uScroll * 0.15) + flowWarp * 0.42 + lensWarp * 0.65;
        vec2 parallaxNear = uMouse * 0.036 + vec2(0.0, -uScroll * 0.32) + flowWarp * 1.08 + lensWarp;

        // LAYER 1: 2-stage Domain-Warped Interstellar Nebula (Hardware-filtered noise texture)
        float t = uTime * 0.022;
        vec2 q = vec2(
          fbmFast(p * 1.25 + parallaxFar + vec2(t, -t * 0.6)),
          fbmFast(p * 1.35 + parallaxFar + vec2(-t * 0.55 + 4.3, t * 0.72 + 1.8))
        );

        float n1 = fbm(p * 1.45 + parallaxFar + q * 0.72 + flowWarp * 0.55, uNebulaQuality);
        float n2 = fbm(p * 2.25 + parallaxNear - vec2(n1 * 0.78, t * 1.1) + q * 0.48, uNebulaQuality);
        float filamentNoise = fbmFast(p * 3.8 + parallaxNear * 1.4 - q * 0.9 + vec2(uTime * 0.05, -uTime * 0.04));

        float indigoCloud = smoothstep(0.26, 0.86, n1 * 0.58 + n2 * 0.46);
        float violetCloud = smoothstep(0.36, 0.88, q.y * 0.62 + n1 * 0.44);
        float cobaltVeil = smoothstep(0.46, 0.92, q.x * 0.58 + n2 * 0.46);
        float burgundyCloud = smoothstep(0.42, 0.9, n2 * 0.72 + n1 * 0.34);

        // Unified MOKSHA X Obsidian, Burnt Umber, Phoenix Orange & Antique Gold Cosmos Palette (ZERO GREEN):
        //   Tunnel (uForestAtmosphere = 0.0): Deep Obsidian (#080604), Dark Charcoal (#15100C), Burnt Orange (#A94312), Amber (#F2A33A)
        //   Website Sky (uForestAtmosphere = 1.0): Deep Obsidian (#080604), Deep Ember Brown (#32190D), Burnt Umber (#26140C), Antique Gold (#A98743)
        vec3 colObsidian   = mix(vec3(0.008, 0.005, 0.003), vec3(0.011, 0.007, 0.004), uForestAtmosphere);
        vec3 colDeepForest = mix(vec3(0.028, 0.016, 0.009), vec3(0.042, 0.022, 0.011), uForestAtmosphere);
        vec3 colEmeraldMist= mix(vec3(0.115, 0.042, 0.012), vec3(0.095, 0.040, 0.015), uForestAtmosphere);
        vec3 colUmber      = vec3(0.088, 0.038, 0.014);    // Deep Burnt Umber (#26140C)
        vec3 colDeepCopper = vec3(0.320, 0.118, 0.026);    // Burnt Orange (#A94312)
        vec3 colEmber      = vec3(0.620, 0.340, 0.085);    // Phoenix Orange / Amber (#F2A33A)
        vec3 colWarmIvory  = vec3(0.920, 0.780, 0.520);    // Champagne Gold (#E8C98D)

        vec3 color = mix(colObsidian, colDeepForest, indigoCloud * 0.94);
        color = mix(color, colEmeraldMist, violetCloud * 0.56);
        color += colEmeraldMist * cobaltVeil * 0.32 * (0.65 + 0.35 * filamentNoise);
        color = mix(color, colUmber, burgundyCloud * 0.24);
        color += colDeepCopper * smoothstep(0.62, 0.94, n1 * n2 * 1.85) * (0.20 + 0.24 * uSolarIntensity);

        // Spatial Passage restrained asymmetric gravitational light-bending streaks (zero circular rings!)
        if (uSpatialPassage > 0.01) {
          float diagA = (p.x * 0.78 + p.y * 0.62) + lensWarp.x * 2.4;
          float diagB = (p.x * -0.68 + p.y * 0.74) + lensWarp.y * 2.4;
          float bandA = exp(-abs(diagA - 0.12) * 5.2) * (0.45 + 0.55 * filamentNoise);
          float bandB = exp(-abs(diagB + 0.08) * 6.4) * (0.4 + 0.6 * n2);
          float depthFade = smoothstep(1.25, 0.18, length(p));
          vec3 gravCol = mix(colDeepCopper, colWarmIvory * 0.76, smoothstep(0.2, 0.85, bandA + bandB));
          color += gravCol * (bandA * 0.24 + bandB * 0.18) * depthFade * uSpatialPassage;
        }

        // Final Expanse vast golden horizon warmth (concentrated above lower text zone)
        if (uGoldenExpanse > 0.01) {
          float horizonGlow = exp(-abs(p.y - 0.10) * 3.8) * exp(-abs(p.x) * 0.72);
          float lowerDamp = smoothstep(-0.48, -0.04, p.y);
          color += mix(colEmber * 0.44, colWarmIvory * 0.34, horizonGlow) * horizonGlow * lowerDamp * uGoldenExpanse * 0.72;
        }

        // LAYER 3: Cursor-Induced & Phoenix-Wake Luminous Energy Disturbances (reuses filamentNoise!)
        float localFilament = smoothstep(0.24, 0.88, filamentNoise);
        float totalWake = clamp(rawWakeEnv * (0.45 + 0.75 * localFilament), 0.0, 1.35);
        if (totalWake > 0.004) {
          float wispy = smoothstep(0.16, 0.9, filamentNoise * 0.65 + n2 * 0.45);
          vec3 wakeBase = mix(colEmeraldMist * 1.35, colDeepCopper * 1.35, smoothstep(0.0, 0.62, totalWake));
          wakeBase = mix(wakeBase, colEmber * 1.15, smoothstep(0.24, 0.88, wispy * totalWake));
          color += wakeBase * totalWake * (0.24 + 0.30 * wispy);

          float shearGlow = rawShearEnv * smoothstep(0.35, 0.92, localFilament);
          float hotStreak = clamp(shearGlow * smoothstep(0.48, 0.95, filamentNoise), 0.0, 0.85);
          color += mix(colEmber, colWarmIvory, smoothstep(0.28, 0.85, hotStreak)) * hotStreak * 0.24;
        }

        float pWake = clamp(rawPhoenixEnv * (0.55 + 0.65 * localFilament), 0.0, 1.0);
        if (pWake > 0.004) {
          vec3 phWakeCol = mix(colDeepCopper, colEmber, smoothstep(0.25, 0.85, filamentNoise));
          color += phWakeCol * pWake * 0.22;
        }

        // LAYER 4: Subtle drifting atmospheric veil & diagonal volumetric shafts
        float waveCoord = (p.x + flowWarp.x * 0.7) * 1.65 + (p.y + flowWarp.y * 0.7) * 0.95 + sin(p.y * 2.4 - uTime * 0.18) * 0.45;
        float auroraDy = (p.y + flowWarp.y * 0.45) - 0.14 * sin(p.x * 1.4 + uTime * 0.14) - 0.08;
        float auroraBand = exp(-(auroraDy * auroraDy) * 6.5);
        float auroraShimmer = smoothstep(0.38, 0.88, filamentNoise * 0.62 + (0.5 + 0.5 * sin(waveCoord * 2.2 - uTime * 0.24)) * 0.38);
        float energyPulse = 0.78 + 0.22 * sin(uTime * 0.55 - length(p) * 2.4);
        vec3 auroraTint = mix(colEmeraldMist * 1.45, vec3(0.30, 0.18, 0.055), smoothstep(-0.6, 0.7, p.x));
        color += auroraTint * auroraBand * auroraShimmer * energyPulse * 0.24;

        // Subtle diagonal volumetric golden light shafts descending from upper zenith
        float shaftAngle = (p.x + flowWarp.x * 0.4) * 0.85 - p.y * 0.48;
        float shafts = pow(max(0.0001, 0.5 + 0.5 * sin(shaftAngle * 5.2 + n1 * 2.6 + uTime * 0.09)), 5.0);
        float shaftMask = smoothstep(-0.45, 0.55, p.y) * exp(-abs(p.x) * 0.95);
        color += vec3(0.22, 0.15, 0.055) * shafts * shaftMask * (0.12 + 0.20 * uSolarIntensity);

        // LAYER 5: Real-time Phoenix fire atmospheric light scattering onto surrounding nebulae
        vec2 phoenixP = uPhoenixScreenPos * vec2(aspect * 0.5, 0.5);
        float distPhoenix = length(p - phoenixP);
        float fireScatter = exp(-distPhoenix * 2.65) * uFireScatter * (0.58 + 0.42 * n2);
        color += mix(vec3(0.24, 0.055, 0.022), vec3(0.48, 0.155, 0.036), exp(-distPhoenix * 4.0)) * fireScatter * 0.52;

        // Restrained warm solar heart atmospheric depth (never washes out the Phoenix)
        float distCore = length(p - vec2(0.0, 0.02) - uMouse * 0.02);
        float solarBloom = exp(-distCore * 2.95) * uSolarIntensity * (0.62 + 0.38 * n1);
        color += vec3(0.32, 0.11, 0.028) * solarBloom * 0.56;

        // Deep obsidian planet horizon silhouette with refined Amber & Champagne Gold eclipse rim
        vec2 planetCenter = vec2(0.0, uPlanetOffsetY);
        float planetRadius = 1.06;
        float dPlanet = length(p - planetCenter);

        float planetMask = 1.0 - smoothstep(planetRadius - 0.008, planetRadius + 0.01, dPlanet);
        vec3 planetBody = mix(vec3(0.007, 0.005, 0.003), vec3(0.010, 0.006, 0.004), uForestAtmosphere);
        color = mix(color, planetBody, planetMask * 0.95 * uPlanetIntensity);

        float rimDist = abs(dPlanet - planetRadius);
        float thinRim = exp(-rimDist * 145.0) * 0.56;
        float outerGlow = exp(-max(dPlanet - planetRadius, 0.0) * 24.0) * 0.14;
        float topArcMask = smoothstep(-0.28, 0.32, (p.y - planetCenter.y) / planetRadius);

        vec3 rimSecondary = mix(vec3(0.74, 0.32, 0.09), vec3(0.58, 0.28, 0.08), uForestAtmosphere);
        vec3 rimChampagne = vec3(0.90, 0.76, 0.48);
        vec3 rimColor = mix(rimSecondary, rimChampagne, clamp(0.56 + uSolarIntensity * 0.38, 0.0, 0.95));
        color += rimColor * (thinRim + outerGlow) * topArcMask * uPlanetIntensity;

        color *= uUniverseBrightness;

        // Cinematic obsidian edge vignette framing the center stage
        float vig = smoothstep(1.44, 0.26, length(p));
        color *= mix(0.52, 1.0, vig);

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  })
}

/**
 * Layer 2: Multi-Depth Twinkling Starfield with Cursor Proximity Brightening & Subtle Deflection
 */
export function createStarfieldMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'MokshaStarfield',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uNoiseTex: { value: getSharedNoiseTexture() },
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uScroll: { value: 0 },
      uBrightness: { value: 1.0 },
      uCursorWorld: { value: new THREE.Vector3(0, 0, -2.0) },
      uCursorVel: { value: new THREE.Vector3(0, 0, 0) },
      uCursorEnergy: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      attribute float aTint;

      varying float vAlpha;
      varying float vTint;
      varying float vExcited;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uScroll;
      uniform float uBrightness;
      uniform vec3 uCursorWorld;
      uniform vec3 uCursorVel;
      uniform float uCursorEnergy;

      void main() {
        vec3 pos = position;
        // Depth-scaled parallax drift across near / mid / far starfield bands
        float depthNorm = clamp((-pos.z - 3.0) / 14.0, 0.0, 1.0);
        float parallaxRate = mix(4.2, 1.2, depthNorm);
        pos.y = mod(pos.y + uScroll * parallaxRate + uTime * (0.045 * (1.0 - depthNorm)) + 12.0, 24.0) - 12.0;

        // Cursor-induced gravitational shimmer & subtle swirling deflection on nearby stars
        vec2 toStar = pos.xy - uCursorWorld.xy * mix(1.25, 2.2, depthNorm);
        float dist = length(toStar);
        float influence = exp(-dist * dist * 0.16) * uCursorEnergy * mix(1.0, 0.35, depthNorm);
        vec2 swirl = vec2(-toStar.y, toStar.x) / max(dist, 0.25);
        pos.xy += (normalize(toStar + vec2(0.001)) * 0.32 + swirl * 0.28 + uCursorVel.xy * 0.045) * influence;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float twinkle = 0.48 + 0.52 * sin(uTime * (0.85 + aPhase * 1.9) + aPhase * 31.0);
        vExcited = clamp(influence * 1.4, 0.0, 1.0);
        vAlpha = (twinkle * mix(1.0, 0.62, depthNorm) + vExcited * 0.65) * clamp(uBrightness, 0.5, 1.45);
        vTint = aTint;

        gl_PointSize = min(22.0, aSize * (1.0 + vExcited * 0.42) * uPixelRatio * (19.0 / max(-mvPosition.z, 1.0)));
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vTint;
      varying float vExcited;

      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;

        float core = exp(-d * 9.5);
        float halo = smoothstep(0.5, 0.0, d) * (0.28 + 0.22 * vExcited);
        vec3 ivoryStar = vec3(0.96, 0.90, 0.78);
        vec3 amberStar = vec3(0.92, 0.62, 0.28);
        vec3 bronzeGold = vec3(0.98, 0.76, 0.40);

        vec3 col = vTint < 0.5
          ? mix(amberStar, ivoryStar, vTint * 2.0)
          : mix(ivoryStar, bronzeGold, (vTint - 0.5) * 2.0);
        col = mix(col, vec3(1.12, 0.88, 0.52), vExcited * 0.55);

        gl_FragColor = vec4(col, (core + halo) * vAlpha);
      }
    `,
  })
}

/**
 * Layer 3: Drifting 3D Cosmic Dust & Glowing Fragments reacting to BOTH Cursor & Flying Phoenix
 */
export function createCosmicDustMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'MokshaCosmicDust',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uNoiseTex: { value: getSharedNoiseTexture() },
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uScroll: { value: 0 },
      uBrightness: { value: 1.0 },
      uCursorWorld: { value: new THREE.Vector3(0, 0, -2.0) },
      uCursorVel: { value: new THREE.Vector3(0, 0, 0) },
      uCursorEnergy: { value: 0.0 },
      uPhoenixWorld: { value: new THREE.Vector3(0, 0, 0) },
      uPhoenixVel: { value: new THREE.Vector3(0, 0, 0) },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aSize;
      attribute float aSpeed;

      varying float vAlpha;
      varying float vSeed;
      varying float vEnergy;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uScroll;
      uniform float uBrightness;
      uniform vec3 uCursorWorld;
      uniform vec3 uCursorVel;
      uniform float uCursorEnergy;
      uniform vec3 uPhoenixWorld;
      uniform vec3 uPhoenixVel;

      void main() {
        vec3 pos = position;
        float zSpan = 16.0;
        float zOffset = mod(pos.z + uTime * (0.28 + aSpeed * 0.42) + uScroll * 4.5 + 12.0, zSpan) - 12.0;
        pos.z = zOffset;
        pos.x += sin(uTime * 0.32 + aSeed * 18.0) * 0.35;
        pos.y += cos(uTime * 0.26 + aSeed * 14.0) * 0.25;

        // Cursor-induced curved swirl & trajectory deflection
        vec2 cDelta = pos.xy - uCursorWorld.xy;
        float cDist = length(cDelta);
        float cInfl = exp(-cDist * cDist * 0.22) * uCursorEnergy;
        float spinDir = aSeed > 0.5 ? 1.0 : -1.0;
        vec2 cSwirl = vec2(-cDelta.y, cDelta.x) * spinDir / max(cDist, 0.3);
        pos.xy += (normalize(cDelta + vec2(0.001)) * 0.52 + cSwirl * 0.62 + uCursorVel.xy * 0.095) * cInfl;
        pos.z += cInfl * 0.38;

        // Independent Phoenix flight wake parting nearby cosmic dust
        vec3 pDelta = pos - uPhoenixWorld;
        float pDist = length(pDelta);
        float pSpeed = length(uPhoenixVel);
        float pInfl = exp(-pDist * pDist * 0.26) * clamp(0.28 + pSpeed * 0.25, 0.0, 1.0);
        pos.xy += (normalize(pDelta.xy + vec2(0.001)) * 0.45 - uPhoenixVel.xy * 0.14) * pInfl;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float farFade = smoothstep(-12.0, -7.5, zOffset);
        float nearFade = smoothstep(3.8, 0.6, zOffset);
        vEnergy = clamp(cInfl * 1.25 + pInfl * 0.9, 0.0, 1.0);
        vAlpha = farFade * nearFade * (0.24 + 0.28 * sin(uTime * 1.4 + aSeed * 25.0) + vEnergy * 0.42) * clamp(uBrightness, 0.5, 1.3);
        vSeed = aSeed;

        gl_PointSize = min(30.0, aSize * (1.0 + vEnergy * 0.35) * uPixelRatio * (15.0 / max(-mvPosition.z, 1.0)));
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vSeed;
      varying float vEnergy;

      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float edge = max(0.0, 1.0 - d * 2.0);
        float soft = edge * edge;
        vec3 warmCharcoalDust = vec3(0.56, 0.26, 0.10);
        vec3 copperDust = vec3(0.82, 0.38, 0.14);
        vec3 goldDust = vec3(0.98, 0.78, 0.42);
        vec3 baseCol = mix(warmCharcoalDust, copperDust, smoothstep(0.2, 0.85, vSeed));
        vec3 col = mix(baseCol, goldDust, clamp(vEnergy * 0.78 + vSeed * 0.22, 0.0, 1.0));
        gl_FragColor = vec4(col, soft * vAlpha);
      }
    `,
  })
}

/**
 * Layer 3B: Dedicated Reactive Cosmic Swirl Particles
 * Curves around the cursor & flying Phoenix with varied depths, speeds, and smooth return-to-orbit physics.
 */
export function createReactiveNebulaParticlesMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'MokshaReactiveNebula',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uNoiseTex: { value: getSharedNoiseTexture() },
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uBrightness: { value: 1.0 },
      uCursorWorld: { value: new THREE.Vector3(0, 0, -2.0) },
      uCursorVel: { value: new THREE.Vector3(0, 0, 0) },
      uCursorEnergy: { value: 0.0 },
      uPhoenixWorld: { value: new THREE.Vector3(0, 0, 0) },
      uPhoenixVel: { value: new THREE.Vector3(0, 0, 0) },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aSize;
      attribute float aOrbitSpeed;

      varying float vAlpha;
      varying float vExcite;
      varying float vSeed;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uBrightness;
      uniform vec3 uCursorWorld;
      uniform vec3 uCursorVel;
      uniform float uCursorEnergy;
      uniform vec3 uPhoenixWorld;
      uniform vec3 uPhoenixVel;

      void main() {
        vec3 pos = position;
        float phase = uTime * (0.22 + aOrbitSpeed * 0.35) + aSeed * 37.0;
        // Natural slow interstellar orbital drift
        pos.x += cos(phase) * (0.35 + aSeed * 0.32);
        pos.y += sin(phase * 0.85) * (0.28 + aSeed * 0.24);

        // Strong, graceful fluid vortex response to cursor proximity & travel velocity
        vec2 cDelta = pos.xy - uCursorWorld.xy;
        float cDist = length(cDelta);
        float cZone = exp(-cDist * cDist * 0.19) * uCursorEnergy;
        float handedness = aSeed > 0.5 ? 1.0 : -1.0;
        vec2 tangent = vec2(-cDelta.y, cDelta.x) * handedness / max(cDist, 0.22);
        vec2 radialPush = cDelta / max(cDist, 0.22);

        // Curves around cursor + entrained softly in wake velocity
        pos.xy += (tangent * 0.92 + radialPush * 0.48 + uCursorVel.xy * 0.14) * cZone;
        pos.z += cZone * 0.65;

        // Secondary response to the 3D flying Phoenix
        vec3 pDelta = pos - uPhoenixWorld;
        float pDist = length(pDelta);
        float pSpeed = length(uPhoenixVel);
        float pZone = exp(-pDist * pDist * 0.24) * clamp(0.18 + pSpeed * 0.32, 0.0, 1.0);
        vec2 pTang = vec2(-pDelta.y, pDelta.x) * (-handedness) / max(length(pDelta.xy), 0.25);
        pos.xy += (pTang * 0.55 - uPhoenixVel.xy * 0.16) * pZone;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        vExcite = clamp(cZone * 1.45 + pZone * 0.95, 0.0, 1.0);
        vSeed = aSeed;
        float shimmer = 0.58 + 0.42 * sin(uTime * (1.8 + aOrbitSpeed * 2.4) + aSeed * 43.0);
        vAlpha = (0.18 * shimmer + 0.68 * vExcite) * clamp(uBrightness, 0.5, 1.35);

        float sz = aSize * (0.85 + 0.72 * vExcite);
        gl_PointSize = min(32.0, sz * uPixelRatio * (18.0 / max(-mvPosition.z, 1.0)));
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vExcite;
      varying float vSeed;

      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;

        float core = exp(-d * 9.0);
        float aura = pow(max(0.0001, 1.0 - d * 2.0), 2.1) * 0.45;
        vec3 amberCalm = vec3(0.58, 0.28, 0.10);
        vec3 bronzeCalm = vec3(0.76, 0.46, 0.18);
        vec3 copperWarm = vec3(0.92, 0.44, 0.16);
        vec3 champagneGold = vec3(1.18, 0.92, 0.52);

        vec3 calmCol = mix(amberCalm, bronzeCalm, vSeed);
        vec3 activeCol = mix(copperWarm, champagneGold, smoothstep(0.25, 0.92, vExcite));
        vec3 col = mix(calmCol, activeCol, clamp(vExcite * 0.92, 0.0, 1.0));

        gl_FragColor = vec4(col, (core + aura) * vAlpha);
      }
    `,
  })
}

/**
 * Layer 5: Rising Phoenix Ember Field surrounding the bird & swirling inward during Rebirth
 */
export function createEmberParticlesMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'MokshaEmberField',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uNoiseTex: { value: getSharedNoiseTexture() },
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uEmberIntensity: { value: 0.58 },
      uGatherFactor: { value: 0.0 },
      uOrigin: { value: new THREE.Vector3(0, 0, 0) },
    },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute float aSize;
      attribute float aSpeed;

      varying float vLife;
      varying float vSeed;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uGatherFactor;
      uniform vec3 uOrigin;

      void main() {
        float cycle = fract(aSeed + uTime * aSpeed * 0.14);
        vLife = sin(cycle * 3.14159265);
        vSeed = aSeed;

        float angle = aSeed * 6.28318 + uTime * (0.28 + aSpeed * 0.36);
        float radius = mix(0.4 + aSeed * 3.1, 0.14 + aSeed * 0.52, uGatherFactor);
        vec3 spreadPos = vec3(
          cos(angle) * radius + sin(uTime * 0.65 + aSeed * 12.0) * 0.32,
          mix(-2.0, 2.8, cycle),
          sin(angle) * radius * 0.65
        );

        vec3 pos = mix(position + spreadPos, uOrigin + spreadPos * 0.58, 0.74);
        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        gl_PointSize = min(34.0, aSize * uPixelRatio * (0.62 + 0.62 * vLife) * (17.0 / max(-mvPosition.z, 1.0)));
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vLife;
      varying float vSeed;

      uniform float uEmberIntensity;

      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;

        float glow = exp(-d * 7.2);
        vec3 crimson = vec3(0.82, 0.16, 0.14);
        vec3 ember = vec3(1.12, 0.42, 0.09);
        vec3 gold = vec3(1.42, 0.94, 0.42);
        vec3 col = mix(crimson, ember, smoothstep(0.1, 0.52, glow));
        col = mix(col, gold, smoothstep(0.55, 0.92, glow));

        float alpha = glow * vLife * uEmberIntensity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
}
