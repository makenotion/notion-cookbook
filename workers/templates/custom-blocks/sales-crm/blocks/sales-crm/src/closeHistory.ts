import { offsetDay } from "./followUpDates"
import { localDay, type Deal } from "./model"

export const periods = ["Week", "Month", "Quarter", "Year"] as const
export type Period = (typeof periods)[number]
type StageChange = { id: string; stage: string; time: number }
export type Close = { day: string; stage: string }
type ClosedDeal = Pick<Deal, "stage" | "amount"> & {
  id: string
  createdDay?: string
}

// A snapshot of an already closed deal (e.g. a baseline import) isn't evidence
// that it closed on the capture date. Only a stage change or a snapshot taken
// on the creation day can establish the close date.
export function closedRows<T extends ClosedDeal>(
  deals: T[],
  history: StageChange[],
  recent: ReadonlyMap<string, Close>
) {
  const lastChange = new Map<string, Close & { changed: boolean }>()
  for (const change of [...history].sort((a, b) => a.time - b.time)) {
    const prior = lastChange.get(change.id)
    if (prior?.stage === change.stage) continue
    lastChange.set(change.id, {
      day: localDay(new Date(change.time)),
      stage: change.stage,
      changed: !!prior,
    })
  }
  return deals
    .map((deal) => {
      const last = lastChange.get(deal.id)
      const saved = recent.get(deal.id)
      let day: string | undefined
      if (saved?.stage === deal.stage) day = saved.day
      else if (
        last?.stage === deal.stage &&
        (last.changed || last.day === deal.createdDay)
      )
        day = last.day
      return { deal, day }
    })
    .sort((a, b) => (b.day ?? "").localeCompare(a.day ?? ""))
}

function monthStart(day: string, offset: number) {
  const date = new Date(day)
  date.setUTCMonth(date.getUTCMonth() + offset, 1)
  return date.toISOString().slice(0, 10)
}

// Match Monday through the same weekday, or the same part of the previous
// calendar month, quarter or year. Never let February spill over into March.
export function periodDates(today: string, period: Period) {
  const date = new Date(today)
  if (period === "Week") {
    const fromMonday = (date.getUTCDay() + 6) % 7
    const days = Array.from({ length: fromMonday + 1 }, (_, i) =>
      offsetDay(today, i - fromMonday)
    )
    return days.map((day) => ({ day, prior: offsetDay(day, -7) }))
  }
  const size = period === "Month" ? 1 : period === "Quarter" ? 3 : 12
  const start = monthStart(today, -(date.getUTCMonth() % size))
  const dates = []
  for (let day = start; day <= today; day = offsetDay(day, 1)) {
    const next = offsetDay(day, 1)
    const monthEnd = next.endsWith("-01")
    // Report yearly progress at month ends and the current day.
    if (period === "Year" && !monthEnd && day !== today) continue
    const limit = offsetDay(monthStart(day, 1 - size), -1)
    const aligned = limit.slice(0, 8) + day.slice(8)
    dates.push({ day, prior: monthEnd || aligned > limit ? limit : aligned })
  }
  return dates
}

type DatedRow = { deal: Pick<Deal, "stage" | "amount">; day?: string }

export function compareClosed(
  rows: DatedRow[],
  today: string,
  period: Period,
  historyStart: string
) {
  const dates = periodDates(today, period)
  const start = period === "Year" ? today.slice(0, 4) + "-01-01" : dates[0].day
  const priorStart = period === "Year" ? monthStart(start, -12) : dates[0].prior
  const since = start < historyStart ? historyStart : start
  const known = rows
    .filter((row): row is DatedRow & { day: string } => !!row.day)
    .sort((a, b) => a.day.localeCompare(b.day))

  function series(from: string, through: string[]) {
    let won = 0,
      lost = 0,
      cents = 0,
      next = 0
    const points = through.map((day) => {
      while (next < known.length && known[next].day <= day) {
        const row = known[next++]
        if (row.day < from) continue
        if (row.deal.stage === "Won") {
          won++
          cents += Math.round((row.deal.amount ?? 0) * 100)
        } else lost++
      }
      return { day, value: cents / 100 }
    })
    return { from, points, won, lost, value: cents / 100 }
  }

  return {
    current: series(
      since,
      dates.map((point) => point.day).filter((day) => day >= since)
    ),
    previous:
      historyStart <= priorStart
        ? series(
            priorStart,
            dates.map((point) => point.prior)
          )
        : undefined,
    missing: rows.length - known.length,
  }
}
export type Comparison = ReturnType<typeof compareClosed>
