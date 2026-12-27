import { chromium } from 'playwright-core'
import { mkdir, readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { restore } from '../src/project.js'
import { excel } from '../src/output.js'
import { analyze } from '../src/engine.js'
const dir = process.env.PL_QA || 'build/qa',
  out = dir + '/cases'
await mkdir(out, { recursive: true })
const file = (f) => dir + '/fixtures/' + f
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--disable-background-networking', '--proxy-server=http://127.0.0.1:1'],
})
async function test(name, fn) {
  if (process.env.PL_CASE && process.env.PL_CASE !== name) return
  const pg = await browser.newPage({ viewport: { width: 1330, height: 1020 }, acceptDownloads: true })
  pg.setDefaultTimeout(60000)
  const messages = [],
    external = [],
    errors = []
  pg.on('pageerror', (e) => errors.push(e.message))
  pg.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) messages.push(m.text().slice(0, 160))
  })
  await pg.route('**/*', (r) => {
    if (/^(file|data|blob):/.test(r.request().url())) return r.continue()
    external.push(r.request().url().slice(0, 90))
    return r.abort()
  })
  const box = pg.locator('.plx'),
    dlg = box.getByRole('dialog')
  const btn = (t, el = box) => el.getByRole('button', { name: t, exact: true }).first()
  const hit = (t, el) => btn(t, el).click()
  const snap = async (t) => {
    await pg.mouse.move(2, 2)
    await pg.screenshot({ path: out + '/' + name + '-' + t + '.png', animations: 'disabled' })
  }
  const nav = (t) => hit(t, box.locator('nav'))
  const field = (label, area = dlg) =>
    area.locator('label.plfield').filter({ hasText: label }).first().locator('input,select,textarea').first()
  const read = async (f, m) => {
    await hit('导入数据')
    await dlg.locator('input[type=file]').setInputFiles(file(f))
    await dlg.locator('.plblock').first().waitFor()
    if (m) await field('实验类型').selectOption(m)
  }
  const importOK = async () => {
    await hit('导入并核对', dlg)
    await dlg.waitFor({ state: 'hidden' })
  }
  const saved = async () => {
    const wait = pg.waitForEvent('download')
    await hit('保存项目 JSON')
    const dl = await wait
    const d = restore(await readFile(await dl.path(), 'utf8'))
    return { d, a: analyze(d) }
  }
  const info = async () => await ((await dlg.count()) ? dlg : box).innerText()
  try {
    await pg.goto(pathToFileURL(resolve('build/PlateLens.html')).href)
    await btn('导入数据').waitFor()
    await pg.evaluate(() => document.fonts.ready)
    const ready = Date.now()
    await fn({ box, dlg, pg, btn, hit, nav, snap, field, read, importOK, saved, info })
    assert.deepEqual(external, [])
    assert.deepEqual(errors, [])
    console.log('PASS', name, Date.now() - ready, 'ms')
  } catch (e) {
    console.error(
      'FAIL',
      name,
      String(e).slice(0, 480),
      '\n',
      (await info()).slice(-320),
      errors.slice(-2),
      messages.slice(-3),
    )
    await snap('fail')
    process.exitCode = 1
  } finally {
    await pg.close()
  }
}
try {
  await test('bca', async ({ box, dlg, hit, nav, snap, field, read, importOK, saved, info }) => {
    await read('BCA-原始矩阵及布板.xlsx')
    assert.match(await info(), /H12 OVER/)
    await field('关联布板图').selectOption('0')
    await snap('source')
    await importOK()
    await hit('分析设置')
    await field('输出浓度单位').selectOption('mg/mL')
    await hit('应用并重算')
    await hit('核对布板')
    await dlg.getByRole('checkbox').check()
    await hit('确认并查看结果')
    await nav('工作台')
    const { d, a } = await saved()
    assert.ok(d.confirmed && !d.demo)
    assert.equal(a.samples.length, 4)
    assert.ok(Math.abs(a.samples[0].value - 2.5) < 1e-10)
    assert.equal(a.samples[3].relation, '>')
    await hit('查看 S01 来源')
    await snap('trace')
    await hit('定位这些孔')
    await hit('排除')
    await field('排除原因', box).fill('人工检查，模拟排除')
    await hit('记录排除')
    const { d: d2, a: a2 } = await saved()
    assert.equal(a2.samples[0].n, 0)
    assert.equal(a2.samples[0].value, null)
    assert.ok(!d2.confirmed)
    await hit('撤销')
    assert.ok((await saved()).d.confirmed)
    await hit('重做')
    assert.equal((await saved()).a.samples[0].n, 0)
  })
  await test('elisa', async ({ box, dlg, hit, nav, snap, field, read, importOK, saved, info }) => {
    await read('ELISA-双波长与转置.xlsx', 'elisa')
    assert.equal(await dlg.locator('.plblock').count(), 3)
    await field('通道处理').selectOption('subtract')
    await dlg.locator('.plblock').first().getByRole('checkbox').check()
    await field('配对参考通道').selectOption('1')
    await field('关联布板图').selectOption('0')
    assert.match(await info(), /重复扣减/)
    await importOK()
    await nav('工作台')
    const { d, a } = await saved()
    assert.ok(a.samples.length === 8)
    assert.equal(d.cfg.model, 'four')
    assert.ok(Math.abs(a.samples[1].value - 80) < 1e-4)
    await snap('curve')
    await hit('布板助手')
    await dlg.locator('summary').click()
    await dlg.locator('input[accept=".pdf,.txt"]').setInputFiles(file('synthetic-kit.pdf'))
    await dlg.getByText('加入分析摘录', { exact: true }).waitFor()
    assert.match(await info(), /four-parameter/)
    await hit('加入分析摘录')
    await snap('manual')
    await hit('仅保存摘录')
    const { d: m } = await saved()
    assert.match(m.cfg.manual, /第 2 页/)
    await hit('布板助手')
    await dlg.locator('summary').click()
    await dlg.locator('input[accept=".pdf,.txt"]').setInputFiles(file('no-text.pdf'))
    await dlg.getByText(/没有可选文字/).waitFor()
  })
  await test('cck', async ({ box, dlg, hit, nav, snap, field, read, importOK, saved, info }) => {
    await read('CCK8-长表.csv', 'cck')
    assert.equal(await dlg.locator('.plblock').count(), 6)
    await hit('全部设为主读数')
    await importOK()
    await hit('分析设置')
    await hit('项目与孔板')
    await dlg.getByRole('checkbox').check()
    await hit('应用并重算')
    await nav('工作台')
    const { d, a } = await saved()
    assert.equal(d.plates.length, 6)
    assert.equal(a.combined.length, 2)
    assert.ok(Math.abs(a.curves[0].mid - 4) < 1e-5)
    assert.ok(Math.abs(a.curves[0].crossing - 5.16397779) < 1e-5)
    assert.ok(a.combined[0].mid.n === 3)
    await nav('图表')
    await box.getByLabel('选择图表').selectOption('inh')
    await snap('inhibition')
  })
  for (const [mode, f, val] of [
    ['dual', 'dual-GB18030.csv', 2.5],
    ['time', 'times.tsv', 30],
  ]) {
    await test(mode, async ({ box, dlg, hit, nav, snap, field, read, importOK, saved, info }) => {
      await read(f, mode)
      if (mode === 'time') await hit('全部设为主读数')
      await importOK()
      const { a } = await saved()
      const result = mode === 'dual' ? a.samples[0].value : a.timelines[0].area
      assert.ok(Math.abs(result - val) < 1e-8)
      if (mode === 'dual') assert.equal(a.samples[1].value, null)
      await nav('工作台')
      await snap('plot')
    })
  }
  await test('xls', async ({ box, dlg, hit, nav, snap, field, read, importOK, saved, info }) => {
    await read('BCA-旧版.xls')
    await importOK()
    await hit('规则填充')
    await field('孔位范围', box).fill('A1:H2')
    await field('孔位类型', box).selectOption('std')
    await field('标准浓度', box).fill('0 125 250 500 750 1000 1500 2000')
    await snap('fill')
    await hit('应用填充')
    await field('孔位类型', box).selectOption('sample')
    await field('孔位范围', box).fill('A3:D4')
    await field('稀释倍数', box).fill('5')
    await hit('应用填充')
    const { a } = await saved()
    assert.equal(a.samples.length, 4)
    assert.ok(Math.abs(a.samples[0].value - 2500) < 1e-5)
    await hit('布板助手')
    await field('输入指令').fill('H12 设为未使用；B3:B4 稀释 3 倍')
    await hit('生成本地预览')
    await hit('确认应用提议')
    const { a: b } = await saved()
    assert.equal(b.samples[1].dil, 3)
    assert.equal(b.plates[0].measured.at(-1).role, 'skip')
  })
  await test('multitime', async ({ box, dlg, hit, nav, field, info, importOK, saved, snap }) => {
    await hit('导入数据')
    await hit('粘贴表格')
    await dlg
      .locator('textarea')
      .fill('Well,Name,Role,0 s,120 min,5h\nA01,B,Blank,1,1,1\nA02,S1,Sample,2,6,12')
    await hit('识别粘贴数据')
    await field('实验类型').selectOption('time')
    await hit('全部设为主读数')
    await field('导入时间单位').selectOption('min')
    assert.match(await info(), /时间在列/)
    await importOK()
    const { a, d } = await saved()
    assert.deepEqual(
      d.plates.map((p) => p.time),
      [0, 120, 300],
    )
    assert.equal(d.cfg.timeUnit, 'min')
    assert.equal(a.timelines[0].area, 1800)
    await nav('工作台')
    await snap('converted')
  })
  await test('pair', async ({ box, dlg, hit, nav, field, info, importOK, saved, snap }) => {
    await hit('导入数据')
    await hit('粘贴表格')
    await dlg
      .locator('textarea')
      .fill(
        'Plate,Run,Well,Role,Name,Time [min],OD450,OD570\nA,R1,A1,blank,背景,0,0.08,0.03\nA,R1,A2,sample,X,0,0.71,0.06\nB,R2,A1,blank,背景,30,0.10,0.02\nB,R2,A2,sample,Y,30,0.84,0.01',
      )
    await hit('识别粘贴数据')
    await field('实验类型').selectOption('od')
    await field('通道处理').selectOption('subtract')
    const pair = dlg.locator('details').filter({ hasText: '按通道批量配对' })
    await pair.locator('summary').click()
    await field('主通道', pair).selectOption('OD450')
    await field('参考通道', pair).selectOption('OD570')
    await hit('应用配对')
    await snap('link')
    assert.equal(await dlg.locator('.plblock.active').count(), 2)
    await importOK()
    const { a, d } = await saved()
    assert.deepEqual(
      d.plates.map((p) => p.time),
      [0, 30],
    )
    assert.equal(d.cfg.timeUnit, 'min')
    assert.ok(Math.abs(a.samples[0].value - 0.6) < 1e-8)
    assert.ok(Math.abs(a.samples[1].value - 0.75) < 1e-8)
  })
  await test('manual-review', async ({ pg, box, dlg, hit, field, saved, snap, info, nav }) => {
    await nav('实验库')
    await box.getByText('打开示例', { exact: true }).nth(1).click()
    await hit('布板助手')
    await dlg.locator('summary').click()
    await dlg.locator('input[accept=".pdf,.txt"]').setInputFiles(file('synthetic-kit.pdf'))
    await hit('加入分析摘录')
    const rule = dlg.locator('.plrule').filter({ hasText: '权重' })
    await rule.getByRole('checkbox').check()
    await rule.locator('summary').first().click()
    await snap('weight')
    await hit('预览 1 项设置')
    assert.match(await info(), /1\/Y²/)
    assert.match(await info(), /试算/)
    await hit('确认应用提议')
    const { d } = await saved()
    assert.equal(d.cfg.weight, '1/y2')
    assert.ok(!d.cfg.manual.includes('Weighting'))
    await hit('分析设置')
    await hit('说明书与记录')
    const download = pg.waitForEvent('download')
    await hit('导出方案')
    const tmpl = await (await download).path()
    const raw = await readFile(tmpl, 'utf8')
    assert.equal(JSON.parse(raw).settings.weight, '1/y2')
    assert.ok(!raw.includes('manual') && !raw.includes('wells') && !raw.includes('S01'))
    await hit('取消')
    await hit('撤销')
    assert.equal((await saved()).d.cfg.weight, 'equal')
    await hit('分析设置')
    await hit('说明书与记录')
    await dlg
      .locator('.plkit input[type=file]')
      .setInputFiles({ name: 'method.json', mimeType: 'application/json', buffer: Buffer.from(raw) })
    await hit('填入设置面板')
    await hit('应用并重算')
    assert.equal((await saved()).d.cfg.weight, '1/y2')
  })
  await test('batch', async ({ pg, box, dlg, hit, field, saved, snap, info }) => {
    await hit('布板助手')
    await field('输入指令').fill(
      '前两列标准品，从上到下，横向双孔，浓度为 0 125 250 500 750 1000 1500 2000，0 作零标准；A3:H8 样本从 S01 开始，横向双孔，按行，稀释 5 倍',
    )
    await hit('生成本地预览')
    const board = dlg.locator('.pldiffboard')
    assert.equal(await board.locator('button.plwell').count(), 64)
    await board.locator('button.plwell').last().click()
    assert.match(await board.locator('.plprose').innerText(), /H8.*S24/)
    await snap('before')
    await hit('确认应用提议')
    assert.equal((await saved()).a.samples.at(-1).dil, 5)
    await hit('撤销')
    assert.equal((await saved()).a.samples.at(-1).dil, 10)
  })
  await test('paged', async ({ pg, box, dlg, hit, field, info, importOK, saved, snap }) => {
    const rows = [
      ['时间 [min]', 'A1', 'A2', 'A3'],
      ...Array.from({ length: 11 }, (_, i) => [i * 4, 0.1, (i + 1) * 2 + 0.1, (i + 1) * 2 + 0.1]),
    ]
    const layout = [
      ['孔位', '角色', '名称'],
      ['A1', '背景孔', 'Blank'],
      ['A2', '样本', 'S1'],
      ['A3', '样本', 'S1'],
    ]
    const buffer = Buffer.from(
      excel([
        ['时程', rows],
        ['布板', layout],
      ]),
    )
    await hit('导入数据')
    await dlg.locator('input[type=file]').setInputFiles({
      name: 'kinetic.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer,
    })
    await dlg.locator('.plblock').first().waitFor()
    await field('实验类型').selectOption('time')
    assert.equal(await dlg.locator('.plblock').count(), 8)
    await hit('全部设为主读数')
    await dlg.getByLabel('为已选板指定布板图').selectOption('0')
    await hit('应用到已选 11 个区域')
    await hit('下一页', dlg)
    assert.equal(await dlg.locator('.plblock').count(), 3)
    assert.match(await info(), /区域 11 /)
    await importOK()
    const { a, d } = await saved()
    assert.equal(d.plates.length, 11)
    assert.equal(a.samples.length, 11)
    assert.equal(d.plates[10].wells[2].src, '时程!D12')
    assert.equal(a.timelines[0].area, 480)
    assert.ok(Math.abs(a.timelines[0].slope - 0.5) < 1e-8)
  })
  await test('sourceAA', async ({ pg, box, dlg, hit, field, info, importOK, saved, snap }) => {
    const grid = [[], [], [1, 2, 3], [4, 5, 6]]
      .map((row) => Array(26).fill('').concat(row).join('\t'))
      .join('\n')
    await hit('导入数据')
    await hit('粘贴表格')
    await dlg.locator('textarea').fill(grid)
    await hit('识别粘贴数据')
    await field('实验类型').selectOption('od')
    await hit('后 12 列')
    await hit('后 12 列')
    await dlg.getByTitle('AA3', { exact: true }).click()
    assert.equal(await field('左上角数据单元格').inputValue(), 'AA3')
    await field('板型').selectOption('6')
    await hit('添加此区域')
    await importOK()
    const { d } = await saved()
    assert.deepEqual(
      d.plates[0].wells.map((w) => w.raw),
      [1, 2, 3, 4, 5, 6],
    )
    assert.equal(d.plates[0].wells.at(-1).src, '表格!AC4')
  })
  await test('model-options', async ({ pg, box, dlg, hit, field, info, saved, snap }) => {
    await hit('分析设置')
    await hit('比较 7 种模型')
    const table = dlg.locator('.plkit tbody tr')
    assert.equal(await table.count(), 7)
    await snap('all')
    await table.filter({ hasText: '二次多项式' }).getByRole('button', { name: '选用' }).click()
    assert.equal(await field('拟合方法').inputValue(), 'quadratic')
    await hit('取消')
    assert.equal((await saved()).d.cfg.model, 'linear')
  })
  await test('lesson', async ({ pg, box, dlg, hit, field, nav, importOK, saved, snap, info }) => {
    await nav('实验库')
    const card = box.locator('section.method').filter({ hasText: 'CCK-8' })
    const downloading = pg.waitForEvent('download')
    await hit('练习表', card)
    const dl = await downloading
    assert.match(dl.suggestedFilename(), /CCK-8.*xlsx$/)
    await snap('library')
    await hit('导入我的数据', card)
    const input = dlg.locator('input[type=file]')
    await input.setInputFiles({
      name: dl.suggestedFilename(),
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: await readFile(await dl.path()),
    })
    await dlg.locator('.plblock').first().waitFor()
    assert.equal(await dlg.locator('.plblock.active').count(), 6)
    assert.equal(await field('实验类型').inputValue(), 'cck')
    assert.equal(await field('实验类型').isDisabled(), true)
    assert.match(await info(), /模拟练习/)
    await snap('import')
    await importOK()
    const { d, a } = await saved()
    assert.equal(d.plates.length, 6)
    assert.equal(d.demo, true)
    assert.equal(d.confirmed, false)
    assert.ok(Math.abs(a.curves[0].mid - 4) < 1e-6)
    assert.ok(a.combined[0].mid)
  })
  await test('board-sync', async ({ pg, box, dlg, btn, hit, nav, saved, snap, info }) => {
    await nav('实验库')
    await hit('打开示例', box.locator('section.method').filter({ hasText: 'CCK-8' }))
    await nav('布板编辑')
    await hit('导入布板图')
    await dlg.locator('textarea').fill('孔位\t角色\t名称\nA11\t仅记录\t跟踪 Z')
    await hit('识别粘贴内容')
    await hit('确认应用')
    const { d: base } = await saved()
    assert.equal(base.plates[0].wells[10].name, '跟踪 Z')
    assert.notEqual(base.plates[1].wells[10].name, '跟踪 Z')
    await hit('复用到其他板')
    assert.ok(await btn('确认应用', dlg).isDisabled())
    await hit('同一独立实验', dlg)
    assert.equal(await dlg.locator('input:checked').count(), 1)
    await hit('同一时间点', dlg)
    assert.equal(await dlg.locator('input:checked').count(), 2)
    await hit('预览 P3 的改动', dlg)
    assert.match(await info(), /跟踪 Z/)
    await snap('changes')
    await hit('确认应用', dlg)
    const { d } = await saved()
    assert.deepEqual(
      d.plates.filter((q) => q.wells[10].name === '跟踪 Z').map((q) => q.id),
      ['P1', 'P3', 'P5'],
    )
    for (const [i, q] of d.plates.entries())
      assert.deepEqual(
        q.wells.map((w) => w.raw),
        base.plates[i].wells.map((w) => w.raw),
      )
    await hit('撤销')
    assert.deepEqual((await saved()).d.plates, base.plates)
  })
  await test('change-time-unit', async ({ pg, dlg, box, hit, nav, saved, field, snap }) => {
    await nav('实验库')
    await hit('打开示例', box.locator('section.method').filter({ hasText: '时间序列' }))
    await hit('分析设置')
    await field('分析起点').fill('2')
    await field('分析终点').fill('6')
    await hit('项目与孔板', dlg)
    await field('全项目时间单位').selectOption('min')
    assert.match(await dlg.innerText(), /480/)
    await snap('minutes')
    await hit('应用并重算', dlg)
    const { d, a } = await saved()
    assert.equal(d.cfg.windowFrom, 120)
    assert.equal(d.cfg.timeUnit, 'min')
    assert.deepEqual(
      d.plates.map((q) => q.time),
      [0, 120, 300, 480],
    )
    assert.ok(Math.abs(a.timelines[0].area - 2700) < 1e-8)
    await hit('撤销')
    assert.equal((await saved()).d.cfg.timeUnit, 'h')
  })
  await test('overlay', async ({ pg, dlg, box, hit, nav, snap, info }) => {
    await nav('实验库')
    await hit('打开示例', box.locator('section.method').filter({ hasText: 'CCK-8' }))
    await nav('图表')
    await box.getByLabel('选择图表').selectOption('overlay')
    const chart = box.locator('.plotcard')
    assert.match(await chart.innerText(), /6 条曲线/)
    await box.getByLabel('对比时间').selectOption('24')
    await box.getByLabel('对比指标').selectOption('inhibition')
    assert.match(await chart.innerText(), /3 条曲线/)
    assert.match(await chart.innerText(), /跨板抑制率/)
    await snap('three')
    await box.getByLabel('对比独立实验').selectOption({ label: 'R2' })
    assert.match(await chart.innerText(), /1 条曲线/)
    await hit('导出图表')
    const downloading = pg.waitForEvent('download')
    await dlg.locator('.pldownloads button').nth(4).click()
    const dl = await downloading
    const svg = await readFile(await dl.path(), 'utf8')
    assert.ok(svg.includes('跨板抑制率') && svg.includes('P3') && svg.includes('R2') && svg.includes('24 h'))
    assert.ok(!svg.includes('NaN') && !svg.includes('Infinity'))
    assert.match(dl.suggestedFilename(), /多板/)
    await hit('完成')
    await chart.locator('svg [role=button]').first().press('Enter')
    assert.match(await dlg.innerText(), /结果追溯/)
    await snap('trace')
  })
  await test('custom-columns', async ({ pg, dlg, box, hit, btn, field, importOK, saved, info, snap }) => {
    await hit('导入数据')
    await hit('粘贴表格')
    await dlg
      .locator('textarea')
      .first()
      .fill('Well;OD;OD;Name\nA1;0,01;0,51;S01\nA2;0,02;0,52;S01\nA3;0,01;0,11;S02\nA4;0,02;0,12;S02')
    await hit('识别粘贴数据')
    assert.match(await info(), /表头重复/)
    await hit('按列指定')
    await field('主读数列').selectOption('2')
    await field('参考读数列').selectOption('1')
    await dlg.getByLabel(/将指定数值列/).check()
    await hit('预览列识别')
    await snap('preview')
    await hit('使用这些列')
    await field('实验类型').selectOption('od')
    await field('通道处理').selectOption('subtract')
    await field('背景处理').selectOption('none')
    await importOK()
    const { d, a } = await saved()
    assert.equal(a.samples.length, 2)
    assert.ok(Math.abs(a.samples[0].value - 0.5) < 1e-9)
    assert.equal(d.plates[0].wells[2].src, '表格!C4')
    assert.equal(d.plates[0].wells[2].auxSrc, '表格!B4')
    assert.equal(d.plates[0].wells[2].raw, 0.11)
  })
  await test('limit-units', async ({ pg, dlg, box, hit, btn, field, nav, saved, snap }) => {
    await nav('实验库')
    await hit('打开示例', box.locator('section.method').filter({ hasText: 'ELISA' }))
    await hit('分析设置')
    await field('输出浓度单位').selectOption('ng/mL')
    assert.ok(await btn('应用并重算', dlg).isDisabled())
    await field('原质控上下限如何处理').selectOption('convert')
    await snap('preview')
    await hit('应用并重算', dlg)
    const { d, a } = await saved()
    assert.equal(d.plates[0].wells[2].lo, 0.032)
    assert.equal(d.cfg.uloq, 320)
    assert.ok(Math.abs(a.samples[0].value - 0.4) < 1e-6)
    assert.match(d.audit.at(-1), /等量换算/)
    await hit('撤销')
    assert.equal((await saved()).d.plates[0].wells[2].lo, 32)
  })
  await test('formula', async ({ info, read, importOK, saved }) => {
    await read('formula.xlsx')
    assert.match(await info(), /#公式无缓存/)
    await importOK()
    const { d } = await saved()
    assert.equal(d.plates[0].wells[2].raw, '#公式无缓存')
    assert.equal(d.plates[0].wells[4].raw, 0)
  })
  await test('384', async ({ box, pg, hit, read, importOK, saved, snap }) => {
    await read('384.xlsx')
    await importOK()
    assert.equal(await box.locator('.plwell').count(), 384)
    const { d } = await saved()
    assert.equal(d.plates[0].wells.at(-1).raw, 383)
    await hit('原始值')
    await pg.setViewportSize({ width: 840, height: 900 })
    await snap('heat')
  })
} finally {
  await browser.close()
}
