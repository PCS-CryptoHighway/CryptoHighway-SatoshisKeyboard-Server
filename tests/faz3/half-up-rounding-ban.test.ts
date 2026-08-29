/**
 * HALF-UP YUVARLAMA YASAĞI — SAYI POLİTİKASI NÖBETİ (2026-08-20).
 *
 * ═══ YASA ════════════════════════════════════════════════════════════════
 * `Doctrine/TME_STREAK_DESIGN_V5.md` §7b.5, iOS `TrueScale.swift` başlığında
 * da kelimesi kelimesine yazılı:
 *
 *   "hiçbir yuvarlama oyuncunun LEHİNE olamaz."
 *   "yerel `String(format: "%.1fK")` kopyaları HALF-UP oldukları için yasaktır."
 *
 * Kanonik geçit `formatToShortNumber` (SymbolFormatting.swift) `floor`'lar:
 *   floor(shortVal * 10) / 10   →  1_999_999 → "1.9M"
 * Yerel `%.1f` kopyası HALF-UP'tır:
 *                                  1_999_999 → "2.0M"
 * Yani oyuncuya YAPMADIĞI işin kredisi verilir. Ölçülen fark (2026-08-20):
 *   999_999 → kanonik "999.9K" · yerel "1000.0K"  (kademe atlaması da var)
 *   2_950   → kanonik "2.9K"   · yerel "3.0K"
 *
 * ═══ NEDEN GREP DEĞİL, NÖBET ═════════════════════════════════════════════
 * §7b.6'nın kabul kriteri şuydu:
 *   grep -rn '%\.[01]f[KMB]' --include="*.swift" CryptoHighway → 0
 * 🔴 O ölçüt YANLIŞ ÖLÇÜYOR ve bu turda kanıtlandı: kusur kapatıldıktan
 * sonra bile grep **12** döndü — çünkü düzeltmeyi ANLATAN yorum satırları
 * da desene uyuyor. Yani kapı, kendi düzeltmesinin kanıtını ihlal sayıyor;
 * "0" hedefi kalıcı olarak ulaşılamaz ve kapı sessizce anlamsızlaşır.
 * Bu nöbet YORUMLARI SÖKER, yalnız **kodu** ölçer.
 *
 * ═══ KAPSAM ══════════════════════════════════════════════════════════════
 * Yasak yalnız KISALTMA soneki taşıyan biçimlere kurulur (`%.1fK/M/B/T`).
 * Sonek taşımayan `%.2f` (fiyat/yüzde) meşrudur ve buraya girmez —
 * [[feedback-ham-sayi-yaniltir]]: "N tane" demeden ÖNCE N'i sınıflandır.
 *
 * ═══ ⚠ ÇAPRAZ DEPO — SESSİZ ATLAMA YASAĞI ═══════════════════════════════
 * iOS deposu yoksa test ATLANIR **ama atladığını SÖYLER**. Bu depoda bir kez
 * vakum test yakalandı; "0 sorun" ile "hiç bakmadım" ayırt edilebilir olmalı.
 * Emsal: `tests/faz3/hxp-rate-parity.test.ts`.
 */
import fs from 'fs';
import path from 'path';
import { iosRepoKoku } from '../../src/test-support/ios-repo';

const IOS_DIR = path.resolve(
  (iosRepoKoku() ?? '/__ios-repo-yok__'),
);
const SWIFT_ROOT = path.join(IOS_DIR, 'CryptoHighway');

/** Kısaltma soneki taşıyan HALF-UP biçim: `%.0fK` · `%.1fM` · `$%.1fB` … */
const HALF_UP = /%\.\d+f\s*[KMBT]\b/;

/** `//` yorumlarını ve blok yorumlarını SÖKER — yalnız çalışan kod kalır. */
function koduAyikla(src: string): string[] {
  const bloksuz = src.replace(/\/\*[\s\S]*?\*\//g, '');
  return bloksuz.split('\n').map(satir => {
    const i = satir.indexOf('//');
    // Kaba ama yeterli: `//` bir dizenin içindeyse (tek/çift tırnak sayısı
    // tek ise) yorum değildir — o satırı olduğu gibi bırak.
    if (i < 0) return satir;
    const once = satir.slice(0, i);
    const tirnak = (once.match(/"/g) ?? []).length;
    return tirnak % 2 === 1 ? satir : once;
  });
}

function swiftDosyalari(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) swiftDosyalari(p, out);
    else if (e.name.endsWith('.swift')) out.push(p);
  }
  return out;
}

const iosVar = fs.existsSync(SWIFT_ROOT);

describe('SAYI POLİTİKASI §7b.5 — yuvarlama oyuncunun lehine olamaz', () => {
  it('🔴 HİÇBİR yerel HALF-UP kısaltıcı YOK (kanonik floor geçidi tek yol)', () => {
    if (!iosVar) {
      console.warn(
        `[half-up-ban] ATLANDI — iOS deposu bulunamadı: ${SWIFT_ROOT}\n` +
          `  Bu bir "0 ihlal" DEĞİLDİR. CHW_IOS_DIR ile yolu ver.`,
      );
      return;
    }
    const dosyalar = swiftDosyalari(SWIFT_ROOT);
    // Vakum koruması: tarama gerçekten dosya gördü mü?
    expect(dosyalar.length).toBeGreaterThan(400);

    const ihlaller: string[] = [];
    for (const f of dosyalar) {
      koduAyikla(fs.readFileSync(f, 'utf-8')).forEach((satir, i) => {
        if (HALF_UP.test(satir)) {
          ihlaller.push(`${path.relative(SWIFT_ROOT, f)}:${i + 1}  ${satir.trim()}`);
        }
      });
    }

    expect({
      taranan: dosyalar.length,
      ihlaller,
      cozum: 'formatToShortNumber(...) — floor(shortVal*10)/10 uygular',
    }).toMatchObject({ ihlaller: [] });
  });

  it('nöbetin kendisi çalışıyor — yasak deseni GERÇEKTEN yakalıyor', () => {
    // Kapının iddiasını kapının kendisi doğrular: desen körse yukarıdaki
    // test her koşulda yeşil kalır ve hiçbir şey ölçmemiş olur.
    expect(HALF_UP.test('return String(format: "%.1fM", v / 1_000_000)')).toBe(true);
    expect(HALF_UP.test('return String(format: "%.0fK", v / 1_000)')).toBe(true);
    expect(HALF_UP.test('String(format: "$%.1fB", x)')).toBe(true);
    // Sonek taşımayan biçimler MEŞRU — kapı onları vurmamalı.
    expect(HALF_UP.test('String(format: "%.2f", price)')).toBe(false);
    expect(HALF_UP.test('String(format: "%.1f%%", rate)')).toBe(false);
  });

  it('yorum sökücü çalışıyor — düzeltmeyi ANLATAN satır ihlal sayılmaz', () => {
    // §7b.6'nın ham grep'inin düştüğü tuzak tam olarak buydu (12 yalancı isabet).
    const ornek = [
      '        // Yerel `String(format: "%.1fK")` HALF-UP yuvarlar.',
      '        formatToShortNumber(value)',
      '    /* eski hâl: String(format: "%.1fM", v) */',
    ].join('\n');
    expect(koduAyikla(ornek).filter(s => HALF_UP.test(s))).toEqual([]);

    // Ama gerçek kod satırı YAKALANIR — sökücü fazla yemiyor.
    expect(
      koduAyikla('let s = String(format: "%.1fM", v)  // kısaltma').filter(s =>
        HALF_UP.test(s),
      ),
    ).toHaveLength(1);
  });
});
