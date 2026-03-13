# Scenarios & Troubleshooting

## Happy Path

```
1. User connects wallet
2. Client calls POST /api/invoice → receives { transaction, memo, startTime, endTime, amount }
3. Client: signAndSendPayment(transaction, signTransaction, connection)
4. Client: calls POST /api/confirm with { signature, memo, startTime, endTime, amount, user }
5. Server: verifyPayment() → true after 1–3 retries
6. Server: executeBuyback() → buys agent token on pump.fun
7. Server: burnBuybackTokens() → burns purchased tokens
8. Server: markProcessed(memo)
9. Server: delivers service → returns 200
```

## Duplicate Payment Attempt

```
User submits the same invoice twice.
→ Second call: isAlreadyProcessed(memo) → true
→ Skip buyback, deliver service (or reject, depending on your logic)
→ No double buyback executed ✓
```

## Expired Invoice

```
User tries to pay after endTime has passed.
→ pump.fun program rejects the on-chain transaction
→ validateInvoicePayment() returns false
→ Server responds: "Payment not confirmed on-chain"
→ No buyback triggered ✓
```

## Payment Not Confirmed Yet

```
Transaction broadcast but not confirmed when server checks.
→ verifyPayment() retries up to 10× with 2s delay (20s total window)
→ If confirmed within window: proceeds to buyback
→ If not confirmed: returns false — client can retry confirmation
```

## Buyback TX Fails

```
executeBuyback() throws (e.g. wrong accounts, insufficient compute)
→ markProcessed() is NOT called (it's called after success only)
→ Client can re-trigger the confirm endpoint
→ verifyPayment() will still return true (payment is on-chain)
→ Buyback retried safely ✓
```

---

## Troubleshooting

| Error | Likely Cause | Fix |
|---|---|---|
| `validateInvoicePayment` returns `false` after 20s | TX dropped or not confirmed | Increase retry count or check explorer |
| Buyback TX fails: "compute exceeded" | CU limit too low | Increase `ComputeBudgetProgram.setComputeUnitLimit` to `300_000` |
| Buyback TX fails: "invalid account" | PDA accounts wrong | Derive bonding curve + associated accounts for your specific mint |
| Burn TX fails: "account not found" | Buy hasn't settled | Increase post-buy delay from 3s to 5–10s |
| Double buyback triggered | No idempotency check | Add `isAlreadyProcessed` guard before `executeBuyback` |
| `sendTransaction` fails on mainnet | Wrong RPC | Use `https://rpc.solanatracker.io/public` or `https://rpc.ankr.com/solana` |
| `bs58.decode` fails | Wrong private key format | Ensure `BUYBACK_WALLET_PRIVATE_KEY` is base58-encoded, not a JSON array |
| Token price not rising | Batched buybacks too infrequent | Switch to `BUYBACK_TRIGGER=immediate` or reduce `BUYBACK_BATCH_SIZE` |

---

## Testing Checklist

- [ ] Invoice generation produces unique memos each time
- [ ] `verifyPayment` returns `true` for a paid invoice
- [ ] `verifyPayment` returns `false` for an unpaid / expired invoice
- [ ] `isAlreadyProcessed` prevents double buyback on duplicate calls
- [ ] `executeBuyback` logs correct amount spent
- [ ] `burnBuybackTokens` reduces token account balance to 0
- [ ] `flushBuybackQueue` correctly aggregates pending amounts
- [ ] `.env` is in `.gitignore` and never committed
- [ ] `BUYBACK_WALLET_PRIVATE_KEY` is never prefixed with `NEXT_PUBLIC_`
