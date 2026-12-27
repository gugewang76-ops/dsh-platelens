import { acrossBoards } from './overlay.js'
import { finite, fmt } from './math.js'
export const colors = ['#246bed', '#0ba497', '#9565e7', '#ea8735', '#d35077', '#3887a3', '#a99320', '#516b9d']
export const safeColors = [
  '#0072B2',
  '#D55E00',
  '#009E73',
  '#CC79A7',
  '#E69F00',
  '#56B4E9',
  '#5F6070',
  '#7B4F32',
]
export const chartNames = {
  overlay: '跨板曲线比较',
  cal: '标准曲线',
  clearance: '清除率曲线',
  res: '残差图',
  dose: '活力曲线',
  inh: '抑制曲线',
  time: '时间趋势',
  bars: '结果比较',
  signal: '复孔散点',
  fold: '相对倍数',
  pooled: '独立实验比较',
  mid: '相对 IC₅₀ 汇总',
  crossing: '对照 50% 浓度汇总',
}
export function chartOptions(a, pa) {
  const vals = []
  if (a.family === 'cal') vals.push('cal', 'res')
  if (a.family === 'viability' && pa.curves.length) vals.push('dose', 'inh')
  if (a.family === 'radical' && pa.curves.length) vals.push('clearance')
  if (a.plates?.length > 1 && a.curves?.length && ['cal', 'viability', 'radical'].includes(a.family))
    vals.push('overlay')
  if (a.timelines.length) vals.push('time')
  vals.push('bars', 'signal')
  if (pa.rows.some((r) => finite(r.fold))) vals.push('fold')
  if (a.pooled?.length) vals.push('pooled')
  if (a.combined?.length) vals.push('mid', 'crossing')
  return Object.fromEntries(vals.map((k) => [k, chartNames[k]]))
}
export function tick(v) {
  return v === 0
    ? '0'
    : Math.abs(v) < 0.001 || Math.abs(v) >= 100000
      ? Number(v.toPrecision(3)).toExponential()
      : String(+v.toPrecision(4))
}
export function scale(values, n, zero = false, log = false, pad = false) {
  const clean = values.filter(finite)
  values = clean.length ? clean : [0, 1]
  let a = Math.min(...values),
    b = Math.max(...values)
  if (log && a > 0 && a !== b) {
    const l = Math.log10(a),
      h = Math.log10(b),
      dx = h - l,
      div = dx > n ? Math.ceil(dx / n) : 1
    let ticks = []
    for (let i = Math.ceil(l); i <= h; i += div) ticks.push(10 ** i)
    if (ticks.length < 3) {
      const unique = [...new Set(values)].sort((x, y) => x - y)
      const uniform =
        unique.length <= 16 &&
        unique.every((v, i) => Math.abs(Math.log10(v) - l - (i * dx) / (unique.length - 1)) < 1e-5)
      if (uniform && unique.length <= n + 3) ticks = unique
      else if (uniform) {
        const jump = Math.ceil((unique.length - 1) / n)
        ticks = unique.filter((v, i) => i % jump === 0)
      } else {
        const candidates = []
        for (let power = Math.floor(l); power <= Math.ceil(h); power++)
          for (const k of [1, 2, 5]) {
            const v = k * 10 ** power
            if (v >= a && v <= b) candidates.push(v)
          }
        ticks =
          candidates.length >= 2
            ? candidates
            : unique.length <= n + 1
              ? unique
              : Array.from({ length: n + 1 }, (_, i) => 10 ** (l + (dx * i) / n))
      }
    }
    return { min: a, max: b, ticks, at: (x) => (Math.log10(x) - l) / dx, log: true }
  }
  if (zero) {
    a = Math.min(a, 0)
    b = Math.max(b, 0)
  }
  if (a === b) {
    a -= Math.abs(b) * 0.12 || 1
    b += Math.abs(b) * 0.12 || 1
  }
  if (pad) {
    const m = (b - a) * 0.04
    if (a !== 0) a -= m
    if (b !== 0) b += m
  }
  const raw = (b - a) / n,
    q = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10].find((x) => x * q >= raw * (1 - 1e-9)) || 10) * q
  const low = Math.floor(a / step + 1e-9),
    high = Math.ceil(b / step - 1e-9)
  if (!finite(step) || step <= 0 || !finite(low) || !finite(high) || high - low > 50 || low === high)
    return { min: a, max: b, ticks: [a, b], at: (x) => (x - a) / (b - a) }
  return {
    min: low * step,
    max: high * step,
    ticks: Array.from({ length: 1 + high - low }, (_, i) => (low + i) * step),
    at: (x) => (x / step - low) / (high - low),
  }
}
export function seriesFor(doc, a, pa, kind, index = 0, start = 0, err = 'sd', target, overlay) {
  if (kind === 'overlay') return acrossBoards(doc, a, start, err, overlay)
  const cfg = doc.cfg,
    unit = cfg.unit
  const signal =
    cfg.channel === 'ratio'
      ? '主通道 / 内参'
      : cfg.reporter ||
        (['cal', 'viability', 'release', 'radical'].includes(a.family) ? '校正吸光度' : cfg.unit)
  const title = chartNames[kind],
    result = { title, kind, groups: [], start, total: 0, pageSize: 12, zero: true }
  const sdr = (r, k = err) => (k === 'none' ? null : r?.[k])
  const id = new Map(pa.rows.map((r) => [r.id, r]))
  if (['res', 'cal', 'dose', 'inh', 'clearance'].includes(kind)) {
    const radical = kind === 'clearance',
      dose = kind === 'dose' || kind === 'inh',
      res = kind === 'res',
      inv = kind === 'inh'
    const curves = index === -1 ? pa.curves : pa.curves.slice(Math.max(0, index), Math.max(0, index) + 1)
    const fn = (v) => (inv ? 100 - v : v)
    const xlabel = (dose || radical ? '处理浓度' : '标准浓度') + ' (' + unit + ')'
    const ylabel = radical
      ? '清除率 (%)'
      : res
        ? '残差'
        : dose
          ? inv
            ? '抑制率 (%)'
            : '相对活力 (%)'
          : cfg.competitive
            ? 'B/B₀ (%)'
            : signal
    result.x = xlabel
    result.y = ylabel
    result.zero = !dose
    result.groups = curves.map((c, i) => {
      const points = [...c.data, ...(c.outside || [])]
        .sort((x, y) => x.x - y.x)
        .filter((t) => !res || finite(t.residual))
        .map((t) => {
          const r = id.get(t.id)
          const se = sdr(r)
          return {
            ...t,
            y: res ? t.residual : fn(t.y),
            err:
              res || cfg.competitive || !finite(se) ? null : dose || radical ? (se * 100) / r.reference : se,
          }
        })
      return {
        points,
        name: dose || radical ? c.name + (c.ref ? ' · ' + c.ref : '') : res ? '实测值 − 拟合值' : '标准品',
        c,
        fn: c.predict && !res ? (x) => fn(c.predict(x)) : null,
      }
    })
    if (kind === 'cal' && target?.role === 'sample' && !target.blocked && finite(target.measurement)) {
      result.cross = { x: target.measurement, y: target.y, name: target.name, id: target.id }
    }
    if ((dose || radical) && curves.length === 1) {
      const c = curves[0]
      result.guides = [
        finite(c.mid) && { x: c.mid, y: fn(c.midY), name: '相对 IC₅₀' },
        finite(c.crossing) && { x: c.crossing, y: 50, name: radical ? '50% 清除' : '对照 50%' },
      ].filter(Boolean)
    }
    result.canLog =
      result.groups.some((g) => g.points.length > 1) &&
      result.groups.every((g) => g.points.every((p) => p.x > 0))
    result.log = !radical && (dose || ['semilog', 'loglog', 'four', 'five'].includes(cfg.model))
    result.err = res || cfg.competitive ? 'none' : err
  } else if (['pooled', 'mid', 'crossing'].includes(kind)) {
    const pooled = kind === 'pooled',
      time = doc.plates.find((p) => p.id === pa.id).time
    const list = pooled ? a.pooled.filter((g) => g.time === time) : a.combined
    const stamp = (val) => (finite(val) ? fmt(val) + ' ' + cfg.timeUnit : '')
    result.subtitle = pooled ? (stamp(time) || '无时间标签') + ' · 独立实验' : '独立实验 · 全部时间点'
    result.total = list.length
    result.pageSize = pooled ? 10 : 8
    result.category = true
    result.zero = true
    result.aggregate = true
    result.ci = !pooled
    result.err = pooled ? err : 'none'
    result.y =
      (pooled ? '分组结果' : kind === 'mid' ? '相对 IC₅₀' : '对照 50% 交点') +
      ' (' +
      (list[0]?.unit || unit) +
      ')'
    const items = list.slice(start, start + result.pageSize)
    result.groups = [
      {
        name: pooled ? '独立实验与均值' : '几何均值与 95% CI',
        points: items.map((g, i) => {
          const name = pooled
            ? [
                g.series && !g.name.startsWith(g.series) ? g.series : '',
                g.name,
                g.dil !== 1 ? '×' + g.dil : '',
              ]
                .filter(Boolean)
                .join(' · ')
            : [g.name, stamp(g.time)].filter(Boolean).join(' ')
          const stat = pooled ? (g.valid ? g : null) : g[kind]
          const contributors = g.contributors.map((c) => ({ ...c, value: pooled ? c.value : c[kind] }))
          return {
            x: i,
            name,
            ref: g.ref,
            contributors,
            valid: !!stat,
            bad: !stat,
            n: g.n,
            y: stat?.mean ?? null,
            err: pooled && stat ? sdr(stat) : null,
            lo: stat?.lo,
            hi: stat?.hi,
            replicate: stat ? contributors.map((t) => t.value).filter(finite) : [],
            runs: contributors.map((t) => t.run),
          }
        }),
      },
    ]
  } else if (kind === 'time') {
    const list = a.timelines.filter((t) => t.run === doc.plates.find((p) => p.id === pa.id).run)
    result.window = a.family === 'time' && (finite(cfg.windowFrom) || finite(cfg.windowTo))
    result.subtitle = '时间序列 · ' + (list[0]?.run || '未指定实验')
    result.x = '时间 (' + cfg.timeUnit + ')'
    result.y = '结果 (' + (list[0]?.unit || unit) + ')'
    result.total = list.length
    result.pageSize = 5
    result.groups = list.slice(start, start + result.pageSize).map((t) => ({
      name:
        [t.series && !t.name.startsWith(t.series) ? t.series : '', t.name, t.dil !== 1 ? '×' + t.dil : '']
          .filter(Boolean)
          .join(' · ') + (t.error || t.review ? ' *' : ''),
      stats: t,
      error: t.error,
      points: t.pts.filter((v) => finite(v.y)),
      join: !t.error,
    }))
    result.zero = false
    result.err = 'none'
  } else {
    const single = kind === 'signal',
      fold = kind === 'fold',
      active = pa.rows.filter((r) => ['sample', 'ctrl', 'qc', 'baseline', 'maximum'].includes(r.role))
    const readings = new Map(pa.measured.map((w) => [w.well, w]))
    result.total = active.length
    result.pageSize = 12
    result.category = true
    result.bars = !single
    result.x = ''
    result.y = single ? signal : fold ? '相对对照 (倍)' : '结果 (' + (active[0]?.unit || unit) + ')'
    result.err = single || fold || a.family !== 'cal' ? err : 'none'
    if (a.family === 'release' && kind === 'bars') result.y = '相对释放率 (%)'
    if (a.family === 'radical' && kind === 'bars') result.y = '清除率 (%)'
    if (a.family === 'viability' && kind === 'bars') result.y = '相对活力 (%)'
    if (a.family === 'cal' && single) result.y = signal
    const items = active.slice(start, start + result.pageSize)
    result.groups = [
      {
        name: single ? '复孔与均值' : fold ? '对照倍数' : '分组结果',
        points: items.map((r, i) => {
          const value = single ? r.mean : fold ? r.fold : r.value
          let k = sdr(r, result.err)
          if (finite(k))
            k = single
              ? k
              : fold
                ? k / r.reference
                : a.family === 'release'
                  ? (k / r.denominator) * 100
                  : ['viability', 'radical'].includes(a.family)
                    ? (k / r.reference) * 100
                    : k
          const replicate = single ? r.active.map((well) => readings.get(well).signal).filter(finite) : null
          return { x: i, y: value, name: r.name, id: r.id, err: k, replicate, bad: r.issues.length > 0 }
        }),
      },
    ]
  }
  result.points = result.groups.flatMap((g) => g.points)
  result.valid = result.points.filter((p) => finite(p.y) && finite(p.x))
  return result
}
