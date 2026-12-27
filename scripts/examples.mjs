import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { strToU8, zipSync, unzipSync } from 'fflate'
import { excel } from '../src/output.js'
import { demo } from '../src/demo.js'
import { lesson, template } from '../src/lesson.js'
import { assays, shapes, restore } from '../src/project.js'
import { workbook } from '../src/read.js'
import { parseSheets } from '../src/ingest.js'
import assert from 'node:assert/strict'

const { version } = JSON.parse(await readFile('package.json', 'utf8'))
const files = {},
  index = [
    'PlateLens 酶标仪数据分析助手 · ' + version,
    '本包的所有数据均为模拟，不能用于校准仪器、验证试剂盒或诊断。',
    '下载和说明见 https://github.com/gugewang76-ops/dsh-platelens',
    '',
    '01-Excel 逐一导入 .xlsx 练习从原始读数到结果的操作。文件第二页有参考答案。',
    '02-Projects 导入 .platelens.json 可查看已核对的模拟项目。',
    '03-Templates 请用对应规格的空白表填写自己的读数，不要修改练习表代用。',
    '请先解压，每次只打开一个示例。文件名中的编码与下方一致。',
    '',
  ]
for (const k of Object.keys(assays)) {
  const book = lesson(k)
  files['01-Excel/' + k + '.xlsx'] = excel(book)
  files['02-Projects/' + k + '.platelens.json'] = strToU8(JSON.stringify(demo(k)))
  index.push(k + '    ' + assays[k].title + '    ' + book[1][1].find(([q]) => q === '核对点')[1])
}
for (const size of Object.keys(shapes)) files['03-Templates/' + size + '-well.xlsx'] = excel(template(size))
files['README.txt'] = strToU8('\uFEFF' + index.join('\r\n') + '\r\n')
const path = 'build/PlateLens-Examples-' + version + '.zip'
await mkdir('build', { recursive: true })
await writeFile(path, zipSync(files, { level: 6, mtime: new Date(2000, 0, 1) }))
const check = unzipSync(await readFile(path))
assert.equal(Object.keys(check).length, 31)
for (const [key, bytes] of Object.entries(check)) {
  if (key.endsWith('.json')) assert.ok(restore(new TextDecoder().decode(bytes)).demo)
  if (key.endsWith('.xlsx')) {
    const { blocks, errors, lesson: tag } = parseSheets(workbook(bytes, key))
    assert.deepEqual(errors, [])
    assert.ok(blocks.length)
    if (key.startsWith('01')) assert.ok(tag)
  }
}
console.log('Validated', path, Object.keys(check).length, 'files')
