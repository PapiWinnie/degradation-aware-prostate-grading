import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseRows, buildCsv } from './csv.js'

const cells = (text) => parseRows(text).map((r) => r.cells)

test('reads a file saved by Excel', () => {
  assert.deepEqual(cells('\uFEFFa,b\r\n"1,5",2\r\n\r\n'), [['a', 'b'], ['1,5', '2']])
})

test('reads escaped quotes inside a quoted field', () => {
  assert.deepEqual(cells('"say ""hi""",x'), [['say "hi"', 'x']])
})

test('keeps the line each row started on', () => {
  assert.deepEqual(parseRows('a\n\n"b\nc"\nd\n').map((r) => r.line), [1, 3, 5])
})

test('returns null for a quoted field that never closes', () => {
  assert.equal(parseRows('a,"b\n'), null)
})

test('quotes commas and stops text running as a formula', () => {
  assert.equal(buildCsv(['a', 'b'], [['=1+1,"x"', 'Bad, file']]), 'a,b\r\n"\'=1+1,""x""","Bad, file"\r\n')
})

test('leaves numbers and empty cells as they are', () => {
  assert.equal(buildCsv(['a', 'b', 'c'], [[-1.5, 0, '']]), 'a,b,c\r\n-1.5,0,\r\n')
})
