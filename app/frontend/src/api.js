import { API } from './constants'
import { GENERIC, TIMEOUT_MS, describeResponse, messageForNetworkError } from './errors'

// The one call to POST /infer, used by both the single-patch and batch modes.
// It never throws. It resolves to { data } or to { error, fatal }, where 'fatal'
// means the same error would hit every other image. A caller that aborts
// 'signal' should check the signal and ignore the answer.
export async function inferPatch(file, { model, condition, checkpoint, signal }) {
  if (!navigator.onLine) return { error: messageForNetworkError(), fatal: true }

  // multipart form, because the image is binary
  const form = new FormData()
  form.append('image',        file)
  form.append('model_name',   model)
  form.append('condition_id', condition)
  if (checkpoint) form.append('checkpoint', checkpoint)

  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  try {
    const res = await fetch(`${API}/infer`, {
      method: 'POST', body: form,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    if (!res.ok) return await describeResponse(res, model)
    const data = await res.json().catch(() => null)
    return data ? { data } : { error: GENERIC, fatal: false }
  } catch (e) {
    // fetch only rejects when no answer came back: offline, server down, or too slow
    return { error: messageForNetworkError(e), fatal: true }
  }
}
