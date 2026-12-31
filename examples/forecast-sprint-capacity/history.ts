import { validate } from "./forecast.ts"

// Only the fields we read from a dataSources.query response.
type Batch = {
  has_more: boolean
  next_cursor: string | null
  request_status?: { type: string }
  results: Array<{ object: string; properties?: Record<string, unknown> }>
}

export const field = "Points shipped"

export function snapshot(batch: Batch) {
  if (
    batch.has_more ||
    batch.next_cursor !== null ||
    batch.request_status?.type === "incomplete"
  ) {
    throw new Error("Narrow the source to one complete page of sprint history.")
  }

  const shipped = batch.results.map((row) => {
    const value = row.properties?.[field]
    if (
      row.object !== "page" ||
      !value ||
      typeof value !== "object" ||
      !("type" in value) ||
      value.type !== "number" ||
      !("number" in value) ||
      typeof value.number !== "number"
    ) {
      throw new Error("Each completed sprint needs a Points shipped number.")
    }
    return value.number
  })

  // Query order can vary. Retain repeated totals and zero-point sprints.
  shipped.sort((a, b) => a - b)
  return validate({ shipped, target: 60, sprints: 3 })
}
