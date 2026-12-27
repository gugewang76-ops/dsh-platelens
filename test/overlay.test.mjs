import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze } from '../src/engine.js'
import { demo } from '../src/demo.js'
import { seriesFor, chartOptions } from '../src/plot.js'

test('Overlay respects time, run and reference series. Points remain linked to source IDs', () => {
  const d = demo('cck'),
    a = analyze(d)
  const view = (filter = {}, start = 0) =>
    seriesFor(d, a, a.plates[0], 'overlay', 0, start, 'sd', null, filter)
  const all = view()
  assert.ok(chartOptions(a, a.plates[0]).overlay)
  assert.deepEqual(
    all.groups.map((g) => g.p.id),
    ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'],
  )
  assert.ok(all.groups.every((g) => g.series === 'X · 溶剂 X'))
  assert.equal(all.valid.length, 48)
  const single = view({ time: '24' })
  assert.deepEqual(
    single.groups.map((g) => g.p.id),
    ['P1', 'P3', 'P5'],
  )
  const selected = view({ run: JSON.stringify('R2'), time: '24', measure: 'inhibition' })
  assert.equal(selected.total, 1)
  const g = selected.groups[0],
    r = a.samples.find((r) => r.id === g.points[0].id)
  assert.equal(r.pid, 'P3')
  assert.equal(r.inhibition, g.points[0].y)
  assert.ok(Math.abs(g.points[0].err - (r.sd * 100) / r.reference) < 1e-10)
  assert.ok(Math.abs(g.fn(g.c.crossing) - 50) < 1e-8)
  const second = view({ series: '*' }, 6)
  assert.equal(second.total, 12)
  assert.equal(second.groups.length, 6)
  assert.ok(second.groups[0].name.includes('P4'))
  assert.ok(second.subtitle.includes('7–12'))
  const y = view({ series: JSON.stringify(['Y', '溶剂 Y']) })
  assert.ok(y.groups.every((g) => g.c.crossing === null))
})
test('Missing standard curves are surfaced, no calibration is borrowed', () => {
  const d = demo('bca')
  const first = d.plates[0]
  d.plates.push({
    ...first,
    id: 'P2',
    name: 'lower scale',
    wells: first.wells.map((w) => ({ ...w, raw: w.raw == null ? null : w.raw * 0.65 })),
  })
  d.plates.push({
    ...first,
    id: 'P3',
    name: 'missing standards',
    wells: first.wells.map((w) => ({ ...w, role: w.role === 'std' ? 'skip' : w.role })),
  })
  const a = analyze(d)
  const g = seriesFor(d, a, a.plates[2], 'overlay')
  assert.deepEqual(g.omitted, ['P3'])
  assert.equal(g.groups.length, 2)
  assert.ok(g.groups[0].fn(500) > g.groups[1].fn(500))
  assert.ok(!a.samples.some((r) => r.pid === 'P3' && r.value != null))
  assert.equal(g.valid.length, 14)
})
test('DPPH overlay keeps points outside the fit window', () => {
  const d = demo('dpph')
  d.cfg.fitFrom = 30
  d.cfg.fitTo = 60
  d.plates.push({ ...d.plates[0], id: 'P2', time: 24 })
  const a = analyze(d)
  const g = seriesFor(d, a, a.plates[0], 'overlay')
  assert.equal(g.groups.length, 2)
  assert.equal(g.valid.filter((t) => t.unused).length, 8)
  assert.ok(g.groups.every((g) => Math.abs(g.c.crossing - 50) < 1e-6))
})
