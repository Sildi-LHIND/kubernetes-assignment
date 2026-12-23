import type { Order, OrderFilter } from '../types'

interface OrdersTableProps {
  filter: OrderFilter
  isLoading: boolean
  orders: Order[]
}

function formatOrderTime(date: Date) {
  const isToday = date.toDateString() === new Date().toDateString()
  const time = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)

  if (isToday) return `Today, ${time}`

  const dateLabel = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(date)

  return `${dateLabel}, ${time}`
}

function OrdersTable({ filter, isLoading, orders }: OrdersTableProps) {
  return (
    <div className="table-scroll">
      <table className="orders-table">
        <thead>
          <tr>
            <th scope="col">Order</th>
            <th scope="col">Product</th>
            <th scope="col">Qty</th>
            <th scope="col">Status</th>
            <th scope="col">Created</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.id}>
              <td className="order-id">{order.id}</td>
              <td className="product-cell" title={order.failureReason ?? undefined}>
                {order.product}
              </td>
              <td>{order.quantity}</td>
              <td>
                <span className={`status-badge ${order.status.toLowerCase()}`}>
                  <span className="badge-dot" />
                  {order.status.charAt(0) + order.status.slice(1).toLowerCase()}
                </span>
              </td>
              <td className="date-cell">{formatOrderTime(new Date(order.createdAt))}</td>
            </tr>
          ))}
          {orders.length === 0 && (
            <tr>
              <td className="empty-state" colSpan={5}>
                {isLoading ? 'Loading orders…' : `No ${filter.toLowerCase()} orders yet.`}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

export default OrdersTable
