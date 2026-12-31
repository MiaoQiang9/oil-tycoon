import type { Effects } from './effects'
import { fieldSounds } from './fieldSounds'
import { FieldController, type Panel, type Tool } from './FieldController'
import type { Field, Setup, Route } from '../sim/field'
import type { Saves, Recovered } from './Saves'
import Phaser from 'phaser'
import { OilFieldScene } from '../game/scenes/OilFieldScene'
import { GameClock, STEP, type Speed } from './GameClock'

import type { ClockState } from './CampaignSaves'
export type CampaignBridge = {
  tint?: string
  field: Field
  clock?: ClockState
  persist: (clock: ClockState) => void
}
// Phaser 3.90 installs an anonymous document listener on every start and
// never removes it. Bind this canvas game's visibility events to its lifetime.
class FieldGame extends Phaser.Game {
  declare isRunning: boolean
  protected override start() {
    this.isRunning = true
    this.config.postBoot(this)
    this.loop.start(this.step.bind(this))
    const { HIDDEN, VISIBLE, BLUR, FOCUS, DESTROY } = Phaser.Core.Events
    const lifetime = new AbortController()
    const options = { signal: lifetime.signal }
    this.events.on(HIDDEN, this.onHidden, this)
    this.events.on(VISIBLE, this.onVisible, this)
    this.events.on(BLUR, this.onBlur, this)
    this.events.on(FOCUS, this.onFocus, this)
    document.addEventListener('visibilitychange', () => {
      this.events.emit(document.hidden ? HIDDEN : VISIBLE)
    }, options)
    window.addEventListener('blur', () => this.events.emit(BLUR), options)
    window.addEventListener('focus', () => this.events.emit(FOCUS), options)
    this.events.once(DESTROY, () => lifetime.abort())
  }
}

export class GameSession {
  private readonly clock = new GameClock()
  private controls: FieldController
  private readonly game: Phaser.Game
  private readonly resize: ResizeObserver
  private updateSounds?: ReturnType<typeof fieldSounds>
  private disposed = false
  private skipFrame = false
  private sincePublish = 0

  private runId = ''
  private marker = ''
  private interval?: number
  private get frozen() {
    return !!this.controls.panel && this.controls.panel !== '调度' && this.controls.panel !== '合同'
  }
  private persist = () => {
    if (this.disposed) return
    if (this.bridge) {
      this.bridge.persist({
        seq: this.controls.seq,
        speed: this.clock.snapshot.speed,
        remainder: this.clock.fraction,
      })
      return
    }
    if (!this.saves) return
    this.saves.write(
      this.runId,
      this.controls.field,
      this.controls.seq,
      this.clock.snapshot.speed,
      this.clock.fraction,
      this.controls.guide,
    )
    this.saved?.()
  }
  completeGuide() {
    this.controls.guide = false
    this.saves?.complete()
    this.close()
    this.persist()
  }
  decide(id: number, accept: boolean) {
    const c = this.controls
    c.note = c.field.decide(id, accept)
    this.sync()
  }
  constructor(
    host: HTMLElement,
    private publish: (
      data: GameClock['snapshot'] & ReturnType<FieldController['snapshot']>,
    ) => void,
    setup: Setup = {},
    private saves?: Saves,
    restored?: Recovered,
    private saved?: () => void,
    private bridge?: CampaignBridge,
    ready?: () => void,
    private effects?: Effects,
  ) {
    this.controls = new FieldController(() => this.sync(), setup, bridge?.field ?? restored?.field)
    if (effects) this.updateSounds = fieldSounds(this.controls.field, effects)
    if (bridge?.clock) {
      this.controls.seq = bridge.clock.seq
      this.clock.restore(bridge.field.step, bridge.clock.speed, bridge.clock.remainder)
    }
    if (saves) {
      this.runId = restored?.record.runId ?? crypto.randomUUID()
      saves.begin(this.runId)
      this.controls.guide = restored?.record.guide ?? (!saves.guided && !setup.random)
      if (restored) {
        this.clock.restore(restored.field.step, restored.record.speed, restored.record.remainder)
        this.controls.seq = restored.record.seq
      } else if (this.controls.guide) this.controls.panel = '入门'
    }
    if (saves || bridge) {
      this.interval = window.setInterval(this.persist, 15000)
      window.addEventListener('pagehide', this.persist)
    }
    this.game = new FieldGame({
      type: Phaser.CANVAS,
      parent: host,
      width: 1280,
      height: 720,
      banner: false,
      // The terrain covers the entire canvas. Keep it when no scene render is needed.
      render: { clearBeforeRender: false },
      loader: { imageLoadType: 'HTMLImageElement' },
      audio: { noAudio: true },
      fps: { smoothStep: false },
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: new OilFieldScene(this.tick, this.controls, this.clock, () => {
        if (!this.disposed) ready?.()
      }, bridge?.tint),
    })
    this.resize = new ResizeObserver(() => this.game.scale.refresh())
    this.resize.observe(host)
    document.addEventListener('visibilitychange', this.visibility)
    window.addEventListener('keydown', this.key)
    this.visibility()
  }

  close() {
    this.controls.panel = ''
    this.controls.cancel()
    this.skipFrame = true
  }
  checkpoint() {
    this.persist()
  }
  resolveRock(id: number, accept: boolean) {
    this.controls.note = this.controls.field.resolveRock(id, accept)
    this.sync()
  }
  withdraw() {
    if (this.controls.panel !== '撤场') return
    this.controls.field.finish()
    this.close()
  }
  route(id: number, mode: Route, tank: number, threshold: number) {
    this.controls.route(id, mode, tank, threshold)
  }
  choose(tool: Tool | Panel) {
    this.controls.choose(tool)
  }

  private sync() {
    if (this.disposed) return
    const c = this.controls,
      f = c.field
    if (f.result) c.panel = ''
    else if (c.guide && f.sold && !c.panel) c.panel = '首单'
    this.updateSounds?.(this.clock.snapshot.paused || this.frozen || document.hidden, c.note)
    const marker = [
      f.actions.length,
      !!f.surveying,
      c.seq,
      f.ledger.length,
      f.serial,
      f.order?.status,
      f.closed.length,
      !!f.result,
      this.clock.snapshot.speed,
      f.wells.map((w) => w.path.length + ':' + !!w.drill?.pending).join(','),
      c.panel,
    ].join('|')
    if (marker !== this.marker) {
      this.marker = marker
      this.persist()
    }
    this.publish({
      ...this.clock.snapshot,
      elapsed: this.controls.field.step * STEP,
      ...this.controls.snapshot(),
    })
  }

  private tick = (delta: number) => {
    if (this.disposed || document.hidden || this.frozen || this.controls.field.result) return
    if (this.skipFrame) {
      this.skipFrame = false
      return
    }
    const steps = this.clock.advance(delta)
    if (!steps) return
    const field = this.controls.field
    const entries = field.ledger.length
    const before = field.order
    field.advance(steps)
    this.sincePublish += (steps * STEP) / this.clock.snapshot.speed
    if (
      field.result ||
      field.order !== before ||
      this.sincePublish >= 100 ||
      field.ledger.length !== entries
    ) {
      this.sincePublish = 0
      this.sync()
    }
  }

  private visibility = () => {
    if (document.hidden) {
      this.clock.hide()
      this.controls.cancel()
      this.persist()
    }
    this.skipFrame = true
    this.sync()
  }

  private key = (event: KeyboardEvent) => {
    if (event.code === 'Escape' && this.controls.panel !== '首单') this.close()
    if (this.controls.locked) return
    if (event.code !== 'Space' || event.defaultPrevented) return
    if (
      event.target instanceof HTMLElement &&
      event.target.closest('input,textarea,select,button,[contenteditable]')
    )
      return
    event.preventDefault()
    if (!event.repeat) this.toggle()
  }

  toggle() {
    if (document.hidden || this.disposed || this.controls.locked) return
    this.clock.toggle()
    this.skipFrame = true
    this.sync()
  }

  speed(value: Speed) {
    if (this.controls.locked) return
    this.clock.setSpeed(value)
    this.sync()
  }

  destroy() {
    if (this.disposed) return
    this.effects?.machinery('off')
    this.disposed = true
    clearInterval(this.interval)
    window.removeEventListener('pagehide', this.persist)
    this.resize.disconnect()
    document.removeEventListener('visibilitychange', this.visibility)
    window.removeEventListener('keydown', this.key)
    this.game.destroy(true)
  }
}
