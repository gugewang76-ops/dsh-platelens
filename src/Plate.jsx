import React, { useState, useRef, useEffect, useMemo } from 'react'
import { Grid3X3, Scan, ArrowRight, Maximize2 } from 'lucide-react'
import { letters, range, roles, loc, label } from './project.js'
import { finite, fmt } from './math.js'
import { useDesk } from './store.jsx'
import { Card, Btn, Tabs, clip, nameOf } from './ui.jsx'
export function compactRange(p, list) {
  if (!list?.length) return ''
  const [rr, cc] = list.map(loc).reduce(
    ([rs, cs], [r, c]) => [
      [...rs, r],
      [...cs, c],
    ],
    [[], []],
  )
  const min = label(Math.min(...rr), Math.min(...cc)),
    max = label(Math.max(...rr), Math.max(...cc))
  if (min === max) return min
  if (range(min + ':' + max, p).length === list.length) return min + ':' + max
  return list.join(',')
}
export function wellText(w) {
  if (w.exclude) return '×'
  const labels = {
    skip: '',
    unassigned: w.raw == null ? '' : finite(w.raw) ? '·' : '!',
    std: w.x >= 1000 ? fmt(w.x / 1000, 1) + 'k' : fmt(w.x, 2),
    blank: 'B',
    zero: '0',
    ctrl: 'C',
    baseline: 'Lo',
    maximum: 'Hi',
    b0: 'B₀',
    qc: 'QC',
    nsb: 'N',
    info: 'i',
  }
  return (
    labels[w.role] ??
    (w.name.length <= 4 ? w.name : w.name.includes(' · ') ? clip(w.name.split(' · ')[0], 3) : clip(w.name, 3))
  )
}
function heat(value, lo, hi, dark) {
  if (!finite(value)) return {}
  const n = lo === hi ? 0.5 : (value - lo) / (hi - lo)
  return {
    '--wellFill':
      'hsl(' + (183 + n * 46) + ' ' + (dark ? 63 : 78) + '% ' + (dark ? 28 + n * 43 : 92 - n * 51) + '%)',
    '--wellInk': dark ? (n < 0.54 ? 'white' : '#08244a') : n > 0.61 ? 'white' : '#102f53',
    '--wellBorder': 'transparent',
  }
}
export function Plate({ edit = false }) {
  const { p, pa, selected, setSelected, target, dark, navigate, view, setView, focus } = useDesk()
  const [hover, setHover] = useState(''),
    [drag, setDrag] = useState(false)
  const anchor = useRef(null),
    down = useRef(null),
    pending = useRef(null)
  const [tool, setTool] = useState('single'),
    [corner, setCorner] = useState(''),
    [cursor, setCursor] = useState('')
  const tabStop = cursor || selected[0] || 'A1'
  useEffect(() => {
    anchor.current = null
    down.current = null
    pending.current = null
    setCorner('')
    setCursor('')
    setTool('single')
    setHover('')
  }, [p.id, p.rows, p.cols])
  const points = pa.measured,
    mapper = useMemo(() => new Map(pa.rows.flatMap((row) => row.wells.map((w) => [w, row]))), [pa])
  const marked = new Set(selected),
    linked = new Set(target?.links || [])
  const active = points.find((w) => w.well === (hover || selected[0]))
  const vals = points.map((w) => (view === 'signal' ? w.signal : view === 'aux' ? w.b : w.a)).filter(finite)
  const lo = Math.min(...vals),
    hi = Math.max(...vals)
  const used = new Set(points.map((w) => w.role))
  const cellKey = (w) => (view === 'signal' ? w.signal : view === 'aux' ? w.b : w.a)
  const tip = (w) =>
    [
      w.well,
      nameOf(w),
      '主 ' + (w.raw ?? '空'),
      w.aux != null ? '参 ' + w.aux : '',
      w.exclude
        ? '排除 · ' + w.exclude
        : !finite(w.signal)
          ? (w.raw !== null && w.error) || ''
          : '净 ' + fmt(w.signal),
    ]
      .filter(Boolean)
      .join('　')
  const views = {
    roles: '布板',
    raw: '原始值',
    ...(points.some((w) => w.aux != null) ? { aux: '参考值' } : {}),
    signal: '校正值',
  }
  const mode = Object.hasOwn(views, view) ? view : 'roles'
  const heatLabel = (v) => {
    const short = p.cols > 12 ? 3 : 4
    if (!finite(v)) return ''
    const raw = fmt(v, 2)
    if (raw.length <= short) return raw
    if (Math.abs(v) >= 1000 && Math.abs(v) < 100000) return fmt(v / 1000, 1) + 'k'
    if (Math.abs(v) >= 0.01 && Math.abs(v) < 1) return raw.replace(/^0\./, '.')
    if (Math.abs(v) >= 0.01 && Math.abs(v) < 1000) return String(+v.toPrecision(p.cols > 12 ? 2 : 3))
    return '•'
  }
  const choose = (arr, extend = false) => {
    setCorner('')
    const keep = extend ? new Set(selected) : new Set()
    for (const x of arr)
      if (keep.has(x)) keep.delete(x)
      else keep.add(x)
    setSelected([...keep])
  }
  useEffect(() => {
    function end() {
      if (!down.current) return
      down.current = null
      setDrag(false)
    }
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    window.addEventListener('blur', end)
    return () => {
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      window.removeEventListener('blur', end)
    }
  }, [])
  const start = (e, w) => {
    pending.current = null
    if (e.button !== 0) return
    if (e.pointerType === 'touch' || tool === 'box') {
      pending.current = w.well
      return
    }
    const from = e.shiftKey && anchor.current ? anchor.current : w.well
    if (!e.shiftKey) anchor.current = w.well
    const extend = e.metaKey || e.ctrlKey || tool === 'add'
    down.current = { from, keep: extend ? selected : [], to: w.well }
    setDrag(true)
    choose(range(from + ':' + w.well, p), extend)
  }
  const over = (w) => {
    setHover(w.well)
    const pointer = down.current
    if (pointer && pointer.to !== w.well) {
      const s = new Set(pointer.keep)
      for (const v of range(pointer.from + ':' + w.well, p)) s.add(v)
      pointer.to = w.well
      setSelected([...s])
    }
  }
  const tap = (e, w) => {
    if (e.detail && e.nativeEvent.pointerType !== 'touch' && pending.current !== w.well && tool !== 'box')
      return
    pending.current = null
    if (tool === 'box') {
      if (corner) {
        choose(range(corner + ':' + w.well, p), e.ctrlKey || e.metaKey)
        anchor.current = corner
      } else {
        choose([w.well])
        setCorner(w.well)
        anchor.current = w.well
      }
    } else {
      choose([w.well], e.ctrlKey || e.metaKey || tool === 'add')
      anchor.current = w.well
    }
  }
  const keyboard = (e, w) => {
    const [row, col] = loc(w.well),
      m = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]
    if (!m && !['Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const last = e.key === 'End',
      entire = e.ctrlKey || e.metaKey
    const [r, c] = m
      ? [row + m[0], col + m[1]]
      : [entire ? (last ? p.rows - 1 : 0) : row, last ? p.cols - 1 : 0]
    if (r < 0 || c < 0 || r >= p.rows || c >= p.cols) return
    const next = label(r, c)
    e.currentTarget
      .closest('.plplate')
      .querySelector('[data-well="' + next + '"]')
      .focus()
    if (e.shiftKey) {
      if (!anchor.current) anchor.current = w.well
      choose(range(anchor.current + ':' + next, p))
    } else if (tool === 'single') {
      anchor.current = next
      choose([next])
    }
  }
  const colhead = Array.from({ length: p.cols }, (_, i) => i + 1)
  const indices = Array.from({ length: p.rows }, (_, r) => r)
  const all = points.map((w) => w.well)
  const current = target && selected.some((x) => target.wells.includes(x))
  return (
    <Card
      title={edit ? '编辑孔板' : '孔板概览'}
      icon={Grid3X3}
      sub={p.rows * p.cols + ' 孔'}
      tools={
        <div className="plrow">
          <Tabs items={views} label="孔板显示" active={mode} choose={setView} small />
          {!edit && <Btn tone="ghost" icon={Maximize2} label="放大孔板" onClick={() => navigate('layout')} />}
        </div>
      }
      className={'platecard ' + (edit ? 'editing' : '')}
    >
      {edit && (
        <div className="plrow spread">
          <Tabs
            label="孔位选择方式"
            small
            items={{ single: '点选 / 拖动', add: '追加点选', box: '两点框选' }}
            active={tool}
            choose={(v) => {
              setTool(v)
              setCorner('')
              anchor.current = null
            }}
          />
          <small role="status">
            {tool === 'box'
              ? corner
                ? '起点 ' + corner + '，再点对角孔'
                : '先选择一个角上的孔'
              : tool === 'add'
                ? '再次点选可移除 · 已选 ' + selected.length + ' 孔'
                : '已选 ' + selected.length + ' 孔'}
          </small>
        </div>
      )}
      <div className={'plplatewrap ' + (p.cols > 12 ? 'dense' : '')}>
        <div
          className={'plplate ' + (drag ? 'drag' : '')}
          style={{ '--cols': p.cols, '--rows': p.rows }}
          onMouseLeave={() => setHover('')}
        >
          <button className="plaxis" title="全选孔板" aria-label="全选孔板" onClick={() => choose(all)}>
            <Scan size={15} />
          </button>
          {colhead.map((i) => (
            <button
              key={i}
              className="plaxis"
              title={'第 ' + i + ' 列'}
              onClick={(e) =>
                choose(
                  indices.map((r) => letters[r] + i),
                  e.ctrlKey || e.metaKey,
                )
              }
            >
              {i}
            </button>
          ))}
          {indices.map((r) => (
            <React.Fragment key={r}>
              <button
                className="plaxis"
                title={letters[r] + ' 行'}
                onClick={(e) =>
                  choose(
                    colhead.map((i) => letters[r] + i),
                    e.ctrlKey || e.metaKey,
                  )
                }
              >
                {letters[r]}
              </button>
              {points.slice(p.cols * r, p.cols * (r + 1)).map((w) => {
                const row = mapper.get(w.well),
                  warn =
                    !w.exclude &&
                    (row?.issues.length || (w.error && !['skip', 'info', 'unassigned'].includes(w.role)))
                const v = cellKey(w),
                  display =
                    mode === 'roles' ? wellText(w) : finite(v) ? heatLabel(v) : w.raw == null ? '' : '—'
                const selected = marked.has(w.well)
                return (
                  <button
                    type="button"
                    key={w.well}
                    data-well={w.well}
                    tabIndex={w.well === tabStop ? 0 : -1}
                    data-role={w.role}
                    data-view={mode}
                    className={[
                      'plwell',
                      w.role,
                      w.exclude ? 'excluded' : '',
                      warn ? 'flagged' : '',
                      linked.has(w.well) && current ? 'linked' : '',
                      selected ? 'picked' : '',
                      display.length > 3 ? 'long' : '',
                    ].join(' ')}
                    style={mode === 'roles' ? {} : heat(v, lo, hi, dark)}
                    aria-pressed={selected}
                    title={tip(w)}
                    aria-label={tip(w)}
                    onPointerDown={(e) => start(e, w)}
                    onPointerEnter={() => over(w)}
                    onKeyDown={(e) => keyboard(e, w)}
                    onFocus={() => {
                      setHover(w.well)
                      setCursor(w.well)
                    }}
                    onBlur={() => setHover('')}
                    onClick={(e) => tap(e, w)}
                    onDoubleClick={() => {
                      if (tool !== 'single') return
                      if (row) focus(row, true)
                      else if (!edit) navigate('layout')
                    }}
                  >
                    <span>{display}</span>
                  </button>
                )
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
      <div className="pllegend">
        {mode === 'roles' ? (
          Object.entries(roles)
            .filter(([k]) => used.has(k))
            .map(([k, v]) => (
              <button
                key={k}
                className="plkey"
                onClick={() => choose(points.filter((w) => w.role === k).map((w) => w.well))}
                title={'选中所有' + v}
              >
                <i className={k} />
                {v}
              </button>
            ))
        ) : vals.length ? (
          <>
            <span>{fmt(lo)}</span>
            <i className="plscale" />
            <span>{fmt(hi)}</span>
            <span>悬停或选择查看数值</span>
          </>
        ) : (
          <span>尚无校正结果</span>
        )}
        {pa.rows.some((r) => r.issues.length > 0) && (
          <button
            className="plkey"
            onClick={() => choose(pa.rows.filter((r) => r.issues.length > 0).flatMap((r) => r.wells))}
          >
            <i className="hot" />
            待复核
          </button>
        )}
      </div>
      <div className="plinspect">
        {active ? (
          <>
            <span className="plbadge">{active.well}</span>
            <strong>{clip(active.name || roles[active.role], 12)}</strong>
            <span>主 {active.raw ?? '—'}</span>
            {active.aux != null && <span>参 {active.aux}</span>}
            <span>
              {active.exclude
                ? '已排除'
                : finite(active.signal)
                  ? '净 ' + fmt(active.signal)
                  : active.error || ''}
            </span>
          </>
        ) : (
          <span>选择孔位查看原始读数</span>
        )}
        <span className="grow" />
        {!edit ? (
          <Btn small tone="link" onClick={() => navigate('layout')}>
            编辑布板 <ArrowRight size={14} />
          </Btn>
        ) : (
          <Btn
            tone="link"
            small
            onClick={() => {
              setSelected([])
              setCorner('')
              anchor.current = null
            }}
          >
            清空选区
          </Btn>
        )}
      </div>
      {edit && (
        <small>
          拖动框选，按 Ctrl / ⌘ 追加，Shift 连选。方向键移动，Shift
          扩选。行列或图例可批量选择，虚线标记相关背景与对照。
        </small>
      )}
    </Card>
  )
}
