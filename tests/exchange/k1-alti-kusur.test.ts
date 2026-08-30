/**
 * 🔒 K-1 · v3-exchange — ALTI KUSURUN ALTISI DA ÇİVİLİ (2026-08-31).
 *
 * ═══ NEDEN YAPISAL NÖBET ═════════════════════════════════════════════════
 * Modül `LFA_ONLY_LAUNCH` arkasında ve uçlar **404** — yani davranış testi
 * için HTTP yolu yok, ve DB'ye karşı koşan bir test modülün karanlığını
 * değiştirmez. Ölçülen şey **sözleşmenin kendisi**: hangi kapıdan geçiyor,
 * hangi sırada yazıyor, neyi silmiyor.
 *
 * ⚠ SINIR AÇIK YAZILI: bu nöbet KODUN ŞEKLİNİ ölçer, çalışma-anı yarışını
 * değil. Yarışın kendisi `applyMutationTx` ve `transferUserItem`in KENDİ
 * nöbetlerinde ölçülüdür — K-1'in işi onlara BAĞLANMAKTI, yarış korumasını
 * yeniden yazmak değil ([[feedback_muhur_kapsami_tiptir]]: kural geçtiği
 * yerde çivilenir, her yüzeyde tekrarlanmaz).
 */
import fs from 'fs';
import path from 'path';

const KAYNAK = path.join(process.cwd(), 'src/features/v3-exchange/exchange.service.ts');
const ROTA = path.join(process.cwd(), 'src/features/v3-exchange/exchange.route.ts');
const SEMA = path.join(process.cwd(), 'prisma/schema.prisma');
const APP = path.join(process.cwd(), 'src/app.ts');

function koduAyikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/'/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

const kod = koduAyikla(fs.readFileSync(KAYNAK, 'utf-8'));
const rota = koduAyikla(fs.readFileSync(ROTA, 'utf-8'));

/** `buyObject` gövdesi — yarış ve sıra iddiaları YALNIZ burada ölçülür. */
function alimGovdesi(): string {
  const bas = kod.indexOf('export const buyObject');
  expect(bas).toBeGreaterThan(-1); // vakum
  const son = kod.indexOf('\nexport const cancelObject', bas);
  expect(son).toBeGreaterThan(bas); // vakum
  return kod.slice(bas, son);
}

describe('K-1 · v3-exchange altı kusur', () => {
  it('VAKUM — kaynak okunuyor ve üç fonksiyonu da taşıyor', () => {
    expect(kod).toContain('export const listObject');
    expect(kod).toContain('export const buyObject');
    expect(kod).toContain('export const cancelObject');
    expect(kod).toContain('export const expireOverdueOrders');
  });

  it('🔴 KUSUR-1 · ÇİFT SATIŞ — sahiplenme transaction`ın İLK yazısı', () => {
    const g = alimGovdesi();
    // Koşul WHERE'in İÇİNDE olmalı: `status` kontrolü tx dışında bir `if`
    // olsaydı iki eşzamanlı alım da geçerdi.
    expect(g).toMatch(/updateMany\(\{[\s\S]*?status:\s*'LISTED'/);
    expect(g).toContain('count === 0');
    // Ve sahiplenme, paradan ÖNCE gelir.
    expect(g.indexOf('updateMany')).toBeLessThan(g.indexOf('applyMutationTx'));
  });

  it('🔴 KUSUR-2 · CÜZDAN — para fasaddan geçer, doğrudan yazım YOK', () => {
    const g = alimGovdesi();
    expect(g).toContain('applyMutationTx');
    // Alıcı ve satıcı AYRI iki bacak — tek çağrı ikisini birden yazamaz.
    expect((g.match(/applyMutationTx\(/g) ?? []).length).toBe(2);
    // Doğrudan cüzdan yazımının izi kalmamalı.
    expect(kod).not.toMatch(/\bp1xBalance\s*:/);
    expect(kod).not.toMatch(/memoryCore\.(update|updateMany|upsert)/);
  });

  it('🔴 KUSUR-3 · TOCTOU — bakiye transaction DIŞINDA okunmaz', () => {
    // Eski kod `prisma.memoryCore.findUnique` ile tx ÖNCESİ okuyordu.
    expect(kod).not.toContain('prisma.memoryCore');
  });

  it('🔴 KUSUR-4 · ITEM KAYBI — hiçbir yerde userItem SİLİNMEZ', () => {
    expect(kod).not.toMatch(/userItem\.delete/);
    // Ve transfer kanonik kapıdan geçer (seviye + §4h rayı miras alınır).
    expect(alimGovdesi()).toContain('transferUserItem');
  });

  it('🔴 KUSUR-5 · P2002 — alıcıya `create` ile item AÇILMAZ', () => {
    // `transferUserItem` `upsert` kullanır; burada ham bir `userItem.create`
    // olsaydı alıcıda item varken 500 doğardı.
    expect(kod).not.toMatch(/userItem\.create/);
  });

  it('🔴 KUSUR-6 · İPTAL — fonksiyon VE rota var, süre dolumu da', () => {
    expect(kod).toContain('export const cancelObject');
    expect(rota).toContain('cancelObjectHandler');
    expect(rota).toMatch(/cancel\/:orderId/);
    expect(kod).toContain('expireOverdueOrders');
    // İptal de sahiplenme-ilk: iki eşzamanlı iptal ikinci kez kapatmaz.
    expect(kod).toMatch(/updateMany\(\{[\s\S]*?sellerId: userId[\s\S]*?status:\s*'LISTED'/);
  });

  it('fiyat POZİTİF TAMSAYI — ondalık şemaya çarpıp 500 üretemez', () => {
    expect(kod).toContain('Number.isInteger');
  });

  it('şema SEVİYE ve SÜRE taşır', () => {
    const sema = fs.readFileSync(SEMA, 'utf-8');
    const bas = sema.indexOf('model ExchangeOrder');
    const son = sema.indexOf('\n}', bas);
    const govde = sema.slice(bas, son);
    expect(govde).toMatch(/level\s+Int/);
    expect(govde).toMatch(/expiresAt\s+DateTime\?/);
  });

  /**
   * 🔒 MÜHÜR AYNEN DURUR — borçlar kapandı ama BAYRAK ÇEVİRMEK AYRI BİR
   * KARARDIR. Bu nöbet o kararı zorlamaz, yalnız sessizce alınmasını
   * engeller.
   */
  it('🔒 modül HÂLÂ karanlık — mount bayrağın İÇİNDE', () => {
    const app = koduAyikla(fs.readFileSync(APP, 'utf-8'));
    const mount = app.indexOf("app.use('/v3/exchange'");
    expect(mount).toBeGreaterThan(-1);
    const oncesi = app.slice(0, mount);
    expect(oncesi.lastIndexOf('if (!LFA_ONLY_LAUNCH)')).toBeGreaterThan(oncesi.lastIndexOf('\n}'));
  });
});
