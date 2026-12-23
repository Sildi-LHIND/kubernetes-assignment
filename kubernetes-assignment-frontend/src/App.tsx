import { useEffect, useState } from 'react'
import CreateOrderPanel from './components/CreateOrderPanel'
import OrderMetrics from './components/OrderMetrics'
import OrdersPanel from './components/OrdersPanel'
import PageHeading from './components/PageHeading'
import Sidebar from './components/Sidebar'
import TopBar from './components/TopBar'
import { createOrder, getOrders } from './services/ordersApi'
import type { CreateOrderInput, Order, OrderCounts, OrderFilter } from './types'
import './App.css'

function App() {
  const [orders, setOrders] = useState<Order[]>([])
  const [filter, setFilter] = useState<OrderFilter>('ALL')
  const [isLoading, setIsLoading] = useState(true)
  const [isConnected, setIsConnected] = useState(false)
  const [ordersError, setOrdersError] = useState('')

  useEffect(() => {
    let isMounted = true
    let isRefreshing = false

    async function refreshOrders() {
      if (isRefreshing) return
      isRefreshing = true

      try {
        const latestOrders = await getOrders()
        if (isMounted) {
          setOrders(latestOrders)
          setOrdersError('')
          setIsConnected(true)
        }
      } catch (error) {
        if (isMounted) {
          setOrdersError(error instanceof Error ? error.message : 'Could not load orders.')
          setIsConnected(false)
        }
      } finally {
        isRefreshing = false
        if (isMounted) setIsLoading(false)
      }
    }

    void refreshOrders()
    const refreshInterval = window.setInterval(() => void refreshOrders(), 4000)

    return () => {
      isMounted = false
      window.clearInterval(refreshInterval)
    }
  }, [])

  const counts: OrderCounts = {
    total: orders.length,
    pending: orders.filter((order) => order.status === 'PENDING').length,
    confirmed: orders.filter((order) => order.status === 'CONFIRMED').length,
    rejected: orders.filter((order) => order.status === 'REJECTED').length,
    parked: orders.filter((order) => order.status === 'PARKED').length,
  }

  async function addOrder(input: CreateOrderInput) {
    const createdOrder = await createOrder(input)
    setOrders((currentOrders) => [
      createdOrder,
      ...currentOrders.filter((order) => order.id !== createdOrder.id),
    ])
    setOrdersError('')
    setIsConnected(true)
  }

  return (
    <div className="app-shell">
      <Sidebar isConnected={isConnected} isLoading={isLoading} orderCount={counts.total} />

      <main className="main-content" id="overview">
        <TopBar isConnected={isConnected} isLoading={isLoading} />

        <div className="page-content">
          <PageHeading />
          <OrderMetrics counts={counts} />

          <div className="workspace-grid">
            <OrdersPanel
              counts={counts}
              filter={filter}
              isLoading={isLoading}
              error={ordersError}
              onFilterChange={setFilter}
              orders={orders}
            />
            <CreateOrderPanel onCreateOrder={addOrder} />
          </div>

          <footer className="page-footer">
            <span>Parcel order workspace</span>
            <span>MongoDB · RabbitMQ · Background processing</span>
          </footer>
        </div>
      </main>
    </div>
  )
}

export default App
