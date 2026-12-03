# Custom Blocks SDK

The [custom block templates](../workers/templates/custom-blocks) use
`@notionhq/custom-blocks` 0.8. Install dependencies in the template directory.
The SDK package includes API documentation in its `docs/` directory.

## Pages

Use `NotionPage.fromKey("brief")` for a page declared in the manifest.
Use `NotionPage.fromId(pageId)` when you have a literal ID, or
`source.page(pageId)` when the page belongs to a bound data source.
A reference's `target` describes how it identifies the page.

Call `page.get()` for a fresh snapshot. Read the successful result's `data`
field. In React, pass the reference to `usePage(page)`. The hook follows the
page and exposes the snapshot fields on its successful result. Outside React,
`page.subscribe({ onSnapshot, onError })` returns a cleanup function.

Use `createPage({ parent, properties })` with a data source reference to
create a row or a page reference to create a child page. Read the new page's
ID from `result.page.target.pageId`. Use `updateByKey()` for manifest
property keys or `updateById()` for raw Notion property IDs. Page property
values use SDK field names such as `richText` and `plainText`. For a text
segment without `plainText`, read its `text.content` when present. Check
`restricted` before reading a property value.

## Data sources

Create a reference with `NotionDataSource.fromKey("tasks")`. Use
`source.get()` for one read of the binding and schema or
`source.subscribe(listener)` to follow changes. When the source state is
`available`, use `getPropertyByKey()` to check a mapped column even if the
source has no rows. Handle `not_bound` and `unavailable` as source states
and check `status: "error"` separately.

Use `useQuerySubscription(source.createQuery())` to render live rows. Read
`status`, `items`, and `hasMore` directly from the query result. Each
`{ page, data }` item contains the reference for writes and the snapshot for
rendering. Read mapped values with `data.getPropertyByKey(key)`.

## Users

Use `getViewer()` or `useViewer()` to identify the current viewer. A user
reference from the viewer result or `NotionUser.fromId(userId)` supports
`getName()`, `getAvatarUrl()`, and `getEmail()`. For live values use
`useUserName()`, `useUserAvatarUrl()`, and `useUserEmail()`, or the
corresponding `subscribeToName()`, `subscribeToAvatarUrl()`, and
`subscribeToEmail()` methods.

Use `listUsers()` for a page of workspace profiles. A successful result
contains `users`, `hasMore`, and `nextCursor`. Each entry has a `user`
reference and `data` with the already loaded ID, name, and avatar URL.
Pass `nextCursor` as `startCursor` to read the next page.
Request `listUsers({ includeEmail: true })` to include email when the block
has `user.read_email` access. Workspace user reads require `user.read`.
