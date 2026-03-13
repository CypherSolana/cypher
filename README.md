# 🚀 Pump Tokenized Agent — 100% Buyback Strategy

A payment-gated AI agent whose **entire revenue is used to buy back its own token** on [pump.fun](https://pump.fun), creating constant buy pressure targeting a **2× (100%) price increase**.

## How It Works

```
User pays invoice → Payment verified on-chain → 100% of funds buy agent token → Tokens burned → Price rises
```

No revenue is kept by the operator. Every payment fuels buybacks.

---

## Repository Structure

```
.
├── SKILL.md                        # Agent skill definition (for Claude / AI agents)
├── README.md                       # This file
├── .env.example                    # Environment variable template
├── package.json                    # Dependencies
├── tsconfig.json                   # TypeScript config
├── src/
│   ├── server/
│   │   ├── invoice.ts              # Generate invoice parameters
│   │   ├── buildTransaction.ts     # Build unsigned payment transaction
│   │   ├── verifyPayment.ts        # Verify on-chain payment with retries
│   │   └── idempotency.ts          # Prevent double buybacks
│   ├── client/
│   │   └── signAndSend.ts          # Client-side sign + send transaction
│   └── engine/
│       ├── buyback.ts              # Execute buyback on pump.fun
│       ├── burn.ts                 # Burn purchased tokens
│       └── batch.ts                # Optional batched buyback mode
└── references/
    ├── WALLET_INTEGRATION.md       # Solana wallet adapter setup
    └── SCENARIOS.md                # Test scenarios & troubleshooting
```

---

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
# Fill in your values — see .env.example for details
```

### 3. Run the agent

```bash
npx ts-node src/server/invoice.ts
```

---

## Buyback Mechanics

| Setting | Value | Effect |
|---|---|---|
| Revenue allocation | 100% | Maximum buy pressure |
| Post-buyback action | `burn` | Hard supply reduction |
| Post-buyback action | `lock` | Treasury accumulation |
| Trigger mode | `immediate` | Buy per payment |
| Trigger mode | `batched` | Aggregate → bigger single buy |

### Why 100% Buybacks Drive a 2×

- Every payment creates an on-chain buy order for the token
- Burned tokens reduce circulating supply permanently
- No sell pressure from the operator (zero revenue extracted)
- Batched mode produces larger single buys with higher price impact

---

## Security

- Buyback wallet private key is **server-side only** — never in client code
- All payments verified on-chain before buyback executes
- Idempotency guard prevents any payment triggering more than one buyback
- Users sign their own transactions — the server never holds user funds

---

## References

- [pump.fun](https://pump.fun)
- [@pump-fun/agent-payments-sdk](https://www.npmjs.com/package/@pump-fun/agent-payments-sdk)
- [Solana Web3.js](https://solana-labs.github.io/solana-web3.js/)
- [Wallet Integration Guide](./references/WALLET_INTEGRATION.md)
- [Scenarios & Troubleshooting](./references/SCENARIOS.md)
