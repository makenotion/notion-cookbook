import { describe, expect, it } from "vitest"

import {
  SYNC_REQUEST_TIMEOUT_MS,
  idleSync,
  initialQuery,
  reduceQuery,
  reduceSync,
  type QueryEvent,
  type QueryState,
} from "../blocks/main_ui/live.js"

const run = (events: QueryEvent<string>[], from = initialQuery<string>()) =>
  events.reduce<QueryState<string>>(reduceQuery, from)
const success = (items: string[], hasMore = false): QueryEvent<string> => ({
  status: "success",
  items,
  hasMore,
})

describe("reduceQuery", () => {
  it("distinguishes loading from a successful result with no rows", () => {
    expect(run([{ status: "loading" }]).loaded).toBe(false)
    expect(run([success([])])).toMatchObject({ loaded: true, items: [] })
  })

  it("keeps the previous rows while a changed query reloads", () => {
    const settled = run([success(["a", "b"])])
    const reloading = run([{ status: "loading" }], settled)
    expect(reloading).toMatchObject({ loaded: true, items: ["a", "b"] })
    expect(run([success(["c"])], reloading).items).toEqual(["c"])
  })

  it("keeps partial results visible through an error and clears it on recovery", () => {
    const failed = run([
      success(["a"], true),
      { status: "error", error: { message: "offline" } },
    ])
    expect(failed).toMatchObject({
      items: ["a"],
      hasMore: true,
      hasData: true,
      loaded: true,
      error: { message: "offline" },
    })
    const recovered = run([success([])], failed)
    expect(recovered).toMatchObject({ items: [], hasMore: false })
    expect(recovered.error).toBeUndefined()
  })

  it("marks a first-time error as loaded but without data", () => {
    const failed = run([{ status: "error", error: { message: "429" } }])
    expect(failed).toMatchObject({ loaded: true, hasData: false, items: [] })
  })
})

describe("reduceSync", () => {
  const click = (now: number, latestRunId: string | null) => ({
    type: "click" as const,
    now,
    latestRunId,
  })

  it("ignores a second click while pending", () => {
    const pending = reduceSync(idleSync, click(0, "old"))
    expect(pending.status).toBe("pending")
    expect(reduceSync(pending, click(10, "old"))).toBe(pending)
  })

  it("stays pending while the old failed run is still the newest", () => {
    const pending = reduceSync(idleSync, click(0, "failed-run"))
    expect(reduceSync(pending, { type: "latest", runId: "failed-run" })).toBe(
      pending
    )
    expect(reduceSync(pending, { type: "latest", runId: null })).toBe(pending)
  })

  it("ends when a new run row appears", () => {
    const pending = reduceSync(idleSync, click(0, "failed-run"))
    expect(reduceSync(pending, { type: "latest", runId: "new-run" })).toEqual(
      idleSync
    )
    const first = reduceSync(idleSync, click(0, null))
    expect(reduceSync(first, { type: "latest", runId: "new-run" })).toEqual(
      idleSync
    )
  })

  it("ends on error, keeping the message, or after the timeout", () => {
    const pending = reduceSync(idleSync, click(0, null))
    expect(reduceSync(pending, { type: "failed", message: "denied" })).toEqual({
      status: "idle",
      error: "denied",
    })
    expect(
      reduceSync(pending, { type: "tick", now: SYNC_REQUEST_TIMEOUT_MS - 1 })
    ).toBe(pending)
    expect(
      reduceSync(pending, { type: "tick", now: SYNC_REQUEST_TIMEOUT_MS })
    ).toEqual(idleSync)
  })
})
