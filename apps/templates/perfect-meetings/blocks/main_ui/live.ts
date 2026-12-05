// Pure state machines behind the block's hooks, kept here so they can be
// tested without a host.

// ---- Data source queries ---------------------------------------------------

export type QueryEvent<T> =
  | { status: "loading" }
  | { status: "success"; items: readonly T[]; hasMore: boolean }
  | { status: "error"; error: { message: string } }

export type QueryState<T> = {
  /** The last successful rows, kept while reloading or after an error. */
  items: readonly T[]
  error?: { message: string }
  /** Whether any subscription has settled, with rows or an error. */
  loaded: boolean
  /** Whether `items` came from a successful result. */
  hasData: boolean
  hasMore?: boolean
}

export function initialQuery<T>(): QueryState<T> {
  return { items: [], loaded: false, hasData: false }
}

export function reduceQuery<T>(
  state: QueryState<T>,
  event: QueryEvent<T>
): QueryState<T> {
  switch (event.status) {
    case "loading":
      return state
    case "error":
      return { ...state, error: event.error, loaded: true }
    case "success":
      return {
        items: event.items,
        loaded: true,
        hasData: true,
        hasMore: event.hasMore,
      }
  }
}

// ---- Sync calendar requests -----------------------------------------------

/** A request is released after this long even if no new run row shows up. */
export const SYNC_REQUEST_TIMEOUT_MS = 60_000

export type SyncRequest =
  | { status: "idle"; error: string | null }
  | { status: "pending"; sinceMs: number; baselineRunId: string | null }

export type SyncEvent =
  /** The viewer pressed Sync; `latestRunId` is the newest run row then. */
  | { type: "click"; now: number; latestRunId: string | null }
  /** The newest run row changed. */
  | { type: "latest"; runId: string | null }
  | { type: "failed"; message: string }
  | { type: "tick"; now: number }

export const idleSync: SyncRequest = { status: "idle", error: null }

/**
 * Guards the Sync button. A click while a request is pending changes
 * nothing (and the caller must not create a row). The request ends when a
 * run row appears that was not the newest at click time, when creating the
 * row fails, or after SYNC_REQUEST_TIMEOUT_MS. An older row, such as the
 * failed run being retried, never ends it.
 */
export function reduceSync(state: SyncRequest, event: SyncEvent): SyncRequest {
  switch (event.type) {
    case "click":
      if (state.status === "pending") return state
      return {
        status: "pending",
        sinceMs: event.now,
        baselineRunId: event.latestRunId,
      }
    case "latest":
      if (
        state.status === "pending" &&
        event.runId !== null &&
        event.runId !== state.baselineRunId
      )
        return idleSync
      return state
    case "failed":
      return { status: "idle", error: event.message }
    case "tick":
      if (
        state.status === "pending" &&
        event.now - state.sinceMs >= SYNC_REQUEST_TIMEOUT_MS
      )
        return idleSync
      return state
  }
}
