/**
 * CLASH CANLI KANALI — M4e (2026-08-27)
 *
 * ═══ TEK TASARIM KARARI, VE HER ŞEY ONDAN ÇIKAR ══════════════════════════
 *
 * 🔴 **BU KANAL BİR DÜRTMEDİR, BİR YÜKLEME DEĞİL.** Olay hiçbir TAHTA verisi
 * taşımaz: ne kart, ne slot, ne güç. İstemci dürtüyü alır ve `GET /clashes/:id`
 * ile durumu yeniden okur.
 *
 * Sebebi bir kolaylık değil bir GÜVENLİKTİR: maçın en ağır kusuru rakibin
 * teslim edilmiş ama AÇILMAMIŞ hamlesini görmektir ve bu hiçbir kural ihlali
 * gibi görünmez ("veri zaten senin maçın"). O filtre bugün TEK yerde —
 * `getClashView`in sorgusunda. Kanal kart taşısaydı filtrenin İKİNCİ bir
 * kopyası doğardı ve iki kopya bir gün ayrışırdı
 * ([[feedback_muhur_kapsami_tiptir]]). Taşımadığı için **yazılamaz bile**.
 *
 * ⚠ SIR OLMAYAN ÜÇ ALAN geçer ve gerekçeleri tek tek yazılı:
 *   · `clashId`  — hangi maç (istemci zaten biliyor; bilmiyorsa görüntüleyemez)
 *   · `turn`     — kaçıncı tur (görünümde zaten var, sır değil)
 *   · `reason`   — NE değişti (rakip teslim etti · tur açıldı · bahis yükseldi ·
 *                  maç bitti · eşleşme bulundu) — hiçbiri hamle bilgisi değil
 *
 * ⚠ BAYRAK KAPISI TEKRARLANMAZ: bu fonksiyon yalnız `clash.service`in
 * halihazırda bayrak-kapılı yollarından çağrılır. İkinci bir kapı, bir gün
 * ayrışacak ikinci bir kural olurdu.
 *
 * ⚠ ATEŞLE-UNUT AMA SÜRECİ ÖLDÜREMEZ: yayın başarısız olursa maç akışı
 * durmaz — `safety-net.ts` yakalar, burada da ayrıca yutulur.
 */
import { publisher } from '../../core/config/redis';
import logger from '../../core/config/logger';

export const CLASH_CHANNEL = 'clash:change';

export type ClashDurtuSebebi =
  | 'matched' //            eşleştirme kuyruğu maç kurdu
  | 'opponentSubmitted' //  rakip turunu teslim etti (NE oynadığı DEĞİL)
  | 'turnRevealed' //       iki taraf da teslim etti, tur açıldı
  | 'raised' //             bahis yükseldi
  | 'completed'; //         maç bitti

export type ClashDurtu = {
  userId: string;
  clashId: string;
  reason: ClashDurtuSebebi;
  turn: number;
  status: string;
};

/**
 * Bir dürtüyü hedef oyuncuya yayınlar (süreçler arası; `wssOnline` alır).
 * Dönüş `void` ve BİLEREK: çağıran taraf teslim edilip edilmediğine göre
 * dallanmamalı — oyuncu çevrimdışıysa kanal sessizce hiçbir şey yapar ve
 * doğru davranış budur (REST zaten gerçeği taşıyor).
 */
export function clashDurt(durtu: ClashDurtu): void {
  void publisher
    .publish(CLASH_CHANNEL, JSON.stringify({ type: 'CLASH', payload: durtu }))
    .catch(e => logger.warn(`clash durtu yayını düştü: ${String(e)}`));
}

/** İki tarafa birden — maç iki kişilik, çoğu olay ikisini de ilgilendirir. */
export function clashDurtIkisi(
  aId: string,
  bId: string,
  ortak: Omit<ClashDurtu, 'userId'>,
): void {
  clashDurt({ ...ortak, userId: aId });
  clashDurt({ ...ortak, userId: bId });
}
