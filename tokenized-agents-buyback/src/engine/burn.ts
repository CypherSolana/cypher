import "dotenv/config";
import {
  Connection,
  Keypair,
  PublicKey,
  sendAndConfirmTransaction,
  Transaction,
} from "@solana/web3.js";
import {
  createBurnInstruction,
  getAssociatedTokenAddress,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

/**
 * Burns all agent tokens held by the buyback wallet.
 *
 * Called automatically after a successful buyback when BUYBACK_ACTION=burn.
 * Burning permanently removes tokens from circulation, reducing supply
 * and creating the strongest possible upward price pressure.
 */
export async function burnBuybackTokens(
  buybackKeypair: Keypair,
  agentMint: PublicKey,
  connection: Connection
): Promise<void> {
  const tokenAccount = await getAssociatedTokenAddress(
    agentMint,
    buybackKeypair.publicKey
  );

  let balance: bigint;

  try {
    const accountInfo = await connection.getTokenAccountBalance(tokenAccount);
    balance = BigInt(accountInfo.value.amount);
  } catch {
    console.warn("[Burn] Token account not found or balance is zero — skipping burn");
    return;
  }

  if (balance === 0n) {
    console.log("[Burn] Balance is zero — nothing to burn");
    return;
  }

  const burnIx = createBurnInstruction(
    tokenAccount,
    agentMint,
    buybackKeypair.publicKey,
    balance,
    [],
    TOKEN_PROGRAM_ID
  );

  const tx = new Transaction().add(burnIx);
  const signature = await sendAndConfirmTransaction(
    connection,
    tx,
    [buybackKeypair],
    { commitment: "confirmed" }
  );

  console.log(`[Burn] Burned ${balance} tokens of ${agentMint.toBase58()} — signature: ${signature}`);
}
