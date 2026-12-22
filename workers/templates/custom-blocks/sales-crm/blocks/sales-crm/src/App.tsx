import {
  NotionDataSource,
  type DataSourceState,
} from "@notionhq/custom-blocks/data-sources"
import { useQuerySubscription } from "@notionhq/custom-blocks/react"
import { lazy, Suspense, useEffect, useState } from "react"
import { SyncedCrm } from "./SyncedCrm"
import { EmptyState } from "./EmptyState"
import { CrmSkeleton } from "./Skeletons"
import type { Opportunity } from "./Crm"
import { localDay, readDeal, type Deal } from "./model"

// Start downloading the controls while Notion initializes and loads the deals.
const crmModule = import("./Crm")
const Crm = lazy(() => crmModule)

const source = NotionDataSource.fromKey("deals")
const query = source.createQuery()
const dealFields: Record<keyof Deal, string> = {
  name: "Deal",
  stage: "Stage",
  amount: "Amount",
  owner: "Owner",
  contact: "Contact",
  email: "Email",
  nextStep: "Next step",
  followUp: "Follow-up",
}

const syncedSource = NotionDataSource.fromKey("syncedDeals")

export function App() {
  const [binding, setBinding] = useState<DataSourceState>({
    status: "success",
    type: "loading",
  })
  useEffect(() => syncedSource.subscribe(setBinding), [])
  if (binding.status === "error")
    return <p role="alert">{binding.error.message}</p>
  if (binding.type === "loading") return <CrmSkeleton />
  if (binding.type !== "not_bound") return <SyncedCrm source={syncedSource} />
  return <EditableCrm />
}

function EditableCrm() {
  const [binding, setBinding] = useState<DataSourceState>({
    status: "success",
    type: "loading",
  })
  useEffect(() => source.subscribe(setBinding), [])
  const result = useQuerySubscription(query, { limit: 999 })
  if (binding.status === "error")
    return <p role="alert">{binding.error.message}</p>
  if (binding.type === "loading") return <CrmSkeleton />
  if (binding.type === "unavailable")
    return (
      <EmptyState
        icon="database"
        role="alert"
        title="Deals unavailable"
        description="Check your access to the connected Deals database in Notion."
      />
    )
  if (binding.type === "not_bound")
    return (
      <EmptyState
        icon="database"
        title="Connect your deals"
        description={
          <>
            Open this block’s <strong>Data access</strong> settings and choose a
            Deals database to start tracking opportunities.
          </>
        }
      />
    )
  const missing = Object.entries(dealFields).filter(
    ([key]) => !binding.getPropertyByKey(key)
  )
  if (missing.length)
    return (
      <EmptyState
        icon="database"
        title="Finish connecting Deals"
        description={
          <>
            In <strong>Data access</strong>, map the following fields to your
            database.
            <span className="missing-fields">
              {missing.map(([key, label]) => (
                <span key={key}>{label}</span>
              ))}
            </span>
          </>
        }
      />
    )
  if (result.status === "loading") return <CrmSkeleton />
  if (result.status === "error")
    return <p role="alert">{result.error.message}</p>
  const deals: Opportunity[] = []
  for (const { data, page } of result.items) {
    const fields = readDeal(data)
    if (fields)
      deals.push({
        ...fields,
        page,
        id: page.target.pageId,
        createdDay: data.createdTime
          ? localDay(new Date(data.createdTime))
          : undefined,
      })
  }
  if (result.items.length && !deals.length)
    return (
      <EmptyState
        icon="database"
        title="Can’t display these deals"
        description="Check that you can access the Deals pages and that the fields in Data access match your database."
      />
    )
  return (
    <>
      {result.hasMore && (
        <p role="status">
          Showing only the first {result.items.length} deals. Totals and filters
          cover loaded rows only.
        </p>
      )}
      {deals.length < result.items.length && (
        <p role="status">
          Rows with inaccessible or incompatible fields are excluded from the
          pipeline and totals.
        </p>
      )}
      <Suspense fallback={<CrmSkeleton />}>
        <Crm deals={deals} source={source} />
      </Suspense>
    </>
  )
}
