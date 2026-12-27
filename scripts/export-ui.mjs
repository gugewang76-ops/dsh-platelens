// End-to-end checks with synthetic data and offline HTML, no external requests.
import { chromium } from 'playwright-core'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { assays, restore } from '../src/project.js'
import { analyze } from '../src/engine.js'
import { demo } from '../src/demo.js'
import { workbook } from '../src/read.js'
const dir = process.env.PL_QA || 'build/qa/all-exports'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--disable-background-networking', '--proxy-server=http://127.0.0.1:1'],
})
const context = await browser.newContext({
  viewport: { width: 1340, height: 1010 },
  acceptDownloads: true,
  locale: 'zh-CN',
})
const pg = await context.newPage(),
  view = await context.newPage()
const remote = [],
  issues = []
pg.setDefaultTimeout(36000)
context.on('pageerror', (e) => issues.push(e.message))
for (const page of [pg, view]) page.on('pageerror', (e) => issues.push(e.message))
await context.route('**/*', (r) => {
  if (/^(file|data|blob):/.test(r.request().url())) return r.continue()
  remote.push(r.request().url().slice(0, 60))
  return r.abort()
})
const root = pg.locator('.plx'),
  dialog = root.getByRole('dialog')
const hit = (name, base = root) => base.getByRole('button', { name, exact: true }).first().click()
const nav = (name) => hit(name, root.locator('nav'))
let count = 0,
  mode = ''
try {
  await pg.goto(pathToFileURL(resolve('build/PlateLens.html')).href)
  await root.locator('.plplate').first().waitFor()
  await pg.evaluate(() => document.fonts.ready)
  for (const [k, q] of Object.entries(assays)) {
    if (process.env.PL_CASE && process.env.PL_CASE !== k) continue
    mode = k
    await nav('实验库')
    await hit(
      '打开示例',
      root.locator('section.method').filter({ has: pg.getByRole('heading', { name: q.title, exact: true }) }),
    )
    const reference = analyze(demo(k))
    await nav('图表')
    const types = root.getByLabel('选择图表')
    const keys = await types.locator('option').evaluateAll((a) => a.map((o) => o.value))
    const selected = await types.inputValue()
    for (const key of keys) {
      await types.selectOption(key)
      const display = root.locator('.plsvg svg').first()
      if (!(await display.count())) {
        assert.match(await root.innerText(), /没有可绘制的点/)
        continue
      }
      const svg = await display.evaluate((e) => e.outerHTML)
      assert.doesNotMatch(svg, /\bNaN\b|\bInfinity\b|undefined/)
      assert.ok((await display.locator('title').count()) > 0)
      if (['dose', 'cal', 'clearance', 'overlay'].includes(key)) {
        const log = root.getByLabel('对数横轴')
        if (await log.isVisible()) {
          const prior = await log.isChecked()
          await log.setChecked(!prior)
          assert.doesNotMatch(await display.evaluate((e) => e.outerHTML), /\bNaN\b|\bInfinity\b/)
          await log.setChecked(prior)
        }
      }
      count++
    }
    await types.selectOption(selected)
    await hit('导出图表')
    const files = ['xlsx', 'csv', 'html', 'json', 'svg']
    for (const [i, ext] of files.entries()) {
      const future = pg.waitForEvent('download')
      await dialog.locator('.pldownloads button').nth(i).click()
      const dl = await future
      await dl.saveAs(dir + '/' + k + '.' + ext)
      assert.equal(await dl.failure(), null)
    }
    await hit('完成', dialog)
    const load = (ext) => readFile(dir + '/' + k + '.' + ext)
    const book = workbook(await load('xlsx'), 'check.xlsx')
    assert.deepEqual(
      book.slice(-2).map((f) => f.sheet),
      ['图表快照', '孔板快照'],
    )
    const sample = book.find((x) => x.sheet === '样本结果').grid
    assert.equal(sample.length, reference.samples.length + 1)
    for (let i = 0; i < reference.samples.length; i++)
      assert.equal(sample[i + 1][20] ?? null, reference.samples[i].value)
    const rep = restore((await load('json')).toString())
    assert.equal(rep.mode, k)
    assert.ok(rep.demo)
    assert.deepEqual(
      analyze(rep).samples.map((s) => s.value),
      reference.samples.map((s) => s.value),
    )
    await view.goto(pathToFileURL(resolve(dir + '/' + k + '.html')).href)
    assert.equal(await view.locator('script,a,iframe,form').count(), 0)
    assert.equal(await view.locator('figure svg').count(), 2)
    assert.equal(await view.locator('svg [data-source-line]').count(), 0)
    assert.ok((await view.locator('body').innerText()).includes('模拟数据'))
    if (k === 'elisa') assert.ok(!(await view.locator('body').innerText()).includes(rep.cfg.manual))
    await view.pdf({ path: dir + '/' + k + '.pdf', printBackground: true, preferCSSPageSize: true })
    if (['elisa', 'bca', 'cck', 'ldh'].includes(k)) {
      await view.screenshot({ path: dir + '/' + k + '-report.png' })
      await view.setViewportSize({ width: 390, height: 844 })
      assert.ok(await view.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      await view.setViewportSize({ width: 1340, height: 1010 })
    }
    console.log(
      'PASS',
      k,
      reference.samples.length,
      'groups',
      keys.length,
      'chart options, 5 downloads + PDF',
    )
  }
  assert.deepEqual(remote, [])
  assert.deepEqual(issues, [])
  console.log('PASS checked', count, 'rendered charts, no page errors, no external requests')
  await writeFile(dir + '/results.json', JSON.stringify({ charts: count, issues, remote }, null, 2))
} catch (e) {
  console.error('FAIL', mode, String(e.stack).slice(0, 850))
  await pg.screenshot({ path: dir + '/failed.png' }).catch(() => {})
  process.exitCode = 1
} finally {
  await browser.close()
}
