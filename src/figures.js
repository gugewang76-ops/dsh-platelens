// Static pictures in their own worksheets. Numeric tables stay separate and editable.
export function figureSheet(title, label, data) {
  if (!(data instanceof Uint8Array) || data.byteLength < 24 || data.byteLength > 12000000)
    throw Error('图片大小异常，取消勾选插图后可导出纯表格')
  const header = new DataView(data.buffer, data.byteOffset, data.byteLength)
  if (header.getUint32(0) !== 0x89504e47 || header.getUint32(4) !== 0x0d0a1a0a) throw Error('需要 PNG 快照')
  const w = header.getUint32(16),
    h = header.getUint32(20)
  if (!w || !h || w > 10000 || h > 10000) throw Error('图片尺寸超出支持范围')
  const scale = Math.min(1, 970 / w, 730 / h)
  const width = Math.round(w * scale),
    height = Math.round(h * scale)
  return [title, [[label]], { width, height, data }]
}

const draw = 'http://schemas.openxmlformats.org/drawingml/2006/'
export function figureParts(i, picture, title, helpers) {
  const { office, ss, rels, relationship, put, entry, xml } = helpers
  const { width, height, data } = picture
  const file = 'drawing' + i + '.xml',
    relation = 'http://schemas.openxmlformats.org/package/2006/relationships'
  const wrap = (body) => '<Relationships xmlns="' + (rels || relation) + '">' + body + '</Relationships>'
  const img = 'image' + i + '.png'
  const cx = width * 9525,
    cy = height * 9525
  const size = 'cx="' + cx + '" cy="' + cy + '"'
  const x = Math.round((1010 - width) / 2) * 9525
  const frame =
    '<xdr:from><xdr:col>0</xdr:col><xdr:colOff>' +
    x +
    '</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>114300</xdr:rowOff></xdr:from><xdr:ext ' +
    size +
    '/>'
  const layer =
    '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="1" name="PlateLens ' +
    i +
    '" descr="' +
    xml(title) +
    '"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ' +
    size +
    '/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic>'
  const content =
    '<xdr:wsDr xmlns:xdr="' +
    draw +
    'spreadsheetDrawing" xmlns:a="' +
    draw +
    'main" xmlns:r="' +
    office +
    '"><xdr:oneCellAnchor>' +
    frame +
    layer +
    '<xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>'
  put('xl/worksheets/_rels/sheet' + i + '.xml.rels', wrap(relationship('../drawings/' + file, 1, 'drawing')))
  put('xl/drawings/' + file, content)
  put('xl/drawings/_rels/' + file + '.rels', wrap(relationship('../media/' + img, 1, 'image')))
  entry('xl/media/' + img).push(data, true)
  const top =
    '<sheetPr><tabColor rgb="FF07826F"/><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:L1"/><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols><col min="1" max="12" width="12" customWidth="1"/></cols>'
  const head =
    '<sheetData><row r="1" ht="28" customHeight="1"><c r="A1" t="inlineStr" s="1"><is><t>' +
    xml(title) +
    '</t></is></c></row></sheetData><mergeCells count="1"><mergeCell ref="A1:L1"/></mergeCells>'
  const print =
    '<pageMargins left="0.25" right="0.25" top="0.35" bottom="0.35" header="0.15" footer="0.15"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="1"/>'
  return (
    '<worksheet xmlns="' +
    ss +
    '" xmlns:r="' +
    office +
    '">' +
    top +
    head +
    print +
    '<drawing r:id="rId1"/></worksheet>'
  )
}
