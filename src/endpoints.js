import { finite, group, fitCurve } from './math.js'
function match(rows, role, name, tag) {
  const a = rows.filter((r) => r.role === role && (!name || r.name === name))
  if (a.length !== 1) throw Error(a.length ? '请按名称指定' + tag : '缺少' + tag)
  if (a[0].blocked || !finite(a[0].mean)) throw Error(tag + '有无效读数')
  return a[0]
}
function link(r, refs) {
  r.links = [...new Set([...r.links, ...refs.flatMap((ref) => [...ref.active, ...ref.links])])].filter(
    (w) => !r.wells.includes(w),
  )
  if (refs.some((ref) => ref.issues.length) && r.role === 'sample') r.issues.push('关联对照待复核')
}
export function release(rows, measured, cfg, output) {
  for (const r of rows) {
    if (r.blocked || !['baseline', 'maximum', 'sample'].includes(r.role)) continue
    try {
      const tag = r.role === 'sample' ? r.ctrl : r.name
      const low = match(rows, 'baseline', tag, '自发释放对照')
      const high = match(rows, 'maximum', tag, '最大释放对照')
      if (low.name !== high.name) throw Error('自发释放和最大释放须使用相同的匹配名称')
      link(r, [low, high])
      r.ctrl = low.name
      r.baseline = low.mean
      r.maximum = high.mean
      r.denominator = high.mean - low.mean
      if (!(r.denominator > cfg.lowerDenom)) throw Error('最大释放 − 自发释放无效')
      r.value = (100 * (r.mean - r.baseline)) / r.denominator
      r.release = r.value
      if ((r.value < 0 || r.value > 100) && r.role === 'sample') r.issues.push('相对释放率超出 0–100%')
      for (const w of measured)
        if (r.active.includes(w.well)) w.release = ((w.signal - r.baseline) / r.denominator) * 100
    } catch (e) {
      r.blocked = true
      r.issues.push(e.message)
    }
  }
  if (rows.some((r) => r.role === 'sample' && r.blocked))
    output.alerts.push('部分相对释放率无法计算，请核对两类对照和样本本底')
}
export function radical(rows, measured, cfg, output) {
  for (const r of rows) {
    if (r.blocked || !['ctrl', 'sample'].includes(r.role)) continue
    try {
      const ref = r.role === 'ctrl' ? r : match(rows, 'ctrl', r.ctrl, '溶剂参考对照')
      r.reference = ref.mean
      r.ctrl = ref.name
      if (r !== ref) link(r, [ref])
      if (!(r.reference > cfg.lowerDenom)) throw Error('参考对照净信号无效')
      r.fold = r.mean / r.reference
      r.clearance = 100 * (1 - r.fold)
      r.value = r.clearance
      if ((r.value < 0 || r.value > 100) && r.role === 'sample') r.issues.push('清除率超出 0–100%')
      for (const w of measured)
        if (r.active.includes(w.well)) w.clearance = 100 * (1 - w.signal / r.reference)
    } catch (e) {
      r.blocked = true
      r.issues.push(e.message)
    }
  }
  for (const items of group(
    rows.filter((r) => r.role === 'sample' && finite(r.x)),
    (r) => JSON.stringify([r.series, r.ctrl]),
  )) {
    const first = items[0],
      name = first.series || first.ctrl || '样本'
    const all = items
      .filter((r) => finite(r.value) && !r.blocked)
      .map((r) => ({ x: r.x, y: r.value, id: r.id, name: r.name }))
    const selected = all.filter((t) => t.x >= (cfg.fitFrom ?? 0) && t.x <= (cfg.fitTo ?? Infinity))
    const outside = all.filter((t) => !selected.includes(t)).map((t) => ({ ...t, unused: true }))
    const meta = {
      pid: output.id,
      name,
      unit: cfg.unit,
      series: first.series,
      ref: first.ctrl,
      time: first.time,
      run: first.run,
      review: items.some((r) => r.issues.length),
      crossing: null,
    }
    try {
      if (selected.length < 2) throw Error('区间内至少需要两个有效浓度')
      const c = fitCurve(selected, 'linear', { direction: 'up', weight: 'equal' })
      const y = selected.map((p) => p.y)
      if (selected.length === 2) c.warnings.push('仅两个实测点，无剩余自由度')
      const covers = Math.min(...y) <= 50 && Math.max(...y) >= 50
      const valid = covers && !c.warnings.some((t) => /残差较大|反向/.test(t))
      const crossing = valid ? c.inverse(50) : null
      const crossStatus = finite(crossing)
        ? c.warnings.length || meta.review
          ? '待复核'
          : '可估计'
        : !covers
          ? '未覆盖 50% 清除率'
          : '没有可靠交点'
      output.curves.push({ ...meta, ...c, crossing, crossStatus, outside })
    } catch (e) {
      output.curves.push({
        ...meta,
        error: e.message,
        warnings: [e.message],
        data: all,
        crossStatus: '未估计',
      })
      output.alerts.push(name + ' · ' + e.message)
    }
  }
}
