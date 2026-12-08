import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DevicePerformanceManager,
  buildQualityProfile,
  resolveInitialTierFromCapabilities,
  scoreDeviceCapabilities,
  type DeviceCapabilities,
} from './DevicePerformanceManager'

function makeCaps(overrides: Partial<Omit<DeviceCapabilities, 'hardwareScore'>> = {}): DeviceCapabilities {
  const base: Omit<DeviceCapabilities, 'hardwareScore'> = {
    webglSupported: true,
    webgl2Supported: true,
    isSoftwareGl: false,
    gpuRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3050 Laptop GPU Direct3D11)',
    maxTextureSize: 16384,
    supportsFloatTargets: true,
    hardwareConcurrency: 12,
    deviceMemoryGb: 8,
    devicePixelRatio: 1.5,
    viewportWidth: 1536,
    viewportHeight: 864,
    viewportTier: 'desktop',
    isTouchPrimary: false,
    prefersReducedMotion: false,
    saveData: false,
    effectiveConnectionType: '4g',
    ...overrides,
  }
  return { ...base, hardwareScore: scoreDeviceCapabilities(base) }
}

test('assigns ULTRA to discrete RTX desktop hardware and PERFORMANCE to software GL', () => {
  const rtx = makeCaps()
  assert.equal(resolveInitialTierFromCapabilities(rtx).initialTier, 'ultra')

  const sw = makeCaps({ isSoftwareGl: true, gpuRenderer: 'Google SwiftShader' })
  assert.equal(resolveInitialTierFromCapabilities(sw).initialTier, 'performance')
  assert.equal(resolveInitialTierFromCapabilities(sw).maxAutoTier, 'performance')
})

test('assigns BALANCED to Intel UHD (even with 8 cores/8GB RAM) and PERFORMANCE to budget devices', () => {
  const intelUhd = makeCaps({
    gpuRenderer: 'ANGLE (Intel, Intel(R) UHD Graphics Direct3D11)',
    hardwareConcurrency: 8,
    deviceMemoryGb: 8,
  })
  assert.equal(resolveInitialTierFromCapabilities(intelUhd).initialTier, 'balanced')

  const constrainedDiscrete = makeCaps({
    gpuRenderer: 'NVIDIA GeForce GTX 1050',
    supportsFloatTargets: false,
    maxTextureSize: 4096,
    hardwareConcurrency: 4,
    deviceMemoryGb: 4,
  })
  assert.equal(resolveInitialTierFromCapabilities(constrainedDiscrete).initialTier, 'balanced')

  const budgetPhone = makeCaps({
    gpuRenderer: 'Mali-G52',
    maxTextureSize: 4096,
    hardwareConcurrency: 4,
    deviceMemoryGb: 2,
    viewportWidth: 390,
    viewportHeight: 844,
    viewportTier: 'mobile',
    isTouchPrimary: true,
  })
  assert.equal(resolveInitialTierFromCapabilities(budgetPhone).initialTier, 'performance')

  const saveDataUser = makeCaps({ saveData: true })
  assert.equal(resolveInitialTierFromCapabilities(saveDataUser).initialTier, 'performance')
})

test('dynamic adaptation steps down on sustained low FPS, respects cooldowns, and avoids oscillation', () => {
  const mgr = new DevicePerformanceManager(makeCaps())
  assert.equal(mgr.getTier(), 'ultra')

  // Single dip does not downgrade
  assert.equal(mgr.evaluateWindowFps(40, 1000, false), false)
  assert.equal(mgr.getTier(), 'ultra')

  // Second sustained dip downgrades ultra -> high
  assert.equal(mgr.evaluateWindowFps(40, 2000, false), true)
  assert.equal(mgr.getTier(), 'high')

  // Immediate further dips within 4000ms cooldown are blocked
  assert.equal(mgr.evaluateWindowFps(30, 3000, false), false)
  assert.equal(mgr.evaluateWindowFps(30, 4000, false), false)
  assert.equal(mgr.getTier(), 'high')

  // After cooldown, two sustained dips step high -> balanced
  assert.equal(mgr.evaluateWindowFps(35, 6500, false), false)
  assert.equal(mgr.evaluateWindowFps(35, 7500, false), true)
  assert.equal(mgr.getTier(), 'balanced')
})

test('transition lock defers downgrade until cinematic transition completes', () => {
  const mgr = new DevicePerformanceManager(makeCaps())
  assert.equal(mgr.getTier(), 'ultra')

  mgr.setTransitionLock(true, 1000)
  mgr.evaluateWindowFps(35, 2000, false)
  mgr.evaluateWindowFps(35, 3000, false)
  // Still ultra while locked
  assert.equal(mgr.getTier(), 'ultra')

  // Unlocking applies the deferred downgrade cleanly
  mgr.setTransitionLock(false, 3500)
  assert.equal(mgr.getTier(), 'high')
})

test('manual preference overrides auto tier, and software GL / severe collapse safety guard still protects device', () => {
  const mgr = new DevicePerformanceManager(makeCaps())
  mgr.setPreference('balanced')
  assert.equal(mgr.getTier(), 'balanced')

  mgr.setPreference('high')
  assert.equal(mgr.getTier(), 'high')

  // Simulate 4 consecutive severe collapse (<18 FPS) windows
  mgr.evaluateWindowFps(14, 10000, false)
  mgr.evaluateWindowFps(14, 11000, false)
  mgr.evaluateWindowFps(14, 12000, false)
  const stepped = mgr.evaluateWindowFps(14, 13000, false)
  assert.equal(stepped, true)
  assert.equal(mgr.getTier(), 'balanced')
})

test('buildQualityProfile differentiates all 4 tiers without disabling core Phoenix', () => {
  const ultra = buildQualityProfile('ultra', 'desktop', false, false, false)
  const high = buildQualityProfile('high', 'desktop', false, false, false)
  const balanced = buildQualityProfile('balanced', 'mobile', false, true, false)
  const perf = buildQualityProfile('performance', 'mobile', false, true, false)

  assert.equal(ultra.bloomEnabled, true)
  assert.equal(ultra.dprCap, 1.75)
  assert.equal(high.dprCap, 1.5)
  assert.equal(balanced.bloomEnabled, false)
  assert.equal(balanced.secondaryLightsEnabled, false)
  assert.equal(perf.bloomEnabled, false)
  assert.equal(perf.dprCap, 1.0)
  assert.ok(perf.fireScale > 0.5)
  assert.ok(perf.assemblyScale > 0.5)
})
