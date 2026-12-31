import { expect, test } from 'vitest'
import { Field, surveySteps } from '../src/sim/field'
import { replay } from '../src/sim/campaign'
import { contour, polygonContact } from '../src/sim/reservoir'

const setup = { polygon: true, economy: 2 } as const
const survey = (x: number, depth = 0) => ({ kind: '探测' as const, at: { x, depth } })

test('地表探测只扣款一次，工作中可重放，到时才揭示油藏', () => {
  const f = new Field(setup)
  expect(f.submit(1, survey(320, 120))).toBeTruthy()
  expect(f.submit(2, survey(320))).toBe('')
  expect(f.submit(3, survey(150))).toBeTruthy()
  f.advance(surveySteps - 1)
  expect(f.deposits.some((d) => d.revealed)).toBe(false)
  const resumed = new Field(setup)
  replay(resumed, f.step, f.actions)
  expect(resumed.exportState()).toEqual(f.exportState())
  resumed.advance(1)
  expect(resumed.deposits.map((d) => d.revealed)).toEqual([true, false, false])
  expect(resumed.submit(4, survey(320))).toBeTruthy()
  expect(resumed.summary().costs.扫描).toBe(6000)
  expect(resumed.submit(5, survey(100))).toBe('')
  resumed.advance(surveySteps)
  expect(resumed.surveys[1].found).toBe(0)
})

test('升级范围会扩大地表探测宽度，租期不足时不能派人', () => {
  const f = new Field(setup)
  const upgraded = new Field({ ...setup, config: { ...f.config, radius: 75 } })
  for (const field of [f, upgraded]) {
    expect(field.submit(1, survey(385))).toBe('')
    field.advance(surveySteps)
  }
  expect(f.surveys[0].found).toBe(0)
  expect(upgraded.surveys[0].found).toBe(2)
  expect(new Field({ duration: 119 }).submit(1, survey(320))).toBeTruthy()
})

test('不规则油藏的钻头停在可见边线上，抽油不改变轮廓', () => {
  const f = new Field(setup)
  const d = f.deposits[0]
  const points = contour(d)
  const x = (points[2].x + points[3].x) / 2
  const depth = (points[2].depth + points[3].depth) / 2
  expect(polygonContact({ x: d.x, depth: d.depth }, d, d)).toBe(0)
  expect(f.submit(1, { kind: '建井', at: { x, depth: 0 } })).toBe('')
  expect(f.submit(2, { kind: '铺管', well: 0, version: 1, at: { x, depth: 150 } })).toBe('')
  f.advance(700)
  expect(f.wells[0].path.at(-1)!.depth).toBeCloseTo(depth)
  expect(d.oil).toBeLessThan(f.layout.pools[0].oil)
  expect(contour({ ...d })).toEqual(points)
})
