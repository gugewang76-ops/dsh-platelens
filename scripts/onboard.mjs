// A newly created profile can reconnect before the preview notice is dismissed.
// Wait for a clickable workspace rather than assuming a fixed startup delay.
export async function prepareTestWorkspace(page) {
  const next = page.getByRole('button', { name: /^(继续|Continue)$/ }).first()
  const start = page.getByText('开始使用', { exact: true }).first()
  const add = page.getByRole('button', { name: '添加工作区', exact: true }).first()
  const open = page.getByRole('button', { name: '打开', exact: true }).first()
  const until = Date.now() + 90000
  const tryClick = async (el) =>
    el.click({ timeout: 1400 }).then(
      () => true,
      () => false,
    )
  while (Date.now() < until) {
    if (await next.isVisible()) {
      if (await tryClick(next)) await start.waitFor({ timeout: 4500 }).catch(() => {})
    }
    if (await start.isVisible()) await page.keyboard.press('Escape')
    if ((await open.isVisible()) && (await tryClick(open))) return
    if ((await add.isVisible()) && (await tryClick(add))) {
      await open.waitFor({ timeout: 3800 }).catch(() => {})
      if ((await open.isVisible()) && (await tryClick(open))) return
      if (await page.getByText('默认工作区', { exact: true }).first().isVisible()) return
    }
    await page.waitForTimeout(220)
  }
  throw Error('Disposable workspace was not ready')
}
