/**
 * ABONELİK BİTİŞİ TAKVİME UYAR — `setMonth` GÜN TAŞIRIR (2026-08-22)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * Aylık aboneliğin `expiresAt`i şöyle üretiliyordu:
 *     expiresAt = new Date(); expiresAt.setMonth(expiresAt.getMonth() + 1);
 *
 * JS'te `setMonth` AY SONU KIRPMASI YAPMAZ: 31 Ocak + 1 ay → "31 Şubat" →
 * takvim onu 3 Mart'a taşır. Yani hak süresi SESSİZCE UZUYOR — ödenmemiş gün
 * teslim ediliyor. İkizi `subscription-restore.service.ts`in fallback dalıydı.
 *
 * ⚠ VE BU SINIF BU DEPODA ZATEN TEŞHİS EDİLMİŞTİ: `grant/month-index.ts`
 * aynı tuzağı yazıyla belgeliyor — *"`setMonth` GÜN TAŞIRIR… 26.304 vakada
 * 313 bozuk"* — ve ay sonu kırpmasıyla çözmüştü. Ama çözüm `anchorForIndex`in
 * İÇİNE gömülüydü, bu yüzden aynı tuzak abonelik bitişinde İKİNCİ KEZ kuruldu.
 * Düzeltme yeniden İCAT EDİLMEDİ; var olan kural `addMonthsUTC` adıyla
 * paylaşılan bir sembole çıkarıldı ve `anchorForIndex` ona devretti.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 `addMonthsUTC` ay sonunu KIRPAR (31 Ocak + 1 → 28/29 Şubat).
 * 2. 🔴 Abonelik kodunda GERÇEK `setMonth(...+1)` çağrısı KALMAZ.
 * 3. 🔴 Apple'ın İMZALI `expiresDate`i varsa O kullanılır (tahmin değil ölçüm).
 * 4. Sapmanın büyüklüğü ÖLÇÜLÜR — iddia değil, sayı.
 */
import fs from 'fs';
import path from 'path';
import { addMonthsUTC, anchorForIndex } from '../../src/features/subscription/grant/month-index';

const PURCHASE = path.join(process.cwd(), 'src/features/subscription/subscription-purchase.service.ts');
const RESTORE = path.join(process.cwd(), 'src/features/subscription/subscription-restore.service.ts');
const ADAPTER = path.join(process.cwd(), 'src/features/store-provider/apple.adapter.ts');
const IFACE = path.join(process.cwd(), 'src/features/store-provider/store-provider.interfaces.ts');

/** Yorumları söker — "dosyada `setMonth` geçiyor mu" sorusu YORUMLA ŞİŞER. */
const kodu_ayikla = (src: string): string =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/"/g)?.length ?? 0) % 2 === 1 ? l : once;
    })
    .join('\n');

/** Kusurun eski hâli — referans olarak burada yaşar. */
const setMonthIle = (d: Date): Date => {
  const x = new Date(d);
  x.setUTCMonth(x.getUTCMonth() + 1);
  return x;
};

describe('Abonelik bitişi takvime uyar', () => {
  it('🔴 VAKUM KORUMASI: yorum sökücü ve iki hesap gerçekten çalışıyor', () => {
    expect(kodu_ayikla('// expiresAt.setMonth(getMonth() + 1)').trim()).toBe('');
    // İki hesap SIRADAN bir günde AYNI sonucu vermeli — fark yalnız ay sonunda.
    const sradan = new Date(Date.UTC(2026, 4, 15, 12));
    expect(addMonthsUTC(sradan, 1).getTime()).toBe(setMonthIle(sradan).getTime());
  });

  it('🔴 AY SONU KIRPILIR — 31 Ocak + 1 ay ŞUBAT\'ta kalır', () => {
    const ocak31 = new Date(Date.UTC(2026, 0, 31, 12));
    const k = addMonthsUTC(ocak31, 1);
    expect(k.getUTCMonth()).toBe(1); // Şubat
    expect(k.getUTCDate()).toBe(28); // 2026 artık yıl DEĞİL
    // Eski hâl 3 Mart'a taşıyordu:
    expect(setMonthIle(ocak31).getUTCMonth()).toBe(2);

    // Artık yılda 29'a kırpar:
    const ocak31Artik = new Date(Date.UTC(2028, 0, 31, 12));
    expect(addMonthsUTC(ocak31Artik, 1).getUTCDate()).toBe(29);
  });

  it('🔴 SAPMA ÖLÇÜLÜR — iddia değil, sayı (2026→2029, her gün)', () => {
    const bas = Date.UTC(2026, 0, 1, 12);
    const son = Date.UTC(2029, 11, 31, 12);
    let taranan = 0;
    let sapan = 0;
    let fazlaGun = 0;
    let enBuyuk = 0;
    for (let t = bas; t <= son; t += 86_400_000) {
      taranan++;
      const d = new Date(t);
      const fark = Math.round((setMonthIle(d).getTime() - addMonthsUTC(d, 1).getTime()) / 86_400_000);
      if (fark !== 0) {
        sapan++;
        fazlaGun += fark;
        enBuyuk = Math.max(enBuyuk, fark);
      }
    }
    // 🔴 VAKUM: döngü gerçekten koştu mu (boş tarama "sapma yok" der).
    expect(taranan).toBe(1461);
    // Ölçülen gerçek — bu sayılar raporda ve yorumlarda da yazılı.
    expect(sapan).toBe(27);
    expect(fazlaGun).toBe(37);
    expect(enBuyuk).toBe(3);
    // Ve yön HER ZAMAN oyuncunun lehine (fazla gün, eksik değil).
    expect(fazlaGun).toBeGreaterThan(0);
  });

  it('🔴 ABONELİK KODUNDA GERÇEK `setMonth` ÇAĞRISI KALMADI', () => {
    // ⚠ BU KURALIN İLK HÂLİ BOŞTU ve mutasyon onu ifşa etti (kayda geçer):
    // desen `/setMonth\([^)]*\+\s*1\)/` idi. Gerçek çağrı
    // `setMonth(expiresAt.getMonth() + 1)` — argümanın İÇİNDE parantez var,
    // `[^)]*` ilk `)`de duruyor ve `+ 1`e HİÇ ulaşamıyordu. Yani kural her
    // zaman `false` üretiyordu: HİÇBİR ZAMAN KIRILAMAZ bir kuraldı.
    // Doğrusu daha basit ve daha sert: bu iki dosyada `setMonth` HİÇ geçmez.
    for (const [ad, yol] of [['purchase', PURCHASE], ['restore', RESTORE]] as const) {
      const kod = kodu_ayikla(fs.readFileSync(yol, 'utf-8'));
      expect(`${ad}:setMonth=${/\.setMonth\s*\(/.test(kod)}`).toBe(`${ad}:setMonth=false`);
      // Ve `addMonthsUTC` yalnız İTHAL EDİLMİŞ olmamalı — GERÇEKTEN atansın.
      expect(`${ad}:kullanim=${/=\s*addMonthsUTC\(|\?\s*[\s\S]{0,80}:\s*addMonthsUTC\(/.test(kod)}`)
        .toBe(`${ad}:kullanim=true`);
    }
  });

  it('🔴 VAKUM: yukarıdaki desen GERÇEK çağrı biçimini yakalıyor mu', () => {
    // Kuralın kendisini sına — boş kural bir daha yazılmasın.
    const gercekCagri = 'expiresAt.setMonth(expiresAt.getMonth() + 1);';
    expect(/\.setMonth\s*\(/.test(gercekCagri)).toBe(true);
    // Ve eski (boş) desen bunu KAÇIRIYORDU — kanıt burada duruyor:
    expect(/setMonth\([^)]*\+\s*1\)/.test(gercekCagri)).toBe(false);
  });

  it('🔴 APPLE\'IN İMZALI BİTİŞİ TERCİH EDİLİR — tahmin ikinci sırada', () => {
    const kod = kodu_ayikla(fs.readFileSync(PURCHASE, 'utf-8'));
    // Sıra önemli: imzalı değer varsa O, yoksa kırpmalı hesap.
    expect(kod).toMatch(/validationResult\.expiresAtMs[\s\S]{0,120}addMonthsUTC/);
  });

  it('🔴 İMZALI BİTİŞ ADAPTÖRDEN TAŞINIYOR — arayüz + Apple adaptörü', () => {
    expect(kodu_ayikla(fs.readFileSync(IFACE, 'utf-8'))).toMatch(/expiresAtMs\?:\s*number/);
    expect(kodu_ayikla(fs.readFileSync(ADAPTER, 'utf-8'))).toMatch(
      /expiresAtMs:\s*transactionInfo\.expiresDate/,
    );
  });

  it('`anchorForIndex` DAVRANIŞI DEĞİŞMEDİ — devretme regresyon üretmedi', () => {
    // Bu sembolün kendi süiti 26.304 vakayı zaten koşuyor; burada yalnız
    // devretmenin kimliği bozmadığını çiviliyoruz (ay sonu dahil).
    for (const [y, m, g] of [[2026, 7, 31], [2028, 0, 31], [2026, 4, 15]] as const) {
      const now = new Date(Date.UTC(y, m, g, 9, 30, 15, 250));
      for (const idx of [0, 1, 2, 13]) {
        expect(anchorForIndex(now, idx).getTime()).toBe(addMonthsUTC(now, -idx).getTime());
      }
    }
  });
});
