import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/demo.js'
import { project, plate, convert, fill, fields, validateConfig } from '../src/project.js'
import { analyze } from '../src/engine.js'
import { workbook, paste, findBlocks, manualBlock, cellIndex, mapFromSheet, combine } from '../src/read.js'
import { parseSheets, selectBlock, summary, materialize } from '../src/ingest.js'
import { sheets } from '../src/output.js'
const approx = (a, b) =>
  assert.ok(Number.isFinite(a) && Math.abs(a - b) < 1e-6, 'expected ' + b + ' got ' + a)
const tsv = (s) => workbook(s)[0]
test('Preserve zero, negative readings, and quoted delimiters', () => {
  const data =
    'Well,OD,Name,Role\r\nA01,0,"a,b",sample\r\nA2,-0.025,"a""b",sample\r\nA3,OVER,x,sample\r\nA4,,y,sample\r\n'
  const b = findBlocks(tsv(data))[0],
    w = b.p.wells
  assert.equal(w[0].raw, 0)
  assert.equal(w[0].name, 'a,b')
  assert.equal(w[1].raw, -0.025)
  assert.equal(w[1].name, 'a"b')
  assert.equal(w[2].raw, 'OVER')
  assert.equal(w[3].raw, null)
  assert.equal(summary(b).invalid, 1)
  assert.throws(() => paste('a,"b'))
})
test('Reader matrix with leading metadata, missing trailing columns', () => {
  const grid = [[' OD 562 nm'], ['', 1, 2, 3], ['A', 1, 2], ['B', 3, 0]]
  const meta = { file: 'a', sheet: 'b', grid }
  const b = findBlocks(meta)[0]
  assert.equal(b.area, 'B3:D4')
  assert.equal(b.p.wells.at(-1).raw, null)
  assert.equal(b.p.wells[4].raw, 0)
  assert.equal(b.p.wells[0].src, 'b!B3')
})
test('Transpose and range selection maintain original locations', () => {
  const m = tsv('Plate R2 48h\n\tA\tB\n1\t1\t4\n2\t2\t5\n3\t3\t6')
  const b = findBlocks(m)[0]
  assert.equal(b.p.run, 'R2')
  assert.equal(b.p.time, 48)
  assert.equal(b.type, 'transpose')
  assert.deepEqual(
    b.p.wells.map((w) => w.raw),
    [1, 2, 3, 4, 5, 6],
  )
  assert.equal(b.p.wells.at(-1).src, '表格!C5')
  assert.deepEqual(cellIndex('aa21'), { r: 20, c: 26 })
  assert.throws(() => manualBlock(m, 5, 2, 10, 10))
})
test('Reject duplicate wells, invalid fields and ambiguous sample names', () => {
  assert.throws(() => findBlocks(tsv('Well,Value\nA01,1\nA1,2')), /重复孔号/)
  assert.throws(() => findBlocks(tsv('Well,Value,Role\nA1,1,sample')), /缺少名称/)
  assert.throws(() => findBlocks(tsv('Well,Value,Role\nA1,1,unknown_role')))
  assert.throws(() => findBlocks(tsv('Well,Value,Role,Name,Dil\nA1,1,sample,X,0')))
  assert.throws(() => findBlocks(tsv('Well,Value\nA1,0\nZ95,2')))
})
test('Matrix layout identifies blank and standards and refuses numbered standards', () => {
  const p = plate('P1', 2, 3)
  const map = mapFromSheet(tsv('\t1\t2\t3\nA\t空白\tSTD:2\tT\nB\t空白\tSTD:2\tT'), p)
  assert.deepEqual(
    map.map((w) => w.role),
    ['blank', 'std', 'sample', 'blank', 'std', 'sample'],
  )
  assert.throws(() => mapFromSheet(tsv('STD1\tT\tT\nSTD2\tY\tY'), p))
})
test('Compatible auxiliary blocks pair by well and report provenance', () => {
  const b = findBlocks(
    tsv('Plate,Well,Time,OD450,OD570\nA,A1,24,0.50,0.1\nA,A2,24,0.25,0.1\nB,A1,24,0.20,0.1'),
  )
  assert.equal(b.length, 4)
  assert.equal(combine(b[0], b[1], 0).wells[1].aux, 0.1)
  assert.throws(() => combine(b[0], b[3], 0), /板号/)
  const q = combine(b[0], b[1], 0)
  assert.match(q.source, /参考/)
  assert.match(q.wells[0].auxSrc, /E2/)
  assert.throws(() => combine(b[0], { ...b[1], p: { ...b[1].p, time: 48 } }, 0))
})
test('Channel assignments cannot be used twice', () => {
  const data = findBlocks(tsv('Well,OD450,OD550,OD650\nA1,0.9,0.7,0.4\nA2,0.3,0.2,0.1'))
  const c = data.map((b, i) => ({ ...selectBlock(b), enabled: i < 2, second: '2' }))
  assert.throws(() => materialize(null, data, c, 'od', 'subtract', 'a', 'none'), /一次/)
  c[1].enabled = false
  const d = materialize(null, data, c, 'od', 'subtract', 'a', 'none')
  assert.equal(d.plates.length, 1)
  assert.equal(d.plates[0].wells[0].aux, 0.4)
})
test('Partial long-format reads can select smaller geometry', () => {
  const data = findBlocks(tsv('Well,Value\nA1,0\nB3,1'))
  const build = (shape) =>
    materialize(null, data, [{ ...selectBlock(data[0]), enabled: true, shape }], 'od', 'single', 'p', 'none')
  assert.equal(build('6').plates[0].wells.length, 6)
  assert.equal(build('384').plates[0].wells.length, 384)
})
test('Independent layout pages can be explicitly joined on plate ID', () => {
  const main = tsv('Plate,Well,Value\nP1,A1,1\nP2,A1,2')
  const map = tsv('板号,孔位,角色,名称\nP1,A1,样本,F1\nP2,A1,样本,F2')
  const { blocks, maps, errors } = parseSheets([main, map])
  assert.equal(maps.length, 1)
  assert.deepEqual(errors, [])
  const make = (link) =>
    materialize(
      null,
      blocks,
      blocks.map((b) => ({ ...selectBlock(b), enabled: true, mapMeta: link ? maps[0] : null })),
      'od',
      'single',
      'A',
      'none',
    )
  assert.equal(analyze(make(false)).samples.length, 0)
  assert.deepEqual(
    analyze(make(true)).samples.map((r) => r.name),
    ['F1', 'F2'],
  )
})
test('Blank-corrected title and formulas trigger review', () => {
  const b = findBlocks({ ...tsv('Blank Corrected\n\t1\t2\t3\nA\t0\t1\t2\nB\t3\t4\t5'), formulas: 2 })[0]
  assert.ok(b.derived)
  assert.equal(summary(b).notes.length, 2)
})
test('Blank and zero are separate operations with explicit evidence', () => {
  const d = project('bca', [plate('z', 2, 3)])
  d.cfg.zero = true
  d.cfg.zeroBackground = false
  const entries = [
    ['blank', 0.05],
    ['zero', 0.15],
    ['std', 1.15, 1],
    ['std', 2.15, 2],
    ['sample', 0.65],
    ['sample', 0.65],
  ]
  for (const [i, [role, raw, x]] of entries.entries())
    Object.assign(d.plates[0].wells[i], fields({ role, x, name: role + String(x || '') }), { raw })
  const a = analyze(d)
  approx(a.curves[0].data[0].y, 0.1)
  approx(a.samples[0].value, 0.5)
  assert.deepEqual(a.samples[0].links, ['A1'])
  d.cfg.zeroBackground = true
  assert.equal(analyze(d).samples[0].value, null)
})
test('Failed quality control is visible on sample rows and exports', () => {
  const d = demo('elisa')
  d.plates[0].wells.filter((w) => w.role === 'qc').forEach((w) => (w.hi = w.lo))
  const a = analyze(d)
  assert.ok(a.samples.every((r) => r.status.includes('整板质控')))
  assert.ok(sheets(d, a)[1][1][1][32].includes('整板质控'))
})
test('Dilution comparison is within one plate with no silent selection', () => {
  const d = demo('elisa'),
    a = analyze(d)
  assert.equal(a.dilutions.length, 1)
  approx(a.dilutions[0].spread, 0)
  assert.equal(a.dilutions[0].rows.length, 2)
  d.plates[0].wells.find((w) => w.name === 'S01').raw = null
  assert.equal(analyze(d).dilutions[0].spread, null)
})
test('Missing one of three curves cannot silently become an n=2 summary', () => {
  const d = demo('cck')
  for (const w of d.plates[0].wells) if (w.series === 'X' && w.role === 'sample') w.role = 'skip'
  const a = analyze(d)
  assert.equal(a.combined.find((g) => g.time === 24 && g.name === 'X').mid, null)
  assert.equal(a.pooled.find((r) => r.time === 24 && r.series === 'X').valid, false)
})
test('International unit spellings and invalid conversions', () => {
  approx(convert('μg/ml', 'mg/mL'), 0.001)
  approx(convert('ug/ul', 'g/L'), 1)
  approx(convert('ng/µL', 'pg/mL'), 1000000)
  assert.throws(() => validateConfig('cck', { display: 'ng/mL' }))
  assert.throws(() => validateConfig('bca', { unit: 'mM', display: 'mg/mL' }))
})
test('Range filling requires a full rectangle and keeps index zero', () => {
  const p = plate('1')
  assert.throws(() => fill(p, { range: 'A1,A3' }))
  assert.equal(fill(p, { range: 'A1:A2', start: 0 })[0].name, 'S00')
})
test('New project does not inherit any simulated wells or settings', () => {
  const main = tsv('Well,Value\nA1,3'),
    data = findBlocks(main)
  const d = materialize(
    demo('bca'),
    data,
    [{ ...selectBlock(data[0]), enabled: true }],
    'bca',
    'single',
    'imported',
    'required',
  )
  assert.ok(!d.demo && !d.confirmed && !d.cfg.display)
  assert.ok(!d.plates[0].wells.some((w) => w.role === 'sample'))
})
test('Bulk imports reject excess sheets before creating plates', () => {
  assert.throws(
    () =>
      findBlocks(tsv('Well,Value,Plate\n' + Array.from({ length: 129 }, (_, i) => 'A1,0,p' + i).join('\n'))),
    /最多/,
  )
})
