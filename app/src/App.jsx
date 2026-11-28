import { useState } from 'react';
import { useExperiment, useFlagsmith, useFlagsmithLoading } from '@flagsmith/flagsmith/react';
import {
  BASKET,
  BASKET_SUBTOTAL,
  EVENTS,
  FLAG,
  SLOTS,
  VARIANTS,
  contribution,
  deliveryFee,
  isPeak,
  normaliseVariant,
  ridersFree,
} from '../../shared/model.js';

const rupees = (n) => `₹${n}`;
const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toLocaleDateString('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

// Purely decorative, and identical in both variants.
const ITEM_ICONS = {
  'Toned milk': '🥛',
  'Whole wheat atta': '🌾',
  Eggs: '🥚',
  Bananas: '🍌',
  Onions: '🧅',
  Tomatoes: '🍅',
};
const slotIcon = (slot) => {
  const startHour = Number(slot.id.split('-')[0]);
  return startHour < 17 ? '☀️' : '🌙';
};

export default function App() {
  const loading = useFlagsmithLoading();
  // Reads the variant AND records the exposure ($flag_exposure) for this shopper.
  const flag = useExperiment(FLAG);
  const flagsmith = useFlagsmith();
  const [slotId, setSlotId] = useState(null);
  const [order, setOrder] = useState(null);

  if (!flag && loading?.error) {
    return (
      <Shell title="Checkout">
        <p className="status">Couldn't reach Flagsmith at {import.meta.env.VITE_FLAGSMITH_API_URL}. Is it running?</p>
      </Shell>
    );
  }
  if (!flag) {
    return (
      <Shell title="Checkout">
        <p className="status">Loading checkout…</p>
      </Shell>
    );
  }

  const variant = normaliseVariant(flag.value);
  const slot = SLOTS.find((s) => s.id === slotId) ?? null;
  const fee = slot ? deliveryFee(variant, slot) : null;

  const placeOrder = () => {
    if (!slot) return;
    const value = contribution(variant, slot);
    const metadata = { slot: slot.id, fee, peak: isPeak(slot), source: 'web' };
    // Secondary (Mean of value) and guardrail (Occurrence) both read this event.
    flagsmith.trackEvent(EVENTS.order, { value, metadata });
    // Primary metric: only off-peak orders.
    if (!isPeak(slot)) flagsmith.trackEvent(EVENTS.offpeak, { metadata });
    void flagsmith.flushEvents();
    setOrder({ slot, fee, value });
  };

  if (order) {
    return (
      <Shell title="Order placed" subtitle="Demo only, nothing was charged">
        <Confirmation order={order} />
        <DebugPanel flag={flag} variant={variant} slot={order.slot} />
      </Shell>
    );
  }

  return (
    <Shell title="Checkout" subtitle={`${BASKET.length} items · ${rupees(BASKET_SUBTOTAL)}`}>
      <SlotPicker variant={variant} selected={slotId} onSelect={setSlotId} />
      <Basket />
      <Bill fee={fee} />
      <DebugPanel flag={flag} variant={variant} slot={slot} />
      <CheckoutBar fee={fee} onPlace={placeOrder} />
    </Shell>
  );
}

function Shell({ title, subtitle, children }) {
  return (
    <div className="app">
      <header className="hero">
        <div className="hero-top">
          <div className="location">
            <span className="pin" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18">
                <path
                  fill="currentColor"
                  d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z"
                />
              </svg>
            </span>
            <span>
              <strong>Home ›</strong>
              <small>Demo address, Pune</small>
            </span>
          </div>
          <span className="brand">
            <span className="brand-mark" aria-hidden="true" />
            Slotwise
          </span>
        </div>
        <h1>{title}</h1>
        {subtitle && <p className="hero-sub">{subtitle}</p>}
        <p className="demo-note">A/B test demo · no real order, no payment</p>
      </header>
      <main className="content">{children}</main>
    </div>
  );
}

function SlotPicker({ variant, selected, onSelect }) {
  const loadPriced = variant === VARIANTS.treatment;
  return (
    <section className="card">
      <div className="card-head">
        <h2 id="slot-heading">Pick a delivery slot</h2>
        <span className="date-chip">Tomorrow · {tomorrow}</span>
      </div>
      {loadPriced && <p className="hint">⚡ Delivery costs less when more riders are free</p>}
      <div className="slots" role="radiogroup" aria-labelledby="slot-heading">
        {SLOTS.map((slot) => {
          const fee = deliveryFee(variant, slot);
          const peak = isPeak(slot);
          const isSelected = selected === slot.id;
          return (
            <button
              key={slot.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              className={`slot${isSelected ? ' selected' : ''}`}
              onClick={() => onSelect(slot.id)}
            >
              <span className="slot-row">
                <span className="slot-time">{slot.label}</span>
                <span className="slot-icon" aria-hidden="true">
                  {slotIcon(slot)}
                </span>
              </span>
              <span className={`slot-fee${loadPriced && !peak ? ' cheap' : ''}`}>{rupees(fee)} delivery</span>
              {loadPriced && (
                <span className={`chip ${peak ? 'busy' : 'free'}`}>
                  {peak ? 'Riders busy' : `${ridersFree(slot)} riders free`}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function Basket() {
  return (
    <section className="card">
      <div className="card-head">
        <h2>Your basket</h2>
        <span className="muted small">{BASKET.length} items</span>
      </div>
      <ul className="basket">
        {BASKET.map((item) => (
          <li key={item.name}>
            <span className="item-icon" aria-hidden="true">
              {ITEM_ICONS[item.name] ?? '🛒'}
            </span>
            <span className="item-name">
              {item.name}
              <small>{item.size}</small>
            </span>
            <span className="item-price">{rupees(item.price)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Bill({ fee }) {
  return (
    <section className="card bill">
      <h2>Bill details</h2>
      <div className="row">
        <span>Item total</span>
        <span>{rupees(BASKET_SUBTOTAL)}</span>
      </div>
      <div className="row">
        <span>Delivery fee</span>
        <span>{fee == null ? <span className="muted">Pick a slot</span> : rupees(fee)}</span>
      </div>
      <div className="row total">
        <span>To pay</span>
        <span>{rupees(BASKET_SUBTOTAL + (fee ?? 0))}</span>
      </div>
    </section>
  );
}

/** Sticky bottom bar, the way a delivery app checks out. */
function CheckoutBar({ fee, onPlace }) {
  const ready = fee != null;
  return (
    <div className="checkout-bar">
      <div className="checkout-inner">
        <div className="checkout-total">
          <strong>{rupees(BASKET_SUBTOTAL + (fee ?? 0))}</strong>
          <small>{ready ? `incl. ${rupees(fee)} delivery` : 'Choose a slot to continue'}</small>
        </div>
        <button type="button" className="cta" disabled={!ready} onClick={onPlace}>
          {ready ? 'Place order (demo)' : 'Pick a slot'}
        </button>
      </div>
    </div>
  );
}

function Confirmation({ order }) {
  return (
    <section className="card confirm">
      <div className="tick" aria-hidden="true">
        ✓
      </div>
      <h2>Your demo order is in</h2>
      <div className="confirm-slot">
        <span className="slot-icon" aria-hidden="true">
          {slotIcon(order.slot)}
        </span>
        <span>
          <strong>Tomorrow, {order.slot.label}</strong>
          <small>
            Delivery {rupees(order.fee)} · Total {rupees(BASKET_SUBTOTAL + order.fee)}
          </small>
        </span>
      </div>
      <p className="muted small">Nothing was charged and nothing will be delivered.</p>
      <details className="about">
        <summary>What was this?</summary>
        <p>
          Half of shoppers see a flat ₹30 fee on every slot. The other half see ₹15 when riders are free and ₹40 at
          peak times, with the number of free riders shown. We're testing whether pricing alone can move deliveries
          out of the 7 PM rush without losing orders. The split is run by a Flagsmith feature flag, and your slot
          choice was recorded as an event.
        </p>
      </details>
      <a className="cta cta-outline" href="?newVisitor">
        Start again as a new shopper
      </a>
    </section>
  );
}

/** Visible only with ?debug in the URL. Useful for the demo video. */
function DebugPanel({ flag, variant, slot }) {
  const flagsmith = useFlagsmith();
  if (!new URLSearchParams(window.location.search).has('debug')) return null;
  return (
    <aside className="debug">
      <div>
        identity <code>{flagsmith.getContext().identity?.identifier}</code>
      </div>
      <div>
        flag <code>{FLAG}</code> = <code>{variant}</code> · in experiment{' '}
        <code>{String(flag.experiment?.inExperiment ?? false)}</code>
      </div>
      {slot && (
        <div>
          est. contribution if ordered <code>{rupees(contribution(variant, slot))}</code>
        </div>
      )}
      <a href="?debug&newVisitor">Become a new shopper</a>
    </aside>
  );
}
