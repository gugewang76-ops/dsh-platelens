import test from 'node:test'
import assert from 'node:assert/strict'
import { assign, plate, layout } from '../src/project.js'
import { demo } from '../src/demo.js'
import { editBoards, targetsFor, changesFor, peers } from '../src/layouts.js'

test('Pick matching runs and times independently of other formats', () => {
  const { plates } = demo('cck')
  const p = plates[0],
    all = [...plates, plate('new', 16, 24)]
  assert.equal(peers(all, p).length, 5)
  for (const [pick, list] of [
    ['run', ['P2']],
    ['time', ['P3', 'P5']],
    ['all', ['P2', 'P3', 'P4', 'P5', 'P6']],
    ['none', []],
  ])
    assert.deepEqual(
      targetsFor(all, p, pick).map((q) => q.id),
      list,
    )
  const other = [plate('A'), plate('B')]
  assert.deepEqual(targetsFor(other, other[0], 'run'), [])
  assert.deepEqual(targetsFor(other, other[0], 'time'), [])
})
test('Changing only the dilution on linked plates cannot rename or reassign a sample', () => {
  const p = demo('bca').plates[0]
  const q = assign({ ...p, id: 'P2' }, [
    { well: 'A3', role: 'sample', name: 'other', series: 'second', bg: 'B', ctrl: 'C', x: 2, dil: 10 },
  ])
  const r = { ...q, id: 'P3' }
  const proposal = [{ well: 'A3', role: 'sample', name: 'S01', dil: 99 }]
  const [a, b, c] = editBoards([p, q, r], p, proposal, ['P1', 'P2'], true)
  assert.equal(c, r)
  assert.deepEqual(a.wells[2], { ...p.wells[2], dil: 99 })
  assert.deepEqual(b.wells[2], { ...q.wells[2], dil: 99 })
  assert.equal(q.wells[2].dil, 10)
  assert.equal(b.wells[3], q.wells[3])
})
test('Aborting a bulk update never changes any board', () => {
  const p = demo('bca').plates[0],
    q = assign({ ...p, id: 'P2' }, [{ well: 'A3', role: 'blank' }])
  const list = [p, q, plate('P3', 4, 6)]
  const d = JSON.stringify(list)
  const proposal = [{ well: 'A3', role: 'sample', name: 'S01', dil: 99 }]
  for (const ids of [['P1', 'P2'], ['P1', 'P3'], ['P1', 'P1'], [], ['P4']])
    assert.throws(() => editBoards(list, p, proposal, ids, true))
  assert.throws(() => editBoards(list, p, [...proposal, ...proposal], ['P1']), /重复/)
  assert.equal(JSON.stringify(list), d)
})
test('Full layout transfer preserves originals, raw readings and exclusions', () => {
  const [p, q, r] = demo('cck').plates
  q.wells[10].name = 'Unique'
  q.wells[10].exclude = 'review'
  const ed = layout(p),
    result = changesFor(q, ed)
  assert.equal(result.overwrites, 1)
  assert.deepEqual(
    result.modified.map((w) => w.well),
    ['A11'],
  )
  const [a, b, c] = editBoards([p, q, r], p, ed, ['P2'])
  assert.equal(a, p)
  assert.equal(c, r)
  assert.equal(b.wells[10].exclude, 'review')
  assert.equal(b.wells[10].name, p.wells[10].name)
  assert.equal(b.wells[7].raw, q.wells[7].raw)
  assert.notEqual(b.wells[7].raw, p.wells[7].raw)
  assert.equal(b.time, q.time)
  assert.equal(q.wells[10].name, 'Unique')
})
