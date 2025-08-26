import { PublicKey } from '@solana/web3.js';

/**
 * Verilen string'in geçerli bir Solana cüzdan adresi olup olmadığını kontrol eder.
 *
 * @param address Kontrol edilecek Solana adresi
 * @returns boolean Geçerliyse true, aksi halde false
 */
export function isValidSolanaAddress(address: string): boolean {
  try {
    new PublicKey(address);
    return true;
  } catch (e) {
    return false;
  }
}
