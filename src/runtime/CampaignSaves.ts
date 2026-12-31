import { Campaign, recover } from '../sim/campaign'
import { validateBalances } from './Saves'
import { STEP, type Speed } from './GameClock'
import { version } from '../sim/geology'

export const key = 'oil.campaign.v1'
const backup = key + '.backup'
export type ClockState = { seq: number; speed: Speed; remainder: number }
export type SavedCampaign = { campaign: Campaign; clock: ClockState; time: number }

function validate(c: Campaign, t: ClockState) {
  if (
    !Number.isSafeInteger(t.seq) ||
    t.seq < 0 ||
    ![1, 2].includes(t.speed) ||
    !Number.isFinite(t.remainder) ||
    t.remainder < 0 ||
    t.remainder >= STEP
  )
    throw Error('时钟异常')
  if (c.field) {
    validateBalances(c.field)
    if (c.field.actions.some((a) => a.kind === 'submit' && a.id > t.seq))
      throw Error('指令序号异常')
  }
  c.balances.forEach((cash, id) => {
    const fees = id ? 0 : c.purchases.reduce((s, p) => s + p.cost, 0)
    if (
      !Number.isSafeInteger(cash) ||
      cash !== c.history.reduce((s, row) => s + row[id].profit, 300000) - fees
    )
      throw Error('账目异常')
  })
}

class UnknownVersion extends Error {}
function decode(raw: string) {
  const data = JSON.parse(raw)
  if (
    data.schema !== undefined &&
    (data.schema !== 1 || ![1, 2].includes(data.rules) || data.generator !== version)
  )
    throw new UnknownVersion()
  if (data.schema !== 1 || !Number.isSafeInteger(data.time) || data.time <= 0) throw Error()
  if (data.rules === 2 ? data.state.economy !== 2 : data.state.economy !== undefined)
    throw Error('战役经济版本不一致')
  const campaign = recover(data.state)
  validate(campaign, data.clock)
  return { campaign, clock: data.clock, time: data.time } as SavedCampaign
}

export class CampaignSaves {
  candidate?: SavedCampaign
  warning = ''
  stamp = 0
  fromBackup = false
  locked = false
  private expected: string | null = null
  private valid: string | null = null
  private active?: Campaign
  private storage?: Storage
  constructor(store?: Storage) {
    try {
      this.storage = store ?? window.localStorage
      this.expected = this.storage.getItem(key)
      const old = this.storage.getItem(backup)
      if (!this.expected && !old) return
      try {
        if (!this.expected) throw Error()
        this.candidate = decode(this.expected)
        this.valid = this.expected
      } catch (error) {
        if (error instanceof UnknownVersion || !old) throw error
        this.candidate = decode(old)
        this.valid = old
        this.fromBackup = true
        this.warning = '主档损坏，可恢复备份 ' + new Date(this.candidate.time).toLocaleString()
      }
    } catch {
      this.locked = true
      this.warning = '战役存储不可用、版本不符或数据损坏，原档已保留'
    }
  }
  begin(c: Campaign, replace = false) {
    if (
      !replace &&
      c !== this.active &&
      c !== this.candidate?.campaign &&
      (this.locked || this.candidate || this.active)
    )
      throw Error('请确认替换存档')
    if (replace) this.candidate = undefined
    this.active = c
    this.locked = false
  }
  write(
    c: Campaign,
    clock: ClockState = { seq: 0, speed: 1, remainder: 0 },
    revision = c.revision,
  ) {
    if (this.active !== c || revision !== c.revision || this.locked) return false
    try {
      if (!this.storage) throw Error()
      if (this.storage.getItem(key) !== this.expected) {
        this.locked = true
        this.warning = '另一会话已更新战役，当前进度未保存，请刷新'
        return false
      }
      validate(c, clock)
      const time = Date.now()
      const raw = JSON.stringify({
        schema: 1,
        rules: c.economy ?? 1,
        generator: version,
        time,
        clock,
        state: c.snapshot(),
      })
      // Do not resurrect another campaign or a failed attempt through the backup.
      const prior = this.valid && JSON.parse(this.valid).state
      const rotate =
        prior &&
        prior.campaignId === c.campaignId &&
        prior.attempt === c.attempt &&
        prior.round === c.round &&
        prior.phase !== '终局' &&
        c.phase !== '终局'
      if (rotate) this.storage.setItem(backup, this.valid!)
      this.storage.setItem(key, raw)
      this.expected = this.valid = raw
      this.stamp = time
      this.fromBackup = false
      this.warning = ''
      if (!rotate) this.storage.setItem(backup, raw)
      return true
    } catch {
      this.warning = '战役未保存，请检查浏览器存储空间后重试'
      return false
    }
  }
}
