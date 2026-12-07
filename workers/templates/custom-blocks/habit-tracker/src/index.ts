import { Worker } from "@notionhq/workers"

const worker = new Worker()
export default worker

worker.customBlock("habitTracker", {
  path: "./blocks/habit-tracker",
  command: "npx vite build",
  output: "dist",
  name: "Habit tracker",
  description: "Track habits and daily progress in a month-at-a-glance grid.",
  icon: { type: "emoji", emoji: "🌱" },
  slashCommand: "habit-tracker",
  version: 1,
  dataSources: {
    habits: {
      name: "Habits",
      description: "One row per habit being tracked.",
      icon: { type: "emoji", emoji: "🌱" },
      properties: {
        name: {
          name: "Name",
          type: "title",
        },
        icon: {
          name: "Icon",
          description: "An emoji shown next to the habit name, e.g. 🏃",
          type: "rich_text",
        },
        color: {
          name: "Color",
          description:
            "One of: yellow, blue, pink, green, purple, red, orange, teal",
          type: "select",
        },
      },
    },
    log: {
      name: "Habits Log",
      description:
        "One row per completed habit per day. A row's existence means the habit was done that day.",
      icon: { type: "emoji", emoji: "✅" },
      properties: {
        name: {
          name: "Name",
          type: "title",
        },
        date: {
          name: "Date",
          type: "date",
        },
        habitId: {
          name: "Habit ID",
          description: "The tracker fills this with the habit's page ID",
          type: "rich_text",
        },
      },
    },
  },
  pages: {},
  grants: [
    {
      action: "page.read",
      resource: ["data_source:habits", "data_source:log"],
    },
    {
      action: "page.insert",
      resource: ["data_source:habits", "data_source:log"],
    },
    { action: "page.archive", resource: "data_source:log" },
  ],
})
