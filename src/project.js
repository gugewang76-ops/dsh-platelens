import { num, finite, methods, weights } from './math.js'
export const assays = {
  bca: {
    title: 'BCA 蛋白定量',
    short: 'BCA',
    family: 'cal',
    unit: 'µg/mL',
    model: 'linear',
    desc: '复孔、标曲、稀释换算',
    icon: 'FlaskConical',
  },
  elisa: {
    title: 'ELISA 定量',
    short: 'ELISA',
    family: 'cal',
    unit: 'pg/mL',
    model: 'four',
    desc: '4PL / 5PL、竞争法与质控',
    icon: 'Spline',
  },
  cck: {
    title: 'CCK-8 细胞活力',
    short: 'CCK-8',
    family: 'viability',
    unit: 'µM',
    model: 'four',
    desc: '活力、抑制率与 IC₅₀',
    icon: 'ChartSpline',
  },
  bradford: {
    title: 'Bradford 蛋白定量',
    short: 'Bradford',
    family: 'cal',
    unit: 'µg/mL',
    model: 'quadratic',
    desc: '实测标曲与范围检查',
    icon: 'Pipette',
  },
  mtt: {
    title: 'MTT 相对活力',
    short: 'MTT',
    family: 'viability',
    unit: 'µM',
    model: 'four',
    desc: '参考校正与剂量响应',
    icon: 'Activity',
  },
  dual: {
    title: '双荧光素酶',
    short: '双荧光素酶',
    family: 'signal',
    unit: '比值',
    desc: '按孔配对与内参归一化',
    icon: 'Dna',
  },
  rfu: {
    title: '荧光读数',
    short: '荧光',
    family: 'signal',
    unit: 'RFU',
    desc: '净荧光与对照倍数',
    icon: 'Sparkles',
  },
  rlu: {
    title: '化学发光',
    short: '发光',
    family: 'signal',
    unit: 'RLU',
    desc: '净发光与对照倍数',
    icon: 'Sun',
  },
  od: {
    title: '吸光度与双波长',
    short: '吸光度',
    family: 'signal',
    unit: 'OD',
    desc: '差值、比值与复孔',
    icon: 'Waves',
  },
  time: {
    title: '时间序列',
    short: '时间序列',
    family: 'time',
    unit: 'RFU',
    desc: '轨迹、斜率、梯形面积',
    icon: 'Timer',
  },
  dpph: {
    title: 'DPPH 自由基清除率',
    short: 'DPPH',
    family: 'radical',
    unit: 'µg/mL',
    model: 'linear',
    desc: '样本本底与 50% 清除浓度',
    icon: 'Sun',
  },
  ldh: {
    title: 'LDH 相对释放率',
    short: 'LDH',
    family: 'release',
    unit: '%',
    desc: '自发释放和最大释放对照',
    icon: 'Activity',
  },
}
export const roles = {
  unassigned: '待分配',
  blank: '背景孔',
  zero: '零标准',
  std: '标准品',
  sample: '样本',
  ctrl: '参考对照',
  baseline: '自发释放',
  maximum: '最大释放',
  qc: '质控品',
  b0: '最大结合 B₀',
  nsb: '非特异 NSB',
  info: '仅记录',
  skip: '未使用',
}
export const validRoles = (mode) =>
  Object.fromEntries(
    Object.entries(roles).filter(([k]) =>
      ['baseline', 'maximum'].includes(k)
        ? mode === 'ldh'
        : ['b0', 'nsb'].includes(k)
          ? mode === 'elisa'
          : ['std', 'zero', 'qc'].includes(k)
            ? assays[mode].family === 'cal'
            : k !== 'ctrl' || !['cal', 'release'].includes(assays[mode].family),
    ),
  )
export const shapes = { 6: [2, 3], 12: [3, 4], 24: [4, 6], 48: [6, 8], 96: [8, 12], 384: [16, 24] }
export const letters = 'ABCDEFGHIJKLMNOP'
export const positions = (rows, cols) =>
  Array.from({ length: rows * cols }, (_, i) => letters[Math.floor(i / cols)] + ((i % cols) + 1))
export const loc = (a) => [letters.indexOf(a[0]), Number(a.slice(1)) - 1]
export const label = (r, c) => letters[r] + (c + 1)
export const id = (plate, well) => plate.id + '/' + well
export const emptyMap = {
  role: 'unassigned',
  name: '',
  series: '',
  x: null,
  dil: 1,
  bg: '',
  ctrl: '',
  lo: null,
  hi: null,
}
export function settings(mode) {
  const a = assays[mode]
  return {
    model: a.model || 'linear',
    unit: a.unit,
    display: '',
    channel: mode === 'dual' ? 'ratio' : 'single',
    background: 'required',
    origin: false,
    zero: false,
    zeroBackground: true,
    weight: 'equal',
    direction: a.family === 'viability' ? 'down' : 'up',
    cv: 15,
    lloq: null,
    uloq: null,
    fitFrom: null,
    fitTo: null,
    windowFrom: null,
    windowTo: null,
    timeUnit: 'h',
    kit: '',
    manual: '',
    reporter: '',
    competitive: false,
    limitCV: true,
    lowerDenom: 0,
    independent: false,
  }
}
export function plate(id, rows = 8, cols = 12) {
  return {
    id,
    name: '孔板 ' + id,
    run: '',
    time: null,
    source: '',
    rows,
    cols,
    wells: positions(rows, cols).map((well) => ({
      well,
      raw: null,
      aux: null,
      src: '',
      auxSrc: '',
      exclude: '',
      ...emptyMap,
    })),
  }
}
export function project(mode, plates, title = '', demo = false) {
  if (!Object.hasOwn(assays, mode)) throw Error('未知的分析类型')
  return {
    format: 'platelens/1',
    title: title || assays[mode].title,
    mode,
    demo,
    cfg: settings(mode),
    plates,
    audit: [],
    confirmed: false,
  }
}
export const text = (v, n = 80) =>
  String(v ?? '')
    .trim()
    .slice(0, n)
export const split = (str) =>
  String(str || '')
    .trim()
    .split(/[,\s，;；、]+/)
    .filter(Boolean)
export function numbers(str) {
  const a = split(str).map(num)
  if (!a.length || a.includes(null)) throw Error('请按实际顺序输入数值，以空格或逗号分隔')
  return a
}
export function range(s, p) {
  const list = new Set()
  for (const b of split(s.toUpperCase())) {
    const m = b.match(/^([A-P])0*([1-9]\d?)(?:[:：~-]([A-P])0*([1-9]\d?))?$/)
    if (!m) throw Error('孔位范围无法识别：' + b + '，例如 A1:B2 或 A1,A3')
    const [i, j] = loc(m[1] + m[2]),
      [k, l] = m[3] ? loc(m[3] + m[4]) : [i, j]
    if (Math.max(i, k) >= p.rows || Math.max(j, l) >= p.cols) throw Error(b + ' 超出孔板')
    for (let r = Math.min(i, k); r <= Math.max(i, k); r++)
      for (let c = Math.min(j, l); c <= Math.max(j, l); c++) list.add(label(r, c))
  }
  if (!list.size) throw Error('请先选中孔或输入范围')
  return [...list]
}
function positive(v, label) {
  const n = num(v)
  if (!(n > 0)) throw Error(label + '需为正数')
  return n
}
function optional(v, label) {
  if (v == null || v === '') return null
  const n = num(v)
  if (n === null) throw Error('请核对' + label)
  return n
}
export function fields(data) {
  const m = { ...emptyMap }
  for (const k of ['role', 'series', 'name', 'ctrl', 'bg']) m[k] = text(data[k] ?? m[k])
  if (!Object.hasOwn(roles, m.role)) throw Error('无法识别孔位类型')
  m.dil = positive(data.dil ?? 1, '稀释倍数')
  for (const k of ['x', 'lo', 'hi']) m[k] = optional(data[k], k === 'x' ? '浓度' : '质控范围')
  if (m.x < 0) throw Error('浓度不得为负')
  if (m.role === 'std' && m.x === null) throw Error('请填写标准浓度')
  if (m.role === 'zero') m.x = 0
  if (m.role === 'qc' && m.lo !== null && m.hi !== null && m.lo > m.hi) throw Error('请核对质控上下限')
  if (!['skip', 'unassigned'].includes(m.role) && !m.name)
    m.name = m.role === 'std' ? 'STD ' + m.x : roles[m.role]
  return m
}
export function assign(p, changes) {
  const known = new Set(p.wells.map((w) => w.well))
  const edits = new Map()
  for (const { well, ...edit } of changes) {
    if (!known.has(well)) throw Error('孔位 ' + well + ' 不在此板')
    if (edits.has(well)) throw Error('孔位 ' + well + ' 重复分配')
    edits.set(well, fields(edit))
  }
  return { ...p, wells: p.wells.map((w) => (edits.has(w.well) ? { ...w, ...edits.get(w.well) } : w)) }
}
export function rect(p, s) {
  const v = range(s, p).map(loc),
    r = [...new Set(v.map((z) => z[0]))].sort((a, b) => a - b),
    c = [...new Set(v.map((z) => z[1]))].sort((a, b) => a - b)
  if (
    v.length !== r.length * c.length ||
    r.at(-1) - r[0] + 1 !== r.length ||
    c.at(-1) - c[0] + 1 !== c.length
  )
    throw Error('连续填充需选择矩形区域')
  return { r, c }
}
// Pairing and traversal are separate choices, including non-adjacent split blocks.
export function arrangement(p, spec) {
  const { r, c } = rect(p, spec.range)
  if (spec.reverseRows) r.reverse()
  if (spec.reverseCols) c.reverse()
  const byColumn = spec.order === 'col',
    vertical = spec.axis === 'vertical',
    reps = Number(spec.reps ?? 1)
  const rr = vertical ? reps : 1,
    cc = vertical ? 1 : reps
  if (spec.start != null && (!Number.isSafeInteger(+spec.start) || +spec.start < 0 || +spec.start > 99999))
    throw Error('起始编号须为 0 到 99999 的整数')
  if (!Number.isInteger(reps) || reps < 1 || r.length % rr || c.length % cc)
    throw Error('复孔数量与选区不符，检查方向或调整范围')
  const nr = r.length / rr,
    nc = c.length / cc,
    total = nr * nc
  const ordered = []
  for (let i = 0; i < nr; i++)
    for (let j = 0; j < nc; j++) {
      const index = byColumn
        ? j * nr + (spec.snake && j % 2 ? nr - 1 - i : i)
        : i * nc + (spec.snake && i % 2 ? nc - 1 - j : j)
      for (let a = 0; a < rr; a++)
        for (let b = 0; b < cc; b++) {
          const row = r[spec.split ? i + a * nr : i * rr + a],
            col = c[spec.split ? j + b * nc : j * cc + b]
          ordered.push({ well: label(row, col), index })
        }
    }
  return { total, ordered }
}
export function fill(p, spec) {
  const { total, ordered } = arrangement(p, spec)
  const names = Array.isArray(spec.names)
    ? spec.names
    : String(spec.names || '')
        .split(/[\n,，;；、\t]/)
        .map((s) => s.trim())
        .filter(Boolean)
  if (names.length && names.length !== total)
    throw Error('这片区域需要 ' + total + ' 个名称，当前有 ' + names.length + ' 个')
  const xs = spec.xs?.length ? (Array.isArray(spec.xs) ? spec.xs.map(num) : numbers(spec.xs)) : []
  if ((xs.length || spec.role === 'std') && (xs.length !== total || xs.some((x) => x === null || x < 0)))
    throw Error('请按顺序给出 ' + total + ' 个非负浓度')
  const edits = []
  for (const { well, index } of ordered) {
    const x = xs[index] ?? null
    const role = spec.role === 'std' && x === 0 && spec.makeZero ? 'zero' : spec.role || 'sample'
    const name =
      names[index] ||
      (role === 'std'
        ? 'STD ' + x
        : role === 'zero'
          ? '零标准'
          : (spec.prefix || 'S') +
            String(index + (spec.start == null ? 1 : Number(spec.start))).padStart(2, '0'))
    edits.push({ well, ...fields({ ...spec, name, x, role }) })
  }
  return edits
}
export const layout = (p) => p.wells.map((w) => ({ well: w.well, ...fields(w) }))
export function validateConfig(mode, input = {}) {
  if (!Object.hasOwn(assays, mode) || typeof input !== 'object' || input === null)
    throw Error('项目类型或参数无效')
  const cfg = settings(mode)
  for (const [k, v] of Object.entries(input)) {
    if (!Object.hasOwn(cfg, k)) throw Error('未知设置 ' + k)
    if (['windowFrom', 'windowTo'].includes(k)) {
      cfg[k] = optional(v, '时间窗口')
      continue
    }
    if (['cv', 'lloq', 'uloq', 'fitFrom', 'fitTo', 'lowerDenom'].includes(k)) {
      cfg[k] = optional(v, k)
      if (cfg[k] < 0 || (['cv', 'lowerDenom'].includes(k) && cfg[k] === null))
        throw Error('检查阈值不能为负或缺失')
      continue
    }
    if (typeof cfg[k] !== typeof v) throw Error('请核对参数 ' + k)
    cfg[k] = typeof v === 'string' ? text(v, k === 'manual' ? 12000 : 120) : v
  }
  if (
    !Object.hasOwn(methods, cfg.model) ||
    !Object.hasOwn(weights, cfg.weight) ||
    !['up', 'down', 'auto'].includes(cfg.direction) ||
    !['single', 'subtract', 'ratio'].includes(cfg.channel) ||
    !['required', 'none'].includes(cfg.background)
  )
    throw Error('校正方式或拟合设置不正确')
  if (cfg.lloq !== null && cfg.uloq !== null && cfg.uloq <= cfg.lloq) throw Error('定量上限应大于下限')
  if (cfg.fitFrom !== null && cfg.fitTo !== null && cfg.fitFrom >= cfg.fitTo)
    throw Error('请核对拟合浓度范围')
  if (cfg.windowFrom !== null && cfg.windowTo !== null && cfg.windowFrom >= cfg.windowTo)
    throw Error('时间窗口终点须晚于起点')
  if (!cfg.unit || !cfg.timeUnit) throw Error('请填写单位和时间单位')
  if (mode === 'dual' && cfg.channel !== 'ratio') throw Error('双荧光素酶须使用配对比值')
  if (assays[mode].family !== 'cal' && cfg.display) throw Error('当前方法不支持浓度换算')
  if (assays[mode].family === 'cal') convert(cfg.unit, cfg.display)
  if (cfg.model !== 'linear') cfg.origin = false
  if (cfg.model === 'interpolate') cfg.weight = 'equal'
  if (cfg.competitive) {
    cfg.direction = 'down'
    cfg.zero = false
  }
  if (cfg.competitive && mode !== 'elisa') throw Error('仅 ELISA 可选择竞争法')
  return cfg
}
export function restore(input) {
  const d = typeof input === 'string' ? JSON.parse(input) : input
  if (d?.format !== 'platelens/1' || !Array.isArray(d.plates) || !d.plates.length || d.plates.length > 128)
    throw Error('请选择 PlateLens 保存的项目文件')
  const cfg = validateConfig(d.mode, d.cfg),
    ids = new Set()
  const plates = d.plates.map((v) => {
    if (
      typeof v.id !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,40}$/.test(v.id) ||
      ids.has(v.id) ||
      !Number.isInteger(v.rows) ||
      !Number.isInteger(v.cols) ||
      v.rows < 1 ||
      v.cols < 1 ||
      v.rows > 16 ||
      v.cols > 24
    )
      throw Error('板号重复或规格非法')
    ids.add(v.id)
    const p = plate(v.id, v.rows, v.cols)
    if (v.wells?.length !== p.wells.length) throw Error('孔位数量不匹配')
    p.name = text(v.name, 120)
    p.source = text(v.source, 350)
    p.run = text(v.run)
    p.time = optional(v.time, '时间')
    p.wells = p.wells.map((w, i) => {
      const x = v.wells[i]
      if (x.well !== w.well) throw Error('导入项目的孔位顺序异常')
      for (const key of ['raw', 'aux'])
        w[key] = x[key] == null ? null : finite(x[key]) ? x[key] : text(x[key])
      return {
        ...w,
        ...fields(x),
        src: text(x.src, 240),
        auxSrc: text(x.auxSrc, 240),
        exclude: text(x.exclude, 300),
      }
    })
    return p
  })
  return {
    ...project(d.mode, plates, text(d.title, 120), d.demo === true),
    cfg,
    confirmed: d.confirmed === true,
    audit: Array.isArray(d.audit) ? d.audit.slice(-500).map((v) => text(v, 400)) : [],
  }
}
export function revise(p, delta, message, keep = false) {
  return {
    ...p,
    ...delta,
    confirmed: keep ? p.confirmed : false,
    audit: [...p.audit, new Date().toISOString() + ' ' + text(message, 350)].slice(-500),
  }
}
export const convert = (unit, target) => {
  const norm = (v) =>
    String(v || '')
      .trim()
      .replace(/\s+/g, '')
      .replaceAll('μ', 'µ')
      .replace(/ug/gi, 'µg')
      .replace(/ul$/i, 'µL')
      .replace(/l$/, 'L')
  unit = norm(unit)
  target = norm(target)
  const scale = {
    'mg/mL': 1,
    'µg/µL': 1,
    'µg/mL': 1e-3,
    'ng/mL': 1e-6,
    'pg/mL': 1e-9,
    'mg/L': 1e-3,
    'µg/L': 1e-6,
    'ng/L': 1e-9,
    'pg/µL': 1e-6,
    'ng/µL': 1e-3,
    'g/L': 1,
  }
  if (!target || unit === target) return 1
  if (!Object.hasOwn(scale, unit) || !Object.hasOwn(scale, target))
    throw Error('不支持此单位换算，请核对标准品与输出单位')
  return scale[unit] / scale[target]
}
