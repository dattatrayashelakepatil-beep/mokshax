import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveLoaderVisualStrategy } from './loadingMediaPolicy'

test('ultra and high tiers use css-rich with <= 14 ash specks and ember pulse', () => {
  for (const tier of ['ultra', 'high'] as const) {
    const s = resolveLoaderVisualStrategy({
      tier,
      reducedMotion: false,
      saveData: false,
      isRepeatVisit: false,
    })
    assert.equal(s.mode, 'css-rich')
    assert.equal(s.ashCount, 14)
    assert.equal(s.emberPulse, true)
  }
})

test('balanced tier uses css-balanced with minimal ash specks', () => {
  const s = resolveLoaderVisualStrategy({
    tier: 'balanced',
    reducedMotion: false,
    saveData: false,
    isRepeatVisit: false,
  })
  assert.equal(s.mode, 'css-balanced')
  assert.equal(s.ashCount, 6)
  assert.equal(s.emberPulse, true)
})

test('performance tier uses css-static with zero ash specks and no pulse', () => {
  const s = resolveLoaderVisualStrategy({
    tier: 'performance',
    reducedMotion: false,
    saveData: false,
    isRepeatVisit: false,
  })
  assert.equal(s.mode, 'css-static')
  assert.equal(s.ashCount, 0)
  assert.equal(s.emberPulse, false)
})

test('reduced-motion, saveData, and repeat visits use css-static', () => {
  assert.equal(
    resolveLoaderVisualStrategy({
      tier: 'ultra',
      reducedMotion: true,
      saveData: false,
      isRepeatVisit: false,
    }).mode,
    'css-static'
  )
  assert.equal(
    resolveLoaderVisualStrategy({
      tier: 'ultra',
      reducedMotion: false,
      saveData: true,
      isRepeatVisit: false,
    }).mode,
    'css-static'
  )
  const repeat = resolveLoaderVisualStrategy({
    tier: 'ultra',
    reducedMotion: false,
    saveData: false,
    isRepeatVisit: true,
  })
  assert.equal(repeat.mode, 'css-static')
  assert.ok(repeat.transitionMs <= 200)
})
