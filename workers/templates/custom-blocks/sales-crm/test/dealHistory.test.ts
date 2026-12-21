import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { dailyReadings, readEntry } from "../blocks/sales-crm/src/dealHistory"
import { localDay } from "../blocks/sales-crm/src/model"

const today = "2026-12-18"
const ada = { object: "user", id: "ada-lovelace" } as const
const grace = { object: "user", id: "grace-hopper" } as const
const deal = { id: "alpha", createdDay: "2026-11-01" }
const entry = {
  id: deal.id,
  stage: "Lead",
  amount: 32000,
  owner: [ada],
  followUp: "2026-12-16",
  hasNextStep: true,
  time: new Date(2026, 11, 15, 9).getTime(),
}

test("replay the last edit of each local day, even out of order, and leave today to live deals", () => {
  const moved = {
    ...entry,
    amount: 26000.45,
    owner: [grace],
    time: new Date(2026, 11, 15, 17).getTime(),
  }
  const won = {
    ...moved,
    stage: "Won",
    time: new Date(2026, 11, 17, 0).getTime(),
  }
  const reopened = { ...entry, time: new Date(2026, 11, 18, 9).getTime() }
  const changes = [won, moved, reopened, entry, { ...entry, id: "hidden" }]
  const rows = dailyReadings(changes, [deal], "", today)
  assert.deepEqual(
    rows.map((row) => [
      localDay(new Date(row.time)),
      row.pipeline,
      row.attention,
      row.won,
    ]),
    [
      ["2026-12-15", 26000.45, 0, 0],
      ["2026-12-16", 26000.45, 1, 0],
      ["2026-12-17", 0, 0, 26000.45],
    ]
  )
  assert.equal(dailyReadings(changes, [deal], ada.id, today)[0].pipeline, 0)
  assert.equal(
    dailyReadings(changes, [deal], grace.id, today)[0].pipeline,
    26000.45
  )
  assert.deepEqual(dailyReadings(changes, [], "", today), [])
})

test("require a baseline for each existing deal and ignore deals before creation", () => {
  const other = { id: "beta", createdDay: "2026-12-17" }
  assert.deepEqual(dailyReadings([entry], [deal, other], "", today), [])
  const records = [
    entry,
    {
      ...entry,
      id: other.id,
      owner: [],
      time: new Date(2026, 11, 17, 10).getTime(),
    },
  ]
  const deals = [deal, other]
  assert.deepEqual(
    dailyReadings(records, deals, "", today).map((r) => r.pipeline),
    [32000, 32000, 64000]
  )
  assert.deepEqual(
    dailyReadings(records, deals, "unassigned", today).map((r) => r.pipeline),
    [0, 0, 32000]
  )
  const older = { ...other, createdDay: "2026-12-16" }
  assert.equal(dailyReadings(records, [deal, older], "", today).length, 1)
})

test("a baseline older than the window still contributes and an absent next step needs attention", () => {
  const old = {
    ...entry,
    time: new Date(2026, 9, 1).getTime(),
    hasNextStep: false,
    amount: null,
  }
  const rows = dailyReadings([old], [deal], "", today)
  assert.equal(rows.length, 13)
  assert.ok(rows.every((row) => row.pipeline === 0 && row.attention === 1))
})

test("history reads one linked deal and rejects restricted or ambiguous values", () => {
  const properties: Record<string, unknown> = {
    deal: { type: "relation", relation: [{ id: deal.id }] },
    stage: { type: "title", title: [{ plainText: "Lead" }] },
    captured: {
      type: "created_time",
      createdTime: new Date(entry.time).toISOString(),
    },
    amount: { type: "number", number: entry.amount },
    owner: { type: "people", people: entry.owner },
    followUp: { type: "date", date: { start: entry.followUp } },
    hasNextStep: { type: "checkbox", checkbox: true },
  }
  const read = () =>
    readEntry({ getPropertyByKey: (key) => properties[key] } as Parameters<
      typeof readEntry
    >[0])
  assert.deepEqual(read(), entry)
  properties.amount = { type: "number", restricted: true, number: null }
  assert.equal(read(), null)
  properties.amount = { type: "number", number: 0 }
  properties.deal = {
    type: "relation",
    relation: [{ id: deal.id }, { id: "other" }],
  }
  assert.equal(read(), null)
  properties.deal = { type: "relation", relation: [] }
  assert.equal(read(), undefined)
})

test("the shell fixtures link every deal and reproduce two weeks of changes", () => {
  function sample(name: string) {
    return JSON.parse(
      readFileSync(
        new URL("../data/worker_" + name + ".json", import.meta.url),
        "utf8"
      )
    )
  }
  const deals = sample("deals").rows.map(
    (row: { id: string; created: string }) => ({
      id: row.id,
      createdDay: localDay(new Date(row.created)),
    })
  )
  const history = sample("history")
  assert.equal(history.schema.deal.targetFile, "worker_deals.json")
  const events = history.rows.map(
    (row: {
      deal: { id: string }[]
      captured: string
      owner: { id: string }[]
      followUp?: string
      stage: string
      amount: number
      hasNextStep: boolean
    }) => ({
      id: row.deal[0].id,
      time: Date.parse(row.captured),
      stage: row.stage,
      owner: row.owner.map((person) => ({ object: "user", id: person.id })),
      followUp: row.followUp ?? "",
      amount: row.amount,
      hasNextStep: row.hasNextStep,
    })
  )
  assert.deepEqual(
    new Set(events.map((row: { id: string }) => row.id)),
    new Set(deals.map((deal: { id: string }) => deal.id))
  )
  // Keep the 13-day sample window aligned with the local day of the fixture.
  const end = localDay(new Date(today + "T10:16:00Z"))
  const rows = dailyReadings(events, deals, "", end)
  assert.equal(rows.length, 13)
  assert.equal(rows[0].pipeline, 281600)
  assert.equal(rows[0].won, 760500)
  assert.equal(rows[12].pipeline, 265900)
  assert.equal(rows[12].won, 840800)
})
