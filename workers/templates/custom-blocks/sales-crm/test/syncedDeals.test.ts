import assert from "node:assert/strict"
import test from "node:test"
import type { NotionPagePropertyValue } from "@notionhq/custom-blocks/pages"
import { readSyncedDeal } from "../blocks/sales-crm/src/syncedDeals"

function properties(): Record<string, NotionPagePropertyValue> {
  return {
    name: {
      id: "title",
      type: "title",
      title: [{ plainText: "Acme renewal" }],
    },
    stage: { id: "stage", type: "select", select: { name: "Contract signed" } },
    amount: { id: "amount", type: "number", number: null },
    owner: { id: "owner", type: "rich_text", richText: [{ plainText: "Ada" }] },
    closed: { id: "closed", type: "checkbox", checkbox: true },
    closeDate: { id: "date", type: "date", date: { start: "2026-12-22" } },
    won: { id: "won", type: "checkbox", checkbox: true },
    link: {
      id: "link",
      type: "url",
      url: "https://acme.my.salesforce.com/006example",
    },
  }
}

test("preserves Salesforce stages, closed flags and unknown amounts", () => {
  const fields = properties()
  assert.deepEqual(
    readSyncedDeal({ getPropertyByKey: (key) => fields[key] ?? null }),
    {
      name: "Acme renewal",
      stage: "Contract signed",
      amount: null,
      owner: "Ada",
      closed: true,
      closeDate: "2026-12-22",
      won: true,
      link: "https://acme.my.salesforce.com/006example",
    }
  )
})

test("omits restricted deals and untrusted opportunity links", () => {
  const fields = properties()
  fields.amount = {
    id: "amount",
    type: "number",
    restricted: true,
    number: null,
  }
  assert.equal(
    readSyncedDeal({ getPropertyByKey: (key) => fields[key] ?? null }),
    undefined
  )
  fields.amount = { id: "amount", type: "number", number: 100 }
  fields.link = {
    id: "link",
    type: "url",
    url: "https://acme.my.salesforce.com.example.org/006example",
  }
  assert.equal(
    readSyncedDeal({ getPropertyByKey: (key) => fields[key] ?? null })?.link,
    undefined
  )
})
