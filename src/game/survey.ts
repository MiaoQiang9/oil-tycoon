import type { RoadArt } from './RoadArt'
import type Phaser from 'phaser'
import { SURFACE } from './landscape'

export function surveyor(
  g: Phaser.GameObjects.Graphics,
  road: RoadArt,
  center: number,
  radius: number,
  progress: number,
  color = 0x8fffea,
) {
  const preview = progress < 0
  const phase = Math.max(0, progress) * Math.PI * 2
  const reach = Math.min(radius * 0.72, radius - 34)
  const body = center + Math.sin(phase) * reach
  const y = SURFACE
  const dir = Math.cos(phase) >= 0 ? 1 : -1
  // Cast the radar from the coil, keeping the original survey footprint.
  const x = body + dir * 22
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
    g.fillStyle(ink).fillRoundedRect(center - 36, y - 83, 72, 10, 4)
    g.fillStyle(color).fillRect(center - 33, y - 80, 66 * progress, 4)
  }
  // Accumulate distance through both turns instead of playing the walk backwards.
  const distance = Math.abs(body - center)
  const walked =
    progress < 0.25 ? distance : progress < 0.75 ? 2 * reach + center - body : 4 * reach - distance
  const frame = preview ? 1 : Math.floor(walked / 10) % 4
  g.fillStyle(ink, 0.35).fillEllipse(body, y - 1, 42, 6)
  road.place('scout', frame, body + dir * 2, y - 1, 66, 65, dir)
  const pulse = (1 + Math.sin(phase * 8)) / 2
  road.details.fillStyle(color, 0.22 + pulse * 0.22).fillEllipse(x, y - 5, 19, 7)
  road.details.fillStyle(color).fillEllipse(x, y - 5, 9, 2)
}
