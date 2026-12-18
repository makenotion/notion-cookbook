import { useLayoutEffect, useState } from "react"

// An inline block can be much taller than the visible part of the Notion page.
export function observeBlockViewport(
  element: HTMLElement,
  onChange: (top: number, bottom: number) => void
) {
  // The local dev shell floats a toolbar over the bottom of its preview.
  const toolbar =
    import.meta.env.DEV && document.referrer.startsWith("http://localhost:")
      ? 72
      : 0
  const frame = document.documentElement
  const observer = new IntersectionObserver(
    (entries) => {
      const rect = entries.find(
        (entry) => entry.target === frame
      )?.intersectionRect
      if (!rect) {
        // Scrolling can clip an overlay without changing the visible fraction
        // of the iframe. Ask for the frame's new position in that case.
        if (entries.some((entry) => entry.intersectionRatio < 1)) {
          observer.unobserve(frame)
          observer.observe(frame)
        }
        return
      }
      if (!rect.height) return
      onChange(Math.max(0, rect.top), rect.bottom - toolbar)
    },
    { threshold: Array.from({ length: 101 }, (_, i) => i / 100) }
  )
  observer.observe(frame)
  observer.observe(element)
  return () => observer.disconnect()
}

// Floating UI knows the iframe bounds but not how much of it the page shows.
export function useBlockBoundary() {
  const [element, ref] = useState<HTMLDivElement | null>(null)
  const [collisionBoundary, setBounds] = useState<DOMRect>()
  useLayoutEffect(() => {
    if (!element) return
    return observeBlockViewport(element, (top, bottom) => {
      setBounds(
        new DOMRect(0, top, window.innerWidth, Math.max(1, bottom - top))
      )
    })
  }, [element])

  return {
    ref,
    collisionBoundary,
    collisionPadding: 8,
    positionMethod: "fixed" as const,
  }
}
