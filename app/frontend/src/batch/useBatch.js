import { useState, useRef, useEffect } from 'react'
import { inferPatch } from '../api'
import { MAX_BATCH_FILES } from '../constants'
import { messageForBadImage } from '../errors'
import { nameKey, parseLabels } from './labels'

// The state of a batch and the loop that runs it.
export default function useBatch() {
  const [images,     setImages]     = useState([])
  const [skipped,    setSkipped]    = useState([])     // { name, reason } from the last pick
  const [labelsPick, setLabelsPick] = useState(null)   // { file, labels } or { error }
  const [rows,       setRows]       = useState(null)   // one per image once a run starts
  const [running,    setRunning]    = useState(false)
  const [stopReason, setStopReason] = useState(null)   // why a run ended early
  const abortRef = useRef(null)

  // Leaving the page stops the run, so no more images are uploaded.
  useEffect(() => () => abortRef.current?.abort(), [])

  // Adds to the images already chosen. Results are matched to files by name, so
  // a name may appear only once.
  function addImages(files) {
    if (running) return
    const next = [...images]
    const refused = []
    const names = new Set(images.map((f) => nameKey(f.name)))
    for (const file of files) {
      const key = nameKey(file.name)
      let reason = messageForBadImage(file)
      if (!reason && names.has(key)) reason = 'A file with this name is already in the batch.'
      if (!reason && next.length >= MAX_BATCH_FILES) reason = `A batch holds at most ${MAX_BATCH_FILES} images.`
      if (reason) { refused.push({ name: file.name, reason }); continue }
      names.add(key)
      next.push(file)
    }
    setSkipped(refused)
    if (next.length > images.length) {
      setImages(next)
      setRows(null)
    }
  }

  function removeLabels() {
    setLabelsPick(null)
  }

  // A bad file also drops any earlier labels, so the download never uses a file
  // other than the one last chosen.
  async function pickLabels(file) {
    if (running) return
    removeLabels()
    try {
      const parsed = parseLabels(await file.text())
      setLabelsPick(parsed.error ? parsed : { file, ...parsed })
    } catch {
      setLabelsPick({ error: 'That file could not be read.' })
    }
  }

  function clear() {
    setImages([])
    setSkipped([])
    removeLabels()
    setRows(null)
  }

  // Sends the images one at a time. The settings are copied into every row, so
  // the results file stays right if the selectors change afterwards.
  async function run({ model, condition, checkpoint }) {
    if (running || !images.length) return
    const controller = new AbortController()
    abortRef.current = controller

    const settings = { model, condition, customWeights: !!checkpoint }
    setRows(images.map((f) => ({ filename: f.name, status: 'not_run', ...settings })))
    setStopReason(null)
    setRunning(true)

    const update = (index, change) =>
      setRows((current) => current.map((row, i) => (i === index ? { ...row, ...change } : row)))

    for (const [i, file] of images.entries()) {
      const out = await inferPatch(file, { model, condition, checkpoint, signal: controller.signal })
      // A cancelled request comes back as a network error, so check this first
      if (controller.signal.aborted) {
        setStopReason('You cancelled the run.')
        break
      }
      if (out.fatal) { setStopReason(out.error); break }
      if (out.error) {
        update(i, { status: 'failed', error: out.error })
      } else {
        // The picture is not part of the results file, so don't hold on to it
        delete out.data.degraded_image_b64
        update(i, { status: 'done', result: out.data })
      }
    }
    setRunning(false)
  }

  function cancel() {
    abortRef.current?.abort()
  }

  return {
    images, skipped, rows, running, stopReason,
    labelsFile: labelsPick?.file, labels: labelsPick?.labels, labelsError: labelsPick?.error,
    addImages, pickLabels, removeLabels, clear, run, cancel,
  }
}
