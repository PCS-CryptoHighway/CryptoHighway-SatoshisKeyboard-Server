/**
 * KALKANIN KAPILARINI KİMSE ÇAĞIRIYOR MU? (2026-08-20)
 *
 * ═══ KAPATTIĞI KUSUR ═════════════════════════════════════════════════════
 * `storefront-guard` DÖRT engel kümesi üretiyor ve DÖRT kapı dışa açıyor.
 * Ölçüldü: **ikisinin tüm kod tabanında SIFIR çağrısı vardı** —
 * `isCaravanItemBlocked` ve `isTopupBlocked` (src + tests, 0/0).
 *
 * Yani kalkan bir yüzeyi "satılamaz" diye işaretliyor, bunu bir kümeye
 * yazıyor, dışa bir kapı da açıyor — ve o kapıyı kimse çalmıyordu. Hesaplanıp
 * okunmayan bir engel, hiç hesaplanmamış bir engelle aynı şeydir; üstelik
 * DAHA KÖTÜSÜDÜR, çünkü var olduğu için güven verir.
 *
 * Somut maruziyet (kalkanın kendi C1.1 kuralı): caravan kaleminin ÜRÜNÜ
 * ACTIVE olabilir ama TESLİM EDİLECEK ITEM aktif olmayabilir. O vaka
 * `blockedCaravanItemIds`e yazılır, `blockedProductIds`e YAZILMAZ →
 * `isProductBlocked` false döner → **para alınır, teslim edilecek şey yoktur.**
 *
 * ═══ NEDEN YAPISAL NÖBET, NEDEN DAVRANIŞ TESTİ DEĞİL ════════════════════
 * Davranış testi tek bir vakayı çivller; bu nöbet SINIFI çiviler: bundan
 * sonra eklenen HER kapı için de "çağıran var mı" sorulur. Kusur zaten
 * "yanlış davranış" değildi — **hiç davranış yoktu.**
 *
 * ⚠ Bu bir bağlanma (wiring) nöbetidir: çağrının VARLIĞINI ölçer, doğru yerde
 * olduğunu değil. Doğru yer ayrıca davranış testleriyle çivilenir
 * (`storefront-guard.test.ts`, `caravan-visibility.test.ts`).
 */
import fs from 'fs';
import path from 'path';

const SRC = path.join(process.cwd(), 'src');
const GUARD = path.join(SRC, 'features/purchase/storefront-guard.ts');

function tsDosyalari(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) tsDosyalari(p, out);
    else if (e.name.endsWith('.ts')) out.push(p);
  }
  return out;
}

/** `export function isXBlocked(` → ['isXBlocked', …] */
function disaAcilanKapilar(): string[] {
  const src = fs.readFileSync(GUARD, 'utf-8');
  return [...src.matchAll(/export function (is\w*Blocked)\s*\(/g)].map(m => m[1]);
}

/** Yorumları söker — `// isTopupBlocked` bir çağrı DEĞİLDİR. */
function koduAyikla(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      if (i < 0) return l;
      const once = l.slice(0, i);
      return (once.match(/"/g) ?? []).length % 2 === 1 ? l : once;
    })
    .join('\n');
}

describe('Kalkan kapıları — hesaplanan her engelin bir OKUYUCUSU var', () => {
  const kapilar = disaAcilanKapilar();
  const dosyalar = tsDosyalari(SRC).filter(f => f !== GUARD);
  const govdeler = dosyalar.map(f => koduAyikla(fs.readFileSync(f, 'utf-8')));

  it('🔴 VAKUM KORUMASI: kapılar ve kaynak dosyalar gerçekten okundu', () => {
    // Bu olmadan aşağıdaki döngü BOŞ kapı listesinde de yeşil kalırdı
    // (`[].forEach` hiçbir şey çalıştırmaz) — `all([])` tuzağının ikizi.
    expect(kapilar.length).toBeGreaterThanOrEqual(4);
    expect(kapilar).toEqual(expect.arrayContaining(['isProductBlocked', 'isPackBlocked']));
    expect(dosyalar.length).toBeGreaterThan(100);
  });

  it('🔴 HER kapının src/ içinde en az BİR çağrısı var', () => {
    const cagrisiz = kapilar.filter(
      k => !govdeler.some(g => new RegExp(`\\b${k}\\s*\\(`).test(g)),
    );
    expect({
      kapilar,
      cagrisiz,
      neden:
        'Hesaplanıp okunmayan engel, hiç hesaplanmamış engelden KÖTÜDÜR — ' +
        'var olduğu için güven verir. Kapıyı ya bağla ya kaldır.',
    }).toMatchObject({ cagrisiz: [] });
  });

  it('YÜZEY kapıları ÖDEME yolunda okunuyor (D1 — para alınmadan önce)', () => {
    // Bağlanmanın DOĞRU YERDE olduğunu ölçen tek yapısal iddia: ödeme
    // servisinin gövdesi bu kapıları anıyor mu. Kusur tam buradaydı —
    // ödeme kapısı yalnız ÜRÜNE bakıyor, YÜZEYE bakmıyordu.
    const odeme = koduAyikla(
      fs.readFileSync(path.join(SRC, 'features/purchase/purchase.service.ts'), 'utf-8'),
    );
    expect(odeme).toMatch(/isCaravanItemBlocked\s*\(/);
    expect(odeme).toMatch(/isTopupBlocked\s*\(/);
    // Ve ürün kapısı DA duruyor — yenisi eskisinin yerine geçmedi.
    expect(odeme).toMatch(/isProductBlocked\s*\(/);
  });
});
