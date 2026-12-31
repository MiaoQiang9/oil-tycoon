import { contact, deposits, rules, length, type Point, type Deposit } from './model'
export type Rock = Omit<Deposit, 'oil'>
export type Band = { x: number; depth: number; width: number; height: number; pieces?: Point[][] }
export type Layout = { pools: Deposit[]; rocks: Rock[]; bands: Band[]; fallback: string }
export const version = 1
export function parseSeed(s: string) {
  if (!/^\d+$/.test(s) || Number(s) > 4294967295) throw Error('请输入 0～4294967295 的整数')
  return Number(s)
}
export function stream(seed: number, tag: number) {
  let x = (seed ^ tag) >>> 0
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return (x ^ (x >>> 16)) >>> 0
}
export function next(seed: number) {
  return (Math.imul(seed, 1664525) + 1013904223) >>> 0
}

export function rockHit(a: Point, b: Point, r: Rock) {
  const x = (a.x - r.x) / r.rx,
    y = (a.depth - r.depth) / r.ry
  if (Math.abs(x * x + y * y - 1) < 1e-7) {
    const dot = (x * (b.x - a.x)) / r.rx + (y * (b.depth - a.depth)) / r.ry
    return dot >= -1e-9 ? null : 0
  }
  return contact(a, b, r)
}

// Cut the original site into separated, convex blocks. Keep each block in its
// own horizontal slot so a bore can never pay for overlapping fragments.
export function fragments(b: Band, minDepth = 0, maxDepth: number = rules.depth) {
  let seed = stream(b.x, b.depth)
  const roll = () => (seed = next(seed)) / 4294967296
  const count = Math.max(2, Math.round(b.width / 38))
  const slots = Array.from({ length: count }, () => 0.65 + roll() * 0.7)
  const scale = b.width / slots.reduce((sum, n) => sum + n, 0)
  let left = b.x
  return slots.map((size, i) => {
    const x = left
    left += size * scale
    const w = (left - x) * (0.83 + roll() * 0.15)
    const h = Math.min(w, b.height * (1.08 + roll() * 0.68), (maxDepth - minDepth) / 1.36)
    const center = b.depth + b.height * (0.5 + (i % 2 ? 1 : -1) * (0.12 + roll() * 0.38))
    const slope = (roll() - 0.5) * 0.72
    const margin = (0.5 + Math.abs(slope) / 2) * h
    const y = Math.max(minDepth + margin, Math.min(maxDepth - margin, center))
    const lean = (roll() - 0.5) * 0.48
    const point = (u: number, v: number) => ({
      x: x + (0.5 + (u - 0.5) * (1 - Math.abs(lean)) + lean * (v - 0.5)) * w,
      depth: y + (v - 0.5 + slope * (u - 0.5)) * h,
    })
    const cut = () => 0.06 + roll() * 0.43
    return [
      point(0, cut()),
      point(cut(), 0),
      point(1 - cut(), 0),
      point(1, cut()),
      point(1, 1 - cut()),
      point(1 - cut(), 1),
      point(cut(), 1),
      point(0, 1 - cut()),
    ]
  })
}

// Clip the segment against every inward half-plane, in the same order as painting.
function intersectBlock(a: Point, b: Point, vertices: Point[]) {
  let lo = 0,
    hi = 1
  for (const [i, p] of vertices.entries()) {
    const q = vertices[(i + 1) % vertices.length]
    const side = (v: Point) => (q.x - p.x) * (v.depth - p.depth) - (q.depth - p.depth) * (v.x - p.x)
    const start = side(a),
      end = side(b)
    if (start < 0 && end < 0) return
    if (start < 0) lo = Math.max(lo, start / (start - end))
    if (end < 0) hi = Math.min(hi, start / (start - end))
    if (lo >= hi) return
  }
  return { lo, hi }
}

// Clip the proposed ray to each public stratum. Distances are in metres along the ray.
export function layers(a: Point, b: Point, bands: Band[]) {
  const m = length(a, b)
  const spans: { start: number; end: number }[] = []
  for (const band of bands) {
    if (band.pieces) {
      for (const vertices of band.pieces) {
        const span = intersectBlock(a, b, vertices)
        if (span) spans.push({ start: span.lo * m, end: span.hi * m })
      }
      continue
    }
    // Older fields keep their original rectangular drilling intervals.
    let lo = 0,
      hi = 1
    for (const [p, d, min, size] of [
      [a.x, b.x - a.x, band.x, band.width],
      [a.depth, b.depth - a.depth, band.depth, band.height],
    ]) {
      if (!d) {
        if (p < min || p > min + size) hi = -1
        continue
      }
      const t = (min - p) / d,
        u = (min + size - p) / d
      lo = Math.max(lo, Math.min(t, u))
      hi = Math.min(hi, Math.max(t, u))
    }
    if (lo < hi) spans.push({ start: lo * m, end: hi * m })
  }
  return spans.sort((x, y) => x.start - y.start)
}
export type Layers = { start: number; end: number; rock?: boolean }[]

// Split hard bands at rock boundaries so their multipliers never stack.
export function bore(a: Point, b: Point, map: Layout, known: number[]) {
  let spans: Layers = layers(a, b, map.bands)
  for (const id of known) {
    const r = map.rocks[id]
    const start = rockHit(a, b, r)
    if (start === null) continue
    const end = length(a, b) - (rockHit(b, a, r) ?? 0)
    if (end <= start) continue
    spans = spans.flatMap((s) =>
      s.end <= start || s.start >= end
        ? [s]
        : [
            { start: s.start, end: start },
            { start: end, end: s.end },
          ].filter((x) => x.end > x.start),
    )
    spans.push({ start, end, rock: true })
  }
  return spans.sort((x, y) => x.start - y.start)
}
export function weighted(m: number, spans: Layers, time = false) {
  return (
    m +
    spans.reduce(
      (n, s) => n + Math.max(0, Math.min(m, s.end) - s.start) * (s.rock ? (time ? 3 : 2) : 1),
      0,
    )
  )
}
export function drilled(units: number, spans: Layers) {
  let m = units
  for (const s of spans) {
    if (m <= s.start) break
    const rate = s.rock ? 4 : 2
    m -= Math.min((m - s.start) / rate, s.end - s.start) * (rate - 1)
  }
  return m
}

export function fallback(): Layout {
  return {
    pools: deposits(),
    rocks: [
      { x: 150, depth: 60, rx: 16, ry: 12, revealed: false },
      { x: 515, depth: 85, rx: 16, ry: 12, revealed: false },
    ],
    bands: [{ x: 385, depth: 45, width: 105, height: 15 }],
    fallback: '候选地图未通过可达性检查',
  }
}
export function checkLayout(map: Layout) {
  const { pools, rocks, bands } = map
  if (
    pools.length < 3 ||
    pools.length > 5 ||
    rocks.length < 2 ||
    rocks.length > 4 ||
    bands.length < 1 ||
    bands.length > 2
  )
    return null
  if (pools.some((p) => p.oil < 300000) || pools.reduce((s, p) => s + p.oil, 0) !== rules.oil)
    return null
  const all = [...pools, ...rocks]
  for (const [i, p] of all.entries()) {
    if (p.x - p.rx < 0 || p.x + p.rx > 640 || p.depth - p.ry < 0 || p.depth + p.ry > 180)
      return null
    if (
      all
        .slice(0, i)
        .some(
          (q) =>
            Math.abs(p.x - q.x) < p.rx + q.rx + 5 && Math.abs(p.depth - q.depth) < p.ry + q.ry + 5,
        )
    )
      return null
  }
  for (const [i, b] of bands.entries()) {
    if (b.x < 0 || b.depth < 0 || b.x + b.width > 640 || b.depth + b.height > 180) return null
    if (
      bands
        .slice(0, i)
        .some(
          (c) =>
            b.x < c.x + c.width &&
            c.x < b.x + b.width &&
            b.depth < c.depth + c.height &&
            c.depth < b.depth + b.height,
        )
    )
      return null
  }
  // Conservative acceptance: every deposit must have a direct legal bore to its centre.
  let first = Infinity
  for (const p of pools) {
    const a = { x: p.x, depth: 0 }
    if (
      a.x < 100 ||
      a.x > 580 ||
      rocks.some((r) => rockHit(a, p, r) !== null) ||
      pools.some((q) => p !== q && contact(a, p, q) !== null)
    )
      return null
    if (!layers(a, p, bands).length)
      first = Math.min(
        first,
        rules.scan + rules.rig + rules.wagon + Math.round(p.depth * rules.pipe),
      )
  }
  return first <= 200000 ? first : null
}
export function generate(seed: number, attempts = 32): Layout {
  parseSeed(String(seed))
  let state = stream(seed, 0x35)
  const roll = (a: number, b: number) => {
    state = next(state)
    return a + Math.floor((state / 4294967296) * (1 + b - a))
  }
  for (let n = 0; n < Math.min(32, attempts); n++) {
    const count = roll(3, 5)
    const pools = Array.from({ length: count }, (_, i) => ({
      x: Math.round(100 + ((i + 0.5) * 480) / count) + roll(-15, 15),
      depth: roll(62, 150),
      rx: roll(24, 43),
      ry: roll(12, 24),
      oil: 300000,
      revealed: false,
    }))
    let left = 3000 - 300 * count
    while (left > 0) {
      const amount = Math.min(left, roll(25, 125))
      pools[roll(0, count - 1)].oil += amount * 1000
      left -= amount
    }
    const rocks: Rock[] = []
    const wanted = roll(2, 4)
    for (let k = 0; k < 40 && rocks.length < wanted; k++) {
      const r = {
        x: roll(40, 600),
        depth: roll(30, 154),
        rx: roll(14, 32),
        ry: roll(9, 20),
        revealed: false,
      }
      if (!pools.some((p) => rockHit({ x: p.x, depth: 0 }, p, r) !== null)) rocks.push(r)
    }
    const bands = Array.from({ length: roll(1, 2) }, (_, i) => ({
      x: roll(60, 430),
      depth: roll(22, 65) + i * 70,
      width: roll(75, 174),
      height: roll(10, 23),
    }))
    const map = { pools, rocks, bands, fallback: '' }
    if (checkLayout(map)) return map
  }
  return fallback()
}
