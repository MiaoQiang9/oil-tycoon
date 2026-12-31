import {
  Field,
  surveySteps,
  barrels,
  money,
  rules,
  length,
  type Point,
  type Setup,
  type Route,
  type Command,
} from '../sim/field'

import { fine } from '../sim/rail'
import { eta } from '../sim/transport'
export type Panel = '调度' | '撤场' | '合同' | '帮助' | '新局' | '入门' | '首单' | '存档'
export type Tool = '建井' | '铺管' | '买车' | '探测' | '建罐' | ''
export class FieldController {
  readonly field: Field
  tank = -1
  panel: '' | Panel = ''
  tool: Tool = ''
  selected = -1
  preview?: Exclude<Command, { kind: '买车' | '扫描' }>
  dragging = false
  note = ''
  seq = 0
  guide = false
  constructor(
    private refresh: () => void,
    setup: Setup = {},
    saved?: Field,
  ) {
    this.field = saved ?? new Field(setup)
    if (saved) this.selected = saved.wells.length - 1
  }
  get locked() {
    return !!this.panel || !!this.field.result
  }
  route(id: number, mode: Route, tank: number, price: number) {
    this.note = this.field.route(id, mode, tank, price)
    this.refresh()
  }

  cancel = () => {
    this.preview = undefined
    this.dragging = false
    this.tool = ''
    this.note = ''
    this.refresh()
  }

  private commit(cmd: Command) {
    const error = this.field.submit(++this.seq, cmd)
    if (error) {
      this.note = this.preview?.kind === '铺管' ? '' : error
      this.refresh()
      return
    }
    this.cancel()
    if (cmd.kind === '建井') {
      this.tank = -1
      this.selected = this.field.wells.length - 1
      this.tool = '铺管'
    } else if (cmd.kind === '建罐') this.tank = this.field.tanks.length - 1

    this.refresh()
  }

  choose(tool: Tool | Panel) {
    if (this.locked) return
    if (
      tool === '调度' ||
      tool === '撤场' ||
      tool === '帮助' ||
      tool === '新局' ||
      tool === '合同' ||
      tool === '存档' ||
      tool === '入门' ||
      tool === '首单'
    ) {
      this.cancel()
      this.panel = tool
      this.refresh()
      return
    }
    const same = this.tool === tool
    this.cancel()
    if (tool === '买车') return this.commit({ kind: '买车' })
    if (tool === '铺管' && !this.field.wells.length) this.note = '请先建井，再从井口拖出管道'
    else if (!same) this.tool = tool
    this.refresh()
  }

  move(at: Point) {
    if (this.locked) return
    if (this.tool === '建井' || this.tool === '建罐' || this.tool === '探测')
      this.preview = { kind: this.tool, at }
    else if (this.dragging && this.preview) this.preview.at = at
    else return
    this.note = ''
    this.refresh()
  }

  down(at: Point) {
    if (this.locked) return
    const { wells, tanks } = this.field
    if (this.tool === '建井' || this.tool === '建罐' || this.tool === '探测')
      return this.commit({ kind: this.tool, at })
    let best = 10,
      well = -1,
      node = -1
    wells.forEach((w, i) => {
      if (w.drill) return
      w.path.forEach((p, n) => {
        const dist = length(p, at)
        if (w.links[n].deposit < 0 && dist <= best) {
          best = dist
          well = i
          node = n
        }
      })
    })
    this.note = ''
    if (well >= 0) {
      this.selected = well
      this.tank = -1
      this.tool = '铺管'
      this.dragging = true
      this.preview = { kind: '铺管', well, node, version: wells[well].path.length, at }
    } else {
      this.tank = tanks.findIndex(
        (t) => Math.abs(t.x - at.x) < 18 && at.depth >= -40 && at.depth <= 10,
      )
      const hit = wells.findIndex(
        (w) => Math.abs(w.x - at.x) <= 15 && at.depth >= -70 && at.depth <= 10,
      )
      if (hit >= 0) this.selected = hit
      if (this.tool === '铺管') this.note = '请从亮点向下拖动，每口井同时只能施工一段'
    }
    this.refresh()
  }

  up(at: Point) {
    if (!this.dragging || !this.preview) return
    this.dragging = false
    this.preview.at = at
    const { error, shortfall } = this.field.quote(this.preview)
    if (error && !shortfall) {
      this.preview = undefined
      this.note = error
      this.refresh()
    } else this.commit(this.preview)
  }

  snapshot() {
    const f = this.field,
      w = f.wells[this.selected]
    const last = f.ledger.at(-1)
    const job = f.surveys.at(-1)
    const survey =
      job && job.found === undefined
        ? '探测中 · 剩余 ' + ((surveySteps - f.step + job.start) / 20).toFixed(1) + ' 秒'
        : ''
    let hint =
      survey ||
      (job
        ? job.found
          ? '发现油藏 · 在黑色油层上方建井'
          : '未发现油藏 · 换个位置探测'
        : f.scans.length
          ? '选择「建井」，点击地表放置井架'
          : '选择「探测」，在地表派出探测员')
    if (this.tool === '探测')
      hint = '点击地表 · 左右各 ' + f.config.radius + ' 米 · 6 秒 · ' + money(f.scanCost)
    else if (this.tool === '建罐')
      hint = '点击地表建罐 · 容量 ' + barrels(f.config.tankSize) + ' 桶 · ' + money(f.tankCost)
    else if (!f.remaining) hint = '油藏已枯竭，马车将运完余油'
    else if (this.tool === '建井') hint = '点击地表建井 · ' + money(rules.rig) + '　Esc 取消'
    else if (this.tool === '铺管') hint = '从亮点按住拖向油藏，松开施工'
    else if (w?.drill)
      hint = '钻探中 · ' + w.drill.progress.toFixed(1) + ' / ' + w.drill.length.toFixed(1) + ' 米'
    else if (w?.path.length === 1) hint = '从井口亮点向下拖动，松开铺管'
    else if (w && !w.connected) hint = '未命中，从管道末端继续向下拖动'
    else if (w)
      hint = !f.hasSupply(w)
        ? '本井油藏已枯竭，可从亮点向其他油藏铺管'
        : f.wagons.length
          ? '从管道亮点拖出分支，或选择「调度」调整路线'
          : '选择「买车」，将原油运到交易站'
    if (this.preview) {
      const q = f.quote(this.preview)
      if (this.preview.kind === '铺管')
        hint = q.metres.toFixed(1) + ' 米 · ' + money(q.cost) + ' · ' + q.seconds.toFixed(1) + ' 秒'
      if (q.stone) hint += ' · 岩段 ' + q.stone.toFixed(1) + ' 米'
      if (q.hard > 1e-6) hint += ' · 硬层 ' + q.hard.toFixed(1) + ' 米'
      if (q.warning) hint = q.warning + ' · ' + hint
      if (q.error) hint = q.error + (q.metres >= 1 ? ' · ' + hint : '')
    }
    const status = !w
      ? ''
      : w.drill
        ? '钻探中'
        : !w.connected
          ? w.path.length === 1
            ? '待铺管'
            : '钻空'
          : !f.hasSupply(w)
            ? '已枯竭'
            : w.oil === f.buffer
              ? '满井停泵'
              : '采油中'
    const first = f.ledger.find((e) => e.reason === '售油')
    const guideStep = first
      ? 5
      : !f.scans.length && !f.deposits.some((d) => d.revealed)
        ? 0
        : !f.wells.length
          ? 1
          : !f.wells.some((w) => w.connected)
            ? 2
            : !f.wagons.length
              ? 3
              : 4
    if (w?.blockedByRock && !w.drill && !this.preview && !this.tool)
      hint = '遇到岩石 · 从末端向外绕钻，或从上方亮点分支'
    const order = f.order
    return {
      pending: f.wells.flatMap((w, id) => (w.drill?.pending ? [{ id, ...w.drill.pending }] : [])),
      seed: f.setup.seed ?? rules.seed,
      random: !!f.setup.random,
      guide: this.guide,
      guideStep,
      survey,
      first: first?.amount ?? 0,
      step: f.step,
      order: order ? { ...order } : null,
      closed: f.closed.map((o) => ({ ...o })),
      fine: order?.status === '执行中' ? fine(order) : 0,
      trips: f.ledger.filter((e) => e.contract && e.volume).map((e) => ({ ...e })),
      actionNote: this.note,
      fallback: f.layout.fallback,
      cash: f.cash,
      scanCost: f.scanCost,
      tankCost: f.tankCost,
      economy: f.setup.economy,
      left: f.left,
      price: f.market.price,
      history: f.market.history,
      panel: this.panel,
      result: f.result,
      blocked: f.blocked,
      tank: this.tank,
      inventory:
        f.wells.reduce((s, w) => s + w.oil, 0) +
        f.tanks.reduce((s, t) => s + t.oil, 0) +
        f.wagons.reduce((s, v) => s + v.cargo, 0),
      tanks: f.tanks.map((t) => ({ ...t })),
      fleet: f.wagons.map((v) => ({ ...v, eta: eta(f, v) })),
      deposits: f.deposits.filter((d) => d.revealed || f.result).map((d) => ({ ...d })),
      remaining: f.remaining,
      sold: f.sold,
      revenue: f.revenue,
      tool: this.tool,
      hint: this.note || hint,
      selected: this.selected,
      status,
      well: w
        ? barrels(w.oil) + ' / ' + barrels(f.buffer) + ' 桶 · ' + barrels(w.flow) + ' 桶/秒'
        : '',
      vehicles: f.wagons.length,
      transit: f.wagons.map((v) => v.phase).join(' · '),
      receipt:
        last && f.step - last.step < 100
          ? last.reason +
            ' ' +
            (last.amount > 0 ? '+' : '−') +
            money(Math.abs(last.amount)) +
            (last.price ? ' · $' + (last.price / 100).toFixed(2) + '/桶' : '')
          : '',
    }
  }
}
