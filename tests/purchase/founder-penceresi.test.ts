/**
 * FOUNDER PENCERESİ SATIN ALMA KAPISINDA — NÖBET (2026-09-17 · hüküm 21.278)
 *
 * ═══ NE ÖLÇÜLDÜ ══════════════════════════════════════════════════════════
 * 72 saatlik pencere YALNIZ teklif rayında uygulanıyordu; ödeme kapısı hiç
 * sormuyordu. Paket açıldığı an, penceresi dolmuş oyuncu satın almayı
 * tamamlayabilirdi = SAHTE KITLIK (para etiği çiti).
 *
 * ═══ NÖBETİN İKİ YARISI — ve sınırı YAZILI ═══════════════════════════════
 * 1. SAF ÇEKİRDEK gerçekten koşturulur (`founderPenceresiKapandiMi`).
 * 2. ÇAĞRILDIĞI YER yapısal olarak çivilenir: satın alma akışının tamamı
 *    ~200 satırlık fixture ister ve emsal aynı sınıfta aynı yolu seçmiştir
 *    (`tests/purchase/satin-alma-sahibi.test.ts` kendi sınırını böyle yazar).
 *    Yapısal iddialar KİMLİKLE çapalanır (fonksiyon adı · değişken adı),
 *    satır numarasıyla değil.
 *
 * Korunan yasalar:
 *   YASA-1  pencere yoksa (null) karar YOK — süresiz paketler engellenmez
 *   YASA-2  pencere içindeyken satış AÇIK
 *   YASA-3  pencere dolduğunda YENİ satış KAPALI
 *   YASA-4  sınır anı KAPALIDIR (`>=`) ve teklif rayıyla AYNI
 *   YASA-5  red, RESTORE'dan SONRA gelir — ödemiş oyuncunun hakkı kırılmaz
 *   YASA-6  saçma yapılandırma (0/negatif) satışı sessizce kapatmaz
 */
import fs from 'fs';
import path from 'path';
import {
  founderPenceresiKapandiMi,
  founderPenceresiBiter,
  SAAT_MS,
} from '../../src/features/purchase/founder-window';

const KOK = path.resolve(__dirname, '../..');
const oku = (rel: string) => fs.readFileSync(path.join(KOK, rel), 'utf-8');

const DOGUM = new Date('2026-09-01T00:00:00.000Z');
const saatSonra = (n: number) => new Date(DOGUM.getTime() + n * SAAT_MS);

describe('FOUNDER PENCERESİ — saf karar', () => {
  it('YASA-1 — pencere YOKSA (null/undefined) karar yok', () => {
    expect(founderPenceresiKapandiMi(null, DOGUM, saatSonra(10_000))).toBe(false);
    expect(founderPenceresiKapandiMi(undefined, DOGUM, saatSonra(10_000))).toBe(false);
  });

  it('YASA-2 — pencere İÇİNDE: satış açık', () => {
    expect(founderPenceresiKapandiMi(72, DOGUM, saatSonra(0))).toBe(false);
    expect(founderPenceresiKapandiMi(72, DOGUM, saatSonra(71.99))).toBe(false);
  });

  it('YASA-3 — pencere DOLDU: yeni satış kapalı', () => {
    expect(founderPenceresiKapandiMi(72, DOGUM, saatSonra(72.01))).toBe(true);
    expect(founderPenceresiKapandiMi(72, DOGUM, saatSonra(1000))).toBe(true);
  });

  it('YASA-4 — SINIR ANI kapalıdır (>=, < değil)', () => {
    expect(founderPenceresiKapandiMi(72, DOGUM, saatSonra(72))).toBe(true);
  });

  it('YASA-6 — 0/negatif saat satışı sessizce KAPATMAZ', () => {
    expect(founderPenceresiKapandiMi(0, DOGUM, saatSonra(1000))).toBe(false);
    expect(founderPenceresiKapandiMi(-5, DOGUM, saatSonra(1000))).toBe(false);
  });

  it('bitiş anı teklif rayının hesabıyla AYNI', () => {
    expect(founderPenceresiBiter(72, DOGUM).getTime()).toBe(DOGUM.getTime() + 72 * SAAT_MS);
  });
});

describe('FOUNDER PENCERESİ — çağrıldığı yer (yapısal)', () => {
  const servis = oku('src/features/purchase/purchase.service.ts');

  it('satın alma servisi saf kararı GERÇEKTEN çağırıyor', () => {
    expect(servis).toContain("from './founder-window'");
    expect(servis).toContain('founderPenceresiKapandiMi(');
  });

  it('karar yalnız PENCERELİ paketlerde hesaplanıyor (gereksiz sorgu yok)', () => {
    expect(servis).toMatch(/if \(pack\.founderWindowHours != null\)/);
  });

  it('YASA-5 — RED, restore dönüşünden SONRA gelir (ödemiş oyuncu kırılmaz)', () => {
    const restore = servis.indexOf('return { ...existingPurchase, delivered: false };');
    const red = servis.indexOf('if (packWindowClosed)');
    expect({ restoreBulundu: restore > 0, redBulundu: red > 0 }).toEqual({
      restoreBulundu: true,
      redBulundu: true,
    });
    expect(red).toBeGreaterThan(restore);
  });

  it('red, packInactive ile AYNI sözleşmeyi kullanır (410 · aynı kod)', () => {
    const i = servis.indexOf('if (packWindowClosed)');
    const blok = servis.slice(i, i + 600);
    expect(blok).toContain('410');
    expect(blok).toContain('PRODUCT_NOT_DELIVERABLE');
    expect(blok).toContain('purchase.founderWindow.closed');
  });

  it('YASA-4 — teklif rayı ile satın alma kapısı AYNI sınırı kullanır', () => {
    const ray = oku('src/features/store-offer/store-offer.service.ts');
    expect(ray).toMatch(/if \(now >= windowEndsAt\)/);
    const cekirdek = oku('src/features/purchase/founder-window.ts');
    expect(cekirdek).toContain('simdi.getTime() >= biter');
  });
});
