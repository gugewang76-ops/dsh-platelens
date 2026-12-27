import { assays, validateConfig, text } from './project.js'
import { num } from './math.js'

// A mention is evidence for review, never authorization to modify the project.
const methods = [
  ['four', /(?:\b4\s*[- ]?\s*pl\b|四参数|four[- ]parameter|4\s*[- ]parameter)/i],
  ['five', /(?:\b5\s*[- ]?\s*pl\b|五参数|five[- ]parameter|5\s*[- ]parameter)/i],
  ['quadratic', /二次(?:多项式|回归|拟合)|quadratic (?:regression|fit|polynomial)/i],
  ['semilog', /半对数(?:回归|拟合)|semi[- ]?log(?:arithmic)?\s+(?:regression|fit)/i],
  ['loglog', /双对数(?:回归|拟合)|log[- /]log\s+(?:regression|fit)/i],
  ['linear', /(?:^|[^非段])线性(?:拟合|回归)|(?<!non[- ])\blinear\s+(?:fit|regression)\b/i],
  ['interpolate', /分段线性(?:插值|拟合)|linear interpolation/i],
]
const mass = /(?<![a-z])(pg|ng|ug|μg|µg|mg|g)\s*\/\s*(u|µ|μ|m)?l(?![a-z])/gi
const example =
  /typical (?:data|curve|results)|example of results|illustrat(?:ive|ion)|典型数据|示例数据|示例曲线|仅供参考|demonstration only/i
const caution =
  /不(?:要|再|作为|得|能|用|可|适用|建议|适合|需要|应)|禁止|避免|无需|勿|未经|不采用|不推荐|\b(?:not|no|avoid|unacceptable|never|without)\b/i
const fixed = ['model', 'weight', 'channel', 'background', 'zeroBackground', 'unit', 'lloq', 'uloq']
export function reviewKit(notes, mode) {
  const family = assays[mode].family,
    cal = family === 'cal'
  const info = new Map(),
    warnings = new Set(),
    wavelengths = new Set(),
    pages = new Set()
  const groups = String(notes).slice(0, 12000).replace(/\r/g, '').split('\n')
  let skipped = 0
  for (const [i, line] of groups.entries()) {
    const raw = line.trim()
    if (!raw) continue
    const page = raw.match(/^第\s*(\d+)\s*页/),
      label = page ? '第 ' + page[1] + ' 页' : '第 ' + (i + 1) + ' 行'
    if (page) pages.add(+page[1])
    if (example.test(raw)) {
      skipped++
      continue
    }
    const body = raw.replace(/^第\s*\d+\s*页\s*[·•]\s*\S+\s*/, '')
    for (const sentence of body.split(/(?<=[。；;!?！？])|\.(?:\s+|$)/)) {
      const line = sentence.trim()
      if (!line) continue
      const record = (k, v) => {
        const row = info.get(k) || new Map()
        const hit = row.get(v) || { value: v, refs: [] }
        if (!hit.refs.some((r) => r.label === label && r.quote === line))
          hit.refs.push({ label, quote: line.slice(0, 260) })
        row.set(v, hit)
        info.set(k, row)
      }
      for (const m of line.matchAll(/(\d{3})\s*nm\b/gi)) wavelengths.add(m[1])
      if (caution.test(line)) {
        warnings.add('摘录含否定或限制条件，对应句子未生成参数。请回看完整原文。')
        continue
      }
      if (cal) {
        for (const [model, re] of methods) if (re.test(line)) record('model', model)
        if (/(?:log[- /]log|对数坐标|logarithmic (?:axis|scale)|logit)/i.test(line))
          warnings.add('对数坐标、logit 变换与回归模型含义不同，请核对拟合段落。')
        for (const m of line.matchAll(mass)) {
          const u =
            m[1].toLowerCase().replace(/[uμ]/g, 'µ') +
            '/' +
            (m[2] || '').toLowerCase().replace(/[uμ]/g, 'µ') +
            'L'
          if (
            [
              'mg/mL',
              'µg/µL',
              'µg/mL',
              'ng/mL',
              'pg/mL',
              'g/L',
              'mg/L',
              'µg/L',
              'ng/L',
              'ng/µL',
              'pg/µL',
            ].includes(u)
          )
            record('unit', u)
        }
        for (const m of line.matchAll(
          /(?:\b(LLOQ|ULOQ)\b|(定量下限|定量上限))\s*(?:is|为|[:：=])?\s*(\d+(?:\.\d+)?(?:e[+-]?\d+)?)(?![\d.])/gi,
        )) {
          const value = num(m[3])
          if (value !== null) record(/LLOQ|下限/i.test(m[1] || m[2]) ? 'lloq' : 'uloq', value)
        }
        if (/B\s*[\/／]\s*B[₀0]|non[- ]specific binding|非特异性?结合|竞争法/i.test(line))
          warnings.add('可能涉及竞争法。请确定 B₀、NSB、归一化方式和信号方向，不能自动推断。')
      }
      if (cal || family === 'viability') {
        if (/unweighted|equal weight|等权/i.test(line)) record('weight', 'equal')
        for (const m of line.matchAll(/1\s*\/\s*([xy])\s*(\^?\s*2|²)?(?![\w^²])/gi))
          if (!/^\s*\^/.test(line.slice(m.index + m[0].length)))
            record('weight', '1/' + m[1].toLowerCase() + (m[2] ? '2' : ''))
      }
      if (
        /(?:subtract|minus).{0,45}(?:reference|reading[s]? at \d{3}\s*nm)|扣除参考(?:通道|波长)|主(?:通道|波长)减参考|(?:OD|A)\s*\d{3}\s*[-−]\s*(?:OD|A)\s*\d{3}/i.test(
          line,
        )
      )
        record('channel', 'subtract')
      if (/(?:subtract|deduct).{0,45}(?:blank|zero standard)|扣除.{0,12}(?:空白|背景值|零标准)/i.test(line)) {
        record('background', 'required')
        if (cal && /zero standard|零标准/i.test(line)) record('zeroBackground', true)
      }
    }
  }
  if (skipped) warnings.add('已跳过 ' + skipped + ' 行含示例标记的文字。示例数据不能作为本板的标准点。')
  if (info.has('lloq') || info.has('uloq'))
    warnings.add('仅识别明确写出的定量上下限。请核对浓度单位和适用样本。')
  if (wavelengths.size)
    warnings.add('检出波长 ' + [...wavelengths].join('、') + ' nm。请在导入时选择正确区域，避免重复扣减。')
  if (info.get('unit')?.size > 1) {
    info.delete('lloq')
    info.delete('uloq')
    warnings.add('出现多种浓度单位，暂不提取上下限。请回到原文核对。')
  }
  const rows = fixed
    .filter((k) => info.has(k))
    .map((key) => {
      const options = [...info.get(key).values()]
      return { key, options, conflict: options.length !== 1 }
    })
  return { rows, warnings: [...warnings], pages: [...pages] }
}

const noTemplate = ['independent', 'timeUnit', 'windowFrom', 'windowTo', 'manual']
export function kitTemplate(mode, draft, withNotes = false) {
  const cfg = validateConfig(mode, draft)
  const keys = Object.keys(cfg).filter((k) => !noTemplate.includes(k) || (k === 'manual' && withNotes))
  return { format: 'platelens-method/1', mode, settings: Object.fromEntries(keys.map((k) => [k, cfg[k]])) }
}
export function loadKit(json, mode, current) {
  const item = typeof json === 'string' ? JSON.parse(json) : json
  if (
    !item ||
    item.format !== 'platelens-method/1' ||
    item.mode !== mode ||
    !item.settings ||
    typeof item.settings !== 'object' ||
    Array.isArray(item.settings) ||
    !Object.keys(item.settings).length
  )
    throw Error('请选择相同实验类型的 PlateLens 分析方案')
  const settings = item.settings
  if (
    'independent' in settings ||
    'timeUnit' in settings ||
    'windowFrom' in settings ||
    'windowTo' in settings
  )
    throw Error('实验是否独立及时间单位请在本项目中核对')
  const next = validateConfig(mode, { ...current, ...settings })
  if ('kit' in settings && !text(settings.kit)) next.kit = ''
  return next
}
