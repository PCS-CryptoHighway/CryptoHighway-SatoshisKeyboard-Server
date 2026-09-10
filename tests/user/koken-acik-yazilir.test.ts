/**
 * KÖKEN ÖRTÜK OLAMAZ — `addUserItemByCode` (PK-doktrin-09/2, 2026-09-07)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * `origin` parametresinin varsayılanı `'EARNED'`di ve ÖLÇÜLDÜ: 13 çağrı
 * yerinin **10'u** o varsayılana güveniyordu. Örtük bir köken bir KARAR değil
 * bir UNUTMADIR — yeni bir yol eklendiğinde satır sessizce `EARNED` doğar ve
 * nakit rayında satılabilir hâle gelir.
 *
 * Bu teorik değil: BU SABAH tam o kapıdan bir **nakit→Gold aklama rayı**
 * kapatıldı (abonelik grant'ı scroll/equipment/master satırlarını `PURCHASE`
 * damgalamıyordu; gerçek parayla gelen kopya Gold rayında satılabiliyordu).
 *
 * ═══ NİYE DERLEYİCİ, NİYE AYRICA TEST ════════════════════════════════════
 * Varsayılan kalkınca ASIL KAPI DERLEYİCİDİR: köken yazmayan bir çağrı
 * derlenmez. Bu dosya derleyicinin yerine geçmez — onun KAPSAMINI çivller:
 *   · varsayılan geri KONULAMAZ (konursa derleyici susar, bu test bağırır),
 *   · her çağrı yeri köken argümanı TAŞIR ve o argüman bir LİTERAL'dir,
 *   · çağrı yeri sayısı bir TABANIN altına düşemez (vakum: 0 çağrı bulan bir
 *     tarama "hepsi temiz" der ve [[feedback_vakum_basari]] tam budur).
 *
 * ⚠ DÜRÜST SINIR: bu nöbet kökenin DOĞRU olduğunu ölçmez, AÇIKÇA YAZILDIĞINI
 *   ölçer. Hangi yolun `EARNED` hangisinin `PURCHASE` olacağı bir ÜRÜN
 *   kararıdır ve satır satır gerekçesi kodda yazılıdır (ör. GOLD kasten
 *   `EARNED`: tek GOLD satırını kalıcı `PURCHASE` damgalamak hiçbir rayı
 *   kapatmadan ileride okunacak bir alanı kirletirdi).
 */
import fs from 'fs';
import path from 'path';

const KOK = path.join(__dirname, '../..');
const SERVIS = path.join(KOK, 'src/features/user/item/user.item.service.ts');

/** `src/` altındaki tüm .ts dosyaları (yinelemeli). */
const kaynaklar: string[] = [];
(function gez(d: string) {
  for (const ad of fs.readdirSync(d)) {
    const p = path.join(d, ad);
    if (fs.statSync(p).isDirectory()) gez(p);
    else if (p.endsWith('.ts')) kaynaklar.push(p);
  }
})(path.join(KOK, 'src'));

/** Yorum satırlarını atar — yorum kodu taklit eder. */
const kodu = (metin: string) =>
  metin
    .split('\n')
    .filter(l => {
      const s = l.trimStart();
      return !s.startsWith('//') && !s.startsWith('*') && !s.startsWith('/*');
    })
    .join('\n');

/** Çağrı yerleri: tanım ve import HARİÇ. */
const cagriYerleri = kaynaklar
  .filter(p => p !== SERVIS)
  .flatMap(p => {
    const kod = kodu(fs.readFileSync(p, 'utf8'));
    // Çok satırlı çağrılar için: `addUserItemByCode(` ile başlayıp dengeli
    // parantezle biten parçayı al.
    const out: Array<{ dosya: string; metin: string }> = [];
    let i = kod.indexOf('addUserItemByCode(');
    while (i !== -1) {
      // DİZE İÇİNDEKİ ANMA ÇAĞRI DEĞİLDİR (2026-09-11): `kazanim-muhru.ts` çapasını
      // "addUserItemByCode(… 'EARNED_EVENT' …)" diye bir dizede anıyor — tırnakla
      // başlayan bir "çağrı" kod değil BELGEDİR (belge kodu taklit eder). Gerçek
      // çağrı yerleri tırnakla başlamaz; §0 bunu kalibre eder.
      const onceki = i > 0 ? kod[i - 1] : '';
      if (onceki === '"' || onceki === "'" || onceki === '`') {
        i = kod.indexOf('addUserItemByCode(', i + 1);
        continue;
      }
      let derinlik = 0;
      let j = kod.indexOf('(', i);
      const bas = j;
      for (; j < kod.length; j++) {
        if (kod[j] === '(') derinlik++;
        else if (kod[j] === ')') {
          derinlik--;
          if (derinlik === 0) break;
        }
      }
      out.push({ dosya: path.relative(KOK, p), metin: kod.slice(bas, j + 1) });
      i = kod.indexOf('addUserItemByCode(', j);
    }
    return out;
  });

describe('köken açıkça yazılır — addUserItemByCode', () => {
  it('§0 · VAKUM: tarama gerçekten çağrı buldu', () => {
    expect(kaynaklar.length).toBeGreaterThan(300);
    // Ölçüldü 2026-09-07: 13 çağrı yeri (tanım hariç). Sayı DÜŞEMEZ:
    // düşerse ya bir yol silinmiştir ya tarama kırılmıştır — ikisi de
    // sessizce "temiz" görünür.
    expect(cagriYerleri.length).toBeGreaterThanOrEqual(12);
    // KALİBRASYON: içerik çapası metni TAŞIR ama çağrı yeri SAYILMAZ — dışlama
    // gerçekten çalışıyor (dosya metni içermeseydi bu bir vakum olurdu).
    const capa = fs.readFileSync(path.join(KOK, 'src/features/user/item/kazanim-muhru.ts'), 'utf8');
    expect(capa).toContain("addUserItemByCode(");
    expect(cagriYerleri.some(c => c.dosya.endsWith('kazanim-muhru.ts'))).toBe(false);
  });

  it('§1 · `origin` parametresinin VARSAYILANI YOK (derleyici kapı kalır)', () => {
    const kod = kodu(fs.readFileSync(SERVIS, 'utf8'));
    expect(kod).toContain('origin: ItemOrigin,');
    // Varsayılan geri konarsa derleyici susar — bu satır bağırır.
    expect(kod).not.toMatch(/origin:\s*ItemOrigin\s*=/);
  });

  it('§2 · HER çağrı yeri köken argümanını LİTERAL olarak taşır', () => {
    const eksik = cagriYerleri
      .filter(c => !/'EARNED'|'PURCHASE'/.test(c.metin))
      .map(c => `${c.dosya}: ${c.metin.replace(/\s+/g, ' ').slice(0, 90)}`);
    expect(eksik).toEqual([]);
  });

  it('§3 · KONTROL ÖRNEĞİ: dedektör kökensiz bir çağrıyı GERÇEKTEN görür', () => {
    // §2 boş kümede de doğru olurdu. Ayıklayıcı uydurma bir çağrıyla sınanır.
    const uydurma = "addUserItemByCode(tx, userId, 'GOLD', 5, 0)";
    expect(/'EARNED'|'PURCHASE'/.test(uydurma)).toBe(false);
    const gercek = "addUserItemByCode(tx, userId, 'GOLD', 5, 0, 'EARNED')";
    expect(/'EARNED'|'PURCHASE'/.test(gercek)).toBe(true);
  });

  it("§4 · nakit rayı damgası KORUNUYOR — abonelik grant'ı PURCHASE yazar", () => {
    // Bu sabah kapatılan aklama rayının regresyon kolu.
    const grant = kodu(
      fs.readFileSync(
        path.join(KOK, 'src/features/subscription/grant/subscription-grant.service.ts'),
        'utf8',
      ),
    );
    const purchaseSayisi = (grant.match(/'PURCHASE'/g) || []).length;
    expect(purchaseSayisi).toBeGreaterThanOrEqual(4); // scroll ×2 · equipment · master
  });
});
