import type { NotionRichTextItem } from "@notionhq/custom-blocks"
import { useEffect, useMemo, useState } from "react"
import {
  NotionDataSource,
  type DataSourceState,
} from "@notionhq/custom-blocks/data-sources"
import type { NotionPageIcon } from "@notionhq/custom-blocks/pages"
import { useQuerySubscription } from "@notionhq/custom-blocks/react"
import type { OrgDataState, Person, PersonIcon } from "./types"

const PEOPLE = NotionDataSource.fromKey("people")
const PEOPLE_QUERY = PEOPLE.createQuery()

/**
 * Real data layer: reads the `people` data source and its page icons.
 */
export function useNotionPeople(): OrgDataState {
  const result = useQuerySubscription(PEOPLE_QUERY, { limit: 999 })
  const [metadata, setMetadata] = useState<DataSourceState>({
    status: "success",
    type: "loading",
  })
  useEffect(() => PEOPLE.subscribe(setMetadata), [])

  return useMemo<OrgDataState>(() => {
    if (result.status === "error" || metadata.status === "error") {
      return { status: "unbound" }
    }
    if (result.status === "loading" || metadata.type === "loading") {
      return { status: "loading" }
    }
    if (
      metadata.type !== "available" ||
      !["name", "person", "role", "reportsTo"].every(
        (key) => metadata.getPropertyByKey(key) !== null
      )
    ) {
      return { status: "unbound" }
    }

    const pageIdsByUserId = new Map<string, string>()
    const rows: (Omit<Person, "managerIds"> & { managerUserIds: string[] })[] =
      []
    for (const { page, data } of result.items) {
      const nameProperty = data.getPropertyByKey("name")
      const name =
        nameProperty?.type === "title" && !nameProperty.restricted
          ? nameProperty.title.map(readTextSegment).join("").trim()
          : ""
      if (name === "") continue
      const id = page.target.pageId
      const personProperty = data.getPropertyByKey("person")
      const user =
        personProperty?.type === "people" && !personProperty.restricted
          ? personProperty.people.find((item) => item.object === "user")
          : undefined
      if (user && !pageIdsByUserId.has(user.id)) {
        pageIdsByUserId.set(user.id, id)
      }
      const roleProperty = data.getPropertyByKey("role")
      const role =
        roleProperty?.type === "rich_text" && !roleProperty.restricted
          ? roleProperty.richText.map(readTextSegment).join("").trim()
          : ""
      const managerProperty = data.getPropertyByKey("reportsTo")
      const managerUserIds =
        managerProperty?.type === "people" && !managerProperty.restricted
          ? managerProperty.people
              .filter((item) => item.object === "user")
              .map((item) => item.id)
          : []
      rows.push({
        id,
        name,
        role,
        managerUserIds,
        icon: toPersonIcon(data.icon) ?? undefined,
      })
    }
    if (rows.length === 0) return { status: "empty" }
    const people = rows.map(({ managerUserIds, ...person }) => ({
      ...person,
      managerIds: managerUserIds.flatMap((userId) => {
        const pageId = pageIdsByUserId.get(userId)
        return pageId === undefined ? [] : [pageId]
      }),
    }))
    return { status: "ready", people }
  }, [result, metadata])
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

function toPersonIcon(icon: NotionPageIcon | null): PersonIcon | null {
  if (!icon) return null
  if (icon.type === "emoji") {
    return { type: "emoji", emoji: icon.emoji }
  }
  if (icon.type === "external") {
    return { type: "url", url: icon.external.url }
  }
  if (icon.type === "file") {
    return { type: "url", url: icon.file.url }
  }
  return null
}
