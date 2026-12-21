import type { NotionPageData } from "@notionhq/custom-blocks/pages"
import { offsetDay } from "./followUpDates"
import {
  contribution,
  summarize,
  type Metrics,
  type Reading,
} from "./metricHistory"
import { matchesOwner, text, type Deal } from "./model"

type Entry = Pick<Deal, "stage" | "amount" | "owner" | "followUp"> & {
  id: string
  time: number
  hasNextStep: boolean
}

// Only the automation writes these rows. A relation identifies a deal even
// after a rename. All other values are copies as of the time of the edit.
export function readEntry(
  data: Pick<NotionPageData, "getPropertyByKey">
): Entry | null | undefined {
  const deal = data.getPropertyByKey("deal")
  // A deleted deal can leave an empty relation behind.
  if (deal?.type === "relation" && !deal.restricted && !deal.relation.length)
    return undefined
  const captured = data.getPropertyByKey("captured")
  const stage = data.getPropertyByKey("stage")
  const amount = data.getPropertyByKey("amount")
  const owner = data.getPropertyByKey("owner")
  const followUp = data.getPropertyByKey("followUp")
  const hasNextStep = data.getPropertyByKey("hasNextStep")
  if (
    deal?.type !== "relation" ||
    deal.restricted ||
    deal.relation.length !== 1 ||
    deal.hasMore ||
    captured?.type !== "created_time" ||
    captured.restricted ||
    !captured.createdTime ||
    stage?.type !== "title" ||
    stage.restricted ||
    amount?.type !== "number" ||
    amount.restricted ||
    owner?.type !== "people" ||
    owner.restricted ||
    followUp?.type !== "date" ||
    followUp.restricted ||
    hasNextStep?.type !== "checkbox" ||
    hasNextStep.restricted
  )
    return null
  const time = Date.parse(captured.createdTime)
  if (!Number.isFinite(time)) return null
  return {
    id: deal.relation[0].id,
    time,
    stage: text(stage.title),
    amount: amount.number,
    owner: owner.people,
    followUp: followUp.date?.start.slice(0, 10) ?? "",
    hasNextStep: hasNextStep.checkbox,
  }
}

type DealRef = { id: string; createdDay: string | undefined }

export function dailyReadings(
  entries: Entry[],
  deals: DealRef[],
  owner: string,
  today: string
): Reading[] {
  const allowed = new Set(deals.map((deal) => deal.id))
  const changes = entries
    .filter((entry) => allowed.has(entry.id))
    .sort((a, b) => a.time - b.time)
  if (!changes.length) return []
  const latest = new Map<string, Entry>()
  const readings: Reading[] = []
  let next = 0
  for (let ago = 13; ago > 0; ago--) {
    const day = offsetDay(today, -ago)
    const end = Date.parse(offsetDay(day, 1) + "T00:00:00")
    while (next < changes.length && changes[next].time < end) {
      const entry = changes[next++]
      latest.set(entry.id, entry)
    }
    // Never treat a missing baseline as $0. Require a complete run of
    // days before today, even when the oldest events fall outside the query.
    if (
      !latest.size ||
      deals.some(
        (deal) =>
          !latest.has(deal.id) && (!deal.createdDay || deal.createdDay <= day)
      )
    ) {
      readings.length = 0
      continue
    }
    const rows = new Map<string, Metrics>()
    for (const entry of latest.values()) {
      if (matchesOwner(entry.owner, owner)) {
        rows.set(entry.id, contribution(entry, entry.hasNextStep, day))
      }
    }
    readings.push(
      summarize({ time: Date.parse(day + "T12:00:00"), rows }, deals)
    )
  }
  return readings
}
