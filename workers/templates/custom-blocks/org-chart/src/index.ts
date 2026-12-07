import { Worker } from "@notionhq/workers"

const worker = new Worker()
export default worker

worker.customBlock("orgChart", {
  path: "./blocks/org-chart",
  command: "npx vite build",
  output: "dist",
  name: "Org chart",
  description:
    "Visualize people and reporting relationships in an interactive org chart.",
  icon: { type: "emoji", emoji: "🌳" },
  slashCommand: "org-chart",
  version: 1,
  dataSources: {
    people: {
      name: "People",
      description: "One row per person, with their role and manager.",
      icon: { type: "emoji", emoji: "🌳" },
      properties: {
        name: { name: "Name", type: "title" },
        person: {
          name: "Person",
          description: "The workspace member this row represents",
          type: "people",
        },
        role: {
          name: "Role",
          description: "The person's role or job title",
          type: "rich_text",
        },
        reportsTo: {
          name: "Reports to",
          description: "The workspace member who manages this person",
          type: "people",
        },
      },
    },
  },
  pages: {},
  grants: [{ action: "page.read", resource: "data_source:people" }],
})
