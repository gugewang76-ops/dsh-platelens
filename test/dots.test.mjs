import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/demo.js'
import { analyze } from '../src/engine.js'
import { seriesFor } from '../src/plot.js'
import { stats } from '../src/math.js'
import { withReplicates } from '../src/dots.js'
for (const [mode, kind, n] of [
  ['bca', 'cal', 14],
  ['elisa', 'cal', 14],
  ['cck', 'dose', 24],
  ['mtt', 'inh', 24],
  ['dpph', 'clearance', 24],
]) {
  test('Technical points match the graph response scale · ' + mode + ' ' + kind, () => {
    const d = demo(mode),
      a = analyze(d),
      pa = a.plates[0]
    const graph = seriesFor(d, a, pa, kind)
    const view = withReplicates(graph, pa, kind, d.cfg, true)
    assert.ok(view.individual)
    assert.equal(view.extent.length, n)
    for (const g of view.groups)
      for (const t of g.points) {
        const actual = stats(t.individual.map((v) => v.value))
        assert.ok(Math.abs(t.y - actual.mean) < 1e-9)
        assert.ok(Math.abs(t.err - actual.sd) < 1e-9)
      }
    assert.equal(graph.groups[0].points[0].individual, undefined)
  })
}
test('Retaining the calibrated zero shows centered corrected blank replicates', () => {
  const d = demo('bca')
  d.cfg.zero = true
  const a = analyze(d),
    pa = a.plates[0]
  const graph = seriesFor(d, a, pa, 'cal')
  const view = withReplicates(graph, pa, 'cal', d.cfg, true)
  const first = view.groups[0].points[0]
  assert.equal(first.x, 0)
  assert.ok(Math.abs(stats(first.individual.map((v) => v.value)).mean) < 1e-12)
})
