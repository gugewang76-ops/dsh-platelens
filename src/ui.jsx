import React, { useEffect, useRef, useState } from 'react'
import { X, Info, TriangleAlert, CheckCircle2, ChevronDown, ChevronRight, ChevronLeft } from 'lucide-react'
import { roles, validRoles } from './project.js'
import { fmt, methods, weights } from './math.js'
export function Btn({ icon: Icon, tone = '', label, children, className = '', onClick, small, ...props }) {
  return (
    <button
      type="button"
      className={['plbtn', tone, !children ? 'icon' : '', small ? 'small' : '', className].join(' ')}
      onClick={onClick}
      aria-label={label}
      title={label}
      {...props}
    >
      {Icon && <Icon size={small ? 15 : 17} strokeWidth={1.9} />}
      {children}
    </button>
  )
}
export function Tabs({ items, active, choose, label, small }) {
  return (
    <div role="group" className={'pltabs ' + (small ? 'small' : '')} aria-label={label}>
      {Object.entries(items).map(([v, title]) => (
        <button type="button" key={v} aria-pressed={active === v} onClick={() => choose(v)}>
          {title}
        </button>
      ))}
    </div>
  )
}
export function Field({ label, note, children, className = '' }) {
  return (
    <label className={'plfield ' + className}>
      <span>{label}</span>
      {children}
      {note && <small>{note}</small>}
    </label>
  )
}
export function Input({ set, value, ...props }) {
  return <input value={value ?? ''} onChange={(e) => set(e.target.value)} {...props} />
}
export function Select({ value, set, options, ...props }) {
  return (
    <span className="plselect">
      <select value={value} onChange={(e) => set(e.target.value)} {...props}>
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      <ChevronDown size={15} />
    </span>
  )
}
export function Check({ children, value, set, ...props }) {
  return (
    <label className="plcheck">
      <input type="checkbox" checked={!!value} onChange={(e) => set(e.target.checked)} {...props} />
      <span>{children}</span>
    </label>
  )
}
export function Hint({ children, tone = '', className = '' }) {
  const Icon = tone === 'warn' ? TriangleAlert : tone === 'ok' ? CheckCircle2 : Info
  return (
    <div className={'plhint ' + tone + ' ' + className} role={tone === 'warn' ? 'alert' : undefined}>
      <Icon size={16} />
      <div>{children}</div>
    </div>
  )
}
export function Card({ icon: Icon, title, tools, children, className = '', sub }) {
  return (
    <section className={'plcard ' + className}>
      {title && (
        <div className="plhead">
          <h3>
            {Icon && <Icon size={19} />}
            {title}
            {sub && <small>{sub}</small>}
          </h3>
          {tools}
        </div>
      )}
      {children}
    </section>
  )
}
export function Modal({ title, children, close, wide, footer, icon: Icon, onDrop, contentKey }) {
  const ref = useRef(null)
  useEffect(() => {
    const active = document.activeElement,
      root = ref.current
    root.focus()
    return () => {
      active?.focus?.({ preventScroll: true })
    }
  }, [])
  function key(e) {
    if (e.key === 'Escape') {
      e.stopPropagation()
      close()
      return
    }
    if (e.key !== 'Tab') return
    const list = [
      ...ref.current.querySelectorAll('a[href],button,input,select,textarea,[tabindex="0"]'),
    ].filter((x) => !x.disabled && x.offsetWidth)
    if (!list.length) return
    if (e.shiftKey && (!list.includes(document.activeElement) || document.activeElement === list[0])) {
      e.preventDefault()
      list.at(-1).focus()
    } else if (!e.shiftKey && document.activeElement === list.at(-1)) {
      e.preventDefault()
      list[0].focus()
    }
  }
  return (
    <div
      className="plveil"
      onKeyDown={key}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onDrop?.(e.dataTransfer.files)
      }}
    >
      <div
        className={'plmodal ' + (wide ? 'wide' : '')}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={ref}
        tabIndex={-1}
      >
        <div className="plhead">
          <h3>
            {Icon && <Icon size={20} />}
            {title}
          </h3>
          <Btn tone="ghost" icon={X} label="关闭" onClick={close} />
        </div>
        <div className="plcontent" key={contentKey}>
          {children}
        </div>
        {footer && <div className="plfoot">{footer}</div>}
      </div>
    </div>
  )
}
export function Pager({ n, total, set, size = 12 }) {
  const last = Math.max(0, Math.ceil(total / size) - 1)
  return (
    last > 0 && (
      <div className="plrow pager">
        <span>共 {total} 项</span>
        <Btn small icon={ChevronLeft} disabled={!n} onClick={() => set(Math.max(n - 1, 0))} label="上一页" />
        <b>
          {n + 1} / {last + 1}
        </b>
        <Btn
          small
          icon={ChevronRight}
          label="下一页"
          disabled={n >= last}
          onClick={() => set(Math.min(n + 1, last))}
        />
      </div>
    )
  )
}
export function Table({ headers, rows, empty = '暂无记录', size = 15, select, active, className = '' }) {
  const [page, set] = useState(0)
  const n = Math.min(page, Math.max(0, Math.ceil(rows.length / size) - 1))
  return (
    <>
      <div className={'pltable ' + className}>
        <table>
          <thead>
            <tr>
              {headers.map((v, i) => (
                <th key={i}>{v}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(n * size, n * size + size).map((row, i) => {
              const index = i + n * size
              return (
                <tr
                  key={index}
                  className={(select ? 'click ' : '') + (index === active ? 'marked' : '')}
                  tabIndex={select ? 0 : undefined}
                  onClick={select ? () => select(index) : undefined}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && select && e.target === e.currentTarget) select(index)
                  }}
                >
                  {row.map((cell, k) => (
                    <td key={k}>{cell ?? '—'}</td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
        {!rows.length && <div className="plempty">{empty}</div>}
      </div>
      <Pager n={n} total={rows.length} size={size} set={set} />
    </>
  )
}
export function Metric({ title, value, small, flag }) {
  return (
    <div className={'plmetric ' + (flag || '')}>
      <span>{title}</span>
      <strong>{value ?? '—'}</strong>
      {small && <small>{small}</small>}
    </div>
  )
}
export const cfgNames = {
  unit: '单位',
  display: '输出单位',
  origin: '强制过零',
  model: '拟合',
  weight: '权重',
  lloq: '定量下限',
  uloq: '定量上限',
  background: '扣背景',
  channel: '通道',
  zero: '零点参与拟合',
  zeroBackground: '零标准可作背景',
  direction: '方向',
  competitive: '竞争法归一化',
  kit: '试剂盒',
  cv: 'CV 提示线',
  timeUnit: '时间单位',
  fitFrom: '拟合浓度起点',
  fitTo: '拟合浓度终点',
  windowFrom: '时间窗口起点',
  windowTo: '时间窗口终点',
  lowerDenom: '分母下限',
  limitCV: '检查 CV',
  independent: '汇总独立实验',
  manual: '资料摘录',
  reporter: '读数标签',
}
export const channels = { single: '主通道', subtract: '主通道 − 参考通道', ratio: '主通道 ÷ 内参' }
export const directions = { up: '递增', down: '递减', auto: '按两端实测值判断' }
export const cfgVal = (k, v) =>
  v == null || v === ''
    ? '—'
    : typeof v === 'boolean'
      ? v
        ? '是'
        : '否'
      : ({
          model: methods,
          weight: weights,
          background: { none: '不扣除', required: '匹配背景' },
          channel: channels,
          direction: directions,
        }[k]?.[v] ?? String(v))
export const roleFor = validRoles
export const clip = (t, n = 18) => (String(t).length > n ? String(t).slice(0, n - 1) + '…' : String(t))
export const nameOf = (w) =>
  [
    roles[w.role],
    w.name && roles[w.role] !== w.name ? w.name : '',
    w.series,
    w.x != null ? 'x=' + fmt(w.x) : '',
    w.dil !== 1 ? '×' + w.dil : '',
    w.bg ? '背景 ' + w.bg : '',
    w.ctrl ? '对照 ' + w.ctrl : '',
    w.lo != null ? '下限 ' + w.lo : '',
    w.hi != null ? '上限 ' + w.hi : '',
  ]
    .filter(Boolean)
    .join(' · ')
export function Diffs({ p, edits, settings = {}, cfg }) {
  const dict = new Map(p.wells.map((w) => [w.well, w]))
  const rows = [
    ...Object.entries(settings).map(([k, v]) => [
      cfgNames[k],
      clip(cfgVal(k, cfg[k]), 90),
      clip(cfgVal(k, v), 90),
    ]),
    ...edits.map((w) => [w.well, nameOf(dict.get(w.well)), nameOf(w)]),
  ]
  return rows.length ? <Table headers={['修改项', '当前内容', '将改为']} rows={rows} size={6} /> : null
}
export function readFile(file, limit = 2) {
  if (!file || file.size > limit * 1024 * 1024) throw Error('请选择不超过 ' + limit + ' MB 的文件')
  return file
}
export const asOptions = (arr, label) => Object.fromEntries(arr.map((a, i) => [i, label(a, i)]))
