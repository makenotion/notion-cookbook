import type { NotionPageData } from "@notionhq/custom-blocks/pages"
import { text } from "./model"

export type SyncedDeal = {
  name: string
  stage: string
  amount: number | null
  owner: string
  closed: boolean
  closeDate: string
  won: boolean
  link: string | undefined
}

export function readSyncedDeal(
  data: Pick<NotionPageData, "getPropertyByKey">
): SyncedDeal | undefined {
  const name = data.getPropertyByKey("name")
  const stage = data.getPropertyByKey("stage")
  const amount = data.getPropertyByKey("amount")
  const owner = data.getPropertyByKey("owner")
  const closed = data.getPropertyByKey("closed")
  const closeDate = data.getPropertyByKey("closeDate")
  const won = data.getPropertyByKey("won")
  const link = data.getPropertyByKey("link")
  if (
    name?.type !== "title" ||
    name.restricted ||
    stage?.type !== "select" ||
    stage.restricted ||
    amount?.type !== "number" ||
    amount.restricted ||
    owner?.type !== "rich_text" ||
    owner.restricted ||
    closed?.type !== "checkbox" ||
    closed.restricted ||
    closeDate?.type !== "date" ||
    closeDate.restricted ||
    won?.type !== "checkbox" ||
    won.restricted ||
    link?.type !== "url" ||
    link.restricted
  )
    return undefined
  return {
    name: text(name.title),
    stage: stage.select?.name ?? "No stage",
    amount: amount.number,
    owner: text(owner.richText),
    closed: closed.checkbox,
    closeDate: closeDate.date?.start.slice(0, 10) ?? "",
    won: won.checkbox,
    link: salesforceDealLink(link.url),
  }
}

function salesforceDealLink(value: string | null): string | undefined {
  if (!value || !URL.canParse(value)) return undefined
  const url = new URL(value)
  return url.protocol === "https:" &&
    url.hostname.endsWith(".my.salesforce.com") &&
    !url.username &&
    !url.password
    ? url.href
    : undefined
}
