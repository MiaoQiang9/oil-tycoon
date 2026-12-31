import { chromium } from 'playwright-core'
import { createServer, preview } from 'vite'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const dev = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } })
await dev.listen()
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto(dev.resolvedUrls.local[0] + 'tests/fixture.html')
  await page.waitForFunction(() => window.controls && window.hud.elapsed >= 150)
  const sample = () =>
    page.evaluate(async () => {
      const ctx = document.querySelector('canvas').getContext('2d')
      const draw = ctx.drawImage
      let count = 0
      ctx.drawImage = function (...args) {
        count++
        return draw.apply(this, args)
      }
      const start = performance.now()
      let frames = 0
      while (performance.now() - start < 1000) {
        await new Promise(requestAnimationFrame)
        frames++
      }
      delete ctx.drawImage
      return { frames, images: count }
    })
  const empty = await sample()
  console.log('empty', empty)
  assert.equal(empty.images, 0, 'idle field must retain the canvas')
  await page.getByRole('button', {name:'探测'}).click()
  await page.mouse.click(640,240)
  assert.ok((await sample()).images > 0, 'surveyor must animate without wells')
  await page.waitForFunction(() => window.controls.field.surveys[0]?.found === 1)
  await page.waitForTimeout(100)
  const surveyed = await sample()
  console.log('surveyed', surveyed)
  assert.equal(surveyed.images, 0, 'completed survey must return to idle')
  await page.getByLabel('暂停').click()
  await page.evaluate(() => {
    const c = window.controls
    const f = c.field
    function send(cmd) {
      const error = f.submit(++c.seq, cmd)
      if (error) throw Error(error)
    }
    send({ kind: '建井', at: { x: 320, depth: 0 } })
    send({ kind: '铺管', well: 0, version: 1, at: { x: 320, depth: 120 } })
    for (let i = 0; i < 3; i++) send({ kind: '买车' })
    f.advance(550)
    c.cancel()
  })
  await page.waitForTimeout(150)
  const paused = await sample()
  console.log('paused', paused)
  assert.equal(paused.images, 0, 'paused field must retain the canvas')
  const frame = () => page.evaluate(() => document.querySelector('canvas').toDataURL())
  const original = await frame()
  await page.getByRole('button', { name: '探测', exact: true }).click()
  await page.mouse.move(470, 410)
  await page.waitForTimeout(120)
  assert.ok((await frame()) !== original, 'paused preview must paint')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(120)
  assert.ok((await frame()) === original, 'cancelling must restore the paused frame')
  await page.getByLabel('继续').click()
  const active = await sample()
  console.log('active', active)
  assert.ok(active.images > 0)
  await page.getByLabel('暂停').click()
  const result = await page.evaluate(async () => {
    const { Field } = await import('/src/sim/field.ts')
    const { forecast } = await import('/src/sim/rail.ts')
    const { validateBalances } = await import('/src/runtime/Saves.ts')
    const runs = []
    let total = 0
    for (let i = 0; i < 11; i++) {
      const f = new Field({ m3: true, random: false, economy: 2, seed: 731 })
      const submit = (cmd) => {
        const error = f.submit(f.actions.length + 1, cmd)
        if (error) throw Error(error)
      }
      for (const x of [210, 320]) {
        submit({ kind: '建井', at: { x, depth: 0 } })
        submit({ kind: '铺管', well: f.wells.length - 1, version: 1, at: { x, depth: 120 } })
      }
      for (let j = 0; j < 3; j++) submit({ kind: '买车' })
      f.advance(650)
      const start = performance.now()
      const capacity = forecast(f)
      const mid = performance.now()
      f.advance(f.left)
      const end = performance.now()
      validateBalances(f)
      if (i) runs.push([mid - start, end - mid])
      total += f.cash + capacity
    }
    const median = (k) => {
      const a = runs.map((row) => row[k]).sort((a, b) => a - b)
      return ((a[4] + a[5]) / 2).toFixed(2)
    }
    return { forecastMs: median(0), leaseMs: median(1), total }
  })
  console.log(result)
  assert.equal(result.total, 10769440, 'fixed seed cash and rail forecast changed')
  const prod = await preview({ preview: { host: '127.0.0.1', port: 0 } })
  try {
    const url = prod.resolvedUrls.local[0]
    const setup = await browser.newPage()
    await setup.goto(url)
    await setup.getByRole('dialog').getByRole('button', {name:'进入小镇'}).click()
    await setup.getByRole('button', { name: '模式选择' }).waitFor()
    const town = await browser.newPage({ storageState: await setup.context().storageState() })
    const scripts = []
    town.on('request', (req) => {
      if (req.resourceType() === 'script') scripts.push(req.url())
    })
    await town.goto(url)
    await town.getByRole('button', { name: '继续战役' }).waitFor()
    const engine = () => scripts.filter((url) => url.includes('/phaser-')).length
    assert.equal(engine(), 0, 'campaign menu should defer the engine')
    await town.getByRole('button', { name: /继续独立局|独立局与教学/ }).click()
    await town.getByRole('dialog').waitFor()
    assert.equal(engine(), 1, 'field should load the engine only once')
    console.log('战役入口延迟加载油田引擎通过')
  } finally {
    await prod.close()
  }
  const files = readdirSync('dist/assets').filter((name) => name.endsWith('.js'))
  for (const name of files) {
    const data = readFileSync('dist/assets/' + name)
    console.log(name, data.length, gzipSync(data).length)
  }
} finally {
  await browser.close()
  await dev.close()
}
