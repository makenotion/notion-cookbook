import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import {
  lateLabel,
  nextSevenDays,
  offsetDay,
} from "../blocks/sales-crm/src/followUpDates"
import {
  record,
  snapshot,
  summarize,
} from "../blocks/sales-crm/src/metricHistory"
import {
  attentionSummary,
  byDate,
  changedProperties,
  followUps,
  funnelData,
  pipelineGroups,
  isOpen,
  localDay,
  matches,
  mergeEdits,
  newDeal,
  readDeal,
  stages,
  total,
  type Deal,
} from "../blocks/sales-crm/src/model"

const today = "2026-12-18"
const ada = { object: "user", id: "ada-lovelace" } as const
const grace = { object: "user", id: "grace-hopper" } as const
const deal: Deal = {
  ...newDeal(),
  name: "Fieldwork",
  contact: "Elena Chen",
  email: "elena@fieldwork.example",
  owner: [ada],
  amount: 36000,
  followUp: today,
  nextStep: "Plan the pilot",
}

test("the local sample covers every stage and balances the open and won totals", () => {
  const sample = JSON.parse(
    readFileSync(new URL("../data/worker_deals.json", import.meta.url), "utf8")
  )
  assert.deepEqual(
    Object.keys(sample.schema)
      .filter((key) => key !== "created")
      .sort(),
    Object.keys(newDeal()).sort()
  )
  assert.deepEqual(
    sample.schema.stage.options.map((option: { name: string }) => option.name),
    stages
  )
  const rows: Deal[] = sample.rows.map((row: Partial<Deal>) => ({
    ...newDeal(),
    ...row,
  }))
  const open = rows.filter(isOpen)
  assert.equal(open.length, 10)
  assert.equal(total(open), 250100)
  assert.equal(total(rows.filter((row) => row.stage === "Won")), 856600)
  const lanes = pipelineGroups(open)
  assert.deepEqual(
    funnelData(lanes, true).map(({ stage, count, amount }) => [
      stage,
      count,
      amount,
    ]),
    [
      ["Lead", 10, 250100],
      ["Qualified", 7, 210100],
      ["Proposal", 4, 133600],
      ["Negotiation", 2, 70000],
    ]
  )
  assert.deepEqual(
    funnelData(lanes, false).map(({ count, amount }) => [count, amount]),
    [
      [3, 40000],
      [3, 76500],
      [2, 63600],
      [2, 70000],
    ]
  )
  const groups = followUps(rows, today)
  assert.equal(groups.Overdue.length, 2)
  assert.equal(groups.Today.length, 2)
  assert.deepEqual(attentionSummary(groups), {
    total: 5,
    caption: ["2 overdue", "2 today", "1 unassigned"],
  })
})

test("schedule each open deal once, prioritizing due dates even with missing next steps", () => {
  const overdue = { ...deal, followUp: "2026-12-17", nextStep: "" }
  const upcoming = { ...deal, followUp: "2026-12-20" }
  const missingDate = { ...deal, followUp: "" }
  const missingStep = { ...upcoming, nextStep: "  " }
  const queue = followUps(
    [
      missingDate,
      deal,
      overdue,
      missingStep,
      upcoming,
      { ...deal, stage: "Won" },
      { ...deal, stage: "Lost" },
    ].sort(byDate),
    today
  )
  assert.deepEqual(queue, {
    Overdue: [overdue],
    Today: [deal],
    "Missing a next step or date": [missingStep, missingDate],
    Upcoming: [upcoming],
  })
  assert.equal(localDay(new Date(2027, 0, 1, 0, 1)), "2027-01-01")
})

test("each deal contributes one reason to the attention total, even when fields overlap", () => {
  const unassigned = { ...deal, owner: [], nextStep: "" }
  const rows = [
    { ...unassigned, followUp: "2026-12-17" },
    unassigned,
    { ...unassigned, followUp: "" },
    { ...deal, followUp: "", nextStep: "" },
    { ...deal, nextStep: "", followUp: "2026-12-20" },
    { ...deal, stage: "Lost" },
    { ...deal, followUp: "2026-12-20" },
  ]
  const summary = attentionSummary(followUps(rows, today))
  assert.deepEqual(summary, {
    total: 5,
    caption: [
      "1 overdue",
      "1 today",
      "1 unassigned",
      "1 no date",
      "1 no next step",
    ],
  })
  const items = rows.map((row, i) => ({ ...row, id: String(i) }))
  assert.equal(
    summary.total,
    summarize(snapshot(items, today, 1), items).attention
  )
  assert.deepEqual(attentionSummary(followUps([], today)), {
    total: 0,
    caption: ["All caught up"],
  })
})

test("search by contact, next step, or account within the owner's deals", () => {
  const shared = { ...deal, owner: [ada, grace] }
  for (const query of [" FIELDWORK ", "Elena", "@fieldwork.example", "pilot"]) {
    assert.ok(matches(shared, grace.id, query))
  }
  assert.ok(!matches(deal, grace.id, ""))
  assert.ok(!matches(deal, "unassigned", ""))
  assert.ok(matches({ ...deal, owner: [] }, "unassigned", ""))
  assert.ok(!matches(shared, "", "unrelated"))
})

test("only write edited fields, including explicit clears and zero amounts", () => {
  assert.deepEqual(
    changedProperties({ ...deal, owner: [{ ...ada }] }, deal),
    {}
  )
  assert.deepEqual(changedProperties({ ...deal, stage: "Won" }, deal), {
    stage: { type: "select", select: { name: "Won" } },
  })
  assert.deepEqual(
    changedProperties(
      { ...deal, owner: [], followUp: "", nextStep: " ", email: "", amount: 0 },
      deal
    ),
    {
      owner: { type: "people", people: [] },
      followUp: { type: "date", date: null },
      nextStep: { type: "rich_text", richText: [] },
      email: { type: "email", email: null },
      amount: { type: "number", number: 0 },
    }
  )
  assert.equal(
    total([{ ...deal, amount: 0.1 }, { ...deal, amount: 0.2 }, newDeal()]),
    0.3
  )
})

test("merge independent teammate changes, accept identical edits, and flag conflicts", () => {
  const current = { ...deal, stage: "Proposal", owner: [grace] }
  const next = { ...deal, amount: 40000 }
  const merged = mergeEdits(deal, next, current)
  assert.deepEqual(merged, { ...current, amount: 40000 })
  assert.deepEqual(changedProperties(merged!, current), {
    amount: { type: "number", number: 40000 },
  })
  assert.deepEqual(
    mergeEdits(deal, { ...deal, owner: [grace] }, current),
    current
  )
  assert.equal(mergeEdits(deal, { ...deal, owner: [] }, current), null)
  assert.equal(mergeEdits(deal, { ...deal, stage: "Lost" }, current), null)
})

test("round trip a new deal and skip rows with unavailable or mismapped properties", () => {
  const fields: Record<string, unknown> = changedProperties(deal)
  const read = () =>
    readDeal({ getPropertyByKey: (key) => fields[key] } as Parameters<
      typeof readDeal
    >[0])
  assert.deepEqual(read(), deal)
  fields.contact = {
    type: "rich_text",
    richText: [
      { plainText: "Elena " },
      { type: "text", text: { content: "Chen" } },
    ],
  }
  assert.deepEqual(read(), deal)
  fields.amount = { type: "number", restricted: true }
  assert.equal(read(), null)
  fields.amount = { type: "email", email: null }
  assert.equal(read(), null)
  delete fields.amount
  assert.equal(read(), null)
})

test("the funnel keeps empty stages and excludes unmapped deals without hiding them on the board", () => {
  const groups = pipelineGroups([
    { ...deal, stage: "Proposal", amount: null },
    { ...deal, stage: "" },
  ])
  assert.equal(groups.at(-1)?.stage, "Other")
  assert.equal(groups.at(-1)?.rows.length, 1)
  assert.deepEqual(
    funnelData(groups, true).map(({ count, amount }) => [count, amount]),
    [
      [1, 0],
      [1, 0],
      [1, 0],
      [0, 0],
    ]
  )
  assert.deepEqual(
    funnelData(groups, false).map((point) => point.count),
    [0, 0, 1, 0]
  )
  assert.ok(
    funnelData(pipelineGroups([]), true).every(
      (point) => point.count === 0 && point.amount === 0
    )
  )
})

test("the schedule includes today and six more dates even across a year boundary", () => {
  const start = "2026-12-30"
  const open = [-1, 0, 0, 1, 6, 7].map((days) => ({
    ...deal,
    followUp: offsetDay(start, days),
  }))
  const days = nextSevenDays(
    [...open, newDeal(), { ...deal, followUp: "2027-01-01", nextStep: "" }],
    start
  )
  assert.deepEqual(
    days.map((day) => day.count),
    [2, 1, 1, 0, 0, 0, 1]
  )
  assert.equal(days[6].date, "2027-01-05")
  assert.equal(lateLabel("2026-12-31", "2027-01-01"), "1 day late")
  assert.equal(lateLabel("2026-03-07", "2026-03-09"), "2 days late")
  assert.equal(offsetDay("2028-02-28", 1), "2028-02-29")
})

test("rescheduling changes only the date and updates the overdue deal value", () => {
  const late = { ...deal, followUp: "2026-12-15" }
  const updated = { ...late, followUp: offsetDay(today, 1) }
  assert.deepEqual(changedProperties(updated, late), {
    followUp: { type: "date", date: { start: "2026-12-19" } },
  })
  assert.equal(total(followUps([late], today).Overdue), 36000)
  assert.equal(total(followUps([updated], today).Overdue), 0)
  assert.deepEqual(followUps([updated], today).Upcoming, [updated])
})

test("the cards use the same visible deals for every point and honor follow-up and stage changes", () => {
  const first = { ...deal, id: "one" }
  const second = { ...deal, id: "two", amount: 110.25, stage: "Won" }
  const start = snapshot([first, second], today, 1)
  assert.deepEqual(summarize(start, [first, second]), {
    time: 1,
    pipeline: 36000,
    attention: 1,
    won: 110.25,
  })
  assert.deepEqual(summarize(start, [first]), {
    time: 1,
    pipeline: 36000,
    attention: 1,
    won: 0,
  })
  const rescheduled = snapshot(
    [{ ...first, followUp: offsetDay(today, 1) }],
    today,
    2
  )
  assert.equal(summarize(rescheduled, [first]).attention, 0)
  const closed = snapshot([{ ...first, stage: "Won" }], today, 3)
  assert.deepEqual(summarize(closed, [first]), {
    time: 3,
    pipeline: 0,
    attention: 0,
    won: 36000,
  })
  assert.deepEqual(summarize(closed, []), {
    time: 3,
    pipeline: 0,
    attention: 0,
    won: 0,
  })
})

test("session charts ignore unrelated edits and keep only the last 30 observations", () => {
  const row = { ...deal, id: "one", amount: null }
  let history = [snapshot([row], today, 0)]
  const renamed = snapshot([{ ...row, name: "Updated" }], today, 1)
  assert.equal(record(history, renamed), history)
  for (let i = 1; i <= 32; i++) {
    history = record(history, snapshot([{ ...row, amount: i }], today, i))
  }
  assert.equal(history.length, 30)
  assert.equal(history[0].time, 3)
  assert.equal(summarize(history[29], [row]).pipeline, 32)
})
