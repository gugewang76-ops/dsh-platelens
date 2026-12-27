import test from 'node:test'
import assert from 'node:assert/strict'
import { sampleCurve, xPixel } from '../src/sample-curve.js'
import { fitCurve } from '../src/math.js'
import { scale } from '../src/plot.js'
const data = [
  { x: 0.1, y: 1 },
  { x: 0.125, y: 2 },
  { x: 0.125001, y: 2.0001 },
  { x: 10000, y: 4 },
]
test('Piecewise calibration retains even narrow intervals on a linear axis', () => {
  const c = fitCurve(data, 'interpolate')
  assert.deepEqual(
    sampleCurve(c, c.predict, false),
    data.map((t) => [t.x, t.y]),
  )
})
test('Log rendering of a linear interval evaluates y at the original concentration', () => {
  const c = fitCurve(data, 'interpolate')
  const points = sampleCurve(c, c.predict, true)
  assert.deepEqual(points.at(-1), [10000, 4])
  assert.ok(points.some(([x, y]) => x === 0.125001 && y === 2.0001))
  const [x, y] = points.find(([x]) => x > 28)
  assert.ok(Math.abs(y - (2.0001 + ((4 - 2.0001) * (x - 0.125001)) / (10000 - 0.125001))) < 1e-12)
})
test('The graphic also follows an inverted response transform', () => {
  const c = fitCurve(
    [
      { x: 0.25, y: 90 },
      { x: 31.7, y: 20 },
    ],
    'linear',
  )
  const arr = sampleCurve(c, (t) => 100 - c.predict(t), true)
  assert.equal(arr.length, 181)
  assert.ok(Math.abs(arr[0][1] - 10) < 1e-10)
  assert.ok(Math.abs(arr.at(-1)[1] - 80) < 1e-10)
  assert.ok(arr.every(([v, y]) => v >= 0.25 && v <= 31.7 && Number.isFinite(y)))
})
test('Scatter markers keep clearance from tick labels on compact and full plots', () => {
  const sx = scale([0.125, 16], 5, false, true)
  for (const compact of [true, false]) {
    const l = xPixel(0.125, sx, 60, 500, 0, true, compact)
    const r = xPixel(16, sx, 60, 500, 0, true, compact)
    assert.ok(l - 60 > (compact ? 12 : 16))
    assert.ok(500 - r > (compact ? 12 : 16))
    assert.ok(Math.abs(xPixel(Math.sqrt(2), sx, 60, 500, 0, true, compact) - 280) < 1e-8)
  }
  assert.equal(xPixel(0, sx, 60, 500, 2, false, true), 170)
})
