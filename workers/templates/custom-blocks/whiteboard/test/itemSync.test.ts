import assert from "node:assert/strict"
import test from "node:test"
import {
  ItemSync,
  type ItemPatch,
  type SyncRow,
} from "../blocks/whiteboard/src/itemSync"
import type { BoardItem } from "../blocks/whiteboard/src/model"

type Page = { pageId: string }
type Deferred = { settle: (ok?: boolean) => Promise<void> }

/**
 * Fake Notion host. Like the real host, a write changes the rows at once and
 * its result arrives later, when the test settles it. Snapshots go out only
 * when the test sends them, so the test controls every order.
 */
class FakeHost {
  rows = new Map<string, BoardItem>()
  creates: Deferred[] = []
  updates: (Deferred & { pageId: string; patch: ItemPatch })[] = []
  archives: (Deferred & { pageId: string })[] = []
  private nextId = 0
  failNextCreate = false

  host = {
    create: (item: Omit<BoardItem, "id">) => {
      const pageId = `page-${++this.nextId}`
      this.rows.set(pageId, { ...item, id: pageId })
      return new Promise<
        { ok: true; pageId: string; page: Page } | { ok: false }
      >((resolve) => {
        this.creates.push({
          settle: async (ok = true) => {
            if (!ok) this.rows.delete(pageId) // The host rolls back.
            resolve(ok ? { ok: true, pageId, page: { pageId } } : { ok: false })
            await flushPromises()
          },
        })
      })
    },
    update: (page: Page, patch: ItemPatch) => {
      const before = this.rows.get(page.pageId)
      if (before) this.rows.set(page.pageId, { ...before, ...patch })
      return new Promise<boolean>((resolve) => {
        this.updates.push({
          pageId: page.pageId,
          patch,
          settle: async (ok = true) => {
            if (!ok && before) this.rows.set(page.pageId, before)
            resolve(ok)
            await flushPromises()
          },
        })
      })
    },
    archive: (page: Page) => {
      const before = this.rows.get(page.pageId)
      this.rows.delete(page.pageId)
      return new Promise<boolean>((resolve) => {
        this.archives.push({
          pageId: page.pageId,
          settle: async (ok = true) => {
            if (!ok && before) this.rows.set(page.pageId, before)
            resolve(ok)
            await flushPromises()
          },
        })
      })
    },
  }

  /** The rows as the host sees them now. Keep one to send it late. */
  snapshot(): SyncRow<Page>[] {
    return [...this.rows.values()].map((item) => ({
      item: { ...item },
      page: { pageId: item.id },
    }))
  }

  /** Another viewer edits the rows directly. */
  remote(pageId: string, patch: ItemPatch | null) {
    const row = this.rows.get(pageId)
    if (patch === null) this.rows.delete(pageId)
    else if (row) this.rows.set(pageId, { ...row, ...patch })
  }
}

const flushPromises = () => new Promise((resolve) => setImmediate(resolve))
const waitForDebounce = () => new Promise((resolve) => setTimeout(resolve, 15))

function sticky(x: number, title = ""): Omit<BoardItem, "id"> {
  return {
    type: "sticky",
    title,
    color: "yellow",
    x,
    y: 40,
    width: 160,
    height: 160,
    points: [],
    strokeWidth: 2,
    z: 1,
  }
}

function setup() {
  const fake = new FakeHost()
  let time = 0
  const sync = new ItemSync<Page>(fake.host, {
    debounceMs: 5,
    settleMs: 1000,
    now: () => time,
  })
  sync.applySnapshot([])
  const items = () => sync.getItems() ?? []
  /** Fails when any item shows more than once. */
  const visible = () => {
    const list = items()
    assert.equal(
      new Set(list.map((it) => it.id)).size,
      list.length,
      "duplicate id"
    )
    return list
  }
  const advance = (ms: number) => {
    time += ms
  }
  return { fake, sync, items, visible, advance }
}

test("create: echo before the result shows one item", async () => {
  const { fake, sync, visible } = setup()
  const id = sync.create(sticky(10))
  sync.applySnapshot(fake.snapshot())
  assert.equal(visible().length, 1)
  assert.equal(visible()[0].id, id)
  await fake.creates[0].settle()
  sync.applySnapshot(fake.snapshot())
  assert.equal(visible().length, 1)
  assert.equal(visible()[0].id, id)
})

test("create: echo after the result shows one item", async () => {
  const { fake, sync, visible } = setup()
  const id = sync.create(sticky(10))
  await fake.creates[0].settle()
  sync.applySnapshot(fake.snapshot())
  assert.deepEqual(
    visible().map((it) => it.id),
    [id]
  )
})

test("create: the same echo twice, and a row listed twice, show one item", async () => {
  const { fake, sync, visible } = setup()
  sync.create(sticky(10))
  const snapshot = fake.snapshot()
  sync.applySnapshot([...snapshot, ...snapshot])
  sync.applySnapshot(snapshot)
  assert.equal(visible().length, 1)
  await fake.creates[0].settle()
  sync.applySnapshot(snapshot)
  assert.equal(visible().length, 1)
})

test("create, then drag and type before the result: one item, edits saved", async () => {
  const { fake, sync, visible } = setup()
  const id = sync.create(sticky(10))
  sync.applySnapshot(fake.snapshot())
  for (let x = 11; x <= 60; x++) sync.update(id, { x })
  sync.update(id, { title: "hello" })
  await waitForDebounce()
  assert.equal(fake.updates.length, 0, "no write before the create is saved")
  assert.equal(visible().length, 1)
  assert.equal(visible()[0].x, 60)
  await fake.creates[0].settle()
  await waitForDebounce()
  assert.equal(fake.updates.length, 1, "one write for the whole drag")
  assert.deepEqual(fake.updates[0].patch, { x: 60, title: "hello" })
  sync.applySnapshot(fake.snapshot())
  await fake.updates[0].settle()
  sync.applySnapshot(fake.snapshot())
  assert.equal(visible().length, 1)
  assert.equal(visible()[0].x, 60)
})

test("create, then delete before the echo: the page is deleted, nothing shows", async () => {
  const { fake, sync, visible } = setup()
  const id = sync.create(sticky(10))
  sync.delete(id)
  sync.applySnapshot(fake.snapshot())
  assert.equal(visible().length, 0)
  await fake.creates[0].settle()
  assert.equal(fake.archives.length, 1)
  sync.applySnapshot(fake.snapshot())
  assert.equal(visible().length, 0)
})

test("create, then delete after the echo: the echo does not stay", async () => {
  const { fake, sync, visible } = setup()
  const id = sync.create(sticky(10))
  const echo = fake.snapshot()
  sync.applySnapshot(echo)
  sync.delete(id)
  sync.applySnapshot(echo) // The host can still send the echo.
  assert.equal(visible().length, 0)
  await fake.creates[0].settle()
  await fake.archives[0].settle()
  sync.applySnapshot(echo)
  sync.applySnapshot(fake.snapshot())
  assert.equal(visible().length, 0)
})

test("create fails: the item goes away", async () => {
  const { fake, sync, visible } = setup()
  sync.create(sticky(10))
  sync.applySnapshot(fake.snapshot())
  await fake.creates[0].settle(false)
  sync.applySnapshot(fake.snapshot())
  assert.equal(visible().length, 0)
})

test("two identical creates with swapped echoes and results: two items", async () => {
  const { fake, sync, visible } = setup()
  const a = sync.create(sticky(10))
  const b = sync.create(sticky(10))
  const rows = fake.snapshot()
  sync.applySnapshot([rows[1], rows[0]])
  assert.equal(visible().length, 2)
  await fake.creates[1].settle()
  sync.applySnapshot(fake.snapshot())
  assert.equal(visible().length, 2)
  await fake.creates[0].settle()
  sync.applySnapshot(fake.snapshot())
  assert.deepEqual(
    visible()
      .map((it) => it.id)
      .sort(),
    [a, b].sort()
  )
  sync.update(a, { x: 300 })
  await waitForDebounce()
  assert.equal(
    fake.updates[0].pageId,
    "page-1",
    "each item writes its own page"
  )
})

test("an echo that does not match joins its item when the result arrives", async () => {
  const { fake, sync, visible } = setup()
  const id = sync.create(sticky(10))
  fake.remote("page-1", { title: "edited by another viewer" })
  sync.applySnapshot(fake.snapshot())
  await fake.creates[0].settle()
  assert.deepEqual(
    visible().map((it) => it.id),
    [id]
  )
  sync.applySnapshot(fake.snapshot())
  assert.deepEqual(
    visible().map((it) => it.id),
    [id]
  )
  assert.equal(visible()[0].title, "edited by another viewer")
})

test("drag: one write with the final position", async () => {
  const { fake, sync, visible } = setup()
  fake.rows.set("page-9", { ...sticky(10), id: "page-9" })
  sync.applySnapshot(fake.snapshot())
  for (let x = 11; x <= 200; x++) sync.update("page-9", { x })
  await waitForDebounce()
  assert.equal(fake.updates.length, 1)
  assert.deepEqual(fake.updates[0].patch, { x: 200 })
  assert.equal(visible()[0].x, 200)
})

test("a snapshot from before a write does not move the item back", async () => {
  const { fake, sync, visible, advance } = setup()
  fake.rows.set("page-9", { ...sticky(10), id: "page-9" })
  sync.applySnapshot(fake.snapshot())
  const stale = fake.snapshot()
  sync.update("page-9", { x: 200 })
  await waitForDebounce()
  sync.applySnapshot(stale) // In flight.
  assert.equal(visible()[0].x, 200)
  await fake.updates[0].settle()
  sync.applySnapshot(stale) // After the result.
  assert.equal(visible()[0].x, 200)
  sync.applySnapshot(fake.snapshot())
  advance(5000)
  sync.applySnapshot(fake.snapshot())
  assert.equal(visible()[0].x, 200)
})

test("a newer edit from another viewer wins after the write settles", async () => {
  const { fake, sync, visible, advance } = setup()
  fake.rows.set("page-9", { ...sticky(10), id: "page-9" })
  sync.applySnapshot(fake.snapshot())
  sync.update("page-9", { x: 200 })
  await waitForDebounce()
  await fake.updates[0].settle()
  sync.applySnapshot(fake.snapshot())
  fake.remote("page-9", { x: 500 })
  sync.applySnapshot(fake.snapshot())
  assert.equal(visible()[0].x, 500)
})

test("write results out of order: the newest edit stays", async () => {
  const { fake, sync, visible } = setup()
  fake.rows.set("page-9", { ...sticky(10), id: "page-9" })
  sync.applySnapshot(fake.snapshot())
  sync.update("page-9", { x: 100 })
  await waitForDebounce()
  sync.update("page-9", { x: 200 })
  await waitForDebounce()
  sync.applySnapshot(fake.snapshot())
  await fake.updates[1].settle()
  await fake.updates[0].settle()
  assert.equal(visible()[0].x, 200)
  sync.applySnapshot(fake.snapshot())
  assert.equal(visible().length, 1)
  assert.equal(visible()[0].x, 200)
})

test("a failed write shows the saved value again", async () => {
  const { fake, sync, visible } = setup()
  fake.rows.set("page-9", { ...sticky(10), id: "page-9" })
  sync.applySnapshot(fake.snapshot())
  sync.update("page-9", { color: "blue" })
  await waitForDebounce()
  await fake.updates[0].settle(false)
  assert.equal(visible()[0].color, "yellow")
})

test("delete: a late snapshot does not bring the item back", async () => {
  const { fake, sync, visible } = setup()
  fake.rows.set("page-9", { ...sticky(10), id: "page-9" })
  sync.applySnapshot(fake.snapshot())
  const stale = fake.snapshot()
  sync.delete("page-9")
  sync.applySnapshot(stale)
  assert.equal(visible().length, 0)
  await fake.archives[0].settle()
  sync.applySnapshot(stale)
  assert.equal(visible().length, 0)
})

test("delete, then undo in Notion: the item shows again", async () => {
  const { fake, sync, visible } = setup()
  const row = { ...sticky(10), id: "page-9" }
  fake.rows.set("page-9", row)
  sync.applySnapshot(fake.snapshot())
  sync.delete("page-9")
  await fake.archives[0].settle()
  sync.applySnapshot(fake.snapshot())
  fake.rows.set("page-9", row)
  sync.applySnapshot(fake.snapshot())
  assert.equal(visible().length, 1)
})

test("a failed delete shows the item again", async () => {
  const { fake, sync, visible } = setup()
  fake.rows.set("page-9", { ...sticky(10), id: "page-9" })
  sync.applySnapshot(fake.snapshot())
  sync.delete("page-9")
  await fake.archives[0].settle(false)
  sync.applySnapshot(fake.snapshot())
  assert.equal(visible().length, 1)
})

test("a snapshot from before the create result does not hide the new item", async () => {
  const { fake, sync, visible, advance } = setup()
  const stale = fake.snapshot()
  const id = sync.create(sticky(10))
  await fake.creates[0].settle()
  sync.applySnapshot(stale)
  assert.deepEqual(
    visible().map((it) => it.id),
    [id]
  )
  advance(5000)
  sync.applySnapshot(fake.snapshot())
  assert.deepEqual(
    visible().map((it) => it.id),
    [id]
  )
})

test("another viewer creates, edits, and deletes items", () => {
  const { fake, sync, visible } = setup()
  fake.rows.set("page-7", { ...sticky(10), id: "page-7" })
  sync.applySnapshot(fake.snapshot())
  assert.equal(visible().length, 1)
  fake.remote("page-7", { x: 90 })
  sync.applySnapshot(fake.snapshot())
  assert.equal(visible()[0].x, 90)
  fake.remote("page-7", null)
  sync.applySnapshot(fake.snapshot())
  assert.equal(visible().length, 0)
})

test("a removed row from undo in Notion goes away after the create settles", async () => {
  const { fake, sync, visible, advance } = setup()
  sync.create(sticky(10))
  await fake.creates[0].settle()
  sync.applySnapshot(fake.snapshot())
  fake.remote("page-1", null)
  advance(5000)
  sync.applySnapshot(fake.snapshot())
  assert.equal(visible().length, 0)
})
