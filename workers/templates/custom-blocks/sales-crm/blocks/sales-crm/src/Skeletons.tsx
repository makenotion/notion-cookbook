import { pipeline } from "./model"
import type { Opportunity } from "./Crm"

type SkeletonProps = {
  width?: number | string
  height?: number | string
  className?: string
}

export function Skeleton({ width, height, className = "" }: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={"skeleton " + className}
      style={{ width, height }}
    />
  )
}

export function OwnerSkeleton() {
  return (
    <span className="person">
      <Skeleton className="avatar" />
      <Skeleton width={76} />
    </span>
  )
}

function DealSkeleton() {
  return (
    <div className="deal">
      <span className="identity">
        <Skeleton width="60%" height={14} />
        <Skeleton width="48%" />
      </span>
      <span className="value">
        <Skeleton width={56} height={13} />
      </span>
      <span className="step">
        <Skeleton width="86%" />
      </span>
      <span className="card-foot">
        <OwnerSkeleton />
        <Skeleton width={38} />
      </span>
    </div>
  )
}

export function CrmSkeleton() {
  return (
    <main>
      <span role="status" className="sr">
        Loading sales pipeline…
      </span>
      <div aria-hidden="true" className="skeleton-layout">
        <header>
          <Skeleton width={145} height={22} />
          <Skeleton width={106} height={36} />
        </header>
        <div className="metrics">
          {["52%", "18%", "56%"].map((width) => (
            <div className="metric" key={width}>
              <Skeleton width="50%" height={14} className="metric-title" />
              <Skeleton width={40} className="metric-period" />
              <Skeleton className="skeleton-trend" />
              <b>
                <Skeleton width={width} height="0.86em" />
              </b>
              <small>
                <Skeleton width="66%" />
              </small>
            </div>
          ))}
        </div>
        <div className="toolbar">
          <Skeleton width={232} height={35} />
          <div className="filters">
            <Skeleton width={165} height={33} />
            <Skeleton width={132} height={33} />
          </div>
        </div>
        <figure className="funnel">
          <figcaption>
            <Skeleton width={108} height={14} />
            <Skeleton width={148} height={29} />
          </figcaption>
          <ol>
            {pipeline.map((stage) => (
              <li key={stage}>
                <Skeleton width="36%" height={13} />
                <Skeleton width="58%" />
                <Skeleton className="skeleton-funnel" />
              </li>
            ))}
          </ol>
        </figure>
        <div className="board">
          {pipeline.map((stage) => (
            <section key={stage}>
              <div className="lane">
                <Skeleton width="50%" height={22} />
                <Skeleton width={16} height={16} />
              </div>
              <div className="subtotal">
                <Skeleton width="35%" />
              </div>
              <DealSkeleton />
              <DealSkeleton />
              <DealSkeleton />
            </section>
          ))}
        </div>
      </div>
    </main>
  )
}

export function FollowUpsSkeleton({
  groups,
}: {
  groups: Record<string, Opportunity[]>
}) {
  return (
    <>
      <span role="status" className="sr">
        Loading follow-ups…
      </span>
      <div className="queue skeleton-layout" aria-hidden="true">
        <div className="schedule">
          {groups.Overdue.length > 0 && (
            <div className="week skeleton-overdue">
              <Skeleton width={88} height={13} />
              <Skeleton width={112} height={24} />
              <Skeleton width={106} />
            </div>
          )}
          <div className="week">
            <div className="week-title">
              <Skeleton width={80} height={13} />
              <Skeleton width={69} />
            </div>
            <div className="days">
              {Array.from({ length: 7 }, (_, i) => (
                <Skeleton key={i} width="65%" height={76} />
              ))}
            </div>
          </div>
        </div>
        {Object.entries(groups).map(
          ([label, rows]) =>
            rows.length > 0 && (
              <section key={label}>
                <h2>
                  <Skeleton width={82} height={25} />
                </h2>
                {rows.slice(0, 8).map((row) => (
                  <div className="follow-row" key={row.id}>
                    <DealSkeleton />
                    <Skeleton width={24} height={24} />
                  </div>
                ))}
              </section>
            )
        )}
      </div>
    </>
  )
}

export function PerformanceSkeleton() {
  return (
    <div className="performance skeleton-layout" aria-hidden="true">
      <div className="report-header">
        <Skeleton width={120} height={15} />
        <Skeleton width={224} height={29} />
      </div>
      <div className="report-summary">
        <Skeleton width={148} height={30} />
        <Skeleton width={196} height={13} />
      </div>
      <Skeleton className="won-plot" />
      <div className="won-legend">
        <Skeleton width={176} />
        <Skeleton width={176} />
      </div>
    </div>
  )
}

export function ClosedDealsSkeleton({ count }: { count: number }) {
  return (
    <>
      <span role="status" className="sr">
        Loading closed deals…
      </span>
      <PerformanceSkeleton />
      <div className="closed-list skeleton-layout" aria-hidden="true">
        <div className="report-header">
          <Skeleton width={105} height={15} />
          <Skeleton width={121} height={31} />
        </div>
        <div className="closed-columns">
          {[40, 52, 62, 50, 45].map((width) => (
            <Skeleton key={width} width={width} />
          ))}
        </div>
        {Array.from({ length: Math.min(count, 7) }, (_, i) => (
          <div className="deal" key={i}>
            <span className="identity">
              <Skeleton width="52%" height={14} />
              <Skeleton width="38%" />
            </span>
            <OwnerSkeleton />
            <Skeleton className="close-date" width={80} />
            <Skeleton className="outcome" width={56} height={21} />
            <span className="value">
              <Skeleton width={56} height={13} />
            </span>
          </div>
        ))}
      </div>
    </>
  )
}
