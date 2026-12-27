import { num, finite } from './math.js'
export const unitNames = { h: '小时 h', min: '分钟 min', s: '秒 s', d: '天 d' }
const units = { d: 86400, h: 3600, min: 60, s: 1 }
export function timeUnit(text) {
  const tag = String(text ?? '')
    .trim()
    .toLowerCase()
  if (/^(?:d|days?|天|日)$/.test(tag)) return 'd'
  if (/^(?:h|hrs?|hours?|小时|时)$/.test(tag)) return 'h'
  if (/^(?:min(?:ute)?s?|分钟|分)$/.test(tag)) return 'min'
  if (/^(?:s|secs?|seconds?|秒)$/.test(tag)) return 's'
  return ''
}
export function timeHeading(text) {
  const label = String(text ?? '').trim()
  const match = label.match(
    /^(?:(?:elapsed|kinetic|read)\s*)?(?:time(?:\s*point)?|时间(?:点)?|时刻|经过时间|相对时间|用时)\s*([ _/(\[（]*)([^()（）\[\]]*)[)\]）]?$/i,
  )
  if (match) {
    const extra = match[2].trim(),
      unit = timeUnit(extra)
    if (!extra || unit || /^hh:mm:ss$/i.test(extra)) return { unit, clock: /^hh:mm:ss$/i.test(extra) }
  }
  if (/^(hours?|minutes?|seconds?|days?)$/i.test(label)) return { unit: timeUnit(label) }
  return null
}
export function instant(value, heading = {}) {
  const s = String(value ?? '').trim()
  if (!s) return null
  const c = s.match(/^(\d+):([0-5]\d):([0-5]\d(?:\.\d+)?)$/)
  if (c) return { value: Number(c[1]) * 3600 + Number(c[2]) * 60 + Number(c[3]), unit: 's' }
  const parts = s.match(/^(T\s*=?\s*)?([+-]?(?:\d+\.?\d*|\.\d+))\s*([a-z]+|小时|分钟|时|分|秒|天|日)?$/i)
  if (!parts) return null
  const unit = parts[3] ? timeUnit(parts[3]) : heading.unit || ''
  const n = num(parts[2])
  if (n === null || (parts[3] && !unit) || (heading.clock && !parts[3])) return null
  return { value: n, unit, prefix: !!parts[1] }
}
export function timeColumns(row) {
  // A bare numeric heading could be a wavelength or an instrument channel.
  const cols = new Map()
  row.forEach((c, i) => {
    const info = instant(c)
    if (info && (info.unit || info.prefix)) cols.set(i, info)
  })
  if (cols.size < 2) return new Map()
  return cols
}
export function setInstant(block, raw, heading = {}) {
  const info = instant(raw, heading)
  block.p.time = info?.value ?? null
  block.timeUnit = info?.unit || ''
  block.timeLiteral = String(raw).trim().slice(0, 45)
  block.unknownTime = !info
}
export function chooseUnit(blocks) {
  const named = new Set(blocks.map((b) => b.timeUnit).filter(Boolean))
  return named.size === 1 ? [...named][0] : 'h'
}
export function convertTime(value, from, to) {
  if (!finite(value) || !from || from === to) return value
  const a = timeUnit(from),
    b = timeUnit(to)
  if (!a || !b) throw Error('时间单位无法换算，请将项目时间单位改为 d、h、min 或 s 后再追加')
  const v = (value * units[a]) / units[b]
  if (!finite(v)) throw Error('时间超出可识别范围')
  return Number(v.toPrecision(14))
}

export function moveClock(plates, form, id, current, unit, mode = 'convert') {
  const change = (v) => {
    if (v == null || !String(v).trim()) return null
    const value = num(v)
    if (value === null) throw Error('请先检查已填写的时间点和分析起止时间')
    return mode === 'label' ? value : convertTime(value, form.timeUnit, unit)
  }
  if (!Object.hasOwn(unitNames, unit) || !['convert', 'label'].includes(mode)) throw Error('请核对时间单位')
  const next = plates.map((q) => ({ ...q, time: change(q.id === id ? current : q.time) }))
  return {
    plates: next,
    settings: { timeUnit: unit, windowFrom: change(form.windowFrom), windowTo: change(form.windowTo) },
    time: next.find((q) => q.id === id)?.time ?? '',
  }
}
