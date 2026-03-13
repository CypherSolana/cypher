import "dotenv/config";
import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
  Transaction,
} from "@solana/web3.js";
import { PumpAgent } from "@pump-fun/agent-payments-sdk";

interface BuildPaymentTransactionParams {
  userWallet: string;
  amount: string;
  memo: string;
  startTime: string;
  endTime: string;
}

/**
 * Builds an unsigned payment transaction and returns it as a base64 string.
 * The client deserializes this, signs it with their wallet, and broadcasts it.
 *
 * Returns the base64 transaction string plus the invoice params needed
 * for server-side verification after the client confirms.
 */
export async function buildPaymentTransaction(
  params: BuildPaymentTransactionParams
): Promise<{ transaction: string }> {
  const connection = new Connection(process.env.SOLANA_RPC_URL!);
  const agentMint = new PublicKey(process.env.AGENT_TOKEN_MINT_ADDRESS!);
  const currencyMint = new PublicKey(process.env.CURRENCY_MINT!);

  const agent = new PumpAgent(agentMint, "mainnet", connection);
  const userPublicKey = new PublicKey(params.userWallet);

  const instructions = await agent.buildAcceptPaymentInstructions({
    user: userPublicKey,
    currencyMint,
    amount: params.amount,
    memo: params.memo,
    startTime: params.startTime,
    endTime: params.endTime,
  });

  const { blockhash } = await connection.getLatestBlockhash("confirmed");

  const tx = new Transaction();
  tx.recentBlockhash = blockhash;
  tx.feePayer = userPublicKey;
  tx.add(
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 100_000 }),
    ...instructions
  );

  const serialized = tx
    .serialize({ requireAllSignatures: false })
    .toString("base64");

  return { transaction: serialized };
}
