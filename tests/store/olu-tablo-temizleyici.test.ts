/**
 * ÖLÜ TABLO TEMİZLEYİCİSİ — kaynak nöbeti (2026-09-10)
 *
 * ═══ KUSUR NEYDİ ═══════════════════════════════════════════════════════
 * `store.item.consumer.ts` purchase-completed olayında `StoreItemBid`
 * tablosundaki açık teklifleri kapatıp rezervleri serbest bırakıyordu.
 * Ölçüldü: o tabloya src/ altında yazan TEK üretici yok — teklif, split-brain
 * düzeltmesinden beri order-book BUY LIMIT emridir (`bidStoreItem` →
 * `createMarketDeployment`). Consumer her satışta ölü tabloyu okuyup
 * `no_open_bids` basıyordu: kod VARDI, koruma YOKTU
 * ([[feedback_canlida_kurulu_calisti_degil]]). Çürütücü bunu
 * `motor:store-buy-bid-miras-kirmizi` kapanışında adlandırdı.
 *
 * ═══ YASALAR ═══════════════════════════════════════════════════════════
 *  Y1 consumer dosyası `storeItemBid` erişimi taşımaz (yorum satırları
 *     sayılmaz — yorum kodu taklit eder).
 *  Y2 `eventBus.ts` bir teklif temizleyicisi KURMAZ (`initStoreBidsCleanupConsumer`
 *     çağrısı yok; yorumdaki anma sayılmaz).
 *  Y3 MANDAL — ölü tabloya YAZAN site sayısı ARTAMAZ. Bugün 3 site var ve
 *     üçü de GELEN teklif ucunda (`user.store.service.ts` accept/reject —
 *     "ürün kararı verilmeden dokunulmadı" diye belgeli). Dördüncüsü doğamaz.
 *
 * Mutasyon kanıtı: tools/plan/kanit/olu-temizleyici-mutasyon-2026-09-10.txt
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../../src');
const CONSUMER = path.join(KOK, 'features/store/item/store.item.consumer.ts');
const EVENTBUS = path.join(KOK, 'core/config/eventBus.ts');

/** Satır yorumlarını ve blok yorumlarını söker — yorum kodu taklit eder. */
function kodGovdesi(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

function tsDosyalari(dir: string): string[] {
  const out: string[] = [];
  for (const ad of fs.readdirSync(dir)) {
    const p = path.join(dir, ad);
    const st = fs.statSync(p);
    if (st.isDirectory()) out.push(...tsDosyalari(p));
    else if (ad.endsWith('.ts')) out.push(p);
  }
  return out;
}

describe('ÖLÜ TABLO TEMİZLEYİCİSİ — StoreItemBid', () => {
  test('Y1 consumer ölü tabloyu OKUMAZ/YAZMAZ', () => {
    const govde = kodGovdesi(fs.readFileSync(CONSUMER, 'utf8'));
    expect(govde).not.toMatch(/\bstoreItemBid\b/);
    expect(govde).not.toMatch(/cancelAllOpenBidsForItem/);
    // withBackoff KALDI — testler onu kullanıyor; sökülürse bu satır yakalar.
    expect(govde).toMatch(/export async function withBackoff\(/);
  });

  test('Y2 eventBus teklif temizleyicisi KURMAZ', () => {
    const govde = kodGovdesi(fs.readFileSync(EVENTBUS, 'utf8'));
    expect(govde).not.toMatch(/initStoreBidsCleanupConsumer\s*\(/);
    expect(govde).not.toMatch(/store\.item\.consumer/);
    // Satış consumer'ı HÂLÂ kurulmalı — Y2 "hiçbir consumer kurma" değildir.
    expect(govde).toMatch(/initStoreSalesConsumer\s*\(\s*\)/);
  });

  test('Y3 MANDAL — ölü tabloya yazan site sayısı 3 (yalnız gelen teklif ucu), artamaz', () => {
    const YAZAN = /\bstoreItemBid\.(create|createMany|upsert|update|updateMany|updateManyAndReturn|delete|deleteMany)\s*\(/g;
    const siteler: string[] = [];
    for (const f of tsDosyalari(KOK)) {
      const govde = kodGovdesi(fs.readFileSync(f, 'utf8'));
      for (const m of govde.matchAll(YAZAN)) {
        siteler.push(`${path.relative(KOK, f)}:${m[1]}`);
      }
    }
    // Ölçüldü 2026-09-10: accept + reject/cancel uçları, hepsi user.store.service.ts.
    expect(siteler.length).toBeLessThanOrEqual(3);
    for (const s of siteler) expect(s).toMatch(/^features\/user\/store\/user\.store\.service\.ts:/);
  });
});
