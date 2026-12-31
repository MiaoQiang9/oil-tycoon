import type Phaser from 'phaser'
import type { Wagon } from '../sim/model'

type Graphics = Phaser.GameObjects.Graphics
const ink = 0x34212a,
  cream = 0xffe1a2,
  copper = 0xcd7035

export function drawWagon(
  g: Graphics,
  v: Wagon,
  time: number,
  transferMs: number,
  position: number,
) {
  const moving = v.phase === '取货' || v.phase === '送油'
  // Leave room for the horse as the wagon approaches the eastern siding.
  const x = position - Math.max(0, position - 1200) * 0.4,
    dir = v.direction,
    y = 234
  const stride = moving ? time * 10 : 0
  const bounce = moving ? Math.cos(stride * 2) : 0
  const at = (dx: number) => x + dir * dx
  const line = (color: number, width: number, a: number, b: number, u: number, w: number) =>
    g.lineStyle(width, color).lineBetween(at(a), y + b, at(u), y + w)
  const poly = (color: number, ...coords: number[]) => {
    const points = []
    for (let i = 0; i < coords.length; i += 2)
      points.push({ x: at(coords[i]), y: y + coords[i + 1] + bounce })
    g.fillStyle(color).fillPoints(points, true)
  }
  g.fillStyle(ink, 0.28).fillEllipse(at(12), y, 85, 6)
  if (moving) {
    for (let i = 0; i < 6; i++) {
      const t = (time * 2.3 + i / 6) % 1
      g.fillStyle(0xffe3ad, 0.65 * (1 - t)).fillCircle(
        at(-17 - 25 * t),
        y - 2 - (5 + i) * t,
        1 + 4 * t,
      )
    }
  }
  // Diagonal pairs share a trot phase. Hooves lift only on the return stroke.
  for (const far of [1, 0]) {
    for (const front of [-1, 1]) {
      const hip = 32 + front * 8
      const angle = stride + far * Math.PI
      const swing = moving ? front * Math.sin(angle) : far ? -0.45 : 0.45
      const lift = moving ? Math.max(0, front * Math.cos(angle)) * 5 : 0
      const knee = hip + swing * 3 + front * lift * 0.55
      const foot = hip + swing * 6
      const coat = far ? ink : 0x803d2a
      line(coat, 4, hip, -15 + bounce, knee, -8 - lift * 0.5)
      line(coat, 3, knee, -9 - lift * 0.5, foot, -2 - lift)
      line(ink, 3, foot - 1, -1.5 - lift, foot + 3, -1.5 - lift)
    }
  }
  poly(ink, 24, -19, 17, -18, 12, -9 + Math.sin(stride) * 3, 18, -11, 25, -15)
  g.fillStyle(0x763525).fillEllipse(at(32), y - 16 + bounce, 27, 14)
  poly(ink, 34, -21, 40, -32, 47, -30, 43, -20)
  poly(0xa64e29, 33, -18, 43, -31, 44, -36, 47, -31, 53, -25, 51, -21, 45, -23, 41, -13)
  poly(copper, 21, -18, 25, -22, 36, -22, 43, -29, 39, -17, 28, -16)
  poly(cream, 49, -27, 53, -25, 51, -21, 48, -23)
  g.fillStyle(ink).fillCircle(at(46), y - 28 + bounce, 1.4)
  line(ink, 3, 35, -22 + bounce, 38, -10 + bounce)
  line(cream, 1.5, 36, -22 + bounce, 39, -11 + bounce)
  line(ink, 2, 12, -10, 38, -14 + bounce)
  line(ink, 1, 13, -21, 49, -24 + bounce)
  const bed = y - 18 + bounce * 0.6
  if (v.cargo) {
    g.fillStyle(ink).fillRoundedRect(x - 17, bed - 16, 34, 19, 6)
    g.fillStyle(0x445363).fillRoundedRect(x - 15, bed - 14, 30, 14, 4)
    g.fillStyle(0x89a3ab).fillRect(x - 13, bed - 12, 26, 3)
    for (const dx of [-11, 8]) g.fillStyle(0xffbc52).fillRect(x + dx, bed - 15, 3, 16)
    g.fillStyle(ink).fillRect(x - 5, bed - 19, 10, 4)
  }
  g.fillStyle(ink).fillRect(x - 20, bed, 40, 11)
  g.fillStyle(copper).fillRect(x - 18, bed + 2, 36, 5)
  g.fillStyle(cream).fillRect(x - 18, bed + 2, 36, 1.5)
  for (const dx of [-12, 12]) {
    const hub = x + dx
    g.fillStyle(ink).fillCircle(hub, y - 7, 8)
    g.lineStyle(1.5, 0xe8a251).strokeCircle(hub, y - 7, 5.6)
    for (let i = 0; i < 3; i++) {
      const a = x / 7 + (i * Math.PI) / 3,
        u = Math.cos(a) * 5,
        w = Math.sin(a) * 5
      g.lineStyle(1.3, cream).lineBetween(hub - u, y - 7 - w, hub + u, y - 7 + w)
    }
    g.fillStyle(copper).fillCircle(hub, y - 7, 2)
  }
  if (v.timer) {
    g.fillStyle(ink).fillRect(x - 19, y - 47, 38, 6)
    g.fillStyle(0xffcc64).fillRect(x - 18, y - 46, 36 * (1 - v.timer / transferMs), 4)
  }
}

export function drillHead(
  g: Graphics,
  x: number,
  y: number,
  angle: number,
  time: number,
  stopped: boolean,
) {
  const u = Math.cos(angle),
    v = Math.sin(angle)
  if (!stopped) {
    g.fillStyle(0xffb331, 0.15).fillCircle(x, y, 14 + Math.sin(time * 21) * 2)
    for (let i = 0; i < 18; i++) {
      const age = (time * 2.4 + i * 0.618) % 1
      const side = (i % 2 ? 1 : -1) * (12 + (i % 5) * 4) * age
      const back = (10 + (i % 7) * 4) * age
      const px = x - u * back - v * side,
        py = y - v * back + u * side + 21 * age * age
      if (i % 3) g.fillStyle(i % 2 ? 0xe69853 : 0xffd28b, 1 - age).fillCircle(px, py, 1 + (i % 3))
      else g.lineStyle(2, 0xffedab, 1 - age).lineBetween(px, py, px + u * 4, py + v * 4)
    }
  }
  g.fillStyle(ink).fillCircle(x, y, 9)
  g.fillStyle(stopped ? 0xff6437 : 0xffbb41).fillCircle(x, y, 7)
  for (let i = 0; i < 3; i++) {
    const a = (stopped ? 0 : time * 9) + (i * Math.PI * 2) / 3
    g.lineStyle(3, ink).lineBetween(x, y, x + Math.cos(a) * 7, y + Math.sin(a) * 7)
  }
  g.fillStyle(cream).fillCircle(x, y, 3)
}
