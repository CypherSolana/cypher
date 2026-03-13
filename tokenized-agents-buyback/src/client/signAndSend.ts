import { Connection, Transaction } from "@solana/web3.js";

/**
 * Client-side helper: deserializes a base64 transaction from the server,
 * prompts the user to sign via their Solana wallet, then broadcasts it.
 *
 * Call useWallet() and useConnection() at the top level of your React
 * component and pass signTransaction + connection into this function.
 * Do NOT call hooks inside async functions.
 *
 * @returns The on-chain transaction signature.
 */
export async function signAndSendPayment(
  txBase64: string,
  signTransaction: (tx: Transaction) => Promise<Transaction>,
  connection: Connection
): Promise<string> {
  if (!signTransaction) {
    throw new Error("Wallet does not support transaction signing");
  }

  // Deserialize the unsigned transaction built by the server
  const tx = Transaction.from(Buffer.from(txBase64, "base64"));

  // Wallet prompts the user to approve
  const signedTx = await signTransaction(tx);

  // Broadcast to the network
  const signature = await connection.sendRawTransaction(signedTx.serialize(), {
    skipPreflight: false,
    preflightCommitment: "confirmed",
  });

  // Wait for on-chain confirmation
  const latestBlockhash = await connection.getLatestBlockhash("confirmed");
  await connection.confirmTransaction(
    { signature, ...latestBlockhash },
    "confirmed"
  );

  console.log(`[Payment] Confirmed — signature: ${signature}`);
  return signature;
}

// ---------------------------------------------------------------------------
// Example React component usage:
// ---------------------------------------------------------------------------
//
// import { useWallet, useConnection } from "@solana/wallet-adapter-react";
// import { signAndSendPayment } from "./signAndSend";
//
// function PayButton({ txBase64 }: { txBase64: string }) {
//   const { signTransaction } = useWallet();
//   const { connection } = useConnection();
//
//   const handlePay = async () => {
//     if (!signTransaction) return;
//     const sig = await signAndSendPayment(txBase64, signTransaction, connection);
//     console.log("Paid!", sig);
//   };
//
//   return <button onClick={handlePay}>Pay</button>;
// }
