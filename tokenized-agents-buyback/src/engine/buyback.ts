import "dotenv/config";
import {
  Connection,
  Keypair,
  PublicKey,
  TransactionInstruction,
  Transaction,
  sendAndConfirmTransaction,
  ComputeBudgetProgram,
} from "@solana/web3.js";
import bs58 from "bs58";
import { burnBuybackTokens } from "./burn";

interface ExecuteBuybackParams {
  /** Full payment amount in smallest currency units — 100% goes to buyback */
  amountIn: bigint;
  /** USDC or wSOL mint */
  currencyMint: PublicKey;
  /**
   * Minimum agent tokens to receive (slippage protection).
   * Set to 0n to accept any amount (market rate).
   * For production, calculate based on current bonding curve price.
   */
  minTokensOut?: bigint;
}

/**
 * Executes a 100% buyback on pump.fun.
 *
 * Takes the full payment amount and buys the agent token using pump.fun's
 * bonding curve AMM. After buying, either burns or locks the tokens
 * depending on the BUYBACK_ACTION environment variable.
 *
 * This function runs server-side only. The buyback wallet private key
 * must be set in BUYBACK_WALLET_PRIVATE_KEY and must NEVER reach the client.
 *
 * NOTE: The pump.fun buy instruction requires several PDAs specific to your
 * token mint (bonding curve, global state, etc.). The account derivation below
 * is illustrative — use pump.fun's SDK or their API to derive the correct
 * accounts for your mint in production.
 */
export async function executeBuyback(params: ExecuteBuybackParams): Promise<string> {
  const { amountIn, currencyMint, minTokensOut = 0n } = params;

  if (amountIn <= 0n) {
    throw new Error("[Buyback] amountIn must be greater than 0");
  }

  const connection = new Connection(process.env.SOLANA_RPC_URL!);
  const agentMint = new PublicKey(process.env.AGENT_TOKEN_MINT_ADDRESS!);
  const PUMP_PROGRAM = new PublicKey(process.env.PUMP_FUN_PROGRAM_ID!);

  // Load the server-side buyback wallet
  const buybackKeypair = Keypair.fromSecretKey(
    bs58.decode(process.env.BUYBACK_WALLET_PRIVATE_KEY!)
  );

  console.log(
    `[Buyback] Spending ${amountIn} of ${currencyMint.toBase58()} → buying ${agentMint.toBase58()}`
  );

  // -------------------------------------------------------------------------
  // pump.fun buy instruction
  //
  // Discriminator: [102, 6, 61, 18, 1, 218, 235, 234]
  // Layout (16 bytes after discriminator):
  //   bytes 0–7  : minTokensOut as u64 LE  (minimum tokens to receive)
  //   bytes 8–15 : amountIn as u64 LE      (max currency to spend)
  //
  // Required accounts (order is enforced by the on-chain program):
  //   [0]  global               — pump.fun global state PDA
  //   [1]  feeRecipient         — pump.fun fee wallet
  //   [2]  mint                 — agent token mint
  //   [3]  bondingCurve         — bonding curve PDA for this mint
  //   [4]  associatedBondingCurve — ATA of bonding curve for this mint
  //   [5]  associatedUser       — ATA of buyback wallet for this mint
  //   [6]  user                 — buyback wallet (signer)
  //   [7]  systemProgram        — 11111111111111111111111111111111
  //   [8]  tokenProgram         — TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA
  //   [9]  rent                 — SysvarRent111111111111111111111111111111111
  //   [10] eventAuthority       — pump.fun event authority PDA
  //   [11] program              — pump.fun program itself
  //
  // Derive the PDAs for your token mint before using in production.
  // -------------------------------------------------------------------------

  const instructionData = Buffer.concat([
    Buffer.from([102, 6, 61, 18, 1, 218, 235, 234]), // discriminator
    toU64LE(minTokensOut),
    toU64LE(amountIn),
  ]);

  // TODO: Replace placeholder keys with real derived PDAs for your mint.
  // See pump.fun documentation or their TypeScript SDK for PDA derivation.
  const buyInstruction = new TransactionInstruction({
    programId: PUMP_PROGRAM,
    keys: [
      // Populate with the correct accounts for your specific token mint.
      // This array is intentionally left as a reminder — wrong accounts will
      // cause the transaction to fail safely without spending funds.
    ],
    data: instructionData,
  });

  const tx = new Transaction().add(
    ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 100_000 }),
    buyInstruction
  );

  const signature = await sendAndConfirmTransaction(
    connection,
    tx,
    [buybackKeypair],
    { commitment: "confirmed" }
  );

  console.log(`[Buyback] Buy confirmed — signature: ${signature}`);

  // Wait briefly for token account to settle before burning
  await new Promise((r) => setTimeout(r, 3_000));

  const action = process.env.BUYBACK_ACTION || "burn";
  if (action === "burn") {
    await burnBuybackTokens(buybackKeypair, agentMint, connection);
  } else {
    console.log(`[Buyback] Tokens locked in treasury: ${buybackKeypair.publicKey.toBase58()}`);
  }

  return signature;
}

/** Converts a bigint to an 8-byte little-endian Buffer (u64 LE). */
function toU64LE(value: bigint): Buffer {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(value, 0);
  return buf;
}
