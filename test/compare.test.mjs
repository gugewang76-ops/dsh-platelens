import test from 'node:test'
import assert from 'node:assert/strict'
import { compareCalibrations, interiorValidation } from '../src/compare.js'
import { demo } from '../src/demo.js'
import { analyze } from '../src/engine.js'
import { sheets } from '../src/output.js'

test('Calibration review is side-effect free and has no automated model ranking', () => {
  for (const kind of ['bca', 'elisa', 'bradford']) {
    const d = demo(kind),
      snap = JSON.stringify(d)
    const review = compareCalibrations(d.plates[0], d.mode, d.cfg)
    assert.equal(snap, JSON.stringify(d))
    assert.equal(review.length, 7)
    assert.equal(review[0].model, 'linear')
    const original = review.find((r) => r.model === d.cfg.model)
    assert.equal(original.validation.total, 5)
    assert.ok(original.validation.rmse < 0.000001 && original.validation.count === 5, kind)
    assert.equal(original.valid, analyze(d).samples.filter((r) => r.value !== null).length)
  }
  assert.throws(() => compareCalibrations(null, 'cck', {}))
})
test('Interior validation does not reward point interpolation with zero out-of-sample error', () => {
  const points = [
    { x: 0, y: 0 },
    { x: 1, y: 10 },
    { x: 2, y: 12 },
  ]
  const result = interiorValidation(points, 'interpolate', {})
  assert.equal(result.rmse, 4)
  assert.equal(result.total, 1)
  assert.equal(interiorValidation(points, 'quadratic', {}).rmse, null)
  assert.equal(interiorValidation(points.slice(0, 2), 'linear', {}).rmse, null)
})
test('An invalid replicate remains visible and is not counted as a participating well', () => {
  const d = demo('bca'),
    w = d.plates[0].wells[2]
  w.raw = 'OVER'
  const a = analyze(d),
    r = a.samples[0]
  assert.deepEqual(r.wells, ['A3', 'A4'])
  assert.deepEqual(r.active, ['A4'])
  assert.equal(r.n, 1)
  assert.equal(r.value, null)
  const row = sheets(d, a)[1][1][1]
  assert.equal(row[7], 'A3, A4')
  assert.equal(row[8], 'A4')
})
test('Review propagates from the relevant reference only; no hidden cancellation of flags', () => {
  const d = demo('cck')
  d.plates[0].wells[0].exclude = 'excluded test signal'
  const a = analyze(d)
  assert.match(a.samples[0].status, /关联对照/)
  assert.equal(a.curves[0].midStatus, '待复核')
  assert.equal(a.curves[1].midStatus, '可估计')
  assert.equal(a.combined[0].mid, null)
  assert.ok(a.combined[1].mid)
  const b = demo('bca')
  b.plates[0].wells[0].exclude = 'test'
  assert.match(analyze(b).samples[0].status, /关联背景/)
})

import { seriesFor, chartOptions } from '../src/plot.js'
import { stats } from '../src/math.js'
test('Pooled plot uses independent observations only and respects time', () => {
  const d = demo('cck'),
    a = analyze(d),
    p = a.plates[0]
  const g = seriesFor(d, a, p, 'pooled', 0, 0, 'sem')
  assert.ok(Object.hasOwn(chartOptions(a, p), 'pooled'))
  assert.match(g.subtitle, /24 h/)
  assert.equal(g.total, 16)
  const t = g.points[0]
  assert.equal(t.n, 3)
  assert.equal(t.replicate.length, 3)
  assert.deepEqual(t.runs, ['R1', 'R2', 'R3'])
  assert.equal(stats(t.replicate).sem, t.err)
  assert.equal(stats(t.replicate).mean, t.y)
  const h = seriesFor(d, a, a.plates[1], 'pooled', 0, 0, 'sd')
  assert.match(h.subtitle, /48 h/)
  assert.equal(h.total, 16)
  assert.equal(stats(h.points[0].replicate).sd, h.points[0].err)
  assert.notEqual(h.points[0].y, t.y)
})
test('IC50 plots use geometric means and asymmetric intervals, unobtainable crossings remain missing', () => {
  const d = demo('cck'),
    a = analyze(d),
    p = a.plates[0]
  const mid = seriesFor(d, a, p, 'mid'),
    abs = seriesFor(d, a, p, 'crossing')
  assert.equal(mid.valid.length, 4)
  assert.equal(abs.valid.length, 2)
  assert.equal(abs.points.length, 4)
  assert.equal(abs.points[1].valid, false)
  assert.equal(abs.points[1].y, null)
  assert.equal(mid.points[0].hi, a.combined[0].mid.hi)
  const { lo, hi, y } = mid.points[0]
  assert.ok(Math.abs(lo * hi - y * y) < 1e-7)
  assert.ok(Math.abs((hi + lo) / 2 - y) > 1e-4)
})
test('Unconfirmed independence cannot produce an aggregate view', () => {
  const d = demo('cck')
  d.cfg.independent = false
  const a = analyze(d)
  const options = chartOptions(a, a.plates[0])
  for (const k of ['pooled', 'mid', 'crossing']) assert.equal(Object.hasOwn(options, k), false)
})
