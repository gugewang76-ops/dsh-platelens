import test from 'node:test'
import assert from 'node:assert/strict'
import { fitCurve, num, kinetics, geometric, stats } from '../src/math.js'
import { project, plate, assign, fill, range, restore, layout, assays, convert } from '../src/project.js'
import { analyze, estimateResponse } from '../src/engine.js'
import { demo } from '../src/demo.js'
function close(observed, expected, tol = 1e-6) {
  assert.ok(
    Number.isFinite(observed) && Math.abs(observed - expected) < tol,
    'expected ' + expected + ', got ' + observed,
  )
}
const pick = (d, name, pi = 0) => analyze(d).plates[pi].rows.find((r) => r.name === name)
const find = (d, well) => d.plates[0].wells.find((w) => w.well === well)
for (const mode of Object.keys(assays))
  test(mode + ' project roundtrip', () => {
    const d = demo(mode),
      a = analyze(restore(JSON.stringify(d))),
      b = analyze(d)
    assert.deepEqual(a.rows, b.rows)
    assert.ok(a.samples.length && a.samples.some((r) => Number.isFinite(r.value)))
  })
test('BCA dilution, row order, CV, limits', () => {
  const doc = demo('bca')
  close(pick(doc, 'S01').value, 2.5)
  close(pick(doc, 'S23').value, 7.5)
  assert.deepEqual(pick(doc, 'S11').wells, ['D5', 'D6'])
  close(pick(doc, 'S11').cv, 35.35533906)
  assert.equal(pick(doc, 'S24').value, null)
  assert.equal(pick(doc, 'S24').relation, '>')
})
test('ELISA reference, LOQ, QC and same sample two dilutions', () => {
  const r = analyze(demo('elisa'))
  assert.equal(r.samples.length, 33)
  assert.equal(new Set(r.samples.map((r) => r.name)).size, 32)
  const dupe = r.samples.filter((r) => r.name === 'S01')
  assert.equal(dupe.length, 2)
  for (const row of dupe) close(row.value, 400)
  assert.equal(r.samples.find((r) => r.name === 'S08').limit, 100)
  assert.equal(r.samples.find((r) => r.name === 'S31').limit, 1600)
  close(r.rows.find((r) => r.name === '高质控').value, 315)
})
test('QC failure marks plate', () => {
  const d = demo('elisa')
  for (const w of d.plates[0].wells) if (w.name === '低质控') w.hi = 36
  assert.ok(analyze(d).plates[0].alerts.some((m) => m.includes('质控未通过')))
})
test('competitive signal %B/B0 with measured NSB and blank', () => {
  const d = project('elisa', [plate('a', 3, 4)])
  d.cfg.competitive = true
  const wells = [
    ['blank', 0.05],
    ['nsb', 0.09],
    ['b0', 0.89],
    ['sample', 0.49],
    ...[1, 2, 4, 8, 16, 32, 64].map((x) => ['std', 0.09 + 0.8 / (1 + (x / 8) ** 1.5), x]),
  ]
  wells.forEach(([role, raw, x], i) =>
    Object.assign(d.plates[0].wells[i], { role, raw, x: x ?? null, name: role + i }),
  )
  const out = analyze(d)
  close(out.samples[0].value, 8)
  close(out.samples[0].y, 50)
  d.plates[0].wells[2].raw = 0.09
  assert.equal(analyze(d).samples[0].value, null)
})
test('CCK reference relation, CI and IC50 definitions', () => {
  const d = demo('cck'),
    out = analyze(d),
    r = out.plates[1].rows.find((r) => r.name === 'X · 2')
  close(r.value, 60)
  close(r.inhibition, 40)
  assert.deepEqual(r.links, ['G6', 'A1', 'B1', 'C1', 'G1'])
  const x = out.plates[1].curves[0],
    y = out.plates[1].curves[1]
  close(x.mid, 2)
  close(x.crossing, 2 * Math.sqrt(5 / 3))
  close(y.mid, 2)
  assert.equal(y.crossing, null)
  assert.match(y.crossStatus, /未达到/)
  close(out.combined[2].mid.mean, 1.993311)
  close(out.combined[2].crossing.lo, 2.005431)
  d.plates[1].wells.filter((w) => w.name === 'X · 2').forEach((w) => (w.bg = 'X1'))
  close(analyze(d).plates[1].rows.find((r) => r.name === 'X · 2').inhibition, 35)
})
test('unidentified or duplicate runs excluded from pooled estimates', () => {
  const d = demo('cck')
  d.plates[1].run = 'R2'
  assert.equal(analyze(d).combined.find((r) => r.time === 48).mid, null)
})
test('zero control never yields infinity', () => {
  const d = demo('cck')
  for (const w of d.plates[0].wells) if (w.role === 'ctrl') w.raw = 0.05
  assert.equal(analyze(d).samples[0].value, null)
})
test('do not clip signals outside 0-100', () => {
  const d = demo('cck')
  for (const w of d.plates[0].wells) if (w.name === 'X · 2') w.raw = 0.97
  close(pick(d, 'X · 2').inhibition, -10)
})
test('paired ratio before averaging, signal and no division by zero', () => {
  const d = demo('dual')
  find(d, 'B4').raw = 40
  find(d, 'B4').aux = 12
  find(d, 'B5').raw = 70
  find(d, 'B5').aux = 32
  find(d, 'B6').exclude = '例'
  close(pick(d, '组 01').value, 2.5)
  assert.equal(pick(d, '组 04').value, null)
})
test('trapezoid, intercept, duplicate timestamps', () => {
  const k = kinetics([
    { x: 5, y: 11 },
    { x: 0, y: 1 },
    { x: 2, y: 5 },
  ])
  close(k.area, 30)
  close(k.slope, 2)
  close(k.intercept, 1)
  assert.throws(() =>
    kinetics([
      { x: 0, y: 1 },
      { x: 0, y: 2 },
    ]),
  )
  const t = analyze(demo('time')).timelines[0]
  close(t.slope, 4)
  close(t.area, 136)
})
for (const g of [1, 0.5, 1.5])
  for (const s of [1, -1])
    test('shape ' + g + ' direction ' + s, () => {
      const data = [0.125, 0.25, 0.5, 1, 2, 4, 8, 16].map((x) => ({
        x,
        y: 20 + 80 / (1 + (2 / x) ** (2 * s)) ** g,
      }))
      const f = fitCurve(data, g === 1 ? 'four' : 'five', { weight: '1/y2' })
      close(f.params.C, 2)
      close(f.params.g, g)
      close(f.predict(f.midpoint), 60)
      for (const p of data) close(f.inverse(p.y), p.x)
      assert.equal(f.inverse(0), null)
    })
for (const [method, fn] of Object.entries({
  quadratic: (x) => 4 + x * 0.8 + x * x * 0.003,
  linear: (x) => 12 + x * 0.07,
  loglog: (x) => 0.57 * x ** 1.3,
  semilog: (x) => 4 - 2 * Math.log(x),
  interpolate: (x) => 2 * x,
}))
  test(method + ' inverse', () => {
    const c = fitCurve(
      [1, 5, 8, 19].map((x) => ({ x, y: fn(x) })),
      method,
    )
    close(c.inverse(fn(7)), 7)
  })
test('bounds, nonmonotone, log, repeated x', () => {
  const pts = (y) => y.map((v, x) => ({ x, y: v }))
  assert.throws(() => fitCurve(pts([1, 2, 3]), 'loglog'))
  assert.throws(() => fitCurve(pts([1, 2, 1]), 'quadratic'))
  assert.throws(() => fitCurve(pts([1, 2, 1, 3]), 'interpolate'))
  assert.throws(() => fitCurve(pts([1, 2, 3, 4]), 'linear', { weight: '1/x' }))
  assert.throws(() =>
    fitCurve([
      { x: 1, y: 4 },
      { x: 1, y: 8 },
    ]),
  )
  assert.throws(() => estimateResponse(pts([2, 2, 2, 2, 2, 2])))
  assert.equal(geometric([1, null, 2]), null)
})
test('safe numbers, missing, CV, unit', () => {
  assert.equal(num(''), null)
  assert.equal(num('OVER'), null)
  assert.equal(num('=3+1'), null)
  assert.equal(num('−1.5e2'), -150)
  assert.equal(stats([0, 0]).cv, null)
  assert.equal(stats([1]).sd, null)
  close(convert('ng/mL', 'pg/mL'), 1000)
  assert.throws(() => convert('mM', 'mg/mL'))
})
test('exclusions, invalid references, empty values', () => {
  const d = demo('bca')
  find(d, 'A3').raw = 'OVER'
  assert.equal(pick(d, 'S01').value, null)
  find(d, 'A3').exclude = '超量程'
  assert.equal(pick(d, 'S01').n, 1)
  assert.equal(find(d, 'A3').raw, 'OVER')
  find(d, 'A1').raw = null
  assert.equal(pick(d, 'S01').value, null)
})
test('layout pairing and traversal are independent', () => {
  const p = plate('a')
  const sel = (opt, name) =>
    fill(p, { range: 'A3:H8', reps: 2, ...opt })
      .filter((w) => w.name === name)
      .map((w) => w.well)
  assert.deepEqual(sel({}, 'S02'), ['A5', 'A6'])
  assert.deepEqual(sel({ order: 'col' }, 'S02'), ['B3', 'B4'])
  assert.deepEqual(sel({ axis: 'vertical', order: 'col' }, 'S02'), ['C3', 'D3'])
  assert.deepEqual(sel({ split: true }, 'S01'), ['A3', 'A6'])
  assert.equal(range('B3:A1', p).length, 6)
  assert.throws(() => fill(p, { range: 'A1:B3', reps: 2 }))
  assert.throws(() =>
    assign(p, [
      { well: 'A1', role: 'std', x: 1 },
      { well: 'A1', role: 'ctrl' },
    ]),
  )
  assert.ok(layout(demo('bca').plates[0]).every((v) => !('raw' in v) && !('exclude' in v)))
})
test('reject invalid project data', () => {
  const d = demo('bca')
  d.plates[0].wells[1].well = 'A1'
  assert.throws(() => restore(d))
})
