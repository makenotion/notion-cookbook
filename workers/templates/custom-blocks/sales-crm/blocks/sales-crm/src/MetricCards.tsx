import { Skeleton } from "./Skeletons"
import { ChartSlider } from "./ChartSlider"
import { useId, useState } from "react"
import type { Metrics, Reading } from "./metricHistory"

const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" })
const clock = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
})

type MetricCardsProps = {
  history: {
    loading: boolean
    daily: boolean
    previous: Reading[]
    lastTime?: number
  }
  current: Metrics
  openCount: number
  attentionCaption: string[]
  wonCount: number
  lostCount: number
  money: Intl.NumberFormat
}

export function MetricCards({
  history,
  current,
  openCount,
  attentionCaption,
  wonCount,
  lostCount,
  money,
}: MetricCardsProps) {
  const cards = [
    {
      key: "pipeline",
      title: "Open pipeline",
      tone: "blue",
      caption: [openCount + " open " + (openCount === 1 ? "deal" : "deals")],
    },
    {
      key: "attention",
      title: "Needs attention",
      tone: "orange",
      caption: attentionCaption,
    },
    {
      key: "won",
      title: "Closed won",
      tone: "green",
      caption: [wonCount + " won", lostCount + " lost"],
    },
  ] as const
  const { daily, previous, lastTime } = history
  const points = [...previous, { ...current, time: lastTime ?? 0 }]
  const start = points[0].time
  const duration = points[points.length - 1].time - start
  const dates = points.map((point, i) => ({
    x:
      duration > 0
        ? ((point.time - start) / duration) * 100
        : (i / Math.max(points.length - 1, 1)) * 100,
    label:
      i === points.length - 1
        ? "Now"
        : (daily ? day : clock).format(point.time),
  }))
  return (
    <div className="metrics" aria-busy={history.loading}>
      {cards.map((card) => (
        <MetricCard
          key={card.key}
          title={card.title}
          tone={card.tone}
          caption={card.caption}
          period={daily ? points.length + " days" : "This session"}
          loading={history.loading}
          dates={dates}
          values={points.map((point) => point[card.key])}
          format={card.key === "attention" ? String : money.format}
        />
      ))}
    </div>
  )
}

type CardProps = {
  title: string
  tone: string
  caption: readonly string[]
  period: string
  loading: boolean
  dates: { x: number; label: string }[]
  values: number[]
  format: (n: number) => string
}

function MetricCard({
  title,
  tone,
  caption,
  period,
  loading,
  dates,
  values,
  format,
}: CardProps) {
  const id = useId()
  const [cursor, setCursor] = useState<number>()
  const last = values.length - 1
  const low = Math.min(...values)
  const high = Math.max(...values)
  const coords = dates.map(({ x }, i) => ({
    x,
    y: low === high ? 20 : 4 + (32 * (high - values[i])) / (high - low),
  }))
  const line = coords
    .map(({ x, y }, i) => (i === 0 ? "M" : "L") + x + " " + y)
    .join(" ")
  const selected = cursor === undefined ? undefined : Math.min(cursor, last)
  const index = selected ?? last
  return (
    <div className="metric" data-tone={tone}>
      <span className="metric-title">{title}</span>
      {loading ? (
        <>
          <Skeleton width={40} className="metric-period" />
          <Skeleton className="skeleton-trend" />
        </>
      ) : selected === undefined ? (
        <span className="metric-period">{last ? period : "Now"}</span>
      ) : (
        <span aria-hidden="true" className="metric-detail">
          {dates[index].label} <strong>{format(values[index])}</strong>
        </span>
      )}
      {!loading && last > 0 && (
        <ChartSlider
          className="trend"
          index={index}
          last={last}
          onScrub={setCursor}
          positions={dates}
          label={title + " history, " + period}
          description={dates[index].label + " · " + format(values[index])}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient
                id={id}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
                gradientUnits="objectBoundingBox"
              >
                <stop stopColor="currentColor" stopOpacity=".105" />
                <stop offset="1" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={line + " L100 100 L0 100 Z"} fill={"url(#" + id + ")"} />
            <path
              d={line}
              fill="none"
              stroke="currentColor"
              strokeOpacity=".4"
              strokeWidth="1.35"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {selected !== undefined && (
            <span
              className="metric-point"
              style={{
                left: "clamp(5px, " + coords[selected].x + "%, 100% - 5px)",
                top: coords[selected].y + "%",
              }}
            />
          )}
        </ChartSlider>
      )}
      <b>{format(values[last])}</b>
      <small>
        {caption.map((part, index) => (
          <span key={part}>
            {index > 0 && <span> · </span>}
            {part}
          </span>
        ))}
      </small>
    </div>
  )
}
