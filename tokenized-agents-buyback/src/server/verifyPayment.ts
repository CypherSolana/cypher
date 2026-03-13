import "dotenv/config";
import { PublicKey } from "@solana/web3.js";
import { PumpAgent } from "@pump-fun/agent-payments-sdk";

interface VerifyPaymentParams {
  user: string;
  currencyMint: string;
  amount: number;
  memo: number;
  startTime: number;
  endTime: number;
}

/**
 * Verifies that a specific invoice was paid on-chain.
 * Retries up to 10 times with a 2s delay to account for confirmation lag.
 *
 * ALWAYS call this server-side before executing a buyback.
 * Never trust the client — clients can be spoofed.
 */
export async function verifyPayment(
  params: VerifyPaymentParams
): Promise<boolean> {
  const agentMint = new PublicKey(process.env.AGENT_TOKEN_MINT_ADDRESS!);
  const agent = new PumpAgent(agentMint);

  const invoiceParams = {
    user: new PublicKey(params.user),
    currencyMint: new PublicKey(params.currencyMint),
    amount: params.amount,
    memo: params.memo,
    startTime: params.startTime,
    endTime: params.endTime,
  };

  for (let attempt = 0; attempt < 10; attempt++) {
    const verified = await agent.validateInvoicePayment(invoiceParams);
    if (verified) {
      console.log(`[Verify] Payment confirmed on attempt ${attempt + 1}`);
      return true;
    }
    await new Promise((r) => setTimeout(r, 2_000));
  }

  console.warn(`[Verify] Payment NOT confirmed after 10 attempts — memo: ${params.memo}`);
  return false;
}
