import { assays, convert } from './project.js'
import { finite } from './math.js'

// The limits on a QC well are in result units. LLOQ and ULOQ are in input units.
export function limitPlan(doc, cfg, choice, plates = doc.plates) {
  const from = doc.cfg.display || doc.cfg.unit,
    to = cfg.display || cfg.unit
  const unitChanged = assays[doc.mode].family === 'cal' && cfg.unit !== doc.cfg.unit
  const base = { plates, from, to, ready: true, unitChanged, note: '', count: 0 }
  if (assays[doc.mode].family !== 'cal' || from === to || !to) return base
  const limited = (w) => w.role === 'qc' && (finite(w.lo) || finite(w.hi))
  const existing = plates.flatMap((p) => p.wells.filter(limited))
  if (!existing.length) return base
  let factor = null
  try {
    factor = convert(from, to)
  } catch {
    /* the operator can confirm a corrected label */
  }
  const safe = (v) => (v == null ? null : finite(v * factor) ? Number((v * factor).toPrecision(15)) : null)
  if (factor != null && existing.some((w) => [w.lo, w.hi].some((v) => finite(v) && safe(v) === null)))
    factor = null
  const action = choice?.to === to && choice?.from === from ? choice.action : ''
  const ready = action === 'keep' || (action === 'convert' && factor !== null)
  const example = existing[0]
  const scale = (w) => ({ ...w, lo: safe(w.lo), hi: safe(w.hi) })
  return {
    ...base,
    count: existing.length,
    example,
    converted: factor === null ? null : scale(example),
    action,
    factor,
    ready,
    note: ready
      ? '质控限值 ' + from + ' → ' + to + (action === 'convert' ? ' · 等量换算' : ' · 仅修正单位')
      : '',
    plates:
      ready && action === 'convert'
        ? plates.map((p) => ({ ...p, wells: p.wells.map((w) => (limited(w) ? scale(w) : w)) }))
        : plates,
  }
}
