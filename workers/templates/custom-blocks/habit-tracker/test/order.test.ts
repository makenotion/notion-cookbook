import assert from "node:assert/strict"
import test from "node:test"
import { compareCreatedTime } from "../blocks/habit-tracker/src/order"

test("habits sort oldest first, so a new habit stays at the bottom", () => {
  // Notion returns unsorted rows newest first.
  const fromHost = [
    { name: "Read", createdTime: "2026-12-08T20:01:00.000Z" },
    { name: "Hydrate", createdTime: "2026-12-08T20:00:00.000Z" },
    { name: "Journal", createdTime: "2026-12-03T09:00:00.000Z" },
    { name: "Walk", createdTime: "2026-12-01T09:00:00.000Z" },
  ]
  const sorted = [...fromHost].sort((a, b) =>
    compareCreatedTime(a.createdTime, b.createdTime)
  )
  assert.deepEqual(
    sorted.map((row) => row.name),
    ["Walk", "Journal", "Hydrate", "Read"]
  )
})

test("missing or unreadable times sort first and keep host order", () => {
  const fromHost = [
    { name: "A", createdTime: null },
    { name: "B", createdTime: "not a date" },
    { name: "C", createdTime: "2026-12-01T09:00:00+00:00" },
    { name: "D", createdTime: null },
  ]
  const sorted = [...fromHost].sort((a, b) =>
    compareCreatedTime(a.createdTime, b.createdTime)
  )
  assert.deepEqual(
    sorted.map((row) => row.name),
    ["A", "B", "D", "C"]
  )
})

test("equal times keep host order", () => {
  const time = "2026-12-01T09:00:00.000Z"
  const fromHost = ["x", "y", "z"].map((name) => ({ name, createdTime: time }))
  const sorted = [...fromHost].sort((a, b) =>
    compareCreatedTime(a.createdTime, b.createdTime)
  )
  assert.deepEqual(
    sorted.map((row) => row.name),
    ["x", "y", "z"]
  )
})
