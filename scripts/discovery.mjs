import { prepareTestWorkspace } from './onboard.mjs'
import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
const { PL_DIR, PL_QA, PL_URL, PL_MARKET, PL_COMMIT } = process.env
if (
  !PL_DIR?.includes('/host/') ||
  process.env.DSH_HOME !== PL_DIR + '/h/.dsh' ||
  new URL(PL_URL).hostname !== '127.0.0.1'
)
  throw Error('Run only in the isolated test profile')
const prod = PL_MARKET === 'public'
let indexUrl = 'https://raw.githubusercontent.com/gugewang76-ops/dsh-platelens/main/index.json',
  server
if (prod) {
  if (process.env.PL_SOURCE === 'cdn')
    indexUrl = 'https://cdn.jsdelivr.net/gh/gugewang76-ops/dsh-platelens@main/index.json'
  const list = await (await fetch(indexUrl, { signal: AbortSignal.timeout(15000) })).json()
  assert.equal(list.plugins.length, 1)
  const plugin = list.plugins[0]
  assert.equal(plugin.name, 'dsh-platelens')
  assert.equal(plugin.versions.length, 1)
  assert.deepEqual(plugin.versions[0].source, {
    type: 'git',
    url: 'https://github.com/gugewang76-ops/dsh-platelens',
    commit: PL_COMMIT,
  })
} else {
  const path = resolve(PL_DIR, 'index.json')
  const result = spawnSync(process.execPath, [
    'scripts/market-index.mjs',
    'a'.repeat(40),
    path,
    String(Math.floor(Date.now() / 1000)),
  ])
  if (result.status !== 0) throw Error('Cannot build index fixture')
  const file = await readFile(path)
  server = createServer((_, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(file)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  indexUrl = 'http://127.0.0.1:' + server.address().port + '/index.json'
}
const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: [
    '--disable-background-networking',
    '--proxy-server=http://127.0.0.1:1',
    '--proxy-bypass-list=127.0.0.1;localhost',
  ],
})
const pg = await browser.newPage({ viewport: { width: 1490, height: 940 }, locale: 'zh-CN' })
pg.setDefaultTimeout(26000)
const text = (t) => pg.getByText(t, { exact: true }).first()
const btn = (t) => pg.getByRole('button', { name: t, exact: true }).first()
async function snap(name) {
  await pg.mouse.move(1, 1)
  await pg.screenshot({ path: PL_QA + '/' + name + '.png', animations: 'disabled' })
}
const scrub = (s) =>
  s.replace(/(?:token=|Bearer )[^\s]+/g, '[redacted]').replace(/https?:\/\/127.0.0.1:\d+[^ ]*/g, '[local]')
try {
  await pg.goto(PL_URL)
  await prepareTestWorkspace(pg)
  await text('插件').click()
  await text('实验性插件').waitFor()
  await text('自定义插件索引').waitFor({ timeout: 15000 })
  const widget = text('自定义插件索引').locator('xpath=ancestor::*[.//button[@role="switch"]][1]')
  await widget.getByRole('switch').first().click()
  await text('发现').click({ timeout: 15000 })
  await text('添加索引源').click()
  await pg.getByPlaceholder('https://example.com/index.json').fill(indexUrl)
  await btn('添加').click()
  await pg.keyboard.press('Escape')
  const search = pg.getByPlaceholder('搜索插件')
  await search.waitFor({ timeout: 16000 })
  for (const term of [
    '酶标仪数据分析助手',
    'PlateLens',
    'BCA',
    'ELISA',
    'CCK-8',
    'IC50',
    'CCK8',
    'LDH',
    '双荧光素酶',
    '标准曲线',
    '384孔板',
    'Bradford',
    'DPPH',
    'MTT',
  ]) {
    await search.fill('unrelatedtextzzzzz')
    await text('没有符合条件的插件').waitFor()
    await search.fill(term)
    await text('酶标仪数据分析助手 · PlateLens').waitFor()
    console.log('PASS search', term)
  }
  await search.fill('酶标仪')
  await text('酶标仪数据分析助手 · PlateLens').waitFor()
  await snap('search')
  if (prod) {
    await text('酶标仪数据分析助手 · PlateLens').click()
    await text('安装').waitFor()
    await snap('details')
    await text('安装').click()
    const approval = pg.getByRole('dialog').first()
    await approval.waitFor()
    await snap('approval')
    await approval.getByText('安装', { exact: true }).last().click()
    const activate = text('立即启用')
    const installError = text('插件安装失败')
    await activate.or(installError).first().waitFor({ timeout: 115000 })
    if (await installError.isVisible()) throw Error('DSH package installation failed')
    await snap('downloaded')
    await text('立即启用').click()
    await text('酶标仪数据分析助手').waitFor({ timeout: 55000 })
    await snap('installed')
    await text('酶标仪数据分析助手').click()
    await pg.locator('.plwell').nth(95).waitFor()
    assert.match(await pg.locator('.plresults tbody').innerText(), /2.5 mg\/mL/)
    await snap('running')
    console.log('PASS installed through Discover')
  }
} catch (e) {
  console.log('FAIL', scrub(e.message).slice(0, 315))
  console.log(scrub(await pg.locator('body').innerText()).slice(-830))
  const title = text('自定义插件索引')
  if (await title.count())
    console.log(
      'Index controls',
      scrub(await title.evaluate((el) => el.parentNode.parentNode.outerHTML.slice(-830))),
    )
  await snap('inspection')
  process.exitCode = 1
} finally {
  await browser.close()
  server?.close()
}
