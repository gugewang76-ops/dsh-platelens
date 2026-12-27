import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
const dir = process.env.PL_QA || 'build/qa'
const source = await readFile(process.env.PL_AXE || 'node_modules/axe-core/axe.min.js', 'utf8')
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--disable-background-networking', '--proxy-server=http://127.0.0.1:1'],
})
const page = await browser.newPage({ viewport: { width: 1220, height: 940 }, locale: 'zh-CN' })
const report = {}
async function audit(name) {
  const result = await page.evaluate(async () => {
    await document.fonts.ready
    const { violations } = await window.axe.run(document.querySelector('[role=dialog]') || document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
      resultTypes: ['violations'],
    })
    return violations.map((r) => ({
      id: r.id,
      impact: r.impact,
      help: r.help,
      count: r.nodes.length,
      nodes: r.nodes
        .slice(0, 18)
        .map((n) => ({ html: n.html.slice(0, 180), target: n.target, failure: n.failureSummary })),
    }))
  })
  report[name] = result
  console.log(name, JSON.stringify(result.map((v) => v.id + ' ' + v.count)))
}
try {
  page.setDefaultTimeout(12000)
  await page.goto(pathToFileURL(resolve('build/PlateLens.html')).href)
  await page.locator('.plplate').waitFor()
  await page.addScriptTag({ content: source })
  const button = (s) => page.getByRole('button', { name: s, exact: true }).first()
  const nav = (s) => page.locator('nav').getByText(s, { exact: true }).click()
  await audit('home')
  for (const [name, tab] of [
    ['layout', '布板编辑'],
    ['review', '结果质控'],
    ['chart', '图表'],
    ['library', '实验库'],
  ]) {
    await nav(tab)
    await audit(name)
  }
  await nav('工作台')
  for (const [name, label] of [
    ['settings', '分析设置'],
    ['import', '导入数据'],
    ['assistant', '布板助手'],
    ['export', '导出结果'],
    ['confirm', '核对布板'],
  ]) {
    if (name === 'confirm') await nav('布板编辑')
    await button(label).click()
    await page.getByRole('dialog').waitFor()
    await audit(name)
    await page.keyboard.press('Escape')
  }
  await nav('工作台')
  await button('切换深色').click()
  await audit('dark-transition')
  await page.mouse.move(1, 1)
  await audit('dark')
  await page.setViewportSize({ width: 390, height: 850 })
  await audit('narrow')
  await button('切换浅色').click()
  await audit('narrow-light')
  if (Object.values(report).some((list) => list.length)) process.exitCode = 1
} finally {
  await writeFile(dir + '/accessibility.json', JSON.stringify(report, null, 2))
  await browser.close()
}
