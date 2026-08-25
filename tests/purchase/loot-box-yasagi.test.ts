/**
 * LOOT BOX YASAĞI — GEREK-0220 (+ GEREK-1250'nin "gacha/kutu" maddesi) · 2026-08-25
 *
 * ═══ KURAL ═══════════════════════════════════════════════════════════════
 * Anayasa: *"LOOT BOX YASAK."* · GEREK-1250 kalıcı redler listesi aynı şeyi
 * bir kez daha yazıyor: *"…gacha/kutu"*.
 *
 * Tanım — ve tanım burada işin YARISI: loot box, **gerçek parayla alınan ve
 * içeriği rastgele olan** bir üründür. İki koşul birden gerekir. Bu yüzden:
 *   · LFA drop'u loot box DEĞİLDİR — rastgeledir ama PARAYLA ALINMAZ,
 *     oynayarak kazanılır (`lfa.drop.ts` · `lfa.waterfall.ts`).
 *   · Bir `PackDefinition` loot box OLUR — parayla alınır; içeriği rastgele
 *     olursa iki koşul birleşir.
 *
 * ⇒ Nöbetin ölçtüğü tek şey: **paranın değdiği yolda rastgelelik var mı.**
 *
 * ═══ NEDEN ŞİMDİ — bugün ihlal YOK, ama koruma da YOK ════════════════════
 * Ölçüldü: satın alma/abonelik/grant zincirinde `Math.random` **yalnız iki
 * yerde** var ve ikisi de **retry backoff jitter'ı** (`store.sale.consumer`,
 * `store.item.consumer`) — içerik değil ZAMANLAMA rastgeleliği. Pack içerikleri
 * `itemsJson`'da sabit liste.
 *
 * Yani kural bugün karşılanıyor **tesadüfen**, çünkü kimse rastgele bir pack
 * yazmadı. Yarın *"sürpriz kutu"* diye bir ürün eklenirse hiçbir şey kırmızı
 * yanmaz — ve bu, App Store 3.1.1 loot box beyanı yükümlülüğünü sessizce
 * doğurur (ihtimallerin AÇIKÇA ilan edilmesi zorunluluğu).
 *
 * ═══ NEDEN "Math.random VAR MI" DİYE DÜZ GREP ATMIYORUZ ══════════════════
 * Çünkü YALAN söyler, iki yönde birden:
 *   · Yanlış ALARM: retry jitter'ı meşrudur ve satın alma dosyalarında yaşar.
 *     Onu ihlal saymak nöbeti gürültüye çevirir; gürültülü nöbet atlanır.
 *   · Yanlış TEMİZ: rastgelelik `Math.random` yazmadan da gelir —
 *     `crypto.randomInt`, `shuffle`, `sample`, `pickRandom`, `weighted`.
 * Bu yüzden desen kümesi GENİŞ, muafiyet ise DAR ve gerekçeli: yalnız aynı
 * satırda zamanlama sözcüğü (wait/backoff/jitter/delay/sleep/retry) geçenler.
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '..', '..');

/** Yorumları düşür — kusuru ANLATAN yorum onu çözmüş sayılmasın. */
function koduAyikla(src: string): string {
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

/** PARANIN DEĞDİĞİ yollar — grant içeriğini bu dosyalar belirler. */
const PARA_YOLLARI = [
  'src/features/purchase',
  'src/features/subscription',
  'src/features/store-provider',
  'src/features/v3-apple',
];

/** Rastgelelik aileleri — `Math.random` tek yol değil. */
const RASTGELE = /\b(?:Math\.random|crypto\.randomInt|randomBytes|randomUUID\s*\(\)\s*\[|shuffle|sample\(|pickRandom|weightedPick|chooseRandom)\b/;

/** DAR muafiyet: zamanlama rastgeleliği (backoff jitter) içerik değildir. */
const ZAMANLAMA = /\b(?:wait|backoff|jitter|delay|sleep|retry|reconnect|throttle)\b/i;

function tsDosyalari(dizin: string): string[] {
  const tam = path.join(KOK, dizin);
  if (!fs.existsSync(tam)) return [];
  return fs
    .readdirSync(tam, { withFileTypes: true })
    .flatMap(d =>
      d.isDirectory()
        ? tsDosyalari(path.join(dizin, d.name))
        : d.name.endsWith('.ts') && !d.name.endsWith('.d.ts')
          ? [path.join(dizin, d.name)]
          : [],
    );
}

describe('LOOT BOX YASAĞI — GEREK-0220 · GEREK-1250', () => {
  const dosyalar = PARA_YOLLARI.flatMap(tsDosyalari);

  it('🔴 VAKUM: para yollarının dördü de bulundu ve dosya taşıyor', () => {
    // "Bakamadım" ile "temiz" aynı değildir: bir dizin yeniden adlandırılırsa
    // tarama boşluğa bakıp sessizce yeşil kalırdı.
    const bos = PARA_YOLLARI.filter(d => tsDosyalari(d).length === 0);
    expect(bos).toEqual([]);
    expect(dosyalar.length).toBeGreaterThan(10);
  });

  it('🔴 PARANIN DEĞDİĞİ HİÇBİR YOLDA İÇERİK RASTGELELİĞİ YOK', () => {
    const ihlaller: string[] = [];
    for (const rel of dosyalar) {
      const satirlar = koduAyikla(fs.readFileSync(path.join(KOK, rel), 'utf-8')).split('\n');
      satirlar.forEach((satir, i) => {
        if (!RASTGELE.test(satir)) return;
        if (ZAMANLAMA.test(satir)) return; // backoff jitter — içerik değil zamanlama
        ihlaller.push(`${rel}:${i + 1} → ${satir.trim().slice(0, 90)}`);
      });
    }
    // Bir ihlal, gerçek parayla alınan bir ürünün içeriğini şansa bağlar:
    // App Store 3.1.1 gereği ihtimallerin AÇIKÇA ilan edilmesi zorunlu olur.
    expect(ihlaller).toEqual([]);
  });

  it('🔴 VAKUM: muafiyet KÖR DEĞİL — meşru jitter GERÇEKTEN var ve tanınıyor', () => {
    // Bu test kapının kendi kanaryası: muafiyet kuralı hiçbir şeye uymuyorsa
    // yukarıdaki test "rastgelelik hiç yok" diye değil, "desenim tutmuyor"
    // diye yeşil olabilir. Muaf tutulan satırların GERÇEKTEN var olduğunu ölç.
    const muaf: string[] = [];
    for (const rel of PARA_YOLLARI.concat(['src/features/store']).flatMap(tsDosyalari)) {
      for (const satir of koduAyikla(fs.readFileSync(path.join(KOK, rel), 'utf-8')).split('\n')) {
        if (RASTGELE.test(satir) && ZAMANLAMA.test(satir)) muaf.push(rel);
      }
    }
    // `store.sale.consumer` + `store.item.consumer` backoff jitter'ı taşıyor.
    expect(muaf.length).toBeGreaterThan(0);
  });

  it('🔴 SEED: satılabilir paketlerin içeriği SABİT LİSTE (rastgele alan yok)', () => {
    const seed = path.join(KOK, 'src/seed/start.ts');
    const kod = koduAyikla(fs.readFileSync(seed, 'utf-8'));
    const i = kod.indexOf('itemsJson');
    expect(i).toBeGreaterThan(-1); // VAKUM: alan gerçekten seed'de kullanılıyor
    // Pack içeriğini tanımlayan blokta olasılık/ağırlık sözcüğü olamaz —
    // "chance"/"odds"/"weight"/"rarityRoll" bir kutu tanımının imzasıdır.
    const blok = kod.slice(Math.max(0, i - 3000), i + 3000);
    for (const desen of [/\bchance\b/i, /\bodds\b/i, /\brarityRoll\b/i, /\bdropRate\b/i]) {
      expect(blok).not.toMatch(desen);
    }
  });
});
