// Minimal local stream for exercising DSH's model route. No external model.
import { createServer } from 'node:http'
import { writeFileSync } from 'node:fs'
const root = process.env.PL_DIR
if (!root || process.cwd() !== root + '/work' || !root.includes('/host/')) throw Error('Run scripts/host.sh')
const model = 'deepseek-v4-flash'
const server = createServer(async (req, res) => {
  function json(obj) {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(obj))
  }
  if (req.method === 'GET')
    return json({
      object: 'list',
      data: [
        {
          type: 'model',
          id: model,
          object: 'model',
          display_name: 'Local fixture',
          created_at: '2026-01-01T00:00:00Z',
        },
      ],
      has_more: false,
    })
  const parts = []
  for await (const b of req) parts.push(b)
  if (/^multipart\/form-data/.test(req.headers['content-type'] || '')) {
    const request = new Request('http://127.0.0.1/files', {
      method: 'POST',
      headers: { 'content-type': req.headers['content-type'] },
      body: Buffer.concat(parts),
    })
    const form = await request.formData()
    const file = form.get('file')
    if (
      !file?.size ||
      file.size > 1950000 ||
      Buffer.from(await file.arrayBuffer()).includes('SYNTHETIC_METADATA') ||
      !file.type.startsWith('image/')
    ) {
      res.writeHead(400)
      res.end()
      return
    }
    console.log('OK image upload', file.size)
    return json({
      type: 'file',
      id: 'file_test_01',
      filename: file.name,
      mime_type: file.type,
      size_bytes: file.size,
      created_at: new Date().toISOString(),
    })
  }
  const body = JSON.parse(Buffer.concat(parts))
  const input = JSON.stringify(body.messages)
  const valid =
    input.includes('测试分组') &&
    !input.includes('"raw"') &&
    !input.includes('0.458') &&
    !input.includes('蛋白总量') &&
    !input.includes('S24')
  const withImage = input.includes('"type":"image"')
  console.log(valid ? 'OK isolated request' : 'FAIL unexpected request', withImage ? 'image' : 'text')
  const askFirst = !withImage && !input.includes('我的补充')
  const text = JSON.stringify(
    askFirst
      ? { reply: '请核对模拟请求', questions: ['是否为技术复孔？'], actions: [], warnings: [], settings: {} }
      : {
          reply: valid ? (withImage ? '收到模拟图片' : '已识别模拟请求') : '缺少请求',
          actions: [{ kind: 'mark', range: 'A3:A4', role: 'sample', name: '测试分组', dil: 5 }],
          settings: { cv: 12 },
          questions: [],
          warnings: [],
        },
  )
  const usage = {
    input_tokens: 135,
    output_tokens: 35,
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 0,
  }
  const message = {
    id: 'msg_01',
    type: 'message',
    role: 'assistant',
    model: body.model || model,
    content: [],
    stop_reason: null,
    stop_sequence: null,
    usage,
  }
  if (!body.stream) return json({ ...message, content: [{ type: 'text', text }], stop_reason: 'end_turn' })
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' })
  const send = (type, extra = {}) =>
    res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...extra }) + '\n\n')
  send('message_start', { message })
  send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } })
  send('content_block_delta', { index: 0, delta: { type: 'text_delta', text } })
  send('content_block_stop', { index: 0 })
  send('message_delta', {
    delta: { stop_reason: 'end_turn', stop_sequence: null },
    usage: { output_tokens: 35 },
  })
  send('message_stop')
  res.end()
})
server.listen(0, '127.0.0.1', () =>
  writeFileSync(root + '/local-url', 'http://127.0.0.1:' + server.address().port + '/anthropic'),
)
