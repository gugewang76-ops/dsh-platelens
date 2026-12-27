export const key = 'plateLens',
  pkg = 'dsh-platelens'
const codec = (limit) => ({
  mode: 'strict',
  typeSymbol: pkg + '#string',
  create: () => ({
    parse(v) {
      if (typeof v !== 'string' || v.length > limit) throw Error('请求大小或格式有误')
      return v
    },
  }),
})
export const descriptors = [
  {
    id: pkg + '#' + key + '/run',
    namespace: key,
    service: key,
    method: 'run',
    invocation: { kind: 'direct' },
    parameters: [{ name: 'payload', wire: 'payload', source: 'json', codec: codec(3000000) }],
    result: codec(150000),
    cancellation: { parameter: 'signal' },
    sourceLocation: { file: 'src/wire.js', line: 3, column: 1 },
  },
]
export const definition = { package: pkg, descriptors }
