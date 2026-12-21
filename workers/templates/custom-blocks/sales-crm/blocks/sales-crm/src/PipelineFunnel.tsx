import { SegmentedControl } from "./SegmentedControl"
import { funnelData, type StageGroup } from "./model"

type PipelineFunnelProps = {
  groups: StageGroup[]
  money: Intl.NumberFormat
  cumulative: boolean
  setCumulative: (enabled: boolean) => void
}

// Each stage has a flat center at its exact height. The adjoining curves
// meet halfway between neighboring heights. Empty stages get a dashed line.
function segment(left: number, center: number, right: number) {
  const start = left ? (left + center) / 2 : 0
  const end = right ? (center + right) / 2 : 0
  return [
    `M0 ${-start} C17 ${-center} 27 ${-center} 45 ${-center}`,
    `H55 C73 ${-center} 83 ${-center} 100 ${-end}`,
    `V${end} C83 ${center} 73 ${center} 55 ${center}`,
    `H45 C27 ${center} 17 ${center} 0 ${start} Z`,
  ].join(" ")
}

export function PipelineFunnel({
  groups,
  money,
  cumulative,
  setCumulative,
}: PipelineFunnelProps) {
  const points = funnelData(groups, cumulative)
  const peak = Math.max(0, ...points.map((point) => point.count))
  if (!peak) return null
  const heights = points.map((point) => (50 * point.count) / peak)
  return (
    <figure className="funnel">
      <figcaption>
        <strong>Pipeline funnel</strong>
        <SegmentedControl
          label="Count open deals"
          options={["In stage", "At or beyond"]}
          value={cumulative ? "At or beyond" : "In stage"}
          onChange={(next) => setCumulative(next === "At or beyond")}
        />
      </figcaption>
      <ol
        aria-label={
          cumulative
            ? "Open deals at or beyond each stage"
            : "Open deals in each stage"
        }
      >
        {points.map(({ stage, tone, count, amount }, i) => {
          const height = heights[i]
          return (
            <li key={stage} data-tone={tone}>
              <span className="funnel-stage">{stage}</span>
              <span className="funnel-stats">
                <b>
                  {count} {count === 1 ? "deal" : "deals"}
                </b>
                <span>{money.format(amount)}</span>
              </span>
              <svg
                viewBox="0 -50 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {count === 0 ? (
                  <line
                    x1="0"
                    x2="100"
                    stroke="var(--border-strong)"
                    strokeDasharray="4 4"
                    vectorEffect="non-scaling-stroke"
                  />
                ) : (
                  <path
                    d={segment(
                      heights[i - 1] ?? height,
                      height,
                      heights[i + 1] ?? height
                    )}
                  />
                )}
              </svg>
            </li>
          )
        })}
      </ol>
      {groups.length > points.length && (
        <small>Deals in Other are excluded from the funnel.</small>
      )}
    </figure>
  )
}
