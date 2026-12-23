import Icon from './Icon'

function PageHeading() {
  return (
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
  )
}

export default PageHeading
