import type { RoadArt } from './RoadArt'
import type Phaser from 'phaser'
import type { Wagon } from '../sim/model'

type Graphics = Phaser.GameObjects.Graphics
const ink = 0x34212a,
  cream = 0xffe1a2,
  copper = 0xcd7035

export function drawWagon(
  shadows: Graphics,
  road: RoadArt,
  v: Wagon,
  time: number,
  transferMs: number,
  position: number,
) {
  const moving = v.phase === '取货' || v.phase === '送油'
  // Leave room for the horse as the wagon approaches the eastern siding.
  const x = position - Math.max(0, position - 1130) * 0.45,
    dir = v.direction,
    y = 234
  const stride = (dir > 0 ? x : 1280 - x) / 60
  const bounce = moving ? Math.cos(stride * 4 * Math.PI) : 0
  const at = (dx: number) => x + dir * dx
  const g = road.details
  const line = (color: number, width: number, a: number, b: number, u: number, w: number) =>
    g.lineStyle(width, color).lineBetween(at(a), y + b, at(u), y + w)
  shadows.fillStyle(ink, 0.32).fillEllipse(x, y, 66, 7).fillEllipse(at(53), y, 55, 5)
  if (moving) {
    for (let i = 0; i < 6; i++) {
      const t = (time * 2.3 + i / 6) % 1
      shadows
        .fillStyle(0xffe3ad, 0.65 * (1 - t))
        .fillCircle(at(-17 - 25 * t), y - 2 - (5 + i) * t, 1 + 4 * t)
    }
  }
  const frame = moving ? [1, 2, 3, 2][Math.floor(stride * 4) % 4] : 0
  road.place('wagon', frame, at(53), y - Math.max(0, bounce), 74, 48, dir)
  const bed = y - 8 + bounce * 0.65
  if (v.cargo) road.place('wagon', 'cargo', at(-7), bed - 17, 43, 24, dir)
  road.place('wagon', 'bed', x, bed, 58, 24, dir)
  // Hitch from the seat to the collar. The reins sag slightly between them.
  line(ink, 3, 24, -14, 69, -22)
  line(0xe5a75e, 1, 24, -15, 69, -23)
  line(ink, 1, 19, -30, 45, -26 + bounce)
  line(ink, 1, 45, -26 + bounce, 81, -32)
  for (const dx of [-17, 17]) {
    const hub = x + dx
    g.fillStyle(ink).fillCircle(hub, y - 10, 11)
    g.lineStyle(2, 0xe8a251).strokeCircle(hub, y - 10, 8.5)
    for (let i = 0; i < 4; i++) {
      const a = x / 11 + (i * Math.PI) / 4
      const u = Math.cos(a) * 8,
        w = Math.sin(a) * 8
      g.lineStyle(1.4, 0xe7a35f).lineBetween(hub - u, y - 10 - w, hub + u, y - 10 + w)
    }
    g.fillStyle(copper).fillCircle(hub, y - 10, 3)
    g.fillStyle(cream).fillCircle(hub, y - 11, 1.5)
  }
  if (v.timer) {
    g.fillStyle(ink).fillRect(x - 19, y - 58, 38, 6)
    g.fillStyle(0xffcc64).fillRect(x - 18, y - 57, 36 * (1 - v.timer / transferMs), 4)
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
