import { Slider } from "@base-ui/react/slider"
import type { PointerEvent, ReactNode } from "react"

type ChartSliderProps = {
  className: string
  label: string
  description: string
  index: number
  last: number
  onScrub: (index: number | undefined) => void
  positions?: readonly { x: number }[]
  children: ReactNode
}

export function ChartSlider({
  className,
  label,
  description,
  index,
  last,
  onScrub,
  positions,
  children,
}: ChartSliderProps) {
  // History samples can be unevenly spaced. Hover and touch follow the
  // plotted times, while keyboard navigation visits every sample in order.
  function scrub(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const fraction = Math.min(
      1,
      Math.max(0, (event.clientX - box.left) / box.width)
    )
    const x = fraction * 100
    onScrub(
      positions
        ? positions.reduce(
            (closest, point, i) =>
              Math.abs(point.x - x) < Math.abs(positions[closest].x - x)
                ? i
                : closest,
            0
          )
        : Math.round(fraction * last)
    )
  }

  return (
    <Slider.Root
      className={className}
      min={0}
      max={last}
      value={index}
      onValueChange={(value, details) => {
        if (
          positions &&
          (details.reason === "drag" || details.reason === "track-press")
        )
          return
        onScrub(value)
      }}
    >
      <Slider.Control
        className="plot-control"
        onPointerDown={scrub}
        onPointerMove={scrub}
        onPointerLeave={() => onScrub(undefined)}
      >
        {children}
        <Slider.Thumb
          aria-label={label}
          aria-valuetext={description}
          onKeyDown={(event) => {
            if (event.key === "Escape") onScrub(undefined)
          }}
          onBlur={() => onScrub(undefined)}
        />
      </Slider.Control>
    </Slider.Root>
  )
}
