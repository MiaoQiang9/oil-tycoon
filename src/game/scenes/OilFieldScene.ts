import valley from '../valley.webp'
import structures from '../structures.webp'
import wagon from '../wagon.webp'
import scout from '../scout.webp'
import type { GameClock } from '../../runtime/GameClock'
import Phaser from 'phaser'
import { drawLandscape, SURFACE } from '../landscape'
import type { FieldController } from '../../runtime/FieldController'
import { FieldView } from '../FieldView'

export const PX_PER_METER = 2

export class OilFieldScene extends Phaser.Scene {
  private view!: FieldView
  private dirty = true
  private lastStep = -1
  private fraction = -1
  private actions = -1
  private selected = -1
  private tank = -1
  private surveying = false
  private finished = false
  private pointer?: NonNullable<FieldController['preview']>['at']
  private invalidate = () => {
    this.dirty = true
  }
  constructor(
    private tick: (delta: number) => void,
    private controls: FieldController,
    private clock: GameClock,
    private ready: () => void,
  ) {
    super('oilfield')
  }

  preload() {
    this.load.image('valley', valley)
    this.load.image('structures', structures)
    this.load.image('wagon', wagon)
    this.load.image('scout', scout)
  }

  create() {
    drawLandscape(this)
    this.view = new FieldView(this, !!this.controls.field.setup.m3)
    const point = (pointer: Phaser.Input.Pointer) => {
      const { x, y } = this.cameras.main.getWorldPoint(pointer.x, pointer.y)
      return { x: x / PX_PER_METER, depth: (y - SURFACE) / PX_PER_METER }
    }
    const cancel = this.controls.cancel
    const prevent = (e: Event) => e.preventDefault()
    const canvas = this.game.canvas
    this.scale.on('resize', this.invalidate)
    canvas.addEventListener('contextrestored', this.invalidate)
    canvas.addEventListener('contextmenu', prevent)
    window.addEventListener('blur', cancel)
    const cleanup = () => {
      this.scale.off('resize', this.invalidate)
      canvas.removeEventListener('contextrestored', this.invalidate)
      canvas.removeEventListener('contextmenu', prevent)
      window.removeEventListener('blur', cancel)
    }
    this.events.once('shutdown', cleanup)
    this.events.once('destroy', cleanup)
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.rightButtonDown()) return cancel()
      if (!p.leftButtonDown()) return
      this.game.events.emit('field-point', point(p))
      this.controls.down(point(p))
    })
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.controls.move(point(p)))
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p.button === 0) this.controls.up(point(p))
    })
    this.input.on('pointerupoutside', () => {
      if (this.controls.dragging) cancel()
    })
    this.ready()
  }

  update(_time: number, delta: number) {
    this.tick(delta)
    const c = this.controls
    const f = c.field
    const changed =
      this.dirty ||
      this.surveying !== !!f.surveying ||
      this.actions !== f.actions.length ||
      this.selected !== c.selected ||
      this.tank !== c.tank ||
      this.pointer !== c.preview?.at ||
      this.finished !== !!f.result
    // Hiding just the renderer keeps simulation, pointer events and paused construction live.
    const moving = !!f.surveying || f.wells.length > 0 || f.wagons.length > 0
    const redraw =
      changed || (moving && (this.lastStep !== f.step || this.fraction !== this.clock.fraction))
    this.sys.setVisible(redraw)
    if (!redraw) return
    this.dirty = false
    this.actions = f.actions.length
    this.selected = c.selected
    this.tank = c.tank
    this.pointer = c.preview?.at
    this.surveying = !!f.surveying
    this.finished = !!f.result
    this.lastStep = f.step
    this.fraction = this.clock.fraction
    this.view.draw(c, this.fraction)
  }
}
