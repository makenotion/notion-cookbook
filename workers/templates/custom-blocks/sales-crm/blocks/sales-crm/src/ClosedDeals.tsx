import { Button } from "@base-ui/react/button"
import { EmptyState } from "./EmptyState"
import { PerformanceSkeleton, Skeleton } from "./Skeletons"
import { ChartSlider } from "./ChartSlider"
import { Dialog } from "@base-ui/react/dialog"
import { SegmentedControl } from "./SegmentedControl"
import { useId, useRef, useState, type ReactNode } from "react"
import type { Opportunity } from "./Crm"
import {
  compareClosed,
  periods,
  type Comparison,
  type Period,
} from "./closeHistory"
import { outcomes, total } from "./model"
import { Select } from "./Select"

const date = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})
const month = new Intl.DateTimeFormat("en-US", {
  month: "short",
  timeZone: "UTC",
})
const tick = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
})
const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
})

function dateRange(from: string, through: string) {
  const end = date.format(Date.parse(through))
  if (from === through) return end
  if (from.slice(0, 7) === through.slice(0, 7))
    return (
      tick.format(Date.parse(from)) +
      "–" +
      Number(through.slice(8)) +
      ", " +
      through.slice(0, 4)
    )
  const format = from.slice(0, 4) === through.slice(0, 4) ? tick : date
  return format.format(Date.parse(from)) + " – " + end
}

type ClosedDealsProps = {
  rows: { deal: Opportunity; day?: string }[]
  historyStart?: string
  historyLoading: boolean
  money: Intl.NumberFormat
  today: string
  renderOwner: (deal: Opportunity) => ReactNode
  onEdit: (deal: Opportunity) => void
}

export default function ClosedDeals({
  rows,
  historyStart,
  historyLoading,
  money,
  today,
  renderOwner,
  onEdit,
}: ClosedDealsProps) {
  const [period, setPeriod] = useState<Period>("Month")
  const [outcome, setOutcome] = useState("")
  const outcomeFilter = useRef<HTMLButtonElement>(null)
  const shown = rows.filter(({ deal }) => !outcome || deal.stage === outcome)
  const report =
    historyStart && historyStart <= today && rows.some((row) => row.day)
      ? compareClosed(rows, today, period, historyStart)
      : undefined
  return (
    <div className="closed">
      {historyLoading ? (
        <>
          <span className="sr" role="status">
            Loading deal history…
          </span>
          <PerformanceSkeleton />
        </>
      ) : report ? (
        <section className="performance" aria-label="Sales performance">
          <div className="report-header">
            <h2>Won this {period.toLowerCase()}</h2>
            <SegmentedControl
              label="Comparison period"
              options={periods}
              value={period}
              onChange={setPeriod}
            />
          </div>
          <WonChart
            key={period}
            report={report}
            period={period}
            money={money}
          />
          {!report.previous && historyStart && (
            <p className="sub">
              History starts {date.format(Date.parse(historyStart))}. The
              previous {period.toLowerCase()} isn’t fully covered.
            </p>
          )}
          {report.missing > 0 && (
            <p className="sub">
              {report.missing}{" "}
              {report.missing === 1 ? "deal has" : "deals have"} no recorded
              close date and {report.missing === 1 ? "is" : "are"} excluded from
              this chart.
            </p>
          )}
        </section>
      ) : (
        <EmptyState
          compact
          icon="history"
          title={
            historyStart ? "No close dates recorded" : "No deal history yet"
          }
          description={
            historyStart
              ? "Comparisons will appear when Deal history records a deal moving to Won or Lost."
              : "Connect Deal history and record stage changes to compare sales over time."
          }
        />
      )}
      <section className="closed-list" aria-label="Closed deals">
        <div className="report-header">
          <h2>
            Closed deals{" "}
            <small>
              {shown.length}
              {outcome &&
                shown.length > 0 &&
                " · " + money.format(total(shown.map((row) => row.deal)))}
            </small>
          </h2>
          <Select
            ref={outcomeFilter}
            aria-label="Filter closed deals by outcome"
            value={outcome}
            onValueChange={setOutcome}
            items={[
              { value: "", label: "All outcomes" },
              ...outcomes.map((value) => ({ value, label: value })),
            ]}
          />
        </div>
        {shown.length > 0 ? (
          <div className="closed-columns sub" aria-hidden="true">
            <span>Deal</span>
            <span>Owner</span>
            <span>Close date</span>
            <span>Outcome</span>
            <span>Value</span>
          </div>
        ) : (
          <EmptyState
            compact
            icon="search"
            title={"No " + outcome.toLowerCase() + " deals in this view"}
          >
            <Button
              onClick={() => {
                setOutcome("")
                outcomeFilter.current?.focus({ preventScroll: true })
              }}
            >
              Show all outcomes
            </Button>
          </EmptyState>
        )}
        {shown.map(({ deal, day }) => (
          <Dialog.Trigger
            className="deal"
            key={deal.id}
            onClick={() => onEdit(deal)}
          >
            <span className="identity">
              <strong>{deal.name || "Untitled deal"}</strong>
              <span className="sub">
                {deal.contact || deal.email || "No contact"}
              </span>
            </span>
            {renderOwner(deal)}
            <span className="close-date">
              {historyLoading && !day ? (
                <Skeleton width={80} />
              ) : day ? (
                <time dateTime={day}>{date.format(Date.parse(day))}</time>
              ) : (
                "Unknown"
              )}
            </span>
            <span
              className="outcome"
              data-tone={deal.stage === "Won" ? "green" : "red"}
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 12 12"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path
                  d={
                    deal.stage === "Won"
                      ? "M1.75 6l3 3 5.5-6"
                      : "M3 3l6 6M9 3l-6 6"
                  }
                />
              </svg>
              {deal.stage}
            </span>
            <span className="value">
              {deal.amount === null ? "No value" : money.format(deal.amount)}
            </span>
          </Dialog.Trigger>
        ))}
      </section>
    </div>
  )
}

function WonChart({
  report: { current, previous },
  period,
  money,
}: {
  report: Comparison
  period: Period
  money: Intl.NumberFormat
}) {
  const id = useId()
  const [cursor, setCursor] = useState<number>()
  const count = current.won + current.lost
  const change =
    previous && previous.value > 0
      ? (current.value / previous.value - 1) * 100
      : undefined
  const last = current.points.length - 1
  const index = Math.min(cursor ?? last, last)
  const peak = Math.max(current.value, previous?.value ?? 0)
  const scale = 10 ** Math.floor(Math.log10((peak || 1) / 3))
  const step = peak > 0 ? Math.ceil(peak / 3 / scale) * scale : 1
  const x = (i: number) => (last ? (100 * i) / last : 100)
  const y = (amount: number) => 100 - (amount / (step * 3)) * 100
  const series = previous ? [current, previous] : [current]
  const points = series.map(({ from, points }, i) => {
    const point = points[index]
    return {
      range: dateRange(from, point.day),
      amount: money.format(point.value),
      path: points
        .map(({ value }, n) => (n ? "L" : "M") + x(n) + " " + y(value))
        .join(" "),
      top: y(point.value) + "%",
      prior: i === 1,
    }
  })
  return (
    <>
      <div className="report-summary">
        <div className="won-total">
          <strong>{money.format(current.value)}</strong>
          {change !== undefined && (
            <span
              className="change"
              data-tone={change > 0 ? "green" : change < 0 ? "red" : "gray"}
            >
              {change > 0 ? "↑ " : change < 0 ? "↓ " : ""}
              {Math.abs(Number(change.toFixed(1)))}%
              <span className="sr">
                {" "}
                compared with the previous {period.toLowerCase()}
              </span>
            </span>
          )}
        </div>
        <div className="won-stats">
          <span>
            <b>{current.won}</b> won
          </span>
          <span>
            <b>{current.lost}</b> lost
          </span>
          {count > 0 && (
            <span>
              <b>{Math.round((100 * current.won) / count)}%</b> win rate
            </span>
          )}
        </div>
      </div>
      {peak > 0 && last > 0 && (
        <ChartSlider
          className="won-plot"
          index={index}
          last={last}
          onScrub={setCursor}
          label="Cumulative won value"
          description={points
            .map((p) => p.range + " · " + p.amount)
            .join(" versus ")}
        >
          {[0, 1, 2, 3].map((n) => (
            <div
              key={n}
              className="won-grid"
              style={{ top: y(n * step) + "%" }}
            >
              <span>{dollars.format(n * step)}</span>
            </div>
          ))}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={id} x1="0" y1="0" x2="0" y2="100%">
                <stop stopColor="currentColor" stopOpacity=".14" />
                <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
              </linearGradient>
            </defs>
            <path
              d={points[0].path + " L100 100 H0 Z"}
              fill={"url(#" + id + ")"}
            />
            {points[1] && (
              <path
                d={points[1].path}
                fill="none"
                stroke="var(--comparison)"
                strokeWidth="2"
                strokeDasharray="5 5"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            )}
            <path
              d={points[0].path}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {cursor !== undefined && (
            <span className="won-cursor" style={{ left: x(index) + "%" }} />
          )}
          {points.map((p) => (
            <span
              key={String(p.prior)}
              className="metric-point"
              data-prior={p.prior}
              style={{ left: x(index) + "%", top: p.top }}
            />
          ))}
          {[
            ...new Set(
              Array.from({ length: 5 }, (_, i) => Math.round((i * last) / 4))
            ),
          ].map((n, i) => (
            <span
              key={n}
              className="won-tick"
              data-minor={i % 2 === 1 && n !== last}
              style={{ left: x(n) + "%" }}
            >
              {(period === "Year" ? month : tick).format(
                Date.parse(current.points[n].day)
              )}
            </span>
          ))}
        </ChartSlider>
      )}
      <div className="won-legend">
        {points.map((p) => (
          <span key={String(p.prior)} data-prior={p.prior}>
            {p.range} <b>{p.amount}</b>
          </span>
        ))}
      </div>
    </>
  )
}
