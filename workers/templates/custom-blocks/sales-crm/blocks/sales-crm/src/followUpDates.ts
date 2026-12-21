import type { Deal } from "./model"

// These are local calendar dates. Use UTC for arithmetic so DST never adds or drops a day.
const dayMs = 86_400_000

export function offsetDay(day: string, days: number) {
  return new Date(Date.parse(day) + days * dayMs).toISOString().slice(0, 10)
}

export function lateLabel(due: string, today: string) {
  const days = (Date.parse(today) - Date.parse(due)) / dayMs
  return days === 1 ? "1 day late" : days + " days late"
}

export function nextSevenDays(deals: Deal[], today: string) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = offsetDay(today, i)
    return {
      date,
      count: deals.filter((deal) => deal.followUp === date).length,
    }
  })
}
