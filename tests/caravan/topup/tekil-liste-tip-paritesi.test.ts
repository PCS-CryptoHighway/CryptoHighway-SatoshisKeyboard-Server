/**
 * AYNI ALAN İKİ UÇTAN AYNI TİPTE GİTMELİ (2026-08-22)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * Liste yolu (`listTopUp#mapRow`) `amount` · `currency` · `defaultPrice`
 * alanlarını `.toString()` ile STRING gönderiyor. Tekil yol (`getTopUp` →
 * `getTopUpHandler`) ise servisin HAM dönüşünü basıyordu:
 *
 *   `TopUp.amount`              Prisma `Decimal`  → JSON'da STRING
 *   `StoreProduct.defaultPrice` Prisma **`Float`** → JSON'da **SAYI**
 *
 * iOS `CaravanTopups` her ikisini de `let … : String` olarak NON-OPTIONAL
 * okuyor. Swift `JSONDecoder` sayıyı `String`e sokmayı REDDEDER ve hatayı
 * TÜM yanıta yayar → ekran boş açılır, sebebi görünmez. Bu, `goldValue: Int`
 * kusurunun birebir aynısı.
 *
 * Ve sunucunun kendi TS tipi bunu GİZLİYORDU: `TopUpModel.defaultPrice?: string`
 * diyor, ama o tip yalnız LİSTE yolunda uygulanıyor; tekil yol tipsiz döndüğü
 * için derleyici hiçbir şey söylemedi. *Tip bir iddiadır — uygulanmadığı yerde
 * yalnız bir temennidir.*
 *
 * ═══ BUGÜN CANLI DEĞİL, AMA UÇ AÇIK ══════════════════════════════════════
 * iOS tekil ucu HİÇ çağırmıyor (repo taraması: `"/topups/<id>"` → 0) ⇒
 * GEREK-0065. Latent; çağrıldığı gün sebebi görünmeyen bir boş ekran üretir.
 *
 * ═══ NEDEN DÖNÜŞÜM SERVİSTE DEĞİL ════════════════════════════════════════
 * `getTopUp` aynı zamanda `purchase.service`ten İÇ ÇAĞRIYLA kullanılıyor ve
 * orada `amount` **Decimal olarak** hesaba giriyor. Serviste `.toString()`
 * yapmak para yolunu kırardı. Tek fonksiyon, iki sözleşme ⇒ dönüşüm HTTP
 * SINIRINDA.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Tekil uç `amount`/`currency`/`defaultPrice`i STRING yayınlar.
 * 2. 🔴 Servis dönüşü HAM kalır — iç çağıran Decimal aritmetiğini kaybetmez.
 * 3. 🔴 Liste yolu ile tekil yol AYNI alan adları için AYNI tipi verir.
 */
import fs from 'fs';
import path from 'path';

const CONTROLLER = path.join(
  process.cwd(),
  'src/features/caravan/topup/caravan.topup.controller.ts',
);
const SERVICE = path.join(process.cwd(), 'src/features/caravan/topup/caravan.topup.service.ts');
const SCHEMA = path.join(process.cwd(), 'prisma/schema.prisma');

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

/** Bir fonksiyonun gövdesi — sabit pencere DEĞİL, süslü parantez dengesi. */
function govde(kod: string, imza: string): string {
  const i = kod.indexOf(imza);
  expect(i).toBeGreaterThan(-1);
  const a = kod.indexOf('{', i);
  let d = 0;
  let j = a;
  for (; j < kod.length; j++) {
    if (kod[j] === '{') d++;
    else if (kod[j] === '}') {
      d--;
      if (d === 0) break;
    }
  }
  return kod.slice(a, j + 1);
}

describe('TopUp tekil ↔ liste tip paritesi', () => {
  const controller = kodu_ayikla(fs.readFileSync(CONTROLLER, 'utf-8'));
  const service = kodu_ayikla(fs.readFileSync(SERVICE, 'utf-8'));
  const schema = fs.readFileSync(SCHEMA, 'utf-8');

  it('🔴 VAKUM KORUMASI: üç kaynak da okundu ve ayıklayıcı çalışıyor', () => {
    expect(controller.length).toBeGreaterThan(500);
    expect(service.length).toBeGreaterThan(1000);
    expect(kodu_ayikla('// defaultPrice.toString()').trim()).toBe('');
    // Konu gerçekten burada mı:
    expect(controller).toContain('getTopUpHandler');
    expect(service).toContain('mapRow');
  });

  it('🔴 KUSURUN ÖNCÜLÜ HÂLÂ GEÇERLİ: `defaultPrice` şemada Float (JSON\'da SAYI)', () => {
    // Bu satır değişirse (Decimal/String olursa) kusurun mekanizması değişir
    // ve bu suite'in gerekçesi yeniden yazılmalıdır — sessizce bayatlamasın.
    expect(schema).toMatch(/defaultPrice\s+Float/);
  });

  it('🔴 TEKİL UÇ ALANLARI STRING YAYINLIYOR', () => {
    const g = govde(controller, 'export async function getTopUpHandler');
    expect(g.length).toBeGreaterThan(200);
    for (const alan of ['amount', 'currency', 'defaultPrice']) {
      expect(`${alan}:${new RegExp(`${alan}:\\s*result\\.${alan}\\??\\.toString\\(\\)`).test(g)}`).toBe(
        `${alan}:true`,
      );
    }
  });

  it('🔴 SERVİS DÖNÜŞÜ HAM KALIYOR — iç çağıran Decimal aritmetiğini kaybetmez', () => {
    // `purchase.service` `topup.amount`u Decimal olarak hesaba sokuyor.
    // Serviste `.toString()` yapılsaydı para yolu sessizce string'e düşerdi.
    const g = govde(service, 'export const getTopUp');
    expect(g).toMatch(/amount:\s*topUp\.amount\s*,/);
    expect(g).not.toMatch(/amount:\s*topUp\.amount\.toString\(\)/);
  });

  it('🔴 LİSTE YOLU ZATEN STRING VERİYOR — iki uç aynı tipi konuşuyor', () => {
    const g = govde(service, 'export const listTopUp');
    for (const alan of ['amount', 'currency', 'defaultPrice']) {
      expect(`${alan}:${g.includes(`${alan}: row`)}`).toBe(`${alan}:true`);
    }
    expect(g).toMatch(/defaultPrice:\s*row\.storeProduct\.defaultPrice\.toString\(\)/);
  });
});
