// Only a re-encoded raster of the reviewed area may reach the DSH preview.
export function header(bytes, type) {
  if (bytes.length < 24) throw Error('图片内容不完整')
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let w = 0,
    h = 0
  if (
    type === 'image/png' &&
    v.getUint32(0) === 0x89504e47 &&
    v.getUint32(4) === 0x0d0a1a0a &&
    v.getUint32(12) === 0x49484452
  ) {
    w = v.getUint32(16)
    h = v.getUint32(20)
  } else if (type === 'image/jpeg' && v.getUint16(0) === 0xffd8) {
    let at = 2
    while (at + 9 < bytes.byteLength && bytes[at] === 255) {
      const tag = bytes[at + 1]
      if (tag === 255) {
        at++
        continue
      }
      if (tag === 0xda || tag === 0xd9) break
      const n = v.getUint16(at + 2)
      if (n < 2 || at + n + 2 > bytes.byteLength) break
      if (
        [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(tag) &&
        n >= 8
      ) {
        w = v.getUint16(at + 7)
        h = v.getUint16(at + 5)
        break
      }
      at += n + 2
    }
  }
  if (!w || !h) throw Error('图片格式不匹配或不完整，请使用 PNG 或 JPEG')
  if (w * h > 50000000 || w > 16000 || h > 16000) throw Error('图片像素过多，请截取布板区域后重试')
  return { w, h }
}
export function rectangle(sel, w, h) {
  if (!sel || !['x1', 'x2', 'y1', 'y2'].every((k) => Number.isFinite(sel[k]) && sel[k] >= 0 && sel[k] <= 100))
    throw Error('请在图上框选一个矩形')
  const x = Math.floor((Math.min(sel.x1, sel.x2) * w) / 100),
    y = Math.floor((Math.min(sel.y1, sel.y2) * h) / 100)
  const width = Math.ceil((Math.max(sel.x1, sel.x2) * w) / 100) - x,
    height = Math.ceil((Math.max(sel.y1, sel.y2) * h) / 100) - y
  if (width < 2 || height < 2) throw Error('选区太小，请重新框选')
  return [x, y, width, height]
}
function raster(image, op = 'copy', sel) {
  const w = image.naturalWidth || image.width,
    h = image.naturalHeight || image.height
  const area = op === 'crop' || op === 'hide' ? rectangle(sel, w, h) : [0, 0, w, h]
  const [x, y, width, height] = op === 'crop' ? area : [0, 0, w, h]
  const scale = Math.min(1, 2560 / Math.max(width, height))
  const canvas = document.createElement('canvas')
  const ww = Math.max(1, Math.round(width * scale)),
    hh = Math.max(1, Math.round(height * scale))
  const turn = op === 'turn'
  canvas.width = turn ? hh : ww
  canvas.height = turn ? ww : hh
  const ctx = canvas.getContext('2d', { alpha: false })
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.save()
  if (turn) {
    ctx.translate(hh, 0)
    ctx.rotate(Math.PI / 2)
  }
  ctx.drawImage(image, x, y, width, height, 0, 0, ww, hh)
  ctx.restore()
  if (op === 'hide') {
    ctx.fillStyle = '#182c46'
    const [a, b, c, d] = area
    ctx.fillRect(
      Math.floor(a * scale) - 1,
      Math.floor(b * scale) - 1,
      Math.ceil(c * scale) + 3,
      Math.ceil(d * scale) + 3,
    )
  }
  for (const [mime, quality] of [
    ['image/png'],
    ['image/jpeg', 0.94],
    ['image/jpeg', 0.84],
    ['image/jpeg', 0.68],
    ['image/jpeg', 0.5],
  ]) {
    const encoded = canvas.toDataURL(mime, quality)
    if (encoded.startsWith('data:image/') && encoded.length <= 2600000) return encoded
  }
  throw Error('压缩后仍超过 1.95 MB，请截取布板区域后重试')
}
export async function photoData(file) {
  if (!file || file.size > 16 * 1024 * 1024 || !/^image\/(jpeg|png)$/.test(file.type))
    throw Error('请选择不超过 16 MB 的 PNG 或 JPG 图片')
  header(new Uint8Array(await file.arrayBuffer()), file.type)
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    return raster(img)
  } finally {
    img.close()
  }
}
export function changePhoto(image, op, sel) {
  if (!image?.complete || !image.naturalWidth) throw Error('图片尚未加载完成')
  if (!['crop', 'hide', 'turn'].includes(op)) throw Error('未知图片操作')
  return raster(image, op, sel)
}
