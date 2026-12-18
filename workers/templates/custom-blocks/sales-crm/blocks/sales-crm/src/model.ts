import type {
  NotionPersonItem,
  NotionRichTextItem,
} from "@notionhq/custom-blocks"
import type {
  NotionPageData,
  NotionPagePropertyWrites,
} from "@notionhq/custom-blocks/pages"

export const pipeline = ["Lead", "Qualified", "Proposal", "Negotiation"]
export const outcomes = ["Won", "Lost"]
export const stages = [...pipeline, ...outcomes]

export type Deal = {
  name: string
  stage: string
  amount: number | null
  owner: NotionPersonItem[]
  contact: string
  email: string
  nextStep: string
  followUp: string
}

export function newDeal(stage = pipeline[0]): Deal {
  return {
    name: "",
    stage,
    amount: null,
    owner: [],
    contact: "",
    email: "",
    nextStep: "",
    followUp: "",
  }
}

export function text(items: NotionRichTextItem[]) {
  return items
    .map((item) => {
      if (item.plainText !== undefined) return item.plainText
      const part = item.text
      return part &&
        typeof part === "object" &&
        "content" in part &&
        typeof part.content === "string"
        ? part.content
        : ""
    })
    .join("")
}

// Never turn restricted values into empty, editable fields.
export function readDeal(
  data: Pick<NotionPageData, "getPropertyByKey">
): Deal | null {
  const name = data.getPropertyByKey("name")
  const stage = data.getPropertyByKey("stage")
  const amount = data.getPropertyByKey("amount")
  const owner = data.getPropertyByKey("owner")
  const contact = data.getPropertyByKey("contact")
  const email = data.getPropertyByKey("email")
  const nextStep = data.getPropertyByKey("nextStep")
  const followUp = data.getPropertyByKey("followUp")
  if (
    name?.type !== "title" ||
    name.restricted ||
    stage?.type !== "select" ||
    stage.restricted ||
    amount?.type !== "number" ||
    amount.restricted ||
    owner?.type !== "people" ||
    owner.restricted ||
    contact?.type !== "rich_text" ||
    contact.restricted ||
    email?.type !== "email" ||
    email.restricted ||
    nextStep?.type !== "rich_text" ||
    nextStep.restricted ||
    followUp?.type !== "date" ||
    followUp.restricted
  )
    return null
  return {
    name: text(name.title),
    stage: stage.select?.name ?? "",
    amount: amount.number,
    owner: owner.people,
    contact: text(contact.richText),
    email: email.email ?? "",
    nextStep: text(nextStep.richText),
    followUp: followUp.date?.start.slice(0, 10) ?? "",
  }
}

function richText(value: string) {
  return value ? [{ type: "text", text: { content: value } }] : []
}

export function changedProperties(
  next: Deal,
  original?: Deal
): NotionPagePropertyWrites {
  const changes: NotionPagePropertyWrites = {}
  if (next.name !== original?.name)
    changes.name = { type: "title", title: richText(next.name.trim()) }
  if (next.stage !== original?.stage)
    changes.stage = { type: "select", select: { name: next.stage } }
  if (next.amount !== original?.amount)
    changes.amount = { type: "number", number: next.amount }
  if (
    !original ||
    next.owner.length !== original.owner.length ||
    next.owner.some(
      (person, i) =>
        person.id !== original.owner[i].id ||
        person.object !== original.owner[i].object
    )
  )
    changes.owner = { type: "people", people: next.owner }
  if (next.contact !== original?.contact)
    changes.contact = {
      type: "rich_text",
      richText: richText(next.contact.trim()),
    }
  if (next.email !== original?.email)
    changes.email = { type: "email", email: next.email.trim() || null }
  if (next.nextStep !== original?.nextStep)
    changes.nextStep = {
      type: "rich_text",
      richText: richText(next.nextStep.trim()),
    }
  if (next.followUp !== original?.followUp)
    changes.followUp = {
      type: "date",
      date: next.followUp ? { start: next.followUp } : null,
    }
  return changes
}

// Compare only the fields we edited against the live subscription before writing.
export function mergeEdits(
  initial: Deal,
  draft: Deal,
  current: Deal
): Deal | null {
  const local = changedProperties(draft, initial)
  const remote = changedProperties(current, initial)
  const remaining = changedProperties(draft, current)
  const merged = { ...current }
  for (const key of Object.keys(local) as (keyof Deal)[]) {
    if (key in remote && key in remaining) return null
    Object.assign(merged, { [key]: draft[key] })
  }
  return merged
}

export function localDay(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0")
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join("-")
}

export function isOpen(deal: Pick<Deal, "stage">) {
  return !outcomes.includes(deal.stage)
}

export function followUpGroup(
  due: string,
  hasNextStep: boolean,
  today: string
) {
  if (due && due < today) return "Overdue"
  if (due === today) return "Today"
  if (!due || !hasNextStep) return "Missing a next step or date"
  return "Upcoming"
}

export function followUps<T extends Deal>(deals: T[], today: string) {
  const groups: Record<string, T[]> = {
    Overdue: [],
    Today: [],
    "Missing a next step or date": [],
    Upcoming: [],
  }
  for (const deal of deals) {
    if (!isOpen(deal)) continue
    const group = followUpGroup(deal.followUp, !!deal.nextStep.trim(), today)
    groups[group].push(deal)
  }
  return groups
}

// Follow-up groups already give overdue and due-today deals priority.
// Each remaining deal gets one reason, even when several fields are empty.
export function attentionSummary(queue: ReturnType<typeof followUps>) {
  const counts = {
    overdue: queue.Overdue.length,
    today: queue.Today.length,
    unassigned: 0,
    "no date": 0,
    "no next step": 0,
  }
  for (const deal of queue["Missing a next step or date"]) {
    if (!deal.owner.length) counts.unassigned++
    else if (!deal.followUp) counts["no date"]++
    else counts["no next step"]++
  }
  const parts = Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([label, count]) => count + " " + label)
  return {
    total: Object.values(counts).reduce((sum, count) => sum + count, 0),
    caption: parts.length ? parts : ["All caught up"],
  }
}

export function byDate(a: Deal, b: Deal) {
  return (
    (a.followUp || "9999-12-31").localeCompare(b.followUp || "9999-12-31") ||
    a.name.localeCompare(b.name)
  )
}

export function matchesOwner(people: Deal["owner"], owner: string) {
  if (owner === "unassigned") return people.length === 0
  return !owner || people.some((person) => person.id === owner)
}

export function matches(deal: Deal, owner: string, search: string) {
  if (!matchesOwner(deal.owner, owner)) return false
  const term = search.trim().toLowerCase()
  return [deal.name, deal.contact, deal.email, deal.nextStep].some((field) =>
    field.toLowerCase().includes(term)
  )
}

export function total(deals: Deal[]) {
  return (
    deals.reduce((sum, deal) => sum + Math.round((deal.amount ?? 0) * 100), 0) /
    100
  )
}

const stageColors = ["blue", "purple", "orange", "green"]

export type StageGroup<T extends Deal = Deal> = {
  stage: string
  tone: string
  rows: T[]
}

export function pipelineGroups<T extends Deal>(open: T[]): StageGroup<T>[] {
  const groups = pipeline.map((stage, i) => ({
    stage,
    tone: stageColors[i] ?? "gray",
    rows: open.filter((deal) => deal.stage === stage),
  }))
  const other = open.filter((deal) => !pipeline.includes(deal.stage))
  if (other.length) groups.push({ stage: "Other", tone: "gray", rows: other })
  return groups
}

export function funnelData(groups: StageGroup[], cumulative: boolean) {
  // Unmapped stages have no position in the funnel.
  const ordered = groups.filter((group) => pipeline.includes(group.stage))
  return ordered.map(({ stage, tone, rows }, i) => {
    const deals = cumulative
      ? ordered.slice(i).flatMap((group) => group.rows)
      : rows
    return { stage, tone, count: deals.length, amount: total(deals) }
  })
}
