import test from 'node:test'
import assert from 'node:assert/strict'
import { infer } from '../src/examples.js'
import { demo } from '../src/demo.js'
import { plate, fill, arrangement, shapes } from '../src/project.js'
import { offline, validateProposal } from '../src/assist.js'
const p = plate('P1')
const rawOrder = (ordered) => {
  const list = []
  for (const w of ordered) {
    list[w.index] ??= []
    list[w.index].push(w.well)
  }
  return list.map((arr) => arr.sort().join(','))
}
test('Two real groups can distinguish adjacency but do not disambiguate a snake turn', () => {
  const a = infer(p, 'A3:H8', 'A3,A4', 'A5:A6')
  assert.equal(a.total, 24)
  assert.equal(a.next, 3)
  assert.equal(a.matches.length, 2)
  assert.deepEqual(
    a.matches.map((m) => m.groups[3]),
    [
      ['B3', 'B4'],
      ['B7', 'B8'],
    ],
  )
  const b = infer(p, 'A3:H8', 'A4,A3', 'A5,A6', { n: 4, wells: 'B8,B7' })
  assert.equal(b.matches.length, 1)
  assert.equal(b.matches[0].rule.snake, true)
  const samples = fill(p, { range: 'A3:H8', ...b.matches[0].rule })
  assert.equal(samples.find((t) => t.well === 'B7').name, 'S04')
  assert.equal(samples.find((t) => t.well === 'H3').name, 'S24')
})
test('Inference uses actual positions, including nonadjacent replicates, without readings', () => {
  const a = infer(p, 'A5:H12', 'A5,A9', 'B5,B9', { n: 9, wells: 'A6,A10' })
  assert.equal(a.matches.length, 1)
  assert.equal(a.matches[0].rule.split, true)
  assert.equal(a.matches[0].rule.order, 'col')
  assert.deepEqual(a.matches[0].groups.at(-1), ['H8', 'H12'])
  const b = infer(demo('cck').plates[0], 'A5:H12', 'A5,A9', 'B5,B9', { n: 9, wells: 'A6,A10' })
  assert.deepEqual(b, a)
  assert.throws(() => infer(p, 'A1:H8', 'A1,A2', 'A2,A3'), /重叠/)
  assert.throws(() => infer(p, 'A1:H8', 'A1', 'A2,A3'), /复孔数/)
  assert.throws(() => infer(p, 'A1:H8', 'A1', 'H9'), /选区/)
  assert.throws(() => infer(p, 'A1:H8', 'A1', 'G4'), /没有匹配/)
})
test('Every supported traversal on all plate sizes can be recovered, with no repeated hypotheses', () => {
  let count = 0
  for (const [r, c] of Object.values(shapes)) {
    const plateData = plate('P1', r, c),
      range = 'A1:' + plateData.wells.at(-1).well
    for (const reps of [1, 2, 3])
      for (const axis of ['horizontal', 'vertical']) {
        if ((axis === 'horizontal' ? c : r) % reps) continue
        for (let v = 0; v < 32; v++) {
          const rule = {
            reps,
            range,
            axis,
            split: !!(v & 1),
            snake: !!(v & 2),
            reverseRows: !!(v & 4),
            reverseCols: !!(v & 8),
            order: v & 16 ? 'col' : 'row',
          }
          const { ordered } = arrangement(plateData, rule)
          const answer = rawOrder(ordered)
          const { matches } = infer(plateData, range, answer[0], answer[1])
          const patterns = new Set(matches.map((m) => m.signature.join('|')))
          assert.equal(matches.length, patterns.size)
          assert.ok(patterns.has(answer.join('|')))
          count++
        }
      }
  }
  assert.ok(count >= 750)
})
test('Local and model proposal validators understand explicit reversed and serpentine layouts', () => {
  const d = demo('bca')
  const res = offline(d, p, 'A3:H8 样本从 S01 开始，横向双孔，从右往左，蛇形')
  assert.equal(res.edits.find((e) => e.well === 'A8').name, 'S01')
  assert.equal(res.edits.find((e) => e.well === 'B3').name, 'S04')
  const cmd = {
    kind: 'fill',
    range: 'A3:H8',
    prefix: 'S',
    reps: 2,
    axis: 'horizontal',
    order: 'row',
    role: 'sample',
    snake: 'false',
  }
  assert.throws(() => validateProposal({ reply: 'demo', actions: [cmd] }, 'bca', d.cfg, p), /核对/)
  const unclear = offline(d, p, 'A3:H8 样本从 S01 开始，横向双孔，按行倒序')
  assert.equal(unclear.edits.length, 0)
  assert.ok(unclear.questions.length)
})
