import { allocate } from './rail'
import { STEP } from '../runtime/GameClock'
import { rules, economy, type Wagon, type Route } from './model'
import type { Field } from './field'

export const routes: Route[] = ['直售', '入罐', '出罐', '自动', '履约']
const distancePerTick = (f: Field) => (f.speed * STEP) / 1000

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
  const travel = (x: number, y: number) =>
    Math.max(1, Math.ceil(Math.abs(x - y) / distancePerTick(f)))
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
  const clearing =
    auto &&
    f.setup.economy === economy.version &&
    f.tanks.length > 0 &&
    f.left * STEP <= economy.clearanceSeconds * 1000
  const store = v.mode === '入罐' || (auto && !clearing && f.market.price < v.threshold)
  const out = v.mode === '出罐'
  const late = f.left <= rules.closing
  // Pick the largest available stock or space in one pass. Ties keep the earliest site.
  let tankId = -1
  let available = 0
  if (auto) {
    for (let i = 0; i < f.tanks.length; i++) {
      const t = f.tanks[i]
      const value = store ? f.config.tankSize - t.oil - t.incoming : t.oil - t.reserved
      if (value > available) {
        available = value
        tankId = i
      }
    }
  } else if (store || out) {
    tankId = v.tank
    const t = f.tanks[tankId]
    available = store ? f.config.tankSize - t.oil - t.incoming : t.oil - t.reserved
  }
  if (store && !available) {
    v.reason = f.tanks.length ? '储罐已满' : '请先建罐'
    return
  }
  const fromTank =
    !store &&
    available > 0 &&
    (out || late || available >= f.config.capacity || !f.tanks[tankId].incoming)
  if (out && !fromTank) {
    v.reason = '等待罐内原油'
    return
  }
  let well = -1
  let stock = fromTank ? available : 0
  if (!fromTank) {
    for (let i = 0; i < f.wells.length; i++) {
      const w = f.wells[i]
      const oil = w.oil - w.reserved
      if (oil > stock && (oil >= f.config.capacity || late || !f.hasSupply(w))) {
        well = i
        stock = oil
      }
    }
    if (well < 0) {
      v.reason = '等待井口供油'
      return
    }
  }
  const amount = Math.min(f.config.capacity, stock, store ? available : f.config.capacity)
  if (amount < f.config.capacity && !late && !fromTank && f.hasSupply(f.wells[well])) {
    v.reason = '储罐余量不足一车'
    return
  }
  v.well = well
  v.sourceTank = fromTank ? tankId : -1
  v.destination = store ? tankId : -1
  v.reserved = amount
  source(f, v).reserved += amount
  if (store) f.tanks[tankId].incoming += amount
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
      v.x += Math.sign(delta) * Math.min(Math.abs(delta), distancePerTick(f))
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
