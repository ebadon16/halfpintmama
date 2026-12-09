// A limited run of signed copies. Three env vars turn it on:
//
//   SHOP_STOCK_TOTAL  — copies on hand for this run (unset = no stock tracking)
//   SHOP_STOCK_SINCE  — YYYY-MM-DD; book orders placed on or after this day count
//                       against the run, so an earlier batch that already shipped
//                       from its own copies does not
//   SHOP_STOCK_LOW    — at or below this many left, /shop says how many (default 15)
//
// Stripe is the ledger: sold = paid, unrefunded book orders since the start day.
// A refund puts the copy back. Nothing to reset by hand between runs; set a new
// total and a new start day.

import type Stripe from "stripe";
import { META_PRODUCTS, findBookOrders, isRefunded } from "./orders";
import { getMaxBooksPerOrder, getStripe } from "./stripe";

export interface StockConfig {
  total: number;
  since: Date;
  lowAt: number;
}

export interface Stock {
  total: number;
  sold: number;
  left: number;
  low: boolean;
  soldOut: boolean;
}

export function getStockConfig(): StockConfig | null {
  const total = Number(process.env.SHOP_STOCK_TOTAL);
  const sinceRaw = process.env.SHOP_STOCK_SINCE ?? "";
  if (!process.env.SHOP_STOCK_TOTAL || !Number.isInteger(total) || total < 0) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sinceRaw) || Number.isNaN(Date.parse(`${sinceRaw}T00:00:00Z`))) return null;
  const low = Number(process.env.SHOP_STOCK_LOW);
  return {
    total,
    since: new Date(`${sinceRaw}T00:00:00Z`),
    lowAt: process.env.SHOP_STOCK_LOW && Number.isInteger(low) && low >= 0 ? low : 15,
  };
}

// Pure, so the thresholds can be tested without Stripe.
export function stockFrom(cfg: StockConfig, sold: number): Stock {
  const left = Math.max(cfg.total - sold, 0);
  return { total: cfg.total, sold, left, low: left > 0 && left <= cfg.lowAt, soldOut: left === 0 };
}

async function countSold(since: Date): Promise<number> {
  // More than one copy per order is possible: the PaymentIntent does not carry
  // the quantity, so read the full orders. Slower, but exact.
  if (getMaxBooksPerOrder() > 1) {
    return (await findBookOrders())
      .filter((o) => o.created !== null && o.created >= since)
      .reduce((n, o) => n + o.quantity, 0);
  }
  // One copy per order: one search, no per-order lookups.
  let sold = 0;
  for await (const pi of getStripe().paymentIntents.search({
    query: `metadata["${META_PRODUCTS}"]:"book" AND status:"succeeded" AND created>=${Math.floor(since.getTime() / 1000)}`,
    limit: 100,
    expand: ["data.latest_charge"],
  })) {
    const charge = typeof pi.latest_charge === "object" ? (pi.latest_charge as Stripe.Charge | null) : null;
    if (!isRefunded(charge)) sold++;
  }
  return sold;
}

// Held briefly in memory so a burst of checkout clicks is one Stripe search.
let cached: { at: number; key: string; stock: Stock } | null = null;
const CACHE_MS = 20_000;

// null = stock tracking is off. Throws if Stripe cannot be read; callers decide
// whether to fail open.
export async function getStock(): Promise<Stock | null> {
  const cfg = getStockConfig();
  if (!cfg) return null;
  const key = `${cfg.total}|${cfg.since.toISOString()}|${cfg.lowAt}`;
  if (cached && cached.key === key && Date.now() - cached.at < CACHE_MS) return cached.stock;
  const stock = stockFrom(cfg, await countSold(cfg.since));
  cached = { at: Date.now(), key, stock };
  return stock;
}
