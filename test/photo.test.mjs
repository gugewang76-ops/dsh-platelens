import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { header, rectangle } from '../src/photo.js'
test('Read photo dimensions before decoding the raster', () => {
  const bytes = readFileSync('assets/icon.png')
  const { w, h } = header(bytes, 'image/png')
  assert.equal(w, h)
  assert.ok(w >= 120)
  const testJpg = new Uint8Array(40)
  testJpg.set([255, 216, 255, 224, 0, 4, 0, 0, 255, 194, 0, 17, 8, 2, 0, 4, 0])
  assert.deepEqual(header(testJpg, 'image/jpeg'), { w: 1024, h: 512 })
  assert.throws(() => header(testJpg, 'image/png'))
  assert.throws(() => header(bytes, 'image/jpeg'))
  assert.throws(() => header(bytes.slice(0, 10), 'image/png'))
  const huge = Buffer.from(bytes)
  huge.writeUInt32BE(50000, 16)
  assert.throws(() => header(huge, 'image/png'), /像素/)
})
test('Crop coordinates are normalized, cover the selected pixels and are clamped to the raster', () => {
  assert.deepEqual(rectangle({ x1: 9.3, x2: 70.8, y1: 70, y2: 40 }, 100, 400), [9, 160, 62, 120])
  assert.deepEqual(rectangle({ x1: 100, x2: 0, y1: 100, y2: 0 }, 4000, 3000), [0, 0, 4000, 3000])
  assert.throws(() => rectangle({ x1: 0, x2: 150, y1: 0, y2: 11 }, 10, 10))
  assert.throws(() => rectangle({ x1: 30, x2: 32, y1: 0, y2: 11 }, 10, 10))
})
