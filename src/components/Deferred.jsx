import { useEffect, useRef, useState } from 'react'

// Holds its children back until the reader scrolls near them, so a tab's first screen doesn't
// pay for sections four screens down (the Film room opened with fifteen game summaries, ~10 MB,
// for two boards at the bottom of the tab — Dec 2026). The same trick Coverage and ThisDay do
// for themselves, for sections that don't. The short wait before watching lets the skeletons
// above settle: on a page that is still short, everything is "near the viewport".
// Embedded, the browser measures against the reader's real screen, not the full-height iframe;
// the margin is ignored there, so a section loads as it scrolls into view.
export default function Deferred({ children, margin = 500 }) {
  const ref = useRef(null)
  const [armed, setArmed] = useState(typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    if (armed || !ref.current) return
    const el = ref.current
    let io
    const t = setTimeout(() => {
      io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) { setArmed(true); io.disconnect() }
      }, { rootMargin: `${margin}px` })
      io.observe(el)
    }, 800)
    return () => { clearTimeout(t); if (io) io.disconnect() }
  }, [armed, margin])

  return armed ? children : <div ref={ref} aria-hidden="true" style={{ height: 1 }} />
}
