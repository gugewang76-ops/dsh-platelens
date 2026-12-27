import React from 'react'
import { fmt } from './math.js'

// Different marker shapes encode series even on monochrome printouts.
export function Marker({ x, y, size: r, index = 0, fill, stroke = 'none', weight = 0 }) {
  const style = { fill, stroke, strokeWidth: weight, strokeLinejoin: 'round' }
  const shape = index % 6
  if (shape === 0) return <circle cx={x} cy={y} r={r} {...style} />
  if (shape === 1) return <rect x={x - r} y={y - r} width={2 * r} height={2 * r} {...style} />
  const d = r * 1.25
  const points =
    shape === 2
      ? [
          [0, -d],
          [d, 0],
          [0, d],
          [-d, 0],
        ]
      : shape === 3
        ? [
            [0, -d],
            [d, r],
            [-d, r],
          ]
        : shape === 4
          ? [
              [-d, -r],
              [d, -r],
              [0, d],
            ]
          : [
              [-d, 0],
              [-d / 2, -r],
              [d / 2, -r],
              [d, 0],
              [d / 2, r],
              [-d / 2, r],
            ]
  return <polygon points={points.map(([a, b]) => x + a + ',' + (y + b)).join(' ')} {...style} />
}
export function Measurements({ items, x, y, ink, paper, compact }) {
  return items.map(({ well, value }, j) => (
    <circle
      key={well}
      data-replicate={well}
      cx={x + (j % 2 === 0 ? -1 : 1) * (compact ? 6 : 8) * (1 + (j % 6) / 10)}
      cy={y(value)}
      r={compact ? 2.4 : 3}
      fill={paper}
      stroke={ink}
      strokeWidth="1.4"
      opacity=".92"
    >
      <title>{well + ' · ' + fmt(value, 6)}</title>
    </circle>
  ))
}
