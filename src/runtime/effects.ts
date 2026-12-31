import type { InjectionKey } from 'vue'
import foley from '../audio/foley.mp3'

// Start and length in the decoded reel, relative gain and playback rate.
type Hit = [number, number, number, number]
const hits = {
  click: [0.07, 0.15, 0.48, 0.88],
  page: [0.38, 0.7, 0.32, 1.55],
  bid: [0.08, 0.14, 0.38, 0.63],
  stamp: [1.2, 0.39, 0.45, 1.28],
  gavel: [1.2, 0.71, 0.85, 0.86],
  cash: [2.02, 0.45, 0.46, 1.06],
  reward: [2.02, 1.26, 0.62, 1],
  ratchet: [9.84, 0.48, 0.56, 1.25],
  build: [3.4, 1.02, 0.68, 1.18],
  tank: [4.54, 0.57, 0.5, 0.56],
  pipe: [4.54, 0.43, 0.38, 0.81],
  horse: [3.4, 0.32, 0.46, 0.93],
  depart: [3.4, 0.31, 0.2, 1.03],
  pour: [5.24, 0.88, 0.23, 1],
  strike: [5.24, 1.48, 0.65, 1.22],
  rock: [9.84, 1.1, 0.75, 0.7],
  scan: [0.38, 0.69, 0.38, 0.9],
  ping: [4.54, 0.48, 0.11, 0.68],
  found: [4.54, 0.56, 0.38, 1.02],
  miss: [1.2, 0.48, 0.35, 0.63],
  error: [1.2, 0.32, 0.38, 0.54],
  offer: [4.54, 0.59, 0.4, 0.74],
  warning: [4.54, 0.59, 0.44, 0.48],
  finish: [1.2, 0.72, 0.6, 0.78],
} satisfies Record<string, Hit>
type Cue = keyof typeof hits
type Machine = 'off' | 'drill' | 'pump' | 'survey'
export type Effects = ReturnType<typeof createEffects>
export const effectsKey: InjectionKey<Effects> = Symbol('effects')

export function createEffects() {
  let ctx: AudioContext | undefined
  let master: GainNode | undefined
  let bank: AudioBuffer | undefined
  let loading = false
  let level = 0
  let wanted: Machine = 'off'
  let bed: { type: Machine; source: AudioBufferSourceNode; gain: GainNode } | undefined
  const last = new Map<Cue, number>()
  const voices = new Set<AudioBufferSourceNode>()
  const waiting = new Map<Cue, number>()
  let disposed = false
  // Fetch early, but unlock the audio device only on a user gesture.
  const fetchBank = () => fetch(foley).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null)
  let bytes = fetchBank()

  function activate() {
    if (disposed || !window.AudioContext) return
    if (!ctx) {
      try {
        ctx = new AudioContext()
        master = ctx.createGain()
        master.gain.value = level
        master.connect(ctx.destination)
      } catch { return }
    }
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    if (bank || loading) return
    loading = true
    const context = ctx
    void bytes.then(async data => {
      if (!data || disposed) return
      bank = await context.decodeAudioData(data)
      if (disposed) return
      for (const [cue, time] of waiting) {
        if (performance.now() - time < 350) play(cue)
      }
      machinery(wanted)
    }).catch(() => {}).finally(() => {
      loading = false
      waiting.clear()
      if (!bank && !disposed) bytes = fetchBank()
    })
  }

  function play(cue: Cue) {
    if (!ctx || !master || !level || disposed || document.hidden) return
    const now = performance.now()
    if (!bank) {
      waiting.set(cue, now)
      return
    }
    const gap = cue === 'depart' ? 5000 : cue === 'pour' ? 2300 : cue === 'cash' ? 550 : 65
    if (now - (last.get(cue) ?? -Infinity) < gap || voices.size >= 7) return
    last.set(cue, now)
    hit(hits[cue])
    if (cue === 'horse' || cue === 'depart') {
      const level = cue === 'horse' ? 0.36 : 0.16
      hit([3.89, 0.28, level, 1.09], 0.115)
      hit([3.4, 0.27, level * 0.82, 0.86], 0.31)
      hit([3.89, 0.3, level * 0.68, 1.02], 0.46)
    }
    if (cue === 'found') hit([4.54, 0.57, 0.3, 1.35], 0.14)
    if (cue === 'warning') hit(hits.warning, 0.38)
    if (cue === 'strike') hit([4.54, 0.56, 0.27, 0.92], 0.08)
    if (cue === 'ratchet') hit([4.54, 0.35, 0.28, 1.1], 0.26)
  }

  function hit([offset, length, strength, speed]: Hit, delay = 0) {
    if (!ctx || !master || !bank || voices.size >= 7) return
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    source.buffer = bank
    source.playbackRate.value = speed * (0.97 + Math.random() * 0.06)
    const t = ctx.currentTime + delay
    const end = t + length / source.playbackRate.value
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(strength, t + 0.003)
    gain.gain.setValueAtTime(strength, end - 0.035)
    gain.gain.linearRampToValueAtTime(0, end)
    source.connect(gain).connect(master)
    voices.add(source)
    source.onended = () => voices.delete(source)
    source.start(t, offset, length)
  }

  function machinery(type: Machine) {
    wanted = type
    const next = level && !document.hidden ? type : 'off'
    if (!ctx || !master || !bank || disposed || next === bed?.type) return
    const t = ctx.currentTime
    if (bed) {
      bed.gain.gain.setTargetAtTime(0, t, 0.025)
      bed.source.stop(t + 0.13)
      bed = undefined
    }
    if (next === 'off') return
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    source.buffer = bank
    source.loop = true
    source.loopStart = 6.84
    source.loopEnd = 9.74
    source.playbackRate.value = next === 'drill' ? 1.26 : next === 'pump' ? 0.64 : 0.91
    gain.gain.value = 0
    gain.gain.setTargetAtTime(next === 'drill' ? 0.17 : 0.08, t, 0.08)
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = next === 'drill' ? 3200 : next === 'pump' ? 620 : 950
    source.connect(filter).connect(gain).connect(master)
    source.start(t, source.loopStart)
    bed = { type: next, source, gain }
  }

  function volume(percent: number) {
    level = percent / 100
    if (master) master.gain.value = level
    if (!level) {
      for (const voice of voices) voice.stop()
      voices.clear()
      waiting.clear()
    }
    machinery(wanted)
  }

  function destroy() {
    volume(0)
    disposed = true
    void ctx?.close().catch(() => {})
  }
  return { play, activate, machinery, volume, destroy }
}
