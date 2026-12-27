import { finite, fitCurve, methods } from './math.js'
import { validateConfig, assays } from './project.js'
import { analyzePlate } from './engine.js'

export function interiorValidation(points, method, cfg) {
  // Endpoints cannot be predicted by interpolation once omitted. Exclude them for all models.
  const list = points.slice().sort((a, b) => a.x - b.x)
  const total = Math.max(0, list.length - 2),
    errors = []
  for (let i = 1; i < list.length - 1; i++) {
    const training = list.filter((_, j) => i !== j)
    try {
      const fit = fitCurve(training, method, cfg)
      if (fit.warnings.some((w) => w.includes('不稳定'))) continue
      const delta = fit.predict(list[i].x) - list[i].y
      if (finite(delta)) errors.push(delta ** 2)
    } catch {
      // Do not aggregate a partial set of held-out errors.
    }
  }
  return {
    count: errors.length,
    total,
    rmse: total && total === errors.length ? Math.sqrt(errors.reduce((a, b) => a + b, 0) / total) : null,
  }
}
export function compareCalibrations(p, mode, cfg) {
  if (assays[mode]?.family !== 'cal') throw Error('只有标曲定量方法可比较标准曲线')
  return Object.keys(methods).map((model) => {
    const config = validateConfig(mode, { ...cfg, model })
    const a = analyzePlate(p, mode, config),
      curve = a.curves[0]
    const summary = { model, weight: config.weight, origin: config.origin }
    if (!curve) return { ...summary, error: a.alerts.at(-1) || '无法拟合' }
    const back = curve.data.filter((t) => finite(t.back))
    const warnings = [...curve.warnings]
    if (model === 'interpolate') warnings.push('穿过全部实测点')
    return {
      ...summary,
      r2: curve.r2,
      rmse: curve.rmse,
      back: back.length,
      total: curve.data.length,
      valid: a.rows.filter((r) => r.role === 'sample' && finite(r.value)).length,
      validation: interiorValidation(curve.data, model, config),
      warnings,
    }
  })
}
