import React, { useMemo, useState } from 'react'
import { Grid2X2Check } from 'lucide-react'
import { assign, emptyMap, letters, roles, validateConfig } from './project.js'
import { finite } from './math.js'
import { analyzePlate } from './engine.js'
import { useDesk } from './store.jsx'
import { wellText } from './Plate.jsx'
import { nameOf, Hint } from './ui.jsx'

export function ChangeBoard({ p, edits, open = true }) {
  const [focus, setFocus] = useState('')
  const originals = new Map(p.wells.map((w) => [w.well, w])),
    next = new Map(edits.map((w) => [w.well, { ...originals.get(w.well), ...w }]))
  if (!edits.length) return null
  const changed = new Set(
    edits
      .filter((e) => Object.keys(emptyMap).some((k) => originals.get(e.well)[k] !== e[k]))
      .map((e) => e.well),
  )
  const active = next.get(focus) || next.get(edits[0].well)
  const used = Array.from(new Set(edits.map((w) => w.role)))
  const describe = (w) => w.well + '　' + nameOf(originals.get(w.well)) + ' → ' + nameOf(w)
  return (
    <details className="pldetails pldiffboard" open={open}>
      <summary>
        <Grid2X2Check size={15} /> 整板预览 · 覆盖 {edits.length} 孔，实际修改 {changed.size} 孔
      </summary>
      <div className={'plplatewrap ' + (p.cols > 12 ? 'dense' : '')}>
        <div className="plplate" style={{ '--cols': p.cols }} aria-label="布板改动">
          <span />
          {Array.from({ length: p.cols }, (_, c) => (
            <small key={c}>{c + 1}</small>
          ))}
          {Array.from({ length: p.rows }, (_, r) => (
            <React.Fragment key={r}>
              <b>{letters[r]}</b>
              {p.wells.slice(r * p.cols, (r + 1) * p.cols).map((w) => {
                const u = next.get(w.well)
                if (!u)
                  return (
                    <span className="plwell muted" key={w.well} aria-hidden="true">
                      {wellText(w)}
                    </span>
                  )
                const choose = () => setFocus(w.well)
                return (
                  <button
                    key={w.well}
                    className={'plwell ' + u.role + (changed.has(u.well) ? ' changed' : '')}
                    type="button"
                    aria-label={describe(u)}
                    onClick={choose}
                    onPointerEnter={choose}
                    onFocus={choose}
                    aria-pressed={active.well === w.well}
                    title={describe(u)}
                  >
                    <span>{wellText({ ...u, exclude: '' })}</span>
                  </button>
                )
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
      <div className="pllegend">
        {used.map((k) => (
          <span className="plkey" key={k}>
            <i className={k} />
            {roles[k]}
          </span>
        ))}
        <small>灰色不在选区内，蓝点标记实际修改。</small>
      </div>
      <div className="plprose">
        {describe(active)}
        {active.exclude ? ' · 此孔仍被排除' : ''}
      </div>
    </details>
  )
}
export function Impact({ edits, settings, base }) {
  const { doc, p, pa } = useDesk()
  const stats = (plate) => [
    plate.rows.filter((r) => r.role === 'sample' && finite(r.value)).length,
    plate.rows.filter((r) => r.issues.length || r.blocked).length,
  ]
  const trial = useMemo(() => {
    try {
      const cfg = validateConfig(doc.mode, { ...doc.cfg, ...settings })
      const q = analyzePlate(assign(base || p, edits), doc.mode, cfg)
      return { changes: stats(q), alerts: q.alerts }
    } catch (e) {
      return { error: e.message }
    }
  }, [p, doc, edits, settings, base])
  const before = stats(pa)
  if (!edits.length && !Object.keys(settings).length) return null
  return trial.error ? (
    <Hint tone="warn">{trial.error}</Hint>
  ) : (
    <>
      <div className="plrow spread pltrial">
        <b>{p.id} 试算</b>
        <span>
          可计算样本组　{before[0]} → <b>{trial.changes[0]}</b>
        </span>
        <span>
          待复核分组　{before[1]} → <b>{trial.changes[1]}</b>
        </span>
      </div>
      {trial.alerts.length > 0 && <Hint tone="warn">{trial.alerts.slice(0, 4).join(' · ')}</Hint>}
    </>
  )
}
