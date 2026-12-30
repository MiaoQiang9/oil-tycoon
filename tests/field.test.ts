import { expect, it } from 'vitest'
import { contact, Field, rules } from '../src/sim/field'
import { GameClock, type Speed } from '../src/runtime/GameClock'
import { FieldController } from '../src/runtime/FieldController'

const rig = (x = 320) => ({ kind: '建井', at: { x, depth: 2 } }) as const
const pipe = (x = 320, depth = 150, well = 0, version = 1) =>
  ({ kind: '铺管', well, version, at: { x, depth } }) as const
const wagon = { kind: '买车' } as const

function start() {
  const f = new Field({ legacy: true, duration: 15000 })
  expect(f.submit(1, rig())).toBe('')
  expect(f.submit(2, pipe())).toBe('')
  return f
}

it('拒绝非法井位、占用、重放及透支', () => {
  const f = new Field({ legacy: true, duration: 15000 })
  expect(f.submit(1, rig(60))).toMatch(/交易站/)
  expect(f.submit(1, { kind: '建井', at: { x: 320, depth: 20 } })).toMatch(/地表/)
  f.submit(1, rig())
  expect(f.wells[0].path).toEqual([{ x: 320, depth: 0 }])
  expect(f.submit(2, rig(359))).toMatch(/间距/)
  f.submit(2, wagon)
  f.submit(2, wagon)
  expect(f.wagons.length).toBe(1)
  expect(f.cash).toBe(215000)
  f.cash = 20000
  expect(f.submit(3, wagon)).toContain('$50')
  expect(f.submit(4, pipe(320, 100))).toContain('$200')
  expect(f.ledger.length).toBe(2)
})

it('报价和边界、取消、资金不足保留预览', () => {
  const c = new FieldController(() => {})
  c.choose('建井')
  c.move({ x: 320, depth: 0 })
  c.cancel()
  expect(c.field.wells).toHaveLength(0)
  c.choose('建井')
  c.down({ x: 320, depth: 2 })
  expect(c.field.wells).toHaveLength(1)
  for (const cmd of [
    pipe(320, 0),
    pipe(320, 0.5),
    pipe(320, 181),
    pipe(641),
    pipe(-1),
    pipe(320, 20, 3),
  ]) {
    expect(c.field.quote(cmd).error).toBeTruthy()
  }
  c.field.cash = 20000
  c.down({ x: 320, depth: 0 })
  c.up({ x: 320, depth: 100 })
  expect(c.preview).toBeDefined()
  expect(c.snapshot().hint).toContain('$200')
})

it('切线、穿透、钻空与斜线退款', () => {
  expect(contact({ x: 380, depth: 0 }, { x: 380, depth: 150 })).toBeCloseTo(120)
  expect(contact({ x: 320, depth: 0 }, { x: 320, depth: 150 })).toBeCloseTo(100)
  const f = new Field({ legacy: true, duration: 15000 })
  f.submit(1, rig(400))
  f.submit(2, pipe(400, 80))
  expect(f.submit(3, pipe())).toBeTruthy()
  f.advance(320)
  expect(f.cash).toBe(208000)
  expect(f.wells[0].connected).toBe(false)
  expect(f.submit(3, pipe())).toBeTruthy()
  expect(f.submit(4, pipe(320, 120, 0, f.wells[0].path.length))).toBe('')
  f.advance(400)
  const dist = Math.hypot(80, 40) * (1 - 1 / Math.hypot(80 / 60, 40 / 20))
  expect(f.cash).toBe(208000 - Math.round(dist * 400))
  expect(f.wells[0].connected).toBe(true)
  expect(f.submit(5, pipe(330, 170, 0, f.wells[0].path.length))).toBeTruthy()
})

it('按步命中、满井、预留、装卸与首单收款', () => {
  const f = start(),
    w = f.wells[0]
  expect(f.cash).toBe(180000)
  f.advance(399)
  expect(w.drill?.progress).toBe(99.75)
  f.advance(1)
  expect(f.cash).toBe(200000)
  expect(w.oil).toBe(0)
  f.advance(220)
  expect(w.oil).toBe(80000)
  expect(w.flow).toBe(0)
  expect(f.remaining).toBe(2920000)
  f.submit(3, wagon)
  expect(f.cash).toBe(175000)
  f.advance(1 + 130 + 19)
  expect([w.oil, w.reserved]).toEqual([80000, 40000])
  f.advance(1)
  expect([w.oil, w.reserved]).toEqual([40000, 0])
  f.advance(1)
  expect(w.oil).toBe(40400)
  f.advance(129 + 19)
  expect(f.cash).toBe(175000)
  f.advance(1)
  expect(f.cash).toBe(181000)
  expect(f.sold).toBe(40000)
  f.advance(1)
  expect(f.wagons[0].phase).toBe('取货')
  expect(f.ledger.map((e) => e.amount)).toEqual([-60000, -60000, 20000, -25000, 6000])
})

it('并发取货按库存优先且预留不重复', () => {
  const f = new Field({ legacy: true, duration: 15000 })
  f.submit(1, rig())
  f.submit(2, rig(380))
  f.wells[0].oil = 40000
  f.wells[1].oil = 60000
  for (const w of f.wells) w.links[0].deposit = 0
  for (let i = 3; i <= 5; i++) f.submit(i, wagon)
  f.advance(1)
  expect(f.wagons.map((v) => v.well)).toEqual([1, 0, -1])
  expect(f.wells.map((w) => w.reserved)).toEqual([40000, 40000])
})

it('共享尾量、7 桶尾货及累计舍入', () => {
  const f = new Field({ legacy: true, duration: 15000 })
  for (let i = 0; i < 2; i++) {
    f.submit(i, rig(300 + i * 40))
    f.wells[i].connected = true
    f.wells[i].links[0].deposit = 0
  }
  f.deposits[0].oil = 500
  f.advance(1)
  expect(f.wells.map((w) => w.oil)).toEqual([250, 250])
  f.wells[0].oil = 7000
  f.submit(3, wagon)
  f.advance(300)
  expect(f.revenue).toBe(1050)
  f.advance(400)
  expect(f.revenue).toBe(1088)
  f.wells[1].oil = 250
  f.advance(400)
  expect(f.revenue).toBe(1125)
})

it('多井多车每一步油量、资金守恒直到售罄', () => {
  const f = new Field({ legacy: true, duration: 15000 })
  for (let i = 0; i < 2; i++) {
    const x = 300 + i * 40
    f.submit(i, rig(x))
    f.submit(i + 2, pipe(x, 110, i))
  }
  for (let i = 4; i < 7; i++) f.submit(i, wagon)
  for (let i = 0; i < 15000 && f.sold < rules.oil; i++) {
    f.advance(1)
    const stock = f.wells.reduce((a, w) => a + w.oil, 0)
    const cargo = f.wagons.reduce((a, v) => a + v.cargo, 0)
    if (
      f.remaining + f.sold + stock + cargo !== rules.oil ||
      f.remaining < 0 ||
      f.wells.some((w) => w.reserved < 0 || w.oil < w.reserved || w.oil > rules.buffer) ||
      f.cash !== f.ledger.reduce((a, e) => a + e.amount, rules.cash)
    )
      throw Error('守恒失败 ' + i)
  }
  expect(f.sold).toBe(rules.oil)
  expect(f.revenue).toBe(450000)
})

it('相同指令在不同帧率、倍率和后台恢复后结果相同', () => {
  function run(speed: Speed, delta: number) {
    const f = start(),
      clock = new GameClock()
    clock.setSpeed(speed)
    const play = (ms: number) => {
      for (let t = 0; t < ms / speed; t += delta) f.advance(clock.advance(delta))
    }
    play(30000)
    clock.hide()
    f.submit(3, wagon)
    f.advance(clock.advance(30000))
    clock.toggle()
    play(16000)
    return f
  }
  const normal = run(1, 25)
  expect(normal.cash).toBe(181000)
  expect(run(2, 100)).toEqual(normal)
})
