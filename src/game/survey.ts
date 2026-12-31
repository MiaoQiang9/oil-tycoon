import type Phaser from 'phaser'
import { SURFACE } from './landscape'

export function surveyor(
  g: Phaser.GameObjects.Graphics,
  center: number,
  radius: number,
  progress: number,
  color = 0x8fffea,
) {
  const preview = progress < 0
  const phase = Math.max(0, progress) * Math.PI * 2
  const x = center + Math.sin(phase) * radius * 0.72
  const y = SURFACE
  const dir = Math.cos(phase) >= 0 ? 1 : -1
  const stride = Math.sin(phase * 9) * 6
  const h = y - Math.abs(stride) * 0.35
  const ink = 0x301d1b
  const line = (c: number, w: number, a: number, b: number, u: number, v: number) =>
    g.lineStyle(w, c).lineBetween(a, b, u, v)
  const left = center - radius,
    right = center + radius
  g.fillStyle(color, 0.06).fillTriangle(x, y, left, y + 360, right, y + 360)
  for (const edge of [left, right]) {
    line(color, 2, edge, y - 8, edge, y + 6)
    g.lineStyle(1, color, 0.45).lineBetween(x, y, edge, y + 360)
  }
  if (!preview) {
    // Each pulse widens with depth and remains within the marked footprint.
    for (let i = 0; i < 4; i++) {
      const t = (progress * 4 + i / 4) % 1
      g.lineStyle(3, color, 0.85 * (1 - t)).beginPath()
      for (let j = 0; j <= 24; j++) {
        const u = j / 12 - 1
        const px = x + (center + radius * u - x) * t,
          py = y + t * (360 - 24 * u * u)
        if (!j) g.moveTo(px, py)
        else g.lineTo(px, py)
      }
      g.strokePath()
    }
    const sweep = center + radius * Math.sin(phase * 3)
    for (let k = 1; k <= 8; k++) {
      const end = center + radius * Math.sin(phase * 3 - k * 0.045)
      g.fillStyle(color, 0.025).fillTriangle(x, y, sweep, y + 360, end, y + 360)
    }
    g.lineStyle(2, color, 0.85).lineBetween(x, y, sweep, y + 360)
    g.fillStyle(ink).fillRoundedRect(center - 36, y - 71, 72, 10, 4)
    g.fillStyle(color).fillRect(center - 33, y - 68, 66 * progress, 4)
  }
  g.fillStyle(ink, 0.3).fillEllipse(x, y, 35, 5)
  for (const side of [-1, 1]) {
    const foot = x + side * (stride + 2)
    line(ink, 6, x, h - 16, foot, y - 3)
    line(ink, 4, foot - 2, y - 2, foot + dir * 6, y - 2)
  }
  g.fillStyle(ink).fillRoundedRect(x - 10, h - 32, 20, 19, 4)
  g.fillStyle(0x468e89).fillRect(x - 7, h - 30, 14, 14)
  g.fillStyle(0xffab56).fillRect(x - 6, h - 35, 13, 6)
  g.fillStyle(ink).fillCircle(x, h - 39, 10)
  g.fillStyle(0xffca84).fillCircle(x + dir * 2, h - 39, 7)
  g.fillStyle(ink).fillCircle(x + dir * 6, h - 40, 1.6)
  g.fillStyle(0xd98b39).fillRoundedRect(x - 10, h - 54, 20, 11, 3)
  line(ink, 5, x - 15, h - 45, x + 15, h - 45)
  line(0xffcd65, 3, x - 15, h - 47, x + 15, h - 47)
  line(ink, 4, x + dir * 10, h - 26, x + dir * 22, y - 4)
  line(0xf7bd70, 5, x, h - 26, x + dir * 13, h - 21)
  g.fillStyle(ink).fillEllipse(x + dir * 22, y - 4, 18, 7)
  g.fillStyle(color).fillEllipse(x + dir * 22, y - 5, 14, 3)
}
