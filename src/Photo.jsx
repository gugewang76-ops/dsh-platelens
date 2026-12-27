import React, { useRef, useState } from 'react'
import { Crop, RotateCw, X, EyeOff, Undo2 } from 'lucide-react'
import { Btn, Field, Input, Hint } from './ui.jsx'
import { changePhoto } from './photo.js'

export function Photo({ img, setImg, selection, setSelection }) {
  const [err, fail] = useState(''),
    [undo, remember] = useState([]),
    [size, setSize] = useState('')
  const image = useRef(null),
    start = useRef(null)
  const sel = selection
  function point(e) {
    const rect = image.current.getBoundingClientRect()
    const pct = (offset, total) => Math.min(100, Math.max(0, Math.round((1000 * offset) / total) / 10))
    return { x: pct(e.clientX - rect.x, rect.width), y: pct(e.clientY - rect.y, rect.height) }
  }
  function begin(e) {
    if (e.button !== 0 || !e.isPrimary) return
    e.preventDefault()
    fail('')
    e.currentTarget.setPointerCapture(e.pointerId)
    start.current = point(e)
    setSelection(null)
  }
  function move(e) {
    if (!start.current || !e.isPrimary) return
    const { x: x1, y: y1 } = start.current,
      { x: x2, y: y2 } = point(e)
    if (Math.abs(x1 - x2) > 0.1 && Math.abs(y1 - y2) > 0.1) setSelection({ x1, x2, y1, y2 })
  }
  function edit(op) {
    try {
      const next = changePhoto(image.current, op, sel)
      remember([...undo.slice(-4), img])
      setImg(next)
      setSelection(null)
      fail('')
    } catch (e) {
      fail(e.message)
    }
  }
  const clear = () => {
    setSelection(null)
    fail('')
  }
  return (
    <div className="plstack plphotoedit">
      <small>仅在本地处理。可在图上拖动框选，裁剪或遮盖姓名、条码等内容。请确认孔板方向与文字清晰度。</small>
      <div
        className="plimagebox"
        onPointerDown={begin}
        onPointerMove={move}
        onPointerUp={(e) => {
          move(e)
          start.current = null
        }}
        onPointerCancel={() => {
          start.current = null
        }}
      >
        <img
          ref={image}
          draggable={false}
          src={img}
          onLoad={() => setSize(image.current.naturalWidth + ' × ' + image.current.naturalHeight + ' px')}
          alt="本地处理后的待发送图片"
        />
        {sel && (
          <span
            className="plcrop"
            style={{
              left: Math.min(sel.x1, sel.x2) + '%',
              top: Math.min(sel.y1, sel.y2) + '%',
              width: Math.abs(sel.x2 - sel.x1) + '%',
              height: Math.abs(sel.y2 - sel.y1) + '%',
            }}
          />
        )}
      </div>
      <div className="plrow">
        <small>{size}</small>
        <span className="grow" />
        {!sel && (
          <Btn small onClick={() => setSelection({ x1: 10, y1: 10, x2: 90, y2: 90 })}>
            设置选区
          </Btn>
        )}
        <Btn small icon={RotateCw} disabled={!!sel} onClick={() => edit('turn')}>
          右转
        </Btn>
        <Btn
          small
          icon={Undo2}
          disabled={!undo.length}
          onClick={() => {
            setImg(undo.at(-1))
            remember(undo.slice(0, -1))
            clear()
          }}
        >
          撤销图片修改
        </Btn>
        <Btn
          small
          onClick={() => {
            clear()
            setImg('')
          }}
          icon={X}
        >
          移除图片
        </Btn>
      </div>
      {sel && (
        <>
          <div className="plform">
            {Object.entries({ x1: '起点横向', y1: '起点纵向', x2: '终点横向', y2: '终点纵向' }).map(
              ([key, t]) => (
                <Field key={key} label={t + ' (%)'}>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step={0.1}
                    value={sel[key]}
                    set={(v) => setSelection({ ...sel, [key]: Math.min(100, Math.max(0, Number(v))) })}
                  />
                </Field>
              ),
            )}
          </div>
          <div className="plrow">
            <Btn small tone="soft" icon={Crop} onClick={() => edit('crop')}>
              只留选区
            </Btn>
            <Btn small tone="soft" icon={EyeOff} onClick={() => edit('hide')}>
              遮盖选区
            </Btn>
            <Btn small onClick={clear}>
              取消框选
            </Btn>
          </div>
          <small>选区尚未应用，请先处理或取消框选。</small>
        </>
      )}
      {err && <Hint tone="warn">{err}</Hint>}
    </div>
  )
}
