import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/demo.js'
import { analyze } from '../src/engine.js'
import { sheets } from '../src/output.js'
import { chartOptions, scale, seriesFor } from '../src/plot.js'
const near = (x, y) => assert.ok(Number.isFinite(x) && Math.abs(x - y) < 1e-8)
test('LDH pairs spontaneous and maximum controls by name', () => {
  const d = demo('ldh'),
    a = analyze(d)
  const low = a.samples.find((r) => r.name === 'A5'),
    hi = a.samples.find((r) => r.name === 'B5')
  near(low.value, 50)
  near(hi.value, 37.5)
  near(low.denominator, 0.8)
  near(hi.denominator, 0.67)
  assert.ok(low.links.includes('A2') && low.links.includes('C3') && !low.links.includes('E3'))
  assert.equal(a.samples.length, 14)
  const plot = seriesFor(d, a, a.plates[0], 'bars')
  near(plot.valid.find((r) => r.name === 'A5').err, 1)
  const line = sheets(d, a)[1][1].find((r) => r[5] === 'A5')
  near(line[34], 0.12)
  near(line[35], 0.92)
  near(line[36], 50)
})
test('LDH invalid controls block only affected series', () => {
  const d = demo('ldh')
  d.plates[0].wells.filter((w) => w.role === 'maximum' && w.name === '系列 A').forEach((w) => (w.raw = 0.12))
  const a = analyze(d)
  assert.ok(a.samples.filter((r) => r.series === '系列 A').every((r) => r.blocked && r.value === null))
  assert.ok(a.samples.filter((r) => r.series === '系列 B').every((r) => Number.isFinite(r.value)))
})
test('LDH flags unpaired controls and retains values outside the nominal range', () => {
  const d = demo('ldh')
  d.plates[0].wells.filter((w) => w.name === 'B2').forEach((w) => (w.ctrl = 'Missing'))
  d.plates[0].wells.filter((w) => w.name === 'A1').forEach((w) => (w.raw = 0.06))
  const a = analyze(d)
  assert.equal(a.samples.find((r) => r.name === 'B2').value, null)
  const row = a.samples.find((r) => r.name === 'A1')
  assert.ok(row.value < 0 && row.status.includes('超出'))
})
test('DPPH subtracts the dose-specific background before normalization', () => {
  const d = demo('dpph'),
    a = analyze(d)
  near(a.samples[0].value, 14)
  near(a.samples[0].reference, 0.8)
  assert.ok(a.samples[0].links.includes('G2'))
  near(a.curves[0].crossing, 50)
  assert.equal(a.curves[1].crossing, null)
  assert.match(a.curves[1].crossStatus, /未覆盖/)
  const plot = seriesFor(d, a, a.plates[0], 'clearance')
  near(plot.valid[0].y, 14)
  near(plot.guides[0].x, 50)
})
test('DPPH fitting window is respected and omitted points remain visible', () => {
  const d = demo('dpph')
  d.cfg.fitFrom = 10
  d.cfg.fitTo = 40
  const a = analyze(d)
  assert.equal(a.curves[0].crossing, null)
  assert.equal(a.curves[0].data.length, 4)
  assert.equal(a.curves[0].outside.length, 4)
  const plot = seriesFor(d, a, a.plates[0], 'clearance')
  assert.equal(plot.valid.length, 8)
  assert.ok(a.curves[0].outside.every((t) => plot.valid.some((p) => p.id === t.id && p.y === t.y)))
  d.cfg.fitTo = 15
  assert.ok(analyze(d).curves[0].error)
})
test('Time plots preserve the actual irregular observation times', () => {
  const d = demo('time'),
    a = analyze(d)
  const data = seriesFor(d, a, a.plates[0], 'time')
  assert.deepEqual(
    data.groups[0].points.map((r) => r.x),
    [0, 2, 5, 8],
  )
  assert.ok(Object.hasOwn(chartOptions(a, a.plates[0]), 'time'))
})
test('Log axis preserves real serial concentrations and can render negative Y', () => {
  const levels = [0.125, 0.25, 0.5, 1, 2, 4, 8, 16],
    s = scale(levels, 5, false, true)
  assert.deepEqual(s.ticks, levels)
  near(s.at(0.125), 0)
  near(s.at(16), 1)
  near(s.at(1), 3 / 7)
  const n = scale([-10, 0, 50], 5, true)
  assert.ok(n.at(-10) >= 0 && n.at(50) <= 1 && n.at(0) > 0)
})
