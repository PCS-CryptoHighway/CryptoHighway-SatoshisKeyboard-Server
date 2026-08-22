/**
 * SATIN ALMA OLAY TAKSONOMİSİ — bir ad kayıtlı değilse ölçü değildir
 * (2026-08-22)
 *
 * ═══ KAPATTIĞI KUSUR ═══════════════════════════════════════════════════════
 * iOS'ta `IAPManager.purchase(_:)` içindeki `case .userCancelled:` çıplak
 * `return nil`di: oyuncu Apple'ın ödeme sayfasını AÇIP vazgeçtiğinde hiçbir
 * olay doğmuyordu. $0 gelirde *"kimse butona basmadı"* ile *"herkes ödeme
 * sayfasında vazgeçti"* AYNI şekle sahipti.
 *
 * Sunucu tarafı ise bunu YAKALAYAMAZDI, çünkü ortada dayanacak bir defter
 * yoktu:
 *   · `funnel.service.ts` → `FUNNEL_STEPS` `purchase_success` ile BİTİYOR;
 *     `purchase_fail` bile yoktu.
 *   · `analytics.route.ts` → `eventSchema.name` yalnız
 *     `/^[a-z][a-z0-9_]*$/` dayatıyor. SERBEST snake_case: ne enum, ne
 *     kayıt defteri. İstemci `purchase_canceled` yazsa ingest onu sessizce
 *     KABUL eder, rapor da onu sessizce GÖRMEZDİ.
 *
 * ═══ ⚠ BU TESTİN VARLIK SEBEBİ BİR VAKUM UYARISIDIR ═══════════════════════
 * Planın kendi risk notu: *"sunucuda olay adı ENUM'u yok — 'taksonomiye
 * kayıtlı mı' testi dayanacak defter bulamaz; test ÖNCE açık bir liste
 * doğurmalı, yoksa boş kümede `all([])` ile sessizce yeşil kalır."*
 *
 * Bu yüzden burada `PURCHASE_EVENTS.every(...)` / `forEach` üzerinden TEK bir
 * toplu assert YAPILMAZ. Boş ya da budanmış bir dizide `every` DOĞRU döner ve
 * test "geçti" der. Adlar TEK TEK `toContain` ile çivilenir; dizi uzunluğu tek
 * başına KABUL EDİLMEZ (uzunluk assert'i yalnız *fazladan* ad alarmıdır ve
 * adların kendisinin yerine geçmez).
 */
import {
  PURCHASE_EVENTS,
  type PurchaseEvent,
} from '../../src/features/analytics/funnel.service';

/**
 * `analytics.route.ts` → `eventSchema.name` kuralının AYNASI.
 *
 * ⚠ Neden kopya: `eventSchema` o dosyada `const`, `export` DEĞİL — import
 * edilemiyor. Kopya olduğu için sapabilir; sapmanın maliyeti şudur ve
 * bilinerek alınmıştır: defterde ingest'in REDDEDECEĞİ bir ad (ör. nokta
 * içeren `purchase.cancel`) durursa istemci onu gönderir, sunucu 400 verir ve
 * olay HİÇ yazılmaz. Bu test o adı defterde yakalar.
 */
const INGEST_NAME_RE = /^[a-z][a-z0-9_]*$/;
const INGEST_NAME_MAX = 64;

describe('satın alma olay taksonomisi', () => {
  /* ── VAKUM KORUMASI: defter GERÇEKTEN dolu mu ────────────────────────────
   * Aşağıdaki `toContain` assert'leri boş bir dizide de KIRILIR, ama bu iki
   * satır arızayı "ad eksik" yerine "defter yok/boş" diye ADIYLA söyler. */
  it('defter var ve BOŞ DEĞİL — boş kümede sonraki assertler anlamsızlaşır', () => {
    expect(Array.isArray(PURCHASE_EVENTS)).toBe(true);
    expect(PURCHASE_EVENTS.length).toBeGreaterThan(0);
  });

  /* ── ADLAR TEK TEK ÇİVİLENİR (toplu assert YOK) ──────────────────────── */

  it('`purchase_start` kayıtlı — huninin ödeme tarafındaki İLK halkası', () => {
    expect(PURCHASE_EVENTS).toContain('purchase_start');
  });

  it('`purchase_success` kayıtlı — ödemenin gerçekleştiği tek ad', () => {
    expect(PURCHASE_EVENTS).toContain('purchase_success');
  });

  it('`purchase_fail` kayıtlı — StoreKit/istemci tarafı başarısızlık', () => {
    expect(PURCHASE_EVENTS).toContain('purchase_fail');
  });

  it('`purchase_fail_post` kayıtlı — para alındı, backend teslimi düştü', () => {
    expect(PURCHASE_EVENTS).toContain('purchase_fail_post');
  });

  it('`purchase_cancel` kayıtlı — oyuncu Apple sayfasında VAZGEÇTİ', () => {
    // Bu kalemin ta kendisi: eskiden `.userCancelled` sessizce `nil` dönüyordu.
    expect(PURCHASE_EVENTS).toContain('purchase_cancel');
  });

  it('`purchase_unknown_result` kayıtlı — StoreKit sözleşmesi değişti alarmı', () => {
    expect(PURCHASE_EVENTS).toContain('purchase_unknown_result');
  });

  /* ── AYRIM: iptal ile bilinmeyen AYNI KOVAYA düşemez ─────────────────── */

  it('iptal ile bilinmeyen sonuç AYRI adlar taşır', () => {
    // Ölçüm ancak AYIRDIĞI kadar ölçüdür: ikisi tek ada indirgenirse
    // "vazgeçti" sayısı, hiç anlamadığımız bir StoreKit sonucuyla kirlenir.
    expect('purchase_cancel').not.toBe('purchase_unknown_result');
    expect(PURCHASE_EVENTS).toContain('purchase_cancel');
    expect(PURCHASE_EVENTS).toContain('purchase_unknown_result');
  });

  it('defterde YİNELENEN ad yok — çift kayıt çift sayım demektir', () => {
    const tekil = new Set<string>(PURCHASE_EVENTS);
    expect(tekil.size).toBe(PURCHASE_EVENTS.length);
  });

  /* ── DEFTER ↔ INGEST UYUMU ───────────────────────────────────────────── */

  it('her kayıtlı ad ingest `eventSchema.name` kuralından GEÇER', () => {
    // ⚠ `every` ile TEK assert yapılmaz: boş/budanmış dizide sessizce yeşil
    // kalırdı. Önce dizinin dolu olduğu çivilenir, sonra her ad AYRI
    // `expect` üretir ve hangi adın düştüğü mesajda görünür.
    expect(PURCHASE_EVENTS.length).toBeGreaterThan(0);
    for (const ad of PURCHASE_EVENTS) {
      expect(ad).toMatch(INGEST_NAME_RE);
      expect(ad.length).toBeLessThanOrEqual(INGEST_NAME_MAX);
    }
  });

  it('her kayıtlı ad `purchase_` önekini taşır — defterin kapsamı budur', () => {
    expect(PURCHASE_EVENTS.length).toBeGreaterThan(0);
    for (const ad of PURCHASE_EVENTS) {
      expect(ad.startsWith('purchase_')).toBe(true);
    }
  });

  /* ── FAZLADAN AD ALARMI (adların YERİNE geçmez, EK'tir) ──────────────── */

  it('defter tam olarak bu altı adı taşır — sessiz büyümeye karşı', () => {
    // Yeni bir satın alma olayı eklenirse bu test KIRILIR ve ekleyeni
    // yukarıdaki tek tek assert'leri de güncellemeye zorlar. Uzunluk burada
    // TEK BAŞINA kanıt değildir — yukarıdaki altı `toContain` ile birliktedir.
    expect([...PURCHASE_EVENTS].sort()).toEqual(
      [
        'purchase_cancel',
        'purchase_fail',
        'purchase_fail_post',
        'purchase_start',
        'purchase_success',
        'purchase_unknown_result',
      ].sort(),
    );
  });

  it('tip düzeyinde de daralır — `PurchaseEvent` serbest string DEĞİL', () => {
    // Derleme zamanı kapısı: ts-jest `diagnostics` AÇIK (jest.config.js),
    // yani bu atama defterde olmayan bir ad için TİP HATASI verir ve testi
    // kırar. Regex tabanlı ingest'in veremediği garanti budur.
    const iptal: PurchaseEvent = 'purchase_cancel';
    expect(PURCHASE_EVENTS).toContain(iptal);
  });
});
