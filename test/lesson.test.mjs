import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/demo.js'
import { analyze } from '../src/engine.js'
import { lesson, template } from '../src/lesson.js'
import { assays, restore, shapes } from '../src/project.js'
import { excel } from '../src/output.js'
import { workbook } from '../src/read.js'
import { parseSheets, materialize, selectBlock } from '../src/ingest.js'

const practice = (k) => parseSheets(workbook(excel(lesson(k)), 'PlateLens.xlsx'))
const choose = (blocks) => blocks.map((b) => ({ ...selectBlock(b, 'h'), enabled: true }))
const clean = (p) => p.wells.map(({ src, auxSrc, ...w }) => w)
const result = (a) => [
  a.samples.map((s) => [s.name, s.unit, s.value, s.relation, s.issues]),
  a.curves.map((s) => [s.mid, s.crossing]),
  a.combined.map((s) => [s.mid, s.crossing]),
  a.timelines.map((s) => [s.slope, s.auc]),
  a.pooled.map((s) => [s.mean, s.sd, s.n]),
]
for (const k of Object.keys(assays)) {
  test('Simulated workbook retains readings, context, results and demo status · ' + k, () => {
    const { blocks, errors, lesson } = practice(k)
    const ref = demo(k)
    assert.deepEqual(errors, [])
    assert.equal(lesson, k)
    assert.equal(blocks.length, ref.plates.length)
    const saved = materialize(null, blocks, choose(blocks), k, ref.cfg.channel, '练习', 'required')
    assert.equal(saved.confirmed, false)
    assert.equal(saved.demo, true)
    assert.deepEqual(saved.cfg, ref.cfg)
    const d = restore(JSON.stringify(saved))
    for (const [i, p] of d.plates.entries()) {
      assert.equal(p.time, ref.plates[i].time)
      assert.equal(p.run, ref.plates[i].run)
      assert.deepEqual(clean(p), clean(ref.plates[i]))
    }
    assert.deepEqual(result(analyze(d)), result(analyze(ref)))
  })
}
test('The simulated workbook is isolated from an ordinary import', () => {
  const { blocks } = practice('bca')
  const real = { ...blocks[0], sheet: '板 A' }
  const combined = [...blocks, real]
  assert.throws(
    () => materialize(null, combined, choose(combined), 'bca', 'single', '', 'required'),
    /模拟练习/,
  )
  assert.throws(
    () => materialize(null, blocks, choose(blocks), 'elisa', 'single', '', 'required'),
    /模拟练习/,
  )
  assert.throws(
    () =>
      materialize(
        { ...demo('bca'), demo: false },
        blocks,
        choose(blocks),
        'bca',
        'single',
        '',
        'required',
        true,
      ),
    /模拟练习/,
  )
  assert.throws(
    () =>
      materialize(
        null,
        combined,
        [{ ...choose(blocks)[0], second: '1' }, { enabled: false }],
        'bca',
        'subtract',
        '',
        'required',
      ),
    /配对/,
  )
})
for (const size of Object.keys(shapes))
  test('Empty template retains every position · ' + size, () => {
    const book = template(size),
      cells = book[0][1]
    assert.equal(cells.length, +size + 1)
    cells[1][1] = 0
    cells.at(-1)[1] = 2.3
    const { lesson, blocks, errors } = parseSheets(workbook(excel(book), 'template.xlsx'))
    assert.deepEqual(errors, [])
    assert.equal(lesson, null)
    assert.equal(blocks.length, 1)
    assert.equal(blocks[0].p.wells.length, +size)
    assert.equal(blocks[0].p.wells[0].raw, 0)
    assert.equal(blocks[0].p.wells.at(-1).raw, 2.3)
  })
test('An incomplete template still honors its stated size', () => {
  const book = template('24')
  book[0][1].splice(4)
  book[0][1][1][1] = 1
  const read = () => parseSheets(workbook(excel(book), 'x.xlsx'))
  assert.equal(read().blocks[0].p.wells.length, 24)
  book[0][1][1][0] = 'A7'
  assert.match(read().errors[0], /超出/)
})
