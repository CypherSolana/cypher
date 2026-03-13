import "dotenv/config";
import { PublicKey } from "@solana/web3.js";
import { executeBuyback } from "./buyback";

/**
 * Batched buyback mode.
 *
 * Accumulates payments in memory and executes a single large buyback
 * once the batch threshold is reached. Larger single buys produce higher
 * price impact per transaction compared to many small buys.
 *
 * Use when BUYBACK_TRIGGER=batched.
 *
 * For production: replace the in-memory queue with a Redis list or
 * database table so the queue persists across restarts and works across
 * multiple server instances.
 */

const pendingAmounts: bigint[] = [];

const BATCH_SIZE = parseInt(process.env.BUYBACK_BATCH_SIZE || "10", 10);

/**
 * Adds a payment amount to the pending queue.
 * Flushes and executes a bulk buyback when BATCH_SIZE is reached.
 */
export async function queueBuyback(amountIn: bigint): Promise<void> {
  const currencyMint = new PublicKey(process.env.CURRENCY_MINT!);

  pendingAmounts.push(amountIn);
  console.log(`[Batch] Queued ${amountIn} — queue size: ${pendingAmounts.length}/${BATCH_SIZE}`);

  if (pendingAmounts.length >= BATCH_SIZE) {
    await flushBuybackQueue();
  }
}

/**
 * Drains the pending queue and executes one aggregated buyback.
 * Call this from a cron job for time-based flushing (e.g. every 15 minutes).
 */
export async function flushBuybackQueue(): Promise<void> {
  if (pendingAmounts.length === 0) {
    console.log("[Batch] Queue is empty — nothing to flush");
    return;
  }

  const total = pendingAmounts.reduce((acc, v) => acc + v, 0n);
  const count = pendingAmounts.length;

  // Clear the queue before executing to prevent double-spend if executeBuyback throws
  pendingAmounts.length = 0;

  console.log(`[Batch] Flushing ${count} payments — total: ${total}`);

  const currencyMint = new PublicKey(process.env.CURRENCY_MINT!);

  await executeBuyback({ amountIn: total, currencyMint, minTokensOut: 0n });

  console.log(`[Batch] Bulk buyback complete — spent ${total} across ${count} payments`);
}

/**
 * Returns the current number of payments waiting in the queue.
 */
export function getPendingCount(): number {
  return pendingAmounts.length;
}

/**
 * Returns the total pending amount in the queue (smallest currency units).
 */
export function getPendingTotal(): bigint {
  return pendingAmounts.reduce((acc, v) => acc + v, 0n);
}

// ---------------------------------------------------------------------------
// Cron-based flushing example (using node-cron):
// ---------------------------------------------------------------------------
//
// import cron from "node-cron";
// import { flushBuybackQueue } from "./batch";
//
// // Flush every 15 minutes regardless of batch size
// cron.schedule("*/15 * * * *", async () => {
//   console.log("[Cron] Triggering scheduled buyback flush");
//   await flushBuybackQueue();
// });
