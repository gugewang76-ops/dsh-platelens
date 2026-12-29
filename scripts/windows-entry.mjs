// Extra entry-point coverage for scripts/windows.mjs in a clean throwaway profile.
// No user profile or persistent DSH configuration is accepted by the caller.
import assert from 'node:assert/strict'
import { readFile, realpath } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve, basename } from 'node:path'

const pkg = 'dsh-platelens'
const expected = 'ead0256060f526b0a16e8731e270558ee9000094df7ff7cd6f21d564f00096f2'
const source = 'https://raw.githubusercontent.com/gugewang76-ops/dsh-platelens/main/index.json'
const owner = 'gugewang76-ops'
const commit = '9f3a57ba12511bde221f3fc200061f962d39c908'
const keys = [
  '酶标仪数据分析助手',
  'PlateLens',
  'BCA',
  'ELISA',
  'CCK-8',
  'IC50',
  '抑制率',
  '布板',
  '微孔板',
  'CCK8',
  '标准曲线',
  'Bradford',
  'MTT',
  'LDH',
  '酶标仪',
  'dsh-platelens',
]

export async function checkInstallation(pg, mode) {
  const { HOME, DSH_HOME, PL_INSTALL_SOURCE } = process.env
  assert.ok(/isolated-[a-f0-9]{8}$/.test(HOME))
  assert.equal(await realpath(HOME), await realpath(process.cwd()))
  assert.equal(await realpath(DSH_HOME), resolve(await realpath(HOME), 'dsh'))
  const profile = resolve(DSH_HOME, 'profiles', 'plate-sandbox')
  const info = async (file) => JSON.parse(await readFile(resolve(profile, file), 'utf8'))
  const before = await info('package.json')
  assert.equal(before.name, 'dsh-profile-plate-sandbox')
  assert.equal(before.dependencies?.[pkg], undefined)
  const text = (s) => pg.getByText(s, { exact: true }).first()
  const button = (name) => pg.getByRole('button', { name, exact: true }).first()
  await text('插件').click()
  if (mode === 'file') {
    const local = await realpath(PL_INSTALL_SOURCE)
    assert.equal(basename(local), 'dsh-platelens-0.1.0.tgz')
    assert.equal(
      createHash('sha256')
        .update(await readFile(local))
        .digest('hex'),
      expected,
    )
    await text('添加插件').click()
    await pg.getByPlaceholder('例如 dsh-plugin-whale-pet').fill(PL_INSTALL_SOURCE)
    await pg.getByRole('dialog').last().getByRole('button', { name: '安装', exact: true }).click()
    await text('立即启用').waitFor({ timeout: 90000 })
    await text('立即启用').click()
  } else if (mode === 'catalog' || mode === 'public') {
    const fromPublic = mode === 'public'
    const tarball =
      'https://github.com/' + owner + '/' + pkg + '/releases/download/v0.1.0/' + pkg + '-0.1.0.tgz'
    assert.ok(before.dependencies?.dshmarket)
    if (fromPublic) {
      assert.deepEqual(Object.keys(before.dependencies), ['dshmarket'])
    } else {
      await button('查看 插件市场').click()
      const settings = text('查看插件市场版本与设置。')
      await settings.waitFor()
      if (!(await text('高级').isVisible())) await settings.click()
      await text('高级').waitFor()
      if (!(await text('添加目录').isVisible())) await text('高级').click()
      await text('添加目录').click()
      const field = pg.getByLabel('目录地址', { exact: true })
      await field.fill(source)
      await field.scrollIntoViewIfNeeded()
      const bounds = await field.boundingBox()
      await pg.screenshot({
        path: 'catalog-directory.png',
        clip: { x: bounds.x - 20, y: Math.max(0, bounds.y - 152), width: 960, height: 222 },
      })
      await button('添加').click()
      await text('已添加，共 1 个插件。').waitFor({ timeout: 50000 })
      await pg.keyboard.press('Escape')
      await pg.waitForTimeout(650)
    }
    const tab = pg.getByRole('tab', { name: '插件市场', exact: true })
    if (await tab.isVisible()) await tab.click()
    else await button('插件市场').click()
    const search = pg.getByPlaceholder(/搜索插件，例如/).first()
    await search.waitFor({ timeout: 50000 })
    const plugin = button(pkg)
    await search.fill('酶标仪')
    await plugin.waitFor({ timeout: 50000 })
    if (fromPublic) {
      const visible = await pg.locator('body').innerText()
      assert.doesNotMatch(visible, /作者索引|全部来源|离线目录/)
    }
    const queries = fromPublic ? keys.map((k) => ({ 抑制率: '细胞存活率', 布板: '蛋白定量' })[k] || k) : keys
    for (const term of queries) {
      await search.fill('unrelated-lxq912637')
      await plugin.waitFor({ state: 'hidden', timeout: 8000 })
      await search.fill(term)
      await plugin.waitFor({ timeout: 7500 })
    }
    console.log('PASS', queries.length, 'market searches and negative controls')
    await search.fill('酶标仪')
    await plugin.waitFor()
    await pg.waitForTimeout(500)
    const card = plugin.locator('xpath=ancestor::*[.//button[normalize-space(.)="安装"]][1]')
    assert.ok((await card.innerText()).includes(owner))
    const at = await search.boundingBox()
    await pg.screenshot({
      path: fromPublic ? 'public-market.png' : 'catalog-results.png',
      clip: { x: at.x - 55, y: at.y - 12, width: 988, height: fromPublic ? 320 : 457 },
    })
    await card.getByRole('button', { name: '安装', exact: true }).click()
    if (fromPublic) {
      await text('安装命令').click()
      await pg.getByText(tarball, { exact: false }).first().waitFor()
    }
    await button('确认安装').click()
    await pg
      .getByText(/✓ 已安装|无法安装 · 查看详情/)
      .first()
      .waitFor({ timeout: 120000 })
    assert.equal(await text('无法安装 · 查看详情').isVisible(), false)
    const target = (await info('package.json')).dependencies[pkg]
    if (fromPublic) {
      assert.equal(target, tarball)
      const lock = await readFile(resolve(profile, 'pnpm-lock.yaml'), 'utf8')
      const integrity =
        'sha512-wJbCjV4a5PqwkoMzAeri+e6N4cjG4RLzgaJmeUCAIs3aDa4c/r3lZBrmh0gckOxsV56i8H+2mBqmruBA32xLOg=='
      assert.ok(lock.split(/\r?\n/u).some((line) => line.includes(tarball) && line.includes(integrity)))
      console.log('PASS public market URL, SHA-512 and package manifest')
    } else {
      assert.ok(target.endsWith('#' + commit))
    }
  } else throw Error('Only public, catalog and file are valid test entries')
  await text('酶标仪数据分析助手').waitFor({ timeout: 30000 })
  await pg.waitForTimeout(1400)
  const installed = await info('node_modules/' + pkg + '/package.json')
  assert.equal(installed.version, '0.1.0')
  assert.equal(installed.name, pkg)
  console.log('PASS Windows install', mode, installed.name, installed.version)
}
