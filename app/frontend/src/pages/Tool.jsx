import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { inferPatch } from '../api'
import useBatch from '../batch/useBatch'
import { IMAGE_ACCEPT } from '../constants'
import { messageForBadImage } from '../errors'
import { primaryButton } from '../styles'
import FileDropZone from '../components/FileDropZone'
import ModelSelector from '../components/ModelSelector'
import ConditionSelector from '../components/ConditionSelector'
import ResultsPanel from '../components/ResultsPanel'
import BatchUpload from '../components/BatchUpload'
import BatchStatus from '../components/BatchStatus'

const MODES = [
  { id: 'single', name: 'Single patch' },
  { id: 'batch',  name: 'Batch' },
]

// The tool page. It holds the state (the batch part lives in useBatch); the child
// components only receive values and callbacks.
export default function Tool() {
  const [mode,       setMode]       = useState('single')
  const [model,      setModel]      = useState('SN-Deg')
  const [condition,  setCondition]  = useState('clean')
  const [imageFile,  setImageFile]  = useState(null)
  const [imageURL,   setImageURL]   = useState(null)   // local preview of the upload
  const [ckptFile,   setCkptFile]   = useState(null)
  const [result,     setResult]     = useState(null)
  const [loading,    setLoading]    = useState(false)
  const [error,      setError]      = useState(null)
  const batch = useBatch()

  const isBatch = mode === 'batch'
  // Nothing can be changed while a request or a batch is running
  const busy = loading || batch.running
  const settings = { model, condition, checkpoint: ckptFile }

  // A file dropped where nothing accepts it would otherwise open in the tab and
  // lose the run. The drop zones still receive their own drops.
  useEffect(() => {
    const block = (e) => e.preventDefault()
    window.addEventListener('dragover', block)
    window.addEventListener('drop', block)
    return () => {
      window.removeEventListener('dragover', block)
      window.removeEventListener('drop', block)
    }
  }, [])

  // Called by both the drop and the file dialog. Resets the previous result so
  // old predictions never sit next to a new image.
  function pickImage(file) {
    // A dropped file ignores the input's accept list, so check it here.
    const problem = messageForBadImage(file)
    if (problem) { setError(problem); return }
    // free the previous preview so repeated uploads don't leak memory
    if (imageURL) URL.revokeObjectURL(imageURL)
    setImageFile(file)
    setImageURL(URL.createObjectURL(file))
    setResult(null)
    setError(null)
  }

  async function runInference() {
    if (!imageFile) { setError('Choose a tissue patch first.'); return }
    setLoading(true); setError(null); setResult(null)
    const { data, error: problem } = await inferPatch(imageFile, settings)
    if (data) setResult(data)
    else setError(problem)
    setLoading(false)
  }

  const placeholder = (text) => (
    <div className='hidden lg:flex items-center justify-center min-h-80 border-2 border-dashed border-[#F0C9DC] rounded-2xl text-sm text-[#6B6577]'>
      {text}
    </div>
  )

  // Inputs on the left, result on the right, so the result is visible without scrolling on a wide screen.
  return (
    <div className='grid gap-6 lg:grid-cols-2 items-start'>

      <div className='bg-white border border-[#F0C9DC] rounded-2xl p-5 flex flex-col gap-6 min-w-0'>
        <div inert={busy} className={`flex flex-col gap-6 ${batch.running ? 'opacity-60' : ''}`}>
          <div className='grid grid-cols-2 gap-2'>
            {MODES.map((m) => (
              <button key={m.id} type='button' aria-pressed={mode === m.id} onClick={() => setMode(m.id)}
                className={`py-2 rounded-lg text-sm font-semibold border ${mode === m.id ? 'bg-[#A12F77] border-[#A12F77] text-white' : 'bg-white border-[#F0C9DC] text-[#191C1E]'}`}>
                {m.name}
              </button>
            ))}
          </div>

          {isBatch ? <BatchUpload batch={batch} /> : (
            <div>
              <p className='text-sm font-semibold text-[#191C1E] mb-2'>1. Upload a tissue patch</p>
              <FileDropZone accept={IMAGE_ACCEPT} file={imageFile} onFile={pickImage}
                preview={imageURL && (
                  <img src={imageURL} alt='Uploaded tissue patch' className='h-32 w-32 object-cover rounded-lg border border-[#F0C9DC]' />
                )}
                placeholder='Drop tissue patch here or click to browse'
                hint='PNG · JPG · 512 × 512 px recommended (square)' />
              <p className='mt-2 text-xs text-[#5A5266]'>
                Do not upload images that identify a patient. Your image is processed in memory and not stored.
                See the <Link to='/privacy' className='font-semibold text-[#A12F77] hover:underline'>privacy policy</Link>.
              </p>
            </div>
          )}

          <ModelSelector value={model} onChange={setModel} customWeights={!!ckptFile} />
          <ConditionSelector value={condition} onChange={setCondition} />

          {/* Rarely needed, so it stays closed until someone asks for it */}
          <details>
            <summary className='cursor-pointer text-xs font-semibold text-[#A12F77]'>
              {ckptFile ? `Your weights: ${ckptFile.name}` : 'Advanced: use your own weights'}
            </summary>
            <FileDropZone variant='compact' accept='.pt,.pth' file={ckptFile} onFile={setCkptFile}
              onClear={() => setCkptFile(null)} placeholder='Choose a .pt file' />
            <p className='mt-2 text-xs text-[#5A5266]'>
              Your file replaces the weights of the selected model. Pick the model it was trained as.
              {isBatch && ' In a batch it is sent again with every patch, so the run takes longer.'}
            </p>
          </details>
        </div>

        {/* Disabled until an image is chosen and while a request is running, to avoid double submits */}
        <button onClick={isBatch ? () => batch.run(settings) : runInference}
          disabled={busy || (isBatch ? !batch.images.length : !imageFile)} className={primaryButton}>
          {busy ? <span className='loading loading-spinner loading-sm' aria-label='Running'></span>
            : isBatch ? 'Run batch' : 'Run inference'}
        </button>

        {!isBatch && error && <p role='alert' className='text-sm text-red-600'>{error}</p>}
      </div>

      <div className='min-w-0'>
        {isBatch
          ? batch.rows ? <BatchStatus batch={batch} /> : placeholder('Your batch progress and results download will appear here')
          : result ? <ResultsPanel result={result} imageURL={imageURL} />
          : placeholder('Your result will appear here')}
      </div>
    </div>
  )
}
