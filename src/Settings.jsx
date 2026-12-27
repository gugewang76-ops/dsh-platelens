import { limitPlan } from './limits.js'
import { LimitSwitch } from './LimitSwitch.jsx'
import { moveClock, unitNames, timeUnit } from './timing.js'
import React, { useMemo, useState } from 'react'
import { CheckCheck, SlidersHorizontal, History, ClipboardCheck } from 'lucide-react'
import { assays, convert, text, validateConfig, revise } from './project.js'
import { num, finite, fmt, methods, weights } from './math.js'
import { analyzePlate } from './engine.js'
import { CurveReview } from './CurveReview.jsx'
import { KitFile } from './KitReview.jsx'
import { useDesk } from './store.jsx'
import {
  Btn,
  Input,
  Field,
  Select,
  Check,
  Modal,
  Table,
  Tabs,
  Hint,
  channels,
  directions,
  cfgNames,
  cfgVal,
  clip,
} from './ui.jsx'
export function Settings() {
  const { doc, p, pa, close, commit, notice } = useDesk()
  const family = assays[doc.mode].family,
    cal = family === 'cal',
    cell = ['viability', 'radical'].includes(family)
  const [form, setForm] = useState({ ...doc.cfg }),
    [info, setInfo] = useState({ title: doc.title, name: p.name, run: p.run, time: p.time ?? '' })
  const [tab, setTab] = useState('model')
  const [boards, setBoards] = useState(doc.plates)
  const [clockAction, setAction] = useState(timeUnit(doc.cfg.timeUnit) ? 'convert' : 'label')
  const [clockError, setClockError] = useState(''),
    [changes, record] = useState([])
  function rescale(unit) {
    try {
      const result = moveClock(boards, form, p.id, info.time, unit, clockAction)
      setBoards(result.plates)
      setForm({ ...form, ...result.settings })
      setInfo({ ...info, time: result.time })
      record((prev) => [
        ...prev,
        (clockAction === 'label' ? '仅更正单位' : '换算全项目时间') + ' ' + form.timeUnit + ' → ' + unit,
      ])
      setClockError('')
    } catch (e) {
      setClockError(e.message)
    }
  }
  const update = (k, v) =>
    setForm((f) => ({
      ...f,
      [k]: v,
      ...(k === 'model' && v !== 'linear' ? { origin: false } : {}),
      ...(k === 'model' && v === 'interpolate' ? { weight: 'equal' } : {}),
      ...(k === 'competitive' ? (v ? { direction: 'down', zero: false } : { direction: 'auto' }) : {}),
    }))
  const check = (k, label, disabled = false) => (
    <Check value={form[k]} set={(v) => update(k, v)} disabled={disabled}>
      {label}
    </Check>
  )
  const field = (k, label, placeholder, extra = {}) => (
    <Field label={label}>
      <Input value={form[k]} set={(v) => update(k, v)} placeholder={placeholder} maxLength={120} {...extra} />
    </Field>
  )
  const select = (k, label, opts, disabled) => (
    <Field label={label}>
      <Select options={opts} value={form[k]} set={(v) => update(k, v)} disabled={disabled} />
    </Field>
  )
  const meta = (k, label, placeholder) => (
    <Field label={label}>
      <Input
        value={info[k]}
        set={(v) => setInfo((f) => ({ ...f, [k]: v }))}
        maxLength={k === 'run' ? 80 : 120}
        placeholder={placeholder}
      />
    </Field>
  )
  const [policy, setPolicy] = useState(null)
  const limits = useMemo(() => limitPlan(doc, form, policy, boards), [doc, form, policy, boards])
  const preview = useMemo(() => {
    try {
      const cfg = validateConfig(doc.mode, form)
      if (!text(info.name) || !text(info.title)) throw Error('请填写项目名和板名')
      const time = String(info.time).trim() ? num(info.time) : null
      if (String(info.time).trim() && time === null) throw Error('时间请填数字，单位单独填写')
      if (!cfg.timeUnit) throw Error('请指定时间单位')
      if (cal) convert(cfg.unit, cfg.display)
      const next = {
        ...limits.plates.find((t) => t.id === p.id),
        time,
        run: text(info.run),
        name: text(info.name, 120),
      }
      const out = analyzePlate(next, doc.mode, cfg),
        curve = out.curves[0]
      return {
        out,
        next,
        cfg,
        curve,
        valid: out.rows.filter((r) => r.role === 'sample' && finite(r.value)).length,
      }
    } catch (e) {
      return { error: e.message }
    }
  }, [form, info, doc.mode, p, limits])
  function apply() {
    if (!limits.ready || preview.error) return
    const diff = Object.keys(doc.cfg)
      .filter((k) => doc.cfg[k] !== preview.cfg[k])
      .map((k) => cfgNames[k] + (k === 'manual' ? '更新' : ' → ' + cfgVal(k, preview.cfg[k])))
    const { next, cfg } = preview
    const msg =
      '调整设置 · ' +
      p.id +
      ' ' +
      next.name +
      ' ' +
      next.run +
      (finite(next.time) ? ' ' + next.time + ' ' + cfg.timeUnit : '') +
      ' · ' +
      [limits.note, ...changes, ...diff].filter(Boolean).join('，')
    commit(
      revise(
        doc,
        { cfg, title: text(info.title, 120), plates: limits.plates.map((q) => (q.id === p.id ? next : q)) },
        msg,
      ),
    )
    notice('分析已更新，请核对布板和设置')
    close()
  }
  const units = ['mg/mL', 'µg/µL', 'µg/mL', 'ng/mL', 'pg/mL', 'g/L', 'mg/L', 'µg/L', 'ng/L', 'ng/µL', 'pg/µL']
  const ratio = form.channel === 'ratio'
  return (
    <Modal
      contentKey={tab}
      icon={SlidersHorizontal}
      title="分析设置"
      close={close}
      wide
      footer={
        <>
          <small className="grow">分析参数对所有孔板生效</small>
          <Btn onClick={close}>取消</Btn>
          <Btn tone="primary" icon={CheckCheck} onClick={apply} disabled={!!preview.error || !limits.ready}>
            应用并重算
          </Btn>
        </>
      }
    >
      <Tabs
        label="设置分区"
        active={tab}
        choose={setTab}
        items={{ model: '计算方法', plate: '项目与孔板', quality: '质量提示', kit: '说明书与记录' }}
      />
      {tab === 'model' && (
        <>
          <div className="plform">
            {select('channel', '通道处理', channels, doc.mode === 'dual')}
            {select('background', '背景处理', { required: '按孔位关联的背景组扣除', none: '不扣除或已校正' })}
            {doc.mode !== 'ldh' &&
              field(
                'unit',
                cell ? '处理浓度单位' : cal ? '标准品浓度单位' : '信号单位',
                assays[doc.mode].unit,
              )}
            {cal ? (
              <Field label="输出浓度单位">
                <Select
                  options={{ '': '与标准品相同', ...Object.fromEntries(units.map((x) => [x, x])) }}
                  value={form.display}
                  set={(v) => update('display', v)}
                />
              </Field>
            ) : (
              field('reporter', '读数标签（可选）', '用于图表纵轴')
            )}
            {cal && (
              <>
                {select('model', '拟合方法', methods)}
                {select('direction', '曲线方向', directions, form.competitive)}
                {field('lloq', '定量下限（输入单位）', '默认采用最小标准点')}
                {field('uloq', '定量上限（输入单位）', '默认采用最大标准点')}
              </>
            )}
            {doc.mode === 'time' && (
              <>
                {field('windowFrom', '分析起点 (' + form.timeUnit + ')', '最早实测点')}
                {field('windowTo', '分析终点 (' + form.timeUnit + ')', '最晚实测点')}
              </>
            )}
            {doc.mode === 'dpph' && (
              <>
                {field('fitFrom', '线性区间起点（浓度）', '全部有效浓度')}
                {field('fitTo', '线性区间终点（浓度）', '全部有效浓度')}
              </>
            )}
            {(cal || family === 'viability') &&
              select('weight', '拟合权重', weights, cal && form.model === 'interpolate')}
            {cal && field('reporter', '读数标签（可选）', '如 OD 或波长')}
          </div>
          {cal && (
            <div className="plrow">
              {check('zeroBackground', '零标准可作背景', form.background === 'none')}
              {check('zero', '零标准参与拟合', form.competitive)}
              {form.model === 'linear' && check('origin', '强制过原点')}
              {doc.mode === 'elisa' && check('competitive', '竞争法 B/B₀ 归一化')}
            </div>
          )}
          <Hint>
            {form.background === 'none'
              ? '不再扣除额外背景。'
              : ratio
                ? '两通道分别扣背景，再对同一孔求比值。'
                : '同板、同名背景取均值。只有一组背景时可自动关联。'}
            {cal &&
              (form.competitive
                ? '竞争法使用 100 × (样本 − NSB) / (B₀ − NSB)，方向为递减。'
                : '若另有空白孔，可关闭“零标准可作背景”，使零标准也按空白孔校正。普通标准品的 0 浓度点会直接参与拟合。')}
            {doc.mode === 'dpph' &&
              '清除率 = 100% × (1 − 样本净值 ÷ 参考对照净值)。本模式按指定区间做等权线性回归，仅在区间覆盖 50% 时求交。'}
            {doc.mode === 'ldh' &&
              '相对释放率 = 100% × (样本 − 自发释放) ÷ (最大释放 − 自发释放)。两类对照要使用相同的组名。'}
            {family === 'viability' &&
              '各组按关联参考对照计算相对活力和抑制率。有明确浓度系列时尝试递减 4PL。'}
          </Hint>
          {doc.mode === 'time' && (
            <Hint>
              按时间窗口内的实测点计算全段线性斜率、峰值和梯形面积。含边界，不补齐或外推。图中灰色点在所选区间外。
            </Hint>
          )}
          {cal && ['four', 'five'].includes(form.model) && (
            <small>
              4PL / 5PL 允许按极限纳入零浓度。若有零浓度，请确认试剂盒允许该处理。图上的对数横轴仅影响显示。
            </small>
          )}
          {cal && preview.cfg && limits.ready && (
            <CurveReview p={preview.next} mode={doc.mode} cfg={preview.cfg} update={update} />
          )}
          {cal && ['loglog', 'semilog'].includes(form.model) && (
            <small>当前模型要求拟合浓度大于 0。图表的对数横轴仅影响显示。</small>
          )}
        </>
      )}
      {tab === 'plate' && (
        <>
          <div className="plform">
            {meta('title', '项目名称')}
            {meta('name', '当前板名')}
            {meta('run', '独立实验编号', '例如 R1')}
            {meta('time', '本板时间点 (' + form.timeUnit + ')', '填数值，允许 0')}
            <Field label="更改时间单位时">
              <Select
                value={clockAction}
                options={{ convert: '换算所有时间点和分析窗口', label: '只更正单位，数值不变' }}
                set={(v) => {
                  setAction(v)
                  setClockError('')
                }}
              />
            </Field>
            <Field label="全项目时间单位">
              <Select
                value={form.timeUnit}
                options={{ [form.timeUnit]: form.timeUnit, ...unitNames }}
                set={rescale}
              />
            </Field>
          </div>
          {clockError && <Hint tone="warn">{clockError}</Hint>}
          {clockAction === 'label' && (
            <Hint tone="warn">仅在原单位填错时使用。切换单位将直接保留全部时间数值。</Hint>
          )}
          {!!changes.length && <small>{changes.slice(-3).join('，')}。确认前可在下表核对。</small>}
          {check('independent', '按独立实验编号汇总同组结果')}
          <Hint>每块板独立计算。技术复孔留在同一个实验编号下。仅在实验确实独立时启用跨板汇总。</Hint>
          <Table
            headers={['板号', '名称', '独立实验', '时间 (' + form.timeUnit + ')', '文件与区域']}
            rows={boards
              .map((q) => (q.id === p.id && preview.next ? preview.next : q))
              .map((q) => [q.id, q.name, q.run || '—', q.time, q.source])}
          />
        </>
      )}
      {tab === 'quality' && (
        <>
          <div className="plform">
            {field('cv', 'CV 提示线 (%)', '15', { disabled: !form.limitCV })}
            {field('lowerDenom', '允许的分母须大于', '0')}
          </div>
          {check('limitCV', '检查同组净信号的技术复孔 CV')}
          <Hint>
            阈值用于复核提示，需按试剂盒和本次分析要求确定。不会自动剔除异常孔或把负值改成
            0。净均值非正或只剩单孔时不报告 CV。
          </Hint>
          <small>
            质控品上下限在布板页按组指定。参考对照、B₀ − NSB 以及扣背景的内参均需大于设置的分母下限。
          </small>
        </>
      )}
      {tab === 'kit' && (
        <>
          {field('kit', '试剂盒标识或批号', '可留空')}
          <Field label="依据与备注">
            <textarea
              rows={6}
              maxLength={12000}
              value={form.manual}
              onChange={(e) => update('manual', e.target.value)}
              placeholder="记录说明书页码、校正方法和分析约定。可在布板助手中先读取 PDF。"
            />
          </Field>
          <small>此处仅保存文字。更改说明不会自动覆盖数值和参数。</small>
          <KitFile doc={doc} p={p} form={form} setForm={setForm} />
        </>
      )}
      <LimitSwitch plan={limits} set={setPolicy} />
      {preview.error ? (
        <Hint tone="warn">{preview.error}</Hint>
      ) : !limits.ready ? null : (
        <>
          <div className="plrow spread">
            <h4>重算预览 · {clip(p.name, 22)}</h4>
            <span>
              有数值的样本组 {pa.rows.filter((r) => r.role === 'sample' && finite(r.value)).length} →{' '}
              <b>{preview.valid}</b>
              {preview.curve?.r2 != null ? '　R² ' + fmt(preview.curve.r2, 5) : ''}
            </span>
          </div>
          {preview.out.alerts.length > 0 && (
            <Hint tone="warn">{preview.out.alerts.slice(0, 4).join(' · ')}</Hint>
          )}
        </>
      )}
    </Modal>
  )
}
export function Confirm() {
  const { doc, a, close, commit, open, notice, navigate, setBoard } = useDesk()
  const [checked, setChecked] = useState(false)
  const alerts = a.plates.flatMap((q) => q.alerts.map((e) => q.id + ' · ' + e))
  const pending = a.rows.filter((r) => r.issues.length)
  const problems = a.plates.flatMap((q) =>
    q.measured.filter(
      (w) => w.role === 'unassigned' && (w.raw !== null || (doc.cfg.channel !== 'single' && w.aux != null)),
    ),
  )
  const stats = doc.plates.map((q, i) => {
    const out = a.plates[i],
      n = (role) => q.wells.filter((w) => role.includes(w.role)).length
    return [
      q.id,
      q.name,
      n(['blank', 'zero']),
      n(['std']),
      n(['ctrl', 'b0', 'nsb', 'baseline', 'maximum']),
      n(['sample']),
      q.wells.filter((w) => w.exclude).length,
      out.rows.filter((r) => r.issues.length).length,
    ]
  })
  const c = doc.cfg
  const submit = () => {
    const next = revise(
      doc,
      {},
      '已核对全部 ' + a.plates.length + ' 块板和分析设置。保留 ' + pending.length + ' 个分组提示。',
    )
    commit({ ...next, confirmed: true })
    close()
    navigate('results')
    notice('已标记核对完成，质控提示会继续保留')
  }
  return (
    <Modal
      icon={ClipboardCheck}
      title="核对布板和分析设置"
      close={close}
      wide
      footer={
        <>
          <Btn
            onClick={() => {
              close()
              navigate('layout')
            }}
          >
            返回布板
          </Btn>
          <Btn onClick={() => open('settings')}>调整设置</Btn>
          <Btn tone="primary" disabled={!checked || !!problems.length} onClick={submit}>
            确认并查看结果
          </Btn>
        </>
      }
    >
      <div className="plrow">
        <b>{assays[doc.mode].title}</b>
        <span>{channels[c.channel]}</span>
        <span>{cfgVal('background', c.background)}</span>
        {a.family === 'cal' && (
          <span>
            {methods[c.model]} · {weights[c.weight]} ·{' '}
            {cfgVal('direction', c.competitive ? 'down' : c.direction)}
          </span>
        )}
        <span>
          {c.unit}
          {c.display ? ' → ' + c.display : ''}
        </span>
      </div>
      <Table
        headers={['板号', '名称', '背景或零标准孔', '标准孔', '对照孔', '样本孔', '排除孔', '有提示分组']}
        rows={stats}
        select={(i) => {
          setBoard(i)
          close()
          navigate('layout')
        }}
      />
      {!!problems.length && (
        <Hint tone="warn">
          还有 {problems.length}{' '}
          个有读数的孔尚未分配。请标注角色，不参与的孔设为「未使用」或「仅记录」。可先导出草稿。
        </Hint>
      )}
      {alerts.length > 0 && (
        <Hint tone="warn">
          {alerts.slice(0, 8).join('　')}
          {alerts.length > 8 ? '…' : ''}
        </Hint>
      )}
      <Hint>
        {a.samples.filter((r) => finite(r.value)).length} / {a.samples.length} 个样本分组有有效数值。
        {pending.length} 个分组需要复核。核对标记只记录人工确认，所有异常和不可估计状态仍会保留。
      </Hint>
      <Check value={checked} set={setChecked}>
        我已核对所有板的通道、方向、孔位、复孔关系、单位和计算规则，并注意到上述提示。
      </Check>
    </Modal>
  )
}
export function LogDialog() {
  const { doc, close } = useDesk()
  return (
    <Modal title="操作记录" icon={History} close={close} wide>
      <Hint>保存项目会一并保存当前操作记录，最多保留最近 500 条。撤销后将回到当时的记录。</Hint>
      <Table
        headers={['序号', '记录（时间为 UTC）']}
        rows={[...doc.audit].reverse().map((v, i) => [
          doc.audit.length - i,
          <div key="snippet" className="plsnippet wide">
            {v}
          </div>,
        ])}
      />
    </Modal>
  )
}
