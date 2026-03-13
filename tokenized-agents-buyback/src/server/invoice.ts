import "dotenv/config";

export interface InvoiceParams {
  amount: string;
  memo: string;
  startTime: string;
  endTime: string;
}

/**
 * Generates a unique invoice for a single payment.
 * The memo is a random large integer — unique per request.
 * The invoice is valid for 24 hours from creation.
 */
export function generateInvoiceParams(): InvoiceParams {
  const memo = String(Math.floor(Math.random() * 900_000_000_000) + 100_000);
  const now = Math.floor(Date.now() / 1000);
  const startTime = String(now);
  const endTime = String(now + 86_400); // valid for 24 hours
  const amount = process.env.PRICE_AMOUNT || "1000000";

  return { amount, memo, startTime, endTime };
}
