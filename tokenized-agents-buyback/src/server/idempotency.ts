/**
 * Idempotency guard for buyback execution.
 *
 * Prevents a single payment from triggering more than one buyback
 * in the event of retries, network failures, or duplicate webhooks.
 *
 * This is an in-memory implementation suitable for development and
 * single-instance deployments. For production, replace with a Redis
 * or database-backed store to persist across restarts and scale
 * across multiple instances.
 */

const processedMemos = new Map<string, number>(); // memo → unix timestamp processed

/**
 * Returns true if this memo has already been processed (buyback executed).
 */
export function isAlreadyProcessed(memo: string): boolean {
  return processedMemos.has(memo);
}

/**
 * Marks a memo as processed. Call this immediately after a successful buyback.
 */
export function markProcessed(memo: string): void {
  processedMemos.set(memo, Math.floor(Date.now() / 1000));
  console.log(`[Idempotency] Marked memo ${memo} as processed`);
}

/**
 * Optional: prune entries older than maxAgeSeconds to prevent memory growth.
 * Call periodically (e.g. every hour) in long-running processes.
 */
export function pruneOldEntries(maxAgeSeconds = 86_400 * 7): void {
  const cutoff = Math.floor(Date.now() / 1000) - maxAgeSeconds;
  for (const [memo, timestamp] of processedMemos.entries()) {
    if (timestamp < cutoff) {
      processedMemos.delete(memo);
    }
  }
}

// ---------------------------------------------------------------------------
// Production drop-in — uncomment and adapt when using Redis:
// ---------------------------------------------------------------------------
//
// import Redis from "ioredis";
// const redis = new Redis(process.env.REDIS_URL!);
//
// export async function isAlreadyProcessed(memo: string): Promise<boolean> {
//   const val = await redis.get(`buyback:processed:${memo}`);
//   return val !== null;
// }
//
// export async function markProcessed(memo: string): Promise<void> {
//   // Expire after 30 days
//   await redis.set(`buyback:processed:${memo}`, "1", "EX", 86_400 * 30);
// }
