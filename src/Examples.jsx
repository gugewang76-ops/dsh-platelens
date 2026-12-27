import React, { useState } from 'react'
import { ScanLine } from 'lucide-react'
import { infer } from './examples.js'
import { Btn, Input, Field, Hint } from './ui.jsx'

export function Examples({ p, area, update, current }) {
  const [first, setFirst] = useState(''),
    [second, setSecond] = useState('')
  const [third, setThird] = useState(''),
    [number, setNumber] = useState('')
  const [info, setInfo] = useState(null),
    [error, setError] = useState(''),
    [selected, setSelected] = useState('')
  const chosen = info?.matches.find(
    (m) => m.label === selected && Object.entries(m.rule).every(([k, v]) => current[k] === v),
  )
  const change = (set) => (v) => {
    set(v)
    setError('')
    setInfo(null)
    setSelected('')
  }
  function review() {
    try {
      const result = infer(p, area, first, second, { n: number, wells: third })
      setError('')
      setInfo(result)
      if (result.next >= 0 && !third.trim()) setNumber(String(result.next + 1))
    } catch (e) {
      setError(e.message)
      setInfo(null)
    }
  }
  return (
    <details className="pldetails full">
      <summary>用两组孔位推断排列</summary>
      <p>
        选区 {area || '尚未选择'}。按实际顺序列出前两组的所有孔，例如 A3,A4 和
        A5,A6。只使用孔位关系，忽略读数大小。
      </p>
      <div className="plform">
        <Field label="第 1 组孔位">
          <Input value={first} set={change(setFirst)} placeholder="A3,A4" />
        </Field>
        <Field label="第 2 组孔位">
          <Input value={second} set={change(setSecond)} placeholder="A5,A6" />
        </Field>
        <Field label="再核对第几组（可选）">
          <Input value={number} type="number" min="3" set={change(setNumber)} />
        </Field>
        <Field label="核对组的全部孔位">
          <Input value={third} set={change(setThird)} placeholder="例如 B3,B4" />
        </Field>
      </div>
      <div className="plrow">
        <Btn small tone="soft" icon={ScanLine} onClick={review}>
          推断排列
        </Btn>
        {chosen && <small>已填入规则，仍需预览并应用</small>}
      </div>
      {error && <Hint tone="warn">{error}</Hint>}
      {info && (
        <div className="plstack">
          <small>
            {info.total} 组 · {info.matches.length} 种不同排列。
            {info.next >= 0
              ? '请看实际记录中第 ' + (info.next + 1) + ' 组的位置来区分。'
              : '请检查末组位置后选用。'}
          </small>
          {info.matches.map(({ rule, label, groups }) => (
            <div className="pltrial" key={label}>
              <div className="plrow spread">
                <b>{label}</b>
                <Btn
                  small
                  tone={chosen?.label === label ? 'soft' : ''}
                  onClick={() => {
                    update(rule)
                    setSelected(label)
                  }}
                >
                  {chosen?.label === label ? '已选用' : '选用排列'}
                </Btn>
              </div>
              <small>
                {info.next >= 0
                  ? '第 ' + (info.next + 1) + ' 组 ' + groups[info.next].join('、') + '　·　'
                  : ''}
                末组 {groups.at(-1).join('、')}
              </small>
            </div>
          ))}
        </div>
      )}
    </details>
  )
}
