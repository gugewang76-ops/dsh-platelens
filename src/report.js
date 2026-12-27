import { assays } from './project.js'
import { fmt, finite } from './math.js'

const styles = [
  '*{box-sizing:border-box}body{background:#f1f6fc;margin:0;color:#123052;font:14px/1.55 "Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif}',
  'main{max-width:1200px;margin:32px auto;background:white;border-radius:14px;padding:36px 42px}header,.bar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}',
  'header{border-top:5px solid #1267da;padding-top:18px;color:#39597b}header b{font-size:18px;color:#155cc9}header small{border:1px solid #b4cae8;border-radius:6px;padding:4px 10px}',
  'h1,h2,p,td,th,figcaption,footer{overflow-wrap:anywhere}h1,h2{break-after:avoid}h1{font-size:27px;margin:12px 0 6px;line-height:1.32}h2{font-size:18px;margin:25px 0 10px;border-left:4px solid #206de2;padding-left:10px;line-height:1.2}',
  'p,.bar,footer{color:#405e7d;margin:8px 0}time{font-variant-numeric:tabular-nums;color:#526b87}.bar strong{font-size:16px}',
  '.scores{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:18px 0}.scores div{background:#f2f7ff;padding:11px 16px;color:#446185;border:1px solid #deebff;border-radius:10px;display:flex;gap:8px;align-items:center;justify-content:space-between}.scores b{font-size:24px;color:#105bc7}.scores .check b{color:#9b4f0a}',
  '.figures{display:flex;align-items:stretch;gap:16px}.figures figure{flex:1;margin:0;min-width:0;padding:9px;border:1px solid #dfeaf8;border-radius:10px;break-inside:avoid}.figures figure:first-child{flex:1.2}.figures figure:only-child{max-width:920px;margin:auto}.figures svg{display:block;width:100%;height:auto;max-height:520px;margin:auto}',
  'figcaption{font-size:13px;color:#375b88;padding:4px 9px 10px;font-weight:600}.detail{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:13px;line-height:1.42;font-variant-numeric:tabular-nums}th,td{text-align:left;vertical-align:top;padding:8px 7px;border-bottom:1px solid #deebf7;min-width:4.5em}th{background:#eaf3ff;color:#1d518e}tbody tr:nth-child(even){background:#f8fbff}tr{break-inside:avoid}thead{display:table-header-group}.params td:first-child{width:23%}.flag{color:#955105}.note,footer{font-size:12px;padding:10px 0}.note{border-bottom:1px solid #d6e4f1}.emph{font-weight:600}',
  '@media screen and (max-width:780px){main{margin:0;padding:18px}.figures{display:grid}.scores{grid-template-columns:repeat(2,1fr)}.scores div{padding:6px;flex-wrap:wrap}h1{font-size:21px}th,td{min-width:6em}}',
  '@page{size:A4 landscape;margin:12mm}@media print{*{print-color-adjust:exact}body{background:white;font-size:12px}main{padding:0;margin:0;max-width:none}.detail{overflow:visible}h1{font-size:21px}h2{font-size:16px;margin-top:16px}.scores{margin:12px 0}.scores div{padding:6px 12px}.scores b{font-size:19px}.figures svg{height:352px;max-height:352px}.cover{break-after:page}.note{margin-top:6px}table{font-size:11px}th,td{padding:5px;min-width:3em}header{padding-top:8px}.figures{gap:10px}}',
].join('\n')

function trustedFigure(svg) {
  if (typeof svg !== 'string' || !svg.trim().startsWith('<svg') || !svg.trim().endsWith('</svg>')) return ''
  if (
    /<\s*(?:script|foreignObject|iframe|a\b|image\b|use\b|style\b|embed\b)|\s(?:on[a-z]+|(?:xlink:)?href)\s*=/i.test(
      svg,
    )
  )
    return ''
  return svg
}

export function renderReport(d, a, parts, status, encode, svg = '', options = {}) {
  const { plate = '', plateLabel = '', withNotes = false } = options
  const chart = trustedFigure(svg),
    board = trustedFigure(plate)
  const family = a.family,
    cal = family === 'cal',
    cell = family === 'viability',
    ldh = family === 'release',
    dpph = family === 'radical'
  const sampleLabel = cal ? '原样浓度' : cell ? '相对活力' : ldh ? '相对释放率' : dpph ? '清除率' : '校正信号'
  const number = (n) => (finite(n) ? fmt(n, 6) : n)
  const data = new Map(parts)
  const figure = (label, body) =>
    body ? '<figure><figcaption>' + encode(label) + '</figcaption>' + body + '</figure>' : ''
  function table(name, cols, extra = {}) {
    const rows = data.get(name)
    if (!rows || rows.length < 2) return ''
    const { title, fields = {}, cls = '', filter } = extra
    const values = rows.slice(1).filter(filter || (() => true))
    if (!values.length) return ''
    const head = cols.map((c) => '<th scope="col">' + encode(fields[c] || rows[0][c]) + '</th>').join('')
    const body = values
      .map(
        (r) =>
          '<tr>' +
          cols
            .map((c) => {
              const val = r[c]
              const flag = rows[0][c] === '状态' && val && val !== '正常' && val !== '已比较'
              return (
                '<td' +
                (flag ? ' class="flag"' : c === 23 && name === '样本结果' ? ' class="emph"' : '') +
                '>' +
                encode(val == null || val === '' ? '—' : number(val)) +
                '</td>'
              )
            })
            .join('') +
          '</tr>',
      )
      .join('')
    return (
      '<h2>' +
      encode(title || name) +
      '</h2><div class="detail"><table class="' +
      cls +
      '"><thead><tr>' +
      head +
      '</tr></thead><tbody>' +
      body +
      '</tbody></table></div>'
    )
  }
  const have = (k) => a.samples.some((r) => r[k] != null && r[k] !== '')
  const dims = [
    0,
    ...(have('run') ? [2] : []),
    ...(have('time') ? [3] : []),
    ...(have('series') ? [4] : []),
    5,
  ]
  const measure = [
    ...(cal ? [17] : []),
    ...(cell || dpph ? [16, 27] : []),
    ...(ldh ? [34, 35] : []),
    23,
    24,
    ...(cell ? [26] : !cal && !ldh && !dpph && have('fold') ? [29] : []),
  ]
  const samples = table('样本结果', [...dims, 7, 10, 15, ...measure, 32], {
    fields: {
      3: '时间 (' + d.cfg.timeUnit + ')',
      10: '有效 n',
      16: '处理浓度 (' + d.cfg.unit + ')',
      23: sampleLabel,
    },
  })
  const n = a.samples.length,
    review = a.samples.filter((r) => r.blocked || r.issues.length).length
  const plates = a.plates.filter((p) => p.alerts.length).length
  const scores = [
    ['读数板', d.plates.length],
    ['样本组', n],
    ['有数值的样本组', a.samples.filter((r) => finite(r.value)).length],
    ['待复核样本组', review],
  ]
    .map(([t, n], i) => '<div' + (i === 3 && n ? ' class="check"' : '') + '>' + t + '<b>' + n + '</b></div>')
    .join('')
  const stamp = new Date().toISOString().slice(0, 19).replace('T', ' ') + ' UTC'
  const explanation = cell
    ? '相对活力反映相对读数。相对 IC₅₀ 和对照 50% 交点分别报告。'
    : cal
      ? '原样结果已按稀释倍数及输出单位换算，范围外仅报告界限。'
      : '同一条件的技术复孔先在板内汇总。'
  const model = cell
    ? [0, 2, 3, 4, 8, 9, 12, 14, 15, 16, 18]
    : dpph
      ? [0, 2, 4, 6, 8, 9, 10, 11, 15, 16, 18]
      : [0, 4, 5, 6, 8, 9, 10, 11, 18]
  const summary =
    '<section class="cover"><header><b>PlateLens　酶标仪分析报告</b><small>' +
    encode(status) +
    '</small></header>' +
    '<h1>' +
    encode(d.title) +
    '</h1><div class="bar"><strong>' +
    encode(assays[d.mode].title) +
    '</strong><time>' +
    stamp +
    '</time></div>' +
    '<div class="scores">' +
    scores +
    '</div><div class="figures">' +
    figure('当前分析图', chart) +
    figure('当前孔板' + (plateLabel ? '　' + plateLabel : ''), board) +
    '</div>' +
    '<p class="note">' +
    (plates ? plates + ' 块板有整板提示，详见质控表。' : '') +
    explanation +
    '有数值的结果也可能需要复核。图片仅展示所选视图。</p></section>'
  const detail =
    table('质控提示', [0, 1, 2, 3, 4]) +
    samples +
    table('全部分组', [0, 5, 7, 10, 15, 30, 31, 23, 24, 32], {
      title: '质控品',
      fields: { 23: '实测结果' },
      filter: (r) => r[6] === '质控品',
    }) +
    table('稀释一致性', [0, 1, 2, 3, 4, 5, 6]) +
    table('拟合参数', model) +
    table('时间序列', [0, 1, 2, 3, 4, 5, 6, 16, 7, 8, 9, 17, 11, 12]) +
    table('独立实验', [0, 1, 2, 4, 6, 7, 8, 9, 10, 11]) +
    table('IC50 汇总', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], {
      fields: { 5: '相对值下界', 6: '相对值上界', 8: '对照值下界', 9: '对照值上界' },
    }) +
    table('项目说明', [0, 1], {
      cls: 'params',
      title: '分析设置与记录',
      filter: (r) => !r[0].startsWith('设置 JSON') && (withNotes || !r[0].startsWith('资料与备注')),
    })
  return (
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; form-action \'none\'; base-uri \'none\'"><title>' +
    encode(d.title) +
    '</title><style>' +
    styles +
    '</style><main>' +
    summary +
    detail +
    '<footer>表中 — 代表无数值或不适用。CV 基于校正信号。请保留原始文件和分析工作簿，以核对孔位、布板和改动。仅供常规非临床研究数据整理。</footer></main></html>'
  )
}
