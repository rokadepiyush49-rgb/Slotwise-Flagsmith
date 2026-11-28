#!/usr/bin/env node
// Simulated shoppers (allowed for Track 01). Each one is a unique Flagsmith
// identity: Flagsmith buckets it into a variant and records a real exposure
// (getExperimentFlag), then the shopper picks a slot with the behaviour model
// below and may place an order. Events go through the official Node SDK to the
// same endpoint the browser app uses.
//
//   npm run simulate                 # shoppers from experiment.config.json
//   npm run simulate -- 400          # override the number of shoppers
//   npm run simulate -- --dry 50000  # behaviour model only, no Flagsmith: what the assumptions imply
//
// The behaviour model is an ASSUMPTION (see the `simulation` block of
// experiment.config.json). A simulated result can only reflect it.
import { randomUUID, createHash } from 'node:crypto';
import { Flagsmith } from '@flagsmith/nodejs';
import { readEnvFile, loadConfig } from './lib/flagsmith-api.mjs';
import {
  EVENTS,
  FLAG,
  SLOTS,
  VARIANTS,
  contribution,
  deliveryFee,
  isPeak,
  normaliseVariant,
} from '../shared/model.js';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const sim = loadConfig().simulation;
const shoppers = Number(args.find((a) => /^\d+$/.test(a)) ?? sim.shoppers);

// ---------------------------------------------------------------------------
// Behaviour model
// ---------------------------------------------------------------------------

// Deterministic per identity, so the same shopper behaves the same way on a re-run.
function rngFor(identifier) {
  let a = createHash('sha256').update(identifier).digest().readUInt32LE(0);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const gumbel = (rng) => -Math.log(-Math.log(Math.max(rng(), 1e-12)));

function makeShopper(rng) {
  let r = rng();
  let preferred = SLOTS.length - 1;
  for (let i = 0; i < SLOTS.length; i++) {
    r -= sim.preferredSlotShare[SLOTS[i].id] ?? 0;
    if (r <= 0) {
      preferred = i;
      break;
    }
  }
  const flexible = rng() < sim.flexibleShare;
  const { min, max } = sim.priceSensitivityPerRupee;
  return { preferred, flexible, sensitivity: min + rng() * (max - min) };
}

/**
 * Random-utility choice: each slot's appeal falls with distance from the
 * shopper's preferred slot (gently for flexible shoppers, steeply for fixed
 * ones) and with its fee; "riders free" adds a small reassurance bonus. Gumbel
 * noise makes this a multinomial logit.
 */
function chooseSlot(shopper, variant, rng) {
  const penalty = shopper.flexible ? sim.slotDistancePenalty.flexible : sim.slotDistancePenalty.fixed;
  let best = null;
  SLOTS.forEach((slot, i) => {
    let u = -penalty * Math.abs(i - shopper.preferred) - shopper.sensitivity * deliveryFee(variant, slot);
    if (variant === VARIANTS.treatment && !isPeak(slot)) u += sim.riderSignalBonus;
    u += gumbel(rng);
    if (!best || u > best.u) best = { slot, u };
  });
  return best.slot;
}

/** Ordering gets less likely as the chosen slot's fee rises above the flat fee. */
function placesOrder(variant, slot, rng) {
  const delta = deliveryFee(variant, slot) - deliveryFee(VARIANTS.control, slot);
  const p = Math.min(1, Math.max(0, sim.baseOrderRate + sim.orderRateChangePerRupee * delta));
  return rng() < p;
}

function behave(identifier, variant) {
  const rng = rngFor(identifier);
  const shopper = makeShopper(rng);
  const slot = chooseSlot(shopper, variant, rng);
  const ordered = placesOrder(variant, slot, rng);
  return { slot, ordered, value: ordered ? contribution(variant, slot) : 0 };
}

// ---------------------------------------------------------------------------
// Tally
// ---------------------------------------------------------------------------

const tally = {};
function record(variant, { slot, ordered, value }) {
  const t = (tally[variant] ??= { shoppers: 0, orders: 0, offpeak: 0, contribution: 0 });
  t.shoppers++;
  if (ordered) {
    t.orders++;
    t.contribution += value;
    if (!isPeak(slot)) t.offpeak++;
  }
}

function printTally(title) {
  console.log(title);
  console.log('  variant        shoppers  off-peak orders  orders placed  contribution/shopper');
  for (const [variant, t] of Object.entries(tally)) {
    const rate = (x) => `${((x / t.shoppers) * 100).toFixed(1)}%`.padStart(6);
    console.log(
      `  ${variant.padEnd(14)} ${String(t.shoppers).padStart(8)}  ${rate(t.offpeak).padStart(15)}  ${rate(t.orders).padStart(13)}  ${`₹${(t.contribution / t.shoppers).toFixed(2)}`.padStart(20)}`,
    );
  }
}

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

const run = randomUUID().slice(0, 8);

if (dry) {
  for (let i = 0; i < shoppers; i++) {
    for (const variant of [VARIANTS.control, VARIANTS.treatment]) {
      record(variant, behave(`dry_${run}_${i}`, variant));
    }
  }
  printTally(`Behaviour model only (no Flagsmith), ${shoppers} shoppers per variant:`);
  process.exit(0);
}

const env = { ...readEnvFile('.env'), ...process.env };
if (!env.FLAGSMITH_SERVER_KEY) throw new Error('Missing FLAGSMITH_SERVER_KEY in .env. Run `npm run bootstrap`.');

const flagsmith = new Flagsmith({
  environmentKey: env.FLAGSMITH_SERVER_KEY,
  apiUrl: env.FLAGSMITH_API_URL,
  enableEvents: true,
  eventProcessorConfig: { eventsApiUrl: env.FLAGSMITH_EVENTS_URL },
});

let notInExperiment = 0;
async function visit(i) {
  const identifier = `sim_${run}_${i}`;
  const flag = await flagsmith.getExperimentFlag(FLAG, identifier); // records the exposure
  if (!flag.experiment?.inExperiment) notInExperiment++;
  const variant = normaliseVariant(flag.value);
  const outcome = behave(identifier, variant);
  record(variant, outcome);
  if (!outcome.ordered) return;
  const metadata = { slot: outcome.slot.id, fee: deliveryFee(variant, outcome.slot), peak: isPeak(outcome.slot), source: 'sim' };
  flagsmith.trackEvent(EVENTS.order, { identifier, value: outcome.value, metadata });
  if (!isPeak(outcome.slot)) flagsmith.trackEvent(EVENTS.offpeak, { identifier, metadata });
}

let next = 0;
await Promise.all(
  Array.from({ length: 10 }, async () => {
    while (next < shoppers) await visit(next++);
  }),
);
await flagsmith.flushEvents();
await flagsmith.close();

printTally(`Simulated ${shoppers} shoppers through Flagsmith (run ${run}):`);
if (notInExperiment) {
  console.log(`\n⚠ ${notInExperiment} shoppers were not in the experiment (is it started?). Their exposures were not recorded.`);
}
