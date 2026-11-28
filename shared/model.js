// Slotwise: the single source of truth shared by the browser app (app/src) and
// the traffic simulator (scripts/simulate.mjs). Slots, both fee schedules and
// the contribution cost model live here, so the app and the simulator can never
// disagree about what an order "earns". Every number below is an ESTIMATE,
// published in the README; none of it is real company data.

/** Flagsmith multivariate flag that holds the experiment. */
export const FLAG = 'slot_pricing';

/** Flag values. The flag's own value is the control; the variation's key and value are both `load_priced`. */
export const VARIANTS = { control: 'flat', treatment: 'load_priced' };

/** SDK events. Metric names in experiment.config.json point at these, case-sensitive. */
export const EVENTS = {
  /** Fired once, when an order is placed in an off-peak slot. Primary metric (Occurrence). */
  offpeak: 'offpeak_slot_chosen',
  /** Fired once per placed order, value = estimated contribution in ₹. Secondary (Mean) and guardrail (Occurrence). */
  order: 'order_placed',
};

/** The demo basket. Fixed, so every shopper's order differs only by slot and fee. */
export const BASKET = [
  { name: 'Toned milk', size: '1 L', price: 68 },
  { name: 'Whole wheat atta', size: '5 kg', price: 245 },
  { name: 'Eggs', size: '12 pcs', price: 84 },
  { name: 'Bananas', size: '1 dozen', price: 60 },
  { name: 'Onions', size: '1 kg', price: 42 },
  { name: 'Tomatoes', size: '1 kg', price: 51 },
];
export const BASKET_SUBTOTAL = BASKET.reduce((sum, item) => sum + item.price, 0); // ₹550

/**
 * Cost model (estimates). Contribution per order =
 *   product margin + delivery fee paid by the shopper − rider cost of that slot
 *
 * Rider cost rises with the slot's rider utilisation ("load"): below the surge
 * threshold a drop costs the base per-drop pay; above it, surge incentives add
 * a fixed amount per utilisation point.
 */
export const COST_MODEL = {
  productMarginRate: 0.16, // blended grocery gross margin on the basket
  riderBaseCost: 30, // ₹ per drop when riders are mostly idle
  surgeThreshold: 60, // % utilisation at which surge pay starts
  surgePerPoint: 1.2, // extra ₹ per drop for each % point above the threshold
  peakThreshold: 70, // a slot at or above this utilisation is "peak"
  ridersOnShift: 20, // riders rostered per slot at the dark store
};

/** Tomorrow's delivery slots and their forecast rider utilisation (%). */
export const SLOTS = [
  { id: '11-13', label: '11 AM – 1 PM', load: 50 },
  { id: '13-15', label: '1 – 3 PM', load: 35 },
  { id: '15-17', label: '3 – 5 PM', load: 30 },
  { id: '17-19', label: '5 – 7 PM', load: 80 },
  { id: '19-21', label: '7 – 9 PM', load: 100 },
  { id: '21-23', label: '9 – 11 PM', load: 75 },
];

/** Delivery fee (₹) by variant and slot type. */
export const FEES = {
  [VARIANTS.control]: { offpeak: 30, peak: 30 },
  [VARIANTS.treatment]: { offpeak: 15, peak: 40 },
};

/** Unknown or missing flag values fall back to the control experience. */
export const normaliseVariant = (value) =>
  value === VARIANTS.treatment ? VARIANTS.treatment : VARIANTS.control;

export const isPeak = (slot) => slot.load >= COST_MODEL.peakThreshold;

export const deliveryFee = (variant, slot) =>
  FEES[normaliseVariant(variant)][isPeak(slot) ? 'peak' : 'offpeak'];

export const riderCost = (slot) =>
  COST_MODEL.riderBaseCost +
  COST_MODEL.surgePerPoint * Math.max(0, slot.load - COST_MODEL.surgeThreshold);

export const ridersFree = (slot) =>
  Math.max(0, Math.round(COST_MODEL.ridersOnShift * (1 - slot.load / 100)));

export const productMargin = () => Math.round(BASKET_SUBTOTAL * COST_MODEL.productMarginRate);

/** Estimated contribution (₹) of one order in this slot under this variant. */
export const contribution = (variant, slot) =>
  Math.round(productMargin() + deliveryFee(variant, slot) - riderCost(slot));
