import { STEP } from '../runtime/GameClock'
import { rules, type Well, type Deposit } from './model'

function split(demand: number[], limit: number) {
  const total = demand.reduce((sum, n) => sum + n, 0)
  if (total <= limit) return demand
  const parts = demand.map((n) => Math.floor((n * limit) / total))
  let rest = limit - parts.reduce((sum, n) => sum + n, 0)
  for (let i = 0; rest > 0 && i < parts.length; i++)
    if (parts[i] < demand[i]) {
      parts[i]++
      rest--
    }
  return parts
}

export function produce(wells: Well[], deposits: Deposit[], flow = rules.flow) {
  const requests = deposits.map(() => [] as { w: Well; node: number; amount: number }[])
  const cap = (flow * STEP) / 1000
  for (const w of wells) {
    w.flow = 0
    const children = w.links.map(() => [] as number[])
    const need = w.links.map((l, i) => {
      l.flow = 0
      if (l.parent >= 0) children[l.parent].push(i)
      return l.deposit < 0 ? 0 : Math.min(cap, deposits[l.deposit].oil)
    })
    // Parents precede children. Limit each shared pipe before apportioning the well budget.
    for (let i = need.length - 1; i > 0; i--) {
      const parent = w.links[i].parent
      need[parent] = Math.min(cap, need[parent] + need[i])
    }
    need[0] = Math.min(need[0], rules.buffer - w.oil)
    w.links.forEach((l, i) => {
      if (l.deposit >= 0 && need[i]) requests[l.deposit].push({ w, node: i, amount: need[i] })
      const shares = split(
        children[i].map((n) => need[n]),
        need[i],
      )
      children[i].forEach((n, k) => (need[n] = shares[k]))
    })
  }
  requests.forEach((queue, id) => {
    const shares = split(
      queue.map((q) => q.amount),
      deposits[id].oil,
    )
    queue.forEach(({ w, node }, i) => {
      const amount = shares[i]
      deposits[id].oil -= amount
      w.oil += amount
      w.flow += (amount * 1000) / STEP
      for (let n = node; n >= 0; n = w.links[n].parent) w.links[n].flow += amount
    })
  })
}
