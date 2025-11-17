"use strict";
// import { Connection, PublicKey } from '@solana/web3.js';
// import { getAssociatedTokenAddress } from '@solana/spl-token';
// import crypto from 'crypto';
// export const USDT_MINT = new PublicKey(process.env.USDT_MINT!);
// export const USDT_DECIMALS = Number(process.env.USDT_DECIMALS ?? 6);
// export const HOT_WALLET_PUBKEY = new PublicKey(process.env.HOT_WALLET_PUBKEY!);
// export const getSolanaConn = () =>
//   new Connection(process.env.RPC_HTTP_URL || 'https://api.devnet.solana.com', 'confirmed');
// export async function getHotUsdtAta(): Promise<PublicKey> {
//   return getAssociatedTokenAddress(USDT_MINT, HOT_WALLET_PUBKEY);
// }
// /** UI amount (Decimal) -> raw integer microunits (bigint) */
// export function toRaw(amountUi: string | number): bigint {
//   const ui = typeof amountUi === 'string' ? Number(amountUi) : amountUi;
//   return BigInt(Math.round(ui * 10 ** USDT_DECIMALS));
// }
// /** Basit, benzersiz ve loglanabilir memo (UUID + kısa hash) */
// export function buildEscrowMemo(tradeId: string): string {
//   const nonce = crypto.randomBytes(6).toString('hex');
//   const digest = crypto
//     .createHash('sha1')
//     .update(tradeId + nonce)
//     .digest('hex')
//     .slice(0, 12);
//   return `p2p:${tradeId}:${digest}`;
// }
//# sourceMappingURL=onchain-helpers.js.map