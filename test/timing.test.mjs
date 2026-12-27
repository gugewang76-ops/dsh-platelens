import test from 'node:test'
import assert from 'node:assert/strict'
import * as XL from '@e965/xlsx'
import { moveClock, instant, timeHeading, convertTime, timeColumns } from '../src/timing.js'
import { findBlocks, workbook } from '../src/read.js'
import { selectBlock, parseSheets, materialize, pairByChannel } from '../src/ingest.js'
import { analyze } from '../src/engine.js'
const read = (s) => findBlocks(workbook(s)[0])
const load = (blocks, unit, append = null) =>
  materialize(
    append,
    blocks,
    blocks.map((b) => ({ ...selectBlock(b, unit), enabled: true })),
    'time',
    'single',
    'timing',
    'required',
    !!append,
  )

test('Time parser recognizes explicit units and does not interpret arbitrary column numbers', () => {
  assert.equal(instant('T0.25h').value, 0.25)
  assert.equal(instant('01:04:30.4').value, 3870.4)
  assert.equal(instant('01:60:00'), null)
  assert.equal(instant('01:30'), null)
  assert.equal(timeHeading('Elapsed Time [s]').unit, 's')
  assert.equal(timeHeading('时间（分钟）').unit, 'min')
  assert.equal(timeHeading('sample time'), null)
  assert.equal(instant('2 h').unit, 'h')
  assert.equal(convertTime(150, 'min', 'h'), 2.5)
  assert.equal(convertTime(30, 'min', 's'), 1800)
  assert.throws(() => convertTime(30, 'min', 'cycle'))
  assert.equal(convertTime(1440, 'min', 'day'), 1)
  assert.equal(instant('2天').unit, 'd')
  assert.equal(timeHeading('Time (days)').unit, 'd')
  assert.equal(timeColumns(['well', 450, 570]).size, 0)
  assert.equal(timeColumns(['well', 'T1', 'T2']).size, 2)
})
test('Wells in columns form a time series with original Excel coordinates', () => {
  const blocks = read('Time (min),Run,A01,B1\n0,R1,1,4\n3,R1,2,5\n12,R1,3,6')
  assert.equal(blocks.length, 3)
  assert.equal(blocks[2].p.wells[12].src, '表格!D4')
  assert.equal(blocks[1].p.wells[0].raw, 2)
  const d = load(blocks, 's')
  assert.equal(d.cfg.timeUnit, 's')
  assert.deepEqual(
    d.plates.map((p) => p.time),
    [0, 180, 720],
  )
  assert.deepEqual(
    d.plates.map((p) => p.run),
    ['R1', 'R1', 'R1'],
  )
})
test('Time across columns preserves layout and supports mixed elapsed units', () => {
  const csv = 'Well,Name,Role,0 s,120 min,5h\nA01,B,Blank,1,1,1\nA02,S1,Sample,2,6,12'
  const parsed = parseSheets(workbook(csv))
  assert.deepEqual(parsed.errors, [])
  assert.equal(parsed.timeUnit, 'h')
  assert.equal(parsed.maps.length, 0)
  const d = load(parsed.blocks, 'h')
  assert.deepEqual(
    d.plates.map((p) => p.time),
    [0, 2, 5],
  )
  assert.equal(d.plates[2].wells[1].src, '表格!F3')
  const a = analyze(d)
  assert.ok(Math.abs(a.timelines[0].slope - 2) < 1e-8)
  assert.equal(a.timelines[0].area, 30)
})
test('Excel durations with [h]:mm:ss are elapsed time rather than days', () => {
  const book = XL.utils.book_new()
  const ws = XL.utils.aoa_to_sheet([
    ['Time', 'A1', 'A02'],
    [0, 9, 1],
    [1 / 24, 7, 3],
    [1.5, 1, 9],
  ])
  for (const a of ['A2', 'A3', 'A4']) ws[a].z = '[h]:mm:ss'
  XL.utils.book_append_sheet(book, ws, 'data')
  const bytes = XL.write(book, { bookType: 'xlsx', type: 'array' })
  const parsed = parseSheets(workbook(new Uint8Array(bytes), 'data.xlsx'))
  assert.deepEqual(parsed.errors, [])
  assert.equal(parsed.timeUnit, 's')
  assert.deepEqual(
    parsed.blocks.map((b) => b.p.time),
    [0, 3600, 129600],
  )
})
test('Repeated wells and ambiguous duration columns cannot become fictional time points', () => {
  assert.throws(() => read('Time,A1,A01\n0,1,0\n1,2,3'), /重复孔号/)
  assert.throws(() => read('Time,A1,A2\n00:30,4,5'), /时间无效/)
  assert.throws(() => read('Well,T0,T1,OD450\nA1,1,2,3'), /同时含时间/)
  const d = load(read('Well,Role,Name,0h,1h,60min\nA1,blank,B,1,1,1\nA2,sample,S,2,7,3'), 'h')
  assert.match(analyze(d).timelines[0].error, /重复|重叠/)
})
test('Appended time points are converted once to the project unit', () => {
  const d = load(read('Well,Time (minutes),OD\nA1,30,1'), 'h')
  assert.equal(d.plates[0].time, 0.5)
  const e = load(read('Well,Time,OD\nA1,7200s,2'), 'min', d)
  assert.equal(e.cfg.timeUnit, 'h')
  assert.equal(e.plates[1].time, 2)
})
test('Bulk pairing matches source plates and time, independent of input sequence', () => {
  const blocks = read(
    'Plate,Run,Well,Time (min),OD450,OD570\nB,R1,A1,30,0.4,0.01\nA,R1,A1,30,0.8,0.05\nA,R1,A1,0,0.3,0.08',
  )
  const order = [4, 1, 3, 0, 5, 2].map((i) => blocks[i])
  const choices = pairByChannel(
    order,
    order.map((b) => selectBlock(b, 'h')),
    'OD450',
    'OD570',
  )
  const d = materialize(null, order, choices, 'od', 'subtract', 'test', 'none')
  assert.deepEqual(
    d.plates.map((p) => [p.time, p.wells[0].raw, p.wells[0].aux]),
    [
      [0, 0.3, 0.08],
      [0.5, 0.4, 0.01],
      [0.5, 0.8, 0.05],
    ],
  )
  const repeat = order.concat(blocks[0], blocks[1])
  assert.throws(
    () =>
      pairByChannel(
        repeat,
        repeat.map((b) => selectBlock(b, 'h')),
        'OD450',
        'OD570',
      ),
    /唯一匹配/,
  )
  assert.throws(() => pairByChannel(order.slice(1), choices.slice(1), 'OD450', 'OD570'), /数量/)
  assert.throws(() => pairByChannel(order, choices, 'OD450', 'OD450'), /不同/)
})

import { demo } from '../src/demo.js'
import { restore } from '../src/project.js'
import { sheets } from '../src/output.js'
import { seriesFor } from '../src/plot.js'
test('A bounded time interval reports observed endpoints and leaves excluded markers visible', () => {
  const d = demo('time')
  d.cfg.windowFrom = 2
  d.cfg.windowTo = 6
  const a = analyze(restore(JSON.stringify(d))),
    t = a.timelines[0]
  assert.equal(t.start, 2)
  assert.equal(t.end, 5)
  assert.equal(t.n, 2)
  assert.ok(Math.abs(t.slope - 4) < 1e-8)
  assert.ok(Math.abs(t.area - 45) < 1e-8)
  assert.equal(t.r2, 1)
  const v = seriesFor(d, a, a.plates[0], 'time')
  assert.equal(v.window, true)
  assert.deepEqual(
    v.groups[0].points.map((p) => p.unused),
    [true, false, false, true],
  )
  const table = sheets(d, a).find(([name]) => name === '时间序列')[1]
  assert.equal(table[1][16], 2)
  assert.equal(table[1][17], 1)
  assert.equal(table[1][18], 'RFU/h')
  d.cfg.windowTo = 2
  assert.throws(() => restore(d), /时间窗口/)
  d.cfg.windowTo = 3
  assert.match(analyze(d).timelines[0].error, /两个时间点/)
})
test('Constant signals have an area and zero slope but no R-squared', () => {
  const d = demo('time')
  for (const p of d.plates) for (const w of p.wells) if (w.role === 'sample') w.raw = 25
  const t = analyze(d).timelines[0]
  assert.equal(t.slope, 0)
  assert.equal(t.area, 120)
  assert.equal(t.r2, null)
})

test('Changing the project clock preserves the duration and window unless explicitly relabelled', () => {
  const d = demo('time')
  const form = { ...d.cfg, windowFrom: 2, windowTo: 6 }
  const { plates, settings, time } = moveClock(d.plates, form, 'P2', 2, 'min')
  assert.deepEqual(
    plates.map((p) => p.time),
    [0, 120, 300, 480],
  )
  assert.equal(time, 120)
  assert.equal(settings.windowFrom, 120)
  assert.equal(settings.windowTo, 360)
  const a = analyze({ ...d, plates, cfg: { ...form, ...settings } })
  assert.ok(Math.abs(a.timelines[0].slope - 4 / 60) < 1e-8)
  assert.ok(Math.abs(a.timelines[0].area - 2700) < 1e-8)
  assert.equal(d.plates[1].time, 2)
  const corrected = moveClock(d.plates, form, 'P2', 3, 'min', 'label')
  assert.equal(corrected.plates[1].time, 3)
  assert.equal(corrected.plates[2].time, 5)
  assert.equal(corrected.settings.windowFrom, 2)
  assert.throws(() => moveClock(d.plates, form, 'P1', 'wrong', 's'), /检查/)
})
