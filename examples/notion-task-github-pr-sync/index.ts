/* ================================================================================

	notion-task-github-pr-sync

  Find the official Notion API client @ https://github.com/makenotion/notion-sdk-js/
  Glitch Example: https://glitch.com/~notion-task-github-pr-sync

================================================================================ */

import { Client } from "@notionhq/client"
import dotenv from "dotenv"
import { Octokit } from "octokit"
import _ from "lodash"
import type { PaginatingEndpoints } from "@octokit/plugin-paginate-rest"

dotenv.config()
const octokit = new Octokit({ auth: process.env.GITHUB_KEY })
const notion = new Client({
  auth: process.env.NOTION_KEY,
  notionVersion: "2026-12-01",
})

const OPERATION_BATCH_SIZE = 10

// A Notion page link at the end of a PR description. Accepts copy links from
// app.notion.com/p/... and older notion.so links, with or without a query
// string. Group 1 is the page ID.
const NOTION_PAGE_LINK =
  /https:\/\/(?:www\.)?(?:app\.notion\.com|notion\.so)\/\S*?([0-9a-f]{32})(?:[?#]\S*)?$/i

/**
 * Status updates are opt-in. Environment variables are strings, so checking the
 * raw value would incorrectly treat "false" as enabled.
 */
const UPDATE_STATUS_IN_NOTION_DB =
  process.env.UPDATE_STATUS_IN_NOTION_DB?.trim().toLowerCase() === "true"
const STATUS_PROPERTY_NAME = process.env.STATUS_PROPERTY_NAME?.trim()

if (UPDATE_STATUS_IN_NOTION_DB && !STATUS_PROPERTY_NAME) {
  throw new Error(
    "STATUS_PROPERTY_NAME is required when UPDATE_STATUS_IN_NOTION_DB=true"
  )
}

/**
 * Entry Point
 */
updateNotionDBwithGithubPRs()

/**
 * Fetches PRs from Github and updates the according Notion Task
 */
async function updateNotionDBwithGithubPRs() {
  // Get all issues currently in the provided GitHub repository.
  console.log("\nFetching PRs from GitHub repository...")
  const prs = await getGitHubPRsForRepository()
  console.log(`Fetched ${prs.length} closed PR(s) from GitHub repository.`)

  const prsToUpdate = []
  for (const pr of prs) {
    if (!(await hasIntegrationCommentedOnPage(pr.page_id))) {
      prsToUpdate.push(pr)
    }
  }
  updatePages(prsToUpdate)
}

/**
 * Returns whether integration has commented
 * @params page_id: string
 * @returns {Promise<Boolean>}
 */
async function hasIntegrationCommentedOnPage(page_id) {
  const bot = await notion.users.me({})

  let cursor: string | undefined
  do {
    const comments = await notion.comments.list({
      block_id: page_id,
      start_cursor: cursor,
      page_size: 100,
    })
    for (const comment of comments.results) {
      if (comment.created_by.id === bot.id) return true
    }

    cursor = comments.next_cursor ?? undefined
  } while (cursor)

  return false
}

/**
 * Gets closed PRs from a GitHub repository.
 *
 * https://docs.github.com/en/rest/guides/traversing-with-pagination
 * https://docs.github.com/en/rest/pulls/pulls#list-pull-requests
 * https://octokit.github.io/rest.js/v19#pulls-list
 *
 * @returns {Promise<Array<{ title: string, task_link: string, state: "open" | "closed", pr_link: string, pr_status: "Closed - Merged | "Closed - Not Merged}>>}
 */
async function getGitHubPRsForRepository() {
  const pullRequests = []
  const iterator = octokit.paginate.iterator(
    octokit.rest.pulls.list as unknown as keyof PaginatingEndpoints,
    {
      owner: process.env.GITHUB_REPO_OWNER,
      repo: process.env.GITHUB_REPO_NAME,
      state: "all",
      per_page: 100,
    }
  )
  let notionPRLinkMatch: RegExpMatchArray | undefined
  for await (const { data } of iterator) {
    for (const pr of data) {
      if (
        typeof pr === "object" &&
        "body" in pr &&
        pr.body &&
        typeof pr.body === "string"
      ) {
        notionPRLinkMatch = pr.body.trim().match(NOTION_PAGE_LINK)
        if (notionPRLinkMatch && "state" in pr && pr.state == "closed") {
          const page_id = notionPRLinkMatch[1]

          let status = ""
          let content = ""
          if (
            typeof pr === "object" &&
            "merged_at" in pr &&
            pr.merged_at != null
          ) {
            status = "Closed - Merged"
            content = " has been merged!"
          } else {
            status = "Closed - Not Merged"
            content = " was closed but not merged!"
          }

          pullRequests.push({
            task_link: notionPRLinkMatch[0],
            state: pr.state,
            page_id: page_id,
            pr_link: pr.html_url,
            pr_status: status,
            comment_content: content,
          })
        }
      } else {
        console.log("Error: PR body is empty")
      }
    }
  }
  return pullRequests
}

/***
 *
 * @param pagesToUpdate: [pages]
 * @returns Promise
 */
async function updatePages(pagesToUpdate) {
  const pagesToUpdateChunks = _.chunk(pagesToUpdate, OPERATION_BATCH_SIZE)
  for (const pagesToUpdateBatch of pagesToUpdateChunks) {
    //Update page status property
    if (UPDATE_STATUS_IN_NOTION_DB) {
      await Promise.all(
        pagesToUpdateBatch.map((pr) =>
          //Update Notion Page status
          notion.pages.update({
            page_id: Object(pr).page_id,
            properties: {
              [STATUS_PROPERTY_NAME]: {
                status: {
                  name: Object(pr).pr_status,
                },
              },
            },
          })
        )
      )
    }
    //Write Comment
    await Promise.all(
      pagesToUpdateBatch.map((pr) =>
        notion.comments.create({
          parent: {
            page_id: Object(pr).page_id,
          },
          rich_text: [
            {
              type: "text",
              text: {
                content: "Your PR",
                link: {
                  url: Object(pr).pr_link,
                },
              },
              annotations: {
                bold: true,
              },
            },
            {
              type: "text",
              text: {
                content: Object(pr).comment_content,
              },
            },
          ],
        })
      )
    )
  }
  if (pagesToUpdate.length == 0) {
    console.log("Notion Tasks are already up-to-date")
  } else {
    console.log(
      "Successfully updated " + pagesToUpdate.length + " task(s) in Notion"
    )
  }
}
