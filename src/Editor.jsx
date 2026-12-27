import { Examples } from './Examples.jsx'
import { BoardPicker } from './BoardPicker.jsx'
import React, { useEffect, useMemo, useState, useRef } from 'react'
import {
  LayoutGrid,
  SquareDashedMousePointer,
  Save,
  FileUp,
  ScanLine,
  CheckCheck,
  SquarePen,
  Upload,
  Layers,
  ClipboardPaste,
  Undo2,
  Sparkles,
} from 'lucide-react'
import { assign, roles, layout, emptyMap, range, fields, fill, assays, text } from './project.js'
import { fmt } from './math.js'
import { workbook, mapFromSheet } from './read.js'
import { layoutFile, fileName, save } from './output.js'
import { Plate, compactRange } from './Plate.jsx'
import { ChangeBoard } from './ChangeBoard.jsx'
import { useDesk } from './store.jsx'
import {
  Btn,
  Tabs,
  Modal,
  Card,
  Input,
  Field,
  Select,
  Hint,
  Check,
  Table,
  Diffs,
  roleFor,
  clip,
  readFile,
  asOptions,
} from './ui.jsx'
function init(p, selected) {
  const chosen = p.wells.filter((w) => selected.includes(w.well))
  const first = chosen[0] || emptyMap
  const same = chosen.every((w) => Object.keys(emptyMap).every((k) => first[k] === w[k]))
  const value = same && first.role !== 'unassigned' ? fields(first) : { ...emptyMap, role: 'sample' }
  return {
    ...value,
    reps: 2,
    axis: 'horizontal',
    order: 'row',
    split: false,
    reverseRows: false,
    reverseCols: false,
    snake: false,
    start: 1,
    prefix: 'S',
    xs: '',
    names: '',
    makeZero: true,
  }
}
export function LayoutEditor() {
  const { doc, p, pa, selected, setSelected, patchPlate, open, notice, applyEdits } = useDesk()
  const [kind, setKind] = useState('mark'),
    [data, setData] = useState(() => init(p, selected)),
    [area, setArea] = useState(compactRange(p, selected))
  const [reason, setReason] = useState(''),
    [targets, setTargets] = useState([]),
    [err, setErr] = useState('')
  const family = assays[doc.mode].family,
    cal = family === 'cal',
    cell = ['viability', 'radical'].includes(family)
  const allowed = roleFor(doc.mode),
    multi = kind === 'fill'
  const sel = selected.join(',')
  useEffect(() => {
    setArea(compactRange(p, selected))
    setErr('')
    setReason('')
    if (kind === 'mark') setData(init(p, selected))
  }, [sel, p, kind])
  const update = (obj) => setData((x) => ({ ...x, ...obj }))
  const field = (k, label, options = {}, note) => (
    <Field label={label} note={note}>
      <Input value={data[k]} set={(v) => update({ [k]: v })} maxLength={80} {...options} />
    </Field>
  )
  const drop = (k, label, options) => (
    <Field label={label}>
      <Select options={options} value={data[k]} set={(v) => update({ [k]: v })} />
    </Field>
  )
  const role = multi && !['std', 'sample'].includes(data.role) ? 'sample' : data.role
  const standard = role === 'std',
    sample = role === 'sample'
  const candidate = useMemo(() => {
    try {
      const list = range(area, p)
      const keys = new Set(list)
      const prev = p.wells.filter((w) => keys.has(w.well))
      let edits
      if (kind === 'fill') {
        if (!Number.isInteger(+data.start) || +data.start < 0 || +data.start > 99999)
          throw Error('起始编号须为非负整数')
        edits = fill(p, {
          ...data,
          role,
          xs: standard || cell ? data.xs : '',
          range: area,
          lo: null,
          hi: null,
          x: null,
          dil: standard ? 1 : data.dil,
          ctrl: '',
          ...(!standard ? { ctrl: data.ctrl } : {}),
        })
      } else if (kind === 'dil') {
        if (!prev.every((w) => ['sample', 'qc'].includes(w.role))) throw Error('请选择已分配的样本或质控孔')
        edits = prev.map((w) => ({ well: w.well, ...fields({ ...w, dil: data.dil }) }))
      } else if (kind === 'exclude') return { list, prev, edits: [] }
      else {
        if ((sample || role === 'qc') && !text(data.name)) throw Error('请给这组孔起一个名称')
        edits = list.map((well) => ({ well, ...fields(data) }))
      }
      assign(p, edits)
      return { list, prev, edits }
    } catch (e) {
      return { err: e.message, edits: [] }
    }
  }, [data, p, kind, role, area])
  function setMode(v) {
    if (v === 'fill') setData((d) => ({ ...init(p, []), role: d.role === 'std' ? 'std' : 'sample' }))
    setKind(v)
    setErr('')
    setTargets([])
  }
  function confirm() {
    try {
      if (candidate.err) throw Error(candidate.err)
      const { edits, list } = candidate
      if (kind === 'exclude') {
        if (!reason.trim()) throw Error('请填写排除原因')
        patchPlate(
          {
            ...p,
            wells: p.wells.map((w) => (list.includes(w.well) ? { ...w, exclude: text(reason, 300) } : w)),
          },
          '排除 ' + clip(area, 150) + ' · ' + reason,
        )
      } else
        applyEdits(
          edits,
          {},
          (kind === 'fill'
            ? '规则填充 ' +
              (data.axis === 'horizontal' ? '横向' : '纵向') +
              data.reps +
              ' 孔 ' +
              (data.split ? '跨区' : '相邻') +
              ' ' +
              (data.order === 'row' ? '先行' : '先列') +
              (data.reverseRows ? ' ↑' : ' ↓') +
              (data.reverseCols ? ' ←' : ' →') +
              (data.snake ? ' 蛇形' : '')
            : kind === 'dil'
              ? '调整倍数'
              : '分配孔位') +
            ' ' +
            clip(area, 95) +
            ' · ' +
            (data.name || roles[role]) +
            ' / ' +
            edits.length +
            ' 孔',
          [p.id, ...targets],
          kind === 'dil',
        )
      setSelected(list)
      setTargets([])
      setErr('')
      notice(
        '已更新 ' +
          list.length +
          ' 个孔' +
          (targets.length && kind !== 'exclude' ? '，已同步到其他 ' + targets.length + ' 块板' : ''),
      )
    } catch (e) {
      setErr(e.message)
    }
  }
  function resetExcluded() {
    if (!candidate.list) return
    patchPlate(
      { ...p, wells: p.wells.map((w) => (candidate.list.includes(w.well) ? { ...w, exclude: '' } : w)) },
      '恢复 ' + clip(area, 130),
    )
    notice('已恢复选区内的排除孔')
  }
  const refs = (roleName) =>
    [...new Set(p.wells.filter((w) => roleName.includes(w.role)).map((w) => w.name))].filter(Boolean)
  const bgNames = refs(doc.cfg.zeroBackground ? ['zero', 'blank'] : ['blank']),
    ctrlNames = refs(doc.mode === 'ldh' ? ['baseline', 'maximum'] : ['ctrl'])
  const checkLabel =
    kind === 'exclude'
      ? '记录排除'
      : kind === 'fill'
        ? '应用填充'
        : kind === 'dil'
          ? '更新倍数'
          : '应用到选区'
  const matched = pa.measured.filter((w) => selected.includes(w.well))
  return (
    <div className="plcolumns editor">
      <div className="plstack">
        <Plate edit />
        <div className="plrow edittools">
          <Btn icon={FileUp} onClick={() => open('layoutfile')}>
            导入布板图
          </Btn>
          <Btn
            icon={Save}
            onClick={() =>
              save(
                fileName(p.name) + '-布板.json',
                JSON.stringify(layoutFile(p), null, 2),
                'application/json',
              )
            }
          >
            存为模板
          </Btn>
          {doc.plates.length > 1 && (
            <Btn icon={Layers} onClick={() => open('sync')}>
              复用到其他板
            </Btn>
          )}
          <Btn icon={Sparkles} tone="soft" onClick={() => open('assist')}>
            布板助手
          </Btn>
        </div>
        <Card icon={ScanLine} title="选区明细" sub={selected.length + ' 孔'}>
          <Table
            headers={['孔位', '类型', '名称', '主读数', '参考', '校正', '来源', '排除原因']}
            rows={matched.map((w) => [
              w.well,
              roles[w.role],
              w.name || '—',
              w.raw,
              w.aux,
              fmt(w.signal),
              w.src || '—',
              w.exclude || '—',
            ])}
            empty="在上方选择一个或多个孔"
            size={8}
            select={(i) => setSelected([matched[i].well])}
          />
        </Card>
      </div>
      <Card
        title="设置孔位"
        icon={SquarePen}
        tools={
          <Btn tone="link" small icon={CheckCheck} onClick={() => open('confirm')}>
            核对整板
          </Btn>
        }
        className="plextra"
      >
        <Tabs
          items={{ mark: '分配', fill: '规则填充', ...(cal ? { dil: '倍数' } : {}), exclude: '排除' }}
          active={kind}
          choose={setMode}
          label="编辑方式"
        />
        <div className="plform">
          <Field label="孔位范围" className="full">
            <div className="plrow">
              <Input
                placeholder="A1:B2 或 A1,A3"
                value={area}
                set={(v) => {
                  setArea(v)
                  setErr('')
                }}
              />
              <Btn
                onClick={() => {
                  try {
                    setSelected(range(area, p))
                  } catch (e) {
                    setErr(e.message)
                  }
                }}
                icon={SquareDashedMousePointer}
              >
                定位
              </Btn>
            </div>
          </Field>
          {['mark', 'fill'].includes(kind) && (
            <>
              <Field label="孔位类型">
                <Select
                  options={multi ? (cal ? { std: '标准品', sample: '样本' } : { sample: '样本' }) : allowed}
                  value={role}
                  set={(role) => update({ ...emptyMap, role, xs: '', names: '' })}
                />
              </Field>
              {!multi &&
                !['unassigned', 'skip'].includes(role) &&
                field('name', '组名 / 样本名', {
                  placeholder: standard ? '默认按浓度命名' : sample ? '同名同条件合并' : '可选',
                })}
              {!multi && standard && field('x', '标准浓度 (' + doc.cfg.unit + ')', { inputMode: 'decimal' })}
              {!multi &&
                sample &&
                cell &&
                field('x', '处理浓度 (' + doc.cfg.unit + ')', { placeholder: '非剂量实验留空' })}
              {multi && (
                <>
                  <Examples key={area} p={p} area={area} current={data} update={update} />
                  {field('reps', '技术复孔数', { type: 'number', min: 1, max: 24 })}
                  {drop('axis', '复孔方向', { horizontal: '横向 →', vertical: '纵向 ↓' })}
                  {drop('order', '组间顺序', {
                    row: '先行后列 ' + (data.reverseCols ? '←' : '→') + ' ' + (data.reverseRows ? '↑' : '↓'),
                    col: '先列后行 ' + (data.reverseRows ? '↑' : '↓') + ' ' + (data.reverseCols ? '←' : '→'),
                  })}
                  <div className="full plrow">
                    <Check value={data.reverseRows} set={(reverseRows) => update({ reverseRows })}>
                      从下往上
                    </Check>
                    <Check value={data.reverseCols} set={(reverseCols) => update({ reverseCols })}>
                      从右往左
                    </Check>
                    <Check value={data.snake} set={(snake) => update({ snake })}>
                      蛇形折返
                    </Check>
                  </div>
                  <div className="full">
                    <Check value={data.split} set={(split) => update({ split })}>
                      跨区配对，例如 A1 与 A7
                    </Check>
                  </div>
                  {!standard && (
                    <>
                      {field('prefix', '编号前缀')}
                      {field('start', '起始编号', { type: 'number', min: 0 })}
                      <Field
                        label="自定义名称（可选）"
                        className="full"
                        note="每行一组或逗号分隔，留空时自动编号"
                      >
                        <textarea
                          rows={2}
                          value={data.names}
                          onChange={(e) => update({ names: e.target.value })}
                          placeholder="S01, S02, S03…"
                        />
                      </Field>
                    </>
                  )}
                  {(standard || cell) && (
                    <Field
                      label={(standard ? '标准浓度' : '各组浓度，可留空') + ' (' + doc.cfg.unit + ')'}
                      className="full"
                    >
                      <textarea
                        rows={2}
                        value={data.xs}
                        onChange={(e) => update({ xs: e.target.value })}
                        placeholder="按实际布板顺序，以空格分隔"
                      />
                    </Field>
                  )}
                  {standard && (
                    <div className="full">
                      <Check value={data.makeZero} set={(makeZero) => update({ makeZero })}>
                        数值 0 分配为零标准
                      </Check>
                    </div>
                  )}
                </>
              )}
              {['baseline', 'maximum'].includes(role) && (
                <small className="full">
                  同系列的自发释放与最大释放要使用同一个组名。样本指定这个名称作为配对对照。
                </small>
              )}
              {['sample', 'ctrl', 'qc'].includes(role) &&
                field('series', '处理系列', { placeholder: cell ? '不同曲线分开命名' : '选填' })}
              {cal && ['sample', 'qc'].includes(role) && field('dil', '稀释倍数', { inputMode: 'decimal' })}
              {role === 'qc' && (
                <>
                  {field('lo', '质控下限')}
                  {field('hi', '质控上限')}
                  <small className="full">上下限对应输出单位 {doc.cfg.display || doc.cfg.unit}。</small>
                </>
              )}
              {(!['blank', 'zero', 'info', 'skip', 'unassigned'].includes(role) ||
                (role === 'zero' && !doc.cfg.zeroBackground)) &&
                doc.cfg.background === 'required' && (
                  <>
                    {field('bg', '匹配的背景组', {
                      placeholder: bgNames.length > 1 ? '需指定' : '唯一时自动匹配',
                      list: 'pl-bgnames',
                    })}
                    <datalist id="pl-bgnames">
                      {bgNames.map((t) => (
                        <option key={t} value={t} />
                      ))}
                    </datalist>
                  </>
                )}
              {sample && !cal && (
                <>
                  {field('ctrl', doc.mode === 'ldh' ? '配对对照名称' : '匹配的参考组', {
                    placeholder: ctrlNames.length > 1 ? '需指定' : '唯一时自动匹配',
                    list: 'pl-ctrls',
                  })}
                  <datalist id="pl-ctrls">
                    {ctrlNames.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </>
              )}
            </>
          )}
          {kind === 'dil' && field('dil', '仅修改稀释倍数')}
          {kind === 'exclude' && (
            <Field label="排除原因" className="full" note="保留原始读数。排除操作将计入记录。">
              <textarea
                value={reason}
                rows={3}
                maxLength={300}
                placeholder="请输入原因"
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
          )}
        </div>
        {kind !== 'exclude' && doc.plates.length > 1 && (
          <BoardPicker edits={candidate.edits} dilution={kind === 'dil'} ids={targets} set={setTargets} />
        )}
        {candidate.err ? (
          <small className="warntext">{candidate.err}</small>
        ) : (
          <>
            <span className="plmuted">确认前预览 · {candidate.list.length} 孔</span>
            {candidate.edits.length > 3 && <ChangeBoard p={p} edits={candidate.edits} open={false} />}
            <Diffs p={p} edits={candidate.edits} />
          </>
        )}
        {err && <Hint tone="warn">{err}</Hint>}
        <div className="plrow">
          <Btn tone="primary" icon={CheckCheck} disabled={!!candidate.err} onClick={confirm}>
            {checkLabel}
          </Btn>
          {kind === 'exclude' && (
            <Btn icon={Undo2} disabled={!candidate.prev?.some((w) => w.exclude)} onClick={resetExcluded}>
              恢复
            </Btn>
          )}
        </div>
        <small>相同角色、名称和条件的孔视为技术复孔。修改后会立即重算，可在顶部撤销。</small>
      </Card>
    </div>
  )
}
export function LayoutDialog() {
  const { p, modal, close, applyEdits, notice } = useDesk()
  const sync = modal === 'sync',
    picker = useRef(null)
  const [content, setContent] = useState(''),
    [metas, setMetas] = useState([]),
    [sheet, setSheet] = useState(0),
    [edits, setEdits] = useState(sync ? layout(p) : []),
    [error, setError] = useState('')
  const [targets, setTargets] = useState([])
  function parse(meta) {
    setEdits([])
    setError('')
    setTargets([])
    try {
      let a
      if (meta?.format === 'platelens-layout/1') {
        if (
          meta.rows !== p.rows ||
          meta.cols !== p.cols ||
          !Array.isArray(meta.edits) ||
          meta.edits.length !== p.wells.length
        )
          throw Error('模板孔板规格不符')
        a = meta.edits.map((w) => ({ well: w.well, ...fields(w) }))
      } else a = mapFromSheet(meta, p)
      assign(p, a)
      setEdits(a)
    } catch (e) {
      setError(e.message)
    }
  }
  async function read(file) {
    if (!file) return
    setEdits([])
    setError('')
    setMetas([])
    setSheet(0)
    try {
      readFile(file, 20)
      if (/\.json$/i.test(file.name)) {
        const obj = JSON.parse(await file.text())
        if (obj?.format !== 'platelens-layout/1') throw Error('请选择布板模板 JSON')
        parse(obj)
        return
      }
      const list = workbook(new Uint8Array(await file.arrayBuffer()), file.name)
      if (!list.length) throw Error('没有可读取的工作表')
      setMetas(list)
      parse(list[0])
    } catch (e) {
      setError(e.message)
    }
  }
  function accept() {
    try {
      applyEdits(
        edits,
        {},
        sync ? '复用 ' + p.id + ' 布板' : '导入布板图 · ' + edits.length + ' 孔',
        sync ? targets : [p.id, ...targets],
      )
      notice('布板已更新，原始读数与排除记录保留')
      close()
    } catch (e) {
      setError(e.message)
    }
  }
  return (
    <Modal
      title={sync ? '复用本板布板' : '导入布板图'}
      icon={LayoutGrid}
      close={close}
      wide
      onDrop={sync ? null : (files) => read(files[0])}
      footer={
        <>
          <Btn onClick={close}>取消</Btn>
          <Btn tone="primary" disabled={!edits.length || (sync && !targets.length)} onClick={accept}>
            确认应用
          </Btn>
        </>
      }
    >
      {sync ? (
        <Hint>
          来源板为 {p.id} · {p.name}。请选择目标板。空白、未使用和待分配位置也会覆盖。
        </Hint>
      ) : (
        <>
          <Hint>
            可选择模板 JSON、Excel、CSV
            或粘贴布板图。长表可用「孔位、角色、名称、浓度、稀释倍数」。矩阵中的标准品使用
            STD:浓度，空白格保持原分配。
          </Hint>
          <input
            hidden
            ref={picker}
            type="file"
            accept=".xlsx,.xls,.json,.csv,.tsv,.txt"
            onChange={(e) => {
              read(e.target.files[0])
              e.target.value = ''
            }}
          />
          <div className="plrow">
            <Btn icon={Upload} onClick={() => picker.current.click()}>
              选择布板文件
            </Btn>
            {metas.length > 1 && (
              <Select
                aria-label="布板工作表"
                options={asOptions(metas, (m) => m.sheet)}
                value={sheet}
                set={(v) => {
                  setSheet(v)
                  parse(metas[+v])
                }}
              />
            )}
          </div>
          <textarea
            rows={4}
            value={content}
            onChange={(e) => {
              setContent(e.target.value)
              setEdits([])
              setError('')
            }}
            placeholder={'孔位\t角色\t名称\nA1\t背景孔\tBlank\nA2\t样本\tS01'}
          />
          <div className="plrow">
            <Btn
              icon={ClipboardPaste}
              disabled={!content.trim()}
              onClick={() => {
                try {
                  setMetas([])
                  parse(workbook(content)[0])
                } catch (e) {
                  setError(e.message)
                }
              }}
            >
              识别粘贴内容
            </Btn>
          </div>
        </>
      )}
      {error && <Hint tone="warn">{error}</Hint>}
      {edits.length > 0 && <BoardPicker edits={edits} sync={sync} ids={targets} set={setTargets} />}
      {!sync && edits.length > 0 && (
        <>
          <b>将更新 {edits.length} 个孔</b>
          {edits.length > 3 && <ChangeBoard p={p} edits={edits} />}
          <Diffs p={p} edits={edits} />
        </>
      )}
    </Modal>
  )
}
