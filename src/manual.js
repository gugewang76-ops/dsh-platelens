import { manualHints } from './assist.js'
export async function readManual(file) {
  if (!file || file.size > 12 * 1024 * 1024) throw Error('文档请控制在 12 MB 内')
  if (/\.txt$/i.test(file.name)) return manualHints((await file.text()).slice(0, 600000).split('\f'))
  if (!/\.pdf$/i.test(file.name)) throw Error('请选择 PDF 或 TXT 文档')
  const { getDocument } = await import('unpdf/pdfjs')
  const task = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    useWorkerFetch: false,
    disableAutoFetch: true,
    disableStream: true,
    disableRange: true,
    enableXfa: false,
    verbosity: 0,
  })
  try {
    const pdf = await task.promise
    if (pdf.numPages > 120) throw Error('超过 120 页，请先截取需要的结果分析页')
    const pages = []
    let total = 0
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i)
      const result = await page.getTextContent({ disableNormalization: false })
      const t = result.items
        .map((x) => x.str || '')
        .join(' ')
        .slice(0, 30000)
      if ((total += t.length) > 1000000) throw Error('文档过长，请只保留需要的页面')
      pages.push(t)
      page.cleanup()
    }
    if (!pages.some((x) => x.trim()))
      throw Error('没有可选文字，可能是扫描件。可粘贴文字，或向支持视觉的 DSH 模型提交截图。')
    return manualHints(pages)
  } finally {
    await task.destroy()
  }
}
