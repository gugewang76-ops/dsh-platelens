import React from 'react'
import { Select, Field, Hint } from './ui.jsx'
import { fmt } from './math.js'

export function LimitSwitch({ plan, set }) {
  const { from, to, action, unitChanged, count, example, converted } = plan
  const show = (w) => fmt(w.lo, 7) + ' – ' + fmt(w.hi, 7)
  return (
    <>
      {unitChanged && (
        <Hint tone="warn">
          标准浓度单位有变。标准点、定量上下限的输入值仍按表中数字解释，请逐项核对。只换算最终结果时请使用“输出浓度单位”。
        </Hint>
      )}
      {!!count && (
        <Hint tone="warn">
          <strong>
            已有 {count} 个质控孔的限值需核对 · {from} → {to}
          </strong>
          <Field label="原质控上下限如何处理">
            <Select
              set={(action) => set({ action, from, to })}
              value={action}
              options={{
                '': '请选择处理方式',
                ...(converted ? { convert: '按原范围等量换算' } : {}),
                keep: '数字已属于新单位，仅更正单位',
              }}
            />
          </Field>
          <div>
            {example.name}　{show(example)} {from}{' '}
            {converted
              ? '　换算后 ' + show(converted) + ' ' + to
              : '　无法自动换算，如需换算请先核实实际限值。'}
          </div>
        </Hint>
      )}
    </>
  )
}
