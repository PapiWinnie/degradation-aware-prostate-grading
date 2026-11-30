import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { crc32 } from 'node:zlib'
import { buildXlsx, columnWidths } from './xlsx.js'

// Reads the stored entries back, checking each checksum and size on the way.
async function unzip(blob) {
  const buffer = Buffer.from(await blob.arrayBuffer())
  const files = {}
  let at = 0
  while (buffer.readUInt32LE(at) === 0x04034B50) {
    const size = buffer.readUInt32LE(at + 18)
    const nameLength = buffer.readUInt16LE(at + 26)
    const start = at + 30 + nameLength
    const data = buffer.subarray(start, start + size)
    assert.equal(buffer.readUInt32LE(at + 14), crc32(data))
    files[buffer.toString('utf8', at + 30, at + 30 + nameLength)] = data.toString('utf8')
    at = start + size
  }
  // the closing record points at the directory, which starts where the files end
  const end = buffer.length - 22
  assert.equal(buffer.readUInt32LE(end), 0x06054B50)
  assert.equal(buffer.readUInt16LE(end + 10), Object.keys(files).length)
  assert.equal(buffer.readUInt32LE(end + 16), at)
  return files
}

const sheet = async (header, values) => (await unzip(buildXlsx(header, values)))['xl/worksheets/sheet1.xml']

test('sizes each column to its longest value', () => {
  assert.deepEqual(columnWidths([['filename', 'ok'], ['a-much-longer-name.png', '']]), [25, 8])
  assert.deepEqual(columnWidths([['x'], ['y'.repeat(500)]]), [100])
})

test('writes the widths, a frozen header and numbers as numbers', async () => {
  const xml = await sheet(['filename', 'confidence'], [['patch_001.png', 99.3], ['b.png', 0]])
  assert.match(xml, /<col min="1" max="1" width="16" customWidth="1"\/>/)
  assert.match(xml, /<col min="2" max="2" width="13" customWidth="1"\/>/)
  assert.match(xml, /state="frozen"/)
  assert.match(xml, /<c r="B2"><v>99.3<\/v><\/c>/)
  assert.match(xml, /<c r="B3"><v>0<\/v><\/c>/)
})

test('keeps text literal and leaves empty cells out', async () => {
  const xml = await sheet(['a', 'b'], [['=1+1 <&"> \u0007', '']])
  assert.ok(xml.includes('t="inlineStr"><is><t xml:space="preserve">=1+1 &lt;&amp;&quot;&gt; </t>'))
  assert.ok(!xml.includes('<f>'))
  assert.ok(!xml.includes('r="B2"'))
})

test('includes every part Excel needs', async () => {
  const blob = buildXlsx(['a'], [])
  assert.match(blob.type, /spreadsheetml\.sheet$/)
  assert.deepEqual(Object.keys(await unzip(blob)).sort(), [
    '[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml',
    'xl/workbook.xml', 'xl/worksheets/sheet1.xml',
  ])
})
