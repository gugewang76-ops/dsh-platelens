import { performance } from 'node:perf_hooks'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { project, plate, restore } from '../src/project.js'
import { analyze } from '../src/engine.js'
import { sheets, excel } from '../src/output.js'
const folder = process.env.PL_QA || 'build/qa'
await mkdir(folder, { recursive: true })
const count = Number(process.argv[2] || 32)
if (!Number.isInteger(count) || count < 1 || count > 128) throw Error('1–128')
let start = performance.now()
function lap(label) {
  const now = performance.now()
  console.log(
    label,
    (now - start).toFixed(0) + ' ms',
    Math.round(process.memoryUsage().rss / 1048576) + ' MiB RSS',
  )
  start = now
}
const items = Array.from({ length: count }, (_, i) => {
  const p = plate('P' + (i + 1), 16, 24)
  p.run = 'R' + (i + 1)
  p.name = 'Batch ' + p.run
  p.source = 'Simulated only'
  for (const [j, w] of p.wells.entries()) {
    w.src = 'Sheet1!' + w.well
    if (j < 3) {
      w.raw = 10
      w.name = '空白'
      w.role = 'blank'
    } else {
      w.role = 'sample'
      w.name = 'Group ' + Math.floor(j / 3)
      w.raw = 10 + 100 * Math.floor(j / 3) + ((j % 3) - 1) + i * 0.01
    }
  }
  return p
})
const d = project('rfu', items, '大批量模拟项目', true)
d.cfg.independent = true
const a = analyze(d)
assert.equal(a.samples.length, count * 127)
assert.equal(a.samples.at(-1).n, 3)
assert.ok(Math.abs(a.samples.at(-1).value - 12700 - (count - 1) * 0.01) < 1e-7)
lap('Analyze ' + count * 384 + ' wells, ' + a.samples.length + ' groups')
const json = JSON.stringify(d)
console.log('project length', Buffer.byteLength(json))
if (process.env.PL_QA) await writeFile(folder + '/scale-' + count + '.json', json)
const again = analyze(restore(json))
assert.equal(again.samples[0].value, a.samples[0].value)
assert.equal(again.samples.at(-1).value, a.samples.at(-1).value)
assert.equal(again.pooled.length, a.pooled.length)
lap('Save, restore and recalculate')
const arr = sheets(d, a)
lap('Prepare sheets')
const x = excel(arr)
console.log('workbook length', x.byteLength)
await writeFile(folder + '/scale-' + count + '.xlsx', x)
lap('Write workbook')
console.log('peak', Math.round(process.resourceUsage().maxRSS / 1024) + ' MiB')
