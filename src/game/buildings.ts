import type Phaser from 'phaser'
import { rules } from '../sim/model'

// Atlas source rectangle and in-game dimensions. All sprites share the same road baseline.
const frames = [
  ['market', 14, 5, 594, 540, 126, 111],
  ['freight', 625, 33, 629, 514, 108, 90],
  ['derrick', 67, 551, 490, 690, 74, 115],
  ['reservoir', 672, 669, 525, 570, 72, 80],
] as const

export function buildingArt(scene: Phaser.Scene, rail: boolean) {
  const atlas = scene.textures.get('structures').getSourceImage() as HTMLImageElement
  for (const [name, x, y, w, h, width, height] of frames) {
    const texture = scene.textures.createCanvas(name, width, 124)!
    const ctx = texture.context
    ctx.imageSmoothingQuality = 'high'
    ctx.fillStyle = '#53201770'
    ctx.beginPath()
    ctx.ellipse(width * 0.48, 115, width * 0.47, 6, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.drawImage(atlas, x, y, w, h, 0, 118 - height, width, height)
    texture.refresh()
  }
  scene.add.image(rules.station * 2 - 17, 116, 'market').setOrigin(0.5, 0)
  if (rail) scene.add.image(rules.rail * 2 - 16, 116, 'freight').setOrigin(0.5, 0)
}
