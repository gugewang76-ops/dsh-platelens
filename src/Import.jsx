import { ColumnMapper } from './ColumnMapper.jsx'
import { template } from './lesson.js'
import { demo } from './demo.js'
import React, { useState, useEffect, useMemo, useRef } from 'react'
import { Upload, FileSpreadsheet, ClipboardPaste, ArrowRight, Download, ScanLine, Table2 } from 'lucide-react'
import { restore, assays, shapes, settings, roles } from './project.js'
import { finite } from './math.js'
import { workbook, columnName, manualBlock, cellIndex, mapFromSheet } from './read.js'
import { save, excel } from './output.js'
import { convertTime, unitNames } from './timing.js'
import { pairByChannel, parseSheets, summary, selectBlock, materialize, reshape } from './ingest.js'
import {
  Btn,
  Tabs,
  Field,
  Check,
  Select,
  Input,
  Modal,
  Hint,
  Table,
  Pager,
  asOptions,
  channels,
  readFile,
  clip,
} from './ui.jsx'
import { useDesk } from './store.jsx'
const shapesList = Object.fromEntries(
  Object.entries(shapes).map(([k, [r, c]]) => [k, k + ' 孔 · ' + r + ' × ' + c]),
)
const modes = Object.fromEntries(Object.entries(assays).map(([k, a]) => [k, a.title]))
const kindName = { long: '孔位长表', matrix: '矩阵', transpose: '转置矩阵' }
const limit = 20 * 1024 * 1024
const empty = { metas: [], errors: [], blocks: [], maps: [] }
const caption = (b, i) => '区域 ' + (i + 1) + ' · ' + b.p.name + ' / ' + b.area
function SourcePreview({ data, add, replaceColumns }) {
  const [kind, setKind] = useState('matrix')
  const [page, setPage] = useState(0),
    [sheet, setSheet] = useState(0),
    [start, setStart] = useState('B2'),
    [shape, setShape] = useState('96'),
    [trans, setTrans] = useState(false),
    [error, setError] = useState('')
  const [offset, move] = useState(0)
  const meta = data.metas[sheet] || data.metas[0]
  const width = useMemo(() => meta?.grid.reduce((n, row) => Math.max(n, row.length), 0) || 0, [meta])
  const columns = Array.from({ length: Math.max(0, Math.min(12, width - offset)) }, (_, i) =>
    columnName(offset + i),
  )
  if (!meta) return null
  function insert() {
    try {
      const { r, c } = cellIndex(start)
      add({ ...manualBlock(meta, r, c, ...shapes[shape], trans), origin: meta })
      setError('')
    } catch (e) {
      setError(e.message)
    }
  }
  return (
    <details open={!data.blocks.length} className="pldetails">
      <summary>手动选取读数区域 · 查看原表</summary>
      <Tabs
        items={{ matrix: '矩阵区域', columns: '按列指定' }}
        active={kind}
        choose={(v) => {
          setKind(v)
          setError('')
        }}
        label="原表识别方式"
        small
      />
      <div className="plform">
        <Field label="工作表">
          <Select
            value={sheet}
            options={asOptions(data.metas, (m) => m.file + ' / ' + m.sheet)}
            set={(v) => {
              setPage(0)
              move(0)
              setSheet(v)
              setError('')
            }}
          />
        </Field>
        {kind === 'matrix' && (
          <>
            <Field label="左上角数据单元格">
              <Input value={start} set={setStart} />
            </Field>
            <Field label="板型">
              <Select value={shape} options={shapesList} set={setShape} />
            </Field>
            <Check value={trans} set={setTrans}>
              转置矩阵
            </Check>
          </>
        )}
      </div>
      {kind === 'columns' && (
        <ColumnMapper
          key={sheet}
          meta={meta}
          width={width}
          apply={replaceColumns}
          existing={data.blocks.filter((b) => b.origin === meta).length}
        />
      )}
      <div className="plrow spread">
        <small>{kind === 'columns' ? '原始工作表 · 对照行号和列字母' : '选择单元格可设置读数起点。'}</small>
        {width > 12 && (
          <div className="plrow">
            <Btn small disabled={!offset} onClick={() => move(Math.max(offset - 12, 0))}>
              前 12 列
            </Btn>
            <small>
              {columns[0]} – {columns.at(-1)} / {columnName(width - 1)}
            </small>
            <Btn small disabled={offset + 12 >= width} onClick={() => move(offset + 12)}>
              后 12 列
            </Btn>
          </div>
        )}
        {kind === 'matrix' && (
          <Btn onClick={insert} icon={ScanLine}>
            添加此区域
          </Btn>
        )}
      </div>
      {error && <Hint tone="warn">{error}</Hint>}
      <Table
        size={8}
        headers={['行', ...columns]}
        rows={meta.grid.slice(page * 8, page * 8 + 8).map((row, i) => [
          page * 8 + i + 1,
          ...columns.map((l, c) => {
            const place = l + (page * 8 + i + 1)
            return kind === 'columns' ? (
              clip(row[offset + c] ?? '·', 25)
            ) : (
              <button
                className="plcell"
                aria-pressed={place === start}
                title={place}
                key={c}
                onClick={() => setStart(place)}
              >
                {clip(row[offset + c] ?? '·', 25)}
              </button>
            )
          }),
        ])}
      />
      <Pager n={page} total={meta.grid.length} size={8} set={setPage} />
    </details>
  )
}
function Block({ b, i, s, patch, blocks, channel, maps }) {
  const [expanded, setExpanded] = useState(false)
  const stats = useMemo(() => summary(b), [b])
  const label = caption(b, i),
    ref = blocks[Number(s.second)]
  const checked = useMemo(() => {
    if (!s.mapMeta || !s.enabled) return null
    try {
      const edits = mapFromSheet(s.mapMeta, reshape(b, s.shape).p, b.sourcePlate)
      return { edits, lookup: new Map(edits.map((w) => [w.well, w])) }
    } catch (e) {
      return { error: e.message }
    }
  }, [s.mapMeta, s.shape, b, s.enabled])
  const preview = b.p.wells.filter((w) => w.src || checked?.lookup?.has(w.well))
  const mapIndex = maps.indexOf(s.mapMeta)
  return (
    <div className={'plblock ' + (s.enabled ? 'active' : '')}>
      <div className="plrow spread">
        <Check value={s.enabled} set={(enabled) => patch({ enabled })}>
          <strong>{clip(label, 60)}</strong>
        </Check>
        <Btn tone="link" small icon={Table2} onClick={() => setExpanded(!expanded)}>
          {expanded ? '收起' : '预览'}
        </Btn>
      </div>
      <small>
        {b.file} / {b.sheet}　·　{b.timed || kindName[b.type]}　·　{s.shape || b.p.rows * b.p.cols} 孔　·　
        {stats.n} 个有效值　·　{stats.missing} 个空位　·　{stats.invalid} 个异常值
      </small>
      {b.timeLiteral && (
        <small>
          {b.timed || '原始时间'} · {b.timeLiteral}
          {b.timeUnit && !String(b.timeLiteral).includes(b.timeUnit) ? ' (' + b.timeUnit + ')' : ''}
          {b.timeUnit && b.timeUnit !== s.timeUnit ? ' → ' + s.time + ' ' + s.timeUnit : ''}
        </small>
      )}
      {stats.notes.map((note) => (
        <small key={note} className="warntext">
          {note}
        </small>
      ))}
      {s.enabled && (
        <div className="plform slim">
          <Field label="板名">
            <Input maxLength={120} value={s.name} set={(name) => patch({ name })} />
          </Field>
          <Field label="独立实验编号">
            <Input maxLength={80} value={s.run} placeholder="可留空" set={(run) => patch({ run })} />
          </Field>
          <Field label={'时间点 (' + (s.timeUnit || 'h') + ')'}>
            <Input value={s.time} placeholder="可留空" inputMode="decimal" set={(time) => patch({ time })} />
          </Field>
          {b.type === 'long' && (
            <Field label="孔位规格">
              <Select
                value={s.shape}
                options={{ '': '自动 · ' + b.p.rows * b.p.cols + ' 孔', ...shapesList }}
                set={(shape) => patch({ shape })}
              />
            </Field>
          )}
          {maps.length > 0 && (
            <Field
              label="关联布板图（按孔号匹配）"
              className="full"
              note={
                checked?.error ||
                (checked?.edits &&
                  '将采用 ' + checked.edits.length + ' 个孔位设置，覆盖同位置已有标注，可展开预览')
              }
            >
              <Select
                value={mapIndex}
                options={{ '-1': '不套用布板图', ...asOptions(maps, (m) => m.file + ' / ' + m.sheet) }}
                set={(v) => {
                  patch({ mapMeta: maps[+v] || null })
                  if (+v >= 0) setExpanded(true)
                }}
              />
            </Field>
          )}
          {channel !== 'single' && (
            <Field label={channel === 'ratio' ? '配对内参' : '配对参考通道'} className="full">
              <Select
                value={s.second}
                options={{
                  '': stats.aux ? '表内参考列（' + stats.aux + ' 个）' : '请选择另一区域',
                  ...Object.fromEntries(blocks.flatMap((x, n) => (n === i ? [] : [[n, caption(x, n)]]))),
                }}
                set={(second) => patch({ second })}
              />
            </Field>
          )}
        </div>
      )}
      {expanded && (
        <Table
          size={6}
          headers={['孔位', '主读数', '来源单元格', '参考读数', '角色', '名称']}
          rows={preview.map((w) => [
            w.well,
            w.raw,
            w.src,
            s.second !== '' && channel !== 'single'
              ? ref?.p.wells.find((v) => v.well === w.well)?.raw
              : w.aux,
            roles[checked?.lookup?.get(w.well)?.role ?? w.role],
            checked?.lookup?.get(w.well)?.name ?? w.name,
          ])}
        />
      )}
    </div>
  )
}
function PairChannels({ blocks, choices, setChoices, setErr }) {
  const labels = Array.from(new Set(blocks.map((b) => b.channelLabel).filter(Boolean)))
  const [main, pick] = useState(''),
    [other, reference] = useState('')
  if (labels.length < 2) return null
  const options = { '': '请选择', ...Object.fromEntries(labels.map((k) => [k, k])) }
  return (
    <details className="pldetails">
      <summary>按通道批量配对</summary>
      <small>
        选择主通道和参考通道，按板号、独立实验编号、时间与板型逐项匹配。应用后会替换下方勾选与配对，可在导入前修改。
      </small>
      <div className="plrow">
        <Field label="主通道">
          <Select options={options} value={main} set={pick} />
        </Field>
        <Field label="参考通道">
          <Select options={options} value={other} set={reference} />
        </Field>
        <Btn
          tone="soft"
          onClick={() => {
            try {
              setChoices(pairByChannel(blocks, choices, main, other))
              setErr('')
            } catch (e) {
              setErr(e.message)
            }
          }}
        >
          应用配对
        </Btn>
      </div>
    </details>
  )
}
export function ImportDialog() {
  const { doc, close, replace, initialFiles, initialMode, notice, saveProject } = useDesk()
  const [src, setSrc] = useState('file'),
    [data, setData] = useState(empty),
    [choices, setChoices] = useState([]),
    [mode, setMode] = useState(initialMode || doc.mode)
  const [title, setTitle] = useState(''),
    [paste, setPaste] = useState(''),
    [loading, setLoading] = useState(false),
    [err, setErr] = useState(''),
    [append, setAppend] = useState(false),
    [saved, setSaved] = useState(null)
  const [channel, setChannel] = useState(settings(mode).channel),
    [background, setBackground] = useState('required'),
    picker = useRef(null),
    ticket = useRef(0)
  const [clock, setClock] = useState('h'),
    [size, setSize] = useState('96')
  const [page, setPage] = useState(0),
    [bulk, setBulk] = useState('-1')
  const pageSize = 8,
    first = page * pageSize
  const errors = useRef(null),
    candidates = useRef(null)
  useEffect(() => {
    if (err) errors.current?.scrollIntoView({ block: 'nearest' })
  }, [err])
  function fillMap() {
    try {
      const map = data.maps[+bulk]
      const next = choices.map((c, i) => {
        if (!c.enabled) return c
        if (map) {
          const b = data.blocks[i]
          try {
            mapFromSheet(map, reshape(b, c.shape).p, b.sourcePlate)
          } catch (e) {
            throw Error('区域 ' + (i + 1) + ' · ' + e.message)
          }
        }
        return { ...c, mapMeta: map || null }
      })
      setChoices(next)
      setErr('')
    } catch (e) {
      setErr(e.message)
    }
  }
  function changeClock(unit) {
    try {
      const next = choices.map((c, i) => {
        const time = String(c.time).trim()
        const value = data.blocks[i].timeUnit && time ? convertTime(Number(time), c.timeUnit, unit) : time
        if (time && !finite(Number(value))) throw Error('时间请填数字')
        return { ...c, time: value, timeUnit: unit }
      })
      setChoices(next)
      setClock(unit)
      setErr('')
    } catch (e) {
      setErr(e.message)
    }
  }
  const activeChannel = append ? doc.cfg.channel : channel
  const count = choices.filter((c) => c.enabled).length
  function parse(metas) {
    const all = parseSheets(metas)
    if (all.lesson) {
      setMode(all.lesson)
      setChannel(demo(all.lesson).cfg.channel)
      setBackground('required')
      setAppend(false)
    }
    setData(all)
    setClock(all.timeUnit)
    setChoices(
      all.blocks.map((b) => ({
        ...selectBlock(b, all.timeUnit),
        enabled: !!all.lesson || all.blocks.length === 1,
      })),
    )
    setTitle(metas[0]?.file.replace(/\.\w+$/, '') || '')
    if (!all.blocks.length && !all.errors.length)
      setErr('未自动定位到完整的板读数，可手动选取矩阵区域或按列指定长表字段')
  }
  function reset() {
    setPage(0)
    setBulk('-1')
    setData(empty)
    setSaved(null)
    setChoices([])
    setTitle('')
    setErr('')
    setLoading(false)
    ticket.current++
  }
  async function files(input) {
    const list = Array.from(input || [])
    if (!list.length) return
    reset()
    setSrc('file')
    setLoading(true)
    const id = ticket.current
    try {
      if (list.length === 1 && /\.json$/i.test(list[0].name)) {
        const d = restore(await readFile(list[0], 100).text())
        if (ticket.current === id) setSaved(d)
        return
      }
      if (list.length > 30 || list.reduce((k, f) => k + f.size, 0) > limit * 2)
        throw Error('单次最多 30 个文件、合计 40 MB')
      const metas = []
      for (const file of list) {
        if (!/\.(csv|tsv|xlsx|xls|txt)$/i.test(file.name))
          throw Error('请选择 Excel、CSV、TSV、TXT 或单个 PlateLens 项目 JSON')
        const raw = await readFile(file, 20).arrayBuffer()
        if (ticket.current !== id) return
        metas.push(...workbook(new Uint8Array(raw), file.name))
        if (metas.length > 128) throw Error('工作表超过 128 页，请拆分导入')
      }
      parse(metas)
    } catch (e) {
      if (ticket.current === id) setErr('读取失败。' + e.message)
    } finally {
      if (ticket.current === id) setLoading(false)
    }
  }
  useEffect(() => {
    if (initialFiles?.length) files(initialFiles)
  }, [])
  function pasteTable() {
    reset()
    try {
      parse(workbook(paste))
    } catch (e) {
      setErr(e.message)
    }
  }
  function add(b) {
    if (data.blocks.length >= 128) throw Error('区域已达上限')
    if (
      data.blocks.some(
        (x) => x.file === b.file && x.sheet === b.sheet && x.area === b.area && x.type === b.type,
      )
    )
      throw Error('此区域已在列表中')
    setPage(Math.floor(data.blocks.length / pageSize))
    setData({ ...data, blocks: [...data.blocks, b] })
    setChoices([...choices, { ...selectBlock(b, clock), enabled: true }])
    setErr('')
  }
  function replaceColumns(meta, blocks) {
    const kept = data.blocks.flatMap((b, i) => (b.origin === meta ? [] : [i]))
    if (kept.length + blocks.length > 128) throw Error('区域已达上限')
    const refs = new Map(kept.map((i, k) => [i, k]))
    const prior = kept.map((i) => {
      const c = choices[i],
        index = refs.get(+c.second)
      return {
        ...c,
        second: c.second !== '' && index != null ? String(index) : '',
        mapMeta: c.mapMeta === meta ? null : c.mapMeta,
      }
    })
    const list = [...kept.map((i) => data.blocks[i]), ...blocks.map((b) => ({ ...b, origin: meta }))]
    const unit =
      !kept.length && blocks[0].timeUnit && blocks.every((b) => b.timeUnit === blocks[0].timeUnit)
        ? blocks[0].timeUnit
        : clock
    const next = [...prior, ...blocks.map((b) => ({ ...selectBlock(b, unit), enabled: blocks.length === 1 }))]
    const prefix = meta.file + ' / ' + meta.sheet + ' · '
    setPage(Math.floor(kept.length / pageSize))
    setBulk('-1')
    setClock(unit)
    setData({
      ...data,
      blocks: list,
      maps: data.maps.filter((m) => m !== meta),
      errors: data.errors.filter((e) => !e.startsWith(prefix)),
    })
    setChoices(next)
    setErr('')
    requestAnimationFrame(() => candidates.current?.scrollIntoView({ block: 'start' }))
  }
  function ready() {
    try {
      if (saved) {
        replace(saved, 'home')
        return
      }
      const d = materialize(
        doc,
        data.blocks,
        choices,
        append ? doc.mode : mode,
        activeChannel,
        title,
        background,
        append,
      )
      replace(d, 'layout', append ? doc.plates.length : 0)
      notice('已导入 ' + count + ' 个读数区域，请核对布板与校正方式')
    } catch (e) {
      setErr(e.message)
    }
  }
  function changeMode(v) {
    setMode(v)
    setChannel(settings(v).channel)
  }
  return (
    <Modal
      title="导入数据"
      close={close}
      wide
      icon={FileSpreadsheet}
      onDrop={files}
      footer={
        <>
          <span className="grow plmuted">
            {loading
              ? '正在从本地读取…'
              : saved
                ? '恢复保存的项目'
                : count
                  ? '已选 ' + count + ' 个主读数区域'
                  : '仅在本机识别'}
          </span>
          <Btn onClick={close}>取消</Btn>
          <Btn tone="primary" disabled={loading || (!saved && !count)} onClick={ready} icon={ArrowRight}>
            {saved ? '打开项目' : append ? '追加孔板' : '导入并核对'}
          </Btn>
        </>
      }
    >
      {!doc.demo && (
        <div className="plrow spread">
          <small>导入新项目会替换当前视图，可以撤销。关闭页面前请保存项目。</small>
          <Btn small onClick={saveProject}>
            保存当前项目
          </Btn>
        </div>
      )}
      <div className="plrow spread">
        <Tabs
          label="导入方式"
          items={{ file: '上传文件', paste: '粘贴表格' }}
          active={src}
          choose={(v) => {
            reset()
            setSrc(v)
          }}
        />
        <div className="plrow">
          <Select
            aria-label="空白长表板型"
            options={Object.fromEntries(Object.keys(shapes).map((x) => [x, x + ' 孔']))}
            value={size}
            set={setSize}
          />
          <Btn
            icon={Download}
            small
            tone="link"
            onClick={() => save('PlateLens-' + size + '孔空白长表.xlsx', excel(template(size)))}
          >
            下载空白长表
          </Btn>
        </div>
      </div>
      <input
        type="file"
        multiple
        accept=".xlsx,.xls,.csv,.tsv,.txt,.json"
        hidden
        ref={picker}
        onChange={(e) => {
          files(e.target.files)
          e.target.value = ''
        }}
      />
      {src === 'file' ? (
        <button
          className={'pldrop ' + (data.metas.length || saved ? 'slim' : '')}
          onClick={() => picker.current.click()}
          disabled={loading}
        >
          <Upload size={25} />
          <strong>{data.metas.length || saved ? '重新选择文件' : '选择文件，或拖放到这里'}</strong>
          <small>Excel、CSV、TSV、TXT 单个 ≤ 20 MB，项目 JSON ≤ 100 MB</small>
        </button>
      ) : (
        <>
          <textarea
            value={paste}
            rows={5}
            maxLength={5000000}
            onChange={(e) => {
              reset()
              setPaste(e.target.value)
            }}
            placeholder={
              '粘贴 Excel 矩阵或孔位长表，可包含表头\n孔位\t主读数\t角色\t名称\nA1\t0.057\t背景孔\t空白\nA2\t0.302\t样本\tS01'
            }
          />
          <Btn icon={ClipboardPaste} tone="soft" disabled={!paste.trim()} onClick={pasteTable}>
            识别粘贴数据
          </Btn>
        </>
      )}
      {saved ? (
        <Hint tone="ok">
          {saved.title} · {assays[saved.mode].title} · {saved.plates.length} 块板 ·{' '}
          {saved.demo ? '模拟数据' : '已保存项目'}
        </Hint>
      ) : (
        data.metas.length > 0 && (
          <>
            {data.lesson && (
              <Hint>模拟练习 · 已按工作表标识带入示例参数，请核对实际读数。请勿用练习表填报真实数据。</Hint>
            )}
            {!doc.demo && !data.lesson && (
              <Check value={append} set={setAppend}>
                追加到当前项目，沿用当前分析类型和参数
              </Check>
            )}
            {!append ? (
              <div className="plform">
                <Field label="实验类型">
                  <Select options={modes} disabled={!!data.lesson} value={mode} set={changeMode} />
                </Field>
                <Field label="项目名称">
                  <Input value={title} set={setTitle} maxLength={120} placeholder={assays[mode].title} />
                </Field>
                <Field label="通道处理">
                  <Select options={channels} value={channel} disabled={mode === 'dual'} set={setChannel} />
                </Field>
                <Field label="背景处理">
                  <Select
                    options={{ required: '按布板匹配并扣除', none: '不扣除或已经扣除' }}
                    value={background}
                    set={setBackground}
                  />
                </Field>
              </div>
            ) : (
              <Hint>
                {assays[doc.mode].title} · {channels[activeChannel]} ·{' '}
                {doc.cfg.background === 'none' ? '不扣背景' : '匹配背景'}
              </Hint>
            )}
            <div className="plrow spread">
              <h4 ref={candidates}>{data.blocks.length} 个候选区域</h4>
              {choices.length > 1 && (
                <Btn
                  tone="link"
                  small
                  onClick={() =>
                    setChoices(choices.map((c) => ({ ...c, enabled: count !== choices.length })))
                  }
                >
                  {count === choices.length ? '取消全选' : '全部设为主读数'}
                </Btn>
              )}
            </div>
            {data.blocks.some((b) => b.timeLiteral || b.p.time != null) ||
            (mode === 'time' && choices.length) ? (
              <div className="plrow">
                <Field label="导入时间单位">
                  <Select options={unitNames} value={clock} set={changeClock} />
                </Field>
                <small className="grow">
                  带单位的时间会换算，裸数字按所选单位解释。
                  {append ? '追加时将统一换算至 ' + doc.cfg.timeUnit + '。' : ''}请核对每个时间点。
                </small>
              </div>
            ) : null}
            {activeChannel !== 'single' && (
              <PairChannels blocks={data.blocks} choices={choices} setChoices={setChoices} setErr={setErr} />
            )}
            {data.maps.length > 0 && (
              <Hint>
                另发现 {data.maps.length}{' '}
                张可能的布板图。请在对应的主读数区域确认是否关联，同一工作簿中的分组不会自动套用。
              </Hint>
            )}
            {data.maps.length > 0 && count > 1 && (
              <div className="plrow">
                <Select
                  aria-label="为已选板指定布板图"
                  value={bulk}
                  options={{
                    '-1': '取消关联布板图',
                    ...asOptions(data.maps, (m) => m.file + ' / ' + m.sheet),
                  }}
                  set={setBulk}
                />
                <Btn small tone="soft" onClick={fillMap}>
                  应用到已选 {count} 个区域
                </Btn>
              </div>
            )}
            {data.errors.map((e, i) => (
              <Hint key={i} tone="warn">
                {e}
              </Hint>
            ))}
            {data.blocks.length > 1 && (
              <small>
                只勾选主读数。参考区域在各主读数下方单独配对。时间和实验编号可能取自文件名，请逐项核对。
              </small>
            )}
            <Pager n={page} set={setPage} size={pageSize} total={data.blocks.length} />
            {data.blocks.map(
              (b, i) =>
                i >= first &&
                i < first + pageSize && (
                  <Block
                    key={i}
                    i={i}
                    b={b}
                    s={choices[i]}
                    channel={activeChannel}
                    patch={(obj) => {
                      setErr('')
                      setChoices((arr) => arr.map((c, n) => (n === i ? { ...c, ...obj } : c)))
                    }}
                    blocks={data.blocks}
                    maps={data.maps}
                  />
                ),
            )}
            <Pager n={page} set={setPage} size={pageSize} total={data.blocks.length} />
            <SourcePreview data={data} add={add} replaceColumns={replaceColumns} />
          </>
        )
      )}
      {err && (
        <div ref={errors}>
          <Hint tone="warn">{err}</Hint>
        </div>
      )}
    </Modal>
  )
}
