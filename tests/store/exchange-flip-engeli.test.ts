import fs from 'fs';
import path from 'path';

/**
 * V3 EXCHANGE — FLIP ENGELİ NÖBETİ (2026-08-28).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Kural-bazlı tarama (`transferUserItem`in kullanıcıları) `v3-exchange`i
 * buldu: modül `userItem`ı DOĞRUDAN yazıyor, ortak transfer kapısından
 * geçmiyor. Okununca ÜÇ borç çıktı ve üçü de bayrak çevrildiği an canlıya
 * çıkar:
 *
 *   1. §4h rayı açık — `origin` ne okunuyor ne yazılıyor (nakit→P1X aklama)
 *   2. `level` yok oluyor — dövülmüş item satılınca TABAN item'a dönüşür
 *   3. İptal yolu YOK — `listObject` item'ı SİLİYOR; satılmazsa KALICI gider
 *
 * ⚠ BUGÜN CANLI KUSUR DEĞİL: `/v3/exchange` `LFA_ONLY_LAUNCH` arkasında ve
 * o bayrak prod'da AÇIK ⇒ uçlar 404. Bu nöbet bir REGRESYON kapısı değil,
 * bir **AÇILIŞ kapısıdır**: kapı kalkarsa borçların kapanmış olması gerekir.
 *
 * ⚠ NE ÖLÇMEZ: borçların DOĞRU kapandığını ölçmez — yalnız kapının
 * kalkmadığını ve mührün durduğunu ölçer. Kapı kalktığı gün bu nöbet
 * DAVRANIŞ testleriyle değiştirilir ([[feedback_transform_dont_delete]]).
 *
 * MUTASYON: `app.ts`teki `if (!LFA_ONLY_LAUNCH)` kaldırılırsa ⇒ KIRMIZI.
 */

const KOK = path.resolve(__dirname, '..', '..');

function kodu_ayikla(src: string): string {
  const bloksuz = src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  return bloksuz
    .split('\n')
    .map(satir => {
      const i = satir.indexOf('//');
      if (i < 0) return satir;
      const once = satir.slice(0, i);
      return (once.match(/'/g) || []).length % 2 === 1 ? satir : once;
    })
    .join('\n');
}

const oku = (rel: string) => fs.readFileSync(path.join(KOK, rel), 'utf-8');

describe('v3-exchange — açılış kapısı', () => {
  it('🔴 UÇ KOŞULSUZ MOUNT EDİLEMEZ — borçlar kapanmadan açılmaz', () => {
    const app = kodu_ayikla(oku('src/app.ts'));
    const satirlar = app.split('\n');
    const i = satirlar.findIndex(l => l.includes("app.use('/v3/exchange'"));
    expect(i).toBeGreaterThan(0);

    // Mount'un ÜSTÜNDEKİ üç satırda bayrak kapısı olmalı. Kapı kalkarsa
    // §4h rayı + seviye kaybı + geri alınamaz item imhası aynı anda canlıya
    // çıkar; bu testin işi tam olarak o anı DURDURMAKTIR.
    const once = satirlar.slice(Math.max(0, i - 3), i).join('\n');
    expect(once).toMatch(/if\s*\(\s*!LFA_ONLY_LAUNCH\s*\)/);
  });

  it('MÜHÜR DURUYOR — üç borç adıyla yazılı', () => {
    // Mühür silinirse bir sonraki okuyucu bayrağı "sadece bir flip" sanır.
    const src = oku('src/features/v3-exchange/exchange.service.ts');
    expect(src).toContain('FLIP ENGELİ');
    expect(src).toContain('§4h RAYI AÇIK');
    expect(src).toContain('SEVİYE YOK OLUYOR');
    expect(src).toContain('İPTAL YOLU YOK');
  });

  it('🔴 VAKUM: borçlar GERÇEKTEN duruyor — mühür bayat değil', () => {
    // Mühür bir İDDİADIR; iddia kodla birlikte çürüyebilir. Borçlar
    // kapanırsa bu test kırılır ve mühür GÜNCELLENİR (bayat mühür,
    // mühürsüzlükten pahalıdır).
    const svc = kodu_ayikla(oku('src/features/v3-exchange/exchange.service.ts'));

    // 1) Transfer hâlâ ortak kapıdan GEÇMİYOR
    expect(svc).not.toContain('transferUserItem');
    // 2) `origin` hâlâ ne okunuyor ne yazılıyor
    expect(svc).not.toMatch(/\borigin\b/);
    // 3) Alıcıya hâlâ seviye SIFIR açılıyor
    expect(svc).toMatch(/level:\s*0/);
    // 4) İptal yolu hâlâ YOK
    expect(svc).not.toMatch(/cancelOrder|cancelObject|CANCELLED/);
  });
});
