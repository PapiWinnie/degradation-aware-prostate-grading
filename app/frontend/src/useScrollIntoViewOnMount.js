import { useRef, useEffect } from 'react'

// On a phone the results appear below the Run button, off screen, so scroll to
// them as soon as they are shown. Smooth scrolling is skipped for people who ask
// for less motion. Returns the ref to put on the panel.
export default function useScrollIntoViewOnMount() {
  const ref = useRef(null)
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ref.current.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  }, [])
  return ref
}
