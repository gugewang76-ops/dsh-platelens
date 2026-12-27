import { limitPlan } from './limits.js'
import { editBoards } from './layouts.js'
import React, { useState, useRef, useMemo, useEffect } from 'react'
import {
  LayoutDashboard,
  Grid3X3,
  ChartSpline,
  TableProperties,
  BookOpen,
  Upload,
  Download,
  ChevronDown,
  SlidersHorizontal,
  Undo2,
  Redo2,
  History,
  Sun,
  Moon,
  HelpCircle,
  Save,
  CheckCheck,
  Sparkles,
  Layers3,
  ChevronRight,
  ChevronLeft,
  X,
} from 'lucide-react'
import { assays, revise, validateConfig, convert } from './project.js'
import { methods } from './math.js'
import { analyze } from './engine.js'
import { demo } from './demo.js'
import { save, fileName } from './output.js'
import logo from '../assets/icon.svg'
import css from './app.css'
import responsive from './responsive.css'
import { Desk, useDesk } from './store.jsx'
import { Btn, Hint, Select, clip, asOptions } from './ui.jsx'
import { Assistant } from './Assistant.jsx'
import { Chart } from './Chart.jsx'
import { Plate } from './Plate.jsx'
import { LayoutEditor, LayoutDialog } from './Editor.jsx'
import { Results, Trace, Reviews, ExtraResults } from './Results.jsx'
import { Help, Library, ExportDialog } from './Workspace.jsx'
import { Settings, Confirm, LogDialog } from './Settings.jsx'
import { ImportDialog } from './Import.jsx'
const nav = [
  ['home', '工作台', LayoutDashboard],
  ['layout', '布板编辑', Grid3X3],
  ['results', '结果质控', TableProperties],
  ['charts', '图表', ChartSpline],
  ['library', '实验库', BookOpen],
]
const modals = {
  help: Help,
  layoutfile: LayoutDialog,
  sync: LayoutDialog,
  settings: Settings,
  assist: Assistant,
  confirm: Confirm,
  history: LogDialog,
  import: ImportDialog,
  trace: Trace,
  export: ExportDialog,
}
function Header() {
  const { navigate, tab, dark, setDark, open, saveProject } = useDesk()
  return (
    <header className="plnav">
      <div className="plnavin">
        <button type="button" className="plbrand" onClick={() => navigate('home')}>
          <img src={logo} width={42} height={42} alt="" />
          <span>
            <b>酶标仪数据分析助手</b>
            <small>PLATELENS</small>
          </span>
        </button>
        <nav aria-label="分析导航">
          {nav.map(([k, name, Icon]) => (
            <button
              type="button"
              key={k}
              onClick={() => navigate(k)}
              aria-current={tab === k ? 'page' : undefined}
            >
              <Icon size={17} strokeWidth={1.8} />
              <span>{name}</span>
            </button>
          ))}
        </nav>
        <div className="plrow endnav">
          <Btn icon={Save} label="保存项目 JSON" onClick={saveProject}>
            <span>保存项目</span>
          </Btn>
          <Btn
            tone="ghost"
            icon={dark ? Sun : Moon}
            label={dark ? '切换浅色' : '切换深色'}
            onClick={() => setDark((v) => !v)}
          />
          <Btn tone="ghost" icon={HelpCircle} label="使用指南" onClick={() => open('help')} />
        </div>
      </div>
    </header>
  )
}
function Banner() {
  const { doc, pa, open, navigate, tab, importMode } = useDesk()
  const lib = tab === 'library',
    assay = assays[doc.mode]
  const title = lib ? '实验库' : assay.title
  const groups = pa.rows.filter((r) => r.role === 'sample'),
    issues = pa.rows.filter((r) => r.issues.length > 0)
  return (
    <div className="plbanner">
      <svg className="plwave" viewBox="0 0 580 110" preserveAspectRatio="none" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <path
            key={i}
            d={
              'M 0 ' +
              (99 - i * 1.5) +
              ' C 140 ' +
              (107 - i * 7) +
              ', 145 ' +
              (-50 + i * 9) +
              ', 282 ' +
              (42 + i * 6) +
              ' S 463 ' +
              (37 + i * 6) +
              ', 580 ' +
              (0 + i * 7)
            }
            stroke="currentColor"
            strokeWidth={i === 5 ? '2' : '1.1'}
            fill="none"
            opacity={0.3 + i * 0.045}
          />
        ))}
      </svg>
      <div className="plhero">
        <div className="pltitle">
          <h2>{title}</h2>
          {!lib && (
            <>
              <Btn
                tone="ghost"
                small
                icon={ChevronDown}
                label="切换实验类型"
                onClick={() => navigate('library')}
              />
              {doc.demo && <span className="plbadge demo">模拟数据</span>}
              {!doc.confirmed && (
                <button className="plbadge warn" onClick={() => open('confirm')}>
                  待核对 <ChevronRight size={13} />
                </button>
              )}
              {!doc.demo && doc.confirmed && <span className="plbadge green">已核对</span>}
            </>
          )}
        </div>
        {lib ? (
          <div className="plmeta">选择分析类型，打开示例或导入自己的数据</div>
        ) : (
          <div className="plmeta">
            {!doc.demo && (
              <>
                <button onClick={() => open('settings')} title={doc.title}>
                  {clip(doc.title, 19)}
                </button>
                <i />
              </>
            )}
            <span>{doc.plates.length} 块孔板</span>
            <i />
            <span>本板 {groups.length} 个样本组</span>
            <i />
            <button onClick={() => navigate('results')} className={issues.length ? 'attention' : ''}>
              {issues.length} 组待复核
            </button>
          </div>
        )}
      </div>
      <div className="plactions">
        <Btn icon={Sparkles} tone="light" onClick={() => open('assist')}>
          布板助手
        </Btn>
        <Btn icon={Download} tone="light" onClick={() => open('export')}>
          导出结果
        </Btn>
        <Btn tone="primary" icon={Upload} onClick={() => importMode(doc.mode)}>
          导入数据
        </Btn>
      </div>
    </div>
  )
}
function Tools() {
  const { doc, pa, a, tab, undo, redo, past, future, open, board, setBoard, navigate } = useDesk()
  const opts = asOptions(doc.plates, (q, i) => q.id + '　' + clip(q.name, 25))
  const show =
    a.family === 'cal'
      ? methods[doc.cfg.model] + ' · ' + (doc.cfg.display || doc.cfg.unit)
      : a.family === 'viability'
        ? '活力与抑制率'
        : doc.cfg.unit
  return (
    <>
      <div className="pltools">
        <div className="plrow lefttools">
          <Layers3 size={17} />
          <Select aria-label="当前孔板" value={board} options={opts} set={(v) => setBoard(+v)} />
          {doc.plates.length > 1 && (
            <>
              <Btn
                tone="ghost"
                icon={ChevronLeft}
                small
                label="上一板"
                disabled={board === 0}
                onClick={() => setBoard(board - 1)}
              />
              <Btn
                tone="ghost"
                small
                icon={ChevronRight}
                label="下一板"
                disabled={board === doc.plates.length - 1}
                onClick={() => setBoard(board + 1)}
              />
            </>
          )}
          <span className="plseparator" />
          <span className="plmuted">{show}</span>
        </div>
        <div className="plrow righttools">
          <Btn icon={Undo2} tone="ghost" label="撤销" onClick={undo} disabled={!past.length} />
          <Btn icon={Redo2} tone="ghost" label="重做" onClick={redo} disabled={!future.length} />
          <Btn icon={History} tone="ghost" label="操作记录" onClick={() => open('history')} />
          <span className="plseparator" />
          <Btn icon={SlidersHorizontal} tone="soft" onClick={() => open('settings')}>
            分析设置
          </Btn>
          {(!doc.confirmed || tab === 'layout') && (
            <Btn icon={CheckCheck} tone="primary" onClick={() => open('confirm')}>
              核对布板
            </Btn>
          )}
        </div>
      </div>
      {tab !== 'results' && pa.alerts.length > 0 && (
        <Hint tone="warn">
          <span>{pa.alerts.slice(0, 2).join(' · ')}</span>{' '}
          <Btn small tone="link" onClick={() => navigate('results')}>
            查看 {pa.alerts.length} 条提示 <ChevronRight size={13} />
          </Btn>
        </Hint>
      )}
    </>
  )
}
function firstSelection(q) {
  const sample = q.wells.find((w) => w.role === 'sample' && !w.exclude)
  return sample
    ? q.wells
        .filter(
          (w) =>
            w.role === 'sample' &&
            w.name === sample.name &&
            w.series === sample.series &&
            w.dil === sample.dil &&
            w.x === sample.x &&
            w.bg === sample.bg &&
            w.ctrl === sample.ctrl,
        )
        .map((w) => w.well)
    : [q.wells.find((w) => w.raw !== null)?.well || 'A1']
}
function Main({ session, rpc }) {
  const [doc, setDoc] = useState(() => session.doc || demo('bca')),
    [board, chooseBoard] = useState(session.board || 0),
    [tab, setTab] = useState(session.tab || 'home')
  const [past, setPast] = useState(session.past || []),
    [future, setFuture] = useState(session.future || [])
  const [modal, setModal] = useState(''),
    [initialMode, setMode] = useState(''),
    [initialFiles, setFiles] = useState([])
  const [dark, setDark] = useState(session.dark ?? false),
    [selected, setSelected] = useState(() => session.selected || firstSelection(doc.plates[board])),
    [filters, setFilters] = useState({})
  const [view, setView] = useState(session.view || 'roles'),
    [plot, setPlot] = useState(session.plot || {})
  const [message, say] = useState(''),
    timer = useRef(null),
    main = useRef(null)
  const p = doc.plates[board],
    a = useMemo(() => analyze(doc), [doc]),
    pa = a.plates[board]
  const target = useMemo(() => {
    if (!selected.length) return null
    const w = pa.rows.find((r) => r.wells.includes(selected[0]))
    return w && selected.every((s) => w.wells.includes(s)) ? w : null
  }, [pa, selected])
  useEffect(() => {
    Object.assign(session, { doc, past, future, board, tab, dark, selected, plot, view })
  }, [session, doc, past, future, board, tab, dark, selected, plot, view])
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    const warn = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    if (!doc.demo) window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [doc.demo])
  const notice = (s) => {
    clearTimeout(timer.current)
    say(s)
    timer.current = setTimeout(() => say(''), 3500)
  }
  const fail = (e) => notice(e?.message || String(e))
  const close = () => {
    setModal('')
    setFiles([])
  }
  const open = (name) => {
    clearTimeout(timer.current)
    say('')
    setModal(name)
  }
  const navigate = (k) => {
    setTab(k)
    setFilters({})
    if (main.current) main.current.scrollTop = 0
  }
  const snapshot = () => ({ doc, board, tab, selected, plot, view })
  const historyDepth = (d) =>
    Math.min(32, Math.max(3, Math.floor(130000 / d.plates.reduce((sum, x) => sum + x.wells.length, 0))))
  function commit(next) {
    setPast((prev) => [...prev, snapshot()].slice(-historyDepth(next)))
    setFuture([])
    setDoc(next)
  }
  function go(s) {
    setDoc(s.doc)
    chooseBoard(s.board)
    setSelected(s.selected)
    setPlot(s.plot)
    setView(s.view)
    navigate(s.tab)
    close()
  }
  function undo() {
    if (!past.length) return
    setPast(past.slice(0, -1))
    setFuture([...future, snapshot()])
    go(past.at(-1))
    notice('已撤销上一步')
  }
  function redo() {
    if (!future.length) return
    setPast([...past, snapshot()])
    setFuture(future.slice(0, -1))
    go(future.at(-1))
    notice('已重做')
  }
  function replace(next, k = 'home', idx = 0) {
    commit(next)
    chooseBoard(idx)
    setSelected(firstSelection(next.plates[idx]))
    setPlot({})
    setView('roles')
    navigate(k)
    close()
  }
  function patchPlate(q, msg) {
    commit(revise(doc, { plates: doc.plates.map((x) => (x === p ? q : x)) }, p.id + ' · ' + msg))
  }
  function applyEdits(edits, settings, msg, targets = [p.id], dilution = false, policy = null) {
    const cfg = validateConfig(doc.mode, { ...doc.cfg, ...settings })
    if (a.family === 'cal') convert(cfg.unit, cfg.display)
    const limits = limitPlan(doc, cfg, policy)
    if (!limits.ready) throw Error('请确认已有质控限值的单位')
    const changed = edits.length ? editBoards(limits.plates, p, edits, targets, dilution) : limits.plates
    const scope = targets.length > 1 ? targets.length + ' 板 · ' + targets.join(',') : targets[0]
    commit(
      revise(
        doc,
        { cfg, plates: changed },
        [limits.note, msg, edits.length ? scope : ''].filter(Boolean).join(' · '),
      ),
    )
  }
  function setBoard(n) {
    if (!doc.plates[n]) return
    chooseBoard(n)
    setSelected(firstSelection(doc.plates[n]))
    setPlot((o) => ({ ...o, index: 0, start: 0, title: '' }))
    setFilters({})
  }
  function focus(r, detail = true) {
    const idx = doc.plates.findIndex((x) => x.id === r.pid)
    if (idx < 0) return
    if (idx !== board) setBoard(idx)
    setSelected(r.wells)
    if (detail) open('trace')
    else if (tab === 'charts') open('trace')
  }
  function importMode(mode, files = []) {
    setMode(mode)
    setFiles(files)
    open('import')
  }
  const saveProject = () => {
    save(fileName(doc.title) + '.platelens.json', JSON.stringify(doc), 'application/json')
    notice('项目 JSON 下载已发起，导入文件可恢复')
  }
  function shortcuts(e) {
    if (
      modal ||
      e.target.closest('input,textarea,select,[contenteditable=true]') ||
      (!e.ctrlKey && !e.metaKey)
    )
      return
    const k = e.key.toLowerCase()
    if (!['z', 'y', 's'].includes(k)) return
    e.preventDefault()
    e.stopPropagation()
    if (k === 's') saveProject()
    else if (k === 'y' || e.shiftKey) redo()
    else undo()
  }
  const Dialog = modals[modal]
  return (
    <Desk.Provider
      value={{
        doc,
        a,
        pa,
        p,
        board,
        tab,
        navigate,
        setBoard,
        view,
        setView,
        plot,
        setPlot,
        filters,
        setFilters,
        selected,
        setSelected,
        target,
        focus,
        modal,
        open,
        close,
        dark,
        setDark,
        initialMode,
        initialFiles,
        importMode,
        replace,
        applyEdits,
        patchPlate,
        commit,
        past,
        future,
        undo,
        redo,
        notice,
        fail,
        rpc,
        saveProject,
      }}
    >
      <div
        className={'plx ' + (dark ? 'dark' : '')}
        onKeyDown={shortcuts}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) e.preventDefault()
        }}
        onDrop={(e) => {
          if (e.dataTransfer.files.length) {
            e.preventDefault()
            if (!modal) importMode(doc.mode, Array.from(e.dataTransfer.files))
          }
        }}
      >
        <style>{css + responsive}</style>
        <div className="plstage" inert={modal ? true : undefined}>
          <Header />
          <main className="plmain" ref={main}>
            <div className="plinner">
              <Banner />
              {tab !== 'library' && <Tools />}
              {tab === 'home' && (
                <>
                  <div className="plcolumns dashboard">
                    <Plate key={p.id} />
                    <Chart />
                  </div>
                  <Results compact />
                </>
              )}
              {tab === 'layout' && <LayoutEditor key={p.id} />}
              {tab === 'results' && (
                <>
                  <Reviews />
                  <Results />
                  <ExtraResults />
                </>
              )}
              {tab === 'charts' && (
                <>
                  <Chart large />
                  <ExtraResults />
                </>
              )}
              {tab === 'library' && <Library />}
              <footer>
                PlateLens 0.1.0　·　{rpc ? 'DSH 插件' : '离线版'}　·　
                {doc.demo ? '模拟数据仅供演示' : '当前项目保存在会话内，退出前请保存 JSON'}
              </footer>
            </div>
          </main>
        </div>
        {Dialog && <Dialog />}
        {message && (
          <div className="pltoast" role="status">
            {message}
            <button onClick={() => say('')} aria-label="关闭提示">
              <X size={15} />
            </button>
          </div>
        )}
      </div>
    </Desk.Provider>
  )
}
class Guard extends React.Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="plx">
        <style>{css + responsive}</style>
        <div className="plcard">
          <h3>当前视图无法显示</h3>
          <p>可先下载最近一次正常显示的项目，再返回模拟工作台。</p>
          <div className="plrow">
            <Btn
              disabled={!this.props.session.doc}
              onClick={() =>
                save('PlateLens-recovery.json', JSON.stringify(this.props.session.doc), 'application/json')
              }
            >
              保存最近项目
            </Btn>
            <Btn
              onClick={() => {
                for (const k of Object.keys(this.props.session)) delete this.props.session[k]
                this.setState({ failed: false })
              }}
            >
              返回工作台
            </Btn>
          </div>
        </div>
      </div>
    )
  }
}
export function App({ session, rpc }) {
  return (
    <Guard session={session}>
      <Main session={session} rpc={rpc} />
    </Guard>
  )
}
