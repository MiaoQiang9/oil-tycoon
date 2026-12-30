import { describe, it, expect } from 'vitest'
import { Field, rules, Market, addsArea, type Command, type Setup } from '../src/sim/field'
import { eta } from '../src/sim/transport'

const scan: Command = { kind: '扫描', at: { x: 320, depth: 120 } }
const rig: Command = { kind: '建井', at: { x: 320, depth: 0 } }
const tank: Command = { kind: '建罐', at: { x: 400, depth: 0 } }
const buy: Command = { kind: '买车' }
function send(f: Field, cmd: Command) {
  expect(f.submit(f.ledger.length + 1, cmd)).toBe('')
}
function drill(f: Field, node = 0, x = 320, depth = 150) {
  send(f, { kind: '铺管', node, at: { x, depth }, well: 0, version: f.wells[0].path.length })
}
function ready(setup: Setup = {}) {
  const f = new Field(setup)
  send(f, scan)
  send(f, rig)
  drill(f)
  f.advance(600)
  return f
}

function invariant(f: Field) {
  const sites = [...f.wells, ...f.tanks]
  const oil =
    sites.reduce((s, w) => s + w.oil, 0) +
    f.remaining +
    f.sold +
    f.wagons.reduce((s, v) => s + v.cargo, 0)
  const cash = f.ledger.reduce((s, e) => s + e.amount, rules.cash)
  const locked = sites.reduce((s, w) => s + w.reserved, 0)
  const jobs = f.wagons.reduce((s, v) => s + v.reserved, 0)
  const arrivals = f.tanks.reduce((s, t) => s + t.incoming, 0)
  const delivery = f.wagons
    .filter((v) => v.destination >= 0)
    .reduce((s, v) => s + v.reserved + v.cargo, 0)
  if (
    oil !== rules.oil ||
    cash !== f.cash ||
    locked !== jobs ||
    arrivals !== delivery ||
    sites.some((w) => w.reserved < 0 || w.oil < w.reserved) ||
    f.wells.some((w) => w.oil > rules.buffer) ||
    f.tanks.some((t) => t.incoming < 0 || t.oil + t.incoming > rules.tankSize) ||
    f.deposits.some((d) => d.oil < 0)
  )
    throw Error('守恒失败 ' + f.step)
}

describe('勘探和生产', () => {
  it('扫描只记一次，重叠、裁剪与余额校验', () => {
    const f = new Field()
    send(f, scan)
    expect(f.deposits.every((d) => !d.revealed)).toBe(true)
    expect(f.submit(2, scan)).toMatch(/探明/)
    send(f, { kind: '扫描', at: { x: 330, depth: 120 } })
    send(f, { kind: '扫描', at: { x: 0, depth: 180 } })
    expect(f.cash).toBe(270000)
    expect(addsArea({ x: 0, depth: 180 }, f.scans)).toBe(false)
    expect(f.quote({ kind: '扫描', at: { x: 10, depth: 190 } }).error).toBeTruthy()
    f.cash = 0
    expect(f.submit(4, { kind: '扫描', at: { x: 560, depth: 100 } })).toMatch(/资金/)
    expect(f.scans.length).toBe(3)
  })
  it('盲钻只在首次触及时揭示，拒绝重叠和回接', () => {
    const f = new Field()
    send(f, rig)
    drill(f)
    f.advance(399)
    expect(f.deposits[0].revealed).toBe(false)
    f.advance(1)
    expect(f.deposits.map((d) => d.revealed)).toEqual([true, false, false])
    for (const [node, x, depth] of [
      [0, 320, 110],
      [2, 320, 20],
      [5, 400, 120],
      [2, 320, 60],
    ]) {
      expect(f.quote({ kind: '铺管', well: 0, version: 6, node, at: { x, depth } }).error).toBeTruthy()
    }
    send(f, { kind: '建井', at: { x: 380, depth: 0 } })
    expect(
      f.quote({ kind: '铺管', well: 1, version: 1, node: 0, at: { x: 260, depth: 90 } }).error,
    ).toBe('')
    expect(
      f.quote({ kind: '铺管', well: 1, version: 1, node: 0, at: { x: 320, depth: 40 } }).error,
    ).toBeTruthy()
  })
  it('施工保留旧支路，分支共享主管，枯竭后恢复单路', () => {
    const f = ready()
    const w = f.wells[0]
    drill(f, 2, 210, 95)
    w.oil = 0
    f.advance(1)
    expect(w.flow).toBe(8000)
    f.advance(500)
    w.oil = 0
    f.advance(1)
    expect(w.links.filter((l) => l.deposit >= 0).map((l) => l.flow)).toEqual([200, 200])
    expect(w.links[1].flow).toBe(400)
    f.deposits[0].oil = 0
    f.advance(1)
    expect(w.links.at(-1)?.flow).toBe(400)
  })
})

describe('报价、调度与守恒', () => {
  it('同种子同序列，只有每 100 步采样，边界和窗口正确', () => {
    const a = new Field(),
      b = new Field()
    send(a, scan)
    send(a, buy)
    a.advance(99)
    expect(a.market.history).toEqual([150])
    a.advance(1)
    b.advance(100)
    expect(a.market.history.length).toBe(2)
    for (let i = 0; i < 80; i++) {
      a.advance(100)
      b.advance(100)
      expect(a.market.history).toEqual(b.market.history)
    }
    expect(a.market.history).toHaveLength(13)
    const m = new Market({ prices: [-1, 300] })
    m.update(100)
    m.update(200)
    expect(m.history).toEqual([150, 60, 240])
  })
  it('按历史成交额结算，跨价格保留不足一分的尾数', () => {
    const f = new Field()
    f.sell(0, 250)
    f.sell(0, 250)
    expect(f.revenue).toBe(75)
    f.market.price = 200
    f.sell(1, 40000)
    expect(f.revenue).toBe(8075)
  })
  it('完整首单与择时储存账单', () => {
    const f = ready({ prices: [...Array(9).fill(180), ...Array(10).fill(200)] })
    send(f, buy)
    expect(f.cash).toBe(165000)
    f.advance(301)
    expect(f.cash).toBe(172200)
    send(f, tank)
    f.route(0, '入罐', 0, 150)
    f.advance(211)
    expect(f.cash).toBe(137200)
    expect(f.tanks[0].oil).toBe(40000)
    f.route(0, '出罐', 0, 150)
    f.advance(212)
    invariant(f)
    expect(f.finish()).toMatchObject({ cash: 145200, revenue: 15200, profit: -154800, sold: 80000 })
  })
  it('罐容、并发预留、在途改派和手动覆盖', () => {
    const f = ready()
    expect(f.quote({ kind: '建罐', at: { x: 350, depth: 0 } }).error).toMatch(/间距/)
    send(f, buy)
    send(f, buy)
    expect(f.route(0, '入罐', 0, 150)).toMatch(/建罐/)
    send(f, tank)
    f.tanks[0].oil = 360000
    for (const id of [0, 1]) f.route(id, '自动', 0, 240)
    f.advance(1)
    expect(f.tanks[0].incoming).toBe(40000)
    expect(f.wells[0].reserved).toBe(40000)
    expect(f.wagons[1].reason).toMatch(/满/)
    f.route(0, '直售', 0, 240)
    f.advance(210)
    expect(f.tanks[0].oil).toBe(400000)
    expect(f.revenue).toBe(0)
    f.advance(1)
    expect(f.wagons[0].destination).toBe(-1)
  })
  it('等于最低价先出罐，不能重复领取', () => {
    const f = ready()
    send(f, tank)
    f.tanks[0].oil = 40000
    for (let i = 0; i < 2; i++) {
      send(f, buy)
      f.route(i, '自动', 0, f.market.price)
    }
    f.advance(1)
    expect(f.wagons.map((v) => v.sourceTank)).toEqual([0, -1])
    expect(f.tanks[0].reserved).toBe(40000)
  })
  it('全租期逐步核账，跨帧冻结后拒绝改派和扣款', () => {
    const f = new Field()
    send(f, scan)
    send(f, rig)
    drill(f)
    send(f, tank)
    for (let i = 0; i < 3; i++) send(f, buy)
    f.route(0, '自动', 0, 160)
    f.route(1, '入罐', 0, 150)
    f.route(2, '出罐', 0, 150)
    for (let i = 0; i < 8400; i++) {
      if (i === 401) drill(f, 2, 210, 95)
      f.advance(1)
      invariant(f)
    }
    expect(f.sold).toBeGreaterThan(0)
    const result = f.result
    f.advance(500)
    expect(f.finish()).toBe(result)
    expect(f.step).toBe(8400)
    expect(f.submit(300, buy)).toMatch(/结束/)
    expect(f.route(0, '自动', 0, 60)).toBeTruthy()
  })
})
describe('截止与重试', () => {
  it('末步报价先于交付，仅完成卸载的车入账', () => {
    const f = ready({ duration: 700, prices: [150, 150, 150, 150, 150, 150, 200] })
    for (const timer of [50, 100]) {
      send(f, buy)
      Object.assign(f.wagons.at(-1)!, { phase: '卸载', cargo: 40000, well: 0, timer })
    }
    f.wells[0].oil = 0
    f.step = 699
    expect(f.wagons.map((v) => eta(f, v))).toEqual([1, 2])
    f.advance(20)
    invariant(f)
    expect(f.result).toMatchObject({ sold: 40000, cargo: 40000, revenue: 8000, step: 700 })
    expect(f.ledger.at(-1)).toMatchObject({ vehicle: 0, step: 700, price: 200, volume: 40000 })
  })
  it('提前撤场不退未完工管费，资金枯竭提示', () => {
    const f = new Field()
    send(f, rig)
    drill(f)
    expect(f.finish().cash).toBe(180000)
    const b = new Field()
    for (let i = 0; i < 12; i++) send(b, buy)
    expect(b.blocked).toBe(true)
    expect(b.result).toBeNull()
  })
  it('最后 30 秒允许尾货', () => {
    const f = ready()
    f.wells[0].oil = 7000
    send(f, buy)
    f.step = 7798
    f.advance(1)
    expect(f.wagons[0].phase).toBe('等待')
    f.advance(1)
    expect(f.wagons[0].reserved).toBe(7800)
  })
})
