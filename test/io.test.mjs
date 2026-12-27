import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/demo.js'
import { analyze } from '../src/engine.js'
import { assays, restore, assign } from '../src/project.js'
import { workbook, mapFromSheet } from '../src/read.js'
import { csv, sheets, excel, report, layoutFile } from '../src/output.js'
import { offline, manualHints, validateProposal, propose, askData } from '../src/assist.js'
import { tools } from '../index.js'
for (const key of Object.keys(assays)) {
  test(key + ' exported cells and reproducible analysis', () => {
    const d = demo(key),
      a = analyze(d)
    const src = sheets(d, a),
      pages = workbook(excel(src), 'demo.xlsx')
    assert.equal(pages.length, src.length)
    const output = pages.find((p) => p.sheet === '样本结果')
    assert.equal(output.grid.length, a.samples.length + 1)
    for (const [i, r] of a.samples.entries()) {
      assert.equal(output.grid[i + 1][5], r.name)
      assert.equal(output.grid[i + 1][20] ?? null, r.value)
      assert.equal(output.grid[i + 1][32], r.status)
    }
    const saved = restore(JSON.stringify(d))
    assert.deepEqual(analyze(saved).samples, a.samples)
    const file = layoutFile(d.plates[0])
    assert.ok(file.edits.every((w) => !('raw' in w) && !('exclude' in w)))
    assert.equal(assign(d.plates[0], file.edits).wells[0].role, d.plates[0].wells[0].role)
    if (d.plates.length === 1) {
      const map = mapFromSheet(
        pages.find((p) => p.sheet === '布板'),
        d.plates[0],
      )
      assert.deepEqual(map, file.edits)
    }
  })
}
test('Boundaries stay non-numeric', () => {
  const d = demo(),
    a = analyze(d),
    row = sheets(d, a)[1][1].find((r) => r[5] === 'S24')
  assert.equal(row[20], null)
  assert.equal(row[21], '>')
  assert.equal(row[22], 20)
})
test('No user formula, HTML or CSV execution', () => {
  const d = demo()
  d.title = '</title><img onerror=bad src=x />'
  d.plates[0].wells[2].name = '=HYPERLINK("x")'
  const a = analyze(d),
    raw = workbook(excel(sheets(d, a)), 'a.xlsx')
  assert.ok(raw.every((x) => !x.formulas))
  assert.equal(raw[1].grid[1][5], d.plates[0].wells[2].name)
  assert.ok(!report(d, a).includes('<img'))
  assert.ok(
    csv([[' =INC()', '@b', -3, '\n22', '+b', '-4']]).includes(
      '"\' =INC()","\'@b","-3","\'\n22","\'+b","\'-4"',
    ),
  )
})
test('Offline language instructions create a proposal only', () => {
  const d = demo(),
    p = d.plates[0],
    q = offline(d, p, 'A3:A4 稀释 10 倍；B1 至 B2 标准品 125；CV 12%；C3:C4 样本 XX；未知')
  assert.equal(q.edits.length, 6)
  assert.equal(q.edits[0].dil, 10)
  assert.equal(p.wells[2].dil, 5)
  assert.equal(q.settings.cv, 12)
  assert.equal(q.questions.length, 1)
})
test('PDF hits include evidence page, no typical readings as data', () => {
  const e = manualHints(['typical data 2.23', 'four-parameter model and zero standard'])
  assert.ok(e.some((x) => x.kind === '示例数据' && x.page === 1))
  assert.ok(e.some((x) => x.kind === '拟合方法' && x.page === 2))
})
test('Model cannot change reads or submit ambiguous overlapping patches', () => {
  const d = demo(),
    p = d.plates[0]
  const check = (v) => validateProposal({ reply: '提议', ...v }, d.mode, d.cfg, p)
  const action = { kind: 'mark', role: 'sample', range: 'A1', name: 'M' }
  for (const v of [
    { actions: [{ ...action, raw: 1 }] },
    { actions: [action, action] },
    { settings: { script: 'abc' } },
    { settings: { model: 'constructor' } },
    { actions: [{ ...action, range: 'A100' }] },
  ])
    assert.throws(() => check(v))
  const q = askData(d, p, 'A1 设为背景')
  assert.ok(!JSON.stringify(q).includes('raw'))
  assert.ok(!q.mapping)
})
test('DSH mock text proposal and fail-closed output', async () => {
  const d = demo(),
    p = d.plates[0],
    q = askData(d, p, 'A1 设为空白')
  const call = (content) =>
    propose(
      {
        agentDefaultModel: { currentSelection: () => ({ model: 'test', provider: 'test' }) },
        llm: {
          prepareCall: async () => ({
            config: {},
            stream: async function* () {
              yield { type: 'block-end', block: { type: 'text', text: content } }
              yield { type: 'finish', reason: { kind: 'stop' } }
            },
          }),
        },
      },
      q,
    )
  await assert.rejects(call('not JSON'))
  const r = await call(
    JSON.stringify({ reply: 'A1 → 空白', actions: [{ kind: 'mark', role: 'blank', range: 'A1' }] }),
  )
  assert.ok(!r.edits)
  assert.equal(r.actions.length, 1)
})
test('DSH tools calculate from explicit numbers only', async () => {
  const summary = JSON.parse(await tools[0].execute({ values: [0.52, 0.54], blank: 0.05, reference: 0.85 }))
  assert.ok(Math.abs(summary.relativePercent - 60) < 1e-8)
  const curve = JSON.parse(await tools[1].execute({ method: 'linear', x: [1, 2, 3], y: [3, 5, 7], query: 4 }))
  assert.equal(curve.inverse, 1.5)
})
