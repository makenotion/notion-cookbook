import assert from "node:assert/strict"
import { test } from "node:test"
import { findNotionTaskLink } from "./notionLink.mjs"

const id = "0123456789abcdef0123456789abcdef"

test("reads the page ID from current and older Notion links", () => {
  for (const link of [
    `https://app.notion.com/p/acme/Example-task-${id}?source=copy_link`,
    `https://app.notion.com/p/Example-task-${id}`,
    `https://www.notion.so/Example-task-${id}`,
    `https://notion.so/acme/Example-task-${id}?pvs=4#heading`,
  ]) {
    assert.deepEqual(findNotionTaskLink(`Fixes the bug.\n\n${link}\n`), {
      link,
      pageId: id,
    })
  }
})

test("ignores links that don't name a Notion page in the path", () => {
  for (const body of [
    `https://app.notion.com/p/acme?page=${id}`,
    `https://app.notion.com/p/acme#${id}`,
    `https://example.com/Example-task-${id}`,
    `http://www.notion.so/Example-task-${id}`,
    `https://app.notion.com/p/Example-task-${id} and more text`,
    "",
  ]) {
    assert.equal(findNotionTaskLink(body), undefined, body)
  }
})
