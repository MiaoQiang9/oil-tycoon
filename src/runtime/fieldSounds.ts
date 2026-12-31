import type { Field } from '../sim/field'
import { rules } from '../sim/model'
import type { Effects } from './effects'

// Start from the current lease, including any work already present in a save.
export function fieldSounds(f: Field, fx: Effects) {
  let actions = f.actions.length
  let sold = f.sold
  let order = f.order?.id
  let closed = f.closed.length
  let survey = f.surveying
  let left = f.left
  let pulse = -1
  let finished = !!f.result
  let note = ''
  const wells = f.wells.map(w => ({ nodes: w.path.length, pending: !!w.drill?.pending }))
  const phases = f.wagons.map(v => v.phase)
  return (paused: boolean, message: string) => {
    const play = fx.play
    if (f.result) {
      fx.machinery('off')
      if (!finished) play('finish')
      finished = true
      return
    }
    if (message && message !== note) play('error')
    note = message
    while (actions < f.actions.length) {
      const a = f.actions[actions++]
      if (a.kind === 'submit') {
        const kind = a.cmd.kind
        if (kind === '建井') play('build')
        else if (kind === '建罐') play('tank')
        else if (kind === '买车') play('horse')
        else if (kind === '铺管') play('pipe')
        else play('scan')
      } else if (a.kind === 'decision') play(a.accept ? 'stamp' : 'page')
      else if (a.kind === 'route') play('ratchet')
      else if (a.accept) play('pipe')
    }
    if (survey && survey.found !== undefined) play(survey.found ? 'found' : 'miss')
    survey = f.surveying
    if (survey) {
      const tick = Math.floor((f.step - survey.start) / 32)
      if (tick > 0 && tick !== pulse && !paused) play('ping')
      pulse = tick
    }
    f.wells.forEach((w, i) => {
      const prev = wells[i] ??= { nodes: 1, pending: false }
      if (w.drill?.pending && !prev.pending) play('rock')
      if (w.path.length > prev.nodes) {
        if (w.links.at(-1)!.deposit >= 0) play('strike')
        else play(w.blockedByRock ? 'rock' : 'miss')
      }
      prev.nodes = w.path.length
      prev.pending = !!w.drill?.pending
    })
    f.wagons.forEach((v, i) => {
      if (v.phase !== phases[i]) {
        if (v.phase === '装载' || v.phase === '卸载') play('pour')
        if (v.phase === '送油') play('depart')
        phases[i] = v.phase
      }
    })
    if (f.order && f.order.id !== order) play('offer')
    order = f.order?.id
    if (f.closed.length > closed) {
      play(f.closed.at(-1)!.status === '已完成' ? 'reward' : 'error')
    } else if (f.sold > sold) play('cash')
    closed = f.closed.length
    sold = f.sold
    if (left > rules.closing && f.left <= rules.closing) play('warning')
    left = f.left
    fx.machinery(paused ? 'off' : f.surveying ? 'survey'
      : f.wells.some(w => w.drill && !w.drill.pending) ? 'drill'
      : f.wells.some(w => w.flow > 0) ? 'pump' : 'off')
  }
}
