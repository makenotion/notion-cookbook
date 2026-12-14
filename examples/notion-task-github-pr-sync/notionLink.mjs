const NOTION_HOSTS = new Set(["notion.so", "www.notion.so", "app.notion.com"])

/**
 * Reads the Notion page link at the end of a PR description, such as
 * `https://app.notion.com/p/acme/Task-<id>?source=copy_link` or an older
 * `https://www.notion.so/Task-<id>` link. The page ID must end the URL's path,
 * so an ID in a query string or fragment is ignored.
 *
 * @param {string} body
 * @returns {{ link: string, pageId: string } | undefined}
 */
export function findNotionTaskLink(body) {
  const link = body.trim().split(/\s+/).pop() ?? ""
  let url
  try {
    url = new URL(link)
  } catch {
    // Not a URL, so the description doesn't end in a task link.
    return undefined
  }
  if (url.protocol !== "https:" || !NOTION_HOSTS.has(url.hostname)) {
    return undefined
  }
  const pageId = url.pathname.match(/([0-9a-f]{32})$/i)?.[1]
  return pageId ? { link, pageId } : undefined
}
