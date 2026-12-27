// Sample the original mathematical model in display space. A piecewise linear
// calibration is no longer a straight segment when displayed on a log x axis.
export function sampleCurve(c, fn, log) {
  const { min, max } = c
  const values = new Set([min, max])
  if (c.method !== 'interpolate' || log) {
    const start = log ? Math.log(min) : min
    const span = (log ? Math.log(max) : max) - start
    for (let i = 1; i < 180; i++) {
      const t = start + (span * i) / 180
      const v = log ? Math.exp(t) : t
      if (v > min && v < max) values.add(v)
    }
  }
  // Preserve all knots, even ones much closer than one sampling interval.
  for (const p of c.data || []) if (p.x >= min && p.x <= max) values.add(p.x)
  return [...values].sort((a, b) => a - b).map((x) => [x, fn(x)])
}
export function xPixel(value, sx, left, right, categoryCount, individual, compact) {
  if (categoryCount) return left + ((right - left) * (value + 0.5)) / categoryCount
  // Leave enough space for the focus ring and the farthest jittered marker.
  const inset = individual ? (compact ? 14 : 19) : 10
  return left + inset + (right - left - 2 * inset) * sx.at(value)
}
