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
 *    kilit alınır ve iş SÜREÇ İÇİ KUYRUĞA yazılır; kendiliğinden başlamaz.
 *  · `bekleyenSerileriIsle` — kuyruğu işler. TEK çağıranlar: arena worker
 *    turunun sonu (`tikle`; düello ve royale bitişleri yalnız orada doğar)
 *    ve pes etme ucu (`duel.pesEt`). Her iş önce AYNI kilidi bekler (= ödemeyi
 *    yazan transaction bitene dek; aynı süreçte eşzamanlı başka bir istek
 *    olabilir), sonra ödeme satırının gerçekten yazıldığını okur. Geri
 *    sarıldıysa satır yoktur → seri ilerlemez. Aynı ödeme için süreç içinde
 *    bir kez. İş, onu doğuran turun/isteğin dışına taşmaz.
 *
 * ⚠ Süreç, commit ile tur sonu arasında ölürse o maçın seri tetiği kaybolur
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

type SeriIsi = { uid: string; anahtar: string };
const kuyruk: SeriIsi[] = [];
const islenen = new Set<string>();
const TAVAN = 10_000;

async function kilidiBekleVeIlerlet(is: SeriIsi): Promise<void> {
  // Ödemeyi yazan transaction bu kilidi tutuyorsa commit/rollback'e dek bekler, sonra hemen bırakır.
  await prisma.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${is.anahtar}))::text AS k`;
  const yazildi = await prisma.economyMutation.findUnique({ where: { idempotencyKey: is.anahtar }, select: { id: true } });
  if (!yazildi || islenen.has(is.anahtar)) return;
  islenen.add(is.anahtar);
  if (islenen.size > TAVAN) islenen.delete(islenen.values().next().value as string);
  await seriIlerlet(is.uid, is.anahtar);
}

/**
 * Çağıranın transaction'ı içinden: ödeme anahtarına kilit + kuyruğa iş.
 * Yalnız ödemeyi İLK kez yazan çağrı kullanır (`replayed: false`).
 */
export async function seriyiCommitSonrasinaBirak(tx: TxOnly, uid: string, anahtar: string): Promise<void> {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${anahtar}))::text AS k`;
  if (kuyruk.length >= TAVAN) {
    const dusen = kuyruk.shift()!;
    logger.warn('sk.m4.streak_queue_full', { userId: dusen.uid, anahtar: dusen.anahtar });
  }
  kuyruk.push({ uid, anahtar });
}

/** Kuyruktaki seri işlerini sırayla işler (worker tur sonu · pes etme ucu · test). İşlenen iş sayısı. */
export async function bekleyenSerileriIsle(): Promise<number> {
  let n = 0;
  while (kuyruk.length > 0) {
    const is = kuyruk.shift()!;
    try {
      await kilidiBekleVeIlerlet(is);
      n += 1;
    } catch (error) {
      logger.warn('sk.m4.streak_deferred_failed', { userId: is.uid, anahtar: is.anahtar, error: String((error as Error)?.message ?? error).slice(0, 200) });
    }
  }
  return n;
}
