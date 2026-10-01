/**
 * M4 oyunlarından tek Daily Streak (M4 bağları · S5-c', 2026-10-02)
 *
 * DERSLER KARAR 3 / arşiv KARAR 23: "biten deneyim tek Daily Streak'i
 * tetikler". M4-MIMARI-NOTU §3.6 bunu bir okuyucuya (`EconomyMutation`
 * kaynağını okuyan streak servisi) bırakmıştı; o okuyucu yazılmadı (denetim
 * 2026-10-01 ölçtü: beş M4 kaynağının hiçbiri seriyi ilerletmiyor). Seriyi
 * yazan TEK kapı CH'nin `recordActivity`sidir — paket/arcade/forge emsali:
 * transaction DIŞINDA, `EXECUTE`, hatası oyunu düşürmez (yalnız log).
 *
 * İki yol:
 *  · `seriIlerlet` — bitişi kendisi yazan servis (Merge Fall, BTC Fall v2)
 *    transaction'ı kapanınca çağırır.
 *  · `seriyiCommitSonrasinaBirak` — arena ödemesi (`mac.service.odemeYap`)
 *    çağıranın transaction'ı İÇİNDE koşar (royale yolu `royale.ts`tedir).
 *    `recordActivity` kendi Serializable transaction'ını açar ve aynı
 *    `MemoryCore` satırını kilitleyebilir → içeriden çağrılamaz (kilitlenme).
 *    Bunun yerine ödeme anahtarı üstünde transaction-ömürlü bir advisory
 *    kilit alınır ve iş transaction'ın dışında başlatılır: iş önce AYNI
 *    kilidi bekler (= ödemeyi yazan transaction bitene dek), sonra ödeme
 *    satırının gerçekten yazıldığını okur. Geri sarıldıysa satır yoktur →
 *    seri ilerlemez. Aynı ödeme için süreç içinde bir kez.
 *
 * ⚠ Süreç, commit ile iş arasında ölürse o maçın seri tetiği kaybolur
 *   (ödeme ve kozmetik kalıcıdır; seri o gün başka bir oyunla da ilerler).
 */
import prisma, { type TxOnly } from '../../core/config/db';
import logger from '../../core/config/logger';
import { recordActivity } from '../mission/mission.progress.service';

/** Bitişi yazan transaction kapandıktan sonra: seri bir adım (aynı gün tekrarı seriyi değiştirmez). */
export async function seriIlerlet(uid: string, kaynak: string): Promise<void> {
  try {
    await recordActivity(uid, 'EXECUTE');
  } catch (error) {
    logger.warn('sk.m4.streak_failed', { userId: uid, kaynak, error: String((error as Error)?.message ?? error).slice(0, 200) });
  }
}

const bekleyen = new Set<Promise<void>>();
const islenen = new Set<string>();
const ISLENEN_TAVANI = 10_000;

async function kilidiBekleVeIlerlet(uid: string, anahtar: string): Promise<void> {
  // Ödemeyi yazan transaction bu kilidi tutuyor: commit/rollback'e dek bekler, sonra hemen bırakır.
  await prisma.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${anahtar}))::text AS k`;
  const yazildi = await prisma.economyMutation.findUnique({ where: { idempotencyKey: anahtar }, select: { id: true } });
  if (!yazildi || islenen.has(anahtar)) return;
  islenen.add(anahtar);
  if (islenen.size > ISLENEN_TAVANI) islenen.delete(islenen.values().next().value as string);
  await seriIlerlet(uid, anahtar);
}

/**
 * Çağıranın transaction'ı içinden: ödeme anahtarına kilit + commit sonrası
 * seri işi. Yalnız ödemeyi İLK kez yazan çağrı kullanır (`replayed: false`).
 */
export async function seriyiCommitSonrasinaBirak(tx: TxOnly, uid: string, anahtar: string): Promise<void> {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${anahtar}))::text AS k`;
  const is: Promise<void> = kilidiBekleVeIlerlet(uid, anahtar)
    .catch((error) => {
      logger.warn('sk.m4.streak_deferred_failed', { userId: uid, anahtar, error: String((error as Error)?.message ?? error).slice(0, 200) });
    })
    .finally(() => bekleyen.delete(is));
  bekleyen.add(is);
}

/** Bekleyen commit-sonrası seri işleri bitene dek (test ve worker kapanışı). */
export async function m4SeriIsleriniBekle(): Promise<void> {
  while (bekleyen.size > 0) await Promise.all([...bekleyen]);
}
