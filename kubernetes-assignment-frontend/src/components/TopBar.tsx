interface TopBarProps {
  isConnected: boolean
  isLoading: boolean
}

function TopBar({ isConnected, isLoading }: TopBarProps) {
  const statusLabel = isLoading ? 'Connecting…' : isConnected ? 'API connected' : 'API unavailable'

  return (
    <header className="topbar">
      <div className="breadcrumb">
        <span>Workspace</span>
        <span className="breadcrumb-divider">/</span>
        <strong>Overview</strong>
      </div>
      <div className={`preview-chip${isConnected ? ' connected' : !isLoading ? ' unavailable' : ''}`}>
        <span
          className={`status-indicator${isConnected ? ' connected' : !isLoading ? ' unavailable' : ''}`}
        />
        {statusLabel}
      </div>
    </header>
  )
}

export default TopBar
