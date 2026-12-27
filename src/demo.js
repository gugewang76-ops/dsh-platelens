import { plate, project, assays, fields, letters } from './project.js'
const round = (x) => (x == null ? null : +x.toFixed(8))
const serial = (i) => 'S' + String(i + 1).padStart(2, '0')
function create(name, i = 0, time = null, run = '') {
  const p = plate('P' + (i + 1))
  p.name = name
  p.source = '模拟数据 · ' + name
  p.time = time
  p.run = run
  for (const w of p.wells) {
    w.role = 'skip'
    w.src = name + '!' + letters[Number(w.well.slice(1))] + (letters.indexOf(w.well[0]) + 3)
  }
  function put(r, c, raw, role, meta = {}, aux = null) {
    const w = p.wells[12 * r + c - 1]
    Object.assign(w, fields({ role, ...meta }), {
      raw: round(raw),
      aux: round(aux),
      auxSrc: aux === null ? '' : '通道 2 · ' + w.well,
    })
  }
  return { p, put }
}
function calibration(mode) {
  const el = mode === 'elisa',
    b = mode === 'bca',
    { p, put } = create(el ? '免疫定量 · 板 1' : b ? '蛋白总量 · 板 1' : 'Bradford · 板 1')
  const xs = el ? [640, 320, 160, 80, 40, 20, 10, 0] : [0, 125, 250, 500, 750, 1000, 1500, 2000]
  const f = (x) =>
    el ? (2.4 * x * x) / (6400 + x * x) : b ? 0.0008 * x + 0.01 : 0.001 * x - 0.00000021 * x * x + 0.008
  function od(r, c, v, role, meta) {
    const aux = el ? 0.034 + 0.002 * (c % 3) : null
    put(r, c, v + 0.05 + (aux || 0), role, meta, aux)
  }
  xs.forEach((x, r) => {
    for (let c = 1; c < 3; c++)
      od(r, c, (x ? f(x) : 0) + (c === 1 ? -0.002 : 0.002), x ? 'std' : 'zero', {
        x,
        name: x ? 'STD ' + x : '零标准',
      })
  })
  if (el) {
    for (let c = 3; c <= 4; c++) {
      od(0, c, f(39.2) + (c === 3 ? -0.004 : 0.004), 'qc', { name: '低质控', lo: 32, hi: 48 })
      od(1, c, f(315) + (c === 3 ? -0.004 : 0.004), 'qc', { name: '高质控', lo: 256, hi: 384 })
      od(2, c, f(40) + (c === 3 ? -0.004 : 0.004), 'sample', { name: 'S01', dil: 10 })
    }
    for (let i = 0; i < 32; i++)
      for (let rep = 0; rep < 2; rep++) {
        const r = i % 8,
          c = 5 + Math.floor(i / 8) + 4 * rep,
          d = rep ? 1 : -1
        const value = i === 7 ? 0.08 : i === 16 ? 1 : i === 30 ? 2.32 : f([80, 120, 160][i] ?? 25 + i * 8)
        od(r, c, value + d * (i === 16 ? 0.2 : i === 7 ? 0.002 : 0.01), 'sample', { name: serial(i), dil: 5 })
      }
  } else {
    for (let i = 0; i < 24; i++)
      for (let rep = 0; rep < 2; rep++) {
        const n = i
        const x = i === 0 ? 500 : i === 22 ? 750 : i === 23 ? 2110 : 180 + ((i * 257) % 1550)
        const value = b && i === 10 ? 0.4 : f(x)
        od(
          Math.floor(n / 3),
          3 + (n % 3) * 2 + rep,
          value + (rep ? 1 : -1) * (i === 10 ? 0.1 : 0.002),
          'sample',
          { name: serial(i), dil: i > 21 ? 10 : 5 },
        )
      }
  }
  const doc = project(mode, [p], assays[mode].title + ' · 模拟数据', true)
  if (el)
    Object.assign(doc.cfg, {
      channel: 'subtract',
      lloq: 20,
      uloq: 320,
      kit: '模拟试剂盒 · 蛋白 X',
      manual:
        '模拟分析记录。读数为主通道扣参考通道。零标准用于扣背景，七个非零水平，4PL 等权。定量区间 20–320 pg/mL。S01 有 5 倍和 10 倍两份记录。',
    })
  else doc.cfg.display = 'mg/mL'
  return doc
}
function cell(mode) {
  const list = []
  for (let run = 0; run < 3; run++)
    for (const time of [24, 48]) {
      const { p, put } = create('R' + (run + 1) + ' · ' + time + ' h', list.length, time, 'R' + (run + 1))
      for (const [block, name] of ['X', 'Y'].entries()) {
        const ctrl = '溶剂 ' + name
        for (let c = 1; c <= 11; c++) {
          const key = name + c,
            denom = block ? 0.72 : 0.8,
            bg = c === 1 ? 0.05 : 0.03 + 0.01 * c
          const x = c < 2 || c > 9 ? null : 2 ** (c - 5)
          const role = c === 1 ? 'ctrl' : c <= 9 ? 'sample' : 'info'
          const C = [2, 1.8, 2.2][run] * (time === 24 ? 2 : 1)
          const bottom = block ? 60 : 20
          const y =
            c === 1 ? 100 : c === 10 ? 103 : c === 11 ? 15 : bottom + (100 - bottom) / (1 + (x / C) ** 2)
          const aux = mode === 'mtt' ? 0.02 : null
          put(6 + block, c, bg + (aux || 0), 'blank', { name: key }, aux)
          for (let j = 0; j < 3; j++) {
            const raw = bg + (denom * y) / 100 + (j - 1) * (c === 1 ? 0.01 : 0.012)
            put(
              3 * block + j,
              c,
              raw + (aux || 0),
              role,
              {
                name:
                  c === 1
                    ? ctrl
                    : c <= 9
                      ? name + ' · ' + x
                      : c === 10
                        ? '未处理 ' + name
                        : '方法对照 ' + name,
                ctrl,
                bg: key,
                x,
                series: name,
              },
              aux,
            )
          }
        }
      }
      list.push(p)
    }
  const doc = project(mode, list, assays[mode].short + ' · 两个时间点', true)
  Object.assign(doc.cfg, { independent: true, channel: mode === 'mtt' ? 'subtract' : 'single' })
  return doc
}
function signal(mode) {
  const time = mode === 'time',
    dual = mode === 'dual',
    multi = dual || mode === 'od'
  const list = []
  for (const [i, t] of (time ? [0, 2, 5, 8] : [null]).entries()) {
    const { p, put } = create(time ? t + ' h' : '读数 · 板 1', i, t, 'R1')
    for (let c = 1; c <= 3; c++) put(0, c, 10, 'blank', { name: '背景' }, multi ? 2 : null)
    for (let k = 0; k < 12; k++)
      for (let j = 0; j < 3; j++) {
        let a = time ? 1 + (k + 1) * 2 * t : 50 + k * 28
        let b = multi ? 2 + k * 0.4 + j * 0.05 : null
        if (dual) {
          b = k === 4 && j === 1 ? 0 : 10 + 5 * j
          a = b * (2 + k * 0.25)
        }
        const name = k ? '组 ' + String(k).padStart(2, '0') : '参考组'
        put(
          1 + Math.floor(k / 4),
          1 + (k % 4) * 3 + j,
          10 + a + (j - 1) * (dual ? 0 : a * 0.025),
          k ? 'sample' : 'ctrl',
          { name, ctrl: '参考组' },
          multi ? 2 + b : null,
        )
      }
    list.push(p)
  }
  const d = project(mode, list, assays[mode].title + ' · 模拟数据', true)
  if (mode === 'od') d.cfg.channel = 'subtract'
  return d
}
function release() {
  const { p, put } = create('释放率 · 板 1')
  for (let i = 0; i < 2; i++) {
    const group = i ? '系列 B' : '系列 A',
      low = i ? 0.2 : 0.12,
      high = i ? 0.87 : 0.92
    for (let j = 0; j < 3; j++) {
      const row = i * 3 + j,
        noise = (j - 1) * 0.008
      put(row, 1, 0.05, 'blank', { name: '背景' })
      put(row, 2, 0.05 + low + noise, 'baseline', { name: group })
      put(row, 3, 0.05 + high + noise, 'maximum', { name: group })
      for (let k = 0; k < 7; k++) {
        const fraction = [0.02, 0.05, 0.16, 0.35, 0.5, 0.85, 0.98][k] * (i ? 0.75 : 1)
        put(row, k + 4, 0.05 + low + (high - low) * fraction + noise, 'sample', {
          name: (i ? 'B' : 'A') + (k + 1),
          series: group,
          ctrl: group,
        })
      }
    }
  }
  return project('ldh', [p], 'LDH · 两组匹配对照', true)
}
function radical() {
  const { p, put } = create('清除率 · 板 1')
  for (let i = 0; i < 2; i++) {
    const name = i ? '系列 B' : '系列 A',
      ctrl = '溶剂 ' + (i ? 'B' : 'A')
    for (let j = 0; j < 3; j++)
      put(3 * i + j, 1, 0.85 + (j - 1) * 0.006, 'ctrl', { name: ctrl, bg: '溶剂背景' })
    for (let n = 1; n <= 8; n++) {
      const x = n * 10,
        blank = 0.02 + 0.003 * n,
        bg = name + ' 本底 ' + n,
        clear = i ? x * 0.4 + 2 : x * 0.9 + 5
      put(6 + i, n + 1, blank, 'blank', { name: bg })
      for (let j = 0; j < 3; j++)
        put(3 * i + j, n + 1, blank + 0.8 * (1 - clear / 100) + (j - 1) * 0.006, 'sample', {
          name: name + ' · ' + x,
          series: name,
          ctrl,
          x,
          bg,
        })
    }
  }
  for (let i = 0; i < 2; i++) put(6 + i, 1, 0.05, 'blank', { name: '溶剂背景' })
  return project('dpph', [p], 'DPPH · 逐浓度扣本底', true)
}
export function demo(mode = 'bca') {
  const family = assays[mode].family
  const d =
    mode === 'ldh'
      ? release()
      : mode === 'dpph'
        ? radical()
        : family === 'cal'
          ? calibration(mode)
          : family === 'viability'
            ? cell(mode)
            : signal(mode)
  d.confirmed = true
  d.audit = ['示例 · 仅供演示，所有读数均为合成数据']
  return d
}
