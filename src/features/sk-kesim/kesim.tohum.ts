/**
 * Kesim tohum denetimi — ödenecek eşya satırı yoksa pencere ADIYLA düşer,
 * açılış bunu TEK satırla söyler (2026-10-02, `OLCUM-H2O-KESIM-2026-10-02.md`).
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ═══ OLAY ═════════════════════════════════════════════════════════════════
 * Dev DB M2 tohumunu hiç almamıştı (`Item 'H2O'` yok). 2026-09-29 penceresinde
 * `play` kulvarında bir oyuncu 1. oldu, ödülü H2O içeriyordu; ödeme
 * `user.item.service` › `addUserItemByCode` içinde kodsuz bir 404 ile düştü.
 * Tasarım gereği pencere atlanmaz ve kısmi ödeme yapılmaz — bu DOĞRU kaldı.
 * Yanlış olan sessizlikti: defter `meta.code` `null`, log dakikada iki `error`
 * satırı (iki günde 5.044), hiçbir yer "tohum eksik" demiyordu.
 *
 * ═══ NE YAPAR ═════════════════════════════════════════════════════════════
 *  · `kesimEsyalariniGerektir` — pencere ödemeye başlamadan ÖNCE, o pencerenin
 *    havuzlarının ödeyeceği eşya kodları DB'de var mı bakar; yoksa
 *    `SK_ITEM_NOT_SEEDED` ile fırlatır (kimseye ödeme yapılmadan). Kod
 *    `klavye.service`in aynı adlı hatasıyla aynı sözleşmede.
 *  · `acilistaKesimTohumunuDenetle` — `server.ts` açılışında bir kez koşar,
 *    eksik varsa TEK `error` satırı yazar ve çözüm komutunu söyler. Açılışı
 *    DURDURMAZ, hiçbir şey YAZMAZ.
 *  · `kesimTohumDurumu` — `/health` › `skCutoff` bloğu bunu okur. Üç hâl:
 *    `ok` · `seed_missing` · `unknown` (denetim bu süreçte hiç koşmadı). Her
 *    tick denetimi durumu tazeler: tohum koşulunca yeniden başlatma gerekmez.
 *
 * Atlama ve kısmi ödeme YOK: kazanılmış ödülü sessizce kaybettirmek, onu
 * geciktirmekten pahalıdır. Pencere FAILED kalır, tohum gelince sıradaki tick
 * öder.
 */
import prisma from '../../core/config/db'
import logger from '../../core/config/logger'
import { HttpError } from '../../core/types/error'

/**
 * Kesimin ödeyebileceği eşya kodları. `H2O` → `items[]` (centi); `GOLD` →
 * `deltaGold` (`economy.service` › `addUserItemByCode('GOLD')`). KEYS eşya
 * değildir (`SkWallet.keyUnits` façade sütunu), bu listeye girmez.
 */
export const KESIM_ODEME_ESYALARI = ['GOLD', 'H2O'] as const
export type KesimEsyasi = (typeof KESIM_ODEME_ESYALARI)[number]

/** Eksik eşyayı doğuran komut (`src/seed/start.ts` › `startStaticSeed`; kullanıcı yazmaz). */
export const TOHUM_KOMUTU = 'npx ts-node src/seed/start.ts static'

export type KesimTohumDurumu =
  | { status: 'unknown' }
  | { status: 'ok'; ranAt: string }
  | { status: 'seed_missing'; eksik: KesimEsyasi[]; cozum: string; ranAt: string }

let durum: KesimTohumDurumu = { status: 'unknown' }

export const kesimTohumDurumu = (): KesimTohumDurumu => durum

/** Yalnız test: durumu sıfırlar (süreç başı hâli). */
export function __kesimTohumDurumunuSifirla(): void {
  durum = { status: 'unknown' }
}

async function eksikKesimEsyalari(): Promise<KesimEsyasi[]> {
  const var_ = await prisma.item.findMany({
    where: { itemCode: { in: [...KESIM_ODEME_ESYALARI] } },
    select: { itemCode: true },
  })
  const kume = new Set(var_.map((v) => v.itemCode))
  return KESIM_ODEME_ESYALARI.filter((k) => !kume.has(k))
}

function durumuYaz(eksik: KesimEsyasi[], now: Date): void {
  const ranAt = now.toISOString()
  durum = eksik.length > 0 ? { status: 'seed_missing', eksik, cozum: TOHUM_KOMUTU, ranAt } : { status: 'ok', ranAt }
}

/**
 * Pencere ödemeye başlamadan önce: `gereken` kodlardan biri DB'de yoksa
 * `SK_ITEM_NOT_SEEDED` fırlatır. Durumu her çağrıda tazeler.
 */
export async function kesimEsyalariniGerektir(gereken: readonly KesimEsyasi[], now: Date): Promise<void> {
  const eksik = await eksikKesimEsyalari()
  durumuYaz(eksik, now)
  const dusen = gereken.filter((k) => eksik.includes(k))
  if (dusen.length > 0) {
    throw new HttpError(500, `Item ${dusen.join(', ')} is not seeded`, { eksik: dusen, cozum: TOHUM_KOMUTU }, 'SK_ITEM_NOT_SEEDED')
  }
}

/** Açılışta bir kez: eksik varsa TEK `error` satırı. Durdurmaz, yazmaz. */
export async function acilistaKesimTohumunuDenetle(now: Date = new Date()): Promise<KesimTohumDurumu> {
  const eksik = await eksikKesimEsyalari()
  durumuYaz(eksik, now)
  if (eksik.length > 0) logger.error('sk.cutoff.seed_missing', { eksik, cozum: TOHUM_KOMUTU })
  else logger.info('sk.cutoff.seed_ok', { kodlar: KESIM_ODEME_ESYALARI })
  return durum
}
