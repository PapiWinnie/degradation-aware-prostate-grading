// The results table of a batch run, shared by the Excel and CSV downloads.
import { LABELS, nameKey } from './labels.js'

export const RESULT_COLUMNS = [
  'filename', 'status', 'true_label', 'predicted_label', 'match', 'confidence_percent',
  ...LABELS.map((l) => `prob_${l}`),
  'model', 'custom_weights', 'condition', 'original_size_kb', 'degraded_size_kb', 'error',
]

// One array per patch, in RESULT_COLUMNS order. Labels are joined here, not
// during the run, so a labels file added afterwards still applies.
export function resultValues(rows, labels) {
  return rows.map((row) => {
    const result    = row.result
    const trueLabel = labels?.get(nameKey(row.filename)) ?? ''
    const predicted = result?.predicted_grade ?? ''
    const record = {
      filename:           row.filename,
      status:             row.status,
      true_label:         trueLabel,
      predicted_label:    predicted,
      match:              trueLabel && predicted ? (trueLabel === predicted ? 'yes' : 'no') : '',
      confidence_percent: result?.top_confidence,
      model:              row.model,
      custom_weights:     row.customWeights ? 'yes' : 'no',
      condition:          row.condition,
      original_size_kb:   result?.original_size_kb,
      degraded_size_kb:   result?.degraded_size_kb,
      error:              row.error,
    }
    for (const p of result?.probabilities ?? []) record[`prob_${p.label}`] = p.confidence
    return RESULT_COLUMNS.map((column) => record[column] ?? '')
  })
}
