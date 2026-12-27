import React, { useMemo, useRef, useState } from 'react'
import { BookOpenCheck, Download, FileUp, ScanText } from 'lucide-react'
import { reviewKit, kitTemplate, loadKit } from './kit.js'
import { fileName, save } from './output.js'
import { Btn, Check, Hint, cfgVal, cfgNames, Diffs, readFile } from './ui.jsx'
import { assays } from './project.js'

export function Evidence({ notes, doc, preview }) {
  const { rows, warnings } = useMemo(() => reviewKit(notes, doc.mode), [notes, doc.mode])
  const [selected, select] = useState({})
  const changes = Object.fromEntries(
    rows
      .filter((r) => !r.conflict && selected[r.key] && doc.cfg[r.key] !== r.options[0].value)
      .map((r) => [r.key, r.options[0].value]),
  )
  const n = Object.keys(changes).length
  return (
    <div className="plkit">
      <div className="plrow spread">
        <h4>
          <ScanText size={17} /> 本地核对摘录
        </h4>
        <small>勾选后先预览，不会联网</small>
      </div>
      {rows.length ? (
        <small>这是文字匹配结果。请核实句意和适用范围。出现多个候选时，回到分析设置手动选择。</small>
      ) : (
        <small>没有找到明确的参数。请核对上下文，也可以把需要的部分交给 DSH 模型解释。</small>
      )}
      {rows.map(({ key, options, conflict }) => {
        const before = doc.cfg[key],
          same = !conflict && before === options[0].value
        const labels = options.map((o) => cfgVal(key, o.value)).join(' 或 ')
        return (
          <div key={key} className="plrule">
            <div className="plrow spread">
              {same || conflict ? (
                <b>
                  {cfgNames[key]}　{labels}
                </b>
              ) : (
                <Check value={!!selected[key]} set={(ok) => select((prev) => ({ ...prev, [key]: ok }))}>
                  {cfgNames[key]}　{cfgVal(key, before)} → {labels}
                </Check>
              )}
              <small className={conflict ? 'warntext' : ''}>
                {conflict ? '存在冲突' : same ? '与当前一致' : '待核对'}
              </small>
            </div>
            {options.map((opt, i) => (
              <details key={i}>
                <summary>
                  {conflict ? cfgVal(key, opt.value) + ' · ' : ''}
                  {[...new Set(opt.refs.map((o) => o.label))].join('、')} · 查看原文
                </summary>
                {opt.refs.map((r, j) => (
                  <div className="plsnippet" key={j}>
                    {r.label}　{r.quote}
                  </div>
                ))}
              </details>
            ))}
          </div>
        )
      })}
      {warnings.map((w) => (
        <small key={w} className="warntext">
          {w}
        </small>
      ))}
      {rows.length > 0 && (
        <div className="plrow spread">
          <small>无孔位改动，浓度和时间需自行核对。</small>
          <Btn icon={BookOpenCheck} tone="soft" small disabled={!n} onClick={() => preview(changes)}>
            预览 {n} 项设置
          </Btn>
        </div>
      )}
    </div>
  )
}
export function KitFile({ doc, p, form, setForm }) {
  const input = useRef(null)
  const [include, setInclude] = useState(false),
    [error, setError] = useState(''),
    [draft, setDraft] = useState(null)
  function download() {
    try {
      const template = kitTemplate(doc.mode, form, include)
      save(
        fileName(assays[doc.mode].short + '-' + (form.kit || '分析方案')) + '.method.json',
        JSON.stringify(template, null, 2),
        'application/json',
      )
      setError('')
    } catch (e) {
      setError(e.message)
    }
  }
  async function read(file) {
    if (!file) return
    setDraft(null)
    try {
      const json = await readFile(file, 1).text()
      const obj = JSON.parse(json)
      const next = loadKit(obj, doc.mode, form)
      setDraft({ name: file.name, values: next })
      setError('')
    } catch (e) {
      setError(e.message)
    }
  }
  const changed = draft && Object.fromEntries(Object.entries(draft.values).filter(([k, v]) => form[k] !== v))
  return (
    <div className="plkit">
      <div className="plrow spread">
        <h4>复用分析方案</h4>
        <small>{assays[doc.mode].title}</small>
      </div>
      <small>
        只保存当前面板中的计算参数、提示线、试剂盒标识与读数标签。不含孔位、读数、独立实验设置和时间单位。导出前请检查标识和批号。
      </small>
      <input
        ref={input}
        hidden
        type="file"
        accept=".json"
        onChange={(e) => {
          read(e.target.files[0])
          e.target.value = ''
        }}
      />
      <div className="plrow">
        <Btn small icon={Download} onClick={download}>
          导出方案
        </Btn>
        <Btn small icon={FileUp} onClick={() => input.current.click()}>
          载入方案
        </Btn>
        <Check value={include} set={setInclude}>
          导出时附上备注
        </Check>
      </div>
      {error && <Hint tone="warn">{error}</Hint>}
      {draft && (
        <>
          <div className="plrow spread">
            <strong>{draft.name}</strong>
            <small>共 {Object.keys(changed).length} 项不同</small>
          </div>
          <Diffs p={p} edits={[]} cfg={form} settings={changed} />
          <div className="plrow">
            <Btn
              small
              tone="soft"
              disabled={!Object.keys(changed).length}
              onClick={() => {
                setForm(draft.values)
                setDraft(null)
              }}
            >
              填入设置面板
            </Btn>
            <Btn small onClick={() => setDraft(null)}>
              放弃载入
            </Btn>
            <small>填写后可继续修改，再点“应用并重算”。</small>
          </div>
        </>
      )}
    </div>
  )
}
