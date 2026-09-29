/**
 * SK ilerlemesinin ortak hesap kapısı (M2 · S2-d). Bağlanmamış hesap
 * gold/trial almaz: 409 `ACCOUNT_REQUIRED` (h.34 "bağlama şartı durur").
 * Ayrı dosya: `sk-cuzdan` → `deneme.service` ithali ile `seri.service` →
 * `sk-cuzdan` ithali bir döngü kurmasın.
 */
import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';

export async function bagliMi(uid: string): Promise<boolean> {
  const w = await prisma.skWallet.findUnique({ where: { userId: uid }, select: { connectedAt: true } });
  return w?.connectedAt != null;
}

export function hesapGerekli(): HttpError {
  return new HttpError(409, 'Connect your account first', undefined, 'ACCOUNT_REQUIRED');
}
