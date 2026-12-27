import { demo } from './demo.js'
import { assays, roles, shapes, plate } from './project.js'
import { methods } from './math.js'
export const headers = [
  '孔位',
  '主读数',
  '参考读数',
  '角色',
  '名称',
  '分组',
  '浓度',
  '稀释倍数',
  '背景名称',
  '参考组',
  '质控下限',
  '质控上限',
  '板号',
  '时间',
  '独立实验',
]
export function blankLayout(size = '96') {
  if (!Object.hasOwn(shapes, size)) throw Error('无法识别模板板型')
  return [
    headers,
    ...plate('P1', ...shapes[size]).wells.map((w) => [w.well, ...Array(headers.length - 1).fill('')]),
  ]
}
export const template = (size) => [['孔位与读数_' + size + '孔', blankLayout(size)]]
const examples = {
  bca: 'S01 的原样浓度为 2.5 mg/mL。查看 S11 的复孔差异和 S24 超出标定范围的提示。',
  elisa: 'S01 的两种稀释倍数各得 400 pg/mL。检查 S08 的下限和 S31 的上限提示。',
  cck: '首块板 X 系列相对 IC50 为 4 µM。Y 系列未达到对照 50%。',
  mtt: '扣除参考通道，首块板 X 系列相对 IC50 为 4 µM。',
  bradford: '使用二次多项式后 S01 为 2.5 mg/mL。',
  dual: '组 01 的同孔比值均值为 2.25。另有一组内参无效。',
  rfu: '组 01 的校正均值为 78 RFU。',
  rlu: '组 01 的校正均值为 78 RLU。',
  od: '主读数减参考读数并扣除背景，组 01 的校正均值为 75.55 OD。',
  time: '组 01 在 0 至 8 h 的斜率为 4 RFU/h，梯形面积为 136 RFU·h。',
  ldh: 'A5 和 B5 的相对释放率分别为 50% 和 37.5%。',
  dpph: '系列 A 的 50% 清除浓度为 50 µg/mL，系列 B 未达到。',
}
export function lessonMode(b) {
  const k = b.sheet?.match(/^PlateLens_模拟_(\w+)$/)?.[1]
  return k && Object.hasOwn(assays, k) ? k : null
}
export function lesson(mode) {
  const d = demo(mode),
    cfg = d.cfg
  const rows = [
    headers,
    ...d.plates.flatMap((p) =>
      p.wells.map((w) => [
        w.well,
        w.raw,
        w.aux,
        roles[w.role],
        w.name,
        w.series,
        w.x,
        w.dil,
        w.bg,
        w.ctrl,
        w.lo,
        w.hi,
        p.id,
        p.time,
        p.run,
      ]),
    ),
  ]
  const guide = [
    ['PlateLens 模拟练习', assays[mode].title],
    ['用途', '这是合成读数，供测试导入和结果核对。实际工作请下载空白长表。'],
    ['导入', '在酶标仪数据分析助手中选择本文件，检查所有候选读数区域。'],
    ['孔板', d.plates.length + ' 块 96 孔板。第二通道如有数据，来自同一行的参考读数列。'],
    ['通道处理', { single: '主读数', subtract: '主读数减参考读数', ratio: '逐孔扣背景后相除' }[cfg.channel]],
    ['背景处理', '根据各组标注匹配并扣除背景。'],
    [
      '练习参数',
      assays[mode].family === 'cal'
        ? methods[cfg.model] + '，单位 ' + cfg.unit + '，输出 ' + (cfg.display || cfg.unit)
        : cfg.independent
          ? '按 R1、R2、R3 汇总同一时间的独立实验。'
          : '核对单位和对照。',
    ],
    ['核对点', examples[mode]],
    ['版本', 'PlateLens 0.1.0 · 仅用于已有常规非临床数据的演示。'],
  ]
  return [
    ['PlateLens_模拟_' + mode, rows],
    ['练习指南', guide],
  ]
}
