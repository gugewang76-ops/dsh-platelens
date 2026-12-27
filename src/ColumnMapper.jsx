import React, { useState, useMemo } from 'react'
import { TableProperties } from 'lucide-react'
import { columnGuess, columnName, manualColumns } from './read.js'
import { Btn, Input, Select, Field, Hint, Check, Table, clip } from './ui.jsx'
import { roles } from './project.js'

const basics = { well: '孔号列 *', raw: '主读数列 *', aux: '参考读数列', name: '样本名称列' }
const rest = {
  role: '孔位角色列',
  series: '分组列',
  x: '浓度列',
  dil: '稀释倍数列',
  bg: '背景名称列',
  ctrl: '参考组列',
  lo: '质控下限列',
  hi: '质控上限列',
  plate: '板号列',
  run: '独立实验列',
  time: '时间列',
  channel: '通道列',
}
export function ColumnMapper({ meta, width, apply, existing }) {
  const initial = useMemo(() => columnGuess(meta), [meta])
  const [first, setFirst] = useState(initial.first),
    [last, setLast] = useState(meta.grid.length)
  const [headers, setHeaders] = useState(initial.h),
    [comma, setComma] = useState(false)
  const [preview, setPreview] = useState(null),
    [err, setErr] = useState('')
  const options = useMemo(() => {
    const titles = meta.grid[+first - 2] || [],
      data = meta.grid[+first - 1] || []
    return {
      '': '不指定',
      ...Object.fromEntries(
        Array.from({ length: width }, (_, i) => [
          i,
          columnName(i) + ' · ' + clip(titles[i] ?? '无表头', 22) + ' / ' + clip(data[i] ?? '空', 16),
        ]),
      ),
    }
  }, [meta, first, width])
  function clear() {
    setPreview(null)
    setErr('')
  }
  const fields = (items) =>
    Object.entries(items).map(([k, t]) => (
      <Field key={k} label={t}>
        <Select
          options={options}
          value={headers[k] ?? ''}
          set={(v) => {
            clear()
            setHeaders({ ...headers, [k]: v })
          }}
        />
      </Field>
    ))
  function inspect() {
    clear()
    try {
      setPreview(manualColumns(meta, first, last, headers, comma))
    } catch (e) {
      setErr(e.message)
    }
  }
  function accept() {
    try {
      apply(meta, preview)
      clear()
    } catch (e) {
      setErr(e.message)
    }
  }
  const example = preview
    ?.flatMap((b) =>
      b.p.wells
        .filter((w) => w.src)
        .slice(0, 6)
        .map((w) => [b.p.name, w.well, w.src, w.raw, w.aux, roles[w.role], w.name]),
    )
    .slice(0, 8)
  return (
    <div className="plstack">
      <small>
        从含孔号的明细表选列，首行和末行使用原表行号，不含表头。菜单显示列字母、上一行表头和首行数据。只自动匹配有限的常用名称，请对照下方原表确认。
      </small>
      <div className="plform">
        <Field label="首条数据行号">
          <Input
            type="number"
            min={1}
            max={meta.grid.length}
            value={first}
            set={(v) => {
              clear()
              setFirst(v)
            }}
          />
        </Field>
        <Field label="末条数据行号">
          <Input
            type="number"
            min={1}
            max={meta.grid.length}
            value={last}
            set={(v) => {
              clear()
              setLast(v)
            }}
          />
        </Field>
        {fields(basics)}
      </div>
      <details className="pldetails">
        <summary>角色、浓度、稀释倍数、分组与多板字段</summary>
        <div className="plform">{fields(rest)}</div>
      </details>
      <Check
        value={comma}
        set={(v) => {
          clear()
          setComma(v)
        }}
      >
        将指定数值列中的逗号视为小数点（如 0,123 → 0.123）
      </Check>
      {comma && (
        <small className="warntext">
          仅适用逗号表示小数的文本列。含千位分隔符的文件请先核实，名称不转换。
        </small>
      )}
      <div className="plrow">
        <Btn tone="soft" icon={TableProperties} onClick={inspect}>
          预览列识别
        </Btn>
        {preview && (
          <>
            <b>{preview.length} 个区域</b>
            <span className="grow" />
            <Btn tone="primary" onClick={accept}>
              使用这些列
            </Btn>
          </>
        )}
      </div>
      {err && <Hint tone="warn">{err}</Hint>}
      {preview && (
        <>
          <Table headers={['区域', '孔号', '主来源', '主读数', '参考', '角色', '名称']} rows={example} />
          <small>
            预览部分孔位。
            {existing ? '应用会替换本工作表已识别的 ' + existing + ' 个区域，并解除与它们的通道配对。' : ''}
            还需在上方核对选区并导入。
          </small>
        </>
      )}
    </div>
  )
}
