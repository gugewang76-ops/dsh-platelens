import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const start = performance.now()
const mode = process.argv[2] || 'default'
const args = ['--disable-background-networking', '--proxy-server=http://127.0.0.1:1']
if (mode === 'memory') args.push('--disable-dev-shm-usage', '--disable-gpu')
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args,
})
const stamp = (t) => Math.round(performance.now() - t)
console.log('Browser launch', stamp(start), 'ms')
try {
  for (let run = 0; run < 3; run++) {
    const t = performance.now(),
      log = { run, mode }
    const pg = await browser.newPage({ viewport: { width: 1300, height: 900 } })
    pg.setDefaultTimeout(75000)
    pg.on('pageerror', (e) => console.error('browser error', e.message))
    await pg.addInitScript(() => {
      window.work = []
      new PerformanceObserver((list) =>
        window.work.push(...list.getEntries().map((e) => [Math.round(e.startTime), Math.round(e.duration)])),
      ).observe({ type: 'longtask', buffered: true })
    })
    log.page = stamp(t)
    const elapsed = async (fn) => {
      const at = performance.now()
      await fn()
      return stamp(at)
    }
    log.goto = await elapsed(() => pg.goto(pathToFileURL(resolve('build/PlateLens.html')).href))
    const btn = (t) => pg.getByRole('button', { name: t, exact: true }).first()
    log.mounted = await elapsed(() => btn('导入数据').waitFor())
    log.fonts = await elapsed(() => pg.evaluate(() => document.fonts.ready))
    log.raf = await elapsed(() =>
      pg.evaluate(
        () =>
          new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(null)))),
      ),
    )
    log.import = await elapsed(async () => {
      await btn('导入数据').click()
      await pg.getByRole('dialog').waitFor()
    })
    log.layout = await elapsed(async () => {
      await btn('取消').click()
      await btn('布板编辑').click()
      await btn('规则填充').waitFor()
    })
    log.charts = await elapsed(async () => {
      await btn('图表').click()
      await pg.getByLabel('选择图表').waitFor()
    })
    log.long = await pg.evaluate(() => window.work.slice(0, 7))
    log.total = stamp(t)
    console.log(JSON.stringify(log))
    await pg.close()
  }
} finally {
  await browser.close()
}
