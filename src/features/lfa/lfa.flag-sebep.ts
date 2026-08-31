/**
 * 🔴 AC-1 · FLAGLENEN OYUNCUYA SEBEP SÖYLENİYOR — anahtar TEK YERDE.
 *
 * The Reader (canlı şikâyet, 2026-08-31): *"ben chain tamamladım, omegatsu
 * attım, LFA leaderboard'da görünmüyorum … **did not count for ranking**
 * yazmışsın, sebebini açıkla bana neden did not count?"*
 *
 * O soru sorulduğunda **sistemde cevabı yoktu**: iki anti-cheat kapısı da
 * sessizce `sAdd` çağırıyordu. Sebep önce loga taşındı (`lfa.flag.kondu`),
 * ama log OPERATÖRÜN aracıdır — oyuncunun değil. Bu modül sebebi
 * **sözleşmeye** taşır.
 *
 * ═══ NEDEN AYRI DOSYA ═══════════════════════════════════════════════════
 * Yazan `lfa.redis.ts`, okuyan `lfa.socket.ts`. Anahtar adı iki yerde elle
 * yazılsaydı bir gün ayrışırdı ve ayrışma **sessiz** olurdu: okuyan hiçbir
 * zaman bir şey bulamaz, kod "sebep yok" der ve kimse fark etmez
 * ([[feedback_muhur_kapsami_tiptir]]: kural GEÇTİĞİ yere çakılır, her
 * çağırana kopyalanmaz). Emsal aynı depoda: `leaderboard.channel.ts`.
 *
 * ═══ NEDEN ÖLÇÜNÜN KENDİSİ GİTMİYOR ═════════════════════════════════════
 * İstemciye giden şey bir KOD, bir ölçü değil. Eşik (140 APS), varyans
 * penceresi (8 ms), üst üste sayaç (100) — hiçbiri sözleşmeye girmez.
 * Bir cezanın caydırıcı olması için GÖRÜNMESİ gerekir; ölçüsünün de
 * görünmesi gerekmez — o, kapıyı atlatılabilir kılar.
 *
 * ⚠ VE İKİ KOD BİLEREK AYRI: tek bir "sayılmadı" kodu, dürüst bir oyuncuya
 * hiçbir şey öğretmez. `PACE` düzeltilebilir bir şeydir (elle oynanan bir
 * koşu zaten tavanın altındadır); `CADENCE` ise "elinle oyna" der.
 */

/** Sebebin yaşadığı anahtar. Kullanıcı başına tek değer. */
export const FLAG_SEBEP_KEY = (userId: string) => `lfa:flag_reason:${userId}`;

/**
 * Sebep bir SUÇLAMA DEĞİL bir DURUMDUR ve durum eskir. TTL, flag'in kendisi
 * temiz koşuyla düştüğünde artık geçerli olmayan bir sebebin ekranda
 * asılı kalmasını engeller — ve `sRem` bir sebeple kaçırılırsa sistem
 * kendi kendini toparlar (7 gün: bir haftalık sıralama dönemi).
 */
export const FLAG_SEBEP_TTL_SN = 7 * 24 * 60 * 60;

/**
 * Oyuncuya giden sebep kodları. **Sözleşmedir** — istemci bunlara karşı
 * yerelleştirilmiş metin yazar (EN+TR lock-step), sunucu düz metin GÖNDERMEZ.
 *
 * - `PACE`    — koşu insan tavanının üstünde bir hızda ilerledi
 * - `CADENCE` — vuruşlar elle üretilemeyecek bir düzenlilikte geldi
 */
export type FlagSebepKodu = 'PACE' | 'CADENCE';

/**
 * Redis'ten okunan ham değeri sözleşmeye daraltır.
 *
 * ⚠ `as` KULLANILMIYOR — bir cast denetlemez, SUSTURUR
 * ([[feedback_cast_iddiadir]]: dış girdide tip daraltılır). Redis'ten
 * beklenmeyen bir değer gelirse (eski sürüm, elle yazım, bozuk anahtar)
 * `null` döner ve istemci "sebep yok" hâlini gösterir — uydurma bir kod
 * göstermez.
 */
export function sebepKodunuCoz(ham: unknown): FlagSebepKodu | null {
    if (ham === 'PACE' || ham === 'CADENCE') return ham;
    return null;
}
