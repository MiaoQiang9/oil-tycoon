import { generate, stream, checkLayout, layers, weighted } from './geology'
import { money, rules, economy } from './model'

export const names = ['旷野油商', '守成石油', '烈日能源', '岩脉勘探']
export const threshold = 210000
export const ceiling = (cash: number) => Math.max(0, Math.floor((cash - 200000) / 10000) * 10000)
export type PublicLot = {
  name: string
  low: number
  high: number
  difficulty: number
  stars: number
  start: number
}
export type Lease = { index: number; name: string; rent: number }

export function parcels(seed: number, round: number) {
  const root = stream(seed, round)
  const used = new Set<string>()
  const seeds: number[] = [],
    reports: PublicLot[] = []
  for (let index = 0; index < 8; index++) {
    for (let attempt = 0; attempt < 32; attempt++) {
      const key = attempt < 24 ? stream(root, 100 + index * 32 + attempt) : attempt - 24
      const map = generate(key)
      const signature = JSON.stringify(map)
      if (used.has(signature) || !checkLayout(map)) continue
      used.add(signature)
      seeds.push(key)
      if (index < 4) {
        const depth =
          map.pools.reduce(
            (sum, p) => sum + weighted(p.depth, layers({ x: p.x, depth: 0 }, p, map.bands)),
            0,
          ) / map.pools.length
        const score = depth + map.rocks.length * 5
        const difficulty = score < 116 ? 0 : score < 134 ? 1 : 2
        const center = 2400 - 300 * difficulty + (stream(root, 700 + index) % 301) - 150
        reports.push({
          name: round + '-0' + (index + 1),
          low: center - 250,
          high: center + 250,
          difficulty,
          stars: Math.round((center - 1500) / 240) + 1,
          start: 50000 - difficulty * 10000,
        })
      }
      break
    }
    if (seeds.length <= index) throw Error('无法生成独立油田')
  }
  return { reports, seeds }
}

export function valuation(id: number, cash: number, lot: PublicLot) {
  const barrels = [0, lot.low, lot.high, (lot.low + lot.high) / 2][id]
  const cost = 190000 + lot.difficulty * (id === 3 ? 40000 : 20000)
  const profit = [0, 50000, 10000, 30000][id]
  return Math.max(
    0,
    Math.min(ceiling(cash), Math.floor((barrels * 150 - cost - profit) / 10000) * 10000),
  )
}

export class Auction {
  index = 0
  leader = -1
  price = 0
  exited: number[] = []
  turn: number
  leases: (Lease | null)[] = [null, null, null, null]
  trace: string[] = []
  constructor(
    readonly reports: PublicLot[],
    readonly first: number,
    readonly balances: number[],
  ) {
    this.turn = first
    this.seek()
  }
  get current() {
    return this.reports[this.index]
  }
  get minimum() {
    return this.price ? this.price + 10000 : this.current.start
  }
  get done() {
    return this.index === 4
  }
  get automatic() {
    if (this.done || !this.turn) throw Error('等待玩家')
    return valuation(this.turn, this.balances[this.turn], this.current) >= this.minimum
      ? this.minimum
      : 0
  }
  bid(id: number, amount: number) {
    if (this.done || id !== this.turn || (id !== 0 && amount !== this.automatic))
      throw Error('非当前报价')
    if (amount === 0) this.exited.push(id)
    else {
      if (
        amount > ceiling(this.balances[id]) ||
        (amount !== this.minimum && (!this.price || amount !== this.price + 50000))
      )
        throw Error('超出报价范围')
      this.leader = id
      this.price = amount
    }
    this.trace.push(
      this.current.name + ' · ' + names[id] + (amount ? ' 出价 ' + money(amount) : ' 退出'),
    )
    this.turn = (id + 1) % 4
    this.seek()
  }
  private award(id: number, index: number, name: string, rent: number) {
    this.leases[id] = { index, name, rent }
    this.balances[id] -= rent
    this.trace.push(name + ' · ' + names[id] + ' 成交 ' + money(rent))
  }
  private seek() {
    while (!this.done) {
      for (let n = 0; n < 4; n++) {
        const id = (this.turn + n) % 4
        if (
          this.leases[id] ||
          id === this.leader ||
          this.exited.includes(id) ||
          this.balances[id] < threshold
        )
          continue
        if (this.minimum <= ceiling(this.balances[id])) {
          this.turn = id
          return
        }
        this.exited.push(id)
        this.trace.push(this.current.name + ' · ' + names[id] + ' 预算不足，自动退出')
      }
      if (this.leader >= 0) this.award(this.leader, this.index, this.current.name, this.price)
      else this.trace.push(this.current.name + ' · 流拍')
      this.index++
      this.leader = -1
      this.exited = []
      this.price = 0
      this.turn = this.first
    }
    this.balances.forEach((cash, id) => {
      if (!this.leases[id] && cash >= threshold) this.award(id, 4 + id, '保底地 ' + (id + 1), 10000)
    })
  }
}

export function simulate(seed: number, id: number, cash: number, version?: 2) {
  const map = generate(seed)
  const rng = stream(seed, 900 + id)
  const depth = map.pools.reduce((s, p) => s + p.depth, 0) / map.pools.length
  // Two rigs drill to the top of their deposits. Older campaigns paid for one centre-depth pipe.
  const pipeMetres =
    version === economy.version
      ? (2 * map.pools.reduce((sum, p) => sum + p.depth - p.ry, 0)) / map.pools.length
      : depth
  const scan = version === economy.version ? economy.scan : rules.scan
  const cost = Math.min(
    cash,
    2 * rules.rig + scan + rules.wagon * 2 + Math.round(pipeMetres * rules.pipe) + (rng % 15001),
  )
  const seconds = rules.duration / 20 - Math.ceil(depth / rules.drillSpeed)
  const production = Math.floor(((seconds * rules.flow) / 1000) * (0.55 + (rng % 31) / 100))
  const transport = (Math.floor(seconds / (10 + (stream(rng, 2) % 7))) * 2 * rules.capacity) / 1000
  const supply = map.pools.reduce((s, p) => s + p.oil / 1000, 0)
  const sold = Math.min(production, transport, supply)
  const price = Math.max(rules.minPrice, Math.min(rules.maxPrice, 125 + (stream(rng, 3) % 51)))
  return { production, transport, supply, sold, price, cost, spot: sold * price }
}
