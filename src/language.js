// Restricted grammar for editable plate annotations. No values are inferred from an OD pattern.
import { letters, loc, rect, numbers } from './project.js'
const digits = { 一: 1, 二: 2, 两: 2, 双: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }
const integer = (s) => digits[s] ?? Number(s)
export function scope(s, p) {
  let m = s.match(
    /^((?:[A-P]\d{1,2}(?:\s*[:到至–—－~：-]\s*[A-P]\d{1,2})?)(?:[,，、]\s*[A-P]\d{1,2}(?:\s*[:到至–—－~：-]\s*[A-P]\d{1,2})?)*)/i,
  )
  if (m)
    return {
      area: m[0]
        .toUpperCase()
        .replace(/\s/g, '')
        .replace(/[到至–—－~：-]/g, ':'),
      tail: s.slice(m[0].length),
    }
  const whole = s.match(/^(?:第\s*)?(\d{1,2})\s*(?:列?\s*(?:到|至|–|—|~|:|：|-|、)\s*第?\s*(\d{1,2}))?\s*列/)
  if (whole) {
    const a = +whole[1],
      b = +(whole[2] || a)
    if (whole[0].includes('、') && Math.abs(a - b) > 1) throw Error('非相邻列请逐列指定范围，避免误填中间孔')
    return { area: 'A' + a + ':' + letters[p.rows - 1] + b, tail: s.slice(whole[0].length) }
  }
  const col = s.match(/^(前|后)\s*([一二两三四五六七八九十]|\d{1,2})\s*列/)
  if (col) {
    const n = integer(col[2])
    if (n < 1 || n > p.cols) throw Error('列数超出孔板')
    return {
      area:
        'A' +
        (col[1] === '前' ? 1 : p.cols + 1 - n) +
        ':' +
        letters[p.rows - 1] +
        (col[1] === '前' ? n : p.cols),
      tail: s.slice(col[0].length),
    }
  }
  m = s.match(/^(?:第\s*)?([A-P])(?:\s*行?\s*(?:到|至|–|—|~|:|：|-|、)\s*([A-P]))?\s*行/i)
  if (m) {
    if (m[0].includes('、') && Math.abs(loc(m[1])[0] - loc(m[2])[0]) > 1) throw Error('非相邻行请逐行指定')
    return {
      area: m[1].toUpperCase() + '1:' + (m[2] || m[1]).toUpperCase() + p.cols,
      tail: s.slice(m[0].length),
    }
  }
  return null
}
const refs = (s) => {
  const ref = s.match(/(?:参考(?:对照|组)?|对照组)\s*[:：=为]?\s*([^\s,，、。;；]{1,45})/)
  const bg = s.match(/(?:背景(?:组|名)?|空白组)\s*[:：=为]?\s*([^\s,，、。;；]{1,45})/)
  const dilution = s.match(/(?:稀释倍数|稀释)\s*(?:为|改为|[:：=])?\s*(\d+(?:\.\d+)?)\s*倍?/)
  return { ctrl: ref?.[1] || '', bg: bg?.[1] || '', dil: dilution ? Number(dilution[1]) : 1 }
}
export function sequence(area, cmd, p) {
  const isStd = /标准品?|STD\b/i.test(cmd),
    isDose = /^处理(?:组|系列)?/.test(cmd)
  if (!isStd && !isDose && !/样本|样品|编号/.test(cmd)) return null
  const rep = cmd.match(
    /(?:每(?:个(?:样本|标准品|浓度)|组|行|列)?\s*)?([一二两双三四五六七八九十]|\d{1,2})\s*(?:个)?(?:相邻)?(?:复孔|孔(?:为一组|重复|一组)?|个重复)/,
  )
  const hor = /横向|同一行|水平|左右半板|左右分区|每行\s*[一二两双三四五六七八九十\d]+\s*复孔/.test(cmd)
  const ver = /纵向|竖向|垂直|同一列|上下半板|上下分区|每列\s*[一二两双三四五六七八九十\d]+\s*复孔/.test(cmd)
  const across = /左右半板|左右分区|上下半板|上下分区|跨区|分块重复/.test(cmd)
  const reverseCols = /从右(?:到|向|往)左|自右向左|先向左|先往左/.test(cmd)
  const reverseRows = /从下(?:到|向|往)上|自下而上|先向上|先往上/.test(cmd)
  const snake = /蛇形|蛇型|逐[行列]折返/.test(cmd)
  const byRow = /按行|逐行|从左到右|先行后列|先向右|先往右/.test(cmd) || reverseCols
  const byCol = /按列|逐列|从上到下|自上而下|先列后行|先向下|先往下/.test(cmd) || reverseRows
  if (!rep && !hor && !ver && !across && !byRow && !byCol && !/从\s*[a-zA-Z_-]+\d+|浓度序列/.test(cmd))
    return null
  if (
    /(?:除了?|跳过|不含|不要|不包括|排除|不是|但是|除外|不能|保留|仅限|不确定|可能|或是|每隔|隔一|间隔)/.test(
      cmd,
    )
  )
    return { question: '区域中有例外、否定或不确定条件。请拆成明确的矩形范围后再试。' }
  const { r, c } = rect(p, area)
  if (
    /反向|倒序|逆序/.test(cmd) ||
    (reverseCols && /从左到右|先向右/.test(cmd)) ||
    (reverseRows && /从上到下|先向下/.test(cmd)) ||
    (/右到左/.test(cmd) && !reverseCols) ||
    (/下到上/.test(cmd) && !reverseRows)
  )
    return { question: '请说明实际起始方向，例如“从右到左”。也可在规则填充中按两组真实孔位推断。' }
  if ((hor && ver) || (byRow && byCol))
    return { question: '请分别说明复孔横向还是纵向、组间按行还是按列编号。' }
  const reps = rep ? integer(rep[1]) : across ? 2 : null
  if (!reps || !Number.isInteger(reps))
    return { question: area + ' 每组有几个技术复孔？请写明“双孔”或“单组 1 孔”等。' }
  let vertical = ver
  if (!hor && !ver && reps > 1) {
    const possibilities = [c.length % reps === 0, r.length % reps === 0]
    if (possibilities[0] === possibilities[1])
      return { question: area + ' 的复孔方向不明确，请说明横向或纵向。' }
    vertical = possibilities[1]
  }
  const rows = r.length / (vertical ? reps : 1),
    cols = c.length / (vertical ? 1 : reps)
  if (!Number.isInteger(rows) || !Number.isInteger(cols))
    return { question: area + ' 的孔数不能按所选方向分成完整复孔。' }
  if (rows > 1 && cols > 1 && !byCol && !byRow)
    return { question: area + ' 组间先按行还是按列？例如写“横向双孔，先列后行”。' }
  const total = rows * cols,
    settings = refs(cmd)
  const base = {
    kind: 'fill',
    range: area,
    role: isStd ? 'std' : 'sample',
    reps,
    axis: vertical ? 'vertical' : 'horizontal',
    order: byCol ? 'col' : 'row',
    split: across,
    ...(reverseCols ? { reverseCols } : {}),
    ...(reverseRows ? { reverseRows } : {}),
    ...(snake ? { snake } : {}),
    ...settings,
  }
  let raw = cmd
    .replace(/(?:[,，、]|\s+)\s*0\s*(?:作|为|是|设为)\s*(?:零标准|背景|空白|标准品).*$/, '')
    .match(
      /(?:浓度(?:序列|依次|分别)?(?:为)?|依次为|标准品?\s*[:：=])\s*[:：=]?\s*([0-9.eE+\-,，、\s]+)(?=$|[^\d.eE+])/i,
    )?.[1]
  if (isStd || isDose) {
    if (/(?:[uμµpnm]g\s*\/|[μµnum]M\b|moles?\b)/i.test(cmd))
      return { question: '请先在分析设置中确认项目单位，浓度列表仅填写该单位下的数字。' }
    if (!raw) return { question: area + ' 需要按实际顺序列出 ' + total + ' 个浓度。' }
    const xs = numbers(raw)
    if (xs.length !== total || xs.some((v) => v < 0))
      return { question: area + ' 需要 ' + total + ' 个非负浓度，识别到 ' + xs.length + ' 个。' }
    if (isStd) {
      if (xs.includes(0) && !/零标准|0\s*(?:作|为|是|设为)\s*(?:背景|空白|标准品)/.test(cmd))
        return { question: '请注明“0 作零标准”或“0 作标准品”。两者的校正与拟合规则不同。' }
      return { action: { ...base, xs, makeZero: /零标准|0\s*(?:作|为|是|设为)\s*(?:背景|空白)/.test(cmd) } }
    }
    const name = cmd.match(/^处理(?:组|系列)?\s*[:：=]?\s*([^\s,，、;；]{1,28})/)?.[1]
    if (!name || name === '浓度') return { question: '请给出处理系列名称。' }
    return { action: { ...base, xs, series: name, names: xs.map((x) => name + ' · ' + x) } }
  }
  if (/有|按顺序|顺序/.test(cmd) && /倒|逆/.test(cmd)) return { question: '请明确样本顺序。' }
  const serial = cmd.match(
    /(?:从|由|样本|样品|编号)\s*([A-Za-z_\-]{0,16})(\d{1,5})(?=\s|起|开始|[，,、。]|$)/,
  )
  if (!serial) return { question: area + ' 需要一个明确的样本起始编号，例如“样本从 S01 开始”。' }
  const names = Array.from(
    { length: total },
    (_, i) => serial[1] + String(Number(serial[2]) + i).padStart(serial[2].length, '0'),
  )
  return { action: { ...base, names } }
}
