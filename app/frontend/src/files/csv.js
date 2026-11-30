// The CSV format, with no knowledge of what the cells mean.

// Splits CSV text into rows of cells. Each row keeps the line it started on, so
// an error message can point at it. Returns null if a quoted field never closes.
export function parseRows(text) {
  // Excel starts its UTF-8 files with a byte order mark
  const input = text.replace(/^\uFEFF/, '')
  const rows = []
  let cells = [], cell = '', quoted = false, line = 1, start = 1

  for (let i = 0; i < input.length; i++) {
    const c = input[i]
    if (c === '\n') line++
    if (quoted) {
      if (c !== '"') cell += c
      else if (input[i + 1] === '"') { cell += '"'; i++ }   // "" is a literal quote
      else quoted = false
    } else if (c === '"' && cell === '') {
      quoted = true
    } else if (c === ',') {
      cells.push(cell); cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && input[i + 1] === '\n') continue
      cells.push(cell)
      rows.push({ line: start, cells })
      cells = []; cell = ''; start = line
    } else {
      cell += c
    }
  }
  if (quoted) return null
  rows.push({ line: start, cells: [...cells, cell] })
  return rows.filter((r) => r.cells.some((v) => v.trim() !== ''))
}

function formatCell(value) {
  let text = String(value)
  // A spreadsheet would run a cell starting with these as a formula, and the
  // filename comes from outside the tool
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export function buildCsv(header, values) {
  return [header, ...values].map((cells) => cells.map(formatCell).join(',')).join('\r\n') + '\r\n'
}
