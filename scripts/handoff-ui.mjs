import { chromium } from 'playwright-core'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const { PL_AXE, PL_HANDOFF, PL_QA } = process.env
await mkdir(PL_QA, { recursive: true })
const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const home = resolve(PL_HANDOFF, 'PlateLens-' + version)
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--disable-dev-shm-usage', '--disable-background-networking', '--proxy-server=http://127.0.0.1:1'],
})
const pg = await browser.newPage({
  viewport: { width: 1320, height: 1024 },
  locale: 'zh-CN',
  acceptDownloads: true,
})
const outside = [],
  errors = []
pg.on('pageerror', (e) => errors.push(e.message.slice(-180)))
pg.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 175))
})
await pg.route('**/*', (r) => {
  if (/^(file|data|blob):/.test(r.request().url())) return r.continue()
  outside.push(new URL(r.request().url()).hostname)
  return r.abort()
})
async function audit(name) {
  if (PL_AXE) {
    const source = await readFile(PL_AXE, 'utf8')
    await pg.evaluate(source)
    const violations = await pg.evaluate(async () =>
      (
        await window.axe.run(document, {
          preload: false,
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
        })
      ).violations.map((x) => [x.id, x.nodes[0]?.target]),
    )
    assert.deepEqual(violations, [], name + ' ' + JSON.stringify(violations))
  }
}
async function inspect(name, width, height = 960) {
  await pg.setViewportSize({ width, height })
  await pg.mouse.move(2, 2)
  await pg.evaluate(() => document.fonts.ready)
  await pg.screenshot({ path: resolve(PL_QA, name + '.png'), animations: 'disabled' })
  const metrics = await pg.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
    [...document.querySelectorAll('img')].every((x) => x.naturalWidth > 0),
  ])
  assert.equal(metrics[0], metrics[1])
  assert.equal(metrics[2], true, name)
  const overflow = await pg.evaluate(() =>
    [...document.querySelectorAll('td, .scroll,pre,.toc,.case-links,.heading,nav')]
      .filter((x) => x.scrollWidth > x.clientWidth + 1)
      .map((x) => x.tagName + ' ' + x.className),
  )
  assert.deepEqual(overflow, [], name + ' ' + JSON.stringify(overflow))
  console.log('PASS page', name, metrics[0])
}
const entry = (f) => pathToFileURL(resolve(home, f)).toString()
try {
  await pg.goto(entry('快速开始.html'))
  await inspect('start', 1320, 1040)
  await inspect('tablet', 860, 880)
  await inspect('mobile', 390, 890)
  await inspect('compact', 320, 760)
  await pg.setViewportSize({ width: 1380, height: 1020 })
  await audit('start')
  await pg.locator('#dsh').screenshot({ path: resolve(PL_QA, 'install-local.png'), animations: 'disabled' })
  assert.equal(
    await pg.locator('#pluginfile').inputValue(),
    resolve(home, '发布/dsh-platelens-' + version + '.tgz'),
  )
  await pg.getByText('复制插件路径', { exact: true }).click()
  await pg.waitForFunction(() => document.querySelector('#copied').innerText.length > 0)
  await pg.getByText('复制索引', { exact: true }).click()
  await pg.waitForFunction(() => document.querySelector('#copied').innerText.length > 0)
  await pg.locator('summary').click()
  await pg.getByText('复制命令', { exact: true }).click()
  assert.match(await pg.locator('#command').inputValue(), /add .\/dsh-platelens/)
  for (const label of ['bca.xlsx', 'elisa.xlsx', 'cck.xlsx', 'PlateLens-Examples-' + version + '.zip']) {
    const el = pg.locator('a[download][href$="' + label + '"]')
    const wait = pg.waitForEvent('download')
    await el.click()
    const dl = await wait
    assert.equal(dl.suggestedFilename(), label)
    const bytes = await readFile(await dl.path())
    assert.ok(bytes.equals(await readFile(resolve(home, await el.getAttribute('href')))))
  }
  await pg.getByText('查看原始 SHA-256 校验清单', { exact: false }).click()
  await pg.waitForURL(entry('发布/SHA256SUMS'))
  assert.equal(
    (await pg.locator('body').textContent()).trim(),
    (await readFile(resolve(home, '发布/SHA256SUMS'), 'utf8')).trim(),
  )
  console.log('PASS four download controls, checksum view and copy feedback')
  for (const f of ['GUIDE', 'INSTALL', 'METHODS', 'PRIVACY', 'VERIFICATION']) {
    await pg.goto(entry('docs/' + f + '.html'))
    await inspect(f, 1050, 830)
    await inspect(f + '-small', 390, 815)
    await inspect(f + '-compact', 320, 740)
    await audit(f)
    if (await pg.locator('.toc').count()) {
      await pg.locator('.toc summary').click()
      const link = pg.locator('.toc a').last()
      const hash = await link.getAttribute('href')
      await link.click()
      await pg.waitForURL(entry('docs/' + f + '.html') + hash)
      assert.ok(await pg.locator(hash).count())
    }
  }
  await pg.goto(entry('快速开始.html'))
  await pg.getByRole('link', { name: /打开离线助手/ }).click()
  await pg.locator('.plwell').nth(95).waitFor()
  assert.match(await pg.locator('.plresults tbody').innerText(), /2.5 mg\/mL/)
  assert.deepEqual(outside, [])
  assert.deepEqual(errors, [])
  console.log('PASS offline workbench and no external calls')
} finally {
  await browser.close()
}
