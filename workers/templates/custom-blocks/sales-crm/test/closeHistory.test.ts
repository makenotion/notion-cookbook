import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import {
  closedRows,
  compareClosed,
  periodDates,
  periods,
} from "../blocks/sales-crm/src/closeHistory"
import { localDay } from "../blocks/sales-crm/src/model"

const won = { id: "a", stage: "Won", amount: 99 }
const lost = { id: "b", stage: "Lost", amount: 41 }
const snapshot = (stage: string, day: number, id = "a") => ({
  id,
  stage,
  time: new Date(2026, 11, day, 9).getTime(),
})

test("date the last actual close, ignore repeated edits, and sort recent outcomes first", () => {
  const rows = closedRows(
    [won, lost],
    [
      snapshot("Won", 16),
      snapshot("Proposal", 1),
      snapshot("Lost", 14, "b"),
      snapshot("Won", 2),
      snapshot("Negotiation", 12, "b"),
      snapshot("Proposal", 8),
      snapshot("Won", 10),
      snapshot("Won", 17, "other"),
    ],
    new Map()
  )
  assert.deepEqual(rows, [
    { deal: lost, day: "2026-12-14" },
    { deal: won, day: "2026-12-10" },
  ])
})

test("do not date a closed baseline or a stale outcome from another stage", () => {
  const events = [
    snapshot("Won", 3),
    snapshot("Won", 5),
    snapshot("Lead", 7, "b"),
    snapshot("Won", 8, "b"),
  ]
  const rows = closedRows(
    [{ ...won, createdDay: "2026-12-01" }, lost],
    events,
    new Map()
  )
  assert.deepEqual(
    rows.map((r) => r.day),
    [undefined, undefined]
  )
  assert.equal(
    closedRows([{ ...won, createdDay: "2026-12-03" }], events, new Map())[0]
      .day,
    "2026-12-03"
  )
  const saved = new Map([["b", { stage: "Lost", day: "2026-12-18" }]])
  assert.equal(closedRows([lost], events, saved)[0].day, "2026-12-18")
  assert.equal(
    closedRows([{ ...lost, stage: "Won" }], events, saved)[0].day,
    "2026-12-08"
  )
})

test("match calendar periods through today, across New Year, leap days and short months", () => {
  const week = periodDates("2027-01-01", "Week")
  assert.equal(week.length, 5)
  assert.deepEqual(week[0], { day: "2026-12-28", prior: "2026-12-21" })
  assert.deepEqual(week.at(-1), { day: "2027-01-01", prior: "2026-12-25" })
  assert.equal(periodDates("2026-12-14", "Week").length, 1)
  assert.equal(periodDates("2024-03-31", "Month").at(-1)?.prior, "2024-02-29")
  assert.equal(periodDates("2026-02-28", "Month").at(-1)?.prior, "2026-01-31")
  assert.equal(periodDates("2027-01-12", "Quarter")[0].prior, "2026-10-01")
  assert.equal(periodDates("2026-12-18", "Quarter").at(-1)?.prior, "2026-09-18")
  assert.deepEqual(periodDates("2024-02-29", "Year"), [
    { day: "2024-01-31", prior: "2023-01-31" },
    { day: "2024-02-29", prior: "2023-02-28" },
  ])
})

test("compare only closed deals in range, rolling up cents and counting losses separately", () => {
  const rows = [
    { deal: { ...won, amount: 0.2 }, day: "2026-12-16" },
    { deal: { ...won, amount: 0.1 }, day: "2026-12-14" },
    { deal: lost, day: "2026-12-14" },
    { deal: won, day: "2026-12-17" },
    { deal: won, day: "2026-12-07" },
    { deal: won, day: "2026-12-10" },
    { deal: lost },
  ]
  const report = compareClosed(rows, "2026-12-16", "Week", "2026-12-07")
  assert.equal(report.missing, 1)
  assert.equal(report.current.won, 2)
  assert.equal(report.current.lost, 1)
  assert.deepEqual(
    report.current.points.map((p) => p.value),
    [0.1, 0.1, 0.3]
  )
  assert.equal(report.previous?.value, 99)
  assert.equal(report.previous?.won, 1)
})

test("separate missing coverage from zero wins and truncate the current series to known dates", () => {
  const rows = [{ deal: lost, day: "2026-12-17" }]
  const partial = compareClosed(rows, "2026-12-18", "Month", "2026-12-17")
  assert.equal(partial.previous, undefined)
  assert.equal(partial.current.from, "2026-12-17")
  assert.deepEqual(
    partial.current.points.map((p) => p.value),
    [0, 0]
  )
  const complete = compareClosed(rows, "2026-12-18", "Month", "2026-11-01")
  assert.equal(complete.previous?.value, 0)
  assert.equal(complete.current.lost, 1)
})

test("the local sample has real stage transitions for all four comparisons", () => {
  function load(name: string) {
    return JSON.parse(
      readFileSync(
        new URL("../data/worker_" + name + ".json", import.meta.url),
        "utf8"
      )
    ).rows
  }
  const deals = load("deals").filter(
    ({ stage }: { stage: string }) => stage === "Won" || stage === "Lost"
  )
  const events = load("history").map(
    (row: { deal: { id: string }[]; captured: string; stage: string }) => ({
      id: row.deal[0].id,
      stage: row.stage,
      // Keep the fixture calendar fixed even on machines across the date line.
      time: Date.parse(row.captured.slice(0, 10) + "T10:16:00"),
    })
  )
  const rows = closedRows(deals, events, new Map())
  const earliest = localDay(
    new Date(Math.min(...events.map((e: { time: number }) => e.time)))
  )
  assert.equal(rows.length, 44)
  assert.ok(rows.every((row) => row.day))
  assert.deepEqual(
    periods.map((period) => {
      const { current, previous } = compareClosed(
        rows,
        "2026-12-18",
        period,
        earliest
      )
      return [period, current.value, previous?.value]
    }),
    [
      ["Week", 49600, 46500],
      ["Month", 123900, 90600],
      ["Quarter", 290800, 121100],
      ["Year", 564000, 292600],
    ]
  )
})
