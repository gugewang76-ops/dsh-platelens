import React from 'react'
import { roles, letters, loc, assays } from './project.js'
import { fmt, finite } from './math.js'
import { clip, nameOf } from './ui.jsx'
import { useDesk } from './store.jsx'
import { statusOf } from './output.js'
export const viewNames = { roles: '布板图', raw: '主读数热图', aux: '参考读数热图', signal: '校正信号热图' }
const tones = {
  sample: ['#e1efff', '#76aff7', '#0b54aa'],
  std: ['#dcf9ed', '#56c3a1', '#05735d'],
  zero: ['#fff1d9', '#f3bc61', '#965214'],
  ctrl: ['#efe9ff', '#aa8ee7', '#6645ac'],
  nsb: ['#ffe4ef', '#f6add0', '#a02660'],
  info: ['#e5f7ff', '#85c8e3', '#0c6887'],
  skip: ['#f5f8fc', '#dce6f3', '#587290'],
}
Object.assign(tones, {
  blank: tones.zero,
  baseline: tones.ctrl,
  maximum: tones.std,
  qc: tones.nsb,
  b0: tones.ctrl,
  unassigned: ['#fff', '#8b9fb9', '#6d82a0'],
})
function thermal(v, lo, hi) {
  if (!finite(v)) return tones.skip
  const n = hi === lo ? 0.5 : Math.max(0, Math.min(1, (v - lo) / (hi - lo)))
  return [
    'hsl(' + Math.round(183 + n * 46) + ',78%,' + Math.round(92 - n * 51) + '%)',
    'transparent',
    n > 0.61 ? 'white' : '#102f53',
  ]
}
function short(w) {
  if (w.role === 'blank') return '背景'
  if (w.role === 'skip') return ''
  if (w.role === 'zero') return '零标准'
  if (w.role === 'std') return fmt(w.x, 4)
  if (w.role === 'unassigned') return w.raw == null ? '' : '?'
  if (w.role === 'baseline') return '自发'
  if (w.role === 'maximum') return '最大'
  return w.name || roles[w.role]
}
const fit = (s, n) =>
  Math.max(
    10,
    Math.min(
      18,
      Math.floor(
        n /
          Math.max(
            1,
            [...s].reduce((m, x) => m + (x.charCodeAt(0) > 255 ? 1 : 0.57), 0),
          ),
      ),
    ),
  )
export function PlateGraphic({ mode = 'roles' }) {
  const { doc, p, pa } = useDesk()
  const key = mode === 'aux' ? 'b' : mode === 'signal' ? 'signal' : 'a'
  const values = pa.measured.map((w) => w[key]).filter(finite)
  const min = Math.min(...values),
    max = Math.max(...values)
  const threshold = new Set(pa.rows.filter((r) => r.issues.length).flatMap((r) => r.wells))
  const width = p.cols > 12 ? 1720 : 1320
  const stride = Math.min(132, Math.floor((width - 125) / p.cols)),
    rad = Math.round(stride * 0.408)
  const left = (width - p.cols * stride) / 2 + 15,
    top = 162,
    bottom = top + stride * p.rows
  const used = Object.keys(roles).filter((role) => pa.measured.some((w) => w.role === role))
  const legendRows = mode === 'roles' ? Math.ceil(used.length / 6) : 1
  const height = bottom + 137 + legendRows * 40
  const title = viewNames[mode] || viewNames.roles
  const foreground = '#102e54',
    muted = '#526e91'
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={width}
      height={height}
      viewBox={'0 0 ' + width + ' ' + height}
      fontFamily="Arial, Microsoft YaHei, Noto Sans CJK SC, sans-serif"
      fontSize="17"
      fill={foreground}
      role="img"
      aria-label={title}
    >
      <title>{p.name + ' · ' + title}</title>
      <rect width={width} height={height} fill="#ffffff" />
      <text x="42" y="51" fontSize="31" fontWeight="bold">
        {clip(assays[doc.mode].title + '　' + title, 35)}
      </text>
      <text x={width - 42} textAnchor="end" y="48" fill="#1266dd" fontSize="20" fontWeight="bold">
        PlateLens
      </text>
      <text x="43" y="90" fill={muted} fontSize="18">
        {clip(p.id + ' / ' + p.name + '　·　' + doc.title, 46)}
      </text>
      <text x={width - 42} y="90" textAnchor="end" fill={muted} fontSize="18">
        {statusOf(doc)}
      </text>
      <rect
        x={left - 44}
        y={top - 47}
        width={p.cols * stride + 57}
        height={p.rows * stride + 57}
        rx="18"
        fill="#fafdff"
        stroke="#dbe7f6"
      />
      {Array.from({ length: p.cols }, (_, i) => (
        <text
          key={i}
          x={left + (i + 0.5) * stride}
          y={top - 16}
          fill={muted}
          textAnchor="middle"
          fontWeight="bold"
        >
          {i + 1}
        </text>
      ))}
      {Array.from({ length: p.rows }, (_, i) => (
        <text
          key={i}
          x={left - 23}
          y={top + (i + 0.5) * stride + 6}
          fill={muted}
          textAnchor="middle"
          fontWeight="bold"
        >
          {letters[i]}
        </text>
      ))}
      {pa.measured.map((w) => {
        const [r, c] = loc(w.well),
          x = left + (c + 0.5) * stride,
          y = top + (r + 0.5) * stride,
          v = w[key]
        const [bg, stroke, ink] = mode === 'roles' ? tones[w.role] : thermal(v, min, max)
        const flag =
          threshold.has(w.well) || (!['skip', 'info', 'unassigned'].includes(w.role) && w.error && !w.exclude)
        const value = w.exclude
          ? '×'
          : mode === 'roles'
            ? clip(short(w), p.cols > 12 ? 6 : 9)
            : finite(v)
              ? fmt(v, 4)
              : '—'
        const size = fit(value, rad * 1.66)
        return (
          <g key={w.well}>
            <title>
              {w.well +
                ' · ' +
                (mode === 'roles' ? nameOf(w) : String(v ?? '—')) +
                (w.exclude ? ' · 已排除' : '')}
            </title>
            <circle
              cx={x}
              cy={y}
              r={rad}
              fill={w.exclude ? '#f0f1f4' : bg}
              stroke={stroke}
              strokeWidth="1.6"
              strokeDasharray={mode === 'roles' && w.role === 'unassigned' ? '5 4' : undefined}
            />
            <text
              x={x}
              y={y + size * 0.35}
              fill={w.exclude ? muted : ink}
              fontSize={size}
              textAnchor="middle"
              fontWeight="600"
            >
              {value}
            </text>
            {flag && !w.exclude && (
              <circle
                cx={x + rad * 0.72}
                cy={y - rad * 0.72}
                r={rad * 0.2}
                fill="#f28d20"
                stroke="white"
                strokeWidth="2"
              />
            )}
          </g>
        )
      })}
      {mode === 'roles' ? (
        used.map((role, i) => {
          const x = 56 + ((i % 6) * (width - 90)) / 6,
            y = bottom + 54 + Math.floor(i / 6) * 40,
            colors = tones[role]
          return (
            <g key={role}>
              <circle cx={x} cy={y} r="10" fill={colors[0]} stroke={colors[1]} strokeWidth="1.6" />
              <text x={x + 20} y={y + 6}>
                {roles[role]}
              </text>
            </g>
          )
        })
      ) : values.length ? (
        <g>
          <text x="45" y={bottom + 60}>
            {fmt(min, 5)}
          </text>
          {Array.from({ length: 120 }, (_, i) => (
            <rect
              key={i}
              x={193 + i * 4}
              y={bottom + 45}
              width="4.2"
              height="16"
              fill={thermal(i, 0, 119)[0]}
            />
          ))}
          <text x="695" y={bottom + 60}>
            {fmt(max, 5)}
          </text>
        </g>
      ) : (
        <text x="45" y={bottom + 60}>
          没有有效读数
        </text>
      )}
      <text x="44" y={height - 59} fill={muted} fontSize="16">
        橙点表示待复核　·　× 表示人工排除　·　
        {mode === 'roles'
          ? '名称可能缩写' + (assays[doc.mode].family === 'cal' ? '，标准品浓度单位 ' + doc.cfg.unit : '')
          : '数值按本板范围着色，— 表示无有效值'}
      </text>
      <text data-source-line="true" x="44" y={height - 26} fill={muted} fontSize="15">
        {clip(p.source, 76)}
      </text>
    </svg>
  )
}
