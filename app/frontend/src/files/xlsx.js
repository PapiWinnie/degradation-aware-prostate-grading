// A small writer for a one-sheet Excel file. A CSV is plain text and cannot
// store column widths, so this is how the results open without resizing.
// An .xlsx file is a zip of XML files. They are stored uncompressed, which
// avoids a library and is fine for a table of a few hundred rows.

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

const MIN_WIDTH = 8
const MAX_WIDTH = 100   // stops one very long value pushing the other columns off screen

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const RELS = 'http://schemas.openxmlformats.org/package/2006/relationships'
const DOC = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml'

// The parts that are the same for every file
const FIXED_PARTS = {
  '[Content_Types].xml': `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + `<Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/>`
    + `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${TYPE}.worksheet+xml"/>`
    + `<Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/></Types>`,
  '_rels/.rels': `${XML}<Relationships xmlns="${RELS}">`
    + `<Relationship Id="rId1" Type="${DOC}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  'xl/workbook.xml': `${XML}<workbook xmlns="${MAIN}" xmlns:r="${DOC}">`
    + '<sheets><sheet name="Results" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${RELS}">`
    + `<Relationship Id="rId1" Type="${DOC}/worksheet" Target="worksheets/sheet1.xml"/>`
    + `<Relationship Id="rId2" Type="${DOC}/styles" Target="styles.xml"/></Relationships>`,
  // Style 0 is plain, style 1 is the bold header
  'xl/styles.xml': `${XML}<styleSheet xmlns="${MAIN}">`
    + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
    + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
    + '<borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs>'
    + '<cellXfs count="2"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/></cellXfs>'
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
}

function escapeXml(text) {
  return text
    // control characters are not allowed in XML at all
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

// 0 is A, 25 is Z, 26 is AA
function columnName(index) {
  return (index >= 26 ? columnName(Math.floor(index / 26) - 1) : '') + String.fromCharCode(65 + (index % 26))
}

// Text is written as a literal string, which Excel never runs as a formula
function cellXml(value, ref, style) {
  if (value === '') return ''
  const attributes = `r="${ref}"${style ? ` s="${style}"` : ''}`
  return typeof value === 'number'
    ? `<c ${attributes}><v>${value}</v></c>`
    : `<c ${attributes} t="inlineStr"><is><t xml:space="preserve">${escapeXml(String(value))}</t></is></c>`
}

// Each column is as wide as its longest value, in characters, plus some padding
export function columnWidths(table) {
  return table[0].map((_, column) => {
    const longest = Math.max(...table.map((values) => String(values[column]).length))
    return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, longest + 3))
  })
}

function sheetXml(table) {
  const cols = columnWidths(table)
    .map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join('')
  const rows = table.map((values, r) => {
    const cells = values.map((v, c) => cellXml(v, `${columnName(c)}${r + 1}`, r === 0 ? 1 : 0)).join('')
    return `<row r="${r + 1}">${cells}</row>`
  }).join('')
  // The pane keeps the header in view while scrolling
  return `${XML}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0">`
    + '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    + `<cols>${cols}</cols><sheetData>${rows}</sheetData></worksheet>`
}

// The checksum the zip format requires, worked out one bit at a time
function crc32(bytes) {
  let c = ~0
  for (const byte of bytes) {
    c ^= byte
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1))
  }
  return ~c >>> 0
}

// Little-endian fields, each given as [value, size in bytes]
function record(...fields) {
  const bytes = []
  for (const [value, size] of fields) {
    for (let i = 0; i < size; i++) bytes.push((value >>> (8 * i)) & 0xFF)
  }
  return Uint8Array.from(bytes)
}

// A zip with stored (uncompressed) entries: each file with a short header, then
// a directory listing them, then a closing record.
function zip(files) {
  const encoder = new TextEncoder()
  const body = [], directory = []
  let offset = 0

  for (const [path, text] of Object.entries(files)) {
    const name = encoder.encode(path)
    const data = encoder.encode(text)
    // version, UTF-8 flag, no compression, time, date (1 January 1980), then checksum and sizes
    const shared = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [0x21, 2],
      [crc32(data), 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]]
    const local = record([0x04034B50, 4], ...shared)
    directory.push(record([0x02014B50, 4], [20, 2], ...shared, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]), name)
    body.push(local, name, data)
    offset += local.length + name.length + data.length
  }

  const count = Object.keys(files).length
  const directorySize = directory.reduce((sum, part) => sum + part.length, 0)
  const end = record([0x06054B50, 4], [0, 2], [0, 2], [count, 2], [count, 2], [directorySize, 4], [offset, 4], [0, 2])

  return new Blob([...body, ...directory, end], { type: XLSX_TYPE })
}

// 'header' is the column names and 'values' one array per row. Returns the file
// as a Blob. Numbers stay numbers, so they can be sorted and used in formulas.
export function buildXlsx(header, values) {
  return zip({ ...FIXED_PARTS, 'xl/worksheets/sheet1.xml': sheetXml([header, ...values]) })
}
