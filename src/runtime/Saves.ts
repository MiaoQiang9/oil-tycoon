import { Field, rules } from '../sim/field'
import { version, parseSeed } from '../sim/geology'
import { STEP, type Speed } from './GameClock'

export const keys = { main: 'oil.round', backup: 'oil.backup', guide: 'oil.guide' }
export type Save = {
  schemaVersion: 1
  configVersion: 1 | 2
  generator: number
  runId: string
  revision: number
  time: number
  speed: Speed
  remainder: number
  seq: number
  guide: boolean
  state: ReturnType<Field['exportState']>
}
export type Recovered = { record: Save; field: Field }
const check = (ok: unknown) => {
  if (!ok) throw Error('存档校验失败')
}
export class Incompatible extends Error {}

// Reconstruct through the domain API. Never assign arbitrary stored keys to a live instance.
// Exact comparison also verifies graph references, cash, reservations and random-stream positions.
export function restore(raw: string): Recovered {
  const r: Save = JSON.parse(raw)
  if (
    r?.schemaVersion !== undefined &&
    (r.schemaVersion !== 1 || ![1, 2].includes(r.configVersion) || r.generator !== version)
  )
    throw new Incompatible('存档版本不兼容')
  check(
    r.schemaVersion === 1 &&
      typeof r.runId === 'string' &&
      r.runId.length > 0 &&
      Number.isSafeInteger(r.revision) &&
      r.revision > 0 &&
      Number.isSafeInteger(r.time) &&
      r.time > 0,
  )
  check(
    [1, 2].includes(r.speed) &&
      typeof r.remainder === 'number' &&
      r.remainder >= 0 &&
      r.remainder < STEP &&
      typeof r.guide === 'boolean' &&
      Number.isSafeInteger(r.seq) &&
      r.seq >= 0,
  )
  const s = r.state,
    c = s.setup
  check(
    c.m3 === true &&
      typeof c.random === 'boolean' &&
      parseSeed(String(c.seed)) === c.seed &&
      (r.configVersion === 2 ? c.economy === 2 : c.economy === undefined) &&
      (c.strata === undefined || c.strata === true) &&
      (c.polygon === undefined || c.polygon === true) &&
      Object.keys(c).every((k) =>
        ['m3', 'random', 'seed', 'economy', 'polygon', 'strata'].includes(k),
      ),
  )
  check(
    Number.isInteger(s.step) && s.step >= 0 && s.step <= rules.duration && Array.isArray(s.actions),
  )
  const f = new Field({ ...c })
  for (const a of s.actions) {
    check(
      Number.isInteger(a.step) &&
        a.step >= f.step &&
        a.step <= s.step &&
        Number.isSafeInteger(a.id) &&
        a.id >= 0,
    )
    f.advance(a.step - f.step)
    if (a.kind === 'submit') {
      check(a.id <= r.seq && ['探测', '扫描', '建井', '铺管', '建罐', '买车'].includes(a.cmd.kind))
      check(!f.submit(a.id, a.cmd))
    } else if (a.kind === 'route') check(!f.route(a.id, a.mode, a.tank, a.threshold))
    else check(a.kind === 'decision' && typeof a.accept === 'boolean' && !f.decide(a.id, a.accept))
  }
  f.advance(s.step - f.step)
  if (s.result) f.finish()
  check(JSON.stringify(f.exportState()) === JSON.stringify(s))
  return { field: f, record: r }
}

export function validateBalances(f: Field) {
  const inventory = [...f.wells, ...f.tanks]
  check(
    f.remaining +
      f.sold +
      inventory.reduce((n, t) => n + t.oil, 0) +
      f.wagons.reduce((n, v) => n + v.cargo, 0) ===
      rules.oil,
  )
  check(f.cash === f.ledger.reduce((s, e) => s + e.amount, f.config.cash))
  check(inventory.every((t) => t.oil >= t.reserved && t.reserved >= 0))
  check(
    f.wells.every(
      (w) => w.oil <= f.buffer && w.links.every((l, i) => l.parent < i && l.parent >= -1),
    ),
  )
  check(f.tanks.every((t) => t.incoming >= 0 && t.oil + t.incoming <= f.config.tankSize))
  check(
    inventory.reduce((s, t) => s + t.reserved, 0) === f.wagons.reduce((s, v) => s + v.reserved, 0),
  )
  check(
    f.tanks.reduce((s, t) => s + t.incoming, 0) ===
      f.wagons.reduce((s, v) => s + (v.destination >= 0 ? v.reserved + v.cargo : 0), 0),
  )
  const o = f.order
  check(!o || o.delivered + o.reserved <= o.quantity)
  check(
    (o?.reserved ?? 0) ===
      f.wagons.reduce((s, v) => s + (v.contract !== undefined ? v.reserved + v.cargo : 0), 0),
  )
}

export class Saves {
  private raw: string | null = null
  private good: string | null = null
  private active = ''
  private rev = 0
  warning = ''
  stamp = 0
  locked = false
  backup = false
  guided = false
  candidate?: Recovered
  constructor(private storage: Pick<Storage, 'getItem' | 'setItem'> | null) {
    try {
      if (!storage) throw Error()
      this.guided = storage.getItem(keys.guide) === 'done'
      this.raw = storage.getItem(keys.main)
      const previous = storage.getItem(keys.backup)
      if (!this.raw && !previous) return
      let data: Recovered
      try {
        data = restore(this.raw || '')
        this.good = this.raw
      } catch (e) {
        if (e instanceof Incompatible) throw e
        data = restore(previous || '')
        this.good = previous
        this.backup = true
        this.warning = '主档不可用，可恢复上一次有效备份'
      }
      this.rev = data.record.revision
      this.stamp = data.record.time
      if (!data.field.result) this.candidate = data
    } catch (e) {
      this.locked = true
      this.warning =
        e instanceof Incompatible
          ? '版本不兼容，原档已保留'
          : storage
            ? '存档损坏或无法读取，原档已保留'
            : '本地存储不可用'
    }
  }
  begin(id: string) {
    this.active = id
    this.candidate = undefined
  }
  complete() {
    this.guided = true
    if (!this.locked)
      try {
        this.storage?.setItem(keys.guide, 'done')
      } catch {
        this.warning = '教学标记未保存'
      }
  }
  write(runId: string, f: Field, seq: number, speed: Speed, remainder: number, guide: boolean) {
    if (runId !== this.active || this.locked || !this.storage) return false
    try {
      if (this.storage.getItem(keys.main) !== this.raw) {
        this.locked = true
        this.warning = '其他窗口已更新进度，本页停止写入'
        return false
      }
      validateBalances(f)
      const record: Save = {
        schemaVersion: 1,
        configVersion: f.setup.economy ?? 1,
        generator: version,
        runId,
        revision: this.rev + 1,
        time: Date.now(),
        speed,
        remainder,
        guide,
        seq,
        state: f.exportState(),
      }
      const raw = JSON.stringify(record)
      // Never offer a previous run's backup after an explicit replacement or settlement.
      const old: Save | null = this.good ? JSON.parse(this.good) : null
      const reset = !old || old.runId !== runId || !!f.result
      if (!reset && this.good) this.storage.setItem(keys.backup, this.good)
      this.storage.setItem(keys.main, raw)
      if (this.storage.getItem(keys.main) !== raw) throw Error()
      this.raw = this.good = raw
      this.rev = record.revision
      this.stamp = record.time
      this.warning = ''
      if (reset) this.storage.setItem(keys.backup, raw)
      return true
    } catch {
      this.warning = '保存未完成，请检查浏览器权限或可用空间'
      return false
    }
  }
}
export function browserSaves() {
  try {
    return new Saves(window.localStorage)
  } catch {
    return new Saves(null)
  }
}
