/**
 * AYLIK SAYAÇ — ÖDEME ↔ PAKET DENGESİ NÖBETİ (2026-08-21).
 *
 * ═══ TASARIM SÖZLEŞMESİ (koddan, yorumdan değil) ═════════════════════════
 * `purchaseSubscription` → `(sub, FIRST_PURCHASE, 0)` = `firstGrant` ilk
 * ödenmiş dönemi karşılar. Her yenileme ödemesi = bir `monthly` paketi.
 * Yani **paket sayısı = ödeme sayısı.** Bu nöbet o eşitliği ölçer.
 *
 * ═══ KAPATILAN ÜÇ KUSUR ══════════════════════════════════════════════════
 * (1) `Math.max(1, months)` CLAMP'i, job'un KENDİ guard'ını öldürüyordu:
 *       if (monthIndex < 1) { // İlk ay — first-grant zaten … atandı.
 *     Sayaç asla 1'in altına inmediği için o dal ÖLÜ KODDU. Prod defterinde
 *     sonucu birebir görüldü, HER abonelikte:
 *       2026-07-26 EARLY_ADOPTER idx=0 · 2026-07-27 MONTHLY_RENEWAL idx=1
 * (2) GÜN BİLEŞENİ yoktu → tick yıldönümünde değil ayın 1'inde ateşliyordu
 *     (prod: 12 Haziran başlangıçlı abone idx=2'yi 1 Ağustos'ta aldı).
 * (3) YEREL SAAT (`getMonth`) — tarihler UTC, TZ pinlenmemiş.
 *
 * ÖLÇÜLEN: eski gövdeyle 15 vakanın 9'u dengesiz (+1, yıllarca kapanmıyor);
 * yeni gövdeyle 0. `anchorForIndex` round-trip: eski 313/26.304 → yeni 0.
 *
 * ⚠ Bu dosya SAF fonksiyonları sınar — DB'ye bağlı değildir, her ortamda
 * koşar. (Bu oturumda DB'ye bağlı bir nöbet KÖR çıkmıştı.)
 */
import fs from 'fs';
import path from 'path';
import {
  computeMonthIndex,
  grantAnchorOf,
  anchorForIndex,
} from '../../src/features/subscription/grant/month-index';

const U = (iso: string) => new Date(iso);

describe('computeMonthIndex — yıldönümü sayar, takvim sınırı DEĞİL', () => {
  it('🔴 VAKUM KORUMASI: fonksiyon gerçekten çağrılıyor ve sayı döndürüyor', () => {
    const v = computeMonthIndex(U('2026-01-15T00:00:00Z'), U('2026-04-15T00:00:00Z'));
    expect(typeof v).toBe('number');
    expect(v).toBe(3);
  });

  it('🔴 SATIN ALMA GÜNÜ 0 DÖNER — job guard\'ı CANLANIR (eski hâl 1 dönüyordu)', () => {
    const a = U('2026-01-15T10:00:00Z');
    expect(computeMonthIndex(a, a)).toBe(0);
    expect(computeMonthIndex(a, U('2026-01-16T03:00:00Z'))).toBe(0);
    // Bu satır kusurun kalbi: ertesi gün cron koştuğunda ARTIK grant YOK.
  });

  it('🔴 YILDÖNÜMÜNDE ateşler, ayın 1\'inde DEĞİL', () => {
    const a = U('2026-06-12T10:00:00Z');
    expect(computeMonthIndex(a, U('2026-08-01T03:00:00Z'))).toBe(1); // eski hâl: 2
    expect(computeMonthIndex(a, U('2026-08-11T03:00:00Z'))).toBe(1);
    expect(computeMonthIndex(a, U('2026-08-12T03:00:00Z'))).toBe(2); // yıldönümü
  });

  it('AY SONU KIRPMASI: 31 Ocak çapası Şubat\'ta 28\'inde tick alır', () => {
    const a = U('2026-01-31T10:00:00Z');
    expect(computeMonthIndex(a, U('2026-02-27T03:00:00Z'))).toBe(0);
    expect(computeMonthIndex(a, U('2026-02-28T03:00:00Z'))).toBe(1); // ayın son günü
    expect(computeMonthIndex(a, U('2026-03-30T03:00:00Z'))).toBe(1);
    expect(computeMonthIndex(a, U('2026-03-31T03:00:00Z'))).toBe(2);
    // Kırpma olmasaydı Şubat tamamen atlanır, tick bir ay GEÇ gelirdi.
  });

  it('🔴 UTC deterministik — YAPISAL ölçüm (davranış testi KÖR çıktı)', () => {
    // ⚠ İLK YAZIMDA BU TEST KÖRDÜ, kayda geçer: `process.env.TZ`yi çalışma
    // anında değiştirip üç kez ölçüyordu. Node saat dilimini SÜREÇ BAŞINDA
    // yakalıyor, yani atama etki etmiyor ve test HER KOŞULDA yeşil kalıyordu
    // — mutasyon (tüm `getUTC*` → yerel) testi KIRAMADI. [[feedback-vakum-basari]]
    //
    // Dürüst ölçüm yapısal: fonksiyonun gövdesi yalnız `getUTC*` kullanmalı.
    // Bu bir bağlanma nöbetidir; davranışı değil KAYNAĞI ölçtüğünü söyler.
    const src = fs.readFileSync(
      path.join(process.cwd(), 'src/features/subscription/grant/month-index.ts'),
      'utf-8',
    );
    const govde = (adi: string) => {
      const i = src.indexOf(`export function ${adi}`);
      const j = src.indexOf('\nexport ', i + 1);
      return src.slice(i, j < 0 ? undefined : j);
    };
    // Vakum koruması: gövdeler gerçekten bulundu mu.
    expect(govde('computeMonthIndex').length).toBeGreaterThan(100);
    expect(govde('anchorForIndex').length).toBeGreaterThan(100);

    const yerelOkuyucu = /\.get(FullYear|Month|Date|Hours|Minutes|Seconds|Milliseconds)\s*\(/g;
    for (const adi of ['computeMonthIndex', 'anchorForIndex']) {
      const isabet = [...govde(adi).matchAll(yerelOkuyucu)].map(m => m[0]);
      expect({ fonksiyon: adi, yerelOkuyucular: isabet }).toMatchObject({ yerelOkuyucular: [] });
    }
    // Ve desen KÖR DEĞİL — yerel bir okuyucuyu gerçekten yakalıyor.
    expect('x.getMonth()'.match(yerelOkuyucu)).not.toBeNull();
  });

  it('grantAnchorOf: çapa varsa onu, yoksa startsAt', () => {
    const s = U('2026-01-01T00:00:00Z');
    const c = U('2026-03-01T00:00:00Z');
    expect(grantAnchorOf({ startsAt: s })).toEqual(s);
    expect(grantAnchorOf({ startsAt: s, grantAnchorAt: c })).toEqual(c);
  });
});

describe('anchorForIndex — round-trip BOZULMAZ (setMonth gün taşması)', () => {
  it('🔴 3 yıl × 24 index = 26.304 vakada SIFIR bozuk round-trip', () => {
    let bozuk = 0;
    let toplam = 0;
    for (let g = 0; g < 1096; g++) {
      const now = new Date(Date.UTC(2026, 0, 1 + g, 3));
      for (let i = 1; i <= 24; i++) {
        toplam++;
        if (computeMonthIndex(anchorForIndex(now, i), now) !== i) bozuk++;
      }
    }
    // Vakum koruması: döngü gerçekten koştu mu.
    expect(toplam).toBe(26304);
    expect({ bozuk, toplam }).toMatchObject({ bozuk: 0 });
  });

  it('31 Ağustos tuzağı: setMonth "31 Haziran"a taşırdı → 1 Temmuz', () => {
    const now = U('2026-08-31T12:00:00Z');
    // Eski gövde burada 2 değil 1 üretiyordu; bu test o vakayı çiviler.
    expect(computeMonthIndex(anchorForIndex(now, 2), now)).toBe(2);
    expect(computeMonthIndex(anchorForIndex(now, 6), now)).toBe(6);
  });
});

describe('🔴 ÖDEME ↔ PAKET DENGESİ — tasarım sözleşmesinin kendisi', () => {
  /** Gerçek hattı simüle eder: günlük cron 03:00 UTC + yıldönümü DID_RENEW. */
  function simule(startsAt: Date, yil: number) {
    const anchor = grantAnchorOf({ startsAt });
    const defter = new Set<string>(['FIRST_PURCHASE#0']);
    let odeme = 1; // ilk alım BİR ödemedir
    const son = new Date(
      Date.UTC(startsAt.getUTCFullYear() + yil, startsAt.getUTCMonth(), startsAt.getUTCDate()),
    );
    const olaylar: Array<[Date, 'cron' | 'webhook']> = [];
    for (let k = 1; ; k++) {
      const y = startsAt.getUTCFullYear();
      const m = startsAt.getUTCMonth() + k;
      const sonGun = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      const t = new Date(
        Date.UTC(y, m, Math.min(startsAt.getUTCDate(), sonGun), startsAt.getUTCHours()),
      );
      if (t >= son) break;
      olaylar.push([t, 'webhook']);
    }
    for (
      let g = new Date(
        Date.UTC(startsAt.getUTCFullYear(), startsAt.getUTCMonth(), startsAt.getUTCDate(), 3),
      );
      g < son;
      g = new Date(g.getTime() + 86400000)
    ) {
      if (g > startsAt) olaylar.push([new Date(g), 'cron']);
    }
    olaylar.sort((a, b) => +a[0] - +b[0]);
    for (const [t, tur] of olaylar) {
      if (tur === 'webhook') odeme++;
      const idx = computeMonthIndex(anchor, t);
      if (idx < 1) continue; // job guard — artık CANLI
      defter.add(`MONTHLY_RENEWAL#${idx}`);
    }
    return { odeme, paket: defter.size };
  }

  const VAKALAR = [
    '2026-01-31T12:00:00Z', // ay sonu
    '2026-08-31T23:00:00Z', // ay sonu + gece
    '2026-08-14T12:00:00Z', // ay ortası
    '2026-02-01T01:00:00Z', // ayın 1'i
    '2026-03-30T09:00:00Z', // 30'u
  ];

  it('🔴 VAKUM KORUMASI: simülatör GERÇEKTEN olay üretiyor', () => {
    const r = simule(U(VAKALAR[2]), 1);
    expect(r.odeme).toBeGreaterThan(5);
    expect(r.paket).toBeGreaterThan(5);
  });

  VAKALAR.forEach(v => {
    it(`${v.slice(0, 10)} — 1/2/3. yılda paket sayısı = ödeme sayısı`, () => {
      [1, 2, 3].forEach(yil => {
        const { odeme, paket } = simule(U(v), yil);
        expect({ startsAt: v, yil, odeme, paket }).toMatchObject({ paket: odeme });
      });
    });
  });
});
