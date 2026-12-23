import type { OrderCounts, OrderFilter, OrderFilterOption } from '../types'

const filters: OrderFilterOption[] = [
  { label: 'All orders', value: 'ALL' },
  { label: 'Pending', value: 'PENDING' },
  { label: 'Confirmed', value: 'CONFIRMED' },
  { label: 'Rejected', value: 'REJECTED' },
  { label: 'Parked', value: 'PARKED' },
]

interface OrderFiltersProps {
  counts: OrderCounts
  filter: OrderFilter
  onFilterChange: (filter: OrderFilter) => void
}

function OrderFilters({ counts, filter, onFilterChange }: OrderFiltersProps) {
  return (
    <div className="filter-row" role="group" aria-label="Filter orders">
      {filters.map((item) => (
        <button
          className={`filter-button${filter === item.value ? ' selected' : ''}`}
          key={item.value}
          onClick={() => onFilterChange(item.value)}
          type="button"
        >
          {item.label}
          {item.value === 'ALL' && <span>{counts.total}</span>}
          {item.value === 'PENDING' && <span>{counts.pending}</span>}
          {item.value === 'PARKED' && <span>{counts.parked}</span>}
        </button>
      ))}
    </div>
  )
}

export default OrderFilters
