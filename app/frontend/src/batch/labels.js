// The optional file of true labels. It is read in the browser, so it is never
// uploaded.
import { parseRows } from '../files/csv.js'

// The same grades as the keys of GRADE_INFO in constants.js. That file needs
// Vite to load, and the tests run this module in plain Node.
export const LABELS = ['NC', 'G3', 'G4', 'G5']

// Filenames are matched ignoring case.
export const nameKey = (name) => name.toLowerCase()

// Reads a filename,label file. Returns { labels } as a Map from nameKey to label,
// or { error } naming what is wrong. A row with an empty label is allowed and
// leaves that image unlabelled.
export function parseLabels(text) {
  const rows = parseRows(text)
  if (!rows) return { error: 'The CSV has a quoted field that is never closed.' }

  const header = rows[0]?.cells.map((v) => v.trim().toLowerCase()) ?? []
  const nameCol  = header.indexOf('filename')
  const labelCol = header.indexOf('label')
  if (nameCol < 0 || labelCol < 0) {
    return { error: 'The first line of the CSV must name the columns "filename" and "label", separated by a comma.' }
  }

  const labels = new Map()
  for (const { line, cells } of rows.slice(1)) {
    const name = (cells[nameCol] ?? '').trim()
    const raw  = (cells[labelCol] ?? '').trim()
    if (!raw) continue
    if (!name) return { error: `Line ${line} has a label but no filename.` }

    const label = raw.toUpperCase()
    if (!LABELS.includes(label)) {
      return { error: `Line ${line} has the label "${raw}". Use ${LABELS.join(', ')}.` }
    }
    const key = nameKey(name)
    if (labels.has(key) && labels.get(key) !== label) {
      return { error: `Line ${line} gives "${name}" a second, different label.` }
    }
    labels.set(key, label)
  }
  if (!labels.size) return { error: 'The CSV has no labelled rows.' }
  return { labels }
}
