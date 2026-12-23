import type { Order, OrderCounts, OrderFilter } from '../types'
import OrderFilters from './OrderFilters'
import OrdersTable from './OrdersTable'

interface OrdersPanelProps {
  counts: OrderCounts
  error: string
  filter: OrderFilter
  isLoading: boolean
  onFilterChange: (filter: OrderFilter) => void
  orders: Order[]
}

function OrdersPanel({ counts, error, filter, isLoading, onFilterChange, orders }: OrdersPanelProps) {
  const visibleOrders =
    filter === 'ALL' ? orders : orders.filter((order) => order.status === filter)

  return (
    <section className="panel orders-panel" id="orders">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">YOUR WORKSPACE</p>
          <h2>Recent orders</h2>
        </div>
        <span className="order-total">{counts.total} total</span>
      </div>

      {error && <p className="orders-error" role="alert">{error} Retrying automatically.</p>}
      <OrderFilters counts={counts} filter={filter} onFilterChange={onFilterChange} />
      <OrdersTable filter={filter} isLoading={isLoading} orders={visibleOrders} />

      <div className="panel-note">
        <span className="note-dot" />
        Orders are stored in MongoDB; statuses refresh automatically.
      </div>
    </section>
  )
}

export default OrdersPanel
