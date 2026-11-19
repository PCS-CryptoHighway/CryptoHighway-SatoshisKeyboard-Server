/**
 * 🔴 G-4 · GOOGLE PUB/SUB KAPISI — ÜÇ KUSUR, ÜÇÜ DE AYNI YOLDA
 *
 * ① **SESSİZ DÜŞÜŞ GÖRÜNMEZDİ.** Sır tanımlı değilse ya da eşleşmezse handler
 *    `200 { ok: true }` döndürüyor ve **hiçbir iz bırakmıyordu**. Pub/Sub 2xx'i
 *    **ACK** sayar ⇒ bildirim **bir daha gönderilmez**.
 *    ⚠ Prod ölçümü (salt-okur): `GOOGLE_PUBSUB_SECRET` **tanımlı değil** ⇒
 *    bugün her Google bildirimi sessizce yutuluyor. Android **parkta** olduğu
 *    için kayıp YOK; ama açıldığı gün abonelik yenileme/iade olayları
 *    **görünmeden** kaybolurdu — K-7'nin birebir aynı sınıfı.
 *
 * ② **KARŞILAŞTIRMA SABİT-ZAMANLI DEĞİLDİ** (`!==`). Paylaşılan sır için doğru
 *    ilkel `crypto.timingSafeEqual`.
 *
 * ③ **`packageName` HİÇ DENETLENMİYORDU.** Tipte vardı, okunmuyordu: geçerli
 *    token taşıyan bir çağıran BAŞKA bir uygulamanın bildirimini gönderebilirdi.
 *
 * ⚠ Beklenen paket adı UYDURULMADI — `google.adapter.ts`in Play API
 * çağrılarında kullandığı AYNI sabit dışa açıldı (`GOOGLE_PACKAGE_NAME`).
 * İkinci bir kopya, bir gün ayrışacak iki gerçek üretirdi.
 *
 * ⚠ Query-string desteği KALDIRILMADI (yalnız başlık ÖNCELİKLİ yapıldı):
 * Pub/Sub push URL'si bugün öyle yapılandırılmış olabilir ve tek taraflı
 * kesmek canlı bir hattı sessizce koparırdı. Geçiş, Android açılışının yanına
 * yazılı bir adım.
 */
import fs from 'fs';
import path from 'path';
import { GOOGLE_PACKAGE_NAME } from '../../src/features/store-provider/google.adapter';

const oku = (rel: string) => fs.readFileSync(path.join(__dirname, '../..', rel), 'utf-8');
const KONTROLCU = 'src/features/subscription/subscription.controller.ts';
const SERVIS = 'src/features/subscription/subscription.service.ts';

/** Yorumlar iddiayı taklit etmesin ([[feedback_yokluk_iddiasi]]). */
const kodu = (metin: string) =>
  metin
    .split('\n')
    .filter(l => {
      const t = l.trim();
      return !t.startsWith('*') && !t.startsWith('//') && !t.startsWith('/**');
    })
    .join('\n');

describe('G-4 · Google Pub/Sub kapısı', () => {
  it('🔴 VAKUM KORUMASI: dosyalar okunuyor ve sabit gerçekten dışa açık', () => {
    expect(kodu(oku(KONTROLCU)).length).toBeGreaterThan(500);
    expect(kodu(oku(SERVIS)).length).toBeGreaterThan(500);
    // Sabit import edilebiliyor VE beklenen değeri taşıyor.
    expect(GOOGLE_PACKAGE_NAME).toBe('com.pcs.cryptohighway');
  });

  it('🔴 ASIL İDDİA: karşılaştırma SABİT-ZAMANLI — `!==` ile değil', () => {
    const g = kodu(oku(KONTROLCU));
    // #173: yardımcı `core/http/sabit-zamanli-esit.ts`e taşındı (iade ucu da kullanır).
    // (1) kontrolcü onu ÇAĞIRIYOR ve İTHAL ediyor · (2) yardımcı `timingSafeEqual` kullanıyor.
    expect(g).toMatch(/sabitZamanliEsit\(providedToken,\s*expectedToken\)/);
    expect(g).toMatch(/from '\.\.\/\.\.\/core\/http\/sabit-zamanli-esit'/);
    expect(kodu(oku('src/core/http/sabit-zamanli-esit.ts'))).toMatch(/timingSafeEqual/);
    // Ve eski erken-çıkan karşılaştırma geri gelmemiş.
    expect(g).not.toMatch(/providedToken\s*!==\s*expectedToken/);
  });

  it('🔴 SESSİZ DÜŞÜŞ ARTIK GÖRÜNÜR — ve İKİ SEBEP AYRI ADLA', () => {
    // "Yapılandırma eksik" ile "çağıran reddedildi" aynı şey DEĞİLDİR;
    // tek ada indirgemek, açılış günü teşhisi imkânsız kılardı.
    const g = kodu(oku(KONTROLCU));
    expect(g).toMatch(/google\.webhook\.secret_unset/);
    expect(g).toMatch(/google\.webhook\.token_mismatch/);
  });

  it('🔴 SIR LOGLANMIYOR — yalnız ŞEKİL yazılıyor', () => {
    const g = kodu(oku(KONTROLCU));
    const bas = g.indexOf('google.webhook.token_mismatch');
    expect(bas).toBeGreaterThan(-1);
    const govde = g.slice(bas, bas + 400);
    expect(govde).not.toMatch(/expectedToken\s*[,}]/);
    expect(govde).not.toMatch(/providedToken\s*[,}]/);
    expect(govde).toMatch(/verilenUzunluk/); // şekil EVET, değer HAYIR
  });

  it('🔴 BAŞLIK YOLU ÖNCELİKLİ (sır query-string\'de taşınmasın)', () => {
    const g = kodu(oku(KONTROLCU));
    const basIdx = g.indexOf("req.get('x-pubsub-token')");
    const queryIdx = g.indexOf('req.query.token');
    expect(basIdx).toBeGreaterThan(-1);
    expect(queryIdx).toBeGreaterThan(-1);
    expect(basIdx).toBeLessThan(queryIdx); // başlık ÖNCE okunuyor
  });

  it('🔴 `packageName` DENETLENİYOR — ve beklenen değer TEK KAYNAKTAN', () => {
    const g = kodu(oku(SERVIS));
    expect(g).toMatch(/dataJson\.packageName\s*!==\s*GOOGLE_PACKAGE_NAME/);
    expect(g).toMatch(/google\.webhook\.package_mismatch/);
    // İkinci bir kopya YAZILMAMIŞ: servis sabiti import ediyor, string
    // literal gömmüyor.
    expect(g).not.toMatch(/'com\.pcs\.cryptohighway'/);
  });
});
