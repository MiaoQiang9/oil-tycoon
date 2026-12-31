// Money in cents, volume in millibarrels, distances in metres.
export const rules = {
  cash: 300000,
  scan: 10000,
  radius: 55,
  tank: 35000,
  tankSize: 400000,
  duration: 8400,
  closing: 600,
  segment: 20,
  quotePeriod: 100,
  minPrice: 60,
  maxPrice: 240,
  seed: 731,
  oil: 3000000,
  deposit: { x: 320, depth: 120, rx: 60, ry: 20 },
  station: 60,
  rail: 620,
  orderTime: 1800,
  offerTime: 600,
  penalty: 40,
  bonus: 20,
  price: 150,
  rig: 60000,
  pipe: 400,
  drillSpeed: 5,
  flow: 8000,
  buffer: 80000,
  wagon: 25000,
  capacity: 40000,
  speed: 40,
  transferMs: 1000,
  minX: 100,
  maxX: 600,
  spacing: 40,
  width: 640,
  depth: 180,
}
export const money = (cents: number) =>
  '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0 })
export const barrels = (amount: number) => (amount / 1000).toLocaleString('en-US')
export type Point = { x: number; depth: number }
export type Command =
  | { kind: '探测'; at: Point }
  | { kind: '扫描'; at: Point }
  | { kind: '建罐'; at: Point }
  | { kind: '建井'; at: Point }
  | { kind: '买车' }
  | { kind: '铺管'; well: number; version: number; node?: number; at: Point }
type Drill = {
  known?: number[]
  pending?: { fee: number; seconds: number }
  rock: number
  spans: import('./geology').Layers
  units: number
  parent: number
  deposit: number
  from: Point
  target: Point
  length: number
  hit: number | null
  progress: number
  paid: number
}
export type Well = {
  x: number
  blockedByRock?: boolean
  path: Point[]
  links: Link[]
  drill?: Drill
  connected: boolean
  oil: number
  reserved: number
  flow: number
}
export type Deposit = typeof rules.deposit & { oil: number; revealed: boolean }
export type Link = { parent: number; deposit: number; flow: number }
export type Tank = { x: number; oil: number; reserved: number; incoming: number }
export type Route = '直售' | '入罐' | '出罐' | '自动' | '履约'
export type Wagon = {
  mode: Route
  tank: number
  threshold: number
  sourceTank: number
  destination: number
  contract?: number
  reason: string
  direction: number
  x: number
  phase: '等待' | '取货' | '装载' | '送油' | '卸载'
  well: number
  cargo: number
  reserved: number
  timer: number
}

export const length = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.depth - a.depth)
export function along(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, depth: a.depth + (b.depth - a.depth) * t }
}

// First contact along the finite segment, including tangency.
export function contact(p: Point, q: Point, d = rules.deposit) {
  const x = (p.x - d.x) / d.rx,
    y = (p.depth - d.depth) / d.ry
  const u = (q.x - p.x) / d.rx,
    v = (q.depth - p.depth) / d.ry
  const a = u * u + v * v,
    b = x * u + y * v,
    c = x * x + y * y - 1
  if (c <= 0) return 0
  const disc = b * b - a * c
  if (!a || disc < -1e-12) return null
  const t = (-b - Math.sqrt(Math.max(0, disc))) / a
  return t >= 0 && t <= 1 + 1e-12 ? Math.min(t, 1) * length(p, q) : null
}

export type FieldConfig = Readonly<
  Pick<
    typeof rules,
    'cash' | 'radius' | 'drillSpeed' | 'flow' | 'capacity' | 'transferMs' | 'tankSize' | 'bonus'
  > & { bit?: boolean }
>
export const economy = {
  version: 2,
  scan: 6000,
  tank: 12000,
  clearanceSeconds: 60,
  speed: 50,
} as const
export type Setup = {
  strata?: true
  polygon?: true
  // Missing on original saves. Preserve those prices and transport timings during replay.
  economy?: typeof economy.version
  config?: FieldConfig
  random?: boolean
  m3?: boolean
  legacy?: boolean
  seed?: number
  prices?: number[]
  duration?: number
}
export function deposits(legacy = false): Deposit[] {
  if (legacy) return [{ ...rules.deposit, oil: rules.oil, revealed: true }]
  return [
    { ...rules.deposit, oil: 1500000, revealed: false },
    { x: 210, depth: 95, rx: 35, ry: 15, oil: 700000, revealed: false },
    { x: 450, depth: 135, rx: 40, ry: 20, oil: 800000, revealed: false },
  ]
}

export class Market {
  price = rules.price
  history = [rules.price]
  seed: number
  constructor(private setup: Setup) {
    this.seed = setup.seed ?? rules.seed
  }
  update(step: number) {
    if (step % rules.quotePeriod || this.setup.legacy) return
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    const next =
      this.price +
      Math.round((rules.price - this.price) * 0.15) +
      Math.floor((this.seed / 4294967296) * 41) -
      20
    const value = this.setup.prices?.[step / rules.quotePeriod - 1] ?? next
    this.price = Math.min(rules.maxPrice, Math.max(rules.minPrice, Math.round(value)))
    this.history = [...this.history.slice(-12), this.price]
  }
}

// At design-pixel resolution, merge visible horizontal spans on every scan row.
export function addsArea(p: Point, scans: Point[], r = rules.radius) {
  if (!scans.length) return true
  const span = (c: Point, y: number) => Math.sqrt(Math.max(0, r * r - (y - c.depth) ** 2))
  for (let y = Math.max(0, p.depth - r); y <= Math.min(rules.depth, p.depth + r); y += 0.5) {
    const dx = span(p, y)
    let left = Math.max(0, p.x - dx)
    const right = Math.min(rules.width, p.x + dx)
    const intervals = scans
      .map((c) => [c.x - span(c, y), c.x + span(c, y)])
      .sort((a, b) => a[0] - b[0])
    for (const [a, b] of intervals) if (a <= left) left = Math.max(left, b)
    if (left < right) return true
  }
  return false
}

export function overlaps(a: Point, b: Point, p: Point, q: Point) {
  const cross = (v: Point) => (v.x - a.x) * (b.depth - a.depth) - (v.depth - a.depth) * (b.x - a.x)
  return (
    Math.abs(cross(p)) < 1e-7 &&
    Math.abs(cross(q)) < 1e-7 &&
    Math.max(a.depth, p.depth) < Math.min(b.depth, q.depth) - 1e-7
  )
}
