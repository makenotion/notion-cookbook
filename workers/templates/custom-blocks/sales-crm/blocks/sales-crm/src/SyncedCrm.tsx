import { Input } from "@base-ui/react/input"
import type { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import { useQuerySubscription } from "@notionhq/custom-blocks/react"
import { useMemo, useState } from "react"
import { EmptyState } from "./EmptyState"
import { Select } from "./Select"
import { CrmSkeleton } from "./Skeletons"
import { readSyncedDeal } from "./syncedDeals"

export function SyncedCrm({ source }: { source: NotionDataSource }) {
  const query = useMemo(() => source.createQuery(), [source])
  const result = useQuerySubscription(query, { limit: 999 })
  const [search, setSearch] = useState("")
  const [view, setView] = useState("all")
  const [owner, setOwner] = useState("")
  if (result.status === "loading") return <CrmSkeleton />
  if (result.status === "error")
    return <p role="alert">{result.error.message}</p>
  const deals = result.items.flatMap(({ data, page }) => {
    const deal = readSyncedDeal(data)
    return deal ? [{ ...deal, id: page.target.pageId }] : []
  })
  const visible = deals.filter(
    (deal) =>
      (view === "all" || (view === "open" ? !deal.closed : deal.closed)) &&
      (!owner || deal.owner === owner) &&
      [deal.name, deal.owner, deal.stage]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase())
  )
  const stages = [...new Set(visible.map((deal) => deal.stage))]
  const total = visible.reduce((sum, deal) => sum + (deal.amount ?? 0), 0)
  const won = visible.filter((deal) => deal.won)
  const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 })
  return (
    <main>
      <header>
        <h1>Salesforce CRM</h1>
        <span className="sub">Read-only · Synced from Salesforce</span>
      </header>
      <p className="sub">
        Edit deals in Salesforce. Changes sync to Notion every five minutes. For
        single-currency Salesforce accounts. Amounts use the source account’s
        currency.
      </p>
      {result.hasMore && (
        <p role="status">
          Showing the first {result.items.length} deals. Totals and filters
          cover loaded rows only.
        </p>
      )}
      {deals.length < result.items.length && (
        <p role="alert">
          Some deals could not be displayed. Check database access and field
          mappings.
        </p>
      )}
      <div className="metrics">
        <div className="metric" data-tone="blue">
          <span className="metric-title">Total deal value</span>
          <b>{amount.format(total)}</b>
          <small>{visible.length} deals</small>
        </div>
        <div className="metric" data-tone="green">
          <span className="metric-title">Closed won</span>
          <b>
            {amount.format(
              won.reduce((sum, deal) => sum + (deal.amount ?? 0), 0)
            )}
          </b>
          <small>{won.length} deals</small>
        </div>
      </div>
      <div className="toolbar">
        <Input
          type="search"
          aria-label="Search deals"
          placeholder="Search deals…"
          value={search}
          onValueChange={setSearch}
        />
        <div className="filters">
          <Select
            aria-label="Filter by status"
            value={view}
            onValueChange={setView}
            items={[
              { value: "all", label: "All opportunities" },
              { value: "open", label: "Open opportunities" },
              { value: "closed", label: "Closed opportunities" },
            ]}
          />
          <Select
            aria-label="Filter by owner"
            value={owner}
            onValueChange={setOwner}
            items={[
              { value: "", label: "All owners" },
              ...[
                ...new Set(deals.map((deal) => deal.owner).filter(Boolean)),
              ].map((value) => ({ value, label: value })),
            ]}
          />
        </div>
      </div>
      {!visible.length ? (
        <EmptyState
          icon="search"
          title="No deals to show"
          description={
            deals.length
              ? "Try another search or filter."
              : "Deals will appear here after the Salesforce sync completes."
          }
        />
      ) : (
        <div className="board">
          {stages.map((stage) => {
            const rows = visible.filter((deal) => deal.stage === stage)
            return (
              <section key={stage} data-tone="blue">
                <div className="lane">
                  <h2>
                    <span>{stage}</span>
                    <small>{rows.length}</small>
                  </h2>
                </div>
                <div className="subtotal">
                  {amount.format(
                    rows.reduce((sum, deal) => sum + (deal.amount ?? 0), 0)
                  )}
                </div>
                {rows.map((deal) => (
                  <article key={deal.id} className="deal">
                    <span className="identity">
                      <strong>{deal.name || "Untitled deal"}</strong>
                      <span className="sub">{deal.stage}</span>
                    </span>
                    <span className="value">
                      {deal.amount === null
                        ? "No value"
                        : amount.format(deal.amount)}
                    </span>
                    <span className="card-foot">
                      <span>{deal.owner || "Unassigned"}</span>
                      <span>{deal.closeDate || "No close date"}</span>
                    </span>
                    {deal.link && (
                      <a
                        href={deal.link}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open in Salesforce
                      </a>
                    )}
                  </article>
                ))}
              </section>
            )
          })}
        </div>
      )}
    </main>
  )
}
