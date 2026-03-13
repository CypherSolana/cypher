# Wallet Integration Guide

Full setup for Solana wallet adapter in a Next.js or React application.

## Install

```bash
npm install \
  @solana/wallet-adapter-react \
  @solana/wallet-adapter-react-ui \
  @solana/wallet-adapter-wallets \
  @solana/web3.js
```

## WalletProvider Setup

Wrap your app (or page) with the provider. Put this in `_app.tsx` (Next.js) or your root `App.tsx`.

```tsx
import { FC, ReactNode, useMemo } from "react";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import {
  PhantomWalletAdapter,
  SolflareWalletAdapter,
  BackpackWalletAdapter,
} from "@solana/wallet-adapter-wallets";
import { clusterApiUrl } from "@solana/web3.js";

// Default styles for the wallet modal
import "@solana/wallet-adapter-react-ui/styles.css";

interface WalletContextProviderProps {
  children: ReactNode;
}

const WalletContextProvider: FC<WalletContextProviderProps> = ({ children }) => {
  const endpoint = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || clusterApiUrl("mainnet-beta");

  const wallets = useMemo(
    () => [
      new PhantomWalletAdapter(),
      new SolflareWalletAdapter(),
      new BackpackWalletAdapter(),
    ],
    []
  );

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
};

export default WalletContextProvider;
```

## Using in a Component

```tsx
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { signAndSendPayment } from "../client/signAndSend";

function PaymentButton({ txBase64, onSuccess }: { txBase64: string; onSuccess: (sig: string) => void }) {
  const { signTransaction, connected } = useWallet();
  const { connection } = useConnection();

  const handlePay = async () => {
    if (!signTransaction || !connected) return;
    try {
      const sig = await signAndSendPayment(txBase64, signTransaction, connection);
      onSuccess(sig);
    } catch (err) {
      console.error("Payment failed:", err);
    }
  };

  return (
    <div>
      {!connected ? (
        <WalletMultiButton />
      ) : (
        <button onClick={handlePay}>Pay & Get Access</button>
      )}
    </div>
  );
}
```

## Key Rules

- Call `useWallet()` and `useConnection()` **only at the top level of a component** — never inside async functions or callbacks.
- Pass `signTransaction` and `connection` as arguments into async helpers.
- `autoConnect` will reconnect the user's last wallet on page load.
- The `WalletMultiButton` handles connect, disconnect, and wallet selection UI automatically.

## Supported Wallets

| Wallet | Adapter |
|---|---|
| Phantom | `PhantomWalletAdapter` |
| Solflare | `SolflareWalletAdapter` |
| Backpack | `BackpackWalletAdapter` |
| Coinbase | `CoinbaseWalletAdapter` |
| Torus | `TorusWalletAdapter` |

Add or remove adapters from the `wallets` array as needed.
