import { expect, it, vi } from 'vitest'
import { Field, surveySteps } from '../src/sim/field'
import { fieldSounds } from '../src/runtime/fieldSounds'

function listen(f: Field) {
  const play = vi.fn()
  const machinery = vi.fn()
  const sync = fieldSounds(f, { play, machinery, activate: vi.fn(), volume: vi.fn(), destroy: vi.fn() })
  return { play, machinery, sync: (paused = false) => sync(paused, '') }
}

it('tracks real work, stops on pause, and never replays sales or builds on restore', () => {
  const f = new Field()
  const { play, machinery, sync } = listen(f)
  const at = { x: 320, depth: 0 }
  expect(f.submit(1, { kind: '探测', at })).toBe('')
  sync()
  expect(play).toHaveBeenCalledWith('scan')
  f.advance(surveySteps)
  sync()
  expect(play).toHaveBeenCalledWith('found')
  expect(f.submit(2, { kind: '建井', at })).toBe('')
  expect(f.submit(3, { kind: '铺管', well: 0, version: 1, at: { ...at, depth: 120 } })).toBe('')
  expect(f.submit(4, { kind: '买车' })).toBe('')
  sync()
  expect(machinery).toHaveBeenLastCalledWith('drill')
  sync(true)
  expect(machinery).toHaveBeenLastCalledWith('off')
  for (let i = 0; i < 1400 && !f.sold; i += 2) {
    f.advance(2)
    sync()
  }
  for (const cue of ['build', 'pipe', 'horse', 'strike', 'depart', 'pour', 'cash'])
    expect(play).toHaveBeenCalledWith(cue)
  expect(machinery).toHaveBeenCalledWith('pump')
  const restored = listen(f)
  restored.sync(true)
  expect(restored.play).not.toHaveBeenCalled()
  f.finish()
  restored.sync()
  restored.sync()
  expect(restored.play).toHaveBeenCalledExactlyOnceWith('finish')
})

it('distinguishes a dry survey and rock impact from an oil strike', () => {
  const f = new Field()
  f.layout.rocks.push({ x: 320, depth: 45, rx: 16, ry: 12, revealed: false })
  const { play, sync } = listen(f)
  expect(f.submit(1, { kind: '探测', at: { x: 110, depth: 0 } })).toBe('')
  sync()
  f.advance(surveySteps)
  sync()
  expect(play).toHaveBeenCalledWith('miss')
  f.submit(2, { kind: '建井', at: { x: 320, depth: 0 } })
  f.submit(3, { kind: '铺管', well: 0, version: 1, at: { x: 320, depth: 120 } })
  f.advance(500)
  sync()
  expect(play).toHaveBeenCalledWith('rock')
  expect(play).not.toHaveBeenCalledWith('strike')
})
