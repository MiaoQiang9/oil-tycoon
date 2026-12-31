import { expect, it } from 'vitest'
import { Campaign, standings, recover, replay } from '../src/sim/campaign'
import { ceiling, valuation, parcels, Auction, threshold } from '../src/sim/auction'
import { regionAt, totalRounds } from '../src/sim/regions'
import { Field, rules } from '../src/sim/field'
import { config } from '../src/sim/upgrades'
import { CampaignSaves, key } from '../src/runtime/CampaignSaves'
import { validateBalances } from '../src/runtime/Saves'
import { checkLayout, generate } from '../src/sim/geology'
import { bonus, forecast } from '../src/sim/rail'

function action(c: Campaign, kind: '参拍' | '开采' | '结算' | '重试' | '放弃' | '确认') {
  c.act({ kind }, c.revision)
}
function play(c: Campaign, bid = false) {
  if (!c.auction) action(c, '参拍')
  const a = c.auction!
  if (!(a instanceof Auction)) throw Error('expected sequential replay')
  while (!a.done) {
    c.act(
      {
        kind: '竞价',
        id: a.turn,
        amount: a.turn
          ? a.automatic
          : bid && a.minimum <= Math.min(50000, c.balances[0] - 240000)
            ? a.minimum
            : 0,
      },
      c.revision,
    )
  }
  action(c, '开采')
  return c.field!
}
function settle(c: Campaign) {
  c.field!.finish()
  action(c, '结算')
}
const clone = (c: Campaign) => recover(JSON.parse(JSON.stringify(c.snapshot())))
it('uses only public values, skips winners and guards command order', () => {
  const { reports } = parcels(21, 1)
  const lot = { ...reports[0], low: 1800, high: 2200, difficulty: 1 }
  expect([1, 2, 3].map((id) => valuation(id, 300000, lot))).toEqual([10000, 100000, 40000])
  expect(ceiling(285000)).toBe(80000)
  const a = new Auction(reports, 0, [285000, 0, 0, 0])
  expect(() => a.bid(0, 1)).toThrow()
  expect(() => a.bid(1, 0)).toThrow()
  a.bid(0, a.minimum)
  expect(a.done).toBe(true)
  expect(a.balances[0]).toBe(285000 - reports[0].start)
  const c = new Campaign(1)
  expect(() => c.act({ kind: '购买', index: 7, level: 1 }, 0)).toThrow()
  expect(() => c.act({ kind: '购买', index: 0, level: 2 }, 0)).toThrow()
  c.act({ kind: '购买', index: 0, level: 1 }, 0)
  expect(() => c.act({ kind: '购买', index: 0, level: 1 }, 0)).toThrow()
  action(c, '参拍')
  expect(() => c.act({ kind: '购买', index: 1, level: 1 }, c.revision)).toThrow()
  const second = clone(c)
  play(second, true)
  play(c, true)
  expect(c.auction).toEqual(second.auction)
  expect(c.field!.config.radius).toBe(65)
  expect(new Field().config.radius).toBe(55)
  expect(standings([385000, 385000, 330000, 299000]).map((r) => r.rank)).toEqual([1, 1, 3, 4])
})
it('retries from post-purchase cash, rejects stale actions and commits early failure once', () => {
  const c = new Campaign(7)
  c.act({ kind: '购买', index: 0, level: 1 }, 0)
  const f = play(c)
  f.submit(1, { kind: '建井', at: { x: 300, depth: 0 } })
  f.submit(2, { kind: '买车' })
  const original = structuredClone(c.auction!.reports)
  settle(c)
  expect(c.short).toBe(true)
  const old = c.revision
  action(c, '重试')
  expect(c.auction!.reports).toEqual(original)
  expect(c.auction!.balances[0]).toBe(280000)
  expect(() => c.act({ kind: '放弃' }, old)).toThrow()
  const next = play(c)
  expect(next.setup).toEqual(f.setup)
  for (let i = 0; i < 3; i++) next.submit(i, { kind: '买车' })
  settle(c)
  action(c, '放弃')
  expect(c.history.length).toBe(1)
  expect(clone(c).failed).toBe(true)
})
it('checks inclusive threshold and final-round exception', () => {
  for (const amount of [threshold - 1, threshold]) {
    const c = new Campaign(43)
    for (let i = 1; i <= totalRounds; i++) {
      const f = play(c)
      f.post('扫描', (i === totalRounds ? 5000 : i === 5 ? amount : rules.cash) - f.cash)
      settle(c)
      if (i === 5 && amount < threshold) {
        expect(c.short).toBe(true)
        break
      }
      if (i < totalRounds) action(c, '确认')
      else {
        expect(c.phase).toBe('终局')
        expect(c.balances[0]).toBe(5000)
        expect(() => action(c, '重试')).toThrow()
      }
    }
  }
})
it('charges rock once, clips hard layers and refunds the undrilled pipe', () => {
  function setup(revealed = false) {
    const f = new Field({ config: config(300000, [0, 1, 0, 0, 0, 0, 0, 1]) })
    f.layout.rocks = [{ x: 300, depth: 35, rx: 9, ry: revealed ? 6 : 5, revealed }]
    if (revealed) f.layout.bands = [{ x: 290, width: 20, depth: 29, height: 12 }]
    return f
  }
  const pipe = { kind: '铺管' as const, well: 0, version: 1, at: { x: 300, depth: 100 } }
  for (const accept of [true, false]) {
    const f = setup()
    f.submit(1, { kind: '建井', at: { x: 300, depth: 0 } })
    f.submit(2, pipe)
    f.advance(100)
    expect(f.wells[0].drill?.pending?.fee).toBe(8000)
    const g = setup()
    replay(g, f.step, f.actions)
    expect(g.exportState()).toEqual(f.exportState())
    expect(g.resolveRock(0, accept)).toBe('')
    expect(g.resolveRock(0, accept)).toBeTruthy()
    if (!accept) {
      expect(g.wells[0].path.at(-1)?.depth).toBeCloseTo(30)
      expect(g.cash).toBe(228000)
    } else {
      expect(g.cash).toBe(192000)
      g.advance(800)
      expect(g.wells[0].drill).toBeUndefined()
    }
  }
  const f = setup(true)
  f.submit(1, { kind: '建井', at: { x: 300, depth: 0 } })
  const q = f.quote({ ...pipe, at: { x: 300, depth: 60 } })
  expect(q.cost).toBe(33600)
  expect(q.seconds).toBeCloseTo(16)
})
it('shares upgraded flow, capacity, transfer timer and locked terms with forecasting', () => {
  const f = new Field({ m3: true, config: config(300000, [1, 1, 2, 2, 1, 2, 2, 0]) })
  f.submit(1, { kind: '建井', at: { x: 320, depth: 0 } })
  f.submit(2, { kind: '铺管', well: 0, version: 1, at: { x: 320, depth: 120 } })
  f.advance(354)
  expect(f.wells[0].oil).toBe(12000)
  f.submit(3, { kind: '买车' })
  while (f.wagons[0].phase !== '装载' && f.left) f.advance(1)
  f.advance(15)
  expect(f.wagons[0].cargo).toBe(0)
  f.advance(1)
  expect(f.wagons[0].cargo).toBe(60000)
  f.advance(160)
  expect(f.order?.rate).toBe(30)
  expect(bonus(f.order!)).toBe((f.order!.quantity * 30) / 1000)
  expect(forecast(f)).toBeGreaterThanOrEqual(f.order!.quantity)
  validateBalances(f)
})
it('rejects corrupt saves, stale writers, quota errors and unknown versions', () => {
  const data = new Map<string, string>([['oil.round', 'untouched']])
  let full = false
  const store = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (full) throw Error()
      data.set(k, v)
    },
  } as Storage
  const c = new Campaign(31)
  const s = new CampaignSaves(store)
  s.begin(c)
  s.write(c)
  const old = new CampaignSaves(store)
  old.begin(old.candidate!.campaign)
  const f = play(c)
  f.submit(1, { kind: '买车' })
  f.advance(25)
  const clock = { speed: 2 as const, seq: 1, remainder: 5 }
  expect(s.write(c, clock)).toBe(true)
  expect(old.write(old.candidate!.campaign)).toBe(false)
  const raw = data.get(key)!
  expect(new CampaignSaves(store).candidate!.campaign.field!.cash).toEqual(f.cash)
  full = true
  expect(s.write(c, clock)).toBe(false)
  expect(data.get(key)).toBe(raw)
  full = false
  const forged = JSON.parse(raw)
  forged.state.field.cash++
  data.set(key, JSON.stringify(forged))
  expect(new CampaignSaves(store).fromBackup).toBe(true)
  data.set(key, JSON.stringify({ ...forged, schema: 99 }))
  expect(new CampaignSaves(store).locked).toBe(true)
  data.set(key, 'bad')
  data.set(key + '.backup', 'bad')
  expect(new CampaignSaves(store).locked).toBe(true)
  expect(data.get('oil.round')).toBe('untouched')
})

it('100 seeded first regions replay with conserved cash and oil', () => {
  const stats = {
    fallback: 0,
    rent: 0,
    upgrades: 0,
    wins: 0,
    byDifficulty: [0, 0, 0],
    failures: Array(totalRounds).fill(0),
  }
  for (let seed = 0; seed < 100; seed++) {
    const c = new Campaign(seed)
    if (seed % 2 === 0) {
      c.act({ kind: '购买', index: 0, level: 1 }, 0)
      stats.upgrades++
    }
    for (let i = 1; i <= 5; i++) {
      const maps = parcels(seed, i)
      expect(new Set(maps.seeds.map((s) => JSON.stringify(generate(s)))).size).toBe(8)
      for (const s of maps.seeds) expect(checkLayout(generate(s))).toBeTruthy()
      const f = play(c, i === 1 && seed % 3 === 0)
      const a = c.auction!
      expect(f.cash).toBeGreaterThanOrEqual(200000)
      const lease = a.leases[0]!
      if (lease.index >= 4) stats.fallback++
      else stats.byDifficulty[a.reports[lease.index].difficulty]++
      stats.rent += lease.rent
      if (i === 5) {
        const p = [...f.deposits].sort((a, b) => b.oil - a.oil)[0]
        f.submit(1, { kind: '建井', at: { x: p.x, depth: 0 } })
        f.submit(2, { kind: '铺管', well: 0, version: 1, at: { x: p.x, depth: p.depth } })
        f.submit(3, { kind: '买车' })
        f.advance(f.duration)
      } else f.advance(10)
      validateBalances(f)
      settle(c)
      if (c.short) {
        stats.failures[i - 1]++
        action(c, '重试')
        play(c)
        settle(c)
      }
      if (c.short) {
        expect(i).toBe(5)
        action(c, '放弃')
      } else action(c, '确认')
    }
    if (!c.failed) expect(regionAt(c.round).name).toBe('荒漠盆地')
    expect(c.history.length).toBe(5)
    if (c.ranking.find(r => r.id === 0)!.rank === 1 && !c.failed) stats.wins++
    c.balances.forEach((v, id) =>
      expect(v).toBe(
        c.history.reduce((n, row) => n + row[id].profit, rules.cash) -
          (id ? 0 : c.purchases.reduce((n, p) => n + p.cost, 0)),
      ),
    )
    for (const row of c.history)
      for (const b of row)
        if (b.ai) {
          expect(b.ai.sold).toBeLessThanOrEqual(
            Math.min(b.ai.supply, b.ai.production, b.ai.transport),
          )
          expect(b.profit).toBe(b.ai.sold * b.ai.price - b.cost - b.rent)
        }
    expect(clone(c).history).toEqual(c.history)
  }
  console.log(stats)
}, 90000)

it('100 active campaigns with a full lease per operating round', () => {
  const stats = {
    total: 0,
    fallback: 0,
    rent: 0,
    upgrades: 0,
    wins: 0,
    byDifficulty: [0, 0, 0],
    failures: Array(totalRounds).fill(0),
  }
  for (let seed = 0; seed < 100; seed++) {
    const c = new Campaign(seed)
    if (seed % 2 === 0) {
      c.act({ kind: '购买', index: 3, level: 1 }, 0)
      stats.upgrades++
    }
    while (c.phase !== '终局') {
      const f = play(c, seed % 3 !== 0)
      const a = c.auction!,
        lease = a.leases[0]!
      stats.total++
      stats.rent += lease.rent
      if (lease.index >= 4) stats.fallback++
      else stats.byDifficulty[a.reports[lease.index].difficulty]++
      const pools = [...f.deposits].sort((a, b) => b.oil - a.oil)
      let seq = 0
      const drill = (p: (typeof pools)[number]) => {
        const well = f.wells.length
        expect(f.submit(++seq, { kind: '建井', at: { x: p.x, depth: 0 } })).toBe('')
        expect(
          f.submit(++seq, { kind: '铺管', well, version: 1, at: { x: p.x, depth: p.depth } }),
        ).toBe('')
      }
      drill(pools[0])
      expect(f.submit(++seq, { kind: '买车' })).toBe('')
      f.advance(2400)
      const p = pools[1]
      if (f.cash >= rules.rig + rules.pipe * p.depth * 2) {
        drill(p)
        if (f.cash >= rules.wagon) f.submit(++seq, { kind: '买车' })
      }
      f.advance(f.left)
      validateBalances(f)
      settle(c)
      if (c.round < totalRounds && c.round % 5 === 0 && !c.short) {
        const balances = c.pending.map(b => b.cash)
        const levels = [...c.levels]
        const round = c.round
        action(c, '确认')
        expect(c.balances).toEqual(balances)
        expect(c.levels).toEqual(levels)
        expect(c.round).toBe(round + 1)
        continue
      }
      if (c.short) {
        stats.failures[c.round - 1]++
        action(c, '放弃')
      } else if (c.round < totalRounds) action(c, '确认')
    }
    if (c.ranking.find(r => r.id === 0)!.rank === 1 && !c.failed) stats.wins++
    expect(clone(c).history).toEqual(c.history)
  }
  console.log('Active campaigns', stats)
}, 360000)

it('keeps auction decisions independent of unreported geology and protects prior attempts', () => {
  const c = new Campaign(13)
  const d = new Campaign(14)
  action(c, '参拍')
  action(d, '参拍')
  const reports = structuredClone(c.auction!.reports)
  d.auction!.reports.splice(0, 4, ...reports)
  play(c, true)
  play(d, true)
  expect(c.auction!.trace).toEqual(d.auction!.trace)
  expect(c.field!.setup.seed).not.toBe(d.field!.setup.seed)
  const stale = c.revision
  for (let i = 0; i < 5; i++) c.field!.submit(i, { kind: '买车' })
  settle(c)
  action(c, '重试')
  const data = new Map<string, string>()
  const store = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v)
    },
  } as Storage
  const s = new CampaignSaves(store)
  s.begin(c)
  s.write(c)
  const before = [...data]
  expect(s.write(c, undefined, stale)).toBe(false)
  expect([...data]).toEqual(before)
  expect(new CampaignSaves(store).candidate!.campaign.attempt).toBe(2)
})

it('载重科技同步扩容，新旧战役分别按建档规则恢复', () => {
  for (const version of [1, 2] as const) {
    const c = new Campaign(19, 'economy-test', version)
    c.act({ kind: '购买', index: 3, level: 1 }, 0)
    const f = play(c)
    const p = f.deposits[0]
    expect(f.submit(1, { kind: '建井', at: { x: p.x, depth: 0 } })).toBe('')
    expect(f.submit(2, { kind: '铺管', well: 0, version: 1, at: { x: p.x, depth: p.depth } })).toBe(
      '',
    )
    f.advance(1400)
    expect(f.wells[0].oil).toBe(version === 2 ? 100000 : 80000)
    const copy = clone(c).field!
    expect(copy.buffer).toBe(f.buffer)
    for (const id of [3, 4]) expect(copy.submit(id, { kind: '买车' })).toBe('')
    copy.advance(1)
    expect(copy.wells[0].reserved).toBe(version === 2 ? 100000 : 50000)
    validateBalances(copy)
    settle(c)
    expect(clone(c).pending).toEqual(c.pending)
  }
})
