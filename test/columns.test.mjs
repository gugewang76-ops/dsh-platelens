import test from 'node:test'
import assert from 'node:assert/strict'
import { workbook, manualColumns, columnGuess, columnName, findBlocks } from '../src/read.js'
import { parseSheets, materialize, selectBlock } from '../src/ingest.js'
import { analyze } from '../src/engine.js'

test('Two identically named columns need explicit selection', () => {
  const [meta] = workbook('Plate\tExport\nWell\tOD\tOD\tName\nA01\t0.1\t0.25\tTest 1\nA02\t0.5\t0.9\tTest 2')
  assert.throws(() => findBlocks(meta), /重复/)
  assert.deepEqual(columnGuess(meta), { first: 3, h: { well: 0, name: 3 } })
  assert.match(parseSheets([meta]).errors[0], /按列指定/)
  const [block] = manualColumns(meta, '3', '4', { well: '0', raw: 2, aux: '1', name: 3 })
  assert.equal(block.p.wells[0].src, '表格!C3')
  assert.equal(block.p.wells[0].auxSrc, '表格!B3')
  assert.equal(block.p.wells[1].raw, 0.9)
  const d = materialize(
    null,
    [block],
    [{ ...selectBlock(block), enabled: true }],
    'od',
    'subtract',
    'mapped',
    'none',
  )
  assert.ok(Math.abs(analyze(d).samples[0].value - 0.15) < 1e-9)
  assert.match(d.plates[0].source, /指定列 A \/ C \+ B/)
})
test('Headerless tables retain first row, include last row and exclude footer', () => {
  const [m] = workbook('A1\t0.1\t2\nA2\t0\t3\nMean\t0.05\t2.5')
  assert.equal(columnGuess(m).first, 1)
  const [b] = manualColumns(m, 1, 2, { well: 0, raw: 1 })
  assert.equal(b.p.wells[0].src, '表格!B1')
  assert.equal(b.p.wells[1].raw, 0)
  assert.throws(() => manualColumns(m, 1, 3, { well: 0, raw: 1 }), /第 3 行/)
})
test('Decimal comma is opt-in and limited to numeric fields', () => {
  const [m] = workbook(
    'Well;Data;Reference;Sample;Dilution;Dose;Time (min)\nA1;0,5;0,01;S,1;2,5;0,025;0,5\nA2;1,20E+2;0,01;S,1;2,5;0,025;0,5',
  )
  const h = { well: 0, raw: 1, aux: 2, name: 3, dil: 4, x: 5, time: 6 }
  const [b] = manualColumns(m, 2, 3, h, true)
  assert.equal(b.timeUnit, 'min')
  assert.equal(b.p.time, 0.5)
  assert.equal(b.p.wells[0].name, 'S,1')
  assert.equal(b.p.wells[1].raw, 120)
  assert.equal(b.p.wells[1].aux, 0.01)
  assert.equal(b.p.wells[1].x, 0.025)
  assert.equal(b.p.wells[1].dil, 2.5)
  assert.equal(m.grid[1][4], '2,5')
  assert.throws(() => manualColumns(m, 2, 3, h, false))
})
test('A column cannot act as two measurements. Multi-board keys preserve coordinates', () => {
  const [m] = workbook('Slot\tReading\tUV\tTime\tPlate\nA1\t1\t2\t0\tZ1\nA1\t3\t4\t0\tZ2')
  const fields = { well: 0, raw: 1, aux: 2, time: 3, plate: 4 }
  assert.throws(() => manualColumns(m, 2, 3, { ...fields, aux: 1 }), /两个字段/)
  assert.throws(() => manualColumns(m, 1, 4, fields), /行号/)
  assert.throws(() => manualColumns(m, 2, 3, { ...fields, raw: '' }), /主读数/)
  const list = manualColumns(m, 2, 3, fields)
  assert.deepEqual(
    list.map((b) => [b.sourcePlate, b.p.wells[0].src]),
    [
      ['Z1', '表格!B2'],
      ['Z2', '表格!B3'],
    ],
  )
  assert.equal(columnName(26), 'AA')
})
