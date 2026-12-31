import { length, type Deposit, type Point } from './model'

// Monotone upper and lower edges keep each column connected. The cardinal
// points preserve the generated bounds and the cost of a central vertical bore.
const contours = new WeakMap<Deposit, Point[]>()
export function contour(d: Deposit) {
  const cached = contours.get(d)
  if (cached) return cached
  let seed = Math.imul(d.x, 3571) ^ Math.imul(d.depth, 991) ^ d.rx
  const point = (u: number, v: number) => ({ x: d.x + u * d.rx, depth: d.depth + v * d.ry })
  const edge = (sign: number) =>
    [-0.94, -0.73, -0.51, -0.26, 0, 0.23, 0.47, 0.69, 0.9].map((u) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const height =
        u === 0 ? 1 : (1 - Math.abs(u) ** 3 * 0.72) * (0.55 + (0.45 * seed) / 4294967296)
      return point(u, sign * height)
    })
  const points = [point(-1, 0), ...edge(-1), point(1, 0), ...edge(1).reverse()]
  contours.set(d, points)
  return points
}

export function polygonContact(a: Point, b: Point, d: Deposit) {
  const vertices = contour(d)
  let inside = false,
    first = Infinity
  const dx = b.x - a.x,
    dy = b.depth - a.depth
  for (let i = 0; i < vertices.length; i++) {
    const p = vertices[i],
      q = vertices[(i + 1) % vertices.length]
    const u = q.x - p.x,
      v = q.depth - p.depth
    const x = p.x - a.x,
      y = p.depth - a.depth
    if (p.depth > a.depth !== q.depth > a.depth && x - (y * u) / v > 0) inside = !inside
    const cross = x * v - y * u
    if (Math.abs(cross) < 1e-9 && x * (x + u) + y * (y + v) <= 0) return 0
    const det = dx * v - dy * u
    if (Math.abs(det) < 1e-10) continue
    const t = cross / det,
      s = (x * dy - y * dx) / det
    if (t >= 0 && t <= 1 + 1e-9 && s >= -1e-9 && s <= 1 + 1e-9) first = Math.min(first, t, 1)
  }
  return inside ? 0 : first === Infinity ? null : first * length(a, b)
}
