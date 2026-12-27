import { finite, fmt, methods, weights } from './math.js'
const opts = (title, values) => Object.fromEntries([['*', title], ...new Map(values)])
export function acrossBoards(doc, a, start = 0, err = 'sd', filter = {}) {
  const cfg = doc.cfg,
    cal = a.family === 'cal',
    viable = a.family === 'viability'
  const inverse = viable && filter.measure === 'inhibition'
  const boards = new Map(doc.plates.map((p) => [p.id, p]))
  const names = new Map(a.rows.map((r) => [r.id, r]))
  const list = a.plates.flatMap((pa) => {
    const p = boards.get(pa.id)
    return pa.curves.map((c) => {
      const series = cal ? '标准曲线' : c.name + (c.ref ? ' · ' + c.ref : '')
      return {
        p,
        c,
        series,
        alerts: pa.alerts,
        key: JSON.stringify([c.series || '', c.ref || '']),
        run: JSON.stringify(p.run),
        time: JSON.stringify(p.time),
      }
    })
  })
  const series = opts(
    '全部系列',
    list.map((t) => [t.key, t.series]),
  )
  const runs = opts(
    '全部独立实验',
    list.map((t) => [t.run, t.p.run || '无实验编号']),
  )
  const times = opts(
    '全部时间',
    list
      .slice()
      .sort((x, y) => x.p.time - y.p.time)
      .map((t) => [t.time, finite(t.p.time) ? fmt(t.p.time) + ' ' + cfg.timeUnit : '无时间标签']),
  )
  const choose = (options, value, def = '*') => (Object.hasOwn(options, value) ? value : def)
  const set = {
    series: choose(series, filter.series, list[0]?.key || '*'),
    run: choose(runs, filter.run),
    time: choose(times, filter.time),
    measure: inverse ? 'inhibition' : 'viability',
  }
  const visible = list.filter((t) =>
    ['series', 'time', 'run'].every((k) => set[k] === '*' || t[k === 'series' ? 'key' : k] === set[k]),
  )
  const pageSize = 6,
    total = visible.length,
    unit = cfg.unit
  const page = visible.slice(start, start + pageSize)
  const title = cal ? '跨板标准曲线' : viable ? (inverse ? '跨板抑制率' : '跨板相对活力') : '跨板清除率'
  const part =
    total > pageSize ? ' · ' + (start + 1) + '–' + Math.min(start + pageSize, total) + ' / ' + total : ''
  const subtitle =
    (cal ? '逐板拟合' : series[set.series]) + ' · ' + runs[set.run] + ' · ' + times[set.time] + part
  const fn = (y) => (inverse ? 100 - y : y)
  const signal = cfg.channel === 'ratio' ? '主通道 / 内参' : cfg.reporter || '校正吸光度'
  const result = {
    kind: 'overlay',
    overlay: true,
    filters: { series, runs, times },
    set,
    title,
    subtitle,
    start,
    pageSize,
    total,
    omitted: a.plates.filter((p) => !p.curves.length).map((p) => p.id),
    x: (cal ? '标准浓度' : '处理浓度') + ' (' + unit + ')',
    y: cal
      ? cfg.competitive
        ? 'B/B₀ (%)'
        : signal
      : viable
        ? inverse
          ? '抑制率 (%)'
          : '相对活力 (%)'
        : '清除率 (%)',
    zero: !viable,
    percentage: !cal,
    err: cfg.competitive ? 'none' : err,
    log: viable || (cal && ['semilog', 'loglog', 'four', 'five'].includes(cfg.model)),
    note:
      (cal ? methods[cfg.model] : viable ? '4PL' : '线性') +
      ' · ' +
      (cal || viable ? weights[cfg.weight] : weights.equal) +
      ' · 每块板独立计算',
  }
  result.groups = page.map(({ p, c, series, alerts }) => {
    const points = [...c.data, ...(c.outside || [])]
      .sort((a, b) => a.x - b.x)
      .map((t) => {
        const row = names.get(t.id)
        const e = result.err === 'none' ? null : row?.[err]
        const se = finite(e) ? (cal ? e : row.reference > 0 ? (e * 100) / row.reference : null) : null
        return { ...t, id: row?.id, y: fn(t.y), err: se, pid: p.id }
      })
    const status =
      c.error ||
      [...(c.warnings || []), c.review ? '分组待复核' : '', alerts.length ? '本板有提示' : '']
        .filter(Boolean)
        .join(' · ')
    const name = [
      p.id,
      set.series === '*' && !cal ? series : '',
      p.run,
      finite(p.time) ? fmt(p.time) + cfg.timeUnit : '',
      !p.run && !finite(p.time) ? p.name : '',
    ]
      .filter(Boolean)
      .join(' · ')
    return {
      name: name + (status ? ' *' : ''),
      p,
      c,
      series,
      status,
      points,
      fn: c.predict ? (x) => fn(c.predict(x)) : null,
    }
  })
  result.points = result.groups.flatMap((g) => g.points)
  result.valid = result.points.filter((t) => finite(t.x) && finite(t.y))
  result.canLog = result.valid.length > 1 && result.valid.every((t) => t.x > 0)
  return result
}
