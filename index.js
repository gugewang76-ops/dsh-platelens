import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { key, pkg, descriptors } from './src/wire.js'
import { propose } from './src/assist.js'
import { stats, finite, fitCurve, methods, kinetics } from './src/math.js'
import { estimateResponse } from './src/engine.js'
export const name = 'platelens',
  inject = ['tools', 'skills']
const summaryTool = {
  name: 'platelens_summary',
  description:
    '酶标仪读数的本地算术核对。仅用于已取得的常规非临床、低风险数据。对一组复孔求均值、样本 SD 与 CV，可提供背景与参考均值。',
  parameters: {
    type: 'object',
    properties: {
      values: { type: 'array', items: { type: 'number' }, minItems: 1, maxItems: 384 },
      blank: { type: 'number' },
      reference: { type: 'number' },
      referenceBlank: { type: 'number' },
    },
    required: ['values'],
    additionalProperties: false,
  },
  output: { schema: { type: 'string' }, render: (_, value) => [{ type: 'text', text: value }] },
  async execute({ values, blank, reference, referenceBlank }) {
    if (
      !Array.isArray(values) ||
      !values.length ||
      values.length > 384 ||
      values.some((x) => !finite(x)) ||
      [blank, reference, referenceBlank].some((x) => x !== undefined && !finite(x))
    )
      throw Error('请输入有效的读数')
    const net = stats(values.map((x) => x - (blank ?? 0))),
      result = { raw: stats(values), net, backgroundProvided: blank !== undefined }
    if (reference !== undefined) {
      const base = reference - (referenceBlank ?? blank ?? 0)
      if (!(base > 0)) throw Error('参考信号无效')
      result.relativePercent = (100 * net.mean) / base
      result.inhibitionPercent = 100 - result.relativePercent
    }
    return JSON.stringify(result)
  },
}
const curveTool = {
  name: 'platelens_curve',
  description:
    '对用户明确提供的已校正、匿名、非临床常规数据进行数学拟合核对。可选标定反算、活力剂量响应、时间积分。不要从示例或图片猜读数。',
  parameters: {
    type: 'object',
    properties: {
      method: { type: 'string', enum: [...Object.keys(methods), 'viability', 'time'] },
      x: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 384 },
      y: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 384 },
      query: { type: 'number' },
    },
    required: ['method', 'x', 'y'],
    additionalProperties: false,
  },
  output: summaryTool.output,
  async execute({ method, x, y, query }) {
    if (
      !Array.isArray(x) ||
      !Array.isArray(y) ||
      x.length !== y.length ||
      x.length < 2 ||
      x.length > 384 ||
      [...x, ...y].some((v) => !finite(v))
    )
      throw Error('请核对两列数字与长度')
    const pts = x.map((v, i) => ({ x: v, y: y[i] }))
    if (method === 'time') return JSON.stringify(kinetics(pts))
    const c = method === 'viability' ? estimateResponse(pts) : fitCurve(pts, method)
    return JSON.stringify({
      params: c.params,
      equation: c.equation,
      r2: c.r2,
      rmse: c.rmse,
      range: [c.min, c.max],
      warnings: c.warnings,
      relativeIC50: c.mid,
      relativeStatus: c.midStatus,
      at50Percent: c.crossing,
      at50Status: c.crossStatus,
      inverse: finite(query) ? c.inverse(query) : undefined,
    })
  },
}
export const tools = [summaryTool, curveTool]
export function apply(ctx) {
  const file = new URL('./skills/platelens/SKILL.md', import.meta.url)
  const content = readFileSync(file, 'utf8').replaceAll('\r', '').split('\n---\n').slice(1).join('\n---\n')
  const meta = {
    name,
    provider: pkg,
    source: 'bundled',
    description: '在酶标仪数据分析助手中核对已有板读数、布板、复孔、标曲反算、相对活力和时间曲线。',
    invocation: { userInvocable: true, modelInvocable: true },
    resourceBase: { kind: 'directory', path: fileURLToPath(new URL('.', file)).replaceAll('\\', '/') },
  }
  ctx.skills.registerProvider(() => ({
    name: pkg,
    async list() {
      return { complete: true, candidates: [{ ...meta, rank: 615, locator: fileURLToPath(file) }] }
    },
    async get(c) {
      if (c.name === name) return { ...meta, content }
    },
  }))
  for (const t of tools) ctx.tools.register(t)
  let ai, storage
  ctx.inject(['llm', 'agentDefaultModel'], (c) => {
    ai = c
    return () => {
      if (ai === c) ai = undefined
    }
  })
  ctx.inject(['attachments'], (c) => {
    storage = c
    return () => {
      if (storage === c) storage = undefined
    }
  })
  ctx.inject(['typert'], (host) => {
    const service = {
      async run(payload, signal) {
        try {
          const req = JSON.parse(payload)
          if (req.op === 'status')
            return JSON.stringify({
              value: { model: !!ai?.agentDefaultModel?.currentSelection?.()?.model, attachments: !!storage },
            })
          if (req.op !== 'suggest' || req.confirmed !== true) throw Error('请先检查将发送的内容')
          return JSON.stringify({
            value: await propose(ai, req.query, req.image, storage?.attachments, signal),
          })
        } catch (e) {
          return JSON.stringify({ error: String(e.message).slice(0, 320) })
        }
      },
    }
    service.typertRemote = Object.freeze({ service, serviceKey: key, namespace: key })
    host.provide(key, service)
    host.typert.register({
      package: pkg,
      face: 'host',
      schemas: [],
      invocations: descriptors,
      model: { services: [], events: [], objects: [] },
    })
  })
}
