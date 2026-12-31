import { chromium, webkit } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const target = process.env.BROWSER_CHANNEL || 'chrome'
const executablePath = process.env.BROWSER_EXECUTABLE_PATH
let folder = '.playwright'
export const shot = (name) => join(folder, name + '.png')

export async function launchBrowser() {
  if (!['chrome', 'msedge', 'webkit'].includes(target))
    throw Error('请选择 chrome、msedge 或 webkit')
  const browser =
    target === 'webkit'
      ? await webkit.launch({ executablePath })
      : await chromium.launch(executablePath ? { executablePath } : { channel: target })
  if (target !== 'chrome' || executablePath)
    folder = join('.playwright', target + '-' + browser.version())
  mkdirSync(folder, { recursive: true })
  console.log(target, browser.version(), process.platform)
  return browser
}
