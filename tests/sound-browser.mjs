import assert from 'node:assert/strict'
import { launchBrowser, shot } from './launch-browser.mjs'
import { preview } from 'vite'

const pages = process.argv.includes('--pages')
const live = pages && process.env.PAGES_URL
const server = live
  ? null
  : await preview({
      base: pages ? '/oil-tycoon/' : '/',
      appType: 'mpa',
      preview: { host: '127.0.0.1', port: 0 },
    })
const url = live || server.resolvedUrls.local[0]
console.log(url)
const browser = await launchBrowser()
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
  })
  page.setDefaultTimeout(live ? 30000 : 10000)
  const errors = []
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(response.url())
    if (pages && !response.url().startsWith(url)) errors.push(response.url())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(() => {
    window.players = []
    window.effects = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer) window.effects.push({ offset: args[1], loop: this.loop })
      return start.apply(this, args)
    }
    window.Audio = class extends Audio {
      constructor(...args) {
        super(...args)
        window.players.push(this)
      }
    }
  })
  const button = (name) => page.getByRole('button', { name, exact: true }).click()
  const waitFor = (music, wind) =>
    page.waitForFunction(
      ([m, w]) => {
        const [song, air] = window.players
        return window.players.length === 2 && song.paused === !m && air.paused === !w
      },
      [music, wind],
    )
  await page.goto(url)
  await waitFor(false, false)
  await page.getByRole('heading', { name: '旷野油商' }).waitFor()
  assert.equal(await page.locator('canvas').count(), 0)
  assert.equal(await page.evaluate(() => localStorage.getItem('oil.round')), null)
  await page.screenshot({ path: shot('title'), scale: 'css' })
  await button('开始游戏')
  await page.getByRole('button', { name: '拍卖行' }).waitFor()
  assert.equal(await page.locator('canvas').count(), 0)
  const board = page.getByRole('button', { name: '公告栏' })
  await board.focus()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: '回到小镇' }).waitFor()
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === '公告栏')
  await button('科技工坊')
  await page.waitForFunction(() => window.effects.some(e => e.offset === 0.07))
  assert.ok(await page.evaluate(() => window.effects.some(e => e.offset === 0.38)))
  await button('岩石钻头')
  await button('查看钻探速度')
  await button('升级')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '升级', exact: true }).waitFor()
  await button('勘探范围')
  await page.screenshot({ path: shot('workshop'), scale: 'css' })
  const workshopState = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('oil.campaign.v1')).state)
  assert.equal((await workshopState()).balances[0], 300000)
  for (let i = 1; i <= 2; i++) {
    await button('升级')
    await button('确认购买')
    const campaign = await workshopState()
    assert.equal(campaign.levels[0], i)
    assert.equal(campaign.balances[0], i === 1 ? 280000 : 245000)
  }
  assert.ok(await page.getByRole('button', { name: '已满级', exact: true }).isDisabled())
  await button('管网流量')
  assert.ok(await page.getByRole('button', { name: '可投资资金不足' }).isDisabled())
  await button('回到小镇')
  await button('拍卖行')
  await page.getByRole('button', { name: '确认参拍' }).waitFor()
  assert.equal(await page.locator('.lot:disabled .geology').count(), 4)
  await button('回到小镇')
  await button('返回首页')
  await button('继续战役')
  await button('返回首页')
  await button('独立局与教学')
  await button('开始教学')
  await waitFor(true, true)
  // 16:10 high-DPI desktop: HUD and canvas must agree on CSS pixel coordinates.
  const box = await page.locator('canvas').boundingBox()
  assert.ok(Math.abs(box.width - 1440) < 2 && Math.abs(box.y - 45) < 2)
  assert.equal(await page.evaluate(() => devicePixelRatio), 2)
  await button('探测')
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 3)
  await page.waitForFunction(() => {
    const scan = JSON.parse(localStorage.getItem('oil.round'))?.state.surveys?.[0]
    return scan && Math.abs(scan.x - 320) <= 1 && scan.found === undefined
  })
  await page.screenshot({ path: shot('m5-surveyor') })
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem('oil.round'))?.state.surveys?.[0]?.found === 1,
  )
  await page.waitForFunction(() => window.effects.some(e => e.offset === 4.54 && !e.loop))
  assert.ok(await page.evaluate(() => window.effects.some(e => e.loop && e.offset === 6.84)))
  await page.screenshot({ path: shot('m5-oil') })
  await page.waitForFunction(() => window.players.every((p) => p.loop && p.currentTime > 0.1))
  await page.evaluate(() =>
    window.players.forEach((p) => {
      p.currentTime = p.duration - 0.2
    }),
  )
  await page.waitForFunction(() =>
    window.players.every((p) => p.currentTime > 0.1 && p.currentTime < 3),
  )
  await button('声音设置')
  const panel = await page.locator('.mixer').boundingBox()
  assert.ok(
    panel.x >= box.x &&
      panel.x + panel.width <= box.x + box.width &&
      panel.y + panel.height <= box.y + box.height,
  )
  const slider = page.getByRole('slider', { name: '背景音乐' })
  await slider.press('Home')
  await waitFor(false, true)
  await slider.press('ArrowRight')
  await waitFor(true, true)
  assert.equal(await page.evaluate(() => window.players[0].volume), 0.01)
  await button('全部静音')
  await waitFor(false, false)
  const count = await page.evaluate(() => window.effects.length)
  await button('取消静音')
  assert.equal(await page.evaluate(() => window.effects.length), count)
  await waitFor(true, true)
  await page.screenshot({ path: shot('m5-sound') })
  await page.keyboard.press('Escape')
  await button('暂停')
  await waitFor(false, false)
  await button('继续')
  await waitFor(true, true)
  const visibility = (hidden) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value })
      document.dispatchEvent(new Event('visibilitychange'))
    }, hidden)
  await visibility(true)
  await waitFor(false, false)
  await visibility(false)
  await waitFor(false, false)
  await button('继续')
  await waitFor(true, true)
  await button('返回首页')
  await button('继续战役')
  await waitFor(true, false)
  await button('声音设置')
  await page.getByRole('slider', { name: '环境音效' }).press('End')
  await page.getByRole('slider', { name: '操作音效' }).press('Home')
  await page.reload()
  await waitFor(false, false)
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('oil.audio.v1'))), {
    music: 1,
    wind: 100,
    effects: 0,
    muted: false,
  })
  assert.equal((await workshopState()).levels[0], 2)
  await button('继续独立局')
  await button('声音设置')
  assert.equal(await page.getByRole('slider', { name: '背景音乐' }).inputValue(), '1')
  assert.equal(await page.getByRole('slider', { name: '环境音效' }).inputValue(), '100')
  assert.equal(await page.getByRole('slider', { name: '操作音效' }).inputValue(), '0')
  assert.equal(await page.evaluate(() => window.effects.length), 0)
  assert.deepEqual(errors, [])
  console.log('高分屏坐标、音频解码、播放、音量、静音、暂停、场景切换和偏好保存通过')
} finally {
  await browser.close()
  await server?.close()
}
