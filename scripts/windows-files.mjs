// Exercise the installed copy with scripts/fixtures.py synthetic data.
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFile, realpath } from 'node:fs/promises'
import assert from 'node:assert/strict'

export async function checkFiles(pg, root) {
  const { DSH_HOME, HOME } = process.env
  assert.equal(await realpath(HOME), await realpath(process.cwd()))
  assert.equal(await realpath(DSH_HOME), resolve(await realpath(HOME), 'dsh'))
  const base = resolve(DSH_HOME, 'profiles', 'plate-sandbox', 'node_modules', 'dsh-platelens', 'src')
  const { analyze } = await import(pathToFileURL(resolve(base, 'engine.js')))
  const { restore } = await import(pathToFileURL(resolve(base, 'project.js')))
  const fixture = (file) => resolve(HOME, 'fixtures', file)
  const dlg = root.getByRole('dialog')
  const field = (t) =>
    dlg.locator('label.plfield').filter({ hasText: t }).first().locator('input,select,textarea').first()
  const hit = (t, area = root) => area.getByRole('button', { name: t, exact: true }).first().click()
  const nav = (t) => hit(t, root.locator('nav'))
  const select = async (file, mode) => {
    await hit('导入数据')
    await dlg.locator('input[type=file]').setInputFiles(fixture(file))
    await dlg.locator('.plblock').first().waitFor()
    await field('实验类型').selectOption(mode)
  }
  const apply = async () => {
    await hit('导入并核对', dlg)
    await dlg.waitFor({ state: 'hidden' })
  }
  const confirm = async () => {
    await hit('核对布板')
    await dlg.getByRole('checkbox').check()
    await hit('确认并查看结果')
    await nav('工作台')
  }
  const capture = async (tag) => {
    await pg.mouse.move(1, 1)
    await root.screenshot({ path: 'recheck-' + tag + '.png', animations: 'disabled' })
  }
  const verify = async (mode) => {
    await confirm()
    await nav('图表')
    await capture(mode)
    await hit('导出图表')
    for (const [i, ext] of ['xlsx', 'csv', 'html', 'json', 'svg'].entries()) {
      const event = pg.waitForEvent('download')
      await dlg.locator('.pldownloads button').nth(i).click()
      const dl = await event
      const name = 'recheck-' + mode + '.' + ext
      await dl.saveAs(name)
      assert.equal(await dl.failure(), null)
      const raw = await readFile(name)
      assert.ok(raw.length > 100)
      if (ext === 'xlsx') assert.equal(raw.subarray(0, 2).toString(), 'PK')
      if (ext === 'svg') assert.doesNotMatch(raw.toString(), /NaN|Infinity/)
    }
    await hit('完成', dlg)
    const d = restore(await readFile('recheck-' + mode + '.json', 'utf8'))
    assert.ok(d.confirmed && !d.demo)
    assert.equal(d.mode, mode)
    return { d, a: analyze(d) }
  }
  const remote = new Set()
  const record = (req) => {
    const u = new URL(req.url())
    if (['http:', 'https:'].includes(u.protocol) && u.hostname !== '127.0.0.1') remote.add(u.hostname)
  }
  pg.on('request', record)
  await nav('工作台')
  await select('BCA-原始矩阵及布板.xlsx', 'bca')
  assert.match(await dlg.innerText(), /H12 OVER/)
  await field('关联布板图').selectOption('0')
  await capture('bca-source')
  await apply()
  await hit('分析设置')
  await field('输出浓度单位').selectOption('mg/mL')
  await hit('应用并重算')
  const b = await verify('bca')
  assert.equal(b.a.samples.length, 4)
  assert.ok(Math.abs(b.a.samples[0].value - 2.5) < 1e-8)
  assert.equal(b.a.samples[3].relation, '>')
  console.log('PASS BCA matrix, plate map, OVER, units, S01 = 2.5 mg/mL, range and 5 exports')
  await select('ELISA-双波长与转置.xlsx', 'elisa')
  assert.equal(await dlg.locator('.plblock').count(), 3)
  await field('通道处理').selectOption('subtract')
  await dlg.locator('.plblock').first().getByRole('checkbox').check()
  await field('配对参考通道').selectOption('1')
  await field('关联布板图').selectOption('0')
  assert.match(await dlg.innerText(), /重复扣减/)
  await capture('elisa-source')
  await apply()
  await nav('工作台')
  await hit('布板助手')
  await dlg.locator('summary').click()
  await dlg.locator('input[accept=".pdf,.txt"]').setInputFiles(fixture('synthetic-kit.pdf'))
  await dlg.getByText('加入分析摘录', { exact: true }).waitFor()
  assert.match(await dlg.innerText(), /four-parameter/)
  await hit('加入分析摘录')
  await capture('elisa-kit')
  await hit('仅保存摘录')
  console.log('PASS previewed the local PDF excerpt')
  await hit('核对布板')
  assert.match(await dlg.innerText(), /63 个有读数的孔尚未分配/)
  await dlg.getByRole('checkbox').check()
  assert.ok(await dlg.getByRole('button', { name: '确认并查看结果' }).isDisabled())
  await capture('elisa-blocked')
  await hit('返回布板')
  // In this fixture the reference matrix covers all 96 wells. The plate map and
  // generation script establish positions with reference values only.
  await root.locator('.pllegend').getByRole('button', { name: '待分配', exact: true }).first().click()
  assert.match(await root.innerText(), /已选 63 孔/)
  await root
    .locator('label.plfield')
    .filter({ hasText: '孔位类型' })
    .first()
    .locator('select')
    .selectOption('skip')
  await hit('应用到选区')
  await hit('分析设置')
  await field('拟合权重').selectOption('1/y2')
  await hit('应用并重算')
  await nav('工作台')
  const e = await verify('elisa')
  assert.equal(e.d.cfg.weight, '1/y2')
  assert.equal(e.d.plates[0].wells.filter((w) => w.role === 'skip').length, 64)
  console.log(
    'PASS held unassigned reference-only wells for review, retained 64 unused positions and weight 1/Y2',
  )
  assert.match(e.d.cfg.manual, /第 2 页/)
  assert.equal(e.d.cfg.model, 'four')
  assert.equal(e.a.samples.length, 8)
  assert.ok(Math.abs(e.a.samples[1].value - 80) < 1e-4)
  console.log('PASS ELISA matrix, transposed reference, PDF page 2, 4PL, P02 = 80 pg/mL and 5 exports')
  await select('CCK8-长表.csv', 'cck')
  assert.equal(await dlg.locator('.plblock').count(), 6)
  await hit('全部设为主读数')
  await apply()
  await hit('分析设置')
  await hit('项目与孔板')
  await dlg.getByRole('checkbox').check()
  await hit('应用并重算')
  const c = await verify('cck')
  assert.equal(c.d.plates.length, 6)
  assert.equal(c.a.combined.length, 2)
  assert.equal(c.a.combined[0].mid.n, 3)
  assert.ok(Math.abs(c.a.curves[0].mid - 4) < 1e-5)
  assert.ok(Math.abs(c.a.curves[0].crossing - 5.16397779) < 1e-5)
  console.log('PASS CCK-8 long table, 6 plates, 2 times, 3 runs, 4 vs 5.164 and 5 exports')
  pg.off('request', record)
  assert.deepEqual([...remote], [])
  console.log('PASS no external browser request during file import, analysis or export')
}
