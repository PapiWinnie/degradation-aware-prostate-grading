import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RESULT_COLUMNS, resultValues } from './results.js'

const result = {
  predicted_grade: 'G4', top_confidence: 71.2, original_size_kb: 534.3, degraded_size_kb: 9.7,
  probabilities: [
    { label: 'NC', confidence: 1.1 }, { label: 'G3', confidence: 20 },
    { label: 'G4', confidence: 71.2 }, { label: 'G5', confidence: 7.7 },
  ],
}
const row = { filename: 'a.png', status: 'done', result, model: 'SN-Deg', condition: 'jpeg50', customWeights: false }

// The rows as objects keyed by column
function records(rows, labels) {
  return resultValues(rows, labels)
    .map((values) => Object.fromEntries(values.map((v, i) => [RESULT_COLUMNS[i], v])))
}

test('gives the true label, prediction, match and confidences', () => {
  const [record] = records([row], new Map([['a.png', 'G4']]))
  assert.deepEqual(record, {
    filename: 'a.png', status: 'done', true_label: 'G4', predicted_label: 'G4', match: 'yes',
    confidence_percent: 71.2, prob_NC: 1.1, prob_G3: 20, prob_G4: 71.2, prob_G5: 7.7,
    model: 'SN-Deg', custom_weights: 'no', condition: 'jpeg50',
    original_size_kb: 534.3, degraded_size_kb: 9.7, error: '',
  })
})

test('marks a wrong prediction and matches filenames in any case', () => {
  const [record] = records([{ ...row, filename: 'A.PNG' }], new Map([['a.png', 'G3']]))
  assert.equal(record.match, 'no')
})

test('leaves match blank without both labels', () => {
  const [unlabelled] = records([row], undefined)
  assert.equal(unlabelled.true_label, '')
  assert.equal(unlabelled.match, '')

  const notRun = { ...row, status: 'not_run', result: undefined }
  const [record] = records([notRun], new Map([['a.png', 'G3']]))
  assert.equal(record.true_label, 'G3')
  assert.equal(record.predicted_label, '')
  assert.equal(record.match, '')
  assert.equal(record.confidence_percent, '')
})
