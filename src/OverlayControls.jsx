import React from 'react'
import { Select, Table, Hint } from './ui.jsx'
import { useDesk } from './store.jsx'
import { fmt, finite } from './math.js'

export function OverlayControls({ data, patch }) {
  const { a } = useDesk()
  const choice = (name, options, key) =>
    Object.keys(options).length > (key === 'measure' ? 1 : 2) ? (
      <Select
        aria-label={name}
        options={options}
        value={data.set[key]}
        set={(v) => patch({ overlay: { ...data.set, [key]: v }, start: 0 })}
      />
    ) : null
  return (
    <>
      {choice('对比系列', data.filters.series, 'series')}
      {choice('对比独立实验', data.filters.runs, 'run')}
      {choice('对比时间', data.filters.times, 'time')}
      {a.family === 'viability' &&
        choice('对比指标', { viability: '活力 (%)', inhibition: '抑制率 (%)' }, 'measure')}
    </>
  )
}

export function OverlayResults({ data, large }) {
  const { a, doc, focus } = useDesk()
  const viable = a.family === 'viability',
    radical = a.family === 'radical'
  const headers = [
    '板号与板名',
    '系列',
    '独立实验',
    '时间 (' + doc.cfg.timeUnit + ')',
    'R²',
    'RMSE',
    ...(viable ? ['相对 IC₅₀', '对照 50%'] : radical ? ['50% 清除浓度'] : []),
    '提示',
  ]
  const value = (v, status) => (finite(v) ? fmt(v) + ' ' + doc.cfg.unit : status || '—')
  const rows = data.groups.map(({ p, c, series, status }) => [
    p.id + ' · ' + p.name,
    series,
    p.run,
    p.time,
    fmt(c.r2, 5),
    fmt(c.rmse, 5),
    ...(viable
      ? [value(c.mid, c.midStatus), value(c.crossing, c.crossStatus)]
      : radical
        ? [value(c.crossing, c.crossStatus)]
        : []),
    status || '正常',
  ])
  return (
    <>
      <div className="fitnotes">
        <div className="plrow spread">
          <b>{data.subtitle}</b>
          <span>{data.total} 条曲线</span>
        </div>
        <small>
          同一坐标系下叠加各板实测点与独立拟合。星号表示该板或分组有提示。每页最多 6 条。
          {data.set.measure === 'inhibition' ? '抑制率按 100% 减去活力显示。' : ''}
        </small>
      </div>
      {!!data.omitted.length && (
        <Hint tone="warn">{data.omitted.join('、')} 没有可比较的曲线。请查看对应板的质控提示。</Hint>
      )}
      {large && (
        <Table
          headers={headers}
          rows={rows}
          select={(i) => {
            const point = data.groups[i].points.find((t) => t.id)
            const row = point && a.rows.find((r) => r.id === point.id)
            if (row) focus(row, true)
          }}
        />
      )}
    </>
  )
}
