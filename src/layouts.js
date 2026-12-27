import { fields, assign, emptyMap } from './project.js'

export const peers = (plates, p) =>
  plates.filter((q) => q.id !== p.id && q.rows === p.rows && q.cols === p.cols)

export function targetsFor(plates, p, filters) {
  const list = peers(plates, p)
  if (filters === 'run') return list.filter((q) => q.run && q.run === p.run)
  if (filters === 'time') return list.filter((q) => q.time != null && q.time === p.time)
  return filters === 'all' ? list : []
}

// Limit a bulk dilution change to the dilution field on every target.
export function changesFor(target, edits, dilution = false) {
  const lookup = new Map(target.wells.map((w) => [w.well, w]))
  const changes = edits.map((e) => {
    const prior = lookup.get(e.well)
    if (!prior) throw Error(target.id + ' · ' + e.well + ' 不在目标板')
    if (dilution && !['qc', 'sample'].includes(prior.role))
      throw Error(target.id + ' · ' + e.well + ' 不是样本或质控孔，未修改任何板')
    return { well: e.well, ...fields(dilution ? { ...prior, dil: e.dil } : e) }
  })
  const modified = changes.filter((e) => Object.keys(emptyMap).some((k) => lookup.get(e.well)[k] !== e[k]))
  return {
    changes,
    modified,
    overwrites: modified.filter((e) => !['unassigned', 'skip'].includes(lookup.get(e.well).role)).length,
  }
}

export function editBoards(plates, p, edits, targets = [p.id], dilution = false) {
  const ids = new Set(targets)
  if (
    !targets.length ||
    ids.size !== targets.length ||
    plates.filter((q) => ids.has(q.id)).length !== ids.size
  )
    throw Error('请选择有效的目标板')
  return plates.map((q) => {
    if (!ids.has(q.id)) return q
    if (q.rows !== p.rows || q.cols !== p.cols) throw Error('目标板 ' + q.id + ' 的规格与当前板不同')
    const { changes, modified } = changesFor(q, edits, dilution)
    if (new Set(changes.map((w) => w.well)).size !== changes.length) throw Error('布板中有重复孔位')
    return modified.length ? assign(q, modified) : q
  })
}
