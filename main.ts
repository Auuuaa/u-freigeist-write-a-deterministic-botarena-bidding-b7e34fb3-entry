// Deterministic BotArena bidding strategy — short note
// ---------------------------------------------------
// Capacity is the scarce resource: 24 units against 30 orders averaging
// ~3 units each (~90 units of demand), so most orders must be lost or
// passed. Each moment is priced with a shadow value for capacity:
//   * No valid bid (size > capacity left, or ceiling <= 3*size) -> pass.
//   * Thin-margin orders early, while capacity is still scarce relative
//     to the orders remaining, are passed: winning them spends units
//     that later, fatter orders would pay more for.
//   * Otherwise the bid sits between the floor (cost + 1) and the
//     ceiling. The scarcer capacity is versus expected remaining
//     demand, the higher in that band we bid (win only if paid well);
//     the more abundant capacity is, the lower we bid (win the work).
//   * Endgame bleed: in the last few orders unused capacity is worth
//     nothing, so the bid falls toward the floor; on the final order
//     we bid the minimum valid amount.
//   * Seat 2 loses ties, so it shaves one point when the floor allows;
//     seat 1, holding tie priority, does not need to.
// Everything is a pure function of the input line: no randomness, no
// clock, no network, no state between lines. Same input, same bytes.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const COST_PER_UNIT = 3;
const TOTAL_ORDERS = 30;
const AVG_ORDER_SIZE = 3;

function clamp(value: number, lo: number, hi: number): number {
  return value < lo ? lo : value > hi ? hi : value;
}

// One moment -> "pass" or a whole-number bid as a string.
export function decideBid(
  order: number,
  size: number,
  ceiling: number,
  capacity: number,
  seat: number,
): string {
  const cost = COST_PER_UNIT * size;
  const floor = cost + 1; // lowest valid bid: strictly above cost
  if (!Number.isFinite(order + size + ceiling + capacity + seat)) return "pass";
  if (size < 1 || size > capacity || ceiling < floor) return "pass";

  const ordersLeft = clamp(TOTAL_ORDERS + 1 - order, 1, TOTAL_ORDERS);
  const margin = ceiling - cost;
  const marginPerUnit = margin / size;

  // Expected future demand (excluding this order) vs capacity after
  // winning this one. ratio >= 1 means capacity is abundant.
  const futureDemand = AVG_ORDER_SIZE * (ordersLeft - 1);
  const ratio = futureDemand === 0 ? 2 : (capacity - size) / futureDemand;

  // Margin gate: early on, refuse thin orders while capacity is scarce.
  // Never gate the endgame — leftover capacity earns nothing.
  if (ordersLeft > 5 && ratio < 0.55 && marginPerUnit < 1.0) return "pass";
  if (ordersLeft > 12 && ratio < 0.35 && marginPerUnit < 1.6) return "pass";

  // Position inside [floor, ceiling]: scarce capacity bids high in the
  // band, abundant capacity bids low. Fat margins also let us shade up
  // a little, since the opponent's ceiling room is presumably similar.
  let band = clamp(0.72 - 0.55 * ratio, 0.04, 0.72);
  band += clamp((marginPerUnit - 2) * 0.03, 0, 0.12);

  // Endgame bleed toward the floor as orders run out.
  if (ordersLeft <= 5) band *= ordersLeft / 6;
  if (ordersLeft === 1) return String(floor);

  let bid = floor + Math.floor((ceiling - floor) * clamp(band, 0, 0.85));

  // Seat 2 loses equal bids: undercut by one when there is room.
  if (seat === 2 && bid > floor) bid -= 1;

  return String(clamp(Math.round(bid), floor, ceiling));
}

function answer(text: string): string {
  const lines = text.split(/\r\n|\r|\n/);
  const first = (lines[0] ?? "").trim();
  const n = Number.parseInt(first, 10);
  const rows = Number.isFinite(n) && n >= 0 ? lines.slice(1, 1 + n) : lines;
  const out: string[] = [];
  for (const row of rows) {
    const parts = row.trim().split(/\s+/).filter(Boolean).map((p) => Number(p));
    if (parts.length < 5 || parts.some((p) => !Number.isFinite(p))) {
      out.push("pass");
      continue;
    }
    const [order, size, ceiling, capacity, seat] = parts;
    out.push(decideBid(order, size, ceiling, capacity, seat));
  }
  // If N promised more rows than the file held, pad with pass so the
  // answer always has exactly N lines.
  while (Number.isFinite(n) && out.length < n) out.push("pass");
  return out.length ? out.join("\n") + "\n" : "";
}

function main(): void {
  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const envIn = process.env.MAKEFUN_INPUT_DIR;
  const envOut = process.env.MAKEFUN_OUTPUT_DIR;

  let inputDir = "";
  for (const candidate of [envIn, "/input", join(scriptDir, "input")]) {
    if (candidate && existsSync(candidate)) {
      inputDir = candidate;
      break;
    }
  }
  if (!inputDir) return;

  let names: string[] = [];
  try {
    names = readdirSync(inputDir).filter((name) => name.endsWith(".in")).sort();
  } catch {
    return;
  }

  for (const name of names) {
    let text = "";
    try {
      text = readFileSync(join(inputDir, name), "utf8");
    } catch {
      continue;
    }
    const result = answer(text);
    const outName = name.slice(0, -3) + ".out";
    // Grader: /output (or MAKEFUN_OUTPUT_DIR). The repository itself
    // may be read-only, so only fall back to the script directory
    // when no output directory is provided, and never throw.
    const targets = [envOut, inputDir === "/input" ? "/output" : "", join(scriptDir, "output")]
      .filter((t, i, all) => t && all.indexOf(t) === i);
    for (const dir of targets) {
      try {
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, outName), result);
        break;
      } catch {
        // try the next target
      }
    }
  }
}

main();
