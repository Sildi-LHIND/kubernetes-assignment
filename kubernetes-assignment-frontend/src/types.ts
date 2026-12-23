export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'PARKED'

export type OrderFilter = 'ALL' | OrderStatus

export type IconName = 'grid' | 'package' | 'plus' | 'arrow' | 'clock'

export interface Order {
  id: string
  product: string
  quantity: number
  status: OrderStatus
  createdAt: string
  failureReason?: string | null
}

export interface OrderCounts {
  total: number
  pending: number
  confirmed: number
  rejected: number
  parked: number
}

export interface OrderFilterOption {
  label: string
  value: OrderFilter
}

export interface CreateOrderInput {
  product: string
  quantity: number
}
