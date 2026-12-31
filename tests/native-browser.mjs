import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'
import { preview } from 'vite'

// Native Safari uses the W3C WebDriver protocol, not Playwright's WebKit binary.
const chrome = process.argv.includes('--chrome')
if (!chrome && process.platform !== 'darwin') throw Error('Safari 实测需要 macOS 和 safaridriver')
const socket = createServer()
await new Promise((resolve) => socket.listen(0, '127.0.0.1', resolve))
const { port } = socket.address()
await new Promise((resolve) => socket.close(resolve))
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const driver = spawn(
  chrome ? 'chromedriver' : '/usr/bin/safaridriver',
  chrome ? ['--port=' + port] : ['-p', String(port)],
  { stdio: 'inherit', windowsHide: true },
)
let driverError, session
driver.once('error', (error) => {
  driverError = error
})
async function request(method, path, body) {
  const response = await fetch('http://127.0.0.1:' + port + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  })
  const { value } = await response.json()
  if (!response.ok || value?.error) throw Error(value?.message || response.statusText)
  return value
}
async function until(fn, description, timeout = 10000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    if (driverError) throw driverError
    if (driver.exitCode !== null) throw Error('WebDriver 已退出，请检查自动化权限')
    const result = await fn()
    if (result) return result
    await sleep(120)
  }
  throw Error('等待超时 ' + description)
}
const post = (path, body = {}) => request('POST', '/session/' + session + path, body)
const js = (script, ...args) => post('/execute/sync', { script, args })
async function click(label) {
  const element = await until(
    () =>
      js(
        `
    return Array.from(document.querySelectorAll('button')).find(b=>
      !b.disabled && !b.closest('[inert]') && b.getClientRects().length &&
      (b.getAttribute('aria-label')===arguments[0] || b.innerText.trim()===arguments[0])) || null
  `,
        label,
      ),
    label,
  )
  await post('/element/' + element['element-6066-11e4-a52e-4f735466cecf'] + '/click')
}
async function point(y, end) {
  const canvas = await js(
    "const b=document.querySelector('canvas').getBoundingClientRect();return [b.x+b.width/2,b.y,b.height]",
  )
  const move = (row, duration = 0) => ({
    type: 'pointerMove',
    origin: 'viewport',
    x: Math.round(canvas[0]),
    y: Math.round(canvas[1] + (canvas[2] * row) / 720),
    duration,
  })
  await post('/actions', {
    actions: [
      {
        type: 'pointer',
        id: 'mouse',
        parameters: { pointerType: 'mouse' },
        actions: [
          move(y),
          { type: 'pointerDown', button: 0 },
          ...(end ? [move(end, 250)] : []),
          { type: 'pointerUp', button: 0 },
        ],
      },
    ],
  })
}
try {
  await until(() => request('GET', '/status').catch(() => false), 'WebDriver')
  const started = await request('POST', '/session', {
    capabilities: {
      alwaysMatch: chrome
        ? {
            browserName: 'chrome',
            'goog:chromeOptions': {
              binary: process.env.BROWSER_EXECUTABLE_PATH,
              args: ['--headless=new'],
            },
          }
        : { browserName: 'safari' },
    },
  })
  session = started.sessionId
  console.log(
    started.capabilities.browserName,
    started.capabilities.browserVersion,
    started.capabilities.platformName,
  )
  await post('/url', { url: server.resolvedUrls.local[0] })
  await click('独立局与教学')
  await click('开始教学')
  await click('暂停')
  assert.ok(
    await js(
      "const b=document.querySelector('canvas').getBoundingClientRect();return Math.abs(b.width/b.height-16/9)<.01",
    ),
  )
  await click('探测')
  await point(240)
  await click('建井')
  await point(240)
  await point(240, 480)
  await click('买车')
  await click('2×')
  await click('继续')
  await until(
    () => js("return document.body.innerText.includes('首笔油款到账')"),
    '首笔油款',
    35000,
  )
  await click('完成教学')
  await click('暂停')
  await click('声音设置')
  await click('全部静音')
  await post('/refresh')
  await click('继续独立局')
  await click('声音设置')
  await click('取消静音')
  await click('进入小镇')
  await click('拍卖行')
  await click('确认参拍')
  await until(() => js("return document.body.innerText.includes('轮到你了')"), '竞价')
  console.log('生产包画布、拖管、首单、存档、静音偏好与战役入口通过')
} finally {
  try {
    if (session) await request('DELETE', '/session/' + session)
  } finally {
    driver.kill()
    await server.close()
  }
}
