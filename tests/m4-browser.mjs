import assert from 'node:assert/strict'
import { launchBrowser, shot } from './launch-browser.mjs'
import { createServer } from 'vite'
const browser = await launchBrowser()
const dev = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } })
await dev.listen()
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
p.setDefaultTimeout(5500)
const errors = []
await p.addInitScript(() => {
  const groups = []
  for (const [target, type] of [
    [window, 'keydown'],
    [window, 'pagehide'],
    [window, 'blur'],
    [document, 'visibilitychange'],
  ]) {
    const listeners = new Set()
    groups.push(listeners)
    for (const method of ['addEventListener', 'removeEventListener']) {
      const original = target[method]
      target[method] = function (event, listener, ...rest) {
        if (event === type) listeners[method === 'addEventListener' ? 'add' : 'delete'](listener)
        if (event === type && method === 'addEventListener')
          rest[0]?.signal?.addEventListener('abort', () => listeners.delete(listener), {
            once: true,
          })
        return original.call(this, event, listener, ...rest)
      }
    }
  }
  window.counts = () => groups.map((set) => set.size)
})
p.on('pageerror', (e) => {
  console.error(e)
  errors.push(e.message)
})
const button = (name) => p.getByRole('button', { name, exact: typeof name === 'string' })
const click = (name) => button(name).click()
const save = () => p.evaluate(() => JSON.parse(localStorage.getItem('oil.campaign.v1')).state)
const snap = async (label) => p.screenshot({ path: shot('m4-' + label), fullPage: true })
const resume = async () => {
  const before = await save()
  await p.reload()
  await click('继续战役')
  const after = await save()
  assert.deepEqual(after, before)
  if (before.phase === '开采') {
    await button('继续').waitFor()
    await p.waitForFunction(() => window.controls?.field)
  }
}
async function shop(name) {
  await click('科技工坊')
  await click(name)
  await click('升级')
  await click('确认购买')
  await p.getByText(name + ' 已升至 1 级', { exact: false }).waitFor()
  await click('回到小镇')
}
async function auction(active = false) {
  if ((await save()).phase === '小镇') {
    await click('拍卖行')
    if (active) {
      await p.locator('.lot').nth(1).getByText('起拍 $400', { exact: true }).waitFor()
    }
    await click('确认参拍')
  }
  if (active) {
    await p.locator('.lot').first().click()
    await p.locator('.lot[data-owner="0"] .flag').filter({ hasText: '$500' }).waitFor()
    await click('模式选择')
    await resume()
    const first = p.locator('.lot').first()
    await first.getByText('抢地 $700', { exact: true }).waitFor()
    await click('竞拍记录')
    await p
      .getByRole('dialog')
      .getByText(/以 \$600 从 旷野油商/)
      .waitFor()
    await click('关闭')
    await snap('auction')
    await first.click()
    await first
      .locator('.flag')
      .filter({ hasText: /你\s+\$700/ })
      .waitFor()
  }
  for (let i = 0; i < 16; i++) {
    await p.waitForFunction(
      () => {
        const s = JSON.parse(localStorage.getItem('oil.campaign.v1')).state
        return s.phase === '成交' || s.auction.turn === 0
      },
      null,
      { timeout: 30000 },
    )
    const state = await save()
    if (state.phase === '成交') break
    await p.locator('.lot[data-owner="-1"]:enabled').first().click()
  }
  await click(/开始开采/)
  await button('暂停').waitFor()
  await click('暂停')
  await p.waitForFunction(() => window.controls.field.setup.config)
  assert.equal(await p.locator('canvas').count(), 1)
}
async function leave() {
  await click('撤场')
  await click('确认撤场')
  await p.locator('.town').waitFor()
  assert.equal(await p.locator('canvas').count(), 0)
}
try {
  await p.goto(dev.resolvedUrls.local[0] + 'tests/fixture.html?m4')
  await click('独立局与教学')
  await p.getByRole('dialog').getByRole('button', { name: '进入小镇' }).click()
  await click('模式选择')
  const old = await p.evaluate(() => localStorage.getItem('oil.round'))
  await p.getByLabel('战役种子').fill('314')
  await click('新建战役')
  await click('确认替换战役')
  await snap('town')
  await shop('勘探范围')
  await auction(true)
  await snap('field')
  for (let i = 0; i < 4; i++) await click('买车')
  await leave()
  await resume()
  await click('回到本轮拍卖前')
  assert.equal((await save()).attempt, 2)
  let counts
  for (let i = 1; i <= 5; i++) {
    await auction()
    await p.waitForTimeout(100)
    const current = await p.evaluate(() => window.counts())
    if (counts) assert.deepEqual(current, counts)
    counts = current
    await p.evaluate((i) => {
      const c = window.controls,
        f = c.field
      const pool = [...f.deposits].sort((a, b) => b.oil - a.oil)[0]
      const cmd = (x) => {
        const e = f.submit(++c.seq, x)
        if (e) throw Error(e)
      }
      cmd({ kind: '建井', at: { x: pool.x, depth: 0 } })
      cmd({ kind: '铺管', well: 0, version: 1, at: { x: pool.x, depth: pool.depth } })
      cmd({ kind: '买车' })
      // Work each lease. Longer hauls need a second wagon to keep the well pumping.
      if (i < 5) {
        if (pool.x > 400) cmd({ kind: '买车' })
        f.advance(f.left - 10)
        c.cancel()
        return
      }
      cmd({ kind: '买车' })
      while (f.left && !f.order) f.advance(1)
      if (!f.order) throw Error('没有合同')
      c.cancel()
    }, i)
    if (i === 5) {
      await p.locator('.rail').click()
      await click('接受合同')
      await click('分配履约车')
      await p.getByLabel('路线').first().selectOption('履约')
      await click('完成')
      await p.evaluate(() => {
        const c = window.controls,
          f = c.field
        while (f.order && !f.wagons.some((v) => v.contract && v.cargo)) f.advance(1)
        if (!f.order) throw Error('无在途合同')
        c.cancel()
      })
      await p.locator('.stamp').click()
      await resume()
      assert.ok((await save()).field.order.reserved > 0)
      await p.evaluate(() => {
        const c = window.controls, f = c.field
        f.advance(f.left - 10)
        c.cancel()
      })
    }
    await leave()
    if (i < 5) {
      if (i === 1) await resume()
      await click('确认本轮并回镇')
    } else {
      await resume()
      const before = await save()
      await snap('settlement')
      // Recreate the old auto-committed terminal save and reload without its backup.
      await p.evaluate(() => {
        const key = 'oil.campaign.v1'
        const save = JSON.parse(localStorage.getItem(key))
        const s = save.state
        s.phase = '终局'
        s.history.push(s.pending)
        s.balances = s.pending.map(b => b.cash)
        s.pending = []
        s.maps = []
        delete s.auction
        localStorage.setItem(key, JSON.stringify(save))
        localStorage.removeItem(key + '.backup')
      })
      await p.reload()
      await click('继续战役')
      await click('解锁并前往荒漠盆地')
      await resume()
      await p.getByRole('heading', { name: '荒漠盆地' }).waitFor()
      const after = await save()
      assert.equal(after.history.length, 5)
      assert.equal(after.round, 6)
      assert.deepEqual(after.levels, before.levels)
      assert.deepEqual(after.balances, before.pending.map(b => b.cash))
      await snap('basin')
    }
  }
  assert.equal(await p.evaluate(() => localStorage.getItem('oil.round')), old)
  console.log('低资金重试、在途履约、刷新、跨区继承通过')
  await click('模式选择')
  await p.getByLabel('战役种子').fill('314')
  await click('新建战役')
  await click('确认替换战役')
  await shop('钻探速度')
  await shop('岩石钻头')
  await auction()
  await p.evaluate(() => {
    const c = window.controls,
      f = c.field
    const rock = f.layout.rocks.find(
      (r) =>
        r.x >= 100 &&
        r.x <= 580 &&
        !f.deposits.some((d) => Math.abs(d.x - r.x) <= d.rx && d.depth < r.depth),
    )
    if (!rock) throw Error('无直达岩体')
    const x = rock.x
    f.submit(++c.seq, { kind: '建井', at: { x, depth: 0 } })
    f.submit(++c.seq, { kind: '铺管', well: 0, version: 1, at: { x, depth: 170 } })
    f.advance(650)
    c.cancel()
  })
  await button(/补款/).waitFor()
  await resume()
  const field = (await save()).field
  await click(/补款/)
  assert.equal((await save()).field.cash, field.cash - field.wells[0].drill.pending.fee)
  await resume()
  await leave()
  await click('提前结束')
  await click('确认提前结束')
  assert.equal((await save()).failed, true)
  await click('返回入口 · 新战役')
  await click('继续独立局')
  await click('继续游戏')
  await button('继续').waitFor()
  assert.equal(await p.locator('canvas').count(), 1)
  assert.deepEqual(errors, [])
  console.log('穿岩、提前结束与旧档共存通过')
} catch (e) {
  console.log((await p.locator('body').innerText()).slice(0, 500))
  await snap('error')
  throw e
} finally {
  await browser.close()
  await dev.close()
}
