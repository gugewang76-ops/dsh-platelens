// Windows integration check. Run only against an isolated, disposable CLI profile.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const { PL_DSH_EXE, PL_DSH_ENTRY, PL_PLAYWRIGHT, PL_CHROMIUM, DSH_HOME, HOME } = process.env
assert.ok(PL_DSH_EXE && PL_DSH_ENTRY && PL_CHROMIUM && PL_PLAYWRIGHT)
assert.equal(resolve(DSH_HOME), resolve(HOME, 'dsh'))
assert.equal(process.argv[2], 'plate-sandbox')
assert.ok(/isolated-[a-f0-9]{8}$/.test(HOME))
const { chromium } = createRequire(import.meta.url)(PL_PLAYWRIGHT)
const start = Date.now()
const cli = spawn(
  PL_DSH_EXE,
  [
    '--expose-internals',
    PL_DSH_ENTRY,
    '--profile',
    process.argv[2],
    '--host',
    '127.0.0.1',
    '--port',
    '0',
    '--no-open',
  ],
  {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    cwd: HOME,
    windowsHide: true,
  },
)
let browser,
  pg,
  log = '',
  phase = 'start'
const safe = (s) =>
  s
    .replace(/token=[^\s"']+/gi, '[private]')
    .replace(/(sk-|Bearer |fixture)[^\s"']+/gi, '[fixture]')
    .slice(-1100)
const ready = new Promise((yes, no) => {
  const timer = setTimeout(() => no(Error('No loopback URL')), 45000)
  cli.once('error', (e) => {
    clearTimeout(timer)
    no(e)
  })
  cli.once('exit', () => {
    clearTimeout(timer)
    no(Error('Host exited early'))
  })
  const track = (data) => {
    log = (log + data.toString()).slice(-4096)
    const url = log.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[a-zA-Z0-9._~%+-]+/)?.[0]
    if (url) {
      clearTimeout(timer)
      yes(url)
    }
  }
  cli.stdout.on('data', track)
  cli.stderr.on('data', track)
})
try {
  const url = await ready
  console.log('PASS Windows host started in', Date.now() - start, 'ms')
  phase = 'browser'
  browser = await chromium.launchPersistentContext(resolve(HOME, 'browser-profile'), {
    timeout: 30000,
    viewport: { width: 1540, height: 1030 },
    acceptDownloads: true,
    locale: 'zh-CN',
    headless: true,
    executablePath: PL_CHROMIUM,
    args: [
      '--disable-background-networking',
      '--proxy-server=http://127.0.0.1:1',
      '--proxy-bypass-list=127.0.0.1;localhost',
    ],
  })
  console.log('Chromium', browser.browser().version())
  pg = await browser.newPage()
  const errors = []
  pg.on('pageerror', (e) => errors.push(e.message))
  await pg.route('**/*', (r) => {
    const u = new URL(r.request().url())
    return u.hostname === '127.0.0.1' || ['blob:', 'data:'].includes(u.protocol) ? r.continue() : r.abort()
  })
  pg.setDefaultTimeout(18000)
  const root = pg.locator('.plx')
  const btn = (t, space = root) => space.getByRole('button', { name: t, exact: true }).first()
  const nav = (t) => btn(t, root.locator('nav')).click()
  const shot = async (name) => {
    await pg.mouse.move(1, 1)
    await pg.evaluate(() => document.fonts.ready)
    await root.screenshot({ path: name + '.png', animations: 'disabled' })
  }
  phase = 'onboarding'
  await pg.goto(url)
  const next = pg.getByRole('button', { name: /^(继续|Continue)$/ }).first()
  if (
    await next.waitFor({ timeout: 10000 }).then(
      () => true,
      () => false,
    )
  )
    await next.click()
  await pg
    .getByText('开始使用', { exact: true })
    .first()
    .waitFor({ timeout: 5400 })
    .catch(() => {})
  await pg.keyboard.press('Escape')
  if (process.env.PL_TEST_INSTALL) {
    phase = 'install'
    const { checkInstallation } = await import('./windows-entry.mjs')
    await checkInstallation(pg, process.env.PL_TEST_INSTALL)
  }
  phase = 'plugin'
  const open = pg.getByText(/^(酶标仪数据分析助手|PlateLens)$/).first()
  await open.waitFor()
  const before = Date.now()
  await open.click()
  await root.locator('.plplate').first().waitFor()
  assert.equal(await root.locator('.plwell').count(), 96)
  assert.match(await root.locator('.plresults tbody').innerText(), /2.5 mg\/mL/)
  console.log('PASS Open through sidebar to populated workbench', Date.now() - before, 'ms')
  await shot('windows')
  phase = 'dots'
  await nav('实验库')
  await btn('打开示例', root.locator('section.method').filter({ hasText: 'CCK-8' })).click()
  await nav('图表')
  assert.match(await root.innerText(), /5.164/)
  await root.getByText('显示单孔', { exact: true }).click()
  await root.getByText('色觉友好', { exact: true }).click()
  const count = await root.locator('.plsvg [data-replicate]').count()
  assert.ok(count >= 16)
  await shot('dose')
  console.log('PASS', count, 'replicate markers, IC50 and color-safe plot')
  phase = 'download'
  await btn('导出图表').click()
  const waiting = pg.waitForEvent('download')
  await root.locator('.pldownloads button').nth(4).click()
  const download = await waiting
  await download.saveAs('dose.svg')
  const { readFile } = await import('node:fs/promises')
  const svg = await readFile('dose.svg', 'utf8')
  assert.match(svg, /空心点为单孔/)
  assert.equal(svg.split('data-replicate=').length - 1, count)
  assert.doesNotMatch(svg, /NaN|Infinity/)
  await btn('完成').click()
  phase = 'overlay'
  await root.getByLabel('选择图表').selectOption('overlay')
  await root.getByLabel('对比时间').selectOption('24')
  await root.getByLabel('对比指标').selectOption('inhibition')
  assert.match(await root.locator('.plotcard').innerText(), /3 条曲线/)
  await shot('overlay')
  await nav('结果质控')
  await btn('IC₅₀ 汇总').click()
  assert.match(await root.innerText(), /3\.986/)
  if (process.env.PL_TEST_FILES === '1') {
    phase = 'synthetic files'
    const { checkFiles } = await import('./windows-files.mjs')
    await checkFiles(pg, root)
  }
  assert.deepEqual(errors, [])
  console.log('PASS SVG download, three curves overlay, pooled results, zero page errors')
  await writeFile('passed.txt', 'Windows DSH and Chromium ' + browser.browser().version() + '\n')
} catch (e) {
  console.error('FAIL', phase, safe(String(e)))
  if (phase === 'start') console.error(safe(log))
  if (pg && !pg.isClosed()) {
    const root = pg.locator('.plx').first()
    if (await root.isVisible()) await root.screenshot({ path: 'failure.png' }).catch(() => {})
    console.log(safe((await pg.locator('body').innerText()).replaceAll(HOME, '[fixture]')))
  }
  process.exitCode = 1
} finally {
  try {
    await browser?.close()
  } finally {
    if (cli.exitCode === null) cli.kill()
  }
}
