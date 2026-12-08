import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import type { NotionRichTextItem } from "@notionhq/custom-blocks"
import {
  NotionDataSource,
  type DataSourceQueryItem,
  type DataSourceState,
} from "@notionhq/custom-blocks/data-sources"
import {
  createPage,
  type NotionPage,
  type NotionPageData,
  type NotionPagePropertyValue,
  type NotionPagePropertyWrite,
} from "@notionhq/custom-blocks/pages"
import { useQuerySubscription } from "@notionhq/custom-blocks/react"
import {
  ItemSync,
  type ItemPatch,
  type SyncHost,
  type SyncRow,
} from "./itemSync"
import type { BoardItem, WhiteboardStore, SaveState } from "./model"
import {
  autoLabel,
  encodePoints,
  isItemColor,
  isItemType,
  parsePoints,
} from "./model"
import { sourceSetupIssues } from "./schema"

const DATA_SOURCE_KEY = "items"
/** Notion rich text segments cap at 2000 chars; stay under it. */
const TEXT_CHUNK = 1900
const ITEMS_SOURCE = NotionDataSource.fromKey(DATA_SOURCE_KEY)
const ITEMS_QUERY = ITEMS_SOURCE.createQuery()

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

function richTextContent(property: NotionPagePropertyValue | null): string {
  if (property?.type === "rich_text" && !property.restricted) {
    return property.richText.map(readTextSegment).join("")
  }
  if (property?.type === "title" && !property.restricted) {
    return property.title.map(readTextSegment).join("")
  }
  return ""
}

function numberValue(
  row: NotionPageData,
  key: string,
  fallback: number
): number {
  const property = row.getPropertyByKey(key)
  return property?.type === "number" &&
    typeof property.number === "number" &&
    Number.isFinite(property.number)
    ? property.number
    : fallback
}

function rowToItem({ page, data: row }: DataSourceQueryItem): BoardItem | null {
  const typeProperty = row.getPropertyByKey("type")
  const type =
    typeProperty?.type === "select" ? typeProperty.select?.name : undefined
  if (!isItemType(type)) return null
  const colorProperty = row.getPropertyByKey("color")
  const colorValue =
    colorProperty?.type === "select" ? colorProperty.select?.name : undefined
  return {
    id: page.target.pageId,
    type,
    title: richTextContent(row.getPropertyByKey("title")),
    color: isItemColor(colorValue)
      ? colorValue
      : type === "sticky"
        ? "yellow"
        : "gray",
    x: numberValue(row, "x", 0),
    y: numberValue(row, "y", 0),
    width: numberValue(row, "width", type === "sticky" ? 160 : 0),
    height: numberValue(row, "height", type === "sticky" ? 160 : 0),
    points: parsePoints(richTextContent(row.getPropertyByKey("points"))),
    strokeWidth: numberValue(row, "strokeWidth", 2),
    z: numberValue(row, "z", 0),
  }
}

function chunkedText(content: string): NotionRichTextItem[] {
  if (content.length === 0) return []
  const out: NotionRichTextItem[] = []
  for (let i = 0; i < content.length; i += TEXT_CHUNK) {
    out.push({
      type: "text",
      text: { content: content.slice(i, i + TEXT_CHUNK) },
    })
  }
  return out
}

/** Build write values keyed by semantic key from a partial item. */
function patchToProperties(
  patch: ItemPatch
): Record<string, NotionPagePropertyWrite> {
  const props: Record<string, NotionPagePropertyWrite> = {}
  if (patch.title !== undefined) {
    props.title = { type: "title", title: chunkedText(patch.title) }
  }
  if (patch.type !== undefined) {
    props.type = { type: "select", select: { name: patch.type } }
  }
  if (patch.color !== undefined) {
    props.color = { type: "select", select: { name: patch.color } }
  }
  for (const key of [
    "x",
    "y",
    "width",
    "height",
    "strokeWidth",
    "z",
  ] as const) {
    const value = patch[key]
    if (value !== undefined) {
      props[key] = { type: "number", number: Math.round(value) }
    }
  }
  if (patch.points !== undefined) {
    props.points = {
      type: "rich_text",
      richText: chunkedText(encodePoints(patch.points)),
    }
  }
  return props
}

const NOTION_HOST: SyncHost<NotionPage> = {
  create: async (item) => {
    const result = await createPage({
      parent: ITEMS_SOURCE,
      properties: patchToProperties(item),
    })
    if (result.status === "success") {
      return { ok: true, pageId: result.page.target.pageId, page: result.page }
    }
    console.warn("whiteboard: create failed", result.error)
    return { ok: false }
  },
  update: async (page, patch) => {
    const result = await page.updateByKey({
      properties: patchToProperties(patch),
    })
    if (result.status !== "success") {
      console.warn("whiteboard: update failed", result.error)
    }
    return result.status === "success"
  },
  archive: async (page) => {
    const result = await page.archive()
    // A row already gone (deleted twice, or removed in Notion) is fine.
    if (result.status !== "success") {
      console.warn("whiteboard: delete failed", result.error)
    }
    return result.status === "success"
  },
}

/**
 * Notion-backed whiteboard store. ItemSync keeps one entry per item, so live
 * rows, write results, and local edits can arrive in any order without
 * showing an item twice. Writes are debounced (~500ms). Failed writes revert
 * quietly; a small inline wisp shows save status.
 */
export function useNotionStore(): WhiteboardStore {
  const result = useQuerySubscription(ITEMS_QUERY, { limit: 999 })
  const [metadata, setMetadata] = useState<DataSourceState>({
    status: "success",
    type: "loading",
  })
  useEffect(() => ITEMS_SOURCE.subscribe(setMetadata), [])
  const { items: rows, status: queryStatus } = result
  const hasLoadError =
    queryStatus === "error" ||
    metadata.status === "error" ||
    metadata.type === "not_bound" ||
    metadata.type === "unavailable"

  const [saveState, setSaveState] = useState<SaveState>("idle")
  const inFlight = useRef(0)
  const errorUntil = useRef(0)
  const idleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const beginWrite = useCallback(() => {
    inFlight.current += 1
    if (Date.now() >= errorUntil.current) {
      clearTimeout(idleTimer.current)
      setSaveState("saving")
    }
  }, [])

  const endWrite = useCallback((ok: boolean) => {
    inFlight.current = Math.max(0, inFlight.current - 1)
    if (!ok) {
      errorUntil.current = Date.now() + 2500
      clearTimeout(idleTimer.current)
      setSaveState("error")
      idleTimer.current = setTimeout(() => setSaveState("idle"), 2500)
      return
    }
    if (inFlight.current === 0 && Date.now() >= errorUntil.current) {
      clearTimeout(idleTimer.current)
      setSaveState("saved")
      idleTimer.current = setTimeout(() => setSaveState("idle"), 1400)
    }
  }, [])

  const [sync] = useState(
    () =>
      new ItemSync(NOTION_HOST, {
        onWriteStart: beginWrite,
        onWriteEnd: endWrite,
      })
  )
  const local = useSyncExternalStore(sync.subscribe, sync.getItems)

  useEffect(() => {
    if (queryStatus !== "success") return
    sync.applySnapshot(
      rows.flatMap((row): SyncRow<NotionPage>[] => {
        const item = rowToItem(row)
        return item ? [{ item, page: row.page }] : []
      })
    )
  }, [sync, queryStatus, rows])

  useEffect(() => {
    const idle = idleTimer
    return () => {
      sync.dispose()
      clearTimeout(idle.current)
    }
  }, [sync])

  const createItem = useCallback(
    (item: Omit<BoardItem, "id">): string =>
      sync.create({ ...item, title: item.title || autoLabel(item.type) }),
    [sync]
  )
  const updateItem = useCallback(
    (id: string, patch: ItemPatch) => sync.update(id, patch),
    [sync]
  )
  const deleteItem = useCallback((id: string) => sync.delete(id), [sync])

  return {
    items: local ?? [],
    isLoading:
      !hasLoadError &&
      (local === null ||
        queryStatus === "loading" ||
        metadata.type === "loading"),
    loadError: hasLoadError
      ? "Couldn't load the whiteboard database. Map a database to the “items” key in the block settings."
      : null,
    setupIssues: sourceSetupIssues(metadata),
    saveState,
    createItem,
    updateItem,
    deleteItem,
  }
}
