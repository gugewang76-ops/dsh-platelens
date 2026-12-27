// Deterministic statistics and calibration. Model inputs always use original x units.
export const finite = Number.isFinite
export function num(x) {
  if (finite(x)) return x
  if (typeof x !== 'string') return null
  const s = x.trim().replace(/−/g, '-')
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?$/.test(s)) return null
  const n = Number(s)
  return finite(n) ? n : null
}
export function fmt(x, k = 4) {
  if (!finite(x)) return '—'
  return x !== 0 && (Math.abs(x) < 1e-3 || Math.abs(x) >= 1e6)
    ? x.toExponential(Math.min(k, 5))
    : String(Number(x.toFixed(k)))
}
export function stats(values) {
  let n = 0,
    mean = 0,
    ss = 0
  for (const x of values)
    if (finite(x)) {
      n++
      const d = x - mean
      mean += d / n
      ss += d * (x - mean)
    }
  const sd = n > 1 ? Math.sqrt(Math.max(0, ss / (n - 1))) : null
  return {
    n,
    mean: n ? mean : null,
    sd,
    cv: sd !== null && mean > 1e-12 ? (100 * sd) / mean : null,
    sem: sd === null ? null : sd / Math.sqrt(n),
  }
}
export function group(a, key) {
  const map = new Map()
  for (const x of a) {
    const k = key(x)
    if (!map.has(k)) map.set(k, [])
    map.get(k).push(x)
  }
  return [...map.values()]
}
export function solve(matrix, rhs) {
  const n = rhs.length
  const rows = matrix.map((r, i) => [...r, rhs[i]])
  for (let j = 0; j < n; j++) {
    let at = j
    for (let i = j + 1; i < n; i++) if (Math.abs(rows[i][j]) > Math.abs(rows[at][j])) at = i
    ;[rows[j], rows[at]] = [rows[at], rows[j]]
    const d = rows[j][j]
    if (!finite(d) || Math.abs(d) < 1e-13) throw Error('有效浓度或信号变化不足，无法稳定拟合')
    for (let i = j; i <= n; i++) rows[j][i] /= d
    for (let i = 0; i < n; i++)
      if (i !== j) {
        const a = rows[i][j]
        for (let k = j; k <= n; k++) rows[i][k] -= a * rows[j][k]
      }
  }
  return rows.map((r) => r[n])
}
const dot = (x, y) => x.reduce((s, a, i) => s + a * y[i], 0)
function normal(X, Y, W) {
  const cols = X[0].map((_, i) => X.map((row) => row[i])),
    weighted = cols.map((c) => c.map((v, i) => v * W[i]))
  return { A: weighted.map((c) => cols.map((d) => dot(c, d))), b: weighted.map((c) => dot(c, Y)) }
}
function polynomial(xs, ys, w, degree, origin) {
  const center = origin ? 0 : stats(xs).mean,
    span = Math.max(...xs.map((x) => Math.abs(x - center)))
  if (!span) throw Error('标准浓度需要有不同水平')
  const X = xs.map((x) => {
    const a = (x - center) / span
    return origin ? [a] : degree === 1 ? [1, a] : [1, a, a * a]
  })
  const { A, b } = normal(X, ys, w),
    beta = solve(A, b)
  if (origin) beta.unshift(0)
  const c = (beta[2] || 0) / span / span
  const b1 = beta[1] / span - 2 * c * center,
    a = beta[0] - (b1 + c * center) * center
  return [a, b1, c]
}
function weight(data, kind) {
  if (!kind || kind === 'equal') return data.map(() => 1)
  if (!['1/x', '1/x2', '1/y', '1/y2'].includes(kind)) throw Error('权重选项无效')
  const s = data.map((p) => p[kind.includes('x') ? 'x' : 'y'])
  if (s.some((v) => v <= 0)) throw Error('当前权重要求所有参与加权的数值为正，请核对零点或校正方式')
  const low = Math.min(...s)
  return s.map((x) => (low / x) ** (kind.endsWith('2') ? 2 : 1))
}
export const methods = {
  linear: '线性',
  quadratic: '二次多项式',
  interpolate: '分段线性',
  loglog: '双对数回归',
  semilog: '半对数回归',
  four: '4PL',
  five: '5PL',
}
export const weights = { equal: '等权', '1/y': '1/Y', '1/y2': '1/Y²', '1/x': '1/X', '1/x2': '1/X²' }
function line(data, method, w, origin) {
  const logX = ['loglog', 'semilog'].includes(method),
    logY = method === 'loglog'
  if (data.some((p) => (logX && p.x <= 0) || (logY && p.y <= 0)))
    throw Error('对数变换需要正数，不能以任意小值替代零点')
  const xs = data.map((p) => (logX ? Math.log(p.x) : p.x)),
    ys = data.map((p) => (logY ? Math.log(p.y) : p.y))
  const [a, b, c] = polynomial(xs, ys, w, method === 'quadratic' ? 2 : 1, origin && method === 'linear')
  if ((b + 2 * c * xs[0]) * (b + 2 * c * xs.at(-1)) < 0) throw Error('曲线在标定区间内折返，无法唯一反算')
  const predict = (x) => {
    const u = logX ? Math.log(x) : x
    const v = a + u * (b + c * u)
    return logY ? Math.exp(v) : v
  }
  const z = logX ? 'ln(x)' : 'x'
  return {
    params: { a, b, c },
    predict,
    equation:
      (logY ? 'ln(y)' : 'y') +
      ' = ' +
      fmt(a, 8) +
      ' ' +
      (b >= 0 ? '+ ' : '− ') +
      fmt(Math.abs(b), 8) +
      '·' +
      z +
      (c ? ' ' + (c > 0 ? '+ ' : '− ') + fmt(Math.abs(c), 10) + '·x²' : ''),
  }
}
function segments(data) {
  const sign = Math.sign(data.at(-1).y - data[0].y)
  if (data.some((p, i) => i && (p.y - data[i - 1].y) * sign <= 0))
    throw Error('分段反算要求相邻标准信号严格同向变化')
  return {
    params: {},
    equation: '在相邻实测点间线性插值',
    predict(x) {
      const i = Math.max(
          1,
          data.findIndex((p) => p.x >= x),
        ),
        a = data[i - 1],
        b = data[i]
      if (x < data[0].x || x > data.at(-1).x) return null
      return a.y + ((x - a.x) * (b.y - a.y)) / (b.x - a.x)
    },
  }
}
const bound = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const softplus = (t) => Math.max(t, 0) + Math.log1p(Math.exp(-Math.abs(t)))
function logistic(data, w, five, down) {
  // Parametrized by low signal, log span, log C, log h, [log g].
  // Shape = [1 + (C/x)^h]^-g (up), [1 + (x/C)^h]^-g (down).
  const k = five ? 5 : 4,
    ys = data.map((p) => p.y),
    mn = Math.min(...ys),
    span = Math.max(...ys) - mn
  if (!(span > 1e-12)) throw Error('信号没有可辨别的变化')
  const norm = ys.map((y) => (y - mn) / span),
    lx = data.map((p) => Math.log(p.x)),
    x0 = lx.find(finite),
    x1 = lx.at(-1)
  if (!finite(x0) || x0 >= x1) throw Error('至少需要两个不同的正浓度')
  const s = down ? -1 : 1
  function evalOne(z, p, deriv) {
    const a = p[0],
      b = Math.exp(p[1]),
      h = Math.exp(p[3]),
      g = five ? Math.exp(p[4]) : 1
    const t = finite(z) ? s * h * (p[2] - z) : s * Infinity
    const q = softplus(t),
      r = b * Math.exp(-g * q)
    if (!deriv) return a + r
    const d = (-g * r) / (1 + Math.exp(-t))
    return [1, r, d * s * h, finite(t) ? d * t : 0, ...(five ? [finite(q) ? -g * q * r : 0] : [])]
  }
  function loss(p) {
    return lx.reduce((v, z, i) => v + (evalOne(z, p) - norm[i]) ** 2 * w[i], 0)
  }
  let best = null,
    score = Infinity
  const mid = (x0 + x1) / 2
  for (const sh of [
    [mid, 1, 1],
    [mid, 2, 1],
    [mid, 0.5, 1],
    [x0 * 0.7 + x1 * 0.3, 1.2, 0.7],
    [x0 * 0.3 + x1 * 0.7, 1.2, 1.6],
    [mid, 4, 1],
  ]) {
    let p = [-0.04, Math.log(1.08), sh[0], Math.log(sh[1]), ...(five ? [Math.log(sh[2])] : [])],
      e = loss(p),
      lambda = 0.001
    for (let iter = 0; iter < 200; iter++) {
      const J = lx.map((z) => evalOne(z, p, true))
      const { A, b } = normal(
        J,
        lx.map((z, i) => norm[i] - evalOne(z, p)),
        w,
      )
      for (let i = 0; i < k; i++) A[i][i] += lambda * (A[i][i] + 1e-8)
      let d
      try {
        d = solve(A, b)
      } catch {
        break
      }
      const trial = p.map((v, i) => bound(v + d[i], [-40, -1, x0 - 7, -4, -4][i], [1, 4.4, x1 + 7, 4, 4][i]))
      const ne = loss(trial)
      if (ne < e) {
        p = trial
        lambda = Math.max(1e-12, lambda / 3)
        if (Math.abs(e - ne) < 1e-17 || Math.max(...d.map(Math.abs)) < 1e-10) {
          e = ne
          break
        }
        e = ne
      } else if ((lambda *= 8) > 1e14) break
    }
    if (e < score) {
      score = e
      best = p
    }
  }
  if (!best || !finite(score)) throw Error('非线性拟合失败，请检查信号和浓度')
  const [a, b, z, h, g = 0] = best,
    low = mn + span * a,
    high = low + span * Math.exp(b),
    C = Math.exp(z),
    slope = Math.exp(h),
    asym = Math.exp(g)
  const predict = (x) => mn + span * evalOne(Math.log(x), best)
  const midpoint = C * Math.expm1(Math.LN2 / asym) ** (-s / slope)
  const warnings = []
  if (b > 2 || z < x0 - 1 || z > x1 + 1 || Math.abs(g) > 3.8 || Math.abs(h) > 3.8 || a < -4)
    warnings.push('平台或参数不稳定')
  if (data.length <= k) warnings.push('无剩余自由度')
  const top = fmt(high, 6),
    bottom = fmt(low, 6),
    term = down ? 'x/' + fmt(C, 7) : fmt(C, 7) + '/x'
  return {
    params: { low, high, C, h: slope, g: asym },
    midpoint,
    predict,
    warnings,
    equation:
      'y = ' +
      bottom +
      ' + (' +
      top +
      ' − ' +
      bottom +
      ') / [1 + (' +
      term +
      ')^' +
      fmt(slope, 5) +
      ']' +
      (five ? '^' + fmt(asym, 5) : ''),
  }
}
export function fitCurve(points, method = 'linear', opts = {}) {
  if (!Object.hasOwn(methods, method)) throw Error('不支持的拟合模型')
  const data = points.map((p) => ({ ...p })).sort((a, b) => a.x - b.x)
  if (data.some((p) => !finite(p.x) || p.x < 0 || !finite(p.y)))
    throw Error('浓度与信号均需有效，浓度不得为负')
  const n = { linear: 2, semilog: 2, loglog: 2, interpolate: 2, quadratic: 3, four: 4, five: 5 }[method]
  if (data.length < n || data.some((p, i) => i && p.x === data[i - 1].x))
    throw Error(methods[method] + ' 至少需要 ' + n + ' 个不同的有效浓度')
  const min = data[0].x,
    max = data.at(-1).x
  const down = opts.direction === 'down' || (opts.direction !== 'up' && data.at(-1).y < data[0].y)
  const w = weight(data, method === 'interpolate' ? 'equal' : opts.weight)
  const curve =
    method === 'interpolate'
      ? segments(data)
      : ['four', 'five'].includes(method)
        ? logistic(data, w, method === 'five', down)
        : line(data, method, w, opts.origin)
  const { predict } = curve,
    y0 = predict(min),
    y1 = predict(max)
  if (!finite(y0) || !finite(y1) || Math.abs(y0 - y1) < 1e-12) throw Error('拟合端点没有可用的信号差')
  if (y1 < y0 !== down || (data.at(-1).y - data[0].y) * (down ? -1 : 1) <= 0)
    throw Error('信号与预期方向不符，请核对标准和浓度顺序')
  const inverse = (y) => {
    if (!finite(y) || y < Math.min(y0, y1) - 1e-10 || y > Math.max(y0, y1) + 1e-10) return null
    let a = min,
      b = max
    for (let i = 0; i < 80; i++) {
      let mid = (a + b) / 2
      if (predict(mid) < y !== down) a = mid
      else b = mid
    }
    return (a + b) / 2
  }
  const mean = stats(data.map((p) => p.y)).mean
  let sse = 0,
    sst = 0
  for (const p of data) {
    p.pred = predict(p.x)
    p.residual = p.y - p.pred
    p.back = inverse(p.y)
    p.bias = p.x && finite(p.back) ? (p.back / p.x - 1) * 100 : null
    sse += p.residual ** 2
    sst += (p.y - mean) ** 2
  }
  if (!(sst > 0) || !finite(sse)) throw Error('读数不足以确定响应曲线')
  const warnings = curve.warnings || []
  if (data.some((p, i) => i && (p.y - data[i - 1].y) * (down ? -1 : 1) < 0))
    warnings.push('实测点存在反向变化')
  if (sse > sst * 0.15) warnings.push('残差较大')
  return {
    ...curve,
    down,
    min,
    max,
    method,
    data,
    inverse,
    warnings,
    r2: 1 - sse / sst,
    rmse: Math.sqrt(sse / data.length),
  }
}
export function geometric(values) {
  const v = values.filter((x) => finite(x) && x > 0)
  if (!v.length || v.length !== values.length) return null
  const s = stats(v.map(Math.log)),
    df = s.n - 1
  const t =
    [
      null,
      12.706205,
      4.302653,
      3.182446,
      2.776445,
      2.570582,
      2.446912,
      2.364624,
      2.306004,
      2.262157,
      2.228139,
      2.200985,
      2.178813,
      2.160369,
      2.144787,
      2.13145,
      2.119905,
      2.109816,
      2.100922,
      2.093024,
      2.085963,
      2.079614,
      2.073873,
      2.068658,
      2.063899,
      2.059539,
      2.055529,
      2.051831,
      2.048407,
      2.04523,
      2.042272,
    ][df] ?? 1.959964 + 2.37227 / df + 2.8225 / df ** 2 + 2.555 / df ** 3
  return {
    n: s.n,
    mean: Math.exp(s.mean),
    lo: df ? Math.exp(s.mean - t * s.sem) : null,
    hi: df ? Math.exp(s.mean + t * s.sem) : null,
  }
}
export function kinetics(pts) {
  const arr = [...pts].sort((a, b) => a.x - b.x)
  if (arr.length < 2 || arr.some((p, i) => !finite(p.y) || !finite(p.x) || (i && arr[i - 1].x === p.x)))
    throw Error('需要至少两个时间点，且时间不重叠、读数完整')
  const [intercept, slope] = arr.every((p) => p.y === arr[0].y)
    ? [arr[0].y, 0]
    : polynomial(
        arr.map((p) => p.x),
        arr.map((p) => p.y),
        arr.map(() => 1),
        1,
      )
  const area = arr.slice(1).reduce((v, p, i) => v + ((p.x - arr[i].x) * (p.y + arr[i].y)) / 2, 0)
  const mean = stats(arr.map((p) => p.y)).mean
  const sse = arr.reduce((v, p) => v + (p.y - (intercept + slope * p.x)) ** 2, 0)
  const sst = arr.reduce((v, p) => v + (p.y - mean) ** 2, 0)
  const r2 = sst > 0 ? 1 - sse / sst : null
  return {
    area,
    slope,
    intercept,
    r2,
    n: arr.length,
    delta: arr.at(-1).y - arr[0].y,
    peak: Math.max(...arr.map((p) => p.y)),
    start: arr[0].x,
    end: arr.at(-1).x,
  }
}
