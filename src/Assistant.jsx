import { limitPlan } from './limits.js'
import { LimitSwitch } from './LimitSwitch.jsx'
import { Photo } from './Photo.jsx'
import { photoData } from './photo.js'
import React, { useMemo, useRef, useState } from 'react'
import { Sparkles, Send, FileText, ImagePlus, CheckCheck, ShieldCheck } from 'lucide-react'
import { Evidence } from './KitReview.jsx'
import { ChangeBoard, Impact } from './ChangeBoard.jsx'
import { useDesk } from './store.jsx'
import { askData, offline, validateProposal } from './assist.js'
import { readManual } from './manual.js'
import { Btn, Tabs, Modal, Field, Hint, Check, Table, Diffs, clip } from './ui.jsx'
import { compactRange } from './Plate.jsx'
import { assays } from './project.js'
export function Assistant() {
  const { doc, p, selected, rpc, close, notice, applyEdits } = useDesk()
  const [engine, setEngine] = useState('local'),
    [request, setRequest] = useState(''),
    [notes, setNotes] = useState(''),
    [img, setImg] = useState(''),
    [evidence, setEvidence] = useState([])
  const [mask, setMask] = useState(false),
    [include, setInclude] = useState(false),
    [step, setStep] = useState('input'),
    [proposal, setProposal] = useState(null),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState(''),
    [keep, setKeep] = useState(false)
  const [selection, setSelection] = useState(null),
    [answers, setAnswers] = useState({})
  const attachment = useRef(null),
    pdf = useRef(null)
  const remote = engine === 'ai',
    q = useMemo(() => askData(doc, p, request, notes, include, mask), [doc, p, request, notes, include, mask])
  const prefix = selected.length ? compactRange(p, selected) : 'A1:A2'
  const samples = [
    prefix + ' 设为背景孔',
    prefix + ' 样本 S01',
    ...(assays[doc.mode].family === 'cal' ? [prefix + ' 稀释 5 倍', '改为四参数'] : []),
    'CV 10%',
  ]
  const examples =
    p.cols >= 12 && p.rows === 8
      ? [
          ['横向双孔', 'A3:H8 样本从 S01 开始，横向双孔，按行'],
          ['跨区重复', 'A5:H12 样本从 S01 开始，左右半板重复，先列后行'],
          ...(assays[doc.mode].family === 'cal'
            ? [
                [
                  '标准品',
                  '前两列标准品，从上到下，横向双孔，浓度为 0 125 250 500 750 1000 1500 2000，0 作零标准',
                ],
              ]
            : []),
          ...(assays[doc.mode].family === 'viability'
            ? [
                [
                  '处理系列',
                  'A2:C9 处理 X，每列三复孔，浓度 0.125 0.25 0.5 1 2 4 8 16，参考组 溶剂，背景组 空白',
                ],
              ]
            : []),
        ]
      : []
  const [policy, setPolicy] = useState(null)
  function clear() {
    setPolicy(null)
    setErr('')
    setAnswers({})
    setKeep(false)
    setStep('input')
    setProposal(null)
  }
  async function read(file, photo) {
    if (!file) return
    setBusy(photo ? '检查图片' : '本地提取文字')
    clear()
    try {
      if (photo) {
        setImg('')
        setSelection(null)
        setImg(await photoData(file))
      } else {
        setEvidence([])
        const result = await readManual(file)
        if (!result.length) throw Error('未找到分析规则，可直接复制所需段落。')
        setEvidence(result)
      }
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy('')
    }
  }
  function add(text) {
    if (notes.length + text.length + 1 > 12000) {
      setErr('摘录已达上限，请精简文字')
      return
    }
    setNotes((t) => [t, text].filter(Boolean).join('\n'))
  }
  function addAll() {
    const seen = new Set(),
      lines = []
    for (const { kind, fragment, page } of evidence) {
      const key = page + '-' + fragment
      if (
        kind === '示例数据' ||
        /typical data|example of results|典型数据|仅供参考|demonstration only/i.test(fragment) ||
        seen.has(key)
      )
        continue
      seen.add(key)
      lines.push('第 ' + page + ' 页 · ' + kind + '　' + fragment)
    }
    add(lines.join('\n'))
  }
  function previewRules(settings) {
    try {
      const next = validateProposal(
        {
          reply:
            '您在分析摘录中手动勾选了 ' +
            Object.keys(settings).length +
            ' 项。请核对下方实际变化及联动设置。',
          settings,
        },
        doc.mode,
        doc.cfg,
        p,
      )
      setProposal({ ...next, evidence: true })
      setErr('')
      setStep('result')
    } catch (e) {
      setErr(e.message)
    }
  }
  async function ask() {
    setBusy('正在等待 DSH 模型')
    setErr('')
    try {
      const res = remote
        ? validateProposal(
            await rpc({ op: 'suggest', confirmed: true, query: q, image: img || undefined }),
            doc.mode,
            doc.cfg,
            p,
          )
        : offline(doc, p, request)
      setAnswers({})
      setProposal(res)
      setStep('result')
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy('')
    }
  }
  const origin = proposal?.evidence ? '说明书核对' : remote ? 'DSH 模型' : '本地指令'
  const settings = { ...proposal?.settings, ...(keep && notes.trim() ? { manual: notes.trim() } : {}) }
  const limits = limitPlan(doc, { ...doc.cfg, ...settings }, policy)
  const conflict = !!limits.count && proposal?.edits.some((e) => e.role === 'qc')
  function apply() {
    try {
      applyEdits(
        proposal.edits,
        settings,
        origin + '提议经用户确认 · ' + proposal.edits.length + ' 孔 · ' + Object.keys(settings).join('、'),
        [p.id],
        false,
        policy,
      )
      notice('已应用提议，可在顶部撤销')
      close()
    } catch (e) {
      setErr(e.message)
    }
  }
  function followup() {
    const replies = proposal.questions.flatMap((question, i) =>
      answers[i]?.trim() ? ['待核对的问题「' + question + '」\n我的补充　' + answers[i].trim()] : [],
    )
    if (!replies.length) return
    const next = [request.trim(), ...replies].join('\n')
    if (next.length > 2500) {
      setErr('补充后的请求超过 2500 字。请精简，或返回修改原描述。')
      return
    }
    setRequest(next)
    setAnswers({})
    clear()
  }
  const canSend = request.trim() && (!remote || (!!rpc && !selection))
  const canApply =
    limits.ready && !conflict && !!proposal && (proposal.edits.length || Object.keys(settings).length)
  function saveNotes() {
    try {
      applyEdits([], { manual: notes.trim() }, '更新说明书分析摘录')
      close()
      notice('摘录已保存到本项目')
    } catch (e) {
      setErr(e.message)
    }
  }
  const footer = (
    <>
      {step !== 'input' && (
        <Btn onClick={clear} disabled={!!busy}>
          返回修改
        </Btn>
      )}
      <span className="grow" />
      <Btn onClick={close}>关闭</Btn>
      {step === 'input' ? (
        <Btn
          tone="primary"
          disabled={!!busy || !canSend}
          icon={remote ? ShieldCheck : Sparkles}
          onClick={
            remote
              ? () => {
                  setErr('')
                  setStep('preview')
                }
              : ask
          }
        >
          {remote ? '检查发送内容' : '生成本地预览'}
        </Btn>
      ) : step === 'preview' ? (
        <Btn tone="primary" icon={Send} disabled={!!busy} onClick={ask}>
          同意并发送至 DSH 模型
        </Btn>
      ) : (
        <Btn tone="primary" icon={CheckCheck} disabled={!canApply} onClick={apply}>
          确认应用提议
        </Btn>
      )}
    </>
  )
  return (
    <Modal contentKey={step} title="布板助手" icon={Sparkles} wide close={close} footer={footer}>
      {step === 'input' && (
        <>
          <div className="plrow spread">
            <Tabs
              active={engine}
              items={{ local: '本地指令', ai: 'DSH 模型' }}
              choose={(v) => {
                setEngine(v)
                clear()
              }}
              label="助手模式"
            />
            <small>
              {p.name} · {p.rows} × {p.cols}
            </small>
          </div>
          {remote ? (
            rpc ? (
              <Hint>
                可描述实际布板、上传图片，或请模型根据说明书分析段落提出设置。发送前可逐项检查。不会自动发送读数表。
              </Hint>
            ) : (
              <Hint tone="warn">
                离线版无法调用模型。可以本地提取说明书、按规则布板，或在 DSH 中打开插件。
              </Hint>
            )
          ) : (
            <Hint>
              本地识别明确的孔位、稀释倍数、拟合方法和 CV 指令。多条指令请换行，不会联网。复杂描述请使用 DSH
              模型。
            </Hint>
          )}
          <Field label={remote ? '希望助手如何整理？' : '输入指令'}>
            <textarea
              rows={4}
              value={request}
              maxLength={2500}
              onChange={(e) => setRequest(e.target.value)}
              placeholder={
                remote
                  ? '说明书中的结果分析用什么模型？请列出原文页码、应核对的信息，先不要改孔位。'
                  : 'A1:A2 设为空白\nA3:A4 样本 S01'
              }
            />
          </Field>
          {!remote && (
            <div className="plrow">
              {samples.map((t) => (
                <Btn tone="soft" small key={t} onClick={() => setRequest(clip(t, 2500))}>
                  {clip(t, 30)}
                </Btn>
              ))}
            </div>
          )}
          {examples.length > 0 && (
            <div className="plrow">
              <small>示例句式，需替换为实际记录</small>
              {examples.map(([k, t]) => (
                <Btn small tone="link" key={k} onClick={() => setRequest(t)}>
                  {k}
                </Btn>
              ))}
            </div>
          )}
          <details className="pldetails" open={remote || undefined}>
            <summary>试剂盒说明书与分析依据</summary>
            <input
              hidden
              type="file"
              accept=".pdf,.txt"
              ref={pdf}
              onChange={(e) => {
                read(e.target.files[0], false)
                e.target.value = ''
              }}
            />
            <div className="plrow">
              <Btn icon={FileText} disabled={!!busy} onClick={() => pdf.current.click()}>
                本地读取 PDF / TXT
              </Btn>
              {evidence.length > 0 && (
                <Btn tone="link" onClick={addAll}>
                  加入分析摘录
                </Btn>
              )}
              {doc.cfg.manual && (
                <Btn tone="link" onClick={() => setNotes(doc.cfg.manual)}>
                  载入已存摘录
                </Btn>
              )}
            </div>
            {evidence.length > 0 && (
              <>
                <Hint>
                  按每页关键词定位片段，可能截断上下文。请核对方法、权重、单位、零点和示例表。页码为 PDF
                  顺序，扫描图不做自动识别。
                </Hint>
                <Table
                  size={5}
                  headers={['页码', '关键词', '原文片段', '选择']}
                  rows={evidence.map((e) => [
                    e.page,
                    e.kind,
                    <div key="snippet" className="plsnippet">
                      {e.fragment}
                    </div>,
                    <Btn
                      key="button"
                      tone="link"
                      small
                      onClick={() => add('第 ' + e.page + ' 页 · ' + e.kind + '　' + e.fragment)}
                    >
                      加入
                    </Btn>,
                  ])}
                />
              </>
            )}
            <Field label="已选摘录（可编辑）">
              <textarea
                value={notes}
                maxLength={12000}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="仅保留需要的分析说明，去除敏感信息。典型数据不作实际读数。"
                rows={3}
              />
            </Field>
            <div className="plrow spread">
              <small>{notes.length} / 12000　·　手动保存将替换项目内原有摘录</small>
              <Btn small disabled={!notes.trim()} onClick={saveNotes}>
                仅保存摘录
              </Btn>
            </div>
            {notes.trim() && <Evidence key={notes} notes={notes} doc={doc} preview={previewRules} />}
          </details>
          {remote && (
            <>
              <input
                hidden
                type="file"
                accept="image/png,image/jpeg"
                ref={attachment}
                onChange={(e) => {
                  read(e.target.files[0], true)
                  e.target.value = ''
                }}
              />
              <div className="plrow spread">
                <Btn icon={ImagePlus} disabled={!!busy} onClick={() => attachment.current.click()}>
                  {img ? '更换图片' : '添加布板照片或截图'}
                </Btn>
                <Check value={mask} set={setMask}>
                  附带孔位状态
                </Check>
                <Check value={include} set={setInclude}>
                  附带本板孔位与样本名
                </Check>
              </div>
              {mask && (
                <small>
                  状态图仅显示有值 V、空位 ·、异常 !，不附带读数、文件名或单元格。不会根据空位推断复孔和对照。
                </small>
              )}
              {img && <Photo img={img} setImg={setImg} selection={selection} setSelection={setSelection} />}
              <small>
                PNG 或 JPEG，最多 16 MB。图片会在本地重新编码，去除原文件元数据并将长边限制在 2560
                像素以内。使用图片需要支持视觉的模型。
              </small>
            </>
          )}
        </>
      )}
      {step === 'preview' && (
        <>
          <Hint tone="warn">
            点击发送后，下列数据会经 DSH 传给当前配置的模型服务。
            {img ? '下方预览的图片将作为 DSH 附件保存并发送，请再检查一次是否含有敏感内容。' : ''}
            服务方可能按其政策保留请求。未单独附带工作簿和 PDF。
          </Hint>
          <pre className="plcode">{JSON.stringify(q, null, 2)}</pre>
          {img && <img className="plphoto" src={img} alt="将作为 DSH 附件发送的处理后图片" />}
        </>
      )}
      {step === 'result' && proposal && (
        <>
          <h4>{origin} · 尚未应用</h4>
          <div className="plprose">{proposal.reply}</div>
          {remote && proposal.questions.length ? (
            <div className="plstack">
              <h4>补充实际记录</h4>
              {proposal.questions.map((t, i) => (
                <Field key={i} label={t}>
                  <textarea
                    rows={2}
                    value={answers[i] || ''}
                    maxLength={600}
                    onChange={(e) => setAnswers({ ...answers, [i]: e.target.value })}
                    placeholder="仅填写有依据的信息，不确定时可留空"
                  />
                </Field>
              ))}
              <div className="plrow">
                <Btn tone="soft" onClick={followup} disabled={!Object.values(answers).some((v) => v.trim())}>
                  将回答加入请求
                </Btn>
                <small>回到输入页检查，暂不发送，也不修改布板。</small>
              </div>
            </div>
          ) : (
            proposal.questions.map((t, i) => <Hint key={i}>{t}</Hint>)
          )}
          {proposal.warnings.map((t, i) => (
            <Hint key={i} tone="warn">
              {t}
            </Hint>
          ))}
          {notes.trim() && (
            <Check value={keep} set={setKeep}>
              同时保存已选摘录，替换原资料备注
            </Check>
          )}
          {proposal.edits.length > 0 && (
            <div className="plmuted">
              指令覆盖 {proposal.edits.length} 个孔 · 仅修改分组与计算参数，保留原始读数
            </div>
          )}
          <LimitSwitch plan={limits} set={setPolicy} />
          {conflict ? (
            <Hint tone="warn">
              提议同时改写了质控孔和输出单位。请先在分析设置中处理原质控范围，再单独修改分组。
            </Hint>
          ) : (
            limits.ready && (
              <Impact
                base={limits.plates.find((q) => q.id === p.id)}
                edits={proposal.edits}
                settings={settings}
              />
            )
          )}
          {proposal.edits.length > 3 && <ChangeBoard p={p} edits={proposal.edits} />}
          <Diffs p={p} edits={proposal.edits} settings={settings} cfg={doc.cfg} />
          {canApply > 0 ? (
            <small>请核对方向、复孔、浓度和来源。孔位修改仅限当前板，分析设置影响项目中的所有板。</small>
          ) : (
            <small>未提出可直接应用的改动。可补充信息后再试。</small>
          )}
        </>
      )}
      {busy && <Hint>{busy}…</Hint>}
      {err && <Hint tone="warn">{err}</Hint>}
    </Modal>
  )
}
