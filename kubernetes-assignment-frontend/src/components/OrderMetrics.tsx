import type { OrderCounts } from '../types'
import Icon from './Icon'

function OrderMetrics({ counts }: { counts: OrderCounts }) {
  return (
    <section className="metrics" aria-label="Order summary">
      <article className="metric-card">
        <div className="metric-topline">
          <span>Total orders</span>
          <span className="metric-icon neutral"><Icon name="package" /></span>
        </div>
        <strong className="metric-value">{counts.total}</strong>
        <span className="metric-caption">Stored in MongoDB</span>
      </article>
      <article className="metric-card">
        <div className="metric-topline">
          <span>Pending</span>
          <span className="metric-icon amber"><Icon name="clock" /></span>
        </div>
        <strong className="metric-value">{counts.pending}</strong>
        <span className="metric-caption">Waiting to be processed</span>
      </article>
      <article className="metric-card">
        <div className="metric-topline">
          <span>Confirmed</span>
          <span className="metric-icon green"><span className="checkmark">✓</span></span>
        </div>
        <strong className="metric-value">{counts.confirmed}</strong>
        <span className="metric-caption">Successfully processed</span>
      </article>
      <article className="metric-card">
        <div className="metric-topline">
          <span>Rejected</span>
          <span className="metric-icon red"><span className="crossmark">×</span></span>
        </div>
        <strong className="metric-value">{counts.rejected}</strong>
        <span className="metric-caption">Need a closer look</span>
      </article>
    </section>
  )
}

export default OrderMetrics
