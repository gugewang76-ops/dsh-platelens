import React, { useMemo, useState, useEffect, useRef } from 'react'
import { ChartNoAxesCombined } from 'lucide-react'
import { methods, weights, fmt, finite } from './math.js'
import { compareCalibrations } from './compare.js'
import { Btn, Table } from './ui.jsx'
const errorLabel = (x) => (finite(x) && x < 1e-13 ? '< 10⁻¹³' : fmt(x, 5))
function Comparison({ p, mode, cfg, update }) {
  const list = useMemo(() => compareCalibrations(p, mode, cfg), [p, mode, cfg])
  const rows = list.map((c) => [
    <b key="name">
      {methods[c.model]}
      {c.origin ? ' · 过零' : ''}
    </b>,
    c.model === 'interpolate' ? '—' : weights[c.weight],
    c.error ? '—' : fmt(c.r2, 5),
    c.error ? '—' : errorLabel(c.rmse),
    c.error
      ? '—'
      : finite(c.validation.rmse)
        ? errorLabel(c.validation.rmse)
        : '不可用 (' + c.validation.count + '/' + c.validation.total + ')',
    c.error ? '—' : c.back + '/' + c.total,
    c.valid,
    c.error || c.warnings.join(' · ') || '—',
    <Btn
      key="action"
      small
      tone="link"
      disabled={!!c.error || cfg.model === c.model}
      onClick={() => update('model', c.model)}
    >
      {cfg.model === c.model ? '当前' : '选用'}
    </Btn>,
  ])
  return (
    <>
      <small>
        只试算当前板。比较时保留已设定的零点、权重和范围。分段线性使用相邻点插值。过原点仅用于线性。先核对试剂盒要求，不能仅凭
        R² 选模型。
      </small>
      <Table
        headers={['模型', '权重', 'R²', 'RMSE', '内点留一 RMSE', '可回算点', '可定量组', '说明', '选择']}
        rows={rows}
      />
      <small>
        两个 RMSE
        都用原始响应尺度。内点留一指依次去掉一个非端点浓度，用其余标准点预测该浓度的信号。任一次无法拟合或参数不稳定时不汇总，括号内为可用次数。此项仅作模型诊断。
      </small>
    </>
  )
}
export function CurveReview(props) {
  const [open, setOpen] = useState(false),
    panel = useRef(null)
  useEffect(() => {
    if (open) panel.current?.scrollIntoView({ block: 'nearest' })
  }, [open])
  return (
    <div className="plkit" ref={panel}>
      <div className="plrow spread">
        <h4>
          <ChartNoAxesCombined size={17} /> 本板模型比较
        </h4>
        <Btn small tone="link" onClick={() => setOpen(!open)}>
          {open ? '收起比较' : '比较 7 种模型'}
        </Btn>
      </div>
      {open ? (
        <Comparison {...props} />
      ) : (
        <small>并排查看回算覆盖、拟合残差和内点留一误差。不会自动切换当前方法。</small>
      )}
    </div>
  )
}
