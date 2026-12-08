import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import type { NotionDate, NotionRichTextItem } from "@notionhq/custom-blocks"
import {
  NotionDataSource,
  type DataSourceQueryItem,
  type DataSourceState,
} from "@notionhq/custom-blocks/data-sources"
import { createPage } from "@notionhq/custom-blocks/pages"
import { useQuerySubscription } from "@notionhq/custom-blocks/react"
import type {
  CellKey,
  Habit,
  HabitColor,
  HabitStore,
  StoreStatus,
} from "./types"
import { cellKey, HABIT_COLORS, isHabitColor } from "./types"
import { todayYmd } from "./dates"
import { compareCreatedTime } from "./order"

const HABITS_KEY = "habits"
const LOG_KEY = "log"
const ROW_LIMIT = 999
const QUERY_OPTIONS = { limit: ROW_LIMIT }
const HABITS_SOURCE = NotionDataSource.fromKey(HABITS_KEY)
const LOG_SOURCE = NotionDataSource.fromKey(LOG_KEY)
const HABITS_QUERY = HABITS_SOURCE.createQuery()
const LOG_QUERY = LOG_SOURCE.createQuery()

/**
 * Date-only values use `YYYY-MM-DD`; datetime values use ISO 8601. Keeping the
 * first ten characters gives both forms the calendar day without timezone shifts.
 */
function parseDate(value: NotionDate | null): string | null {
  return value?.start.slice(0, 10) ?? null
}

function readTextSegment(segment: NotionRichTextItem): string {
  if (segment.plainText !== undefined) return segment.plainText
  const text = segment.text
  return typeof text === "object" &&
    text !== null &&
    "content" in text &&
    typeof text.content === "string"
    ? text.content
    : ""
}

function parseHabit({ page, data: row }: DataSourceQueryItem): Habit {
  const title = row.getPropertyByKey("name")
  const name =
    title?.type === "title" && !title.restricted
      ? title.title.map(readTextSegment).join("").trim()
      : ""
  const iconProperty = row.getPropertyByKey("icon")
  const icon =
    iconProperty?.type === "rich_text" && !iconProperty.restricted
      ? iconProperty.richText.map(readTextSegment).join("").trim()
      : ""
  const colorProperty = row.getPropertyByKey("color")
  const colorValue =
    colorProperty?.type === "select" ? colorProperty.select?.name : undefined
  // Unknown or missing color -> neutral gray, never a broken slot.
  const color = isHabitColor(colorValue) ? colorValue : "gray"
  return { id: page.target.pageId, name: name || "Untitled", icon, color }
}

type LogRow = { id: string; key: CellKey }

function parseLog({ page, data: row }: DataSourceQueryItem): LogRow | null {
  const dateProperty = row.getPropertyByKey("date")
  const date = parseDate(
    dateProperty?.type === "date" ? dateProperty.date : null
  )
  const habitProperty = row.getPropertyByKey("habitId")
  const habitId =
    habitProperty?.type === "rich_text" && !habitProperty.restricted
      ? habitProperty.richText.map(readTextSegment).join("").trim()
      : ""
  if (!date || !habitId) return null
  return { id: page.target.pageId, key: cellKey(habitId, date) }
}

function useSourceMetadata(source: NotionDataSource): DataSourceState {
  const [state, setState] = useState<DataSourceState>({
    status: "success",
    type: "loading",
  })
  useEffect(() => source.subscribe(setState), [source])
  return state
}

function hasProperties(state: DataSourceState, keys: string[]): boolean {
  return (
    state.status === "success" &&
    state.type === "available" &&
    keys.every((key) => state.getPropertyByKey(key) !== null)
  )
}

export function useNotionStore(): HabitStore {
  const habitsResult = useQuerySubscription(HABITS_QUERY, QUERY_OPTIONS)
  const logResult = useQuerySubscription(LOG_QUERY, QUERY_OPTIONS)
  const habitsMetadata = useSourceMetadata(HABITS_SOURCE)
  const logMetadata = useSourceMetadata(LOG_SOURCE)
  const habitRows = habitsResult.items
  const logRows = logResult.items
  const hasMoreLogs = logResult.hasMore

  // Optimistic overlay on top of host-delivered rows.
  // addedByKey: cellKey -> created page id ("" while the create is in flight).
  const [addedByKey, setAddedByKey] = useState<Map<CellKey, string>>(
    () => new Map()
  )
  const [removedKeys, setRemovedKeys] = useState<Set<CellKey>>(() => new Set())
  // Habits created from the block that the host may not have re-delivered yet.
  const [localHabits, setLocalHabits] = useState<Habit[]>([])
  const [lastError, setLastError] = useState<string | null>(null)
  const localHabitCount = useRef(0)

  // Duplicate rows for the same habit+day collapse to one completed cell;
  // all row ids are kept so toggling off deletes every duplicate.
  const serverLogs = useMemo(() => {
    const byKey = new Map<CellKey, string[]>()
    for (const row of logRows) {
      const log = parseLog(row)
      if (!log) continue
      const ids = byKey.get(log.key)
      if (ids) ids.push(log.id)
      else byKey.set(log.key, [log.id])
    }
    return byKey
  }, [logRows])

  // When the log query is truncated, remember where the loaded window starts
  // so streaks can cap gracefully instead of under-counting silently.
  const logWindowStart = useMemo(() => {
    if (!hasMoreLogs) return undefined
    let min: string | undefined
    for (const row of logRows) {
      const log = parseLog(row)
      if (!log) continue
      const date = log.key.slice(log.key.indexOf("|") + 1)
      if (min === undefined || date < min) min = date
    }
    return min ?? todayYmd()
  }, [hasMoreLogs, logRows])

  const habits = useMemo(() => {
    // Without sorts, Notion returns new rows first. The add control is at the
    // bottom, so show the oldest habit first. Then a new habit stays at the
    // bottom when the host returns its row.
    const fromServer = [...habitRows]
      .sort((a, b) =>
        compareCreatedTime(a.data.createdTime, b.data.createdTime)
      )
      .map(parseHabit)
    const seen = new Set(fromServer.map((h) => h.id))
    const extras = localHabits.filter((h) => !seen.has(h.id))
    return [...fromServer, ...extras]
  }, [habitRows, localHabits])

  const completed = useMemo(() => {
    const set = new Set<CellKey>(serverLogs.keys())
    for (const key of addedByKey.keys()) set.add(key)
    for (const key of removedKeys) set.delete(key)
    return set
  }, [serverLogs, addedByKey, removedKeys])

  const habitsById = useMemo(() => {
    const map = new Map<string, Habit>()
    for (const h of habits) map.set(h.id, h)
    return map
  }, [habits])

  const toggle = useCallback(
    async (habitId: string, date: string, next: boolean): Promise<boolean> => {
      const key = cellKey(habitId, date)
      if (next) {
        // Optimistically mark done.
        setAddedByKey((prev) => new Map(prev).set(key, ""))
        setRemovedKeys((prev) => {
          if (!prev.has(key)) return prev
          const copy = new Set(prev)
          copy.delete(key)
          return copy
        })
        const habitName = habitsById.get(habitId)?.name ?? "Habit"
        const result = await createPage({
          parent: LOG_SOURCE,
          properties: {
            name: {
              type: "title",
              title: [
                { type: "text", text: { content: `${habitName} — ${date}` } },
              ],
            },
            date: { type: "date", date: { start: date } },
            habitId: {
              type: "rich_text",
              richText: [{ type: "text", text: { content: habitId } }],
            },
          },
        })
        if (result.status === "success") {
          const pageId = result.page.target.pageId
          setAddedByKey((prev) => new Map(prev).set(key, pageId))
          return true
        }
        // Revert.
        setAddedByKey((prev) => {
          const copy = new Map(prev)
          copy.delete(key)
          return copy
        })
        setLastError("Couldn't save that check — it was undone.")
        return false
      }

      // Toggling off: archive every matching row (duplicates included).
      const localId = addedByKey.get(key)
      if (localId === "") {
        // The create is still in flight; ignore this tap rather than race it.
        return false
      }
      const ids = new Set<string>(serverLogs.get(key) ?? [])
      if (localId !== undefined) ids.add(localId)
      if (ids.size === 0) return false
      setRemovedKeys((prev) => new Set(prev).add(key))
      const results = await Promise.all(
        [...ids].map((id) => LOG_SOURCE.page(id).archive())
      )
      if (results.every((r) => r.status === "success")) return true
      // Revert.
      setRemovedKeys((prev) => {
        const copy = new Set(prev)
        copy.delete(key)
        return copy
      })
      setLastError("Couldn't remove that check — it was restored.")
      return false
    },
    [addedByKey, serverLogs, habitsById]
  )

  const createHabit = useCallback(
    async (name: string): Promise<boolean> => {
      // Pick the least-used color for the new habit.
      const usage = new Map<HabitColor, number>(HABIT_COLORS.map((c) => [c, 0]))
      for (const h of habits) {
        if (isHabitColor(h.color))
          usage.set(h.color, (usage.get(h.color) ?? 0) + 1)
      }
      let color: HabitColor = HABIT_COLORS[0]
      let best = Number.POSITIVE_INFINITY
      for (const c of HABIT_COLORS) {
        const n = usage.get(c) ?? 0
        if (n < best) {
          best = n
          color = c
        }
      }
      const icon = "🌱"
      // Optimistic row (non-toggleable until the real page id arrives).
      localHabitCount.current += 1
      const tempId = `pending-${localHabitCount.current}`
      setLocalHabits((prev) => [
        ...prev,
        { id: tempId, name, icon, color, pending: true },
      ])
      const result = await createPage({
        parent: HABITS_SOURCE,
        properties: {
          name: {
            type: "title",
            title: [{ type: "text", text: { content: name } }],
          },
          icon: {
            type: "rich_text",
            richText: [{ type: "text", text: { content: icon } }],
          },
          color: { type: "select", select: { name: color } },
        },
      })
      if (result.status === "success") {
        const pageId = result.page.target.pageId
        setLocalHabits((prev) =>
          prev.map((h) =>
            h.id === tempId ? { id: pageId, name, icon, color } : h
          )
        )
        return true
      }
      // Revert the optimistic row.
      setLocalHabits((prev) => prev.filter((h) => h.id !== tempId))
      setLastError("Couldn't create the habit — it was removed.")
      return false
    },
    [habits]
  )

  const clearError = useCallback(() => setLastError(null), [])

  let status: StoreStatus = "ready"
  let unboundDetail: string | undefined
  const missingBinding =
    !hasProperties(habitsMetadata, ["name", "icon", "color"]) ||
    !hasProperties(logMetadata, ["name", "date", "habitId"])
  const dataSourceError = [
    habitsResult,
    logResult,
    habitsMetadata,
    logMetadata,
  ].find((result) => result.status === "error")?.error
  if (
    habitsResult.status === "loading" ||
    logResult.status === "loading" ||
    (habitsMetadata.status === "success" &&
      habitsMetadata.type === "loading") ||
    (logMetadata.status === "success" && logMetadata.type === "loading")
  ) {
    status = "loading"
  } else if (dataSourceError || missingBinding) {
    status = "unbound"
    unboundDetail =
      dataSourceError?.message ??
      "Map the required properties in the block settings, including a text Habit ID property in Habits Log."
  }

  return useMemo(
    () => ({
      status,
      unboundDetail,
      habits,
      completed,
      logWindowStart,
      toggle,
      createHabit,
      lastError,
      clearError,
    }),
    [
      status,
      unboundDetail,
      habits,
      completed,
      logWindowStart,
      toggle,
      createHabit,
      lastError,
      clearError,
    ]
  )
}
