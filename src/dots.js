import { finite } from './math.js'
// Replicate markers always use the ordinate of the chosen graph.
export function withReplicates(data, pa, kind, cfg, show) {
  const key = { cal: 'signal', dose: 'viability', inh: 'inhibition', clearance: 'clearance' }[kind]
  if (!key || cfg.competitive) return data
  const rows = new Map(pa.rows.map((r) => [r.id, r.active]))
  if (kind === 'cal')
    rows.set(
      'zero',
      pa.references.filter((r) => r.role === 'zero').flatMap((g) => g.active),
    )
  const map = new Map(pa.measured.map((w) => [w.well, w]))
  const canShow = data.valid.some((t) => rows.get(t.id)?.length > 1)
  const result = { ...data, canShow }
  if (!canShow || !show) return result
  const value = (w) =>
    kind === 'cal' && w.role === 'zero' && cfg.zeroBackground && cfg.background === 'required'
      ? w.signal - (pa.references.find((r) => r.role === 'zero')?.mean ?? 0)
      : w[key]
  result.groups = data.groups.map((g) => ({
    ...g,
    points: g.points.map((t) => ({
      ...t,
      individual: (rows.get(t.id) || [])
        .map((well) => ({ well, value: value(map.get(well)) }))
        .filter((x) => finite(x.value)),
    })),
  }))
  result.individual = true
  result.extent = result.groups.flatMap((g) => g.points.flatMap((t) => t.individual.map((v) => v.value)))
  return result
}
