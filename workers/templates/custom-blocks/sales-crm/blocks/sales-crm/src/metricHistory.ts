import { followUpGroup, isOpen, type Deal } from "./model"

export type Metrics = { pipeline: number; attention: number; won: number }
export type Reading = Metrics & { time: number }
export type Snapshot = { time: number; rows: Map<string, Metrics> }

export function contribution(
  deal: Pick<Deal, "stage" | "followUp" | "amount">,
  hasNextStep: boolean,
  day: string
): Metrics {
  const amount = deal.amount ?? 0
  const open = isOpen(deal)
  return {
    pipeline: open ? amount : 0,
    attention:
      open && followUpGroup(deal.followUp, hasNextStep, day) !== "Upcoming"
        ? 1
        : 0,
    won: deal.stage === "Won" ? amount : 0,
  }
}

// Keep only the numeric contributions. Current permissions and filters decide
// which deals contribute to every point, including earlier ones.
export function snapshot(
  deals: (Deal & { id: string })[],
  today: string,
  time: number
): Snapshot {
  const rows = new Map<string, Metrics>()
  for (const deal of deals) {
    rows.set(deal.id, contribution(deal, !!deal.nextStep.trim(), today))
  }
  return { time, rows }
}

export function record(previous: Snapshot[], next: Snapshot) {
  const last = previous[previous.length - 1]
  if (
    last &&
    last.rows.size === next.rows.size &&
    [...next.rows].every(([id, value]) => {
      const before = last.rows.get(id)
      return (
        before?.pipeline === value.pipeline &&
        before.attention === value.attention &&
        before.won === value.won
      )
    })
  )
    return previous
  return [...previous.slice(-29), next]
}

export function summarize(
  { time, rows }: Snapshot,
  visible: { id: string }[]
): Reading {
  let pipeline = 0,
    attention = 0,
    won = 0
  for (const { id } of visible) {
    const row = rows.get(id)
    if (!row) continue
    pipeline += Math.round(row.pipeline * 100)
    attention += row.attention
    won += Math.round(row.won * 100)
  }
  return { time, pipeline: pipeline / 100, attention, won: won / 100 }
}
