import type Phaser from 'phaser'

export const SURFACE = 240

// Paint the static geology once. Only the cached texture is drawn on subsequent frames.
export function drawLandscape(scene: Phaser.Scene, tint = 'transparent') {
  const terrain = scene.textures.createCanvas('terrain', 1280, 720)!
  const ctx = terrain.context
  const art = scene.textures.get('valley').getSourceImage() as HTMLImageElement
  // Keep the skyline below the HUD and pin the painted soil edge to the drill plane.
  const edge = 325
  ctx.fillStyle = '#422d2d'
  ctx.fillRect(0, 0, 1280, 720)
  ctx.drawImage(art, 0, 0, art.width, edge, 0, 44, 1280, SURFACE - 44)
  ctx.drawImage(art, 0, edge, art.width, art.height - edge, 0, SURFACE, 1280, 720 - SURFACE)
  if (tint !== 'transparent') {
    ctx.save()
    ctx.globalCompositeOperation = 'color'
    ctx.fillStyle = tint
    ctx.fillRect(0, 44, 1280, SURFACE - 44)
    ctx.globalAlpha = 0.35
    ctx.fillRect(0, SURFACE, 1280, 720 - SURFACE)
    ctx.restore()
  }
  terrain.refresh()
  scene.add.image(0, 0, 'terrain').setOrigin(0)
  const ruler = scene.add.graphics()
  for (let i = 0; i < 20; i++) {
    const y = SURFACE + i * 20
    ruler.fillStyle(0xffe6b3, i % 5 ? 0.48 : 0.9).fillRect(0, y, i % 5 ? 9 : 18, 2)
    if (i % 5 === 0)
      scene.add.text(24, y + 3, i * 10 + ' m', {
        font: 'bold 14px monospace',
        color: '#ffe3ae',
        shadow: { offsetX: 1, offsetY: 1, color: '#623a24', fill: true },
      })
  }
}
