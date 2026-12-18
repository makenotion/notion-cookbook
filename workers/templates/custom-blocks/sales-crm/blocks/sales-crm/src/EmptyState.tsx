import type { ReactNode } from "react"

const symbols = {
  search: "M17 17l5 5M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0Z",
  add: "M12 6v12M6 12h12",
  closed: "m5.5 12 4.5 4.5 8.5-9",
  calendar:
    "M6 4h12a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3ZM8 2v4m8-4v4M3 9h18M8.5 15l2.5 2.5 4.5-5",
  history: "M4 19V9m5 10V5m5 14v-7m5 7V3",
  database:
    "M3 6a9 3.5 0 1 0 18 0 9 3.5 0 1 0-18 0Zm0 0v12c0 4.7 18 4.7 18 0V6M3 12c0 4.7 18 4.7 18 0",
}

type EmptyStateProps = {
  icon: keyof typeof symbols
  title: string
  description?: ReactNode
  children?: ReactNode
  compact?: boolean
  role?: "status" | "alert"
}

// A pair of deal cards with a different foreground mark for each view.
function EmptyArt({
  icon,
  compact,
}: Pick<EmptyStateProps, "icon" | "compact">) {
  const round = icon === "add" || icon === "closed"
  return (
    <svg
      aria-hidden="true"
      className="empty-art"
      data-tone={icon === "closed" ? "green" : "blue"}
      viewBox={compact ? "0 0 24 24" : "0 0 120 80"}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {!compact && (
        <>
          <g stroke="var(--border-strong)" strokeWidth="1.5">
            <path d="m15 24-6-2m11-4-3-6m79 23 6-2m-8-5 3-4" />
            <rect
              x="31"
              y="12"
              width="57"
              height="42"
              rx="7"
              transform="rotate(9 59 33)"
              fill="var(--bg-muted)"
            />
            <g transform="rotate(-7 50 42)">
              <rect
                x="21"
                y="21"
                width="58"
                height="43"
                rx="7"
                fill="var(--bg-elevated)"
              />
              <circle
                cx="34"
                cy="34"
                r="5"
                fill="var(--tone-bg)"
                stroke="var(--tone)"
              />
              <path
                d="M45 34h19"
                stroke="var(--content-secondary)"
                strokeWidth="2.5"
              />
              <path d="M30 47h38m-38 8h23" strokeWidth="2.5" />
            </g>
          </g>
          <path
            d="M99 9v8m-4-4h8M10 51v5m-2.5-2.5h5"
            stroke="var(--tone)"
            strokeWidth="1.7"
          />
          <circle cx="106" cy="54" r="2" fill="var(--border-strong)" />
        </>
      )}
      <g
        transform={compact ? undefined : "translate(62 35) scale(1.65)"}
        stroke="var(--tone)"
        strokeWidth={compact ? 1.8 : 1.65}
      >
        {round && <circle cx="12" cy="12" r="10" fill="var(--tone-bg)" />}
        <path
          d={symbols[icon]}
          fill={round || compact ? "none" : "var(--tone-bg)"}
        />
        {icon === "search" && (
          <path d="M7 11a4 4 0 0 1 4-4" strokeWidth="1.15" />
        )}
      </g>
    </svg>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  children,
  compact,
  role = "status",
}: EmptyStateProps) {
  const Heading = compact ? "strong" : "h2"
  return (
    <div className={compact ? "empty-state compact" : "empty-state"}>
      <EmptyArt icon={icon} compact={compact} />
      <div className="empty-copy" role={role}>
        <Heading>{title}</Heading>
        {description && <p>{description}</p>}
      </div>
      {children}
    </div>
  )
}
