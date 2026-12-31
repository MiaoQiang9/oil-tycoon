import { createEffects, effectsKey } from './effects'
import { onBeforeUnmount, provide, reactive, watch, type InjectionKey, type Ref } from 'vue'
import prairie from '../audio/prairie.mp3'
import wind from '../audio/wind.mp3'
import { useHud } from '../stores/hud'

const key = 'oil.audio.v1'
type Levels = { music: number; wind: number; effects: number; muted: boolean }
export const soundKey: InjectionKey<Levels> = Symbol('sound')

function read(): Levels {
  const levels = { music: 32, wind: 22, effects: 55, muted: false }
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? '{}')
    for (const k of ['music', 'wind', 'effects'] as const) {
      if (Number.isInteger(stored[k]) && stored[k] >= 0 && stored[k] <= 100) levels[k] = stored[k]
    }
    levels.muted = stored.muted === true
  } catch {
    // Defaults also work in private windows with storage disabled.
  }
  return levels
}

// One pair of players survives field restarts, auctions and changes of campaign round.
export function provideSound(inField: Ref<boolean>) {
  const hud = useHud()
  const levels = reactive(read())
  provide(soundKey, levels)
  const effects = createEffects()
  provide(effectsKey, effects)
  function click(e: MouseEvent) {
    if (e.target instanceof Element && e.target.closest('button:enabled')) effects.play('click')
  }
  window.addEventListener('click', click, true)
  watch(levels, () => {
    try {
      localStorage.setItem(key, JSON.stringify(levels))
    } catch {
      // Audio preferences are independent of game saves.
    }
  })

  function track(url: string) {
    const player = new Audio()
    player.loop = true
    // Some WebKit builds seek to zero while paused at the native loop boundary.
    // Recheck the mixer so hidden pages and muted or paused games stay silent.
    player.onseeked = () => {
      if (player.paused && player.currentTime === 0) sync()
    }
    player.preload = 'none'
    player.src = url
    return player
  }
  const music = track(prairie)
  const breeze = track(wind)
  let activated = false
  function update(player: HTMLAudioElement, level: number) {
    if (!activated || document.hidden || levels.muted || !level) {
      if (!player.paused) player.pause()
      return
    }
    player.volume = level / 100
    if (player.paused) {
      // Playback can be denied by browser policy. Retry on the next user gesture.
      void player.play().catch(() => {})
    }
  }
  function sync() {
    effects.volume(document.hidden || levels.muted ? 0 : levels.effects)
    const paused = inField.value && (hud.paused || !!hud.result)
    const quiet = inField.value && hud.panel && !['调度', '合同'].includes(hud.panel)
    update(music, paused ? 0 : levels.music * (quiet ? 0.5 : 1))
    update(breeze, inField.value && !paused && !quiet ? levels.wind : 0)
  }
  function activate() {
    effects.activate()
    activated = true
    sync()
  }
  watch([inField, () => hud.paused, () => hud.result, () => hud.panel, levels], sync)
  window.addEventListener('pointerdown', activate, true)
  window.addEventListener('keydown', activate, true)
  document.addEventListener('visibilitychange', sync)
  onBeforeUnmount(() => {
    window.removeEventListener('click', click, true)
    effects.destroy()
    window.removeEventListener('pointerdown', activate, true)
    window.removeEventListener('keydown', activate, true)
    document.removeEventListener('visibilitychange', sync)
    for (const player of [music, breeze]) {
      player.pause()
      player.onseeked = null
      player.removeAttribute('src')
      player.load()
    }
  })
  sync()
  return effects
}
