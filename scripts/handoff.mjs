// Assemble a portable, read-only handoff. Only include known synthetic outputs.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve, posix, dirname, basename } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { zipSync, unzipSync, strToU8 } from 'fflate'
const { PL_HANDOFF, PL_REPORTS, PL_MARKED } = process.env
assert.ok(PL_HANDOFF && PL_REPORTS && PL_MARKED)
const { marked } = await import(pathToFileURL(resolve(PL_MARKED)).href)
const out = resolve(PL_HANDOFF),
  data = {}
await mkdir(out, { recursive: true })
const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const folder = 'PlateLens-' + version
const source = await readFile('scripts/welcome.html', 'utf8')
function add(path, bytes) {
  assert.ok(!path.startsWith('/') && !path.includes('..') && !data[path])
  data[path] = typeof bytes === 'string' ? strToU8(bytes) : bytes
}
const read = (f) => readFile(f)
const checksum = (bytes) => createHash('sha256').update(bytes).digest('hex')
add('快速开始.html', source)
add('docs/guide.css', await read('scripts/guide.css'))
add('docs/images/icon.png', await read('assets/icon.png'))
for (const name of ['LICENSE', 'NOTICES.md']) add(name, await read(name))
for (const name of [
  'workbench',
  'dose',
  'models',
  'layout',
  'compare',
  'market-get',
  'market-search',
  'market-installed',
  'public-market',
  'catalog-directory',
  'catalog-results',
])
  add('docs/images/' + name + '.png', await read('docs/images/' + name + '.png'))
const files = [
  'dsh-platelens-' + version + '.tgz',
  'dsh-platelens-' + version + '.tgz.sha256',
  'SHA256SUMS',
  'PlateLens.html',
  'PlateLens-Examples-' + version + '.zip',
]
for (const file of files) add('发布/' + file, await read('build/' + file))
for (const line of (await readFile('build/SHA256SUMS', 'utf8')).trim().split('\n')) {
  const [hash, name] = line.split('  ')
  assert.equal(checksum(data['发布/' + name]), hash)
}
for (const name of ['bca', 'elisa', 'cck'])
  for (const ext of ['pdf', 'xlsx']) {
    const f = name + '.' + ext
    const content = await read(resolve(PL_REPORTS, f))
    if (ext === 'pdf') assert.ok(content.subarray(0, 4).toString() === '%PDF')
    else {
      const book = unzipSync(content)
      const cell = new TextDecoder().decode(book['xl/worksheets/sheet1.xml'])
      assert.ok(cell.includes('模拟'))
    }
    add('示例结果/' + f, content)
  }
const aliases = new Map([['README.md', '../快速开始.html']])
const docs = ['docs/INSTALL.md', 'docs/GUIDE.md', 'METHODS.md', 'PRIVACY.md', 'docs/VERIFICATION.md']
for (const doc of docs) aliases.set(basename(doc), basename(doc, '.md') + '.html')
function mapUrl(url) {
  const link = url.split('/').at(-1)
  if (aliases.has(link) && (!url.startsWith('https:') || url.includes('/gugewang76-ops/dsh-platelens/blob/')))
    return aliases.get(link)
  if (url.includes('/releases/download/') && files.includes(link)) return '../发布/' + link
  return url
}
const header = source
  .slice(source.indexOf('<header>'), source.indexOf('</header>') + '</header>'.length)
  .replaceAll('docs/', '')
  .replace('href="快速开始.html"', 'href="../快速开始.html"')
for (const path of docs) {
  const text = await readFile(path, 'utf8')
  let content = marked.parse(text).replaceAll(/href="([^"]+)"/g, (_, url) => 'href="' + mapUrl(url) + '"')
  const outline = []
  content = content.replace(/<h2>(.*?)<\/h2>/g, (_, heading) => {
    const section = 'part-' + (outline.length + 1)
    outline.push('<a href="#' + section + '">' + heading + '</a>')
    return '<h2 id="' + section + '">' + heading + '</h2>'
  })
  if (outline.length >= 3)
    content = content.replace(
      '</h1>',
      '</h1><details class="toc"><summary>本页目录 · ' +
        outline.length +
        ' 节</summary><div>' +
        outline.join('') +
        '</div></details>',
    )
  content = content.replace(/<table>[\s\S]*?<\/table>/g, (table) => {
    const headers = Array.from(table.matchAll(/<th>([^<]+)<\/th>/g), (m) => m[1])
    assert.ok(headers.length >= 2 && headers.length <= 3)
    let position = 0
    const rendered = table
      .replace('<table>', '<table role="table">')
      .replace('<thead>', '<thead role="rowgroup">')
      .replace('<tbody>', '<tbody role="rowgroup">')
      .replaceAll('<tr>', '<tr role="row">')
      .replaceAll('<th>', '<th scope="col" role="columnheader">')
      .replaceAll('<td>', () => {
        const col = position++ % headers.length
        return (
          '<td role="cell">' +
          (col === 0 ? '' : '<span class="mobile-caption" aria-hidden="true">' + headers[col] + '</span>')
        )
      })
    assert.equal(position % headers.length, 0)
    return '<div class="scroll">' + rendered + '</div>'
  })
  const title = text.split('\n')[0].replace(/^# /u, '')
  const html =
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';img-src \'self\' file: data:;style-src \'self\' file:;base-uri \'none\';form-action \'none\'"><title>' +
    title +
    ' · PlateLens</title><link rel="stylesheet" href="guide.css"><link rel="icon" href="images/icon.png"><body>' +
    header +
    '<main class="frame"><article class="page">' +
    content +
    '<p><a href="../快速开始.html">← 返回快速开始</a></p></article></main></body></html>'
  add('docs/' + aliases.get(basename(path)), html)
}
add(
  '先读我.txt',
  '\uFEFF' +
    [
      '酶标仪数据分析助手 · PlateLens ' + version,
      '',
      '请完整解压到自己的文件夹，双击「快速开始.html」。',
      '在无网络的电脑上，也可以用新版 Chromium 浏览器直接打开「发布」文件夹里的 PlateLens.html。',
      '在 Windows DSH 里使用时，请先点「快速开始」下方的「复制插件路径」，再到「插件 → 添加插件」粘贴地址，安装并立即启用。',
      '在线安装请在「插件 → 插件市场」搜索「酶标仪」或「PlateLens」，选择 gugewang76-ops 的 dsh-platelens，点击「安装 → 确认安装」。以下作者索引仅供「发现」或备用目录使用。',
      'https://raw.githubusercontent.com/gugewang76-ops/dsh-platelens/main/index.json',
      '插件包位于「发布」文件夹，无需解压 tgz。可在 docs/INSTALL.html 查看安装图解。',
      '',
      '三份 PDF 与 Excel 示例结果均为模拟数据，不作真实实验结论。请保留原始文件，在关闭页面之前下载项目 JSON。',
      '当前压缩包内的练习集需另行解压，包含 12 份长表、12 份示范项目及 6 种空白长表。',
      '',
      '发布页 https://github.com/gugewang76-ops/dsh-platelens/releases/tag/v' + version,
      '版本校验见 发布/SHA256SUMS，交付目录文件清单见 SHA256SUMS.txt。',
      '',
    ].join('\r\n'),
)
for (const [name, content] of Object.entries(data)) {
  if (!name.endsWith('.html') || name.startsWith('发布/')) continue
  const html = new TextDecoder().decode(content)
  for (const [, path] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (path.startsWith('#')) {
      assert.ok(html.includes('id="' + path.slice(1) + '"'))
      continue
    }
    if (path.startsWith('https:')) continue
    const link = posix.resolve('/kit', posix.dirname(name), path)
    assert.ok(link.startsWith('/kit/') && data[link.slice(5)], name + ' refers to missing file ' + path)
  }
}
add(
  'SHA256SUMS.txt',
  Object.entries(data)
    .map(([name, bytes]) => checksum(bytes) + '  ' + name + '\n')
    .join(''),
)
const entries = {}
for (const [name, bytes] of Object.entries(data)) {
  const file = resolve(out, folder, name)
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, bytes)
  entries[folder + '/' + name] = bytes
}
const zip = zipSync(entries, { level: 6, mtime: new Date(2000, 0, 1) })
const tested = unzipSync(zip)
for (const [k, v] of Object.entries(entries)) assert.equal(checksum(v), checksum(tested[k]))
const name = folder + '-Offline-Kit.zip'
await writeFile(resolve(out, name), zip)
await writeFile(resolve(out, name + '.sha256'), checksum(zip) + '  ' + name + '\n')
console.log('PASS offline kit', Object.keys(tested).length, zip.length, checksum(zip))
