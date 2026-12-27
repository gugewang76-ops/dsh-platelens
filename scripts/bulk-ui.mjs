import { chromium } from 'playwright-core'
import { mkdir, stat } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const dir = process.env.PL_QA || 'build/qa',
  out = dir
await mkdir(out, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--disable-background-networking', '--proxy-server=http://127.0.0.1:1'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 970 }, acceptDownloads: true })
const errors = [],
  downloads = []
page.setDefaultTimeout(32000)
page.on('pageerror', (e) => errors.push(e.message))
page.on('download', (e) => downloads.push(e.suggestedFilename()))
const scope = page.locator('.plx'),
  dialog = scope.getByRole('dialog')
const hit = (name, box = scope) => box.getByRole('button', { name, exact: true }).first().click()
const getBook = () => dialog.locator('.pldownloads button').first().click()
try {
  await page.goto(pathToFileURL(resolve('build/PlateLens.html')).href)
  await hit('导入数据')
  const n = performance.now()
  await dialog.locator('input[type=file]').setInputFiles(dir + '/scale-128.json')
  await hit('打开项目', dialog)
  await scope.locator('.plwell').nth(383).waitFor()
  console.log('PASS open project in browser', Math.round(performance.now() - n), 'ms')
  await hit('导出结果')
  assert.match(await dialog.innerText(), /16256/)
  await getBook()
  await dialog.getByRole('progressbar').waitFor()
  await hit('取消生成', dialog)
  await dialog.getByText('已取消生成工作簿').waitFor()
  assert.equal(downloads.length, 0)
  console.log('PASS cancel before download')
  const t = performance.now()
  const dl = page.waitForEvent('download')
  await getBook()
  await dialog.getByRole('progressbar').waitFor()
  await page.screenshot({ path: out + '/export.png' })
  await (await dl).saveAs(out + '/browser-output.xlsx')
  assert.equal(downloads.length, 1)
  assert.ok((await stat(out + '/browser-output.xlsx')).size > 1000000)
  console.log('PASS export new workbook in browser', Math.round(performance.now() - t), 'ms')
  assert.deepEqual(errors, [])
} catch (e) {
  console.log('FAIL', e.message.slice(0, 400), errors.slice(0, 3), (await scope.innerText()).slice(-290))
  process.exitCode = 1
} finally {
  await browser.close()
}
