import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { forecast } from "./forecast.ts"
import { field, snapshot } from "./history.ts"

const file = "sprints.json"

async function readSprints() {
  const auth = process.env.NOTION_API_KEY
  const id = process.env.NOTION_DATA_SOURCE_ID
  if (!auth || !id) throw new Error("Set both values in .env.")

  const { Client } = await import("@notionhq/client")
  const notion = new Client({ auth, notionVersion: "2026-12-01" })
  return notion.dataSources.query({
    data_source_id: id,
    filter_properties: [field],
    filter: { property: "Completed", checkbox: { equals: true } },
    result_type: "page",
    page_size: 100,
  })
}

function sample() {
  return {
    has_more: false,
    next_cursor: null,
    results: [20, 24, 13, 19, 31, 0, 25, 20, 16, 27].map((points) => ({
      object: "page",
      properties: { [field]: { type: "number", number: points } },
    })),
  }
}

const action = process.argv[2]
if (action === "forecast") {
  const result = forecast(JSON.parse(readFileSync(file, "utf8")))
  console.log(JSON.stringify(result))
} else if (action === "sample" || action === "snapshot") {
  if (existsSync(file)) throw new Error("Keep the existing sprints.json.")
  const plan = snapshot(action === "sample" ? sample() : await readSprints())
  writeFileSync(file, JSON.stringify(plan) + "\n", { flag: "wx", mode: 0o600 })
  console.log(`Saved ${plan.shipped.length} sprint totals in ${file}.`)
} else {
  throw new Error("Choose sample, snapshot or forecast.")
}
