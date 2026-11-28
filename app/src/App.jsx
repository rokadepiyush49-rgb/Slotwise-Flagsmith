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

export default function App() {
  const loading = useFlagsmithLoading();
  // Reads the variant AND records the exposure ($flag_exposure) for this shopper.
  const flag = useExperiment(FLAG);
  const flagsmith = useFlagsmith();
  const [slotId, setSlotId] = useState(null);
  const [order, setOrder] = useState(null);

  if (!flag && loading?.error) {
    return (
      <Shell>
        <p className="status">Couldn't reach Flagsmith at {import.meta.env.VITE_FLAGSMITH_API_URL}. Is it running?</p>
      </Shell>
    );
  }
  if (!flag) {
    return (
      <Shell>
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

  return (
    <Shell>
      {order ? (
        <Confirmation order={order} />
      ) : (
        <>
          <Basket />
          <SlotPicker variant={variant} selected={slotId} onSelect={setSlotId} />
          <Summary fee={fee} onPlace={placeOrder} />
        </>
      )}
      <DebugPanel flag={flag} variant={variant} slot={slot} />
    </Shell>
  );
}

function Shell({ children }) {
  return (
    <div className="page">
      <header className="topbar">
        <span className="brand">
          <span className="brand-mark" aria-hidden="true" />
          Slotwise
        </span>
        <span className="pill">Demo checkout</span>
      </header>
      <p className="demo-note">
        This is a demo for an A/B test. Nothing is ordered and no money changes hands.
      </p>
      <main className="card">{children}</main>
    </div>
  );
}

function Basket() {
  return (
    <section className="section">
      <h2>Your basket</h2>
      <ul className="basket">
        {BASKET.map((item) => (
          <li key={item.name}>
            <span>
              {item.name} <span className="muted">· {item.size}</span>
            </span>
            <span>{rupees(item.price)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SlotPicker({ variant, selected, onSelect }) {
  const loadPriced = variant === VARIANTS.treatment;
  return (
    <section className="section">
      <h2 id="slot-heading">Pick a delivery slot</h2>
      <p className="muted small">
        Tomorrow, {tomorrow}
        {loadPriced && ' · Delivery costs less when more riders are free'}
      </p>
      <div className="slots" role="radiogroup" aria-labelledby="slot-heading">
        {SLOTS.map((slot) => {
          const fee = deliveryFee(variant, slot);
          const peak = isPeak(slot);
          const free = ridersFree(slot);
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
              <span className="slot-time">{slot.label}</span>
              <span className={`slot-fee${loadPriced && !peak ? ' cheap' : ''}`}>
                {rupees(fee)} delivery
              </span>
              {loadPriced && (
                <span className={`chip ${peak ? 'busy' : 'free'}`}>
                  {peak ? 'Riders busy' : `${free} riders free`}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function Summary({ fee, onPlace }) {
  return (
    <section className="section summary">
      <div className="row">
        <span>Items</span>
        <span>{rupees(BASKET_SUBTOTAL)}</span>
      </div>
      <div className="row">
        <span>Delivery</span>
        <span>{fee == null ? <span className="muted">Pick a slot</span> : rupees(fee)}</span>
      </div>
      <div className="row total">
        <span>Total</span>
        <span>{rupees(BASKET_SUBTOTAL + (fee ?? 0))}</span>
      </div>
      <button type="button" className="primary" disabled={fee == null} onClick={onPlace}>
        Place order (demo)
      </button>
    </section>
  );
}

function Confirmation({ order }) {
  return (
    <section className="section confirm">
      <div className="tick" aria-hidden="true">✓</div>
      <h2>Order placed (demo)</h2>
      <p>
        Delivery tomorrow, {order.slot.label}. Delivery fee {rupees(order.fee)}, total{' '}
        {rupees(BASKET_SUBTOTAL + order.fee)}.
      </p>
      <p className="muted small">Nothing was charged and nothing will be delivered.</p>
      <details className="about">
        <summary>What was this?</summary>
        <p>
          Half of shoppers see a flat ₹30 fee on every slot. The other half see ₹15 when riders are
          free and ₹40 at peak times, with the number of free riders shown. We're testing whether
          pricing alone can move deliveries out of the 7 PM rush without losing orders. The split is
          run by a Flagsmith feature flag, and your slot choice was recorded as an event.
        </p>
      </details>
      <a className="link" href="?newVisitor">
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
