import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseLabels } from './labels.js'

test('reads labels in any case, keyed by lowercased filename', () => {
  const { labels } = parseLabels('filename,label\r\nA.PNG,g3\r\nb.png,Nc\r\n')
  assert.deepEqual([...labels], [['a.png', 'G3'], ['b.png', 'NC']])
})

test('finds the columns by name and ignores extra ones', () => {
  const { labels } = parseLabels('patient,Label,Filename\n7,G5,x.png')
  assert.equal(labels.get('x.png'), 'G5')
})

test('leaves a row with an empty label unlabelled', () => {
  const { labels } = parseLabels('filename,label\na.png,\nb.png,G3')
  assert.deepEqual([...labels.keys()], ['b.png'])
})

test('accepts a repeated row but not a conflicting one', () => {
  assert.equal(parseLabels('filename,label\na.png,G3\nA.png,g3').labels.size, 1)
  assert.match(parseLabels('filename,label\na.png,G3\nA.png,G4').error, /Line 3/)
})

test('rejects a file it cannot trust, naming the line', () => {
  assert.match(parseLabels('a.png,G3').error, /first line/)
  assert.match(parseLabels('').error, /first line/)
  assert.match(parseLabels('filename;label\na.png;G3').error, /comma/)
  assert.match(parseLabels('filename,label\na.png,G3\n\nb.png,G9').error, /Line 4.*G9/)
  assert.match(parseLabels('filename,label\n,G3').error, /no filename/)
  assert.match(parseLabels('filename,label\n"a.png,G3').error, /never closed/)
  assert.match(parseLabels('filename,label\n').error, /no labelled rows/)
})
