import assert from "node:assert/strict"
import { test } from "node:test"
import { forecast } from "./forecast.ts"
import { field, snapshot } from "./history.ts"

function batch(points: Array<number | null>) {
  return {
    has_more: false,
    next_cursor: null,
    results: points.map((number, i) => ({
      object: "page",
      id: String(i),
      properties: { [field]: { type: "number", number } },
    })),
  }
}

test("query order, page IDs and other properties stay out of the snapshot", () => {
  const rows = batch([9, 1, 3, 0, 3, 7])
  Object.assign(rows.results[0].properties, { Title: { type: "title" } })
  const plan = snapshot(rows)
  assert.deepEqual(plan, {
    shipped: [0, 1, 3, 3, 7, 9],
    target: 60,
    sprints: 3,
  })
  rows.results.reverse()
  assert.deepEqual(snapshot(rows), plan)
})

test("reject a truncated response even if has_more is false", () => {
  const rows = batch([0, 1, 2, 3, 4, 5])
  assert.throws(() => snapshot({ ...rows, has_more: true }))
  assert.throws(() =>
    snapshot({ ...rows, request_status: { type: "incomplete" } })
  )
})

test("missing or invalid sprint totals cannot silently change the sample", () => {
  for (const bad of [null, -1, 0.5]) {
    assert.throws(() => snapshot(batch([0, 1, 2, 3, 4, bad])))
  }
  assert.throws(() => snapshot(batch([10])))
  assert.throws(() => snapshot(batch(Array(101).fill(10))))
})

test("the worker also validates a snapshot loaded from disk", () => {
  const plan = snapshot(batch([10, 11, 12, 13, 14, 15]))
  assert.throws(() => forecast({ ...plan, sprints: 13 }))
  assert.throws(() => forecast({ ...plan, target: 0 }))
})

test("hitting the target counts, missing by one does not", () => {
  const plan = snapshot(batch([20, 20, 20, 20, 20, 20]))
  const result = forecast(plan)
  assert.equal(result.metTarget, result.trials)
  assert.equal(result.capacityAt80Percent, 60)
  assert.equal(forecast({ ...plan, target: 61 }).metTarget, 0)
})

test("a fixed history reproduces the same forecast", () => {
  const plan = snapshot(batch([20, 24, 13, 19, 31, 0, 25, 20, 16, 27]))
  const result = forecast(plan)
  assert.deepEqual(forecast(plan), result)
  assert.equal(result.trials, 10000)
  assert.equal(result.metTarget, 5235)
  assert.equal(result.capacityAt80Percent, 47)
})
