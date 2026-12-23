import type { CreateOrderInput, Order } from '../types'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')
const ordersUrl = `${apiBaseUrl}/api/orders`

function getProblemDetail(body: unknown) {
  if (body && typeof body === 'object' && 'detail' in body && typeof body.detail === 'string') {
    return body.detail
  }
  if (body && typeof body === 'object' && 'message' in body && typeof body.message === 'string') {
    return body.message
  }
  return undefined
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  })

  if (!response.ok) {
    const body: unknown = await response.json().catch(() => undefined)
    const detail = getProblemDetail(body)
    throw new Error(detail ?? `Request failed (${response.status}).`)
  }

  return response.json() as Promise<T>
}

export function getOrders(signal?: AbortSignal) {
  return request<Order[]>(ordersUrl, { signal })
}

export function createOrder(input: CreateOrderInput) {
  return request<Order>(ordersUrl, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}
