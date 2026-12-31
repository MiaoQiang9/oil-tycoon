import { Field, rules, type Action } from './field'
import { Auction, LotAuction, names, parcels, simulate, threshold } from './auction'
import { config, preview, tech } from './upgrades'
import { parseSeed } from './geology'
import { totalRounds } from './regions'

type Phase = '小镇' | '竞拍' | '成交' | '开采' | '结算' | '终局'
type Command =
  | { kind: '购买'; index: number; level: number }
  | { kind: '选地'; id: number; index: number }
  | { kind: '自由选地' | '重新选地' }
  | { kind: '竞价'; id: number; amount: number }
  | { kind: '开采'; strata?: true }
  | { kind: '参拍' | '结算' | '确认' | '重试' | '放弃' }
type RecordStep = {
  pricing?: 2
  cmd: Command
  revision: number
  field?: { step: number; actions: Action[] }
}
export type Bill = {
  name: string
  rent: number
  spot: number
  rail: number
  reward: number
  fine: number
  cost: number
  profit: number
  cash: number
  ai?: ReturnType<typeof simulate>
  details?: ReturnType<Field['summary']>
}

export function standings(balances: number[]) {
  return balances
    .map((cash, id) => ({
      id,
      name: names[id],
      cash,
      net: cash - rules.cash,
      rank: 1 + balances.filter((v) => v > cash).length,
    }))
    .sort((a, b) => b.net - a.net || a.id - b.id)
}

export function replay(f: Field, step: number, actions: Action[]) {
  if (!Number.isInteger(step) || step < 0 || step > f.duration || !Array.isArray(actions))
    throw Error('租期无效')
  for (const a of actions) {
    if (
      !Number.isInteger(a.step) ||
      a.step < f.step ||
      a.step > step ||
      !Number.isSafeInteger(a.id) ||
      a.id < 0
    )
      throw Error('操作顺序无效')
    f.advance(a.step - f.step)
    if (a.kind === 'submit') {
      if (
        !['探测', '扫描', '建井', '建罐', '铺管', '买车'].includes(a.cmd.kind) ||
        f.submit(a.id, a.cmd)
      )
        throw Error('无效施工')
    } else if (a.kind === 'route') {
      if (f.route(a.id, a.mode, a.tank, a.threshold)) throw Error('无效调度')
    } else if (
      typeof a.accept !== 'boolean' ||
      (a.kind === 'rock'
        ? f.resolveRock(a.id, a.accept)
        : a.kind === 'decision'
          ? f.decide(a.id, a.accept)
          : true)
    )
      throw Error('无效确认')
  }
  f.advance(step - f.step)
}

export class Campaign {
  phase: Phase = '小镇'
  round = 1
  attempt = 1
  revision = 0
  levels = tech.map(() => 0)
  purchases: { round: number; name: string; level: number; cost: number }[] = []
  // Never debit confirmed balances for an unconfirmed lease. This is the retry point.
  balances = names.map(() => rules.cash)
  auction?: Auction | LotAuction
  private maps: number[] = []
  field?: Field
  history: Bill[][] = []
  pending: Bill[] = []
  journal: RecordStep[] = []
  failed = false
  readonly economy?: 2
  constructor(
    readonly seed: number,
    readonly campaignId: string = crypto.randomUUID(),
    economy: 1 | 2 = 2,
    readonly polygon: true | undefined = undefined,
  ) {
    if (economy === 2) this.economy = 2
    if (parseSeed(String(seed)) !== seed || !campaignId || typeof campaignId !== 'string')
      throw Error('战役标识无效')
  }
  get ranking() {
    return standings(this.pending.length ? this.pending.map((b) => b.cash) : this.balances)
  }
  get outcome() {
    const winners = this.ranking.filter((r) => r.rank === 1)
    return this.failed
      ? '提前结束 · 落败'
      : !winners.some((r) => !r.id)
        ? '落败'
        : winners.length > 1
          ? '共同获胜'
          : '独胜'
  }
  get short() {
    return this.pending[0]?.cash < threshold
  }
  private start(board: boolean, pricing: 1 | 2) {
    const { seeds, reports } = parcels(this.seed, this.round)
    this.maps = seeds
    const first = (this.round - 1) % 4
    this.auction = board
      ? new LotAuction(
          pricing === 1 ? reports.map((lot) => ({ ...lot, start: 50000 })) : reports,
          first,
          [...this.balances],
        )
      : new Auction(reports, first, [...this.balances])
    this.phase = this.auction.done ? '成交' : '竞拍'
  }
  private bill(id: number): Bill {
    const a = this.auction!,
      lease = a.leases[id]
    const opening = a.balances[id]
    const base = {
      name: lease?.name ?? '停业',
      rent: lease?.rent ?? 0,
      spot: 0,
      rail: 0,
      reward: 0,
      fine: 0,
      cost: 0,
      profit: 0,
      cash: opening,
    }
    if (!lease) return base
    if (id) {
      const ai = simulate(this.maps[lease.index], id, opening, this.economy)
      const cash = opening + ai.spot - ai.cost
      return { ...base, ai, cost: ai.cost, spot: ai.spot, profit: cash - this.balances[id], cash }
    }
    const details = this.field!.finish()
    const { spot, rail, reward, cash, costs } = details
    const fine = costs.违约金,
      cost = Object.values(costs).reduce((s, v) => s + v, 0) - fine
    const profit = spot + rail + reward - fine - cost - lease.rent
    if (cash !== this.balances[id] + profit) throw Error('油田账目不平')
    return { ...base, details, spot, rail, reward, cash, cost, fine, profit }
  }
  private commit() {
    this.history.push(this.pending)
    this.balances = this.pending.map((b) => b.cash)
    this.pending = []
    this.auction = undefined
    this.maps = []
    if (this.failed || this.round === totalRounds) this.phase = '终局'
    else {
      this.round++
      this.attempt = 1
      this.phase = '小镇'
    }
  }
  // The monotonic revision doubles as a one-use command ID within this campaign.
  act(cmd: Command, revision: number, pricing: 1 | 2 = 2) {
    if (revision !== this.revision) throw Error('操作已过期')
    const event: RecordStep = { cmd: { ...cmd }, revision }
    // Only new map auctions record tiered rents. Unmarked journal entries used a flat $500.
    if ((cmd.kind === '自由选地' || cmd.kind === '重新选地') && pricing === 2) event.pricing = 2
    const a = this.auction
    if (this.phase === '小镇' && cmd.kind === '购买') {
      const p = preview(cmd.index, this.levels, this.balances[0])
      if (p.reason || cmd.level !== p.level + 1) throw Error(p.reason || '请逐级购买')
      this.balances[0] = p.after
      this.levels[cmd.index]++
      this.purchases.push({ round: this.round, name: p.name, level: cmd.level, cost: p.cost })
    } else if (this.phase === '小镇' && (cmd.kind === '参拍' || cmd.kind === '自由选地')) {
      this.start(cmd.kind === '自由选地', pricing)
    } else if (this.phase === '竞拍' && cmd.kind === '自由选地' && a instanceof Auction) {
      this.start(true, pricing)
    } else if (this.phase === '竞拍' && cmd.kind === '选地' && a instanceof LotAuction) {
      a.choose(cmd.id, cmd.index)
      if (a.done) this.phase = '成交'
    } else if (this.phase === '竞拍' && cmd.kind === '竞价' && a instanceof Auction) {
      a.bid(cmd.id, cmd.amount)
      if (a.done) this.phase = '成交'
    } else if (this.phase === '成交' && cmd.kind === '开采' && a) {
      this.field = new Field({
        ...(cmd.strata ? { strata: true } : {}),
        ...(this.polygon ? { polygon: this.polygon } : {}),
        ...(this.economy ? { economy: this.economy } : {}),
        m3: true,
        random: true,
        seed: this.maps[a.leases[0]!.index],
        config: config(a.balances[0], this.levels),
      })
      this.phase = '开采'
    } else if (this.phase === '开采' && cmd.kind === '结算' && this.field?.result) {
      event.field = { step: this.field.step, actions: structuredClone(this.field.actions) }
      this.pending = names.map((_, id) => this.bill(id))
      this.field = undefined
      this.phase = '结算'
      if (this.round === totalRounds) this.commit()
    } else if (
      this.phase === '结算' &&
      this.short &&
      (cmd.kind === '重试' || cmd.kind === '重新选地')
    ) {
      this.pending = []
      this.attempt++
      this.start(cmd.kind === '重新选地', pricing)
    } else if (this.phase === '结算' && (this.short ? cmd.kind === '放弃' : cmd.kind === '确认')) {
      this.failed = this.short
      this.commit()
    } else throw Error('当前阶段不允许此操作')
    this.journal.push(event)
    this.revision++
  }
  snapshot() {
    const { field, ...state } = this
    return { ...state, field: field?.exportState() }
  }
}

export function recover(state: ReturnType<Campaign['snapshot']>) {
  const c = new Campaign(state.seed, state.campaignId, state.economy ?? 1, state.polygon)
  for (const e of state.journal) {
    if (e.field) {
      replay(c.field!, e.field.step, e.field.actions)
      c.field!.finish()
    }
    c.act(e.cmd, e.revision, e.pricing ?? 1)
  }
  if (state.field) replay(c.field!, state.field.step, state.field.actions)
  const expected = c.snapshot()
  // Old campaigns auto-committed round five. Verify that exact terminal snapshot,
  // then resume at settlement so the player can advance or retry a shortfall.
  if (state.phase === '终局' && c.round === 5 && c.phase === '结算') {
    expected.phase = '终局'
    expected.history = [...c.history, c.pending]
    expected.balances = c.pending.map(b => b.cash)
    expected.pending = []
    expected.auction = undefined
    Object.assign(expected, { maps: [] })
  }
  if (JSON.stringify(expected) !== JSON.stringify(state)) throw Error('战役重放不一致')
  return c
}
