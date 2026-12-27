import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
const out = process.env.QA || 'build/qa'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' })
try {
  const pg = await browser.newPage({ viewport: { width: 1280, height: 940 }, acceptDownloads: true })
  pg.on('console', (msg) => {
    if (['error', 'warning'].includes(msg.type())) console.log(msg.type(), msg.text().slice(0, 300))
  })
  pg.on('pageerror', (e) => console.log(e.stack.slice(0, 800)))
  await pg.goto(pathToFileURL(resolve('build/PlateLens.html')).href)
  console.log((await pg.locator('body').innerText()).slice(0, 230))
  const tab = async (t) => pg.locator('nav').getByText(t, { exact: true }).click({ timeout: 60000 })
  const shot = async (name) => {
    await pg.mouse.move(3, 3)
    await pg.evaluate(() => document.fonts.ready)
    await pg.screenshot({ animations: 'disabled', path: out + '/' + name + '.png' })
  }
  await shot('home')
  await tab('实验库')
  await shot('library')
  for (let i = 0; i < 12; i++) {
    await pg.getByText('打开示例', { exact: true }).nth(i).click()
    console.log(
      i,
      await pg.locator('h2').first().innerText(),
      await pg.locator('.plwell').count(),
      await pg.locator('.plsvg svg').count(),
    )
    if (i === 1 || i === 2 || i === 5 || i === 9 || i === 10 || i === 11) await shot('example' + i)
    if (i === 2) {
      await tab('图表')
      await shot('charts')
      for (const kind of ['mid', 'crossing', 'pooled']) {
        await pg.getByLabel('选择图表').selectOption(kind)
        await shot(kind)
      }
      await tab('结果质控')
      await shot('results')
    }
    if (i === 1) {
      await tab('布板编辑')
      await shot('layout')
      await pg.getByText('分析设置', { exact: true }).first().click()
      await pg.getByText('比较 7 种模型', { exact: true }).click()
      await shot('comparison')
      await pg.keyboard.press('Escape')
    }
    await tab('实验库')
  }
  await pg.getByText('打开示例', { exact: true }).first().click()
  for (const [width, height] of [
    [962, 745],
    [780, 800],
    [390, 845],
    [1536, 960],
  ]) {
    await pg.setViewportSize({ width, height })
    await shot('home' + width)
    console.log(
      width,
      await pg.locator('.plmain').evaluate((e) => [e.clientWidth, e.scrollWidth, e.scrollHeight]),
    )
  }
  await pg.getByLabel('切换深色').click()
  await shot('dark')
} finally {
  await browser.close()
}
