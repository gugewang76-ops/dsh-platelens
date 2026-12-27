import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/demo.js'
import { scope } from '../src/language.js'
import { offline, validateProposal, askData } from '../src/assist.js'
import { assign } from '../src/project.js'
import { analyze } from '../src/engine.js'
const doc = demo('bca'),
  p = doc.plates[0]
const parse = (s) => offline(doc, p, s)
const named = (a, k) => a.edits.filter((w) => w.name === k).map((w) => w.well)
test('Batch assignments from a literal plate narrative', () => {
  const z = parse(
    '前两列标准品，从上到下，横向双孔，浓度为 0 125 250 500 750 1000 1500 2000，0 作零标准；A3:H8 样本从 S01 开始，横向双孔，按行，稀释 5 倍',
  )
  assert.deepEqual(z.questions, [])
  assert.equal(z.edits.length, 64)
  assert.deepEqual(named(z, '零标准'), ['A1', 'A2'])
  assert.deepEqual(named(z, 'STD 125'), ['B1', 'B2'])
  assert.deepEqual(named(z, 'S24'), ['H7', 'H8'])
  const plate1 = assign(p, z.edits)
  const r = analyze({ ...doc, plates: [plate1] })
  assert.equal(r.samples[0].value, 2.5)
})
test('Cross-region repeats and sample numbering are independent', () => {
  const z = parse('A5:H12 样本从 S01 开始，左右半板重复，先列后行')
  assert.equal(z.edits.length, 64)
  assert.deepEqual(named(z, 'S01'), ['A5', 'A9'])
  assert.deepEqual(named(z, 'S02'), ['B5', 'B9'])
  assert.deepEqual(named(z, 'S09'), ['A6', 'A10'])
})
test('Per-column triplicates with dose and references named explicitly', () => {
  const d = demo('cck')
  const z = offline(
    d,
    d.plates[0],
    'A2:C9 处理 X，每列三复孔，浓度 0.125 0.25 0.5 1 2 4 8 16，参考组 溶剂，背景组 空白',
  )
  assert.equal(z.edits.length, 24)
  assert.deepEqual(named(z, 'X · 0.125'), ['A2', 'B2', 'C2'])
  assert.equal(z.edits[0].ctrl, '溶剂')
  assert.equal(z.edits[0].bg, '空白')
})
for (const [s, area] of [
  ['后两列 样本 Q', 'A11:H12'],
  ['第3到8列 样品', 'A3:H8'],
  ['第 B 行', 'B1:B12'],
  ['E-H行', 'E1:H12'],
  ['D2至D5 样本 X-1', 'D2:D5'],
  ['A1，A4，A9 样本 X-1', 'A1，A4，A9'],
]) {
  test(s, () => assert.equal(scope(s, p).area, area))
}
test('Do not treat hyphens in labels as plate ranges', () => {
  assert.equal(parse('A3:A4 样本 X-1').edits[0].name, 'X-1')
})
test('Ambiguity leads to specific questions', () => {
  for (const s of [
    'A3:H8 样本 S01，横向双孔',
    'A3:H8 样本 S01，双孔，按行',
    '第1、2列 标准品，横向双孔，浓度为 0 1 2 3 4 5 6 7',
    'A3:H8 样本 S01，横向双孔，按行，除外空孔',
    'A1:A2 不要改为空白',
    'B3:B4 样本 S1，A1:A2 设为空白',
  ]) {
    const a = parse(s)
    assert.equal(a.edits.length, 0, s)
    assert.ok(a.questions.length, s)
  }
})
test('Recognize only complete and explicit changes, not unknown numbers', () => {
  assert.throws(() => parse('A1:A2 稀释 2 倍'))
  assert.throws(() => parse('第 1、5 列 设为空白'))
  assert.throws(() => parse('A1:A2 设为空白；A2:A3 样本 T'))
  assert.throws(() => parse('A1:P24 设为空白'))
  assert.equal(parse('试剂盒的典型数据 0.534').edits.length, 0)
})
test('Projection is limited to the selected data', () => {
  const a = askData(doc, p, 'review', undefined, false)
  assert.ok(!a.mapping)
  const b = askData(doc, p, 'review', 'evidence', true)
  assert.equal(b.mapping.length, 64)
  assert.ok(!JSON.stringify(b).includes('0.458'))
  assert.ok(!JSON.stringify(b).includes('S01!'))
  assert.equal(b.notes, 'evidence')
})
test('Refuse unexpected proposal fields and invalid types', () => {
  const validate = (o) => validateProposal({ reply: '说明', ...o }, doc.mode, doc.cfg, p)
  for (const q of [
    { raw: [1] },
    { actions: [{ kind: 'mark', name: 'a', role: 'sample', well: 'A1' }] },
    { actions: [{ kind: 'dilution', dil: '-3', range: 'A1' }] },
    { actions: [{ kind: 'fill', role: 'sample', reps: 2, range: 'A1:B2', split: 'false' }] },
    { actions: [{ kind: 'mark', role: 'sample', name: '', range: 'A1' }] },
  ])
    assert.throws(() => validate(q))
})

test('Optional occupancy mask describes placement without exposing measurements or identifiers', () => {
  const d = demo('elisa'),
    p = d.plates[0]
  p.wells[0].raw = 'OVER'
  const minimal = askData(d, p, '检查缺失')
  assert.ok(!Object.hasOwn(minimal, 'occupancy'))
  const info = askData(d, p, '检查缺失', '', false, true)
  assert.equal(info.occupancy.rows.length, 8)
  assert.equal(info.occupancy.rows[0], '!VVVVVVVVVVV')
  assert.equal(info.occupancy.auxiliary[0], 'VVVVVVVVVVVV')
  assert.equal(info.occupancy.rows[3].slice(2, 4), '··')
  assert.ok(!info.mapping && !JSON.stringify(info).includes('S01') && !JSON.stringify(info).includes('OVER'))
})
