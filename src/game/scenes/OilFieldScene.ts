import Phaser from 'phaser'
import { drawLandscape, SURFACE } from '../landscape'
import type { FieldController } from '../../runtime/FieldController'
import { FieldView } from '../FieldView'

export const PX_PER_METER = 2

export class OilFieldScene extends Phaser.Scene {
  private view!: FieldView
  constructor(
    private tick: (delta: number) => void,
    private controls: FieldController,
  ) {
    super('oilfield')
  }

  create() {
    drawLandscape(this)
    this.view = new FieldView(this)
    const point = (pointer: Phaser.Input.Pointer) => {
      const { x, y } = this.cameras.main.getWorldPoint(pointer.x, pointer.y)
      return { x: x / PX_PER_METER, depth: (y - SURFACE) / PX_PER_METER }
    }
    const cancel = this.controls.cancel
    const prevent = (e: Event) => e.preventDefault()
    const canvas = this.game.canvas
    canvas.addEventListener('contextmenu', prevent)
    window.addEventListener('blur', cancel)
    const cleanup = () => {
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
  }

  update(_time: number, delta: number) {
    this.tick(delta)
    this.view.draw(this.controls)
  }
}
