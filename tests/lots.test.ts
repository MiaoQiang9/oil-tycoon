import { expect, it } from 'vitest'
import { LotAuction, parcels } from '../src/sim/auction'
import { Campaign, recover } from '../src/sim/campaign'

const reports = [0, 1, 2, 3].map((i) => ({
  name: String(i),
  low: i ? 1400 : 2400,
  high: i ? 1900 : 2900,
  difficulty: i ? 2 : 0,
  stars: i ? 1 : 5,
  start: 50000,
}))

it('空地 500，抢地 600，被抢者可出 700 抢回，也可以换地，成交仅扣一次', () => {
  const a = new LotAuction(reports, 3, [300000, 0, 0, 300000])
  expect(a.automatic).toBe(0)
  a.choose(3, 0)
  expect(a.turn).toBe(0)
  a.choose(0, 0)
  expect(a.claims[0]).toEqual({ owner: 0, price: 60000 })
  expect(() => a.choose(0, 2)).toThrow()
  expect(() => a.choose(3, 1)).toThrow()
  a.choose(3, a.automatic)
  expect(a.claims[0]).toEqual({ owner: 3, price: 70000 })
  expect(a.balances[0]).toBe(300000)
  a.choose(0, 2)
  expect(a.done).toBe(true)
  expect(a.leases[0]?.index).toBe(2)
  expect(a.balances).toEqual([250000, 0, 0, 230000])
  expect(() => a.choose(0, 0)).toThrow()
})

it('超过预算不能回抢，预算不足分配保底地，停业公司跳过', () => {
  const a = new LotAuction(reports, 3, [250000, 210000, 0, 300000])
  a.choose(3, 0)
  expect(() => a.choose(0, 0)).toThrow()
  expect(() => a.choose(0, 5)).toThrow()
  a.choose(0, 1)
  expect(a.done).toBe(true)
  expect(a.leases[1]?.rent).toBe(10000)
  expect(a.leases[2]).toBeNull()
  expect(a.balances[0]).toBe(200000)
})

it('100 个种子途中读档、选地成交保持账目一致', () => {
  for (let seed = 0; seed < 100; seed++) {
    const c = new Campaign(seed)
    c.act({ kind: '自由选地' }, 0)
    const a = c.auction as LotAuction
    expect(a.reports).toEqual(parcels(seed, 1).reports)
    for (const [i, lot] of a.reports.entries()) {
      expect(a.priceFor(i)).toBe([50000, 40000, 30000][lot.difficulty])
    }
    while (!a.done) {
      const id = a.turn
      const index = id ? a.automatic : a.claims.findIndex((v) => v.owner === -1)
      c.act({ kind: '选地', id, index }, c.revision)
      expect(c.revision).toBeLessThan(50)
      if (c.revision === 2)
        expect(recover(JSON.parse(JSON.stringify(c.snapshot()))).auction).toEqual(a)
    }
    expect(new Set(a.leases.map((l) => l?.index)).size).toBe(4)
    a.leases.forEach((l, i) => expect(a.balances[i] + l!.rent).toBe(300000))
    expect(recover(JSON.parse(JSON.stringify(c.snapshot()))).auction).toEqual(a)
  }
})

it('旧版统一地租存档按原价继续竞拍，新版同一地块可以低价起拍', () => {
  const old = new Campaign(314)
  old.act({ kind: '自由选地' }, 0, 1)
  old.act({ kind: '选地', id: 0, index: 1 }, 1)
  expect(old.journal[0]).not.toHaveProperty('pricing')
  const restored = recover(JSON.parse(JSON.stringify(old.snapshot()))).auction as LotAuction
  expect(restored.claims[1].price).toBe(50000)
  expect(restored.priceFor(1)).toBe(60000)
  const current = new Campaign(314)
  current.act({ kind: '自由选地' }, 0)
  current.act({ kind: '选地', id: 0, index: 1 }, 1)
  const board = current.auction as LotAuction
  expect(board.claims[1].price).toBe(40000)
  expect(board.priceFor(1)).toBe(50000)
})
