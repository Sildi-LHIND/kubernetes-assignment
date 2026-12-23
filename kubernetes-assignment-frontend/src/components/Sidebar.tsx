import Icon from './Icon'

interface SidebarProps {
  isConnected: boolean
  isLoading: boolean
  orderCount: number
}

function Sidebar({ isConnected, isLoading, orderCount }: SidebarProps) {
  const connectionStatus = isLoading
    ? 'Connecting…'
    : isConnected
      ? 'Connected'
      : 'Unavailable'

  return (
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
          <span className="nav-count">{orderCount}</span>
        </a>
        <a className="nav-link" href="#new-order">
          <Icon name="plus" />
          <span>New order</span>
        </a>
      </nav>

      <div className="sidebar-bottom">
        <div className="sidebar-status">
          <span
            className={`status-indicator${isConnected ? ' connected' : !isLoading ? ' unavailable' : ''}`}
          />
          <div>
            <strong>Order API</strong>
            <span>{connectionStatus}</span>
          </div>
        </div>
        <p className="sidebar-footnote">Order processing workspace</p>
      </div>
    </aside>
  )
}

export default Sidebar
