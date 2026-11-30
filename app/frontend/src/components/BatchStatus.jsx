import { RESULT_COLUMNS, resultValues } from '../batch/results'
import { buildCsv } from '../files/csv'
import { buildXlsx } from '../files/xlsx'
import { card, cardLabel, primaryButton } from '../styles'
import useScrollIntoViewOnMount from '../useScrollIntoViewOnMount'
import DiagnosisNote from './DiagnosisNote'
import RunHeader from './RunHeader'

// The right column in batch mode: progress, failures and the downloads. The
// predictions are in the downloaded file, not on the page.
export default function BatchStatus({ batch }) {
  const { rows, labels, running, stopReason } = batch
  const panelRef = useScrollIntoViewOnMount()
  const { model, condition, customWeights } = rows[0]

  const total  = rows.length
  const done   = rows.filter((r) => r.status === 'done').length
  const failed = rows.filter((r) => r.status === 'failed')
  const finished = done + failed.length

  const heading = running ? `Running ${Math.min(finished + 1, total)} of ${total}`
    : stopReason ? 'Run stopped early'
    : 'Run complete'

  function save(blob, extension) {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `compresspath_${model}_${condition}.${extension}`
    link.click()
    URL.revokeObjectURL(url)
  }

  function downloadExcel() {
    save(buildXlsx(RESULT_COLUMNS, resultValues(rows, labels)), 'xlsx')
  }

  function downloadCsv() {
    // The byte order mark makes Excel read the file as UTF-8
    const csv = buildCsv(RESULT_COLUMNS, resultValues(rows, labels))
    save(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }), 'csv')
  }

  return (
    <div ref={panelRef} className='flex flex-col gap-4 scroll-mt-6'>

      <RunHeader model={model} customWeights={customWeights} conditionId={condition} />

      <div className={card}>
        <p aria-live='polite' className='font-bold text-xl text-[#191C1E]'>{heading}</p>
        <div role='progressbar' aria-label='Batch progress' aria-valuemin={0} aria-valuemax={total} aria-valuenow={finished}
          className='h-3 rounded-full bg-[#F9E8F1] mt-3'>
          <div className='h-3 rounded-full bg-[#C0408C]' style={{ width: `${(finished / total) * 100}%` }} />
        </div>
        <p className='font-mono text-xs text-[#6B6577] mt-2'>
          {done} done · {failed.length} failed · {total - finished} not run
        </p>

        {stopReason && (
          <p role='alert' className='mt-3 text-sm text-red-600'>
            {stopReason} Running again starts from the first patch.
          </p>
        )}

        {running && (
          <button type='button' onClick={batch.cancel}
            className='mt-4 w-full border border-[#A12F77] text-[#A12F77] hover:bg-[#FBE3F0] transition-colors py-3 rounded-xl font-mono font-bold'>
            Cancel
          </button>
        )}
      </div>

      <DiagnosisNote />

      {failed.length > 0 && (
        <div className={card}>
          <p className={cardLabel}>Failed patches</p>
          <ul className='flex flex-col gap-2 max-h-60 overflow-y-auto text-sm text-[#5A5266]'>
            {failed.map((r) => (
              <li key={r.filename} className='break-all'>
                <span className='font-mono text-[#191C1E]'>{r.filename}</span>: {r.error}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!running && (
        <div className={card}>
          <button type='button' onClick={downloadExcel} disabled={finished === 0} className={primaryButton}>
            Download Excel
          </button>
          <p className='mt-2 text-xs text-[#5A5266]'>
            Excel opens with the columns already sized, which a CSV cannot store. Need plain text?{' '}
            <button type='button' onClick={downloadCsv} disabled={finished === 0}
              className='font-semibold text-[#A12F77] underline disabled:opacity-40 disabled:cursor-not-allowed'>
              Export as CSV
            </button>
          </p>
          <p className='mt-2 text-xs text-[#5A5266]'>
            One row per patch with the predicted label, its confidence and the probability of each grade.
            {labels ? ' Labelled patches also show the true label and whether the two match.'
              : ' Add a labels CSV before downloading to include true labels and matches.'}
          </p>
        </div>
      )}
    </div>
  )
}
