import { Button } from "@base-ui/react/button"
import { Dialog } from "@base-ui/react/dialog"
import { Input } from "@base-ui/react/input"
import { Tabs } from "@base-ui/react/tabs"
import type { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import type { NotionPage } from "@notionhq/custom-blocks/pages"
import { lazy, Suspense, useEffect, useRef, useState } from "react"
import { useDirectory } from "./directory"
import { Select } from "./Select"
import { closedRows, type Close } from "./closeHistory"
import { lateLabel } from "./followUpDates"
import { MetricCards } from "./MetricCards"
import { useMetricHistory } from "./useMetricHistory"
import { PipelineFunnel } from "./PipelineFunnel"
import {
  attentionSummary,
  byDate,
  changedProperties,
  isOpen,
  localDay,
  matches,
  matchesOwner,
  followUps,
  pipeline,
  pipelineGroups,
  total,
  type Deal,
} from "./model"
import { EditorDialog } from "./EditorDialog"
import { EmptyState } from "./EmptyState"
import {
  ClosedDealsSkeleton,
  FollowUpsSkeleton,
  OwnerSkeleton,
  Skeleton,
} from "./Skeletons"

const FollowUps = lazy(() => import("./FollowUps"))
const ClosedDeals = lazy(() => import("./ClosedDeals"))

export type Opportunity = Deal & {
  id: string
  page: NotionPage
  createdDay: string | undefined
}
const views = ["Pipeline", "Follow-ups", "Closed"] as const
type View = (typeof views)[number]
const emptyViews = {
  Pipeline: {
    item: "open deals",
    icon: "add",
    title: "Your pipeline is clear",
    description:
      "All your deals are closed. Review past deals or add a new one.",
  },
  "Follow-ups": {
    item: "follow-ups",
    icon: "calendar",
    title: "No follow-ups yet",
    description:
      "Open deals appear here with their next steps and follow-up dates.",
  },
  Closed: {
    item: "closed deals",
    icon: "closed",
    title: "No closed deals yet",
    description: "Mark a deal as Won or Lost in your pipeline to see it here.",
  },
} as const
const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
})
const calendar = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
})

function useToday(deals: Opportunity[]) {
  // Pin only the built-in shell fixture. Notion page IDs are UUIDs.
  const sample =
    import.meta.env.DEV && deals.some((deal) => deal.id === "deal-1")
  const [today, setToday] = useState(() => localDay(new Date()))
  useEffect(() => {
    if (sample) return
    const timer = setInterval(() => setToday(localDay(new Date())), 60000)
    return () => clearInterval(timer)
  }, [sample])
  return sample ? "2026-12-18" : today
}

function dueLabel(date: string, today: string) {
  if (!date) return "Set a date"
  if (date === today) return "Today"
  const label = calendar.format(new Date(date + "T12:00:00"))
  return date.slice(0, 4) === today.slice(0, 4)
    ? label
    : label + ", " + date.slice(0, 4)
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase()
}

export default function Crm({
  deals,
  source,
}: {
  deals: Opportunity[]
  source: NotionDataSource
}) {
  const today = useToday(deals)
  const directory = useDirectory()
  const [owner, setOwner] = useState("")
  const [search, setSearch] = useState("")
  const [cumulative, setCumulative] = useState(false)
  const [view, setView] = useState<View>("Pipeline")
  const [saving, setSaving] = useState(false)
  const [editor, setEditor] = useState<{ deal?: Opportunity; stage?: string }>()
  const [recentCloses, setRecentCloses] = useState(new Map<string, Close>())
  const [drag, setDrag] = useState<string>()
  const [target, setTarget] = useState<string>()
  const [moving, setMoving] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const title = useRef<HTMLHeadingElement>(null)
  const searchInput = useRef<HTMLElement>(null)
  const ownerFilter = useRef<HTMLButtonElement>(null)
  const pipelineTab = useRef<HTMLElement>(null)
  const closedTab = useRef<HTMLElement>(null)
  const people = new Map(directory.people)
  for (const deal of deals) {
    for (const person of deal.owner) {
      if (!people.has(person.id))
        people.set(
          person.id,
          person.object === "group"
            ? person.name || "Team"
            : "Member " + person.id.slice(0, 6)
        )
    }
  }
  const assigned = new Set(
    deals.flatMap((deal) => deal.owner.map((person) => person.id))
  )
  if (owner && owner !== "unassigned") assigned.add(owner)
  const matching = deals.filter((deal) => matches(deal, "", search))
  const visible = matching
    .filter((deal) => matchesOwner(deal.owner, owner))
    .sort(byDate)
  const open = visible.filter(isOpen)
  const closed = visible.filter((deal) => !isOpen(deal))
  const won = closed.filter((deal) => deal.stage === "Won")
  const queue = followUps(open, today)
  const attention = attentionSummary(queue)
  const history = useMetricHistory({ deals, matching, visible, owner, today })
  const groups = pipelineGroups(open)
  const oldest = history.snapshots[history.snapshots.length - 1]

  function changeView(next: View) {
    setView(next)
    setNotice("")
    setError("")
  }

  async function move(stage: string) {
    const deal = deals.find((d) => d.id === drag)
    setDrag(undefined)
    setTarget(undefined)
    if (!deal || deal.stage === stage || moving) return
    setMoving(true)
    setError("")
    try {
      const result = await deal.page.updateByKey({
        properties: changedProperties({ ...deal, stage }, deal),
      })
      if (result.status === "error") setError(result.error.message)
      else setNotice("Moved " + deal.name + " to " + stage + ".")
    } finally {
      setMoving(false)
    }
  }

  function renderOwner(deal: Opportunity) {
    if (
      directory.initialLoading &&
      deal.owner.some(
        (person) => person.object === "user" && !directory.people.has(person.id)
      )
    ) {
      return <OwnerSkeleton />
    }
    const names = deal.owner.map((person) => people.get(person.id)).join(", ")
    return (
      <span className="person" title={names || "Unassigned"}>
        <span
          aria-hidden="true"
          className="avatar"
          data-tone={names ? undefined : "yellow"}
        >
          {names ? initials(names) : "?"}
        </span>
        <span>{names || "Unassigned"}</span>
      </span>
    )
  }

  function card(deal: Opportunity) {
    const due = deal.followUp
    return (
      <Dialog.Trigger
        key={deal.id}
        className="deal"
        draggable={!moving && view === "Pipeline"}
        onDragStart={(event) => {
          event.dataTransfer.setData("text/plain", deal.id)
          event.dataTransfer.effectAllowed = "move"
          setDrag(deal.id)
        }}
        onDragEnd={() => {
          setDrag(undefined)
          setTarget(undefined)
        }}
        onClick={() => setEditor({ deal })}
      >
        <span className="identity">
          <strong>{deal.name || "Untitled deal"}</strong>
          <span className="sub">
            {view === "Follow-ups" && deal.stage && deal.stage + " · "}
            {deal.contact || deal.email || "No contact"}
          </span>
        </span>
        <span className="value">
          {deal.amount === null ? "No value" : money.format(deal.amount)}
        </span>
        <span className="step">{deal.nextStep || "Add a next step"}</span>
        <span className="card-foot">
          {renderOwner(deal)}
          <span
            className="due"
            title={due || undefined}
            data-when={
              !due
                ? "missing"
                : due < today
                  ? "late"
                  : due === today
                    ? "today"
                    : "later"
            }
          >
            {due && due < today && <span className="sr">Overdue </span>}
            {view === "Follow-ups" && due && due < today
              ? lateLabel(due, today)
              : dueLabel(due, today)}
          </span>
        </span>
      </Dialog.Trigger>
    )
  }

  function renderEmptyView() {
    const isClosed = view === "Closed"
    const { item, ...empty } = emptyViews[view]
    const term = search.trim()
    const hasDeals = deals.some((deal) =>
      isClosed ? !isOpen(deal) : isOpen(deal)
    )
    if (hasDeals && (owner || term)) {
      let description =
        "Try another owner or clear the filter to see all " + item + "."
      if (term) {
        description = owner
          ? "Try a different search or choose another owner."
          : "Try a different deal name, contact, or next step."
      } else if (owner === "unassigned") {
        description = isClosed
          ? "Every closed deal has an owner."
          : "Every open deal has an owner."
      }
      return (
        <EmptyState
          icon="search"
          title={"No matching " + item}
          description={description}
        >
          <Button
            onClick={() => {
              setOwner("")
              setSearch("")
              const control = term ? searchInput : ownerFilter
              control.current?.focus({ preventScroll: true })
            }}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M2 2.5V7h4.5M2 7a6 6 0 1 1 1.4 5.2" />
            </svg>
            {owner ? "Clear filters" : "Clear search"}
          </Button>
        </EmptyState>
      )
    }
    return (
      <EmptyState {...empty}>
        <Button
          onClick={() => {
            if (!visible.length) {
              setOwner("")
              setSearch("")
            }
            changeView(isClosed ? "Pipeline" : "Closed")
            const tab = isClosed ? pipelineTab : closedTab
            tab.current?.focus({ preventScroll: true })
          }}
        >
          {isClosed ? "View pipeline" : "View closed deals"}
        </Button>
      </EmptyState>
    )
  }

  function renderView() {
    if (view === "Closed" ? !closed.length : !open.length)
      return renderEmptyView()
    return view === "Follow-ups" ? (
      <Suspense fallback={<FollowUpsSkeleton groups={queue} />}>
        <FollowUps
          groups={queue}
          today={today}
          money={money}
          renderDeal={card}
        />
      </Suspense>
    ) : view === "Closed" ? (
      <Suspense fallback={<ClosedDealsSkeleton count={closed.length} />}>
        <ClosedDeals
          rows={closedRows(closed, history.snapshots, recentCloses)}
          historyLoading={history.loading}
          historyStart={oldest && localDay(new Date(oldest.time))}
          money={money}
          today={today}
          renderOwner={renderOwner}
          onEdit={(deal) => setEditor({ deal })}
        />
      </Suspense>
    ) : (
      <>
        <PipelineFunnel
          groups={groups}
          money={money}
          cumulative={cumulative}
          setCumulative={setCumulative}
        />
        <div className="board">
          {groups.map(({ stage, tone, rows }) => {
            const canDrop = Boolean(drag) && stage !== "Other"
            const create = pipeline.includes(stage) && (
              <Dialog.Trigger
                className={rows.length ? undefined : "new-in-stage"}
                aria-label={"New deal in " + stage}
                onClick={() => setEditor({ stage })}
              >
                <span aria-hidden="true">＋</span>
                {!rows.length && "New deal"}
              </Dialog.Trigger>
            )
            return (
              <section
                key={stage}
                data-tone={tone}
                className={target === stage ? "over" : ""}
                onDragOver={(e) => {
                  if (canDrop) {
                    e.preventDefault()
                    setTarget(stage)
                  }
                }}
                onDrop={(e) => {
                  if (canDrop) {
                    e.preventDefault()
                    void move(stage)
                  }
                }}
              >
                <div className="lane">
                  <h2>
                    <span>{stage}</span>
                    <small>{rows.length}</small>
                  </h2>
                  {rows.length > 0 && create}
                </div>
                <div className="subtotal">{money.format(total(rows))}</div>
                {rows.length ? rows.map(card) : create}
              </section>
            )
          })}
        </div>
      </>
    )
  }

  const newDeal = (
    <Dialog.Trigger className="primary" onClick={() => setEditor({})}>
      ＋ New deal
    </Dialog.Trigger>
  )

  return (
    <Dialog.Root
      open={!!editor}
      onOpenChange={(open, details) => {
        if (saving) details.cancel()
        else if (!open) setEditor(undefined)
      }}
    >
      <main>
        <header>
          <h1 tabIndex={-1} ref={title}>
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M3 20V12M9 20V5M15 20V9M21 20V3" />
            </svg>{" "}
            Sales CRM
          </h1>
          {deals.length > 0 && newDeal}
        </header>
        {!deals.length ? (
          <EmptyState
            icon="add"
            title="Start your pipeline"
            description="Add a deal to track its value, assign an owner, and plan your first follow-up."
          >
            {newDeal}
          </EmptyState>
        ) : (
          <>
            <MetricCards
              history={history}
              current={{
                pipeline: total(open),
                attention: attention.total,
                won: total(won),
              }}
              openCount={open.length}
              attentionCaption={attention.caption}
              wonCount={won.length}
              lostCount={closed.length - won.length}
              money={money}
            />
            {history.notice && (
              <p className="sub" role="status">
                {history.notice}
              </p>
            )}
            <Tabs.Root
              value={view}
              onValueChange={(value) => changeView(value as View)}
            >
              <div className="toolbar">
                <Tabs.List
                  className="switch"
                  aria-label="Deal views"
                  activateOnFocus
                >
                  {views.map((tab) => {
                    const overdue =
                      tab === "Follow-ups" ? queue.Overdue.length : 0
                    return (
                      <Tabs.Tab
                        key={tab}
                        ref={
                          tab === "Pipeline"
                            ? pipelineTab
                            : tab === "Closed"
                              ? closedTab
                              : undefined
                        }
                        value={tab}
                        aria-description={
                          overdue ? overdue + " overdue" : undefined
                        }
                      >
                        {tab}
                        {overdue > 0 && (
                          <span className="overdue-dot" aria-hidden="true" />
                        )}
                      </Tabs.Tab>
                    )
                  })}
                </Tabs.List>
                <div className="filters">
                  <Input
                    ref={searchInput}
                    type="search"
                    aria-label="Search deals"
                    placeholder="Search deals…"
                    value={search}
                    onValueChange={(next) => {
                      setSearch(next)
                      setNotice("")
                    }}
                  />
                  {directory.initialLoading ? (
                    <Skeleton width={132} height={33} className="select" />
                  ) : (
                    <Select
                      ref={ownerFilter}
                      aria-label="Filter by owner"
                      value={owner}
                      onValueChange={(next) => {
                        setOwner(next)
                        setNotice("")
                      }}
                      items={[
                        { value: "", label: "All owners" },
                        ...(directory.viewerId
                          ? [{ value: directory.viewerId, label: "My deals" }]
                          : []),
                        { value: "unassigned", label: "Unassigned" },
                        ...[...assigned]
                          .filter((id) => id !== directory.viewerId)
                          .map((id) => ({
                            value: id,
                            label: people.get(id) || "Previous owner",
                          })),
                      ]}
                    />
                  )}
                </div>
              </div>
              {error && <p role="alert">{error}</p>}
              <span className="sr" role="status">
                {moving ? "Moving deal…" : notice}
              </span>
              {views.map((tab) => (
                <Tabs.Panel key={tab} value={tab} keepMounted>
                  {tab === view && renderView()}
                </Tabs.Panel>
              ))}
            </Tabs.Root>
          </>
        )}
      </main>
      <Dialog.Portal>
        {editor && (
          <EditorDialog
            saving={saving}
            setSaving={setSaving}
            source={source}
            initial={editor.deal}
            stage={editor.stage}
            current={deals.find((d) => d.id === editor.deal?.id)}
            directory={directory}
            onClose={(saved) => {
              setEditor(undefined)
              setError("")
              if (saved) {
                // Use the actual save day while waiting for the automation.
                // The local shell has no automation, so this lasts until reload.
                if (saved.stage !== editor.deal?.stage) {
                  setRecentCloses((previous) => {
                    const next = new Map(previous)
                    if (isOpen(saved)) next.delete(saved.id)
                    else next.set(saved.id, { day: today, stage: saved.stage })
                    return next
                  })
                }
                if (!isOpen(saved)) setView("Closed")
                else if (!editor.deal || view === "Closed") setView("Pipeline")
                if (!matches(saved, owner, search)) {
                  setOwner("")
                  setSearch("")
                }
                setNotice(saved.name + " saved.")
              }
              // A save can move the original card to a different lane or view.
              requestAnimationFrame(() => {
                if (document.activeElement === document.body)
                  title.current?.focus({ preventScroll: true })
              })
            }}
          />
        )}
      </Dialog.Portal>
    </Dialog.Root>
  )
}
