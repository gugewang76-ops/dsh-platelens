import test from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from 'fflate'
import { excelAsync, excel } from '../src/output.js'
const rows = [
    ['名称', '读数', '提示'],
    ...Array.from({ length: 301 }, (_, i) => ['测试 & ' + i, i * 5, i % 2 ? '' : '同一行']),
  ],
  example = [
    ['列表', rows],
    ['空表', [['名称']]],
  ]
test('Incremental workbook export has a monotone progress indicator and preserves row boundaries', async () => {
  const record = []
  const data = await excelAsync(example, (v) => record.push(v.percent), undefined, 0)
  assert.ok(record.length >= 5 && record.every((v, i) => !i || record[i - 1] <= v))
  assert.equal(record.at(-1), 100)
  // ZIP local header for the first entry must use the fixed DOS date (2000-01-01).
  const header = new DataView(data.buffer, data.byteOffset, data.byteLength)
  assert.equal(header.getUint16(10, true), 0)
  assert.equal(header.getUint16(12, true), (20 << 9) + 33)
  assert.deepEqual(data, excel(example))
  const doc = strFromU8(unzipSync(data)['xl/worksheets/sheet1.xml'])
  assert.equal(doc.match(/<row /g).length, 302)
  assert.match(doc, /测试 &amp; 300/)
  assert.match(doc, /B302" s="0"><v>1500<\/v>/)
})
test('Abort an Excel export without finalizing a partial file', async () => {
  const controller = new AbortController()
  await assert.rejects(
    excelAsync(example, () => controller.abort(), controller.signal, 0),
    /取消/,
  )
})
