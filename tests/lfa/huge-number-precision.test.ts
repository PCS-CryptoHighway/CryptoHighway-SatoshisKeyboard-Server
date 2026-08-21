/**
 * OYUNCUNUN GÖRDÜĞÜ SKOR — KESİNLİK DİZEDE KORUNUR (2026-08-22)
 *
 * ═══ NEDEN BU DOSYA ══════════════════════════════════════════════════════
 * Ölçek sürüklenmesi taramasının (envanter [463] ve ikizleri) son sorusu:
 * *"alıcı taraf temsil EDEMEDİĞİ bir değeri sessizce kabul ediyor mu?"*
 * JS `number` 2^53'ün (9.007.199.254.740.991) üstünde tamsayıları TAŞIYAMAZ
 * ve sessizce yuvarlar — ölçüldü:
 *     Number('9007199254740993')     → 9007199254740992
 *     Number('1000000000000000001')  → 1000000000000000000
 *
 * Bu oyunda skor BigInt'tir (`scoreBN += 1n`) ve doktrin açıkça çok büyük
 * sayılarla konuşur. Yani skoru `Number`'a çevirmek, oyuncunun EMEĞİNİ
 * sessizce kısaltmak demektir.
 *
 * ✅ ÖLÇÜLDÜ: `formatHugeNumber` bunu DOĞRU yapıyor — tümüyle DİZE tabanlı,
 * hiçbir yerde `Number()`/`parseFloat` yok, basamak SAYARAK kısaltıyor.
 * Bu bir kaza değil, kurgunun kendisi. Ama o özellik GÖRÜNMEZ: bir sonraki
 * geliştirici "daha okunaklı olsun" diye `Number(...)` yazarsa kesinlik
 * SESSİZCE ölür ve hiçbir test kırılmaz. Bu dosya o özelliği çiviler.
 *
 * ═══ LATENT KENARLAR (kayda geçer, KOVALANMASIN) ═════════════════════════
 * Fonksiyon girdinin DÜZ POZİTİF TAMSAYI DİZESİ olduğunu varsayar. Ölçüldü:
 *     '1000000.5' → '100M'    (bir milyon, YÜZ MİLYON basılır)
 *     '000123'    → '000.1K'
 *     '-500'      → '-.5K'
 * Bunlar bugün ULAŞILAMAZ (GEREK-0065): canlı çağıranların dördü de
 * `BigInt.toString()` türevi — `state.score`, `finalState.score`,
 * `updatedState.consumed_combo` (`consumedComboTracker.toString()`),
 * `evt.score ?? "0"`. Yani düzeltilmesi gereken bir kusur DEĞİL; girdi
 * sözleşmesi bozulursa diye BURAYA yazılıyor. Aşağıdaki son test o
 * sözleşmeyi (çağıranların BigInt türevi olması) çiviler.
 */
import fs from 'fs';
import path from 'path';
import { formatHugeNumber } from '../../src/features/lfa/lfa.service';

const KAYNAK = path.join(process.cwd(), 'src/features/lfa/lfa.service.ts');

/** Yorumları söker — "dosyada `Number(` geçiyor mu" sorusu yorumla şişer. */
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

/** `formatHugeNumber` fonksiyonunun GÖVDESİ (dosyanın tamamı değil). */
function govde(): string {
  const kod = kodu_ayikla(fs.readFileSync(KAYNAK, 'utf-8'));
  const i = kod.indexOf('export const formatHugeNumber');
  expect(i).toBeGreaterThan(-1);
  // Sınır: bir sonraki üst-seviye bildirim. SABİT UZUNLUKLU PENCERE
  // KULLANILMAZ — yorumlar sökülünce mesafeler kısalır ve pencere komşu
  // fonksiyona taşar (bu depoda beş kez patlamış bir sınıf).
  const kalan = kod.slice(i + 30);
  const adaylar = [
    kalan.indexOf('\nexport '),
    kalan.indexOf('\ninterface '),
    kalan.indexOf('\nconst '),
  ].filter(k => k > 0);
  return kod.slice(i, i + 30 + (adaylar.length ? Math.min(...adaylar) : kalan.length));
}

describe('formatHugeNumber — kesinlik dizede korunur', () => {
  it('🔴 VAKUM KORUMASI: gövde gerçekten ayrıştırıldı', () => {
    const g = govde();
    expect(g.length).toBeGreaterThan(200);
    expect(g).toContain('rawStringNumber');
    // Ayıklayıcının kendisi çalışıyor mu:
    expect(kodu_ayikla('// Number(x)').trim()).toBe('');
  });

  it('🔴 GÖVDEDE `Number(`/`parseFloat`/`parseInt(raw` YOK — kesinlik ölmez', () => {
    const g = govde();
    expect(g).not.toMatch(/\bNumber\s*\(/);
    expect(g).not.toMatch(/\bparseFloat\s*\(/);
    // `parseInt` YALNIZ kısaltma tablosunun üssünü ("1e12" → 12) çözmek için
    // meşrudur; OYUNCUNUN SAYISINA uygulanamaz.
    expect(g).not.toMatch(/parseInt\s*\(\s*rawStringNumber/);
  });

  it('🔴 2^53 ÜSTÜ SKOR KISALMADAN OKUNUR — `Number` olsaydı kırılırdı', () => {
    // Number('9007199254740993') → ...992 (son basamak KAYBOLUR).
    // Dize tabanlı okuma o basamağı görür.
    expect(formatHugeNumber('9007199254740993')).toBe('9Qa');
    // 36 basamak: kolonun taşıyabileceği en büyük mertebe.
    const otuzAlti = '9'.repeat(36);
    expect(formatHugeNumber(otuzAlti)).not.toContain('e+');
    expect(formatHugeNumber(otuzAlti)).not.toContain('Infinity');
    expect(formatHugeNumber(otuzAlti)).toMatch(/^[\d.]+[A-Za-z]+$/);
  });

  it('BİLİNEN MERTEBELER doğru kısalıyor (regresyon zemini)', () => {
    expect(formatHugeNumber('0')).toBe('0');
    expect(formatHugeNumber('999')).toBe('999');
    expect(formatHugeNumber('1000')).toBe('1K');
    expect(formatHugeNumber('1500000')).toBe('1.5M');
    expect(formatHugeNumber('1000000000')).toBe('1B');
  });

  it('🔴 GİRDİ SÖZLEŞMESİ: canlı çağıranların HEPSİ BigInt türevi dize verir', () => {
    // Latent kenarlar (`'1000000.5'` → `'100M'`) ancak bu sözleşme bozulursa
    // ulaşılabilir olur. O yüzden kovalanacak şey kenarlar değil, SÖZLEŞME.
    const kod = kodu_ayikla(fs.readFileSync(KAYNAK, 'utf-8'));
    // `consumed_combo` Redis'e `BigInt.toString()` ile yazılıyor:
    const redis = kodu_ayikla(
      fs.readFileSync(path.join(process.cwd(), 'src/features/lfa/lfa.redis.ts'), 'utf-8'),
    );
    expect(redis).toMatch(/consumedComboTracker\.toString\(\)/);
    expect(redis).toMatch(/BigInt\(data\.consumed_combo/);
    // Ve skor da BigInt sayaçtan geliyor:
    expect(redis).toMatch(/scoreBN/);
    // Servis tarafında ondalık üretebilecek bir dönüşüm YOK:
    expect(kod).not.toMatch(/formatHugeNumber\([^)]*toFixed/);
    expect(kod).not.toMatch(/formatHugeNumber\([^)]*Decimal/);
  });
});
