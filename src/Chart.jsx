import { sampleCurve, xPixel } from './sample-curve.js'
import { withReplicates } from './dots.js'
import { Marker, Measurements } from './Markers.jsx'
import { OverlayControls, OverlayResults } from './OverlayControls.jsx'
import React, { useMemo, useState } from 'react'
import {
  ChartSpline,
  Maximize2,
  ImageDown,
  ChevronLeft,
  ChevronRight,
  ChartNoAxesCombined,
  ScanLine,
} from 'lucide-react'
import { finite, fmt, methods, weights } from './math.js'
import { chartNames, chartOptions, seriesFor, scale, colors, safeColors, tick } from './plot.js'
import { Btn, Card, Select, Check, Hint, Input, Table, clip } from './ui.jsx'
import { useDesk } from './store.jsx'
import { statusOf } from './output.js'
import { displayValue } from './engine.js'
export function useChart() {
  const { doc, a, pa, plot, setPlot, target } = useDesk()
  const options = chartOptions(a, pa)
  const kind = Object.hasOwn(options, plot.kind) ? plot.kind : Object.keys(options)[0]
  const index = plot.index >= pa.curves.length ? 0 : (plot.index ?? 0)
  const err = plot.err || 'sd'
  const data = useMemo(() => {
    const s = seriesFor(doc, a, pa, kind, index, plot.start || 0, err, target, plot.overlay)
    const page =
      s.total && s.start >= s.total ? seriesFor(doc, a, pa, kind, index, 0, err, target, plot.overlay) : s
    return withReplicates(page, pa, kind, doc.cfg, plot.individual)
  }, [doc, a, pa, kind, index, plot.start, err, target, plot.overlay, plot.individual])
  const log = data.canLog && (plot.log ?? data.log)
  return {
    data,
    kind,
    options,
    index,
    err,
    log,
    patch: (q) => setPlot((old) => ({ ...old, ...q })),
    change: (k) => setPlot((old) => ({ ...old, kind: k, index: 0, log: undefined, start: 0, title: '' })),
  }
}
const textWidth = (s, size) => [...s].reduce((n, a) => n + (a.charCodeAt(0) > 255 ? 1 : 0.61), 0) * size
const shorten = (s, len) => (textWidth(s, 1) <= len ? s : shortenBase(s, len) + '…')
function shortenBase(s, len) {
  let t = s
  while (t.length > 1 && textWidth(t, 1) > len - 1) t = t.slice(0, -1)
  return t
}
const fmtAxis = (x) => (Math.abs(x) < 1e-14 ? '0' : tick(x))
export function Plot({ large = false, print = false }) {
  const { doc, dark: screenDark, target, focus, a, pa, p, plot } = useDesk()
  const { data, kind, log } = useChart()
  const dark = screenDark && !print
  const [hover, setHover] = useState(null)
  const compact = !large && !print
  if (!data.valid.length)
    return (
      <div className="plempty">
        <ChartNoAxesCombined size={32} />
        <b>暂时没有可绘制的点</b>
        <span>
          {data.overlay
            ? '当前条件下没有可比较的点，请检查系列、时间、实验编号和质控提示。'
            : data.aggregate
              ? '没有完整且通过核对的独立实验结果。请检查实验编号、各板的质控提示及对应 50% 交点。'
              : pa.alerts[0] || '请核对孔位分组、读数和分析设置'}
        </span>
      </div>
    )
  const palette = plot.safe
    ? safeColors
    : dark
      ? ['#79b6ff', '#44d7c3', '#b99bfd', '#ffc17b', '#ffa2bc', '#79dbf3', '#e8d67d', '#9fb1d7']
      : colors
  const axis = dark ? '#adbfdb' : '#587290',
    ink = dark ? '#e5f1ff' : '#153356',
    grid = dark ? '#304968' : '#e1ebf7',
    paper = dark ? '#152740' : '#ffffff',
    marker = dark ? '#ffbc64' : '#dc7410'
  const xs = data.valid.map((t) => t.x),
    ys = data.valid.flatMap((t) => [
      t.hi ?? t.y + (t.err || 0),
      t.lo ?? t.y - (t.err || 0),
      ...(t.replicate || []),
    ])
  for (const g of data.groups) if (g.fn) ys.push(g.fn(g.c.min), g.fn(g.c.max))
  if (data.cross) ys.push(data.cross.y)
  if (data.individual) ys.push(...data.extent)
  if (kind === 'inh' || kind === 'dose' || kind === 'clearance' || data.percentage) ys.push(0, 50, 100)
  if (kind === 'res' && ys.every((y) => Math.abs(y) < 1e-10)) ys.push(-0.001, 0.001)
  const sy = scale(ys, 5, data.zero, false, false),
    sx = scale(xs, compact ? 5 : 7, data.zero && !log, log)
  const width = compact ? 530 : 920,
    font = compact ? 14 : 16,
    f = compact ? 13.5 : 15,
    margin = compact ? 14 : 30
  const left = Math.max(compact ? 49 : 76, Math.max(...sy.ticks.map((t) => textWidth(fmtAxis(t), f))) + 18)
  const right = width - (compact ? 30 : 42)
  const label = plot.title || data.title
  const legends = data.groups.map((g, i) => [shorten(g.name, compact ? 10 : 15), palette[i % palette.length]])
  if (data.cross) legends.push([shorten(data.cross.name, compact ? 8 : 14) + ' 反算', marker])
  if (data.guides?.length)
    for (const t of data.guides)
      legends.push([t.name + ' ' + fmt(t.x, 3), t.name === '对照 50%' ? palette[1] : marker])
  const legendRows = []
  let next = left,
    j = 0
  for (const [name, col] of legends) {
    let dx = textWidth(name, f) + 34
    if (next + dx > width - 5 && next !== left) {
      next = left
      j++
    }
    legendRows.push([name, col, next, j])
    next += dx
  }
  const head = print ? 94 : 4,
    top = head + (compact ? 32 : 45)
  const low = top + (compact ? 204 : 345)
  const legendY = low + (data.category ? (compact ? 85 : 91) : compact ? 78 : 89)
  const height = legendY + j * 24 + (print ? 64 : 24)
  const x = (v) =>
    xPixel(v, sx, left, right, data.category ? data.points.length : 0, data.individual, compact)
  const y = (v) => low - (low - top) * sy.at(v)
  const categoryTicks = data.points.map((p) => p.x)
  const ticks = data.category ? categoryTicks : sx.ticks
  const pointLabel = (t, g) =>
    [
      g?.name,
      t.name,
      data.category ? '' : fmt(t.x),
      fmt(t.y, 5) +
        (finite(t.err) ? ' ± ' + fmt(t.err, 4) : '') +
        (finite(t.lo) ? ' [ ' + fmt(t.lo) + ' – ' + fmt(t.hi) + ' ]' : '') +
        (t.n ? ' (n = ' + t.n + ')' : ''),
    ]
      .filter(Boolean)
      .join(' · ')
  const activate = (t) => {
    const r = a.rows.find((r) => r.id === t.id)
    if (r) focus(r, false)
  }
  function curvePath(g) {
    if (g.fn)
      return sampleCurve(g.c, g.fn, log)
        .map(([v, signal], i) => (i ? 'L' : 'M') + x(v).toFixed(2) + ' ' + y(signal).toFixed(2))
        .join(' ')
    return g.join
      ? g.points
          .filter((t) => !t.unused)
          .map((t, i) => (i ? 'L' : 'M') + x(t.x) + ' ' + y(t.y))
          .join(' ')
      : ''
  }
  function guides(t, k) {
    const col = t.name === '对照 50%' ? palette[1] : marker
    return (
      <g
        key={k}
        {...(t.id && !print
          ? {
              role: 'button',
              tabIndex: 0,
              'aria-label': pointLabel(t),
              onClick: () => focus(target, true),
              onKeyDown: (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  focus(target, true)
                }
              },
            }
          : {})}
      >
        <path
          d={'M' + left + ' ' + y(t.y) + ' H' + x(t.x) + ' V' + low}
          fill="none"
          stroke={col}
          strokeWidth="1.7"
          strokeDasharray="5 4"
        />
        <circle cx={x(t.x)} cy={y(t.y)} r={compact ? 5.5 : 7} stroke={paper} strokeWidth="2" fill={col}>
          <title>{pointLabel(t)}</title>
        </circle>
      </g>
    )
  }
  return (
    <div className={'plsvg ' + (compact ? 'compact' : '')} onMouseLeave={() => setHover(null)}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={width}
        height={height}
        viewBox={'0 0 ' + width + ' ' + height}
        role={print ? 'img' : 'group'}
        aria-label={label}
        fontFamily="Arial, Microsoft YaHei, Noto Sans CJK SC, sans-serif"
        fontSize={f}
        fill={axis}
      >
        <title>{label}</title>
        <rect width={width} height={height} fill={paper} />
        {print && (
          <g>
            <text x={margin} y="39" fontSize="26" fontWeight="bold" fill={ink}>
              {shorten(label, 31)}
            </text>
            <text x={margin} y="70" fontSize="16">
              {shorten(doc.title + '  /  ' + (data.subtitle || p.name) + '  /  ' + statusOf(doc), 50)}
            </text>
            <text x={margin} y={height - 16} fontSize="14">
              PlateLens　·　
              {data.err && data.err !== 'none' ? '误差线 ' + data.err.toUpperCase() + '　·　' : ''}
              {data.individual ? '空心点为单孔　·　' : ''}
              {data.overlay
                ? data.note
                : kind === 'cal' || kind === 'res'
                  ? methods[doc.cfg.model] + '　' + weights[doc.cfg.weight]
                  : ['dose', 'inh'].includes(kind)
                    ? '4PL　' + weights[doc.cfg.weight]
                    : data.window
                      ? '灰色点位于分析窗口外'
                      : data.ci
                        ? '独立实验 · 几何均值和 95% CI · × 未汇总'
                        : data.aggregate
                          ? '独立实验 · 算术均值 · × 未汇总'
                          : data.category
                            ? '缺失值以 × 标记'
                            : ''}
            </text>
          </g>
        )}
        <text x={left} y={top - 16} fill={ink} fontWeight="600" fontSize={font}>
          {shorten(data.y, compact ? 21 : 35)}
        </text>
        {sy.ticks.map((v, i) => (
          <g key={i}>
            <line
              x1={left}
              x2={right}
              y1={y(v)}
              y2={y(v)}
              stroke={v === 0 ? axis : grid}
              strokeWidth={v === 0 ? 1.3 : 1}
            />
            <text x={left - 10} y={y(v) + 5} textAnchor="end">
              {fmtAxis(v)}
            </text>
          </g>
        ))}
        <path d={'M' + left + ' ' + top + 'V' + low + 'H' + right} stroke={axis} fill="none" />
        {ticks.map((v, i) => {
          const name = data.category ? data.points[i].name : fmtAxis(v)
          return (
            <g key={i}>
              <path d={'M' + x(v) + ' ' + low + ' v5'} stroke={axis} />
              <text
                x={x(v)}
                y={low + 21}
                textAnchor={data.category ? 'end' : 'middle'}
                transform={data.category ? 'rotate(-39 ' + x(v) + ' ' + (low + 21) + ')' : undefined}
              >
                {data.category ? shorten(name, compact ? 5 : 6.5) : name}
                <title>{name}</title>
              </text>
            </g>
          )
        })}
        {data.x && (
          <text
            x={(left + right) / 2}
            y={low + (compact ? 49 : 58)}
            textAnchor="middle"
            fontWeight="600"
            fill={ink}
            fontSize={font}
          >
            {shorten(data.x, compact ? 23 : 37)}
            {log ? ' · log₁₀ 轴' : ''}
          </text>
        )}
        {data.groups.map((g, i) => {
          const col = palette[i % palette.length],
            path = curvePath(g)
          return (
            <g key={i}>
              {path && (
                <path
                  d={path}
                  stroke={col}
                  strokeWidth={compact ? 2.9 : 3.2}
                  fill="none"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeDasharray={
                    plot.safe ? [undefined, '9 4', '3 4', '9 4 3 4', '14 5', '3 3 7 3'][i % 6] : undefined
                  }
                />
              )}
              {g.points.map((t, k) => {
                const x1 = x(t.x),
                  y1 = y(t.y),
                  y0 = y(0),
                  w = Math.min(compact ? 31 : 48, ((right - left) / g.points.length) * 0.64),
                  color = t.unused ? axis : t.bad ? marker : col
                const sel = t.id && t.id === target?.id,
                  tip = pointLabel(t, g)
                if (!finite(t.y))
                  return (
                    <text key={k} fill={marker} x={x1} y={low - 6} textAnchor="middle">
                      ×<title>{t.name} · 无有效值</title>
                    </text>
                  )
                const e = t.err,
                  has = (finite(t.lo) && finite(t.hi)) || (finite(e) && e > 0),
                  hi = t.hi ?? t.y + e,
                  lo = t.lo ?? t.y - e
                const radius = has
                  ? Math.min(compact ? 5.2 : 6.2, Math.max(3, Math.abs(y(hi) - y(lo)) * 0.26))
                  : compact
                    ? 5.2
                    : 6.2
                return (
                  <g
                    key={k}
                    {...(!print && (t.id || data.aggregate)
                      ? {
                          role: t.id ? 'button' : 'img',
                          tabIndex: 0,
                          'aria-label': tip,
                          onFocus: () => setHover(tip),
                          onBlur: () => setHover(null),
                          onMouseEnter: () => setHover(tip),
                          onMouseLeave: () => setHover(null),
                          onClick: () => activate(t),
                          onKeyDown: (event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault()
                              activate(t)
                            }
                          },
                        }
                      : {})}
                  >
                    {data.bars && (
                      <rect
                        x={x1 - w / 2}
                        y={Math.min(y0, y1)}
                        width={w}
                        height={Math.max(1, Math.abs(y1 - y0))}
                        fill={color}
                        opacity={sel ? 1 : 0.78}
                        rx="3"
                      />
                    )}
                    {has && (
                      <path
                        d={
                          'M' +
                          (x1 - 5) +
                          ' ' +
                          y(hi) +
                          ' h10 M' +
                          x1 +
                          ' ' +
                          y(hi) +
                          ' V' +
                          y(lo) +
                          ' M' +
                          (x1 - 5) +
                          ' ' +
                          y(lo) +
                          ' h10'
                        }
                        stroke={ink}
                        strokeWidth="1.6"
                        fill="none"
                      />
                    )}
                    {t.individual?.length > 0 && (
                      <Measurements
                        items={t.individual}
                        x={x1}
                        y={y}
                        ink={color}
                        paper={paper}
                        compact={compact}
                      />
                    )}
                    {t.replicate?.map((v, j) => (
                      <circle
                        key={j}
                        cx={x1 + Math.sin(j * 2.4) * w * 0.38}
                        cy={y(v)}
                        r={compact ? 3.3 : 4.1}
                        stroke={color}
                        strokeWidth="1.6"
                        fill={paper}
                      >
                        <title>{(t.runs?.[j] || '孔 ' + (j + 1)) + ' · ' + fmt(v, 6)}</title>
                      </circle>
                    ))}
                    {t.replicate ? (
                      <path
                        d={'M' + (x1 - w * 0.45) + ' ' + y1 + ' h' + w * 0.9}
                        stroke={color}
                        strokeWidth="2.6"
                      />
                    ) : (
                      !data.bars && (
                        <Marker
                          x={x1}
                          y={y1}
                          size={radius}
                          fill={color}
                          stroke={paper}
                          weight={has ? 1 : 2}
                          index={plot.safe ? i : 0}
                        />
                      )
                    )}
                    {sel && !print && (
                      <circle
                        cx={x1}
                        cy={y1}
                        r="9"
                        fill="none"
                        stroke={color}
                        opacity=".67"
                        strokeWidth="1.5"
                      />
                    )}
                    <circle cx={x1} cy={y1} r="10" fill="transparent" />
                    <title>{tip}</title>
                  </g>
                )
              })}
            </g>
          )
        })}
        {data.cross && guides(data.cross, 0)}
        {data.guides?.map(guides)}
        {legendRows.map(([name, col, left, row], i) => (
          <g key={i}>
            <Marker
              x={left + 5}
              y={legendY + row * 24 - 4}
              size={5}
              fill={col}
              index={plot.safe && i < data.groups.length ? i : 0}
            />
            <text x={left + 17} y={legendY + row * 24} fontSize={f} fill={ink}>
              {name}
            </text>
          </g>
        ))}
      </svg>
      {!print && hover && <div className="pltip">{hover}</div>}
    </div>
  )
}
export function Chart({ large = false }) {
  const { doc, a, pa, plot, navigate, open, target, focus } = useDesk()
  const { kind, change, patch, data, options, log, index, err } = useChart()
  const c = pa.curves[index],
    isFit = ['cal', 'res', 'dose', 'inh', 'clearance'].includes(kind),
    dose = ['dose', 'inh'].includes(kind)
  const entries = Object.fromEntries(pa.curves.map((c, i) => [i, c.name + (c.ref ? ' · ' + c.ref : '')]))
  const compact = (
    <div className="plrow">
      {isFit && pa.curves.length > 1 ? (
        <Select
          aria-label="曲线系列"
          value={index}
          options={{ ...entries, '-1': '叠加比较' }}
          set={(v) => patch({ index: Number(v) })}
        />
      ) : (
        <Select aria-label="图表类型" value={kind} options={options} set={change} />
      )}
      <Btn tone="ghost" label="放大图表" icon={Maximize2} onClick={() => navigate('charts')} />
    </div>
  )
  const title = plot.title || data.title || chartNames[kind]
  const selected = target?.role === 'sample' && kind === 'cal' && c && !c.error
  return (
    <Card
      className={'plotcard ' + (large ? 'expanded' : '')}
      icon={ChartSpline}
      title={large ? title : kind === 'cal' ? '定量分析' : kind === 'dose' ? '剂量响应' : '分析图表'}
      tools={
        large ? (
          <Btn icon={ImageDown} onClick={() => open('export')}>
            导出图表
          </Btn>
        ) : (
          compact
        )
      }
    >
      {large && (
        <div className="plrow plotsettings">
          <Select aria-label="选择图表" options={options} value={kind} set={change} />
          {data.overlay && <OverlayControls data={data} patch={patch} />}
          {isFit && pa.curves.length > 1 && (
            <Select
              aria-label="曲线系列"
              value={index}
              options={{ ...entries, '-1': '叠加比较' }}
              set={(v) => patch({ index: Number(v) })}
            />
          )}
          {!data.ci && (data.err !== 'none' || err === 'none') ? (
            <Select
              aria-label="误差线"
              options={{ sd: '均值 ± SD', sem: '均值 ± SEM', none: '隐藏误差线' }}
              value={err}
              set={(v) => patch({ err: v })}
            />
          ) : null}
          {data.canShow && (
            <Check value={plot.individual} set={(v) => patch({ individual: v })}>
              显示单孔
            </Check>
          )}
          {data.canLog && (
            <Check value={log} set={(v) => patch({ log: v })}>
              对数横轴
            </Check>
          )}
          <Check value={plot.safe} set={(v) => patch({ safe: v })}>
            色觉友好
          </Check>
          <Input
            aria-label="图表标题"
            placeholder="自定义标题"
            maxLength={36}
            value={plot.title}
            set={(title) => patch({ title })}
          />
        </div>
      )}
      <Plot large={large} />
      {data.overlay && <OverlayResults data={data} large={large} />}
      {data.aggregate && (
        <div className="fitnotes">
          <div className="plrow spread">
            <b>{data.subtitle}</b>
            <span>
              {data.ci
                ? '几何均值 · 95% 置信区间'
                : '算术均值' + (data.err !== 'none' ? ' · ' + data.err.toUpperCase() : '')}
            </span>
          </div>
          <small>每个空心点对应一次独立实验。× 表示未汇总。检查各次实验和复核记录后再解释区间。</small>
        </div>
      )}
      {selected && (
        <button className="plselected" onClick={() => focus(target, true)} title="查看反算过程">
          <span>
            <b>{clip(target.name, 14)}</b> ·{' '}
            {target.blocked
              ? '请核对范围'
              : '板内 ' + fmt(target.measurement, 4) + ' ' + doc.cfg.unit + '  × ' + target.dil}
          </span>
          <strong>
            {displayValue(target)} {target.unit}
          </strong>
          <ScanLine size={16} />
        </button>
      )}
      {data.total > data.pageSize && (
        <div className="plrow pager">
          <Btn
            small
            icon={ChevronLeft}
            label="上一组"
            disabled={!data.start}
            onClick={() => patch({ start: Math.max(data.start - data.pageSize, 0) })}
          />
          {data.start + 1} – {Math.min(data.start + data.pageSize, data.total)} / {data.total}
          <Btn
            small
            icon={ChevronRight}
            label="下一组"
            disabled={data.start + data.pageSize >= data.total}
            onClick={() => patch({ start: data.start + data.pageSize })}
          />
        </div>
      )}
      {isFit && c && !c.error && (
        <div className="fitnotes">
          <div className="plrow spread">
            <div className="plrow">
              <b className="plbadge">{methods[c.method]}</b>
              <span>{weights[doc.cfg.weight]}</span>
            </div>
            <span>
              R² <b>{fmt(c.r2, 5)}</b>
            </span>
            <span>
              RMSE <b>{c.rmse < 1e-13 ? '< 10⁻¹³' : fmt(c.rmse, 5)}</b>
            </span>
          </div>
          {dose ? (
            <div className="plrow spread">
              <span>
                相对 IC₅₀ <b>{finite(c.mid) ? fmt(c.mid) + ' ' + c.unit : c.midStatus}</b>
              </span>
              <span>
                对照 50% <b>{finite(c.crossing) ? fmt(c.crossing) + ' ' + c.unit : c.crossStatus}</b>
              </span>
            </div>
          ) : (
            <div className="plrow spread">
              <strong>{c.equation}</strong>
              <span>
                {fmt(c.min)} – {fmt(c.max)} {c.unit}
              </span>
            </div>
          )}
          {kind === 'clearance' && (
            <div className="plrow spread">
              <span>50% 清除浓度</span>
              <b>{finite(c.crossing) ? fmt(c.crossing) + ' ' + c.unit : c.crossStatus}</b>
            </div>
          )}
          {c.review && <small className="warntext">部分关联分组有提示，曲线结果需要复核。</small>}
          {c.warnings.length > 0 && <small className="warntext">{c.warnings.join(' · ')}</small>}
        </div>
      )}
      {c?.error && isFit && <Hint tone="warn">{c.error}</Hint>}
      {large && (
        <>
          {data.aggregate ? (
            <Table
              headers={[
                '组别',
                '实验编号与单次结果',
                '有效 n',
                '均值',
                data.ci ? '95% CI' : data.err === 'none' ? '误差线' : data.err.toUpperCase(),
                '状态',
              ]}
              rows={data.points.map((t) => [
                t.name + (t.ref ? ' · ' + t.ref : ''),
                t.contributors.map((c) => (c.run || '无编号') + '　' + fmt(c.value)).join(' / '),
                t.valid ? t.n : '—',
                fmt(t.y),
                data.ci && finite(t.lo) ? fmt(t.lo) + ' – ' + fmt(t.hi) : fmt(t.err),
                t.valid ? '已汇总' : '请查阅实验编号、质控或交点状态',
              ])}
            />
          ) : (
            <small>
              选择图中实测点可定位分组。{data.individual ? '空心点表示单孔，横向微移仅为避免遮挡。' : ''}
              {data.err && data.err !== 'none'
                ? '误差线为技术复孔 ' + data.err.toUpperCase() + '，不含背景和参考组的不确定度。'
                : ''}
              {data.category ? '橙色表示分组待复核，× 表示无有效结果。' : ''}
              {kind === 'time' ? '星号表示有数据缺失或分组提示，缺失时不连接曲线。' : ''}
            </small>
          )}
          {kind === 'time' && (
            <>
              {data.window && (
                <Hint>
                  仅计算 {doc.cfg.windowFrom ?? '最早实测点'} 至 {doc.cfg.windowTo ?? '最晚实测点'}{' '}
                  {doc.cfg.timeUnit} 内的观测点。灰色点仅展示。
                </Hint>
              )}
              <Table
                headers={[
                  '序列',
                  '有效区间 (' + doc.cfg.timeUnit + ')',
                  '点数',
                  '斜率',
                  'R²',
                  '梯形面积',
                  '核对',
                ]}
                rows={data.groups.map((g) => {
                  const t = g.stats
                  return [
                    g.name,
                    t.error ? '—' : fmt(t.start) + ' – ' + fmt(t.end),
                    t.n,
                    fmt(t.slope),
                    fmt(t.r2),
                    fmt(t.area),
                    t.error || (t.review ? '关联组待复核' : '正常'),
                  ]
                })}
              />
            </>
          )}
          {kind === 'clearance' && (
            <Hint>
              用所选浓度区间做等权线性回归，灰色点仅展示，未用于回归。只在对应实测区间内报告 50% 清除浓度。
            </Hint>
          )}
          {dose && c && !c.error && (
            <Hint>
              相对 IC₅₀ 对应上下平台中点 {fmt(c.midY, 3)}% 活力。对照 50% 交点要求观测范围覆盖 50% 活力。
              {c.equation}
            </Hint>
          )}
          {isFit && (
            <Table
              headers={[
                '系列',
                '分组',
                '浓度',
                kind === 'inh' ? '实测抑制 (%)' : '实测 Y',
                kind === 'inh' ? '拟合抑制 (%)' : '拟合 Y',
                '残差',
                '回算 X',
                '偏差 (%)',
              ]}
              rows={data.groups.flatMap((g) =>
                g.c.data.map((t) => [
                  g.name,
                  t.name,
                  fmt(t.x),
                  fmt(kind === 'inh' ? 100 - t.y : t.y, 6),
                  fmt(kind === 'inh' && finite(t.pred) ? 100 - t.pred : t.pred, 6),
                  fmt(kind === 'inh' && finite(t.residual) ? -t.residual : t.residual, 6),
                  fmt(t.back),
                  fmt(t.bias, 2),
                ]),
              )}
              select={(i) => {
                const r = a.rows.find((r) => r.id === data.groups.flatMap((g) => g.c.data)[i].id)
                if (r) focus(r, true)
              }}
            />
          )}
        </>
      )}
    </Card>
  )
}
