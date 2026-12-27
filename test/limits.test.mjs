import test from 'node:test'
import assert from 'node:assert/strict'
import { demo } from '../src/demo.js'
import { analyze } from '../src/engine.js'
import { limitPlan } from '../src/limits.js'
import { report } from '../src/output.js'

test('Changing QC output units is explicit and independent of standard axes and kit LOQ', () => {
  const d = demo('elisa'),
    p = d.plates[0]
  d.plates.push({ ...p, id: 'P2' })
  const cfg = { ...d.cfg, display: 'ng/mL' }
  const plan = limitPlan(d, cfg)
  assert.equal(plan.count, 8)
  assert.equal(plan.ready, false)
  assert.equal(plan.converted.lo, 0.032)
  const choice = { from: 'pg/mL', to: 'ng/mL', action: 'convert' }
  const moved = limitPlan(d, cfg, choice)
  assert.ok(moved.ready)
  assert.equal(moved.plates[1].wells[2].hi, 0.048)
  assert.equal(moved.plates[1].wells[2].raw, p.wells[2].raw)
  assert.equal(moved.plates[1].wells[0].x, p.wells[0].x)
  assert.equal(p.wells[2].lo, 32)
  assert.equal(cfg.lloq, 20)
  const reviewed = analyze({ ...d, plates: moved.plates, cfg })
  assert.equal(reviewed.plates[0].alerts.length, 0)
  assert.ok(Math.abs(reviewed.samples[0].value - 0.4) < 1e-6)
  assert.equal(limitPlan(d, { ...cfg, display: 'mg/mL' }, choice).ready, false)
  const same = limitPlan(d, cfg, { ...choice, action: 'keep' })
  assert.ok(same.ready)
  assert.equal(same.plates[1].wells[2].hi, 48)
  assert.ok(
    analyze({ ...d, cfg, plates: same.plates }).plates[0].alerts.some((a) => a.includes('质控未通过')),
  )
})
test('A label correction can be explicitly accepted for unrelated units', () => {
  const d = demo('elisa')
  const cfg = { ...d.cfg, unit: 'a.u.' }
  const p = limitPlan(d, cfg)
  assert.equal(p.ready, false)
  assert.equal(p.converted, null)
  assert.equal(limitPlan(d, cfg, { from: 'pg/mL', to: 'a.u.', action: 'convert' }).ready, false)
  assert.equal(limitPlan(d, cfg, { from: 'pg/mL', to: 'a.u.', action: 'keep' }).ready, true)
  assert.equal(limitPlan(demo('bca'), { ...demo('bca').cfg, display: '' }).ready, true)
})
test('Printable reports hide notes by default and prefer text over HTML', () => {
  const d = demo('elisa')
  d.title = 'input <img src=x />'
  d.cfg.manual = 'confidential <script>unsafe()</script>'
  const a = analyze(d)
  const result = report(d, a, '<svg onload="alert(1)"></svg>')
  assert.ok(!result.includes('confidential'))
  assert.ok(!result.includes('<img') && !result.includes('<svg') && !result.includes('<script'))
  const selected = report(d, a, '', { withNotes: true })
  assert.ok(selected.includes('confidential &lt;script&gt;unsafe()&lt;/script&gt;'))
  assert.ok(selected.includes('质控品') && selected.includes('原样浓度'))
})
