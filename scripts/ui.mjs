import { prepareTestWorkspace } from './onboard.mjs'
import { chromium } from 'playwright-core'
import { mkdir, readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { workbook } from '../src/read.js'
import { analyze } from '../src/engine.js'
import { restore } from '../src/project.js'
const host = !!process.env.PL_URL,
  qa = process.env.PL_QA || 'build/qa'
await mkdir(qa, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: [
    '--disable-dev-shm-usage',
    '--disable-background-networking',
    '--proxy-server=http://127.0.0.1:1',
    '--proxy-bypass-list=127.0.0.1;localhost',
  ],
})
const pg = await browser.newPage({
  viewport: { width: host ? 1540 : 1360, height: 1024 },
  locale: 'zh-CN',
  acceptDownloads: true,
})
const external = [],
  errors = [],
  messages = []
pg.on('pageerror', (e) => {
  errors.push(e.message)
  console.log('Browser error', e.message.slice(0, 180))
})
pg.on('console', (s) => {
  if (s.type() === 'error' || s.type() === 'warning') messages.push(s.text().slice(0, 190))
})
await pg.route('**/*', (r) => {
  const url = new URL(r.request().url())
  if (['file:', 'blob:', 'data:'].includes(url.protocol) || (host && url.hostname === '127.0.0.1'))
    return r.continue()
  external.push(url.hostname)
  return r.abort()
})
pg.setDefaultTimeout(60000)
const root = pg.locator('.plx'),
  dialog = root.getByRole('dialog')
function btn(t, box = root) {
  return box.getByRole('button', { name: t, exact: true }).first()
}
const click = async (t, box) => btn(t, box).click()
const nav = (t) => click(t, root.locator('nav'))
async function shot(key) {
  await pg.mouse.move(1, 1)
  await pg.evaluate(() => document.fonts.ready)
  await pg.screenshot({ path: qa + '/' + key + '.png', animations: 'disabled' })
}
async function download(locator, file) {
  const promise = pg.waitForEvent('download')
  await locator.click()
  const d = await promise
  await d.saveAs(qa + '/' + file)
  return await readFile(qa + '/' + file)
}
try {
  await pg.goto(process.env.PL_URL || pathToFileURL(resolve('build/PlateLens.html')).href)
  if (host) {
    await prepareTestWorkspace(pg)
    await pg
      .getByText(/^(酶标仪数据分析助手|PlateLens)$/)
      .first()
      .click()
  }
  await root.locator('.plplate').first().waitFor()
  assert.equal(await root.locator('.plwell').count(), 96)
  assert.match(await root.locator('.plresults tbody').innerText(), /2.5 mg\/mL/)
  console.log('PASS loaded workbench and calibration')
  await shot('01-home')
  if (host) {
    const original = await root.locator('.plplate').first().screenshot({ type: 'jpeg' })
    const note = Buffer.from('SYNTHETIC_METADATA')
    const testImage = Buffer.concat([
      original.subarray(0, 2),
      Buffer.from([255, 254, 0, note.length + 2]),
      note,
      original.subarray(2),
    ])
    for (const image of [false, true]) {
      await click('布板助手')
      await click('DSH 模型', dialog)
      await dialog.getByRole('textbox').first().fill('A3:A4 设为样本 测试分组，稀释 5 倍，CV 12%')
      if (image) {
        await dialog
          .locator('input[accept="image/png,image/jpeg"]')
          .setInputFiles({ name: 'test.jpeg', mimeType: 'image/jpeg', buffer: testImage })
        const local = dialog.locator('.plimagebox img')
        await local.waitFor()
        const before = await local.getAttribute('src')
        assert.ok(!Buffer.from(before.split(',')[1], 'base64').includes('SYNTHETIC_METADATA'))
        await click('设置选区', dialog)
        assert.ok(await btn('检查发送内容', dialog).isDisabled())
        await click('遮盖选区', dialog)
        assert.notEqual(await local.getAttribute('src'), before)
        await local.evaluate((e) => e.decode())
        const color = await local.evaluate((im) => {
          const cv = document.createElement('canvas'),
            ctx = cv.getContext('2d')
          ctx.drawImage(
            im,
            Math.floor(im.naturalWidth / 2),
            Math.floor(im.naturalHeight / 2),
            1,
            1,
            0,
            0,
            1,
            1,
          )
          return Array.from(ctx.getImageData(0, 0, 1, 1).data)
        })
        assert.deepEqual(color, [24, 44, 70, 255])
        await click('撤销图片修改', dialog)
        assert.equal(await local.getAttribute('src'), before)
        await local.evaluate((e) => e.decode())
        await click('右转', dialog)
        await local.evaluate((e) => e.decode())
        await click('设置选区', dialog)
        await click('只留选区', dialog)
        await local.evaluate((e) => e.decode())
        await shot('02-crop')
        console.log('PASS image re-encode, mask pixels, undo, rotate and crop')
      }
      await click('检查发送内容', dialog)
      const data = JSON.parse(await dialog.locator('pre').innerText())
      assert.ok(!data.mapping && !data.readings && !data.raw)
      assert.equal(await dialog.locator('.plphoto').count(), image ? 1 : 0)
      await click('同意并发送至 DSH 模型', dialog)
      if (!image) {
        await dialog.getByText('请核对模拟请求', { exact: true }).waitFor()
        assert.ok(await btn('确认应用提议', dialog).isDisabled())
        await dialog.getByLabel('是否为技术复孔？').fill('是，同一样本两孔')
        await click('将回答加入请求', dialog)
        await click('检查发送内容', dialog)
        const second = JSON.parse(await dialog.locator('pre').innerText())
        assert.match(second.request, /测试分组/)
        assert.match(second.request, /同一样本两孔/)
        await click('同意并发送至 DSH 模型', dialog)
        console.log('PASS question, visible clarification and separate confirmation')
      }
      await dialog
        .getByText(image ? '收到模拟图片' : '已识别模拟请求', { exact: true })
        .waitFor({ timeout: 35000 })
      await shot(image ? '03-vision' : '02-model')
      await click('确认应用提议', dialog)
      assert.match(await root.locator('.plresults tbody').innerText(), /测试分组/)
      await click('撤销')
      assert.doesNotMatch(await root.locator('.plresults tbody').innerText(), /测试分组/)
      console.log('PASS DSH proposal, confirmation and undo', image ? 'with image' : 'text only')
    }
  }
  await click('导出结果')
  await shot('04-download')
  for (const [i, f] of ['xlsx', 'csv', 'html', 'json', 'svg', 'png'].entries()) {
    const raw = await download(dialog.locator('.pldownloads button').nth(i), 'bca.' + f)
    assert.ok(raw.length > 280)
    if (i === 0) {
      const b = workbook(raw, 'test.xlsx')
      assert.equal(b[1].grid[1][20], 2.5)
      assert.equal(b[1].grid[24][21], '>')
      assert.deepEqual(
        b.slice(-2).map((x) => x.sheet),
        ['图表快照', '孔板快照'],
      )
    }
    if (i === 3) assert.equal(analyze(restore(raw.toString())).samples[0].value, 2.5)
    if (i === 5) assert.equal(raw.readUInt32BE(16), 2760)
  }
  await dialog.getByLabel('整板图片模式').selectOption('raw')
  const plateSvg = await download(btn('孔板 SVG', dialog), 'plate.svg')
  assert.match(plateSvg.toString(), /主读数热图/)
  assert.equal(plateSvg.toString().split('<title>').length - 1, 97)
  const platePng = await download(btn('孔板 PNG', dialog), 'plate.png')
  assert.equal(platePng.readUInt32BE(16), 2640)
  await click('完成', dialog)
  console.log('PASS eight downloads, numeric values and PNG dimensions')
  await nav('实验库')
  await shot('05-library')
  await root.getByText('打开示例', { exact: true }).nth(2).click()
  await nav('图表')
  assert.match(await root.innerText(), /5.164/)
  await shot('06-cck8')
  await nav('结果质控')
  await click('IC₅₀ 汇总')
  assert.match(await root.innerText(), /3\.986/)
  await shot('07-combined')
  console.log('PASS dose plot and independent results')
  assert.deepEqual(errors, [])
  if (!host) assert.deepEqual(external, [])
  console.log('PASS no runtime errors, external requests blocked', new Set(external).size)
} catch (e) {
  console.error('UI check failed', String(e).slice(0, 530))
  console.error(messages.slice(-5))
  console.error(
    'Visible text',
    ((await dialog.count()) ? await dialog.innerText() : await pg.locator('body').innerText()).slice(-800),
  )
  await shot('failure').catch(() => {})
  process.exitCode = 1
} finally {
  await browser.close()
}
