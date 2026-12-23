import { useState, type FormEvent } from 'react'
import type { CreateOrderInput } from '../types'
import Icon from './Icon'

interface CreateOrderPanelProps {
  onCreateOrder: (order: CreateOrderInput) => Promise<void>
}

function CreateOrderPanel({ onCreateOrder }: CreateOrderPanelProps) {
  const [product, setProduct] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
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

    setIsSubmitting(true)
    setFormError('')

    try {
      await onCreateOrder({ product: trimmedProduct, quantity: parsedQuantity })
      setProduct('')
      setQuantity('1')
      setNotice('Order saved. Background processing starts shortly.')
      window.setTimeout(() => setNotice(''), 3500)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not create the order.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <aside className="panel create-panel" id="new-order">
      <div className="panel-heading create-heading">
        <div>
          <p className="eyebrow">QUICK ACTION</p>
          <h2>Create an order</h2>
        </div>
        <span className="create-icon"><Icon name="plus" /></span>
      </div>

      <p className="form-intro">
        Create an order. It is saved as pending before background processing.
      </p>

      <form className="order-form" onSubmit={handleSubmit} noValidate>
        <label htmlFor="product">Product name</label>
        <input
          autoComplete="off"
          id="product"
          maxLength={200}
          name="product"
          onChange={(event) => {
            setProduct(event.target.value)
            setFormError('')
          }}
          placeholder="e.g. Everyday ceramic mug"
          value={product}
        />
        <span className="field-hint">
          Use <code>broken</code> to test retries and the parking queue.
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

        <button className="primary-button submit-button" disabled={isSubmitting} type="submit">
          {isSubmitting ? 'Creating…' : 'Create order'}
          <Icon name="arrow" />
        </button>
      </form>

      <div className="processing-note">
        <span className="processing-note-icon"><Icon name="clock" /></span>
        <p>
          <strong>Processed in the background</strong>
          RabbitMQ workers confirm, reject, or park orders after retries.
        </p>
      </div>
    </aside>
  )
}

export default CreateOrderPanel
