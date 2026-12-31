import { it, expect } from 'vitest'
import { Field, rules, type Command } from '../src/sim/field'
import { generate, checkLayout, parseSeed, layers, weighted } from '../src/sim/geology'
import { eta } from '../src/sim/transport'
import { forecast, order } from '../src/sim/rail'
import { restore, keys, Saves, validateBalances } from '../src/runtime/Saves'

const setup = { m3: true, random: false, seed: 731 }
const send = (f: Field, cmd: Command) => expect(f.submit(f.actions.length + 1, cmd)).toBe('')
const build = (f: Field, x = 320, depth = 150) => {
  send(f, { kind: '建井', at: { x, depth: 0 } })
  send(f, { kind: '铺管', at: { x, depth }, well: f.wells.length - 1, version: 1 })
}
function memory() {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v)
    },
  }
}
function checkpoint(f: Field) {
  const storage = memory(),
    s = new Saves(storage)
  s.begin('test')
  expect(s.write('test', f, f.actions.length, 2, 21, false)).toBe(true)
  const r = restore(storage.getItem(keys.main)!)
  expect(r.record.remainder).toBe(21)
  expect(JSON.stringify(r.field.exportState())).toBe(JSON.stringify(f.exportState()))
  return r.field
}

it('100 seeds × 2 layouts, 4 strategies × 8400 ticks', () => {
  const layouts = new Set<string>(),
    costs: number[] = [],
    profits: number[][] = [[], [], [], []]
  let fallback = 0
  for (let seed = 0; seed < 100; seed++) {
    const map = generate(seed)
    expect(generate(seed)).toEqual(map)
    layouts.add(JSON.stringify(map))
    const first = checkLayout(map)
    expect(first, 'seed ' + seed).not.toBeNull()
    costs.push(first!)
    if (map.fallback) {
      fallback++
      console.log('保底种子', seed)
    }
    for (let strategy = 0; strategy < 4; strategy++) {
      const f = new Field({ random: true, m3: true, seed, economy: 2 })
      const [p, q] = [...f.deposits].sort((a, b) => b.oil - a.oil)
      send(f, { kind: '扫描', at: { x: p.x, depth: p.depth } })
      build(f, p.x, p.depth)
      if (strategy === 1) send(f, { kind: '建罐', at: { x: p.x < 340 ? 480 : 160, depth: 0 } })
      if (strategy === 2) build(f, q.x, q.depth)
      for (let n = 0; n < (strategy === 3 ? 1 : 3) && f.cash >= rules.wagon; n++) {
        send(f, { kind: '买车' })
        if (strategy === 1) f.route(n, '自动', 0, 150)
      }
      f.advance(8400)
      validateBalances(f)
      profits[strategy].push(f.result!.profit / 100)
    }
  }
  // Storage should pay for itself on some price paths without dominating direct sales.
  const storageWins = profits[1].filter((value, i) => value > profits[0][i]).length
  expect(storageWins).toBeGreaterThanOrEqual(20)
  expect(storageWins).toBeLessThanOrEqual(80)
  expect(profits[3].filter((profit) => profit >= 0).length).toBeGreaterThanOrEqual(45)
  expect(layouts.size).toBeGreaterThan(90)
  expect(checkLayout(generate(1, 0))).toBeTruthy()
  console.log(
    '自动优于三车直售',
    storageWins,
    '地图',
    layouts.size,
    '保底',
    fallback,
    '预算分',
    Math.min(...costs),
    Math.max(...costs),
    '三车直售、自动储运、双井扩产、单车直售利润 P10/P50/P90',
    profits.map((a) => {
      a.sort((x, y) => x - y)
      return [a[9], a[49], a[89]]
    }),
  )
}, 120000)

it('seed validation, seed streams and public ground quote', () => {
  for (const s of ['-1', '1.2', 'abc', '4294967296', '']) expect(() => parseSeed(s)).toThrow()
  expect(parseSeed('0')).toBe(0)
  const f = new Field(setup)
  expect(f.quote({ kind: '建井', at: { x: 581, depth: 0 } }).error).toBeTruthy()
  expect(f.quote({ kind: '建罐', at: { x: 580, depth: 0 } }).error).toBe('')
  f.layout.bands = [{ x: 110, depth: 40, width: 70, height: 20 }]
  send(f, { kind: '建井', at: { x: 150, depth: 0 } })
  const cmd: Command = { kind: '铺管', well: 0, version: 1, at: { x: 150, depth: 100 } }
  const before = f.quote(cmd)
  f.layout.rocks.push({ x: 150, depth: 80, rx: 12, ry: 10, revealed: false })
  expect(f.quote(cmd)).toEqual(before)
  expect(before.cost).toBe(48000)
  send(f, cmd)
  f.advance(359)
  expect(f.wells[0].drill?.progress).toBeCloseTo(69.75)
  f.advance(1)
  expect(f.ledger.at(-1)?.amount).toBe(12000)
  expect(f.layout.rocks[0].revealed).toBe(true)
  const version = f.wells[0].path.length
  expect(f.quote({ ...cmd, version }).error).toBeTruthy()
  expect(f.quote({ ...cmd, version, at: { x: 180, depth: 70.01 } }).error).toBeTruthy()
  // A non-vertical contact can depart downwards along the exterior.
  const g = new Field(setup)
  g.layout.rocks.push({ x: 160, depth: 80, rx: 12, ry: 10, revealed: false })
  build(g, 150, 120)
  g.advance(480)
  expect(
    g.quote({ ...cmd, version: g.wells[0].path.length, at: { x: 100, depth: 85 } }).error,
  ).toBe('')
})
it('mid-hard-layer save and repeated same seed recovery', () => {
  for (let seed = 0; seed < 100; seed++) {
    const f = new Field({ ...setup, random: true, seed })
    const p = f.deposits.find((d) =>
      f.layout.bands.some(
        (b) => d.x >= b.x && d.x <= b.x + b.width && d.depth - d.ry > b.depth + 3,
      ),
    )
    if (!p) continue
    const b = f.layout.bands.find(
      (b) => p.x >= b.x && p.x <= b.x + b.width && p.depth - p.ry > b.depth + 3,
    )!
    build(f, p.x, p.depth)
    f.advance(b.depth * 4 + 8)
    const g = checkpoint(f)
    g.advance(1200)
    f.advance(1200)
    expect(g.exportState()).toEqual(f.exportState())
    return
  }
  throw Error('missing layered sample')
})
function contracted() {
  const f = new Field(setup)
  build(f)
  send(f, { kind: '买车' })
  f.advance(800)
  expect(f.order?.status).toBe('报价')
  const json = JSON.stringify(f.exportState())
  expect(forecast(f)).toBeGreaterThanOrEqual(50000)
  expect(JSON.stringify(f.exportState())).toBe(json)
  const id = f.order!.id
  expect(f.decide(id, true)).toBe('')
  expect(f.decide(id, true)).toBeTruthy()
  expect(f.route(0, '履约', 0, 150)).toBe('')
  return f
}
it('contract source reservation, partial payments and refresh before unloading', () => {
  const original = contracted()
  let f = checkpoint(original)
  let beforeDelivery = false
  for (let i = 0; i < 1805; i++) {
    const v = f.wagons[0]
    if (
      (v.phase === '装载' && v.timer === 500) ||
      (v.phase === '送油' && v.x === 400) ||
      (v.phase === '卸载' && v.timer === 50)
    ) {
      if (v.phase === '卸载') beforeDelivery = true
      f = checkpoint(f)
    }
    f.advance(1)
    original.advance(1)
    validateBalances(f)
  }
  expect(beforeDelivery).toBe(true)
  expect(f.closed[0].status).toBe('已完成')
  expect(f.exportState()).toEqual(original.exportState())
  expect(checkpoint(f).finish()).toEqual(original.finish())
})
it('deadline releases reserved loads and reroutes loaded wagons at spot', () => {
  const f = contracted()
  f.advance(1)
  f.order!.deadline = f.step + 1
  f.advance(1)
  expect(f.wells[0].reserved).toBe(0)
  expect(f.wagons[0].phase).toBe('等待')
  expect(f.closed[0].adjustment).toBeLessThan(0)
  const g = contracted()
  g.advance(151)
  expect(g.wagons[0].cargo).toBe(40000)
  g.order!.deadline = g.step + 1
  g.advance(1)
  expect(g.wagons[0].contract).toBeUndefined()
  g.advance(200)
  expect(g.ledger.at(-1)?.reason).toBe('售油')
  validateBalances(g)
})
it('rail 500 barrel fixture, penalty and simultaneous end', () => {
  for (const amount of [500000, 440000]) {
    const f = new Field({ ...setup, duration: 13 })
    send(f, { kind: '买车' })
    const o = order(1, 0, 625000, 165)
    o.status = '执行中'
    o.deadline = 13
    f.order = o
    for (let i = 0; i < 13; i++) {
      const cargo = Math.min(amount - o.delivered, 40000)
      if (cargo) {
        f.deposits[0].oil -= cargo
        Object.assign(f.wagons[0], { phase: '卸载', contract: 1, timer: 50, cargo })
        o.reserved = cargo
      }
      f.advance(1)
    }
    expect(f.finish().cash).toBe(275000 + (amount === 500000 ? 92500 : 70200))
    expect(f.closed.length).toBe(1)
    validateBalances(f)
  }
})
it('decline, timeout, no fleet, reassessment and early withdrawal', () => {
  const f = new Field(setup)
  expect(forecast(f)).toBe(0)
  build(f)
  send(f, { kind: '买车' })
  f.advance(800)
  const id = f.order!.id
  f.advance(600)
  expect(f.decide(id, true)).toBeTruthy()
  if (f.order) expect(f.decide(f.order.id, false)).toBe('')
  const g = contracted()
  expect(g.finish().costs.违约金).toBeGreaterThan(0)
  expect(g.closed).toHaveLength(1)
})
it('restore damage, backup, unknown version and write conflicts', () => {
  const storage = memory(),
    f = contracted(),
    s = new Saves(storage)
  s.begin('a')
  const write = (id = 'a') => s.write(id, f, f.actions.length, 1, 0, false)
  expect(write()).toBe(true)
  f.advance(15)
  expect(write()).toBe(true)
  const ok = storage.getItem(keys.main)!
  for (const mutate of [
    (x: Field) => (x.wells[0].oil = -1),
    (x: Field) => (x.wells[0].links[0].parent = 1),
    (x: Field) => (x.order!.reserved = 99),
  ]) {
    const record = JSON.parse(ok)
    mutate(record.state)
    expect(() => restore(JSON.stringify(record))).toThrow()
  }
  storage.setItem(keys.main, '{')
  const recovered = new Saves(storage)
  expect(recovered.backup).toBe(true)
  expect(recovered.candidate?.field.step).toBe(800)
  expect(write()).toBe(false)
  storage.setItem(keys.main, JSON.stringify({ ...JSON.parse(ok), schemaVersion: 3 }))
  expect(new Saves(storage).locked).toBe(true)
  storage.setItem(keys.main, ok)
  const other = new Saves(storage)
  other.begin('b')
  expect(other.write('a', f, 10, 1, 0, false)).toBe(false)
  storage.setItem = () => {
    throw Error('quota')
  }
  expect(other.write('b', f, 10, 1, 0, false)).toBe(false)
  expect(storage.getItem(keys.main)).toBe(ok)
  expect(new Saves(null).locked).toBe(true)
})
it('报价被拒绝或运力不足时不占用库存，不扣费', () => {
  const f = new Field(setup)
  build(f)
  send(f, { kind: '买车' })
  f.advance(800)
  const o = f.order!
  const before = f.cash
  expect(f.decide(o.id, false)).toBe('')
  expect(f.order).toBeNull()
  expect(f.cash).toBe(before)
  f.advance(600)
  expect(f.order?.status).toBe('报价')
  const next = f.order!
  f.wagons.length = 0
  expect(f.decide(next.id, true)).toContain('运力不足')
  expect(next.status).toBe('报价')
})
it('隐藏岩体与切线、向外绕钻不重复扣款', () => {
  const f = new Field(setup)
  f.layout.rocks.push({ x: 170, depth: 80, rx: 20, ry: 10, revealed: false })
  build(f, 150, 120)
  f.advance(320)
  expect(f.wells[0].blockedByRock).toBe(true)
  const cmd: Command = {
    kind: '铺管',
    at: { x: 120, depth: 110 },
    well: 0,
    version: f.wells[0].path.length,
  }
  send(f, cmd)
  f.advance(200)
  expect(f.wells[0].blockedByRock).toBe(false)
})
it('读档后合同到期前后与不间断运行相同', () => {
  const original = contracted()
  original.route(0, '直售', 0, 150)
  original.advance(1799)
  const restored = checkpoint(original)
  restored.advance(1)
  original.advance(1)
  expect(original.closed[0].status).toBe('已违约')
  const end = checkpoint(restored)
  original.advance(8400)
  end.advance(8400)
  expect(end.finish()).toEqual(original.finish())
  expect(end.ledger).toEqual(original.ledger)
})

it('旧局保留旧价格，新局按新价格扣款且在途存档可重放', () => {
  for (const modern of [false, true]) {
    const f = new Field(modern ? { ...setup, economy: 2 } : setup)
    send(f, { kind: '扫描', at: { x: 320, depth: 120 } })
    send(f, { kind: '建罐', at: { x: 220, depth: 0 } })
    expect(f.cash).toBe(modern ? 282000 : 255000)
    build(f)
    send(f, { kind: '买车' })
    f.advance(540)
    expect(f.wagons[0].phase).toBe('取货')
    const copy = checkpoint(f)
    const arrival = eta(f, f.wagons[0])!
    copy.advance(900)
    f.advance(arrival - 1)
    expect(f.sold).toBe(0)
    f.advance(1)
    expect(f.sold).toBe(40000)
    f.advance(900 - arrival)
    expect(copy.exportState()).toEqual(f.exportState())
  }
})

it('有罐的自动车从最后 60 秒开始清仓，手动入罐与旧局仍遵守原调度', () => {
  for (const [modern, mode, left, sell] of [
    [true, '自动', 1201, false],
    [true, '自动', 1200, true],
    [true, '入罐', 1200, false],
    [false, '自动', 1200, false],
  ] as const) {
    const f = new Field(modern ? { ...setup, economy: 2 } : setup)
    build(f)
    send(f, { kind: '建罐', at: { x: 220, depth: 0 } })
    f.advance(f.duration - left - 1)
    send(f, { kind: '买车' })
    expect(f.route(0, mode, 0, 240)).toBe('')
    f.market.price = 60
    f.advance(1)
    expect(f.wagons[0].destination).toBe(sell ? -1 : 0)
    validateBalances(f)
  }
})

it('fragmented strata charge only the clipped length, including angled cuts and gaps', () => {
  const diamond = (x: number) => [
    { x: x - 5, depth: 10 },
    { x, depth: 5 },
    { x: x + 5, depth: 10 },
    { x, depth: 15 },
  ]
  const band = { x: 5, depth: 5, width: 25, height: 10, pieces: [diamond(10), diamond(25)] }
  const vertical = (x: number) => layers({ x, depth: 0 }, { x, depth: 20 }, [band])
  expect(vertical(17)).toEqual([])
  expect(vertical(15)).toEqual([])
  expect(vertical(12)).toEqual([{ start: 7, end: 13 }])
  const spans = layers({ x: 0, depth: 10 }, { x: 40, depth: 10 }, [band])
  expect(spans).toEqual([
    { start: 5, end: 15 },
    { start: 20, end: 30 },
  ])
  expect(weighted(40, spans)).toBe(60)
  const diagonal = layers({ x: 0, depth: 0 }, { x: 20, depth: 20 }, [band])
  expect(diagonal[0].end - diagonal[0].start).toBeCloseTo(5 * Math.SQRT2)
})

it('new fields have stable, separated outcrops and older fields retain their beds', () => {
  for (let seed = 0; seed < 100; seed++) {
    const config = { ...setup, seed, random: true }
    const original = new Field(config).layout
    const field = new Field({ ...config, strata: true })
    expect(field.layout).toEqual(new Field(field.setup).layout)
    expect(original.bands.every((b) => !b.pieces)).toBe(true)
    for (const b of field.layout.bands) {
      let right = b.x
      for (const piece of b.pieces!) {
        expect(Math.min(...piece.map((p) => p.x))).toBeGreaterThanOrEqual(right)
        expect(piece.every((p) => p.depth >= 0 && p.depth <= rules.depth)).toBe(true)
        right = Math.max(...piece.map((p) => p.x))
      }
    }
  }
})
