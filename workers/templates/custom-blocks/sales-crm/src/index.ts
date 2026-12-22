import { Worker } from "@notionhq/workers"

const worker = new Worker()
export default worker

worker.customBlock("salesCrm", {
  path: "./blocks/sales-crm",
  command: "npx vite build",
  output: "dist",
  name: "Sales CRM",
  description: "Track deals, assign owners, and prioritize sales follow-ups.",
  icon: {
    type: "emoji",
    emoji: "🤝",
  },
  slashCommand: "sales-crm",
  version: 1,
  dataSources: {
    syncedDeals: {
      name: "Synced deals",
      description: "Optional read-only CRM data imported from Salesforce.",
      properties: {
        name: { name: "Name", type: "title" },
        stage: { name: "Stage", type: "select" },
        amount: { name: "Amount", type: "number" },
        owner: { name: "Owner", type: "rich_text" },
        closed: { name: "Is Closed", type: "checkbox" },
        closeDate: { name: "Close Date", type: "date" },
        won: { name: "Is Won", type: "checkbox" },
        link: { name: "Opportunity Link", type: "url" },
      },
    },
    deals: {
      name: "Deals",
      description: "One row per sales opportunity.",
      icon: {
        type: "emoji",
        emoji: "🤝",
      },
      properties: {
        name: {
          name: "Deal",
          type: "title",
        },
        stage: {
          name: "Stage",
          type: "select",
          description: "Use Lead, Qualified, Proposal, Negotiation, Won, Lost.",
        },
        amount: {
          name: "Amount",
          type: "number",
          description: "Deal value in USD.",
        },
        owner: {
          name: "Owner",
          type: "people",
          description: "The teammate responsible for the next step.",
        },
        contact: {
          name: "Contact",
          type: "rich_text",
        },
        email: {
          name: "Email",
          type: "email",
        },
        nextStep: {
          name: "Next step",
          type: "rich_text",
        },
        followUp: {
          name: "Follow-up",
          type: "date",
        },
      },
    },
    history: {
      name: "Deal history",
      description: "Optional snapshots added by a Deals database automation.",
      icon: { type: "emoji", emoji: "🕒" },
      properties: {
        stage: {
          name: "Stage",
          type: "title",
          description: "Stage when the snapshot was taken.",
        },
        deal: {
          name: "Deal",
          type: "relation",
          description: "One-way relation to Deals.",
        },
        captured: { name: "Captured", type: "created_time" },
        amount: { name: "Amount", type: "number" },
        owner: { name: "Owner", type: "people" },
        followUp: { name: "Follow-up", type: "date" },
        hasNextStep: { name: "Has next step", type: "checkbox" },
      },
    },
  },
  pages: {},
  grants: [
    {
      action: "page.read",
      resource: [
        "data_source:deals",
        "data_source:history",
        "data_source:syncedDeals",
      ],
    },
    {
      action: "page.insert",
      resource: "data_source:deals",
    },
    {
      action: "page.update",
      resource: "data_source:deals",
    },
    {
      action: "user.read",
      resource: "workspace",
    },
  ],
})
