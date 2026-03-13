import "dotenv/config";
import { PublicKey } from "@solana/web3.js";
import { verifyPayment } from "./verifyPayment";
import { isAlreadyProcessed, markProcessed } from "./idempotency";
import { executeBuyback } from "../engine/buyback";
import { queueBuyback } from "../engine/batch";

interface HandlePaymentConfirmedParams {
  user: string;
  amount: string;
  memo: string;
  startTime: string;
  endTime: string;
}

/**
 * Called after the client reports a confirmed transaction signature.
 *
 * Flow:
 *  1. Check idempotency — skip if already processed
 *  2. Verify payment on-chain
 *  3. Execute buyback (immediate or batched)
 *  4. Mark memo as processed
 *  5. Deliver the service
 */
export async function handlePaymentConfirmed(
  params: HandlePaymentConfirmedParams
): Promise<{ success: boolean; message: string }> {
  const { user, amount, memo, startTime, endTime } = params;
  const currencyMint = process.env.CURRENCY_MINT!;

  // Step 1 — idempotency check
  if (isAlreadyProcessed(memo)) {
    console.log(`[Handler] Memo ${memo} already processed — delivering service without re-buyback`);
    return { success: true, message: "Already processed — service delivered" };
  }

  // Step 2 — verify on-chain payment
  const paid = await verifyPayment({
    user,
    currencyMint,
    amount: Number(amount),
    memo: Number(memo),
    startTime: Number(startTime),
    endTime: Number(endTime),
  });

  if (!paid) {
    return { success: false, message: "Payment not confirmed on-chain" };
  }

  // Step 3 — execute buyback (100% of payment amount)
  const trigger = process.env.BUYBACK_TRIGGER || "immediate";
  const currency = new PublicKey(currencyMint);
  const amountBigInt = BigInt(amount);

  if (trigger === "immediate") {
    await executeBuyback({ amountIn: amountBigInt, currencyMint: currency });
  } else {
    await queueBuyback(amountBigInt);
  }

  // Step 4 — mark as processed to prevent double buybacks
  markProcessed(memo);

  // Step 5 — deliver your service here
  console.log(`[Handler] Service delivered for memo ${memo}`);

  return { success: true, message: "Payment verified, buyback executed, service delivered" };
}
