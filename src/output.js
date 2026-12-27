import { renderReport } from './report.js'
import { figureParts } from './figures.js'
import { strToU8, Zip, ZipDeflate } from 'fflate'
import { roles, assays, layout } from './project.js'
import { finite, methods, weights } from './math.js'
import { displayValue } from './engine.js'
export const fileName = (t) =>
  String(t || 'PlateLens')
    .replace(/[\\/:|?*<>"\x00-\x1f]/g, '_')
    .slice(0, 90)
export function save(file, body, type = 'application/octet-stream') {
  const url = URL.createObjectURL(new Blob([body], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = file
  a.hidden = true
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 20000)
}
export function layoutFile(p) {
  return { format: 'platelens-layout/1', rows: p.rows, cols: p.cols, edits: layout(p) }
}
export const statusOf = (d) =>
  [d.demo ? '模拟数据' : '导入数据', d.confirmed ? '已核对布板与设置' : '草稿 · 未核对'].join(' / ')
const v = (x) => (x == null || (typeof x === 'number' && !finite(x)) ? '' : String(x))
const xml = (x) =>
  v(x)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
export function csv(rows) {
  return (
    '\ufeff' +
    rows
      .map((row) =>
        row
          .map((x) => {
            let s = v(x)
            if (typeof x === 'string' && /^(?:[\t\r\n]|[\s\p{Cf}]*[+=@\-＝＋－＠])/u.test(s)) s = "'" + s
            return '"' + s.replaceAll('"', '""') + '"'
          })
          .join(','),
      )
      .join('\r\n')
  )
}
const channel = { single: '主通道', subtract: '主通道 − 参考通道', ratio: '扣背景后同孔相除' }
export function sheets(d, a) {
  const c = d.cfg,
    meta = [
      ['项目', d.title],
      ['数据性质', statusOf(d)],
      ['分析类型', assays[d.mode].title],
      ['版本', 'PlateLens 0.1.0'],
      ['生成时间 UTC', new Date().toISOString()],
      ['孔板数', d.plates.length],
      ['样本分组数', a.samples.length],
      ['有提示的分组', a.rows.filter((r) => r.issues.length).length],
      ['分析规则', '逐板计算。样本与技术复孔按孔位映射分组。检查质控和范围提示后再使用。'],
      ['数值说明', '空白结果表示无法计算或不适用。范围外只给界限，不外推。CV 使用净信号的样本标准差。'],
      ['用途', '仅供常规非临床研究数据整理。原始 Excel 需另行留存。'],
      ['通道', channel[c.channel]],
      ['读数标签', c.reporter],
      ['背景', c.background === 'required' ? '按名称匹配并扣除' : '不扣除'],
      ['分母须大于', c.lowerDenom],
      ['复孔 CV 提示线 (%)', c.limitCV ? c.cv : '关闭'],
      ['单位', c.unit],
      ['输出单位', ['viability', 'release', 'radical'].includes(a.family) ? '%' : c.display || c.unit],
      ['时间单位', c.timeUnit],
      ['按独立实验汇总', c.independent ? '是' : '否'],
    ]
  if (['cal', 'viability'].includes(a.family))
    meta.push(
      ['模型', a.family === 'cal' ? methods[c.model] : '4PL'],
      ['权重', c.model === 'interpolate' ? '不适用' : weights[c.weight]],
    )
  if (a.family === 'time')
    meta.push(
      ['分析时间起点', c.windowFrom],
      ['分析时间终点', c.windowTo],
      ['积分规则', '窗口内相邻实测点的梯形面积，含边界，不外推。'],
    )
  if (a.family === 'release')
    meta.push(['释放率', '100% × (样本净值 − 自发释放净值) ÷ (最大释放净值 − 自发释放净值)'])
  if (a.family === 'radical')
    meta.push(
      ['清除率', '100% × (1 − 样本净值 ÷ 溶剂对照净值)'],
      ['模型', '等权线性'],
      ['区间起点', c.fitFrom],
      ['区间终点', c.fitTo],
    )
  if (a.family === 'cal')
    meta.push(
      ['曲线方向', c.competitive ? 'down' : c.direction],
      ['强制过原点', c.origin ? '是' : '否'],
      ['零标准可作背景', c.zeroBackground ? '是' : '否'],
      ['零点参与拟合', c.zero ? '是' : '否'],
      ['B/B₀ (%)', c.competitive ? '是' : '否'],
      ['定量下限', c.lloq],
      ['定量上限', c.uloq],
    )
  if (a.family === 'viability')
    meta.push(
      ['相对 IC₅₀', '上下平台中点对应的浓度。另列对照活力降至 50% 的交点。'],
      ['独立实验区间', '正值取自然对数，用双侧 t 区间后指数还原。未稳定估计则不合并。'],
    )
  meta.push(['试剂盒', c.kit])
  const chunks = (label, s) => {
    const pieces = Array.from(s.matchAll(/[\s\S]{1,265}/gu), (m) => m[0])
    if (!pieces.length) meta.push([label, ''])
    for (let i = 0; i < pieces.length; i++)
      meta.push([label + (pieces.length > 1 ? ' ' + (i + 1) + '/' + pieces.length : ''), pieces[i]])
  }
  chunks('资料与备注', c.manual)
  const { manual, ...rules } = c
  chunks('设置 JSON（除备注）', JSON.stringify(rules))
  const base = [
    '板号',
    '板名',
    '独立实验',
    '时间',
    '处理系列',
    '名称',
    '角色',
    '孔位',
    '实际参与孔',
    '背景孔与对照孔',
    '有效 n',
    '主读数均值',
    '校正均值',
    'SD',
    'SEM',
    'CV (%)',
  ]
  const result = [
    '输入浓度',
    '稀释倍数',
    '拟合输入 Y',
    '板内反算',
    '输出值',
    '界限方向',
    '界限值',
    '显示结果',
    '结果单位',
    '活力 (%)',
    '抑制率 (%)',
    '对照名称',
    '参考均值',
    '相对倍数',
    '质控下限',
    '质控上限',
    '状态',
    '项目状态',
    '自发释放',
    '最大释放',
    '相对释放率 (%)',
    '清除率 (%)',
  ]
  const line = (r) => [
    r.pid,
    r.plate,
    r.run,
    r.time,
    r.series,
    r.name,
    roles[r.role],
    r.wells.join(', '),
    r.active.join(', '),
    r.links.join(', '),
    r.n,
    r.raw,
    r.mean,
    r.sd,
    r.sem,
    r.cv,
    r.x,
    r.dil,
    r.y,
    r.measurement,
    r.value,
    r.relation,
    r.limit,
    displayValue(r, 7),
    r.unit,
    a.family === 'viability' ? r.value : null,
    r.inhibition,
    r.ctrl,
    r.reference,
    r.fold,
    r.lo,
    r.hi,
    r.status,
    statusOf(d),
    r.baseline,
    r.maximum,
    r.release,
    r.clearance,
  ]
  const list = [
    ['项目说明', [['字段', '内容'], ...meta]],
    ['样本结果', [[...base, ...result], ...a.samples.map(line)]],
    ['全部分组', [[...base, ...result], ...a.rows.map(line)]],
  ]
  const refs = [
    [
      '板号',
      '板名',
      '类型',
      '名称',
      '原始孔位',
      '参与孔位',
      '有效复孔',
      '信号均值',
      'SD',
      'CV (%)',
      '参考均值',
      '提示',
    ],
  ]
  const issues = [['板号', '板名', '范围', '孔位', '提示']]
  const params = [
    [
      '板号',
      '板名',
      '系列',
      '对照',
      '模型',
      '单位',
      '方程',
      '参数 JSON',
      'R²',
      'RMSE',
      '最小 X',
      '最大 X',
      '相对 IC₅₀',
      '中点活力 (%)',
      '相对 IC₅₀ 状态',
      a.family === 'radical' ? '50% 清除浓度' : '对照 50% 交点',
      '50% 交点状态',
      '最大实测抑制 (%)',
      '提示',
    ],
  ]
  const pts = [['板号', '曲线', '名称', '孔位', 'X', '观测 Y', '拟合 Y', '残差', '回算 X', '偏差 (%)']]
  const raw = [
    [
      '板号',
      '板名',
      '独立实验',
      '时间',
      '孔位',
      '主读数',
      '参考读数',
      '通道校正',
      '主背景',
      '主净值',
      '内参净值',
      '净信号或比值',
      '活力 (%)',
      '抑制率 (%)',
      '角色',
      '名称',
      '关联背景孔',
      '排除说明',
      '异常',
      '主单元格',
      '参考单元格',
      '文件与区域',
      '内参背景',
      '相对释放率 (%)',
      '清除率 (%)',
    ],
  ]
  const map = [
    [
      '板号',
      '孔位',
      '角色',
      '名称',
      '分组',
      '浓度',
      '稀释倍数',
      '背景名称',
      '参考组',
      '质控下限',
      '质控上限',
    ],
  ]
  for (const [i, p] of a.plates.entries()) {
    const q = d.plates[i]
    for (const r of p.references)
      refs.push([
        q.id,
        q.name,
        roles[r.role],
        r.name,
        r.wells.join(', '),
        r.active.join(', '),
        r.n,
        r.mean,
        r.sd,
        r.cv,
        r.aux,
        r.issues.join(' · '),
      ])
    for (const s of p.alerts) issues.push([q.id, q.name, '整板', '', s])
    for (const r of p.rows)
      for (const message of r.issues) issues.push([q.id, q.name, r.name, r.wells.join(', '), message])
    const idx = new Map(p.rows.map((r) => [r.id, r]))
    for (const curve of p.curves) {
      params.push([
        q.id,
        q.name,
        curve.name,
        curve.ref,
        methods[curve.method] || '未拟合',
        curve.unit,
        curve.equation,
        JSON.stringify(curve.params),
        curve.r2,
        curve.rmse,
        curve.min,
        curve.max,
        curve.mid,
        curve.midY,
        curve.midStatus,
        curve.crossing,
        curve.crossStatus,
        curve.maxInhibition,
        [...curve.warnings, curve.review ? '有关联分组待复核' : ''].filter(Boolean).join(' · '),
      ])
      for (const t of curve.data)
        pts.push([
          q.id,
          curve.name,
          t.name,
          idx.get(t.id)?.active.join(', ') || '',
          t.x,
          t.y,
          t.pred,
          t.residual,
          t.back,
          t.bias,
        ])
    }
    for (const w of p.measured) {
      const error = w.exclude ? '已排除' : ['skip', 'unassigned', 'info'].includes(w.role) ? '' : w.error
      raw.push([
        q.id,
        q.name,
        q.run,
        q.time,
        w.well,
        w.raw,
        w.aux,
        w.rawSignal,
        w.offset,
        w.net,
        w.netAux,
        w.signal,
        w.viability,
        w.inhibition,
        roles[w.role],
        w.name,
        w.links.join(', '),
        w.exclude,
        error,
        w.src,
        w.auxSrc,
        q.source,
        w.offsetAux,
        w.release,
        w.clearance,
      ])
      map.push([q.id, w.well, w.role, w.name, w.series, w.x, w.dil, w.bg, w.ctrl, w.lo, w.hi])
      if (error) issues.push([q.id, q.name, '单孔', w.well, error + (w.exclude ? ' · ' + w.exclude : '')])
    }
  }
  list.push(['质控提示', issues], ['逐孔读数', raw], ['布板', map])
  if (refs.length > 1) list.push(['背景与零标准', refs])
  if (a.dilutions.length)
    list.push([
      '稀释一致性',
      [
        ['板号', '系列', '名称', '倍数与原样结果', '单位', '相对极差 (%)', '状态'],
        ...a.dilutions.map((g) => [
          g.pid,
          g.series,
          g.name,
          g.rows.map((r) => '×' + r.dil + ' ' + displayValue(r, 7)).join(' / '),
          g.unit,
          g.spread,
          g.review ? '待复核' : '已比较',
        ]),
      ],
    ])
  if (['cal', 'viability', 'radical'].includes(a.family))
    list.push(['拟合参数', params], ['曲线点与残差', pts])
  if (a.timelines.length)
    list.push([
      '时间序列',
      [
        [
          '独立实验',
          '系列',
          '名称',
          '单位',
          '时间单位',
          '起点',
          '终点',
          '峰值',
          '变化',
          '斜率',
          '截距',
          '梯形面积',
          '状态',
          '输入浓度',
          '倍数',
          '参考组',
          '窗口内点数',
          'R²',
          '斜率单位',
          '面积单位',
        ],
        ...a.timelines.map((t) => [
          t.run,
          t.series,
          t.name,
          t.unit,
          c.timeUnit,
          t.start,
          t.end,
          t.peak,
          t.delta,
          t.slope,
          t.intercept,
          t.area,
          t.error || (t.review ? '关联组待复核' : '正常'),
          t.x,
          t.dil,
          t.ref,
          t.n,
          t.r2,
          t.unit + '/' + c.timeUnit,
          t.unit + '·' + c.timeUnit,
        ]),
      ],
    ])
  if (a.pooled.length)
    list.push([
      '独立实验',
      [
        [
          '系列',
          '名称',
          '浓度',
          '稀释倍数',
          '时间',
          '实验编号',
          '有效 n',
          '均值',
          'SD',
          'SEM',
          '单位',
          '状态',
        ],
        ...a.pooled.map((r) => [
          r.series,
          r.name,
          r.x,
          r.dil,
          r.time,
          r.runs.join(', '),
          r.valid ? r.n : null,
          r.mean,
          r.sd,
          r.sem,
          r.unit,
          r.valid ? '正常' : '未汇总，请核对实验编号与质控',
        ]),
      ],
    ])
  if (a.combined.length)
    list.push([
      'IC50 汇总',
      [
        [
          '系列',
          '时间',
          '单位',
          '实验数',
          '相对 IC₅₀ 几何均值',
          '95% 下界',
          '95% 上界',
          '对照 50% 几何均值',
          '95% 下界',
          '95% 上界',
          '参考组',
          '实验编号',
        ],
        ...a.combined.map((r) => [
          r.name,
          r.time,
          r.unit,
          r.n,
          r.mid?.mean,
          r.mid?.lo,
          r.mid?.hi,
          r.crossing?.mean,
          r.crossing?.lo,
          r.crossing?.hi,
          r.ref,
          r.runs.join(', '),
        ]),
      ],
    ])
  list.push(['操作记录', [['序号', '记录（最近 500 条）'], ...d.audit.map((item, i) => [i + 1, item])]])
  return list
}
const ss = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
  office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  rels = 'http://schemas.openxmlformats.org/package/2006/relationships'
const styles =
  '<styleSheet xmlns="' +
  ss +
  '"><fonts count="3"><font><sz val="11"/><color rgb="FF193857"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF9D5300"/><name val="Calibri"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  ['1E61C8', 'F0F6FF', 'FFF1D5']
    .map(
      (c) =>
        '<fill><patternFill patternType="solid"><fgColor rgb="FF' +
        c +
        '"/><bgColor indexed="64"/></patternFill></fill>',
    )
    .join('') +
  '</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4">' +
  [0, 2, 3, 4]
    .map(
      (fill, i) =>
        '<xf numFmtId="0" fontId="' +
        [0, 1, 0, 2][i] +
        '" fillId="' +
        fill +
        '" borderId="0" xfId="0" applyFill="1" applyFont="1" applyAlignment="1"><alignment vertical="center" wrapText="1" indent="1"/></xf>',
    )
    .join('') +
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
const col = (i) => (i < 26 ? String.fromCharCode(i + 65) : col(Math.floor(i / 26) - 1) + col(i % 26))
function* sheetChunks(title, rows) {
  const names = rows[0],
    ref = 'A1:' + col(names.length - 1) + rows.length
  const sizes = names.map((key, i) =>
    [0, 1].includes(i) && ['项目说明', '操作记录'].includes(title)
      ? [27, 86][i]
      : Math.min(
          55,
          Math.max(15, ...rows.slice(0, 150).map((r) => v(r[i]).replace(/[^\x00-\x7f]/g, 'aa').length + 5)),
        ),
  )
  const cols = sizes
    .map((n, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + n + '" customWidth="1"/>')
    .join('')

  const rowXml = (row, r) => {
    let height = r === 0 ? 30 : 23
    const cells = row
      .map((x, c) => {
        const s = v(x),
          key = names[c]
        const warn =
          r &&
          (key === '提示' || key === '异常' || key === '排除说明' || (key === '状态' && x !== '正常')) &&
          s
        const style = r === 0 ? 1 : warn ? 3 : r % 2 ? 0 : 2
        const start = '<c r="' + col(c) + (r + 1) + '" s="' + style + '"'
        if (finite(x)) return start + '><v>' + s + '</v></c>'
        if (!s) return start + '/>'
        height = Math.min(
          180,
          Math.max(height, Math.ceil(s.replace(/[^\x00-\x7f]/g, 'aa').length / (sizes[c] - 3)) * 18),
        )
        return (
          start +
          ' t="inlineStr"><is><t xml:space="preserve">' +
          xml(s.replace(/_x[0-9a-f]{4}_/gi, (j) => '_x005F_' + j.slice(1))) +
          '</t></is></c>'
        )
      })
      .join('')
    return '<row r="' + (r + 1) + '" ht="' + height + '" customHeight="1">' + cells + '</row>'
  }
  yield '<worksheet xmlns="' +
    ss +
    '"><sheetPr><tabColor rgb="FF216CED"/><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="' +
    ref +
    '"/><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="1" xSplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols>' +
    cols +
    '</cols><sheetData>'
  for (let offset = 0; offset < rows.length; offset += 128) {
    yield rows
      .slice(offset, offset + 128)
      .map((row, i) => rowXml(row, i + offset))
      .join('')
  }
  const margins = '<pageMargins left="0.32" right="0.32" top="0.45" bottom="0.5" header="0.2" footer="0.2"/>'
  const setup =
    '<pageSetup paperSize="' +
    (names.length > 10 ? '8' : '9') +
    '" orientation="landscape" pageOrder="overThenDown" fitToWidth="' +
    (names.length > 20 ? 2 : 1) +
    '" fitToHeight="0"/>'
  const footer =
    '<headerFooter><oddFooter>&amp;LPlateLens　·　&amp;A&amp;R&amp;P / &amp;N</oddFooter></headerFooter>'
  yield '</sheetData>' +
    (rows.length > 1 ? '<autoFilter ref="' + ref + '"/>' : '') +
    margins +
    setup +
    footer +
    '</worksheet>'
}
function* workbookParts(list) {
  // Stream each XML worksheet into the archive, keeping only compressed blocks.
  const chunks = []
  let length = 0,
    finished = false
  const zip = new Zip((error, chunk, final) => {
    if (error) throw error
    chunks.push(chunk)
    length += chunk.byteLength
    finished = final
  })
  const decl = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  function entry(path) {
    const file = new ZipDeflate(path, { level: 4 })
    // Zip.add reads the entry date from the stream. Analysis timestamps remain in the summary sheet.
    file.mtime = new Date(2000, 0, 1)
    zip.add(file)
    return file
  }
  const put = (path, body) => entry(path).push(strToU8(decl + body), true)
  const relationship = (target, id, type) =>
    '<Relationship Id="rId' + id + '" Type="' + office + '/' + type + '" Target="' + target + '"/>'
  put(
    '_rels/.rels',
    '<Relationships xmlns="' +
      rels +
      '">' +
      relationship('xl/workbook.xml', 1, 'officeDocument') +
      '</Relationships>',
  )
  const override = (path, type) =>
    '<Override PartName="/xl/' +
    path +
    '" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.' +
    type +
    '+xml"/>'
  let contents = override('workbook.xml', 'sheet.main') + override('styles.xml', 'styles'),
    links = relationship('styles.xml', list.length + 1, 'styles'),
    book = ''
  if (list.some(([, , picture]) => picture)) contents += '<Default Extension="png" ContentType="image/png"/>'
  list.forEach(([name, , picture], i) => {
    const file = 'worksheets/sheet' + (i + 1) + '.xml'
    contents += override(file, 'worksheet')
    if (picture)
      contents +=
        '<Override PartName="/xl/drawings/drawing' +
        (i + 1) +
        '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>'
    links += relationship(file, i + 1, 'worksheet')
    book += '<sheet name="' + xml(name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'
  })
  put(
    '[Content_Types].xml',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      contents +
      '</Types>',
  )
  put('xl/_rels/workbook.xml.rels', '<Relationships xmlns="' + rels + '">' + links + '</Relationships>')
  const repeat = list
    .map(([name, , picture], i) => {
      if (picture) return ''
      const ref = "'" + xml(name.replaceAll("'", "''")) + "'!"
      return (
        '<definedName name="_xlnm.Print_Titles" localSheetId="' +
        i +
        '">' +
        ref +
        '$1:$1,' +
        ref +
        '$A:$A</definedName>'
      )
    })
    .join('')
  put(
    'xl/workbook.xml',
    '<workbook xmlns="' +
      ss +
      '" xmlns:r="' +
      office +
      '"><bookViews><workbookView activeTab="0"/></bookViews><sheets>' +
      book +
      '</sheets><definedNames>' +
      repeat +
      '</definedNames></workbook>',
  )
  put('xl/styles.xml', styles)

  let done = 0
  const total = list.reduce((n, [, rows]) => n + Math.ceil(rows.length / 128) + 2, 0)
  for (const [i, [title, rows, picture]] of list.entries()) {
    if (picture) {
      const sheet = figureParts(i + 1, picture, rows[0][0], {
        office,
        ss,
        rels,
        relationship,
        put,
        entry,
        xml,
      })
      put('xl/worksheets/sheet' + (i + 1) + '.xml', sheet)
      done += Math.ceil(rows.length / 128) + 2
      yield { title, percent: Math.floor((done * 100) / total) }
      continue
    }
    const file = entry('xl/worksheets/sheet' + (i + 1) + '.xml')
    file.push(strToU8(decl))
    for (const chunk of sheetChunks(title, rows)) {
      file.push(strToU8(chunk))
      yield { title, percent: Math.floor((++done * 100) / total) }
    }
    file.push(new Uint8Array(0), true)
  }
  zip.end()
  if (!finished) throw Error('生成工作簿时未能完成压缩')
  const data = new Uint8Array(length)
  let pos = 0
  for (const chunk of chunks) {
    data.set(chunk, pos)
    pos += chunk.length
  }
  return data
}
export function excel(list) {
  const worker = workbookParts(list)
  let part
  do {
    part = worker.next()
  } while (!part.done)
  return part.value
}
export async function excelAsync(list, onProgress = () => {}, signal, interval = 45) {
  const worker = workbookParts(list)
  let last = performance.now()
  while (true) {
    if (signal?.aborted) throw Error('已取消生成工作簿')
    const part = worker.next()
    if (part.done) return part.value
    if (performance.now() - last >= interval || part.value.percent === 100) {
      onProgress(part.value)
      await new Promise((resolve) => setTimeout(resolve, 0))
      last = performance.now()
    }
  }
}
export function report(d, a, svg = '', options = {}) {
  return renderReport(d, a, sheets(d, a), statusOf(d), xml, svg, options)
}
export async function png(svg, scale = 3) {
  const img = new Image(),
    url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.width * scale
    canvas.height = img.height * scale
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/png'))
    if (!blob) throw Error('当前浏览器无法导出 PNG，请导出 SVG')
    return blob
  } finally {
    URL.revokeObjectURL(url)
  }
}
