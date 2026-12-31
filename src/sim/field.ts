import { polygonContact } from './reservoir'
export const surveySteps = 120
import {
  fragments,
  generate,
  stream,
  bore,
  weighted,
  drilled,
  rockHit,
  type Layout,
} from './geology'
import { offer, settle, forecast, type Order } from './rail'
import { STEP } from '../runtime/GameClock'
import {
  rules,
  Market,
  economy,
  deposits,
  money,
  addsArea,
  contact,
  along,
  length,
  overlaps,
  type Point,
  type Setup,
  type FieldConfig,
  type Command,
  type Well,
  type Tank,
  type Wagon,
  type Route,
} from './model'
import { transport, routes } from './transport'
import { produce } from './production'
export * from './model'

type Entry = {
  step: number
  reason: string
  amount: number
  price?: number
  volume?: number
  contract?: number
  vehicle?: number
}
export type Action = { step: number } & (
  | { kind: 'submit'; id: number; cmd: Command }
  | { kind: 'route'; id: number; mode: Route; tank: number; threshold: number }
  | { kind: 'rock'; id: number; accept: boolean }
  | { kind: 'decision'; id: number; accept: boolean }
)
export class Field {
  cash: number
  readonly config: FieldConfig
  readonly scanCost: number
  readonly tankCost: number
  readonly buffer: number
  readonly speed: number
  sold = 0
  revenue = 0
  private exact = 0
  step = 0
  readonly duration: number
  readonly market: Market
  readonly deposits: ReturnType<typeof deposits>
  scans: Point[] = []
  surveys: { x: number; start: number; found?: number }[] = []
  get surveying() {
    const last = this.surveys.at(-1)
    return last && last.found === undefined ? last : undefined
  }
  private completeSurvey() {
    const job = this.surveying
    if (!job || this.step - job.start < surveySteps) return
    job.found = 0
    for (const d of [...this.deposits, ...this.layout.rocks]) {
      if (Math.abs(d.x - job.x) > this.config.radius) continue
      if ('oil' in d && d.oil) job.found++
      d.revealed = true
    }
  }
  wells: Well[] = []
  wagons: Wagon[] = []
  tanks: Tank[] = []
  ledger: Entry[] = []
  private processed = new Set<number>()
  result: ReturnType<Field['summary']> | null = null

  layout: Layout
  order: Order | null = null
  closed: Order[] = []
  serial = 0
  railSeed: number
  checkAt = 0
  actions: Action[] = []
  constructor(readonly setup: Setup = {}) {
    this.config = Object.freeze({ ...(setup.config ?? rules) })
    const costs = setup.economy === economy.version ? economy : rules
    this.scanCost = costs.scan
    this.tankCost = costs.tank
    this.speed = costs.speed
    this.buffer = setup.economy === economy.version ? 2 * this.config.capacity : rules.buffer
    this.cash = this.config.cash
    this.duration = setup.duration ?? rules.duration
    const seed = setup.seed ?? rules.seed
    this.market = new Market(setup.random ? { ...setup, seed: stream(seed, 0x49) } : setup)
    this.railSeed = stream(seed, 0x83)
    this.layout = setup.random
      ? generate(seed)
      : { pools: deposits(setup.legacy), rocks: [], bands: [], fallback: '' }
    if (setup.strata) {
      // Generated bands are depth-ordered. Keep the outcrops on opposite sides of the gap.
      const [upper, lower] = this.layout.bands
      if (upper) {
        const split = lower ? (upper.depth + upper.height + lower.depth) / 2 : rules.depth
        upper.pieces = fragments(upper, 0, split)
        if (lower) lower.pieces = fragments(lower, split)
      }
    }
    this.deposits = structuredClone(this.layout.pools)
  }
  exportState() {
    return {
      setup: this.setup,
      step: this.step,
      layout: this.layout,
      deposits: this.deposits,
      scans: this.scans,
      ...(this.surveys.length ? { surveys: this.surveys } : {}),
      wells: this.wells,
      tanks: this.tanks,
      wagons: this.wagons,
      market: { price: this.market.price, seed: this.market.seed, history: this.market.history },
      order: this.order,
      closed: this.closed,
      serial: this.serial,
      railSeed: this.railSeed,
      checkAt: this.checkAt,
      ledger: this.ledger,
      cash: this.cash,
      sold: this.sold,
      revenue: this.revenue,
      exact: this.exact,
      processed: [...this.processed],
      actions: this.actions,
      result: this.result,
    }
  }
  get remaining() {
    return this.deposits.reduce((s, d) => s + d.oil, 0)
  }
  get left() {
    return this.duration - this.step
  }
  hasSupply(w: Well) {
    return w.links.some((l) => l.deposit >= 0 && this.deposits[l.deposit].oil > 0)
  }
  get blocked() {
    if (
      this.result ||
      this.wells.some((w) => w.drill || this.hasSupply(w) || w.oil) ||
      this.tanks.some((t) => t.oil) ||
      this.wagons.some((v) => v.phase !== '等待')
    )
      return false
    const budget = this.cash - (this.wagons.length ? 0 : rules.wagon)
    return (
      !this.remaining ||
      budget < rules.pipe ||
      (budget < rules.rig + rules.pipe &&
        !this.wells.some((w) =>
          w.links.some((l, i) => l.deposit < 0 && w.path[i].depth < rules.depth),
        ))
    )
  }
  quote(cmd: Command) {
    let cost = rules.wagon,
      error = '',
      metres = 0,
      hard = 0,
      seconds = 0,
      stone = 0,
      warning = ''
    if (cmd.kind !== '买车') {
      const { x, depth } = cmd.at
      if (!Number.isFinite(x) || !Number.isFinite(depth)) error = '位置无效'
      else if (cmd.kind === '探测') {
        cost = this.scanCost
        if (Math.abs(depth) > 10) error = '请在地表放置探测员'
        else if (x < this.config.radius || x > rules.width - this.config.radius)
          error = '请避开地图边缘'
        else if (this.surveying) error = '探测员正在工作'
        else if (this.left < surveySteps) error = '剩余租期不足 6 秒'
        else if (this.surveys.some((job) => Math.abs(x - job.x) < 1))
          error = '此处已探测，请移动位置'
      } else if (cmd.kind === '扫描') {
        cost = this.scanCost
        if (depth <= 0 || depth > rules.depth || x < 0 || x > rules.width)
          error = '请在地下选择扫描中心'
        else if (!addsArea(cmd.at, this.scans, this.config.radius)) error = '该范围已经探明'
      } else if (cmd.kind !== '铺管') {
        cost = cmd.kind === '建井' ? rules.rig : this.tankCost
        if (Math.abs(depth) > 10) error = '请靠近地表放置'
        else if (x < rules.minX || x > (this.setup.m3 ? rules.rail - rules.spacing : rules.maxX))
          error = '请避开交易站和地图边缘'
        else if ([...this.wells, ...this.tanks].some((w) => Math.abs(w.x - x) < rules.spacing))
          error = '建筑间距至少 40 米'
      } else {
        const w = this.wells[cmd.well]
        const n = cmd.node ?? cmd.version - 1
        if (
          !w ||
          w.drill ||
          !w.links[n] ||
          w.links[n].deposit >= 0 ||
          w.path.length !== cmd.version
        )
          error = '请选择已完工的连接点'
        else {
          const from = w.path[n]
          metres = length(from, cmd.at)
          const spans = bore(from, cmd.at, this.layout, this.known())
          const units = weighted(metres, spans)
          seconds = weighted(metres, spans, true) / this.config.drillSpeed
          stone = spans.reduce((n, s) => n + (s.rock ? s.end - s.start : 0), 0)
          hard = units - metres - 2 * stone
          cost = Math.round(units * rules.pipe)
          if (this.config.bit) warning = '未知岩段需补费'
          else
            for (const rock of this.layout.rocks) {
              const distance = rockHit(from, cmd.at, rock)
              if (distance === 0) error = '请从岩石边界向外绕钻'
              else if (distance !== null && rock.revealed) warning = '前方有岩石，钻至边界停止'
            }
          if (error) return { error, cost, metres, hard, seconds, stone, warning, shortfall: 0 }
          if (depth <= from.depth || metres < 1) error = '请向下拖动至少 1 米'
          else if (depth > rules.depth || x < 0 || x > rules.width) error = '超出钻探范围'
          else if (
            this.wells.some(
              (other) =>
                other.path.some(
                  (p, i) =>
                    length(p, cmd.at) < 1e-6 ||
                    (i > 0 && overlaps(from, cmd.at, other.path[other.links[i].parent], p)),
                ) ||
                (other.drill && overlaps(from, cmd.at, other.drill.from, other.drill.target)),
            )
          )
            error = '不能连接已有节点或重叠管道'
        }
      }
    }
    if (this.result) error = '本局已结束'
    const shortfall = error ? 0 : Math.max(0, cost - this.cash)
    if (shortfall) error = '资金不足，还差 ' + money(shortfall)
    return { cost, error, metres, shortfall, hard, seconds, stone, warning }
  }

  post(
    reason: string,
    amount: number,
    trade?: Pick<Entry, 'price' | 'volume' | 'vehicle' | 'contract'>,
  ) {
    this.cash += amount
    this.ledger.push({ step: this.step, reason, amount, ...trade })
  }

  sell(vehicle: number, volume: number) {
    if (this.result) return
    const price = this.market.price
    this.sold += volume
    this.exact += volume * price
    const total = Math.round(this.exact / 1000)
    const delta = total - Math.round((this.exact - volume * price) / 1000)
    this.post('售油', delta, { price, volume, vehicle })
    this.revenue += delta
  }

  decide(id: number, accept: boolean) {
    const o = this.order
    if (!o || o.id !== id || o.status !== '报价' || this.result) return '报价已失效'
    if (accept) {
      if (forecast(this) < o.quantity) return '当前运力不足，请调整车辆或放弃报价'
      o.status = '执行中'
      o.deadline = this.step + rules.orderTime
    } else {
      this.order = null
      this.checkAt = this.step + rules.offerTime
    }
    this.actions.push({ step: this.step, kind: 'decision', id, accept })
    return ''
  }
  deliver(vehicle: number, v: Wagon) {
    const o = this.order
    if (!o || o.status !== '执行中' || v.contract !== o.id || v.cargo > o.reserved || this.result)
      throw Error('合同预留不一致')
    o.reserved -= v.cargo
    o.delivered += v.cargo
    const receipts = Math.round((o.delivered * o.price) / 1000)
    const amount = receipts - o.receipts
    this.revenue += amount
    this.sold += v.cargo
    o.receipts = receipts
    this.post('铁路货款', amount, { vehicle, volume: v.cargo, price: o.price, contract: o.id })
  }
  route(id: number, mode: Route, tank: number, threshold: number) {
    const v = this.wagons[id]
    if (this.result || !v || !routes.includes(mode)) return '无法调度'
    if ((mode === '出罐' || mode === '入罐') && !this.tanks[tank]) return '请先建罐并选择目标'
    if (!Number.isInteger(threshold) || threshold < rules.minPrice || threshold > rules.maxPrice)
      return '最低价范围 $0.60～$2.40'
    if (mode === '履约' && this.order?.status !== '执行中') return '请先接受铁路合同'
    this.actions.push({ step: this.step, kind: 'route', id, mode, tank, threshold })
    Object.assign(v, { mode, tank, threshold, reason: '' })
    return ''
  }

  submit(id: number, cmd: Command) {
    if (this.processed.has(id)) return '重复指令'
    const { error, cost, metres } = this.quote(cmd)
    if (error) return error
    this.actions.push({ step: this.step, kind: 'submit', id, cmd: structuredClone(cmd) })
    this.processed.add(id)
    this.post(cmd.kind, -cost)
    switch (cmd.kind) {
      case '探测':
        this.surveys.push({ x: cmd.at.x, start: this.step })
        break
      case '扫描':
        this.scans.push({ ...cmd.at })
        break
      case '建罐':
        this.tanks.push({ x: cmd.at.x, oil: 0, incoming: 0, reserved: 0 })
        break
      case '建井': {
        const x = cmd.at.x
        this.wells.push({
          x,
          path: [{ x, depth: 0 }],
          links: [{ parent: -1, deposit: -1, flow: 0 }],
          connected: false,
          oil: 0,
          reserved: 0,
          flow: 0,
        })
        break
      }
      case '买车':
        this.wagons.push({
          x: rules.station,
          phase: '等待',
          well: -1,
          cargo: 0,
          reserved: 0,
          timer: 0,
          mode: '直售',
          sourceTank: -1,
          destination: -1,
          tank: 0,
          threshold: rules.price,
          reason: '',
          direction: 1,
        })
        break
      case '铺管': {
        const w = this.wells[cmd.well],
          parent = cmd.node ?? cmd.version - 1,
          from = w.path[parent]
        const known = this.known()
        let hit: number | null = null,
          deposit = -1
        for (const [index, d] of this.deposits.entries()) {
          const distance = (this.setup.polygon ? polygonContact : contact)(from, cmd.at, d)
          if (distance !== null && (hit === null || distance < hit)) {
            hit = distance
            deposit = index
          }
        }
        let rock = -1
        this.layout.rocks.forEach((r, i) => {
          if (known.includes(i)) return
          const dist = rockHit(from, cmd.at, r)
          if (dist !== null && (hit === null || dist <= hit)) {
            hit = dist
            rock = i
            deposit = -1
          }
        })
        w.drill = {
          rock,
          ...(this.config.bit ? { known } : {}),
          spans: bore(from, cmd.at, this.layout, known),
          units: 0,
          from,
          parent,
          deposit,
          target: { ...cmd.at },
          length: metres,
          hit,
          progress: 0,
          paid: cost,
        }
      }
    }
    return ''
  }

  private known() {
    return this.config.bit ? this.layout.rocks.flatMap((r, i) => (r.revealed ? [i] : [])) : []
  }

  resolveRock(id: number, accept: boolean) {
    const w = this.wells[id],
      d = w?.drill
    if (!d?.pending || this.result) return '钻头已处理'
    if (accept && this.cash < d.pending.fee) return '补款资金不足'
    this.actions.push({ kind: 'rock', id, accept, step: this.step })
    const { fee } = d.pending
    delete d.pending
    if (!accept) {
      this.complete(w)
      return ''
    }
    this.post('铺管', -fee)
    d.paid += fee
    d.known!.push(d.rock)
    d.spans = bore(d.from, d.target, this.layout, d.known!)
    d.rock = d.deposit = -1
    d.hit = null
    this.deposits.forEach((p, i) => {
      const m = (this.setup.polygon ? polygonContact : contact)(d.from, d.target, p)
      if (m !== null && m < (d.hit ?? Infinity)) {
        d.hit = m
        d.deposit = i
      }
    })
    this.layout.rocks.forEach((p, i) => {
      if (d.known!.includes(i)) return
      const m = rockHit(d.from, d.target, p)
      if (m !== null && m <= (d.hit ?? Infinity)) {
        d.hit = m
        d.rock = i
        d.deposit = -1
      }
    })
    return ''
  }

  private construct(w: Well) {
    const d = w.drill!
    const end = d.hit ?? d.length
    if (d.pending) return
    d.units += (this.config.drillSpeed * STEP) / 1000
    d.progress = Math.min(end, drilled(d.units, d.spans))
    if (d.progress + 1e-9 < end) return
    if (d.rock >= 0 && d.known) {
      this.layout.rocks[d.rock].revealed = true
      const spans = bore(d.from, d.target, this.layout, [...d.known, d.rock])
      d.units = weighted(end, d.spans, true)
      d.pending = {
        fee: Math.round(weighted(d.length, spans) * rules.pipe) - d.paid,
        seconds: (weighted(d.length, spans, true) - d.units) / this.config.drillSpeed,
      }
      return
    }
    this.complete(w)
  }
  private complete(w: Well) {
    const d = w.drill!,
      end = d.hit ?? d.length
    let parent = d.parent
    const add = (distance: number, deposit: number) => {
      w.path.push(along(d.from, d.target, distance / d.length))
      w.links.push({ parent, deposit, flow: 0 })
      parent = w.path.length - 1
    }
    for (let distance = rules.segment; distance < end - 1e-6; distance += rules.segment)
      add(distance, -1)
    add(end, d.deposit)
    if (d.deposit >= 0) {
      this.deposits[d.deposit].revealed = true
      w.connected = true
    }
    w.blockedByRock = d.rock >= 0
    if (d.rock >= 0) this.layout.rocks[d.rock].revealed = true
    const refund = d.paid - Math.round(weighted(end, d.spans) * rules.pipe)
    if (refund) this.post('退还管费', refund)
    w.drill = undefined
  }

  summary() {
    const amount = (name: string) =>
      this.ledger.reduce((a, e) => (e.reason === name ? a - e.amount : a), 0)
    const costs = Object.freeze({
      违约金: amount('违约金'),
      扫描: amount('扫描') + amount('探测'),
      井架: amount('建井'),
      净管费: amount('铺管') + amount('退还管费'),
      车辆: amount('买车'),
      储罐: amount('建罐'),
    })
    const wells = this.wells.reduce((s, w) => s + w.oil, 0),
      tanks = this.tanks.reduce((s, t) => s + t.oil, 0),
      cargo = this.wagons.reduce((s, v) => s + v.cargo, 0)
    return Object.freeze({
      step: this.step,
      costs,
      contracts: this.closed.map((o) => ({ ...o })),
      reward: -amount('履约奖励'),
      rail: -amount('铁路货款'),
      spot: -amount('售油'),
      wells,
      tanks,
      cargo,
      unsold: wells + tanks + cargo,
      remaining: this.remaining,
      sold: this.sold,
      revenue: this.revenue,
      cash: this.cash,
      profit: this.cash - this.config.cash,
    })
  }
  finish() {
    if (!this.result) settle(this, true)
    return (this.result ??= this.summary())
  }
  advance(steps: number) {
    for (let i = 0; i < steps && !this.result; i++) {
      this.step++
      if (this.surveying) this.completeSurvey()
      // Only the previously completed network is eligible for this tick.
      produce(this.wells, this.deposits, this.config.flow, this.buffer)
      for (const w of this.wells) if (w.drill) this.construct(w)
      this.market.update(this.step)
      this.wagons.forEach((v, id) => transport(this, v, id))
      settle(this)
      if (!this.left) this.finish()
      else if (this.setup.m3) offer(this)
    }
  }
}
