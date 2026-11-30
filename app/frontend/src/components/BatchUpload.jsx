import { useRef, useEffect } from 'react'
import { LABELS, nameKey } from '../batch/labels'
import { IMAGE_ACCEPT, MAX_BATCH_FILES } from '../constants'
import FileDropZone from './FileDropZone'

// A batch can hold 200 images, so only this many tiles are drawn.
const MAX_TILES = 8
// four to a row, allowing for the gaps
const tile = 'w-[calc(25%-0.375rem)] aspect-square rounded-lg border border-[#F0C9DC]'

function Thumbnail({ file }) {
  const imageRef = useRef(null)
  // The preview URL is freed when the tile goes away, so picking batches does not leak memory
  useEffect(() => {
    const url = URL.createObjectURL(file)
    imageRef.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  return <img ref={imageRef} alt={file.name} title={file.name} className={`${tile} object-cover`} />
}

// The first few chosen patches. When there are more than fit, the last tile
// counts the rest.
function Thumbnails({ files }) {
  const shown = files.length > MAX_TILES ? files.slice(0, MAX_TILES - 1) : files
  const hidden = files.length - shown.length
  return (
    <div className='flex flex-wrap justify-center gap-2 w-full max-w-[17.5rem]'>
      {shown.map((f) => <Thumbnail key={f.name} file={f} />)}
      {hidden > 0 && (
        <div className={`${tile} flex items-center justify-center bg-[#FBE3F0] font-mono text-sm font-bold text-[#A12F77]`}>
          +{hidden}
        </div>
      )}
    </div>
  )
}

// Step 1 in batch mode: the patches, and optionally their true labels.
export default function BatchUpload({ batch }) {
  const { images, skipped, labelsFile, labels, labelsError } = batch
  const count = images.length

  // How the labels file lines up with the chosen images, whose names are unique
  const labelled = labels ? images.filter((f) => labels.has(nameKey(f.name))).length : 0
  const unmatched = labels ? labels.size - labelled : 0

  return (
    <div>
      <p className='text-sm font-semibold text-[#191C1E] mb-2'>1. Upload tissue patches</p>
      <FileDropZone accept={IMAGE_ACCEPT} onFiles={batch.addImages}
        preview={count > 0 && <Thumbnails files={images} />}
        placeholder={count
          ? `${count} ${count === 1 ? 'patch' : 'patches'} chosen. Drop more or click to add`
          : 'Drop tissue patches here or click to browse'}
        hint={`PNG · JPG · up to ${MAX_BATCH_FILES} patches`} />

      {count > 0 && (
        <button type='button' onClick={batch.clear}
          className='mt-2 text-xs font-semibold text-[#A12F77] hover:underline'>
          Clear the batch
        </button>
      )}

      {skipped.length > 0 && (
        <div role='alert' className='mt-2 text-xs text-red-600'>
          <p className='font-semibold'>Skipped {skipped.length} {skipped.length === 1 ? 'file' : 'files'}:</p>
          <ul className='mt-1 max-h-24 overflow-y-auto'>
            {skipped.map((s, i) => <li key={i} className='break-all'>{s.name}: {s.reason}</li>)}
          </ul>
        </div>
      )}

      <p className='mt-4 text-xs font-semibold text-[#191C1E]'>True labels (optional)</p>
      <FileDropZone variant='compact' accept='.csv,text/csv' file={labelsFile} onFile={batch.pickLabels}
        onClear={batch.removeLabels} placeholder='Choose a labels CSV' />
      <p className='mt-2 text-xs text-[#5A5266]'>
        Two columns, <span className='font-mono'>filename,label</span>, with labels {LABELS.join(', ')}. Filenames
        include the extension. This file is read in your browser and is not uploaded.
      </p>

      {labelsError && <p role='alert' className='mt-2 text-xs text-red-600'>{labelsError}</p>}
      {labels && (
        <p aria-live='polite' className='mt-2 text-xs font-semibold text-[#191C1E]'>
          {labelled} of {count} chosen {count === 1 ? 'patch' : 'patches'} {labelled === 1 ? 'has' : 'have'} a label.
          {unmatched > 0 && ` ${unmatched} ${unmatched === 1 ? 'label matches' : 'labels match'} no chosen patch.`}
        </p>
      )}

      <p className='mt-2 text-xs text-[#5A5266]'>
        Do not upload images or filenames that identify a patient.
      </p>
    </div>
  )
}
