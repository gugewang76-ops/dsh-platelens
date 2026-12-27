import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewKit, kitTemplate, loadKit } from '../src/kit.js'
import { settings } from '../src/project.js'
import { demo } from '../src/demo.js'

const fields = (text, mode = 'elisa') =>
  Object.fromEntries(reviewKit(text, mode).rows.map((r) => [r.key, r.options.map((v) => v.value)]))
test('Bilingual kit excerpts keep source page and explicit settings', () => {
  const text =
    '第 2 页 · 拟合方法　Analysis: use a four-parameter (4PL) logistic curve. Weighting: 1/Y2.\n第 3 页 · 单位与范围　使用 pg/mL，LLOQ 为 0.025，ULOQ 为 82.5。扣除零标准。'
  const r = reviewKit(text, 'elisa')
  assert.deepEqual(r.pages, [2, 3])
  assert.equal(r.rows[0].options[0].refs[0].label, '第 2 页')
  assert.deepEqual(fields(text), {
    model: ['four'],
    weight: ['1/y2'],
    background: ['required'],
    zeroBackground: [true],
    unit: ['pg/mL'],
    lloq: [0.025],
    uloq: [82.5],
  })
})
test('Alternative methods and units retain conflicts, no guessed limits', () => {
  const text = '4PL, otherwise 5PL. 1/X² or 1/Y^2. Limit 1–50 pg/mL. LLOQ: 3 ng/mL.'
  const r = reviewKit(text, 'elisa')
  assert.ok(r.rows.every((v) => v.conflict))
  assert.deepEqual(fields(text), {
    model: ['four', 'five'],
    weight: ['1/x2', '1/y2'],
    unit: ['pg/mL', 'ng/mL'],
  })
})
test('No kit settings from a negated, illustrative, or axis-only paragraph', () => {
  for (const source of [
    'Typical data 4PL. Weighting: 1/Y2.',
    '不推荐线性回归',
    'log/log axis',
    '5PL is not recommended.',
    '不要使用 4PL。',
    '标准品浓度范围 12–500，检测限 2。',
    'A logarithmic scale.',
    '1/Y^3',
  ])
    assert.deepEqual(fields(source), {}, source)
  assert.deepEqual(fields('The 4PL curve uses 1/X2 weighting.', 'od'), {})
})
test('Review distinguishes the channel operation from the background operation', () => {
  assert.deepEqual(fields('Subtract the reference wavelength at 570 nm. Subtract the blank.', 'cck'), {
    channel: ['subtract'],
    background: ['required'],
  })
  assert.deepEqual(fields('信号采用 OD450−OD570。使用分段线性插值。'), {
    channel: ['subtract'],
    model: ['interpolate'],
  })
  assert.deepEqual(fields('四参数或五参数，1/Y²。'), { model: ['four', 'five'], weight: ['1/y2'] })
})
test('A method template excludes sample and run metadata, excerpts require opt-in', () => {
  const d = demo('elisa')
  d.cfg.independent = true
  d.cfg.timeUnit = 'min'
  const model = kitTemplate(d.mode, d.cfg)
  const base = settings('elisa')
  base.manual = 'local only'
  const restored = loadKit(JSON.stringify(model), 'elisa', base)
  assert.equal(restored.manual, 'local only')
  assert.equal(restored.independent, false)
  assert.equal(restored.timeUnit, 'h')
  assert.equal(restored.uloq, d.cfg.uloq)
  assert.equal(model.settings.manual, undefined)
  assert.ok(!JSON.stringify(model).includes('S01'))
  assert.equal(loadKit(kitTemplate(d.mode, d.cfg, true), 'elisa', base).manual, d.cfg.manual)
  assert.throws(() => loadKit(model, 'bca', settings('bca')))
  assert.throws(() => loadKit({ ...model, settings: { other: 'foo' } }, 'elisa', base))
  assert.throws(() => loadKit({ ...model, settings: { independent: true } }, 'elisa', base))
})

import { validateProposal, manualHints } from '../src/assist.js'
test('Proposal cannot smuggle a calibration or inapplicable role into a viability run', () => {
  const d = demo('cck'),
    p = d.plates[0]
  const check = (spec) => validateProposal({ reply: 'test', ...spec }, d.mode, d.cfg, p)
  assert.throws(() => check({ settings: { model: 'five' } }))
  assert.throws(() => check({ actions: [{ kind: 'mark', role: 'std', name: 'S1', range: 'A1', x: 100 }] }))
  assert.throws(() => check({ actions: [{ kind: 'mark', role: 'sample', name: ['x'], range: 'A1' }] }))
  assert.throws(() => check({ actions: [{ kind: 'mark', role: 'sample', name: 'x', range: 'A1', dil: 12 }] }))
  assert.throws(() =>
    check({ actions: [{ kind: 'fill', role: 'sample', prefix: 'X', reps: 2, range: 'A1:B2' }] }),
  )
})
test('Manual keeps competing models separated by paragraphs on one page', () => {
  const hits = manualHints(['Use four-parameter logistic. ' + 'Data. '.repeat(43) + 'Consider 5PL.'])
  assert.equal(hits.filter((h) => h.kind === '拟合方法').length, 2)
})
