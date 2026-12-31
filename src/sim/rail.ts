import { rules, type Wagon } from './model'
import { next } from './geology'
import { produce } from './production'
import { transport } from './transport'
import type { Field } from './field'

export type Order = {
  rate?: number
  id: number
  price: number
  quantity: number
  capacity: number
  deadline: number
  expires: number
  delivered: number
  reserved: number
  receipts: number
  adjustment: number
  status: '报价' | '执行中' | '已完成' | '已违约'
}
export function order(id: number, step: number, capacity: number, price: number): Order {
  return {
    id,
    capacity,
    price,
    quantity: Math.floor((capacity * 0.8) / 10000) * 10000,
    deadline: 0,
    expires: step + rules.offerTime,
    delivered: 0,
    reserved: 0,
    receipts: 0,
    adjustment: 0,
    status: '报价',
  }
}
export const fine = (o: Order) => Math.round(((o.quantity - o.delivered) * rules.penalty) / 1000)
export const bonus = (o: Order) => Math.round((o.quantity * (o.rate ?? rules.bonus)) / 1000)

export function allocate(f: Field, v: Wagon) {
  const o = f.order
  if (!o || o.status !== '执行中') {
    v.mode = '直售'
    return
  }
  const room = o.quantity - o.delivered - o.reserved
  if (!room) {
    v.reason = '配额已预留'
    return
  }
  const sites = [...f.wells, ...f.tanks]
  let best = -1,
    stock = 0
  sites.forEach((s, i) => {
    if (s.oil - s.reserved > stock) {
      stock = s.oil - s.reserved
      best = i
    }
  })
  const amount = Math.min(room, f.config.capacity, stock)
  if (
    !amount ||
    (amount < Math.min(room, f.config.capacity) &&
      f.wells.some((w) => f.hasSupply(w)) &&
      o.deadline - f.step > rules.closing)
  ) {
    v.reason = '等待履约货源'
    return
  }
  v.well = best < f.wells.length ? best : -1
  v.sourceTank = v.well < 0 ? best - f.wells.length : -1
  v.destination = -1
  v.contract = o.id
  v.reserved = amount
  sites[best].reserved += amount
  o.reserved += amount
  v.phase = '取货'
  v.reason = ''
}

// Forecast on a detached copy of only the known network. Do not finish drills or advance price streams.
export function forecast(f: Field) {
  if (f.left < rules.orderTime || !f.wagons.length) return 0
  const sim = Object.create(Object.getPrototypeOf(f)) as Field
  const trial = order(0, f.step, 0, 150)
  trial.quantity = rules.oil
  trial.deadline = f.step + rules.orderTime
  trial.status = '执行中'
  Object.assign(
    sim,
    structuredClone({ deposits: f.deposits, wagons: f.wagons, wells: f.wells, tanks: f.tanks }),
    {
      step: f.step,
      duration: f.duration,
      config: f.config,
      speed: f.speed,
      order: trial,
      sell: () => {},
      deliver: (_id: number, v: Wagon) => {
        trial.delivered += v.cargo
        trial.reserved -= v.cargo
      },
    },
  )
  for (const v of sim.wagons) v.mode = '履约'
  for (let i = 0; i < rules.orderTime; i++) {
    sim.step++
    produce(sim.wells, sim.deposits, f.config.flow, f.buffer)
    sim.wagons.forEach((v, id) => transport(sim, v, id))
  }
  return trial.delivered
}

export function settle(f: Field, final = false) {
  const o = f.order
  if (!o) return
  if (o.status === '报价') {
    if (final || f.step >= o.expires || f.left < rules.orderTime) f.order = null
    return
  }
  const complete = o.delivered === o.quantity
  if (!complete && !final && f.step < o.deadline) return
  o.adjustment = complete ? bonus(o) : -fine(o)
  o.status = complete ? '已完成' : '已违约'
  f.post(complete ? '履约奖励' : '违约金', o.adjustment, { contract: o.id })
  for (const v of f.wagons) {
    if (v.mode === '履约') {
      v.mode = '直售'
      v.reason = ''
    }
    if (v.contract !== o.id) continue
    if (v.reserved) {
      const src = v.sourceTank < 0 ? f.wells[v.well] : f.tanks[v.sourceTank]
      src.reserved -= v.reserved
      v.reserved = 0
    }
    v.phase = v.cargo ? '送油' : '等待'
    v.destination = -1
    v.timer = 0
    delete v.contract
  }
  o.reserved = 0
  f.closed.push(o)
  f.order = null
  f.checkAt = f.step + rules.offerTime
}
export function offer(f: Field) {
  if (f.order || !f.sold || f.step < f.checkAt || f.left < rules.orderTime) return
  f.checkAt = f.step + rules.offerTime
  const capacity = forecast(f)
  if (capacity < 50000) return
  f.railSeed = next(f.railSeed)
  f.order = order(++f.serial, f.step, capacity, 140 + Math.floor((f.railSeed / 4294967296) * 51))
  if (f.setup.config) f.order.rate = f.config.bonus
}
