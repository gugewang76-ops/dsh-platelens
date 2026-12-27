import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

const [commit, path, timestamp] = process.argv.slice(2)
if (!/^[0-9a-f]{40}$/.test(commit) || !path || !/^\d{10}$/.test(timestamp))
  throw Error('Usage: node scripts/market-index.mjs <commit> <output path> <published seconds>')
const manifest = JSON.parse(await readFile('package.json', 'utf8'))
const icon = await readFile('assets/icon.svg')
const repo = manifest.homepage.split('#')[0]
const index = {
  format: 1,
  title: { zh: '酶标仪数据分析助手 · 作者索引', en: 'PlateLens · Author index' },
  description: {
    zh: '由 gugewang76-ops 发布的 PlateLens 公开版。',
    en: 'Public releases of PlateLens by gugewang76-ops.',
  },
  metadata: { categories: { tools: { title: { zh: '工具与能力', en: 'Tools' } } } },
  plugins: [
    {
      name: manifest.name,
      title: { zh: '酶标仪数据分析助手 · PlateLens', en: 'PlateLens · Plate reader data analysis' },
      description: {
        zh: '导入酶标仪 Excel，核对布板与试剂盒说明，计算 BCA、ELISA、CCK-8 等 12 类结果，导出工作簿和图表。',
        en: 'Analyze plate-reader files locally. Review layouts and kit instructions, fit curves and export plots and spreadsheets for BCA, ELISA, CCK-8 and other assays.',
      },
      metadata: {
        category: 'tools',
        keywords: [
          '酶标仪',
          '酶标仪数据分析助手',
          '布板',
          '蛋白定量',
          '标准曲线',
          '吸光度',
          '荧光',
          '细胞活力',
          '细胞存活率',
          '抑制率',
          '动力学',
          '双荧光素酶',
          'IC50',
          '4PL',
          '5PL',
          'BCA',
          'ELISA',
          'CCK-8',
          'CCK8',
          'Bradford',
          'DPPH',
          'LDH',
          'MTT',
          'Excel',
          'PlateLens',
          'plate reader',
          'microplate',
          'luciferase',
          '标准曲线拟合',
          '复孔',
          '多波长',
          '细胞存活率分析',
          '孔板',
          '96孔板',
          '384孔板',
          '时间序列',
          '自由基清除率',
          '细胞毒性',
          '活力曲线',
          '酶标',
          '数据分析',
          'plate assay',
          'OD',
          'RFU',
          'RLU',
        ],
      },
      author: manifest.author,
      icon: 'data:image/svg+xml;base64,' + icon.toString('base64'),
      homepage: manifest.homepage,
      repository: { url: repo },
      versions: [
        {
          version: manifest.version,
          publishTimestamp: Number(timestamp),
          source: { type: 'git', url: repo, commit },
          engines: manifest.engines,
        },
      ],
    },
  ],
}
if (process.env.PL_DSH_MODULES) {
  const library = resolve(process.env.PL_DSH_MODULES, '@deepseek-ai/dsh-plugin-market-index/lib/index.js')
  const { parseMarketIndex, marketInstallTarget } = await import(pathToFileURL(library).href)
  const data = parseMarketIndex(
    index,
    'https://raw.githubusercontent.com/' + manifest.author + '/' + manifest.name + '/main/index.json',
  )
  const entry = data.plugins[0]
  assert.ok(
    entry.icon && entry.metadata.keywords.includes('IC50') && entry.metadata.keywords.includes('双荧光素酶'),
  )
  const target = marketInstallTarget(data.plugins[0].name, data.plugins[0].versions[0])
  assert.equal(target.spec, 'git+' + repo + '.git#' + commit)
  console.log('DSH validated', target.spec)
}
await writeFile(path, JSON.stringify(index, null, 2) + '\n')
