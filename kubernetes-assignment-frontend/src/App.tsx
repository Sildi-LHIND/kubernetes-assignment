import { useState, type FormEvent } from 'react'
import './App.css'

type OrderStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED'

type Order = {
  id: string
  product: string
  quantity: number
  status: OrderStatus
  createdAt: Date
}

type OrderFilter = 'ALL' | OrderStatus

const initialOrders: Order[] = [
  {
    id: 'ORD-1042',
    product: 'Everyday ceramic mug',
    quantity: 2,
    status: 'CONFIRMED',
    createdAt: new Date(Date.now() - 1000 * 60 * 12),
  },
  {
    id: 'ORD-1041',
    product: 'Canvas carry-all',
    quantity: 4,
    status: 'PENDING',
    createdAt: new Date(Date.now() - 1000 * 60 * 29),
  },
  {
    id: 'ORD-1040',
    product: 'Studio desk lamp',
    quantity: 11,
    status: 'REJECTED',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 2),
  },
  {
    id: 'ORD-1039',
    product: 'broken',
    quantity: 1,
    status: 'PENDING',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 5),
  },
]

const filters: { label: string; value: OrderFilter }[] = [
  { label: 'All orders', value: 'ALL' },
  { label: 'Pending', value: 'PENDING' },
  { label: 'Confirmed', value: 'CONFIRMED' },
  { label: 'Rejected', value: 'REJECTED' },
]

function Icon({ name }: { name: 'grid' | 'package' | 'plus' | 'arrow' | 'clock' }) {
  const paths = {
    grid: (
      <>
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
      </>
    ),
    package: (
      <>
        <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
        <path d="m4.5 7.5 7.5 4 7.5-4M12 12v9m-4-16.5 8 4.5" />
      </>
    ),
    plus: <path d="M12 5v14m-7-7h14" />,
    arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
  }

  return (
    <svg
      aria-hidden="true"
      className="icon"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
      viewBox="0 0 24 24"
    >
      {paths[name]}
    </svg>
  )
}

function formatOrderTime(date: Date) {
  const today = new Date()
  const isToday = date.toDateString() === today.toDateString()
  const time = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)

  if (isToday) return `Today, ${time}`

  return `${new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(date)}, ${time}`
}

function App() {
  const [orders, setOrders] = useState(initialOrders)
  const [filter, setFilter] = useState<OrderFilter>('ALL')
  const [product, setProduct] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')

  const pendingCount = orders.filter((order) => order.status === 'PENDING').length
  const confirmedCount = orders.filter((order) => order.status === 'CONFIRMED').length
  const rejectedCount = orders.filter((order) => order.status === 'REJECTED').length
  const visibleOrders =
    filter === 'ALL' ? orders : orders.filter((order) => order.status === filter)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedProduct = product.trim()
    const parsedQuantity = Number(quantity)

    if (!trimmedProduct) {
      setFormError('Enter a product name to create an order.')
      return
    }

    if (!Number.isSafeInteger(parsedQuantity) || parsedQuantity < 1) {
      setFormError('Quantity must be a whole number greater than zero.')
      return
    }

    const orderNumber = 1043 + orders.length - initialOrders.length
    setOrders((currentOrders) => [
      {
        id: `ORD-${orderNumber}`,
        product: trimmedProduct,
        quantity: parsedQuantity,
        status: 'PENDING',
        createdAt: new Date(),
      },
      ...currentOrders,
    ])
    setProduct('')
    setQuantity('1')
    setFormError('')
    setNotice('Order added to this preview.')
    window.setTimeout(() => setNotice(''), 3500)
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#overview" aria-label="Parcel home">
          <span className="brand-mark">
            <Icon name="package" />
          </span>
          <span className="brand-name">parcel<span>.</span></span>
        </a>

        <p className="sidebar-label">WORKSPACE</p>
        <nav className="side-nav" aria-label="Main navigation">
          <a className="nav-link active" href="#overview">
            <Icon name="grid" />
            <span>Overview</span>
          </a>
          <a className="nav-link" href="#orders">
            <Icon name="package" />
            <span>Orders</span>
            <span className="nav-count">{orders.length}</span>
          </a>
          <a className="nav-link" href="#new-order">
            <Icon name="plus" />
            <span>New order</span>
          </a>
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-status">
            <span className="status-indicator" />
            <div>
              <strong>Local preview</strong>
              <span>Backend not connected</span>
            </div>
          </div>
          <p className="sidebar-footnote">Order processing workspace</p>
        </div>
      </aside>

      <main className="main-content" id="overview">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <strong>Overview</strong>
          </div>
          <div className="preview-chip">
            <span className="status-indicator" />
            Preview mode
          </div>
        </header>

        <div className="page-content">
          <section className="page-heading">
            <div>
              <p className="eyebrow">ORDER OPERATIONS</p>
              <h1>Good morning<span className="heading-period">.</span></h1>
              <p className="page-description">
                Keep an eye on incoming orders and what needs your attention.
              </p>
            </div>
            <a className="primary-button heading-button" href="#new-order">
              <Icon name="plus" />
              Create order
            </a>
          </section>

          <section className="metrics" aria-label="Order summary">
            <article className="metric-card">
              <div className="metric-topline">
                <span>Total orders</span>
                <span className="metric-icon neutral"><Icon name="package" /></span>
              </div>
              <strong className="metric-value">{orders.length}</strong>
              <span className="metric-caption">In this preview</span>
            </article>
            <article className="metric-card">
              <div className="metric-topline">
                <span>Pending</span>
                <span className="metric-icon amber"><Icon name="clock" /></span>
              </div>
              <strong className="metric-value">{pendingCount}</strong>
              <span className="metric-caption">Waiting to be processed</span>
            </article>
            <article className="metric-card">
              <div className="metric-topline">
                <span>Confirmed</span>
                <span className="metric-icon green"><span className="checkmark">✓</span></span>
              </div>
              <strong className="metric-value">{confirmedCount}</strong>
              <span className="metric-caption">Successfully processed</span>
            </article>
            <article className="metric-card">
              <div className="metric-topline">
                <span>Rejected</span>
                <span className="metric-icon red"><span className="crossmark">×</span></span>
              </div>
              <strong className="metric-value">{rejectedCount}</strong>
              <span className="metric-caption">Need a closer look</span>
            </article>
          </section>

          <div className="workspace-grid">
            <section className="panel orders-panel" id="orders">
              <div className="panel-heading">
                <div>
                  <p className="eyebrow">YOUR WORKSPACE</p>
                  <h2>Recent orders</h2>
                </div>
                <span className="order-total">{orders.length} total</span>
              </div>

              <div className="filter-row" role="group" aria-label="Filter orders">
                {filters.map((item) => (
                  <button
                    className={`filter-button${filter === item.value ? ' selected' : ''}`}
                    key={item.value}
                    onClick={() => setFilter(item.value)}
                    type="button"
                  >
                    {item.label}
                    {item.value === 'ALL' && <span>{orders.length}</span>}
                    {item.value === 'PENDING' && <span>{pendingCount}</span>}
                  </button>
                ))}
              </div>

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
                    {visibleOrders.map((order) => (
                      <tr key={order.id}>
                        <td className="order-id">{order.id}</td>
                        <td className="product-cell">{order.product}</td>
                        <td>{order.quantity}</td>
                        <td>
                          <span className={`status-badge ${order.status.toLowerCase()}`}>
                            <span className="badge-dot" />
                            {order.status.charAt(0) + order.status.slice(1).toLowerCase()}
                          </span>
                        </td>
                        <td className="date-cell">{formatOrderTime(order.createdAt)}</td>
                      </tr>
                    ))}
                    {visibleOrders.length === 0 && (
                      <tr>
                        <td className="empty-state" colSpan={5}>
                          No {filter.toLowerCase()} orders yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="panel-note">
                <span className="note-dot" />
                Preview data is temporary and resets when you refresh.
              </div>
            </section>

            <aside className="panel create-panel" id="new-order">
              <div className="panel-heading create-heading">
                <div>
                  <p className="eyebrow">QUICK ACTION</p>
                  <h2>Create an order</h2>
                </div>
                <span className="create-icon"><Icon name="plus" /></span>
              </div>

              <p className="form-intro">
                Add an order to the local preview. It starts as pending.
              </p>

              <form className="order-form" onSubmit={handleSubmit} noValidate>
                <label htmlFor="product">Product name</label>
                <input
                  autoComplete="off"
                  id="product"
                  name="product"
                  onChange={(event) => {
                    setProduct(event.target.value)
                    setFormError('')
                  }}
                  placeholder="e.g. Everyday ceramic mug"
                  value={product}
                />
                <span className="field-hint">
                  Use <code>broken</code> to represent a product that fails processing.
                </span>

                <label htmlFor="quantity">Quantity</label>
                <input
                  id="quantity"
                  inputMode="numeric"
                  min="1"
                  name="quantity"
                  onChange={(event) => {
                    setQuantity(event.target.value)
                    setFormError('')
                  }}
                  type="number"
                  value={quantity}
                />
                <span className="field-hint">
                  Orders over 10 items are rejected during processing.
                </span>

                {formError && <p className="form-message error-message" role="alert">{formError}</p>}
                {notice && <p className="form-message success-message" role="status">{notice}</p>}

                <button className="primary-button submit-button" type="submit">
                  Create order
                  <Icon name="arrow" />
                </button>
              </form>

              <div className="processing-note">
                <span className="processing-note-icon"><Icon name="clock" /></span>
                <p>
                  <strong>Processing is not connected yet</strong>
                  Connect the backend and queue to process orders for real.
                </p>
              </div>
            </aside>
          </div>

          <footer className="page-footer">
            <span>Parcel order workspace</span>
            <span>Local preview · Not connected to a backend</span>
          </footer>
        </div>
      </main>
    </div>
  )
}

export default App
