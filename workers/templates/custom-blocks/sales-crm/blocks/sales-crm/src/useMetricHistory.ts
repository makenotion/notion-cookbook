import { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import { useQuerySubscription } from "@notionhq/custom-blocks/react"
import { useEffect, useMemo, useState } from "react"
import type { Opportunity } from "./Crm"
import { dailyReadings, readEntry } from "./dealHistory"
import { record, snapshot, summarize, type Snapshot } from "./metricHistory"

const query = NotionDataSource.fromKey("history").createQuery({
  sorts: [{ key: "captured", direction: "descending" }],
})

type HistoryOptions = {
  deals: Opportunity[]
  matching: Opportunity[]
  visible: Opportunity[]
  today: string
  owner: string
}

export function useMetricHistory({
  deals,
  matching,
  visible,
  today,
  owner,
}: HistoryOptions) {
  const result = useQuerySubscription(query, { limit: 999 })
  const entries = useMemo(() => {
    if (result.status !== "success") return []
    const rows = []
    for (const { data } of result.items) {
      const row = readEntry(data)
      if (row === null) return null
      if (row) rows.push(row)
    }
    return rows
  }, [result])
  const previous = entries ? dailyReadings(entries, matching, owner, today) : []

  // With no usable baseline, keep showing actual changes since opening.
  // The block never writes history, even if several people have it open.
  const [observations, setObservations] = useState<Snapshot[]>([])
  useEffect(() => {
    const current = snapshot(deals, today, Date.now())
    setObservations((previous) => record(previous, current))
  }, [deals, today])
  const allowed = new Set(deals.map((deal) => deal.id))
  const snapshots = entries?.filter((entry) => allowed.has(entry.id)) ?? []
  if (previous.length) {
    return {
      snapshots,
      loading: false,
      daily: true,
      previous,
      lastTime: Date.parse(today + "T12:00:00"),
    }
  }
  let notice: string | undefined
  if (
    entries === null ||
    (result.status === "error" && result.error.code !== "unmapped_data_source")
  ) {
    notice =
      "Can’t read Deal history. Check access and column mappings. Only changes since opening are available."
  } else if (result.status === "success" && result.hasMore && matching.length) {
    notice =
      "The latest 999 snapshots don’t cover all matching deals. Only changes since opening are available."
  }
  return {
    snapshots,
    loading: result.status === "loading",
    daily: false,
    notice,
    previous: visible.length
      ? observations.slice(0, -1).map((entry) => summarize(entry, visible))
      : [],
    lastTime: observations[observations.length - 1]?.time,
  }
}
