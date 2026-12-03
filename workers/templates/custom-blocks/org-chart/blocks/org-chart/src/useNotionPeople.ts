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
      !["name", "role", "reportsTo"].every(
        (key) => metadata.getPropertyByKey(key) !== null
      )
    ) {
      return { status: "unbound" }
    }

    const people: Person[] = []
    for (const { page, data } of result.items) {
      const nameProperty = data.getPropertyByKey("name")
      const name =
        nameProperty?.type === "title" && !nameProperty.restricted
          ? nameProperty.title.map(readTextSegment).join("").trim()
          : ""
      if (name === "") continue
      const roleProperty = data.getPropertyByKey("role")
      const role =
        roleProperty?.type === "rich_text" && !roleProperty.restricted
          ? roleProperty.richText.map(readTextSegment).join("").trim()
          : ""
      const relationProperty = data.getPropertyByKey("reportsTo")
      const managerIds =
        relationProperty?.type === "relation" && !relationProperty.restricted
          ? relationProperty.relation.map((pointer) => pointer.id)
          : []
      people.push({
        id: page.target.pageId,
        name,
        role,
        managerIds,
        icon: toPersonIcon(data.icon) ?? undefined,
      })
    }
    if (people.length === 0) return { status: "empty" }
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
