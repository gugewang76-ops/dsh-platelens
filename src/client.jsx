import React from 'react'
import { Grid3X3 } from 'lucide-react'
import { App } from './app.jsx'
import { definition, key } from './wire.js'
export const inject = ['slots', 'locale', 'layout', 'remote']
export function apply(ctx) {
  const id = 'platelens',
    session = {}
  let send,
    closed = false,
    detach,
    unmount
  const mounted = ctx.remote
    .$mount(definition)
    .then((cleanup) => {
      if (closed) return cleanup?.()
      unmount = cleanup
      detach = ctx.inject(['remote.' + key], (child) => {
        const action = (payload, signal) => child.remote[key].run(payload, signal)
        send = action
        return () => {
          if (send === action) send = undefined
        }
      })
    })
    .catch(() => {})
  ctx.effect(
    () => async () => {
      closed = true
      await mounted
      await detach?.dispose?.()
      await unmount?.()
    },
    'platelens RPC',
  )
  async function rpc(req) {
    await mounted
    for (let n = 0; !send && n < 25; n++) await new Promise((ok) => setTimeout(ok, 100))
    if (!send) throw Error('无法连接 DSH，可继续使用本地分析。')
    const res = await send(JSON.stringify(req), AbortSignal.timeout(115000))
    if (!res?.ok) throw Error('DSH 模型服务暂时不可用，本地数据未改变。')
    const answer = JSON.parse(res.value)
    if (answer.error) throw Error(answer.error)
    return answer.value
  }
  ctx.effect(
    () => ctx.locale.register(id, { zh: { panel: '酶标仪数据分析助手' }, en: { panel: 'PlateLens' } }),
    'platelens locale',
  )
  const t = ctx.locale.bind(id)
  ctx.slots.inject('main', () =>
    ctx.slots.register({ name: 'main', key: id, locale: id }, () => <App session={session} rpc={rpc} />),
  )
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register(
      { name: 'sidebar.panellist', id, order: 19, locale: id, label: () => t('panel') },
      () => <Grid3X3 size={18} />,
    ),
  )
}
