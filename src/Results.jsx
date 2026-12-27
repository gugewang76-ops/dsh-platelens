import React, { useState } from 'react'
import {
  ArrowRight,
  Grid3X3,
  TableProperties,
  Search,
  BadgeCheck,
  ScanSearch,
  ShieldCheck,
  CircleAlert,
  Activity,
} from 'lucide-react'
import { roles } from './project.js'
import { methods, fmt, finite } from './math.js'
import { displayValue } from './engine.js'
import { Btn, Tabs, Card, Modal, Input, Select, Metric, Table, Hint, clip } from './ui.jsx'
import { useDesk } from './store.jsx'
const hasIssue = (r) => r.issues.length > 0
const show = (v, suffix = '') => (finite(v) ? fmt(v, 4) + suffix : '—')
function Status({ r }) {
  return (
    <span className={'plstatus ' + (hasIssue(r) ? 'warn' : 'ok')} title={r.status}>
      {hasIssue(r) ? <CircleAlert size={14} /> : <BadgeCheck size={14} />}
      {clip(r.status, 26)}
    </span>
  )
}
const familyLabel = {
  cal: '原样浓度',
  viability: '相对活力',
  signal: '净信号',
  time: '净信号',
  radical: '清除率',
  release: '相对释放率',
}
export function Summary() {
  const { pa, p } = useDesk()
  const all = pa.rows.filter((r) => r.role === 'sample')
  const flagged = pa.rows.filter(hasIssue)
  const n = pa.measured.filter((w) => w.raw != null).length
  return (
    <div className="plkpis">
      <Metric
        title="当前板有读数"
        value={n + ' / ' + p.wells.length}
        small={pa.measured.filter((w) => w.exclude).length + ' 孔人工排除'}
      />
      <Metric title="样本分组" value={all.length} small="按条件和倍数区分" />
      <Metric
        title="有数值结果"
        value={all.filter((r) => finite(r.value)).length}
        small="未包含范围界限"
        flag="ok"
      />
      <Metric
        title="待复核分组"
        value={flagged.length}
        small={pa.alerts.length + ' 条整板提示'}
        flag={flagged.length || pa.alerts.length ? 'warn' : ''}
      />
    </div>
  )
}
export function Results({ compact = false }) {
  const { doc, a, pa, p, target, focus, navigate, filters, setFilters } = useDesk()
  const { query = '', flag = 'all', role = 'sample', sort = 'default', scope = 'current' } = filters
  const patch = (changes) => setFilters((prev) => ({ ...prev, ...changes }))
  const all = scope === 'all' && !compact
  const cal = a.family === 'cal',
    cell = a.family === 'viability',
    clearance = a.family === 'radical',
    release = a.family === 'release'
  const source = all ? a.rows : pa.rows
  const chosen = compact ? 'sample' : role
  const pool = source.filter((r) => chosen === 'all' || r.role === chosen)
  const issues = pool.filter(hasIssue)
  const list = pool.filter(
    (r) =>
      (flag === 'all' || (flag === 'issues' && hasIssue(r)) || (flag === 'blocked' && r.blocked)) &&
      [r.name, r.plate, r.series, r.run, ...r.wells, r.ctrl, r.status]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  const number = (v, low = false) => (finite(v) ? v : low ? -Infinity : Infinity)
  if (sort === 'high') list.sort((a, b) => number(b.value, true) - number(a.value, true))
  if (sort === 'cv') list.sort((a, b) => number(b.cv, true) - number(a.cv, true))
  if (sort === 'dose') list.sort((a, b) => number(a.x) - number(b.x))
  if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'zh', { numeric: true }))
  const label = cal ? (chosen === 'sample' || compact ? '原样浓度' : '反算或结果') : familyLabel[a.family]
  const opts = Object.fromEntries([...new Set(a.rows.map((r) => r.role))].map((k) => [k, roles[k]]))
  const heads = [
    ...(all ? ['孔板'] : []),
    '名称',
    ...(!compact ? ['角色', '处理系列'] : []),
    '孔位',
    '有效 n',
    ...(cell || clearance ? ['处理浓度'] : []),
    ...(!compact ? ['主读数均值'] : []),
    '校正均值',
    'SD',
    'CV (%)',
    ...(cal ? ['稀释倍数'] : []),
    label,
    ...(cell
      ? ['抑制率', '参考组']
      : release
        ? ['自发释放', '最大释放', '匹配组']
        : clearance
          ? ['净值比', '参考组']
          : !cal
            ? ['相对倍数']
            : []),
    '状态',
    '追溯',
  ]
  const lines = list.map((r) => [
    ...(all ? [r.pid + ' · ' + clip(r.plate, 16)] : []),
    <b key="name" title={r.name}>
      {clip(r.name, 25)}
    </b>,
    ...(!compact ? [roles[r.role], r.series || '—'] : []),
    <span key="wells" title={r.wells.join(' / ')}>
      {clip(r.wells.join('、'), 24)}
    </span>,
    r.n,
    ...(cell || clearance ? [show(r.x, ' ' + doc.cfg.unit)] : []),
    ...(!compact ? [fmt(r.raw)] : []),
    fmt(r.mean),
    fmt(r.sd),
    <span key="cv" className={r.cv > doc.cfg.cv && doc.cfg.limitCV ? 'warntext' : ''}>
      {fmt(r.cv, 2)}
    </span>,
    ...(cal ? ['×' + r.dil] : []),
    <strong key="value" className={r.blocked ? 'warntext' : 'plvalue'}>
      {displayValue(r, 4)} {finite(r.value) || r.relation ? r.unit : ''}
    </strong>,
    ...(cell
      ? [show(r.inhibition, '%'), r.ctrl || '—']
      : release
        ? [fmt(r.baseline), fmt(r.maximum), r.ctrl || '—']
        : clearance
          ? [fmt(r.fold), r.ctrl || '—']
          : !cal
            ? [fmt(r.fold)]
            : []),
    <Status key="state" r={r} />,
    <Btn
      key="button"
      small
      tone="ghost"
      icon={ScanSearch}
      label={'查看 ' + r.name + ' 来源'}
      onClick={(e) => {
        e.stopPropagation()
        focus(r, true)
      }}
    />,
  ])
  return (
    <Card
      className="plresults"
      icon={TableProperties}
      title={compact ? '样本结果' : '分组结果'}
      sub={pool.length + ' 组'}
      tools={
        <div className="plrow">
          <Tabs
            small
            label="结果筛选"
            items={{
              all: '全部',
              issues: '待复核 ' + issues.length,
              ...(!compact ? { blocked: '无效或越界' } : {}),
            }}
            active={flag}
            choose={(flag) => patch({ flag })}
          />
          {compact && (
            <Btn tone="link" small onClick={() => navigate('results')}>
              查看全部 <ArrowRight size={14} />
            </Btn>
          )}
        </div>
      }
    >
      {!compact && (
        <div className="plrow filterrow">
          <div className="plsearch">
            <Search size={16} />
            <Input
              aria-label="搜索结果"
              value={query}
              set={(query) => patch({ query })}
              placeholder="搜索样本、孔位或状态"
            />
          </div>
          {doc.plates.length > 1 && (
            <Select
              aria-label="结果范围"
              value={scope}
              set={(scope) => patch({ scope })}
              options={{ current: '当前板', all: '所有板' }}
            />
          )}
          <Select
            aria-label="结果分组"
            value={role}
            set={(role) => patch({ role })}
            options={{ sample: '样本', ...opts, all: '全部角色' }}
          />
          <Select
            aria-label="结果排序"
            options={{
              default: '按孔位顺序',
              name: '按名称',
              high: '结果从高到低',
              cv: 'CV 从高到低',
              dose: '浓度由低到高',
            }}
            value={sort}
            set={(sort) => patch({ sort })}
          />
        </div>
      )}
      <Table
        key={[p.id, role, query, flag, scope, sort].join('|')}
        size={compact ? 6 : 15}
        headers={heads}
        rows={lines}
        select={(i) => focus(list[i], true)}
        active={list.findIndex((r) => r.id === target?.id)}
        empty={pool.length ? '没有符合条件的结果' : '完成布板后在这里查看计算结果'}
      />
      {!compact && (
        <small>
          选择结果查看单孔来源、背景校正与计算过程。n 和 SD 来自技术复孔，CV 按校正信号计算。
          {cal ? '界限值已按样本稀释倍数换算。' : ''}
        </small>
      )}
    </Card>
  )
}
export function Reviews() {
  const { pa, focus, open, navigate, setSelected } = useDesk()
  const flags = pa.rows.filter(hasIssue)
  const unassigned = pa.measured.filter((w) => w.role === 'unassigned' && w.raw != null)
  const omitted = pa.measured.filter((w) => w.exclude)
  return (
    <Card
      icon={ShieldCheck}
      title="质量检查"
      tools={
        <Btn small tone="link" onClick={() => open('history')}>
          操作记录 <ArrowRight size={14} />
        </Btn>
      }
    >
      <Summary />
      {pa.alerts.map((msg, i) => (
        <Hint tone="warn" key={i}>
          {msg}
        </Hint>
      ))}
      {unassigned.length > 0 && (
        <div className="plrow">
          <Btn
            onClick={() => {
              setSelected(unassigned.map((w) => w.well))
              navigate('layout')
            }}
          >
            定位 {unassigned.length} 个未分配孔
          </Btn>
        </div>
      )}
      {flags.length > 0 ? (
        <Table
          headers={['分组', '孔位', '复核原因', '数值或界限']}
          rows={flags.map((r) => [r.name, r.wells.join('、'), r.status, displayValue(r) + ' ' + r.unit])}
          size={6}
          select={(i) => focus(flags[i], true)}
        />
      ) : (
        !pa.alerts.length && <Hint tone="ok">当前配置下未检测到提示项。请结合实际布板和说明书核对结果。</Hint>
      )}
      {pa.references.length > 0 && (
        <details className="pldetails">
          <summary>背景与零标准 · {pa.references.length} 组</summary>
          <Table
            headers={['角色', '名称', '孔位', '有效 n', '信号均值', 'SD', 'CV (%)', '参考均值', '状态']}
            rows={pa.references.map((r) => [
              roles[r.role],
              r.name,
              r.wells.join('、'),
              r.n,
              fmt(r.mean, 6),
              fmt(r.sd, 6),
              fmt(r.cv, 2),
              fmt(r.aux),
              r.issues.join(' · ') || '正常',
            ])}
            select={(i) => {
              setSelected(pa.references[i].wells)
              navigate('layout')
            }}
          />
          <small>背景展示主通道或波长差值。独立的零标准按其指定的背景处理。</small>
        </details>
      )}
      {omitted.length > 0 && (
        <details className="pldetails">
          <summary>已排除 {omitted.length} 孔</summary>
          <Table
            headers={['孔位', '名称', '读数', '排除原因']}
            rows={omitted.map((w) => [w.well, w.name, w.raw, w.exclude])}
            select={(i) => {
              setSelected([omitted[i].well])
              navigate('layout')
            }}
          />
        </details>
      )}
    </Card>
  )
}
function ci(c) {
  return c
    ? fmt(c.mean) + ' ' + (finite(c.lo) ? '(' + fmt(c.lo) + ' – ' + fmt(c.hi) + ')' : '(无区间)')
    : '未汇总'
}
export function ExtraResults() {
  const { doc, a, pa, focus } = useDesk()
  const [category, setCategory] = useState('curves')
  const c = doc.cfg,
    family = a.family
  const opts = {
    ...(a.curves.length
      ? { curves: family === 'cal' ? '标准回算' : family === 'radical' ? '清除率曲线' : '剂量响应' }
      : {}),
    ...(a.dilutions.length ? { dilution: '稀释一致性' } : {}),
    ...(a.timelines.length ? { time: '时间序列' } : {}),
    ...(a.pooled.length ? { pool: '独立实验' } : {}),
    ...(a.combined.length ? { ci: 'IC₅₀ 汇总' } : {}),
  }
  const tab = Object.hasOwn(opts, category) ? category : Object.keys(opts)[0]
  if (!tab) return null
  const current = pa.curves[0]
  return (
    <Card
      title="专项结果"
      icon={Activity}
      tools={<Tabs active={tab} items={opts} label="专项结果" choose={setCategory} small />}
    >
      {tab === 'curves' &&
        (family === 'radical' ? (
          <>
            <Table
              headers={['板号', '系列', '参考组', '线性范围', '拟合方程', 'R²', '50% 清除浓度', '状态']}
              rows={a.curves.map((t) => [
                t.pid,
                t.name,
                t.ref,
                t.error ? '—' : fmt(t.min) + ' – ' + fmt(t.max) + ' ' + t.unit,
                t.equation,
                fmt(t.r2),
                show(t.crossing, ' ' + t.unit),
                [t.crossStatus, ...t.warnings].join(' · '),
              ])}
            />
            <small>当前方法使用限定区间的等权线性回归。请根据说明书和实测点核对区间。</small>
          </>
        ) : family === 'cal' ? (
          current ? (
            <>
              <div className="plrow spread">
                <strong>{current.equation}</strong>
                <span>
                  R² {fmt(current.r2, 6)} · RMSE {fmt(current.rmse, 6)}
                </span>
              </div>
              <Table
                headers={[
                  '标准品',
                  '浓度 (' + c.unit + ')',
                  '实测 Y',
                  '拟合 Y',
                  '残差',
                  '回算浓度',
                  '偏差 (%)',
                ]}
                rows={current.data.map((t) => [
                  t.name,
                  fmt(t.x),
                  fmt(t.y, 6),
                  fmt(t.pred, 6),
                  fmt(t.residual, 6),
                  fmt(t.back),
                  fmt(t.bias, 2),
                ])}
                select={(i) => {
                  const r = pa.rows.find((r) => r.id === current.data[i].id)
                  if (r) focus(r, true)
                }}
              />
            </>
          ) : (
            <Hint tone="warn">本板暂无有效标曲。</Hint>
          )
        ) : (
          <>
            <Table
              headers={[
                '板号',
                '系列',
                '独立实验',
                '时间',
                '相对 IC₅₀',
                '中点活力',
                '对照 50% 交点',
                '最大实测抑制',
                '提示',
              ]}
              rows={a.curves.map((t) => [
                t.pid,
                t.name,
                t.run || '—',
                show(t.time, ' ' + c.timeUnit),
                finite(t.mid) ? show(t.mid, ' ' + c.unit) : t.midStatus,
                show(t.midY, '%'),
                finite(t.crossing) ? show(t.crossing, ' ' + c.unit) : t.crossStatus,
                show(t.maxInhibition, '%'),
                [...t.warnings, t.review ? '有关联分组待复核' : ''].filter(Boolean).join(' · ') || '—',
              ])}
            />
            <small>
              相对 IC₅₀ 为 4PL 两平台中点对应的浓度，对照 50% 交点要求活力达到参考对照的
              50%。未覆盖或缺乏稳定曲线时保留原因。
            </small>
          </>
        ))}
      {tab === 'dilution' && (
        <>
          <Table
            headers={['孔板', '系列', '名称', '倍数与结果', '单位', '相对极差 (%)', '状态']}
            rows={a.dilutions.map((g) => [
              g.pid,
              g.series || '—',
              g.name,
              g.rows.map((r) => '×' + r.dil + '　' + displayValue(r)).join('　/　'),
              g.unit,
              fmt(g.spread, 3),
              g.review ? '待复核' : '已比较',
            ])}
            select={(i) => focus(a.dilutions[i].rows[0], true)}
          />
          <small>
            只比较同板同条件的原样结果，相对极差为 (最大值 − 最小值) ÷ 均值 ×
            100%。存在界限或缺失时不报告相对极差。请按说明书选择可用的倍数。
          </small>
        </>
      )}
      {tab === 'time' && (
        <>
          <Table
            headers={[
              '独立实验',
              '系列',
              '分组',
              '剂量',
              '倍数',
              '起点',
              '终点',
              '时间点数',
              '变化量',
              '峰值',
              '斜率',
              'R²',
              '梯形面积',
              '状态',
            ]}
            rows={a.timelines.map((r) => [
              r.run,
              r.series,
              r.name,
              fmt(r.x),
              r.dil,
              fmt(r.start),
              fmt(r.end),
              r.n,
              fmt(r.delta),
              fmt(r.peak),
              fmt(r.slope),
              fmt(r.r2),
              fmt(r.area),
              r.error || (r.review ? '关联组待复核' : '正常'),
            ])}
          />
          <small>
            时间单位 {c.timeUnit}。斜率由分析区间内的实测点线性回归得到，面积使用梯形积分，不计区间外读数。
          </small>
        </>
      )}
      {tab === 'pool' && (
        <>
          <Table
            headers={['系列', '名称', '实验编号', '时间', '实验数', '均值', 'SD', 'SEM', '汇总']}
            rows={a.pooled.map((r) => [
              r.series || '—',
              r.name,
              r.runs.join('、'),
              r.time,
              r.n,
              show(r.mean, ' ' + r.unit),
              fmt(r.sd),
              fmt(r.sem),
              r.valid ? '已汇总' : '检查实验编号和质控',
            ])}
          />
          <small>
            按组名、系列、浓度、倍数、对照和时间区分。至少两次独立实验，编号不得重复，且当前时间点的预期批次齐全并通过复核。
          </small>
        </>
      )}
      {tab === 'ci' && (
        <>
          <Table
            headers={[
              '系列',
              '参考组',
              '时间',
              '实验数',
              '单位',
              '相对 IC₅₀ (95% CI)',
              '对照 50% 交点 (95% CI)',
            ]}
            rows={a.combined.map((r) => [
              r.name,
              r.ref,
              show(r.time, ' ' + c.timeUnit),
              r.n,
              r.unit,
              ci(r.mid),
              ci(r.crossing),
            ])}
          />
          <small>
            先逐板拟合，再对独立实验的结果取几何均值。区间由对数尺度的 t 分布计算，缺失的交点不参与替代估计。
          </small>
        </>
      )}
    </Card>
  )
}
export function Trace() {
  const { doc, p, pa, a, target: r, close, navigate, setSelected } = useDesk()
  if (!r)
    return (
      <Modal title="结果详情" close={close}>
        <Hint>该组已更改，请重新选择。</Hint>
      </Modal>
    )
  const list = [...new Set([...r.wells, ...r.links])]
    .map((k) => pa.measured.find((w) => w.well === k))
    .filter(Boolean)
  const c = doc.cfg,
    cal = a.family === 'cal',
    cell = a.family === 'viability',
    curve = pa.curves[0]
  const back = cal && r.role === 'std',
    result = displayValue(r, 6)
  function locate(wells) {
    setSelected(wells)
    close()
    navigate('layout')
  }
  return (
    <Modal
      title={r.name + ' · 结果追溯'}
      icon={ScanSearch}
      close={close}
      wide
      footer={
        <>
          <Btn onClick={close}>关闭</Btn>
          <Btn onClick={() => locate(r.wells)} tone="primary" icon={Grid3X3}>
            定位这些孔
          </Btn>
        </>
      }
    >
      <div className="plrow spread">
        <strong>
          {clip(p.name, 28)}　·　{roles[r.role]}　·　{r.wells.join('、')}
        </strong>
        <Status r={r} />
      </div>
      <div className="plkpis">
        <Metric title="有效复孔" value={r.n + ' / ' + r.wells.length} />
        <Metric title="主读数均值" value={fmt(r.raw, 6)} />
        <Metric title="校正均值" value={fmt(r.mean, 6)} />
        <Metric
          title={back ? '标准回算' : familyLabel[a.family]}
          value={result}
          small={r.unit}
          flag={r.blocked ? 'warn' : 'ok'}
        />
      </div>
      <div className="plflow">
        <div>
          <b>1</b>
          <span>
            {c.channel === 'subtract'
              ? '逐孔计算主读数 − 参考读数'
              : c.channel === 'ratio'
                ? '逐孔分别扣背景，再计算主通道 ÷ 内参'
                : '使用主读数'}
            。
            {c.background === 'required'
              ? '背景来自 ' + (r.bg || '本板唯一背景组') + '。'
              : '本次未额外扣背景。'}
          </span>
        </div>
        <div>
          <b>2</b>
          <span>
            按复孔汇总，均值 {fmt(r.mean, 6)}，SD {fmt(r.sd, 6)}，CV {fmt(r.cv, 2)}%。
            {c.competitive ? ' 经 B₀ 与 NSB 归一化后 Y = ' + fmt(r.y, 5) + '%。' : ''}
          </span>
        </div>
        <div>
          <b>3</b>
          <span>
            {cal
              ? curve
                ? methods[curve.method] +
                  '　' +
                  curve.equation +
                  '。' +
                  (finite(r.measurement) && !r.blocked
                    ? ' 反算 ' +
                      show(r.measurement, ' ' + c.unit) +
                      (back ? '' : '，乘 ' + r.dil + ' 倍并换算为 ' + result + ' ' + r.unit) +
                      '。'
                    : r.relation
                      ? ' 超出定量范围，仅报告 ' + result + ' ' + r.unit + '。'
                      : ' 查看质控提示。')
                : '本板缺少可用的标准曲线。'
              : a.family === 'release'
                ? finite(r.value)
                  ? '100% × (' +
                    fmt(r.mean) +
                    ' − ' +
                    fmt(r.baseline) +
                    ') ÷ (' +
                    fmt(r.maximum) +
                    ' − ' +
                    fmt(r.baseline) +
                    ') = ' +
                    show(r.value, '%')
                  : '请核对自发释放和最大释放对照。'
                : a.family === 'radical'
                  ? finite(r.value)
                    ? '100% × (1 − ' + fmt(r.mean) + ' ÷ ' + fmt(r.reference) + ') = ' + show(r.value, '%')
                    : '请核对溶剂与样本本底。'
                  : cell
                    ? finite(r.value)
                      ? fmt(r.mean, 6) +
                        ' ÷ ' +
                        fmt(r.reference, 6) +
                        ' × 100% = ' +
                        show(r.value, '%') +
                        '，抑制率 ' +
                        show(r.inhibition, '%') +
                        '。'
                      : '参考组或读数无效。'
                    : finite(r.fold)
                      ? '相对于 ' + r.ctrl + ' 的倍数为 ' + fmt(r.fold, 6) + '。'
                      : '使用校正均值。'}
          </span>
        </div>
      </div>
      <h4>来源孔与关联孔</h4>
      <Table
        headers={['孔位', '名称', '主读数', '参考', '背景值', '净信号', '主来源', '参考来源', '状态']}
        rows={list.map((w) => [
          w.well,
          w.name,
          w.raw,
          w.aux,
          fmt(w.offset),
          fmt(w.signal, 6),
          w.src,
          w.auxSrc || '—',
          w.exclude || w.error || '参与',
        ])}
        select={(i) => locate([list[i].well])}
      />
      <small>{p.source}</small>
      {cal && curve && (
        <details className="pldetails">
          <summary>本板标准点与拟合依据</summary>
          <Table
            headers={['名称', '标定孔', '浓度 (' + c.unit + ')', '校正 Y', '拟合 Y', '偏差 (%)']}
            rows={curve.data.map((t) => [
              t.name,
              pa.rows.find((s) => s.id === t.id)?.active.join('、') ||
                pa.references
                  .filter((r) => r.role === 'zero')
                  .flatMap((r) => r.active)
                  .join('、'),
              fmt(t.x),
              fmt(t.y, 5),
              fmt(t.pred, 5),
              fmt(t.bias, 3),
            ])}
          />
        </details>
      )}
      {pa.alerts.map((msg, i) => (
        <Hint tone="warn" key={i}>
          {msg}
        </Hint>
      ))}
    </Modal>
  )
}
