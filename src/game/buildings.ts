import type Phaser from 'phaser'
import { rules } from '../sim/model'

type Paint = CanvasRenderingContext2D
const ink = '#39252a',
  light = '#ffe3a1',
  brass = '#eda446',
  steel = '#43515a'

function painter(c: Paint) {
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  const shape = (color: string, d: string, width = 0) => {
    const path = new Path2D(d)
    c.fillStyle = color
    c.fill(path)
    if (width) {
      c.strokeStyle = ink
      c.lineWidth = width
      c.stroke(path)
    }
  }
  const line = (color: string, width: number, d: string) => {
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke(new Path2D(d))
  }
  const circle = (color: string, x: number, y: number, r: number) => {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
  }
  return { rect, shape, line, circle }
}

// Coordinates are relative to the building centre, with the road at y=233.
function depot(c: Paint, rail: boolean) {
  const { rect, shape, line, circle } = painter(c)
  const wall = rail ? '#347174' : '#bb4d31'
  const trim = rail ? '#80bbb0' : '#ed8651'
  if (rail) {
    for (let i = -90; i < 40; i += 10) rect(ink, i, 223, 5, 14)
    for (const y of [224, 233]) {
      rect(ink, -90, y, 130, 3)
      rect('#ae9780', -90, y, 130, 1)
    }
    c.translate(0, -3)
    c.scale(0.65, 1)
  }
  rect(ink, 23, 126, 14, 44)
  rect('#86443a', 26, 129, 5, 35)
  rect(ink, 20, 121, 20, 8)
  rect(brass, 21, 123, 18, 2)
  rect(ink, -51, 159, 102, 69)
  for (let x = -48; x < 48; x += 8) {
    rect(wall, x, 162, 7, 61)
    rect(trim, x, 164, 1, 57)
  }
  shape(steel, 'M-60 164L-43 136H43L60 164Z', 4)
  for (let i = -4; i <= 4; i++) line('#74898c', 2, `M${i * 10} 138 L${i * 13} 162`)
  shape(wall, 'M-34 161L0 121L34 161Z', 3)
  line(light, 3, 'M-31 161L0 125L31 161')
  circle(ink, 0, 147, 12)
  circle(brass, 0, 147, 10)
  if (rail) {
    circle(light, 0, 147, 8)
    line(ink, 2, 'M0 140V147L5 150')
  } else shape(ink, 'M0 138Q-12 153 0 154Q12 153 0 138')
  rect(ink, -58, 162, 116, 9)
  rect(light, -57, 163, 114, 3)
  for (const x of [-46, 19]) {
    rect(ink, x, 177, 27, 28)
    rect('#ffca68', x + 3, 180, 21, 21)
    rect(light, x + 3, 180, 21, 8)
    rect(ink, x + 12, 180, 3, 21)
    rect(ink, x + 3, 189, 21, 3)
    rect(light, x - 1, 205, 29, 3)
  }
  rect(ink, -16, 174, 32, 50)
  rect('#925036', -13, 177, 26, 44)
  line(brass, 3, 'M-12 179L12 219M12 179L-12 219')
  rect(ink, -56, 220, 112, 10)
  rect('#ce8145', -55, 221, 110, 4)
  for (const x of [-51, 46]) {
    rect(ink, x, 170, 6, 51)
    rect(brass, x + 2, 170, 2, 51)
  }
  if (rail) {
    rect(ink, -69, 203, 23, 23)
    rect('#bf7441', -67, 205, 19, 19)
    line(light, 2, 'M-66 206L-49 223M-49 206L-66 223')
  }
}

function derrick(c: Paint) {
  const { rect, line, circle, shape } = painter(c)
  line(ink, 3, 'M0 140V226M-6 135V195')
  for (const side of [-1, 1]) {
    c.save()
    c.scale(side, 1)
    line(ink, 5, 'M7 143L-14 169L20 195L-27 224')
    line('#b36938', 2, 'M7 143L-14 169L20 195L-27 224')
    line(ink, 10, 'M5 136L27 228')
    line('#ae5832', 6, 'M5 136L27 228')
    line(brass, 2, 'M4 136L26 228')
    c.restore()
  }
  circle(ink, 0, 130, 9)
  circle(brass, 0, 130, 6)
  circle(ink, 0, 130, 3)
  line(ink, 2, 'M-14 137V126H-8M14 137V126H8M-21 170V158H21V170M-16 158V170M16 158V170')
  for (const [y, w] of [
    [136, 16],
    [168, 22],
    [195, 25],
    [224, 34],
  ]) {
    rect(ink, -w, y, w * 2, 8)
    rect('#b96538', 1 - w, y + 1, w * 2 - 2, 4)
    rect(light, 1 - w, y + 1, w * 2 - 2, 1.5)
    for (const x of [4 - w, w - 4]) circle(ink, x, y + 4, 1.5)
  }
  shape(steel, 'M-15 224V207H15V224Z', 3)
  rect(ink, -6, 225, 12, 15)
  rect('#987048', -3, 232, 3, 8)
}

function reservoir(c: Paint) {
  const { rect, line, shape } = painter(c)
  rect(ink, -33, 219, 66, 13)
  rect(steel, -30, 223, 60, 5)
  rect(ink, 9, 137, 10, 18)
  rect(ink, 7, 135, 14, 5)
  shape('#a45132', 'M-33 159L0 144L33 159V218Q0 228 -33 218Z', 3)
  rect('#d58040', -29, 160, 43, 58)
  rect('#f4ad52', -25, 160, 7, 58)
  rect('#703731', 23, 161, 8, 56)
  shape(steel, 'M-35 159L0 143L35 159Q0 167 -35 159Z', 3)
  shape('#829697', 'M-29 158L0 145L-11 159Z')
  for (const y of [165, 208]) {
    c.save()
    c.translate(0, y)
    line(ink, 7, 'M-34 0Q0 7 34 0')
    line('#97ada6', 3, 'M-34 -1Q0 6 34 -1')
    c.restore()
  }
  rect(ink, -12, 171, 24, 37)
  for (const x of [18, 28]) rect(ink, x, 159, 2, 65)
  for (let y = 163; y < 224; y += 7) rect(ink, 19, y, 10, 2)
}

// Rasterize each illustration once. Previews share the same art as placed buildings.
export function buildingArt(scene: Phaser.Scene, rail: boolean) {
  for (const [name, width, paint] of [
    ['market', 130, (c: Paint) => depot(c, false)],
    ['freight', 180, (c: Paint) => depot(c, true)],
    ['derrick', 76, derrick],
    ['reservoir', 76, reservoir],
  ] as const) {
    const texture = scene.textures.createCanvas(name, width, 124)!
    const ctx = texture.context
    ctx.translate(width / 2, -116)
    ctx.lineJoin = 'round'
    ctx.fillStyle = '#632b224d'
    ctx.beginPath()
    ctx.ellipse(0, 231, width * 0.46, 5, 0, 0, Math.PI * 2)
    ctx.fill()
    paint(ctx)
    texture.refresh()
  }
  scene.add.image(rules.station * 2 - 17, 116, 'market').setOrigin(0.5, 0)
  if (rail) scene.add.image(rules.rail * 2, 116, 'freight').setOrigin(0.5, 0)
}
