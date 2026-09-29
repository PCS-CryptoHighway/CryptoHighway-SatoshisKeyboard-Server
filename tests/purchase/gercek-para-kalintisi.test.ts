/**
 * GERÇEK-PARA KALINTISI = 0 (anayasa 'gerçek-para etkileşimi sıfır' kuralı, 2026-09-10)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Ana vektör üç katmanla kapalı (TierGrantContent.p1x '0' tipi · refuseP1xGrant ·
 * `p1x-never-sold` / `purchase.test` GOLD-only TOPUP). 08-25 denetimi KISMEN
 * dedi: "kalıntı bulunursa SİLİNMELİ" yarısını hiçbir tarama ölçmüyordu —
 * o gün `topup-001` seed'i `currency: USD` taşıyordu (bugün GOLD, purchase.test
 * notu) ve çekim/nakit-çıkış/harici ödeme kalıntısı arayan test yoktu.
 *
 * ═══ YASALAR ═══════════════════════════════════════════════════════════
 *  K1 `topup.seed.json` her satırı OYUN-İÇİ para birimi (`PARA_BIRIMI_ITEM_KODLARI`:
 *     GOLD · H2O — M2 S2-e, `sk-cekirdek/para.rules.ts`) — USD/EUR/TRY yok.
 *  K2 Hiçbir HTTP rotası withdraw/cashout/payout/deposit-real yolu açmaz
 *     (`router.<verb>('/…')` yol literalleri taranır; copy metni sayılmaz).
 *  K3 `storeproduct.seed.json` gerçek para birimi alanı taşımaz — fiyat
 *     Apple'ındır (StoreKit), sunucu fiyat/para birimi yazmaz.
 *  VAKUM: seed satırı < 3 ya da rota dosyası < 20 → ölçüm yok.
 */
import fs from 'fs';
import path from 'path';
import { PARA_BIRIMI_ITEM_KODLARI } from '../../src/features/sk-cekirdek/para.rules';

const KOK = process.cwd();

function rotaDosyalari(dir: string, out: string[] = []): string[] {
  for (const ad of fs.readdirSync(dir)) {
    const p = path.join(dir, ad);
    if (fs.statSync(p).isDirectory()) rotaDosyalari(p, out);
    else if (/\.route\.ts$/.test(ad)) out.push(p);
  }
  return out;
}

describe('Gerçek-para kalıntısı sıfır', () => {
  it('K1 topup seed yalnız oyun-içi para birimi (GOLD · H2O)', () => {
    const seed = JSON.parse(fs.readFileSync(path.join(KOK, 'src/seed/topup.seed.json'), 'utf8')) as { id: string; currency: string }[];
    expect(seed.length).toBeGreaterThanOrEqual(3);
    // Liste elle yazılmaz: kaynak `para.rules` (gerçek para birimi orada olamaz).
    expect(PARA_BIRIMI_ITEM_KODLARI).not.toEqual(expect.arrayContaining(['USD', 'EUR', 'TRY', 'P1X']));
    const oyunIci = new Set<string>(PARA_BIRIMI_ITEM_KODLARI);
    expect(seed.map(s => `${s.id}:${s.currency}`).filter(s => !oyunIci.has(s.split(':')[1]))).toEqual([]);
  });

  it('K2 hiçbir rota withdraw/cashout/payout yolu açmaz', () => {
    const dosyalar = rotaDosyalari(path.join(KOK, 'src'));
    expect(dosyalar.length).toBeGreaterThanOrEqual(20);
    const yollar: string[] = [];
    for (const f of dosyalar) {
      const src = fs.readFileSync(f, 'utf8');
      for (const m of src.matchAll(/router\.(?:get|post|put|patch|delete)\(\s*['"`]([^'"`]+)['"`]/g)) yollar.push(m[1]);
    }
    expect(yollar.length).toBeGreaterThanOrEqual(50);
    expect(yollar.filter(y => /withdraw|cash-?out|payout|real-?money/i.test(y))).toEqual([]);
  });

  it('K3 store product seed gerçek para birimi taşımaz', () => {
    const ham = fs.readFileSync(path.join(KOK, 'src/seed/storeproduct.seed.json'), 'utf8');
    expect(JSON.parse(ham).length).toBeGreaterThanOrEqual(3);
    expect(ham).not.toMatch(/"currency"\s*:\s*"(USD|EUR|TRY|GBP)"/);
  });
});
