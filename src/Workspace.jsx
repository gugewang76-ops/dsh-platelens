import { lesson } from './lesson.js'
import React, { useEffect, useRef, useState } from 'react'
import {
  Download,
  ArrowRight,
  ChartSpline,
  FileSpreadsheet,
  FileImage,
  FlaskConical,
  FileJson,
  FileChartColumn,
  Pipette,
  Sparkles,
  Waves,
  Dna,
  Timer,
  Spline,
  Activity,
  Sun,
  Play,
  HelpCircle,
  Table2,
} from 'lucide-react'
import { Btn, Modal, Hint, Check, Tabs, Select, Input, clip } from './ui.jsx'
import { PlateGraphic, viewNames } from './PlateGraphic.jsx'
import { Plot, useChart } from './Chart.jsx'
import { save, csv, excel, excelAsync, png, sheets, fileName, report, statusOf } from './output.js'
import { figureSheet } from './figures.js'
import { chartNames } from './plot.js'
import { assays } from './project.js'
import { demo } from './demo.js'
import { useDesk } from './store.jsx'
const iconFor = { FlaskConical, ChartSpline, Pipette, Sparkles, Waves, Dna, Timer, Spline, Activity, Sun }
const descriptions = {
  bca: '标准品横向双孔，样本按行排列，演示高 CV 与超量程。',
  elisa: '主通道扣参考值，跨区配对，包含双稀释样本与两组质控。',
  cck: '相对存活率、抑制率，两组剂量响应与三次独立实验的 IC₅₀。',
  bradford: '尝试二次曲线，检查折返、反算范围与标准回算偏差。',
  mtt: '校正参考通道，以匹配对照计算活力、抑制率与剂量曲线。',
  dual: '同孔配对后计算比值，追溯无效内参和异常复孔。',
  rfu: '净 RFU、技术复孔离散度以及相对参考组的变化。',
  rlu: '净 RLU、分组统计与按对照归一化的倍数。',
  od: '单通道、波长相减或比值计算，按孔检查样本和参考。',
  time: '按 4 个时间点绘制轨迹，计算全程斜率和梯形面积。',
  dpph: '逐组匹配样本本底和溶剂对照，按实测范围检查 50% 清除浓度。',
  ldh: '两组独立的自发释放与最大释放对照，按名称匹配后计算相对释放率。',
}
export function Library() {
  const { doc, replace, importMode, saveProject } = useDesk()
  const [filter, set] = useState('all'),
    [query, search] = useState('')
  const entries = Object.entries(assays).filter(
    ([k, v]) =>
      (filter === 'all' ||
        filter === v.family ||
        (filter === 'endpoints' && ['release', 'radical'].includes(v.family))) &&
      [v.title, v.desc, k, descriptions[k], v.unit]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  return (
    <div className="plstack">
      <div className="plrow spread">
        <Tabs
          label="分析类别"
          active={filter}
          choose={set}
          items={{
            all: '全部',
            cal: '定量',
            viability: '活力',
            signal: '通道读数',
            time: '时间序列',
            endpoints: '清除与释放',
          }}
        />
        <Input value={query} set={search} aria-label="搜索实验类型" placeholder="搜索实验类型" />
      </div>
      {!doc.demo && (
        <Hint tone="warn">
          打开模拟项目会切换当前项目，可使用撤销返回。
          <Btn small tone="link" onClick={saveProject}>
            先保存当前项目
          </Btn>
        </Hint>
      )}
      <div className="pllibrary">
        {entries.map(([k, v]) => {
          const Icon = iconFor[v.icon] || FlaskConical
          return (
            <section className={'plcard method ' + v.family} key={k}>
              <div className="plrow">
                <div className="plstamp">
                  <Icon size={23} />
                </div>
                <div>
                  <h3>{v.title}</h3>
                  <small>{v.desc}</small>
                </div>
              </div>
              <p>{descriptions[k]}</p>
              <div className="plrow spread">
                <Btn small tone="soft" icon={Play} onClick={() => replace(demo(k), 'home')}>
                  打开示例
                </Btn>
                <Btn
                  small
                  icon={Download}
                  title={'下载 ' + v.title + ' 模拟练习 Excel'}
                  onClick={() => save('PlateLens-' + v.short + '-模拟练习.xlsx', excel(lesson(k)))}
                >
                  练习表
                </Btn>
                <Btn small tone="link" onClick={() => importMode(k)}>
                  导入我的数据 <ArrowRight size={14} />
                </Btn>
              </div>
            </section>
          )
        })}
      </div>
      {!entries.length && <Hint>没有匹配的实验。可使用通用吸光度、荧光或发光模式。</Hint>}
      <small>
        “练习表”可下载含核对答案的
        Excel，重新导入后会保留模拟标识。所有示例均为合成数据。选择“导入我的数据”会创建独立项目，需按实际说明书和布板重新核对参数。
      </small>
    </div>
  )
}
export function Help() {
  const { close, importMode, doc, navigate, rpc } = useDesk()
  const sections = [
    [
      '1　导入与识别',
      '上传 Excel，或复制整块数据到“粘贴表格”。支持 6、12、24、48、96 和 384 孔板。带行列标题的矩阵、转置表、孔位长表均可自动定位。没有识别出区域时在原表中选择 A1 孔对应的数据单元格。',
    ],
    [
      '2　复原实际布板',
      '先选择孔位类型，再填组名。触屏可用“追加点选”或“两点框选”。选中矩形后，进入“规则填充”，可按前两组全部孔位推断排列。若同向和蛇形都符合，核对换行或换列后的那一组。横向复孔表示同一组在一行；先列后行表示样本组由上到下编号。相同名称、条件和倍数会合并。校正依赖的背景和对照有多组时，请按名称指定。',
    ],
    [
      '3　核对与计算',
      '确认工作表、单位、通道和拟合方向。超出曲线范围时仅报告不等式。质控提示不会自动改写读数。若排除单孔，请填写原因。CCK-8 的相对活力反映相对读数，不能直接等同于活细胞比例。',
    ],
    [
      '4　看图与导出',
      '选择曲线上的点回到对应分组，双击孔位或选择结果行可查看来源。图表可导出 SVG 或 PNG。下载 HTML 报告后可用浏览器打印为 PDF。Excel 中保留完整读数、状态与分析设置。',
    ],
    [
      '项目与隐私',
      '当前会话使用内存，关闭、刷新或重启前请保存项目 JSON。项目含读数和已保存的资料文字，不含上传原件。请另外保留原始文件。' +
        (rpc ? '模型请求需要确认，图片会写入 DSH 附件存储，并交给模型服务。' : '离线版不含 DSH 模型服务。'),
    ],
    [
      '适用范围',
      '仅用于已取得的常规、低风险、非临床研究数据。不用于诊断或治疗决策。软件不会验证实验本身是否符合试剂盒要求。',
    ],
  ]
  return (
    <Modal
      title="使用指南"
      icon={HelpCircle}
      close={close}
      wide
      footer={
        <>
          <Btn
            onClick={() => {
              close()
              navigate('library')
            }}
          >
            浏览实验库
          </Btn>
          <Btn onClick={() => importMode(doc.mode)} tone="primary">
            导入数据
          </Btn>
        </>
      }
    >
      {sections.map(([title, s]) => (
        <div key={title} className="plprose">
          <h4>{title}</h4>
          {s}
        </div>
      ))}
      <small>PlateLens 0.1.0　·　{rpc ? 'DSH 插件' : '离线版'}　·　详细算法和第三方许可见项目仓库</small>
    </Modal>
  )
}
const downloads = [
  ['xlsx', 'Excel 分析工作簿', '逐孔读数、布板、结果、质控与计算参数', FileSpreadsheet],
  ['csv', '样本结果 CSV', 'UTF-8 编码的样本长表，保留界限和状态', Table2],
  ['html', '可打印报告', '结果摘要、当前图和所有板的样本结果', FileChartColumn],
  ['json', '可恢复项目', '包含原始读数、布板、设置和操作记录', FileJson],
  ['svg', '矢量图 SVG', '当前图表，适合继续排版', ChartSpline],
  ['png', '高清图片 PNG', '当前图表，宽度 2760 像素', FileImage],
]
export function ExportDialog() {
  const { doc, a, p, view, close, plot, open } = useDesk()
  const { data, kind } = useChart()
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(''),
    [done, setDone] = useState('')
  const chart = useRef(null),
    plate = useRef(null),
    request = useRef(null)
  const [progress, setProgress] = useState(null),
    [illustrate, setIllustrate] = useState(true)
  useEffect(() => () => request.current?.abort(), [])
  const [withBoard, setBoard] = useState(true),
    [withNotes, setNotes] = useState(false)
  const modes = { ...viewNames }
  if (!p.wells.some((w) => w.aux != null)) delete modes.aux
  const [mode, setMode] = useState(Object.hasOwn(modes, view) ? view : 'roles')
  async function download(type) {
    if (request.current) return
    const job = new AbortController()
    request.current = job
    setBusy(type)
    setError('')
    setDone('')
    setProgress(null)
    try {
      await new Promise((resolve) => setTimeout(resolve, 30))
      if (job.signal.aborted) return
      const base = fileName(doc.title) + (doc.confirmed ? '' : '-草稿')
      const isPlate = type.startsWith('plate-')
      const element = (isPlate ? plate : chart).current?.querySelector('svg')
      const svg = element ? new XMLSerializer().serializeToString(element) : ''
      const imageName =
        base +
        '-' +
        (isPlate || !data.overlay ? p.id : '多板') +
        '-' +
        fileName(isPlate ? viewNames[mode] : plot.title || data.title || chartNames[kind])
      if (type === 'xlsx') {
        const list = sheets(doc, a)
        if (illustrate) {
          const image = async (title, label, source) => {
            if (job.signal.aborted) throw Error('已取消生成工作簿')
            const body = await png(source, 1.5)
            list.push(
              figureSheet(title, label + '　·　' + statusOf(doc), new Uint8Array(await body.arrayBuffer())),
            )
          }
          if (svg && data.valid.length)
            await image(
              '图表快照',
              (data.subtitle || p.name) + '　/　' + (plot.title || data.title || chartNames[kind]),
              svg,
            )
          const plateImage = plate.current?.querySelector('svg')
          if (plateImage)
            await image(
              '孔板快照',
              p.id + '　/　' + viewNames[mode],
              new XMLSerializer().serializeToString(plateImage),
            )
        }
        const book = await excelAsync(list, setProgress, job.signal)
        if (!job.signal.aborted)
          save(base + '-分析.xlsx', book, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      } else if (type === 'csv') save(base + '-样本.csv', csv(sheets(doc, a)[1][1]), 'text/csv;charset=utf-8')
      else if (type === 'json') save(base + '.platelens.json', JSON.stringify(doc), 'application/json')
      else if (type === 'html') {
        const drawing = withBoard ? plate.current?.querySelector('svg')?.cloneNode(true) : null
        drawing?.querySelector('[data-source-line]')?.remove()
        const picture = drawing ? new XMLSerializer().serializeToString(drawing) : ''
        save(
          base + '-报告.html',
          report(doc, a, svg, { plate: picture, plateLabel: p.id + ' · ' + viewNames[mode], withNotes }),
          'text/html;charset=utf-8',
        )
      } else if (!svg) throw Error('暂无可导出的图表')
      else if (type.endsWith('svg')) save(imageName + '.svg', svg, 'image/svg+xml;charset=utf-8')
      else if (type.endsWith('png')) {
        const blob = await png(svg, isPlate ? 2 : 3)
        if (job.signal.aborted) return
        save(imageName + '.png', blob, 'image/png')
      }
      setDone(
        (isPlate ? '孔板图 ' : '') +
          type.replace('plate-', '').toUpperCase() +
          ' 下载已发起，请查看浏览器的下载列表。',
      )
    } catch (e) {
      setError(e.message)
    } finally {
      request.current = null
      setBusy('')
      setProgress(null)
    }
  }
  return (
    <Modal
      icon={Download}
      title="导出分析结果"
      close={close}
      wide
      footer={
        <>
          <small className="grow">{busy ? '正在生成 ' + busy.toUpperCase() + '…' : statusOf(doc)}</small>
          {!busy && !doc.confirmed && <Btn onClick={() => open('confirm')}>核对布板</Btn>}
          {busy === 'xlsx' ? (
            <Btn onClick={() => request.current?.abort()}>取消生成</Btn>
          ) : (
            <Btn onClick={close}>完成</Btn>
          )}
        </>
      }
    >
      <div className="plrow spread">
        <strong>{clip(doc.title, 40)}</strong>
        <span>
          {doc.plates.length} 块板 · {a.samples.length} 个样本分组
        </span>
      </div>
      {(!doc.confirmed || a.rows.some((r) => r.issues.length) || a.plates.some((r) => r.alerts.length)) && (
        <Hint tone="warn">
          {!doc.confirmed ? '尚未核对，导出会标为草稿。' : ''}本项目有{' '}
          {a.rows.filter((r) => r.issues.length).length} 个待复核分组、
          {a.plates.reduce((n, b) => n + b.alerts.length, 0)} 条板级提示，详情已写入工作簿。
        </Hint>
      )}
      {progress && (
        <div className="plrow" role="status">
          <progress aria-label="工作簿导出进度" className="grow" max={100} value={progress.percent} />
          <b>{progress.percent}%</b>
          <small>{progress.title}</small>
        </div>
      )}
      <Check value={illustrate} disabled={!!busy} set={setIllustrate}>
        Excel 附上当前可用图表与整板图（静态快照）
      </Check>
      <div className="plrow">
        <Check value={withBoard} disabled={!!busy} set={setBoard}>
          打印报告附上当前孔板图
        </Check>
        {doc.cfg.manual && (
          <Check value={withNotes} set={setNotes} disabled={!!busy}>
            打印报告附上说明书摘录与项目备注
          </Check>
        )}
      </div>
      <div className="pldownloads">
        {downloads.map(([type, title, desc, Icon]) => (
          <button
            key={type}
            onClick={() => download(type)}
            disabled={!!busy || (['png', 'svg'].includes(type) && !data.valid.length)}
          >
            <div className="plstamp">
              <Icon size={22} />
            </div>
            <div>
              <b>{title}</b>
              <small>{desc}</small>
            </div>
            <Download size={16} />
          </button>
        ))}
      </div>
      <div className="plrow">
        <strong>整板图片</strong>
        <Select aria-label="整板图片模式" options={modes} value={mode} set={setMode} />
        <span className="grow" />
        <Btn icon={FileImage} disabled={!!busy} onClick={() => download('plate-svg')}>
          孔板 SVG
        </Btn>
        <Btn icon={FileImage} disabled={!!busy} onClick={() => download('plate-png')}>
          孔板 PNG
        </Btn>
      </div>
      <small>
        当前图表　{data.subtitle || p.name} / {plot.title || data.title || chartNames[kind]}
        　·　报告下载后可打开并打印为 PDF。报告保留项目名、板名、试剂盒标识和样本名，项目与 Excel
        还保留原始来源及资料备注。分享前请检查。
      </small>
      {error && <Hint tone="warn">{error}</Hint>}
      {done && <Hint tone="ok">{done}</Hint>}
      <div className="plhidden" aria-hidden="true" ref={plate}>
        <PlateGraphic mode={mode} />
      </div>
      <div className="plhidden" aria-hidden="true" ref={chart}>
        <Plot large print />
      </div>
    </Modal>
  )
}
