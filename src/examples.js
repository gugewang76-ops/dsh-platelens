import { range, rect, arrangement } from './project.js'

const flag = [false, true]
const seriesKey = (xs) => xs.slice().sort().join(',')
export function infer(p, area, first, second, verification = {}) {
  const { r, c } = rect(p, area)
  const allowed = new Set(range(area, p))
  const example = (entry, label) => {
    if (!String(entry || '').trim()) throw Error('请列出第 ' + label + ' 组的全部技术复孔')
    const wells = range(entry, p)
    if (wells.some((w) => !allowed.has(w))) throw Error('第 ' + label + ' 组含选区以外的孔')
    return wells
  }
  const one = example(first, 1),
    two = example(second, 2)
  if (one.some((w) => two.includes(w))) throw Error('两组示例有重叠孔')
  if (one.length !== two.length) throw Error('技术复孔数不同，请分区设置或单独分配')
  const reps = one.length,
    anchors = { 0: seriesKey(one), 1: seriesKey(two) }
  if (verification.wells?.trim()) {
    const n = Number(verification.n)
    if (!Number.isInteger(n) || n < 3 || n > allowed.size / reps) throw Error('请填写区域内从 3 开始的组序号')
    const wells = example(verification.wells, n)
    if (wells.length !== reps || wells.some((w) => one.includes(w) || two.includes(w)))
      throw Error('请检查核对组的孔数和位置')
    anchors[n - 1] = seriesKey(wells)
  }
  const found = new Map()
  for (const axis of reps === 1 ? ['horizontal'] : ['horizontal', 'vertical']) {
    if ((axis === 'horizontal' ? c.length : r.length) % reps) continue
    for (const split of reps === 1 ? [false] : flag)
      for (const order of ['row', 'col'])
        for (const reverseRows of flag)
          for (const reverseCols of flag)
            for (const snake of flag) {
              const rule = { reps, axis, split, order, reverseRows, reverseCols, snake }
              const { total, ordered } = arrangement(p, { range: area, ...rule })
              const groups = Array.from({ length: total }, () => [])
              for (const w of ordered) groups[w.index].push(w.well)
              const signature = groups.map(seriesKey)
              if (Object.keys(anchors).some((k) => signature[k] !== anchors[k])) continue
              const key = signature.join('|')
              if (found.has(key)) continue
              const type =
                reps === 1
                  ? '单孔'
                  : (axis === 'horizontal' ? '横向' : '纵向') + (split ? '跨区' : '相邻') + reps + ' 孔'
              const row = reverseCols ? '←' : '→',
                col = reverseRows ? '↑' : '↓'
              const label =
                type +
                ' · ' +
                (order === 'row' ? '先行 ' + row + ' ' + col : '先列 ' + col + ' ' + row) +
                (snake ? ' · 蛇形' : ' · 同向')
              found.set(key, { rule, groups, signature, label })
            }
  }
  const matches = [...found.values()]
  if (!matches.length) throw Error('没有匹配的规则。请核对选区、第一组和第二组的所有孔位，或分区填写。')
  const next = matches[0].signature.findIndex((v, i) => matches.some((m) => m.signature[i] !== v))
  return { matches, next, total: matches[0].groups.length }
}
