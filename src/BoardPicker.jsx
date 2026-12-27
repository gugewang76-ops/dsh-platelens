import React, { useState, useMemo } from 'react'
import { peers, changesFor, targetsFor } from './layouts.js'
import { Check, Btn, Diffs, Hint, clip } from './ui.jsx'
import { ChangeBoard } from './ChangeBoard.jsx'
import { useDesk } from './store.jsx'

export function BoardPicker({ edits, ids, set, dilution = false, sync = false }) {
  const { p, doc } = useDesk()
  const [inspect, look] = useState('')
  const boards = useMemo(() => peers(doc.plates, p), [doc, p])
  const diffs = useMemo(
    () =>
      boards.map((q) => {
        try {
          return { q, ...changesFor(q, edits, dilution) }
        } catch (e) {
          return { q, error: e.message }
        }
      }),
    [boards, edits, dilution],
  )
  if (!boards.length) return sync ? <Hint tone="warn">没有其他同规格板。</Hint> : null
  const active = diffs.filter((t) => ids.includes(t.q.id))
  const viewed = diffs.find((v) => inspect === v.q.id)
  const overwrite = active.reduce((n, v) => n + (v.overwrites || 0), 0)
  const failed = active.find((v) => v.error)
  function label(q) {
    const clock = q.time != null ? q.time + ' ' + doc.cfg.timeUnit : ''
    const context = [q.run, clock].filter((t) => t && !q.name.includes(t))
    return [q.id, clip(q.name, 30), ...context].join(' · ')
  }
  const choose = (type) => set(targetsFor(doc.plates, p, type).map((q) => q.id))
  return (
    <details className="pldetails pltargets" open={sync || !!ids.length}>
      <summary>
        {sync ? '选择目标板' : '同时应用到其他板'} · {ids.length} / {boards.length}
      </summary>
      <div className="plrow">
        <Btn small onClick={() => choose('all')}>
          全部同规格板
        </Btn>
        {p.run && (
          <Btn small onClick={() => choose('run')}>
            同一独立实验
          </Btn>
        )}
        {p.time != null && (
          <Btn small onClick={() => choose('time')}>
            同一时间点
          </Btn>
        )}
        <Btn small tone="link" onClick={() => set([])}>
          清空
        </Btn>
      </div>
      <small>
        {sync ? '来源板 ' + p.id + ' 保持原样。' : '当前板 ' + p.id + ' 始终更新。'}仅列出其他同规格板。
        {dilution ? '只更新倍数，保留各自的分组。' : '会替换对应孔位的标注与倍数，保留读数和排除原因。'}
      </small>
      <div className="pltargetrows">
        {diffs.map(({ q, modified, error }) => (
          <div className="plrow" key={q.id}>
            <Check
              value={ids.includes(q.id)}
              set={(v) => set(v ? [...ids, q.id] : ids.filter((id) => id !== q.id))}
            >
              {label(q)}
            </Check>
            <span className="grow" />
            <Btn
              small
              tone="link"
              aria-pressed={inspect === q.id}
              label={'预览 ' + q.id + ' 的改动'}
              onClick={() => look(inspect === q.id ? '' : q.id)}
            >
              {error ? '需核对' : !modified.length ? '无变化' : modified.length + ' 孔变化'}
            </Btn>
          </div>
        ))}
      </div>
      {failed ? (
        <Hint tone="warn">{failed.error}</Hint>
      ) : (
        !!overwrite && (
          <Hint tone="warn">已选的其他板中有 {overwrite} 个已分配孔将变更，点击每板的变化数量查看明细。</Hint>
        )
      )}
      {viewed && (
        <div className="plstack">
          <b>
            {viewed.q.id} · {viewed.q.name}
          </b>
          {viewed.error ? (
            <Hint tone="warn">{viewed.error}</Hint>
          ) : viewed.modified.length ? (
            <>
              <ChangeBoard key={inspect} p={viewed.q} edits={viewed.modified} />
              <Diffs key={inspect + '-diff'} p={viewed.q} edits={viewed.modified} />
            </>
          ) : (
            <small>所选范围没有改动。</small>
          )}
        </div>
      )}
    </details>
  )
}
