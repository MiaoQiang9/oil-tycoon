import assert from 'node:assert/strict'
import { launchBrowser, shot } from './launch-browser.mjs'
import { createServer } from 'vite'
const browser = await launchBrowser()
const dev = await createServer({ server: { host: '127.0.0.1', port: 0 } })
await dev.listen()
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
const errors = []
const open = async () => {
  const p = await context.newPage()
  p.setDefaultTimeout(5000)
  p.on('pageerror', (e) => {
    console.log(e)
    errors.push(e.message)
  })
  await p.goto(dev.resolvedUrls.local[0] + 'tests/fixture.html?m3')
  return p
}
let page = await open()
const tool = (name) => page.getByRole('button', { name, exact: true }).click()
const click = (x, y) => page.mouse.click(x * 2, 240 + y * 2)
const hud = () => page.evaluate(() => ({ ...window.hud.$state }))
const fast = async (n) => {
  await page.evaluate((steps) => {
    const c = window.controls
    c.field.advance(steps)
    c.cancel()
  }, n)
  await page.waitForTimeout(60)
}
const drill = async (x, y) => {
  await tool('探测')
  await click(x, 0)
  await tool('建井')
  await click(x, 0)
  await page.mouse.move(x * 2, 240)
  await page.mouse.down()
  await page.mouse.move(x * 2, 240 + y * 2, { steps: 5 })
  await page.mouse.up()
}
try {
  await tool('开始教学')
  await tool('暂停')
  assert.equal((await hud()).scanCost, 6000)
  assert.equal((await hud()).tankCost, 12000)
  await drill(320, 120)
  await fast(600)
  await tool('买车')
  await fast(301)
  await tool('完成教学')
  assert.ok((await hud()).sold > 0)
  console.log('教学首单通过')
  await tool('教学油田 ▾')
  await page.getByPlaceholder('留空随机生成').fill('0')
  await tool('确认换图')
  await page.waitForTimeout(450)
  await tool('暂停')
  const pool = await page.evaluate(() => window.controls.field.deposits.at(-1))
  console.log('种子 0，目标井', pool)
  await drill(pool.x, pool.depth)
  await fast(50)
  await page.reload()
  await tool('继续游戏')
  await page.waitForTimeout(350)
  assert.equal((await hud()).paused, true)
  assert.equal((await hud()).seed, 0)
  await fast(1200)
  assert.equal((await hud()).deposits.length, 1)
  await tool('买车')
  await page.evaluate(() => {
    const c = window.controls
    for (let i = 0; i < 800 && !c.field.order; i++) c.field.advance(1)
    c.cancel()
  })
  assert.ok((await hud()).order)
  await page.screenshot({ path: shot('m3-field') })
  await page.locator('.rail').click()
  await page.screenshot({ path: shot('m3-rail') })
  await tool('接受合同')
  await tool('分配履约车')
  await page.getByLabel('路线').selectOption('履约')
  await tool('完成')
  await page.evaluate(() => {
    const c = window.controls
    for (let i = 0; i < 900; i++) {
      c.field.advance(1)
      const v = c.field.wagons[0]
      if (v.phase === '卸载' && v.timer === 50) break
    }
    c.cancel()
    window.dispatchEvent(new Event('pagehide'))
  })
  const before = await hud()
  assert.equal(before.fleet[0].timer, 50)
  await page.close()
  page = await open()
  await page.getByRole('button', { name: '继续游戏' }).waitFor()
  await page.screenshot({ path: shot('m3-continue') })
  await tool('继续游戏')
  await page.waitForTimeout(400)
  assert.equal((await hud()).step, before.step)
  assert.equal(await page.locator('.balance small').count(), 0)
  await fast(1)
  assert.equal((await hud()).order.delivered, 40000)
  const payment = (await hud()).revenue - before.revenue
  assert.ok(payment > 0)
  const dollars = (payment / 100).toLocaleString('en-US', {minimumFractionDigits: payment % 100 ? 2 : 0})
  assert.equal(await page.locator('.balance small').innerText(), '+$' + dollars)
  await page.screenshot({ path: shot('rail-payment') })
  await page.reload()
  await tool('继续游戏')
  await page.waitForTimeout(300)
  assert.equal((await hud()).order.delivered, 40000)
  await fast(1800)
  const after = await hud()
  console.log('恢复后交付', after.closed, after.cash)
  assert.equal(after.closed[0].status, '已完成')
  await tool('撤场')
  await tool('确认撤场')
  await page.screenshot({ path: shot('m3-bill') })
  await tool('重新开始')
  await page.waitForTimeout(350)
  assert.equal((await hud()).seed, 0)
  await tool('#0 ▾')
  await tool('确认换图')
  await page.waitForTimeout(350)
  assert.notEqual((await hud()).seed, 0)
  assert.equal(await page.locator('canvas').count(), 1)
  const rev = () => page.evaluate(() => JSON.parse(localStorage.getItem('oil.round')).revision)
  await tool('暂停')
  const time = (await hud()).step
  const initial = await rev()
  await page.waitForFunction(
    (n) => JSON.parse(localStorage.getItem('oil.round')).revision > n,
    initial,
    { timeout: 18000 },
  )
  assert.equal((await hud()).step, time)
  await tool('继续')
  await page.waitForTimeout(300)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  assert.equal((await hud()).paused, true)
  assert.equal(
    await page.evaluate(() => JSON.parse(localStorage.getItem('oil.round')).state.step),
    (await hud()).step,
  )
  await page.evaluate(() => localStorage.setItem('oil.round', '{'))
  await page.reload()
  await tool('恢复备份')
  await page.waitForTimeout(300)
  assert.equal((await hud()).paused, true)
  console.log('15 秒自动保存、模拟隐藏和损坏主档恢复通过')
  assert.deepEqual(errors, [])
  console.log('刷新、关闭重开、铁路履约、重试与换图通过')
} catch (e) {
  console.error(await page.locator('body').innerText())
  await page.screenshot({ path: shot('m3-fail') })
  throw e
} finally {
  await context.close()
  await browser.close()
  await dev.close()
}
