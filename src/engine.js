import { release, radical } from './endpoints.js'
import { finite, fitCurve, stats, num, fmt, group, geometric, kinetics } from './math.js'
import { assays, convert } from './project.js'
const unique = (arr) => [...new Set(arr)]
const key = (...args) => JSON.stringify(args)
const isBg = (w, cfg) => w.role === 'blank' || (w.role === 'zero' && cfg.zeroBackground !== false)
const review = (p) =>
  p.alerts.some((message) =>
    /质控未通过|无法定量的质控|标准复孔|不稳定|残差较大|反向变化|自由度|背景孔有缺失|零标准有缺失|未分配|不适用/.test(
      message,
    ),
  )
const reason = (row, msg) => {
  if (!row.issues.includes(msg)) row.issues.push(msg)
}
function select(arr, name, kind) {
  const use = name ? arr.filter((a) => a.name === name) : arr
  if (!use.length) throw Error('缺少' + kind + (name ? '「' + name + '」' : ''))
  if (unique(use.map((a) => key(a.name, a.role))).length > 1) throw Error('有多组' + kind + '，请指定名称')
  if (use.some((a) => a.error)) throw Error(kind + '有缺失或无效读数')
  return use
}
function readings(p, cfg) {
  const { channel, background, lowerDenom } = cfg
  const measured = p.wells.map((w) => {
    const a = num(w.raw),
      b = num(w.aux),
      error = w.exclude
        ? '已排除'
        : a === null
          ? '主读数无效'
          : channel !== 'single' && b === null
            ? '第二通道无效'
            : ''
    const rawSignal = error ? null : channel === 'subtract' ? a - b : a
    return { ...w, a, b, error, rawSignal, signal: null, links: [] }
  })
  const backgroundWells = measured.filter((w) => !w.exclude && isBg(w, cfg))
  const active = measured.filter((w) => !w.exclude && !['skip', 'unassigned', 'info'].includes(w.role))
  for (const w of active) {
    if (w.error) continue
    try {
      const self = isBg(w, cfg)
      const refs = background === 'none' || self ? [] : select(backgroundWells, w.bg, '背景')
      w.links = refs.map((r) => r.well)
      w.offset = stats(refs.map((r) => r.rawSignal)).mean ?? 0
      w.net = w.rawSignal - w.offset
      if (channel === 'ratio' && !self) {
        const base = stats(refs.map((r) => r.b)).mean ?? 0
        w.offsetAux = base
        w.netAux = w.b - base
        if (w.netAux <= lowerDenom) throw Error('内参扣背景后无效')
        w.signal = w.net / w.netAux
      } else w.signal = w.net
      if (!finite(w.signal)) throw Error('校正后数值无效')
    } catch (e) {
      w.signal = null
      w.error = e.message
    }
  }
  return measured
}
function aggregate(records, p, cfg, family) {
  const active = records.filter((w) => !['skip', 'unassigned', 'blank', 'zero', 'info'].includes(w.role))
  return group(active, (w) => key(w.role, w.series, w.name, w.x, w.dil, w.bg, w.ctrl, w.lo, w.hi)).map(
    (all, i) => {
      const use = all.filter((w) => !w.exclude),
        s = stats(use.map((w) => w.signal)),
        first = all[0]
      const issues = unique(use.map((w) => w.error).filter(Boolean))
      if (!use.length) issues.push('全部孔已排除')
      const row = {
        id: p.id + '-' + i,
        pid: p.id,
        plate: p.name,
        time: p.time,
        run: p.run,
        role: first.role,
        name: first.name,
        series: first.series,
        dil: first.dil,
        x: first.x,
        bg: first.bg,
        ctrl: first.ctrl,
        lo: first.lo,
        hi: first.hi,
        wells: all.map((r) => r.well),
        active: use.filter((r) => finite(r.signal) && !r.error).map((r) => r.well),
        links: unique(use.flatMap((w) => w.links)),
        raw: stats(use.map((w) => w.a)).mean,
        ...s,
        issues,
        blocked: !!issues.length,
        value: null,
        measurement: null,
        fold: null,
        unit: ['viability', 'radical', 'release'].includes(family) ? '%' : cfg.display || cfg.unit,
      }
      if (cfg.limitCV && s.cv !== null && s.cv > cfg.cv)
        reason(row, 'CV ' + fmt(s.cv, 1) + '% 超过 ' + cfg.cv + '%')
      if (use.some((w) => finite(w.signal) && w.signal < 0)) reason(row, '有负信号')
      if (use.length < all.length) reason(row, '有人工排除')
      if (use.length && s.n !== use.length) reason(row, '部分或全部复孔无有效信号')
      if (use.length && row.role === 'sample' && family === 'viability' && finite(row.x) && row.x === 0)
        reason(row, '零浓度不参与剂量拟合')
      return row
    },
  )
}
export function estimateResponse(data, options = {}) {
  const points = data.filter((p) => finite(p.x) && p.x > 0 && finite(p.y))
  if (points.length < 4) throw Error('需要至少 4 个有效正浓度，显示实测点')
  const curve = fitCurve(points, 'four', { direction: 'down', weight: options.weight })
  const { data: pts, params, warnings, midpoint } = curve
  const minY = Math.min(...pts.map((p) => p.y)),
    maxY = Math.max(...pts.map((p) => p.y))
  const midY = (params.low + params.high) / 2
  const unstable = warnings.some((a) => /不稳定|自由度|残差/.test(a))
  const mid =
    unstable || midpoint < curve.min || midpoint > curve.max || midY < minY || midY > maxY ? null : midpoint
  const crossing = unstable || minY > 50 || maxY < 50 ? null : curve.inverse(50)
  const midStatus = finite(mid)
    ? warnings.length
      ? '待复核'
      : '可估计'
    : unstable
      ? '参数不稳定'
      : '中点未覆盖'
  const crossStatus = finite(crossing)
    ? warnings.length
      ? '待复核'
      : '可估计'
    : unstable
      ? '参数不稳定'
      : minY > 50
        ? '未达到 50% 抑制'
        : maxY < 50
          ? '全部低于 50% 活力'
          : '无有效交点'
  return { ...curve, mid, midY, crossing, midStatus, crossStatus, maxInhibition: 100 - minY }
}
function calibrate(rows, measured, cfg, out) {
  const all = rows.filter((r) => ['std', 'qc', 'sample'].includes(r.role))
  for (const r of all) r.y = r.blocked ? null : r.mean
  if (cfg.competitive) {
    const nsb = rows.filter((r) => r.role === 'nsb'),
      b0 = rows.filter((r) => r.role === 'b0')
    if (nsb.length !== 1 || b0.length !== 1 || [...nsb, ...b0].some((r) => r.blocked))
      throw Error('竞争法需要一组有效 NSB 及一组有效 B₀')
    const denominator = b0[0].mean - nsb[0].mean
    if (!(denominator > cfg.lowerDenom)) throw Error('B₀ − NSB 无效')
    for (const r of all)
      if (!r.blocked) {
        r.y = (100 * (r.mean - nsb[0].mean)) / denominator
        r.links = unique([...r.links, ...nsb[0].active, ...b0[0].active, ...nsb[0].links, ...b0[0].links])
        if (nsb[0].issues.length || b0[0].issues.length) reason(r, 'B₀ 或 NSB 待复核')
      }
  }
  const standards = rows.filter((r) => r.role === 'std')
  if (standards.some((r) => r.blocked))
    throw Error('标准品含无效读数或整组被排除。请核对，整组停用需明确标记为仅记录。')
  const pts = standards.map((r) => ({ x: r.x, y: r.y, id: r.id, name: r.name }))
  const zeros = measured.filter((w) => w.role === 'zero' && !w.exclude)
  if (cfg.zero) {
    if (cfg.competitive) throw Error('B₀ 仅用于归一化，请取消零标准参与拟合')
    if (!zeros.length || zeros.some((w) => w.error)) throw Error('找不到有效零标准')
    if (unique(zeros.map((w) => w.name)).length > 1) throw Error('多个零标准组不可自动合并拟合')
    pts.push({
      x: 0,
      y:
        cfg.background === 'none' || cfg.zeroBackground === false
          ? stats(zeros.map((w) => w.signal)).mean
          : 0,
      id: 'zero',
      name: '零标准',
    })
  }
  const factor = convert(cfg.unit, cfg.display)
  const curve = fitCurve(pts, cfg.model, { ...cfg, direction: cfg.competitive ? 'down' : cfg.direction })
  const l = cfg.lloq ?? curve.min,
    h = cfg.uloq ?? curve.max
  if (l < curve.min || h > curve.max || l >= h) throw Error('定量范围须在当前标准品范围内，且下限小于上限')
  out.curves.push({ ...curve, name: '标准曲线', unit: cfg.unit })
  for (const message of curve.warnings) out.alerts.push(message)
  const unstable = curve.warnings.some((x) => x.includes('不稳定'))
  for (const r of all) {
    if (r.blocked) continue
    r.measurement = curve.inverse(r.y)
    if (r.role === 'std') {
      const point = curve.data.find((q) => q.id === r.id)
      r.bias = point.bias
      r.residual = point.residual
      r.value = point.back
      r.unit = cfg.unit
      if (!finite(point.back)) reason(r, '回算超出标定范围')
      continue
    }
    if (unstable) {
      reason(r, '曲线不稳定，暂停定量')
      r.measurement = null
      r.blocked = true
      continue
    }
    const below = curve.down ? r.y > curve.predict(l) + 1e-10 : r.y < curve.predict(l) - 1e-10
    const above = curve.down ? r.y < curve.predict(h) - 1e-10 : r.y > curve.predict(h) + 1e-10
    if (!finite(r.measurement) || below || above) {
      r.bound = below ? l : h
      r.relation = below ? '<' : '>'
      r.limit = r.bound * r.dil * factor
      r.measurement = null
      r.blocked = true
      reason(
        r,
        below
          ? cfg.lloq !== null
            ? '低于定量下限'
            : '低于标定范围'
          : cfg.uloq !== null
            ? '高于定量上限'
            : '高于标定范围',
      )
    } else r.value = r.measurement * r.dil * factor
    if (r.role === 'qc') {
      if (r.lo === null && r.hi === null) reason(r, '未提供质控范围')
      else if (!finite(r.value) || (r.lo !== null && r.value < r.lo) || (r.hi !== null && r.value > r.hi)) {
        reason(r, '质控未通过')
        out.alerts.push(r.name + ' 质控未通过，整板待复核')
      }
    }
  }
  if (all.some((r) => r.role === 'qc' && r.blocked)) out.alerts.push('存在无法定量的质控品')
  if (cfg.limitCV && standards.some((r) => r.cv > cfg.cv)) out.alerts.push('标准复孔差异大，请复核本板')
  if (
    standards.some((r) => r.issues.some((msg) => /人工排除|CV |关联背景/.test(msg))) ||
    curve.warnings.length
  ) {
    for (const r of rows) if (['sample', 'qc'].includes(r.role)) reason(r, '标定依据待复核')
  }
  if (out.alerts.some((s) => /质控未通过|无法定量的质控/.test(s)))
    for (const r of rows) if (r.role === 'sample') reason(r, '整板质控待复核')
}
function normalize(rows, measured, cfg, family, out) {
  const controls = rows.filter((r) => r.role === 'ctrl'),
    viable = family === 'viability'
  for (const r of rows) {
    if (r.blocked) continue
    if (!viable) r.value = r.mean
    if (!viable && !controls.length && !r.ctrl) continue
    const refs = r.role === 'ctrl' ? [r] : r.ctrl ? controls.filter((c) => c.name === r.ctrl) : controls
    if (refs.length !== 1 || refs[0].blocked || !(refs[0].mean > cfg.lowerDenom)) {
      if (viable) r.blocked = true
      reason(r, refs.length > 1 ? '需匹配参考组' : !refs.length ? '缺少参考组' : '参考信号无效')
      continue
    }
    const ref = refs[0]
    r.reference = ref.mean
    r.ctrl = ref.name
    if (ref !== r) {
      r.links = unique([...r.links, ...ref.active, ...ref.links])
      if (cfg.limitCV && ref.cv > cfg.cv) reason(r, '对照 CV 超限')
      else if (ref.issues.length) reason(r, '关联对照待复核')
    }
    r.fold = r.mean / ref.mean
    if (!viable) continue
    r.value = r.fold * 100
    r.inhibition = 100 - r.value
    for (const w of measured)
      if (r.active.includes(w.well) && finite(w.signal)) {
        w.viability = (w.signal / ref.mean) * 100
        w.inhibition = 100 - w.viability
      }
  }
  if (viable)
    for (const series of group(
      rows.filter((r) => r.role === 'sample' && r.x !== null),
      (r) => key(r.series, r.ctrl),
    )) {
      const first = series[0],
        name = first.series || first.ctrl || '处理组'
      const data = series
        .filter((r) => r.x > 0 && !r.blocked)
        .map((r) => ({ name: r.name, id: r.id, x: r.x, y: r.value }))
      const meta = {
        name,
        pid: out.id,
        series: first.series,
        ref: first.ctrl,
        time: first.time,
        run: first.run,
        unit: cfg.unit,
        data,
        mid: null,
        crossing: null,
      }
      if (!data.length) {
        if (series.some((r) => r.x > 0))
          out.curves.push({
            ...meta,
            error: '正浓度组缺少有效活力',
            midStatus: '未估计',
            crossStatus: '未估计',
            warnings: ['正浓度组缺少有效活力'],
          })
        continue
      }
      try {
        const curve = estimateResponse(data, cfg)
        const review = series.some((r) => r.x > 0 && r.issues.length > 0)
        if (review) {
          if (finite(curve.mid)) curve.midStatus = '待复核'
          if (finite(curve.crossing)) curve.crossStatus = '待复核'
        }
        out.curves.push({ ...meta, ...curve, review })
      } catch (e) {
        out.curves.push({
          ...meta,
          error: e.message,
          midStatus: '未估计',
          crossStatus: '未估计',
          warnings: [e.message],
        })
        out.alerts.push(name + ' · ' + e.message)
      }
    }
}
export function analyzePlate(p, mode, cfg) {
  const family = assays[mode].family,
    measured = readings(p, cfg),
    rows = aggregate(measured, p, cfg, family)
  const out = { id: p.id, plate: p.name, measured, rows, alerts: [], curves: [], references: [] }
  const waiting = measured.filter(
    (w) =>
      w.role === 'unassigned' &&
      ((w.raw !== null && w.raw !== '') || (cfg.channel !== 'single' && w.aux != null)),
  )
  if (waiting.length) out.alerts.push(waiting.length + ' 个有读数的孔尚未分配')
  if (!rows.some((r) => r.role === 'sample')) out.alerts.push('尚未标注样本孔')
  if (
    cfg.zeroBackground !== false &&
    measured.some((w) => w.role === 'zero') &&
    measured.some((w) => w.role === 'blank') &&
    cfg.background !== 'none'
  )
    out.alerts.push('同时存在空白与零标准，请核对每组实际使用的背景名称')
  const roles = new Set(measured.map((w) => w.role))
  if (
    (family !== 'cal' && ['std', 'qc', 'zero', 'b0', 'nsb'].some((r) => roles.has(r))) ||
    (['cal', 'release'].includes(family) && roles.has('ctrl')) ||
    (family !== 'release' && (roles.has('baseline') || roles.has('maximum'))) ||
    (!cfg.competitive && (roles.has('nsb') || roles.has('b0')))
  )
    out.alerts.push('部分孔位角色不适用当前方法，需核对布板')
  if (family === 'cal' && rows.some((r) => r.role === 'std' && r.x === 0))
    out.alerts.push('标为普通标准品的 0 浓度点将直接参与拟合')
  if (family === 'time' && !finite(p.time)) out.alerts.push('当前板未指定时间，不参与时程计算')
  for (const list of group(
    measured.filter((w) => ['blank', 'zero'].includes(w.role)),
    (w) => key(w.role, w.name),
  )) {
    const first = list[0],
      use = list.filter((w) => !w.exclude),
      s = stats(use.map((w) => w.signal))
    const name = first.role === 'blank' ? '背景孔' : '零标准'
    const issues = []
    if (!use.length) issues.push('本组已全部排除')
    else if (use.some((w) => w.error)) issues.push('有缺失或无效读数')
    if (use.length && use.length !== list.length) issues.push('有人工排除')
    if (cfg.limitCV && finite(s.cv) && s.cv > cfg.cv) issues.push('信号 CV 超限')
    if (issues.length) out.alerts.push(name + issues.join(' · ') + '（' + first.name + '）')
    out.references.push({
      name: first.name,
      role: first.role,
      wells: list.map((w) => w.well),
      active: use.filter((w) => finite(w.signal) && !w.error).map((w) => w.well),
      ...s,
      aux: stats(use.map((w) => w.b)).mean,
      issues,
    })
  }
  const weak = new Set(out.references.filter((r) => r.issues.length).flatMap((r) => r.wells))
  if (weak.size) for (const r of rows) if (r.links.some((well) => weak.has(well))) reason(r, '关联背景待复核')
  try {
    if (family === 'cal') calibrate(rows, measured, cfg, out)
    else if (family === 'release') release(rows, measured, cfg, out)
    else if (family === 'radical') radical(rows, measured, cfg, out)
    else normalize(rows, measured, cfg, family, out)
  } catch (e) {
    out.alerts.push(e.message)
    for (const r of rows)
      if (['qc', 'sample'].includes(r.role)) {
        r.blocked = true
        r.value = null
        reason(r, '分析规则待核对')
      }
  }
  for (const row of rows) {
    if (!finite(row.fold)) row.fold = null
    if (!finite(row.value)) {
      if (row.value != null) {
        row.blocked = true
        reason(row, '结果超出数值范围')
      }
      row.value = null
    }
    row.status = row.issues.join(' · ') || '正常'
    if (!finite(row.value) && !row.issues.length && row.role === 'sample') {
      row.status = '无有效值'
      row.blocked = true
      reason(row, row.status)
    }
  }
  return out
}
export function displayValue(row, d = 4) {
  return row.relation ? row.relation + fmt(row.limit, d) : fmt(row.value, d)
}
export function analyze(doc) {
  const { mode, cfg } = doc,
    family = assays[mode].family
  const plates = doc.plates.map((p) => analyzePlate(p, mode, cfg)),
    rows = plates.flatMap((p) => p.rows)
  const samples = rows.filter((r) => r.role === 'sample')
  const curves = plates.flatMap((p) => p.curves)
  const timelines = []
  const outside = (time) =>
    family === 'time' && (time < (cfg.windowFrom ?? -Infinity) || time > (cfg.windowTo ?? Infinity))
  const timed = rows.filter((r) => r.role === 'sample' && finite(r.time))
  for (const run of group(timed, (r) => r.run)) {
    const ticks = unique(
      doc.plates.filter((p) => p.run === run[0].run && finite(p.time) && !outside(p.time)).map((p) => p.time),
    )
    for (const list of group(run, (r) => key(r.series, r.name, r.x, r.dil, r.ctrl))) {
      const a = list[0],
        pts = list
          .map((r) => ({ id: r.id, x: r.time, y: r.value, pid: r.pid, unused: outside(r.time) }))
          .sort((a, b) => a.x - b.x)
      const selected = pts.filter((t) => !t.unused)
      const meta = {
        name: a.name,
        series: a.series,
        run: a.run,
        unit: a.unit,
        x: a.x,
        dil: a.dil,
        ref: a.ctrl,
        pts,
        review: list.some((r) => !outside(r.time) && r.issues.length > 0),
      }
      try {
        if (ticks.length !== selected.length) throw Error('该组时间点缺失或重复')
        timelines.push({ ...meta, ...kinetics(selected) })
      } catch (e) {
        timelines.push({ ...meta, error: e.message })
      }
    }
  }
  const pooled = [],
    combined = [],
    dilutions = []
  const flagged = new Set(plates.filter(review).map((p) => p.id))
  if (family === 'cal') {
    for (const list of group(samples, (r) => key(r.pid, r.series, r.name, r.x))) {
      if (unique(list.map((r) => r.dil)).length <= 1) continue
      const first = list[0],
        valid = list.filter((r) => finite(r.value) && !r.blocked)
      const mean = stats(valid.map((r) => r.value)).mean
      const spread =
        valid.length === list.length && mean > 0
          ? (100 * (Math.max(...valid.map((r) => r.value)) - Math.min(...valid.map((r) => r.value)))) / mean
          : null
      dilutions.push({
        name: first.name,
        series: first.series,
        unit: first.unit,
        pid: first.pid,
        rows: list,
        spread,
        review:
          valid.length !== list.length || list.some((r) => r.issues.length > 0) || flagged.has(first.pid),
      })
    }
  }
  const expected = (time) => unique(doc.plates.filter((p) => p.time === time).map((p) => p.run))
  const complete = (rows, runs) =>
    rows.length >= 2 &&
    runs.length === rows.length &&
    runs.every(Boolean) &&
    expected(rows[0].time).every((v) => runs.includes(v))

  if (cfg.independent) {
    for (const rows of group(samples, (r) => key(r.series, r.name, r.x, r.dil, r.ctrl, r.time))) {
      const a = rows[0],
        runs = unique(rows.map((r) => r.run))
      const ok =
        complete(rows, runs) && rows.every((r) => finite(r.value) && !r.issues.length && !flagged.has(r.pid))
      pooled.push({
        name: a.name,
        series: a.series,
        x: a.x,
        dil: a.dil,
        time: a.time,
        unit: a.unit,
        runs,
        contributors: rows.map((r) => ({ id: r.id, pid: r.pid, run: r.run, value: r.value })),
        n: rows.length,
        valid: ok,
        ...(ok ? stats(rows.map((r) => r.value)) : {}),
      })
    }
    if (family === 'viability')
      for (const list of group(curves, (c) => key(c.time, c.series, c.ref))) {
        const a = list[0],
          runs = unique(list.map((r) => r.run))
        const ok =
          complete(list, runs) && list.every((c) => !c.review && !c.warnings.length && !flagged.has(c.pid))
        combined.push({
          name: a.name,
          ref: a.ref,
          runs,
          time: a.time,
          unit: a.unit,
          n: list.length,
          contributors: list.map((c) => ({ pid: c.pid, run: c.run, mid: c.mid, crossing: c.crossing })),
          mid: ok ? geometric(list.map((c) => c.mid)) : null,
          crossing: ok ? geometric(list.map((c) => c.crossing)) : null,
        })
      }
  }
  return { family, plates, rows, curves, samples, timelines, pooled, combined, dilutions }
}
