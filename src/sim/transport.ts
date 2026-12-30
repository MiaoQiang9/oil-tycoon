import { allocate } from './rail'
import { STEP } from '../runtime/GameClock'
import { rules, type Wagon, type Route } from './model'
import type { Field } from './field'

export const routes: Route[] = ['直售', '入罐', '出罐', '自动', '履约']
const distancePerTick = (rules.speed * STEP) / 1000
const travel = (x: number, y: number) => Math.max(1, Math.ceil(Math.abs(x - y) / distancePerTick))
const source = (f: Field, v: Wagon) => (v.sourceTank < 0 ? f.wells[v.well] : f.tanks[v.sourceTank])
type Target =
  | { kind: 'station'; x: number }
  | { kind: 'tank'; id: number; x: number }
  | { kind: 'rail'; contract: number; x: number }
export function targetOf(f: Field, v: Wagon): Target {
  if (v.contract !== undefined) return { kind: 'rail', contract: v.contract, x: rules.rail }
  if (v.destination >= 0) return { kind: 'tank', id: v.destination, x: f.tanks[v.destination].x }
  return { kind: 'station', x: rules.station }
}
export function eta(f: Field, v: Wagon) {
  if (v.phase === '等待' || v.destination >= 0) return null
  const end = targetOf(f, v).x
  const x = source(f, v).x
  const service = f.config.transferMs / STEP
  switch (v.phase) {
    case '取货':
      return travel(v.x, x) + 2 * service + travel(x, end)
    case '装载':
      return v.timer / STEP + travel(x, end) + service
    case '送油':
      return travel(v.x, end) + service
    case '卸载':
      return v.timer / STEP
  }
}

function dispatch(f: Field, v: Wagon) {
  if (v.mode === '履约') return allocate(f, v)
  const auto = v.mode === '自动'
  const store = v.mode === '入罐' || (auto && f.market.price < v.threshold)
  const out = v.mode === '出罐'
  const late = f.left <= rules.closing
  const tanks = f.tanks.map((t, id) => ({
    id,
    stock: t.oil - t.reserved,
    space: f.config.tankSize - t.oil - t.incoming,
  }))
  const target = store
    ? auto
      ? tanks.sort((a, b) => b.space - a.space)[0]
      : tanks[v.tank]
    : undefined
  if (store && !target?.space) {
    v.reason = tanks.length ? '储罐已满' : '请先建罐'
    return
  }
  const tank = out
    ? tanks[v.tank]
    : auto && !store
      ? tanks.sort((a, b) => b.stock - a.stock)[0]
      : undefined
  const fromTank =
    tank &&
    tank.stock > 0 &&
    (out || late || tank.stock >= f.config.capacity || !f.tanks[tank.id].incoming)
  if (out && !fromTank) {
    v.reason = '等待罐内原油'
    return
  }
  const well = f.wells
    .map((w, id) => ({ id, stock: w.oil - w.reserved }))
    .filter(
      ({ id, stock }) =>
        stock > 0 && (stock >= f.config.capacity || late || !f.hasSupply(f.wells[id])),
    )
    .sort((a, b) => b.stock - a.stock)[0]
  if (!fromTank && !well) {
    v.reason = '等待井口供油'
    return
  }
  const amount = Math.min(
    f.config.capacity,
    fromTank ? tank.stock : well.stock,
    target?.space ?? f.config.capacity,
  )
  if (amount < f.config.capacity && !late && !fromTank && f.hasSupply(f.wells[well.id])) {
    v.reason = '储罐余量不足一车'
    return
  }
  v.well = fromTank ? -1 : well.id
  v.sourceTank = fromTank ? tank.id : -1
  v.destination = target?.id ?? -1
  v.reserved = amount
  source(f, v).reserved += amount
  if (target) f.tanks[target.id].incoming += amount
  v.reason = ''
  v.phase = '取货'
}

export function transport(f: Field, v: Wagon, id: number) {
  switch (v.phase) {
    case '等待':
      return dispatch(f, v)
    case '取货':
    case '送油': {
      const loading = v.phase === '取货'
      const target = loading ? source(f, v).x : targetOf(f, v).x
      const delta = target - v.x
      v.direction = Math.sign(delta) || v.direction
      v.x += Math.sign(delta) * Math.min(Math.abs(delta), distancePerTick)
      if (v.x === target) {
        v.phase = loading ? '装载' : '卸载'
        v.timer = f.config.transferMs
      }
      return
    }
    case '装载': {
      v.timer -= STEP
      if (v.timer > 0) return
      const src = source(f, v)
      src.oil -= v.reserved
      src.reserved -= v.reserved
      v.cargo = v.reserved
      v.reserved = 0
      v.phase = '送油'
      return
    }
    case '卸载':
      v.timer -= STEP
      if (v.timer > 0) return
      const destType = targetOf(f, v)
      if (destType.kind === 'rail') {
        f.deliver(id, v)
        delete v.contract
      } else if (destType.kind === 'tank') {
        const dest = f.tanks[destType.id]
        dest.incoming -= v.cargo
        dest.oil += v.cargo
      } else f.sell(id, v.cargo)
      v.cargo = 0
      v.phase = '等待'
  }
}
