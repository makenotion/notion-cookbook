import { Button } from "@base-ui/react/button"
import { Field } from "@base-ui/react/field"
import { Input } from "@base-ui/react/input"
import { Popover } from "@base-ui/react/popover"
import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"
import { Toast } from "@base-ui/react/toast"
import { Toggle } from "@base-ui/react/toggle"
import { ToggleGroup } from "@base-ui/react/toggle-group"
import { useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { observeBlockViewport, useBlockBoundary } from "./observeBlockViewport"
import { EmptyState } from "./EmptyState"
import type { Opportunity } from "./Crm"
import { changedProperties, total } from "./model"
import { lateLabel, nextSevenDays, offsetDay } from "./followUpDates"

const weekday = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  timeZone: "UTC",
})
const shortDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
})
const fullDate = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
})

function CalendarIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      fill="none"
    >
      <rect x="1.75" y="3" width="12.5" height="11.5" rx="2" />
      <path d="M5 1.5v3M11 1.5v3M2 6.5h12M8 9v3M6.5 10.5h3" />
    </svg>
  )
}

type FollowUpsProps = {
  groups: Record<string, Opportunity[]>
  today: string
  money: Intl.NumberFormat
  renderDeal: (deal: Opportunity) => ReactNode
}

export default function FollowUps(props: FollowUpsProps) {
  return (
    <Toast.Provider limit={1} timeout={4000}>
      <Queue {...props} />
      <Toast.Portal>
        <ScheduleToasts />
      </Toast.Portal>
    </Toast.Provider>
  )
}

function ScheduleToasts() {
  const { toasts } = Toast.useToastManager()
  const viewport = useRef<HTMLDivElement>(null)
  const visible = toasts.length > 0
  useLayoutEffect(() => {
    const element = viewport.current
    if (!visible || !element) return
    return observeBlockViewport(element, (_, bottom) => {
      element.style.bottom =
        Math.max(0, window.innerHeight - bottom) + 16 + "px"
    })
  }, [visible])

  return (
    <Toast.Viewport ref={viewport} className="queue-message">
      {toasts.map((toast) => (
        <Toast.Root key={toast.id} toast={toast} className="schedule-toast">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20">
            <circle cx="10" cy="10" r="10" fill="var(--green-bg)" />
            <path
              d="m5.5 10 3 3 6-6"
              fill="none"
              stroke="var(--green)"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <Toast.Title render={<span />} />
        </Toast.Root>
      ))}
    </Toast.Viewport>
  )
}

function Queue({ groups, today, money, renderDeal }: FollowUpsProps) {
  const [filter, setFilter] = useState("")
  const [editing, setEditing] = useState<Opportunity>()
  const [date, setDate] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const toast = Toast.useToastManager()
  const heading = useRef<HTMLDivElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const dateInput = useRef<HTMLElement>(null)
  const boundary = useBlockBoundary()

  const overdue = groups.Overdue
  const dayFilter = filter === "overdue" ? "" : filter
  if (filter === "overdue" && !overdue.length) setFilter("")

  const deals = Object.values(groups).flat()
  const current = editing && deals.find((deal) => deal.id === editing.id)
  const visibleGroups = Object.entries(groups)
    .map(([label, rows]) => {
      const visible = rows.filter((deal) => {
        if (filter === "overdue") return label === "Overdue"
        return !filter || deal.followUp === filter
      })
      return { label, rows: visible }
    })
    .filter((group) => group.rows.length)
  const days = nextSevenDays(deals, today)
  const peak = Math.max(1, ...days.map((day) => day.count))
  const dueSoon = days.reduce((sum, day) => sum + day.count, 0)

  function toggleFilter(next: string) {
    setFilter(filter === next ? "" : next)
    setEditing(undefined)
  }

  async function save(deal: Opportunity) {
    if (saving || !editing || !date || date === editing.followUp) return
    if (deal.followUp !== editing.followUp) {
      setError("The follow-up date changed. Reopen the calendar to review it.")
      return
    }
    setSaving(true)
    setError("")
    try {
      const result = await deal.page.updateByKey({
        properties: changedProperties({ ...deal, followUp: date }, deal),
      })
      if (result.status === "error") {
        setError(result.error.message)
        return
      }
      // Saving can move the row to another group after the popover closes.
      returnFocus.current = heading.current
      setEditing(undefined)
      toast.add({
        title: (
          <>
            <strong>{deal.name || "Deal"}</strong> scheduled for{" "}
            {fullDate.format(Date.parse(date))}.
          </>
        ),
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="queue">
      <div
        className="schedule"
        ref={heading}
        tabIndex={-1}
        role="group"
        aria-label="Filter follow-ups by due date"
      >
        {overdue.length > 0 && (
          <Toggle
            className="overdue-summary"
            data-tone="red"
            title="Show deals with overdue follow-ups"
            pressed={filter === "overdue"}
            onPressedChange={() => toggleFilter("overdue")}
          >
            <span>
              <svg
                aria-hidden="true"
                width="15"
                height="15"
                viewBox="0 0 18 18"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                fill="none"
              >
                <circle cx="9" cy="9" r="7.25" />
                <path d="M9 5.5v4M9 12.5v.1" />
              </svg>
              {overdue.length} overdue
            </span>
            <b data-content-theme="red">{money.format(total(overdue))}</b>
            <small>Oldest is {lateLabel(overdue[0].followUp, today)}</small>
          </Toggle>
        )}
        {!dueSoon && !dayFilter ? (
          <div className="week week-clear">
            <CalendarIcon />
            <strong>Next 7 days</strong>
            <span>No follow-ups scheduled</span>
          </div>
        ) : (
          <div className="week">
            <div className="week-title">
              <strong>Next 7 days</strong>
              <small>{dueSoon} scheduled</small>
            </div>
            <ToggleGroup
              className="days"
              aria-label="Next 7 days"
              value={dayFilter ? [dayFilter] : []}
              onValueChange={(dates) => toggleFilter(dates[0] ?? "")}
            >
              {days.map(({ date, count }, i) => (
                <Toggle
                  key={date}
                  aria-description={
                    fullDate.format(Date.parse(date)) +
                    ", " +
                    count +
                    (count === 1 ? " follow-up" : " follow-ups")
                  }
                  value={date}
                  disabled={!count && filter !== date}
                >
                  <span className="day-plot">
                    <b>{count}</b>
                    <span
                      className="day-bar"
                      style={{ height: (count / peak) * 32 }}
                    />
                  </span>
                  <span className="day-label">
                    {i === 0 ? "Today" : weekday.format(Date.parse(date))}
                    <span className="day-number"> {Number(date.slice(8))}</span>
                  </span>
                </Toggle>
              ))}
            </ToggleGroup>
          </div>
        )}
      </div>
      {filter && visibleGroups.length > 0 && (
        <Button
          className="queue-filter"
          data-tone={filter === "overdue" ? "red" : "blue"}
          onClick={() => toggleFilter("")}
        >
          {filter === "overdue"
            ? "Overdue"
            : fullDate.format(Date.parse(filter))}{" "}
          <span aria-hidden="true">×</span>
          <span className="sr"> Clear date filter</span>
        </Button>
      )}
      <Popover.Root
        open={!!current}
        onOpenChange={(open, details) => {
          if (saving) details.cancel()
          else if (!open) setEditing(undefined)
        }}
      >
        {visibleGroups.map(({ label, rows }) => (
          <section
            key={label}
            className={label === "Overdue" ? "late-group" : undefined}
          >
            <h2
              data-tone={
                label === "Today"
                  ? "blue"
                  : label === "Overdue"
                    ? "red"
                    : undefined
              }
            >
              {label} <small>{rows.length}</small>
            </h2>
            {rows.map((deal) => {
              const action = deal.followUp ? "Reschedule" : "Set date"
              return (
                <div key={deal.id} className="follow-row">
                  {renderDeal(deal)}
                  <Popover.Trigger
                    className="calendar-button"
                    title={action}
                    aria-label={
                      action + " for " + (deal.name || "Untitled deal")
                    }
                    disabled={saving}
                    onClick={() => {
                      returnFocus.current = null
                      toast.close()
                      setEditing(deal)
                      setDate(deal.followUp || today)
                      setError("")
                    }}
                  >
                    <CalendarIcon />
                  </Popover.Trigger>
                </div>
              )
            })}
          </section>
        ))}
        {editing && current && (
          <Popover.Portal key={editing.id}>
            <Popover.Positioner {...boundary} align="end" sideOffset={6}>
              <Popover.Popup
                className="reschedule"
                initialFocus={dateInput}
                finalFocus={() => returnFocus.current}
                aria-label={"Schedule " + (current.name || "Untitled deal")}
              >
                <Field.Root className="field" disabled={saving}>
                  <Field.Label>Follow-up date</Field.Label>
                  <Input
                    ref={dateInput}
                    type="date"
                    value={date}
                    onValueChange={setDate}
                  />
                </Field.Root>
                <RadioGroup
                  aria-label="Quick dates"
                  value={date}
                  onValueChange={setDate}
                  disabled={saving}
                >
                  {Object.entries({
                    Today: 0,
                    Tomorrow: 1,
                    "In a week": 7,
                  }).map(([name, offset]) => {
                    const preset = offsetDay(today, offset)
                    return (
                      <Radio.Root
                        key={name}
                        value={preset}
                        nativeButton
                        render={<Button />}
                      >
                        {name}
                        <span>{shortDate.format(Date.parse(preset))}</span>
                      </Radio.Root>
                    )
                  })}
                </RadioGroup>
                {error && <div role="alert">{error}</div>}
                <footer>
                  <Popover.Close className="cancel" disabled={saving}>
                    Cancel
                  </Popover.Close>
                  <Button
                    className="primary"
                    disabled={!date || saving || date === editing.followUp}
                    onClick={() => void save(current)}
                  >
                    {saving ? "Saving…" : "Save"}
                  </Button>
                </footer>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        )}
      </Popover.Root>
      {dayFilter && !visibleGroups.length && (
        <EmptyState
          icon="calendar"
          title={"No follow-ups on " + fullDate.format(Date.parse(dayFilter))}
          description={
            dueSoon
              ? "Choose another day or see all follow-ups."
              : "See all follow-ups to find your next step."
          }
        >
          <Button
            onClick={() => {
              toggleFilter("")
              heading.current?.focus({ preventScroll: true })
            }}
          >
            Show all follow-ups
          </Button>
        </EmptyState>
      )}
    </div>
  )
}
