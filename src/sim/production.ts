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

// The simulation only appends pipe nodes. Keep scratch space outside replayable state.
const networks = new WeakMap<Well, { children: number[][]; need: number[] }>()
function network(w: Well) {
  let graph = networks.get(w)
  if (!graph || graph.children.length !== w.links.length) {
    const children = w.links.map(() => [] as number[])
    w.links.forEach(({ parent }, i) => {
      if (parent >= 0) children[parent].push(i)
    })
    graph = { children, need: new Array<number>(w.links.length) }
    networks.set(w, graph)
  }
  return graph
}

type Request = { w: Well; node: number; amount: number }

export function produce(
  wells: Well[],
  deposits: Deposit[],
  flow = rules.flow,
  buffer = rules.buffer,
) {
  if (!wells.length) return
  const requests: Request[][] = []
  const cap = (flow * STEP) / 1000
  for (const w of wells) {
    if (w.oil === buffer && !w.flow) continue
    w.flow = 0
    const { children, need } = network(w)
    for (let i = 0; i < w.links.length; i++) {
      const l = w.links[i]
      l.flow = 0
      need[i] = l.deposit < 0 ? 0 : Math.min(cap, deposits[l.deposit].oil)
    }
    for (let i = need.length - 1; i > 0; i--) {
      const parent = w.links[i].parent
      need[parent] = Math.min(cap, need[parent] + need[i])
    }
    need[0] = Math.min(need[0], buffer - w.oil)
    if (!need[0]) continue
    for (let i = 0; i < need.length; i++) {
      const deposit = w.links[i].deposit
      if (deposit >= 0 && need[i]) {
        const queue = (requests[deposit] ??= [])
        queue.push({ w, node: i, amount: need[i] })
      }
      const branches = children[i]
      if (branches.length === 1) {
        const child = branches[0]
        need[child] = Math.min(need[child], need[i])
      } else if (branches.length > 1) {
        const shares = split(
          branches.map((n) => need[n]),
          need[i],
        )
        branches.forEach((n, k) => (need[n] = shares[k]))
      }
    }
  }
  // Defer transfers until every well has bid for its share of the same starting volume.
  for (let id = 0; id < requests.length; id++) {
    const queue = requests[id]
    if (!queue) continue
    const shares =
      queue.length > 1
        ? split(
            queue.map((q) => q.amount),
            deposits[id].oil,
          )
        : null
    for (let i = 0; i < queue.length; i++) {
      const { w, node, amount: requested } = queue[i]
      const amount = shares ? shares[i] : requested
      deposits[id].oil -= amount
      w.oil += amount
      w.flow += (amount * 1000) / STEP
      for (let n = node; n >= 0; n = w.links[n].parent) w.links[n].flow += amount
    }
  }
}
