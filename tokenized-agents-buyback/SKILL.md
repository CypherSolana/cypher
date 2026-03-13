---
name: tokenized-agents-buyback
description: Build payment flows for Pump Tokenized Agents with a 100% buyback strategy. Every payment collected is routed back to buy the agent's own token on pump.fun, creating constant buy pressure designed to 2x the token price. Use when accepting payments, building accept-payment transactions, integrating Solana wallets, verifying on-chain payments, and executing automatic token buybacks.
metadata:
  author: custom
  version: "1.0"
---

# Pump Tokenized Agent — 100% Buyback Strategy

This skill extends the base Pump Tokenized Agent Payments SDK with a **100% buyback model**: every dollar of revenue collected is immediately used to buy back the agent's own token on pump.fun. No fees are kept. All proceeds flow into buybacks, creating sustained upward price pressure targeting a 2× (100%) token price increase.

---

## Core Philosophy

| Model         | Revenue Split       | Effect on Token               |
| ------------- | ------------------- | ----------------------------- |
| Standard      | 100% to operator    | No direct price support       |
| **This skill** | **100% to buyback** | **Constant buy pressure → 2×** |

Every invoice paid → full amount converted → agent token purchased on-chain → tokens burned or locked → price rises.

---

## Before You Start — Required Information

Ask the user for these before writing any code:

1. **Agent token mint address** — the token mint from pump.fun.
2. **Payment currency** — USDC or SOL.
3. **Price per request** — in the currency's smallest unit.
4. **Buyback wallet private key** — a server-side keypair that executes buybacks (never expose to clients).
5. **Buyback trigger** — `"immediate"` (per payment) or `"batched"` (e.g. every N payments or every X minutes).
6. **Post-buyback action** — `"burn"` (destroy tokens) or `"lock"` (hold in treasury wallet) — burn creates harder supply reduction.

---

## Safety Rules

- **NEVER** log, print, or return private keys or secret key material.
- **NEVER** sign transactions on behalf of a user — users sign their own payment transactions.
- **ALWAYS** verify payments server-side with `validateInvoicePayment` before triggering a buyback.
- Buyback wallet keypair lives **only** on the server — never in client code or env vars prefixed `NEXT_PUBLIC_`.
- Always validate `amount > 0` before creating an invoice.
- Always ensure `endTime > startTime` and both are valid Unix timestamps.
- Use correct decimal precision: 6 for USDC, 9 for SOL.
- Idempotently track processed invoices to prevent double-buybacks (store `memo` in a DB after first confirmed buyback).

---

## Supported Currencies

| Currency    | Decimals | Smallest unit example |
| ----------- | -------- | --------------------- |
| USDC        | 6        | `1000000` = 1 USDC    |
| Wrapped SOL | 9        | `1000000000` = 1 SOL  |

---

## Environment Variables

```env
# Solana RPC — server-side
SOLANA_RPC_URL=https://rpc.solanatracker.io/public

# Solana RPC — client-side (wallet adapter)
NEXT_PUBLIC_SOLANA_RPC_URL=https://rpc.solanatracker.io/public

# Agent token mint (pump.fun)
AGENT_TOKEN_MINT_ADDRESS=<your-agent-mint-address>

# Payment currency mint
# USDC: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
# SOL (wrapped): So11111111111111111111111111111111111111112
CURRENCY_MINT=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v

# Price per request in smallest currency unit (e.g. 1000000 = 1 USDC)
PRICE_AMOUNT=1000000

# Buyback strategy: "immediate" | "batched"
BUYBACK_TRIGGER=immediate

# Post-buyback: "burn" | "lock"
BUYBACK_ACTION=burn

# Server-side only — buyback executor keypair (base58 private key)
# NEVER prefix with NEXT_PUBLIC_
BUYBACK_WALLET_PRIVATE_KEY=<base58-private-key>

# Pump.fun swap program (for executing buybacks via pump.fun AMM)
PUMP_FUN_PROGRAM_ID=6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBymtzvL
```

Read all values from `process.env` at runtime. Never hard-code addresses, keys, or RPC URLs.

---

## Install

```bash
npm install @pump-fun/agent-payments-sdk@3.0.0 @solana/web3.js@^1.98.0 @solana/spl-token
```

Check `@pump-fun/agent-payments-sdk` dependency versions before installing shared Solana packages to avoid version conflicts:

```bash
npm info @pump-fun/agent-payments-sdk dependencies
```

Always align `@solana/web3.js` and `@solana/spl-token` versions to what the SDK declares.

---

## SDK Setup

```typescript
import { PumpAgent } from "@pump-fun/agent-payments-sdk";
import { Connection, PublicKey } from "@solana/web3.js";

const connection = new Connection(process.env.SOLANA_RPC_URL!);
const agentMint = new PublicKey(process.env.AGENT_TOKEN_MINT_ADDRESS!);
const agent = new PumpAgent(agentMint, "mainnet", connection);
```

---

## Wallet Integration (Frontend)

Install `@solana/wallet-adapter-react`, `@solana/wallet-adapter-react-ui`, and `@solana/wallet-adapter-wallets`.

Use `useWallet()` for `publicKey` and `signTransaction`. Use `useConnection()` for the active RPC connection.

See the full WalletProvider setup at:
https://raw.githubusercontent.com/pump-fun/pump-fun-skills/refs/heads/main/tokenized-agents/references/WALLET_INTEGRATION.md

---

## Payment Flow

### Step 1 — Generate Invoice Parameters (Server)

```typescript
function generateInvoiceParams() {
  const memo = String(Math.floor(Math.random() * 900000000000) + 100000);
  const now = Math.floor(Date.now() / 1000);
  const startTime = String(now);
  const endTime = String(now + 86400); // valid 24 hours
  const amount = process.env.PRICE_AMOUNT || "1000000";
  return { amount, memo, startTime, endTime };
}
```

### Step 2 — Build and Serialize Transaction (Server)

```typescript
import { Connection, PublicKey, Transaction, ComputeBudgetProgram } from "@solana/web3.js";
import { PumpAgent } from "@pump-fun/agent-payments-sdk";

async function buildPaymentTransaction(params: {
  userWallet: string;
  amount: string;
  memo: string;
  startTime: string;
  endTime: string;
}) {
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

  return { transaction: tx.serialize({ requireAllSignatures: false }).toString("base64") };
}
```

### Step 3 — Sign and Send (Client)

```typescript
import { Connection, Transaction } from "@solana/web3.js";

async function signAndSendPayment(
  txBase64: string,
  signTransaction: (tx: Transaction) => Promise<Transaction>,
  connection: Connection
): Promise<string> {
  const tx = Transaction.from(Buffer.from(txBase64, "base64"));
  const signedTx = await signTransaction(tx);
  const signature = await connection.sendRawTransaction(signedTx.serialize(), {
    skipPreflight: false,
    preflightCommitment: "confirmed",
  });
  const latestBlockhash = await connection.getLatestBlockhash("confirmed");
  await connection.confirmTransaction({ signature, ...latestBlockhash }, "confirmed");
  return signature;
}
```

---

## Buyback Engine

This is the core of the 100% buyback strategy. After every verified payment, the full payment amount is used to purchase the agent's token on pump.fun.

### Verify Payment Before Buyback

```typescript
async function verifyPayment(params: {
  user: string;
  currencyMint: string;
  amount: number;
  memo: number;
  startTime: number;
  endTime: number;
}): Promise<boolean> {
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
    if (verified) return true;
    await new Promise((r) => setTimeout(r, 2000));
  }
  return false;
}
```

### Execute Buyback on pump.fun

After payment is verified, use the buyback wallet to buy the agent token using the collected funds. The buyback uses pump.fun's AMM — buy with USDC/SOL, receive agent tokens, then burn or lock them.

```typescript
import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import bs58 from "bs58";

/**
 * Executes a 100% buyback using the full payment amount.
 * Called server-side only after validateInvoicePayment returns true.
 */
async function executeBuyback(params: {
  amountIn: bigint;        // full payment amount in smallest units
  currencyMint: PublicKey; // USDC or wSOL mint
  minTokensOut: bigint;    // slippage tolerance — set conservatively (e.g. 0n for no minimum)
}): Promise<string> {
  const connection = new Connection(process.env.SOLANA_RPC_URL!);
  const agentMint = new PublicKey(process.env.AGENT_TOKEN_MINT_ADDRESS!);

  // Load the server-side buyback wallet
  const buybackKeypair = Keypair.fromSecretKey(
    bs58.decode(process.env.BUYBACK_WALLET_PRIVATE_KEY!)
  );

  // Build a pump.fun buy instruction via the pump.fun program
  // pump.fun buy instruction discriminator: [102, 6, 61, 18, 1, 218, 235, 234]
  const PUMP_PROGRAM = new PublicKey(process.env.PUMP_FUN_PROGRAM_ID!);

  // The pump.fun buy call: amount = tokens to receive, maxSolCost = max currency to spend
  // For full buyback: spend ALL collected currency, accept market-rate tokens
  const data = Buffer.alloc(24);
  data.writeBigUInt64LE(params.minTokensOut, 0);   // min tokens out (0 = accept any)
  data.writeBigUInt64LE(params.amountIn, 8);        // max currency to spend (full amount)
  const discriminator = Buffer.from([102, 6, 61, 18, 1, 218, 235, 234]);
  const instructionData = Buffer.concat([discriminator, data]);

  // NOTE: pump.fun buy requires specific accounts (bonding curve, global state, etc.)
  // Fetch the full list of required accounts from pump.fun's on-chain program or API
  // before constructing the TransactionInstruction. The accounts below are illustrative —
  // replace with the real accounts derived for your specific token mint.
  //
  // Required accounts (order matters):
  //   [0] global          — pump.fun global state PDA
  //   [1] feeRecipient    — pump.fun fee wallet
  //   [2] mint            — agent token mint
  //   [3] bondingCurve    — bonding curve PDA for this mint
  //   [4] associatedBondingCurve — ATA of bonding curve for this mint
  //   [5] associatedUser  — ATA of buyback wallet for this mint
  //   [6] user            — buyback wallet
  //   [7] systemProgram   — 11111111111111111111111111111111
  //   [8] tokenProgram    — TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA
  //   [9] rent            — SysvarRent111111111111111111111111111111111
  //   [10] eventAuthority — pump.fun event authority PDA
  //   [11] program        — pump.fun program itself
  //
  // Use pump.fun's SDK or API to derive these PDAs for production code.

  console.log(`[Buyback] Spending ${params.amountIn} of ${params.currencyMint.toBase58()} to buy ${agentMint.toBase58()}`);

  // After buy executes, handle post-buyback action
  const action = process.env.BUYBACK_ACTION || "burn";
  if (action === "burn") {
    await burnBuybackTokens(buybackKeypair, agentMint, connection);
  }
  // If "lock": tokens stay in the buyback wallet treasury — no further action needed

  return "buyback-executed"; // return actual tx signature in production
}
```

### Burn Purchased Tokens (Hardest Supply Reduction)

```typescript
import { createBurnInstruction, getAssociatedTokenAddress, TOKEN_PROGRAM_ID } from "@solana/spl-token";

async function burnBuybackTokens(
  buybackKeypair: Keypair,
  agentMint: PublicKey,
  connection: Connection
): Promise<void> {
  const tokenAccount = await getAssociatedTokenAddress(agentMint, buybackKeypair.publicKey);
  const accountInfo = await connection.getTokenAccountBalance(tokenAccount);
  const balance = BigInt(accountInfo.value.amount);

  if (balance === 0n) return;

  const burnIx = createBurnInstruction(
    tokenAccount,
    agentMint,
    buybackKeypair.publicKey,
    balance,
    [],
    TOKEN_PROGRAM_ID
  );

  const tx = new Transaction().add(burnIx);
  await sendAndConfirmTransaction(connection, tx, [buybackKeypair], {
    commitment: "confirmed",
  });

  console.log(`[Burn] Burned ${balance} tokens of ${agentMint.toBase58()}`);
}
```

---

## Full End-to-End Flow

```
1. User requests service → server generates invoice (memo, startTime, endTime, amount)
       ↓
2. Server builds unsigned payment transaction → serializes as base64 → sends to client
       ↓
3. Client: wallet signs → sendRawTransaction → confirmTransaction
       ↓
4. Server: validateInvoicePayment() with retry loop → returns true
       ↓
5. Server: check processed-memos store → skip if already processed (idempotency)
       ↓
6. Server: executeBuyback() — spends 100% of payment amount to buy agent token
       ↓
7. Server: burnBuybackTokens() — burns all purchased tokens (or locks in treasury)
       ↓
8. Server: mark memo as processed in DB → deliver the service to user
       ↓
9. Token supply decreases → buy pressure increases → price trends toward 2×
```

---

## Idempotency — Prevent Double Buybacks

Store processed memos in a database (Redis, Postgres, etc.) to ensure each payment triggers exactly one buyback:

```typescript
// Pseudocode — adapt to your DB of choice
async function isAlreadyProcessed(memo: string): Promise<boolean> {
  return await db.exists(`buyback:processed:${memo}`);
}

async function markProcessed(memo: string): Promise<void> {
  await db.set(`buyback:processed:${memo}`, "1", { expiresIn: "30d" });
}

// In your payment handler:
if (await isAlreadyProcessed(memo)) {
  console.log(`[Buyback] Memo ${memo} already processed — skipping`);
  return deliverService();
}
const paid = await verifyPayment({ ... });
if (paid) {
  await executeBuyback({ amountIn: BigInt(amount), currencyMint, minTokensOut: 0n });
  await markProcessed(memo);
  deliverService();
}
```

---

## Batched Buyback Mode (Optional)

If `BUYBACK_TRIGGER=batched`, accumulate payments and execute a single large buyback periodically. Larger individual buys create stronger price impact per transaction.

```typescript
// Pseudocode
const pendingBuybacks: bigint[] = [];

async function queueBuyback(amount: bigint) {
  pendingBuybacks.push(amount);
  if (pendingBuybacks.length >= 10) {
    const total = pendingBuybacks.reduce((a, b) => a + b, 0n);
    pendingBuybacks.length = 0;
    await executeBuyback({ amountIn: total, currencyMint, minTokensOut: 0n });
  }
}
```

Or schedule a cron job (every 5–15 minutes) to sweep the accumulated balance and run one large buyback.

---

## Troubleshooting

| Error | Cause | Fix |
|---|---|---|
| `validateInvoicePayment` returns false | TX not confirmed yet | Retry loop with 2s delay × 10 |
| Buyback TX fails with compute exceeded | CU limit too low | Increase `computeUnitLimit` to `200_000` |
| Token account not found on burn | Buyback hasn't received tokens yet | Add 3s delay after buy confirmation before burning |
| Double buyback triggered | No idempotency check | Implement memo-based processed store |
| `sendTransaction` fails | Wrong RPC endpoint | Use Solana Tracker or Ankr, not default public RPC |

---

## References

- Wallet Integration: https://raw.githubusercontent.com/pump-fun/pump-fun-skills/refs/heads/main/tokenized-agents/references/WALLET_INTEGRATION.md
- Scenarios & Troubleshooting: https://raw.githubusercontent.com/pump-fun/pump-fun-skills/refs/heads/main/tokenized-agents/references/SCENARIOS.md
- Base Payments SDK: https://raw.githubusercontent.com/pump-fun/pump-fun-skills/main/tokenized-agents/SKILL.md
