import assert from 'node:assert/strict'
import { launchBrowser, shot } from './launch-browser.mjs'
import { createServer, preview } from 'vite'

const server = { host: '127.0.0.1', port: 0 }
const browser = await launchBrowser()
let dev, prod
try {
  dev = await createServer({ server })
  await dev.listen()
  prod = await preview({ preview: server })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  const canvas = page.locator('canvas')
  const space = () => page.keyboard.press('Space')
  const wait = (ms) => page.waitForTimeout(ms)
  const state = () => page.evaluate(() => ({ ...window.hud.$state }))
  for (const url of [prod.resolvedUrls.local[0], dev.resolvedUrls.local[0]]) {
    await page.goto(url)
    await page.getByRole('heading', { name: '旷野油商' }).waitFor()
    assert.equal(await canvas.count(), 0)
    await page.getByRole('button', { name: '独立局与教学' }).click()
    await canvas.waitFor()
    await page.waitForFunction(() => document.querySelector('.time').textContent.trim() !== '00:00')
    assert.match(await page.locator('.balance').innerText(), /\$3,000/)
    assert.equal(await page.locator('nav button:disabled').count(), 0)
    await page.screenshot({ path: shot('field') })
    console.log('首屏通过', url)
  }

  await page.goto(dev.resolvedUrls.local[0] + 'tests/fixture.html?legacy')
  await canvas.waitFor()
  for (const [width, height] of [
    [1280, 720],
    [1024, 768],
    [1600, 900],
  ]) {
    await page.setViewportSize({ width, height })
    await wait(350)
    const b = await canvas.boundingBox()
    assert.ok(Math.abs(b.width / b.height - 16 / 9) < 0.005)
    assert.ok(Math.abs(b.y * 2 + b.height - height) < 2)
    assert.ok(Math.abs(b.x * 2 + b.width - width) < 2)
    for (const selector of ['header', 'nav']) {
      const box = await page.locator(selector).boundingBox()
      assert.ok(
        box.y >= b.y - 1 &&
          box.y + box.height <= b.y + b.height + 1 &&
          box.x >= b.x - 1 &&
          box.x + box.width <= b.x + b.width + 1,
      )
    }
    await page.getByRole('button', { name: '探测' }).click({ force: true })
    await page.keyboard.press('Escape')
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 3)
    const pts = await page.evaluate(() => window.points.splice(0))
    assert.equal(pts.length, 1)
    assert.ok(Math.abs(pts[0].x - 320) <= 1 && Math.abs(pts[0].depth) <= 1, JSON.stringify(pts))
    assert.match(await page.locator('.balance').innerText(), /\$3,000/)
    console.log(width, height, pts)
  }
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => window.unmountGame())
    await canvas.waitFor({ state: 'detached' })
    const old = await state()
    await space()
    await wait(200)
    assert.deepEqual(await state(), old)
    await page.evaluate(() => window.mountGame())
    await canvas.waitFor()
    assert.equal(await canvas.count(), 1)
  }
  console.log('三轮重挂载通过')
  await wait(1100)
  const first = await state()
  assert.ok(first.elapsed >= 750 && first.elapsed < 1600, JSON.stringify(first))
  await page.keyboard.down('Space')
  await page.keyboard.down('Space')
  await page.keyboard.up('Space')
  assert.equal((await state()).paused, true)
  await page.getByText('2×').click()
  const paused = await state()
  assert.equal(paused.speed, 2)
  await wait(320)
  assert.deepEqual(await state(), paused)
  await page.getByLabel('继续').click()
  await wait(1000)
  await page.getByLabel('暂停').click()
  const gain = (await state()).elapsed - paused.elapsed
  assert.ok(gain >= 1500 && gain < 2700, String(gain))
  await page.getByText('1×').click()
  await space()
  assert.equal((await state()).paused, false)
  // Headless Chrome keeps tabs visible. Drive the same DOM event as a tab switch.
  const visibility = (hidden) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value })
      document.dispatchEvent(new Event('visibilitychange'))
    }, hidden)
  await visibility(true)
  const hidden = await state()
  assert.equal(hidden.paused, true)
  await wait(500)
  await visibility(false)
  await wait(250)
  assert.deepEqual(await state(), hidden)
  await space()
  await wait(350)
  const resumed = (await state()).elapsed - hidden.elapsed
  assert.ok(resumed > 0 && resumed < 600)
  // Play through the first sale at a non-native, letterboxed resolution.
  await page.setViewportSize({ width: 1024, height: 768 })
  await wait(400)
  const box = await canvas.boundingBox()
  const xy = (x, y) => [box.x + (x * box.width) / 1280, box.y + (y * box.height) / 720]
  const tool = (name) => page.getByRole('button', { name, exact: true }).click()
  const cash = async (expected) => assert.equal((await state()).cash, expected)
  const drag = async () => {
    await page.mouse.move(...xy(640, 240))
    await page.mouse.down()
    await page.mouse.move(...xy(640, 540), { steps: 5 })
  }
  await tool('铺管')
  assert.match((await state()).hint, /先建井/)
  await tool('建井')
  await page.mouse.click(...xy(640, 240))
  await cash(240000)
  for (const method of ['Escape', 'blur', 'right', 'outside']) {
    await drag()
    assert.match((await state()).hint, /150.*600.*30/)
    if (method === 'Escape') await page.keyboard.press('Escape')
    if (method === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    if (method === 'right') await page.mouse.click(...xy(640, 540), { button: 'right' })
    if (method === 'outside') await page.mouse.move(500, 30)
    await page.mouse.up()
    await cash(240000)
  }
  await tool('2×')
  await space()
  await drag()
  await page.mouse.up()
  await cash(180000)
  await wait(300)
  assert.equal((await state()).paused, true)
  await space()
  const until = (fn, timeout = 14000) => page.waitForFunction(fn, null, { timeout })
  await until(() => window.hud.cash === 200000)
  await until(() => window.hud.status === '满井停泵')
  assert.equal((await state()).remaining, 2920000)
  await tool('买车')
  await cash(175000)
  await until(() => window.hud.transit === '装载')
  await until(() => window.hud.transit === '送油')
  await wait(1150)
  await page.screenshot({ path: shot('transport') })
  await until(() => window.hud.transit === '卸载')
  await cash(175000)
  await until(() => window.hud.sold === 40000 && window.hud.transit === '取货')
  await cash(181000)
  assert.match((await state()).receipt, /售油.*60/)
  assert.equal(await page.locator('.balance small').innerText(), '+$60')
  await wait(180)
  await page.screenshot({ path: shot('sale') })
  await until(() => document.querySelector('.balance b').textContent === '$1,810')
  await page.evaluate(() => window.unmountGame())
  await canvas.waitFor({ state: 'detached' })
  await page.evaluate(() => window.mountGame())
  await canvas.waitFor()
  await cash(300000)
  assert.equal((await state()).vehicles, 0)
  console.log('M1 缩放、取消、钻探、满井、交付、收款、第二趟和会话隔离通过')
  await page.goto(dev.resolvedUrls.local[0] + 'tests/fixture.html')
  await canvas.waitFor()
  await wait(400)
  const fast = (steps) =>
    page.evaluate((n) => {
      const c = window.controls
      c.field.advance(n)
      c.cancel()
    }, steps)
  await space()
  assert.equal((await state()).deposits.length, 0)
  await tool('调度')
  assert.match(await page.getByRole('dialog').innerText(), /请先买车/)
  await tool('完成')
  await tool('探测')
  await page.mouse.click(...xy(640, 240))
  await cash(290000)
  assert.ok(await page.getByRole('button', { name: '探测' }).isDisabled())
  assert.equal((await state()).deposits.length, 0)
  await fast(120)
  assert.equal((await state()).deposits.length, 1)
  await tool('探测')
  await page.mouse.click(...xy(640, 240))
  await cash(290000)
  await tool('建井')
  await page.mouse.click(...xy(640, 240))
  await drag()
  await page.mouse.up()
  await cash(170000)
  // Sample only the game canvas so changing HUD text cannot satisfy motion checks.
  const pixels = async (x, y, w, h) => {
    return page.evaluate(
      async ([x, y, w, h]) => {
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const ctx = document.querySelector('canvas').getContext('2d')
        return ctx.getImageData(x, y, w, h).data.join(',')
      },
      [x, y, w, h],
    )
  }
  await fast(220)
  const bit = () => pixels(608, 318, 64, 52)
  const pausedBit = await bit()
  await wait(150)
  assert.ok((await bit()) === pausedBit, '暂停时钻头和粒子应保持静止')
  await fast(4)
  assert.ok((await bit()) !== pausedBit, '推进模拟后钻头应移动')
  await page.screenshot({ path: shot('m5-drill') })
  await fast(226)
  const pipe = () => pixels(636, 255, 8, 160)
  const flowing = await pipe()
  await fast(3)
  assert.ok((await pipe()) !== flowing, '采油时管道内应有油流')
  await fast(147)
  assert.equal((await state()).status, '满井停泵')
  const stopped = await pipe()
  await fast(1)
  assert.ok((await pipe()) === stopped, '满井后管道应停止流动')
  await cash(190000)
  assert.equal((await state()).deposits.length, 1)
  await tool('建罐')
  await page.mouse.click(...xy(800, 240))
  await tool('买车')
  await cash(130000)
  const setRoute = async (mode) => {
    await tool('调度')
    await page.getByLabel('路线').selectOption(mode)
    await tool('完成')
  }
  await setRoute('入罐')
  await fast(26)
  const road = () => pixels(180, 193, 160, 46)
  const moving = await road()
  await fast(4)
  assert.ok((await road()) !== moving, '马车应向油井行进')
  await page.screenshot({ path: shot('m5-field') })
  await fast(181)
  assert.equal((await state()).tanks[0].oil, 40000)
  await cash(130000)
  await setRoute('出罐')
  await fast(212)
  assert.equal((await state()).sold, 40000)
  await tool('铺管')
  await page.mouse.move(...xy(640, 320))
  await page.mouse.down()
  await page.mouse.move(...xy(420, 430), { steps: 6 })
  await page.mouse.up()
  await fast(530)
  assert.equal((await state()).deposits.length, 2)
  await setRoute('自动')
  await tool('调度')
  await page.getByRole('spinbutton').fill('1.60')
  await page.keyboard.press('Tab')
  await tool('完成')
  assert.equal((await state()).fleet[0].threshold, 160)
  await tool('撤场')
  await tool('取消')
  assert.ok((await state()).paused)
  await tool('撤场')
  await tool('确认撤场')
  assert.equal((await state()).result.sold, 40000)
  await page.screenshot({ path: shot('round-bill') })
  await tool('查看油田')
  assert.equal((await state()).deposits.length, 3)
  await page.screenshot({ path: shot('round-map') })
  await tool('返回账单')
  for (let i = 0; i < 3; i++) {
    await tool('重新开始')
    await wait(400)
    assert.equal(await canvas.count(), 1)
    await cash(300000)
    assert.equal((await state()).deposits.length, 0)
    assert.equal((await state()).fleet.length, 0)
    if (i === 2) {
      await space()
      for (const x of [640, 420, 900]) {
        await tool('探测')
        await page.mouse.click(...xy(x, 240))
        await fast(120)
      }
      await tool('建井')
      await page.mouse.click(...xy(640, 240))
      await drag()
      await page.mouse.up()
      await fast(400)
      for (let j = 0; j < 3; j++) await tool('买车')
      for (const [x, y] of [
        [420, 430],
        [900, 510],
      ]) {
        await tool('铺管')
        await page.mouse.move(...xy(640, 320))
        await page.mouse.down()
        await page.mouse.move(...xy(x, y), { steps: 5 })
        await page.mouse.up()
        await fast(600)
      }
      assert.equal((await state()).deposits.length, 3)
      await space()
      await wait(400)
      await page.screenshot({ path: shot('round-game') })
      await fast(8390 - (await page.evaluate(() => window.controls.field.step)))
    } else await fast(8395)
    await until(() => window.hud.result !== null)
    assert.equal((await state()).left, 0)
    assert.match(await page.getByRole('dialog').innerText(), /租期届满/)
    if (i === 2) {
      const r = (await state()).result
      console.log('完整租期', r)
      assert.equal(r.step, 8400)
      assert.equal(r.remaining + r.unsold + r.sold, 3000000)
      assert.equal(r.cash, 300000 + r.revenue - Object.values(r.costs).reduce((a, b) => a + b, 0))
      assert.ok(r.sold > 2000000)
      await page.screenshot({ path: shot('round-profit') })
    }
  }
  await tool('重新开始')
  await wait(400)
  await space()
  await tool('探测')
  await page.mouse.click(...xy(640, 240))
  await fast(120)
  await tool('建井')
  await page.mouse.click(...xy(850, 240))
  // Sample interior pixels above and below the liquid surface in a controlled fixture.
  for (const fraction of [1, 0.5, 0]) {
    await page.evaluate((ratio) => {
      const f = window.controls.field
      f.deposits[0].oil = f.layout.pools[0].oil * ratio
      f.advance(1)
      window.controls.cancel()
    }, fraction)
    await wait(100)
    const colors = await page.evaluate(() => {
      const ctx = document.querySelector('canvas').getContext('2d')
      return [464, 496].map((y) => ctx.getImageData(640, y, 1, 1).data[2] > 140)
    })
    assert.deepEqual(colors, [fraction <= 0.5, fraction === 0])
    if (fraction === 0.5) await page.screenshot({ path: shot('m5-half') })
  }
  console.log('M2 探测、分支、储运、调度、撤场、复盘、截止与三轮重开通过')
  assert.deepEqual(errors, [])
  console.log('暂停、空格去重、倍速、模拟页面隐藏和恢复通过')
} finally {
  await browser.close()
  await dev?.close()
  await prod?.close()
}
