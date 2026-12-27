import { timeHeading, instant, setInstant, timeColumns, convertTime } from './timing.js'
import * as XL from '@e965/xlsx'
import { unzipSync } from 'fflate'
import { num, finite, group } from './math.js'
import { fields, plate, shapes, roles, letters, loc, label, text } from './project.js'
const cell = (v) => (v == null ? '' : String(v).trim())
const norm = (t) =>
  cell(t)
    .toLowerCase()
    .replace(/\s|[_\-#]/g, '')
const isWell = (x) => /^[A-P]0*(?:[1-9]|1\d|2[0-4])$/.test(cell(x).toUpperCase())
const well = (x) =>
  cell(x)
    .toUpperCase()
    .replace(/^([A-P])0+/, '$1')
const value = (x) => (cell(x) === '' ? null : (num(x) ?? cell(x).slice(0, 80)))
const addr = (r, c) => XL.utils.encode_cell({ r, c })
const clean = (t) => text(t, 120)
const roleMap = {
  blank: 'blank',
  blk: 'blank',
  空白: 'blank',
  背景: 'blank',
  空白孔: 'blank',
  std: 'std',
  标准: 'std',
  standard: 'std',
  ctrl: 'ctrl',
  vehicle: 'ctrl',
  control: 'ctrl',
  对照: 'ctrl',
  样品: 'sample',
  unknown: 'sample',
  zero: 'zero',
  nsb: 'nsb',
  b0: 'b0',
  qc: 'qc',
  质控: 'qc',
  无: 'skip',
  '—': 'skip',
  unused: 'skip',
  ...Object.fromEntries(
    Object.keys(roles).flatMap((k) => [
      [norm(k), k],
      [norm(roles[k]), k],
    ]),
  ),
}
function asRole(v) {
  const key = norm(v)
  if (!Object.hasOwn(roleMap, key)) throw Error('未知孔类型「' + v + '」，请用通用角色名或模板')
  return roleMap[key]
}
const arrayLimit = 360000
function checkShape(r, c) {
  if (r * c > arrayLimit || r > 30000 || c > 1000)
    throw Error('表格过大，请先截取有效数据区域（每页最多 36 万格、3 万行、1000 列）')
}
export function paste(raw) {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > 5000000)
    throw Error('请提供非空表格，文字不超过 500 万字符')
  const s = raw
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n+$/, '')
  const count = (sep) => s.slice(0, 40000).split(sep).length
  const semiHeader = s
    .split('\n', 6)
    .some((line) => line.includes(';') && !line.includes(',') && /(?:孔位|孔号|well|position)/i.test(line))
  const sep =
    count('\t') > 1 ? '\t' : semiHeader || count(';') > count(',') ? ';' : count(',') > 1 ? ',' : null
  if (!sep) {
    const rows = s.split('\n').map((x) => x.trim().split(/\s+/))
    checkShape(
      rows.length,
      rows.reduce((w, r) => Math.max(w, r.length), 0),
    )
    return rows
  }
  const grid = [],
    row = []
  let inside = false,
    part = ''
  for (let i = 0; i <= s.length; i++) {
    const c = s[i] ?? '\n'
    if (c === '"' && inside && s[i + 1] === '"') {
      part += '"'
      i++
    } else if (c === '"' && (inside || !part.trim())) inside = !inside
    else if (!inside && (c === sep || c === '\n')) {
      row.push(part.trim())
      part = ''
      if (row.length > 1000 || grid.length > 30000) throw Error('表格太大')
      if (c === '\n') grid.push(row.splice(0))
    } else part += c
  }
  if (inside) throw Error('引号未闭合，请检查 CSV 文件')
  checkShape(
    grid.length,
    grid.reduce((w, r) => Math.max(w, r.length), 0),
  )
  return grid
}
function preflight(bytes) {
  if (bytes.length > 20 * 1024 * 1024) throw Error('单文件不能超过 20 MB')
  if (bytes[0] !== 80 || bytes[1] !== 75) return
  let size = 0,
    count = 0
  unzipSync(bytes, {
    filter(f) {
      if ((size += f.originalSize) > 80 * 1024 * 1024 || ++count > 1800 || !finite(size))
        throw Error('压缩表格展开后过大，请拆分')
      return false
    },
  })
}
export function workbook(bytes, file = '粘贴数据') {
  if (typeof bytes === 'string') return [{ file, sheet: '表格', grid: paste(bytes) }]
  preflight(bytes)
  if (/\.(txt|csv|tsv)$/i.test(file)) {
    let str
    if (bytes[0] === 255 && bytes[1] === 254) str = new TextDecoder('utf-16le').decode(bytes)
    else {
      try {
        str = new TextDecoder('utf8', { fatal: true }).decode(bytes)
      } catch {
        str = new TextDecoder('gb18030').decode(bytes)
      }
    }
    return [{ file, sheet: '表格', grid: paste(str) }]
  }
  const wb = XL.read(bytes, {
    type: 'array',
    cellFormula: true,
    cellNF: true,
    sheetStubs: true,
    cellHTML: false,
    cellText: false,
    bookVBA: false,
    cellDates: false,
  })
  if (wb.SheetNames.length > 128) throw Error('工作簿超过 128 页，请拆分导入')
  let total = 0
  return wb.SheetNames.flatMap((sheet) => {
    const ws = wb.Sheets[sheet]
    if (!ws || !ws['!ref']) return []
    const { e } = XL.utils.decode_range(ws['!ref'])
    checkShape(e.r + 1, e.c + 1)
    if ((total += (e.r + 1) * (e.c + 1)) > 1000000)
      throw Error('数据格超过 100 万，请删除无效区域或拆分工作簿')
    const grid = Array.from({ length: e.r + 1 }, () => [])
    let formulas = 0
    const durations = new Map()
    for (const a of Object.keys(ws))
      if (a[0] !== '!') {
        const q = XL.utils.decode_cell(a),
          v = ws[a]
        if (!grid[q.r] || q.c > e.c) continue
        if (v.f) formulas++
        if (finite(v.v) && /^\[?h{1,2}\]?:mm:ss(?:\.0+)?$/i.test(v.z || ''))
          durations.set(a, Number((v.v * 86400).toPrecision(13)) + ' s')
        grid[q.r][q.c] =
          v.t === 'z'
            ? v.f
              ? '#公式无缓存'
              : null
            : v.t === 'e'
              ? '#错误'
              : (v.v ?? (v.f ? '#公式无缓存' : ''))
      }
    return [{ file, sheet, grid, formulas, durations }]
  })
}
export const columns = {
  well: [
    'well',
    'wellnumber',
    'welllabel',
    '孔位置',
    'wellid',
    'wellposition',
    '孔号',
    '孔位',
    '位置',
    '孔',
    'wellname',
    'position',
  ],
  raw: [
    'raw',
    'result',
    '原始值',
    'rawdata',
    'value',
    '值',
    'abs',
    'od',
    '吸光值',
    '吸光度',
    '主读数',
    '原始od',
    '读数',
    'rfu',
    'rlu',
    '原始读数',
    'signal',
    'firefly',
    'absorbance',
  ],
  aux: ['aux', 'ref', 'reference', '参考读数', '内参', '第二通道', 'renilla', '参考值'],
  role: ['role', '类型', '角色', '孔类型', '孔位类型'],
  name: [
    'name',
    'sample',
    'sampleid',
    'samplename',
    '样品号',
    '样品编号',
    '样本名称',
    '样本名',
    '样本',
    '名称',
    '样品',
    '样本编号',
  ],
  x: ['dose', 'x', 'conc', '浓度', '标准浓度', 'concentration'],
  dil: ['dilution', 'factor', 'dil', '倍数', '稀释倍数'],
  series: ['series', '处理', '分组', '组别', 'group'],
  bg: ['背景', '背景名称', '背景组', 'bg'],
  ctrl: ['ctrl', '参考对照', '对照名称', '参考组', '对照组'],
  lo: ['lo', '质控下限'],
  hi: ['hi', '质控上限'],
  plate: ['plate', 'plateid', '板号', '孔板'],
  time: ['时间', '时间点', 'time', 'hour', 'hours'],
  run: ['实验', 'run', '批次', '批次号', '独立实验'],
  channel: ['波长', 'channel', 'wavelength', '通道'],
}
function heading(row) {
  let result = {}
  for (const [k, titles] of Object.entries(columns)) {
    const idx = row.findIndex((c) => titles.includes(norm(c)))
    if (idx >= 0) result[k] = idx
  }
  if (!('time' in result)) {
    const t = row.findIndex((c) => timeHeading(c))
    if (t >= 0) result.time = t
  }
  return result
}
function parseMapRecord(obj) {
  let role = obj.role ? asRole(obj.role) : 'sample'
  if (!obj.name && role === 'sample') throw Error('样本孔缺少名称')
  return { well: well(obj.well), ...fields({ ...obj, role, dil: obj.dil || 1 }) }
}
const shapeFor = (nr, nc) => Object.values(shapes).find(([r, c]) => r >= nr && c >= nc)
function longShape(meta, coords) {
  const nr = 1 + Math.max(...coords.map((q) => q[0])),
    nc = 1 + Math.max(...coords.map((q) => q[1]))
  const size = meta.sheet?.match(/^孔位与读数_(6|12|24|48|96|384)孔$/)?.[1]
  if (size) {
    const [r, c] = shapes[size]
    if (nr > r || nc > c) throw Error('有孔位超出 ' + size + ' 孔模板，请核对孔号')
    return [r, c]
  }
  const [r, c] = shapeFor(nr, nc)
  return r < 8 && coords.length !== r * c ? [8, 12] : [r, c]
}
function readTime(meta, r, c) {
  return meta.durations?.get(addr(r, c)) ?? meta.grid[r]?.[c]
}
const wavelengthHeader = (s) =>
  /^(?:OD|Abs(?:orbance)?|RFU|RLU|读数|波长)?[\s_(-]*\d{3}\s*(?:nm)?\)?$/i.test(cell(s))
function source(meta, rr, cc) {
  return meta.sheet + '!' + addr(rr, cc)
}
function title(meta, row) {
  const above = meta.grid.slice(Math.max(0, row - 6), row).filter((r) => r.filter((x) => cell(x)).length <= 6)
  const str = clean(
    above
      .map((r) => r.map(cell).filter(Boolean).join(' '))
      .filter(Boolean)
      .slice(-3)
      .join(' · '),
  )
  return str
}
function make(meta, rows, cols, header, pos) {
  const tag = [meta.file, meta.sheet, header].join(' ')
  const stamp = tag.match(
    /(?:^|[^\d.])(\d+(?:\.\d+)?\s*(?:(?:h(?:ou)?rs?|h|min(?:ute)?s?|sec(?:ond)?s?|s)(?![a-z])|小时|分钟|秒))/i,
  )
  const time = stamp && instant(stamp[1])
  const run = tag.match(/(?:^|[^a-z0-9])R(\d+)(?!\d)/i)
  const p = plate('input', rows, cols)
  p.source = clean(meta.file) + ' / ' + clean(meta.sheet) + ' / ' + pos
  p.name = clean((meta.sheet === '表格' ? meta.file : meta.sheet) + (header ? ' · ' + header : ''))
  p.time = time?.value ?? null
  p.run = run ? 'R' + run[1] : ''
  return {
    p,
    timeUnit: time?.unit || '',
    timeLiteral: stamp?.[1] || '',
    header,
    area: pos,
    file: meta.file,
    sheet: meta.sheet,
    derived: /blank.?correct|扣空白|净值|corrected|difference|已校正|calculated|浓度结果|校正后/i.test(tag),
    formulas: meta.formulas || 0,
  }
}
function longTable(meta, index, h, forLayout) {
  const entries = [],
    grid = meta.grid
  for (let i = index + 1; i < grid.length; i++) {
    const row = grid[i]
    if (!row.some((c) => cell(c))) continue
    if (!isWell(row[h.well])) throw Error(meta.sheet + ' 第 ' + (i + 1) + ' 行孔号无效，需 A1–P24')
    const obj = Object.fromEntries(Object.entries(h).map(([k, c]) => [k, cell(row[c])]))
    if ('time' in h) obj.time = cell(readTime(meta, i, h.time))
    entries.push({ i, row, obj, well: well(obj.well) })
  }
  if (!entries.length) throw Error('孔位表没有数据')
  const header = (grid[index] || []).map((v, i) => readTime(meta, index, i))
  const times = 'time' in h || 'raw' in h ? new Map() : timeColumns(header)
  const waveCols = header.flatMap((s, i) => (wavelengthHeader(s) ? [i] : []))
  if (!forLayout && times.size && waveCols.length)
    throw Error('表头同时含时间和波长，请拆分为各通道的时间表格')
  const rawIndexes = Object.hasOwn(h, 'raw') ? [h.raw] : times.size ? [...times.keys()] : waveCols
  if (forLayout) {
    const id = typeof forLayout === 'string' ? forLayout : ''
    const ids = new Set(entries.map((e) => e.obj.plate).filter(Boolean))
    if (ids.size > 1 && !id) throw Error('布板清单包含多块板，请按板号拆分后导入')
    if (ids.size && id && !ids.has(id)) throw Error('布板清单不含对应板号 ' + id)
    return entries.filter((e) => !ids.size || !id || e.obj.plate === id).map((e) => parseMapRecord(e.obj))
  }
  if (!rawIndexes.length) throw Error('找到孔位列，缺少 OD、Value、RFU、RLU 或读数列')
  if (times.size && 'aux' in h) throw Error('每个时间点应有唯一配对，请按时间点拆分参考通道')
  const lists = group(entries, (e) => JSON.stringify([e.obj.plate, e.obj.run, e.obj.time, e.obj.channel]))
  if (lists.length * rawIndexes.length > 128) throw Error('一次最多读取 128 组板或通道，请拆分长表')
  return lists.flatMap((list) =>
    rawIndexes.map((col) => {
      const names = new Set(),
        obj = list[0].obj,
        coords = list.map((e) => loc(e.well))
      const [rows, cols] = longShape(meta, coords)
      const info = [obj.plate, obj.run, obj.time, obj.channel, header[col]].filter(Boolean).join(' · ')
      const b = make(meta, rows, cols, info, '长表 ' + addr(Math.max(0, index), col))
      if (obj.run) b.p.run = clean(obj.run)
      if (times.has(col)) {
        setInstant(b, header[col])
        b.timed = '时间在列'
      } else if (obj.time) setInstant(b, obj.time, timeHeading(grid[index]?.[h.time]) || {})
      if (obj.channel) b.channelLabel = clean(obj.channel)
      else if (waveCols.includes(col)) b.channelLabel = clean(header[col])
      b.type = 'long'
      b.sourcePlate = clean(obj.plate)
      b.p.source =
        clean(meta.file) +
        ' / ' +
        clean(meta.sheet) +
        ' / ' +
        addr(Math.max(0, index), col) +
        ' · ' +
        clean(info)
      for (const e of list) {
        if (names.has(e.well)) throw Error('重复孔号 ' + e.well + '，请用板号、时间或通道列区分')
        names.add(e.well)
        const [r, c] = loc(e.well),
          w = b.p.wells[r * cols + c]
        w.raw = value(e.row[col])
        w.src = source(meta, e.i, col)
        if ('aux' in h) {
          w.aux = value(e.row[h.aux])
          w.auxSrc = source(meta, e.i, h.aux)
        }
        if (e.obj.role || e.obj.name) Object.assign(w, parseMapRecord(e.obj))
      }
      return b
    }),
  )
}
function timelineRows(meta, index, h) {
  const grid = meta.grid,
    heading = grid[index],
    metaTime = timeHeading(heading[h.time]) || {}
  const columns = heading.flatMap((s, c) => (isWell(s) ? [{ well: well(s), c }] : []))
  if (!columns.length) return null
  const wells = new Set(columns.map((c) => c.well))
  if (wells.size !== columns.length) throw Error('时间表的表头有重复孔号，请按通道拆分')
  const dims = columns.map((q) => loc(q.well))
  const [rows, cols] = longShape(meta, dims)
  const blocks = []
  for (let i = index + 1; i < grid.length; i++) {
    const row = grid[i]
    if (!row.some((x) => cell(x))) continue
    const stamp = readTime(meta, i, h.time)
    if (!instant(stamp, metaTime))
      throw Error(meta.sheet + ' 第 ' + (i + 1) + ' 行的时间无效，请使用数字、带单位时间或 hh:mm:ss')
    if (blocks.length >= 128) throw Error('表格超过 128 个时间点，请拆分')
    const start = addr(i, columns[0].c),
      end = addr(i, columns.at(-1).c)
    const fields = [row[h.plate], row[h.run], row[h.channel], stamp].map(cell).filter(Boolean)
    const b = make(meta, rows, cols, fields.join(' · '), start + ':' + end)
    b.type = 'long'
    b.timed = '时间在行'
    b.sourcePlate = clean(row[h.plate])
    b.channelLabel = clean(row[h.channel])
    if (cell(row[h.run])) b.p.run = clean(row[h.run])
    setInstant(b, stamp, metaTime)
    for (const q of columns) {
      const [r, c] = loc(q.well),
        w = b.p.wells[r * cols + c]
      w.src = source(meta, i, q.c)
      w.raw = value(row[q.c])
    }
    blocks.push(b)
  }
  return blocks
}
export function manualBlock(meta, r, c, rows, cols, trans = false, tag = '') {
  const { grid } = meta
  if (
    ![r, c, rows, cols].every(Number.isInteger) ||
    r < 0 ||
    c < 0 ||
    r >= grid.length ||
    cols < 1 ||
    cols > 24 ||
    rows < 1 ||
    rows > 16 ||
    c > 999
  )
    throw Error('请核对区域起点及板型')
  const endR = r + (trans ? cols : rows) - 1,
    endC = c + (trans ? rows : cols) - 1
  if (
    endR >= grid.length ||
    (!grid.slice(r, endR + 1).some((row) => row.length > endC) && !(r > 0 && grid[r - 1]?.length > endC))
  )
    throw Error('所选读数区域超出表格，请调整起始单元格、方向或板型')
  const b = make(
    meta,
    rows,
    cols,
    tag || title(meta, Math.max(0, r - 1)),
    addr(r, c) + ':' + addr(endR, endC),
  )
  b.type = trans ? 'transpose' : 'matrix'
  for (const w of b.p.wells) {
    const [i, j] = loc(w.well),
      rr = r + (trans ? j : i),
      cc = c + (trans ? i : j)
    w.src = source(meta, rr, cc)
    w.raw = value(grid[rr]?.[cc])
  }
  return b
}
export function layoutCandidate(meta) {
  const grid = meta.grid
  for (let i = 0; i < Math.min(50, grid.length); i++) {
    const h = heading(grid[i])
    if (
      'well' in h &&
      ('name' in h || 'role' in h) &&
      !('raw' in h) &&
      !grid[i].some(wavelengthHeader) &&
      !timeColumns(grid[i].map((v, c) => readTime(meta, i, c))).size
    )
      return '孔位清单'
  }
  if (/布板|孔位图|layout|plate.?map|分组图|样本分布/i.test(meta.sheet)) return '布板矩阵'
  return ''
}
export function findBlocks(meta) {
  if (layoutCandidate(meta) === '孔位清单') return []
  const grid = meta.grid,
    blocks = [],
    width = grid.reduce((m, r) => Math.max(m, r.length), 0)
  checkShape(grid.length, width)
  for (let i = 0; i < grid.length; i++) {
    const row = grid[i],
      h = heading(row)
    if ('time' in h && !('well' in h)) {
      const timed = timelineRows(meta, i, h)
      if (timed) return timed
    }
    if ('well' in h && grid.slice(i + 1, i + 6).some((r) => isWell(r[h.well]))) {
      if (['well', 'raw', 'aux'].some((k) => row.filter((c) => columns[k].includes(norm(c))).length > 1))
        throw Error('孔号或读数表头重复，请在原表的“按列指定”中选择正确的列')
      return longTable(meta, i, h, false)
    }
    for (let j = 0; j < row.length; j++) {
      let a = cell(row[j]).toUpperCase(),
        trans = num(a) === 1 && cell(grid[i - 1]?.[j + 1]).toUpperCase() === 'A'
      if (!trans && (a !== 'A' || cell(grid[i + 1]?.[j]).toUpperCase() !== 'B')) continue
      let n = 0,
        m = 0
      if (trans) {
        while (n < 24 && num(grid[i + n]?.[j]) === n + 1) n++
        while (m < 16 && cell(grid[i - 1]?.[j + 1 + m]).toUpperCase() === letters[m]) m++
      } else {
        while (n < 16 && cell(grid[i + n]?.[j]).toUpperCase() === letters[n]) n++
        while (m < 24 && num(grid[i - 1]?.[j + 1 + m]) === m + 1) m++
      }
      if (!m && n >= 2) {
        const shape = Object.values(shapes).find(([rr, cc]) => rr === n && cc === width - j - 1)
        if (shape) m = shape[1]
      }
      if (n < 2 || m < 2) continue
      const b = manualBlock(meta, i, j + 1, trans ? m : n, trans ? n : m, trans)
      if (
        b.p.wells.some((w) => finite(w.raw) || (typeof w.raw === 'string' && /^(?:#|OVER|\*+)/i.test(w.raw)))
      )
        blocks.push(b)
    }
    if (blocks.length > 128) throw Error('一次最多解析 128 组数据')
  }
  if (!blocks.length) {
    const shape = Object.values(shapes).find(([nr, nc]) => nr === grid.length && nc === width)
    if (shape && grid.some((r) => r.some((x) => num(x) !== null)))
      blocks.push(manualBlock(meta, 0, 0, ...shape))
  }
  return blocks
}
export function cellIndex(s) {
  if (!/^[A-Z]{1,3}[1-9]\d{0,4}$/i.test(s.trim())) throw Error('起点示例：B3')
  return XL.utils.decode_cell(s.trim().toUpperCase())
}
export function mapFromSheet(meta, p, sourcePlate) {
  const grid = meta.grid
  for (let i = 0; i < grid.length; i++) {
    const h = heading(grid[i])
    if ('well' in h && ('name' in h || 'role' in h)) return longTable(meta, i, h, sourcePlate || true)
  }
  let a = grid.findIndex((r) => r.some((x) => cell(x).toUpperCase() === 'A'))
  let b = a >= 0 ? grid[a].findIndex((x) => cell(x).toUpperCase() === 'A') + 1 : 0
  if (a < 0 || cell(grid[a + 1]?.[b - 1]).toUpperCase() !== 'B') {
    a = 0
    b = 0
  }
  if (grid.length - a !== p.rows || grid.slice(a).some((r) => r.length - b > p.cols))
    throw Error('布板图行列数与当前孔板不符，请用带行列标签的矩阵或孔位长表')
  const edits = []
  for (let i = 0; i < p.rows; i++) {
    if (b && cell(grid[i + a][b - 1]).toUpperCase() !== letters[i]) throw Error('行标签与板型不符')
    for (let j = 0; j < p.cols; j++) {
      if (b && a > 0 && num(grid[a - 1][b + j]) !== j + 1) throw Error('列标签与板型不符')
      const name = cell(grid[i + a][j + b])
      if (!name) continue
      const match = name.match(/^(?:std|标准品?)\s*[:：=]\s*(\d*\.?\d+)$/i)
      const role = match ? 'std' : Object.hasOwn(roleMap, norm(name)) ? roleMap[norm(name)] : 'sample'
      if (!match && /^STD\s*\d+$/i.test(name)) throw Error('标准品编号不等于浓度，请填 STD:浓度 或导入长表')
      edits.push({ well: label(i, j), ...fields({ name, role, x: match ? num(match[1]) : null }) })
    }
  }
  if (!edits.length) throw Error('没有识别到布板标记')
  return edits
}
export function combine(a, b, i) {
  const p = { ...a.p, id: 'P' + (i + 1) }
  if (!b) return p
  if (a === b || a.p.rows !== b.p.rows || a.p.cols !== b.p.cols)
    throw Error('通道须来自两组不同且板型一致的数据')
  if (a.sourcePlate && b.sourcePlate && a.sourcePlate !== b.sourcePlate)
    throw Error('主通道与参考通道的板号不一致')
  if (
    (p.time != null &&
      b.p.time != null &&
      convertTime(p.time, a.timeUnit || b.timeUnit, 'h') !==
        convertTime(b.p.time, b.timeUnit || a.timeUnit, 'h')) ||
    (p.run && b.p.run && p.run !== b.p.run)
  )
    throw Error('通道对应的实验编号或时间不一致')
  p.source = p.source + ' · 参考 ' + b.p.source
  p.wells = p.wells.map((w, j) => ({
    ...w,
    aux: b.p.wells[j].raw,
    auxSrc: clean(b.file) + ' / ' + b.p.wells[j].src,
  }))
  return p
}
export function columnName(index) {
  if (!Number.isInteger(index) || index < 0 || index > 999) throw Error('列超出支持范围')
  return XL.utils.encode_col(index)
}
export function columnGuess(meta) {
  const grid = meta.grid
  let best = null
  for (let i = 0; i < Math.min(grid.length, 120); i++) {
    const row = grid[i],
      h = heading(row)
    for (let c = 0; c < row.length; c++) {
      const n = grid.slice(i, i + 7).filter((r) => isWell(r[c])).length
      if (isWell(row[c]) && n >= Math.min(2, grid.length - i) && (!best || n > best.n))
        best = { n, first: i + 1, h: { well: c } }
    }
    if ('well' in h && grid.slice(i + 1, i + 6).some((r) => isWell(r[h.well]))) {
      for (const k of Object.keys(columns))
        if (row.filter((c) => columns[k].includes(norm(c))).length > 1) delete h[k]
      return { first: i + 2, h }
    }
  }
  if (best && best.first > 1) {
    const h = heading(grid[best.first - 2])
    return { first: best.first, h: { ...h, ...best.h } }
  }
  return best || { first: Math.min(grid.length, 2), h: {} }
}

function decimalComma(v) {
  if (typeof v !== 'string' || !v.includes(',')) return v
  const s = v.trim()
  const parsed = num(s.replace(',', '.'))
  if (parsed === null || !/^[-+−]?\d*,\d+(?:e[-+]?\d+)?$/i.test(s)) return v
  return parsed
}

export function manualColumns(meta, first, last, selection, comma = false) {
  const grid = meta.grid,
    start = Number(first) - 1,
    end = Number(last)
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > grid.length || end <= start)
    throw Error('请填写包含首尾的有效数据行号，不含表头')
  const chosen = new Set(),
    h = {}
  const width = grid.reduce((n, r) => Math.max(n, r.length), 0)
  for (const [k, v] of Object.entries(selection)) {
    if (v === '' || v == null) continue
    const i = Number(v)
    if (!Object.hasOwn(columns, k) || !Number.isInteger(i) || i < 0 || i >= width)
      throw Error('请选择表中已有的列')
    if (chosen.has(i)) throw Error('列 ' + columnName(i) + ' 不能同时作为两个字段')
    chosen.add(i)
    h[k] = i
  }
  if (!('well' in h && 'raw' in h)) throw Error('请指定孔号和主读数所在列')
  const numeric = ['raw', 'aux', 'x', 'dil', 'lo', 'hi', 'time'].filter((k) => k in h)
  const part = grid.slice(0, end)
  if (comma)
    for (let r = start; r < end; r++) {
      const row = [...part[r]]
      for (const key of numeric) row[h[key]] = decimalComma(row[h[key]])
      part[r] = row
    }
  const copy = { ...meta, grid: part }
  const result = longTable(copy, start - 1, h, false)
  if (!result.some((b) => b.p.wells.some((w) => finite(w.raw))))
    throw Error('所选主读数中没有可识别的数值，请核对数据列和小数点')
  for (const b of result) {
    const label =
      '指定列 ' +
      columnName(h.well) +
      ' / ' +
      columnName(h.raw) +
      ('aux' in h ? ' + ' + columnName(h.aux) : '') +
      ' · 第 ' +
      first +
      '–' +
      last +
      ' 行' +
      (comma ? ' · 小数逗号' : '')
    b.area = label
    b.p.source = clean(meta.file) + ' / ' + clean(meta.sheet) + ' / ' + label + ' · ' + b.header
    b.manualColumns = true
  }
  return result
}
