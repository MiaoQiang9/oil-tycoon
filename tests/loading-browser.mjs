import assert from 'node:assert/strict'
import { preview } from 'vite'
import { launchBrowser } from './launch-browser.mjs'

const server = await preview({ base: '/oil-tycoon/', preview: { host: '127.0.0.1', port: 0 } })
const browser = await launchBrowser()
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  p.setDefaultTimeout(8000)
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  const hold = new Map()
  for (const key of ['frontier-sky', 'red-rock', 'workshop', 'valley']) {
    hold.set(key, Promise.withResolvers())
  }
  let fail = true
  let engines = 0
  p.on('request', req => {
    if (req.url().includes('/phaser-')) engines++
  })
  await p.route('**/*.webp', async route => {
    const name = route.request().url().split('/').pop()
    for (const [key, gate] of hold) {
      if (!name.startsWith(key + '-')) continue
      await gate.promise
      if (key === 'workshop' && fail) return route.abort()
    }
    await route.continue()
  })
  const button = name => p.getByRole('button', { name, exact: true })
  const waiting = async selector => {
    await p.locator('.arrival').waitFor()
    await p.waitForTimeout(250)
    assert.equal(await p.locator(selector).count(), 0)
  }
  await p.goto(server.resolvedUrls.local[0], { waitUntil: 'domcontentloaded' })
  await waiting('.title-screen')
  hold.get('frontier-sky').resolve()
  await button('开始游戏').click()
  await waiting('.avenue')
  hold.get('red-rock').resolve()
  await button('科技工坊').click()
  await waiting('.workshop')
  hold.get('workshop').resolve()
  await button('重新加载').waitFor()
  fail = false
  await button('重新加载').click()
  await button('回到小镇').click()
  await button('拍卖行').click()
  await button('回到小镇').click()
  await button('返回首页').click()
  assert.equal(engines, 0)
  await button('独立局与教学').click()
  await waiting('canvas, header')
  hold.get('valley').resolve()
  await p.getByRole('dialog').waitFor()
  assert.equal(engines, 1)
  assert.ok(await p.locator('canvas').evaluate(canvas =>
    canvas.getContext('2d').getImageData(500, 150, 1, 1).data[3] === 255))
  assert.deepEqual(errors, [])
  console.log('冷启动、图片延迟、失败重试、场景切换、油田首帧通过')
} finally {
  await browser.close()
  await server.close()
}
