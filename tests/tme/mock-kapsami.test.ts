/**
 * `tme.service` MOCK'LARI GERÇEK KABLOYU KAPSIYOR MU? (2026-08-29)
 *
 * ═══ KAPATTIĞI KUSUR — VE BU ÜÇÜNCÜ KEZ ═════════════════════════════════
 * `openStandAttempt` `tme.service`e eklendi ve `market.deployment.service`in
 * LIMIT dalına kablolandı. Tam süit **11 → 59 kırmızıya** çıktı; sebebi tek
 * satırdı:
 *
 *     TypeError: (0, tme_service_1.openStandAttempt) is not a function
 *
 * 11 test dosyası `jest.mock('.../tme.service', () => ({ tickTme, ... }))`
 * ile ELLE YAZILMIŞ bir yüzey kuruyor. Yeni ihracat o fabrikalara
 * eklenmeyince mock'lanan modül onu taşımıyor, üretim kodu `undefined()`
 * çağırıyor ve `createMarketDeployment` 500 veriyor.
 *
 * Depo bu dersi ZATEN yazmıştı — `tools/test-baseline.json`:
 *   *"health mock kapsamı — aynı tuzak ÜÇÜNCÜ kez ısırdı (mail · season ·
 *    apple): mock fabrikasına yeni probe eklenmeyince controller undefined()
 *    çağırıp 500 veriyor → liste artık KODDAN türetiliyor"*
 * Aynı sınıf, farklı modül. Elle tutulan liste sessizce küçülür.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * `tme.service`ten ÜRETİM KODUNA (src/) import edilen her sembol, o modülü
 * mock'layan HER test fabrikasında bulunmak zorundadır. Aksi hâlde mock,
 * gerçeğin GERİSİNDE kalır ve fark ancak o yol koşulduğunda — yani en kötü
 * anda — görünür.
 *
 * ⚠ SINIR (yazılı): bu VARLIK ölçümüdür, DAVRANIŞ değil. Bir mock'ın sembolü
 * TAŞIMASI, doğru şekilde taklit ettiğini kanıtlamaz. Cırcır yalnız EKSİĞİ
 * yakalar — ama bu turda 59 kırmızı üreten şey tam olarak eksikti.
 */
import fs from 'fs';
import path from 'path';

const KOK = process.cwd();
const SRC = path.join(KOK, 'src');
const TESTS = path.join(KOK, 'tests');
const MODUL = 'tme/tme.service';

function tsDosyalari(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) tsDosyalari(p, out);
    else if (e.name.endsWith('.ts')) out.push(p);
  }
  return out;
}

/** Yorumları düşür — yorumdaki bir import ÇAĞRI DEĞİLDİR. */
function koduAyikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/'/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

/** ÜRETİM kodunun `tme.service`ten aldığı adlandırılmış semboller. */
function uretimdeKullanilanlar(): Set<string> {
  const out = new Set<string>();
  for (const p of tsDosyalari(SRC)) {
    if (p.includes(`${path.sep}tme${path.sep}`)) continue; // modülün kendisi
    const kod = koduAyikla(fs.readFileSync(p, 'utf-8'));
    for (const m of kod.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"][^'"]*tme\.service['"]/g)) {
      for (const ham of m[1].split(',')) {
        const ad = ham.trim().split(/\s+as\s+/)[0].trim();
        // `import type { X }` bir çalışma-zamanı bağımlılığı DEĞİLDİR.
        if (ad && !ad.startsWith('type ')) out.add(ad);
      }
    }
  }
  return out;
}

/** `jest.mock('.../tme.service', () => ({ … }))` fabrikalarının anahtarları. */
function mockFabrikalari(): Array<{ dosya: string; anahtarlar: Set<string> }> {
  const out: Array<{ dosya: string; anahtarlar: Set<string> }> = [];
  for (const p of tsDosyalari(TESTS)) {
    // 🔴 KENDİNİ TARAMA: bu dosya `jest.mock(` metnini bir REGEX LİTERALİ
    // olarak taşıyor ve ilk yazımda kendini bir mock fabrikası sandı —
    // gövde bulamayınca "0 anahtar" üretip vakum korumasını kırdı. Nöbetin
    // kendi metni bir ölçüm girdisi DEĞİLDİR.
    if (path.resolve(p) === path.resolve(__filename)) continue;
    const ham = fs.readFileSync(p, 'utf-8');
    const i = ham.search(/jest\.mock\(\s*['"][^'"]*tme\.service['"]/);
    if (i < 0) continue;
    // Fabrikanın nesne gövdesi: ilk `({` ile eşleşen `})` arası.
    const bas = ham.indexOf('({', i);
    if (bas < 0) continue;
    let derinlik = 0;
    let j = bas + 1;
    for (; j < ham.length; j++) {
      if (ham[j] === '{') derinlik++;
      else if (ham[j] === '}') {
        derinlik--;
        if (derinlik === 0) break;
      }
    }
    const govde = koduAyikla(ham.slice(bas, j + 1));
    const anahtarlar = new Set(
      [...govde.matchAll(/(?:^|[\s,{])([A-Za-z_$][\w$]*)\s*:/g)].map(m => m[1]),
    );
    out.push({ dosya: path.relative(KOK, p), anahtarlar });
  }
  return out;
}

/**
 * `tme.service`in TİP ihracatları — bunlar derleme zamanıdır ve bir mock
 * fabrikasında BULUNAMAZLAR. Ayrım heuristikle (PascalCase) değil KAYNAKTAN
 * türetilir: `export type X` / `export interface X`. Yanlış ayrım nöbeti
 * yanlış suçlayan bir şeye çevirirdi ([[feedback_nobet_sadakati]]).
 */
function tipIhracatlari(): Set<string> {
  const kod = koduAyikla(fs.readFileSync(path.join(SRC, 'features/tme/tme.service.ts'), 'utf-8'));
  return new Set(
    [...kod.matchAll(/^export\s+(?:type|interface)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]),
  );
}

const tipler = tipIhracatlari();
const uretim = new Set([...uretimdeKullanilanlar()].filter(s => !tipler.has(s)));
const fabrikalar = mockFabrikalari();

describe(`${MODUL} — mock yüzeyi gerçeğin GERİSİNDE kalamaz`, () => {
  it('🔴 VAKUM KORUMASI: tarama gerçekten koştu', () => {
    // "Hiç mock yok" ile "regex bozuk" AYNI ŞEKLE sahiptir: boş küme her
    // kapsama iddiasını sessizce geçirirdi.
    expect(uretim.size).toBeGreaterThanOrEqual(2);
    expect([...uretim]).toEqual(expect.arrayContaining(['tickTme', 'openStandAttempt']));
    // Tip ayrımı gerçekten koştu mu — boş küme her tipi "çalışma zamanı"
    // sayardı ve nöbet mock'lanamaz semboller isterdi.
    expect(tipler.size).toBeGreaterThanOrEqual(1);
    expect(uretim.has('RollBatchResult')).toBe(false); // tip, elenmeli
    expect(fabrikalar.length).toBeGreaterThanOrEqual(5);
    for (const f of fabrikalar) expect(f.anahtarlar.size).toBeGreaterThan(0);
  });

  it('her mock fabrikası, üretimde kullanılan TÜM sembolleri taşır', () => {
    const eksikler = fabrikalar
      .map(f => ({ dosya: f.dosya, eksik: [...uretim].filter(s => !f.anahtarlar.has(s)).sort() }))
      .filter(x => x.eksik.length > 0);
    expect({
      uretimSembolleri: [...uretim].sort(),
      eksikler,
      neden:
        'Mock gerçeğin gerisinde kalırsa üretim kodu undefined() çağırır ve o ' +
        'yol koşulduğunda 500 verir. Bu turda tam olarak bu oldu: 11 → 59 kırmızı.',
    }).toMatchObject({ eksikler: [] });
  });

  it('MUTASYON: bir fabrikadan sembol düşerse nöbet KIRMIZI', () => {
    // Metin-üstü mutasyon: gerçek fabrikaların birinden `openStandAttempt`
    // anahtarı çıkarılırsa kapsama iddiası DÜŞMELİ.
    const mutant = fabrikalar.map((f, i) => {
      if (i !== 0) return f;
      const a = new Set(f.anahtarlar);
      a.delete('openStandAttempt');
      return { ...f, anahtarlar: a };
    });
    expect(mutant[0].anahtarlar.has('openStandAttempt')).toBe(false);
    const eksikler = mutant.filter(f => [...uretim].some(s => !f.anahtarlar.has(s)));
    expect(eksikler.length).toBeGreaterThan(0);
  });

  it('MUTASYON: YORUMDAKİ anahtar sayılmaz', () => {
    // `// openStandAttempt: jest.fn(),` bir mock yüzeyi DEĞİLDİR.
    const sahte = koduAyikla('({\n  tickTme: jest.fn(),\n  // openStandAttempt: jest.fn(),\n})');
    const anahtarlar = new Set(
      [...sahte.matchAll(/(?:^|[\s,{])([A-Za-z_$][\w$]*)\s*:/g)].map(m => m[1]),
    );
    expect(anahtarlar.has('tickTme')).toBe(true);
    expect(anahtarlar.has('openStandAttempt')).toBe(false);
  });
});
