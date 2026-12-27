import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 512, height: 512 } })
  const icon = await readFile('assets/icon.svg', 'utf8')
  await page.setContent('<style>body{margin:0}svg{display:block;width:512px;height:512px}</style>' + icon)
  await page.screenshot({ path: 'assets/icon.png', omitBackground: true })
} finally {
  await browser.close()
}
