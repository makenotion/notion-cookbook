import type { BoardItem } from "./model"
import { encodePoints } from "./model"

export type ItemPatch = Partial<Omit<BoardItem, "id">>

/** One row from a data source snapshot: the item (id = page id) and its page handle. */
export type SyncRow<Page> = { item: BoardItem; page: Page }

/** The writes that the sync sends. Each promise resolves after the host confirms the save. */
export type SyncHost<Page> = {
  create: (
    item: Omit<BoardItem, "id">
  ) => Promise<{ ok: true; pageId: string; page: Page } | { ok: false }>
  update: (page: Page, patch: ItemPatch) => Promise<boolean>
  archive: (page: Page) => Promise<boolean>
}

export type SyncOptions = {
  onWriteStart?: () => void
  onWriteEnd?: (ok: boolean) => void
  debounceMs?: number
  /**
   * How long a saved write wins over snapshots that do not show it yet. A
   * snapshot that the host started before the write can arrive after the
   * write result.
   */
  settleMs?: number
  now?: () => number
}

type Overlay = { patch: ItemPatch; savedAt?: number }

type Entry<Page> = {
  /** Stable id for React keys and selection. A local id until the create is saved. */
  id: string
  pageId?: string
  page?: Page
  /** Last saved state. */
  remote: BoardItem
  /** Writes sent to the host, then kept until a snapshot shows them. */
  overlays: Overlay[]
  /** Local edits not sent yet. */
  pending?: ItemPatch
  /** Set while the create is not saved. Matches the echo row before the result. */
  createKey?: string
  savedAt?: number
  deleted?: boolean
}

/** Identifies a row by the values that a create writes. */
export function itemKey(item: Omit<BoardItem, "id">): string {
  const round = Math.round
  return JSON.stringify([
    item.type,
    item.title,
    item.color,
    round(item.x),
    round(item.y),
    round(item.width),
    round(item.height),
    round(item.strokeWidth),
    round(item.z),
    encodePoints(item.points),
  ])
}

function shows(remote: BoardItem, patch: ItemPatch): boolean {
  return Object.keys(patch).every((key) => {
    const k = key as keyof ItemPatch
    const a = remote[k]
    const b = patch[k]
    if (typeof a === "number" && typeof b === "number") {
      return Math.round(a) === Math.round(b)
    }
    if (k === "points") {
      return (
        encodePoints(a as BoardItem["points"]) ===
        encodePoints(b as BoardItem["points"])
      )
    }
    return a === b
  })
}

/**
 * Keeps one entry per item, keyed by a stable id, and maps each entry to at
 * most one page. Snapshots, write results, and local edits can arrive in any
 * order. The visible item is the saved state, plus writes in flight, plus
 * local edits.
 */
export class ItemSync<Page> {
  private entries = new Map<string, Entry<Page>>()
  private byPage = new Map<string, Entry<Page>>()
  /** Deleted page ids. Hidden until a snapshot no longer has them. */
  private tombstones = new Set<string>()
  private timers = new Map<string, ReturnType<typeof setTimeout>>()
  private listeners = new Set<() => void>()
  private snapshot: BoardItem[] | null = null
  private loaded = false
  private seq = 0
  private readonly debounceMs: number
  private readonly settleMs: number
  private readonly now: () => number

  constructor(
    private readonly host: SyncHost<Page>,
    private readonly options: SyncOptions = {}
  ) {
    this.debounceMs = options.debounceMs ?? 500
    this.settleMs = options.settleMs ?? 3000
    this.now = options.now ?? Date.now
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Items to show, or null before the first snapshot. Stable between changes. */
  getItems = (): BoardItem[] | null => {
    if (!this.loaded) return null
    if (!this.snapshot) {
      this.snapshot = [...this.entries.values()]
        .filter((entry) => !entry.deleted)
        .map((entry) => {
          const item: BoardItem = { ...entry.remote, id: entry.id }
          for (const overlay of entry.overlays)
            Object.assign(item, overlay.patch)
          return Object.assign(item, entry.pending)
        })
        .sort((a, b) => a.z - b.z)
    }
    return this.snapshot
  }

  applySnapshot(rows: SyncRow<Page>[]): void {
    const now = this.now()
    const seen = new Set<string>()
    for (const { item, page } of rows) {
      const pageId = item.id
      if (seen.has(pageId)) continue
      seen.add(pageId)
      if (this.tombstones.has(pageId)) continue
      const entry =
        this.byPage.get(pageId) ?? this.claimCreate(item) ?? this.addEntry(item)
      this.bind(entry, pageId, page)
      entry.remote = { ...item, id: entry.id }
      // Drop saved writes that this snapshot shows, and every saved write
      // before them. Writes in flight stay.
      let shown = -1
      entry.overlays.forEach((overlay, index) => {
        if (
          overlay.savedAt !== undefined &&
          shows(entry.remote, overlay.patch)
        ) {
          shown = index
        }
      })
      entry.overlays = entry.overlays.filter(
        (overlay, index) =>
          overlay.savedAt === undefined ||
          (index > shown && now - overlay.savedAt < this.settleMs)
      )
    }
    for (const pageId of this.tombstones) {
      if (!seen.has(pageId)) this.tombstones.delete(pageId)
    }
    for (const entry of this.entries.values()) {
      if (entry.pageId === undefined || seen.has(entry.pageId)) continue
      if (entry.createKey !== undefined) continue
      if (entry.savedAt !== undefined && now - entry.savedAt < this.settleMs)
        continue
      this.removeEntry(entry) // Deleted in Notion or by another viewer.
    }
    this.loaded = true
    this.changed()
  }

  create(item: Omit<BoardItem, "id">): string {
    const entry: Entry<Page> = {
      id: `local-${++this.seq}`,
      remote: { ...item, id: "" },
      overlays: [],
      createKey: itemKey(item),
    }
    entry.remote.id = entry.id
    this.entries.set(entry.id, entry)
    this.changed()

    this.writeStart()
    void this.host.create(item).then(
      (result) => {
        entry.createKey = undefined
        if (!result.ok) {
          this.removeEntry(entry)
          this.changed()
          this.writeEnd(false)
          return
        }
        const other = this.byPage.get(result.pageId)
        if (other && other !== entry) {
          if (other.createKey !== undefined) {
            this.unbind(other) // A twin claimed this echo. Its own echo or result binds it.
          } else {
            // The echo got its own entry first. Keep this entry and its id.
            entry.pending = { ...other.pending, ...entry.pending }
            this.removeEntry(other)
          }
        }
        this.bind(entry, result.pageId, result.page)
        entry.savedAt = this.now()
        if (entry.deleted) {
          this.delete(entry.id)
        } else if (entry.pending) {
          this.schedule(entry.id)
        }
        this.changed()
        this.writeEnd(true)
      },
      () => {
        entry.createKey = undefined
        this.removeEntry(entry)
        this.changed()
        this.writeEnd(false)
      }
    )
    return entry.id
  }

  update(id: string, patch: ItemPatch): void {
    const entry = this.entries.get(id)
    if (!entry || entry.deleted) return
    entry.pending = { ...entry.pending, ...patch }
    this.changed()
    this.schedule(id)
  }

  delete(id: string): void {
    const entry = this.entries.get(id)
    if (!entry) return
    entry.deleted = true
    entry.pending = undefined
    this.clearTimer(id)
    if (entry.pageId !== undefined) this.tombstones.add(entry.pageId)
    this.changed()
    // The create result deletes the page when it arrives.
    if (entry.createKey !== undefined) return
    const { page, pageId } = entry
    this.removeEntry(entry)
    if (page === undefined || pageId === undefined) return
    this.writeStart()
    void this.host.archive(page).then(
      (ok) => {
        // A failed delete shows the row again on the next snapshot.
        if (!ok) this.tombstones.delete(pageId)
        this.writeEnd(true)
      },
      () => {
        this.tombstones.delete(pageId)
        this.writeEnd(true)
      }
    )
  }

  dispose(): void {
    for (const timer of this.timers.values()) clearTimeout(timer)
    this.timers.clear()
  }

  private flush(id: string): void {
    this.timers.delete(id)
    const entry = this.entries.get(id)
    if (!entry || entry.deleted || !entry.pending) return
    if (entry.createKey !== undefined || entry.page === undefined) {
      this.schedule(id) // The create is not saved yet.
      return
    }
    const overlay: Overlay = { patch: entry.pending }
    entry.pending = undefined
    entry.overlays.push(overlay)
    this.writeStart()
    const finish = (ok: boolean) => {
      if (ok) {
        overlay.savedAt = this.now()
        entry.remote = { ...entry.remote, ...overlay.patch }
      } else {
        // Show the saved state again for the fields of the failed write.
        entry.overlays = entry.overlays.filter((other) => other !== overlay)
      }
      this.changed()
      this.writeEnd(ok)
    }
    void this.host
      .update(entry.page, overlay.patch)
      .then(finish, () => finish(false))
  }

  private schedule(id: string): void {
    this.clearTimer(id)
    this.timers.set(
      id,
      setTimeout(() => this.flush(id), this.debounceMs)
    )
  }

  private clearTimer(id: string): void {
    const timer = this.timers.get(id)
    if (timer !== undefined) clearTimeout(timer)
    this.timers.delete(id)
  }

  private claimCreate(item: BoardItem): Entry<Page> | undefined {
    const key = itemKey(item)
    for (const entry of this.entries.values()) {
      if (entry.createKey === key && entry.pageId === undefined) return entry
    }
    return undefined
  }

  private addEntry(item: BoardItem): Entry<Page> {
    const entry: Entry<Page> = { id: item.id, remote: item, overlays: [] }
    this.entries.set(entry.id, entry)
    return entry
  }

  private bind(entry: Entry<Page>, pageId: string, page: Page): void {
    if (entry.pageId !== undefined && entry.pageId !== pageId)
      this.unbind(entry)
    entry.pageId = pageId
    entry.page = page
    this.byPage.set(pageId, entry)
  }

  private unbind(entry: Entry<Page>): void {
    if (entry.pageId !== undefined && this.byPage.get(entry.pageId) === entry) {
      this.byPage.delete(entry.pageId)
    }
    entry.pageId = undefined
    entry.page = undefined
  }

  private removeEntry(entry: Entry<Page>): void {
    this.clearTimer(entry.id)
    this.unbind(entry)
    this.entries.delete(entry.id)
  }

  private changed(): void {
    this.snapshot = null
    for (const listener of this.listeners) listener()
  }

  private writeStart(): void {
    this.options.onWriteStart?.()
  }

  private writeEnd(ok: boolean): void {
    this.options.onWriteEnd?.(ok)
  }
}
