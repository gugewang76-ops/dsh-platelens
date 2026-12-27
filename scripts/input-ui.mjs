import { chromium } from 'playwright-core'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir = process.env.PL_QA || 'build/qa/inputs'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--disable-background-networking', '--proxy-server=http://127.0.0.1:1'],
})
try {
  for (const touch of [true, false]) {
    const pg = await browser.newPage({
      viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 940 },
      hasTouch: touch,
      isMobile: touch,
    })
    pg.setDefaultTimeout(35000)
    const issues = []
    pg.on('pageerror', (e) => issues.push(e.message))
    const hit = async (item) => (touch ? item.tap() : item.click())
    const cmd = (name) => hit(pg.getByRole('button', { name, exact: true }).first())
    const well = (key) => pg.locator('.platecard [data-well="' + key + '"]')
    const picked = () =>
      pg.locator('.platecard .picked').evaluateAll((list) => list.map((b) => b.dataset.well))
    const snap = async (label) => pg.screenshot({ path: dir + '/' + label + '.png', animations: 'disabled' })
    try {
      await pg.goto(pathToFileURL(resolve('build/PlateLens.html')).href)
      await cmd('布板编辑')
      await hit(well('B3'))
      assert.deepEqual(await picked(), ['B3'])
      await cmd('追加点选')
      await hit(well('D5'))
      await hit(well('G8'))
      await hit(well('D5'))
      assert.deepEqual(await picked(), ['B3', 'G8'])
      await cmd('两点框选')
      await hit(well('D6'))
      await hit(well('C4'))
      assert.deepEqual(await picked(), ['C4', 'C5', 'C6', 'D4', 'D5', 'D6'])
      await snap(touch ? 'touch' : 'pointer')
      assert.equal(await pg.locator('.plmain').evaluate((el) => el.scrollWidth - el.clientWidth), 0)
      await cmd('点选 / 拖动')
      if (!touch) {
        await hit(well('E7'))
        await pg.keyboard.press('Shift+ArrowDown')
        await pg.keyboard.press('Shift+ArrowRight')
        assert.deepEqual(await picked(), ['E7', 'E8', 'F7', 'F8'])
        await pg.keyboard.press('Control+Home')
        assert.deepEqual(await picked(), ['A1'])
        await pg.keyboard.press('End')
        assert.deepEqual(await picked(), ['A12'])
        await well('C3').scrollIntoViewIfNeeded()
        const from = await well('C3').boundingBox(),
          to = await well('E6').boundingBox()
        await pg.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
        await pg.mouse.down()
        await pg.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 })
        await pg.mouse.up()
        assert.equal((await picked()).length, 12)
        await well('H2').click({ modifiers: ['Control'] })
        assert.equal((await picked()).length, 13)
        assert.equal(await pg.locator('.platecard .plwell[tabindex="0"]').count(), 1)
        await snap('keyboard')
        await cmd('规则填充')
        await pg.getByRole('textbox', { name: '孔位范围' }).first().fill('A3:H8')
        await pg.getByText('用两组孔位推断排列', { exact: true }).click()
        await pg.getByLabel('第 1 组孔位').fill('A3,A4')
        await pg.getByLabel('第 2 组孔位').fill('A5,A6')
        await cmd('推断排列')
        assert.equal(await pg.getByRole('button', { name: '选用排列' }).count(), 2)
        assert.match(await pg.locator('.plextra').innerText(), /第 4 组/)
        await snap('rules')
        await pg.getByLabel('核对组的全部孔位').fill('B7,B8')
        await cmd('推断排列')
        assert.equal(await pg.getByRole('button', { name: '选用排列' }).count(), 1)
        await cmd('选用排列')
        assert.ok(await pg.getByLabel('蛇形折返').isChecked())
        await cmd('应用填充')
        assert.equal(await well('B7').innerText(), 'S04')
        assert.equal(await well('H3').innerText(), 'S24')
        await cmd('撤销')
        assert.equal(await well('H3').innerText(), 'S22')
        console.log('PASS disambiguate traversal, check S04 / S24 and undo')
      }
      assert.deepEqual(issues, [])
      console.log(
        'PASS',
        touch ? 'touch / mobile width' : 'keyboard, mouse, Ctrl and drag',
        'selection, viewport and event checks',
      )
    } catch (e) {
      console.error(String(e).slice(0, 610), issues)
      await snap('failure')
      throw e
    } finally {
      await pg.close()
    }
  }
} finally {
  await browser.close()
}
