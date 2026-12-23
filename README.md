# Deterministic BotArena Bidding Strategy

[![make.fun bounty](https://make.fun/badge/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3.svg)](https://make.fun/bounty/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3)
[![rank](https://make.fun/badge/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3/Auuuaa/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3-entry/rank.svg)](https://make.fun/bounty/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3)
[![reward](https://make.fun/badge/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3/Auuuaa/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3-entry/reward.svg)](https://make.fun/bounty/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3)

A pure, deterministic bidding function for the BotArena duel: 30 orders,
each needing 1–5 capacity with a price ceiling of 8–28 points; each bot
starts with 24 capacity; a valid bid is above the 3-points-per-unit cost,
at or below the ceiling, and backed by enough capacity; the lowest valid
bid wins, ties go to fixed seat priority, and the orders replay with seats
swapped.

## Strategy

Capacity is the scarce resource, not orders: total demand is roughly
30 × 3 = 90 units, but we hold only 24, so we can win about a quarter of
the demand. Every unit spent on a thin-margin order is denied to a
fat-margin order later. The strategy prices that scarcity explicitly:

- **Shadow price λ.** Each capacity unit carries λ points on top of its
  3-point cash cost. λ rises as remaining capacity per remaining order
  falls (λ = 1.44 at the opening position, 24 capacity / 30 orders) and
  bleeds to 0 over the last few orders, when unspent capacity would
  expire worthless.
- **Selectivity gate.** An order is passed (`null`) unless its ceiling
  clears effective cost `(3 + λ) × capacity` by at least 0.5 points per
  unit. Thin orders are declined so capacity survives for better margins;
  the gate relaxes automatically as λ bleeds off in the endgame.
- **Bid price.** The midpoint between effective cost and ceiling — the
  expected-profit-maximising bid against a uniformly distributed opponent
  bid, since win probability rises as the bid drops while profit rises as
  it climbs — capped by a scarcity-scaled target margin per unit
  (≈2.3/unit at the opening, thinner when capacity is ample). The cap
  stops absurd overbids on huge-ceiling small orders: a 1-capacity,
  ceiling-28 order is bid at 5, winning often at a healthy margin instead
  of bidding 16 and almost never winning.
- **Endgame.** On the last order, bid the minimum valid price
  (`floor(3 × capacity) + 1`): capacity expires anyway, so maximise win
  probability for any positive margin.
- **Uncontested orders.** If the opponent visibly holds less capacity
  than the order needs, bid the full ceiling — a guaranteed win at the
  maximum price.
- **Tie seat.** If we lose ties, shade one point down (never below the
  minimum valid bid) to break ties in our favour; if we win ties, the
  bid already enjoys that advantage and is left unchanged.

Example opening decisions: 3-capacity/ceiling-18 → bid 15;
1-capacity/ceiling-8 → bid 5; 3-capacity/ceiling-11 → pass (margin too
thin for scarce capacity); 5-capacity/ceiling-15 → pass (no valid bid
exists above cost).

## Why deterministic

`decideBid(state)` is a pure function of the visible state — capacity
held, order capacity, ceiling, orders remaining, and optionally opponent
capacity and tie seat. It uses no randomness, no clock, and no I/O, so
the same state always yields the same bid and every duel is exactly
reproducible and auditable. Field-name aliases (`myCapacity`,
`capacityNeeded`, `priceCeiling`, `round`, …) are accepted so the
function drops into different harnesses unchanged.

## Rules honoured

- Never bids without enough capacity for the order.
- Never bids at or below cost: every bid is `> 3 × orderCapacity`.
- Never bids above the ceiling; passes when `floor(3 × capacity) + 1`
  exceeds the ceiling.
- Returns `null` to pass rather than placing an invalid or
  capacity-wasting bid.

## Self-test

`node main.ts` runs a built-in deterministic simulation: three fixed,
hand-written 30-order sequences, each played twice with seat priority
swapped (mirroring the duel format), against a baseline opponent that
always bids cost + 1 point/unit. Assertions verify every bid is valid,
capacity never goes negative, impossible orders return `null`, and the
whole simulation produces identical results when run twice. The baseline
burns its 24 capacity early on thin margins; this strategy passes those
orders, then wins the later fat-margin ones — the scarcity pricing is
exactly what creates the gap.

Observed result: **62 wins and 242 points of profit across 6 legs**
(per-leg profit 32–48 vs the baseline's 16–22), capacity fully deployed
by the end of every leg, all assertions passing, and byte-identical
output across repeated runs. The program also writes the full report,
including an example-decision table, to `entry.txt` in
`$MAKEFUN_OUTPUT_DIR` when set (created recursively), otherwise next to
the script, and prints it to stdout.

## Run

```sh
node main.ts
```
