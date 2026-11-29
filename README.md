# Slotwise: can pricing alone move grocery deliveries off peak?

> Quick-commerce riders sit idle at 3 PM and are swamped at 7 PM. Can delivery-slot pricing alone shift demand into the quiet hours, without losing orders?

Slotwise is a 20-second demo grocery checkout. You get a basket and a choice of delivery slots for tomorrow. Behind a **Flagsmith feature flag**, half of shoppers see a flat ₹30 delivery fee on every slot. The other half see **₹15 when riders are free and ₹40 at peak**, with the number of free riders shown on each slot. **Flagsmith Experimentation** records who saw which version and what they chose, then tells us whether the change worked.

Built for the [Flagsmith hackathon](https://www.wemakedevs.org/hackathons/flagsmith), **Track 01: Test Something Real**.

🎬 **Walkthrough film (35 s):** [docs/slotwise-walkthrough.mp4](docs/slotwise-walkthrough.mp4). It's rendered from code in [`video/`](video/): a GSAP timeline, captured frame by frame in headless Chrome and encoded with ffmpeg. The music and sound effects are synthesised, and the shopper events shown in it are real rows from the simulation run.

> **Honest up front:** the orders are hypothetical (nothing is ordered, no money changes hands), the traffic in the results below is **simulated**, and contribution (profit per order) is an **estimate** from a cost model published below. See [Honest limits](#honest-limits).

---

## Contents

- [The experiment at a glance](#the-experiment-at-a-glance)
- [Results](#results)
- [Screenshots](#screenshots)
- [How Flagsmith is used](#how-flagsmith-is-used)
- [Setup, step by step](#setup-step-by-step)
- [The cost model (published estimate)](#the-cost-model-published-estimate)
- [Simulated shoppers](#simulated-shoppers)
- [Honest limits](#honest-limits)
- [Project structure](#project-structure)
- [Words used in this README](#words-used-in-this-readme)

---

## The experiment at a glance

| | |
|---|---|
| **Hypothesis** | If delivery is priced by rider load (₹15 off-peak, ₹40 peak, with riders free shown on each slot) instead of a flat ₹30, then more shoppers will book an off-peak slot (from about 1 in 4 to at least 1 in 3), because flexible shoppers will move their delivery a few hours to save ₹15. Orders placed should not fall. |
| **Flag** | `slot_pricing` (multivariate). Control value `flat`; variation key and value `load_priced`. 50 / 50 split, 100% of shoppers in the experiment. |
| **Control: `flat`** | ₹30 delivery on every slot. No rider information. |
| **Variation: `load_priced`** | ₹15 on off-peak slots (rider load under 70%), ₹40 on peak slots, plus a "14 riders free" / "Riders busy" chip on each slot. |
| **Primary metric** | **Off-peak slot chosen**: event `offpeak_slot_chosen`, aggregation **Occurrence**, higher is better, expected to **increase**. Fired once, when an order is placed in an off-peak slot. |
| **Secondary metric** | **Contribution per shopper (₹, estimate)**: event `order_placed` with `value` = estimated contribution of that order, aggregation **Mean**, higher is better, expected to **increase**. |
| **Guardrail** | **Order placed**: event `order_placed`, aggregation **Occurrence**, expected to **not decrease**. Cheaper off-peak slots are no good if the ₹40 peak fee drives people away. |
| **Exposure** | Recorded when the slot picker renders (`useExperiment` in the app, `getExperimentFlag` in the simulator). |

Off-peak slots are 11 AM–1 PM, 1–3 PM and 3–5 PM. Peak slots are 5–7 PM, 7–9 PM and 9–11 PM.

---

## Results

Computed by Flagsmith Experimentation (Bayesian engine) on **820 simulated shoppers** (412 control, 408 variation), as of 28 Nov 2026, 12:00 UTC. The raw payload is in [`results/latest.json`](results/latest.json).

| Metric | `flat` (control) | `load_priced` | Lift vs control | 95% credible interval | Chance to beat control | Verdict |
|---|---|---|---|---|---|---|
| **Primary:** off-peak slot chosen | 23.3% | 42.6% | **+83.0%** | +44.9% to +121.2% | >99.9% | **Winning** |
| **Secondary:** contribution per shopper | ₹52.31 | ₹53.55 | +2.4% | −5.7% to +10.4% | 71.9% | Inconclusive |
| **Guardrail:** order placed | 80.8% | 77.7% | −3.9% | −10.6% to +2.9% | 13.0% | **Not cleared** |

### What this means, in plain English

1. **The pricing moved demand.** Among shoppers who saw load-based pricing, 42.6% placed an off-peak order, against 23.3% with flat pricing. The interval is far from zero, so this is a clear effect, not luck. The hypothesis ("from about 1 in 4 to at least 1 in 3") is met.
2. **We can't yet say it earns more.** Contribution per shopper is up 2.4%, but the interval runs from −5.7% to +10.4%. The off-peak discount costs ₹15 per order, and that roughly cancels out the cheaper riders.
3. **The guardrail is not cleared.** Orders placed came in 3.9% lower with load-based pricing. The interval (−10.6% to +2.9%) includes zero, so this may be noise, but it also allows losing up to about 1 order in 10. A guardrail exists to catch exactly this.

**Decision: don't ship yet. Keep the test running.** The primary goal is clearly met, but "should not decrease" isn't shown yet. To narrow the guardrail's interval to about ±2%, we'd need roughly 5,000 shoppers per variant (we have about 410).

A note on our own simulator: its behaviour model, run on 50,000 shoppers per variant with `npm run simulate -- --dry 50000`, implies orders go *up* slightly (77.9% to 78.8%). So under our own assumptions, the 3.9% dip here is most likely noise. The experiment doesn't know that, though, and a decision shouldn't rely on it either. That's why the guardrail result is reported as it came out.

---

## Screenshots

| Control: flat ₹30 | Variation: load-priced | After placing an order |
|---|---|---|
| ![Control checkout](docs/screenshots/app-control.png) | ![Variation checkout](docs/screenshots/app-load-priced.png) | ![Order confirmation](docs/screenshots/app-confirmation.png) |

Both versions share the same design: a delivery-app-style checkout with a purple header, rounded cards and a sticky checkout bar. The only differences are the ones the experiment tests: the fees, the riders-free chips and one line explaining them.

### Experiment results in the Flagsmith dashboard

The running experiment: hypothesis, flag, primary metric, 50/50 rollout and the headline result (820 shoppers enrolled, `load_priced` winning, +83.0%, >99% chance to be best):

![Flagsmith experiment overview](docs/screenshots/flagsmith-experiment-overview.png)

Analysis of the primary metric: each variant's exposures, off-peak order rate, lift, 95% credible interval and win probability:

![Flagsmith primary metric analysis](docs/screenshots/flagsmith-experiment-analysis.png)

All three metrics, defined in Flagsmith and computed from the PostgreSQL ("Flagsmith database") warehouse:

![Flagsmith metrics](docs/screenshots/flagsmith-metrics.png)

Notice that the dashboard says *"Consider rolling out load_priced to all users."* That advice looks only at the primary metric. The guardrail tells a more careful story, which is why our decision is to keep testing (see [Results](#results)).

### All three metrics, from the Flagsmith results API

This dashboard version (2.295.2) charts the primary metric only. The secondary and guardrail results come from the same Flagsmith results API, printed by `npm run experiment:results`:

```
PRIMARY: Off-peak slot chosen (occurrence of offpeak_slot_chosen, expected increase)
  control      n=  412  23.3%
  load_priced  n=  408  42.6%
  load_priced vs control: lift +83.0%, 95% CI [+44.9%, +121.2%], chance to beat control >99.9% → winning

SECONDARY: Contribution per shopper (₹, estimate) (mean of order_placed, expected increase)
  control      n=  412  ₹52.31
  load_priced  n=  408  ₹53.55
  load_priced vs control: lift +2.4%, 95% CI [-5.7%, +10.4%], chance to beat control 71.9% → inconclusive

GUARDRAIL: Order placed (occurrence of order_placed, expected not_decrease)
  control      n=  412  80.8%
  load_priced  n=  408  77.7%
  load_priced vs control: lift -3.9%, 95% CI [-10.6%, +2.9%], chance to beat control 13.0% → inconclusive
```

---

## How Flagsmith is used

Flagsmith does four jobs here. Without it there is no experiment.

### 1. A multivariate flag holds both versions

[`scripts/experiment.mjs`](scripts/experiment.mjs) creates the flag `slot_pricing` through the Flagsmith Admin API (the same calls the dashboard makes). Its own value `flat` is the control, and it has one variation with key `load_priced`. The app never decides who sees what; Flagsmith does.

### 2. The experiment: hypothesis, split and metrics

The same script creates three metrics and the experiment. Each metric is attached with an **expected direction**, and that's what makes it a goal or a guardrail:

```js
metrics: [
  { metric: offpeakId,      expected_direction: 'increase' },     // primary
  { metric: contributionId, expected_direction: 'increase' },     // secondary
  { metric: ordersId,       expected_direction: 'not_decrease' }, // guardrail
]
```

`order_placed` feeds two metrics: a **Mean** of its value, and an **Occurrence**. Flagsmith lets a metric be attached to an experiment only once, so each aggregation is its own metric.

### 3. The app reads the flag and records an exposure

[`app/src/App.jsx`](app/src/App.jsx) uses the React SDK. `useExperiment` returns the shopper's variant and also records an **exposure** event (`$flag_exposure`), so Flagsmith knows this shopper saw this version:

```jsx
const flag = useExperiment('slot_pricing');   // 'flat' or 'load_priced', and records the exposure
const variant = normaliseVariant(flag.value);
```

Each browser gets a stable identity (`web_…`, kept in `localStorage`) so Flagsmith always buckets the same shopper into the same variant. See [`app/src/flagsmith.js`](app/src/flagsmith.js).

### 4. Orders are sent as events

When the shopper taps **Place order (demo)**:

```js
flagsmith.trackEvent('order_placed', { value: contribution(variant, slot), metadata: { slot: slot.id, fee } });
if (!isPeak(slot)) flagsmith.trackEvent('offpeak_slot_chosen', { metadata: { slot: slot.id, fee } });
```

Flagsmith joins events to exposures by identity and only counts events that happen after the shopper was exposed. It then computes lift, a 95% credible interval and the chance to beat control.

### Self-hosted notes

- Flagsmith runs locally in Docker ([`flagsmith/docker-compose.yml`](flagsmith/docker-compose.yml), with `EXPERIMENTATION_ENABLED: 'true'`).
- Events are stored in Flagsmith's own Postgres. This is the **"Flagsmith database" warehouse**, which [`scripts/bootstrap.mjs`](scripts/bootstrap.mjs) connects.
- The SDKs need `eventsApiUrl` pointed at your own instance (`http://localhost:8000/api/`). Without it, events go to Flagsmith Cloud.

---

## Setup, step by step

You need **Docker Desktop** (running) and **Node.js 20 or newer**. It takes about 10 minutes.

**1. Get the code and install dependencies**

```bash
git clone https://github.com/rokadepiyush49-rgb/Slotwise-Flagsmith.git
```

```bash
cd Slotwise-Flagsmith && npm install
```

**2. Start Flagsmith** (API, dashboard, task processor and Postgres). The first start downloads images and takes a minute or two.

```bash
npm run flagsmith:up
```

**3. Create your local admin account.** Open http://localhost:8000, click **Sign up** and create an account. It only exists on your machine. Then put the same email and password in a new file, `flagsmith/.admin.env` (it's git-ignored):

```
FLAGSMITH_ADMIN_EMAIL=you@example.com
FLAGSMITH_ADMIN_PASSWORD=the-password-you-chose
```

**4. Set up Flagsmith for Slotwise.** This creates an organisation, project and environment, a server-side key and the events warehouse, then writes the keys to `.env`. It's safe to run again.

```bash
npm run bootstrap
```

**5. Create and start the experiment** (flag, variation, three metrics, experiment):

```bash
npm run experiment:create
```

```bash
npm run experiment:start
```

**6. Run the app** and open http://localhost:5175.

```bash
npm run dev
```

- Add `?debug` to the URL to see your identity, your variant and the estimated contribution.
- Add `?newVisitor` (or tap **Start again as a new shopper**) to become a new shopper, who may land in the other variant.

**7. Send simulated shoppers** (800 by default; pass a number to change it):

```bash
npm run simulate
```

**8. Read the results.** Wait about a minute for Flagsmith to compute them, then:

```bash
npm run experiment:results
```

The script prints each metric with lift, interval and verdict, and saves the raw result to `results/latest.json`. You can also open the experiment in the dashboard: **Experiments** in the left menu of the Slotwise project.

### Useful extras

- `npm run simulate -- --dry 50000` runs only the behaviour model, with no Flagsmith, to show what its assumptions imply.
- `npm run experiment:status` prints the ids and the experiment status.
- `npm run experiment:reset` ends and deletes the experiment, metrics and flag so you can start over. An ended experiment can't be restarted.
- `npm run flagsmith:down` stops Flagsmith. Your data is kept in a Docker volume.

### Troubleshooting

| Problem | Fix |
|---|---|
| App says "Couldn't reach Flagsmith" | Is Docker running? Try `npm run flagsmith:up`, then check http://localhost:8000/health. |
| `bootstrap` says login failed | The email and password in `flagsmith/.admin.env` must match the account you signed up with. |
| Results say "collecting data" | Flagsmith waits for at least 50 shoppers and 5 conversions per variant. Run `npm run simulate`. |
| `refresh skipped: 429` | Flagsmith allows one results refresh every 5 minutes. The script still prints the latest results. |
| `bootstrap` gets a 403 creating the project | The free plan allows one project per organisation. Set `FLAGSMITH_ORG` to a new organisation name. |

---

## The cost model (published estimate)

Every order earns an **estimated contribution**:

```
contribution = product margin + delivery fee paid by the shopper − rider cost of that slot
product margin = 16% of the ₹550 basket = ₹88
rider cost     = ₹30 + ₹1.20 × (rider load % − 60), when load is above 60%; otherwise ₹30
```

The idea: when riders are idle, a drop costs only the base per-drop pay. When they're swamped, you pay surge incentives. A slot is **peak** at 70% rider load or above.

| Slot (tomorrow) | Rider load | Type | Riders free | Rider cost | `flat` fee → contribution | `load_priced` fee → contribution |
|---|---|---|---|---|---|---|
| 11 AM – 1 PM | 50% | off-peak | 10 | ₹30 | ₹30 → ₹88 | ₹15 → ₹73 |
| 1 – 3 PM | 35% | off-peak | 13 | ₹30 | ₹30 → ₹88 | ₹15 → ₹73 |
| 3 – 5 PM | 30% | off-peak | 14 | ₹30 | ₹30 → ₹88 | ₹15 → ₹73 |
| 5 – 7 PM | 80% | peak | 4 | ₹54 | ₹30 → ₹64 | ₹40 → ₹74 |
| 7 – 9 PM | 100% | peak | 0 | ₹78 | ₹30 → ₹40 | ₹40 → ₹50 |
| 9 – 11 PM | 75% | peak | 5 | ₹48 | ₹30 → ₹70 | ₹40 → ₹80 |

All of these numbers are **assumptions** chosen to be plausible for an Indian quick-commerce dark store. They are not data from any real company. They live in one file, [`shared/model.js`](shared/model.js), which both the app and the simulator import, so the two can't disagree.

**Why "per shopper" and not "per order"?** Flagsmith's **Mean** aggregation averages over *every exposed shopper*, and a shopper who didn't order counts as ₹0 (we checked this in Flagsmith's source). So the secondary metric blends "did they order?" with "how much did the order earn?". That's arguably the better business number, but it isn't contribution per order, and it's labelled accordingly.

---

## Simulated shoppers

The Track 01 FAQ allows simulated traffic. [`scripts/simulate.mjs`](scripts/simulate.mjs) sends each simulated shopper through the **real Flagsmith pipeline**:

1. A new identity `sim_<run>_<n>` asks Flagsmith for the flag with `getExperimentFlag` (Node SDK). Flagsmith decides the variant and records the exposure.
2. The shopper picks a slot using the behaviour model below.
3. They may place an order. If they do, `order_placed` (with its value) and, for off-peak slots, `offpeak_slot_chosen` are sent with `trackEvent`.

**Behaviour model** (all in the `simulation` block of [`experiment.config.json`](experiment.config.json)):

- Each shopper has a **preferred slot**, mostly evening: 7–9 PM 35%, 5–7 PM 25%, 9–11 PM 15%, 11 AM–1 PM 10%, 1–3 PM 8%, 3–5 PM 7%.
- 35% are **flexible**: moving one slot away costs them little. The other 65% are **fixed** and strongly prefer their slot.
- Each shopper has a **price sensitivity** between 0.02 and 0.12 per rupee.
- Slot choice is a random-utility (logit) model: appeal falls with distance from the preferred slot and with the fee. A "riders free" chip adds a small reassurance bonus.
- **Ordering:** 78% of shoppers order at ₹30. Each extra rupee of fee lowers that by 0.4 points, and each rupee saved raises it by the same.

**This model is something we made up, not something we measured.** A simulated result can only reflect the assumptions you put in. What the simulation shows is that the whole loop works end to end (flag, bucketing, exposure, events, metrics, statistics), and what effect size our assumptions imply. It is **not evidence about real shoppers**.

---

## Honest limits

- **Hypothetical orders.** Nothing is ordered or paid for, and people choose differently when real money and real dinner plans are involved.
- **Simulated traffic.** The results above come from simulated shoppers following the made-up model described above. To learn how real people behave, the app would need to be hosted and shared, and the test re-run on real sessions. The app is ready for that: browser shoppers are tagged `web_`, simulated ones `sim_`.
- **Contribution is an estimate** from the made-up cost model above, not real unit economics.
- **The cost model is static.** Moving orders out of 7 PM would make 7 PM cheaper to serve, but the model doesn't capture that feedback. That makes it conservative: it likely understates the benefit.
- **One basket, one day, six slots.** Real baskets vary, and so does demand by day.
- **The guardrail isn't cleared** at this sample size (see [Results](#results)).
- **Events are at-least-once.** Flagsmith notes that retries can slightly inflate Mean, Sum and Count metrics. Occurrence metrics and exposures aren't affected.

---

## Project structure

```
slotwise/
├── app/                      # the demo checkout (React + Vite)
│   ├── index.html
│   └── src/
│       ├── App.jsx           # flag read + exposure (useExperiment), order events (trackEvent)
│       ├── flagsmith.js      # SDK options: identity, self-hosted API and events URLs
│       ├── main.jsx
│       └── styles.css
├── shared/model.js           # slots, fees, cost model: shared by app and simulator
├── experiment.config.json    # flag, metrics, hypothesis, simulation assumptions
├── scripts/
│   ├── bootstrap.mjs         # Flagsmith org / project / environment / keys / warehouse
│   ├── experiment.mjs        # create / start / status / results / reset
│   ├── simulate.mjs          # simulated shoppers through the Node SDK
│   └── lib/flagsmith-api.mjs # tiny Admin API client
├── results/latest.json       # raw results from Flagsmith
├── video/                    # the walkthrough film, as code (npm run video)
│   ├── walkthrough.html/.js  # scenes and motion (GSAP timeline)
│   ├── render.mjs            # headless Chrome → frames → ffmpeg
│   ├── music.mjs             # synthesised music and sound effects
│   ├── mix.mjs, retime.mjs   # final mix; re-time to a voiceover
│   └── voiceover.md          # narration script
├── docs/screenshots/
└── flagsmith/docker-compose.yml
```

---

## Words used in this README

- **Feature flag:** a switch, stored in Flagsmith, that decides which version of a feature someone sees, without redeploying.
- **Multivariate flag:** a flag with more than on/off: here, `flat` or `load_priced`.
- **Exposure:** the moment a shopper actually sees a version. Only exposed shoppers count in the results.
- **Occurrence:** for each shopper, "did the event happen at least once?" (1 or 0). The average of these is a rate.
- **Mean:** for each shopper, the average `value` of their events (₹0 if none), then averaged across shoppers.
- **Guardrail:** a metric you're not trying to improve, but must not make worse.
- **Lift:** how much the variation differs from control, relative to control. +83% means 1.83 times the control rate.
- **95% credible interval:** the range the true lift very probably lies in. If it includes 0%, the result is inconclusive.
- **Chance to beat control:** the probability the variation is truly better. Flagsmith calls over 95% "winning" and under 5% "losing".
