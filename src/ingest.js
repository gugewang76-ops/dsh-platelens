import { lessonMode } from './lesson.js'
import { demo } from './demo.js'
export { blankLayout } from './lesson.js'
import { chooseUnit, convertTime } from './timing.js'
import { findBlocks, combine, layoutCandidate, mapFromSheet } from './read.js'
import { plate, project, shapes, validateConfig, text, assign } from './project.js'
import { num, finite } from './math.js'
export function parseSheets(metas) {
  const errors = [],
    blocks = [],
    maps = []
  for (const meta of metas) {
    let found
    const layout = layoutCandidate(meta)
    if (layout) maps.push(meta)
    try {
      found = findBlocks(meta)
    } catch (e) {
      errors.push(meta.file + ' / ' + meta.sheet + ' · ' + e.message)
      continue
    }
    blocks.push(...found.map((b) => ({ ...b, origin: meta })))
    if (blocks.length > 128) throw Error('识别到超过 128 个区域，请分次导入')
  }
  if (!metas.length) errors.push('没有可用工作表')
  const modes = new Set(blocks.map(lessonMode))
  return {
    metas,
    errors,
    blocks,
    maps,
    timeUnit: chooseUnit(blocks),
    lesson: modes.size === 1 ? [...modes][0] : null,
  }
}
export function summary(b) {
  const w = b.p.wells
  const n = w.filter((q) => finite(q.raw)).length,
    missing = w.filter((q) => q.raw == null).length
  const notes = []
  if (b.manualColumns) notes.push('按指定列识别，请预览孔位和原始坐标')
  if (b.derived) notes.push('标题中有已计算或已校正的标记，注意重复扣减')
  if (b.formulas) notes.push('本表有 ' + b.formulas + ' 个公式，只读取已保存的缓存值')
  if (b.unknownTime) notes.push('时间无法识别，请手动填写')
  if (n + missing < w.length)
    notes.push(
      '无效值 ' +
        w
          .filter((q) => q.raw != null && !finite(q.raw))
          .slice(0, 6)
          .map((q) => q.well + ' ' + q.raw)
          .join('，'),
    )
  if (b.type === 'long' && w.some((q) => q.role !== 'unassigned'))
    notes.push('已读入角色或名称，需核对复孔和倍数')
  if (b.type === 'transpose') notes.push('已转置为标准孔位方向')
  if (!Object.values(shapes).some(([r, c]) => r === b.p.rows && c === b.p.cols))
    notes.push('识别为局部区域，请核对起始位置和板型')
  return { n, missing, invalid: w.length - missing - n, aux: w.filter((q) => q.aux != null).length, notes }
}
export function selectBlock(block, unit) {
  const chosen = typeof unit === 'string' ? unit : block.timeUnit || ''
  return {
    enabled: false,
    second: '',
    time: convertTime(block.p.time, block.timeUnit, chosen) ?? '',
    timeUnit: chosen,
    run: block.p.run,
    name: block.p.name,
    shape: '',
    mapMeta: null,
  }
}
export function pairByChannel(blocks, choices, primary, reference) {
  if (!primary || !reference || primary === reference) throw Error('请选择两个不同的通道')
  const positions = (label) => blocks.flatMap((b, i) => (b.channelLabel === label ? [i] : []))
  const main = positions(primary),
    refs = positions(reference)
  if (!main.length || main.length !== refs.length) throw Error('两个通道的区域数量不一致，请逐项配对')
  const key = (i) => {
    const b = blocks[i],
      c = choices[i]
    if (b.unknownTime && String(c.time).trim() === '') throw Error('存在未识别的时间，无法批量配对')
    const t = String(c.time).trim() === '' ? null : num(c.time)
    if (t === null && String(c.time).trim() !== '') throw Error('请先检查时间格式')
    const dims = reshape(b, c.shape).p
    return JSON.stringify([b.sourcePlate || '', c.run, convertTime(t, c.timeUnit, 'h'), dims.rows, dims.cols])
  }
  const linked = choices.map((c) => ({ ...c, enabled: false, second: '' }))
  const used = new Set(),
    matches = new Map()
  for (const j of refs) {
    const k = key(j)
    matches.set(k, matches.has(k) ? null : j)
  }
  for (const i of main) {
    const j = matches.get(key(i))
    if (j == null || used.has(j)) throw Error('板号、实验编号、时间和板型未能唯一匹配，请逐项配对')
    if (blocks[i].p.wells.some((w) => w.aux != null)) throw Error('主读数已包含参考列，请逐项核对')
    used.add(j)
    linked[i].enabled = true
    linked[i].second = String(j)
  }
  return linked
}
export function reshape(b, shape) {
  if (!shape) return b
  if (!Object.hasOwn(shapes, shape) || b.type !== 'long') throw Error('只有孔位长表可直接调整规格')
  const org = b.p,
    updated = plate(org.id, ...shapes[shape])
  const wells = new Map(org.wells.map((w) => [w.well, w]))
  for (const w of org.wells)
    if (w.src && !updated.wells.some((f) => f.well === w.well))
      throw Error('孔位 ' + w.well + ' 超出所选规格')
  return {
    ...b,
    p: {
      ...org,
      rows: updated.rows,
      cols: updated.cols,
      wells: updated.wells.map((w) => wells.get(w.well) || w),
    },
  }
}
export function materialize(doc, blocks, choices, mode, channel, title, background, append = false) {
  const entries = choices.flatMap((entry, index) => (entry.enabled ? [index] : []))
  const used = new Set(entries),
    pairs = new Set()
  if (!entries.length) throw Error('请至少勾选一个主读数区域')
  const practice = entries.filter((i) => lessonMode(blocks[i]))
  if (
    practice.length &&
    (append || practice.length !== entries.length || practice.some((i) => lessonMode(blocks[i]) !== mode))
  )
    throw Error('请将同一类型的模拟练习单独导入，不能混入实际项目')
  if (mode === 'dual' && channel !== 'ratio') throw Error('双荧光素酶需要主通道和内参配对')
  if (append && (doc.demo || doc.mode !== mode)) throw Error('只能追加到同类型的非演示项目')
  const ids = new Set(append ? doc.plates.map((p) => p.id) : [])
  const unit = append
    ? doc.cfg.timeUnit
    : chooseUnit(entries.map((i) => ({ timeUnit: choices[i].timeUnit || blocks[i].timeUnit })))
  const fresh = entries.map((index, i) => {
    const spec = choices[index]
    const primary = reshape(blocks[index], spec.shape),
      other = spec.second !== '' && channel !== 'single' ? +spec.second : null
    if (other !== null) {
      if (used.has(other) || pairs.has(other) || !blocks[other])
        throw Error('参考读数须与主读数分开，每个区域只能使用一次')
      if (lessonMode(primary) !== lessonMode(blocks[other])) throw Error('模拟练习和其他读数不能配对')
      pairs.add(other)
    }
    if (!primary.p.wells.some((w) => finite(w.raw))) throw Error('未找到有效的主通道数字')
    let prefix = i
    while (ids.has('P' + (prefix + 1))) prefix++
    const reference =
      other !== null
        ? reshape(blocks[other], spec.shape && blocks[other].type === 'long' ? spec.shape : '')
        : null
    let p = combine(primary, reference, prefix)
    ids.add(p.id)
    if (channel !== 'single' && !p.wells.some((w) => finite(w.aux)))
      throw Error('请为「' + p.name + '」选择有读数的参考通道或内参')
    if (reference) {
      const conflict = p.wells.find((w, k) => {
        const v = reference.p.wells[k]
        return w.name && v.name && (w.name !== v.name || w.role !== v.role || w.x !== v.x)
      })
      if (conflict) throw Error('两通道在 ' + conflict.well + ' 的布板标注不一致')
    }
    if (spec.mapMeta) {
      const edits = mapFromSheet(spec.mapMeta, p, primary.sourcePlate)
      p = assign(p, edits)
      p.source += ' · 布板 ' + text(spec.mapMeta.file) + ' / ' + text(spec.mapMeta.sheet)
    }
    p.name = text(spec.name, 120) || '孔板 ' + p.id
    p.run = text(spec.run)
    p.time = String(spec.time).trim()
      ? convertTime(num(spec.time), spec.timeUnit || primary.timeUnit, unit)
      : null
    if (String(spec.time).trim() && !finite(p.time)) throw Error('请用统一单位填写数值时间')
    if (
      reference &&
      p.time != null &&
      reference.p.time != null &&
      convertTime(reference.p.time, reference.timeUnit || spec.timeUnit, unit) !== p.time
    )
      throw Error('调整后的时间与参考通道不一致，请核对')
    return p
  })
  if (ids.size > 128) throw Error('每个项目至多 128 块板')
  const next = append
    ? { ...doc, plates: [...doc.plates, ...fresh], confirmed: false }
    : project(mode, fresh, text(title, 120), !!practice.length)
  if (!append)
    next.cfg = validateConfig(mode, {
      ...(practice.length ? demo(mode).cfg : next.cfg),
      channel,
      background,
      timeUnit: unit,
    })
  next.audit = [
    ...next.audit,
    new Date().toISOString() +
      ' 导入 ' +
      fresh.length +
      ' 块板。' +
      fresh
        .map((p) => p.id + ' ' + p.source)
        .join(' · ')
        .slice(0, 300),
  ].slice(-500)
  return next
}
